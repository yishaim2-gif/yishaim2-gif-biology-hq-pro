export const GUYAI_BIOLOGY_INDEX = "https://www.guyai.co.il/bagrut/biology";
export const MINISTRY_EXAMS_ARCHIVE = "https://meyda.education.gov.il/sheeloney_bagrut/";

/**
 * Verified GuyAI solved Biology 043381 URLs (external site, not affiliated).
 * Falls back to the GuyAI biology index when a specific moed URL is not verified.
 */
const VERIFIED_SUMMER_YEARS = new Set(["2018", "2019", "2020", "2021", "2022", "2023", "2024"]);

export function getGuyAiExamUrl(year: string, moed: string): { url: string; exact: boolean } {
  const cleanYear = String(year || "").trim();
  const cleanMoed = String(moed || "").trim();
  // Ministry moed 6 corresponds to Summer (קיץ) in the 043381 archive.
  if (cleanMoed === "6" && VERIFIED_SUMMER_YEARS.has(cleanYear)) {
    return {
      url: `https://www.guyai.co.il/bagrut/biology/043381/${cleanYear}-summer`,
      exact: true,
    };
  }
  return { url: GUYAI_BIOLOGY_INDEX, exact: false };
}

/** Downloads an HTML-backed .doc Word file in RTL Hebrew. */
export function downloadAsWordDoc(filename: string, title: string, markdownOrText: string) {
  const escaped = markdownOrText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");

  const html = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  body { font-family: Arial, David, sans-serif; direction: rtl; text-align: right; line-height: 1.7; padding: 24px; color: #111827; }
  h1, h2, h3 { color: #0f766e; }
</style>
</head>
<body>
<h1>${title}</h1>
<div>${escaped}</div>
</body>
</html>`;

  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".doc") ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
