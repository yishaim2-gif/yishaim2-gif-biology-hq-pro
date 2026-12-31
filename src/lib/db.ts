import fs from "fs";
import path from "path";
import {
  buildDynamicScheduleFromOrder,
  CurriculumConfig,
  CurriculumUnit,
  DEFAULT_CURRICULUM_CONFIG,
  DEFAULT_SCHEDULE_5787,
  getOrderedUnits,
  LEGACY_SUBCHAPTER_MAP,
  LEGACY_UNIT_MAP,
  normalizePlayer,
  PLAYERS as DEFAULT_PLAYERS,
  QuestionSkill,
  ScheduleMilestone,
  WEEKLY_ROUTINE_TEMPLATES,
  WeeklyRoutineConfig,
} from "@/lib/curriculum";
import { SEED_QUESTIONS } from "./seed-questions";
import { SEED_FLASHCARDS } from "./seed-flashcards";
import { isSupabaseConfigured, listStateRows, loadStateRow, loadStateRowWithStatus, upsertStateRow } from "./supabase";
import type {
  ChatMessage,
  DailyStudyLog,
  ErrorReasonKey,
  FeatureFlags,
  GuyAiResource,
  LiveRoom,
  PlayerStageEntry,
  SiteConfig,
  StudySessionState,
} from "@/types/app";
import type { ExamTextIndex } from "./exam-texts";

const IS_VERCEL = process.env.VERCEL === "1";
const DATA_DIR = IS_VERCEL ? path.join("/tmp", "biohq-data") : path.join(process.cwd(), "data");
export const DB_JSON_PATH = path.join(DATA_DIR, "db.json");
export const SUMMARIES_DIR = IS_VERCEL
  ? path.join("/tmp", "biohq-uploads", "summaries")
  : path.join(process.cwd(), "uploads", "summaries");
export const EXAMS_DIR = IS_VERCEL
  ? path.join("/tmp", "biohq-uploads", "exams")
  : path.join(process.cwd(), "uploads", "exams");
export const CHAT_DIR = IS_VERCEL
  ? path.join("/tmp", "biohq-uploads", "chat")
  : path.join(process.cwd(), "uploads", "chat");
export const CONTENT_SUMMARIES_DIR = path.join(process.cwd(), "content", "summaries");
export const CONTENT_EXAMS_DIR = path.join(process.cwd(), "content", "exams");
export const SNAPSHOTS_DIR = path.join(DATA_DIR, "snapshots");

/** Files with a "content:" prefix live in ./content/<kind>/ (bundled with deployment). */
export function resolveStoredPath(kind: "summaries" | "exams" | "chat", storedFilename: string): string {
  const base = path.basename(storedFilename.replace(/^content:/, ""));
  if (kind === "chat") return path.join(CHAT_DIR, base);
  if (storedFilename.startsWith("content:")) {
    return path.join(kind === "exams" ? CONTENT_EXAMS_DIR : CONTENT_SUMMARIES_DIR, base);
  }
  return path.join(kind === "exams" ? EXAMS_DIR : SUMMARIES_DIR, base);
}

export interface QuestionDTO {
  id: string;
  unitId: number;
  subchapterId?: string;
  skill?: QuestionSkill;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: "standard" | "bagrut";
  source: string;
  flagged: boolean;
  createdAt: string;
  consecutiveCorrect?: number;
}

export interface UnitProgressEntry {
  playerName: string;
  unitId: number;
  answeredCount: number;
  correctCount: number;
  completed: boolean;
  updatedAt: string;
}

export interface SubchapterProgressEntry {
  playerName: string;
  subchapterId: string;
  completed: boolean;
  updatedAt: string;
}

export interface WrongBankEntry {
  playerName: string;
  questionId: string;
  consecutiveCorrect: number;
  priority?: number;
  lastMissedAt: string;
}

export interface LeaderboardEntry {
  id: number;
  playerName: string;
  mode: string;
  score: number;
  total: number;
  streak: number;
  unitLabel: string;
  createdAt: string;
}

export interface StoredSummary {
  id: string;
  unitId: number;
  subchapterId?: string;
  title: string;
  uploaderName: string;
  originalFilename: string;
  storedFilename: string;
  publicUrl?: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  digest?: string;
  ingestedAt?: string;
}

export interface StoredExam {
  id: string;
  title: string;
  year: string;
  moed: string;
  category?: "bagrut" | "mock";
  storedFilename: string;
  publicUrl?: string;
  mimeType: string;
  rubricFilename?: string;
  rubricMime?: string;
  rubricUrl?: string;
  rubricText?: string;
  extractedIndex?: ExamTextIndex;
  sizeBytes: number;
  officialUrl?: string;
  analysis?: string;
  solution?: string;
  questionsExtract?: Array<{ number: string; text: string; type: "mc" | "open"; options?: string[] }>;
  perQuestion?: Record<string, string>;
  uploaderName?: string;
  createdAt: string;
}

export type SiteConfigData = SiteConfig;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  chat: true,
  labs: true,
  leaderboard: true,
  guyAiMocks: true,
  liveRooms: true,
  dailyTrap: true,
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  title: "מפקדת הביולוגיה PRO",
  subtitle: "בגרות 5 יח״ל • ישיבת נהורא (שאלון 043381)",
  announcement: "",
  welcomeMessage: "ברוכים הבאים למרכז הלמידה העצמאי של מגמת הביולוגיה בישיבת נהורא! בחרו שם והמשיכו מאיפה שעצרתם.",
  accentColor: "teal",
  version: "4.0.0",
  defaultAiEngine: "puter",
  aiSystemPrompt: "",
  customTechFaq: "",
  featureFlags: { ...DEFAULT_FEATURE_FLAGS },
};

