import React from "react";

function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-bold text-slate-900 dark:text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

/** Tiny safe markdown renderer (headings, bold, lists, tables) – no HTML injection. */
export default function MiniMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) {
          rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
        }
        i++;
      }
      out.push(
        <div key={`t${i}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm">
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className={ri === 0 ? "bg-teal-50 font-bold dark:bg-slate-800" : "border-t border-slate-100 dark:border-slate-800"}>
                  {r.map((c, ci) => (
                    <td key={ci} className="px-3 py-2 align-top">{inline(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      out.push(
        <h4 key={i} className="mt-4 mb-1.5 text-base font-extrabold text-teal-800 dark:text-teal-300">
          {inline(h[2])}
        </h4>
      );
    } else if (/^\s*[-*•]\s+/.test(line)) {
      out.push(
        <li key={i} className="mr-5 list-disc leading-7">
          {inline(line.replace(/^\s*[-*•]\s+/, ""))}
        </li>
      );
    } else if (line.trim() === "") {
      out.push(<div key={i} className="h-2" />);
    } else {
      out.push(
        <p key={i} className="leading-7">
          {inline(line)}
        </p>
      );
    }
    i++;
  }
  return <div className="text-sm text-slate-700 dark:text-slate-300">{out}</div>;
}
