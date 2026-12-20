import fs from "fs";
import path from "path";
import { resolveStoredPath, StoredExam } from "./db";
import rawExamTextsJson from "../../content/exams/exam-texts.json";

export interface ExamTextIndex {
  examFilename: string;
  fullText: string;
  pages: string[];
  questions: Record<string, string>;
  extractedAt?: string;
}

const INDEX_JSON_PATH = path.join(process.cwd(), "content", "exams", "exam-texts.json");
let cachedStaticIndex: Record<string, ExamTextIndex> | null = null;

export function getStaticExamIndexMap(): Record<string, ExamTextIndex> {
  if (cachedStaticIndex) return cachedStaticIndex;
  cachedStaticIndex = rawExamTextsJson as unknown as Record<string, ExamTextIndex>;
  try {
    if (fs.existsSync(INDEX_JSON_PATH)) {
      const fromDisk = JSON.parse(fs.readFileSync(INDEX_JSON_PATH, "utf-8")) as Record<string, ExamTextIndex>;
      cachedStaticIndex = { ...cachedStaticIndex, ...fromDisk };
    }
  } catch {
    // bundled JSON stays active on serverless
  }
  return cachedStaticIndex;
}

function normalizePunctuation(line: string): string {
  return line
    .replace(/\s+([.,?:;!])/g, "$1")
    .replace(/(\d+)\s+\.\s+/g, "$1. ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function matchQuestionHeader(line: string): { num: number; cleanLine: string } | null {
  let m = line.match(/^(?:שאלה\s+)?(\d{1,2})[.)]\s+(.+)$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}. ${m[2]}` };

  m = line.match(/^\.(\d{1,2})\s+(.+)$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}. ${m[2]}` };

  m = line.match(/^(\d{1,2})\s+([א-ה]\.\s*.+)$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}. ${m[2]}` };

  m = line.match(/^שאלה\s+(\d{1,2})\.?$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}.` };

  return null;
}