export const DEFAULT_GUYAI_LINKS: GuyAiResource[] = [
  {
    id: "guyai-index",
    title: "מאגר כל בגרויות הביולוגיה הפתורות (043381) – GuyAI",
    description: "פתרונות מלאים ומוסברים לכל סעיפי בגרויות 2016–2026 (רב-ברירה, פתוחות ומחקר).",
    url: "https://www.guyai.co.il/bagrut/biology",
    category: "bagrut",
  },
  {
    id: "guyai-2024",
    title: "פתרון מלא בגרות קיץ 2024 (שאלון 043381)",
    description: "39 שאלות פתורות שלב אחר שלב כולל שאלות ניסוי וגרפים.",
    url: "https://www.guyai.co.il/bagrut/biology/043381/2024-summer",
    category: "bagrut",
  },
  {
    id: "guyai-mocks",
    title: "מתכונות בביולוגיה + פתרונות מלאים – GuyAI",
    description: "מבחני מתכונת במבנה בחינת הבגרות המלאה לפי מיקוד משרד החינוך.",
    url: "https://www.guyai.co.il/topics/bagrut-biology",
    category: "mock",
  },
  {
    id: "guyai-summaries",
    title: "סיכומים ודפי חזרה בביולוגיה לבגרות – GuyAI",
    description: "סיכומים מרוכזים: התא, אנזימים, גוף האדם, גנטיקה, אקולוגיה וניתוח ניסויים.",
    url: "https://www.guyai.co.il/biology-summaries",
    category: "summary",
  },
];

export interface Flashcard {
  id: string;
  unitId: number;
  subchapterId?: string;
  term: string;
  definition: string;
  tip?: string;
  source: string;
}

export interface FlashProgressEntry {
  playerName: string;
  cardId: string;
  known: boolean;
}

export interface DbSchema {
  exams: StoredExam[];
  flashcards: Flashcard[];
  flashProgress: FlashProgressEntry[];
  questions: QuestionDTO[];
  unitProgress: UnitProgressEntry[];
  subchapterProgress: SubchapterProgressEntry[];
  wrongBank: WrongBankEntry[];
  leaderboard: LeaderboardEntry[];
  summaries: StoredSummary[];
  curriculumConfig: CurriculumConfig;
  schedule: ScheduleMilestone[];
  weeklyRoutine?: WeeklyRoutineConfig;
  studyLogs: DailyStudyLog[];
  errorReasons?: Record<string, Record<ErrorReasonKey, number>>;
  playerStages?: Record<string, PlayerStageEntry>;
  studySession?: StudySessionState | null;
  customUnits?: CurriculumUnit[];
  guyAiLinks: GuyAiResource[];
  chatMessages: ChatMessage[];
  liveRooms: LiveRoom[];
  dailyTrapVotes: Record<string, Record<string, number>>;
  settings: Record<string, string>;
  siteConfig: SiteConfig;
  nextLeaderboardId: number;
}

let memoryDbCache: DbSchema | null = null;

function ensureDirectories() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    for (const d of [SUMMARIES_DIR, EXAMS_DIR, CHAT_DIR, SNAPSHOTS_DIR]) {
      if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
    }
    if (!IS_VERCEL) {
      for (const d of [CONTENT_SUMMARIES_DIR, CONTENT_EXAMS_DIR]) {
        if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
      }
    }
  } catch {
    // Read-only filesystem safe on serverless
  }
}

function buildInitialSubchapters(now: string): SubchapterProgressEntry[] {
  const entries: SubchapterProgressEntry[] = [];
  // After Chanukah / End of Kislev 5787: Unit 1-4 core completed
  const subsForUnits1to4 = [
    "1.1", "1.2", "1.3", "1.4", "1.5",
    "2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7",
    "3.1", "3.2", "3.3", "3.4", "3.5", "3.6",
    "4.1", "4.2", "4.3", "4.4", "4.5",
  ];
  for (const name of DEFAULT_PLAYERS) {
    for (const sc of subsForUnits1to4) {
      entries.push({ playerName: name, subchapterId: sc, completed: true, updatedAt: now });
    }
  }
  return entries;
}

