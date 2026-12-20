"use client";

/**
 * Per-player Auto-Save + Pause & Resume session store in localStorage.
 * Covers: Bagrut Simulator / Mini / Unit / Adaptive Mock, Sprint / Practice, X-Ray Open Grader, and SM-2 Flashcards.
 */

export type SavedSessionKind = "simulator" | "practice" | "xray" | "flashcards";

export interface SavedSessionMeta<T = Record<string, unknown>> {
  kind: SavedSessionKind;
  player: string;
  label: string;
  subtitle?: string;
  paused: boolean;
  progressPct?: number;
  secondsLeft?: number;
  updatedAt: string;
  payload: T;
}

export const SESSION_CHANGED_EVENT = "biohq-session-changed";
const KEY_PREFIX = "biohq_session_v1:";

function makeKey(player: string, kind: SavedSessionKind): string {
  return `${KEY_PREFIX}${player}:${kind}`;
}

export function saveSession<T>(meta: Omit<SavedSessionMeta<T>, "updatedAt">): void {
  if (typeof window === "undefined" || !meta.player) return;
  const full: SavedSessionMeta<T> = {
    ...meta,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(makeKey(meta.player, meta.kind), JSON.stringify(full));
    window.dispatchEvent(new CustomEvent(SESSION_CHANGED_EVENT, { detail: { player: meta.player, kind: meta.kind } }));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSession<T>(player: string, kind: SavedSessionKind): SavedSessionMeta<T> | null {
  if (typeof window === "undefined" || !player) return null;
  try {
    const raw = localStorage.getItem(makeKey(player, kind));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSessionMeta<T>;
    if (!parsed || typeof parsed !== "object" || !parsed.payload) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession(player: string, kind: SavedSessionKind): void {
  if (typeof window === "undefined" || !player) return;
  try {
    localStorage.removeItem(makeKey(player, kind));
    window.dispatchEvent(new CustomEvent(SESSION_CHANGED_EVENT, { detail: { player, kind } }));
  } catch {
    // ignore
  }
}

export function listSavedSessions(player: string): SavedSessionMeta[] {
  const kinds: SavedSessionKind[] = ["simulator", "practice", "xray", "flashcards"];
  const list: SavedSessionMeta[] = [];
  for (const kind of kinds) {
    const s = loadSession<Record<string, unknown>>(player, kind);
    if (s) list.push(s);
  }
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function formatRemainingClock(sec?: number): string {
  if (typeof sec !== "number" || !Number.isFinite(sec) || sec < 0) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
