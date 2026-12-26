import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { normalizePlayer } from "@/lib/curriculum";
import { aiHistoryPostSchema, formatZodError, sanitizeTextInput } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface SavedAiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  modelUsed?: string;
  savedToUnit?: number;
  hadImage?: boolean;
}

export interface SavedAiThread {
  id: string;
  title: string;
  tutorMode: "biology" | "strategy" | "tech";
  unitId?: number;
  subchapterId?: string;
  messages: SavedAiMessage[];
  updatedAt: string;
}

function parseThreads(raw: string | undefined): SavedAiThread[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as SavedAiThread[]) : [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const db = await readDbAsync();
  const player = normalizePlayer(req.nextUrl.searchParams.get("player"), getPlayersList(db));
  const threads = parseThreads(db.settings[`ai_chats:${player}`]).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  return NextResponse.json({ threads });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = aiHistoryPostSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    const { action, playerName, threadId, thread } = parsed.data;

    let outThreads: SavedAiThread[] = [];

    await updateDbAsync((db) => {
      const player = normalizePlayer(playerName, getPlayersList(db));
      const key = `ai_chats:${player}`;
      const list = parseThreads(db.settings[key]);

      if (action === "clear_all") {
        outThreads = [];
        db.settings[key] = "[]";
        return;
      }

      if (action === "delete_thread") {
        const id = (threadId || "").trim();
        outThreads = list.filter((t) => t.id !== id);
        db.settings[key] = JSON.stringify(outThreads);
        return;
      }

      if (action === "upsert_thread") {
        const raw = thread;
        if (!raw || typeof raw !== "object" || !raw.id) return;
        const cleanMsgs: SavedAiMessage[] = Array.isArray(raw.messages)
          ? raw.messages
              .filter((m: unknown): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
              .slice(-40)
              .map((m) => ({
                id: sanitizeTextInput(String(m.id || Date.now()), 80),
                role: m.role === "user" ? "user" : "assistant",
                text: sanitizeTextInput(String(m.text || ""), 4000),
                modelUsed: typeof m.modelUsed === "string" ? sanitizeTextInput(m.modelUsed, 60) : undefined,
                savedToUnit: typeof m.savedToUnit === "number" ? m.savedToUnit : undefined,
                hadImage: Boolean(m.imageDataUrl || m.hadImage),
              }))
          : [];

        const firstUser = cleanMsgs.find((m) => m.role === "user")?.text || "";
        const autoTitle =
          (typeof raw.title === "string" && sanitizeTextInput(raw.title, 80)) ||
          firstUser.replace(/\s+/g, " ").trim().slice(0, 48) ||
          "שיחה חדשה";

        const saved: SavedAiThread = {
          id: sanitizeTextInput(String(raw.id), 80),
          title: autoTitle,
          tutorMode: raw.tutorMode === "strategy" || raw.tutorMode === "tech" ? raw.tutorMode : "biology",
          unitId: typeof raw.unitId === "number" ? raw.unitId : undefined,
          subchapterId:
            typeof raw.subchapterId === "string" && raw.subchapterId.trim()
              ? sanitizeTextInput(raw.subchapterId, 20)
              : undefined,
          messages: cleanMsgs,
          updatedAt: new Date().toISOString(),
        };

        const filtered = list.filter((t) => t.id !== saved.id);
        outThreads = [saved, ...filtered].slice(0, 30);
        db.settings[key] = JSON.stringify(outThreads);
      }
    });

    return NextResponse.json({ ok: true, threads: outThreads });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת היסטוריית שיחות." }, { status: 500 });
  }
}