function createInitialSeedDb(): DbSchema {
  const now = new Date().toISOString();
  const seededQuestions: QuestionDTO[] = SEED_QUESTIONS.map((q) => ({
    id: q.id,
    unitId: q.unitId,
    subchapterId: q.subchapterId,
    skill: q.skill,
    question: q.question,
    options: [...q.options],
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    difficulty: q.difficulty,
    source: "seed",
    flagged: false,
    createdAt: now,
  }));

  const curriculumConfig: CurriculumConfig = {
    ...DEFAULT_CURRICULUM_CONFIG,
    courseOrder: [...DEFAULT_CURRICULUM_CONFIG.courseOrder],
  };

  return {
    questions: seededQuestions,
    unitProgress: [],
    subchapterProgress: buildInitialSubchapters(now),
    wrongBank: [],
    leaderboard: [],
    summaries: [],
    exams: [],
    flashcards: SEED_FLASHCARDS.map((c) => ({ ...c })),
    flashProgress: [],
    curriculumConfig,
    schedule: DEFAULT_SCHEDULE_5787.map((m) => ({
      ...m,
      unitIds: [...m.unitIds],
      completedBy: [...m.completedBy],
    })),
    weeklyRoutine: {
      templateId: WEEKLY_ROUTINE_TEMPLATES.group.templateId,
      slots: WEEKLY_ROUTINE_TEMPLATES.group.slots.map((s) => ({ ...s, blocks: s.blocks.map((b) => ({ ...b })) })),
    },
    studyLogs: [],
    errorReasons: {},
    playerStages: {},
    studySession: null,
    guyAiLinks: DEFAULT_GUYAI_LINKS.map((l) => ({ ...l })),
    chatMessages: [
      {
        id: "msg-welcome-v3-2",
        playerName: "מפקדת הביולוגיה",
        text: "ברוכים הבאים למפקדת הביולוגיה PRO (גרסה 3.2)! כל תלמיד מסונכרן בנפרד בענן, יש מפענח גרפים מהיר, ספרינט הפסקה ממוקד ובוחן מיידי עם גיבוי מובנה!",
        pinned: true,
        createdAt: now,
      },
    ],
    liveRooms: [],
    dailyTrapVotes: {},
    settings: {
      players: JSON.stringify(DEFAULT_PLAYERS),
      group_pin: "1234",
      group_pin_enabled: "true",
    },
    siteConfig: {
      ...DEFAULT_SITE_CONFIG,
      featureFlags: { ...DEFAULT_FEATURE_FLAGS },
    },
    nextLeaderboardId: 1,
  };
}

function isBadCachedExamText(txt?: string): boolean {
  if (!txt || txt.trim().length < 100) return true;
  return /mime\s*type|לא צורף קובץ|איני יכול לנתח|לא ניתן לנתח/i.test(txt);
}

function normalizeCurriculumConfig(raw?: Partial<CurriculumConfig>): CurriculumConfig {
  const validOrder: CurriculumConfig["courseOrder"] = [];
  if (Array.isArray(raw?.courseOrder)) {
    for (const c of raw.courseOrder) {
      if ((c === "cell" || c === "human" || c === "ecology" || c === "deepening") && !validOrder.includes(c)) {
        validOrder.push(c);
      }
    }
  }
  for (const c of DEFAULT_CURRICULUM_CONFIG.courseOrder) {
    if (!validOrder.includes(c)) validOrder.push(c);
  }
  const selectedDeepening =
    raw?.selectedDeepening === "microbes" || raw?.selectedDeepening === "comparative_physiology"
      ? raw.selectedDeepening
      : "gene_regulation";
  const activeCourseId =
    raw?.activeCourseId === "human" || raw?.activeCourseId === "ecology" || raw?.activeCourseId === "deepening"
      ? raw.activeCourseId
      : validOrder[0] || "cell";

  return {
    courseOrder: validOrder,
    selectedDeepening,
    activeCourseId,
    targetBagrutYear:
      typeof raw?.targetBagrutYear === "string" && raw.targetBagrutYear.trim()
        ? raw.targetBagrutYear
        : DEFAULT_CURRICULUM_CONFIG.targetBagrutYear,
    targetBagrutDateIso:
      typeof raw?.targetBagrutDateIso === "string" && raw.targetBagrutDateIso.trim()
        ? raw.targetBagrutDateIso
        : DEFAULT_CURRICULUM_CONFIG.targetBagrutDateIso,
    busyExamShield: Boolean(raw?.busyExamShield),
  };
}

