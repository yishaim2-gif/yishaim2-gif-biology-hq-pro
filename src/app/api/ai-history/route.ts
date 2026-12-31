import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync } from "@/lib/db";
import { normalizePlayer } from "@/lib/curriculum";
import { verifyPlayerSessionOrAllow } from "@/lib/session-guard";
import { isSupabaseConfigured, loadStateRowWithStatus, upsertStateRow } from "@/lib/supabase";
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

interface AiChatsRow {
  threads: SavedAiThread[];
  updatedAt: string;
}

const memoryChats = new Map<string, SavedAiThread[]>();

function chatRowId(player: string): string {
  return `ai_chats:${player}`;
}

function parseThreads(raw: unknown): SavedAiThread[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as SavedAiThread[];
  if (typeof raw === "string") {
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? (arr as SavedAiThread[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Reads a player's saved AI conversations from their dedicated isolated Supabase row
 * (`biohq_state` id=`ai_chats:<player>`), seamlessly falling back to legacy `main` settings
 * on first access so zero older chats are ever lost.
 */
async function readPlayerThreads(player: string): Promise<SavedAiThread[]> {
  if (isSupabaseConfigured()) {
    const res = await loadStateRowWithStatus<AiChatsRow>(chatRowId(player));
    if (res.status === "ok" && Array.isArray(res.data?.threads)) {
      const sorted = [...res.data.threads].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
      memoryChats.set(player, sorted);
      return sorted;
    }
    if (res.status === "error" && memoryChats.has(player)) {
      return memoryChats.get(player) || [];
    }
  }

  // Migrate legacy chats stored inside main db.settings
  const db = await readDbAsync();
  const legacy = parseThreads(db.settings[`ai_chats:${player}`]).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
  if (legacy.length > 0 && isSupabaseConfigured()) {
    const check = await loadStateRowWithStatus<AiChatsRow>(chatRowId(player));
    if (check.status === "not_found") {
      await upsertStateRow(chatRowId(player), { threads: legacy, updatedAt: new Date().toISOString() }, 2);
    }
  }
  memoryChats.set(player, legacy);
  return legacy;
}

async function savePlayerThreads(player: string, threads: SavedAiThread[]): Promise<void> {
  const payload: AiChatsRow = {
    threads: threads.slice(0, 50),
    updatedAt: new Date().toISOString(),
  };
  memoryChats.set(player, payload.threads);
  if (isSupabaseConfigured()) {
    const ok = await upsertStateRow(chatRowId(player), payload, 3);
    if (!ok) {
      throw new Error("שמירת היסטוריית שיחות AI לאחסון החיצוני (Supabase) נכשלה.");
    }
  }
}

export async function GET(req: NextRequest) {
  const db = await readDbAsync();
  const player = normalizePlayer(req.nextUrl.searchParams.get("player"), getPlayersList(db));
  const auth = await verifyPlayerSessionOrAllow(req, player);
  if (!auth.allowed) {
    return NextResponse.json({ error: auth.error, threads: [] }, { status: auth.status || 401 });
  }
  const threads = await readPlayerThreads(player);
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

    const db = await readDbAsync();
    const player = normalizePlayer(playerName, getPlayersList(db));
    const auth = await verifyPlayerSessionOrAllow(req, player);
    if (!auth.allowed) {
      return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
    }
    const list = await readPlayerThreads(player);
    let outThreads: SavedAiThread[] = list;

    if (action === "clear_all") {
      outThreads = [];
      await savePlayerThreads(player, outThreads);
      return NextResponse.json({ ok: true, threads: outThreads });
    }

    if (action === "delete_thread") {
      const id = (threadId || "").trim();
      outThreads = list.filter((t) => t.id !== id);
      await savePlayerThreads(player, outThreads);
      return NextResponse.json({ ok: true, threads: outThreads });
    }

    if (action === "upsert_thread") {
      const raw = thread;
      if (!raw || typeof raw !== "object" || !raw.id) {
        return NextResponse.json({ ok: true, threads: outThreads });
      }
      const cleanMsgs: SavedAiMessage[] = Array.isArray(raw.messages)
        ? raw.messages
            .filter((m: unknown): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
            .slice(-60)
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
      outThreads = [saved, ...filtered].slice(0, 50);
      await savePlayerThreads(player, outThreads);
    }

    return NextResponse.json({ ok: true, threads: outThreads });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "שגיאה בשמירת היסטוריית שיחות.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
