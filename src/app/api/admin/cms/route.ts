import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, setAdminPassword } from "@/lib/admin";
import { appendAuditLog, getAuditLog } from "@/lib/audit-log";
import { isPbkdf2Hash } from "@/lib/web-crypto";
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_SITE_CONFIG,
  getCurriculumUnits,
  getPlayersList,
  readDbAsync,
  updateDbAsync,
  writeDbAsync,
} from "@/lib/db";
import type { DbSchema, SiteConfigData } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "נדרשת הזדהות מנהל." }, { status: 401 });
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  const db = await readDbAsync();

  if (req.nextUrl.searchParams.get("action") === "audit_log") {
    return NextResponse.json({ auditLog: getAuditLog(db) });
  }

  if (req.nextUrl.searchParams.get("action") === "export_all") {
    await updateDbAsync((d) => {
      appendAuditLog(d, { action: "export_backup", summary: "ייצוא גיבוי JSON מלא מהענן" });
    }).catch(() => undefined);
    return new NextResponse(JSON.stringify(db, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="biology-hq-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  }

  const players = getPlayersList(db);
  let pins: Record<string, string> = {};
  try {
    pins = JSON.parse(db.settings.user_pins || "{}") || {};
  } catch {
    pins = {};
  }
  const hasPinByPlayer: Record<string, boolean> = {};
  for (const p of players) {
    const val = pins[p];
    hasPinByPlayer[p] = Boolean(val && (isPbkdf2Hash(val) || /^[a-f0-9]{64}$/i.test(val)));
  }
  const rawWeeklyGoal = Number(db.settings.weekly_goal_target || 0);
  const weeklyGoalTarget = rawWeeklyGoal > 0 ? Math.round(rawWeeklyGoal) : Math.max(20, players.length * 7);

  return NextResponse.json({
    siteConfig: db.siteConfig,
    players,
    hasPinByPlayer,
    weeklyGoalTarget,
    groupPin: db.settings.group_pin || "1234",
    pinEnabled: db.settings.group_pin_enabled !== "false",
    curriculumConfig: db.curriculumConfig,
    schedule: db.schedule,
    weeklyRoutine: db.weeklyRoutine,
    studyLogs: db.studyLogs || [],
    units: getCurriculumUnits(db),
    guyAiLinks: db.guyAiLinks,
    chatMessages: db.chatMessages.slice(-60),
    leaderboardCount: db.leaderboard.length,
    summaries: db.summaries,
    exams: db.exams,
    auditLog: getAuditLog(db),
  });
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  try {
    const body = await req.json();
    const action = typeof body?.action === "string" ? body.action : "";

    if (action === "update_site_config") {
      const incoming = body?.siteConfig || {};
      const updated = await updateDbAsync((db) => {
        const next: SiteConfigData = {
          title: typeof incoming.title === "string" && incoming.title.trim() ? incoming.title.trim().slice(0, 80) : DEFAULT_SITE_CONFIG.title,
          subtitle: typeof incoming.subtitle === "string" && incoming.subtitle.trim() ? incoming.subtitle.trim().slice(0, 120) : DEFAULT_SITE_CONFIG.subtitle,
          announcement: typeof incoming.announcement === "string" ? incoming.announcement.trim().slice(0, 300) : "",
          welcomeMessage: typeof incoming.welcomeMessage === "string" ? incoming.welcomeMessage.trim().slice(0, 300) : DEFAULT_SITE_CONFIG.welcomeMessage,
          accentColor: ["teal", "indigo", "emerald", "sky", "rose"].includes(incoming.accentColor)
            ? incoming.accentColor
            : "teal",
          version: typeof incoming.version === "string" && incoming.version.trim() ? incoming.version.trim().slice(0, 20) : "3.8.0",
          defaultAiEngine:
            incoming.defaultAiEngine === "groq" || incoming.defaultAiEngine === "gemini"
              ? incoming.defaultAiEngine
              : "puter",
          aiSystemPrompt: typeof incoming.aiSystemPrompt === "string" ? incoming.aiSystemPrompt.slice(0, 3000) : "",
          customTechFaq: typeof incoming.customTechFaq === "string" ? incoming.customTechFaq.slice(0, 3000) : "",
          featureFlags: {
            ...DEFAULT_FEATURE_FLAGS,
            ...(incoming.featureFlags && typeof incoming.featureFlags === "object" ? incoming.featureFlags : {}),
          },
        };
        db.siteConfig = next;
        return next;
      });
      return NextResponse.json({ ok: true, siteConfig: updated });
    }

    if (action === "update_announcement") {
      const text = typeof body?.announcement === "string" ? body.announcement.trim().slice(0, 300) : "";
      await updateDbAsync((db) => {
        db.siteConfig = { ...db.siteConfig, announcement: text };
        appendAuditLog(db, {
          action: "update_announcement",
          summary: text ? "עדכון הודעת הכרזה מוצמדת בדף הבית" : "הסרת הודעת הכרזה מוצמדת",
        });
      });
      return NextResponse.json({ ok: true, announcement: text });
    }

    if (action === "update_weekly_goal") {
      const target = Math.max(5, Math.min(500, Math.round(Number(body?.weeklyGoalTarget) || 21)));
      await updateDbAsync((db) => {
        db.settings.weekly_goal_target = String(target);
        appendAuditLog(db, { action: "update_weekly_goal", summary: `עדכון יעד שבועי קבוצתי ל-${target}` });
      });
      return NextResponse.json({ ok: true, weeklyGoalTarget: target });
    }

    if (action === "reset_user_pin") {
      const targetPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
      if (!targetPlayer) return NextResponse.json({ error: "חסר שם משתמש." }, { status: 400 });
      await updateDbAsync((db) => {
        let pins: Record<string, string> = {};
        try {
          pins = JSON.parse(db.settings.user_pins || "{}") || {};
        } catch {
          pins = {};
        }
        delete pins[targetPlayer];
        db.settings.user_pins = JSON.stringify(pins);
        try {
          const locks = JSON.parse(db.settings.pin_lockouts || "{}") || {};
          delete locks[targetPlayer];
          db.settings.pin_lockouts = JSON.stringify(locks);
        } catch {
          // ignore
        }
        appendAuditLog(db, {
          action: "reset_user_pin",
          target: targetPlayer,
          summary: `איפוס קוד PIN ונעילת ניחושים עבור ${targetPlayer}`,
        });
      });
      return NextResponse.json({ ok: true, playerName: targetPlayer });
    }

    if (action === "update_players") {
      const list = Array.isArray(body?.players)
        ? body.players.map((p: unknown) => String(p ?? "").trim()).filter((p: string) => p.length >= 2)
        : [];
      if (list.length === 0) return NextResponse.json({ error: "חייב להיות לפחות תלמיד אחד." }, { status: 400 });
      const unique = Array.from(new Set<string>(list));
      await updateDbAsync((db) => {
        db.settings.players = JSON.stringify(unique);
        // Clean up PIN entries for removed members
        try {
          const pins = JSON.parse(db.settings.user_pins || "{}") || {};
          for (const k of Object.keys(pins)) {
            if (!unique.includes(k)) delete pins[k];
          }
          db.settings.user_pins = JSON.stringify(pins);
        } catch {
          // ignore
        }
        appendAuditLog(db, {
          action: "update_players",
          summary: `עדכון רשימת חברי הקבוצה (${unique.length} פעילים)`,
        });
      });
      return NextResponse.json({ ok: true, players: unique });
    }

    if (action === "update_security") {
      await updateDbAsync((db) => {
        if (typeof body?.pinEnabled === "boolean") {
          db.settings.group_pin_enabled = body.pinEnabled ? "true" : "false";
        }
        if (typeof body?.groupPin === "string" && body.groupPin.trim().length >= 4) {
          db.settings.group_pin = body.groupPin.trim().slice(0, 12);
        }
        appendAuditLog(db, { action: "update_security", summary: "עדכון הגדרות אבטחה / סיסמת כניסה" });
      });
      if (typeof body?.newAdminPassword === "string" && body.newAdminPassword.trim().length >= 6) {
        await setAdminPassword(body.newAdminPassword.trim());
        await updateDbAsync((db) => {
          appendAuditLog(db, { action: "change_admin_password", summary: "שינוי סיסמת פאנל המנהל (PBKDF2)" });
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "update_schedule") {
      if (!Array.isArray(body?.schedule)) return NextResponse.json({ error: "לוח זמנים לא תקין." }, { status: 400 });
      await updateDbAsync((db) => {
        db.schedule = body.schedule;
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "update_units") {
      if (!Array.isArray(body?.units) || body.units.length === 0) {
        return NextResponse.json({ error: "רשימת יחידות לא תקינה." }, { status: 400 });
      }
      await updateDbAsync((db) => {
        db.customUnits = body.units;
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "update_guyai_links") {
      if (!Array.isArray(body?.links)) return NextResponse.json({ error: "קישורים לא תקינים." }, { status: 400 });
      await updateDbAsync((db) => {
        db.guyAiLinks = body.links;
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_leaderboard") {
      await updateDbAsync((db) => {
        db.leaderboard = [];
        db.nextLeaderboardId = 1;
        appendAuditLog(db, { action: "reset_leaderboard", summary: "איפוס טבלת המובילים והציונים" });
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "update_ai_keys") {
      await updateDbAsync((db) => {
        if (typeof body?.geminiApiKey === "string") db.settings.gemini_api_key = body.geminiApiKey.trim();
        if (typeof body?.groqApiKey === "string") db.settings.groq_api_key = body.groqApiKey.trim();
        appendAuditLog(db, { action: "update_ai_keys", summary: "עדכון מפתחות AI משותפים במגמה (מוסתרים)" });
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "update_weekly_routine") {
      if (!body?.weeklyRoutine || !Array.isArray(body.weeklyRoutine.slots)) {
        return NextResponse.json({ error: "מבנה שגרה שבועית לא תקין." }, { status: 400 });
      }
      await updateDbAsync((db) => {
        db.weeklyRoutine = body.weeklyRoutine;
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_study_log") {
      const logId = typeof body?.logId === "string" ? body.logId : "";
      await updateDbAsync((db) => {
        db.studyLogs = (db.studyLogs || []).filter((l) => l.id !== logId);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "import_full_db") {
      const incoming = body?.db as Partial<DbSchema> | undefined;
      if (!incoming || !Array.isArray(incoming.questions)) {
        return NextResponse.json({ error: "קובץ הגיבוי אינו תקין (חסרות שאלות)." }, { status: 400 });
      }
      const current = await readDbAsync();
      const merged: DbSchema = { ...current, ...incoming };
      appendAuditLog(merged, {
        action: "import_full_db",
        summary: `שחזור גיבוי מלא (${incoming.questions.length} שאלות)`,
      });
      await writeDbAsync(merged);
      return NextResponse.json({ ok: true });
    }

    if (action === "clear_audit_log") {
      await updateDbAsync((db) => {
        db.settings.admin_audit_log = "[]";
      });
      return NextResponse.json({ ok: true, auditLog: [] });
    }

    return NextResponse.json({ error: `פעולה לא מוכרת: ${action}` }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון הגדרות מנהל." }, { status: 400 });
  }
}
