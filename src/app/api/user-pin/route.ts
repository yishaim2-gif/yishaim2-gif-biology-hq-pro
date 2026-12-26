import { NextRequest, NextResponse } from "next/server";
import { getSigningSecret } from "@/lib/admin";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { formatZodError, pinSetSchema, pinVerifySchema } from "@/lib/validation";
import {
  constantTimeEqualBytes,
  hashWithPbkdf2,
  isPbkdf2Hash,
  sha256Hex,
  signHmacSha256,
  verifyPbkdf2,
} from "@/lib/web-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLAYER_COOKIE_NAME = "biohq_player_session";
const PLAYER_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

interface PinLockEntry {
  attempts: number;
  lockedUntil: number;
}

function parseJsonMap<T>(raw: string | undefined): Record<string, T> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function hexToBytesSimple(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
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

async function attachPlayerSessionCookie(res: NextResponse, playerName: string): Promise<void> {
  const exp = String(Date.now() + PLAYER_SESSION_TTL_MS);
  const payload = `${encodeURIComponent(playerName)}.${exp}`;
  const sig = await signHmacSha256(await getSigningSecret(), `player:${payload}`);
  res.cookies.set({
    name: PLAYER_COOKIE_NAME,
    value: `${payload}.${sig}`,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 14 * 24 * 60 * 60,
  });
}

export async function GET() {
  const db = await readDbAsync();
  const players = getPlayersList(db);
  const pins = parseJsonMap<string>(db.settings.user_pins);
  const hasPinByPlayer: Record<string, boolean> = {};
  for (const p of players) {
    const val = pins[p];
    hasPinByPlayer[p] = Boolean(val && (isPbkdf2Hash(val) || /^[a-f0-9]{64}$/i.test(val)));
  }
  return NextResponse.json({ hasPinByPlayer });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "");

    const dbRead = await readDbAsync();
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

      const locks = parseJsonMap<PinLockEntry>(dbRead.settings.pin_lockouts);
      const lock = locks[playerName];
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

      const pins = parseJsonMap<string>(dbRead.settings.user_pins);
      const expected = pins[playerName];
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
        await updateDbAsync((db) => {
          const curLocks = parseJsonMap<PinLockEntry>(db.settings.pin_lockouts);
          curLocks[playerName] = {
            attempts: lockedUntil ? 0 : nextAttempts,
            lockedUntil,
          };
          db.settings.pin_lockouts = JSON.stringify(curLocks);
        });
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

      // Reset lockout & seamlessly upgrade legacy SHA-256 hash to PBKDF2
      const upgradedHash = check.needsUpgrade ? await hashPinPbkdf2(playerName, pin) : "";
      await updateDbAsync((db) => {
        const curLocks = parseJsonMap<PinLockEntry>(db.settings.pin_lockouts);
        if (curLocks[playerName]) {
          delete curLocks[playerName];
          db.settings.pin_lockouts = JSON.stringify(curLocks);
        }
        if (upgradedHash) {
          const curPins = parseJsonMap<string>(db.settings.user_pins);
          curPins[playerName] = upgradedHash;
          db.settings.user_pins = JSON.stringify(curPins);
        }
      });

      const res = NextResponse.json({ ok: true, needsPinSetup: false });
      await attachPlayerSessionCookie(res, playerName);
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

      const existing = parseJsonMap<string>(dbRead.settings.user_pins)[playerName];
      if (existing) {
        const check = currentPin
          ? await verifyLegacyOrPbkdf2Pin(playerName, currentPin, existing)
          : { ok: false, needsUpgrade: false };
        if (!check.ok) {
          return NextResponse.json(
            { ok: false, error: "כדי לשנות קוד קיים יש להזין את הקוד הנוכחי (או לבקש מהמנהל לאפס)." },
            { status: 401 }
          );
        }
      }

      const newHash = await hashPinPbkdf2(playerName, pin);
      await updateDbAsync((db) => {
        const pins = parseJsonMap<string>(db.settings.user_pins);
        pins[playerName] = newHash;
        db.settings.user_pins = JSON.stringify(pins);
        const curLocks = parseJsonMap<PinLockEntry>(db.settings.pin_lockouts);
        delete curLocks[playerName];
        db.settings.pin_lockouts = JSON.stringify(curLocks);
      });

      const res = NextResponse.json({ ok: true, hasPin: true });
      await attachPlayerSessionCookie(res, playerName);
      return res;
    }

    return NextResponse.json({ error: "פעולה לא נתמכת." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "שגיאה באימות או שמירת הקוד האישי." }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: PLAYER_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
