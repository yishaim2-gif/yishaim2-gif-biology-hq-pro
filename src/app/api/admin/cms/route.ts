import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, setAdminPassword } from "@/lib/admin";
import { appendAuditLog, getAuditLog } from "@/lib/audit-log";
import {
  buildHasPinMap,
  clampSessionTimeout,
  hashUserPinPbkdf2,
  mutateAuthStoreAsync,
  readAuthStoreAsync,
} from "@/lib/auth-store";
import { isSupabaseConfigured, listAllStateRowsMeta } from "@/lib/supabase";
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
  const action = req.nextUrl.searchParams.get("action");

  if (action === "storage_monitor") {
    const rows = isSupabaseConfigured() ? await listAllStateRowsMeta() : [];
    return NextResponse.json({
      configured: isSupabaseConfigured(),
      rows,
    });
  }

  const [db, authStore] = await Promise.all([readDbAsync(), readAuthStoreAsync()]);

  if (action === "audit_log") {
    return NextResponse.json({ auditLog: getAuditLog(db) });
  }

  if (action === "export_all") {
    await updateDbAsync((d) => {
      appendAuditLog(d, { action: "export_backup", summary: "ייצוא גיבוי JSON מלא מהענן" });
    }).catch(() => undefined);
    const fullExport = {
      ...db,
      settings: {
        ...db.settings,
        user_pins: JSON.stringify(authStore.userPins),
        pin_lockouts: JSON.stringify(authStore.lockouts),
        user_last_login: JSON.stringify(authStore.lastLoginAt),
        session_timeout_minutes: String(authStore.sessionTimeoutMinutes),
        session_epoch: String(authStore.sessionEpoch),
      },
    };
    return new NextResponse(JSON.stringify(fullExport, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="biology-hq-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  }

  const players = getPlayersList(db);
  const hasPinByPlayer = buildHasPinMap(players, authStore);
  const rawWeeklyGoal = Number(db.settings.weekly_goal_target || 0);
  const weeklyGoalTarget = rawWeeklyGoal > 0 ? Math.round(rawWeeklyGoal) : Math.max(20, players.length * 7);

  return NextResponse.json({
    siteConfig: db.siteConfig,
    players,
    hasPinByPlayer,
    pinLockouts: authStore.lockouts,
    lastLoginAt: authStore.lastLoginAt,
    sessionTimeoutMinutes: authStore.sessionTimeoutMinutes,
    sessionEpoch: authStore.sessionEpoch,
    storageStatus: isSupabaseConfigured() ? "supabase" : "local",
    aiKeysConfigured: {
      gemini: Boolean(db.settings.gemini_api_key?.trim() || process.env.GEMINI_API_KEY),
      groq: Boolean(db.settings.groq_api_key?.trim() || process.env.GROQ_API_KEY),
      openrouter: Boolean(db.settings.openrouter_api_key?.trim() || process.env.OPENROUTER_API_KEY),
      sambanova: Boolean(db.settings.sambanova_api_key?.trim() || process.env.SAMBANOVA_API_KEY),
    },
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
          version: typeof incoming.version === "string" && incoming.version.trim() ? incoming.version.trim().slice(0, 20) : "3.9.5",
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

    if (action === "set_user_pin") {
      const targetPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
      const newPin = typeof body?.pin === "string" ? body.pin.trim() : "";
      if (!targetPlayer) return NextResponse.json({ error: "חסר שם משתמש." }, { status: 400 });
      if (!/^\d{4,6}$/.test(newPin)) {
        return NextResponse.json({ error: "הקוד האישי חייב להכיל 4 עד 6 ספרות בלבד." }, { status: 400 });
      }
      const newHash = await hashUserPinPbkdf2(targetPlayer, newPin);
      const { store } = await mutateAuthStoreAsync((s) => {
        s.userPins[targetPlayer] = newHash;
        delete s.lockouts[targetPlayer];
      });
      await updateDbAsync((db) => {
        appendAuditLog(db, {
          action: "admin_set_user_pin",
          target: targetPlayer,
          summary: `קביעת/עדכון קוד PIN אישי ישיר עבור ${targetPlayer}`,
        });
      }).catch(() => undefined);
      return NextResponse.json({ ok: true, playerName: targetPlayer, hasPin: true, lockouts: store.lockouts });
    }

    if (action === "reset_user_pin") {
      const targetPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
      if (!targetPlayer) return NextResponse.json({ error: "חסר שם משתמש." }, { status: 400 });
      const { store } = await mutateAuthStoreAsync((s) => {
        delete s.userPins[targetPlayer];
        delete s.lockouts[targetPlayer];
      });
      await updateDbAsync((db) => {
        appendAuditLog(db, {
          action: "reset_user_pin",
          target: targetPlayer,
          summary: `איפוס קוד PIN ונעילת ניחושים עבור ${targetPlayer}`,
        });
      }).catch(() => undefined);
      return NextResponse.json({ ok: true, playerName: targetPlayer, lockouts: store.lockouts });
    }

    if (action === "unlock_user_pin") {
      const targetPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
      if (!targetPlayer) return NextResponse.json({ error: "חסר שם משתמש." }, { status: 400 });
      const { store } = await mutateAuthStoreAsync((s) => {
        delete s.lockouts[targetPlayer];
      });
      await updateDbAsync((db) => {
        appendAuditLog(db, {
          action: "unlock_user_pin",
          target: targetPlayer,
          summary: `שחרור נעילת ניסיונות שגויים עבור ${targetPlayer}`,
        });
      }).catch(() => undefined);
      return NextResponse.json({ ok: true, playerName: targetPlayer, lockouts: store.lockouts });
    }

    if (action === "revoke_all_sessions") {
      const { store } = await mutateAuthStoreAsync((s) => {
        s.sessionEpoch = Math.max(1, Number(s.sessionEpoch || 1)) + 1;
      });
      await updateDbAsync((db) => {
        appendAuditLog(db, {
          action: "revoke_all_sessions",
          summary: `ניתוק כפוי של כל המכשירים הפעילים (דור ${store.sessionEpoch})`,
        });
      }).catch(() => undefined);
      return NextResponse.json({ ok: true, sessionEpoch: store.sessionEpoch });
    }

    if (action === "update_players") {
      const list = Array.isArray(body?.players)
        ? body.players.map((p: unknown) => String(p ?? "").trim()).filter((p: string) => p.length >= 2)
        : [];
      if (list.length === 0) return NextResponse.json({ error: "חייב להיות לפחות תלמיד אחד." }, { status: 400 });
      const unique = Array.from(new Set<string>(list));
      await updateDbAsync((db) => {
        db.settings.players = JSON.stringify(unique);
        appendAuditLog(db, {
          action: "update_players",
          summary: `עדכון רשימת חברי הקבוצה (${unique.length} פעילים)`,
        });
      });
      await mutateAuthStoreAsync((s) => {
        for (const k of Object.keys(s.userPins)) {
          if (!unique.includes(k)) delete s.userPins[k];
        }
        for (const k of Object.keys(s.lockouts)) {
          if (!unique.includes(k)) delete s.lockouts[k];
        }
      });
      return NextResponse.json({ ok: true, players: unique });
    }

    if (action === "update_security") {
      const timeoutProvided = body?.sessionTimeoutMinutes !== undefined;
      const nextTimeout = timeoutProvided ? clampSessionTimeout(body.sessionTimeoutMinutes) : undefined;
      if (nextTimeout !== undefined) {
        await mutateAuthStoreAsync((s) => {
          s.sessionTimeoutMinutes = nextTimeout;
        });
      }
      await updateDbAsync((db) => {
        if (typeof body?.pinEnabled === "boolean") {
          db.settings.group_pin_enabled = body.pinEnabled ? "true" : "false";
        }
        if (typeof body?.groupPin === "string" && body.groupPin.trim().length >= 4) {
          db.settings.group_pin = body.groupPin.trim().slice(0, 12);
        }
        if (nextTimeout !== undefined) {
          db.settings.session_timeout_minutes = String(nextTimeout);
        }
        appendAuditLog(db, {
          action: "update_security",
          summary: nextTimeout
            ? `עדכון הגדרות אבטחה (ניתוק אוטומטי: ${nextTimeout} דק׳)`
            : "עדכון הגדרות אבטחה / סיסמת כניסה",
        });
      });
      if (typeof body?.newAdminPassword === "string" && body.newAdminPassword.trim().length >= 6) {
        await setAdminPassword(body.newAdminPassword.trim());
        await updateDbAsync((db) => {
          appendAuditLog(db, { action: "change_admin_password", summary: "שינוי סיסמת פאנל המנהל (PBKDF2)" });
        });
      }
      return NextResponse.json({ ok: true, sessionTimeoutMinutes: nextTimeout });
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
        if (typeof body?.openrouterApiKey === "string") db.settings.openrouter_api_key = body.openrouterApiKey.trim();
        if (typeof body?.sambanovaApiKey === "string") db.settings.sambanova_api_key = body.sambanovaApiKey.trim();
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
      // Restore PINs into isolated auth_pins_v1 if present in backup
      if (incoming.settings?.user_pins) {
        try {
          const parsedPins = JSON.parse(incoming.settings.user_pins) as Record<string, string>;
          if (parsedPins && typeof parsedPins === "object") {
            await mutateAuthStoreAsync((s) => {
              s.userPins = { ...s.userPins, ...parsedPins };
            });
          }
        } catch {
          // ignore invalid legacy pins JSON
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "clear_audit_log") {
      await updateDbAsync((db) => {
        db.settings.admin_audit_log = "[]";
      });
      return NextResponse.json({ ok: true, auditLog: [] });
    }

    return NextResponse.json({ error: `פעולה לא מוכרת: ${action}` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "שגיאה בעדכון הגדרות מנהל.";
    const isCloudFail = msg.includes("Supabase") || msg.includes("אחסון החיצוני");
    return NextResponse.json({ error: msg }, { status: isCloudFail ? 503 : 400 });
  }
}
