import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { normalizePlayer } from "@/lib/curriculum";
import {
  DEFAULT_STUDY_PATH_CONFIG,
  generateStudyPath,
  resolveStartSubchapter,
  type SavedStudyPlan,
  type StudyPathConfig,
} from "@/lib/study-path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePlan(raw: string | undefined): SavedStudyPlan | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as SavedStudyPlan;
    if (p && typeof p === "object" && p.config && Array.isArray(p.sessions)) {
      return {
        config: p.config,
        sessions: p.sessions,
        doneIds: Array.isArray(p.doneIds) ? p.doneIds : [],
        updatedAt: p.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt entry
  }
  return null;
}

export async function GET(req: NextRequest) {
  const db = await readDbAsync();
  const player = normalizePlayer(req.nextUrl.searchParams.get("player"), getPlayersList(db));
  const saved = parsePlan(db.settings[`study_plan:${player}`]);
  if (saved) {
    return NextResponse.json({ plan: saved });
  }
  const stageSub = db.playerStages?.[player]?.subchapterId;
  const config: StudyPathConfig = {
    ...DEFAULT_STUDY_PATH_CONFIG,
    startSubchapterId: resolveStartSubchapter(stageSub),
  };
  const plan: SavedStudyPlan = {
    config,
    sessions: generateStudyPath(config),
    doneIds: [],
    updatedAt: new Date().toISOString(),
  };
  return NextResponse.json({ plan, generated: true });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || "");

    let resultPlan: SavedStudyPlan | null = null;

    await updateDbAsync((db) => {
      const player = normalizePlayer(body?.playerName, getPlayersList(db));
      const key = `study_plan:${player}`;
      const existing = parsePlan(db.settings[key]);
      const stageSub = db.playerStages?.[player]?.subchapterId;

      if (action === "toggle_item") {
        const itemId = String(body?.itemId || "").trim();
        const done = Boolean(body?.done);
        if (!itemId) return;
        const base: SavedStudyPlan =
          existing ||
          (() => {
            const cfg = { ...DEFAULT_STUDY_PATH_CONFIG, startSubchapterId: resolveStartSubchapter(stageSub) };
            return { config: cfg, sessions: generateStudyPath(cfg), doneIds: [], updatedAt: new Date().toISOString() };
          })();
        const set = new Set(base.doneIds);
        if (done) set.add(itemId);
        else set.delete(itemId);
        const now = new Date().toISOString();
        resultPlan = { ...base, doneIds: Array.from(set), updatedAt: now };
        db.settings[key] = JSON.stringify(resultPlan);

        // Single Source of Truth: sync parent subchapter completion to db.subchapterProgress
        const allItems = base.sessions.flatMap((s) => s.items);
        const toggledItem = allItems.find((it) => it.id === itemId);
        if (toggledItem?.subchapterId) {
          const parentSubId = toggledItem.subchapterId;
          const siblingIds = allItems.filter((it) => it.subchapterId === parentSubId).map((it) => it.id);
          const allDone = siblingIds.length > 0 && siblingIds.every((id) => set.has(id));
          const subEntry = db.subchapterProgress.find(
            (p) => p.playerName === player && p.subchapterId === parentSubId
          );
          if (subEntry) {
            subEntry.completed = allDone;
            subEntry.updatedAt = now;
          } else if (allDone) {
            db.subchapterProgress.push({
              playerName: player,
              subchapterId: parentSubId,
              completed: true,
              updatedAt: now,
            });
          }
        }
        return;
      }

      if (action === "save_config" || action === "recalculate_from_today") {
        const incoming = body?.config && typeof body.config === "object" ? body.config : {};
        const config: StudyPathConfig = {
          targetDateIso:
            typeof incoming.targetDateIso === "string" && incoming.targetDateIso
              ? incoming.targetDateIso
              : existing?.config.targetDateIso || DEFAULT_STUDY_PATH_CONFIG.targetDateIso,
          lastStudyDateIso:
            typeof incoming.lastStudyDateIso === "string" && incoming.lastStudyDateIso
              ? incoming.lastStudyDateIso
              : existing?.config.lastStudyDateIso || DEFAULT_STUDY_PATH_CONFIG.lastStudyDateIso,
          tueHours: Math.max(0, Number(incoming.tueHours ?? existing?.config.tueHours ?? 2)),
          wedHours: Math.max(0, Number(incoming.wedHours ?? existing?.config.wedHours ?? 1)),
          thuHours: Math.max(0, Number(incoming.thuHours ?? existing?.config.thuHours ?? 1)),
          startSubchapterId: resolveStartSubchapter(
            typeof incoming.startSubchapterId === "string"
              ? incoming.startSubchapterId
              : existing?.config.startSubchapterId || stageSub
          ),
        };

        const doneIds = existing?.doneIds || [];
        const completedSubs = new Set<string>();
        if (action === "recalculate_from_today" && existing) {
          // Only exclude subchapters where ALL parts are already marked done
          const allPartsBySub = new Map<string, string[]>();
          for (const s of existing.sessions) {
            for (const it of s.items) {
              const arr = allPartsBySub.get(it.subchapterId) || [];
              arr.push(it.id);
              allPartsBySub.set(it.subchapterId, arr);
            }
          }
          const doneSet = new Set(doneIds);
          for (const [subId, ids] of allPartsBySub.entries()) {
            if (ids.length > 0 && ids.every((id) => doneSet.has(id))) {
              completedSubs.add(subId);
            }
          }
        }

        const todayIso = new Date().toISOString().slice(0, 10);
        const sessions = generateStudyPath(config, {
          fromDateIso: todayIso,
          excludeSubchapterIds: completedSubs,
        });

        resultPlan = {
          config,
          sessions,
          doneIds,
          updatedAt: new Date().toISOString(),
        };
        db.settings[key] = JSON.stringify(resultPlan);
      }
    });

    if (!resultPlan) {
      return NextResponse.json({ error: "לא בוצע עדכון." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, plan: resultPlan });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת מסלול העבודה." }, { status: 500 });
  }
}
