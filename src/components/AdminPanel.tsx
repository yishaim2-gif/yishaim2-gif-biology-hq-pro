"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  X,
  Lock,
  Eye,
  EyeOff,
  FileQuestion,
  Layers,
  Palette,
  Save,
  Download,
  Plus,
  Trash2,
  Pencil,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Search,
} from "lucide-react";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { QuizQuestion } from "@/types/app";
import {
  AiAndBackupSection,
  BrandingAndFlagsSection,
  CmsData,
  CommunityAndSecuritySection,
  ScheduleAndLinksSection,
} from "./admin/AdminCmsSections";
import { useUiFeedback } from "./UiFeedback";

interface AdminPanelProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

interface AdminFlashcard {
  id: string;
  unitId: number;
  term: string;
  definition: string;
  tip?: string;
  source: string;
}

interface SnapshotItem {
  id: string;
  name: string;
  createdAt: string;
  questionsCount: number;
  flashcardsCount: number;
}

type AdminTab = "branding" | "community" | "schedule" | "questions" | "flashcards" | "ai_backup" | "snapshots";
const TOKEN_STORAGE_KEY = "biohq_admin_token";

export default function AdminPanel({ open, onClose, onChanged }: AdminPanelProps) {
  const { confirm, toast } = useUiFeedback();
  const [token, setToken] = useState<string>("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>("branding");
  const [cms, setCms] = useState<CmsData | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  // Questions state
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [qSearch, setQSearch] = useState("");
  const [qUnitFilter, setQUnitFilter] = useState<number>(0);
  const [editingQ, setEditingQ] = useState<{
    id?: string;
    unitId: number;
    question: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation: string;
    difficulty: "standard" | "bagrut";
    flagged: boolean;
  } | null>(null);

  // Flashcards state
  const [flashcards, setFlashcards] = useState<AdminFlashcard[]>([]);
  const [fcSearch, setFcSearch] = useState("");
  const [fcUnitFilter, setFcUnitFilter] = useState<number>(0);
  const [editingFc, setEditingFc] = useState<{
    id?: string;
    unitId: number;
    term: string;
    definition: string;
    tip: string;
  } | null>(null);

  // Snapshots state
  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);
  const [snapName, setSnapName] = useState("");
  const [exportName, setExportName] = useState("biology-hq-pro-v3.2");

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const res = await fetch(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": token,
          ...(init.headers || {}),
        },
      });
      if (res.status === 401) {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken("");
        setAuthError("פג תוקף ההתחברות. יש להזין קוד מפתח מחדש.");
      }
      return res;
    },
    [token]
  );

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [qRes, fcRes, cmsRes, snRes] = await Promise.all([
        adminFetch("/api/admin/questions"),
        adminFetch("/api/admin/flashcards"),
        adminFetch("/api/admin/cms"),
        adminFetch("/api/admin/snapshots"),
      ]);
      if (qRes.ok) {
        const j = await qRes.json();
        setQuestions(j.questions || []);
      }
      if (fcRes.ok) {
        const j = await fcRes.json();
        setFlashcards(j.flashcards || []);
      }
      if (cmsRes.ok) {
        const j = await cmsRes.json();
        setCms(j);
      }
      if (snRes.ok) {
        const j = await snRes.json();
        setSnapshots(j.snapshots || []);
      }
    } finally {
      setLoading(false);
    }
  }, [adminFetch, token]);

  useEffect(() => {
    if (!open) return;
    setStatusMsg(null);
    setAuthError("");
    try {
      const saved = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (saved) setToken(saved);
    } catch {
      // ignore
    }
  }, [open]);

  useEffect(() => {
    if (open && token) {
      void loadAll();
    }
  }, [open, token, loadAll]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (!res.ok || !json.token) {
        setAuthError(json.error || "קוד שגוי.");
        return;
      }
      sessionStorage.setItem(TOKEN_STORAGE_KEY, json.token);
      setToken(json.token);
      setPassword("");
    } catch {
      setAuthError("שגיאת רשת בהתחברות.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    void fetch("/api/admin/login", { method: "DELETE" }).catch(() => undefined);
    setToken("");
    setEditingQ(null);
    setEditingFc(null);
  };

  const saveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQ) return;
    setStatusMsg(null);
    const method = editingQ.id ? "PUT" : "POST";
    const res = await adminFetch("/api/admin/questions", {
      method,
      body: JSON.stringify(editingQ),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg({ ok: false, text: json.error || "שמירת השאלה נכשלה." });
      return;
    }
    setEditingQ(null);
    setStatusMsg({ ok: true, text: editingQ.id ? "השאלה עודכנה ונשמרה." : "שאלה חדשה נוספה למאגר." });
    await loadAll();
    onChanged();
  };

  const deleteQuestion = async (id: string) => {
    if (!(await confirm({ title: "מחיקת שאלה", message: "למחוק את השאלה לצמיתות?", confirmLabel: "מחק", danger: true }))) return;
    const res = await adminFetch(`/api/admin/questions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setStatusMsg({ ok: true, text: "השאלה נמחקה." });
      toast("השאלה נמחקה", "info");
      await loadAll();
      onChanged();
    }
  };

  const saveFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFc) return;
    setStatusMsg(null);
    const method = editingFc.id ? "PUT" : "POST";
    const res = await adminFetch("/api/admin/flashcards", {
      method,
      body: JSON.stringify(editingFc),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg({ ok: false, text: json.error || "שמירת הכרטיסייה נכשלה." });
      return;
    }
    setEditingFc(null);
    setStatusMsg({ ok: true, text: editingFc.id ? "הכרטיסייה עודכנה." : "כרטיסייה חדשה נוספה." });
    await loadAll();
    onChanged();
  };

  const deleteFlashcard = async (id: string) => {
    if (!(await confirm({ title: "מחיקת כרטיסייה", message: "למחוק את הכרטיסייה?", confirmLabel: "מחק", danger: true }))) return;
    const res = await adminFetch(`/api/admin/flashcards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setStatusMsg({ ok: true, text: "הכרטיסייה נמחקה." });
      toast("הכרטיסייה נמחקה", "info");
      await loadAll();
      onChanged();
    }
  };

  const createSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const res = await adminFetch("/api/admin/snapshots", {
      method: "POST",
      body: JSON.stringify({ name: snapName.trim() || `גרסה ${new Date().toLocaleDateString("he-IL")}` }),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg({ ok: false, text: json.error || "שמירת הגרסה נכשלה." });
      return;
    }
    setSnapName("");
    setStatusMsg({ ok: true, text: `הגרסה "${json.snapshot?.name}" נשמרה בהצלחה.` });
    await loadAll();
  };

  const handleRestoreSnapshot = async (id: string, name: string) => {
    const ok = await confirm({
      title: "שחזור גרסה",
      message: `לשחזר את הגרסה "${name}"? השינויים הנוכחיים יוחלפו.`,
      confirmLabel: "שחזר גרסה",
      danger: true,
    });
    if (!ok) return;
    const res = await adminFetch("/api/admin/snapshots", {
      method: "POST",
      body: JSON.stringify({ action: "restore", id }),
    });
    if (res.ok) {
      setStatusMsg({ ok: true, text: `הגרסה "${name}" שוחזרה בהצלחה.` });
      toast(`שוחזרה גרסה "${name}"`, "success");
      await loadAll();
      onChanged();
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    const ok = await confirm({
      title: "מחיקת נקודת שמירה",
      message: "למחוק את נקודת השמירה לצמיתות?",
      confirmLabel: "מחק",
      danger: true,
    });
    if (!ok) return;
    const res = await adminFetch(`/api/admin/snapshots?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      toast("נקודת השמירה נמחקה", "info");
      await loadAll();
    }
  };

  const filteredQuestions = questions.filter((q) => {
    if (qUnitFilter > 0 && q.unitId !== qUnitFilter) return false;
    if (qSearch.trim() && !q.question.includes(qSearch.trim()) && !q.explanation.includes(qSearch.trim())) {
      return false;
    }
    return true;
  });

  const filteredCards = flashcards.filter((c) => {
    if (fcUnitFilter > 0 && c.unitId !== fcUnitFilter) return false;
    if (fcSearch.trim() && !c.term.includes(fcSearch.trim()) && !c.definition.includes(fcSearch.trim())) {
      return false;
    }
    return true;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0f172a]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 id="admin-modal-title" className="text-lg font-extrabold text-slate-900 dark:text-white">
                פאנל ניהול Super-Admin CMS (v2.0)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                עריכה נגישה של שאלות, כרטיסיות, מיתוג, שמירה כגרסה חדשה והורדת ZIP מעודכן
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {token && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>התנתק</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור חלון מפתח"
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!token ? (
          <form onSubmit={handleLogin} className="mx-auto my-10 w-full max-w-md space-y-4 px-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900/60">
              <label htmlFor="admin-password" className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                קוד כניסה למפתח האתר
              </label>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                הזן את קוד המפתח כדי לערוך תכנים, לשמור גרסאות ולהוריד אתר חדש עם השינויים.
              </p>
              <div className="relative mt-4">
                <input
                  id="admin-password"
                  type={showPw ? "text" : "password"}
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="הזן קוד מפתח..."
                  dir="rtl"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-4 pl-11 text-sm font-sans tracking-normal placeholder:font-sans placeholder:tracking-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "הסתר סיסמה" : "הצג סיסמה"}
                  className="absolute top-1/2 left-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {authError && (
                <div role="alert" className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={authLoading || !password}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-50 cursor-pointer"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>כניסה למצב מפתח</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Tabs */}
            <div role="tablist" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/50">
              {[
                { id: "branding" as const, label: "מיתוג ופיצ׳רים", icon: Palette },
                { id: "community" as const, label: "קהילה, PIN וצ׳אט", icon: Lock },
                { id: "schedule" as const, label: "לו״ז ו-GuyAI", icon: Save },
                { id: "questions" as const, label: `שאלות (${questions.length})`, icon: FileQuestion },
                { id: "flashcards" as const, label: `כרטיסיות (${flashcards.length})`, icon: Layers },
                { id: "ai_backup" as const, label: "AI וגיבוי מלא", icon: Download },
                { id: "snapshots" as const, label: "גרסאות ו-ZIP", icon: RotateCcw },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setStatusMsg(null);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 cursor-pointer ${
                      active
                        ? "bg-teal-600 text-white shadow-sm"
                        : "bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {statusMsg && (
              <div
                role="status"
                className={`mx-5 mt-3 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
                  statusMsg.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                }`}
              >
                {statusMsg.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                <span>{statusMsg.text}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5">
              {loading && (
                <div className="mb-4 space-y-2.5">
                  <div className="h-9 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/80" />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
                    <div className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
              )}

              {/* TAB 1: QUESTIONS */}
              {tab === "questions" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={qSearch}
                        onChange={(e) => setQSearch(e.target.value)}
                        placeholder="חפש שאלה או הסבר..."
                        aria-label="חיפוש שאלות"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-9 pl-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <select
                      aria-label="סינון לפי יחידה"
                      value={qUnitFilter}
                      onChange={(e) => setQUnitFilter(Number(e.target.value))}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value={0}>כל היחידות</option>
                      {CAMPUS_IL_UNITS.map((u) => (
                        <option key={u.id} value={u.id}>
                          יחידה {u.id}: {u.shortTitle}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingQ({
                          unitId: qUnitFilter || 4,
                          question: "",
                          options: ["", "", "", ""],
                          correctIndex: 0,
                          explanation: "",
                          difficulty: "standard",
                          flagged: false,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>הוסף שאלה</span>
                    </button>
                  </div>

                  {editingQ && (
                    <form onSubmit={saveQuestion} className="space-y-3 rounded-2xl border-2 border-teal-500/40 bg-teal-50/40 p-4 dark:bg-teal-950/20">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold">{editingQ.id ? "עריכת שאלה" : "שאלה חדשה"}</h3>
                        <button type="button" onClick={() => setEditingQ(null)} className="text-xs font-bold text-slate-500 hover:underline cursor-pointer">
                          ביטול
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-bold">
                          יחידה
                          <select
                            value={editingQ.unitId}
                            onChange={(e) => setEditingQ({ ...editingQ, unitId: Number(e.target.value) })}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {CAMPUS_IL_UNITS.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.id}. {u.title}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs font-bold">
                          רמת קושי
                          <select
                            value={editingQ.difficulty}
                            onChange={(e) =>
                              setEditingQ({ ...editingQ, difficulty: e.target.value === "bagrut" ? "bagrut" : "standard" })
                            }
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="standard">רגיל – קמפוס IL</option>
                            <option value="bagrut">מוקש בגרות</option>
                          </select>
                        </label>
                      </div>
                      <label className="block text-xs font-bold">
                        נוסח השאלה
                        <textarea
                          rows={2}
                          required
                          value={editingQ.question}
                          onChange={(e) => setEditingQ({ ...editingQ, question: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <div className="space-y-2">
                        <span className="text-xs font-bold">אפשרויות (סמן את התשובה הנכונה)</span>
                        {editingQ.options.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="correctOption"
                              aria-label={`תשובה נכונה ${idx + 1}`}
                              checked={editingQ.correctIndex === idx}
                              onChange={() => setEditingQ({ ...editingQ, correctIndex: idx })}
                              className="h-4 w-4 accent-teal-600"
                            />
                            <input
                              type="text"
                              required
                              value={opt}
                              onChange={(e) => {
                                const next: [string, string, string, string] = [...editingQ.options] as [
                                  string,
                                  string,
                                  string,
                                  string,
                                ];
                                next[idx] = e.target.value;
                                setEditingQ({ ...editingQ, options: next });
                              }}
                              placeholder={`אפשרות ${idx + 1}`}
                              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>
                        ))}
                      </div>
                      <label className="block text-xs font-bold">
                        הסבר (מחוון בגרות)
                        <textarea
                          rows={2}
                          value={editingQ.explanation}
                          onChange={(e) => setEditingQ({ ...editingQ, explanation: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <div className="flex justify-end gap-2">
                        <button type="submit" className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer">
                          שמור שאלה
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2">
                    {filteredQuestions.slice(0, 80).map((q) => (
                      <div
                        key={q.id}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-500">
                            <span className="rounded bg-teal-50 px-2 py-0.5 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                              יחידה {q.unitId}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">{q.source}</span>
                            {q.flagged && <span className="rounded bg-rose-100 px-2 py-0.5 text-rose-700">מסומנת</span>}
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{q.question}</p>
                          <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                            תשובה: {q.options[q.correctIndex]}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label="ערוך שאלה"
                            onClick={() =>
                              setEditingQ({
                                id: q.id,
                                unitId: q.unitId,
                                question: q.question,
                                options: [q.options[0] || "", q.options[1] || "", q.options[2] || "", q.options[3] || ""],
                                correctIndex: q.correctIndex,
                                explanation: q.explanation,
                                difficulty: q.difficulty,
                                flagged: q.flagged,
                              })
                            }
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="מחק שאלה"
                            onClick={() => deleteQuestion(q.id)}
                            className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {filteredQuestions.length > 80 && (
                      <p className="text-center text-xs text-slate-500">מוצגות 80 שאלות ראשונות. השתמש בחיפוש או בסינון יחידה.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: FLASHCARDS */}
              {tab === "flashcards" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={fcSearch}
                        onChange={(e) => setFcSearch(e.target.value)}
                        placeholder="חפש מושג או הגדרה..."
                        aria-label="חיפוש כרטיסיות"
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-9 pl-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <select
                      aria-label="סינון כרטיסיות לפי יחידה"
                      value={fcUnitFilter}
                      onChange={(e) => setFcUnitFilter(Number(e.target.value))}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value={0}>כל היחידות</option>
                      {CAMPUS_IL_UNITS.map((u) => (
                        <option key={u.id} value={u.id}>
                          יחידה {u.id}: {u.shortTitle}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setEditingFc({ unitId: fcUnitFilter || 1, term: "", definition: "", tip: "" })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span>הוסף כרטיסייה</span>
                    </button>
                  </div>

                  {editingFc && (
                    <form onSubmit={saveFlashcard} className="space-y-3 rounded-2xl border-2 border-teal-500/40 bg-teal-50/40 p-4 dark:bg-teal-950/20">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold">{editingFc.id ? "עריכת כרטיסייה" : "כרטיסייה חדשה"}</h3>
                        <button type="button" onClick={() => setEditingFc(null)} className="text-xs font-bold text-slate-500 hover:underline cursor-pointer">
                          ביטול
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs font-bold">
                          יחידה
                          <select
                            value={editingFc.unitId}
                            onChange={(e) => setEditingFc({ ...editingFc, unitId: Number(e.target.value) })}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {CAMPUS_IL_UNITS.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.id}. {u.title}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs font-bold">
                          מושג
                          <input
                            type="text"
                            required
                            value={editingFc.term}
                            onChange={(e) => setEditingFc({ ...editingFc, term: e.target.value })}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                          />
                        </label>
                      </div>
                      <label className="block text-xs font-bold">
                        הגדרה
                        <textarea
                          rows={2}
                          required
                          value={editingFc.definition}
                          onChange={(e) => setEditingFc({ ...editingFc, definition: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <label className="block text-xs font-bold">
                        טיפ לבגרות (אופציונלי)
                        <input
                          type="text"
                          value={editingFc.tip}
                          onChange={(e) => setEditingFc({ ...editingFc, tip: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                      <div className="flex justify-end">
                        <button type="submit" className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer">
                          שמור כרטיסייה
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {filteredCards.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="rounded bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                            יחידה {c.unitId}
                          </span>
                          <p className="mt-1 text-sm font-extrabold">{c.term}</p>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{c.definition}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label="ערוך כרטיסייה"
                            onClick={() =>
                              setEditingFc({ id: c.id, unitId: c.unitId, term: c.term, definition: c.definition, tip: c.tip || "" })
                            }
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="מחק כרטיסייה"
                            onClick={() => deleteFlashcard(c.id)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* MODULAR SUPER-ADMIN CMS TABS */}
              {tab === "branding" && cms && (
                <BrandingAndFlagsSection
                  cms={cms}
                  setCms={setCms}
                  adminFetch={adminFetch}
                  notify={(ok, text) => setStatusMsg({ ok, text })}
                  onChanged={onChanged}
                  reload={loadAll}
                />
              )}
              {tab === "community" && cms && (
                <CommunityAndSecuritySection
                  cms={cms}
                  setCms={setCms}
                  adminFetch={adminFetch}
                  notify={(ok, text) => setStatusMsg({ ok, text })}
                  onChanged={onChanged}
                  reload={loadAll}
                />
              )}
              {tab === "schedule" && cms && (
                <ScheduleAndLinksSection
                  cms={cms}
                  setCms={setCms}
                  adminFetch={adminFetch}
                  notify={(ok, text) => setStatusMsg({ ok, text })}
                  onChanged={onChanged}
                  reload={loadAll}
                />
              )}
              {tab === "ai_backup" && cms && (
                <AiAndBackupSection
                  cms={cms}
                  setCms={setCms}
                  adminFetch={adminFetch}
                  notify={(ok, text) => setStatusMsg({ ok, text })}
                  onChanged={onChanged}
                  reload={loadAll}
                />
              )}

              {/* TAB 4: SNAPSHOTS & EXPORT AS NEW SITE */}
              {tab === "snapshots" && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5 dark:border-teal-900 dark:bg-teal-950/30">
                    <h3 className="text-sm font-extrabold text-teal-900 dark:text-teal-200">
                      הורדת האתר כקובץ ZIP חדש (כולל כל העריכות!)
                    </h3>
                    <p className="mt-1 text-xs text-teal-800/80 dark:text-teal-300/80">
                      כל העריכות שביצעת נשמרות ב-<code>data/db.json</code> ונארזות בזמן אמת לתוך ה-ZIP, ללא קובץ .env.local וללא מפתחות סודיים.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        aria-label="שם קובץ ה-ZIP והתיקייה"
                        value={exportName}
                        onChange={(e) => setExportName(e.target.value)}
                        placeholder="biology-hq-pro-v2.0"
                        className="w-64 rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs font-mono dark:border-teal-800 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const nameParam = exportName.trim()
                            ? `name=${encodeURIComponent(exportName.trim())}&`
                            : "name=biology-hq-pro-v3.2&";
                          const url = `/api/download-project?${nameParam}token=${encodeURIComponent(token)}`;
                          try {
                            setStatusMsg({ ok: true, text: "אורז קובץ ZIP נקי (ללא מפתחות סודיים)..." });
                            const res = await adminFetch(url);
                            if (!res.ok) {
                              const j = await res.json().catch(() => ({}));
                              throw new Error(j.error || "שגיאה בהורדת חבילת הפרויקט.");
                            }
                            const blob = await res.blob();
                            const blobUrl = URL.createObjectURL(blob);
                            const fname = (exportName.trim() || "biology-hq-pro-v3.2").replace(/\.zip$/i, "") + ".zip";
                            const a = document.createElement("a");
                            a.href = blobUrl;
                            a.download = fname;
                            a.style.display = "none";
                            document.body.appendChild(a);
                            a.click();
                            setTimeout(() => {
                              a.remove();
                              URL.revokeObjectURL(blobUrl);
                            }, 120_000);
                            setStatusMsg({ ok: true, text: `הקובץ ${fname} (${(blob.size / 1024 / 1024).toFixed(2)} MB) ירד בהצלחה!` });
                          } catch (err) {
                            setStatusMsg({
                              ok: false,
                              text: err instanceof Error ? err.message : "שגיאה בהורדת ה-ZIP.",
                            });
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-teal-700 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                        <span>הורד את האתר עם כל העריכות (ZIP)</span>
                      </button>
                    </div>
                  </div>

                  <form onSubmit={createSnapshot} className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                    <input
                      type="text"
                      value={snapName}
                      onChange={(e) => setSnapName(e.target.value)}
                      placeholder="שם לגרסה החדשה (למשל: גרסה לפני מתכונת)"
                      aria-label="שם לגרסה החדשה"
                      className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-teal-700 cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      <span>שמור כגרסה / אתר חדש</span>
                    </button>
                  </form>

                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-500">גרסאות שמורות ({snapshots.length})</h4>
                    {snapshots.length === 0 ? (
                      <p className="text-xs text-slate-500">עדיין לא נשמרו גרסאות. שמור נקודת שחזור לפני שינויים גדולים.</p>
                    ) : (
                      snapshots.map((s) => (
                        <div
                          key={s.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60"
                        >
                          <div>
                            <p className="text-sm font-bold">{s.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {new Date(s.createdAt).toLocaleString("he-IL")} • {s.questionsCount} שאלות • {s.flashcardsCount} כרטיסיות
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRestoreSnapshot(s.id, s.name)}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>שחזר</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSnapshot(s.id)}
                              aria-label="מחק גרסה"
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
