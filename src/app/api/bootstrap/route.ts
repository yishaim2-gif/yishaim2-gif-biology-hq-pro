import { NextRequest, NextResponse } from "next/server";
import { getBootstrapDataAsync } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const player = req.nextUrl.searchParams.get("player") ?? undefined;
    const data = await getBootstrapDataAsync(player);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת נתוני המפקדה.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
