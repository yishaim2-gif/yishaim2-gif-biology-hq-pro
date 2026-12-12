import crypto from "crypto";
import { readDbAsync, updateDbAsync } from "./db";

// Default SHA-256 hex of the developer mode password (can be changed in Super-Admin CMS).
const DEFAULT_ADMIN_PW_HASH = "23a295c8389a93948d4bafd43e8d7854a6ab13c7d15f86a6f972869fc246daa0";
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

let failedAttempts = 0;
let lockedUntil = 0;

export function getLockoutRemainingSeconds(): number {
  const diff = lockedUntil - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

async function getActivePasswordHash(): Promise<string> {
  const db = await readDbAsync();
  const saved = db.settings.admin_pw_hash?.trim();
  return saved && /^[a-f0-9]{64}$/i.test(saved) ? saved : DEFAULT_ADMIN_PW_HASH;
}

export async function setAdminPassword(newPassword: string): Promise<void> {
  const hash = crypto.createHash("sha256").update(newPassword, "utf-8").digest("hex");
  await updateDbAsync((db) => {
    db.settings.admin_pw_hash = hash;
  });
}

export async function verifyAdminPassword(
  password: string
): Promise<{ ok: boolean; lockedSeconds?: number }> {
  const rem = getLockoutRemainingSeconds();
  if (rem > 0) return { ok: false, lockedSeconds: rem };

  const hash = crypto.createHash("sha256").update(password, "utf-8").digest("hex");
  const expectedHex = await getActivePasswordHash();
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expectedHex, "hex");
  const match = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (match) {
    failedAttempts = 0;
    lockedUntil = 0;
    return { ok: true };
  }

  failedAttempts += 1;
  if (failedAttempts >= 5) {
    lockedUntil = Date.now() + 60_000;
    failedAttempts = 0;
    return { ok: false, lockedSeconds: 60 };
  }
  return { ok: false };
}

async function getSigningSecret(): Promise<string> {
  const db = await readDbAsync();
  const existing = db.settings.admin_hmac_secret;
  if (existing && existing.length >= 32) return existing;
  const created = crypto.randomBytes(32).toString("hex");
  await updateDbAsync((d) => {
    d.settings.admin_hmac_secret = created;
  });
  return created;
}

export async function issueAdminToken(): Promise<string> {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  const sig = crypto.createHmac("sha256", await getSigningSecret()).update(exp).digest("hex");
  return `${exp}.${sig}`;
}

export async function verifyAdminToken(token: string | null | undefined): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = crypto.createHmac("sha256", await getSigningSecret()).update(expStr).digest("hex");
  try {
    const a = Buffer.from(sigHex, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function requireAdmin(req: Request): Promise<boolean> {
  const token = req.headers.get("x-admin-token");
  return verifyAdminToken(token);
}
