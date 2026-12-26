"use client";

/**
 * Pure TypeScript, zero-dependency MiniSearch-style inverted index for Hebrew & English.
 * - Lazy-initialized on first search query (zero startup cost).
 * - Hebrew normalization (niqqud removal, final letters optional folding, punctuation stripping).
 * - Prefix matching + Levenshtein distance <= 1/2 fuzzy typo tolerance.
 * - Weighted field scoring (title > category/tags > body) + matched snippet extraction.
 */

export interface SearchDocument {
  id: string;
  title: string;
  body: string;
  tags?: string;
  meta?: Record<string, unknown>;
}

export interface SearchResult {
  doc: SearchDocument;
  score: number;
  snippet: string;
  matchedTerms: string[];
}

function normalizeHebrew(input: string): string {
  return input
    .toLowerCase()
    // strip Hebrew niqqud / cantillation marks
    .replace(/[\u0591-\u05C7]/g, "")
    // normalize quotes & geresh/gershayim
    .replace(/["'״׳`]/g, "")
    // replace punctuation with spaces
    .replace(/[^\p{L}\p{N}.+-]+/gu, " ")
    .trim();
}

function tokenize(input: string): string[] {
  const norm = normalizeHebrew(input);
  if (!norm) return [];
  const raw = norm.split(/\s+/).filter((t) => t.length >= 2 || /^\d$/.test(t));
  const out = new Set<string>();
  for (const tok of raw) {
    out.add(tok);
    // Hebrew prefix stripping (ה/ב/ל/מ/כ/ו/ש) for better recall on words >= 4 chars
    if (tok.length >= 4 && /^[הבלמכוש]/.test(tok)) {
      out.add(tok.slice(1));
    }
  }
  return Array.from(out);
}

/** Fast bounded Levenshtein distance (returns maxDist+1 early on mismatch). */
function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

function buildSnippet(text: string, terms: string[], maxLen = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLen || terms.length === 0) return clean.slice(0, maxLen) + (clean.length > maxLen ? "…" : "");

  const lower = clean.toLowerCase();
  let bestIdx = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term.toLowerCase());
    if (idx >= 0 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
    }
  }
  if (bestIdx <= 20) return clean.slice(0, maxLen) + "…";
  const start = Math.max(0, bestIdx - 28);
  const end = Math.min(clean.length, start + maxLen);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end)}${end < clean.length ? "…" : ""}`;
}

export class HebrewMiniSearch {
  private docs: SearchDocument[] = [];
  private inverted = new Map<string, Map<number, number>>(); // term -> (docIdx -> weight)
  private vocab: string[] = [];

  addAll(documents: SearchDocument[]): void {
    for (const doc of documents) {
      const docIdx = this.docs.length;
      this.docs.push(doc);

      const titleTokens = tokenize(doc.title);
      const tagTokens = doc.tags ? tokenize(doc.tags) : [];
      const bodyTokens = tokenize(doc.body);

      const indexToken = (tok: string, weight: number) => {
        let postings = this.inverted.get(tok);
        if (!postings) {
          postings = new Map<number, number>();
          this.inverted.set(tok, postings);
        }
        postings.set(docIdx, (postings.get(docIdx) || 0) + weight);
      };

      for (const tok of titleTokens) indexToken(tok, 4.0);
      for (const tok of tagTokens) indexToken(tok, 2.5);
      for (const tok of bodyTokens) indexToken(tok, 1.0);
    }
    this.vocab = Array.from(this.inverted.keys());
  }

  search(rawQuery: string, limit = 30): SearchResult[] {
    const qNorm = normalizeHebrew(rawQuery);
    if (!qNorm) return [];
    const qTokens = qNorm.split(/\s+/).filter((t) => t.length >= 1);
    if (qTokens.length === 0) return [];

    const scoreMap = new Map<number, { score: number; matched: Set<string> }>();

    const addHit = (docIdx: number, pts: number, matchedTerm: string) => {
      let entry = scoreMap.get(docIdx);
      if (!entry) {
        entry = { score: 0, matched: new Set<string>() };
        scoreMap.set(docIdx, entry);
      }
      entry.score += pts;
      entry.matched.add(matchedTerm);
    };

    for (const qt of qTokens) {
      const qtStripped = qt.length >= 4 && /^[הבלמכוש]/.test(qt) ? qt.slice(1) : qt;
      const candidates = qtStripped !== qt ? [qt, qtStripped] : [qt];

      let foundExactOrPrefix = false;
      for (const c of candidates) {
        // 1. Exact match
        const exact = this.inverted.get(c);
        if (exact) {
          foundExactOrPrefix = true;
          for (const [docIdx, w] of exact.entries()) {
            addHit(docIdx, w * 3.0, c);
          }
        }
        // 2. Prefix match
        if (c.length >= 2) {
          for (const vt of this.vocab) {
            if (vt !== c && vt.startsWith(c)) {
              foundExactOrPrefix = true;
              const postings = this.inverted.get(vt);
              if (postings) {
                for (const [docIdx, w] of postings.entries()) {
                  addHit(docIdx, w * 1.4, c);
                }
              }
            }
          }
        }
      }

      // 3. Fuzzy typo tolerance (Levenshtein distance <= 1 for 3-5 chars, <= 2 for >=6 chars)
      if (!foundExactOrPrefix && qt.length >= 3) {
        const maxDist = qt.length >= 6 ? 2 : 1;
        for (const vt of this.vocab) {
          if (Math.abs(vt.length - qt.length) > maxDist) continue;
          const dist = boundedLevenshtein(qt, vt, maxDist);
          if (dist <= maxDist) {
            const postings = this.inverted.get(vt);
            if (postings) {
              const penalty = dist === 1 ? 0.9 : 0.55;
              for (const [docIdx, w] of postings.entries()) {
                addHit(docIdx, w * penalty, vt);
              }
            }
          }
        }
      }
    }

    // Bonus for full phrase match in title
    const results: SearchResult[] = [];
    for (const [docIdx, info] of scoreMap.entries()) {
      const doc = this.docs[docIdx];
      let finalScore = info.score;
      if (doc.title.toLowerCase().includes(qNorm)) finalScore += 10;
      const matchedTerms = Array.from(info.matched);
      results.push({
        doc,
        score: finalScore,
        snippet: buildSnippet(doc.body, matchedTerms),
        matchedTerms,
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }
}

/** Shared helper: highlights matched terms safely in React without dangerouslySetInnerHTML. */
export function getHighlightParts(text: string, terms: string[]): Array<{ text: string; hit: boolean }> {
  const cleanTerms = Array.from(new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2))).sort(
    (a, b) => b.length - a.length
  );
  if (!text || cleanTerms.length === 0) return [{ text, hit: false }];

  const escaped = cleanTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const rx = new RegExp(`(${escaped.join("|")})`, "gi");
  const pieces = text.split(rx);
  const lowerSet = new Set(cleanTerms.map((t) => t.toLowerCase()));
  return pieces
    .filter((p) => p.length > 0)
    .map((p) => ({ text: p, hit: lowerSet.has(p.toLowerCase()) }));
}
