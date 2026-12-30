import { NextRequest, NextResponse } from "next/server";
import { getSigningSecret } from "@/lib/admin";
import {
  buildHasPinMap,
  DEFAULT_SESSION_TIMEOUT_MINUTES,
  mutateAuthStoreAsync,
  readAuthStoreAsync,
} from "@/lib/auth-store";
import { getPlayersList, readDbAsync } from "@/lib/db";
import { formatZodError, pinSetSchema, pinVerifySchema } from "@/lib/validation";
import {
  constantTimeEqualBytes,
  hashWithPbkdf2,
  isPbkdf2Hash,
  sha256Hex,
  signHmacSha256,
  verifyHmacSha256,
  verifyPbkdf2,
} from "@/lib/web-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLAYER_COOKIE_NAME = "biohq_player_session";
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function hexToBytesSimple(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function isHttpsRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://") || process.env.VERCEL === "1";
}

async function verifyLegacyOrPbkdf2Pin(
  playerName: string,
  pin: string,
  stored: string
): Promise<{ ok: boolean; needsUpgrade: boolean }> {
  if (isPbkdf2Hash(stored)) {
    const ok = await verifyPbkdf2(`biohq-pin:${playerName}:${pin}`, stored);
    return { ok, needsUpgrade: false };
  }
  if (/^[a-f0-9]{64}$/i.test(stored)) {
    const legacyHex = await sha256Hex(`biohq-pin:${playerName}:${pin}`);
    const ok = constantTimeEqualBytes(hexToBytesSimple(legacyHex), hexToBytesSimple(stored));
    return { ok, needsUpgrade: ok };
  }
  return { ok: false, needsUpgrade: false };
}

async function hashPinPbkdf2(playerName: string, pin: string): Promise<string> {
  return hashWithPbkdf2(`biohq-pin:${playerName}:${pin}`);
}

async function attachPlayerSessionCookie(
  req: NextRequest,
  res: NextResponse,
  playerName: string,
  timeoutMinutes: number,
  epoch: number
): Promise<void> {
  const ttlMin = Math.max(5, Math.min(240, Math.round(timeoutMinutes || DEFAULT_SESSION_TIMEOUT_MINUTES)));
  const exp = String(Date.now() + ttlMin * 60_000);
  const payload = `${encodeURIComponent(playerName)}.${exp}.${epoch}`;
  const sig = await signHmacSha256(await getSigningSecret(), `player-v2:${payload}`);
  res.cookies.set({
    name: PLAYER_COOKIE_NAME,
    value: `${payload}.${sig}`,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: ttlMin * 60,
  });
}

async function verifyPlayerSessionCookie(
  req: NextRequest,
  expectedEpoch: number
): Promise<{ authenticated: boolean; playerName?: string; remainingMs?: number }> {
  const raw = req.cookies.get(PLAYER_COOKIE_NAME)?.value;
  if (!raw) return { authenticated: false };
  const parts = raw.split(".");
  if (parts.length !== 4) return { authenticated: false };
  const [encodedName, expStr, epochStr, sigHex] = parts;
  const exp = Number(expStr);
  const epoch = Number(epochStr);
  if (!Number.isFinite(exp) || !Number.isFinite(epoch)) return { authenticated: false };
  if (exp <= Date.now()) return { authenticated: false };
  if (epoch !== expectedEpoch) return { authenticated: false };
  const payload = `${encodedName}.${expStr}.${epochStr}`;
  const ok = await verifyHmacSha256(await getSigningSecret(), `player-v2:${payload}`, sigHex);
  if (!ok) return { authenticated: false };
  try {
    const playerName = decodeURIComponent(encodedName);
    return { authenticated: true, playerName, remainingMs: exp - Date.now() };
  } catch {
    return { authenticated: false };
  }
}

