"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookmarkPlus,
  Camera,
  Crop,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Globe,
  Home,
  Lightbulb,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  MonitorPlay,
  MonitorStop,
  NotebookPen,
  PictureInPicture2,
  RotateCw,
  Save,
  ShieldAlert,
  Sparkles,
  Target,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { CurriculumUnit } from "@/lib/curriculum";
import type { NavTab, PlayerStageEntry } from "@/types/app";
import type { BioDesktopCampusState, BioDesktopPageReadResult } from "@/types/desktop";
import { captureWebScreenAsJpeg, compressDataUrlToJpeg } from "@/lib/screen-capture";
import { friendlyErrorHe } from "@/lib/friendly-errors";
import TutorModule, { type IncomingTutorPrompt, type LiveBrowserSnapshot } from "./TutorModule";
import { useUiFeedback } from "./UiFeedback";

const CAMPUS_HOME_URL = "https://campus.gov.il/";
const CAMPUS_DASHBOARD_URL = "https://app.campus.gov.il/dashboard";
const CAMPUS_CELL_COURSE_URL = "https://campus.gov.il/course/course-v1-moe-edu_matric_cellbiology101_he/";

interface SavedBookmark {
  id: string;
  title: string;
  url: string;
}

interface DocumentPiPWindow extends Window {
  documentPictureInPicture?: {
    requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
    window?: Window | null;
  };
}

interface CampusIlAiWorkspaceProps {
  aiConfigured: boolean;
  onQuestionSaved: () => Promise<void>;
  player?: string;
  units?: CurriculumUnit[];
  playerStage?: PlayerStageEntry | null;
  onJumpToContent?: (tab: NavTab, unitId?: number, subchapterId?: string) => void;
  onStageSync?: (stageText: string) => Promise<void>;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  suspended?: boolean;
}

function detectSubchapterFromText(text: string): string | null {
  if (!text) return null;
  const m = text.match(/\b(1[0-2]|[1-9])\.[1-8]\b/);
  return m ? m[0] : null;
}

function detectUnitLabel(text: string, subId: string | null, units?: CurriculumUnit[]): string {
  if (subId) {
    const unitNum = Number(subId.split(".")[0]);
    const u = units?.find((x) => x.id === unitNum);
    if (u) {
      const sc = u.subchapters.find((s) => s.id === subId);
      return sc ? `יח' ${u.id} • ${sc.title.slice(0, 26)}` : `יח' ${u.id} • ${u.shortTitle.slice(0, 22)}`;
    }
    return `שלב ${subId}`;
  }
  const clean = text.replace(/\s*\|\s*Campus IL.*$/i, "").trim();
  return clean ? clean.slice(0, 38) : "קמפוס IL";
}

