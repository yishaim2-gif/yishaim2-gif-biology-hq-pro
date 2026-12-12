import { NextResponse } from "next/server";
import { getCurriculumUnits, getPlayersList, readDbAsync } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await readDbAsync();
    const totalUnits = getCurriculumUnits(db).length;

    const survivalTop = db.leaderboard
      .filter((r) => r.mode === "survival")
      .slice()
      .sort((a, b) => b.streak - a.streak || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 15)
      .map((r) => ({
        id: r.id,
        playerName: r.playerName,
        streak: r.streak,
        total: r.total,
        createdAt: r.createdAt,
      }));

    const recentScores = db.leaderboard
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 25);

    const playerAgg = new Map<
      string,
      {
        playerName: string;
        totalAnswered: number;
        totalCorrect: number;
        completedUnits: number;
        bestStreak: number;
      }
    >();

    // Seed all known group players so everyone (and their saved stage) appears cleanly
    for (const pName of getPlayersList(db)) {
      playerAgg.set(pName, {
        playerName: pName,
        totalAnswered: 0,
        totalCorrect: 0,
        completedUnits: 0,
        bestStreak: 0,
      });
    }

    for (const p of db.unitProgress) {
      let agg = playerAgg.get(p.playerName);
      if (!agg) {
        agg = {
          playerName: p.playerName,
          totalAnswered: 0,
          totalCorrect: 0,
          completedUnits: 0,
          bestStreak: 0,
        };
        playerAgg.set(p.playerName, agg);
      }
      agg.totalAnswered += p.answeredCount;
      agg.totalCorrect += p.correctCount;
      if (p.completed) agg.completedUnits += 1;
    }

    for (const l of db.leaderboard) {
      if (l.mode === "survival") {
        const agg = playerAgg.get(l.playerName);
        if (agg && l.streak > agg.bestStreak) {
          agg.bestStreak = l.streak;
        }
      }
    }

    const playerSummaries = Array.from(playerAgg.values())
      .map((p) => {
        const subCount = db.subchapterProgress.filter((s) => s.playerName === p.playerName && s.completed).length;
        const accuracy = p.totalAnswered > 0 ? Math.round((p.totalCorrect / p.totalAnswered) * 100) : 0;
        const stageText = db.playerStages?.[p.playerName]?.stageText || "";
        return {
          playerName: p.playerName,
          totalAnswered: p.totalAnswered,
          totalCorrect: p.totalCorrect,
          accuracy,
          completedUnits: p.completedUnits,
          masteryPct: Math.min(100, Math.round((accuracy * 0.6) + Math.min(40, subCount))),
          bestStreak: p.bestStreak,
          stageText,
        };
      })
      .sort((a, b) => b.totalCorrect - a.totalCorrect || b.totalAnswered - a.totalAnswered);

    return NextResponse.json({
      survivalTop,
      recentScores,
      playerSummaries,
      totalUnits,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת טבלת המובילים.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
