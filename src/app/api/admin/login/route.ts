import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, issueAdminToken, verifyAdminPassword } from "@/lib/admin";
import { appendAuditLog } from "@/lib/audit-log";
import { updateDbAsync } from "@/lib/db";
import { adminLoginSchema, formatZodError } from "@/lib/validation";

export const runtime = "nodejs";

function isHttpsRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://") || process.env.VERCEL === "1";
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = adminLoginSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const result = await verifyAdminPassword(parsed.data.password);

    if (!result.ok) {
      await updateDbAsync((db) => {
        appendAuditLog(db, {
          action: "admin_login_failed",
          summary: result.lockedSeconds
            ? `ניסיון התחברות מנהל שנחסם ל-${Math.ceil(result.lockedSeconds / 60)} דקות`
            : "ניסיון התחברות מנהל עם סיסמה שגויה",
        });
      }).catch(() => undefined);

      if (result.lockedSeconds) {
        const mins = Math.ceil(result.lockedSeconds / 60);
        return NextResponse.json(
          { error: `יותר מדי ניסיונות שגויים. הגישה ננעלה ל-${mins} דקות (${result.lockedSeconds} שניות).` },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: "קוד מפתח שגוי." }, { status: 401 });
    }

    const token = await issueAdminToken();
    await updateDbAsync((db) => {
      appendAuditLog(db, { action: "admin_login", summary: "כניסה מוצלחת לפאנל המנהל" });
    }).catch(() => undefined);

    const res = NextResponse.json({ ok: true, token });
    res.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req),
      path: "/",
      maxAge: 30 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "בקשה לא תקינה." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
