import { NextResponse } from "next/server";
import { readDbAsync } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const db = await readDbAsync();
    const rows = db.questions
      .filter((q) => !q.flagged)
      .sort((a, b) => a.unitId - b.unitId || a.createdAt.localeCompare(b.createdAt));

    const payload = {
      app: "מפקדת הביולוגיה PRO",
      curriculum: "שאלון 043381 – קמפוס IL",
      exportedAt: new Date().toISOString(),
      count: rows.length,
      questions: rows,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="biology-hq-questions-export.json"',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בייצוא המאגר.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
