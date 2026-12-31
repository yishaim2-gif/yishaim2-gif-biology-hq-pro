import { NextRequest, NextResponse } from "next/server";
import { updatePlayerStateAsync } from "@/lib/db";
import { verifyPlayerSessionOrAllow } from "@/lib/session-guard";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const subchapterId = typeof body?.subchapterId === "string" ? body.subchapterId.trim() : "";
    const completed = Boolean(body?.completed);
    if (!subchapterId) {
      return NextResponse.json({ error: "חסר מזהה תת-פרק." }, { status: 400 });
    }
    const auth = await verifyPlayerSessionOrAllow(req, String(body?.playerName || ""));
    if (!auth.allowed) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }

    const doneBy = await updatePlayerStateAsync(body?.playerName, (db, playerName) => {
      const existing = db.subchapterProgress.find(
        (p) => p.playerName === playerName && p.subchapterId === subchapterId
      );
      const now = new Date().toISOString();
      if (existing) {
        existing.completed = completed;
        existing.updatedAt = now;
      } else {
        db.subchapterProgress.push({ playerName, subchapterId, completed, updatedAt: now });
      }
      return db.subchapterProgress
        .filter((p) => p.subchapterId === subchapterId && p.completed)
        .map((p) => p.playerName);
    });

    return NextResponse.json({ ok: true, subchapterId, doneBy });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון תת-פרק." }, { status: 400 });
  }
}
