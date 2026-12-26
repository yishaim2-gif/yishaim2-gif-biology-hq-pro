import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { getPlayerPrivacy, getPrivacyKey, type PlayerPrivacyPrefs } from "@/lib/privacy";
import { formatZodError, privacyUpdateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const db = await readDbAsync();
  const players = getPlayersList(db);
  const requested = (req.nextUrl.searchParams.get("player") || "").trim();
  const player = players.includes(requested) ? requested : players[0] || "";
  if (!player) {
    return NextResponse.json({ error: "לא נמצא פרופיל פעיל." }, { status: 400 });
  }
  return NextResponse.json({ player, privacy: getPlayerPrivacy(db, player) });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = privacyUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    const { playerName, ...patch } = parsed.data;
    const saved = await updateDbAsync<PlayerPrivacyPrefs | null>((db) => {
      if (!getPlayersList(db).includes(playerName)) return null;
      const cur = getPlayerPrivacy(db, playerName);
      const next: PlayerPrivacyPrefs = {
        hidePredictedScore: patch.hidePredictedScore ?? cur.hidePredictedScore,
        hideWrongBank: patch.hideWrongBank ?? cur.hideWrongBank,
        quietLeaderboard: patch.quietLeaderboard ?? cur.quietLeaderboard,
        sharedPcMode: patch.sharedPcMode ?? cur.sharedPcMode,
      };
      db.settings[getPrivacyKey(playerName)] = JSON.stringify(next);
      return next;
    });

    if (!saved) {
      return NextResponse.json({ error: "התלמיד/ה אינו מופיע ברשימת הקבוצה." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, privacy: saved });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת הגדרות הפרטיות." }, { status: 500 });
  }
}
