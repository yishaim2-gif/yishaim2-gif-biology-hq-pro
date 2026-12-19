import { NextResponse } from "next/server";
import { getSupabaseServer, isSupabaseConfigured } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Diagnostic: GET /api/health/supabase → shows whether reads/writes to Supabase really work (no secrets exposed). */
export async function GET() {
  const sb = getSupabaseServer();
  if (!isSupabaseConfigured() || !sb) return NextResponse.json({ configured: false });
  const out: Record<string, unknown> = {
    configured: true,
    usesServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
  };
  const w = await sb.from("biohq_state").upsert({ id: "healthcheck", payload: { ok: true }, updated_at: new Date().toISOString() });
  out.biohqStateWrite = w.error ? { error: w.error.message, code: w.error.code, hint: w.error.hint } : "ok";
  const r = await sb.from("biohq_state").select("id", { count: "exact", head: true });
  out.biohqStateRows = r.error ? { error: r.error.message, code: r.error.code } : r.count;
  const c = await sb.from("chat_messages").select("id", { count: "exact", head: true });
  out.chatRows = c.error ? { error: c.error.message, code: c.error.code } : c.count;
  return NextResponse.json(out);
}
