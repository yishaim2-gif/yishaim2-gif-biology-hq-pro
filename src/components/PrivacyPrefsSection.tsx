"use client";

import React, { useEffect, useState } from "react";
import { Shield, Trash2, Lock, Loader2, CheckCircle2 } from "lucide-react";
import type { PlayerPrivacyPrefs } from "@/lib/privacy";
import { useUiFeedback } from "./UiFeedback";

const DEFAULT_PRIVACY: PlayerPrivacyPrefs = {
  hidePredictedScore: false,
  hideWrongBank: false,
  quietLeaderboard: false,
  sharedPcMode: false,
};

export function readLocalSharedPcMode(player: string): boolean {
  if (typeof window === "undefined" || !player) return false;
  try {
    return localStorage.getItem(`biohq_shared_pc_${player}`) === "1";
  } catch {
    return false;
  }
}

export default function PrivacyPrefsSection({ player, open }: { player: string; open: boolean }) {
  const { confirm, toast } = useUiFeedback();
  const [prefs, setPrefs] = useState<PlayerPrivacyPrefs>(DEFAULT_PRIVACY);
  const [loading, setLoading] = useState(false);
  const [savingKey, setSavingKey] = useState<string>("");
  const [clearingAi, setClearingAi] = useState(false);
  const [aiClearedMsg, setAiClearedMsg] = useState("");

  useEffect(() => {
    if (!open || !player) return;
    setAiClearedMsg("");
    setLoading(true);
    fetch(`/api/privacy?player=${encodeURIComponent(player)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.privacy) {
          setPrefs(j.privacy as PlayerPrivacyPrefs);
          try {
            localStorage.setItem(`biohq_shared_pc_${player}`, j.privacy.sharedPcMode ? "1" : "0");
          } catch {
            // ignore
          }
        }
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [open, player]);

  const toggle = async (key: keyof PlayerPrivacyPrefs, nextVal: boolean) => {
    setSavingKey(key);
    const optimistic = { ...prefs, [key]: nextVal };
    setPrefs(optimistic);
    if (key === "sharedPcMode") {
      try {
        localStorage.setItem(`biohq_shared_pc_${player}`, nextVal ? "1" : "0");
        window.dispatchEvent(new CustomEvent("biohq-privacy-changed", { detail: { player, sharedPcMode: nextVal } }));
      } catch {
        // ignore
      }
    }
    try {
      const res = await fetch("/api/privacy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName: player, [key]: nextVal }),
      });
      if (res.ok) {
        const j = await res.json();
        if (j?.privacy) setPrefs(j.privacy as PlayerPrivacyPrefs);
        toast("הגדרת הפרטיות נשמרה בענן.", "success");
      } else {
        setPrefs(prefs);
        toast("שמירת הגדרת הפרטיות נכשלה.", "error");
      }
    } catch {
      setPrefs(prefs);
      toast("אין חיבור כרגע לשמירת ההגדרה.", "error");
    } finally {
      setSavingKey("");
    }
  };

  const handleClearMyAiHistory = async () => {
    const ok = await confirm({
      title: "מחיקת היסטוריית שיחות AI",
      message: "למחוק לצמיתות את כל שיחות מורה ה-AI השמורות בפרופיל שלך בענן?",
      confirmLabel: "מחק הכל",
      danger: true,
    });
    if (!ok) return;
    setClearingAi(true);
    setAiClearedMsg("");
    try {
      const res = await fetch("/api/ai-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_all", playerName: player }),
      });
      if (res.ok) {
        setAiClearedMsg("כל שיחות ה-AI שלך נמחקו מהענן.");
        toast("היסטוריית שיחות ה-AI נמחקה.", "success");
      } else {
        toast("מחיקת ההיסטוריה נכשלה.", "error");
      }
    } catch {
      toast("שגיאת רשת במחיקת ההיסטוריה.", "error");
    } finally {
      setClearingAi(false);
    }
  };

  const items: Array<{ key: keyof PlayerPrivacyPrefs; title: string; desc: string; icon?: "lock" }> = [
    {
      key: "sharedPcMode",
      title: "מצב מחשב משותף (נעילה אוטומטית)",
      desc: "נועל אוטומטית את הפרופיל ואת מצב המנהל אחרי 15 דקות של חוסר פעילות — כל הטיוטות והתרגול הפעיל נשמרים!",
      icon: "lock",
    },
    {
      key: "hidePredictedScore",
      title: "הסתר ציון חזוי ואחוז דיוק מהקבוצה",
      desc: "הציון החזוי יופיע רק אצלך ולא יוצג בטבלאות הקבוצתיות.",
    },
    {
      key: "hideWrongBank",
      title: "הסתר בנק שגיאות מהקבוצה",
      desc: "כמות הטעויות שלך נשארת פרטית לגמרי לחזרה אישית.",
    },
    {
      key: "quietLeaderboard",
      title: "מצב שקט בטבלת המובילים",
      desc: "המשך לעקוב אחרי ההתקדמות שלך באופן אישי בלי להופיע בדירוג הפומבי.",
    },
  ];

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Shield className="h-4 w-4 text-emerald-600" />
          <span>פרטיות ואבטחה אישית ({player})</span>
        </h3>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
      </div>

      <div className="space-y-2">
        {items.map((it) => (
          <label
            key={it.key}
            className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
                {it.icon === "lock" && <Lock className="h-3.5 w-3.5 text-amber-600" />}
                <span>{it.title}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{it.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={prefs[it.key]}
              disabled={savingKey === it.key}
              onChange={(e) => void toggle(it.key, e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
            />
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
        <button
          type="button"
          disabled={clearingAi}
          onClick={() => void handleClearMyAiHistory()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 cursor-pointer"
        >
          {clearingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          <span>מחק את היסטוריית שיחות ה-AI שלי</span>
        </button>
        {aiClearedMsg && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> {aiClearedMsg}
          </span>
        )}
      </div>
    </div>
  );
}
