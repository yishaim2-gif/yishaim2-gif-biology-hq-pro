import React from "react";
import { cleanLatexToUnicode } from "@/lib/latex-clean";

const LTR_TOKEN_RX =
  /((?:\d+\s*[–\-]\s*\d+\s*(?:°C|ATP|CO₂|O₂|H₂O|pH|%|M|mM|ml)?|\d+(?:\.\d+)?\s*(?:°C|ATP|CO₂|O₂|H₂O|NAD⁺|NADP⁺|C₆H₁₂O₆|mM|M)\b|\b(?:ATP|ADP|CO₂|O₂|H₂O|H₂O₂|NAD⁺|NADH|NADP⁺|NADPH|C₆H₁₂O₆|DNA|mRNA|tRNA|rRNA|RNA|pH|PCR|BTB|TMV|ABO|CAR-T)\b))/g;

function wrapLtrTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(LTR_TOKEN_RX);
  return parts.map((p, idx) => {
    if (!p) return null;
    if (idx % 2 === 1) {
      return (
        <span key={`${keyPrefix}-l${idx}`} dir="ltr" className="inline-block tabular-nums">
          {p}
        </span>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t${idx}`}>{p}</React.Fragment>;
  });
}

function renderInline(raw: string): React.ReactNode[] {
  const text = cleanLatexToUnicode(raw);
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g);
  return tokens.map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-extrabold text-slate-900 dark:text-white">
          {wrapLtrTokens(part.slice(2, -2), `b${i}`)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          dir="ltr"
          className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.88em] text-teal-800 dark:bg-slate-800 dark:text-teal-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} className="italic">
          {wrapLtrTokens(part.slice(1, -1), `e${i}`)}
        </em>
      );
    }
    return <React.Fragment key={i}>{wrapLtrTokens(part, `p${i}`)}</React.Fragment>;
  });
}

/** Full safe RTL Markdown renderer (headings, bold, italic, code, ul/ol lists, hr, blockquote, tables) + LaTeX-to-Unicode & LTR formulas. */
export default function MiniMarkdown({ text, className = "" }: { text: string; className?: string }) {
  const normalized = cleanLatexToUnicode(text || "").replace(/\r/g, "");
  const lines = normalized.split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Table block
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) {
          rows.push(
            lines[i]
              .trim()
              .replace(/^\||\|$/g, "")
              .split("|")
              .map((c) => c.trim())
          );
        }
        i++;
      }
      if (rows.length > 0) {
        out.push(
          <div key={`t${i}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead>
                <tr className="bg-teal-50/90 font-extrabold text-teal-900 dark:bg-slate-800 dark:text-teal-200">
                  {rows[0].map((c, ci) => (
                    <th key={ci} className="border-b border-slate-200 px-3 py-2 align-top dark:border-slate-700">
                      {renderInline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((r, ri) => (
                  <tr
                    key={ri}
                    className="border-t border-slate-100 bg-white/80 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    {r.map((c, ci) => (
                      <td key={ci} className="px-3 py-2 align-top">
                        {renderInline(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      out.push(<hr key={`hr${i}`} className="my-3 border-slate-200 dark:border-slate-700/80" />);
      i++;
      continue;
    }

    // Headings
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const cls =
        level === 1
          ? "mt-4 mb-2 text-lg font-black text-teal-900 dark:text-teal-200"
          : level === 2
            ? "mt-3.5 mb-1.5 text-base font-extrabold text-teal-800 dark:text-teal-300"
            : "mt-3 mb-1 text-sm font-extrabold text-slate-900 dark:text-white";
      out.push(
        <h4 key={`h${i}`} className={cls}>
          {renderInline(h[2])}
        </h4>
      );
      i++;
      continue;
    }

    // Unordered list group
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ""));
        i++;
      }
      out.push(
        <ul key={`ul${i}`} className="my-1.5 list-disc space-y-1 pr-5 leading-7">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list group
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""));
        i++;
      }
      out.push(
        <ol key={`ol${i}`} className="my-1.5 list-decimal space-y-1 pr-5 leading-7">
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Blockquote
    if (/^\s*>\s+/.test(line)) {
      out.push(
        <blockquote
          key={`bq${i}`}
          className="my-2 rounded-l-lg border-r-4 border-teal-500 bg-teal-50/50 py-1.5 pr-3 pl-2 text-slate-700 dark:bg-teal-950/25 dark:text-slate-200"
        >
          {renderInline(line.replace(/^\s*>\s+/, ""))}
        </blockquote>
      );
      i++;
      continue;
    }

    if (line.trim() === "") {
      out.push(<div key={`sp${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    out.push(
      <p key={`p${i}`} className="leading-7">
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return (
    <div dir="rtl" className={`break-words text-sm text-slate-700 dark:text-slate-200 ${className}`}>
      {out}
    </div>
  );
}
