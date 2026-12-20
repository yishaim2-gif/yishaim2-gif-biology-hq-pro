import { NextRequest, NextResponse } from "next/server";
import { syncContentFolders } from "@/lib/content";
import { readDbAsync } from "@/lib/db";
import { mergeWithBundledExams } from "@/lib/bundled-exams";
import { searchAcrossExams } from "@/lib/exam-texts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get("q") || "";
    syncContentFolders();
    const db = await readDbAsync();
    const hits = searchAcrossExams(q, mergeWithBundledExams(db.exams));
    return NextResponse.json({ hits });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "שגיאה בחיפוש בבגרויות." },
      { status: 500 }
    );
  }
}
