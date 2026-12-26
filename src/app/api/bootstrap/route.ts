import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getBootstrapDataAsync } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const player = req.nextUrl.searchParams.get("player") ?? undefined;
    const data = await getBootstrapDataAsync(player);
    const body = JSON.stringify(data);
    const etag = `"${crypto.createHash("sha1").update(body).digest("base64url").slice(0, 20)}"`;

    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "private, no-cache",
        },
      });
    }

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת נתוני המפקדה.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
