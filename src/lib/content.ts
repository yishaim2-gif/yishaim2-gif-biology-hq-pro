import crypto from "crypto";
import fs from "fs";
import path from "path";
import { CONTENT_EXAMS_DIR, CONTENT_SUMMARIES_DIR, readDb, updateDb } from "./db";
import { getSubchapterById, getValidUnitIds, LEGACY_SUBCHAPTER_MAP, LEGACY_UNIT_MAP } from "./curriculum";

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
 * Automatically detects any valid curriculum unitId (1–12, 101–108, 201–206, 301–323, plus legacy 13–15)
 * and optional subchapterId (e.g. "4.3", "12.2", "102.1") from summary filenames.
 * Returns unitId=0 for general/schedule files.
 */
export function parseSummaryMetadataFromFilename(filename: string): { unitId: number; subchapterId?: string } {
  const lower = filename.toLowerCase();
  if (/לוח|schedule|לוז|לו״ז|תכנית|תוכנית|roadmap/i.test(filename)) {
    return { unitId: 0 };
  }
  const validUnits = new Set(getValidUnitIds());

  // Subchapter match like 4.3, 12.2, 102.1, 204.2, 312.1 (or legacy 13.2)
  const subMatch = filename.match(/(?:^|[\s_\-.])(\d{1,3})\.(\d{1,2})(?:$|[\s_\-.])/);
  if (subMatch) {
    const rawSub = `${Number(subMatch[1])}.${Number(subMatch[2])}`;
    const mappedSub = LEGACY_SUBCHAPTER_MAP[rawSub] ?? rawSub;
    const foundSub = getSubchapterById(mappedSub);
    if (foundSub) {
      return {
        unitId: foundSub.unit.id,
        subchapterId: foundSub.subchapter.id,
      };
    }
    const rawUnit = Number(subMatch[1]);
    const mappedUnit = LEGACY_UNIT_MAP[rawUnit] ?? rawUnit;
    if (validUnits.has(mappedUnit)) {
      return {
        unitId: mappedUnit,
        subchapterId: mappedSub,
      };
    }
  }

  // Unit match: Unit_1, unit 104, יחידה 12, יח 203, פרק 301, u4
  const unitMatch =
    filename.match(/(?:יחידה|יח׳|יח'|יח|פרק)\s*[-_]?\s*(\d{1,3})(?:\D|$)/) ||
    lower.match(/(?:unit|chapter|ch|u)[\s_\-]*(\d{1,3})(?:\D|$)/);
  if (unitMatch) {
    const rawUnit = Number(unitMatch[1]);
    const mappedUnit = LEGACY_UNIT_MAP[rawUnit] ?? rawUnit;
    if (validUnits.has(mappedUnit)) {
      return { unitId: mappedUnit };
    }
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
