import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { resolveStoredPath } from "@/lib/db";

export const runtime = "nodejs";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ name: string }> }
) {
  const { name } = await context.params;
  const safeName = path.basename(decodeURIComponent(name || ""));
  if (!safeName || safeName.includes("..")) {
    return NextResponse.json({ error: "שם קובץ לא תקין." }, { status: 400 });
  }
  const diskPath = resolveStoredPath("chat", safeName);
  if (!fs.existsSync(diskPath)) {
    return NextResponse.json({ error: "הקובץ לא נמצא." }, { status: 404 });
  }
  const ext = path.extname(safeName).toLowerCase();
  const bytes = fs.readFileSync(diskPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": MIME_BY_EXT[ext] || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
