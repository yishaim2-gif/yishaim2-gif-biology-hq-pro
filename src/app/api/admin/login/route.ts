import { NextRequest, NextResponse } from "next/server";
import { issueAdminToken, verifyAdminPassword } from "@/lib/admin";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const password = typeof body?.password === "string" ? body.password : "";
    const result = await verifyAdminPassword(password);

    if (!result.ok) {
      if (result.lockedSeconds) {
        return NextResponse.json(
          { error: `יותר מדי ניסיונות שגויים. נסה שוב בעוד ${result.lockedSeconds} שניות.` },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: "קוד מפתח שגוי." }, { status: 401 });
    }

    const token = await issueAdminToken();
    return NextResponse.json({ ok: true, token });
  } catch {
    return NextResponse.json({ error: "בקשה לא תקינה." }, { status: 400 });
  }
}
