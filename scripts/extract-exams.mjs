import fs from "fs";
import path from "path";
import { getDocumentProxy } from "unpdf";

const EXAMS_DIR = path.join(process.cwd(), "content", "exams");
const OUT_FILE = path.join(EXAMS_DIR, "exam-texts.json");

function normalizePunctuation(line) {
  return line
    .replace(/\s+([.,?:;!])/g, "$1")
    .replace(/(\d+)\s+\.\s+/g, "$1. ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export async function extractRtlPdfPages(uint8) {
  const pdf = await getDocumentProxy(uint8);
  const pages = [];

  for (let pNum = 1; pNum <= pdf.numPages; pNum++) {
    const page = await pdf.getPage(pNum);
    const tc = await page.getTextContent();
    const lines = new Map();

    for (const item of tc.items) {
      if (!item || typeof item.str !== "string" || !item.str.trim()) continue;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;
      const rawY = Array.isArray(item.transform) ? item.transform[5] : 0;
      const y = Math.round(rawY / 4) * 4;
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y).push({ x, w: item.width || 0, s: item.str });
    }

    const sortedY = Array.from(lines.keys()).sort((a, b) => b - a);
    const pageLines = [];
    for (const y of sortedY) {
      const runs = lines.get(y).sort((a, b) => b.x + b.w - (a.x + a.w));
      const joined = normalizePunctuation(runs.map((r) => r.s).join(" "));
      if (/^(?:\/?המשך מעבר לדף\/?|שימו לב:|בסיום הבחינה|\/?המשך בעמוד \d+\s*\/?)/.test(joined)) continue;
      if (joined) pageLines.push(joined);
    }
    pages.push(pageLines.join("\n"));
  }
  return pages;
}

function matchQuestionHeader(line) {
  // 1) "שאלה 21..." / "21. ..." / "21) ..."
  let m = line.match(/^(?:שאלה\s+)?(\d{1,2})[.)]\s+(.+)$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}. ${m[2]}` };

  // 2) Reversed RTL leading dot: ".21 א. נימים..." or ".24 כאשר..."
  m = line.match(/^\.(\d{1,2})\s+(.+)$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}. ${m[2]}` };

  // 3) Number + immediate Hebrew subpart without dot: "22 א. גידלו..."
  m = line.match(/^(\d{1,2})\s+([א-ה]\.\s*.+)$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}. ${m[2]}` };

  // 4) Standalone "שאלה 11"
  m = line.match(/^שאלה\s+(\d{1,2})\.?$/);
  if (m) return { num: Number(m[1]), cleanLine: `${m[1]}.` };

  return null;
}

export function parseQuestionsFromPages(pages) {
  const fullText = pages.map((p, idx) => `--- עמוד ${idx + 1} ---\n${p}`).join("\n\n");
  const allLines = pages.join("\n").split("\n");
  const questions = {};

  let currentSection = 0; // 0=cover/TOC, 1=Part1(Q1-20), 2=Part2(Q21-27), 3=Part3(research), 4=Part4(deepening)
  let currentQ = null;
  let lastQNum = 0;
  let buffer = [];
  const part3PassageLines = [];
  let seenFirstPart3Question = false;
  const part3QuestionNums = [];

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
    // Skip page headers like "- 5 - ביולוגיה, קיץ תשפ"ד..."
    if (/^-\s*\d+\s*-\s*ביולוגיה/.test(line)) continue;
    if (/^\/\s*המשך/.test(line)) continue;

    // Ignore cover page TOC lines like "פרק ראשון – 32 נקודות" / "...עמודים..."
    const isTocLine = /עמודים\s+\d+/.test(line) || /^פרק\s+(?:ראשון|שני|שלישי|רביעי)\s*[–—-]\s*\d+\s+נקודות/.test(line);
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
      // Only treat as Part 1 start if still before Part 2 and monotonic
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

    if (currentQ) {
      buffer.push(line);
    }
  }
  flush();

  // Extract subparts (e.g. "23א", "23ב") for multi-part open questions (21+)
  for (const [qNum, qText] of Object.entries({ ...questions })) {
    const n = Number(qNum);
    if (!Number.isFinite(n) || n < 20) continue;
    const subLines = qText.split("\n");
    let curSub = null;
    let subBuf = [];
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

  return { fullText, pages, questions };
}

async function main() {
  if (!fs.existsSync(EXAMS_DIR)) {
    console.log("No content/exams directory found.");
    return;
  }
  const files = fs
    .readdirSync(EXAMS_DIR)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .sort();

  if (files.length === 0 && fs.existsSync(OUT_FILE)) {
    console.log(`No PDFs in content/exams/; keeping existing ${OUT_FILE} (${(fs.statSync(OUT_FILE).size / 1024).toFixed(1)} KB)`);
    return;
  }

  const index = {};
  for (const filename of files) {
    const filePath = path.join(EXAMS_DIR, filename);
    const buf = new Uint8Array(fs.readFileSync(filePath));
    const pages = await extractRtlPdfPages(buf);
    const parsed = parseQuestionsFromPages(pages);
    index[filename] = {
      examFilename: filename,
      ...parsed,
      extractedAt: new Date().toISOString(),
    };
    const qKeys = Object.keys(parsed.questions).filter((k) => /^\d+$/.test(k));
    console.log(
      `Indexed ${filename}: ${pages.length} pages, ${qKeys.length} numbered questions (part3: ${parsed.questions["part3_range"] || "none"})`
    );
  }

  fs.writeFileSync(OUT_FILE, JSON.stringify(index, null, 2), "utf-8");
  console.log(`Wrote ${OUT_FILE} (${(fs.statSync(OUT_FILE).size / 1024).toFixed(1)} KB)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error("Failed to extract exams:", err);
    process.exit(1);
  });
}
