import { DbSchema, getCurriculumUnits, getPlayersList, readDb, readDbAsync } from "@/lib/db";
import { getOrderedCourses } from "@/lib/curriculum";
import { syncContentFolders } from "@/lib/content";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  AuthSecurityStore,
  buildHasPinMap,
  clampSessionTimeout,
  isValidPinHash,
  readAuthStoreAsync,
} from "@/lib/auth-store";
import { BootstrapData } from "@/types/app";

function buildBootstrap(db: DbSchema, playerInput?: string, authStore?: AuthSecurityStore): BootstrapData {
  const players = getPlayersList(db);
  const requested = (playerInput || players[0]).trim();
  const player = players.includes(requested) ? requested : players[0];

  const activeQuestions = db.questions.filter((q) => !q.flagged);
  const activeQuestionIds = new Set(activeQuestions.map((q) => q.id));

  const countMap = new Map<number, number>();
  for (const q of activeQuestions) {
    countMap.set(q.unitId, (countMap.get(q.unitId) ?? 0) + 1);
  }

  const progressMap = new Map(
    db.unitProgress.filter((p) => p.playerName === player).map((p) => [p.unitId, p])
  );

  const subchapterDoneBy: Record<string, string[]> = {};
  for (const sp of db.subchapterProgress) {
    if (!sp.completed) continue;
    if (!subchapterDoneBy[sp.subchapterId]) subchapterDoneBy[sp.subchapterId] = [];
    if (!subchapterDoneBy[sp.subchapterId].includes(sp.playerName)) {
      subchapterDoneBy[sp.subchapterId].push(sp.playerName);
    }
  }

  const wrongBankCount = db.wrongBank.filter(
    (wb) => wb.playerName === player && activeQuestionIds.has(wb.questionId)
  ).length;

  const aiGeneratedCount = activeQuestions.filter(
    (q) => q.source === "ai" || q.source === "summary" || q.source === "tutor"
  ).length;

  const bestSurvivalStreak = db.leaderboard
    .filter((entry) => entry.playerName === player && entry.mode === "survival")
    .reduce((max, entry) => Math.max(max, entry.streak), 0);

  const curriculumUnits = getCurriculumUnits(db);
  const units = curriculumUnits.map((u) => {
    const prog = progressMap.get(u.id);
    const answeredCount = prog?.answeredCount ?? 0;
    const correctCount = prog?.correctCount ?? 0;
    const mastery = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    return {
      ...u,
      questionCount: countMap.get(u.id) ?? 0,
      answeredCount,
      correctCount,
      mastery,
      completed: Boolean(prog?.completed),
    };
  });

  const pinEnabled = db.settings.group_pin_enabled !== "false";
  let hasPinByPlayer: Record<string, boolean> = {};
  if (authStore) {
    hasPinByPlayer = buildHasPinMap(players, authStore);
  } else {
    let parsedPins: Record<string, string> = {};
    try {
      parsedPins = JSON.parse(db.settings.user_pins || "{}") || {};
    } catch {
      parsedPins = {};
    }
    for (const p of players) {
      hasPinByPlayer[p] = isValidPinHash(parsedPins[p]);
    }
  }
  const sessionTimeoutMinutes = authStore
    ? authStore.sessionTimeoutMinutes
    : clampSessionTimeout(db.settings.session_timeout_minutes);
  const rawWeeklyGoal = Number(db.settings.weekly_goal_target || 0);
  const weeklyGoalTarget = rawWeeklyGoal > 0 ? Math.round(rawWeeklyGoal) : Math.max(20, players.length * 7);

  const playerErrReasons = db.errorReasons?.[player] || { trap: 0, concept: 0, graph: 0, rushed: 0 };
  const activeStudy =
    db.studySession && db.studySession.active
      ? (() => {
          const endMs = new Date(db.studySession.startedAt).getTime() + db.studySession.durationMinutes * 60_000;
          return Date.now() < endMs ? db.studySession : null;
        })()
      : null;

  const studyLogs = [...(db.studyLogs || [])].sort((a, b) =>
    a.dateIso !== b.dateIso ? (a.dateIso < b.dateIso ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1
  );

  const playerStages = db.playerStages || {};

  return {
    player,
    players,
    playerStage: playerStages[player] || null,
    playerStages,
    courses: getOrderedCourses(db.curriculumConfig),
    curriculumConfig: db.curriculumConfig,
    units,
    subchapterDoneBy,
    schedule: db.schedule,
    weeklyRoutine: db.weeklyRoutine!,
    studyLogs,
    guyAiLinks: db.guyAiLinks,
    errorReasons: {
      trap: playerErrReasons.trap || 0,
      concept: playerErrReasons.concept || 0,
      graph: playerErrReasons.graph || 0,
      rushed: playerErrReasons.rushed || 0,
    },
    studySession: activeStudy,
    stats: {
      totalQuestions: activeQuestions.length,
      aiGeneratedCount,
      wrongBankCount,
      summariesCount: db.summaries.length,
      bestSurvivalStreak,
    },
    aiConfigured: true,
    pinEnabled,
    hasPinByPlayer,
    sessionTimeoutMinutes,
    weeklyGoalTarget,
    storageMode: isSupabaseConfigured() ? "supabase" : "local",
    siteConfig: db.siteConfig,
  };
}

export function getBootstrapData(playerInput?: string): BootstrapData {
  syncContentFolders();
  return buildBootstrap(readDb(), playerInput);
}

export async function getBootstrapDataAsync(playerInput?: string): Promise<BootstrapData> {
  const [db, authStore] = await Promise.all([readDbAsync(), readAuthStoreAsync()]);
  syncContentFolders();
  return buildBootstrap(db, playerInput || db.settings.default_player, authStore);
}
