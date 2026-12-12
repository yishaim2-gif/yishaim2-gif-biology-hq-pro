"use client";

import React, { useState } from "react";
import { Network, Play, X } from "lucide-react";

interface ConceptNode {
  id: string;
  label: string;
  shortDesc: string;
  x: number;
  y: number;
  unitIds: number[];
  connections: Array<{ targetId: string; unitLabel: string; explanation: string }>;
}

const CONCEPT_NODES: ConceptNode[] = [
  {
    id: "atp",
    label: "ATP (מטבע אנרגיה)",
    shortDesc: "מתווך האנרגיה התאי המרכזי המחבר בין נשימה תאית לתהליכים צורכי אנרגיה",
    x: 50,
    y: 48,
    unitIds: [2, 3, 5, 6, 13],
    connections: [
      { targetId: "mito", unitLabel: "יחידה 5 (נשימה תאית)", explanation: "מופק בכמות גדולה במיטוכונדריה מחמצון גלוקוז בנוכחות O₂." },
      { targetId: "membrane", unitLabel: "יחידה 3 (קרום התא)", explanation: "משמש להנעת משאבות בהעברה פעילה בניגוד למפל הריכוזים." },
      { targetId: "enzymes", unitLabel: "יחידה 4+8 (בניית חלבונים)", explanation: "דרוש להפעלת אנזימים ביוסינתטיים, תעתוק ותרגום." },
    ],
  },
  {
    id: "homeostasis",
    label: "הומאוסטזיס",
    shortDesc: "שמירה על סביבה פנימית יציבה בטווח תקין למרות שינויים חיצוניים",
    x: 20,
    y: 22,
    unitIds: [3, 4, 12, 13],
    connections: [
      { targetId: "enzymes", unitLabel: "יחידה 4+13 (אנזימים וגוף)", explanation: "טמפרטורה ו-pH קבועים בגוף שומרים על המבנה המרחבי של האנזימים." },
      { targetId: "osmosis", unitLabel: "יחידה 3+13 (כליות ומים)", explanation: "ויסות ריכוז המומסים בדם מונע פלזמוליזה או המוליזה של תאים." },
    ],
  },
  {
    id: "structure",
    label: "מבנה מרחבי",
    shortDesc: "עקרון-העל בבגרות: התאמה מדויקת בין מבנה החלבון/אברון לתפקודו",
    x: 80,
    y: 22,
    unitIds: [1, 2, 4, 8],
    connections: [
      { targetId: "enzymes", unitLabel: "יחידה 4 (אתר פעיל)", explanation: "פגיעה במבנה המרחבי (דנטורציה) משנה את האתר הפעיל ומונעת קישור סובסטרט." },
      { targetId: "dna", unitLabel: "יחידה 7–8 (DNA ומוטציות)", explanation: "מוטציה ב-DNA עלולה להחליף חומצת אמינו ולשנות את קיפול החלבון." },
    ],
  },
  {
    id: "enzymes",
    label: "אנזימים",
    shortDesc: "זרזים ביולוגיים חלבוניים המקטינים אנרגיית שפעול",
    x: 78,
    y: 52,
    unitIds: [2, 4, 5, 13],
    connections: [
      { targetId: "structure", unitLabel: "יחידה 2+4 (חלבונים)", explanation: "האתר הפעיל מותאם ספציפית לסובסטרט על בסיס המבנה המרחבי." },
      { targetId: "homeostasis", unitLabel: "יחידה 12–13", explanation: "חריגה מ-pH או טמפרטורה מיטביים פוגעת בחילוף החומרים בגוף." },
      { targetId: "atp", unitLabel: "יחידה 5–6", explanation: "שולטים בכל שלבי הגליקוליזה, נשימה תאית ומעגל קלווין." },
    ],
  },
  {
    id: "membrane",
    label: "קרום התא",
    shortDesc: "דו-שכבת פוספוליפידים + חלבונים השומרת על בררניות התא",
    x: 20,
    y: 62,
    unitIds: [3, 5, 13],
    connections: [
      { targetId: "osmosis", unitLabel: "יחידה 3 (מעבר חומרים)", explanation: "בררן למומסים ומאפשר כניסת/יציאת מים באוסמוזה דרך אקוופורינים." },
      { targetId: "atp", unitLabel: "יחידה 3 (משאבות)", explanation: "העברה פעילה דרך נשאים בקרום תלויה באספקת ATP רציפה מהמיטוכונדריה." },
    ],
  },
  {
    id: "osmosis",
    label: "אוסמוזה וטורגור",
    shortDesc: "תנועת מים במורד פוטנציאל המים בהתאם לריכוזי מומסים",
    x: 34,
    y: 84,
    unitIds: [2, 3, 13, 14],
    connections: [
      { targetId: "membrane", unitLabel: "יחידה 3 (פלזמוליזה/המוליזה)", explanation: "דופן התא הצמחי מונע פיצוץ בתמיסה היפוטונית ויוצר לחץ טורגור." },
      { targetId: "homeostasis", unitLabel: "יחידה 13+14 (כליה וצמחים)", explanation: "חיונית לספיגת מים בנפרון ובשורשי הצמח." },
    ],
  },
  {
    id: "mito",
    label: "מיטוכונדריה",
    shortDesc: "תחנת הכוח האווירנית של התא האאוקריוטי (ושמרים)",
    x: 64,
    y: 84,
    unitIds: [1, 5, 12],
    connections: [
      { targetId: "atp", unitLabel: "יחידה 5 (נשימה תאית)", explanation: "קפלי הקרום הפנימי מגדילים יחס שטח פנים לנפח להפקת ATP מרבית." },
      { targetId: "enzymes", unitLabel: "יחידה 4+5", explanation: "מכילה אנזימי נשימה שפעילותם תלויה בטמפרטורה ובנוכחות חמצן." },
    ],
  },
  {
    id: "dna",
    label: "DNA וביטוי גנים",
    shortDesc: "צופן תורשתי המוכתב לרצף mRNA וחומצות אמינו",
    x: 50,
    y: 16,
    unitIds: [7, 8, 9, 10, 11, 15],
    connections: [
      { targetId: "structure", unitLabel: "יחידה 8 (חלבונים)", explanation: "שינוי בסיס ב-DNA עלול לשנות את המבנה המרחבי של אנזים או קולטן." },
      { targetId: "enzymes", unitLabel: "יחידה 8+15 (אופרון)", explanation: "בקרת תעתוק קובעת אילו אנזימים ייווצרו בהתאם לתנאי הסביבה." },
    ],
  },
];

