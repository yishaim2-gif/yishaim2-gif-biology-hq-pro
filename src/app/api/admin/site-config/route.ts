import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { DEFAULT_SITE_CONFIG, readDbAsync, updateDbAsync } from "@/lib/db";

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
    const body = await req.json();
    const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim().slice(0, 80) : DEFAULT_SITE_CONFIG.title;
    const subtitle = typeof body?.subtitle === "string" && body.subtitle.trim() ? body.subtitle.trim().slice(0, 120) : DEFAULT_SITE_CONFIG.subtitle;
    const announcement = typeof body?.announcement === "string" ? body.announcement.trim().slice(0, 300) : "";
    const version = typeof body?.version === "string" && body.version.trim() ? body.version.trim().slice(0, 20) : DEFAULT_SITE_CONFIG.version;

    const updated = await updateDbAsync((db) => {
      db.siteConfig = { ...db.siteConfig, title, subtitle, announcement, version };
      return db.siteConfig;
    });

    return NextResponse.json({ ok: true, siteConfig: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת הגדרות האתר." }, { status: 400 });
  }
}
