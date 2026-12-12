import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { resolveGeminiApiKey, resolveGroqApiKey } from "@/lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 10) return "••••••";
  return `${key.slice(0, 6)}••••${key.slice(-4)}`;
}

export async function GET() {
  const db = await readDbAsync();
  const geminiKey = resolveGeminiApiKey();
  const groqKey = resolveGroqApiKey();

  return NextResponse.json({
    hasKey: Boolean(geminiKey),
    hasGroqKey: Boolean(groqKey),
    maskedKey: maskKey(geminiKey),
    keySource: db.settings.gemini_api_key ? "settings" : process.env.GEMINI_API_KEY ? "env" : "none",
    maskedGroqKey: maskKey(groqKey),
    groqKeySource: db.settings.groq_api_key ? "settings" : process.env.GROQ_API_KEY ? "env" : "none",
    pinEnabled: db.settings.group_pin_enabled !== "false",
    players: getPlayersList(db),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // The only open action: checking the group PIN on the login screen.
    if (body?.action === "verify_pin") {
      const db = await readDbAsync();
      const expected = db.settings.group_pin || "1234";
      const valid = String(body?.pin || "").trim() === expected;
      return NextResponse.json({ valid });
    }

    const wantsChange =
      (typeof body?.geminiApiKey === "string" && body.geminiApiKey.trim()) ||
      (typeof body?.groqApiKey === "string" && body.groqApiKey.trim()) ||
      typeof body?.pinEnabled === "boolean" ||
      (typeof body?.groupPin === "string" && body.groupPin.trim());

    if (!wantsChange) return NextResponse.json({ ok: true, changed: false });

    // Shared server keys and the group PIN are protected — Super-Admin only.
    if (!(await requireAdmin(req))) {
      return NextResponse.json(
        { error: "רק מנהל/ת האתר יכול/ה לשנות את ההגדרות המשותפות. מפתח אישי נשמר אצלך במכשיר בלבד." },
        { status: 401 }
      );
    }

    if (typeof body?.groupPin === "string" && body.groupPin.trim() && body.groupPin.trim().length < 4) {
      return NextResponse.json({ error: "קוד הקבוצה צריך לכלול לפחות 4 תווים." }, { status: 400 });
    }

    await updateDbAsync((db) => {
      if (typeof body?.geminiApiKey === "string" && body.geminiApiKey.trim()) {
        db.settings.gemini_api_key = body.geminiApiKey.trim();
      }
      if (typeof body?.groqApiKey === "string" && body.groqApiKey.trim()) {
        db.settings.groq_api_key = body.groqApiKey.trim();
      }
      if (typeof body?.pinEnabled === "boolean") {
        db.settings.group_pin_enabled = body.pinEnabled ? "true" : "false";
      }
      if (typeof body?.groupPin === "string" && body.groupPin.trim().length >= 4) {
        db.settings.group_pin = body.groupPin.trim();
      }
    });

    return NextResponse.json({ ok: true, changed: true });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת ההגדרות." }, { status: 400 });
  }
}
