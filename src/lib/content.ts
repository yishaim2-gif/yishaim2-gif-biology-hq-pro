import crypto from "crypto";
import fs from "fs";
import path from "path";
import { CONTENT_EXAMS_DIR, CONTENT_SUMMARIES_DIR, readDb, updateDb } from "./db";

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function listFiles(dir: string): string[] {
  try {
    return fs.readdirSync(dir).filter((f) => !f.startsWith(".") && MIME[path.extname(f).toLowerCase()]);
  } catch {
    return [];
  }
}

/**
 * Automatically detects Campus IL unitId (1–15) and optional subchapterId (e.g. "4.3")
 * from summary filenames such as "Unit_1_cell.pdf", "יחידה 3 - קרום התא.pdf", "4.2_enzymes.pdf".
 * Returns unitId=0 for general/schedule files.
 */
export function parseSummaryMetadataFromFilename(filename: string): { unitId: number; subchapterId?: string } {
  const lower = filename.toLowerCase();
  if (/לוח|schedule|לוז|לו״ז|תכנית|תוכנית|roadmap/i.test(filename)) {
    return { unitId: 0 };
  }
  // Subchapter match like 4.3 or 13.2
  const subMatch = filename.match(/(?:^|[\s_\-.])(1[0-5]|[1-9])\.([1-9])(?:$|[\s_\-.])/);
  if (subMatch) {
    return {
      unitId: Number(subMatch[1]),
      subchapterId: `${subMatch[1]}.${subMatch[2]}`,
    };
  }
  // Unit match: Unit_1, unit 4, יחידה 2, יח 3, u4
  const unitMatch =
    filename.match(/(?:יחידה|יח׳|יח'|יח|פרק)\s*[-_]?\s*(1[0-5]|[1-9])(?:\D|$)/) ||
    lower.match(/(?:unit|chapter|ch|u)[\s_\-]*(1[0-5]|[1-9])(?:\D|$)/);
  if (unitMatch) {
    return { unitId: Number(unitMatch[1]) };
  }
  return { unitId: 0 };
}

/**
 * Registers any files dropped into ./content/exams and ./content/summaries
 * that are not yet known to the database. Idempotent and cheap.
 */
export function syncContentFolders(): void {
  const db = readDb();
  const knownExams = new Set(db.exams.map((e) => e.storedFilename));
  const knownSummaries = new Set(db.summaries.map((s) => s.storedFilename));
  const newExams = listFiles(CONTENT_EXAMS_DIR).filter((f) => !knownExams.has(`content:${f}`));
  const newSummaries = listFiles(CONTENT_SUMMARIES_DIR).filter((f) => !knownSummaries.has(`content:${f}`));
  if (newExams.length === 0 && newSummaries.length === 0) return;

  const now = new Date().toISOString();
  updateDb((d) => {
    for (const f of newExams) {
      const ext = path.extname(f).toLowerCase();
      const m = f.match(/bagrut_(\d{4})_moed(\d+)/i);
      const stat = fs.statSync(path.join(CONTENT_EXAMS_DIR, f));
      d.exams.push({
        id: `exam-${crypto.createHash("sha1").update(f).digest("hex").slice(0, 10)}`,
        title: m
          ? `בגרות ביולוגיה 043381 – ${m[1]} (${m[2] === "6" ? "קיץ" : m[2] === "5" ? "מועד מיוחד" : `מועד ${m[2]}`})`
          : f.replace(ext, "").replace(/[_-]+/g, " "),
        year: m ? m[1] : "",
        moed: m ? m[2] : "",
        storedFilename: `content:${f}`,
        mimeType: MIME[ext],
        sizeBytes: stat.size,
        officialUrl: m ? `https://meyda.education.gov.il/sheeloney_bagrut/${m[1]}/${m[2]}/HEB/43381.pdf` : undefined,
        uploaderName: "מאגר משרד החינוך",
        createdAt: now,
      });
    }
    for (const f of newSummaries) {
      const ext = path.extname(f).toLowerCase();
      const stat = fs.statSync(path.join(CONTENT_SUMMARIES_DIR, f));
      const meta = parseSummaryMetadataFromFilename(f);
      d.summaries.push({
        id: `sum-${crypto.createHash("sha1").update(f).digest("hex").slice(0, 10)}`,
        unitId: meta.unitId,
        subchapterId: meta.subchapterId,
        title: f.replace(ext, "").replace(/[_-]+/g, " "),
        uploaderName: "תיקיית content",
        originalFilename: f,
        storedFilename: `content:${f}`,
        mimeType: MIME[ext],
        sizeBytes: stat.size,
        createdAt: now,
      });
    }
  });
}
