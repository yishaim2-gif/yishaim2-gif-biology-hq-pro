import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePins(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function hashPin(playerName: string, pin: string): string {
  // Salt with player name so identical PINs produce distinct SHA-256 hashes
  return crypto.createHash("sha256").update(`biohq-pin:${playerName}:${pin}`, "utf-8").digest("hex");
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, "hex");
    const b = Buffer.from(bHex, "hex");
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function GET() {
  const db = await readDbAsync();
  const players = getPlayersList(db);
  const pins = parsePins(db.settings.user_pins);
  const hasPinByPlayer: Record<string, boolean> = {};
  for (const p of players) {
    hasPinByPlayer[p] = Boolean(pins[p] && /^[a-f0-9]{64}$/i.test(pins[p]));
  }
  return NextResponse.json({ hasPinByPlayer });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "");
    const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
    const pin = typeof body?.pin === "string" ? body.pin.trim() : "";

    const dbRead = await readDbAsync();
    const players = getPlayersList(dbRead);
    if (!players.includes(playerName)) {
      return NextResponse.json({ error: "התלמיד/ה אינו מופיע ברשימת הקבוצה." }, { status: 400 });
    }

    if (action === "verify_pin") {
      const pins = parsePins(dbRead.settings.user_pins);
      const expected = pins[playerName];
      if (!expected) {
        return NextResponse.json({ ok: true, needsPinSetup: true });
      }
      if (!/^\d{4,6}$/.test(pin)) {
        return NextResponse.json({ ok: false, error: "נא להזין קוד אישי בן 4 עד 6 ספרות." }, { status: 400 });
      }
      const match = timingSafeHexEqual(hashPin(playerName, pin), expected);
      if (!match) {
        return NextResponse.json({ ok: false, error: "קוד אישי שגוי. נסה שוב או פנה למנהל לאיפוס." }, { status: 401 });
      }
      return NextResponse.json({ ok: true, needsPinSetup: false });
    }

    if (action === "set_pin") {
      if (!/^\d{4,6}$/.test(pin)) {
        return NextResponse.json({ error: "הקוד האישי חייב להכיל 4 עד 6 ספרות בלבד." }, { status: 400 });
      }
      let rejected = "";
      await updateDbAsync((db) => {
        const pins = parsePins(db.settings.user_pins);
        const existing = pins[playerName];
        if (existing) {
          const cur = typeof body?.currentPin === "string" ? body.currentPin.trim() : "";
          if (!cur || !timingSafeHexEqual(hashPin(playerName, cur), existing)) {
            rejected = "כדי לשנות קוד קיים יש להזין את הקוד הנוכחי (או לבקש מהמנהל לאפס).";
            return;
          }
        }
        pins[playerName] = hashPin(playerName, pin);
        db.settings.user_pins = JSON.stringify(pins);
      });
      if (rejected) {
        return NextResponse.json({ ok: false, error: rejected }, { status: 401 });
      }
      return NextResponse.json({ ok: true, hasPin: true });
    }

    return NextResponse.json({ error: "פעולה לא נתמכת." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "שגיאה באימות או שמירת הקוד האישי." }, { status: 500 });
  }
}