function normalizeAndBackfill(parsed: Partial<DbSchema>): { db: DbSchema; mutated: boolean } {
  const rawSite = parsed.siteConfig && typeof parsed.siteConfig === "object" ? parsed.siteConfig : undefined;
  const rawFlags =
    rawSite?.featureFlags && typeof rawSite.featureFlags === "object" ? rawSite.featureFlags : undefined;

  const isPreV31 =
    !rawSite ||
    (rawSite.version !== "3.1" &&
      rawSite.version !== "3.2" &&
      rawSite.version !== "3.3" &&
      rawSite.version !== "3.4" &&
      rawSite.version !== "3.4.5" &&
      rawSite.version !== "3.4.6" &&
      rawSite.version !== "3.5.0" &&
      rawSite.version !== "3.6.0" &&
      rawSite.version !== "3.6.1" &&
      rawSite.version !== "3.6.5" &&
      rawSite.version !== "3.6.6" &&
      rawSite.version !== "3.7.0" &&
      rawSite.version !== "3.7.5" &&
      rawSite.version !== "3.8.0" &&
      rawSite.version !== "3.8.1" &&
      rawSite.version !== "3.9.0" &&
      rawSite.version !== "3.9.5" &&
      rawSite.version !== "4.0.0");
  const isVersionUpgrade = !rawSite || rawSite.version !== "4.0.0";

  const siteConfig: SiteConfig = {
    title: typeof rawSite?.title === "string" && rawSite.title.trim() ? rawSite.title : DEFAULT_SITE_CONFIG.title,
    subtitle:
      typeof rawSite?.subtitle === "string" && rawSite.subtitle.trim()
        ? rawSite.subtitle
        : DEFAULT_SITE_CONFIG.subtitle,
    announcement: typeof rawSite?.announcement === "string" ? rawSite.announcement : "",
    welcomeMessage:
      typeof rawSite?.welcomeMessage === "string" && rawSite.welcomeMessage.trim()
        ? rawSite.welcomeMessage
        : DEFAULT_SITE_CONFIG.welcomeMessage,
    accentColor: rawSite?.accentColor || DEFAULT_SITE_CONFIG.accentColor,
    version: "4.0.0",
    defaultAiEngine:
      rawSite?.defaultAiEngine === "groq" || rawSite?.defaultAiEngine === "gemini"
        ? rawSite.defaultAiEngine
        : "puter",
    aiSystemPrompt: typeof rawSite?.aiSystemPrompt === "string" ? rawSite.aiSystemPrompt : "",
    customTechFaq: typeof rawSite?.customTechFaq === "string" ? rawSite.customTechFaq : "",
    featureFlags: {
      chat: rawFlags?.chat ?? true,
      labs: rawFlags?.labs ?? true,
      leaderboard: rawFlags?.leaderboard ?? true,
      guyAiMocks: rawFlags?.guyAiMocks ?? true,
      liveRooms: rawFlags?.liveRooms ?? true,
      dailyTrap: rawFlags?.dailyTrap ?? true,
    },
  };

  const curriculumConfig = normalizeCurriculumConfig(parsed.curriculumConfig);

  const rawSchedule = Array.isArray(parsed.schedule) ? parsed.schedule : [];
  const hasV31Schedule =
    !isPreV31 &&
    rawSchedule.length > 0 &&
    rawSchedule.some((m) => m.id === "nehora-v3-human" || m.id === "nehora-v3-bagrut-marathon");

  const schedule = hasV31Schedule
    ? rawSchedule
    : buildDynamicScheduleFromOrder(curriculumConfig, rawSchedule);

  const now = new Date().toISOString();
  const rawSubs = Array.isArray(parsed.subchapterProgress) ? parsed.subchapterProgress : [];
  const migratedSubs: SubchapterProgressEntry[] = (rawSubs.length > 0 ? rawSubs : buildInitialSubchapters(now)).map((sp) => {
    const mapped = LEGACY_SUBCHAPTER_MAP[sp.subchapterId];
    return mapped ? { ...sp, subchapterId: mapped } : sp;
  });

  // Rebuilt Weekly Routine: upgrade old <v3.1 non-custom templates to Tue 120m / Wed 60m / Thu 90m
  const rawRoutine = parsed.weeklyRoutine;
  const shouldKeepExistingRoutine =
    rawRoutine &&
    Array.isArray(rawRoutine.slots) &&
    rawRoutine.slots.length > 0 &&
    (!isPreV31 || rawRoutine.templateId === "custom");

  const weeklyRoutine: WeeklyRoutineConfig = shouldKeepExistingRoutine
    ? rawRoutine!
    : {
        templateId: WEEKLY_ROUTINE_TEMPLATES.group.templateId,
        slots: WEEKLY_ROUTINE_TEMPLATES.group.slots.map((s) => ({
          ...s,
          blocks: s.blocks.map((b) => ({ ...b })),
        })),
      };

  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
  let questionsMigrated = false;
  const questions = rawQuestions.map((q) => {
    const seedMatch = SEED_QUESTIONS.find((sq) => sq.id === q.id);
    if (seedMatch && (q.unitId !== seedMatch.unitId || q.subchapterId !== seedMatch.subchapterId)) {
      questionsMigrated = true;
      return { ...q, unitId: seedMatch.unitId, subchapterId: seedMatch.subchapterId };
    }
    if (LEGACY_UNIT_MAP[q.unitId] || (q.subchapterId && LEGACY_SUBCHAPTER_MAP[q.subchapterId])) {
      questionsMigrated = true;
      const mappedSub = q.subchapterId ? (LEGACY_SUBCHAPTER_MAP[q.subchapterId] ?? q.subchapterId) : undefined;
      return {
        ...q,
        unitId: LEGACY_UNIT_MAP[q.unitId] ?? q.unitId,
        subchapterId: mappedSub,
      };
    }
    return q;
  });

  const rawUnitProgress = Array.isArray(parsed.unitProgress) ? parsed.unitProgress : [];
  const unitProgress = rawUnitProgress.map((up) =>
    LEGACY_UNIT_MAP[up.unitId] ? { ...up, unitId: LEGACY_UNIT_MAP[up.unitId] } : up
  );

  const rawSummaries = Array.isArray(parsed.summaries) ? parsed.summaries : [];
  const summaries = rawSummaries.map((sm) =>
    LEGACY_UNIT_MAP[sm.unitId]
      ? {
          ...sm,
          unitId: LEGACY_UNIT_MAP[sm.unitId],
          subchapterId: sm.subchapterId ? (LEGACY_SUBCHAPTER_MAP[sm.subchapterId] ?? sm.subchapterId) : undefined,
        }
      : sm
  );

  const rawFlashcards = Array.isArray(parsed.flashcards) ? parsed.flashcards : [];
  const flashcards = rawFlashcards.map((fc) => {
    const seedMatch = SEED_FLASHCARDS.find((sfc) => sfc.id === fc.id);
    if (seedMatch && (fc.unitId !== seedMatch.unitId || fc.subchapterId !== seedMatch.subchapterId)) {
      questionsMigrated = true;
      return {
        ...fc,
        unitId: seedMatch.unitId,
        subchapterId: seedMatch.subchapterId,
        term: seedMatch.term,
        definition: seedMatch.definition,
        tip: seedMatch.tip,
      };
    }
    if (LEGACY_UNIT_MAP[fc.unitId]) {
      questionsMigrated = true;
      return { ...fc, unitId: LEGACY_UNIT_MAP[fc.unitId] };
    }
    return fc;
  });

  const rawRooms = Array.isArray(parsed.liveRooms) ? parsed.liveRooms : [];
  const liveRooms = rawRooms.map((r) =>
    LEGACY_UNIT_MAP[r.unitId] ? { ...r, unitId: LEGACY_UNIT_MAP[r.unitId] } : r
  );

  const db: DbSchema = {
    questions,
    unitProgress,
    subchapterProgress: migratedSubs,
    wrongBank: Array.isArray(parsed.wrongBank) ? parsed.wrongBank : [],
    leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard : [],
    summaries,
    exams: Array.isArray(parsed.exams) ? parsed.exams : [],
    flashcards,
    flashProgress: Array.isArray(parsed.flashProgress) ? parsed.flashProgress : [],
    curriculumConfig,
    schedule,
    weeklyRoutine,
    studyLogs: Array.isArray(parsed.studyLogs) ? parsed.studyLogs : [],
    errorReasons: parsed.errorReasons && typeof parsed.errorReasons === "object" ? parsed.errorReasons : {},
    playerStages: parsed.playerStages && typeof parsed.playerStages === "object" ? parsed.playerStages : {},
    studySession: parsed.studySession || null,
    customUnits: Array.isArray(parsed.customUnits) ? parsed.customUnits : undefined,
    guyAiLinks:
      Array.isArray(parsed.guyAiLinks) && parsed.guyAiLinks.length > 0
        ? parsed.guyAiLinks
        : DEFAULT_GUYAI_LINKS.map((l) => ({ ...l })),
    chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
    liveRooms,
    dailyTrapVotes:
      parsed.dailyTrapVotes && typeof parsed.dailyTrapVotes === "object" ? parsed.dailyTrapVotes : {},
    settings: parsed.settings && typeof parsed.settings === "object" ? parsed.settings : {},
    siteConfig,
    nextLeaderboardId:
      typeof parsed.nextLeaderboardId === "number" && parsed.nextLeaderboardId > 0
        ? parsed.nextLeaderboardId
        : (Array.isArray(parsed.leaderboard) ? parsed.leaderboard.length : 0) + 1,
  };

  let mutated =
    isVersionUpgrade ||
    rawSubs.length === 0 ||
    !parsed.weeklyRoutine ||
    !parsed.curriculumConfig ||
    !Array.isArray(parsed.studyLogs) ||
    questionsMigrated;

  // Clear any bad cached AI exam analysis/solution outputs (e.g. MIME type refusals)
  for (const ex of db.exams) {
    if (ex.analysis && isBadCachedExamText(ex.analysis)) {
      delete ex.analysis;
      mutated = true;
    }
    if (ex.solution && isBadCachedExamText(ex.solution)) {
      delete ex.solution;
      mutated = true;
    }
  }

  const existingIds = new Set(db.questions.map((q) => q.id));
  for (const sq of SEED_QUESTIONS) {
    if (!existingIds.has(sq.id)) {
      db.questions.push({
        id: sq.id,
        unitId: sq.unitId,
        subchapterId: sq.subchapterId,
        skill: sq.skill,
        question: sq.question,
        options: [...sq.options],
        correctIndex: sq.correctIndex,
        explanation: sq.explanation,
        difficulty: sq.difficulty,
        source: "seed",
        flagged: false,
        createdAt: now,
      });
      mutated = true;
    }
  }

  const existingFc = new Set(db.flashcards.map((c) => c.id));
  for (const fc of SEED_FLASHCARDS) {
    if (!existingFc.has(fc.id)) {
      db.flashcards.push({ ...fc });
      mutated = true;
    }
  }

  if (!db.settings.players) {
    db.settings.players = JSON.stringify(DEFAULT_PLAYERS);
    mutated = true;
  } else if (db.settings.migrated_players_348 !== "1") {
    try {
      const parsed = JSON.parse(db.settings.players);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .map((p) => String(p).trim())
          .filter((p) => p && p !== "יהודה קפלן");
        db.settings.players = JSON.stringify(cleaned.length > 0 ? cleaned : DEFAULT_PLAYERS);
      }
    } catch {
      db.settings.players = JSON.stringify(DEFAULT_PLAYERS);
    }
    db.settings.migrated_players_348 = "1";
    mutated = true;
  }
  if (!db.settings.group_pin) {
    db.settings.group_pin = "1234";
    mutated = true;
  }
  if (db.settings.migrated_players_350 !== "1") {
    const isYehuda = (name: string) => name.trim() === "יהודה קפלן" || name.trim() === "יהודה";
    if (Array.isArray(db.schedule)) {
      for (const ms of db.schedule) {
        if (Array.isArray(ms.completedBy)) {
          const filtered = ms.completedBy.filter((n) => !isYehuda(String(n || "")));
          if (filtered.length !== ms.completedBy.length) {
            ms.completedBy = filtered;
            mutated = true;
          }
        }
      }
    }
    if (Array.isArray(db.subchapterProgress)) {
      const before = db.subchapterProgress.length;
      db.subchapterProgress = db.subchapterProgress.filter((s) => !isYehuda(String(s.playerName || "")));
      if (db.subchapterProgress.length !== before) mutated = true;
    }
    db.settings.migrated_players_350 = "1";
    mutated = true;
  }

  return { db, mutated };
}

