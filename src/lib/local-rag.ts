"use client";

import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import { ALL_BAGRUT_TRAPS } from "@/lib/bagrut-traps";
import { HebrewMiniSearch, type SearchDocument } from "@/lib/search-index";

export interface RagCitation {
  id: string;
  kind: "summary" | "trap" | "exam";
  title: string;
  excerpt: string;
  unitId?: number;
  subchapterId?: string;
  examId?: string;
  score: number;
}

export interface ExamIndexInput {
  id: string;
  title: string;
  year?: string;
  partsBreakdown?: string;
}

let cachedEngine: { examsSig: string; engine: HebrewMiniSearch } | null = null;

function ensureRagIndex(exams: ExamIndexInput[] = []): HebrewMiniSearch {
  const examsSig = `${exams.length}`;
  if (cachedEngine && cachedEngine.examsSig === examsSig) {
    return cachedEngine.engine;
  }

  const engine = new HebrewMiniSearch();
  const docs: SearchDocument[] = [];

  // 1) All 80 official Cell Course subchapters
  for (const u of CELL_COURSE_UNIT_LIST) {
    for (const sc of Object.values(u.subchapters)) {
      docs.push({
        id: `rag-sub-${sc.id}`,
        title: `${sc.id} — ${sc.title}`,
        tags: `סיכום יחידה ${u.unitId} ${u.title}`,
        body: `${sc.keyPoints.join(" • ")} | טיפ בגרות: ${sc.examTip}`,
        meta: {
          kind: "summary",
          unitId: u.unitId,
          subchapterId: sc.id,
        },
      });
    }
  }

  // 2) All 59 Bagrut traps (043381 rubric warnings)
  for (const t of ALL_BAGRUT_TRAPS) {
    docs.push({
      id: `rag-trap-${t.id}`,
      title: `מוקש בגרות (יחידה ${t.unitId}): ${t.accurateRubric.slice(0, 72)}`,
      tags: `מוקש בגרות 043381 יחידה ${t.unitId} ${t.unitTitle}`,
      body: `טעות נפוצה: ${t.commonMistake}. ניסוח מחוון מדויק: ${t.accurateRubric}`,
      meta: {
        kind: "trap",
        unitId: t.unitId,
      },
    });
  }

  // 3) Bundled & imported Bagrut exams (043381)
  for (const ex of exams) {
    docs.push({
      id: `rag-exam-${ex.id}`,
      title: ex.title,
      tags: `בגרות שאלון 043381 ${ex.year || ""}`,
      body: `שאלון בגרות ${ex.year || ""} ${ex.partsBreakdown || "חלק א ברירה, חלק ב פתוחות, חלק ג אנסין, חלק ד העמקה"}`,
      meta: {
        kind: "exam",
        examId: ex.id,
      },
    });
  }

  engine.addAll(docs);
  cachedEngine = { examsSig, engine };
  return engine;
}

/**
 * Retrieves top N (default 3) most relevant snippets from the local MiniSearch index
 * across 80 summaries, 59 Bagrut traps, and 11+ exams.
 */
export function retrieveRagContext(
  query: string,
  opts?: { exams?: ExamIndexInput[]; limit?: number }
): { citations: RagCitation[]; promptBlock: string } {
  const clean = query.trim();
  if (clean.length < 3) return { citations: [], promptBlock: "" };

  const engine = ensureRagIndex(opts?.exams || []);
  const limit = opts?.limit ?? 3;
  // Require meaningful relevance score so short/generic prompts don't cite unrelated units
  const minScore = clean.split(/\s+/).length <= 2 ? 12 : 7;
  const raw = engine.search(clean, limit * 4).filter((r) => r.score >= minScore);
  if (raw.length === 0) return { citations: [], promptBlock: "" };

  // Aim for diverse top 3 (prefer including a trap only when truly relevant)
  const picked: RagCitation[] = [];
  const seenKinds = new Set<string>();

  for (const r of raw) {
    const m = (r.doc.meta || {}) as {
      kind?: "summary" | "trap" | "exam";
      unitId?: number;
      subchapterId?: string;
      examId?: string;
    };
    const kind = m.kind || "summary";
    if (picked.length < limit && (!seenKinds.has(kind) || raw.length <= limit)) {
      picked.push({
        id: r.doc.id,
        kind,
        title: r.doc.title,
        excerpt: r.snippet || r.doc.body.slice(0, 140),
        unitId: m.unitId,
        subchapterId: m.subchapterId,
        examId: m.examId,
        score: r.score,
      });
      seenKinds.add(kind);
    }
  }
  for (const r of raw) {
    if (picked.length >= limit) break;
    if (picked.some((p) => p.id === r.doc.id)) continue;
    const m = (r.doc.meta || {}) as {
      kind?: "summary" | "trap" | "exam";
      unitId?: number;
      subchapterId?: string;
      examId?: string;
    };
    picked.push({
      id: r.doc.id,
      kind: m.kind || "summary",
      title: r.doc.title,
      excerpt: r.snippet || r.doc.body.slice(0, 140),
      unitId: m.unitId,
      subchapterId: m.subchapterId,
      examId: m.examId,
      score: r.score,
    });
  }

  if (picked.length === 0) return { citations: [], promptBlock: "" };

  const lines = picked.map((c, i) => {
    const tag = c.kind === "trap" ? "מוקש בגרות 043381" : c.kind === "exam" ? "בחינת בגרות" : "סיכום קמפוס IL";
    return `${i + 1}. [${tag}] ${c.title}: ${c.excerpt}`;
  });

  const promptBlock = [
    "[הקשר RAG מקומי מתוך מפקדת הביולוגיה — התבסס וצטט ישירות בניסוחי מחוון 043381]",
    ...lines,
    "הנחיה: אם יש מוקש בגרות רלוונטי למעלה, התרע עליו במפורש בתשובה. השתמש בניסוחי מחוון מדויקים (גורם ← מנגנון ← תוצאה).",
  ].join("\n");

  return { citations: picked, promptBlock };
}
