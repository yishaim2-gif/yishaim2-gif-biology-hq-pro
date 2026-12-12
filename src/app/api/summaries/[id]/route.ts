import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { resolveStoredPath, updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const removed = await updateDbAsync((db) => {
      const idx = db.summaries.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      const [item] = db.summaries.splice(idx, 1);
      return item;
    });

    if (!removed) {
      return NextResponse.json({ error: "הסיכום לא נמצא." }, { status: 404 });
    }

    const safeFile = resolveStoredPath("summaries", removed.storedFilename);
    if (fs.existsSync(safeFile)) {
      fs.unlinkSync(safeFile);
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה במחיקת הסיכום.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