export function getPlayersList(db?: DbSchema): string[] {
  const source = db ?? readDb();
  try {
    const parsed = JSON.parse(source.settings.players || "[]");
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((p) => String(p).trim()).filter(Boolean);
    }
  } catch {
    // fallback
  }
  return [...DEFAULT_PLAYERS];
}

export function getCurriculumUnits(db?: DbSchema): CurriculumUnit[] {
  const source = db ?? readDb();
  if (Array.isArray(source.customUnits) && source.customUnits.length > 0) {
    return source.customUnits;
  }
  return getOrderedUnits(source.curriculumConfig);
}

// ============================================================================
// v3.2 — Per-player cloud rows (race-condition fix)
// Shared content lives in biohq_state id="main"; each student's personal data
// lives in its own row id="player:<name>". Same table, no SQL migration needed.
// ============================================================================

const PLAYER_ROW_PREFIX = "player:";
const PLAYER_ARRAY_KEYS = [
  "unitProgress",
  "subchapterProgress",
  "wrongBank",
  "studyLogs",
  "flashProgress",
  "leaderboard",
] as const;
type PlayerArrayKey = (typeof PLAYER_ARRAY_KEYS)[number];

export interface PlayerStateRow {
  playerName: string;
  unitProgress: UnitProgressEntry[];
  subchapterProgress: SubchapterProgressEntry[];
  wrongBank: WrongBankEntry[];
  studyLogs: DailyStudyLog[];
  flashProgress: FlashProgressEntry[];
  leaderboard: LeaderboardEntry[];
  errorReasons?: Record<ErrorReasonKey, number>;
  currentStage?: PlayerStageEntry;
}

