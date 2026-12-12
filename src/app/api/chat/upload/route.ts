import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { CHAT_DIR, resolveStoredPath } from "@/lib/db";
import { uploadToSupabaseStorage } from "@/lib/supabase";

export const runtime = "nodejs";

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".pdf"]);
const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "לא צורף קובץ." }, { status: 400 });
    }
    if (file.size > 3.5 * 1024 * 1024) {
      return NextResponse.json({ error: "הקובץ גדול מדי (מקסימום 3.5MB)." }, { status: 413 });
    }

    const origName = path.basename(file.name || "attachment.jpg");
    const ext = path.extname(origName).toLowerCase() || ".jpg";
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json({ error: "סוג קובץ לא נתמך (נתמך: תמונות ו-PDF)." }, { status: 400 });
    }

    const mime = file.type || MIME_BY_EXT[ext] || "application/octet-stream";
    const storedName = `chat-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const publicUrl = await uploadToSupabaseStorage(storedName, buffer, mime, "chat");
    if (publicUrl) {
      return NextResponse.json({
        ok: true,
        attachmentUrl: publicUrl,
        attachmentName: origName,
      });
    }

    fs.mkdirSync(CHAT_DIR, { recursive: true });
    fs.writeFileSync(resolveStoredPath("chat", storedName), buffer);

    return NextResponse.json({
      ok: true,
      attachmentUrl: `/api/chat/file/${encodeURIComponent(storedName)}`,
      attachmentName: origName,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "שגיאה בהעלאת הקובץ לצ׳אט." },
      { status: 500 }
    );
  }
}
