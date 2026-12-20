import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync, updateDbAsync, updatePlayerStateAsync } from "@/lib/db";
import type { SimHistoryEntry } from "@/lib/bagrut-traps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safePlayerName(dbPlayers: string[], raw: unknown): string {
  const name = typeof raw === "string" ? raw.trim() : "";
  return dbPlayers.includes(name) ? name : "";
}

function parseJsonArray<T>(raw: string | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  try {
    const db = await readDbAsync();
    const players = getPlayersList(db);
    const player = safePlayerName(players, req.nextUrl.searchParams.get("player")) || players[0];

    const trapsDone = parseJsonArray<string>(db.settings[`traps_done:${player}`]);
    const simHistory = parseJsonArray<SimHistoryEntry>(db.settings[`sim_history:${player}`]);

    return NextResponse.json({
      player,
      trapsDone,
      simHistory,
    });
  } catch {
    return NextResponse.json({ error: "שגיאה בטעינת נתוני בגרות." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "");

    if (action === "toggle_trap") {
      const trapId = typeof body?.trapId === "string" ? body.trapId.trim() : "";
      const done = Boolean(body?.done);
      if (!trapId) {
        return NextResponse.json({ error: "חסר מזהה מוקש." }, { status: 400 });
      }

      let updatedList: string[] = [];
      let validPlayer = false;

      await updateDbAsync((db) => {
        const player = safePlayerName(getPlayersList(db), body?.playerName);
        if (!player) return;
        validPlayer = true;
        const key = `traps_done:${player}`;
        const set = new Set(parseJsonArray<string>(db.settings[key]));
        if (done) set.add(trapId);
        else set.delete(trapId);
        updatedList = Array.from(set);
        db.settings[key] = JSON.stringify(updatedList);
      });

      if (!validPlayer) {
        return NextResponse.json({ error: "תלמיד לא מוכר." }, { status: 400 });
      }
      return NextResponse.json({ ok: true, trapsDone: updatedList });
    }

    if (action === "save_simulation") {
      const rawEntry = body?.entry;
      if (!rawEntry || typeof rawEntry !== "object") {
        return NextResponse.json({ error: "חסרים נתוני סימולציה." }, { status: 400 });
      }

      const mode: "mini" | "full" | "unit" =
        rawEntry.mode === "full" ? "full" : rawEntry.mode === "unit" ? "unit" : "mini";
      const now = new Date().toISOString();
      const answers: Array<{ questionId: string; unitId: number; isCorrect: boolean }> = Array.isArray(body?.answers)
        ? body.answers
        : [];

      const entry: SimHistoryEntry = {
        id: `sim-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        mode,
        label: typeof rawEntry.label === "string" ? rawEntry.label.slice(0, 80) : "סימולציית בגרות",
        score: Math.max(0, Math.min(100, Math.round(Number(rawEntry.score) || 0))),
        mcqCorrect: Math.max(0, Number(rawEntry.mcqCorrect) || 0),
        mcqTotal: Math.max(0, Number(rawEntry.mcqTotal) || 0),
        openSelfPct: typeof rawEntry.openSelfPct === "number" ? Math.round(rawEntry.openSelfPct) : undefined,
        durationSec: Math.max(0, Number(rawEntry.durationSec) || 0),
        unitBreakdown: Array.isArray(rawEntry.unitBreakdown) ? rawEntry.unitBreakdown.slice(0, 12) : [],
        weakSubchapters: Array.isArray(rawEntry.weakSubchapters) ? rawEntry.weakSubchapters.slice(0, 5) : [],
        savedMistakes: answers.filter((a) => !a.isCorrect).length,
        createdAt: now,
      };

      // 1) Save simulation history inside db.settings (biohq_state "main" row)
      let savedHistory: SimHistoryEntry[] = [];
      let resolvedPlayer = "";
      await updateDbAsync((db) => {
        const player = safePlayerName(getPlayersList(db), body?.playerName);
        if (!player) return;
        resolvedPlayer = player;
        const key = `sim_history:${player}`;
        const prev = parseJsonArray<SimHistoryEntry>(db.settings[key]);
        savedHistory = [...prev, entry].slice(-25);
        db.settings[key] = JSON.stringify(savedHistory);
      });

      if (!resolvedPlayer) {
        return NextResponse.json({ error: "תלמיד לא מוכר." }, { status: 400 });
      }

      // 2) Push answers into player row: unitProgress, wrongBank (reinforcement!), and leaderboard
      if (answers.length > 0) {
        await updatePlayerStateAsync(resolvedPlayer, (db, playerName) => {
          for (const ans of answers) {
            if (!ans.questionId || !Number.isInteger(ans.unitId)) continue;
            let prog = db.unitProgress.find((p) => p.playerName === playerName && p.unitId === ans.unitId);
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

            if (!ans.isCorrect) {
              const existingIdx = db.wrongBank.findIndex(
                (wb) => wb.playerName === playerName && wb.questionId === ans.questionId
              );
              if (existingIdx === -1) {
                db.wrongBank.push({
                  playerName,
                  questionId: ans.questionId,
                  consecutiveCorrect: 0,
                  priority: 2,
                  lastMissedAt: now,
                });
              } else {
                db.wrongBank[existingIdx].consecutiveCorrect = 0;
                db.wrongBank[existingIdx].priority = 2;
                db.wrongBank[existingIdx].lastMissedAt = now;
              }
            }
          }

          db.leaderboard.push({
            id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
            playerName,
            mode: `exam_sim_${mode}`,
            score: entry.score,
            total: entry.mcqTotal || answers.length,
            streak: 0,
            unitLabel: entry.label,
            createdAt: now,
          });
        });
      }

      return NextResponse.json({
        ok: true,
        entry,
        simHistory: savedHistory,
      });
    }

    return NextResponse.json({ error: "פעולה לא נתמכת." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת נתוני בגרות." }, { status: 500 });
  }
}
