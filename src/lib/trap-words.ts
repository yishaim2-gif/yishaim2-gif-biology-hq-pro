export interface TextSegment {
  text: string;
  trap: boolean;
  kind?: "negation" | "absolute" | "qualifier";
}

interface TrapPattern {
  phrase: string;
  kind: "negation" | "absolute" | "qualifier";
  allowPrefix?: boolean;
}

// Longest-match first so phrases like "לעולם לא" or "לא נכון" match before shorter ones.
const TRAP_PATTERNS: TrapPattern[] = [
  { phrase: "לעולם לא", kind: "absolute" },
  { phrase: "אף פעם לא", kind: "absolute" },
  { phrase: "אינה נכונה", kind: "negation" },
  { phrase: "אינו נכון", kind: "negation" },
  { phrase: "אינם נכונים", kind: "negation" },
  { phrase: "אינן נכונות", kind: "negation" },
  { phrase: "סביר להניח", kind: "qualifier" },
  { phrase: "הסביר ביותר", kind: "qualifier" },
  { phrase: "הסבירה ביותר", kind: "qualifier" },
  { phrase: "הגורם המגביל", kind: "qualifier" },
  { phrase: "לא ייתכן", kind: "negation" },
  { phrase: "לא נכון", kind: "negation" },
  { phrase: "לא נכונה", kind: "negation" },
  { phrase: "לא תמיד", kind: "negation" },
  { phrase: "לא בהכרח", kind: "negation" },
  { phrase: "אף פעם", kind: "absolute" },
  { phrase: "חוץ מ", kind: "negation" },
  { phrase: "כל ה", kind: "absolute" },
  { phrase: "אינו", kind: "negation", allowPrefix: true },
  { phrase: "אינה", kind: "negation", allowPrefix: true },
  { phrase: "אינם", kind: "negation", allowPrefix: true },
  { phrase: "אינן", kind: "negation", allowPrefix: true },
  { phrase: "אין", kind: "negation", allowPrefix: true },
  { phrase: "שגוי", kind: "negation", allowPrefix: true },
  { phrase: "שגויה", kind: "negation", allowPrefix: true },
  { phrase: "שגויים", kind: "negation", allowPrefix: true },
  { phrase: "שגויות", kind: "negation", allowPrefix: true },
  { phrase: "למעט", kind: "negation" },
  { phrase: "מלבד", kind: "negation" },
  { phrase: "בלבד", kind: "absolute" },
  { phrase: "תמיד", kind: "absolute", allowPrefix: true },
  { phrase: "לעולם", kind: "absolute" },
  { phrase: "בהכרח", kind: "absolute" },
  { phrase: "ביותר", kind: "qualifier" },
  { phrase: "בעיקר", kind: "qualifier" },
  { phrase: "ישירות", kind: "qualifier" },
  { phrase: "ייתכן", kind: "qualifier", allowPrefix: true },
  { phrase: "עשוי", kind: "qualifier", allowPrefix: true },
  { phrase: "עשויה", kind: "qualifier", allowPrefix: true },
  { phrase: "חייב", kind: "absolute", allowPrefix: true },
  { phrase: "חייבת", kind: "absolute", allowPrefix: true },
  { phrase: "הכי", kind: "qualifier" },
  { phrase: "רק", kind: "absolute", allowPrefix: true },
  { phrase: "אף", kind: "negation" },
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const HEB_LETTER = "[\\u0590-\\u05FF]";
const PREFIX_RE = "(?:ו?ש|ש?ה|ו|ב|כ|ל|מ)?";

const COMBINED_REGEX = new RegExp(
  `(?<!${HEB_LETTER})(` +
    TRAP_PATTERNS.map((p) => {
      const core = escapeRegex(p.phrase);
      if (p.phrase.endsWith(" ")) return core;
      return (p.allowPrefix ? PREFIX_RE : "") + core + `(?!(?:${HEB_LETTER}))`;
    }).join("|") +
    `)`,
  "g"
);

const KIND_MAP = new Map<string, "negation" | "absolute" | "qualifier">();
for (const p of TRAP_PATTERNS) {
  KIND_MAP.set(p.phrase, p.kind);
}

function classifyMatch(m: string): "negation" | "absolute" | "qualifier" {
  for (const p of TRAP_PATTERNS) {
    if (m === p.phrase || m.endsWith(p.phrase)) return p.kind;
  }
  return "qualifier";
}

export function tokenizeTrapWords(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  COMBINED_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = COMBINED_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), trap: false });
    }
    const matched = match[0];
    segments.push({ text: matched, trap: true, kind: classifyMatch(matched) });
    lastIndex = match.index + matched.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), trap: false });
  }
  return segments;
}

const STORAGE_KEY = "biohq_trap_words";

export function getTrapEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setTrapEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // ignore
  }
}
