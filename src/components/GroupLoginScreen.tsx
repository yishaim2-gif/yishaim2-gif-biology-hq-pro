"use client";

import React, { useState } from "react";
import { Dna, Lock, Loader2, ArrowLeft } from "lucide-react";

interface GroupLoginScreenProps {
  title: string;
  subtitle: string;
  welcomeMessage: string;
  players: string[];
  pinEnabled: boolean;
  onSuccess: (playerName: string) => void;
}

export default function GroupLoginScreen({
  title,
  subtitle,
  welcomeMessage,
  players,
  pinEnabled,
  onSuccess,
}: GroupLoginScreenProps) {
  const [selectedPlayer, setSelectedPlayer] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!selectedPlayer) {
      setError("יש לבחור קודם את השם שלך מהרשימה.");
      return;
    }

    if (!pinEnabled) {
      onSuccess(selectedPlayer);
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
        onSuccess(selectedPlayer);
      } else {
        setError("קוד הקבוצה שגוי. פנה/י למנהל המגמה לקבלת הקוד.");
      }
    } catch {
      setError("שגיאת רשת באימות הקוד.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="app-canvas flex min-h-screen items-center justify-center p-4 text-slate-900 dark:text-slate-100">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-5 rounded-3xl border border-white/80 bg-white/95 p-7 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-[#0f172a]/95"
      >
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl btn-brand shadow-lg">
            <Dna className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight">{title}</h1>
          <p className="mt-0.5 text-xs font-bold text-brand">{subtitle}</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{welcomeMessage}</p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
            {pinEnabled ? "1. בחר/י את השם שלך:" : "בחר/י את השם שלך כדי להתחיל:"}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {players.map((p) => {
              const active = selectedPlayer === p;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedPlayer(p);
                    setError("");
                  }}
                  className={`rounded-2xl border px-3 py-3 text-sm font-bold transition cursor-pointer ${
                    active
                      ? "border-brand bg-brand-soft text-brand shadow-xs ring-2 ring-[var(--brand-ring)]"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  👤 {p}
                </button>
              );
            })}
          </div>
          {!selectedPlayer && (
            <p className="text-[11px] font-medium text-slate-400">
              לחץ/י על השם שלך למעלה כדי שההתקדמות ובנק הטעויות יישמרו תחת הפרופיל שלך.
            </p>
          )}
        </div>

        {pinEnabled && (
          <div className="space-y-1.5">
            <label htmlFor="group-pin" className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
              <Lock className="h-3.5 w-3.5 text-brand" />
              <span>2. קוד קבוצה חד-פעמי (4 ספרות)</span>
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
              נשמר במכשיר שלך – לא תצטרך להזין שוב!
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
      </form>
    </div>
  );
}
