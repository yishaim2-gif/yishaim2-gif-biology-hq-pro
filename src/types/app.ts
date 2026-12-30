import type {
  CourseId,
  CurriculumConfig,
  CurriculumCourse,
  CurriculumSubchapter,
  DeepeningTrackId,
  QuestionSkill,
  ScheduleMilestone,
  WeeklyRoutineConfig,
} from "@/lib/curriculum";

export type { CourseId, DeepeningTrackId };

export type NavTab = "home" | "browser" | "practice" | "summaries" | "tutor" | "chat";

export type AccentPalette = "teal" | "indigo" | "emerald" | "sky" | "rose";

export type ErrorReasonKey = "trap" | "concept" | "graph" | "rushed";

export interface StudySessionState {
  active: boolean;
  startedAt: string;
  durationMinutes: number;
  hostName: string;
  participants: string[];
}

export interface DailyStudyLog {
  id: string;
  playerName: string;
  dateIso: string; // YYYY-MM-DD
  courseId: CourseId;
  unitIds: number[];
  subchapterIds: string[];
  minutesStudied: number;
  summaryText: string;
  confidence: 1 | 2 | 3 | 4 | 5;
  quizScore?: {
    correct: number;
    total: number;
    completedAt: string;
  };
  createdAt: string;
}

export interface FeatureFlags {
  chat: boolean;
  labs: boolean;
  leaderboard: boolean;
  guyAiMocks: boolean;
  liveRooms: boolean;
  dailyTrap: boolean;
}

export interface SiteConfig {
  title: string;
  subtitle: string;
  announcement: string;
  welcomeMessage: string;
  accentColor: AccentPalette;
  version: string;
  defaultAiEngine: "puter" | "groq" | "gemini";
  aiSystemPrompt: string;
  customTechFaq?: string;
  featureFlags: FeatureFlags;
}

export interface GuyAiResource {
  id: string;
  title: string;
  description: string;
  url: string;
  category: "mock" | "bagrut" | "summary";
}

export interface UnitStatus {
  id: number;
  courseId: CourseId;
  title: string;
  shortTitle: string;
  focusTopics: string[];
  subchapters: CurriculumSubchapter[];
  isActiveFocus?: boolean;
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  mastery: number;
  completed: boolean;
}

export interface PlayerStageEntry {
  stageText: string;
  subchapterId?: string;
  unitId?: number;
  courseId?: CourseId;
  updatedAt: string;
}

export interface BootstrapData {
  player: string;
  players: string[];
  playerStage: PlayerStageEntry | null;
  playerStages: Record<string, PlayerStageEntry>;
  courses: CurriculumCourse[];
  curriculumConfig: CurriculumConfig;
  units: UnitStatus[];
  subchapterDoneBy: Record<string, string[]>;
  schedule: ScheduleMilestone[];
  weeklyRoutine: WeeklyRoutineConfig;
  studyLogs: DailyStudyLog[];
  guyAiLinks: GuyAiResource[];
  errorReasons: Record<ErrorReasonKey, number>;
  studySession: StudySessionState | null;
  stats: {
    totalQuestions: number;
    aiGeneratedCount: number;
    wrongBankCount: number;
    summariesCount: number;
    bestSurvivalStreak: number;
  };
  aiConfigured: boolean;
  pinEnabled: boolean;
  hasPinByPlayer?: Record<string, boolean>;
  sessionTimeoutMinutes?: number;
  weeklyGoalTarget?: number;
  storageMode: "supabase" | "local";
  siteConfig: SiteConfig;
}

export interface QuizQuestion {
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

export interface SummaryItem {
  id: string;
  unitId: number;
  subchapterId?: string;
  title: string;
  uploaderName: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  fileUrl: string;
  ingested?: boolean;
}

export interface ChatSharedQuestion {
  id: string;
  unitId: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ChatMessage {
  id: string;
  playerName: string;
  text: string;
  replyToId?: string;
  replyPreview?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  sharedQuestion?: ChatSharedQuestion;
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  createdAt: string;
}

export type ChavrutaStatus = "mastering" | "reviewing" | "needs_help";

export interface LiveRoomParticipant {
  playerName: string;
  score: number;
  answered: number;
  weakUnits: number[];
  wrongQuestionIds?: string[];
  finished: boolean;
  studyStatus?: ChavrutaStatus;
}

export interface LiveRoom {
  id: string;
  title: string;
  hostName: string;
  unitId: number;
  subchapterId?: string;
  pomodoroMode?: "25-5" | "45-10";
  pomodoroStartedAt?: string;
  questionIds: string[];
  participants: LiveRoomParticipant[];
  status: "open" | "closed";
  createdAt: string;
}

export interface LeaderboardData {
  survivalTop: Array<{
    id: number;
    playerName: string;
    streak: number;
    total: number;
    createdAt: string;
  }>;
  recentScores: Array<{
    id: number;
    playerName: string;
    mode: string;
    score: number;
    total: number;
    streak: number;
    unitLabel: string;
    createdAt: string;
  }>;
  playerSummaries: Array<{
    playerName: string;
    totalAnswered: number;
    totalCorrect: number;
    accuracy: number;
    completedUnits: number;
    masteryPct?: number;
    bestStreak?: number;
    stageText?: string;
    cellPercent?: number;
    studyStreakDays?: number;
    weeklyPractices?: number;
    kudosCount?: number;
  }>;
  totalUnits?: number;
  weeklyGoalTarget?: number;
}
