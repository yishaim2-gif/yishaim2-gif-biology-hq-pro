import { NextRequest, NextResponse } from "next/server";
import { getCurriculumUnits, getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import { computeStudentProgress } from "@/lib/progress";
import { getPlayerPrivacy } from "@/lib/privacy";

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

    const allCellSubIds = CELL_COURSE_UNIT_LIST.flatMap((u) => Object.keys(u.subchapters));
    const weekAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
    const rawWeeklyGoal = Number(db.settings.weekly_goal_target || 0);
    const weeklyGoalTarget = rawWeeklyGoal > 0 ? Math.round(rawWeeklyGoal) : Math.max(20, getPlayersList(db).length * 7);

    const calcStreak = (name: string) => {
      const dates = new Set(db.studyLogs.filter((l) => l.playerName === name).map((l) => l.dateIso));
      if (dates.size === 0) return 0;
      const today = new Date();
      const todayIso = today.toISOString().slice(0, 10);
      const yest = new Date(today);
      yest.setDate(today.getDate() - 1);
      const yestIso = yest.toISOString().slice(0, 10);
      const cursor = dates.has(todayIso) ? new Date(today) : dates.has(yestIso) ? yest : null;
      if (!cursor) return 0;
      let st = 0;
      for (let i = 0; i < 60; i++) {
        if (!dates.has(cursor.toISOString().slice(0, 10))) break;
        st++;
        cursor.setDate(cursor.getDate() - 1);
      }
      return st;
    };

    const playerSummaries = Array.from(playerAgg.values())
      .map((p) => {
        const privacy = getPlayerPrivacy(db, p.playerName);
        if (privacy.quietLeaderboard) return null;
        const accuracy = p.totalAnswered > 0 ? Math.round((p.totalCorrect / p.totalAnswered) * 100) : 0;
        const stageEntry = db.playerStages?.[p.playerName] || null;
        const stageText = stageEntry?.stageText || "";
        const doneSubchapterList = db.subchapterProgress
          .filter((s) => s.playerName === p.playerName && s.completed && allCellSubIds.includes(s.subchapterId))
          .map((s) => s.subchapterId);
        const globalProg = computeStudentProgress({
          player: p.playerName,
          playerStage: stageEntry,
          doneSubchapterList,
        });
        const reachedCellUnits = Math.max(0, (globalProg.unitId <= 12 ? globalProg.unitId - 1 : 0));
        const completedCellUnitsFromSubs = CELL_COURSE_UNIT_LIST.filter((u) => {
          const subIds = Object.keys(u.subchapters);
          return subIds.length > 0 && subIds.every((id) => globalProg.doneSubchapterIds.includes(id));
        }).length;
        const unifiedCompletedUnits = Math.max(p.completedUnits, reachedCellUnits, completedCellUnitsFromSubs);
        const weeklyPractices =
          db.leaderboard.filter((l) => l.playerName === p.playerName && l.createdAt >= weekAgoIso).length +
          db.studyLogs.filter((l) => l.playerName === p.playerName && l.createdAt >= weekAgoIso).length;
        const kudosCount = Number(db.settings[`kudos:${p.playerName}`] || 0) || 0;
        return {
          playerName: p.playerName,
          totalAnswered: p.totalAnswered,
          totalCorrect: p.totalCorrect,
          accuracy: privacy.hidePredictedScore ? 0 : accuracy,
          completedUnits: unifiedCompletedUnits,
          masteryPct: privacy.hidePredictedScore
            ? 0
            : Math.min(100, Math.round((accuracy * 0.6) + Math.min(40, Math.round((globalProg.percent / 100) * 40)))),
          hidePredictedScore: privacy.hidePredictedScore,
          hideWrongBank: privacy.hideWrongBank,
          bestStreak: p.bestStreak,
          stageText,
          cellPercent: globalProg.percent,
          studyStreakDays: calcStreak(p.playerName),
          weeklyPractices,
          kudosCount,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort(
        (a, b) =>
          b.totalCorrect - a.totalCorrect ||
          b.totalAnswered - a.totalAnswered ||
          (b.cellPercent || 0) - (a.cellPercent || 0) ||
          b.completedUnits - a.completedUnits ||
          (b.studyStreakDays || 0) - (a.studyStreakDays || 0) ||
          b.accuracy - a.accuracy
      );

    return NextResponse.json({
      survivalTop: survivalTop.filter((r) => !getPlayerPrivacy(db, r.playerName).quietLeaderboard),
      recentScores: recentScores.filter((r) => !getPlayerPrivacy(db, r.playerName).quietLeaderboard),
      playerSummaries,
      totalUnits,
      weeklyGoalTarget,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת טבלת המובילים.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body?.action === "kudos") {
      const target = typeof body?.targetPlayer === "string" ? body.targetPlayer.trim() : "";
      if (!target) return NextResponse.json({ error: "חסר שם תלמיד." }, { status: 400 });
      let nextCount = 0;
      await updateDbAsync((db) => {
        if (!getPlayersList(db).includes(target)) return;
        const key = `kudos:${target}`;
        nextCount = (Number(db.settings[key] || 0) || 0) + 1;
        db.settings[key] = String(nextCount);
      });
      return NextResponse.json({ ok: true, targetPlayer: target, kudosCount: nextCount });
    }
    return NextResponse.json({ error: "פעולה לא נתמכת." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון." }, { status: 400 });
  }
}