export function parseQuestionsFromPages(
  pages: string[],
  examFilename = "uploaded.pdf"
): ExamTextIndex {
  const fullText = pages.map((p, idx) => `--- עמוד ${idx + 1} ---\n${p}`).join("\n\n");
  const allLines = pages.join("\n").split("\n");
  const questions: Record<string, string> = {};

  let currentSection = 0; // 0=cover/TOC, 1=Part1(1-20), 2=Part2(21+), 3=Part3(research), 4=Part4(deepening)
  let currentQ: string | null = null;
  let lastQNum = 0;
  let buffer: string[] = [];
  const part3PassageLines: string[] = [];
  let seenFirstPart3Question = false;
  const part3QuestionNums: number[] = [];

  const flush = () => {
    if (currentQ && buffer.length > 0) {
      const body = buffer.join("\n").trim();
      if (body && !questions[currentQ]) {
        questions[currentQ] = body;
      }
    }
    buffer = [];
  };

  for (const rawLine of allLines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^-\s*\d+\s*-\s*ביולוגיה/.test(line)) continue;
    if (/^\/\s*המשך/.test(line)) continue;

    const isTocLine =
      /עמודים\s+\d+/.test(line) || /^פרק\s+(?:ראשון|שני|שלישי|רביעי)\s*[–—-]\s*\d+\s+נקודות/.test(line);
    if (!isTocLine) {
      if (/^פרק\s+ראשון(?:\s|\(|$)/.test(line)) {
        flush();
        currentQ = null;
        currentSection = 1;
        continue;
      }
      if (/^פרק\s+שני(?:\s|\(|$)/.test(line)) {
        flush();
        currentQ = null;
        currentSection = 2;
        continue;
      }
      if (/^פרק\s+שלישי(?:\s|\(|$)/.test(line)) {
        flush();
        currentQ = null;
        currentSection = 3;
        seenFirstPart3Question = false;
        part3PassageLines.push(line);
        continue;
      }
      if (/^פרק\s+רביעי(?:\s|\(|$)/.test(line)) {
        flush();
        currentQ = null;
        currentSection = 4;
        continue;
      }
    }

    const qMatch = matchQuestionHeader(line);
    if (qMatch) {
      const { num, cleanLine } = qMatch;
      const validInPart1 =
        currentSection <= 1 &&
        num >= 1 &&
        num <= 20 &&
        num > lastQNum &&
        (lastQNum === 0 ? num === 1 : num <= lastQNum + 3);

      const validInPart2Plus =
        num >= 21 &&
        num <= 45 &&
        num > lastQNum &&
        (currentSection >= 2 || lastQNum >= 18);

      if (validInPart1 || validInPart2Plus) {
        flush();
        if (currentSection === 0 && num === 1) currentSection = 1;
        if (currentSection === 1 && num >= 21) currentSection = 2;
        lastQNum = num;
        currentQ = String(num);
        if (currentSection === 3) {
          seenFirstPart3Question = true;
          part3QuestionNums.push(num);
        }
        buffer.push(cleanLine);
        continue;
      }
    }

    if (currentSection === 3 && !seenFirstPart3Question) {
      part3PassageLines.push(line);
    }
    if (currentQ) buffer.push(line);
  }
  flush();

  for (const [qNum, qText] of Object.entries({ ...questions })) {
    const n = Number(qNum);
    if (!Number.isFinite(n) || n < 20) continue;
    const subLines = qText.split("\n");
    let curSub: string | null = null;
    let subBuf: string[] = [];
    const flushSub = () => {
      if (curSub && subBuf.length > 0) {
        questions[`${qNum}${curSub}`] = subBuf.join("\n").trim();
      }
      subBuf = [];
    };
    for (const sl of subLines) {
      const sm = sl.match(/^(?:\d{1,2}\.\s+)?([אבגדה])\.\s+(.+)$/);
      if (sm) {
        flushSub();
        curSub = sm[1];
      }
      if (curSub) subBuf.push(sl);
    }
    flushSub();
  }

  if (part3PassageLines.length > 0) {
    questions["part3_passage"] = part3PassageLines.join("\n").trim();
    if (part3QuestionNums.length > 0) {
      questions["part3_range"] = `${Math.min(...part3QuestionNums)}-${Math.max(...part3QuestionNums)}`;
    }
  }

  return {
    examFilename,
    fullText,
    pages,
    questions,
    extractedAt: new Date().toISOString(),
  };
}

/** Pure-JS runtime PDF text extraction (RTL line-sorted) using unpdf. */
export async function extractPdfTextFromBuffer(
  uint8: Uint8Array,
  filename = "exam.pdf"
): Promise<ExamTextIndex> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(uint8);
  const pages: string[] = [];

  for (let pNum = 1; pNum <= pdf.numPages; pNum++) {
    const page = await pdf.getPage(pNum);
    const tc = await page.getTextContent();
    const lines = new Map<number, Array<{ x: number; w: number; s: string }>>();

    for (const rawItem of tc.items) {
      const item = rawItem as { str?: string; transform?: number[]; width?: number };
      if (!item || typeof item.str !== "string" || !item.str.trim()) continue;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;
      const rawY = Array.isArray(item.transform) ? item.transform[5] : 0;
      const y = Math.round(rawY / 4) * 4;
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y)!.push({ x, w: item.width || 0, s: item.str });
    }

    const sortedY = Array.from(lines.keys()).sort((a, b) => b - a);
    const pageLines: string[] = [];
    for (const y of sortedY) {
      const runs = lines.get(y)!.sort((a, b) => b.x + b.w - (a.x + a.w));
      const joined = normalizePunctuation(runs.map((r) => r.s).join(" "));
      if (/^(?:\/?המשך מעבר לדף\/?|שימו לב:|בסיום הבחינה|\/?המשך בעמוד \d+\s*\/?)/.test(joined)) continue;
      if (joined) pageLines.push(joined);
    }
    pages.push(pageLines.join("\n"));
  }

  return parseQuestionsFromPages(pages, filename);
}

/** Resolves extracted text index for a stored exam (pre-indexed JSON -> DB cached -> live PDF parse). */
export async function resolveExamTextIndex(exam: StoredExam): Promise<ExamTextIndex | null> {
  if (exam.extractedIndex && exam.extractedIndex.fullText) {
    return exam.extractedIndex;
  }
  const cleanName = path.basename(exam.storedFilename.replace(/^content:/, ""));
  const staticMap = getStaticExamIndexMap();
  if (staticMap[cleanName]) {
    return staticMap[cleanName];
  }

  if (exam.mimeType && !exam.mimeType.includes("pdf")) {
    return null;
  }

  try {
    const diskPath = resolveStoredPath("exams", exam.storedFilename);
    if (fs.existsSync(diskPath)) {
      const buf = new Uint8Array(fs.readFileSync(diskPath));
      return await extractPdfTextFromBuffer(buf, cleanName);
    }
    if (exam.publicUrl) {
      const resp = await fetch(exam.publicUrl);
      if (resp.ok) {
        const arr = new Uint8Array(await resp.arrayBuffer());
        return await extractPdfTextFromBuffer(arr, cleanName);
      }
    }
  } catch {
    // ignore extraction error
  }
  return null;
}

/** Extracts text for an exam's official rubric if available. */
export async function resolveRubricText(exam: StoredExam): Promise<string | null> {
  if (exam.rubricText) return exam.rubricText;
  if (!exam.rubricFilename || (exam.rubricMime && !exam.rubricMime.includes("pdf"))) return null;
  try {
    const diskPath = resolveStoredPath("exams", exam.rubricFilename);
    if (!fs.existsSync(diskPath)) return null;
    const idx = await extractPdfTextFromBuffer(new Uint8Array(fs.readFileSync(diskPath)), exam.rubricFilename);
    return idx.fullText.slice(0, 45000);
  } catch {
    return null;
  }
}

/** Parses question number from text like "11", "שאלה 11", "23 ב'", "23ב". */
export function parseQuestionRef(query: string): { baseNum: string; subLetter?: string } | null {
  const cleaned = String(query || "")
    .replace(/['״"]/g, "")
    .trim();
  const m = cleaned.match(/(?:שאלה\s*)?(\d{1,2})\s*(?:סעיף\s*)?([א-ה])?/);
  if (!m) return null;
  return { baseNum: m[1], subLetter: m[2] };
}

/** Returns exact question text (+ Part 3 scientific research passage when relevant). */
export function findQuestionText(index: ExamTextIndex, query: string): string | null {
  const parsed = parseQuestionRef(query);
  if (!parsed) return null;

  const { baseNum, subLetter } = parsed;
  const subKey = subLetter ? `${baseNum}${subLetter}` : "";
  const fullQ = index.questions[baseNum] || "";
  const subQ = subKey ? index.questions[subKey] || "" : "";

  if (!fullQ && !subQ) return null;

  const n = Number(baseNum);
  const parts: string[] = [];
  let p3Min = 27;
  let p3Max = 30;
  if (index.questions["part3_range"]) {
    const rm = index.questions["part3_range"].match(/^(\d+)-(\d+)$/);
    if (rm) {
      p3Min = Number(rm[1]);
      p3Max = Number(rm[2]);
    }
  }
  if (n >= p3Min && n <= p3Max && index.questions["part3_passage"]) {
    parts.push(`קטע המחקר המדעי (פרק שלישי):\n${index.questions["part3_passage"]}`);
  }
  if (fullQ) {
    parts.push(fullQ);
  }
  if (subQ && subQ !== fullQ) {
    parts.push(`מיקוד בסעיף ${subLetter}:\n${subQ}`);
  }
  return parts.join("\n\n");
}

const BAD_PATTERNS = [
  /mime\s*type/i,
  /לא צורף קובץ/,
  /איני יכול לנתח/,
  /לא ניתן לנתח/,
  /cannot (read|access|open|process) (the )?(pdf|file)/i,
  /i cannot see the file/i,
];

export function isValidAiExamOutput(text: string | undefined | null, minLength = 120): boolean {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  if (trimmed.length < minLength) return false;
  return !BAD_PATTERNS.some((rx) => rx.test(trimmed));
}

export interface ExamSearchHit {
  examId: string;
  title: string;
  year: string;
  moed: string;
  questionNumber: string;
  snippet: string;
}

export function searchAcrossExams(keyword: string, dbExams: StoredExam[]): ExamSearchHit[] {
  const q = keyword.trim().toLowerCase();
  if (q.length < 2) return [];

  const staticMap = getStaticExamIndexMap();
  const hits: ExamSearchHit[] = [];

  for (const exam of dbExams) {
    const cleanName = path.basename(exam.storedFilename.replace(/^content:/, ""));
    const idx = exam.extractedIndex || staticMap[cleanName];
    if (!idx) continue;

    const entries = Object.entries(idx.questions).filter(([k]) => /^\d+$/.test(k));
    for (const [qNum, qBody] of entries) {
      const pos = qBody.toLowerCase().indexOf(q);
      if (pos !== -1) {
        const start = Math.max(0, pos - 40);
        const end = Math.min(qBody.length, pos + 140);
        hits.push({
          examId: exam.id,
          title: exam.title,
          year: exam.year,
          moed: exam.moed,
          questionNumber: qNum,
          snippet: (start > 0 ? "…" : "") + qBody.slice(start, end).replace(/\n/g, " ") + (end < qBody.length ? "…" : ""),
        });
      }
    }
  }
  return hits.slice(0, 35);
}
