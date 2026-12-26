import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { getSupabaseServer, insertChatRow, loadChatFromSupabase, logSupabaseError } from "@/lib/supabase";
import { requireAdmin } from "@/lib/admin";
import { appendAuditLog } from "@/lib/audit-log";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { chatMessageSchema, formatZodError, sanitizeTextInput } from "@/lib/validation";
import type { ChatMessage, StudySessionState } from "@/types/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EMOJIS = new Set(["👍", "🔥", "💡", "✅"]);

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDailyTrapQuestion(db: Awaited<ReturnType<typeof readDbAsync>>) {
  const bagrutQs = db.questions.filter((q) => !q.flagged && q.difficulty === "bagrut");
  const pool = bagrutQs.length > 0 ? bagrutQs : db.questions.filter((q) => !q.flagged);
  if (pool.length === 0) return null;

  const key = todayDateKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  const q = pool[hash % pool.length];
  const votes = db.dailyTrapVotes[key] || {};
  return { dateKey: key, question: q, votes };
}

function getActiveStudySession(s?: StudySessionState | null): StudySessionState | null {
  if (!s || !s.active) return null;
  const endMs = new Date(s.startedAt).getTime() + (s.durationMinutes || 20) * 60_000;
  return Date.now() < endMs ? s : null;
}

