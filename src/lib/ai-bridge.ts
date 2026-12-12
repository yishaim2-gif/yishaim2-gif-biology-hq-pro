import { AsyncLocalStorage } from "async_hooks";
import { NextResponse } from "next/server";
import type { GeminiCallOptions } from "./gemini";

export type BridgeEngine = "puter" | "groq" | "gemini" | "server";

export interface BridgeAiResult {
  text: string;
  model?: string;
}

export interface ClientAiRequest {
  systemInstruction: string;
  contents: GeminiCallOptions["contents"];
  jsonMode: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}

interface BridgeStore {
  engine: BridgeEngine;
  model?: string;
  apiKeyOverride?: string;
  groqKeyOverride?: string;
  results: BridgeAiResult[];
  callIndex: number;
  pending: ClientAiRequest | null;
}

const storage = new AsyncLocalStorage<BridgeStore>();

export const NEEDS_CLIENT_AI = "__NEEDS_CLIENT_AI__";

export function getBridgeStore(): BridgeStore | undefined {
  return storage.getStore();
}

export function bridgeIntercept(options: GeminiCallOptions): { text: string; modelUsed: string } | null {
  const store = storage.getStore();
  if (!store || store.engine !== "puter") return null;
  const idx = store.callIndex++;
  const cached = store.results[idx];
  if (cached && typeof cached.text === "string" && cached.text.trim()) {
    return { text: cached.text, modelUsed: cached.model || "puter" };
  }
  store.pending = {
    systemInstruction: options.systemInstruction,
    contents: options.contents,
    jsonMode: Boolean(options.jsonMode),
    temperature: options.temperature,
    maxOutputTokens: options.maxOutputTokens,
  };
  throw new Error(NEEDS_CLIENT_AI);
}

export async function withAiBridge(
  body: Record<string, unknown> | null | undefined,
  handler: () => Promise<Response>
): Promise<Response> {
  const rawEngine = body?.engine;
  const engine: BridgeEngine =
    rawEngine === "puter" || rawEngine === "groq" || rawEngine === "gemini" || rawEngine === "server"
      ? rawEngine
      : "server";
  const model = typeof body?.aiModel === "string" && body.aiModel.trim() ? body.aiModel.trim() : undefined;
  const apiKeyOverride =
    typeof body?.apiKeyOverride === "string" && body.apiKeyOverride.trim() ? body.apiKeyOverride.trim() : undefined;
  const groqKeyOverride =
    typeof body?.groqKeyOverride === "string" && body.groqKeyOverride.trim() ? body.groqKeyOverride.trim() : undefined;
  const results = Array.isArray(body?.aiResults) ? (body!.aiResults as BridgeAiResult[]) : [];
  const store: BridgeStore = {
    engine,
    model,
    apiKeyOverride,
    groqKeyOverride,
    results,
    callIndex: 0,
    pending: null,
  };

  return storage.run(store, async () => {
    let res: Response;
    try {
      res = await handler();
    } catch (err) {
      if (store.pending) {
        return NextResponse.json({ needsClientAi: true, request: store.pending, callIndex: store.callIndex - 1 });
      }
      const message = err instanceof Error ? err.message : "שגיאה בלתי צפויה.";
      return NextResponse.json({ error: message }, { status: 500 });
    }
    if (store.pending) {
      return NextResponse.json({ needsClientAi: true, request: store.pending, callIndex: store.callIndex - 1 });
    }
    return res;
  });
}
