import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync, updatePlayerStateAsync } from "@/lib/db";
import { normalizePlayer } from "@/lib/curriculum";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const db = await readDbAsync();
  const player = normalizePlayer(req.nextUrl.searchParams.get("player"), getPlayersList(db));
  const known = new Set(db.flashProgress.filter((f) => f.playerName === player && f.known).map((f) => f.cardId));
  const seen = new Set(db.flashProgress.filter((f) => f.playerName === player).map((f) => f.cardId));
  return NextResponse.json({
    cards: db.flashcards.map((c) => ({ ...c, known: known.has(c.id), seen: seen.has(c.id) })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cardId = String(body.cardId || "");
    if (body.action === "reset") {
      await updatePlayerStateAsync(body.playerName, (db, player) => {
        db.flashProgress = db.flashProgress.filter((f) => f.playerName !== player);
      });
      return NextResponse.json({ ok: true });
    }
    if (!cardId) return NextResponse.json({ error: "חסר מזהה כרטיסייה." }, { status: 400 });
    await updatePlayerStateAsync(body.playerName, (db, player) => {
      const idx = db.flashProgress.findIndex((f) => f.playerName === player && f.cardId === cardId);
      if (idx >= 0) db.flashProgress[idx].known = Boolean(body.known);
      else db.flashProgress.push({ playerName: player, cardId, known: Boolean(body.known) });
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת הכרטיסייה." }, { status: 400 });
  }
}
