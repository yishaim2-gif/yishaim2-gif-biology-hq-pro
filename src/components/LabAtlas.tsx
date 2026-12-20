"use client";

import React, { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";

interface Plate {
  src: string;
  title: string;
  caption: string;
  credit?: string;
}

const PLATES: Record<"osmosis" | "enzymes", Plate[]> = {
  osmosis: [
    {
      src: "/labs/osmosis_rbc.png",
      title: "תאי דם אדומים בשלוש תמיסות",
      caption:
        "היפרטונית (משמאל): המים יוצאים והתא מצטמק. איזוטונית (אמצע): כניסה ויציאה שווה, צורת התא תקינה. היפוטונית (מימין): המים נכנסים והתא מתנפח עד המוליזה.",
      credit: "Wikimedia Commons – LadyofHats (נחלת הכלל)",
    },
    {
      src: "/labs/turgor_plant.png",
      title: "תא צמח: לחץ טורגור",
      caption:
        "בתמיסה היפוטונית נכנסים מים, הוואקואולה מתמלאת והציטופלזמה לוחצת על דופן התא (טורגור). בתמיסה איזוטונית התא רפוי, ובהיפרטונית מתחילה פלזמוליזה.",
      credit: "Wikimedia Commons – LadyofHats (נחלת הכלל)",
    },
    {
      src: "/labs/plasmolysis.png",
      title: "פלזמוליזה בתא צמח",
      caption:
        "בתמיסה היפרטונית מים יוצאים מהתא, הקרום והציטופלזמה מתכווצים ונפרדים מדופן התא. הדופן עצמה חדירה לחלוטין ולכן אינה מונעת את המעבר.",
      credit: "Wikimedia Commons",
    },
    {
      src: "/labs/membrane_model.jpg",
      title: "מודל הפסיפס הנוזלי של הקרום",
      caption:
        "שכבה כפולה של פוספוליפידים (ראשים הידרופיליים החוצה, זנבות הידרופוביים פנימה), חלבוני תעלה ונשא, כולסטרול ושרשראות פחמימה. הקרום בררני: מים וחומרים קטנים ולא-קוטביים עוברים בקלות.",
    },
  ],
  enzymes: [
    {
      src: "/labs/enzyme_action.jpg",
      title: "פעולת אנזים: מנעול ומפתח מול התאמה מושרית",
      caption:
        "שורה עליונה – מנעול ומפתח: האתר הפעיל תואם לסובסטרט מראש. שורה תחתונה – התאמה מושרית: האתר הפעיל משנה צורה מעט עם הקישור. בשני המקרים נוצר תצמיד אנזים-סובסטרט, מתקבלים תוצרים והאנזים חוזר שלם ופנוי.",
    },
  ],
};

export default function LabAtlas({ topic }: { topic: "osmosis" | "enzymes" }) {
  const plates = PLATES[topic];
  const [open, setOpen] = useState<number | null>(null);
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section className="rounded-3xl border border-white/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-[#111c2e]">
      <div className="mb-3 flex items-center gap-2">
        <ImageIcon className="h-4 w-4 text-teal-600" />
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">אטלס איורים להבנת הנושא</h2>
        <span className="text-xs text-slate-400">לחצו על איור להגדלה</span>
      </div>
      <div className={`grid gap-4 ${plates.length > 1 ? "md:grid-cols-2" : ""}`}>
        {plates.map((p, i) => {
          const isLoaded = Boolean(loadedMap[p.src]);
          return (
            <figure key={p.src} className="overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
              <button type="button" onClick={() => setOpen(i)} className="relative block h-56 w-full cursor-zoom-in bg-white">
                {!isLoaded && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800">
                    <div className="h-24 w-3/4 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
                    <span className="text-[11px] font-bold text-slate-400">טוען איור מעבדה...</span>
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.src}
                  alt={p.title}
                  onLoad={() => setLoadedMap((prev) => ({ ...prev, [p.src]: true }))}
                  onError={() => setLoadedMap((prev) => ({ ...prev, [p.src]: true }))}
                  className={`h-56 w-full object-contain p-2 transition-opacity duration-300 ${isLoaded ? "opacity-100" : "opacity-0"}`}
                  loading="lazy"
                />
              </button>
              <figcaption className="space-y-1 border-t border-slate-100 p-3.5 dark:border-slate-800">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{p.title}</p>
                <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">{p.caption}</p>
                {p.credit && <p className="text-[10px] text-slate-400" dir="ltr">{p.credit}</p>}
              </figcaption>
            </figure>
          );
        })}
      </div>

      {open !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={() => setOpen(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={plates[open].src} alt={plates[open].title} className="max-h-[90vh] max-w-full rounded-2xl bg-white p-3" />
        </div>
      )}
    </section>
  );
}
