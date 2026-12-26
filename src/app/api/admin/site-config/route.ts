import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { appendAuditLog } from "@/lib/audit-log";
import { DEFAULT_SITE_CONFIG, readDbAsync, updateDbAsync } from "@/lib/db";
import { formatZodError, sanitizeTextInput, siteConfigUpdateSchema } from "@/lib/validation";

export const runtime = "nodejs";

function unauthorized() {
  return NextResponse.json({ error: "נדרשת הזדהות מפתח." }, { status: 401 });
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  return NextResponse.json({ siteConfig: (await readDbAsync()).siteConfig });
}

export async function PUT(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  try {
    const raw = await req.json();
    const parsed = siteConfigUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    const d = parsed.data;
    const title = d.title ? sanitizeTextInput(d.title, 80) : DEFAULT_SITE_CONFIG.title;
    const subtitle = d.subtitle ? sanitizeTextInput(d.subtitle, 120) : DEFAULT_SITE_CONFIG.subtitle;
    const announcement = d.announcement !== undefined ? sanitizeTextInput(d.announcement, 300) : "";
    const version = d.version ? sanitizeTextInput(d.version, 20) : DEFAULT_SITE_CONFIG.version;

    const updated = await updateDbAsync((db) => {
      db.siteConfig = { ...db.siteConfig, title, subtitle, announcement, version };
      appendAuditLog(db, {
        action: "update_site_config",
        summary: "עדכון כותרת/תת-כותרת/הכרזה בהגדרות האתר",
      });
      return db.siteConfig;
    });

    return NextResponse.json({ ok: true, siteConfig: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת הגדרות האתר." }, { status: 400 });
  }
}
