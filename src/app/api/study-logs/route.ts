import { NextRequest, NextResponse } from "next/server";
import { getValidUnitIds } from "@/lib/curriculum";
import { readDbAsync, updateDbAsync, updatePlayerStateAsync } from "@/lib/db";
import { verifyPlayerSessionOrAllow } from "@/lib/session-guard";
import type { CourseId, DailyStudyLog } from "@/types/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const player = req.nextUrl.searchParams.get("player")?.trim();
  const db = await readDbAsync();
  const list = [...(db.studyLogs || [])]
    .filter((l) => (!player ? true : l.playerName === player))
    .sort((a, b) =>
      a.dateIso !== b.dateIso ? (a.dateIso < b.dateIso ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1
    );
  return NextResponse.json({ studyLogs: list });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const auth = await verifyPlayerSessionOrAllow(req, String(body?.playerName || ""));
    if (!auth.allowed) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }
    const validSet = new Set(getValidUnitIds());

    const created = await updatePlayerStateAsync(body?.playerName, (db, playerName) => {
      const rawDate = typeof body?.dateIso === "string" ? body.dateIso.trim() : "";
      const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : new Date().toISOString().slice(0, 10);

      const courseId: CourseId =
        body?.courseId === "human" || body?.courseId === "ecology" || body?.courseId === "deepening"
          ? body.courseId
          : "cell";

      const unitIds: number[] = Array.isArray(body?.unitIds)
        ? Array.from(new Set(body.unitIds.map(Number).filter((n: number) => validSet.has(n))))
        : [];

      const subchapterIds: string[] = Array.isArray(body?.subchapterIds)
        ? Array.from(
            new Set(
              body.subchapterIds
                .map((s: unknown) => String(s || "").trim())
                .filter(Boolean)
            )
          )
        : [];

      const minutesStudied = Math.max(5, Math.min(360, Number(body?.minutesStudied) || 30));
      const summaryText = typeof body?.summaryText === "string" ? body.summaryText.trim().slice(0, 1200) : "";
      const rawConf = Number(body?.confidence);
      const confidence = (rawConf >= 1 && rawConf <= 5 ? Math.round(rawConf) : 3) as 1 | 2 | 3 | 4 | 5;
      const now = new Date().toISOString();

      const entry: DailyStudyLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playerName,
        dateIso,
        courseId,
        unitIds,
        subchapterIds,
        minutesStudied,
        summaryText,
        confidence,
        createdAt: now,
      };

      if (!Array.isArray(db.studyLogs)) db.studyLogs = [];
      db.studyLogs.unshift(entry);

      if (body?.markCompleted !== false && subchapterIds.length > 0) {
        for (const scId of subchapterIds) {
          const existing = db.subchapterProgress.find(
            (sp) => sp.playerName === playerName && sp.subchapterId === scId
          );
          if (existing) {
            existing.completed = true;
            existing.updatedAt = now;
          } else {
            db.subchapterProgress.push({
              playerName,
              subchapterId: scId,
              completed: true,
              updatedAt: now,
            });
          }
        }
      }

      return entry;
    });

    return NextResponse.json({ ok: true, log: created });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת יומן הלימוד." }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) return NextResponse.json({ error: "חסר מזהה רישום." }, { status: 400 });

    const owner = (await readDbAsync()).studyLogs?.find((l) => l.id === id)?.playerName;
    if (!owner) return NextResponse.json({ error: "הרישום לא נמצא." }, { status: 404 });
    const updated = await updatePlayerStateAsync(owner, (db) => {
      if (!Array.isArray(db.studyLogs)) return null;
      const target = db.studyLogs.find((l) => l.id === id);
      if (!target) return null;

      if (body?.quizScore && typeof body.quizScore === "object") {
        const total = Math.max(1, Number(body.quizScore.total) || 1);
        const correct = Math.max(0, Math.min(total, Number(body.quizScore.correct) || 0));
        target.quizScore = {
          correct,
          total,
          completedAt:
            typeof body.quizScore.completedAt === "string"
              ? body.quizScore.completedAt
              : new Date().toISOString(),
        };
      }
      if (typeof body?.summaryText === "string") {
        target.summaryText = body.summaryText.trim().slice(0, 1200);
      }
      if (typeof body?.minutesStudied === "number") {
        target.minutesStudied = Math.max(5, Math.min(360, body.minutesStudied));
      }
      if (typeof body?.confidence === "number" && body.confidence >= 1 && body.confidence <= 5) {
        target.confidence = Math.round(body.confidence) as 1 | 2 | 3 | 4 | 5;
      }
      return target;
    });

    if (!updated) return NextResponse.json({ error: "הרישום לא נמצא." }, { status: 404 });
    return NextResponse.json({ ok: true, log: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון יומן הלימוד." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    let id = req.nextUrl.searchParams.get("id")?.trim() || "";
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = typeof body?.id === "string" ? body.id.trim() : "";
    }
    if (!id) return NextResponse.json({ error: "חסר מזהה למחיקה." }, { status: 400 });

    const owner = (await readDbAsync()).studyLogs?.find((l) => l.id === id)?.playerName;
    if (owner) {
      await updatePlayerStateAsync(owner, (db) => {
        db.studyLogs = (db.studyLogs || []).filter((l) => l.id !== id);
      });
    } else {
      await updateDbAsync((db) => {
        db.studyLogs = (db.studyLogs || []).filter((l) => l.id !== id);
      });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "שגיאה במחיקת הרישום." }, { status: 400 });
  }
}