interface ConceptWebModalProps {
  open: boolean;
  onClose: () => void;
  onPracticeUnits: (unitId: number) => void;
}

export default function ConceptWebModal({ open, onClose, onPracticeUnits }: ConceptWebModalProps) {
  const [selectedId, setSelectedId] = useState<string>("atp");
  if (!open) return null;

  const selected = CONCEPT_NODES.find((n) => n.id === selectedId) || CONCEPT_NODES[0];
  const connectedIds = new Set(selected.connections.map((c) => c.targetId));

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-6"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-brand-soft p-2 text-brand">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">קורי הביולוגיה — קישור בין יחידות 1–15</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                לחצו על מושג מפתח כדי לראות איך הוא מתחבר ליחידות אחרות בבחינת הבגרות
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="סגור"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Interactive Node Map */}
          <div className="relative min-h-[320px] rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:col-span-7 dark:border-slate-800 dark:bg-[#172338]">
            <svg viewBox="0 0 100 100" className="h-full w-full select-none" aria-label="מפת קשרי מושגים בביולוגיה">
              {CONCEPT_NODES.flatMap((node) =>
                node.connections.map((conn) => {
                  const target = CONCEPT_NODES.find((t) => t.id === conn.targetId);
                  if (!target) return null;
                  const isActive = node.id === selected.id || target.id === selected.id;
                  return (
                    <line
                      key={`${node.id}-${target.id}`}
                      x1={node.x}
                      y1={node.y}
                      x2={target.x}
                      y2={target.y}
                      stroke={isActive ? "var(--brand-600)" : "#cbd5e1"}
                      strokeWidth={isActive ? 1.1 : 0.45}
                      strokeOpacity={isActive ? 0.9 : 0.5}
                      strokeDasharray={isActive ? undefined : "1.5 1.5"}
                    />
                  );
                })
              )}
            </svg>
            {/* Interactive HTML nodes overlaid cleanly at percentage coordinates */}
            {CONCEPT_NODES.map((node) => {
              const isSelected = node.id === selected.id;
              const isConnected = connectedIds.has(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedId(node.id)}
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-3 py-1.5 text-[11px] font-extrabold shadow-xs transition cursor-pointer ${
                    isSelected
                      ? "z-20 scale-110 btn-brand border-white shadow-md"
                      : isConnected
                        ? "z-10 border-brand bg-white text-brand dark:bg-slate-900"
                        : "border-slate-300 bg-white/95 text-slate-700 hover:border-brand dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  {node.label.split(" ")[0]}
                </button>
              );
            })}
          </div>

          {/* Selected Node Connections Detail */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-[#0f172a]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-black text-brand">{selected.label}</h3>
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-brand tabular-nums">
                  יחידות: {selected.unitIds.join(", ")}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{selected.shortDesc}</p>

              <div className="mt-4 space-y-2.5">
                <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">חיבורי בגרות מרכזיים:</div>
                {selected.connections.map((c) => {
                  const target = CONCEPT_NODES.find((t) => t.id === c.targetId);
                  return (
                    <div
                      key={c.targetId}
                      onClick={() => setSelectedId(c.targetId)}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs transition hover:border-brand dark:border-slate-800 dark:bg-[#172338] cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 font-extrabold text-slate-900 dark:text-white">
                        <span>← {target?.label}</span>
                        <span className="text-[10px] font-bold text-brand">{c.unitLabel}</span>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">{c.explanation}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onPracticeUnits(selected.unitIds[0] || 4);
                onClose();
              }}
              className="btn-brand inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-xs cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>תרגל שאלות קישור (יחידה {selected.unitIds[0]})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