/** JSON of each cloud row as last read/written — lets us upsert only rows that actually changed. */
const lastCloudJson = new Map<string, string>();

function playerRowId(playerName: string): string {
  return `${PLAYER_ROW_PREFIX}${playerName}`;
}

function collectPlayerNames(db: DbSchema): string[] {
  const names = new Set<string>(getPlayersList(db));
  for (const key of PLAYER_ARRAY_KEYS) {
    const arr = (db[key] || []) as Array<{ playerName?: string }>;
    for (const e of arr) if (e?.playerName) names.add(e.playerName);
  }
  for (const n of Object.keys(db.errorReasons || {})) names.add(n);
  for (const n of Object.keys(db.playerStages || {})) names.add(n);
  return Array.from(names);
}

function extractPlayerRow(db: DbSchema, playerName: string): PlayerStateRow {
  const pick = <K extends PlayerArrayKey>(key: K) =>
    ((db[key] || []) as Array<{ playerName: string }>).filter((e) => e.playerName === playerName) as DbSchema[K];
  return {
    playerName,
    unitProgress: pick("unitProgress"),
    subchapterProgress: pick("subchapterProgress"),
    wrongBank: pick("wrongBank"),
    studyLogs: pick("studyLogs"),
    flashProgress: pick("flashProgress"),
    leaderboard: pick("leaderboard"),
    errorReasons: db.errorReasons?.[playerName],
    currentStage: db.playerStages?.[playerName],
  };
}

/** Shared ("main") payload — identical to the DB minus all personal player data. */
function buildMainPayload(db: DbSchema): DbSchema {
  const main: DbSchema = { ...db, errorReasons: {}, playerStages: {} };
  for (const key of PLAYER_ARRAY_KEYS) {
    (main as unknown as Record<string, unknown[]>)[key] = [];
  }
  return main;
}

/** Merge per-player rows over the main payload (player rows win; legacy data in main is kept as fallback). */
function mergePlayerRows(main: Partial<DbSchema>, rows: PlayerStateRow[]): Partial<DbSchema> {
  const merged: Partial<DbSchema> = { ...main };
  const rowPlayers = new Set(rows.map((r) => r.playerName));
  for (const key of PLAYER_ARRAY_KEYS) {
    const legacy = ((main[key] || []) as Array<{ playerName: string }>).filter(
      (e) => !rowPlayers.has(e.playerName)
    );
    const fromRows = rows.flatMap((r) => (Array.isArray(r[key]) ? (r[key] as Array<{ playerName: string }>) : []));
    (merged as Record<string, unknown>)[key] = [...legacy, ...fromRows];
  }
  const reasons: Record<string, Record<ErrorReasonKey, number>> = { ...(main.errorReasons || {}) };
  const stages: Record<string, PlayerStageEntry> = { ...(main.playerStages || {}) };
  for (const r of rows) {
    if (r.errorReasons) reasons[r.playerName] = r.errorReasons;
    if (r.currentStage) stages[r.playerName] = r.currentStage;
  }
  merged.errorReasons = reasons;
  merged.playerStages = stages;
  // keep the leaderboard and study logs chronologically ordered after merge
  if (Array.isArray(merged.leaderboard)) {
    merged.leaderboard.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }
  if (Array.isArray(merged.studyLogs)) {
    merged.studyLogs.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
  return merged;
}

async function writeCloudDiff(db: DbSchema): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  let allOk = true;
  // 1) personal rows first (so legacy data moved out of "main" is never lost)
  for (const name of collectPlayerNames(db)) {
    const id = playerRowId(name);
    const row = extractPlayerRow(db, name);
    const json = JSON.stringify(row);
    if (lastCloudJson.get(id) === json) continue;
    const isEmpty =
      PLAYER_ARRAY_KEYS.every((k) => (row[k] as unknown[]).length === 0) && !row.errorReasons && !row.currentStage;
    if (isEmpty && !lastCloudJson.has(id)) continue;
    if (await upsertStateRow(id, row, 2)) {
      lastCloudJson.set(id, json);
    } else {
      allOk = false;
      console.error(`[db] Failed to persist player row ${id} to Supabase`);
    }
  }
  // 2) shared content row
  const main = buildMainPayload(db);
  const mainJson = JSON.stringify(main);
  if (lastCloudJson.get("main") !== mainJson) {
    if (await upsertStateRow("main", main, 2)) {
      lastCloudJson.set("main", mainJson);
    } else {
      allOk = false;
      console.error("[db] Failed to persist main row to Supabase");
    }
  }
  return allOk;
}

