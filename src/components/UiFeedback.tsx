"use client";

import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, RotateCcw } from "lucide-react";

type ToastVariant = "success" | "info" | "warning" | "error";

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  undoLabel?: string;
  onUndo?: () => void;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface UiFeedbackContextValue {
  toast: (message: string, variant?: ToastVariant, opts?: { undoLabel?: string; onUndo?: () => void }) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const UiFeedbackContext = createContext<UiFeedbackContextValue>({
  toast: () => {},
  confirm: async () => false,
});

export function useUiFeedback() {
  return useContext(UiFeedbackContext);
}

export function UiFeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = "info", opts?: { undoLabel?: string; onUndo?: () => void }) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant, ...opts }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, opts?.onUndo ? 5200 : 2800);
    },
    []
  );

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setConfirmState(options);
    });
  }, []);

  const handleConfirmChoice = (accepted: boolean) => {
    setConfirmState(null);
    const fn = resolverRef.current;
    resolverRef.current = null;
    fn?.(accepted);
  };

  return (
    <UiFeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* RTL Bottom-Left Floating Toast Stack */}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed bottom-20 left-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 lg:bottom-5"
      >
        {toasts.map((t) => {
          const style =
            t.variant === "success"
              ? "border-emerald-300 bg-emerald-50/95 text-emerald-950 dark:border-emerald-700/70 dark:bg-emerald-950/95 dark:text-emerald-100"
              : t.variant === "warning"
                ? "border-amber-300 bg-amber-50/95 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/95 dark:text-amber-100"
                : t.variant === "error"
                  ? "border-rose-300 bg-rose-50/95 text-rose-950 dark:border-rose-700/70 dark:bg-rose-950/95 dark:text-rose-100"
                  : "border-slate-300 bg-white/95 text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100";

          const Icon =
            t.variant === "success" ? CheckCircle2 : t.variant === "warning" || t.variant === "error" ? AlertTriangle : Info;

          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold shadow-lg backdrop-blur-md ${style}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="leading-snug">{t.message}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {t.onUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onUndo?.();
                      dismissToast(t.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-black/10 px-2 py-1 text-[11px] font-extrabold hover:bg-black/20 dark:bg-white/15 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.undoLabel || "בטל"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="rounded-lg p-1 opacity-70 hover:opacity-100 cursor-pointer"
                  aria-label="סגור התראה"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Styled RTL Confirmation Modal */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          data-overlay-open="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onKeyDown={(e) => {
            if (e.key === "Escape") handleConfirmChoice(false);
          }}
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 rounded-2xl p-2.5 ${
                  confirmState.danger
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                    : "bg-brand-soft text-brand"
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white">{confirmState.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {confirmState.message}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {confirmState.cancelLabel || "ביטול"}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => handleConfirmChoice(true)}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer ${
                  confirmState.danger ? "bg-rose-600 hover:bg-rose-700" : "btn-brand"
                }`}
              >
                {confirmState.confirmLabel || "אישור"}
              </button>
            </div>
          </div>
        </div>
      )}
    </UiFeedbackContext.Provider>
  );
}
