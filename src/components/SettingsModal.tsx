"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  KeyRound,
  Wifi,
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cpu,
  LogIn,
  LogOut,
  HelpCircle,
  ExternalLink,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import {
  AiEngine,
  GEMINI_MODELS,
  getAiEngine,
  getAiModel,
  getPersonalApiKey,
  GROQ_MODELS,
  isPuterSignedIn,
  maskPersonalKey,
  PUTER_MODELS,
  puterAsk,
  puterSignIn,
  puterSignOut,
  setAiEngine,
  setAiModel,
  setPersonalApiKey,
} from "@/lib/ai-client";

import HeaderPrefsToggles from "./HeaderPrefsToggles";
import PrivacyPrefsSection from "./PrivacyPrefsSection";
import { AiRouterStatsSection, OfflineSettingsSection } from "./OfflineAndRouterStats";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSettingsChanged: () => Promise<void>;
  onOpenAdmin?: () => void;
  player?: string;
}

export default function SettingsModal({ open, onClose, onSettingsChanged, onOpenAdmin, player }: SettingsModalProps) {
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [groqKeyInput, setGroqKeyInput] = useState("");
  const [serverMaskedKey, setServerMaskedKey] = useState("");
  const [serverMaskedGroqKey, setServerMaskedGroqKey] = useState("");
  const [personalMaskedKey, setPersonalMaskedKey] = useState("");
  const [personalMaskedGroqKey, setPersonalMaskedGroqKey] = useState("");
  const [hasAdminToken, setHasAdminToken] = useState(false);
  const [saveAsShared, setSaveAsShared] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [engine, setEngine] = useState<AiEngine>("puter");
  const [model, setModel] = useState<string>(PUTER_MODELS[0].id);
  const [customModel, setCustomModel] = useState("");
  const [puterSigned, setPuterSigned] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; diagnostic: string } | null>(null);
  const [importStatus, setImportStatus] = useState<string>("");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTestResult(null);
    setImportStatus("");
    const currentEng = getAiEngine();
    setEngine(currentEng);
    setModel(getAiModel(currentEng));
    setPersonalMaskedKey(maskPersonalKey(getPersonalApiKey("gemini")));
    setPersonalMaskedGroqKey(maskPersonalKey(getPersonalApiKey("groq")));
    try {
      setHasAdminToken(Boolean(sessionStorage.getItem("biohq_admin_token")));
    } catch {
      setHasAdminToken(false);
    }
    setSaveAsShared(false);
    void isPuterSignedIn().then(setPuterSigned);

    void fetch("/api/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setServerMaskedKey(j.maskedKey || "");
        setServerMaskedGroqKey(j.maskedGroqKey || "");
      })
      .catch(() => undefined);
  }, [open]);

  // Close modal on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const modelChoices = engine === "puter" ? PUTER_MODELS : engine === "groq" ? GROQ_MODELS : GEMINI_MODELS;

  const changeEngine = (next: AiEngine) => {
    setEngine(next);
    setAiEngine(next);
    setTestResult(null);
    const engineModel = getAiModel(next);
    setModel(engineModel);
    setCustomModel("");
    setAiModel(engineModel, next);
  };

  const changeModel = (next: string) => {
    setModel(next);
    setAiModel(next, engine);
  };

  const handleClearPersonalKey = async (target: "gemini" | "groq") => {
    setPersonalApiKey(target, "");
    if (target === "gemini") setPersonalMaskedKey("");
    else setPersonalMaskedGroqKey("");
    await onSettingsChanged();
    setTestResult({ ok: true, diagnostic: "המפתח האישי נמחק מהמכשיר הזה." });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestResult(null);
    try {
      const gKey = geminiKeyInput.trim();
      const qKey = groqKeyInput.trim();

      setAiEngine(engine);
      setAiModel(model, engine);

      if (saveAsShared && hasAdminToken && (gKey || qKey)) {
        const token = sessionStorage.getItem("biohq_admin_token") || "";
        const payload: Record<string, unknown> = {};
        if (gKey) payload.geminiApiKey = gKey;
        if (qKey) payload.groqApiKey = qKey;

        const res = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-token": token },
          body: JSON.stringify(payload),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "שמירת המפתח המשותף נכשלה (ודא שהנך מחובר כמנהל).");
        const refreshed = await fetch("/api/settings", { cache: "no-store" }).then((r) => r.json());
        setServerMaskedKey(refreshed.maskedKey || "");
        setServerMaskedGroqKey(refreshed.maskedGroqKey || "");
        setGeminiKeyInput("");
        setGroqKeyInput("");
        await onSettingsChanged();
        setTestResult({ ok: true, diagnostic: "הגדרות ה-AI והמפתח המשותף לכל המגמה נשמרו בהצלחה!" });
      } else {
        if (gKey) {
          setPersonalApiKey("gemini", gKey);
          setPersonalMaskedKey(maskPersonalKey(gKey));
        }
        if (qKey) {
          setPersonalApiKey("groq", qKey);
          setPersonalMaskedGroqKey(maskPersonalKey(qKey));
        }
        setGeminiKeyInput("");
        setGroqKeyInput("");
        await onSettingsChanged();
        setTestResult({
          ok: true,
          diagnostic:
            gKey || qKey
              ? "המפתח האישי נשמר בצורה מאובטחת במכשיר שלך (מקומית בדפדפן)!"
              : "בחירת המנוע והמודל נשמרה בהצלחה!",
        });
      }
    } catch (err) {
      setTestResult({ ok: false, diagnostic: err instanceof Error ? err.message : "שגיאה בשמירה." });
    } finally {
      setSaving(false);
    }
  };

  const handleTestAi = async () => {
    setTesting(true);
    setTestResult(null);
    if (engine === "puter") {
      try {
        const started = Date.now();
        const r = await puterAsk(
          "אתה בודק חיבור. ענה בעברית במשפט אחד קצר.",
          "מהו האברון שבו מתרחשת הנשימה התאית האווירנית?"
        );
        setPuterSigned(true);
        await onSettingsChanged();
        setTestResult({
          ok: true,
          diagnostic: `✅ מנוע ה-AI החינמי עובד! מודל: ${r.model} (${((Date.now() - started) / 1000).toFixed(1)} שנ׳). תשובה: ${r.text.slice(0, 140)}`,
        });
      } catch (err) {
        setTestResult({ ok: false, diagnostic: err instanceof Error ? err.message : "בדיקת החיבור נכשלה." });
      } finally {
        setTesting(false);
      }
      return;
    }

    try {
      const effectiveGemini = geminiKeyInput.trim() || getPersonalApiKey("gemini") || undefined;
      const effectiveGroq = groqKeyInput.trim() || getPersonalApiKey("groq") || undefined;
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engine,
          apiKeyOverride: effectiveGemini,
          groqKeyOverride: effectiveGroq,
          modelOverride: model,
        }),
      });
      const json = await res.json();
      setTestResult({ ok: Boolean(json.ok), diagnostic: json.diagnostic || "לא התקבלה תשובה מהשרת." });
    } catch {
      setTestResult({ ok: false, diagnostic: "שגיאת רשת בבדיקת החיבור." });
    } finally {
      setTesting(false);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportStatus("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const questionsArray = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
          ? parsed.questions
          : [];
      if (questionsArray.length === 0) throw new Error("הקובץ אינו מכיל רשימת שאלות תקינה.");

      const res = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importQuestions: questionsArray }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "הייבוא נכשל.");
      setImportStatus(`ייבוא הושלם! נוספו ${json.added} שאלות חדשות למאגר.`);
      await onSettingsChanged();
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : "קובץ JSON לא תקין.");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-overlay-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6 dark:border-slate-800 dark:bg-[#111c2e]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3.5 dark:border-slate-800">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">הגדרות כלליות ו-AI</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור הגדרות"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSaveSettings} className="mt-5 space-y-5">
          {/* Engine Selection */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                <Cpu className="h-4 w-4 text-brand" />
                <span>בחירת מנוע AI</span>
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                {engine === "puter"
                  ? puterSigned
                    ? "חינמי (מחובר)"
                    : "חינמי (ללא מפתח)"
                  : engine === "groq"
                    ? "Groq API"
                    : "Google Gemini"}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { id: "puter" as const, title: "AI חינמי (מומלץ)", desc: "בלי מפתח API. התחברות קצרה פעם אחת." },
                { id: "groq" as const, title: "Groq (מהיר וחינמי)", desc: "Llama 3.3 70B + Vision – מהיר במיוחד." },
                { id: "gemini" as const, title: "Google Gemini", desc: "gemini-3.5-flash-lite / 3.8-flash עם מפתח אישי." },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`cursor-pointer rounded-xl border p-3 text-xs transition ${
                    engine === opt.id
                      ? "border-brand bg-brand-soft"
                      : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                  }`}
                >
                  <input
                    type="radio"
                    name="ai-engine"
                    checked={engine === opt.id}
                    onChange={() => changeEngine(opt.id)}
                    className="ml-1.5 accent-teal-600"
                  />
                  <span className="font-extrabold">{opt.title}</span>
                  <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</span>
                </label>
              ))}
            </div>

            {/* Puter Helper Card */}
            {engine === "puter" && (
              <div className="rounded-xl border border-brand bg-white p-3 text-xs dark:bg-slate-950">
                <p className="font-bold text-brand">איך מפעילים AI חינמי בלי מפתח?</p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  בשימוש הראשון ייפתח חלון קופץ של Puter — פשוט לוחצים על <strong>Continue / Sign in</strong> (חינם לגמרי) ומאז כל ה-AI באתר עובד אוטומטית בלי מפתחות!
                </p>
                <div className="mt-2.5 flex gap-2">
                  {!puterSigned ? (
                    <button
                      type="button"
                      onClick={() =>
                        void puterSignIn()
                          .then(async (ok) => {
                            setPuterSigned(ok);
                            if (ok) await onSettingsChanged();
                          })
                          .catch(() => undefined)
                      }
                      className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" /> הפעל AI חינמי בקליק (ללא מפתח)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void puterSignOut().then(async () => {
                          setPuterSigned(false);
                          await onSettingsChanged();
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> התנתק מחשבון Puter
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Model Selector (isolated per engine) */}
            <div className="space-y-1.5">
              <label htmlFor="ai-model-select" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                מודל פעיל עבור {engine === "puter" ? "AI חינמי (Puter)" : engine === "groq" ? "Groq" : "Google Gemini"}
              </label>
              <select
                id="ai-model-select"
                value={modelChoices.some((m) => m.id === model) ? model : "__custom"}
                onChange={(e) => {
                  if (e.target.value === "__custom") {
                    setCustomModel(model);
                  } else {
                    changeModel(e.target.value);
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {modelChoices.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
                {engine !== "puter" && <option value="__custom">מודל מותאם אישית…</option>}
              </select>
              {engine !== "puter" && !modelChoices.some((m) => m.id === model) && (
                <input
                  type="text"
                  dir="ltr"
                  value={customModel || model}
                  onChange={(e) => {
                    setCustomModel(e.target.value);
                    changeModel(e.target.value);
                  }}
                  placeholder={engine === "gemini" ? "למשל: gemini-3.8-flash" : "למשל: llama-3.3-70b-versatile"}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              )}
            </div>

            {/* Groq Key Input (personal localStorage by default; shared only for Admin) */}
            {engine === "groq" && (
              <div className="space-y-1.5">
                <label className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-brand" /> מפתח Groq API אישי (נשמר אצלך במכשיר)
                  </span>
                  <div className="flex items-center gap-2">
                    {personalMaskedGroqKey && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-300" dir="ltr">
                        אישי: {personalMaskedGroqKey}
                        <button
                          type="button"
                          onClick={() => void handleClearPersonalKey("groq")}
                          title="מחק מפתח אישי"
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    {serverMaskedGroqKey && (
                      <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                        מגמה: {serverMaskedGroqKey}
                      </span>
                    )}
                  </div>
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={groqKeyInput}
                  onChange={(e) => setGroqKeyInput(e.target.value)}
                  placeholder="gsk_..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            )}

            {/* Gemini Key Input (personal localStorage by default; shared only for Admin) */}
            {engine === "gemini" && (
              <div className="space-y-1.5">
                <label className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-brand" /> מפתח Google Gemini API אישי (נשמר אצלך במכשיר)
                  </span>
                  <div className="flex items-center gap-2">
                    {personalMaskedKey && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-300" dir="ltr">
                        אישי: {personalMaskedKey}
                        <button
                          type="button"
                          onClick={() => void handleClearPersonalKey("gemini")}
                          title="מחק מפתח אישי"
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    {serverMaskedKey && (
                      <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                        מגמה: {serverMaskedKey}
                      </span>
                    )}
                  </div>
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="AIza... או AQ...."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            )}

            {/* Optional admin shared key toggle */}
            {engine !== "puter" && hasAdminToken && (
              <label className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsShared}
                  onChange={(e) => setSaveAsShared(e.target.checked)}
                  className="accent-indigo-600"
                />
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>שמור מפתח זה כמפתח משותף בשרת לכל המגמה (מנהל מחובר)</span>
              </label>
            )}

            {/* Step-by-Step Hebrew API Guide */}
            <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-950">
              <summary className="flex cursor-pointer items-center gap-1.5 font-bold text-brand">
                <HelpCircle className="h-4 w-4" />
                <span>מדריך מהיר בעברית: איך מוציאים מפתח חינמי מ-Groq או Google AI Studio?</span>
              </summary>
              <div className="mt-3 space-y-3 text-slate-700 dark:text-slate-300">
                <div>
                  <p className="font-extrabold">אפשרות א׳ – Groq (מהיר מאוד וחינמי):</p>
                  <ol className="mt-1 list-inside list-decimal space-y-1">
                    <li>
                      היכנסו ל-{" "}
                      <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-bold text-brand underline">
                        console.groq.com/keys <ExternalLink className="h-3 w-3" />
                      </a>{" "}
                      והתחברו עם חשבון Google.
                    </li>
                    <li>לחצו על <strong>Create API Key</strong>, תנו שם (למשל Biology) והעתיקו את המפתח שמתחיל ב-<code>gsk_</code>.</li>
                    <li>הדביקו כאן למעלה תחת מנוע <strong>Groq</strong> ולחצו <strong>שמור הגדרות</strong> ← <strong>בדוק חיבור</strong>.</li>
                  </ol>
                </div>
                <div>
                  <p className="font-extrabold">אפשרות ב׳ – Google AI Studio (Gemini):</p>
                  <ol className="mt-1 list-inside list-decimal space-y-1">
                    <li>
                      היכנסו ל-{" "}
                      <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-bold text-brand underline">
                        aistudio.google.com/apikey <ExternalLink className="h-3 w-3" />
                      </a>{" "}
                      ולחצו <strong>Create API key</strong>.
                    </li>
                    <li>העתיקו את המפתח שמתחיל ב-<code>AIza</code>, הדביקו תחת <strong>Google Gemini</strong> ולחצו <strong>בדוק חיבור</strong>.</li>
                  </ol>
                </div>
              </div>
            </details>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={testing}
                onClick={handleTestAi}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand bg-white px-4 py-2 text-xs font-bold text-brand hover:bg-brand-soft disabled:opacity-60 dark:bg-slate-800 cursor-pointer"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
                <span>בדוק חיבור</span>
              </button>
            </div>

            {testResult && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                  testResult.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                }`}
              >
                {testResult.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
                <span className="break-words">{testResult.diagnostic}</span>
              </div>
            )}
          </div>

          {player && <HeaderPrefsToggles player={player} open={open} />}

          {/* One-Click Update & Repair (for non-technical users) */}
          <div className="space-y-2.5 rounded-2xl border border-teal-200/80 bg-teal-50/50 p-4 dark:border-teal-800/60 dark:bg-teal-950/25">
            <h3 className="text-sm font-black text-teal-900 dark:text-teal-200">עדכון האפליקציה ותיקון מהיר</h3>
            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              לחיצה על ״בדוק ועדכן גרסה״ מרעננת את האפליקציה לגרסה האחרונה (ומורידה עדכון חלונות אוטומטי כשיש). <strong>ההתקדמות, השיחות והקוד האישי שלך נשמרים שלמים.</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const { checkAndRunAppUpdate, refreshWebAppSafely } = await import("@/lib/app-updater");
                  const res = await checkAndRunAppUpdate();
                  setTestResult({ ok: res.ok, diagnostic: res.messageHe });
                  if (res.mode === "web-reload") {
                    setTimeout(() => void refreshWebAppSafely(false), 600);
                  } else if (res.mode === "electron-fallback" && res.fallbackUrl) {
                    if (window.bioDesktop?.openExternalUpdate) {
                      void window.bioDesktop.openExternalUpdate(res.fallbackUrl);
                    } else {
                      window.open(res.fallbackUrl, "_blank", "noopener,noreferrer");
                    }
                  }
                }}
                className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>בדוק ועדכן גרסה</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { refreshWebAppSafely } = await import("@/lib/app-updater");
                  setTestResult({ ok: true, diagnostic: "מנקה קבצים זמניים ישנים ומרענן את האפליקציה (בלי למחוק התקדמות)..." });
                  setTimeout(() => void refreshWebAppSafely(true), 600);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 cursor-pointer"
              >
                <span>משהו נתקע? לחץ כאן לתיקון</span>
              </button>
            </div>
          </div>

          {/* Manual Language Preference Override (#19) */}
          {player && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">שפת ממשק / Language</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    דוד לאלו מוגדר אוטומטית לאנגלית (LTR). אפשר לשנות ידנית בכל רגע:
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const { setSavedLocaleOverride } = await import("@/lib/i18n");
                      setSavedLocaleOverride(player, "he");
                      setTestResult({ ok: true, diagnostic: "השפה הוחלפה לעברית (RTL)." });
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    עברית
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const { setSavedLocaleOverride } = await import("@/lib/i18n");
                      setSavedLocaleOverride(player, "en");
                      setTestResult({ ok: true, diagnostic: "Language switched to English (LTR)." });
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    English
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Rimon Network Compatibility Diagnostic Card (#22) */}
          <div className="space-y-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-indigo-950 dark:text-indigo-200">
                  בדיקת תאימות סינון אינטרנט רימון
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  בודק אם חיבורי הענן, השרת וה-AI פתוחים וזמינים ברשת שלך.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const checks: Array<{ name: string; url: string }> = [
                    { name: "שרת האפליקציה", url: "/api/settings" },
                    { name: "אחסון חיצוני (Supabase)", url: "/api/health/supabase" },
                    { name: "סטטיסטיקת AI", url: "/api/ai/stats" },
                  ];
                  const results: string[] = [];
                  let allOk = true;
                  for (const c of checks) {
                    try {
                      const r = await fetch(c.url, { cache: "no-store" });
                      if (r.ok) results.push(`✅ ${c.name}`);
                      else {
                        allOk = false;
                        results.push(`⚠️ ${c.name} (${r.status})`);
                      }
                    } catch {
                      allOk = false;
                      results.push(`❌ ${c.name} (נחסם / אין רשת)`);
                    }
                  }
                  setTestResult({
                    ok: allOk,
                    diagnostic: `${results.join("  •  ")}${allOk ? "" : " — אם רכיב נחסם, ודא שהכתובת פתוחה בהגדרות רימון."}`,
                  });
                }}
                className="rounded-xl border border-indigo-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-indigo-900 hover:bg-indigo-100/60 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-200 cursor-pointer"
              >
                בדוק רשת ורימון
              </button>
            </div>
          </div>

          <OfflineSettingsSection />

          {/* Progressive Disclosure: Advanced Settings (Privacy, Encryption, Backups, Technical) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/40">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-xs font-extrabold text-slate-700 hover:text-brand dark:text-slate-200 cursor-pointer"
            >
              <span>הגדרות מתקדמות (פרטיות, מד ספקי AI, גיבוי ואבטחה)</span>
              <span className="text-[11px] font-bold text-slate-400">{showAdvanced ? "הסתר ▲" : "הצג ▼"}</span>
            </button>
            {showAdvanced && (
              <div className="space-y-4 border-t border-slate-200 p-4 dark:border-slate-800">
                <AiRouterStatsSection open={showAdvanced} />
                {player && <PrivacyPrefsSection player={player} open={open} />}

                {/* Backup & Restore Questions */}
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">גיבוי ושחזור מאגר השאלות</h3>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        window.location.href = "/api/questions/export";
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-800 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> שמור קובץ גיבוי
                    </button>
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer">
                      {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      <span>טען קובץ גיבוי</span>
                      <input type="file" accept=".json,application/json" onChange={handleImportJson} className="hidden" />
                    </label>
                  </div>
                  {importStatus && <p className="text-xs font-semibold text-brand">{importStatus}</p>}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            {onOpenAdmin ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/35 dark:text-indigo-200 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>כניסת מנהל (Ctrl+M)</span>
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                סגור
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>שמור הגדרות</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
