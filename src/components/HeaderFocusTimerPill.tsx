"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useUiFeedback } from "./UiFeedback";

const STORAGE_KEY = "biohq_focus_timer_v1";
const PRESETS = [
  { minutes: 25, labelHe: "פומודורו", labelEn: "Pomodoro" },
  { minutes: 45, labelHe: "עומק", labelEn: "Deep" },
  { minutes: 5, labelHe: "הפסקה", labelEn: "Break" },
] as const;

interface TimerState {
  durationSec: number;
  remainingSec: number;
  running: boolean;
  endAtMs: number | null;
}

const DEFAULT_STATE: TimerState = {
  durationSec: 25 * 60,
  remainingSec: 25 * 60,
  running: false,
  endAtMs: null,
};

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio block
  }
}

export default function HeaderFocusTimerPill({ en = false }: { en?: boolean }) {
  const { toast } = useUiFeedback();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<TimerState>(DEFAULT_STATE);
  const containerRef = useRef<HTMLDivElement>(null);

  // Restore timer state from localStorage across tab switches and restarts
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<TimerState>;
      const durationSec = typeof parsed.durationSec === "number" && parsed.durationSec > 0 ? parsed.durationSec : 25 * 60;
      if (parsed.running && typeof parsed.endAtMs === "number") {
        const left = Math.round((parsed.endAtMs - Date.now()) / 1000);
        if (left > 0) {
          setState({ durationSec, remainingSec: left, running: true, endAtMs: parsed.endAtMs });
          return;
        }
        setState({ durationSec, remainingSec: durationSec, running: false, endAtMs: null });
        return;
      }
      const rem = typeof parsed.remainingSec === "number" && parsed.remainingSec > 0 ? parsed.remainingSec : durationSec;
      setState({ durationSec, remainingSec: Math.min(rem, durationSec), running: false, endAtMs: null });
    } catch {
      // ignore corrupted storage
    }
  }, []);

  // Persist changes
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state]);

  // Live countdown ticker
  useEffect(() => {
    if (!state.running || !state.endAtMs) return;
    const id = window.setInterval(() => {
      const left = Math.round((state.endAtMs! - Date.now()) / 1000);
      if (left <= 0) {
        playGentleChime();
        const isBreak = state.durationSec <= 5 * 60;
        toast(
          en
            ? isBreak
              ? "Break finished! Ready for the next round?"
              : "Focus session complete! Take a short 5-min break."
            : isBreak
              ? "ההפסקה הסתיימה! חוזרים לסיבוב נוסף?"
              : "סשן המיקוד הושלם! קח הפסקה קצרה של 5 דקות.",
          "success"
        );
        setState((prev) => ({
          durationSec: prev.durationSec,
          remainingSec: prev.durationSec,
          running: false,
          endAtMs: null,
        }));
      } else {
        setState((prev) => (prev.remainingSec === left ? prev : { ...prev, remainingSec: left }));
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [state.running, state.endAtMs, state.durationSec, toast, en]);

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggleRun = () => {
    setState((prev) => {
      if (prev.running) {
        const left = prev.endAtMs ? Math.max(1, Math.round((prev.endAtMs - Date.now()) / 1000)) : prev.remainingSec;
        return { ...prev, running: false, endAtMs: null, remainingSec: left };
      }
      const startSec = prev.remainingSec > 0 ? prev.remainingSec : prev.durationSec;
      return { ...prev, running: true, endAtMs: Date.now() + startSec * 1000, remainingSec: startSec };
    });
  };

  const selectPreset = (minutes: number) => {
    const secs = minutes * 60;
    setState({ durationSec: secs, remainingSec: secs, running: false, endAtMs: null });
  };

  const resetTimer = () => {
    setState((prev) => ({
      durationSec: prev.durationSec,
      remainingSec: prev.durationSec,
      running: false,
      endAtMs: null,
    }));
  };

  const progressPct = state.durationSec > 0 ? Math.min(100, Math.round(((state.durationSec - state.remainingSec) / state.durationSec) * 100)) : 0;

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={en ? "Focus Timer (25 / 45 / 5 min)" : "טיימר מיקוד קבוע (25 / 45 / 5 דק׳)"}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-black tabular-nums transition cursor-pointer ${
          state.running
            ? "border-emerald-400 bg-emerald-50 text-emerald-700 shadow-xs dark:border-emerald-500/60 dark:bg-emerald-950/50 dark:text-emerald-300"
            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200"
        }`}
      >
        <Timer className={`h-3.5 w-3.5 ${state.running ? "animate-pulse text-emerald-600 dark:text-emerald-400" : "text-brand"}`} />
        <span>{formatClock(state.remainingSec)}</span>
      </button>

      {open && (
        <div
          data-overlay-open="true"
          dir={en ? "ltr" : "rtl"}
          className="absolute left-0 top-full z-40 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]"
        >
          <div className="flex items-center justify-between text-xs font-black text-slate-800 dark:text-white">
            <span className="flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5 text-brand" />
              <span>{en ? "Focus Timer" : "טיימר מיקוד"}</span>
            </span>
            <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
              {en ? "New v4.0.0" : "חדש v4.0.0"}
            </span>
          </div>

          <div className="mt-2.5 text-center text-3xl font-black tracking-tight text-slate-900 tabular-nums dark:text-white">
            {formatClock(state.remainingSec)}
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {PRESETS.map((p) => {
              const active = state.durationSec === p.minutes * 60;
              return (
                <button
                  key={p.minutes}
                  type="button"
                  onClick={() => selectPreset(p.minutes)}
                  className={`rounded-xl border px-1.5 py-1.5 text-[10px] font-extrabold transition cursor-pointer ${
                    active
                      ? "border-brand bg-brand-soft text-brand"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:border-brand/50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                  }`}
                >
                  <div>{p.minutes}m</div>
                  <div className="opacity-80">{en ? p.labelEn : p.labelHe}</div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleRun}
              className="btn-brand inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black cursor-pointer"
            >
              {state.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{state.running ? (en ? "Pause" : "השהה") : en ? "Start" : "התחל"}</span>
            </button>
            <button
              type="button"
              onClick={resetTimer}
              title={en ? "Reset" : "איפוס"}
              aria-label={en ? "Reset timer" : "אפס טיימר"}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
