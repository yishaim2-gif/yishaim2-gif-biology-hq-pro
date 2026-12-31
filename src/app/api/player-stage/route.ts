import { NextRequest, NextResponse } from "next/server";
import { CAMPUS_IL_UNITS, resolveStageMatch } from "@/lib/curriculum";
import { getCurriculumUnits, updatePlayerStateAsync } from "@/lib/db";
import { verifyPlayerSessionOrAllow } from "@/lib/session-guard";
import type { PlayerStageEntry } from "@/types/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawStage = typeof body?.stageText === "string" ? body.stageText.trim().slice(0, 120) : "";
    const syncSubchapters = Boolean(body?.syncSubchapters);

    if (!rawStage) {
      return NextResponse.json({ error: "נא להזין שלב או תת-פרק (לדוג׳ 3.4)." }, { status: 400 });
    }

    const auth = await verifyPlayerSessionOrAllow(req, String(body?.playerName || ""));
    if (!auth.allowed) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }

    const saved = await updatePlayerStateAsync(body?.playerName, (db, playerName) => {
      const activeUnits = getCurriculumUnits(db);
      const match = resolveStageMatch(rawStage, activeUnits) || resolveStageMatch(rawStage, CAMPUS_IL_UNITS);
      const now = new Date().toISOString();

      const entry: PlayerStageEntry = {
        stageText: rawStage,
        subchapterId: match?.subchapter.id,
        unitId: match?.unit.id,
        courseId: match?.unit.courseId,
        updatedAt: now,
      };

      if (!db.playerStages) db.playerStages = {};
      db.playerStages[playerName] = entry;

      // Optionally align subchapter checkmarks in the matched course so earlier subchapters are completed
      // and the chosen stage (e.g. 3.4) becomes the active next mission.
      if (syncSubchapters && match) {
        const courseUnits = activeUnits.filter((u) => u.courseId === match.unit.courseId);
        const orderedSubs = courseUnits.flatMap((u) => u.subchapters);
        const targetIdx = orderedSubs.findIndex((s) => s.id === match.subchapter.id);

        if (targetIdx >= 0) {
          for (let i = 0; i < orderedSubs.length; i++) {
            const subId = orderedSubs[i].id;
            const shouldBeDone = i < targetIdx;
            const existing = db.subchapterProgress.find(
              (p) => p.playerName === playerName && p.subchapterId === subId
            );
            if (existing) {
              existing.completed = shouldBeDone;
              existing.updatedAt = now;
            } else if (shouldBeDone) {
              db.subchapterProgress.push({
                playerName,
                subchapterId: subId,
                completed: true,
                updatedAt: now,
              });
            }
          }
        }
      }

      return { playerName, stage: entry };
    });

    return NextResponse.json({ ok: true, ...saved });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת השלב האישי." }, { status: 400 });
  }
}
