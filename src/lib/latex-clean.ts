const SUB_MAP: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "n": "ₙ",
};

const SUP_MAP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻",
};

const INTERNAL_ID_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bgene_regulation\b/g, "בקרה על ביטוי גנים והנדסה גנטית"],
  [/\bcomparative_physiology\b/g, "פיזיולוגיה השוואתית"],
  [/\bexam_sim_mini\b/g, "מיני-בגרות"],
  [/\bexam_sim_full\b/g, "בגרות מלאה"],
  [/\bexam_sim_unit\b/g, "מבחן יחידה"],
];

function convertSub(str: string): string {
  return str
    .split("")
    .map((ch) => SUB_MAP[ch] ?? ch)
    .join("");
}

function convertSup(str: string): string {
  return str
    .split("")
    .map((ch) => SUP_MAP[ch] ?? ch)
    .join("");
}

/** Converts residual LaTeX syntax (with or without $) and internal English IDs into clean Unicode text. */
export function cleanLatexToUnicode(input: string): string {
  if (!input) return "";
  let s = input;

  // Replace leaked internal English IDs
  for (const [rx, heb] of INTERNAL_ID_REPLACEMENTS) {
    s = s.replace(rx, heb);
  }

  // Strip block/inline math delimiters $$...$$ and $...$ (keep inner formula, avoiding bare prices like $100)
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_m, inner: string) => inner.trim());
  s = s.replace(/\$([^$\n]{1,120})\$/g, (_m, inner: string) => inner.trim());
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => inner.trim());
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => inner.trim());

  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}, \ce{...}
  s = s.replace(/\\(?:text|mathrm|textrm|mathbf|textbf|mathit|ce)\{([^{}]*)\}/g, "$1");

  // Common LaTeX commands -> clean Unicode
  s = s
    .replace(/\\rightarrow|\\to\b/g, "→")
    .replace(/\\leftarrow|\\gets\b/g, "←")
    .replace(/\\leftrightarrow/g, "↔")
    .replace(/\\Rightarrow/g, "⇒")
    .replace(/\\times|\\cdot/g, "×")
    .replace(/\\pm/g, "±")
    .replace(/\\approx/g, "≈")
    .replace(/\\leq|\\le\b/g, "≤")
    .replace(/\\geq|\\ge\b/g, "≥")
    .replace(/\\neq|\\ne\b/g, "≠")
    .replace(/\\circ\s*C/g, "°C")
    .replace(/\^\{\s*\\circ\s*\}\s*C/g, "°C")
    .replace(/\^\\circ\s*C/g, "°C")
    .replace(/\\degree/g, "°")
    .replace(/\\circ/g, "°")
    .replace(/\\mu\b/g, "μ")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
    .replace(/\\,/g, " ")
    .replace(/\\;/g, " ");

  // Subscripts & superscripts like CO_2, C_{6}H_{12}O_{6}, NAD^+, H^+
  s = s.replace(/_\{([0-9+\-n]+)\}/g, (_m, d: string) => convertSub(d));
  s = s.replace(/_([0-9])/g, (_m, d: string) => convertSub(d));
  s = s.replace(/\^\{([0-9+\-]+)\}/g, (_m, d: string) => convertSup(d));
  s = s.replace(/\^([0-9+\-])/g, (_m, d: string) => convertSup(d));

  // Common bare chemical names
  s = s
    .replace(/\bCO2\b/g, "CO₂")
    .replace(/\bH2O\b/g, "H₂O")
    .replace(/\bO2\b/g, "O₂")
    .replace(/\bH2O2\b/g, "H₂O₂")
    .replace(/\bNAD\+(?!\w)/g, "NAD⁺")
    .replace(/\bNADP\+(?!\w)/g, "NADP⁺")
    .replace(/C6H12O6/g, "C₆H₁₂O₆");

  return s;
}
