"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Lock, Loader2, ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";

export default function DownloadProjectPage() {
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

  const handleDownload = async (e: React.FormEvent) => {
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
          setError("יש להזין את סיסמת מנהל המגמה כדי להוריד את חבילת הפרויקט.");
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

      const base = `/api/download-project?name=biology-hq-pro-v3.2&token=${encodeURIComponent(token)}`;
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
        throw new Error(j.error || `שגיאת שרת (${metaRes.status}).`);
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
      a.download = meta.filename || "biology-hq-pro-v3.2.zip";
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

  return (
    <main
      dir="rtl"
      className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-[#111b2e]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-2xl text-white shadow-md">
          📦
        </div>
        <h1 className="mt-4 text-2xl font-black">הורדת מפקדת הביולוגיה PRO v3.2</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          חבילת ZIP מלאה ונקייה (9.28 MB, ללא מפתחות סודיים, כולל <code>start.bat</code>, 9 הבגרויות, 4 הקורסים ו-<code>desktop/</code>).
        </p>

        {inIframe && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-right text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              שים לב: אתה צופה בדף בתוך חלונית התצוגה המקדימה (iframe) שלפעמים חוסמת שמירת קבצים. כדי שההורדה תרד למחשב, לחץ קודם על סמל <strong>פתיחה בטאב חדש (↗)</strong> בפינה העליונה של החלונית!
            </span>
          </div>
        )}

        <form onSubmit={handleDownload} className="mt-5 space-y-3 text-right">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Lock className="h-3.5 w-3.5 text-teal-600" />
            <span>סיסמת מנהל (אם כבר התחברת במנהל האתר, אפשר ללחוץ מיד על הורדה)</span>
          </label>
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
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 px-6 py-4 text-base font-black text-white shadow-lg transition hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
            <span>{statusText || "הורד עכשיו: biology-hq-pro-v3.2.zip"}</span>
          </button>

          {blobUrl && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs dark:border-emerald-800 dark:bg-emerald-950/40">
              <div className="flex items-center justify-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>הקובץ המלא מוכן ({sizeMb} MB)!</span>
              </div>
              <a
                href={blobUrl}
                download="biology-hq-pro-v3.2.zip"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 font-extrabold text-white shadow-sm hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                <span>שמור biology-hq-pro-v3.2.zip למחשב</span>
              </a>
            </div>
          )}
        </form>

        <div className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          להפעלה ב-Windows: חלץ את התיקייה ולחץ לחיצה כפולה על <code>start.bat</code>.
        </div>

        <Link
          href="/"
          className="mt-5 inline-flex items-center gap-1 text-xs font-extrabold text-teal-700 hover:underline dark:text-teal-300"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>חזרה לאתר המלא (מפקדת הביולוגיה PRO v3.2)</span>
        </Link>
      </div>
    </main>
  );
}
