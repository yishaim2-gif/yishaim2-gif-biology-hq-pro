import { NextRequest, NextResponse } from "next/server";
import { updatePlayerStateAsync } from "@/lib/db";
import type { ErrorReasonKey } from "@/types/app";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const reason = body?.reason as ErrorReasonKey;
    if (reason !== "trap" && reason !== "concept" && reason !== "graph" && reason !== "rushed") {
      return NextResponse.json({ error: "סיבת טעות לא תקינה." }, { status: 400 });
    }

    const updated = await updatePlayerStateAsync(body?.playerName, (db, player) => {
      if (!db.errorReasons) db.errorReasons = {};
      if (!db.errorReasons[player]) db.errorReasons[player] = { trap: 0, concept: 0, graph: 0, rushed: 0 };
      db.errorReasons[player][reason] = (db.errorReasons[player][reason] || 0) + 1;
      return db.errorReasons[player];
    });

    return NextResponse.json({ ok: true, errorReasons: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת אבחון הטעות." }, { status: 400 });
  }
}
