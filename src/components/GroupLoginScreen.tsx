"use client";

import React, { useState } from "react";
import { Lock, Loader2, ArrowLeft, MapPin, CheckCircle2 } from "lucide-react";
import type { PlayerStageEntry } from "@/types/app";
import StagePickerInput, { StageUnitRef } from "./StagePickerInput";

export interface LoginStageSelection {
  stageText: string;
  syncSubchapters: boolean;
}

interface GroupLoginScreenProps {
  title: string;
  subtitle: string;
  welcomeMessage: string;
  players: string[];
  pinEnabled: boolean;
  hasPinByPlayer?: Record<string, boolean>;
  units: StageUnitRef[];
  playerStages: Record<string, PlayerStageEntry>;
  onSuccess: (playerName: string, stageSelection?: LoginStageSelection) => Promise<void> | void;
}

export default function GroupLoginScreen({
  title,
  subtitle,
  welcomeMessage,
  players,
  pinEnabled,
  hasPinByPlayer = {},
  units,
  playerStages,
  onSuccess,
}: GroupLoginScreenProps) {
  const [selectedPlayer, setSelectedPlayer] = useState("");
  const [stageInput, setStageInput] = useState("");
  const [syncSubchapters, setSyncSubchapters] = useState(true);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const existingStage = selectedPlayer ? playerStages[selectedPlayer] || null : null;

  const handleSelectPlayer = (p: string) => {
    setSelectedPlayer(p);
    setError("");
    const saved = playerStages[p];
    if (saved?.stageText) {
      setStageInput(saved.stageText);
      // Do not overwrite existing checkmarks unless the student explicitly edits their stage
      setSyncSubchapters(false);
    } else {
      try {
        const localSaved = localStorage.getItem(`biohq_player_stage_${p}`);
        if (localSaved) {
          const parsed = JSON.parse(localSaved) as Partial<PlayerStageEntry>;
          if (parsed?.stageText) {
            setStageInput(parsed.stageText);
            setSyncSubchapters(false);
            return;
          }
        }
      } catch {
        // ignore
      }
      setStageInput("");
      setSyncSubchapters(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!selectedPlayer) {
      setError("יש לבחור קודם את השם שלך מהרשימה.");
      return;
    }

    const trimmedStage = stageInput.trim();
    const stageChanged = trimmedStage && trimmedStage !== (existingStage?.stageText || "");
    const stagePayload: LoginStageSelection | undefined = trimmedStage
      ? {
          stageText: trimmedStage,
          syncSubchapters: stageChanged ? syncSubchapters : false,
        }
      : undefined;

    if (!pinEnabled) {
      setChecking(true);
      try {
        await onSuccess(selectedPlayer, stagePayload);
      } finally {
        setChecking(false);
      }
      return;
    }

    setChecking(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_pin", pin: pin.trim() }),
      });
      const json = await res.json();
      if (json.valid) {
        await onSuccess(selectedPlayer, stagePayload);
      } else {
        setError("קוד הקבוצה שגוי. פנה/י למנהל המגמה לקבלת הקוד.");
      }
    } catch {
      setError("שגיאת רשת באימות הקוד.");
    } finally {
      setChecking(false);
    }
  };

  const en = Boolean(selectedPlayer && (selectedPlayer.trim() === "דוד לאלו" || selectedPlayer.includes("לאלו")));

  return (
    <div dir={en ? "ltr" : "rtl"} className="app-canvas flex min-h-screen items-center justify-center p-4 text-slate-900 dark:text-slate-100">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-white/80 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-[#0f172a]/95"
      >
        <div className="relative h-44 w-full overflow-hidden bg-[#071320]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand-banner.webp"
            alt="Biology HQ PRO — ביולוגיה נהורא"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#071320]/90 to-transparent" />
        </div>
        <div className="space-y-5 p-7 pt-5">
          <div className="text-center">
            <h1 className="text-2xl font-black tracking-tight">{en ? "Biology HQ PRO" : title}</h1>
            <p className="mt-0.5 text-xs font-bold text-brand">
              {en ? "Nehora Yeshiva • 5-Unit Biology Bagrut" : subtitle}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {en
                ? "Welcome, David! Select your profile and enter your personal PIN (30-min auto-lock for maximum security)."
                : welcomeMessage}
            </p>
          </div>

        <div className="space-y-2">
          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
            1. בחר/י את השם שלך:
          </label>
          <div className="grid grid-cols-2 gap-2">
            {players.map((p) => {
              const active = selectedPlayer === p;
              const pStage = playerStages[p]?.stageText;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectPlayer(p)}
                  className={`rounded-2xl border px-3 py-3 text-sm font-bold transition cursor-pointer ${
                    active
                      ? "border-brand bg-brand-soft text-brand shadow-xs ring-2 ring-[var(--brand-ring)]"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  <div>{hasPinByPlayer[p] ? "🔒 " : "👤 "}{p}</div>
                  {pStage && (
                    <div className="mt-0.5 truncate text-[10px] font-semibold opacity-75">
                      שלב: {pStage}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {!selectedPlayer && (
            <p className="text-[11px] font-medium text-slate-400">
              לחץ/י על השם שלך למעלה כדי שההתקדמות, השלב הנוכחי ובנק הטעויות יישמרו לתמיד תחת הפרופיל שלך.
            </p>
          )}
        </div>

        {/* Step 2: Permanent Personal Stage Picker */}
        {selectedPlayer && (
          <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label
                htmlFor="login-stage-input"
                className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100"
              >
                <MapPin className="h-3.5 w-3.5 text-brand" />
                <span>2. באיזה שלב את/ה נמצא/ת? (נשמר לתמיד)</span>
              </label>
              {existingStage && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  שמור בפרופיל
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              הקלד/י מספר תת-פרק (לדוג׳ <strong className="font-mono text-brand">3.4</strong>) או כל שלב אחר — זה נשמר לתמיד בפרופיל שלך ותמיד אפשר לעדכן בהמשך.
            </p>
            <StagePickerInput
              inputId="login-stage-input"
              value={stageInput}
              onChange={(next) => {
                setStageInput(next);
                if (next.trim() !== (existingStage?.stageText || "")) {
                  setSyncSubchapters(true);
                }
              }}
              units={units}
              syncSubchapters={syncSubchapters}
              onSyncSubchaptersChange={setSyncSubchapters}
              savedStage={existingStage}
            />
          </div>
        )}

        {pinEnabled && (
          <div className="space-y-1.5">
            <label htmlFor="group-pin" className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
              <Lock className="h-3.5 w-3.5 text-brand" />
              <span>{selectedPlayer ? "3." : "2."} קוד קבוצה חד-פעמי (4 ספרות)</span>
            </label>
            <input
              id="group-pin"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              maxLength={12}
              dir="ltr"
              className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-center text-xl font-black tracking-[0.4em] focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900"
            />
            <p className="text-center text-[11px] text-slate-400">
              נשמר במכשיר שלך – לא תצטרך להזין שוב! שכחת את הקוד? בקש מישי (מנהל המגמה).
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

          <button
            type="submit"
            disabled={checking || !selectedPlayer || (pinEnabled && pin.trim().length < 4)}
            className="btn-brand flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold shadow-md disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeft className="h-4 w-4" />}
            <span>{selectedPlayer ? `כניסה למפקדה כ-${selectedPlayer}` : "בחר/י שם כדי להיכנס"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
