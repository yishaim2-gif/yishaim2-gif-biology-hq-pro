import { NextResponse } from "next/server";
import { getServerProviderStats } from "@/lib/ai-router-meta";

export const runtime = "nodejs";

export async function GET() {
  try {
    const stats = await getServerProviderStats();
    return NextResponse.json({
      ok: true,
      ...stats,
      configuredProviders: {
        gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
        groq: Boolean(process.env.GROQ_API_KEY?.trim()),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
        cloudflare: Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim()),
        sambanova: Boolean(process.env.SAMBANOVA_API_KEY?.trim()),
      },
    });
  } catch {
    return NextResponse.json({ ok: false, counts: {} }, { status: 500 });
  }
}
