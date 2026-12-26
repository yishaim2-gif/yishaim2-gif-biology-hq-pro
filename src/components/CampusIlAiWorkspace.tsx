"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Download,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  RotateCw,
  Sparkles,
} from "lucide-react";
import type { CurriculumUnit } from "@/lib/curriculum";
import type { NavTab, PlayerStageEntry } from "@/types/app";
import type { BioDesktopCampusState } from "@/types/desktop";
import { captureWebScreenAsJpeg, compressDataUrlToJpeg } from "@/lib/screen-capture";
import { friendlyErrorHe } from "@/lib/friendly-errors";
import TutorModule from "./TutorModule";
import { useUiFeedback } from "./UiFeedback";

const CAMPUS_HOME_URL = "https://campus.gov.il/";

interface CampusIlAiWorkspaceProps {
  aiConfigured: boolean;
  onQuestionSaved: () => Promise<void>;
  player?: string;
  units?: CurriculumUnit[];
  playerStage?: PlayerStageEntry | null;
  onJumpToContent?: (tab: NavTab, unitId?: number, subchapterId?: string) => void;
}

export default function CampusIlAiWorkspace({
  aiConfigured,
  onQuestionSaved,
  player,
  units,
  playerStage,
  onJumpToContent,
}: CampusIlAiWorkspaceProps) {
  const { toast } = useUiFeedback();
  const paneRef = useRef<HTMLDivElement>(null);
  const [hasElectronCampus, setHasElectronCampus] = useState(false);
  const [campusState, setCampusState] = useState<BioDesktopCampusState>({
    visible: false,
    url: CAMPUS_HOME_URL,
    title: "קמפוס IL",
    canGoBack: false,
    canGoForward: false,
    loading: false,
  });
  const [urlInput, setUrlInput] = useState(CAMPUS_HOME_URL);
  const [capturing, setCapturing] = useState(false);
  const [externalScreenImage, setExternalScreenImage] = useState<{ id: string; dataUrl: string } | null>(null);

  useEffect(() => {
    const api = typeof window !== "undefined" ? window.bioDesktop?.campus : undefined;
    if (!api) return;
    setHasElectronCampus(true);
    const unsubscribe = api.onState((st) => {
      setCampusState(st);
      if (st.url) setUrlInput(st.url);
    });
    void api.getState().then((st) => {
      if (st) {
        setCampusState(st);
        if (st.url) setUrlInput(st.url);
      }
    });
    return () => {
      unsubscribe();
      void api.hide().catch(() => undefined);
    };
  }, []);

  const syncBounds = useCallback(() => {
    const api = typeof window !== "undefined" ? window.bioDesktop?.campus : undefined;
    const el = paneRef.current;
    if (!api || !el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 100 || r.height < 100) return null;

    // Never let the native WebContentsView paint over the sticky top header
    const header = document.querySelector("header");
    const minTop = header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0;
    const top = Math.max(minTop, Math.round(r.top));
    const bottom = Math.min(window.innerHeight, Math.round(r.bottom));
    const height = bottom - top;
    if (height < 80) return null;

    return {
      x: Math.max(0, Math.round(r.left)),
      y: top,
      width: Math.round(r.width),
      height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  }, []);

  // Show and keep Electron WebContentsView aligned with the right pane
  useEffect(() => {
    if (!hasElectronCampus) return;
    const api = window.bioDesktop?.campus;
    if (!api) return;

    let rafId = 0;
    let lastKey = "";
    const pushBounds = (forceShow = false) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const hasDialog = Boolean(document.querySelector('[role="dialog"]'));
        if (hasDialog) {
          lastKey = "hidden";
          void api.hide().catch(() => undefined);
          return;
        }
        const bounds = syncBounds();
        if (!bounds) {
          if (lastKey !== "hidden") {
            lastKey = "hidden";
            void api.hide().catch(() => undefined);
          }
          return;
        }
        const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height},${bounds.viewportWidth},${bounds.viewportHeight}`;
        if (!forceShow && key === lastKey) return;
        lastKey = key;
        if (forceShow) {
          void api.show(bounds, CAMPUS_HOME_URL).catch(() => undefined);
        } else {
          void api.setBounds(bounds).catch(() => undefined);
        }
      });
    };

    pushBounds(true);
    const el = paneRef.current;
    const ro =
      el && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => pushBounds(false)) : null;
    if (el && ro) ro.observe(el);

    const onScrollOrResize = () => pushBounds(false);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });

    // Hide native view whenever any modal dialog appears above the page so it never covers overlays
    const mo = new MutationObserver(() => {
      const hasDialog = Boolean(document.querySelector('[role="dialog"]'));
      if (hasDialog && lastKey !== "hidden") {
        lastKey = "hidden";
        void api.hide().catch(() => undefined);
      } else if (!hasDialog && lastKey === "hidden") {
        pushBounds(true);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize);
      void api.hide().catch(() => undefined);
    };
  }, [hasElectronCampus, syncBounds]);

  const handleNavigate = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.bioDesktop?.campus;
    if (!api) return;
    const raw = urlInput.trim();
    const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const res = await api.navigate(target);
    if (!res.ok) toast(res.error || "לא ניתן לפתוח את הכתובת.", "error");
  };

  const handleCaptureElectron = async () => {
    const api = window.bioDesktop?.campus;
    if (!api || capturing) return;
    setCapturing(true);
    try {
      const res = await api.capture();
      if (!res.ok || !res.dataUrl) {
        throw new Error(res.error || "צילום החלון לא הצליח.");
      }
      // Double-ensure JPEG <= 1280px, q=0.78 to prevent 413 on Vercel
      const compressed = await compressDataUrlToJpeg(res.dataUrl, 1280, 0.78);
      setExternalScreenImage({ id: String(Date.now()), dataUrl: compressed });
      toast("צילום השאלה הועבר למורה ה-AI! 🧬", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "לא הצלחנו לצלם את המסך כרגע. נסה שוב."), "error");
    } finally {
      setCapturing(false);
    }
  };

  const handleCaptureWeb = async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const compressed = await captureWebScreenAsJpeg(1280, 0.78);
      setExternalScreenImage({ id: String(Date.now()), dataUrl: compressed });
      toast("צילום המסך הועבר למורה ה-AI! 🧬", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "הצילום בוטל או לא זמין בדפדפן. אפשר גם להדביק עם Ctrl+V."), "info");
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-3" dir="rtl">
      {/* Friendly 2-line guide */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200/80 bg-teal-50/70 px-4 py-2.5 text-xs dark:border-teal-800/60 dark:bg-teal-950/30">
        <div className="flex items-center gap-2 font-bold text-teal-900 dark:text-teal-200">
          <Sparkles className="h-4 w-4 shrink-0 text-teal-600" />
          <span>
            {hasElectronCampus
              ? "איך משתמשים? התחבר לקמפוס IL בצד ימין, פתח שאלה, ולחץ ״שאל את ה-AI על המסך״."
              : "איך משתמשים? פתח את קמפוס IL בלשונית נפרדת, ולחץ כאן ״צלם מסך / בחר חלון״ (או הדבק עם Ctrl+V)."}
          </span>
        </div>
        <button
          type="button"
          disabled={capturing}
          onClick={() => void (hasElectronCampus ? handleCaptureElectron() : handleCaptureWeb())}
          className="btn-brand inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black shadow-xs disabled:opacity-60 cursor-pointer"
        >
          {capturing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          <span>{hasElectronCampus ? "שאל את ה-AI על המסך" : "צלם מסך / בחר חלון"}</span>
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Right Pane: Embedded Electron Campus IL Browser OR Web Fallback */}
        <div className="flex h-[76vh] min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
          {hasElectronCampus ? (
            <>
              <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  disabled={!campusState.canGoBack}
                  onClick={() => void window.bioDesktop?.campus?.goBack()}
                  title="אחורה"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={!campusState.canGoForward}
                  onClick={() => void window.bioDesktop?.campus?.goForward()}
                  title="קדימה"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void window.bioDesktop?.campus?.reload()}
                  title="רענן"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCw className={`h-4 w-4 ${campusState.loading ? "animate-spin text-teal-600" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void window.bioDesktop?.campus?.navigate(CAMPUS_HOME_URL)}
                  title="דף הבית של קמפוס IL"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Home className="h-4 w-4" />
                </button>
                <form onSubmit={(e) => void handleNavigate(e)} className="flex min-w-0 flex-1 items-center gap-1">
                  <input
                    type="text"
                    dir="ltr"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    aria-label="כתובת דפדפן קמפוס IL"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />
                </form>
              </div>
              <div
                ref={paneRef}
                className="relative flex flex-1 items-center justify-center bg-slate-100/70 p-6 text-center text-xs text-slate-500 dark:bg-slate-950"
              >
                <div className="space-y-2">
                  <Globe className="mx-auto h-7 w-7 text-teal-600" />
                  <p className="font-bold">דפדפן קמפוס IL הפנימי נטען כאן…</p>
                  <p className="text-[11px]">ההתחברות שלך נשמרת אוטומטית (בלי צורך להתחבר כל פעם מחדש).</p>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-7 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-700 dark:text-teal-300">
                <Globe className="h-8 w-8" />
              </div>
              <div className="max-w-sm space-y-1.5">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  מורה AI שרואה את המסך של קמפוס IL
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  הדפדפן הרגיל חוסם הטמעה פנימית של קמפוס IL (לכן לא שמים כאן חלון שבור). במקום זאת אפשר לצלם את הלשונית של קמפוס IL בקליק אחד — או להוריד את אפליקציית Windows שפותחת את קמפוס IL ממש כאן בפנים!
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={capturing}
                  onClick={() => void handleCaptureWeb()}
                  className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black cursor-pointer"
                >
                  {capturing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  <span>צלם מסך / בחר חלון</span>
                </button>
                <a
                  href={CAMPUS_HOME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>פתח קמפוס IL בחלון חדש</span>
                </a>
              </div>
              <Link
                href="/download"
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-[11px] font-extrabold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/35 dark:text-indigo-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>לאפליקציית Windows (עם דפדפן קמפוס IL מובנה!)</span>
              </Link>
              <p className="text-[11px] text-slate-400">
                טיפ: אפשר גם לצלם מסך רגיל (<span dir="ltr">Win + Shift + S</span>) ולהדביק כאן עם <span dir="ltr">Ctrl + V</span>.
              </p>
            </div>
          )}
        </div>

        {/* Left Pane: AI Tutor ready to receive compressed screenshot */}
        <div className="min-w-0">
          <TutorModule
            aiConfigured={aiConfigured}
            onQuestionSaved={onQuestionSaved}
            player={player}
            units={units}
            playerStage={playerStage}
            onJumpToContent={onJumpToContent}
            defaultHideSidebar
            incomingImage={externalScreenImage}
            onConsumeIncomingImage={() => setExternalScreenImage(null)}
          />
        </div>
      </div>
    </div>
  );
}
