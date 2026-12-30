import { isSupabaseConfigured, loadStateRowWithStatus, upsertStateRow } from "./supabase";
import { readDbAsync, updateDbAsync } from "./db";
import { isPbkdf2Hash } from "./web-crypto";

/**
 * Dedicated isolated Supabase row (`biohq_state` id="auth_pins_v1") for all user PINs,
 * lockouts, session timeout policy, session revocation epoch, and last-login metadata.
 *
 * Isolating this from the shared `main` row eliminates race conditions where concurrent
 * study logs, AI quota tracking, or CMS updates could overwrite another student's password.
 */

export const AUTH_ROW_ID = "auth_pins_v1";
export const DEFAULT_SESSION_TIMEOUT_MINUTES = 30;
export const MIN_SESSION_TIMEOUT_MINUTES = 5;
export const MAX_SESSION_TIMEOUT_MINUTES = 240;

export interface PinLockEntry {
  attempts: number;
  lockedUntil: number;
}

export interface AuthSecurityStore {
  version: 1;
  userPins: Record<string, string>;
  lockouts: Record<string, PinLockEntry>;
  lastLoginAt: Record<string, string>;
  sessionTimeoutMinutes: number;
  sessionEpoch: number;
  updatedAt: string;
}

function emptyStore(): AuthSecurityStore {
  return {
    version: 1,
    userPins: {},
    lockouts: {},
    lastLoginAt: {},
    sessionTimeoutMinutes: DEFAULT_SESSION_TIMEOUT_MINUTES,
    sessionEpoch: 1,
    updatedAt: new Date().toISOString(),
  };
}

function safeParseMap<T>(raw?: string): Record<string, T> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, T>)
      : {};
  } catch {
    return {};
  }
}

export function isValidPinHash(val: unknown): val is string {
  return typeof val === "string" && (isPbkdf2Hash(val) || /^[a-f0-9]{64}$/i.test(val));
}

export function clampSessionTimeout(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_SESSION_TIMEOUT_MINUTES;
  return Math.max(MIN_SESSION_TIMEOUT_MINUTES, Math.min(MAX_SESSION_TIMEOUT_MINUTES, n));
}

function normalizeStore(raw: Partial<AuthSecurityStore> | null | undefined): AuthSecurityStore {
  const base = emptyStore();
  if (!raw || typeof raw !== "object") return base;
  const userPins: Record<string, string> = {};
  if (raw.userPins && typeof raw.userPins === "object") {
    for (const [k, v] of Object.entries(raw.userPins)) {
      if (k && isValidPinHash(v)) userPins[k] = v;
    }
  }
  const lockouts: Record<string, PinLockEntry> = {};
  if (raw.lockouts && typeof raw.lockouts === "object") {
    for (const [k, v] of Object.entries(raw.lockouts)) {
      if (k && v && typeof v === "object") {
        lockouts[k] = {
          attempts: Math.max(0, Number(v.attempts) || 0),
          lockedUntil: Math.max(0, Number(v.lockedUntil) || 0),
        };
      }
    }
  }
  const lastLoginAt: Record<string, string> = {};
  if (raw.lastLoginAt && typeof raw.lastLoginAt === "object") {
    for (const [k, v] of Object.entries(raw.lastLoginAt)) {
      if (k && typeof v === "string" && v) lastLoginAt[k] = v;
    }
  }
  return {
    version: 1,
    userPins,
    lockouts,
    lastLoginAt,
    sessionTimeoutMinutes: clampSessionTimeout(raw.sessionTimeoutMinutes),
    sessionEpoch: Math.max(1, Math.round(Number(raw.sessionEpoch) || 1)),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt,
  };
}

let memoryAuthCache: AuthSecurityStore | null = null;

/**
 * Reads the authoritative auth store. Merges any legacy PINs from `db.settings.user_pins`
 * automatically so upgrading from v3.8.x never loses a single user's password!
 */
