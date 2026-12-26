"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookmarkPlus,
  Camera,
  Check,
  Columns2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Home,
  Layers,
  Lightbulb,
  Loader2,
  MapPin,
  Maximize2,
  MonitorPlay,
  MonitorStop,
  NotebookPen,
  RotateCw,
  Save,
  Sparkles,
  Target,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { aiFetch } from "@/lib/ai-client";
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

type StudioLayout = "balanced" | "wide" | "full_browser";

interface CampusIlAiWorkspaceProps {
  aiConfigured: boolean;
  onQuestionSaved: () => Promise<void>;
  player?: string;
  units?: CurriculumUnit[];
  playerStage?: PlayerStageEntry | null;
  onJumpToContent?: (tab: NavTab, unitId?: number, subchapterId?: string) => void;
  onStageSync?: (stageText: string) => Promise<void>;
}

function detectSubchapterFromText(text: string): string | null {
  if (!text) return null;
  const m = text.match(/\b(1[0-2]|[1-9])\.[1-8]\b/);
  return m ? m[0] : null;
}

export default function CampusIlAiWorkspace({
  aiConfigured,
  onQuestionSaved,
  player = "דוד מזרחי",
  units,
  playerStage,
  onJumpToContent,
  onStageSync,
}: CampusIlAiWorkspaceProps) {
  const { toast } = useUiFeedback();
  const paneRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);

  const [hasElectronCampus, setHasElectronCampus] = useState(false);
  const [layout, setLayout] = useState<StudioLayout>("balanced");
  const [autoReadEnabled, setAutoReadEnabled] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [lessonNotes, setLessonNotes] = useState("");
  const [savingNotesToLib, setSavingNotesToLib] = useState(false);
  const [extractingCards, setExtractingCards] = useState(false);
  const [syncingStage, setSyncingStage] = useState(false);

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

  // Hydrate per-player bookmarks & lesson notes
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

  // Connect Electron Campus IL bridge
  useEffect(() => {
    const api = typeof window !== "undefined" ? window.bioDesktop?.campus : undefined;
    if (!api) return;
    setHasElectronCampus(true);
    const unsubscribe = api.onState((st) => {
      setCampusState(st);
      if (st.url) {
        setUrlInput(st.url);
        try {
          if (/^https?:\/\//i.test(st.url) && !st.url.includes("accounts.google.com")) {
            localStorage.setItem(lastUrlKey, st.url);
          }
        } catch {
          // ignore
        }
      }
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
  }, [lastUrlKey]);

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

  // Align & auto-hide native Electron WebContentsView whenever layout or overlays change
  useEffect(() => {
    if (!hasElectronCampus) return;
    const api = window.bioDesktop?.campus;
    if (!api) return;

    let rafId = 0;
    let lastKey = "";
    const hasBlockingOverlay = () =>
      Boolean(document.querySelector('[role="dialog"], [data-overlay-open="true"]'));

    const pushBounds = (forceShow = false) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (hasBlockingOverlay()) {
          if (lastKey !== "hidden") {
            lastKey = "hidden";
            void api.hide().catch(() => undefined);
          }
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
          void api.show(bounds, initialTargetUrlRef.current || CAMPUS_HOME_URL).catch(() => undefined);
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

    const mo = new MutationObserver(() => {
      const blocked = hasBlockingOverlay();
      if (blocked && lastKey !== "hidden") {
        lastKey = "hidden";
        void api.hide().catch(() => undefined);
      } else if (!blocked && lastKey === "hidden") {
        pushBounds(true);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-overlay-open", "role"] });

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize);
      void api.hide().catch(() => undefined);
    };
  }, [hasElectronCampus, layout, inspectorOpen, notesOpen, syncBounds]);

  // Lightweight DOM-only inspection whenever a Campus IL page finishes loading
  useEffect(() => {
    if (!hasElectronCampus || campusState.loading) return;
    const api = window.bioDesktop?.campus;
    const readPageFn = api?.readPage;
    if (!readPageFn) return;

    const timer = window.setTimeout(() => {
      void readPageFn(false)
        .then((res) => {
          if (res?.ok) {
            const stamp = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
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

  // Capture a JPEG frame directly from the live Web <video> stream (0ms, no popup!)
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

  // Core Dual-Channel Reader (DOM + Vision JPEG) invoked automatically by TutorModule & Smart Actions
  const readBrowserNow = useCallback(
    async (withScreenshot = true, allowWebPickerFallback = false): Promise<LiveBrowserSnapshot | null> => {
      if (hasElectronCampus) {
        const api = window.bioDesktop?.campus;
        if (!api) return null;
        if (api.readPage) {
          const res = await api.readPage(withScreenshot);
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
            const cleanTitle = (res.title || campusState.title || "קמפוס IL").replace(/\s*\|\s*Campus IL.*$/i, "").trim();
            return {
              browserContext: res.formattedContext || undefined,
              imageDataUrl: finalJpeg || undefined,
              pageLabel: res.questionCount
                ? `${cleanTitle.slice(0, 48)} (${res.questionCount} שאלות)`
                : cleanTitle.slice(0, 56),
            };
          }
        }
        // Fallback if running an older desktop binary without readPage
        if (withScreenshot && api.capture) {
          const cap = await api.capture();
          if (cap?.ok && cap.dataUrl) {
            const compressed = await compressDataUrlToJpeg(cap.dataUrl, 1280, 0.78);
            return {
              imageDataUrl: compressed,
              pageLabel: (campusState.title || "קמפוס IL").slice(0, 52),
            };
          }
        }
        return null;
      }

      // Web mode: instant grab from connected live window mirror if active
      const liveFrame = captureFromLiveVideo();
      if (liveFrame) {
        const stamp = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setLastPageRead({
          ok: true,
          title: "חלון קמפוס IL משותף חי",
          dataUrl: liveFrame,
          readAt: stamp,
        });
        return {
          imageDataUrl: liveFrame,
          pageLabel: "שידור חלון קמפוס IL חי",
        };
      }

      if (allowWebPickerFallback) {
        const picked = await captureWebScreenAsJpeg(1280, 0.78);
        const stamp = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setLastPageRead({
          ok: true,
          title: "צילום חלון קמפוס IL",
          dataUrl: picked,
          readAt: stamp,
        });
        return {
          imageDataUrl: picked,
          pageLabel: "צילום מסך מקמפוס IL",
        };
      }

      return null;
    },
    [captureFromLiveVideo, campusState.title, hasElectronCampus]
  );

  // Start / Stop persistent Web Live Window Mirror
  const startLiveWebMirror = async () => {
    if ( typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
      toast("שיתוף חלון חי לא נתמך בדפדפן זה — השתמש בצילום חד-פעמי או באפליקציית Windows.", "error");
      return;
    }
    try {
      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => t.stop());
      }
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
      toast("חלון קמפוס IL חובר בהצלחה! מעכשיו כל שאלה ל-AI קוראת את המסך אוטומטית 🟢", "success");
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

  // Trigger a one-click AI smart action on the currently open browser page
  const runSmartBrowserAction = async (
    actionKey: string,
    promptText: string,
    opts?: { mode?: "full" | "socratic"; quickAction?: "graph" | "simplify" | "compare" }
  ) => {
    if (busyAction) return;
    if (layout === "full_browser") setLayout("balanced");
    setBusyAction(actionKey);
    try {
      const snap = await readBrowserNow(true, !hasElectronCampus && !liveStreamActive);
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

  // One-click: Extract 3 FSRS Flashcards directly from the live Campus IL page
  const handleExtractFlashcards = async () => {
    if (extractingCards) return;
    setExtractingCards(true);
    try {
      const snap = await readBrowserNow(true, !hasElectronCampus && !liveStreamActive);
      if (!snap?.browserContext && !snap?.imageDataUrl) {
        toast("פתח עמוד לימוד בקמפוס IL כדי לחלץ ממנו כרטיסיות.", "info");
        return;
      }
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "tutor_chat",
          tutorMode: "biology",
          playerName: player,
          playerStageText: playerStage?.stageText || undefined,
          mode: "full",
          message:
            "חלץ מתוך העמוד הפתוח בדפדפן בדיוק 3 מושגי מפתח לבגרות 043381. החזר אך ורק 3 שורות בפורמט המדויק:\nמושג :: הגדרה קצרה ומדויקת לפי מחוון הבגרות\nללא מספור, ללא כותרות וללא טקסט נוסף.",
          browserContext: snap.browserContext,
          imageDataUrl: snap.imageDataUrl,
          history: [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בחילוץ כרטיסיות.");
      const lines = String(json.reply || "")
        .split("\n")
        .map((l) => l.replace(/^[-*\d.)\s]+/, "").trim())
        .filter((l) => l.includes("::") || l.includes(":"));

      const parsedCards = lines
        .map((line, i) => {
          const sep = line.includes("::") ? "::" : ":";
          const idx = line.indexOf(sep);
          if (idx <= 0) return null;
          const term = line.slice(0, idx).replace(/[*#`]/g, "").trim();
          const definition = line.slice(idx + sep.length).replace(/[*#`]/g, "").trim();
          if (!term || !definition) return null;
          return {
            id: `campus-fc-${Date.now()}-${i}`,
            unitId: playerStage?.unitId || 1,
            term: term.slice(0, 80),
            definition: definition.slice(0, 320),
            createdAt: new Date().toISOString(),
          };
        })
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
        .slice(0, 3);

      if (parsedCards.length === 0) {
        throw new Error("לא הצלחנו לזהות מושגים ברורים בעמוד — נסה בעמוד תוכן עם טקסט לימודי.");
      }

      const key = `biohq_ai_fsrs_cards_${player}`;
      const existing = JSON.parse(localStorage.getItem(key) || "[]");
      const list = Array.isArray(existing) ? existing : [];
      localStorage.setItem(key, JSON.stringify([...parsedCards, ...list].slice(0, 60)));
      toast(`נוספו ${parsedCards.length} כרטיסיות FSRS חדשות מתוך העמוד בקמפוס IL! 🃏`, "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "חילוץ הכרטיסיות נכשל. נסה שוב."), "error");
    } finally {
      setExtractingCards(false);
    }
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
      toast("העמוד כבר שמור בסימניות שלך.", "info");
      return;
    }
    const cleanTitle =
      (lastPageRead?.headings?.[0] || campusState.title || "עמוד קמפוס IL")
        .replace(/\s*\|\s*Campus IL.*$/i, "")
        .trim()
        .slice(0, 34) || "סימנייה";
    const next: SavedBookmark[] = [{ id: `bm-${Date.now()}`, title: cleanTitle, url: currentUrl }, ...bookmarks].slice(
      0,
      8
    );
    setBookmarks(next);
    try {
      localStorage.setItem(bookmarksKey, JSON.stringify(next));
    } catch {
      // ignore
    }
    toast(`נשמר בסימניות המהירות: "${cleanTitle}"`, "success");
  };

  const handleRemoveBookmark = (id: string) => {
    const next = bookmarks.filter((b) => b.id !== id);
    setBookmarks(next);
    try {
      localStorage.setItem(bookmarksKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const detectedStage = useMemo(() => {
    const hay = `${campusState.title || ""} ${(lastPageRead?.headings || []).join(" ")}`;
    return detectSubchapterFromText(hay);
  }, [campusState.title, lastPageRead?.headings]);

  const handleSyncDetectedStage = async () => {
    if (!detectedStage || !onStageSync || syncingStage) return;
    setSyncingStage(true);
    try {
      await onStageSync(detectedStage);
      toast(`השלב האישי שלך עודכן אוטומטית ל-${detectedStage}! 📍`, "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "לא הצלחנו לעדכן את השלב כרגע."), "error");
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
      const stageUnit = stageSub
        ? Number(stageSub.split(".")[0]) || playerStage?.unitId || 1
        : playerStage?.unitId || 1;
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
      toast("פנקס השיעור נשמר כסיכום בספרייה האישית שלך! 📚", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "לא הצלחנו לשמור לספריית הסיכומים."), "error");
    } finally {
      setSavingNotesToLib(false);
    }
  };

  const zoomPercent = Math.round((campusState.zoomFactor || 1) * 100);
  const gridColsClass =
    layout === "full_browser"
      ? "grid-cols-1"
      : layout === "wide"
        ? "lg:grid-cols-[1.75fr_1fr]"
        : "lg:grid-cols-[1.32fr_1fr]";

  const isLiveConnected = hasElectronCampus || liveStreamActive;

  return (
    <div className="flex flex-col gap-2.5" dir="rtl">
      {/* Top Smart Studio Command Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-xs dark:border-slate-800 dark:bg-[#0f192b]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Connection Status + Detected Info */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-black ${
                isLiveConnected
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/45 dark:text-emerald-200"
                  : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isLiveConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              <span>
                {hasElectronCampus
                  ? "AI מחובר וקורא חי את דפדפן קמפוס IL"
                  : liveStreamActive
                    ? "שידור חלון קמפוס IL חי מחובר ל-AI"
                    : "דפדפן ווב — חבר חלון קמפוס IL לקריאה חיה"}
              </span>
            </span>

            {hasElectronCampus && typeof lastPageRead?.questionCount === "number" && lastPageRead.questionCount > 0 && (
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-800 dark:text-indigo-200">
                זוהו {lastPageRead.questionCount} שאלות בעמוד
              </span>
            )}

            {detectedStage && detectedStage !== playerStage?.subchapterId && onStageSync && (
              <button
                type="button"
                disabled={syncingStage}
                onClick={() => void handleSyncDetectedStage()}
                className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-[11px] font-extrabold text-teal-900 transition hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
              >
                <MapPin className="h-3 w-3" />
                <span>עדכן שלב אישי ל-{detectedStage}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAutoReadEnabled((v) => !v)}
              title="כשפעיל, כל הודעה שתכתוב במורה ה-AI תקרא אוטומטית את העמוד הפתוח בדפדפן"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                autoReadEnabled
                  ? "border-teal-300 bg-teal-50/80 text-teal-900 dark:border-teal-700 dark:bg-teal-950/40 dark:text-teal-200"
                  : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              }`}
            >
              {autoReadEnabled && <Check className="h-3 w-3 text-emerald-600" />}
              <span>קריאה אוטומטית בכל שאלה: {autoReadEnabled ? "פעילה" : "כבויה"}</span>
            </button>
          </div>

          {/* Layout & Tools Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                if (!inspectorOpen) {
                  await readBrowserNow(true, false);
                }
                setInspectorOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                inspectorOpen
                  ? "border-indigo-400 bg-indigo-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>מה ה-AI קורא?</span>
            </button>

            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                notesOpen
                  ? "border-amber-400 bg-amber-500 text-slate-950"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              <NotebookPen className="h-3.5 w-3.5" />
              <span>פנקס שיעור</span>
            </button>

            <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 lg:inline-flex dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  { id: "balanced" as const, label: "מאוזן", icon: Columns2 },
                  { id: "wide" as const, label: "דפדפן רחב", icon: Columns2 },
                  { id: "full_browser" as const, label: "דפדפן מלא", icon: Maximize2 },
                ]
              ).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayout(opt.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-extrabold transition cursor-pointer ${
                      layout === opt.id
                        ? "btn-brand shadow-2xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* One-Click Smart AI Actions on the Open Browser Page */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800/80">
          <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">פעולות AI על המסך:</span>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "solve",
                "קרא את השאלה או המשימה הפתוחה עכשיו בדפדפן קמפוס IL (כולל כל אפשרויות הבחירה, התיבות או מפת המושגים), קבע מה התשובה הנכונה והסבר את המנגנון הביולוגי לפי מחוון 043381.",
                { mode: "full" }
              )
            }
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black shadow-2xs disabled:opacity-60 cursor-pointer"
          >
            {busyAction === "solve" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Target className="h-3.5 w-3.5" />}
            <span>פתור שאלה במסך</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "hint",
                "תן לי רמז חכם ומכוון לשאלה הפתוחה עכשיו בקמפוס IL — הסבר על איזה עיקרון ביולוגי לחשוב ואיזה מסיח לפסול, אבל אל תגלה לי עדיין את התשובה הסופית!",
                { mode: "socratic" }
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
          >
            {busyAction === "hint" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lightbulb className="h-3.5 w-3.5" />}
            <span>רמז בלי לגלות</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "graph",
                "נתח בבקשה את מפת המושגים, הגרף, הטבלה או התרשים שמופיעים עכשיו בעמוד קמפוס IL — הסבר כל חלק או שלב בצורה מסודרת.",
                { quickAction: "graph", mode: "full" }
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-extrabold text-indigo-900 transition hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
          >
            {busyAction === "graph" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
            <span>פצח מפה / גרף / טבלה</span>
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runSmartBrowserAction(
                "summarize",
                "סכם לי את עמוד הלימוד הפתוח עכשיו בקמפוס IL ב-5 נקודות חדות וממוקדות לבגרות 043381 + מוקש בגרות אחד קלאסי שצריך להיזהר ממנו בנושא הזה.",
                { mode: "full" }
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/80 px-3 py-1.5 text-xs font-extrabold text-teal-900 transition hover:bg-teal-100 disabled:opacity-60 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 cursor-pointer"
          >
            {busyAction === "summarize" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            <span>סכם עמוד ב-5 נקודות</span>
          </button>

          <button
            type="button"
            disabled={extractingCards}
            onClick={() => void handleExtractFlashcards()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-1.5 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100 disabled:opacity-60 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
          >
            {extractingCards ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
            <span>+ 3 כרטיסיות חזרה מהעמוד</span>
          </button>
        </div>
      </div>

      {/* Collapsible Live AI Reader Inspector (pushes layout down cleanly — zero native overlap) */}
      {inspectorOpen && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/75 p-3 text-xs dark:border-indigo-800/70 dark:bg-indigo-950/35">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-black text-indigo-950 dark:text-indigo-200">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <span>תצוגת רנטגן: מה ה-AI קורא כרגע מתוך הדפדפן</span>
              {lastPageRead?.readAt && (
                <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  עודכן ב-{lastPageRead.readAt}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void readBrowserNow(true, !hasElectronCampus && !liveStreamActive)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <RotateCw className="h-3 w-3" />
                <span>רענן קריאה עכשיו</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-[180px_1fr]">
            <div className="flex items-center justify-center overflow-hidden rounded-xl border border-indigo-200/80 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-900">
              {lastPageRead?.dataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={lastPageRead.dataUrl}
                  alt="צילום אחרון שנקרא"
                  className="max-h-28 w-auto rounded-lg object-contain"
                />
              ) : (
                <span className="p-4 text-center text-[11px] text-slate-400">
                  לחץ ״רענן קריאה עכשיו״ כדי לראות גם את צילום המסך החי
                </span>
              )}
            </div>
            <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-xl border border-indigo-200/70 bg-white/90 p-2.5 font-sans text-[11px] leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200">
              {lastPageRead?.formattedContext ||
                (hasElectronCampus
                  ? "העמוד נטען — לחץ על ״רענן קריאה עכשיו״ או שלח שאלה למורה ה-AI כדי לשלוף את כל הטקסט והשאלות מהעמוד."
                  : liveStreamActive
                    ? "שידור חלון חי פעיל — בכל הודעה ל-AI נשלח אוטומטית צילום חד של החלון המשותף."
                    : "במצב דפדפן ווב: לחץ על ״חבר חלון קמפוס IL לקריאה חיה״ בצד ימין (או השתמש באפליקציית Windows לקריאת טקסט ו-DOM ישירה).")}
            </pre>
          </div>
        </div>
      )}

      {/* Collapsible Lesson Notes Drawer */}
      {notesOpen && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3 text-xs dark:border-amber-800/60 dark:bg-amber-950/25">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-black text-amber-950 dark:text-amber-200">
              <NotebookPen className="h-4 w-4 text-amber-600" />
              <span>פנקס שיעור אישי לצד קמפוס IL ({player}) — נשמר אוטומטית</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!lessonNotes.trim() || savingNotesToLib}
                onClick={() => void handleSaveNotesToSummaries()}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {savingNotesToLib ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                <span>שמור לספריית הסיכומים</span>
              </button>
              <button
                type="button"
                onClick={() => setNotesOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            value={lessonNotes}
            onChange={(e) => {
              const val = e.target.value;
              setLessonNotes(val);
              try {
                localStorage.setItem(notesKey, val);
              } catch {
                // ignore
              }
            }}
            placeholder="כתוב כאן נקודות חשובות מהסרטון או מהיחידה בקמפוס IL..."
            className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      )}

      {/* Main Split Studio: Right = Campus IL Browser, Left = Live AI Tutor */}
      <div className={`grid h-[calc(100vh-12.5rem)] min-h-[540px] gap-3 ${gridColsClass}`}>
        {/* Right Pane: Embedded Electron Campus IL Browser OR Web Live Window Mirror */}
        <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
          {hasElectronCampus ? (
            <>
              {/* Row 1: Navigation, URL & Zoom */}
              <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-900">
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
                  title="רענן עמוד"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCw className={`h-4 w-4 ${campusState.loading ? "animate-spin text-teal-600" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void navigateToPreset(CAMPUS_HOME_URL)}
                  title="דף הבית של קמפוס IL"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Home className="h-4 w-4" />
                </button>

                <form onSubmit={(e) => void handleNavigate(e)} className="flex min-w-0 flex-1 items-center">
                  <input
                    type="text"
                    dir="ltr"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    aria-label="כתובת דפדפן קמפוס IL"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />
                </form>

                {/* Zoom Controls */}
                <div className="hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 sm:inline-flex dark:border-slate-700 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => void handleZoom("out")}
                    title="הקטן תצוגה"
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleZoom("reset")}
                    title="אפס מרחק תצוגה (100%)"
                    className="px-1 text-[10px] font-extrabold text-slate-700 tabular-nums dark:text-slate-200 cursor-pointer"
                  >
                    {zoomPercent}%
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleZoom("in")}
                    title="הגדל תצוגה"
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>

                <a
                  href={campusState.url || CAMPUS_HOME_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="פתח עמוד זה בדפדפן חיצוני"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Row 2: Quick Campus IL Course Jumps & Personal Bookmarks */}
              <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-[#111b2e]">
                <button
                  type="button"
                  onClick={() => void navigateToPreset(CAMPUS_DASHBOARD_URL)}
                  className="shrink-0 rounded-lg border border-teal-200 bg-teal-50/80 px-2 py-0.5 font-extrabold text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 cursor-pointer"
                >
                  🏠 הקורסים שלי
                </button>
                <button
                  type="button"
                  onClick={() => void navigateToPreset(CAMPUS_CELL_COURSE_URL)}
                  className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2 py-0.5 font-extrabold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
                >
                  🧬 קורס התא (בגרות)
                </button>
                <button
                  type="button"
                  onClick={handleSaveBookmark}
                  title="שמור את העמוד הנוכחי בקמפוס IL כסימנייה מהירה"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50/80 px-2 py-0.5 font-extrabold text-amber-900 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  <span>שמור מיקום</span>
                </button>

                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => void navigateToPreset(bm.url)}
                      className="max-w-36 truncate hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                      title={bm.url}
                    >
                      ⭐ {bm.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBookmark(bm.id)}
                      title="הסר סימנייה"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              {/* Native WebContentsView Mount Target */}
              <div
                ref={paneRef}
                className="relative flex flex-1 items-center justify-center bg-slate-100/70 p-6 text-center text-xs text-slate-500 dark:bg-slate-950"
              >
                <div className="space-y-2">
                  <Globe className="mx-auto h-7 w-7 text-teal-600" />
                  <p className="font-bold">דפדפן קמפוס IL הפנימי פעיל כאן</p>
                  <p className="text-[11px]">ההתחברות והמיקום האחרון שלך נשמרים אוטומטית בין הפעלות.</p>
                </div>
              </div>
            </>
          ) : liveStreamActive ? (
            /* Web Live Shared Window Mirror */
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                <span className="flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>חלון קמפוס IL מחובר בשידור חי — כל שאלה משמאל קוראת את המסך אוטומטית!</span>
                </span>
                <button
                  type="button"
                  onClick={stopLiveWebMirror}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 cursor-pointer"
                >
                  <MonitorStop className="h-3.5 w-3.5" />
                  <span>נתק שיתוף</span>
                </button>
              </div>
              <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-slate-950 p-2">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="max-h-full max-w-full rounded-xl object-contain"
                />
              </div>
            </div>
          ) : (
            /* Web Mode Onboarding Card */
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-700 dark:text-teal-300">
                <MonitorPlay className="h-8 w-8" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  חבר את חלון קמפוס IL לקריאת AI חיה ואוטומטית
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  באפליקציית השולחן ל-Windows דפדפן קמפוס IL פתוח ממש כאן בפנים עם קריאת טקסט ושאלות ישירה. בדפדפן רגיל, פתח את קמפוס IL בלשונית ליד ולחץ <strong>״חבר חלון לקריאה חיה״</strong> פעם אחת — ומאותו רגע ה-AI יראה את העמוד בכל שאלה שתשאל!
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void startLiveWebMirror()}
                  className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black shadow-sm cursor-pointer"
                >
                  <MonitorPlay className="h-4 w-4" />
                  <span>חבר חלון קמפוס IL לקריאה חיה</span>
                </button>
                <a
                  href={CAMPUS_CELL_COURSE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>פתח קורס התא בקמפוס IL</span>
                </a>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    void runSmartBrowserAction(
                      "single-shot",
                      "נתח בבקשה את השאלה המופיעה בצילום המסך (כולל גרף או טבלה אם יש), הסבר את המנגנון הביולוגי לפי מחוון 043381 ותן תשובה ברורה.",
                      { mode: "full" }
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>צילום חד-פעמי מהיר</span>
                </button>
              </div>
              <Link
                href="/download"
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/35 dark:text-indigo-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>הורד את אפליקציית Windows (עם דפדפן קמפוס IL מובנה + קריאת שאלות אוטומטית!)</span>
              </Link>
            </div>
          )}
        </div>

        {/* Left Pane: AI Tutor wired to liveBrowserReader */}
        {layout !== "full_browser" && (
          <div className="h-full min-h-0 min-w-0">
            <TutorModule
              aiConfigured={aiConfigured}
              onQuestionSaved={onQuestionSaved}
              player={player}
              units={units}
              playerStage={playerStage}
              onJumpToContent={onJumpToContent}
              defaultHideSidebar
              compactBrowserMode
              liveBrowserReader={autoReadEnabled ? () => readBrowserNow(true, false) : undefined}
              incomingPrompt={incomingPrompt}
              onConsumeIncomingPrompt={() => setIncomingPrompt(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
