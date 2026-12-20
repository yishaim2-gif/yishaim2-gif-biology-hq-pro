import type { SimHistoryEntry } from "./bagrut-traps";
import { formatHebrewDate } from "./hebrew-date";

/**
 * Live Predicted Bagrut 043381 Score (0-100) using official Ministry weights:
 * Part A (MCQ): 32 pts
 * Part B (Open): 35 pts
 * Part C (Unseen/Research): 18 pts
 * Part D (Deepening): 15 pts
 */
export interface PredictedBagrutBreakdown {
  totalScore: number; // 0..100
  partA: number; // out of 32
  partB: number; // out of 35
  partC: number; // out of 18
  partD: number; // out of 15
  confidenceLabel: "גבוהה" | "בינונית" | "ראשונית";
  topGainTopics: string[];
}

export function computePredictedBagrutScore(params: {
  cellPercent: number; // 0..100
  accuracyPct: number; // 0..100
  wrongBankCount: number;
  simHistory: SimHistoryEntry[];
  sm2MasteryPct?: number; // 0..100
  trapsMasteredCount?: number;
  totalTrapsCount?: number;
}): PredictedBagrutBreakdown {
  const {
    cellPercent,
    accuracyPct,
    wrongBankCount,
    simHistory,
    sm2MasteryPct = cellPercent,
    trapsMasteredCount = 0,
    totalTrapsCount = 59,
  } = params;

  const recentSims = simHistory.slice(0, 5);
  const avgSimScore =
    recentSims.length > 0
      ? recentSims.reduce((acc, s) => acc + s.score, 0) / recentSims.length
      : null;

  const trapsRatio = totalTrapsCount > 0 ? Math.min(1, trapsMasteredCount / totalTrapsCount) : 0;
  const wrongPenalty = Math.min(18, wrongBankCount * 1.4);

  // Part A (32 pts): driven by accuracy, recent MCQ sims, and wrong-bank load
  const partARaw =
    avgSimScore !== null
      ? avgSimScore * 0.65 + (accuracyPct || cellPercent) * 0.35
      : accuracyPct > 0
        ? accuracyPct * 0.72 + cellPercent * 0.28
        : cellPercent * 0.85;
  const partA = Math.round(Math.max(4, Math.min(32, (Math.max(15, partARaw - wrongPenalty * 0.6) / 100) * 32)));

  // Part B (35 pts): driven by Cell mastery, SM-2 recall, and open-answer self score
  const openSims = recentSims.filter((s) => typeof s.openSelfPct === "number");
  const avgOpen = openSims.length > 0 ? openSims.reduce((a, s) => a + (s.openSelfPct || 0), 0) / openSims.length : null;
  const partBRaw =
    avgOpen !== null
      ? avgOpen * 0.55 + sm2MasteryPct * 0.25 + cellPercent * 0.2
      : sm2MasteryPct * 0.4 + cellPercent * 0.4 + trapsRatio * 20;
  const partB = Math.round(Math.max(4, Math.min(35, (Math.max(15, partBRaw) / 100) * 35)));

  // Part C (18 pts): driven by traps mastery + overall analytical accuracy
  const partCRaw = trapsRatio * 45 + (avgSimScore ?? (accuracyPct || cellPercent)) * 0.55;
  const partC = Math.round(Math.max(3, Math.min(18, (Math.max(20, partCRaw) / 100) * 18)));

  // Part D (15 pts): deepening readiness estimate
  const partDRaw = cellPercent * 0.5 + (accuracyPct || cellPercent) * 0.35 + trapsRatio * 15;
  const partD = Math.round(Math.max(2, Math.min(15, (Math.max(15, partDRaw) / 100) * 15)));

  const totalScore = Math.max(0, Math.min(100, partA + partB + partC + partD));
  const confidenceLabel =
    recentSims.length >= 2 ? "גבוהה" : recentSims.length === 1 || accuracyPct > 0 ? "בינונית" : "ראשונית";

  const topGainTopics: string[] = [];
  if (wrongBankCount > 0) topGainTopics.push(`ניקוי ${wrongBankCount} שאלות מבנק הטעויות`);
  if (trapsRatio < 0.6) topGainTopics.push("חיזוק מוקשי בגרות קלאסיים");
  if (cellPercent < 60) topGainTopics.push("התקדמות בתתי-הפרקים של קורס התא");
  if (avgOpen === null || avgOpen < 75) topGainTopics.push("תרגול שאלות פתוחות (גורם ← מנגנון ← תוצאה)");

  return {
    totalScore,
    partA,
    partB,
    partC,
    partD,
    confidenceLabel,
    topGainTopics: topGainTopics.slice(0, 3),
  };
}