export default function CampusIlAiWorkspace({
  aiConfigured,
  onQuestionSaved,
  player = "דוד מזרחי",
  units,
  playerStage,
  onJumpToContent,
  onStageSync,
  onFullscreenChange,
  suspended = false,
}: CampusIlAiWorkspaceProps) {
  const { toast } = useUiFeedback();
  const paneRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const cropImgRef = useRef<HTMLImageElement>(null);

  const [hasElectronCampus, setHasElectronCampus] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [floatingAiOpen, setFloatingAiOpen] = useState(false); // in fullscreen: false = 100% browser + pill
  const [splitAiOpen, setSplitAiOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [lessonNotes, setLessonNotes] = useState("");
  const [savingNotesToLib, setSavingNotesToLib] = useState(false);
  const [syncingStage, setSyncingStage] = useState(false);
  const [hybridVisionForce, setHybridVisionForce] = useState(false);

  // Region Crop overlay state ("גזור רק את הגרף")
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropStart, setCropStart] = useState<{ x: number; y: number } | null>(null);
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // Web Document Picture-in-Picture state
  const [pipWin, setPipWin] = useState<Window | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);

  const [campusState, setCampusState] = useState<BioDesktopCampusState>({
    visible: false,
    url: CAMPUS_HOME_URL,
    title: "קמפוס IL",
    canGoBack: false,
    canGoForward: false,
    loading: false,
    zoomFactor: 1,
  });
  const [urlInput, setUrlInput] = useState(CAMPUS_HOME_URL);
  const [bookmarks, setBookmarks] = useState<SavedBookmark[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastPageRead, setLastPageRead] = useState<(BioDesktopPageReadResult & { readAt: string }) | null>(null);
  const [incomingPrompt, setIncomingPrompt] = useState<IncomingTutorPrompt | null>(null);

  // Web Live Window Mirror fallback state
  const [liveStreamActive, setLiveStreamActive] = useState(false);

  const bookmarksKey = `biohq_campus_bookmarks_${player}`;
  const lastUrlKey = `biohq_campus_last_url_${player}`;
  const notesKey = `biohq_campus_notes_${player}`;

  const toggleFullscreen = useCallback(
    (forceNext?: boolean) => {
      setIsFullscreen((prev) => {
        const next = typeof forceNext === "boolean" ? forceNext : !prev;
        if (next) setFloatingAiOpen(false);
        onFullscreenChange?.(next);
        void window.bioDesktop?.toggleFullscreen?.(next).catch(() => undefined);
        return next;
      });
    },
    [onFullscreenChange]
  );

  // Exit fullscreen safely if component unmounts
  useEffect(() => {
    return () => {
      onFullscreenChange?.(false);
      void window.bioDesktop?.toggleFullscreen?.(false).catch(() => undefined);
      if (pipWin && !pipWin.closed) {
        try {
          pipWin.close();
        } catch {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scroll cleanly to top on entering this tab (fixes Home banner scroll bug)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  // Hydrate per-player bookmarks, lesson notes, and last lesson URL
  useEffect(() => {
    try {
      const rawBm = localStorage.getItem(bookmarksKey);
      if (rawBm) {
        const parsed = JSON.parse(rawBm);
        if (Array.isArray(parsed)) setBookmarks(parsed.slice(0, 8));
      } else {
        setBookmarks([]);
      }
      setLessonNotes(localStorage.getItem(notesKey) || "");
    } catch {
      // ignore
    }
  }, [bookmarksKey, notesKey]);

  const initialTargetUrlRef = useRef<string>(CAMPUS_HOME_URL);
  useEffect(() => {
    try {
      const savedUrl = localStorage.getItem(lastUrlKey);
      if (savedUrl && /^https?:\/\//i.test(savedUrl)) {
        initialTargetUrlRef.current = savedUrl;
        setUrlInput(savedUrl);
      }
    } catch {
      // ignore
    }
  }, [lastUrlKey]);

  // Connect Electron Campus IL bridge + Highlight-to-Ask + F11 toggle
  useEffect(() => {
    const api = typeof window !== "undefined" ? window.bioDesktop?.campus : undefined;
    if (!api) return;
    setHasElectronCampus(true);
    const unsubscribe = api.onState((st) => {
      setCampusState(st);
      if (st.url) {
        setUrlInput(st.url);
        try {
          if (
            /^https?:\/\//i.test(st.url) &&
            !st.url.includes("accounts.google.com")
          ) {
            localStorage.setItem(lastUrlKey, st.url);
          }
        } catch {
          // ignore
        }
      }
    });
    const unsubHighlight = api.onHighlight?.((payload) => {
      if (!payload?.text) return;
      if (isFullscreen) setFloatingAiOpen(true);
      else setSplitAiOpen(true);
      setIncomingPrompt({
        id: `hl-${Date.now()}`,
        text: `הסבר בקצרה לבגרות 043381 את הטקסט שסימנתי בקמפוס IL:\n"${payload.text}"`,
        answerStyle: "concise",
        browserContext: payload.text,
        pageLabel: "טקסט מסומן מקמפוס IL",
      });
    });
    const unsubF11 = api.onFullscreenToggle?.(() => {
      toggleFullscreen();
    });
    void api.getState().then((st) => {
      if (st) {
        setCampusState(st);
        if (st.url) setUrlInput(st.url);
      }
    });
    return () => {
      unsubscribe();
      unsubHighlight?.();
      unsubF11?.();
      void api.hide().catch(() => undefined);
    };
  }, [lastUrlKey, isFullscreen, toggleFullscreen]);

  // Keyboard shortcuts: F11 (fullscreen), Alt+A (toggle floating AI panel), Esc (collapse panel / close overlays)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.altKey && (e.key === "a" || e.key === "A" || e.key === "ש")) {
        e.preventDefault();
        if (isFullscreen) setFloatingAiOpen((v) => !v);
        else setSplitAiOpen((v) => !v);
      } else if (e.key === "Escape") {
        if (cropSrc) {
          setCropSrc(null);
          setCropRect(null);
        } else if (inspectorOpen) {
          setInspectorOpen(false);
        } else if (notesOpen) {
          setNotesOpen(false);
        } else if (isFullscreen && floatingAiOpen) {
          setFloatingAiOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cropSrc, floatingAiOpen, inspectorOpen, isFullscreen, notesOpen, toggleFullscreen]);

  // Cleanup Web MediaStream on unmount
  useEffect(() => {
    return () => {
      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => t.stop());
        liveStreamRef.current = null;
      }
    };
  }, []);

  const syncBounds = useCallback(() => {
    const api = typeof window !== "undefined" ? window.bioDesktop?.campus : undefined;
    const el = paneRef.current;
    if (!api || !el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 100 || r.height < 100) return null;

    const header = isFullscreen ? null : document.querySelector("header");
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
  }, [isFullscreen]);

  // Align & auto-hide native Electron WebContentsView whenever layout or overlays change
  useEffect(() => {
    if (!hasElectronCampus) return;
    const api = window.bioDesktop?.campus;
    if (!api) return;

    let rafId = 0;
    let lastKey = "";
    const hasBlockingOverlay = () =>
      Boolean(
        suspended ||
          cropSrc ||
          document.getElementById("biohq-update-banner") ||
          document.querySelector('[role="dialog"], [aria-modal="true"], [data-overlay-open="true"]')
      );

    const hideNow = () => {
      if (lastKey !== "hidden") {
        lastKey = "hidden";
      }
      void api.hide().catch(() => undefined);
    };

    const pushBounds = (forceShow = false) => {
      if (hasBlockingOverlay()) {
        cancelAnimationFrame(rafId);
        hideNow();
        return;
      }
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (hasBlockingOverlay()) {
          hideNow();
          return;
        }
        const bounds = syncBounds();
        if (!bounds) {
          hideNow();
          return;
        }
        const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height},${bounds.viewportWidth},${bounds.viewportHeight}`;
        if (!forceShow && key === lastKey) return;
        lastKey = key;
        if (forceShow) {
          void api.show(bounds, initialTargetUrlRef.current || CAMPUS_HOME_URL).catch(() => undefined);
        } else {
          void api.setBounds(bounds).catch(() => undefined);
        }
      });
    };

    if (hasBlockingOverlay()) {
      hideNow();
    } else {
      pushBounds(true);
    }

    const el = paneRef.current;
    const ro = el && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => pushBounds(false)) : null;
    if (el && ro) ro.observe(el);

    const onScrollOrResize = () => pushBounds(false);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });

    const mo = new MutationObserver(() => {
      const blocked = hasBlockingOverlay();
      if (blocked) {
        hideNow();
      } else if (lastKey === "hidden") {
        pushBounds(true);
      }
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-overlay-open", "role", "aria-modal", "id"],
    });

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize);
      void api.hide().catch(() => undefined);
    };
  }, [hasElectronCampus, isFullscreen, floatingAiOpen, splitAiOpen, inspectorOpen, notesOpen, cropSrc, suspended, syncBounds]);

  // Lightweight DOM-only inspection whenever a Campus IL page finishes loading (0 Vision tokens!)
  useEffect(() => {
    if (!hasElectronCampus || campusState.loading) return;
    const readPageFn = window.bioDesktop?.campus?.readPage;
    if (!readPageFn) return;

    const timer = window.setTimeout(() => {
      void readPageFn(false)
        .then((res) => {
          if (res?.ok) {
            const stamp = new Date().toLocaleTimeString("he-IL", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });
            setLastPageRead((prev) => ({
              ...res,
              dataUrl: prev?.url === res.url ? prev?.dataUrl : undefined,
              readAt: stamp,
            }));
          }
        })
        .catch(() => undefined);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [hasElectronCampus, campusState.loading, campusState.url]);

  // Capture a JPEG frame directly from live Web <video> stream (0ms, no popup!)
  const captureFromLiveVideo = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || !liveStreamRef.current || video.videoWidth < 20 || video.videoHeight < 20) return null;
    const scale = video.videoWidth > 1280 ? 1280 / video.videoWidth : 1;
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(video, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.78);
  }, []);

  // Hybrid Dual-Channel Reader: DOM+iframe+transcript free by default, Vision JPEG only if visuals exist or forced
  const readBrowserNow = useCallback(
    async (
      visionMode: boolean | "auto" = "auto",
      allowWebPickerFallback = false
    ): Promise<LiveBrowserSnapshot | null> => {
      if (hasElectronCampus) {
        const api = window.bioDesktop?.campus;
        if (!api) return null;
        const effectiveMode = hybridVisionForce ? true : visionMode;
        if (api.readPage) {
          const res = await api.readPage(effectiveMode);
          if (res?.ok) {
            let finalJpeg = res.dataUrl;
            if (finalJpeg) {
              try {
                finalJpeg = await compressDataUrlToJpeg(finalJpeg, 1280, 0.78);
              } catch {
                // keep main-process JPEG
              }
            }
            const stamp = new Date().toLocaleTimeString("he-IL", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });
            setLastPageRead({ ...res, dataUrl: finalJpeg, readAt: stamp });
            const cleanTitle = (res.title || campusState.title || "קמפוס IL")
              .replace(/\s*\|\s*Campus IL.*$/i, "")
              .trim();
            const modeTag = res.visionCaptured ? "DOM + Vision" : "DOM חינמי";
            return {
              browserContext: res.formattedContext || undefined,
              imageDataUrl: finalJpeg || undefined,
              pageLabel: res.questionCount
                ? `${cleanTitle.slice(0, 34)} • ${res.questionCount} שאלות (${modeTag})`
                : `${cleanTitle.slice(0, 42)} (${modeTag})`,
            };
          }
        }
        if (effectiveMode !== false && api.capture) {
          const cap = await api.capture();
          if (cap?.ok && cap.dataUrl) {
            const compressed = await compressDataUrlToJpeg(cap.dataUrl, 1280, 0.78);
            return { imageDataUrl: compressed, pageLabel: (campusState.title || "קמפוס IL").slice(0, 46) };
          }
        }
        return null;
      }

      const liveFrame = captureFromLiveVideo();
      if (liveFrame) {
        const stamp = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setLastPageRead({ ok: true, title: "חלון קמפוס IL משותף חי", dataUrl: liveFrame, readAt: stamp });
        return { imageDataUrl: liveFrame, pageLabel: "שידור חלון קמפוס IL חי" };
      }

      if (allowWebPickerFallback) {
        const picked = await captureWebScreenAsJpeg(1280, 0.78);
        const stamp = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setLastPageRead({ ok: true, title: "צילום חלון קמפוס IL", dataUrl: picked, readAt: stamp });
        return { imageDataUrl: picked, pageLabel: "צילום מסך מקמפוס IL" };
      }

      return null;
    },
    [captureFromLiveVideo, campusState.title, hasElectronCampus, hybridVisionForce]
  );

  // Start / Stop Web Live Window Mirror
  const startLiveWebMirror = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
      toast("שיתוף חלון חי לא נתמך בדפדפן זה — השתמש בצילום חד-פעמי או באפליקציית Windows.", "error");
      return;
    }
    try {
      if (liveStreamRef.current) liveStreamRef.current.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 10 } },
        audio: false,
      });
      liveStreamRef.current = stream;
      setLiveStreamActive(true);
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener("ended", () => {
          liveStreamRef.current = null;
          setLiveStreamActive(false);
        });
      }
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
      toast("חלון קמפוס IL חובר בהצלחה! כל שאלה קוראת אותו אוטומטית 🟢", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "בחירת החלון בוטלה."), "info");
    }
  };

  const stopLiveWebMirror = () => {
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
    }
    setLiveStreamActive(false);
  };

  // Document Picture-in-Picture floating AI window for Chrome & Edge over real Campus IL tab!
  const openDocumentPiP = async () => {
    const docPiP = (window as DocumentPiPWindow).documentPictureInPicture;
    if (!docPiP || typeof docPiP.requestWindow !== "function") {
      toast("הדפדפן שלך אינו תומך ב-Picture-in-Picture לחלונית AI (נתמך ב-Chrome ו-Edge). השתמש בצילום מסך או באפליקציית Windows!", "info");
      return;
    }
    try {
      if (pipWin && !pipWin.closed) {
        pipWin.focus();
        return;
      }
      const win = await docPiP.requestWindow({ width: 380, height: 580 });
      win.document.documentElement.dir = "rtl";
      win.document.documentElement.lang = "he";
      if (document.documentElement.classList.contains("dark")) {
        win.document.documentElement.classList.add("dark");
      }
      // Copy CSS stylesheets cleanly so the floating AI window matches HQ PRO exactly
      Array.from(document.styleSheets).forEach((sheet) => {
        try {
          if (sheet.href) {
            const link = win.document.createElement("link");
            link.rel = "stylesheet";
            link.href = sheet.href;
            win.document.head.appendChild(link);
          } else {
            const cssText = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
            const style = win.document.createElement("style");
            style.textContent = cssText;
            win.document.head.appendChild(style);
          }
        } catch {
          // ignore cross-origin stylesheet
        }
      });
      win.document.body.style.margin = "0";
      win.document.body.style.background = document.documentElement.classList.contains("dark") ? "#0f172a" : "#f8fafc";
      const mount = win.document.createElement("div");
      mount.style.height = "100vh";
      mount.style.padding = "8px";
      mount.style.boxSizing = "border-box";
      win.document.body.appendChild(mount);
      win.addEventListener("pagehide", () => {
        setPipWin(null);
        setPipContainer(null);
      });
      setPipWin(win);
      setPipContainer(mount);
      toast("חלונית AI צפה נפתחה! כעת עבור לטאב קמפוס IL והחלונית תישאר מעל 🪟", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "לא ניתן לפתוח חלונית צפה בדפדפן זה."), "error");
    }
  };

  // Trigger a one-click AI smart action
  const runSmartBrowserAction = async (
    actionKey: string,
    promptText: string,
    opts?: {
      mode?: "full" | "socratic";
      answerStyle?: "concise" | "expanded" | "hint";
      quickAction?: "graph" | "simplify" | "compare";
      forceVision?: boolean | "auto";
    }
  ) => {
    if (busyAction) return;
    if (isFullscreen) setFloatingAiOpen(true);
    else setSplitAiOpen(true);
    setBusyAction(actionKey);
    try {
      const snap = await readBrowserNow(opts?.forceVision ?? "auto", !hasElectronCampus && !liveStreamActive);
      if (!snap?.browserContext && !snap?.imageDataUrl) {
        toast(
          hasElectronCampus
            ? "המתן שנייה לטעינת העמוד בקמפוס IL ונסה שוב."
            : "בחר את חלון קמפוס IL כדי שה-AI יוכל לקרוא אותו.",
          "info"
        );
        return;
      }
      setIncomingPrompt({
        id: `${actionKey}-${Date.now()}`,
        text: promptText,
        mode: opts?.mode,
        answerStyle: opts?.answerStyle ?? "concise",
        quickAction: opts?.quickAction,
        browserContext: snap.browserContext,
        imageDataUrl: snap.imageDataUrl,
        pageLabel: snap.pageLabel,
      });
    } catch (err) {
      toast(friendlyErrorHe(err, "לא הצלחנו לקרוא את העמוד כרגע."), "error");
    } finally {
      setBusyAction(null);
    }
  };

  // Open Region Crop modal ("גזור רק את הגרף")
  const handleStartRegionCrop = async () => {
    try {
      let snapshot: string | null = null;
      if (hasElectronCampus && window.bioDesktop?.campus?.capture) {
        const cap = await window.bioDesktop.campus.capture();
        if (cap?.ok && cap.dataUrl) snapshot = cap.dataUrl;
      } else if (liveStreamActive) {
        snapshot = captureFromLiveVideo();
      } else {
        snapshot = await captureWebScreenAsJpeg(1280, 0.85);
      }
      if (!snapshot) {
        toast("פתח קמפוס IL או חבר חלון לפני גזירת גרף.", "info");
        return;
      }
      setCropRect(null);
      setCropStart(null);
      setCropSrc(snapshot);
    } catch (err) {
      toast(friendlyErrorHe(err, "לא הצלחנו לצלם את המסך לחיתוך."), "info");
    }
  };

  const handleConfirmCrop = async () => {
    const img = cropImgRef.current;
    if (!img || !cropRect || cropRect.w < 16 || cropRect.h < 16) {
      toast("גרור עם העכבר מלבן על הגרף או האיור שתרצה לשלוח ל-AI.", "info");
      return;
    }
    const scaleX = img.naturalWidth / img.clientWidth;
    const scaleY = img.naturalHeight / img.clientHeight;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(20, Math.round(cropRect.w * scaleX));
    canvas.height = Math.max(20, Math.round(cropRect.h * scaleY));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      img,
      cropRect.x * scaleX,
      cropRect.y * scaleY,
      cropRect.w * scaleX,
      cropRect.h * scaleY,
      0,
      0,
      canvas.width,
      canvas.height
    );
    const cropped = canvas.toDataURL("image/jpeg", 0.82);
    const finalJpeg = await compressDataUrlToJpeg(cropped, 1280, 0.8);
    setCropSrc(null);
    setCropRect(null);
    if (isFullscreen) setFloatingAiOpen(true);
    else setSplitAiOpen(true);
    setIncomingPrompt({
      id: `crop-${Date.now()}`,
      text: "נתח בבקשה רק את הגרף / האיור שגזרתי מהמסך (ציר X, ציר Y, מגמה, גורם מגביל ומסקנה ביולוגית לבגרות 043381).",
      quickAction: "graph",
      mode: "full",
      answerStyle: "expanded",
      imageDataUrl: finalJpeg,
      pageLabel: "חיתוך ממוקד של גרף",
    });
  };

  // Quiz me on the video transcript ("בחן אותי על הסרטון")
  const handleQuizVideo = () => {
    void runSmartBrowserAction(
      "video-quiz",
      "על סמך תמליל הסרטון (או תוכן העמוד אם אין תמליל), חבר בדיוק 3 שאלות אמריקאיות קצרות לבגרות 043381 עם 4 אפשרויות (א-ד) ותשובה נכונה בסוף בהסבר של שורה אחת לכל שאלה.",
      { mode: "full", answerStyle: "expanded", forceVision: false }
    );
  };

  const handleNavigate = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.bioDesktop?.campus;
    if (!api) return;
    const raw = urlInput.trim();
    if (!raw) return;
    const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const res = await api.navigate(target);
    if (!res.ok) toast(res.error || "לא ניתן לפתוח את הכתובת.", "error");
  };

  const navigateToPreset = async (targetUrl: string) => {
    setUrlInput(targetUrl);
    const api = window.bioDesktop?.campus;
    if (api) {
      const res = await api.navigate(targetUrl);
      if (!res.ok) toast(res.error || "לא ניתן לפתוח את הכתובת.", "error");
    }
  };

  const handleZoom = async (action: "in" | "out" | "reset") => {
    const api = window.bioDesktop?.campus;
    if (!api?.setZoom) return;
    const res = await api.setZoom(action);
    if (res?.ok && typeof res.zoomFactor === "number") {
      setCampusState((prev) => ({ ...prev, zoomFactor: res.zoomFactor }));
    }
  };

  const handleSaveBookmark = () => {
    const currentUrl = campusState.url || urlInput.trim();
    if (!currentUrl || !/^https?:\/\//i.test(currentUrl)) return;
    if (bookmarks.some((b) => b.url === currentUrl)) {
      toast("העמוד כבר שמור בסימניות.", "info");
      return;
    }
    const cleanTitle =
      (lastPageRead?.headings?.[0] || campusState.title || "עמוד קמפוס IL")
        .replace(/\s*\|\s*Campus IL.*$/i, "")
        .trim()
        .slice(0, 30) || "סימנייה";
    const next: SavedBookmark[] = [{ id: `bm-${Date.now()}`, title: cleanTitle, url: currentUrl }, ...bookmarks].slice(0, 8);
    setBookmarks(next);
    try {
      localStorage.setItem(bookmarksKey, JSON.stringify(next));
    } catch {
      // ignore
    }
    toast(`נשמר: "${cleanTitle}"`, "success");
  };

  const detectedStage = useMemo(() => {
    const hay = `${campusState.title || ""} ${(lastPageRead?.headings || []).join(" ")}`;
    return detectSubchapterFromText(hay);
  }, [campusState.title, lastPageRead?.headings]);

  const contextPillLabel = useMemo(
    () => detectUnitLabel(lastPageRead?.headings?.[0] || campusState.title || "", detectedStage, units),
    [campusState.title, detectedStage, lastPageRead?.headings, units]
  );

  const handleSyncDetectedStage = async () => {
    if (!detectedStage || !onStageSync || syncingStage) return;
    setSyncingStage(true);
    try {
      await onStageSync(detectedStage);
      toast(`השלב האישי עודכן ל-${detectedStage}! 📍`, "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "עדכון השלב נכשל."), "error");
    } finally {
      setSyncingStage(false);
    }
  };

  const handleSaveNotesToSummaries = async () => {
    const text = lessonNotes.trim();
    if (!text || savingNotesToLib) return;
    setSavingNotesToLib(true);
    try {
      const stageSub = detectedStage || playerStage?.subchapterId || "";
      const stageUnit = stageSub ? Number(stageSub.split(".")[0]) || playerStage?.unitId || 1 : playerStage?.unitId || 1;
      const pageHeading = (lastPageRead?.headings?.[0] || campusState.title || "קמפוס IL")
        .replace(/\s*\|\s*Campus IL.*$/i, "")
        .trim()
        .slice(0, 50);
      const title = stageSub ? `הערות קמפוס IL (${stageSub}) — ${pageHeading}` : `הערות קמפוס IL — ${pageHeading}`;
      const file = new File([`# ${title}\n\n${text}\n`], `campus-notes-${stageSub || "cell"}.md`, {
        type: "text/markdown",
      });
      const fd = new FormData();
      fd.append("file", file);
      fd.append("unitId", String(stageUnit));
      if (stageSub) fd.append("subchapterId", stageSub);
      fd.append("title", title);
      fd.append("uploaderName", player);

      const res = await fetch("/api/summaries", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "שמירת הסיכום נכשלה.");
      toast("פנקס השיעור נשמר כסיכום בספרייה! 📚", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "לא הצלחנו לשמור לספריית הסיכומים."), "error");
    } finally {
      setSavingNotesToLib(false);
    }
  };

  const zoomPercent = Math.round((campusState.zoomFactor || 1) * 100);
  const isLiveConnected = hasElectronCampus || liveStreamActive;
  const showAiPane = isFullscreen ? floatingAiOpen : splitAiOpen;

  const tutorEl = (slim: boolean) => (
    <TutorModule
      aiConfigured={aiConfigured}
      onQuestionSaved={onQuestionSaved}
      player={player}
      units={units}
      playerStage={playerStage}
      onJumpToContent={onJumpToContent}
      defaultHideSidebar
      compactBrowserMode
      slimPanel={slim}
      liveBrowserReader={isLiveConnected ? () => readBrowserNow("auto", false) : undefined}
      incomingPrompt={incomingPrompt}
      onConsumeIncomingPrompt={() => setIncomingPrompt(null)}
    />
  );

  return (
    <div className={`flex flex-col gap-2 ${isFullscreen ? "h-screen w-screen overflow-hidden bg-slate-950 p-1.5" : ""}`} dir="rtl">
      {/* SINGLE CLEAN CONTROL BAR (decluttered from 3 rows -> 1 sharp row!) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 shadow-xs dark:border-slate-800 dark:bg-[#0f192b]">
        {/* Right: Single thin context tag + primary smart actions */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex max-w-[230px] items-center gap-1.5 truncate rounded-full border px-2.5 py-0.5 text-[11px] font-black ${
              isLiveConnected
                ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/45 dark:text-emerald-200"
                : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
            }`}
            title={campusState.title || "קמפוס IL"}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${isLiveConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
            <span className="truncate">קורא: {contextPillLabel}</span>
          </span>

          {detectedStage && detectedStage !== playerStage?.subchapterId && onStageSync && (
            <button
              type="button"
              disabled={syncingStage}
              onClick={() => void handleSyncDetectedStage()}
              className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-2 py-0.5 text-[10.5px] font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
            >
              <MapPin className="h-3 w-3" />
              <span>שלב {detectedStage}</span>
            </button>
          )}

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "solve",
                "קרא את השאלה הפתוחה עכשיו בקמפוס IL וענה קצר ולעניין לפי מחוון 043381.",
                { mode: "full", answerStyle: "concise" }
              )
            }
            className="btn-brand inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black disabled:opacity-60 cursor-pointer"
          >
            {busyAction === "solve" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Target className="h-3 w-3" />}
            <span>פתור</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "hint",
                "תן רמז קצר בלי לגלות את התשובה הסופית לשאלה הפתוחה בקמפוס IL.",
                { mode: "socratic", answerStyle: "hint" }
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
          >
            <Lightbulb className="h-3 w-3" />
            <span>רמז</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => void handleStartRegionCrop()}
            title="גזור רק את הגרף או האיור ושלח ל-Vision AI (חוסך קרדיטים)"
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-extrabold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
          >
            <Crop className="h-3 w-3" />
            <span className="hidden sm:inline">גזור גרף</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={handleQuizVideo}
            title="חבר 3 שאלות אמריקאיות מהירות מתמליל הסרטון"
            className="hidden items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-extrabold text-sky-900 hover:bg-sky-100 md:inline-flex dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
          >
            <Film className="h-3 w-3" />
            <span>בחן על הסרטון</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "summarize",
                "סכם את העמוד הפתוח ב-3 נקודות חדות לבגרות 043381 + מוקש אחד.",
                { mode: "full", answerStyle: "concise", forceVision: false }
              )
            }
            className="hidden items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-extrabold text-teal-900 hover:bg-teal-100 xl:inline-flex dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 cursor-pointer"
          >
            <FileText className="h-3 w-3" />
            <span>סכם</span>
          </button>
        </div>

        {/* Left: Compact Utilities (Inspector, Notes, PiP in Web, AI Panel toggle, F11 Fullscreen) */}
        <div className="flex items-center gap-1">
          {hasElectronCampus && (
            <button
              type="button"
              onClick={() => setHybridVisionForce((v) => !v)}
              title="ברירת מחדל חסכונית: Vision מופעל רק כשיש גרף/תמונה. לחץ כדי לאלץ צילום בכל שאלה."
              className={`hidden items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-extrabold lg:inline-flex cursor-pointer ${
                hybridVisionForce
                  ? "border-purple-400 bg-purple-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              <span>{hybridVisionForce ? "Vision תמיד" : "היברידי חסכוני"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              if (!inspectorOpen) await readBrowserNow("auto", false);
              setInspectorOpen((v) => !v);
            }}
            title="מה ה-AI קורא כרגע?"
            className={`rounded-lg border p-1.5 cursor-pointer ${
              inspectorOpen
                ? "border-indigo-400 bg-indigo-600 text-white"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            title="פנקס שיעור"
            className={`rounded-lg border p-1.5 cursor-pointer ${
              notesOpen
                ? "border-amber-400 bg-amber-500 text-slate-950"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5" />
          </button>

          {!hasElectronCampus && (
            <button
              type="button"
              onClick={() => void openDocumentPiP()}
              title="פתח חלונית AI צפה מעל טאב קמפוס IL האמיתי (Chrome / Edge)"
              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2 py-1 text-[10.5px] font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">חלונית AI צפה</span>
            </button>
          )}

          {!isFullscreen && (
            <button
              type="button"
              onClick={() => setSplitAiOpen((v) => !v)}
              title="הצג/הסתר פאנל AI (Alt+A)"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-extrabold cursor-pointer ${
                splitAiOpen
                  ? "border-brand bg-brand-soft text-brand"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>AI</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleFullscreen()}
            title={isFullscreen ? "צא ממסך מלא (F11)" : "מסך מלא אמיתי לדפדפן (F11)"}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] font-extrabold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? "צא" : "מסך מלא (F11)"}</span>
          </button>
        </div>
      </div>

      {/* Rimon / Study-Domain / Google OAuth Emergency Banner */}
      {hasElectronCampus && (campusState.oauthError || campusState.rimonBlocked || campusState.blockedMessage) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11.5px] font-bold text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100">
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              {campusState.oauthError
                ? "Google חסם התחברות ישירה בחלון הפנימי (disallowed_useragent). לחץ לפתיחה בדפדפן החיצוני:"
                : campusState.blockedMessage || "רכיב בדף נחסם בסינון הרשת (רימון)."}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void window.bioDesktop?.campus?.openExternal?.(campusState.url)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-black text-white hover:bg-amber-700 cursor-pointer"
          >
            <ExternalLink className="h-3 w-3" />
            <span>התחבר בדפדפן חיצוני</span>
          </button>
        </div>
      )}

      {/* Collapsible Live AI Reader Inspector (FIXED direction wording!) */}
      {inspectorOpen && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/75 p-2.5 text-xs dark:border-indigo-800/70 dark:bg-indigo-950/35">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-black text-indigo-950 dark:text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              <span>מה ה-AI קורא כרגע?</span>
              {lastPageRead?.readAt && (
                <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  {lastPageRead.visionCaptured ? "DOM + Vision" : "DOM חינמי (0 טוקני תמונה)"} • {lastPageRead.readAt}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void readBrowserNow(true, !hasElectronCampus && !liveStreamActive)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[10.5px] font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <RotateCw className="h-3 w-3" />
                <span>רענן עם צילום</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-[160px_1fr]">
            <div className="flex items-center justify-center overflow-hidden rounded-xl border border-indigo-200/80 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
              {lastPageRead?.dataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={lastPageRead.dataUrl} alt="צילום אחרון שנקרא" className="max-h-24 w-auto rounded-lg object-contain" />
              ) : (
                <span className="p-3 text-center text-[10.5px] text-slate-400">אין צילום פעיל (קריאת טקסט חינמית)</span>
              )}
            </div>
            <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-xl border border-indigo-200/70 bg-white/90 p-2 font-sans text-[11px] leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200">
              {lastPageRead?.formattedContext ||
                (hasElectronCampus
                  ? "העמוד נטען — שלח שאלה או לחץ ״רענן עם צילום״ כדי לשלוף טקסט, תמליל ושאלות."
                  : liveStreamActive
                    ? "שידור חלון חי פעיל — בכל הודעה ל-AI נשלח אוטומטית צילום חד של החלון המשותף."
                    : "במצב דפדפן ווב: לחץ למטה באזור הראשי על ״חבר חלון קמפוס IL לקריאה חיה״ (או השתמש ב״חלונית AI צפה״ מעל הטאב).")}
            </pre>
          </div>
        </div>
      )}

      {/* Collapsible Lesson Notes Drawer */}
      {notesOpen && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-2.5 text-xs dark:border-amber-800/60 dark:bg-amber-950/25">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-black text-amber-950 dark:text-amber-200">
              <NotebookPen className="h-3.5 w-3.5 text-amber-600" />
              <span>פנקס שיעור ({player}) — נשמר אוטומטית</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!lessonNotes.trim() || savingNotesToLib}
                onClick={() => void handleSaveNotesToSummaries()}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[10.5px] font-extrabold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {savingNotesToLib ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                <span>שמור לספרייה</span>
              </button>
              <button
                type="button"
                onClick={() => setNotesOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <textarea
            rows={2}
            value={lessonNotes}
            onChange={(e) => {
              setLessonNotes(e.target.value);
              try {
                localStorage.setItem(notesKey, e.target.value);
              } catch {
                // ignore
              }
            }}
            placeholder="נקודות מהסרטון או מהיחידה בקמפוס IL..."
            className="w-full rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      )}

      {/* Main Split Studio */}
      <div
        className={`relative grid gap-2 ${
          isFullscreen ? "min-h-0 flex-1" : "h-[calc(100vh-9.8rem)] min-h-[540px]"
        } ${
          showAiPane
            ? isFullscreen
              ? "grid-cols-[1fr_340px]"
              : "lg:grid-cols-[1.5fr_minmax(340px,1fr)]"
            : "grid-cols-1"
        }`}
      >
        {/* Browser Pane */}
        <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
          {hasElectronCampus ? (
            <>
              {/* Clean slim address/nav bar */}
              <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  disabled={!campusState.canGoBack}
                  onClick={() => void window.bioDesktop?.campus?.goBack()}
                  title="אחורה"
                  className="rounded-lg p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!campusState.canGoForward}
                  onClick={() => void window.bioDesktop?.campus?.goForward()}
                  title="קדימה"
                  className="rounded-lg p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void window.bioDesktop?.campus?.reload()}
                  title="רענן"
                  className="rounded-lg p-1 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCw className={`h-3.5 w-3.5 ${campusState.loading ? "animate-spin text-teal-600" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void navigateToPreset(CAMPUS_CELL_COURSE_URL)}
                  title="קורס התא"
                  className="rounded-lg p-1 text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Home className="h-3.5 w-3.5" />
                </button>

                <form onSubmit={(e) => void handleNavigate(e)} className="flex min-w-0 flex-1 items-center">
                  <input
                    type="text"
                    dir="ltr"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    aria-label="כתובת דפדפן קמפוס IL"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />
                </form>

                <button
                  type="button"
                  onClick={handleSaveBookmark}
                  title="שמור סימנייה"
                  className="rounded-lg p-1 text-amber-600 hover:bg-amber-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                </button>

                <div className="hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-0.5 sm:inline-flex dark:border-slate-700 dark:bg-slate-950">
                  <button type="button" onClick={() => void handleZoom("out")} title="הקטן" className="rounded p-0.5 hover:bg-slate-100 cursor-pointer">
                    <ZoomOut className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => void handleZoom("reset")} title="אפס זום" className="px-1 text-[10px] font-extrabold tabular-nums cursor-pointer">
                    {zoomPercent}%
                  </button>
                  <button type="button" onClick={() => void handleZoom("in")} title="הגדל" className="rounded p-0.5 hover:bg-slate-100 cursor-pointer">
                    <ZoomIn className="h-3 w-3" />
                  </button>
                </div>

                {bookmarks.slice(0, 2).map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => void navigateToPreset(bm.url)}
                    title={bm.url}
                    className="hidden max-w-28 truncate rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold hover:border-brand xl:inline-block dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                  >
                    ⭐ {bm.title}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => void navigateToPreset(CAMPUS_DASHBOARD_URL)}
                  className="hidden rounded-lg bg-teal-50 px-2 py-0.5 text-[10px] font-extrabold text-teal-800 hover:bg-teal-100 md:inline-block dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
                >
                  הקורסים שלי
                </button>
              </div>

              {/* Native WebContentsView Mount Target */}
              <div
                ref={paneRef}
                className="relative flex flex-1 items-center justify-center bg-slate-100/70 p-6 text-center text-xs text-slate-500 dark:bg-slate-950"
              >
                <div className="space-y-1.5">
                  <Globe className="mx-auto h-6 w-6 text-teal-600" />
                  <p className="font-bold">דפדפן קמפוס IL הפנימי פעיל כאן (אינטרנט רימון בטוח)</p>
                  <p className="text-[11px]">סמן טקסט בדף לשאלת AI מיידית • F11 למסך מלא • Alt+A לחלונית AI</p>
                </div>
              </div>
            </>
          ) : liveStreamActive ? (
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                <span className="flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>חלון קמפוס IL מחובר בשידור חי</span>
                </span>
                <button
                  type="button"
                  onClick={stopLiveWebMirror}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-800 cursor-pointer"
                >
                  <MonitorStop className="h-3.5 w-3.5" />
                  <span>נתק</span>
                </button>
              </div>
              <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-slate-950 p-2">
                <video ref={videoRef} autoPlay muted playsInline className="max-h-full max-w-full rounded-xl object-contain" />
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3.5 p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-700 dark:text-teal-300">
                <MonitorPlay className="h-7 w-7" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  חבר את קמפוס IL או פתח חלונית AI צפה
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  ב-Chrome ו-Edge תוכל לפתוח <strong>חלונית AI צפה (PiP)</strong> שמרחפת מעל טאב קמפוס IL האמיתי! או לחבר חלון לשידור חי וצילום מסך בלחיצה (וגם Ctrl+V).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void openDocumentPiP()}
                  className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black shadow-sm cursor-pointer"
                >
                  <PictureInPicture2 className="h-4 w-4" />
                  <span>חלונית AI צפה מעל קמפוס IL</span>
                </button>
                <button
                  type="button"
                  onClick={() => void startLiveWebMirror()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
                >
                  <MonitorPlay className="h-4 w-4" />
                  <span>חבר חלון לקריאה חיה</span>
                </button>
                <a
                  href={CAMPUS_CELL_COURSE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>פתח קמפוס IL</span>
                </a>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void runSmartBrowserAction(
                      "single-shot",
                      "נתח קצר ולעניין את השאלה בצילום המסך לפי מחוון 043381.",
                      { mode: "full", answerStyle: "concise", forceVision: true }
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>צילום מהיר</span>
                </button>
              </div>
              <Link
                href="/download"
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-[11px] font-extrabold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/35 dark:text-indigo-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>אפליקציית Windows (קריאת iframe ישירה + תאימות רימון)</span>
              </Link>
            </div>
          )}
        </div>

        {/* AI Tutor Panel (narrow 340px in fullscreen, balanced split otherwise) */}
        {showAiPane && (
          <div className="relative h-full min-h-0 min-w-0">
            {isFullscreen && (
              <button
                type="button"
                onClick={() => setFloatingAiOpen(false)}
                title="קפל חזרה ל-100% דפדפן (Esc)"
                className="absolute top-2 left-2 z-20 rounded-lg border border-slate-300 bg-white/95 px-2 py-0.5 text-[10px] font-black text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Esc ✕
              </button>
            )}
            {tutorEl(isFullscreen)}
          </div>
        )}

        {/* Tiny Floating Pill in Fullscreen when AI Panel is Collapsed */}
        {isFullscreen && !floatingAiOpen && (
          <button
            type="button"
            onClick={() => setFloatingAiOpen(true)}
            title="פתח עוזר AI צף (Alt+A)"
            className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-slate-900/95 px-3.5 py-2 text-xs font-black text-teal-200 shadow-2xl transition hover:scale-105 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-400" />
            <span>AI • Alt+A</span>
          </button>
        )}
      </div>

      {/* Document Picture-in-Picture Portal (Web Chrome & Edge) */}
      {pipContainer && createPortal(tutorEl(true), pipContainer)}

      {/* Region Crop Modal ("גזור רק את הגרף") */}
      {cropSrc && (
        <div
          role="dialog"
          aria-modal="true"
          data-overlay-open="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col gap-3 rounded-3xl border border-slate-700 bg-slate-900 p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black">גזור רק את הגרף או האיור</h3>
                <p className="text-[11px] text-slate-300">גרור מלבן על האזור שתרצה לשלוח ל-AI — חוסך טוקנים ונותן ניתוח חד יותר.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCropSrc(null);
                  setCropRect(null);
                }}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative flex max-h-[70vh] items-center justify-center overflow-auto rounded-2xl border border-slate-700 bg-black select-none">
              <div
                className="relative inline-block cursor-crosshair"
                onMouseDown={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, e.clientX - r.left);
                  const y = Math.max(0, e.clientY - r.top);
                  setCropStart({ x, y });
                  setCropRect({ x, y, w: 0, h: 0 });
                }}
                onMouseMove={(e) => {
                  if (!cropStart) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const cx = Math.max(0, Math.min(r.width, e.clientX - r.left));
                  const cy = Math.max(0, Math.min(r.height, e.clientY - r.top));
                  setCropRect({
                    x: Math.min(cropStart.x, cx),
                    y: Math.min(cropStart.y, cy),
                    w: Math.abs(cx - cropStart.x),
                    h: Math.abs(cy - cropStart.y),
                  });
                }}
                onMouseUp={() => setCropStart(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={cropImgRef} src={cropSrc} alt="לגזירה" draggable={false} className="max-h-[68vh] w-auto select-none" />
                {cropRect && cropRect.w > 4 && cropRect.h > 4 && (
                  <div
                    className="pointer-events-none absolute border-2 border-teal-400 bg-teal-400/20 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                    style={{ left: cropRect.x, top: cropRect.y, width: cropRect.w, height: cropRect.h }}
                  />
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCropSrc(null);
                  setCropRect(null);
                }}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCrop()}
                className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
              >
                <Crop className="h-3.5 w-3.5" />
                <span>שלח אזור גזור ל-AI</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
