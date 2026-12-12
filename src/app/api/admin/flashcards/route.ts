import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdmin } from "@/lib/admin";
import { Flashcard, readDbAsync, updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";

function unauthorized() {
  return NextResponse.json({ error: "נדרשת הזדהות מפתח." }, { status: 401 });
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  return NextResponse.json({ flashcards: (await readDbAsync()).flashcards });
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  try {
    const body = await req.json();
    const unitId = Number(body?.unitId);
    const term = typeof body?.term === "string" ? body.term.trim() : "";
    const definition = typeof body?.definition === "string" ? body.definition.trim() : "";
    const tip = typeof body?.tip === "string" ? body.tip.trim() : "";

    if (!Number.isInteger(unitId) || unitId < 1 || unitId > 15 || !term || !definition) {
      return NextResponse.json({ error: "נדרשים יחידה (1–15), מושג והגדרה." }, { status: 400 });
    }

    const card: Flashcard = {
      id: `admin-fc-${crypto.randomBytes(5).toString("hex")}`,
      unitId,
      term,
      definition,
      tip: tip || undefined,
      source: "manual",
    };

    await updateDbAsync((db) => {
      db.flashcards.unshift(card);
    });

    return NextResponse.json({ ok: true, card });
  } catch {
    return NextResponse.json({ error: "שגיאה ביצירת כרטיסייה." }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const unitId = Number(body?.unitId);
    const term = typeof body?.term === "string" ? body.term.trim() : "";
    const definition = typeof body?.definition === "string" ? body.definition.trim() : "";
    const tip = typeof body?.tip === "string" ? body.tip.trim() : "";

    if (!id || !Number.isInteger(unitId) || unitId < 1 || unitId > 15 || !term || !definition) {
      return NextResponse.json({ error: "נתוני כרטיסייה לא תקינים." }, { status: 400 });
    }

    let updated: Flashcard | null = null;
    await updateDbAsync((db) => {
      const target = db.flashcards.find((c) => c.id === id);
      if (target) {
        target.unitId = unitId;
        target.term = term;
        target.definition = definition;
        target.tip = tip || undefined;
        updated = { ...target };
      }
    });

    if (!updated) return NextResponse.json({ error: "כרטיסייה לא נמצאה." }, { status: 404 });
    return NextResponse.json({ ok: true, card: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון כרטיסייה." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "חסר מזהה כרטיסייה." }, { status: 400 });

  let removed = false;
  await updateDbAsync((db) => {
    const before = db.flashcards.length;
    db.flashcards = db.flashcards.filter((c) => c.id !== id);
    db.flashProgress = db.flashProgress.filter((p) => p.cardId !== id);
    removed = db.flashcards.length < before;
  });

  if (!removed) return NextResponse.json({ error: "כרטיסייה לא נמצאה." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
