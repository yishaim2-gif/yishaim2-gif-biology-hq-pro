"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Download,
  Lock,
  Loader2,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Sparkles,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

const LATEST_EXE_URL =
  "https://github.com/yishaim2-gif/yishaim2-gif-biology-hq-pro/releases/latest/download/Biology-HQ-Setup.exe";
const LATEST_RELEASE_URL =
  "https://github.com/yishaim2-gif/yishaim2-gif-biology-hq-pro/releases/latest";

export default function DownloadProjectPage() {
  const [adminOpen, setAdminOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState("");
  const [blobUrl, setBlobUrl] = useState("");
  const [sizeMb, setSizeMb] = useState("");
  const [inIframe, setInIframe] = useState(false);

  useEffect(() => {
    try {
      setInIframe(window.self !== window.top);
    } catch {
      setInIframe(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const handleDownloadZip = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setProgress(0);
    setStatusText("מאמת סיסמת מנהל...");
    try {
      let token = "";
      try {
        token = sessionStorage.getItem("biohq_admin_token") || "";
      } catch {
        token = "";
      }

      if (!token) {
        if (!password.trim()) {
          setError("יש להזין את סיסמת מנהל המגמה כדי להוריד את חבילת קוד המקור.");
          setLoading(false);
          setStatusText("");
          return;
        }
        const authRes = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const authJson = await authRes.json().catch(() => ({}));
        if (!authRes.ok || !authJson.token) {
          setError(authJson.error || "סיסמת המנהל שגויה.");
          setLoading(false);
          setStatusText("");
          return;
        }
        token = authJson.token;
        try {
          sessionStorage.setItem("biohq_admin_token", token);
        } catch {}
      }

      const base = `/api/download-project?name=biology-hq-pro-v3.7&token=${encodeURIComponent(token)}`;
      setStatusText("מכין את חבילת הפרויקט...");
      const metaRes = await fetch(`${base}&meta=1`, { headers: { "x-admin-token": token } });
      if (metaRes.status === 401) {
        try {
          sessionStorage.removeItem("biohq_admin_token");
        } catch {}
        setError("פג תוקף ההזדהות — הזן את סיסמת המנהל שוב.");
        setLoading(false);
        setStatusText("");
        return;
      }
      if (!metaRes.ok) {
        const j = await metaRes.json().catch(() => ({}));
        throw new Error(j.error || "לא ניתן להוריד כרגע את חבילת הקוד.");
      }

      const meta: { filename: string; totalBytes: number; chunkSize: number; totalChunks: number } =
        await metaRes.json();

      const parts: ArrayBuffer[] = [];
      for (let i = 0; i < meta.totalChunks; i++) {
        setStatusText(`מוריד חלק ${i + 1} מתוך ${meta.totalChunks}...`);
        const chunkRes = await fetch(`${base}&chunk=${i}&chunkSize=${meta.chunkSize}`, {
          headers: { "x-admin-token": token },
        });
        if (!chunkRes.ok) throw new Error(`שגיאה בהורדת חלק ${i + 1}.`);
        parts.push(await chunkRes.arrayBuffer());
        setProgress(Math.round(((i + 1) / meta.totalChunks) * 100));
      }

      const blob = new Blob(parts, { type: "application/zip" });
      setSizeMb((blob.size / (1024 * 1024)).toFixed(2));
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      const nextBlobUrl = URL.createObjectURL(blob);
      setBlobUrl(nextBlobUrl);

      const a = document.createElement("a");
      a.href = nextBlobUrl;
      a.download = meta.filename || "biology-hq-pro-v3.7.zip";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 1000);
      setStatusText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה בהורדה.");
      setStatusText("");
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    {
      num: "1",
      title: "לחץ על ״הורד למחשב Windows״",
      desc: "הקובץ Biology-HQ-Setup.exe יירד תוך כמה שניות לתיקיית ההורדות שלך.",
    },
    {
      num: "2",
      title: "פתח את הקובץ שהורדת",
      desc: "לחץ עליו פעמיים — ההתקנה קצרה ואוטומטית. אם Windows מציג אזהרה כחולה, לחץ ״מידע נוסף״ ← ״הפעל בכל זאת״.",
    },
    {
      num: "3",
      title: "בחר את השם שלך — ותתחיל ללמוד!",
      desc: "בחר את השם שלך, הקלד את השלב שבו עצרת בקמפוס IL, וכל ההתקדמות והדפדפן הפנימי יישמרו אצלך לתמיד.",
    },
  ];

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white text-center shadow-xl dark:border-slate-800 dark:bg-[#111b2e]">
          <div className="relative h-52 w-full overflow-hidden bg-[#071320]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand-banner.webp"
              alt="Biology HQ PRO — ביולוגיה נהורא"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-8 pt-6">
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-3 py-1 text-xs font-extrabold text-teal-800 dark:text-teal-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>התקנה פשוטה ב-3 שלבים • גרסה 4.0.0</span>
          </span>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">הורדת מפקדת הביולוגיה PRO למחשב</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            הגרסה למחשב (Windows) כוללת <strong>דפדפן קמפוס IL מובנה כלשונית ראשית</strong> — מורה ה-AI קורא ישירות את העמוד והשאלה שעל המסך ועוזר מיד!
          </p>

          {inIframe && (
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-right text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                שים לב: אם ההורדה נחסמת בתוך חלונית תצוגה מקדימה, פתח את הדף בטאב חדש ולחץ שוב על כפתור ההורדה.
              </span>
            </div>
          )}

          {/* Primary Windows EXE download button */}
          <div className="mt-6 flex flex-col items-center gap-2.5 sm:flex-row sm:justify-center">
            <a
              href={LATEST_EXE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 px-7 py-4 text-base font-black text-white shadow-lg transition hover:bg-teal-700 sm:w-auto"
            >
              <Download className="h-5 w-5" />
              <span>הורד למחשב Windows</span>
            </a>
            <a
              href={LATEST_RELEASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-5 py-4 text-xs font-extrabold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:w-auto"
            >
              <ExternalLink className="h-4 w-4" />
              <span>דף הגרסה האחרונה</span>
            </a>
          </div>

          {/* 3 crystal-clear numbered steps */}
          <div className="mt-8 grid gap-3 text-right sm:grid-cols-3">
            {steps.map((s) => (
              <div
                key={s.num}
                className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-sm font-black text-white">
                  {s.num}
                </div>
                <h2 className="mt-2.5 text-sm font-black text-slate-900 dark:text-white">{s.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{s.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-bold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-teal-600" />
              עדכוני חומר ומבחנים מגיעים אוטומטית מהענן!
            </span>
            <Link href="/" className="inline-flex items-center gap-1 font-extrabold text-teal-700 hover:underline dark:text-teal-300">
              <ArrowRight className="h-3.5 w-3.5" />
              <span>חזרה לאתר</span>
            </Link>
          </div>
          </div>
        </div>

        {/* Collapsible Admin-only Source ZIP download */}
        <div className="rounded-2xl border border-slate-200 bg-white/90 shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
          <button
            type="button"
            onClick={() => setAdminOpen((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-xs font-extrabold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>הורדת קוד מקור (למנהל בלבד)</span>
            </span>
            {adminOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {adminOpen && (
            <form onSubmit={handleDownloadZip} className="space-y-3 border-t border-slate-100 p-5 text-right dark:border-slate-800">
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="סיסמת מנהל..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
              {error && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                  {error}
                </div>
              )}
              {loading && progress > 0 && (
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div className="h-full bg-teal-600 transition-all" style={{ width: `${progress}%` }} />
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                <span>{statusText || "הורד קוד מקור (ZIP)"}</span>
              </button>
              {blobUrl && (
                <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <a href={blobUrl} download="biology-hq-pro-v3.7.zip" className="underline">
                    הקובץ מוכן ({sizeMb} MB) — לחץ לשמירה
                  </a>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
