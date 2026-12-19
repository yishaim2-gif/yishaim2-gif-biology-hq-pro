import { getValidUnitIds, LEGACY_SUBCHAPTER_MAP, LEGACY_UNIT_MAP, normalizePlayer } from "@/lib/curriculum";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { parseSummaryMetadataFromFilename, syncContentFolders } from "@/lib/content";
import { getPlayersList, readDbAsync, StoredSummary, SUMMARIES_DIR, updateDbAsync } from "@/lib/db";
import { uploadToSupabaseStorage } from "@/lib/supabase";

export const runtime = "nodejs";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"]);
const MAX_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

function mapSummary(row: StoredSummary) {
  return {
    id: row.id,
    unitId: row.unitId,
    subchapterId: row.subchapterId,
    title: row.title,
    uploaderName: row.uploaderName,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
    fileUrl: row.publicUrl || `/api/summaries/${row.id}/file`,
    ingested: Boolean(row.ingestedAt),
  };
}

export async function GET(req: NextRequest) {
  try {
    syncContentFolders();
    const db = await readDbAsync();
    const unitIdParam = req.nextUrl.searchParams.get("unitId");
    const subParam = req.nextUrl.searchParams.get("subchapterId");
    let rows = db.summaries.slice();
    if (unitIdParam) {
      const requestedUnit = Number(unitIdParam);
      const mappedUnit = LEGACY_UNIT_MAP[requestedUnit] ?? requestedUnit;
      rows = rows.filter((s) => s.unitId === mappedUnit);
    }
    if (subParam) {
      const mappedSub = LEGACY_SUBCHAPTER_MAP[subParam] ?? subParam;
      rows = rows.filter((s) => s.subchapterId === mappedSub);
    }
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({ summaries: rows.map(mapSummary) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת הסיכומים.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();

    const file = formData.get("file");
    const unitRaw = formData.get("unitId");
    const subchapterRaw = String(formData.get("subchapterId") || "").trim();
    const titleRaw = String(formData.get("title") || "").trim();
    const players = getPlayersList();
    const uploaderName = normalizePlayer(formData.get("uploaderName"), players);

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "יש לבחור קובץ להעלאה." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "הקובץ ריק." }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "גודל הקובץ חורג מהמגבלה (15MB)." }, { status: 400 });
    }

    const originalName = path.basename(file.name || "summary.txt");
    const ext = path.extname(originalName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: "סוג קובץ לא נתמך. ניתן להעלות PDF, TXT, MD או תמונות (PNG, JPG, WEBP)." },
        { status: 400 }
      );
    }

    const validUnits = new Set(getValidUnitIds());
    const parsedMeta = parseSummaryMetadataFromFilename(originalName);
    const rawUnitId =
      unitRaw !== null && unitRaw !== "" && Number(unitRaw) > 0
        ? Number(unitRaw)
        : parsedMeta.unitId;
    const unitId = LEGACY_UNIT_MAP[rawUnitId] ?? rawUnitId;
    const rawSub = subchapterRaw || parsedMeta.subchapterId || undefined;
    const subchapterId = rawSub ? (LEGACY_SUBCHAPTER_MAP[rawSub] ?? rawSub) : undefined;

    if (!Number.isInteger(unitId) || (unitId !== 0 && !validUnits.has(unitId))) {
      return NextResponse.json({ error: "יחידת לימוד לא תקינה." }, { status: 400 });
    }

    const id = `sum-${crypto.randomBytes(6).toString("hex")}`;
    const storedFilename = `${id}${ext}`;
    if (!fs.existsSync(SUMMARIES_DIR)) {
      fs.mkdirSync(SUMMARIES_DIR, { recursive: true });
    }
    const targetPath = path.join(SUMMARIES_DIR, storedFilename);

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(targetPath, buffer);

    const mimeMap: Record<string, string> = {
      ".pdf": "application/pdf",
      ".txt": "text/plain; charset=utf-8",
      ".md": "text/markdown; charset=utf-8",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
    };
    const mimeType = file.type || mimeMap[ext] || "application/octet-stream";
    const publicUrl = (await uploadToSupabaseStorage(storedFilename, buffer, mimeType)) || undefined;
    const title = titleRaw || originalName.replace(ext, "");
    const now = new Date().toISOString();

    const summary: StoredSummary = {
      id,
      unitId,
      subchapterId,
      title,
      uploaderName,
      originalFilename: originalName,
      storedFilename,
      publicUrl,
      mimeType,
      sizeBytes: file.size,
      createdAt: now,
    };

    await updateDbAsync((db) => {
      db.summaries.push(summary);
    });

    return NextResponse.json({ summary: mapSummary(summary) }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בהעלאת הקובץ.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
