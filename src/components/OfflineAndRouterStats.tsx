"use client";

import React, { useEffect, useState } from "react";
import { CloudOff, Download, HardDrive, Loader2, CheckCircle2, Activity } from "lucide-react";
import {
  downloadFullOfflinePack,
  getSavedOfflinePackMeta,
  getStorageEstimateInfo,
  type OfflinePackMeta,
  type StorageEstimateInfo,
} from "@/lib/offline-pack";
import { getLocalAiClientStats } from "@/lib/ai-cache-client";

export function OfflineSettingsSection() {
  const [packMeta, setPackMeta] = useState<OfflinePackMeta | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");

  useEffect(() => {
    setPackMeta(getSavedOfflinePackMeta());
    void getStorageEstimateInfo().then(setStorageInfo);
  }, []);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setProgress(2);
    setProgressLabel("מתחיל הורדת חבילת אופליין…");
    try {
      const meta = await downloadFullOfflinePack((pct, label) => {
        setProgress(pct);
        setProgressLabel(label);
      });
      setPackMeta(meta);
      const nextStorage = await getStorageEstimateInfo();
      setStorageInfo(nextStorage);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-sky-200/80 bg-sky-50/50 p-4 dark:border-sky-800/60 dark:bg-sky-950/25">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-black text-sky-900 dark:text-sky-200">
          <CloudOff className="h-4 w-4 text-sky-600" />
          <span>מצב אופליין ו-PWA (ישיבה ואוטובוס)</span>
        </h3>
        {storageInfo && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10.5px] font-bold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
            <HardDrive className="h-3 w-3" />
            <span>
              {storageInfo.usageMb} MB בשימוש {storageInfo.persisted ? "• אחסון קבוע ✓" : ""}
            </span>
          </span>
        )}
      </div>
      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
        מוריד מראש את 80 הסיכומים, בגרויות 2018–2026, מוקשים, אינדקס MiniSearch ומעבדות כדי שהמפקדה תעבוד גם בלי אינטרנט בכלל — ובלי לרענן או למחוק תשובות כשתחזור קליטה.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownload()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-sky-800 disabled:opacity-60 cursor-pointer"
        >
          {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          <span>{downloading ? `מוריד (${progress}%)…` : "הורד את כל החומר לאופליין"}</span>
        </button>

        {packMeta && !downloading && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              גרסה {packMeta.version} שמורה ({Math.max(1, Math.round((packMeta.bytesEstimate || 0) / 1024))} KB)
            </span>
          </span>
        )}
      </div>

      {downloading && (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-sky-200/70 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[11px] font-bold text-sky-900 dark:text-sky-200">{progressLabel}</p>
        </div>
      )}
    </div>
  );
}

interface ServerStatsResponse {
  counts?: Record<string, number>;
  configuredProviders?: Record<string, boolean>;
  lastProvider?: string;
  lastModel?: string;
}

export function AiRouterStatsSection({ open }: { open: boolean }) {
  const [serverStats, setServerStats] = useState<ServerStatsResponse | null>(null);
  const [localStats, setLocalStats] = useState({ puter: 0, cache: 0, offline: 0 });

  useEffect(() => {
    if (!open) return;
    setLocalStats(getLocalAiClientStats());
    void fetch("/api/ai/stats", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j) setServerStats(j as ServerStatsResponse);
      })
      .catch(() => undefined);
  }, [open]);

  const rows = [
    { key: "gemini", label: "Gemini / Gemma", count: serverStats?.counts?.gemini || 0 },
    { key: "groq", label: "Groq (<3.5K)", count: serverStats?.counts?.groq || 0 },
    { key: "openrouter", label: "OpenRouter Free", count: serverStats?.counts?.openrouter || 0 },
    { key: "cloudflare", label: "Cloudflare AI", count: serverStats?.counts?.cloudflare || 0 },
    { key: "sambanova", label: "SambaNova Vision", count: serverStats?.counts?.sambanova || 0 },
    { key: "puter", label: "Puter.js", count: (serverStats?.counts?.puter || 0) + localStats.puter },
    { key: "cache", label: "מטמון SHA-256 ⚡", count: (serverStats?.counts?.cache || 0) + localStats.cache },
    { key: "offline", label: "אופליין RAG", count: localStats.offline },
  ];

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-950/50">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
          <Activity className="h-4 w-4 text-teal-600" />
          <span>מד ספקי Failover AI ומטמון קבוצתי</span>
        </h3>
        {serverStats?.lastModel && (
          <span className="truncate font-mono text-[10px] text-slate-400" dir="ltr">
            אחרון: {serverStats.lastModel}
          </span>
        )}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        מספר הבקשות שעברו בכל ספק (בלי לשלוח מייל או ת״ז בבקשות Free Tier).
      </p>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {rows.map((r) => (
          <div
            key={r.key}
            className="flex flex-col rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900"
          >
            <span className="truncate font-bold text-slate-600 dark:text-slate-300">{r.label}</span>
            <span className="mt-0.5 text-sm font-black text-teal-700 tabular-nums dark:text-teal-300">
              {r.count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