export async function readAuthStoreAsync(): Promise<AuthSecurityStore> {
  if (isSupabaseConfigured()) {
    const res = await loadStateRowWithStatus<Partial<AuthSecurityStore>>(AUTH_ROW_ID);
    if (res.status === "ok") {
      const store = normalizeStore(res.data);
      memoryAuthCache = store;
      return store;
    }
    if (res.status === "error" && memoryAuthCache) {
      return memoryAuthCache;
    }
  }

  // Migrate/read legacy pins stored inside main db.settings
  const db = await readDbAsync();
  const legacyPins = safeParseMap<string>(db.settings.user_pins);
  const legacyLocks = safeParseMap<PinLockEntry>(db.settings.pin_lockouts);
  const legacyTimeout = clampSessionTimeout(db.settings.session_timeout_minutes);
  const legacyEpoch = Math.max(1, Math.round(Number(db.settings.session_epoch) || 1));

  const migrated = normalizeStore({
    userPins: legacyPins,
    lockouts: legacyLocks,
    lastLoginAt: safeParseMap<string>(db.settings.user_last_login),
    sessionTimeoutMinutes: legacyTimeout,
    sessionEpoch: legacyEpoch,
  });

  if (isSupabaseConfigured() && (Object.keys(migrated.userPins).length > 0 || !memoryAuthCache)) {
    // Only write initial auth row if truly missing (not_found)
    const check = await loadStateRowWithStatus<Partial<AuthSecurityStore>>(AUTH_ROW_ID);
    if (check.status === "not_found") {
      await upsertStateRow(AUTH_ROW_ID, migrated);
    }
  }
  memoryAuthCache = migrated;
  return migrated;
}

/**
 * Persists the auth store to BOTH the isolated `auth_pins_v1` Supabase row (throwing on failure
 * when Supabase is configured so callers never lie with HTTP 200!) AND mirrors to local db.
 */
export async function mutateAuthStoreAsync<T>(
  mutator: (store: AuthSecurityStore) => T
): Promise<{ result: T; store: AuthSecurityStore; persistedCloud: boolean }> {
  const store = await readAuthStoreAsync();
  // Clone shallowly to avoid accidental partial mutation on error
  const next: AuthSecurityStore = {
    ...store,
    userPins: { ...store.userPins },
    lockouts: { ...store.lockouts },
    lastLoginAt: { ...store.lastLoginAt },
  };
  const result = mutator(next);
  next.updatedAt = new Date().toISOString();

  let persistedCloud = false;
  if (isSupabaseConfigured()) {
    persistedCloud = await upsertStateRow(AUTH_ROW_ID, next, 3);
    if (!persistedCloud) {
      throw new Error("לא הצלחנו לשמור לאחסון החיצוני (Supabase) כרגע — נסה שוב בעוד רגע.");
    }
  }

  memoryAuthCache = next;

  // Mirror cleanly into main settings for full JSON backup compatibility (non-blocking failure)
  try {
    await updateDbAsync((db) => {
      db.settings.user_pins = JSON.stringify(next.userPins);
      db.settings.pin_lockouts = JSON.stringify(next.lockouts);
      db.settings.user_last_login = JSON.stringify(next.lastLoginAt);
      db.settings.session_timeout_minutes = String(next.sessionTimeoutMinutes);
      db.settings.session_epoch = String(next.sessionEpoch);
    });
  } catch {
    // Cloud auth_pins_v1 already saved atomically above
  }

  return { result, store: next, persistedCloud };
}

export function buildHasPinMap(players: string[], store: AuthSecurityStore): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const p of players) {
    out[p] = isValidPinHash(store.userPins[p]);
  }
  return out;
}

export async function hashUserPinPbkdf2(playerName: string, pin: string): Promise<string> {
  const { hashWithPbkdf2 } = await import("./web-crypto");
  return hashWithPbkdf2(`biohq-pin:${playerName}:${pin}`);
}
