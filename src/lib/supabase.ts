import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { ChatMessage, LiveRoom } from "@/types/app";

let cachedServerClient: SupabaseClient | null = null;
let cachedBrowserClient: SupabaseClient | null = null;

/** Strip whitespace, newlines and wrapping quotes that often sneak into Vercel env values. */
function cleanEnv(v: string | undefined): string {
  return (v || "").replace(/[\r\n]/g, "").trim().replace(/^["']|["']$/g, "").trim();
}

function getSupabaseEnv(): { url: string; key: string } | null {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  const key = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

/** Log a Supabase error loudly so it shows up in Vercel Runtime Logs. */
export function logSupabaseError(where: string, error: unknown): void {
  const e = error as { message?: string; code?: string; details?: string; hint?: string } | null;
  console.error(
    `[supabase] ${where} FAILED: ${e?.message || String(error)} | code=${e?.code || "-"} | details=${e?.details || "-"} | hint=${e?.hint || "-"}`
  );
}

/** fetch that never uses the Next.js data cache (otherwise reads return stale data and writes may be deduped). */
const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

/** Server-side Supabase client (uses service role key if provided, otherwise anon key). */
export function getSupabaseServer(): SupabaseClient | null {
  if (cachedServerClient) return cachedServerClient;
  const env = getSupabaseEnv();
  if (!env) return null;
  try {
    cachedServerClient = createClient(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: noStoreFetch },
    });
  } catch (err) {
    logSupabaseError("createClient", err);
    return null;
  }
  return cachedServerClient;
}

/** Browser-side Supabase client for Realtime subscriptions (chat_messages & live_rooms). */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !key) return null;
  if (cachedBrowserClient) return cachedBrowserClient;
  cachedBrowserClient = createClient(url, key);
  return cachedBrowserClient;
}

/** Upload a file buffer to Supabase Storage bucket `summaries` and return its public URL. */
export async function uploadToSupabaseStorage(
  filename: string,
  buffer: Buffer,
  contentType: string,
  folder = ""
): Promise<string | null> {
  const client = getSupabaseServer();
  if (!client) return null;
  try {
    const cleanFile = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const safePath = folder ? `${folder.replace(/^\/+|\/+$/g, "")}/${cleanFile}` : cleanFile;
    const { error } = await client.storage.from("summaries").upload(safePath, buffer, {
      contentType,
      upsert: true,
    });
    if (error) {
      logSupabaseError("storage.upload", error);
      return null;
    }
    const { data } = client.storage.from("summaries").getPublicUrl(safePath);
    return data?.publicUrl || null;
  } catch (err) {
    logSupabaseError("select live_rooms (exception)", err);
    return null;
  }
}

/** Upsert a single row of the shared `biohq_state` table with retry so writes never silently drop. */
export async function upsertStateRow(id: string, payload: unknown, retries = 2): Promise<boolean> {
  const client = getSupabaseServer();
  if (!client) return false;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { error } = await client.from("biohq_state").upsert({
        id,
        payload,
        updated_at: new Date().toISOString(),
      });
      if (!error) return true;
      logSupabaseError(`upsert biohq_state[${id}] (attempt ${attempt + 1})`, error);
    } catch (err) {
      logSupabaseError(`upsert biohq_state[${id}] (exception attempt ${attempt + 1})`, err);
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
    }
  }
  return false;
}

export async function loadStateRowWithStatus<T>(
  id: string
): Promise<{ status: "ok"; data: T } | { status: "not_found" } | { status: "error" }> {
  const client = getSupabaseServer();
  if (!client) return { status: "error" };
  for (let attempt = 0; attempt <= 1; attempt++) {
    try {
      const { data, error } = await client.from("biohq_state").select("payload").eq("id", id).maybeSingle();
      if (error) {
        logSupabaseError(`select biohq_state[${id}] (attempt ${attempt + 1})`, error);
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 150));
          continue;
        }
        return { status: "error" };
      }
      if (!data || data.payload === null || data.payload === undefined) {
        return { status: "not_found" };
      }
      return { status: "ok", data: data.payload as T };
    } catch (err) {
      logSupabaseError(`select biohq_state[${id}] (exception attempt ${attempt + 1})`, err);
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 150));
        continue;
      }
      return { status: "error" };
    }
  }
  return { status: "error" };
}

export async function loadStateRow<T>(id: string): Promise<T | null> {
  const res = await loadStateRowWithStatus<T>(id);
  return res.status === "ok" ? res.data : null;
}

