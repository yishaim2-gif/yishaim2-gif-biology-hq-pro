"use client";

import React, { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function PwaInstallBanner() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setInstalled(true);
      return;
    }
    try {
      setDismissed(localStorage.getItem("biohq_pwa_dismissed") === "1");
    } catch {
      setDismissed(false);
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || dismissed) return null;

  const handleInstallClick = async () => {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setDeferred(null);
    } else {
      setHelpOpen(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem("biohq_pwa_dismissed", "1");
    } catch {
      // ignore
    }
  };

  return (
    <>
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-brand-soft p-2 text-brand">
            <Smartphone className="h-4 w-4" />
          </div>
          <div>
            <span className="font-extrabold text-slate-900 dark:text-white">התקן כאפליקציה למסך הבית</span>
            <span className="hidden text-slate-500 sm:inline dark:text-slate-400">
              {" "}
              — גישה מהירה בלי דפדפן ובלי חלון פקודות, כולל צפייה בסיכומים גם ללא חיבור
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleInstallClick}
            className="btn-brand rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
          >
            התקן עכשיו
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="הסתר הצעת התקנה"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") setHelpOpen(false);
          }}
          onClick={() => setHelpOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111b2e]"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-extrabold">📲 התקנת האתר כאפליקציה</h3>
              <button type="button" onClick={() => setHelpOpen(false)} className="rounded-lg p-1 text-slate-400 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-[#172338]">
                <p className="font-extrabold text-brand">במחשב (Chrome / Edge):</p>
                <p className="mt-1">לחצו על סמל ההתקנה בשורת הכתובת למעלה, או בתפריט ⋮ ← ״שמור ושתף״ ← ״התקן את הדף כאפליקציה״.</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-[#172338]">
                <p className="font-extrabold text-brand">באייפון (Safari):</p>
                <p className="mt-1">לחצו על כפתור השיתוף (ריבוע עם חץ למעלה) ← ״הוסף למסך הבית״.</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-[#172338]">
                <p className="font-extrabold text-brand">באנדרואיד (Chrome):</p>
                <p className="mt-1">לחצו על תפריט ⋮ למעלה ← ״התקן אפליקציה״ / ״הוסף למסך הבית״.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
