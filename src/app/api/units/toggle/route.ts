import { getValidUnitIds } from "@/lib/curriculum";
import { NextRequest, NextResponse } from "next/server";
import { updatePlayerStateAsync } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const unitId = Number(body.unitId);
    const completed = Boolean(body.completed);

    if (!Number.isInteger(unitId) || !getValidUnitIds().includes(unitId)) {
      return NextResponse.json({ error: "יחידה לא תקינה." }, { status: 400 });
    }

    const now = new Date().toISOString();
    await updatePlayerStateAsync(body.playerName, (db, playerName) => {
      const existing = db.unitProgress.find(
        (p) => p.playerName === playerName && p.unitId === unitId
      );
      if (existing) {
        existing.completed = completed;
        existing.updatedAt = now;
      } else {
        db.unitProgress.push({
          playerName,
          unitId,
          answeredCount: 0,
          correctCount: 0,
          completed,
          updatedAt: now,
        });
      }
    });

    return NextResponse.json({ ok: true, unitId, completed });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בעדכון סטטוס היחידה.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
