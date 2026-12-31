"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Network, Play, X } from "lucide-react";

interface ConceptNode {
  id: string;
  label: string;
  shortLabel: string;
  shortDesc: string;
  x: number;
  y: number;
  unitIds: number[];
  connections: Array<{ targetId: string; edgeLabel: string; unitLabel: string; explanation: string }>;
}

const CONCEPT_NODES: ConceptNode[] = [
  {
    id: "dna",
    label: "DNA וביטוי גנים",
    shortLabel: "DNA",
    shortDesc: "צופן תורשתי המוכתב לרצף mRNA וחומצות אמינו",
    x: 50,
    y: 12,
    unitIds: [7, 8, 9, 10, 11],
    connections: [
      { targetId: "ribosome", edgeLabel: "תעתוק → תרגום", unitLabel: "יחידה 8", explanation: "רצף mRNA שנוצר מ-DNA מתורגם בריבוזום לחלבון." },
      { targetId: "division", edgeLabel: "שכפול בשלב S", unitLabel: "יחידה 9", explanation: "לפני מיטוזה ומיוזה מתרחש שכפול DNA חצי-שמרני." },
      { targetId: "structure", edgeLabel: "קובע מבנה חלבון", unitLabel: "יחידה 8", explanation: "שינוי בסיס ב-DNA עלול לשנות את קיפול החלבון ואת פעילותו." },
    ],
  },
  {
    id: "homeostasis",
    label: "הומאוסטזיס",
    shortLabel: "הומאוסטזיס",
    shortDesc: "שמירה על סביבה פנימית יציבה בטווח תקין למרות שינויים חיצוניים",
    x: 16,
    y: 18,
    unitIds: [1, 3, 4, 12],
    connections: [
      { targetId: "enzymes", edgeLabel: "טמפ׳ ו-pH", unitLabel: "יחידה 4", explanation: "סביבה פנימית יציבה שומרת על המבנה המרחבי של האנזימים." },
      { targetId: "osmosis", edgeLabel: "מאזן מים", unitLabel: "יחידה 3", explanation: "ויסות ריכוז המומסים מונע פלזמוליזה או המוליזה של תאים." },
    ],
  },
  {
    id: "structure",
    label: "מבנה מרחבי",
    shortLabel: "מבנה מרחבי",
    shortDesc: "עקרון-העל בבגרות: התאמה מדויקת בין מבנה החלבון/אברון לתפקודו",
    x: 84,
    y: 18,
    unitIds: [1, 2, 4, 8],
    connections: [
      { targetId: "enzymes", edgeLabel: "אתר פעיל", unitLabel: "יחידה 4", explanation: "דנטורציה משנה את האתר הפעיל ומונעת קישור סובסטרט." },
      { targetId: "dna", edgeLabel: "רצף חומצות אמינו", unitLabel: "יחידה 7–8", explanation: "מוטציה ב-DNA עלולה להחליף חומצת אמינו ולשנות את קיפול החלבון." },
    ],
  },
  {
    id: "ribosome",
    label: "ריבוזום (חלבונים)",
    shortLabel: "ריבוזום",
    shortDesc: "אברון חסר קרום שבו נבנה החלבון לפי ה-mRNA (קיים גם בפרוקריוטים!)",
    x: 32,
    y: 34,
    unitIds: [1, 2, 8],
    connections: [
      { targetId: "dna", edgeLabel: "קריאת mRNA", unitLabel: "יחידה 8", explanation: "הריבוזום מתרגם כל קודון ב-mRNA לחומצת אמינו מתאימה." },
      { targetId: "virus", edgeLabel: "ניצול ע״י וירוס", unitLabel: "יחידה 1", explanation: "וירוס חסר ריבוזומים ולכן מנצל את ריבוזומי התא המארח." },
      { targetId: "enzymes", edgeLabel: "ייצור אנזימים", unitLabel: "יחידה 4+8", explanation: "רוב האנזימים הם חלבונים הנבנים בריבוזומים." },
    ],
  },
  {
    id: "division",
    label: "מיטוזה ומיוזה",
    shortLabel: "מיטוזה/מיוזה",
    shortDesc: "מיטוזה: תאי גוף זהים (2n→2n); מיוזה: תאי מין עם שונות גנטית (2n→n)",
    x: 68,
    y: 34,
    unitIds: [7, 9, 10],
    connections: [
      { targetId: "dna", edgeLabel: "חלוקת כרומוזומים", unitLabel: "יחידה 7+9", explanation: "שמירת מספר הכרומוזומים תלויה בהיפרדות תקינה של כרומטידות/הומולוגיים." },
      { targetId: "atp", edgeLabel: "צריכת אנרגיה", unitLabel: "יחידה 5+9", explanation: "הנעת סיבי הכישור וחלוקת התא דורשות ATP." },
    ],
  },
  {
    id: "virus",
    label: "וירוס (נגיף)",
    shortLabel: "וירוס",
    shortDesc: "טפיל מוחלט ללא תא, ללא ריבוזומים וללא נשימה תאית — חסין לאנטיביוטיקה",
    x: 13,
    y: 44,
    unitIds: [1, 8, 11],
    connections: [
      { targetId: "ribosome", edgeLabel: "משתלט על תרגום", unitLabel: "יחידה 1+8", explanation: "משתמש במנגנון התרגום של התא הפונדקאי ליצירת חלבוני מעטפת." },
      { targetId: "membrane", edgeLabel: "קולטנים לחדירה", unitLabel: "יחידה 3", explanation: "נקשר ספציפית לקולטנים בקרום תא המטרה." },
    ],
  },
  {
    id: "atp",
    label: "ATP (מטבע אנרגיה)",
    shortLabel: "ATP",
    shortDesc: "מתווך האנרגיה התאי המרכזי המחבר בין הפקת אנרגיה לתהליכים צורכי אנרגיה",
    x: 50,
    y: 52,
    unitIds: [2, 3, 5, 6],
    connections: [
      { targetId: "mito", edgeLabel: "נשימה אווירנית", unitLabel: "יחידה 5", explanation: "מופק בכמות גדולה במיטוכונדריה מחמצון גלוקוז בנוכחות O₂." },
      { targetId: "membrane", edgeLabel: "משאבות פעילות", unitLabel: "יחידה 3", explanation: "משמש להנעת העברה פעילה בניגוד למפל הריכוזים." },
      { targetId: "photosynthesis", edgeLabel: "תוצר שלב האור", unitLabel: "יחידה 6", explanation: "ATP שנוצר בשלב האור משמש לקיבוע CO₂ במעגל קלווין." },
      { targetId: "enzymes", edgeLabel: "אנרגיה לביוסינתזה", unitLabel: "יחידה 4+5", explanation: "דרוש לתהליכי בנייה ושינוי קשרים בתא." },
    ],
  },
  {
    id: "enzymes",
    label: "אנזימים",
    shortLabel: "אנזימים",
    shortDesc: "זרזים ביולוגיים חלבוניים המקטינים אנרגיית שפעול",
    x: 84,
    y: 50,
    unitIds: [2, 4, 5, 6],
    connections: [
      { targetId: "structure", edgeLabel: "מבנה–תפקוד", unitLabel: "יחידה 2+4", explanation: "האתר הפעיל מותאם ספציפית לסובסטרט." },
      { targetId: "atp", edgeLabel: "זרזי מטבוליזם", unitLabel: "יחידה 5–6", explanation: "שולטים בכל שלבי הנשימה התאית והפוטוסינתזה." },
    ],
  },
  {
    id: "membrane",
    label: "קרום התא",
    shortLabel: "קרום התא",
    shortDesc: "דו-שכבת פוספוליפידים + חלבונים השומרת על בררניות התא",
    x: 16,
    y: 68,
    unitIds: [3, 5],
    connections: [
      { targetId: "osmosis", edgeLabel: "מעבר מים", unitLabel: "יחידה 3", explanation: "בררן למומסים ומאפשר אוסמוזה דרך הקרום ואקוופורינים." },
      { targetId: "atp", edgeLabel: "העברה פעילה", unitLabel: "יחידה 3", explanation: "משאבות תלויות באספקת ATP רציפה מהמיטוכונדריה." },
    ],
  },
  {
    id: "osmosis",
    label: "אוסמוזה וטורגור",
    shortLabel: "אוסמוזה",
    shortDesc: "תנועת מים במורד פוטנציאל המים בהתאם לריכוזי מומסים",
    x: 28,
    y: 88,
    unitIds: [2, 3],
    connections: [
      { targetId: "membrane", edgeLabel: "פלזמוליזה/המוליזה", unitLabel: "יחידה 3", explanation: "דופן התא הצמחי מונע פיצוץ ויוצר לחץ טורגור." },
      { targetId: "homeostasis", edgeLabel: "יציבות נפח תא", unitLabel: "יחידה 3", explanation: "חיונית לשמירת נפח ותפקוד תקין של התא." },
    ],
  },
  {
    id: "mito",
    label: "מיטוכונדריה",
    shortLabel: "מיטוכונדריה",
    shortDesc: "אברון הנשימה התאית האווירנית בתא האאוקריוטי (כולל צמחים ושמרים!)",
    x: 52,
    y: 82,
    unitIds: [1, 5],
    connections: [
      { targetId: "atp", edgeLabel: "הפקת ATP", unitLabel: "יחידה 5", explanation: "קפלי הקרום הפנימי מגדילים יחס שטח פנים לנפח להפקת ATP מרבית." },
      { targetId: "photosynthesis", edgeLabel: "צורך גלוקוז ו-O₂", unitLabel: "יחידה 5+6", explanation: "משתמשת בתוצרי הפוטוסינתזה ומשחררת CO₂ ו-H₂O." },
    ],
  },
  {
    id: "photosynthesis",
    label: "פוטוסינתזה",
    shortLabel: "פוטוסינתזה",
    shortDesc: "המרת אנרגיית אור לאנרגיה כימית בגלוקוז ופליטת O₂ מפירוק H₂O",
    x: 74,
    y: 74,
    unitIds: [6],
    connections: [
      { targetId: "chloroplast", edgeLabel: "מתרחש בכלורופלסט", unitLabel: "יחידה 6", explanation: "שלב האור בתילקואידים ומעגל קלווין בסטרומה." },
      { targetId: "atp", edgeLabel: "אור → ATP", unitLabel: "יחידה 6", explanation: "יוצרת ATP לנשיאת אנרגיה לקיבוע פחמן דו-חמצני." },
    ],
  },
  {
    id: "chloroplast",
    label: "כלורופלסט",
    shortLabel: "כלורופלסט",
    shortDesc: "אברון דו-קרומי בצמחים ואצות המכיל כלורופיל ובו מתרחשת הפוטוסינתזה",
    x: 86,
    y: 88,
    unitIds: [1, 6],
    connections: [
      { targetId: "photosynthesis", edgeLabel: "בליעת אור אדום/כחול", unitLabel: "יחידה 6", explanation: "מכיל פיגמנט כלורופיל הקולט אנרגיית אור (ומחזיר ירוק)." },
      { targetId: "mito", edgeLabel: "אספקת חומר אורגני", unitLabel: "יחידה 5+6", explanation: "הגלוקוז והחמצן שנוצרים בכלורופלסט משמשים לנשימה תאית." },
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
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const selected = CONCEPT_NODES.find((n) => n.id === selectedId) || CONCEPT_NODES[0];
  const connectedIds = new Set(selected.connections.map((c) => c.targetId));

  // Deduplicate edges so we don't draw double lines
  const drawnEdges = new Set<string>();
  const edges: Array<{ from: ConceptNode; to: ConceptNode; label: string; active: boolean }> = [];
  for (const node of CONCEPT_NODES) {
    for (const conn of node.connections) {
      const target = CONCEPT_NODES.find((t) => t.id === conn.targetId);
      if (!target) continue;
      const key = [node.id, target.id].sort().join("::");
      const active = node.id === selected.id || target.id === selected.id;
      if (drawnEdges.has(key) && !active) continue;
      if (active) {
        // replace inactive entry if existed
        const existingIdx = edges.findIndex((e) => [e.from.id, e.to.id].sort().join("::") === key);
        if (existingIdx >= 0) {
          edges[existingIdx] = { from: node, to: target, label: conn.edgeLabel, active: true };
          continue;
        }
      }
      drawnEdges.add(key);
      edges.push({ from: node, to: target, label: conn.edgeLabel, active });
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      data-overlay-open="true"
      className="no-print fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-6"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-brand-soft p-2 text-brand">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                קורי הביולוגיה — מפת מושגי הליבה (13 צמתים)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                לחצו על מושג כדי להאיר את כל קשרי הבגרות והתוויות שלו ליחידות 1–12
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="סגור"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Interactive Node Map */}
          <div className="relative min-h-[380px] rounded-2xl border border-slate-200 bg-slate-50 p-3 lg:col-span-7 dark:border-slate-800 dark:bg-[#0d1626]">
            <svg viewBox="0 0 100 100" className="h-full min-h-[360px] w-full select-none" aria-label="מפת קשרי מושגים בביולוגיה">
              {edges.map((edge) => (
                <line
                  key={`${edge.from.id}-${edge.to.id}-${edge.active}`}
                  x1={edge.from.x}
                  y1={edge.from.y}
                  x2={edge.to.x}
                  y2={edge.to.y}
                  stroke={edge.active ? "#0d9488" : "#94a3b8"}
                  strokeWidth={edge.active ? 1.15 : 0.45}
                  strokeOpacity={edge.active ? 0.95 : 0.4}
                  strokeDasharray={edge.active ? undefined : "1.5 1.5"}
                />
              ))}
            </svg>

            {/* Active Edge Labels overlaid cleanly at midpoints */}
            {edges
              .filter((e) => e.active)
              .map((edge) => {
                const mx = (edge.from.x + edge.to.x) / 2;
                const my = (edge.from.y + edge.to.y) / 2;
                return (
                  <span
                    key={`lbl-${edge.from.id}-${edge.to.id}`}
                    style={{ left: `${mx}%`, top: `${my}%` }}
                    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border border-teal-300/90 bg-white/95 px-1.5 py-0.5 text-[9.5px] font-bold text-teal-800 shadow-2xs dark:border-teal-700/70 dark:bg-slate-900/95 dark:text-teal-200"
                  >
                    {edge.label}
                  </span>
                );
              })}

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
                  className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold shadow-xs transition cursor-pointer ${
                    isSelected
                      ? "z-30 scale-110 border-white bg-teal-600 text-white shadow-lg ring-4 ring-teal-500/35 dark:border-teal-100 dark:bg-teal-400 dark:text-slate-950"
                      : isConnected
                        ? "z-20 border-teal-500 bg-white text-teal-800 dark:border-teal-400 dark:bg-slate-800 dark:text-teal-200"
                        : "z-10 border-slate-300 bg-white text-slate-800 hover:border-teal-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  }`}
                >
                  {node.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Selected Node Connections Detail */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-[#0f172a]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-black text-teal-700 dark:text-teal-300">{selected.label}</h3>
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
                      <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-slate-900 dark:text-white">
                        <span>← {target?.label}</span>
                        <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-bold text-teal-800 dark:text-teal-200">
                          {c.edgeLabel} • {c.unitLabel}
                        </span>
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
    </div>,
    document.body
  );
}
