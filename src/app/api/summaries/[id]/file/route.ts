import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { readDbAsync, resolveStoredPath } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = await readDbAsync();
    const row = db.summaries.find((s) => s.id === id);

    if (!row) {
      return NextResponse.json({ error: "הקובץ לא נמצא." }, { status: 404 });
    }

    const safePath = resolveStoredPath("summaries", row.storedFilename);
    if (!fs.existsSync(safePath)) {
      if (row.publicUrl) return NextResponse.redirect(row.publicUrl);
      return NextResponse.json({ error: "הקובץ חסר בתיקיית האחסון." }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(safePath);
    const isDownload = req.nextUrl.searchParams.get("download") === "1";
    const encodedFilename = encodeURIComponent(row.originalFilename);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": row.mimeType || "application/octet-stream",
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename*=UTF-8''${encodedFilename}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בהגשת הקובץ.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
