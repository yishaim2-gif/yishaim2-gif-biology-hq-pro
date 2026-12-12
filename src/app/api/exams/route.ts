import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { EXAMS_DIR, getPlayersList, readDbAsync, StoredExam, updateDbAsync } from "@/lib/db";
import { syncContentFolders } from "@/lib/content";
import { extractPdfTextFromBuffer } from "@/lib/exam-texts";
import { uploadToSupabaseStorage } from "@/lib/supabase";

export const runtime = "nodejs";

const ALLOWED = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp"]);
const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function mapExam(e: StoredExam) {
  return {
    id: e.id,
    title: e.title,
    year: e.year,
    moed: e.moed,
    mimeType: e.mimeType,
    sizeBytes: e.sizeBytes,
    hasRubric: Boolean(e.rubricFilename),
    analysis: e.analysis || "",
    hasSolution: Boolean(e.solution),
    officialUrl: e.officialUrl || "",
    uploaderName: e.uploaderName || "",
    createdAt: e.createdAt,
    fileUrl: e.publicUrl || `/api/exams/${e.id}/file`,
    rubricUrl: e.rubricUrl || (e.rubricFilename ? `/api/exams/${e.id}/file?kind=rubric` : ""),
  };
}

export async function GET() {
  try {
    syncContentFolders();
    const db = await readDbAsync();
    const exams = db.exams
      .slice()
      .sort((a, b) => (b.year || "").localeCompare(a.year || "") || b.createdAt.localeCompare(a.createdAt));
    return NextResponse.json({ exams: exams.map(mapExam) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "שגיאה בטעינת הבגרויות." }, { status: 500 });
  }
}

async function saveUpload(file: File): Promise<{ stored: string; ext: string; mime: string; buf: Buffer; publicUrl?: string } | null> {
  const ext = path.extname(path.basename(file.name || "")).toLowerCase();
  if (!ALLOWED.has(ext)) return null;
  const stored = `ex-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    if (!fs.existsSync(EXAMS_DIR)) fs.mkdirSync(EXAMS_DIR, { recursive: true });
    fs.writeFileSync(path.join(EXAMS_DIR, stored), buf);
  } catch {
    // Non-fatal on serverless EROFS
  }
  const publicUrl = (await uploadToSupabaseStorage(stored, buf, MIME[ext])) || undefined;
  return { stored, ext, mime: MIME[ext], buf, publicUrl };
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    const rubric = form.get("rubric");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "יש לבחור קובץ בגרות (PDF או תמונה)." }, { status: 400 });
    }
    if (file.size > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "הקובץ גדול מדי (מקסימום 25MB)." }, { status: 400 });
    }
    const main = await saveUpload(file);
    if (!main) return NextResponse.json({ error: "סוג קובץ לא נתמך (PDF/PNG/JPG/WEBP)." }, { status: 400 });

    let extractedIndex;
    if (main.ext === ".pdf") {
      try {
        extractedIndex = await extractPdfTextFromBuffer(new Uint8Array(main.buf), file.name);
      } catch {
        // non-fatal
      }
    }

    let rub: { stored: string; mime: string; publicUrl?: string; text?: string } | null = null;
    if (rubric instanceof File && rubric.size > 0) {
      const r = await saveUpload(rubric);
      if (r) {
        let rubricText: string | undefined;
        if (r.ext === ".pdf") {
          try {
            const idx = await extractPdfTextFromBuffer(new Uint8Array(r.buf), rubric.name);
            rubricText = idx.fullText.slice(0, 45000);
          } catch {
            // ignore
          }
        }
        rub = { stored: r.stored, mime: r.mime, publicUrl: r.publicUrl, text: rubricText };
      }
    }

    const players = getPlayersList();
    const rawUploader = String(form.get("uploaderName") || "").trim();
    const uploaderName = players.includes(rawUploader) ? rawUploader : players[0];

    const exam: StoredExam = {
      id: `exam-${crypto.randomBytes(5).toString("hex")}`,
      title: String(form.get("title") || "").trim() || path.basename(file.name).replace(main.ext, ""),
      year: String(form.get("year") || "").trim(),
      moed: String(form.get("moed") || "").trim(),
      storedFilename: main.stored,
      publicUrl: main.publicUrl,
      mimeType: main.mime,
      rubricFilename: rub?.stored,
      rubricMime: rub?.mime,
      rubricUrl: rub?.publicUrl,
      rubricText: rub?.text,
      extractedIndex,
      sizeBytes: file.size,
      uploaderName,
      createdAt: new Date().toISOString(),
    };

    await updateDbAsync((db) => {
      db.exams.push(exam);
    });
    return NextResponse.json({ exam: mapExam(exam) }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "שגיאה בהעלאה." }, { status: 500 });
  }
}
