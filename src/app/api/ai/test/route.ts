import { NextRequest, NextResponse } from "next/server";
import { ACADEMIC_GUARDRAIL, callGemini, resolveGeminiApiKey, resolveGroqApiKey } from "@/lib/gemini";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const engine: "groq" | "gemini" = body?.engine === "groq" ? "groq" : "gemini";
    const apiKeyOverride = typeof body?.apiKeyOverride === "string" ? body.apiKeyOverride.trim() : undefined;
    const groqKeyOverride = typeof body?.groqKeyOverride === "string" ? body.groqKeyOverride.trim() : undefined;
    const modelOverride = typeof body?.modelOverride === "string" ? body.modelOverride.trim() : undefined;

    if (engine === "groq" && !resolveGroqApiKey(groqKeyOverride)) {
      return NextResponse.json({
        ok: false,
        diagnostic: "חסר מפתח Groq. פתח את המדריך למטה כדי להפיק מפתח חינמי ב-console.groq.com.",
      });
    }

    if (engine === "gemini" && !resolveGeminiApiKey(apiKeyOverride)) {
      return NextResponse.json({
        ok: false,
        diagnostic: "חסר מפתח Gemini. פתח את המדריך למטה כדי להפיק מפתח ב-aistudio.google.com, או בחר במנוע Puter.js.",
      });
    }

    const started = Date.now();
    const res = await callGemini({
      engineOverride: engine,
      apiKeyOverride,
      groqKeyOverride,
      modelOverride,
      systemInstruction: ACADEMIC_GUARDRAIL,
      contents: [
        {
          role: "user",
          parts: [{ text: "ענה במשפט אחד קצר בעברית: מהו תפקיד המיטוכונדריון בתא?" }],
        },
      ],
      jsonMode: false,
      temperature: 0.2,
      maxOutputTokens: 120,
      timeoutMs: 25000,
    });

    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    return NextResponse.json({
      ok: true,
      modelUsed: res.modelUsed,
      endpointUsed: res.endpointUsed,
      diagnostic: `✅ החיבור תקין! מנוע: ${res.endpointUsed} | מודל: ${res.modelUsed} (${elapsed} שנ׳). תשובה: ${res.text.slice(0, 140)}`,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      diagnostic: err instanceof Error ? err.message : "בדיקת החיבור נכשלה.",
    });
  }
}
