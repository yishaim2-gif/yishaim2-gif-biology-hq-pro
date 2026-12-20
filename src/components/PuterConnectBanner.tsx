"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { getAiEngine, isPuterSignedIn, puterSignIn } from "@/lib/ai-client";
import PuterExplanationModal from "./PuterExplanationModal";

interface PuterConnectBannerProps {
  /** Custom message explaining why AI is helpful here. */
  message?: string;
  /** Called right after sign-in succeeds so the caller can automatically resume the student's action! */
  onConnected?: () => void | Promise<void>;
  /** Compact inline pill variant (e.g. inside error banners or modals). */
  compact?: boolean;
  /** Force visibility even if status hasn't been checked yet (e.g. inside an explicit fallback notice). */
  forceShow?: boolean;
}

export default function PuterConnectBanner({
  message = "רוצה הסברים חכמים ושאלות מותאמות אישית? הפעל את מנוע ה-AI החינמי בלחיצה אחת:",
  onConnected,
  compact = false,
  forceShow = false,
}: PuterConnectBannerProps) {
  const [visible, setVisible] = useState(forceShow);
  const [connecting, setConnecting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    let active = true;
    const check = async () => {
      const eng = getAiEngine();
      if (eng !== "puter") {
        if (active) setVisible(false);
        return;
      }
      const signed = await isPuterSignedIn();
      if (active) setVisible(!signed);
    };
    void check();
    return () => {
      active = false;
    };
  }, [forceShow]);

  if (!visible) return null;

  const confirmConnect = async () => {
    setConnecting(true);
    setModalError("");
    try {
      const ok = await puterSignIn();
      if (ok) {
        setVisible(false);
        setModalOpen(false);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("biohq-ai-updated"));
        }
        if (onConnected) await onConnected();
      } else {
        setModalError("החלון נסגר לפני השלמת ההתחברות. אפשר לנסות שוב או לסגור ולעבוד בינתיים במצב המקומי.");
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "ההתחברות בוטלה — אפשר לנסות שוב בכל רגע.");
    } finally {
      setConnecting(false);
    }
  };

  return (
    <>
      {compact ? (
        <button
          type="button"
          disabled={connecting}
          onClick={() => {
            setModalError("");
            setModalOpen(true);
          }}
          className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold shadow-xs disabled:opacity-60 cursor-pointer"
        >
          {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>הפעל AI חינמי בקליק (ללא מפתח)</span>
        </button>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brand bg-brand-soft px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
            <Sparkles className="h-4 w-4 shrink-0 text-brand" />
            <span>{message}</span>
          </div>
          <button
            type="button"
            disabled={connecting}
            onClick={() => {
              setModalError("");
              setModalOpen(true);
            }}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold shadow-xs disabled:opacity-60 cursor-pointer"
          >
            {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>הפעל AI חינמי בקליק (ללא מפתח)</span>
          </button>
        </div>
      )}

      <PuterExplanationModal
        open={modalOpen}
        connecting={connecting}
        errorMsg={modalError}
        onCancel={() => {
          setConnecting(false);
          setModalOpen(false);
        }}
        onConfirm={() => void confirmConnect()}
      />
    </>
  );
}