/** Load all rows whose id starts with the given prefix (e.g. "player:"). */
export async function listStateRows<T>(prefix: string): Promise<Array<{ id: string; payload: T }>> {
  const client = getSupabaseServer();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from("biohq_state")
      .select("id,payload")
      .like("id", `${prefix}%`)
      .limit(500);
    if (error) logSupabaseError(`list biohq_state[${prefix}*]`, error);
    if (error || !Array.isArray(data)) return [];
    return data
      .filter((r) => r && typeof r.id === "string" && r.payload)
      .map((r) => ({ id: String(r.id), payload: r.payload as T }));
  } catch (err) {
    logSupabaseError("list biohq_state (exception)", err);
    return [];
  }
}

export interface StateRowMeta {
  id: string;
  updatedAt: string;
  sizeBytes: number;
}

/** List metadata (id, updated_at, approximate payload size) for all biohq_state rows for admin health monitor. */
export async function listAllStateRowsMeta(): Promise<StateRowMeta[]> {
  const client = getSupabaseServer();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from("biohq_state")
      .select("id,updated_at,payload")
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error || !Array.isArray(data)) return [];
    return data.map((r) => ({
      id: String(r.id || ""),
      updatedAt: String(r.updated_at || ""),
      sizeBytes: r.payload ? JSON.stringify(r.payload).length : 0,
    }));
  } catch (err) {
    logSupabaseError("listAllStateRowsMeta (exception)", err);
    return [];
  }
}

export async function syncStateToSupabase(payload: unknown): Promise<void> {
  await upsertStateRow("main", payload);
}

export async function loadStateFromSupabase<T>(): Promise<T | null> {
  return loadStateRow<T>("main");
}

export async function loadChatFromSupabase(): Promise<ChatMessage[] | null> {
  const client = getSupabaseServer();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("chat_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(120);
    if (error) logSupabaseError("select chat_messages", error);
    if (error || !Array.isArray(data)) return null;
    return data.reverse().map((r) => ({
      id: String(r.id),
      playerName: String(r.player_name || ""),
      text: String(r.text || ""),
      replyToId: r.reply_to_id ? String(r.reply_to_id) : undefined,
      replyPreview: r.reply_preview ? String(r.reply_preview) : undefined,
      attachmentUrl: r.attachment_url ? String(r.attachment_url) : undefined,
      attachmentName: r.attachment_name ? String(r.attachment_name) : undefined,
      sharedQuestion: r.shared_question || undefined,
      pinned: Boolean(r.pinned),
      createdAt: String(r.created_at || new Date().toISOString()),
    }));
  } catch (err) {
    logSupabaseError("select chat_messages (exception)", err);
    return null;
  }
}

/** Insert/upsert a chat row and LOG any error (supabase-js returns {error}, it does not throw). */
export async function insertChatRow(row: Record<string, unknown>): Promise<boolean> {
  const client = getSupabaseServer();
  if (!client) return false;
  try {
    const { error } = await client.from("chat_messages").upsert(row);
    if (error) {
      logSupabaseError("insert chat_messages", error);
      return false;
    }
    return true;
  } catch (err) {
    logSupabaseError("insert chat_messages (exception)", err);
    return false;
  }
}

export async function loadLiveRoomsFromSupabase(): Promise<LiveRoom[] | null> {
  const client = getSupabaseServer();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("live_rooms")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) logSupabaseError("select live_rooms", error);
    if (error || !Array.isArray(data)) return null;
    return data.map((r) => {
      const qIds = Array.isArray(r.question_ids) ? r.question_ids.map(String) : [];
      const isChavruta = qIds[0] === "__chavruta__";
      return {
        id: String(r.id),
        title: String(r.title || ""),
        hostName: String(r.host_name || ""),
        unitId: Number(r.unit_id || 0),
        subchapterId: isChavruta ? qIds[1] || undefined : undefined,
        pomodoroMode: isChavruta && (qIds[2] === "45-10" || qIds[2] === "25-5") ? qIds[2] : undefined,
        pomodoroStartedAt: isChavruta ? qIds[3] || undefined : undefined,
        questionIds: isChavruta ? [] : qIds,
        participants: Array.isArray(r.participants) ? r.participants : [],
        status: r.status === "closed" ? "closed" : "open",
        createdAt: String(r.created_at || new Date().toISOString()),
      };
    });
  } catch (err) {
    logSupabaseError("select live_rooms (exception)", err);
    return null;
  }
}
