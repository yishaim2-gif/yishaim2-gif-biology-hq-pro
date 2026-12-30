import { readDbAsync, updateDbAsync } from "./db";
import {
  constantTimeEqualBytes,
  hashWithPbkdf2,
  isPbkdf2Hash,
  randomHex,
  sha256Hex,
  signHmacSha256,
  verifyHmacSha256,
  verifyPbkdf2,
} from "./web-crypto";

// Default legacy SHA-256 hex of the developer mode password (auto-upgraded to PBKDF2 on login).
const DEFAULT_ADMIN_PW_HASH = "23a295c8389a93948d4bafd43e8d7854a6ab13c7d15f86a6f972869fc246daa0";
const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes (hardened session policy)
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const ADMIN_COOKIE_NAME = "biohq_admin_session";

interface LockoutState {
  attempts: number;
  lockedUntil: number;
}

function parseLockout(raw?: string): LockoutState {
  if (!raw) return { attempts: 0, lockedUntil: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      attempts: Number.isFinite(parsed.attempts) ? Math.max(0, Number(parsed.attempts)) : 0,
      lockedUntil: Number.isFinite(parsed.lockedUntil) ? Math.max(0, Number(parsed.lockedUntil)) : 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function hexToBytesSimple(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function getLockoutRemainingSeconds(): Promise<number> {
  const db = await readDbAsync();
  const state = parseLockout(db.settings.admin_lockout);
  const diff = state.lockedUntil - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

async function getActivePasswordHash(): Promise<string> {
  const db = await readDbAsync();
  const saved = db.settings.admin_pw_hash?.trim();
  if (saved && (isPbkdf2Hash(saved) || /^[a-f0-9]{64}$/i.test(saved))) {
    return saved;
  }
  return DEFAULT_ADMIN_PW_HASH;
}

export async function setAdminPassword(newPassword: string): Promise<void> {
  const hash = await hashWithPbkdf2(newPassword);
  await updateDbAsync((db) => {
    db.settings.admin_pw_hash = hash;
    db.settings.admin_lockout = JSON.stringify({ attempts: 0, lockedUntil: 0 });
  });
}

export async function verifyAdminPassword(
  password: string
): Promise<{ ok: boolean; lockedSeconds?: number }> {
  const db = await readDbAsync();
  const lock = parseLockout(db.settings.admin_lockout);
  const remMs = lock.lockedUntil - Date.now();
  if (remMs > 0) {
    return { ok: false, lockedSeconds: Math.ceil(remMs / 1000) };
  }

  const expected = await getActivePasswordHash();
  let match = false;
  let shouldUpgrade = false;

  if (isPbkdf2Hash(expected)) {
    match = await verifyPbkdf2(password, expected);
  } else {
    // Legacy SHA-256 verification + transparent PBKDF2 upgrade on success
    const legacyHex = await sha256Hex(password);
    match = constantTimeEqualBytes(hexToBytesSimple(legacyHex), hexToBytesSimple(expected));
    shouldUpgrade = match;
  }

  if (match) {
    const upgradedHash = shouldUpgrade ? await hashWithPbkdf2(password) : "";
    await updateDbAsync((d) => {
      d.settings.admin_lockout = JSON.stringify({ attempts: 0, lockedUntil: 0 });
      if (upgradedHash) d.settings.admin_pw_hash = upgradedHash;
    });
    return { ok: true };
  }

  const nextAttempts = lock.attempts + 1;
  let nextLockedUntil = 0;
  let lockedSeconds: number | undefined;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    nextLockedUntil = Date.now() + LOCKOUT_DURATION_MS;
    lockedSeconds = Math.ceil(LOCKOUT_DURATION_MS / 1000);
  }
  await updateDbAsync((d) => {
    d.settings.admin_lockout = JSON.stringify({
      attempts: nextLockedUntil ? 0 : nextAttempts,
      lockedUntil: nextLockedUntil,
    });
  });

  return lockedSeconds ? { ok: false, lockedSeconds } : { ok: false };
}

export async function getSigningSecret(): Promise<string> {
  const db = await readDbAsync();
  const existing = db.settings.admin_hmac_secret;
  if (existing && existing.length >= 32) return existing;
  const created = randomHex(32);
  await updateDbAsync((d) => {
    d.settings.admin_hmac_secret = created;
  });
  return created;
}

export async function issueAdminToken(): Promise<string> {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  const sig = await signHmacSha256(await getSigningSecret(), `admin:${exp}`);
  return `${exp}.${sig}`;
}

export async function verifyAdminToken(token: string | null | undefined): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const secret = await getSigningSecret();
  // Accept v3.6 scoped `admin:<exp>` signature and legacy `<exp>` signature during transition
  if (await verifyHmacSha256(secret, `admin:${expStr}`, sigHex)) return true;
  return verifyHmacSha256(secret, expStr, sigHex);
}

function readCookieFromHeader(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export async function requireAdmin(req: Request): Promise<boolean> {
  const headerToken = req.headers.get("x-admin-token");
  if (headerToken && (await verifyAdminToken(headerToken))) return true;
  const cookieToken = readCookieFromHeader(req, ADMIN_COOKIE_NAME);
  if (cookieToken && (await verifyAdminToken(cookieToken))) return true;
  return false;
}
