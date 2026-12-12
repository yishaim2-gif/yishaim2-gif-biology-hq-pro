import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { readDbAsync, resolveStoredPath } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const exam = (await readDbAsync()).exams.find((e) => e.id === id);
  if (!exam) return NextResponse.json({ error: "לא נמצא." }, { status: 404 });
  const rubric = req.nextUrl.searchParams.get("kind") === "rubric";
  const stored = rubric ? exam.rubricFilename : exam.storedFilename;
  if (!stored) return NextResponse.json({ error: "אין קובץ מחוון." }, { status: 404 });
  const p = resolveStoredPath("exams", stored);
  if (!fs.existsSync(p)) {
    const cloudUrl = rubric ? exam.rubricUrl : exam.publicUrl;
    if (cloudUrl) return NextResponse.redirect(cloudUrl);
    return NextResponse.json({ error: "הקובץ חסר בדיסק." }, { status: 404 });
  }
  return new NextResponse(fs.readFileSync(p), {
    headers: {
      "Content-Type": (rubric ? exam.rubricMime : exam.mimeType) || "application/pdf",
      "Content-Disposition": `${req.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(exam.title)}.pdf`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
