import { NextRequest, NextResponse } from "next/server";
import { updatePlayerStateAsync } from "@/lib/db";
import { verifyPlayerSessionOrAllow } from "@/lib/session-guard";

export const runtime = "nodejs";

interface AnswerSubmission {
  questionId: string;
  unitId: number;
  isCorrect: boolean;
  confidence?: "sure" | "guess";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const mode = typeof body.mode === "string" ? body.mode : "single";
    const unitLabel = typeof body.unitLabel === "string" ? body.unitLabel : "תרגול כללי";
    const streak = Number(body.streak) || 0;
    const answers: AnswerSubmission[] = Array.isArray(body.answers) ? body.answers : [];

    if (answers.length === 0) {
      return NextResponse.json({ error: "אין תשובות לשמירה." }, { status: 400 });
    }

    const auth = await verifyPlayerSessionOrAllow(req, String(body.playerName || ""));
    if (!auth.allowed) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }

    const now = new Date().toISOString();

    const summary = await updatePlayerStateAsync(body.playerName, (db, playerName) => {
      let totalCorrect = 0;
      let removedFromWrongBank = 0;
      let addedToWrongBank = 0;

      for (const ans of answers) {
        if (!ans.questionId || !Number.isInteger(ans.unitId)) continue;
        if (ans.isCorrect) totalCorrect++;

        let prog = db.unitProgress.find(
          (p) => p.playerName === playerName && p.unitId === ans.unitId
        );
        if (!prog) {
          prog = {
            playerName,
            unitId: ans.unitId,
            answeredCount: 0,
            correctCount: 0,
            completed: false,
            updatedAt: now,
          };
          db.unitProgress.push(prog);
        }
        prog.answeredCount += 1;
        if (ans.isCorrect) prog.correctCount += 1;
        prog.updatedAt = now;

        const existingIdx = db.wrongBank.findIndex(
          (wb) => wb.playerName === playerName && wb.questionId === ans.questionId
        );

        const isGuess = ans.confidence === "guess";
        const isConfidentMistake = !ans.isCorrect && ans.confidence === "sure";

        if (!ans.isCorrect || isGuess) {
          // Mistakes AND lucky guesses stay in Wrong Bank; confident mistakes jump to top (priority=2)
          const prio = isConfidentMistake ? 2 : !ans.isCorrect ? 1 : 0;
          if (existingIdx === -1) {
            db.wrongBank.push({
              playerName,
              questionId: ans.questionId,
              consecutiveCorrect: 0,
              priority: prio,
              lastMissedAt: now,
            });
            addedToWrongBank++;
          } else {
            db.wrongBank[existingIdx].consecutiveCorrect = 0;
            db.wrongBank[existingIdx].priority = Math.max(db.wrongBank[existingIdx].priority || 0, prio);
            db.wrongBank[existingIdx].lastMissedAt = now;
          }
        } else if (existingIdx !== -1) {
          if (db.wrongBank[existingIdx].consecutiveCorrect + 1 >= 2) {
            db.wrongBank.splice(existingIdx, 1);
            removedFromWrongBank++;
          } else {
            db.wrongBank[existingIdx].consecutiveCorrect += 1;
          }
        }
      }

      const percentage = Math.round((totalCorrect / answers.length) * 100);
      db.leaderboard.push({
        // unique id without touching the shared "main" row (race-free)
        id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
        playerName,
        mode,
        score: percentage,
        total: answers.length,
        streak: mode === "survival" ? streak : 0,
        unitLabel,
        createdAt: now,
      });

      return {
        totalCorrect,
        percentage,
        addedToWrongBank,
        removedFromWrongBank,
      };
    });

    return NextResponse.json({
      saved: true,
      correct: summary.totalCorrect,
      total: answers.length,
      percentage: summary.percentage,
      addedToWrongBank: summary.addedToWrongBank,
      removedFromWrongBank: summary.removedFromWrongBank,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בשמירת תוצאות התרגול.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