export async function GET() {
  const [db, sbMessages] = await Promise.all([readDbAsync(), loadChatFromSupabase()]);
  // Merge reactions cached in db.chatMessages if Supabase doesn't have a reactions column
  const reactionById = new Map(db.chatMessages.map((m) => [m.id, m.reactions]));
  const rawMessages = sbMessages && sbMessages.length > 0 ? sbMessages : db.chatMessages.slice(-120);
  const messages = rawMessages.map((m) => ({
    ...m,
    reactions: m.reactions || reactionById.get(m.id),
  }));
  const dailyTrap = getDailyTrapQuestion(db);
  const studySession = getActiveStudySession(db.studySession);
  return NextResponse.json({ messages, dailyTrap, studySession });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // 1. Vote on daily trap question
    if (body?.action === "vote_daily_trap") {
      const optionIndex = Number(body?.optionIndex);
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) {
        return NextResponse.json({ error: "אפשרות לא תקינה." }, { status: 400 });
      }
      const key = todayDateKey();
      const votes = await updateDbAsync((db) => {
        const players = getPlayersList(db);
        const reqPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
        const playerName = players.includes(reqPlayer) ? reqPlayer : players[0];
        if (!db.dailyTrapVotes[key]) db.dailyTrapVotes[key] = {};
        db.dailyTrapVotes[key][playerName] = optionIndex;
        return db.dailyTrapVotes[key];
      });
      return NextResponse.json({ ok: true, votes });
    }

    // 2. Toggle quick emoji reaction on message
    if (body?.action === "react") {
      const messageId = typeof body?.messageId === "string" ? body.messageId : "";
      const emoji = typeof body?.emoji === "string" ? body.emoji : "";
      if (!messageId || !ALLOWED_EMOJIS.has(emoji)) {
        return NextResponse.json({ error: "תגובה לא תקינה." }, { status: 400 });
      }
      const updatedMsg = await updateDbAsync((db) => {
        const players = getPlayersList(db);
        const reqPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
        const playerName = players.includes(reqPlayer) ? reqPlayer : players[0];
        const target = db.chatMessages.find((m) => m.id === messageId);
        if (!target) return null;
        if (!target.reactions) target.reactions = {};
        const current = target.reactions[emoji] || [];
        target.reactions[emoji] = current.includes(playerName)
          ? current.filter((p) => p !== playerName)
          : [...current, playerName];
        if (target.reactions[emoji].length === 0) {
          delete target.reactions[emoji];
        }
        return target;
      });
      if (!updatedMsg) return NextResponse.json({ error: "ההודעה לא נמצאה." }, { status: 404 });
      return NextResponse.json({ ok: true, reactions: updatedMsg.reactions || {} });
    }

    // 3. Group Silent Study Session (Pomodoro 20m)
    if (body?.action === "study_session") {
      const op = String(body?.op || "");
      const durationMinutes = Math.max(5, Math.min(60, Number(body?.durationMinutes) || 20));
      const session = await updateDbAsync((db) => {
        const players = getPlayersList(db);
        const reqPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
        const playerName = players.includes(reqPlayer) ? reqPlayer : players[0];
        const current = getActiveStudySession(db.studySession);

        if (op === "stop") {
          db.studySession = null;
          return null;
        }
        if (op === "start" || !current) {
          db.studySession = {
            active: true,
            startedAt: new Date().toISOString(),
            durationMinutes,
            hostName: playerName,
            participants: [playerName],
          };
          return db.studySession;
        }
        if (op === "join") {
          if (!current.participants.includes(playerName)) {
            current.participants = [...current.participants, playerName];
          }
          db.studySession = current;
          return db.studySession;
        }
        if (op === "leave") {
          current.participants = current.participants.filter((p) => p !== playerName);
          if (current.participants.length === 0) {
            db.studySession = null;
            return null;
          }
          db.studySession = current;
          return db.studySession;
        }
        return current;
      });
      return NextResponse.json({ ok: true, studySession: session });
    }

    // 4. Weekly Group Digest card generator
    if (body?.action === "post_digest") {
      const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const digestMsg = await updateDbAsync((db) => {
        const players = getPlayersList(db);
        const recentEntries = db.leaderboard.filter(
          (e) => new Date(e.createdAt).getTime() >= weekAgoMs
        );
        const totalQuestionsWeek = recentEntries.reduce((acc, e) => acc + (e.total || 0), 0);
        const bestStreakEntry = recentEntries.reduce(
          (best, e) => ((e.streak || 0) > (best?.streak || 0) ? e : best),
          recentEntries[0]
        );

        // Toughest unit (most wrongBank items)
        const unitMisses = new Map<number, number>();
        const qUnitMap = new Map(db.questions.map((q) => [q.id, q.unitId]));
        for (const wb of db.wrongBank) {
          const uid = qUnitMap.get(wb.questionId);
          if (uid) unitMisses.set(uid, (unitMisses.get(uid) || 0) + 1);
        }
        let toughestText = "כל היחידות מאוזנות 👍";
        let maxMiss = 0;
        for (const [uid, count] of unitMisses.entries()) {
          if (count > maxMiss) {
            maxMiss = count;
            const u = CAMPUS_IL_UNITS.find((x) => x.id === uid);
            if (u) toughestText = `יחידה ${u.id}: ${u.shortTitle} (${count} שאלות לחיזוק)`;
          }
        }

        const nextMilestone =
          db.schedule.find((m) => (m.completedBy || []).length < players.length) || db.schedule[0];
        const hebrewDateStr = new Intl.DateTimeFormat("he-IL-u-ca-hebrew", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(new Date());

        const text = [
          `📊 סיכום שבועי של המגמה (${hebrewDateStr})`,
          `• סה״כ שאלות שנפתרו השבוע בקבוצה: ${totalQuestionsWeek}`,
          `• שיא רצף השבוע: ${
            bestStreakEntry && bestStreakEntry.streak > 0
              ? `${bestStreakEntry.playerName} (${bestStreakEntry.streak} ברצף)`
              : "טרם נקבע שיא השבוע – קדימה להישרדות!"
          }`,
          `• נושא מאתגר לחיזוק: ${toughestText}`,
          nextMilestone ? `• היעד הבא בלו״ז: ${nextMilestone.hebrewMonth} — ${nextMilestone.goal}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        const item: ChatMessage = {
          id: `msg-digest-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
          playerName: "מפקדת הביולוגיה",
          text,
          pinned: false,
          createdAt: new Date().toISOString(),
        };
        db.chatMessages.push(item);
        if (db.chatMessages.length > 300) db.chatMessages = db.chatMessages.slice(-300);
        return item;
      });

      {
        await insertChatRow({
          id: digestMsg.id,
          player_name: digestMsg.playerName,
          text: digestMsg.text,
          pinned: false,
          created_at: digestMsg.createdAt,
        });
      }
      return NextResponse.json({ ok: true, message: digestMsg });
    }

    // 5. Standard chat message (never allow raw huge base64 data URIs inside DB!)
    const parsedMsg = chatMessageSchema.safeParse(body);
    if (!parsedMsg.success) {
      return NextResponse.json({ error: formatZodError(parsedMsg.error) }, { status: 400 });
    }
    const text = typeof body?.text === "string" ? sanitizeTextInput(body.text, 1200) : "";
    const sharedQuestion =
      body?.sharedQuestion && typeof body.sharedQuestion === "object" ? body.sharedQuestion : undefined;
    const rawAttachmentUrl = typeof body?.attachmentUrl === "string" ? body.attachmentUrl : undefined;
    if (rawAttachmentUrl && rawAttachmentUrl.startsWith("data:") && rawAttachmentUrl.length > 8192) {
      return NextResponse.json(
        { error: "נא להעלות תמונה דרך כפתור הצילום (/api/chat/upload) ולא כטקסט כבד." },
        { status: 413 }
      );
    }
    const attachmentName =
      typeof body?.attachmentName === "string" ? sanitizeTextInput(body.attachmentName, 120) : undefined;

    if (!text && !sharedQuestion && !rawAttachmentUrl) {
      return NextResponse.json({ error: "הודעה ריקה." }, { status: 400 });
    }

    const msg = await updateDbAsync((db) => {
      const players = getPlayersList(db);
      const reqPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
      const playerName = players.includes(reqPlayer) ? reqPlayer : players[0];

      const item: ChatMessage = {
        id: `msg-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        playerName,
        text,
        replyToId: typeof body?.replyToId === "string" ? body.replyToId : undefined,
        replyPreview:
          typeof body?.replyPreview === "string" ? sanitizeTextInput(body.replyPreview, 120) : undefined,
        attachmentUrl: rawAttachmentUrl,
        attachmentName,
        sharedQuestion,
        reactions: {},
        pinned: false,
        createdAt: new Date().toISOString(),
      };
      db.chatMessages.push(item);
      if (db.chatMessages.length > 300) {
        db.chatMessages = db.chatMessages.slice(-300);
      }
      return item;
    });

    {
      await insertChatRow({
        id: msg.id,
        player_name: msg.playerName,
        text: msg.text,
        reply_to_id: msg.replyToId || null,
        reply_preview: msg.replyPreview || null,
        attachment_url: msg.attachmentUrl || null,
        attachment_name: msg.attachmentName || null,
        shared_question: msg.sharedQuestion || null,
        pinned: false,
        created_at: msg.createdAt,
      });
    }

    return NextResponse.json({ ok: true, message: msg });
  } catch (err) {
    console.error("[chat] POST failed:", err);
    return NextResponse.json({ error: "שגיאה בשליחת הודעה." }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) return NextResponse.json({ error: "חסר מזהה הודעה." }, { status: 400 });
    const pinned = Boolean(body?.pinned);

    await updateDbAsync((db) => {
      const target = db.chatMessages.find((m) => m.id === id);
      if (target) target.pinned = pinned;
    });

    const sb = getSupabaseServer();
    if (sb) {
      const { error } = await sb.from("chat_messages").update({ pinned }).eq("id", id);
      if (error) logSupabaseError("update chat_messages", error);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון הודעה." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const requester = req.nextUrl.searchParams.get("player") || "";
  if (!id) return NextResponse.json({ error: "חסר מזהה הודעה." }, { status: 400 });

  const isAdmin = await requireAdmin(req);
  let removed = false;
  await updateDbAsync((db) => {
    const target = db.chatMessages.find((m) => m.id === id);
    if (!target) return;
    if (!isAdmin && target.playerName !== requester) return;
    db.chatMessages = db.chatMessages.filter((m) => m.id !== id);
    removed = true;
    if (isAdmin) {
      appendAuditLog(db, {
        action: "delete_chat_message",
        target: target.playerName,
        summary: "מחיקת הודעה בצ׳אט המגמה ע״י המנהל",
      });
    }
  });

  if (!removed) return NextResponse.json({ error: "אין הרשאה למחוק הודעה זו." }, { status: 403 });

  const sb = getSupabaseServer();
  if (sb) {
    const { error } = await sb.from("chat_messages").delete().eq("id", id);
    if (error) logSupabaseError("delete chat_messages", error);
  }

  return NextResponse.json({ ok: true });
}
