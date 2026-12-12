import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { ChatMessage, LiveRoom } from "@/types/app";

let cachedServerClient: SupabaseClient | null = null;
let cachedBrowserClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
}

/** Server-side Supabase client (uses service role key if provided, otherwise anon key). */
export function getSupabaseServer(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (cachedServerClient) return cachedServerClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!.trim();
  cachedServerClient = createClient(url, key, { auth: { persistSession: false } });
  return cachedServerClient;
}

/** Browser-side Supabase client for Realtime subscriptions (chat_messages & live_rooms). */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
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
    if (error) return null;
    const { data } = client.storage.from("summaries").getPublicUrl(safePath);
    return data?.publicUrl || null;
  } catch {
    return null;
  }
}

/** Upsert a single row of the shared `biohq_state` table (id = "main" | "player:<name>" | "snapshots"). */
export async function upsertStateRow(id: string, payload: unknown): Promise<boolean> {
  const client = getSupabaseServer();
  if (!client) return false;
  try {
    const { error } = await client.from("biohq_state").upsert({
      id,
      payload,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function loadStateRow<T>(id: string): Promise<T | null> {
  const client = getSupabaseServer();
  if (!client) return null;
  try {
    const { data, error } = await client.from("biohq_state").select("payload").eq("id", id).maybeSingle();
    if (error || !data?.payload) return null;
    return data.payload as T;
  } catch {
    return null;
  }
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
    if (error || !Array.isArray(data)) return [];
    return data
      .filter((r) => r && typeof r.id === "string" && r.payload)
      .map((r) => ({ id: String(r.id), payload: r.payload as T }));
  } catch {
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
      .order("created_at", { ascending: true })
      .limit(120);
    if (error || !Array.isArray(data)) return null;
    return data.map((r) => ({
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
  } catch {
    return null;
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
    if (error || !Array.isArray(data)) return null;
    return data.map((r) => ({
      id: String(r.id),
      title: String(r.title || ""),
      hostName: String(r.host_name || ""),
      unitId: Number(r.unit_id || 0),
      questionIds: Array.isArray(r.question_ids) ? r.question_ids.map(String) : [],
      participants: Array.isArray(r.participants) ? r.participants : [],
      status: r.status === "closed" ? "closed" : "open",
      createdAt: String(r.created_at || new Date().toISOString()),
    }));
  } catch {
    return null;
  }
}
