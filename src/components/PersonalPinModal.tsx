"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Loader2, Lock, ShieldCheck, X } from "lucide-react";

import { friendlyErrorHe } from "@/lib/friendly-errors";
import { isEnglishPlayer } from "@/lib/i18n";

interface PersonalPinModalProps {
  open: boolean;
  mode: "setup" | "verify";
  playerName: string;
  onSuccess: () => Promise<void> | void;
  onCancel?: () => void;
  allowCancel?: boolean;
  reasonMessage?: string;
}

export default function PersonalPinModal({
  open,
  mode,
  playerName,
  onSuccess,
  onCancel,
  allowCancel = true,
  reasonMessage,
}: PersonalPinModalProps) {
  const en = isEnglishPlayer(playerName);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setPin("");
      setConfirmPin("");
      setError("");
      setForgotOpen(false);
    }
  }, [open, mode, playerName]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const clean = pin.trim();
    if (!/^\d{4,6}$/.test(clean)) {
      setError(en ? "Please enter 4 to 6 digits only." : "יש להזין 4 עד 6 ספרות בלבד.");
      return;
    }

    if (mode === "setup") {
      if (clean !== confirmPin.trim()) {
        setError(en ? "The two PIN codes don't match — please re-enter." : "שני הקודים אינם תואמים — נסה להקליד שוב.");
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
          setError(
            en
              ? json.error || "Failed saving your personal PIN. Please try again."
              : friendlyErrorHe(json.error, "שמירת קוד הכניסה האישי נכשלה. נסה שוב בעוד רגע.")
          );
          return;
        }
        await onSuccess();
      } catch (err) {
        setError(
          en
            ? "No internet connection right now. Please try again shortly."
            : friendlyErrorHe(err, "אין כרגע חיבור לאינטרנט. נסה שוב בעוד רגע.")
        );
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
        setError(
          en
            ? json.error || "Incorrect PIN. Try again or tap 'Forgot PIN?'."
            : friendlyErrorHe(json.error, "הקוד שהוקלד לא מתאים. אפשר לנסות שוב או ללחוץ ״שכחתי קוד?״.")
        );
        return;
      }
      await onSuccess();
    } catch (err) {
      setError(
        en
          ? "No internet connection right now. Please try again shortly."
          : friendlyErrorHe(err, "אין כרגע חיבור לאינטרנט. נסה שוב בעוד רגע.")
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      dir={en ? "ltr" : "rtl"}
      aria-label={
        mode === "setup"
          ? en
            ? "Set personal PIN"
            : "בחירת קוד כניסה אישי"
          : en
            ? "Verify personal PIN"
            : "אימות קוד כניסה אישי"
      }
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
                {mode === "setup"
                  ? en
                    ? "Choose a Personal PIN"
                    : "בחר קוד כניסה אישי"
                  : en
                    ? "Enter Your Personal PIN"
                    : "הזן קוד כניסה אישי"}
              </h2>
              <p className="text-xs font-bold text-brand">{playerName}</p>
            </div>
          </div>
          {allowCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label={en ? "Cancel" : "ביטול"}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {reasonMessage && (
          <div className="rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
            {reasonMessage}
          </div>
        )}

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {mode === "setup"
            ? en
              ? "Protect your progress and chats with a simple 4–6 digit PIN saved securely in the cloud (PBKDF2)."
              : "כדי לשמור על ההתקדמות והשיחות שלך רק אצלך, בחר קוד פשוט של 4 עד 6 ספרות שיהיה לך קל לזכור."
            : en
              ? `${playerName}'s profile is protected with a personal PIN. Enter it to continue.`
              : `הפרופיל של ${playerName} מוגן בקוד כניסה אישי. הקלד את הקוד כדי להיכנס.`}
        </p>

        <div className="space-y-2.5">
          <label className="block text-xs font-bold">
            {mode === "setup"
              ? en
                ? "New personal PIN (4–6 digits):"
                : "קוד כניסה אישי חדש (4–6 ספרות):"
              : en
                ? "Personal PIN:"
                : "קוד כניסה אישי:"}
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
              {en ? "Confirm PIN:" : "הקלד שוב לאישור:"}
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

        {mode === "verify" && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setForgotOpen((v) => !v)}
              className="text-[11px] font-bold text-brand hover:underline cursor-pointer"
            >
              {en ? "Forgot PIN?" : "שכחתי קוד כניסה?"}
            </button>
            {forgotOpen && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
                {en
                  ? "No worries! Ask Yishai (Admin) to update or reset your PIN from the Admin Panel — all your progress and summaries stay completely intact."
                  : "אין בעיה! פנה לישי (מנהל המגמה) שיפתח את פאנל הניהול ויעדכן או יאפס לך את הקוד בשנייה — כל ההתקדמות והסיכומים שלך יישמרו שלמים לגמרי."}
              </div>
            )}
          </div>
        )}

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
              {en ? "Cancel" : "ביטול"}
            </button>
          )}
          <button
            type="submit"
            disabled={busy || pin.length < 4}
            className="btn-brand inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black disabled:opacity-50 cursor-pointer"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>
              {mode === "setup"
                ? en
                  ? "Save PIN & Continue"
                  : "שמור קוד והמשך"
                : en
                  ? "Unlock Profile"
                  : "כנס לפרופיל"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
