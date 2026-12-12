import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getPlayersList, readDbAsync, updateDbAsync } from "@/lib/db";
import { getSupabaseServer, loadLiveRoomsFromSupabase } from "@/lib/supabase";
import type { LiveRoom } from "@/types/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [db, sbRooms] = await Promise.all([readDbAsync(), loadLiveRoomsFromSupabase()]);
  const rooms = sbRooms && sbRooms.length > 0 ? sbRooms : db.liveRooms.slice(0, 20);
  return NextResponse.json({ rooms });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const unitId = Number(body?.unitId) || 0;
    const count = body?.count === 10 ? 10 : 5;

    const room = await updateDbAsync((db) => {
      const players = getPlayersList(db);
      const reqHost = typeof body?.hostName === "string" ? body.hostName.trim() : "";
      const hostName = players.includes(reqHost) ? reqHost : players[0];

      const pool = db.questions.filter((q) => !q.flagged && (unitId === 0 || q.unitId === unitId));
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, count);
      const questionIds = shuffled.map((q) => q.id);

      const title =
        typeof body?.title === "string" && body.title.trim()
          ? body.title.trim().slice(0, 80)
          : unitId > 0
            ? `תרגול חי: יחידה ${unitId} (${count} שאלות)`
            : `תרגול חי מעורב (${count} שאלות)`;

      const created: LiveRoom = {
        id: `room-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        title,
        hostName,
        unitId,
        questionIds,
        participants: [{ playerName: hostName, score: 0, answered: 0, weakUnits: [], finished: false }],
        status: "open",
        createdAt: new Date().toISOString(),
      };

      db.liveRooms.unshift(created);
      if (db.liveRooms.length > 30) db.liveRooms = db.liveRooms.slice(0, 30);

      db.chatMessages.push({
        id: `msg-room-${created.id}`,
        playerName: hostName,
        text: `🚀 פתחתי חדר תרגול חי משותף: "${title}"! לחצו למעלה על "הצטרף לחדר" כדי לפתור יחד את אותן השאלות.`,
        createdAt: created.createdAt,
      });

      return created;
    });

    const sb = getSupabaseServer();
    if (sb) {
      await Promise.all([
        sb.from("live_rooms").insert({
          id: room.id,
          title: room.title,
          host_name: room.hostName,
          unit_id: room.unitId,
          question_ids: room.questionIds,
          participants: room.participants,
          status: room.status,
          created_at: room.createdAt,
        }),
        sb.from("chat_messages").insert({
          id: `msg-room-${room.id}`,
          player_name: room.hostName,
          text: `🚀 פתחתי חדר תרגול חי משותף: "${room.title}"! לחצו למעלה על "הצטרף לחדר" כדי לפתור יחד את אותן השאלות.`,
          created_at: room.createdAt,
        }),
      ]);
    }

    return NextResponse.json({ ok: true, room });
  } catch {
    return NextResponse.json({ error: "שגיאה בפתיחת חדר תרגול חי." }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const roomId = typeof body?.roomId === "string" ? body.roomId : "";
    if (!roomId) return NextResponse.json({ error: "חסר מזהה חדר." }, { status: 400 });

    const updated = await updateDbAsync((db) => {
      const players = getPlayersList(db);
      const reqPlayer = typeof body?.playerName === "string" ? body.playerName.trim() : "";
      const playerName = players.includes(reqPlayer) ? reqPlayer : players[0];

      const room = db.liveRooms.find((r) => r.id === roomId);
      if (!room) return null;

      let part = room.participants.find((p) => p.playerName === playerName);
      if (!part) {
        part = { playerName, score: 0, answered: 0, weakUnits: [], finished: false };
        room.participants.push(part);
      }

      if (typeof body?.score === "number") part.score = body.score;
      if (typeof body?.answered === "number") part.answered = body.answered;
      if (Array.isArray(body?.weakUnits)) part.weakUnits = body.weakUnits.map(Number);
      if (typeof body?.finished === "boolean") part.finished = body.finished;
      if (body?.status === "closed") room.status = "closed";

      return { ...room };
    });

    if (!updated) return NextResponse.json({ error: "החדר לא נמצא." }, { status: 404 });

    const sb = getSupabaseServer();
    if (sb) {
      await sb
        .from("live_rooms")
        .update({ participants: updated.participants, status: updated.status })
        .eq("id", roomId);
    }

    return NextResponse.json({ ok: true, room: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון חדר תרגול." }, { status: 400 });
  }
}