/**
 * Builds a clean printable RTL Personal Revision Sheet (HTML -> Save as PDF)
 * bundling open wrong-bank topics, bookmarked subchapters, and unmastered Bagrut traps.
 */
export function printPersonalRevisionSheet(params: {
  player: string;
  stageText?: string;
  predicted: PredictedBagrutBreakdown;
  bookmarks: string[];
  wrongQuestions: Array<{ unitId: number; question: string; explanation: string }>;
  unmasteredTraps: Array<{ unitId: number; commonMistake: string; accurateRubric: string }>;
}): void {
  if (typeof window === "undefined") return;
  const dateHeb = formatHebrewDate(new Date(), true);
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const wrongRows =
    params.wrongQuestions.length > 0
      ? params.wrongQuestions
          .slice(0, 20)
          .map(
            (q, i) =>
              `<div class="item"><strong>${i + 1}. (יחידה ${q.unitId})</strong> ${esc(q.question)}<div class="hint"><strong>לזכור:</strong> ${esc(q.explanation)}</div></div>`
          )
          .join("")
      : `<p class="empty">אין כרגע שגיאות פתוחות בבנק הטעויות — כל הכבוד!</p>`;

  const trapRows =
    params.unmasteredTraps.length > 0
      ? params.unmasteredTraps
          .slice(0, 15)
          .map(
            (t, i) =>
              `<div class="trap"><strong>${i + 1}. (יחידה ${t.unitId})</strong> <span class="bad">✗ ${esc(t.commonMistake)}</span><br/><span class="good">✓ ${esc(t.accurateRubric)}</span></div>`
          )
          .join("")
      : `<p class="empty">כל מוקשי הבגרות הופנמו!</p>`;

  const bmHtml =
    params.bookmarks.length > 0
      ? params.bookmarks.map((b) => `<span class="chip">${esc(b)}</span>`).join(" ")
      : `<span class="empty">לא סומנו סימניות עדיין.</span>`;

  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"/>
<title>דף חזרה אישי — ${esc(params.player)}</title>
<style>
  body { font-family: Arial, "Segoe UI", sans-serif; margin: 24px; color: #0f172a; line-height: 1.5; }
  h1 { color: #0f766e; margin: 0 0 4px; font-size: 22px; }
  .meta { color: #475569; font-size: 12px; margin-bottom: 16px; border-bottom: 2px solid #0f766e; padding-bottom: 8px; }
  .score-box { display: flex; gap: 16px; background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; padding: 12px; margin-bottom: 18px; font-size: 13px; }
  h2 { font-size: 15px; color: #0f172a; margin: 18px 0 8px; background: #f1f5f9; padding: 6px 10px; border-radius: 6px; }
  .item, .trap { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; font-size: 12px; page-break-inside: avoid; }
  .hint { color: #0f766e; margin-top: 4px; font-size: 11px; }
  .bad { color: #be123c; font-weight: bold; }
  .good { color: #047857; font-weight: bold; }
  .chip { display: inline-block; background: #e0f2fe; color: #0369a1; border-radius: 999px; padding: 2px 10px; font-size: 11px; font-weight: bold; margin: 2px; }
  .empty { color: #64748b; font-size: 12px; }
  @media print { body { margin: 12px; } }
</style></head><body>
<h1>דף חזרה אישי לבגרות 043381 — ${esc(params.player)}</h1>
<div class="meta">${esc(dateHeb)}${params.stageText ? ` • שלב נוכחי: ${esc(params.stageText)}` : ""} • מפקדת הביולוגיה PRO</div>
<div class="score-box">
  <div><strong>ציון חזוי חי:</strong> ${params.predicted.totalScore} / 100</div>
  <div>א׳ (ברירה): ${params.predicted.partA}/32</div>
  <div>ב׳ (פתוחות): ${params.predicted.partB}/35</div>
  <div>ג׳ (אנסין): ${params.predicted.partC}/18</div>
  <div>ד׳ (העמקה): ${params.predicted.partD}/15</div>
</div>
<h2>סימניות אישיות לחזרה (${params.bookmarks.length})</h2>
<div>${bmHtml}</div>
<h2>שגיאות פתוחות מבנק הטעויות (${params.wrongQuestions.length})</h2>
${wrongRows}
<h2>מוקשי בגרות שטרם הופנמו (${params.unmasteredTraps.length})</h2>
${trapRows}
<script>window.onload = () => setTimeout(() => window.print(), 250);</script>
</body></html>`;

  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}