function writeLocalDiskSafe(db: DbSchema) {
  try {
    ensureDirectories();
    const tmpPath = `${DB_JSON_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf-8");
    fs.renameSync(tmpPath, DB_JSON_PATH);
  } catch {
    // Non-fatal on serverless EROFS; memory cache + Supabase hold the state
  }
}

export function writeDb(db: DbSchema): void {
  memoryDbCache = db;
  writeLocalDiskSafe(db);
  if (isSupabaseConfigured()) {
    void writeCloudDiff(db);
  }
}

export async function writeDbAsync(db: DbSchema): Promise<void> {
  memoryDbCache = db;
  writeLocalDiskSafe(db);
  if (isSupabaseConfigured()) {
    const ok = await writeCloudDiff(db);
    if (!ok) {
      throw new Error("שמירה לאחסון החיצוני (Supabase) נכשלה — נסה שוב בעוד רגע.");
    }
  }
}

export function readDb(): DbSchema {
  if (IS_VERCEL && memoryDbCache) {
    return memoryDbCache;
  }

  ensureDirectories();
  if (!fs.existsSync(DB_JSON_PATH)) {
    const initial = createInitialSeedDb();
    memoryDbCache = initial;
    writeLocalDiskSafe(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(DB_JSON_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DbSchema>;
    const { db, mutated } = normalizeAndBackfill(parsed);
    memoryDbCache = db;
    if (mutated) writeDb(db);
    return db;
  } catch {
    const fallback = createInitialSeedDb();
    memoryDbCache = fallback;
    writeLocalDiskSafe(fallback);
    return fallback;
  }
}

/** Async cloud-first DB read: merges biohq_state "main" + every "player:<name>" row. */
export async function readDbAsync(): Promise<DbSchema> {
  if (isSupabaseConfigured()) {
    const [mainRes, playerRows] = await Promise.all([
      loadStateRowWithStatus<Partial<DbSchema>>("main"),
      listStateRows<PlayerStateRow>(PLAYER_ROW_PREFIX),
    ]);
    if (mainRes.status === "ok" && mainRes.data && typeof mainRes.data === "object") {
      const cloudMain = mainRes.data;
      const rows = playerRows
        .map((r) => ({ ...r.payload, playerName: r.payload?.playerName || r.id.slice(PLAYER_ROW_PREFIX.length) }))
        .filter((r) => r.playerName);
      lastCloudJson.clear();
      lastCloudJson.set("main", JSON.stringify(cloudMain));
      for (const r of playerRows) lastCloudJson.set(r.id, JSON.stringify(r.payload));
      const { db, mutated } = normalizeAndBackfill(mergePlayerRows(cloudMain, rows));
      memoryDbCache = db;
      writeLocalDiskSafe(db);
      if (mutated) await writeCloudDiff(db);
      return db;
    }
    if (mainRes.status === "not_found") {
      // Truly uninitialized cloud DB — seed once
      const localOrSeed = readDb();
      await writeCloudDiff(localOrSeed);
      return localOrSeed;
    }
    // Transient Supabase error: NEVER overwrite cloud with seed/stale local!
    console.error("[db] readDbAsync: Supabase read failed; returning safe cache without overwriting cloud.");
    if (memoryDbCache) return memoryDbCache;
    return readDb();
  }
  return readDb();
}

export function updateDb<T>(mutator: (db: DbSchema) => T): T {
  const db = readDb();
  const result = mutator(db);
  writeDb(db);
  return result;
}

/** Async cloud-first atomic mutation (awaits Supabase upsert so Vercel serverless never drops writes). */
export async function updateDbAsync<T>(mutator: (db: DbSchema) => T): Promise<T> {
  const db = await readDbAsync();
  const result = mutator(db);
  await writeDbAsync(db);
  return result;
}

/**
 * Mutate ONLY one student's personal data. In cloud mode only that student's row
 * (`player:<name>`) is written, so friends practicing at the same time never overwrite each other.
 * The mutator receives the full merged DB (read-only for shared content) + the normalized player name.
 */
export async function updatePlayerStateAsync<T>(
  rawPlayerName: unknown,
  mutator: (db: DbSchema, playerName: string) => T
): Promise<T> {
  const db = await readDbAsync();
  const playerName = normalizePlayer(rawPlayerName, getPlayersList(db));
  const result = mutator(db, playerName);
  memoryDbCache = db;
  writeLocalDiskSafe(db);
  if (isSupabaseConfigured()) {
    const id = playerRowId(playerName);
    const row = extractPlayerRow(db, playerName);
    const ok = await upsertStateRow(id, row, 2);
    if (ok) {
      lastCloudJson.set(id, JSON.stringify(row));
    } else {
      throw new Error("שמירת התקדמות לאחסון החיצוני (Supabase) נכשלה.");
    }
  }
  return result;
}

export function getSetting(key: string): string | null {
  const db = readDb();
  return key in db.settings ? db.settings[key] : null;
}

export async function getSettingAsync(key: string): Promise<string | null> {
  const db = await readDbAsync();
  return key in db.settings ? db.settings[key] : null;
}

export function setSetting(key: string, value: string): void {
  updateDb((db) => {
    db.settings[key] = value;
  });
}

// ============================================================================
// Snapshots — local ./data/snapshots, or biohq_state id="snapshots" in the cloud
// ============================================================================

export interface SnapshotMeta {
  id: string;
  name: string;
  createdAt: string;
  questionsCount: number;
  flashcardsCount: number;
}

interface SnapshotFile {
  id: string;
  name: string;
  createdAt: string;
  db: DbSchema;
}

const MAX_CLOUD_SNAPSHOTS = 8;

function toMeta(s: { id: string; name: string; createdAt: string; db?: Partial<DbSchema> }): SnapshotMeta {
  return {
    id: s.id,
    name: s.name,
    createdAt: s.createdAt,
    questionsCount: Array.isArray(s.db?.questions) ? s.db!.questions.length : 0,
    flashcardsCount: Array.isArray(s.db?.flashcards) ? s.db!.flashcards.length : 0,
  };
}

async function loadCloudSnapshots(): Promise<SnapshotFile[]> {
  const payload = await loadStateRow<{ items?: SnapshotFile[] }>("snapshots");
  return Array.isArray(payload?.items) ? payload!.items.filter((s) => s?.id && s?.db) : [];
}

export function listSnapshots(): SnapshotMeta[] {
  ensureDirectories();
  try {
    const files = fs.readdirSync(SNAPSHOTS_DIR).filter((f) => f.endsWith(".json"));
    const items: SnapshotMeta[] = [];
    for (const f of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(SNAPSHOTS_DIR, f), "utf-8")) as {
          id?: string;
          name?: string;
          createdAt?: string;
          db?: Partial<DbSchema>;
        };
        if (parsed.id && parsed.name && parsed.createdAt) {
          items.push(toMeta({ id: parsed.id, name: parsed.name, createdAt: parsed.createdAt, db: parsed.db }));
        }
      } catch {
        // ignore corrupted
      }
    }
    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch {
    return [];
  }
}

export async function listSnapshotsAsync(): Promise<SnapshotMeta[]> {
  if (!isSupabaseConfigured()) return listSnapshots();
  const items = await loadCloudSnapshots();
  return items.map(toMeta).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function saveSnapshotAsync(name: string): Promise<SnapshotMeta> {
  const db = await readDbAsync();
  const id = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  const safeName = name.trim().slice(0, 80) || "גרסה שמורה";
  const file: SnapshotFile = { id, name: safeName, createdAt, db };

  if (isSupabaseConfigured()) {
    const items = await loadCloudSnapshots();
    const next = [file, ...items].slice(0, MAX_CLOUD_SNAPSHOTS);
    await upsertStateRow("snapshots", { items: next });
  }
  try {
    ensureDirectories();
    fs.writeFileSync(path.join(SNAPSHOTS_DIR, `${id}.json`), JSON.stringify(file, null, 2), "utf-8");
  } catch {
    // read-only filesystem (Vercel) — cloud copy is enough
  }
  return toMeta(file);
}

export async function restoreSnapshotAsync(id: string): Promise<boolean> {
  const safeId = path.basename(id).replace(/[^a-zA-Z0-9_-]/g, "");
  let snapDb: DbSchema | null = null;
  if (isSupabaseConfigured()) {
    const found = (await loadCloudSnapshots()).find((s) => s.id === safeId);
    if (found?.db) snapDb = found.db;
  }
  if (!snapDb) {
    const filePath = path.join(SNAPSHOTS_DIR, `${safeId}.json`);
    if (fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8")) as { db?: DbSchema };
        if (parsed?.db) snapDb = parsed.db;
      } catch {
        snapDb = null;
      }
    }
  }
  if (!snapDb || !Array.isArray(snapDb.questions)) return false;
  if (isSupabaseConfigured()) await readDbAsync(); // refresh row hashes before writing the diff
  const { db } = normalizeAndBackfill(snapDb);
  await writeDbAsync(db);
  return true;
}

export async function deleteSnapshotAsync(id: string): Promise<boolean> {
  const safeId = path.basename(id).replace(/[^a-zA-Z0-9_-]/g, "");
  let removed = false;
  if (isSupabaseConfigured()) {
    const items = await loadCloudSnapshots();
    const next = items.filter((s) => s.id !== safeId);
    if (next.length !== items.length) {
      await upsertStateRow("snapshots", { items: next });
      removed = true;
    }
  }
  try {
    const filePath = path.join(SNAPSHOTS_DIR, `${safeId}.json`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      removed = true;
    }
  } catch {
    // ignore
  }
  return removed;
}