export async function GET(req: NextRequest) {
  const action = req.nextUrl.searchParams.get("action") || "";
  const authStore = await readAuthStoreAsync();

  if (action === "session") {
    const session = await verifyPlayerSessionCookie(req, authStore.sessionEpoch);
    return NextResponse.json({
      authenticated: session.authenticated,
      playerName: session.playerName || null,
      remainingMs: session.remainingMs || 0,
      timeoutMinutes: authStore.sessionTimeoutMinutes,
      sessionEpoch: authStore.sessionEpoch,
    });
  }

  const db = await readDbAsync();
  const players = getPlayersList(db);
  return NextResponse.json({
    hasPinByPlayer: buildHasPinMap(players, authStore),
    timeoutMinutes: authStore.sessionTimeoutMinutes,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "");

    if (action === "touch_session") {
      const authStore = await readAuthStoreAsync();
      const session = await verifyPlayerSessionCookie(req, authStore.sessionEpoch);
      if (!session.authenticated || !session.playerName) {
        return NextResponse.json({ ok: false, expired: true }, { status: 401 });
      }
      const res = NextResponse.json({
        ok: true,
        playerName: session.playerName,
        timeoutMinutes: authStore.sessionTimeoutMinutes,
      });
      await attachPlayerSessionCookie(
        req,
        res,
        session.playerName,
        authStore.sessionTimeoutMinutes,
        authStore.sessionEpoch
      );
      return res;
    }

    const [dbRead, authStore] = await Promise.all([readDbAsync(), readAuthStoreAsync()]);
    const players = getPlayersList(dbRead);

    if (action === "verify_pin") {
      const parsed = pinVerifySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, error: formatZodError(parsed.error) }, { status: 400 });
      }
      const { playerName, pin } = parsed.data;
      if (!players.includes(playerName)) {
        return NextResponse.json({ error: "התלמיד/ה אינו מופיע ברשימת הקבוצה." }, { status: 400 });
      }

      const lock = authStore.lockouts[playerName];
      if (lock && lock.lockedUntil > Date.now()) {
        const mins = Math.ceil((lock.lockedUntil - Date.now()) / 60_000);
        return NextResponse.json(
          {
            ok: false,
            error: `הפרופיל ננעל זמנית לאחר ${MAX_PIN_ATTEMPTS} ניסיונות שגויים. נסה שוב בעוד ${mins} דקות או פנה למנהל לאיפוס.`,
          },
          { status: 429 }
        );
      }

      const expected = authStore.userPins[playerName];
      if (!expected) {
        return NextResponse.json({ ok: true, needsPinSetup: true });
      }
      if (!/^\d{4,6}$/.test(pin)) {
        return NextResponse.json({ ok: false, error: "נא להזין קוד אישי בן 4 עד 6 ספרות." }, { status: 400 });
      }

      const check = await verifyLegacyOrPbkdf2Pin(playerName, pin, expected);
      if (!check.ok) {
        const prevAttempts = lock && lock.lockedUntil <= Date.now() ? 0 : lock?.attempts || 0;
        const nextAttempts = prevAttempts + 1;
        const lockedUntil = nextAttempts >= MAX_PIN_ATTEMPTS ? Date.now() + PIN_LOCKOUT_MS : 0;
        await mutateAuthStoreAsync((store) => {
          store.lockouts[playerName] = {
            attempts: lockedUntil ? 0 : nextAttempts,
            lockedUntil,
          };
        }).catch(() => undefined);
        if (lockedUntil) {
          return NextResponse.json(
            {
              ok: false,
              error: `יותר מדי ניסיונות שגויים. הפרופיל ננעל ל-15 דקות או פנה למנהל לאיפוס.`,
            },
            { status: 429 }
          );
        }
        return NextResponse.json(
          {
            ok: false,
            error: `קוד אישי שגוי (${nextAttempts}/${MAX_PIN_ATTEMPTS}). נסה שוב או פנה למנהל לאיפוס.`,
          },
          { status: 401 }
        );
      }

      // Reset lockout, record last login, and seamlessly upgrade legacy SHA-256 hash to PBKDF2
      const upgradedHash = check.needsUpgrade ? await hashPinPbkdf2(playerName, pin) : "";
      const { store: nextStore } = await mutateAuthStoreAsync((store) => {
        delete store.lockouts[playerName];
        if (upgradedHash) store.userPins[playerName] = upgradedHash;
        store.lastLoginAt[playerName] = new Date().toISOString();
      });

      const res = NextResponse.json({
        ok: true,
        needsPinSetup: false,
        timeoutMinutes: nextStore.sessionTimeoutMinutes,
      });
      await attachPlayerSessionCookie(
        req,
        res,
        playerName,
        nextStore.sessionTimeoutMinutes,
        nextStore.sessionEpoch
      );
      return res;
    }

    if (action === "set_pin") {
      const parsed = pinSetSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "הקוד האישי חייב להכיל 4 עד 6 ספרות בלבד." },
          { status: 400 }
        );
      }
      const { playerName, pin, currentPin } = parsed.data;
      if (!players.includes(playerName)) {
        return NextResponse.json({ error: "התלמיד/ה אינו מופיע ברשימת הקבוצה." }, { status: 400 });
      }

      const existing = authStore.userPins[playerName];
      if (existing) {
        const check = currentPin
          ? await verifyLegacyOrPbkdf2Pin(playerName, currentPin, existing)
          : { ok: false, needsUpgrade: false };
        if (!check.ok) {
          return NextResponse.json(
            { ok: false, error: "כדי לשנות קוד קיים יש להזין את הקוד הנוכחי (או לבקש מהמנהל לעדכן)." },
            { status: 401 }
          );
        }
      }

      const newHash = await hashPinPbkdf2(playerName, pin);
      const { store: nextStore, persistedCloud } = await mutateAuthStoreAsync((store) => {
        store.userPins[playerName] = newHash;
        delete store.lockouts[playerName];
        store.lastLoginAt[playerName] = new Date().toISOString();
      });

      const res = NextResponse.json({
        ok: true,
        hasPin: true,
        persistedCloud,
        timeoutMinutes: nextStore.sessionTimeoutMinutes,
      });
      await attachPlayerSessionCookie(
        req,
        res,
        playerName,
        nextStore.sessionTimeoutMinutes,
        nextStore.sessionEpoch
      );
      return res;
    }

    return NextResponse.json({ error: "פעולה לא נתמכת." }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "שגיאה באימות או שמירת הקוד האישי.";
    const isCloudFail = msg.includes("Supabase") || msg.includes("אחסון החיצוני");
    return NextResponse.json({ error: msg }, { status: isCloudFail ? 503 : 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: PLAYER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
