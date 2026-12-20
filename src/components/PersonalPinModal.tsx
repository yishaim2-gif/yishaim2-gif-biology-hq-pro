"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Loader2, Lock, ShieldCheck, X } from "lucide-react";

interface PersonalPinModalProps {
  open: boolean;
  mode: "setup" | "verify";
  playerName: string;
  onSuccess: () => Promise<void> | void;
  onCancel?: () => void;
  allowCancel?: boolean;
}

export default function PersonalPinModal({
  open,
  mode,
  playerName,
  onSuccess,
  onCancel,
  allowCancel = true,
}: PersonalPinModalProps) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setPin("");
      setConfirmPin("");
      setError("");
    }
  }, [open, mode, playerName]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const clean = pin.trim();
    if (!/^\d{4,6}$/.test(clean)) {
      setError("יש להזין 4 עד 6 ספרות בלבד.");
      return;
    }

    if (mode === "setup") {
      if (clean !== confirmPin.trim()) {
        setError("שני הקודים אינם תואמים.");
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/user-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "set_pin", playerName, pin: clean }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(json.error || "שמירת הקוד האישי נכשלה.");
          return;
        }
        await onSuccess();
      } catch {
        setError("שגיאת רשת בשמירת הקוד.");
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/user-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_pin", playerName, pin: clean }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setError(json.error || "קוד אישי שגוי.");
        return;
      }
      await onSuccess();
    } catch {
      setError("שגיאת רשת באימות הקוד.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "setup" ? "בחירת קוד אישי" : "אימות קוד אישי"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (allowCancel && e.target === e.currentTarget) onCancel?.();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-sm space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              {mode === "setup" ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {mode === "setup" ? "בחר קוד אישי לפרופיל" : "הזן קוד אישי"}
              </h2>
              <p className="text-xs font-bold text-brand">{playerName}</p>
            </div>
          </div>
          {allowCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="ביטול"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {mode === "setup"
            ? "כדי להגן על ההתקדמות והשיחות שלך, בחר קוד אישי בן 4 עד 6 ספרות. הקוד נשמר מגובב (SHA-256) ב-Supabase."
            : `הפרופיל של ${playerName} מוגן בקוד אישי. הזן את הקוד כדי לעבור אליו.`}
        </p>

        <div className="space-y-2.5">
          <label className="block text-xs font-bold">
            {mode === "setup" ? "קוד אישי חדש (4–6 ספרות):" : "קוד אישי:"}
            <input
              type="password"
              inputMode="numeric"
              dir="ltr"
              autoFocus
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-center font-mono text-lg font-black tracking-[0.4em] focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
          </label>

          {mode === "setup" && (
            <label className="block text-xs font-bold">
              אימות קוד אישי:
              <input
                type="password"
                inputMode="numeric"
                dir="ltr"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-center font-mono text-lg font-black tracking-[0.4em] focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          {allowCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
            >
              ביטול
            </button>
          )}
          <button
            type="submit"
            disabled={busy || pin.length < 4}
            className="btn-brand inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{mode === "setup" ? "שמור קוד אישי והמשך" : "אמת קוד ועבור לפרופיל"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
