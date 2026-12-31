"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import {
  Home,
  Globe,
  BrainCircuit,
  BookOpenText,
  MessageSquareCode,
  MessagesSquare,
  Settings,
  Sun,
  Moon,
  Lock,
  Search,
  Maximize2,
  Minimize2,
  Megaphone,
  HelpCircle,
  WifiOff,
  ChevronDown,
  UserCheck,
  Volume2,
  VolumeX,
  BookMarked,
  ArrowUp,
  Share2,
  Compass,
  MapPin,
  LogOut,
  Download,
} from "lucide-react";
import { BootstrapData, LiveRoom, NavTab, PlayerStageEntry } from "@/types/app";
import { getAiEngine, hasPersonalApiKey, isPuterSignedIn } from "@/lib/ai-client";
import { isEffectsMuted, launchSubtleConfetti, setEffectsMuted } from "@/lib/confetti";
import { getWelcomeEasterEgg, isDavidLalu } from "@/lib/easter-eggs";
import { getDir, getLocale, getNavLabels, isEnglishPlayer, isSimpleModePlayer, tr } from "@/lib/i18n";
import { checkAndRunAppUpdate, refreshWebAppSafely } from "@/lib/app-updater";
import GroupLoginScreen, { LoginStageSelection } from "./GroupLoginScreen";
import InteractiveTourOverlay, { isInteractiveTourDismissed } from "./InteractiveTourOverlay";
import HomeTab from "./HomeTab";
import HeaderDateBadge from "./HeaderDateBadge";
import HeaderFocusTimerPill from "./HeaderFocusTimerPill";
import ErrorBoundary from "./ErrorBoundary";
import FloatingToolbox from "./FloatingToolbox";
import { ModalLoadingSkeleton, TabLoadingSkeleton } from "./TabSkeleton";
import type { PracticeLaunchConfig } from "./PracticeHub";
import { computeStudentProgress, emitProgressChanged, PROGRESS_CHANGED_EVENT } from "@/lib/progress";
import { dedupFetchJson, readCache } from "@/lib/client-cache";
import { useUiFeedback } from "./UiFeedback";

const CampusIlAiWorkspace = dynamic(() => import("./CampusIlAiWorkspace"), {
  loading: () => <TabLoadingSkeleton label="טוען דפדפן קמפוס IL + מורה AI חי..." />,
});
const PracticeHub = dynamic(() => import("./PracticeHub"), {
  loading: () => <TabLoadingSkeleton label="טוען מרכז תרגול ובגרויות..." />,
});
const SummariesModule = dynamic(() => import("./SummariesModule"), {
  loading: () => <TabLoadingSkeleton label="טוען ספריית 80 סיכומים..." />,
});
const TutorAndLabsTab = dynamic(() => import("./TutorAndLabsTab"), {
  loading: () => <TabLoadingSkeleton label="טוען מורה AI ומעבדות וירטואליות..." />,
});
const GroupChatTab = dynamic(() => import("./GroupChatTab"), {
  loading: () => <TabLoadingSkeleton label="טוען חברותא חיה וצ׳אט..." />,
});
const SettingsModal = dynamic(() => import("./SettingsModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען הגדרות..." />,
});
const AdminPanel = dynamic(() => import("./AdminPanel"), {
  loading: () => <ModalLoadingSkeleton label="טוען פאנל ניהול..." />,
});
const QuickSearchModal = dynamic(() => import("./QuickSearchModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען מנוע חיפוש..." />,
});
const WelcomeTourModal = dynamic(() => import("./WelcomeTourModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען מדריך המפקדה..." />,
});
const PersonalPinModal = dynamic(() => import("./PersonalPinModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען קוד אישי..." />,
});
const WhatsNewModal349 = dynamic(() => import("./WhatsNewModal349"), {
  loading: () => <ModalLoadingSkeleton label="טוען מה חדש..." />,
});
const GlossaryDrawerModal = dynamic(
  () => import("./ScratchpadAndGlossary").then((m) => ({ default: m.GlossaryDrawerModal })),
  { loading: () => <ModalLoadingSkeleton label="טוען מילון מושגים..." /> }
);
const ChangelogAndHelpModal = dynamic(
  () => import("./ScratchpadAndGlossary").then((m) => ({ default: m.ChangelogAndHelpModal })),
  { loading: () => <ModalLoadingSkeleton label="טוען קיצורי מקלדת..." /> }
);

interface BiologyCommandCenterProps {
  initialData: BootstrapData;
}

const AVATAR_COLORS = [
  "bg-teal-600",
  "bg-indigo-600",
  "bg-emerald-600",
  "bg-sky-600",
  "bg-violet-600",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2);
}

export default function BiologyCommandCenter({ initialData }: BiologyCommandCenterProps) {
  const { toast, confirm } = useUiFeedback();
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [player, setPlayer] = useState<string>(initialData.player);
  const [data, setData] = useState<BootstrapData>(initialData);
  const [darkMode, setDarkMode] = useState(false);
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg" | "xl">("md");
  const [whatsNew349Open, setWhatsNew349Open] = useState(false);
  const [pinModal, setPinModal] = useState<{
    mode: "setup" | "verify";
    targetPlayer: string;
    stageSelection?: LoginStageSelection;
    fromLogin?: boolean;
    reasonMessage?: string;
    allowCancel?: boolean;
  } | null>(null);
  const [pendingWebUpdate, setPendingWebUpdate] = useState<string | null>(null);
  const [preLockWarning, setPreLockWarning] = useState(false);
  const [autoUpdateSecs, setAutoUpdateSecs] = useState<number | null>(null);
  const [fxMuted, setFxMuted] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");

  // One-time Group Login & explicit identity check (protected by 30-min session timeout!)
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [loggedIn, setLoggedIn] = useState<boolean>(false);

  // Practice launch handoff
  const [practiceLaunch, setPracticeLaunch] = useState<PracticeLaunchConfig | null>(null);

  // Modals, Tour, Profile Popover
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [interactiveTourOpen, setInteractiveTourOpen] = useState(false);
  const [tourInitialStep, setTourInitialStep] = useState(0);
  const [, setLocaleTick] = useState(0);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  // Local stage cache (protects saved stages across offline sessions and serverless cold-starts)
  const [localStages, setLocalStages] = useState<Record<string, PlayerStageEntry>>({});
  const restoredStageToServerRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onLocaleChanged = () => setLocaleTick((v) => v + 1);
    window.addEventListener("biohq-locale-changed", onLocaleChanged);
    return () => window.removeEventListener("biohq-locale-changed", onLocaleChanged);
  }, []);

  const en = isEnglishPlayer(player);
  const simpleMode = isSimpleModePlayer(player);
  const t = useCallback((he: string, enText: string) => tr(player, he, enText), [player]);
  const sessionTimeoutMs = Math.max(5, data.sessionTimeoutMinutes || 30) * 60_000;

  const markUserActive = useCallback((targetPlayer: string) => {
    if (!targetPlayer) return;
    try {
      localStorage.setItem(`biohq_last_active_at_${targetPlayer}`, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const openGuideAt = useCallback((initialStep = 0) => {
    setTourInitialStep(initialStep);
    setTourOpen(true);
  }, []);

  const mergedPlayerStages = useMemo(() => {
    const merged: Record<string, PlayerStageEntry> = { ...(data.playerStages || {}) };
    for (const [name, localEntry] of Object.entries(localStages)) {
      if (!localEntry?.stageText) continue;
      const serverEntry = merged[name];
      if (!serverEntry || (localEntry.updatedAt && (!serverEntry.updatedAt || localEntry.updatedAt > serverEntry.updatedAt))) {
        merged[name] = localEntry;
      }
    }
    return merged;
  }, [data.playerStages, localStages]);

  const effectiveData = useMemo<BootstrapData>(
    () => ({
      ...data,
      playerStage: mergedPlayerStages[player] || null,
      playerStages: mergedPlayerStages,
    }),
    [data, mergedPlayerStages, player]
  );

  const [, startTabTransition] = useTransition();
  const bootstrapEtagRef = useRef<Record<string, string>>({});

  const selectTab = useCallback(
    (tab: NavTab) => {
      if (tab !== "browser") {
        setBrowserFullscreen(false);
        if (typeof window !== "undefined") {
          void window.bioDesktop?.campus?.hide().catch(() => undefined);
          void window.bioDesktop?.toggleFullscreen?.(false).catch(() => undefined);
        }
      }
      startTabTransition(() => {
        setActiveTab(tab);
      });
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: tab === "browser" ? ("instant" as ScrollBehavior) : "smooth" });
      }
      try {
        localStorage.setItem(`biohq_active_tab_${player}`, tab);
      } catch {
        // ignore
      }
    },
    [player]
  );

  // Real AI status indicator dot: "ready" (green), "amber" (Puter 1-click), "missing" (red)
  const [aiStatus, setAiStatus] = useState<"ready" | "amber" | "missing">("amber");

  // Unread Group Chat counter
  const [unreadChat, setUnreadChat] = useState(0);
  const lastSeenChatIdRef = useRef<string>("");

  const sc = data.siteConfig;

  const navLabels = getNavLabels(player);
  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: "home", label: navLabels.home.label, shortLabel: navLabels.home.short, icon: Home },
    { id: "browser", label: navLabels.browser.label, shortLabel: navLabels.browser.short, icon: Globe, badge: navLabels.browser.badge },
    { id: "practice", label: navLabels.practice.label, shortLabel: navLabels.practice.short, icon: BrainCircuit },
    { id: "summaries", label: navLabels.summaries.label, shortLabel: navLabels.summaries.short, icon: BookOpenText },
    {
      id: "tutor",
      label: sc.featureFlags.labs ? navLabels.tutor.label : navLabels.tutor.labelNoLabs,
      shortLabel: navLabels.tutor.short,
      icon: MessageSquareCode,
    },
    ...(sc.featureFlags.chat
      ? [{ id: "chat" as const, label: navLabels.chat.label, shortLabel: navLabels.chat.short, icon: MessagesSquare }]
      : []),
  ];

  // Dynamically switch HTML dir/lang for David Lalu (full English LTR) vs Hebrew RTL
  useEffect(() => {
    document.documentElement.lang = getLocale(player);
    document.documentElement.dir = getDir(player);
  }, [player]);

  const refreshAiStatus = useCallback(async () => {
    try {
      const eng = getAiEngine(sc.defaultAiEngine);
      if (eng === "puter") {
        const signed = await isPuterSignedIn();
        setAiStatus(signed ? "ready" : "amber");
        return;
      }
      if (hasPersonalApiKey(eng)) {
        setAiStatus("ready");
        return;
      }
      const cached = readCache<{ hasGroqKey?: boolean; hasKey?: boolean }>("settings_v1", 60_000);
      const j =
        cached ||
        (await dedupFetchJson<{ hasGroqKey?: boolean; hasKey?: boolean }>("/api/settings", {
          cacheKey: "settings_v1",
        }));
      const has = eng === "groq" ? Boolean(j.hasGroqKey) : Boolean(j.hasKey);
      setAiStatus(has ? "ready" : "missing");
    } catch {
      setAiStatus("amber");
    }
  }, [sc.defaultAiEngine]);

  const fetchBootstrap = useCallback(async (targetPlayer: string) => {
    try {
      const headers: Record<string, string> = {};
      const prevEtag = bootstrapEtagRef.current[targetPlayer];
      if (prevEtag) headers["If-None-Match"] = prevEtag;
      const res = await fetch(`/api/bootstrap?player=${encodeURIComponent(targetPlayer)}`, {
        cache: "no-store",
        headers,
      });
      const stamp = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
      if (res.status === 304) {
        setLastSyncedAt(stamp);
        return;
      }
      if (!res.ok) return;
      const nextEtag = res.headers.get("etag");
      if (nextEtag) bootstrapEtagRef.current[targetPlayer] = nextEtag;
      const json: BootstrapData = await res.json();
      setData(json);
      setLastSyncedAt(stamp);
      if (json.siteConfig?.version && json.siteConfig.version !== initialData.siteConfig.version) {
        setPendingWebUpdate(json.siteConfig.version);
      }
    } catch {
      // keep existing state when offline
    }
  }, [initialData.siteConfig.version]);

  // Apply global CSS accent variable whenever siteConfig.accentColor changes
  useEffect(() => {
    document.documentElement.setAttribute("data-accent", sc.accentColor || "teal");
  }, [sc.accentColor]);

  // Initial client hydration, 30-min session timeout check & Welcome Tour
  useEffect(() => {
    try {
      setDarkMode(document.documentElement.classList.contains("dark"));
      const savedScale = localStorage.getItem("biohq_font_scale") as "sm" | "md" | "lg" | "xl" | null;
      if (savedScale === "sm" || savedScale === "md" || savedScale === "lg" || savedScale === "xl") {
        setFontScale(savedScale);
        document.documentElement.setAttribute("data-font-scale", savedScale);
      }
      if (localStorage.getItem("biohq_seen_4_0_0") !== "1") {
        setWhatsNew349Open(true);
      }
      setFxMuted(isEffectsMuted());

      // Load any locally saved stages so they are preserved permanently even after serverless cold-starts
      const cachedStages: Record<string, PlayerStageEntry> = {};
      for (const pName of initialData.players) {
        try {
          const raw = localStorage.getItem(`biohq_player_stage_${pName}`);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<PlayerStageEntry>;
            if (parsed?.stageText) {
              cachedStages[pName] = {
                stageText: String(parsed.stageText),
                subchapterId: parsed.subchapterId,
                unitId: parsed.unitId,
                courseId: parsed.courseId,
                updatedAt: parsed.updatedAt || new Date().toISOString(),
              };
            }
          }
        } catch {
          // ignore
        }
      }
      if (Object.keys(cachedStages).length > 0) {
        setLocalStages(cachedStages);
      }

      const savedAuth = localStorage.getItem("biohq_group_auth_v2") === "1";
      const savedPlayer = localStorage.getItem("biohq_player");
      const hasValidSavedPlayer = Boolean(savedPlayer && initialData.players.includes(savedPlayer));
      const timeoutMsInit = Math.max(5, initialData.sessionTimeoutMinutes || 30) * 60_000;

      if (hasValidSavedPlayer && (!initialData.pinEnabled || savedAuth)) {
        const target = savedPlayer!;
        const hasPersonalPin = Boolean(initialData.hasPinByPlayer?.[target]);
        const lastActiveRaw = Number(localStorage.getItem(`biohq_last_active_at_${target}`) || "0");
        const isLocallyExpired = !lastActiveRaw || Date.now() - lastActiveRaw > timeoutMsInit;

        setPlayer(target);
        if (hasPersonalPin && isLocallyExpired) {
          // Require fresh PIN entry after >30 min away even on the same device!
          setLoggedIn(false);
          setPinModal({
            mode: "verify",
            targetPlayer: target,
            fromLogin: true,
            allowCancel: true,
            reasonMessage: isEnglishPlayer(target)
              ? `For your security, please re-enter your PIN (more than ${Math.round(timeoutMsInit / 60_000)} min since your last session).`
              : `לשמירה על הפרטיות והאבטחה, נא להזין שוב את הקוד האישי (עברו מעל ${Math.round(timeoutMsInit / 60_000)} דק׳ מאז הפעם האחרונה).`,
          });
        } else {
          setLoggedIn(true);
          markUserActive(target);
          if (target !== initialData.player) void fetchBootstrap(target);
          if (isSimpleModePlayer(target)) {
            if (!isInteractiveTourDismissed(target)) {
              setInteractiveTourOpen(true);
            }
          } else if (localStorage.getItem(`biohq_tour_seen_v4_0_0_${target}`) !== "1") {
            setTourInitialStep(0);
            setTourOpen(true);
            localStorage.setItem(`biohq_tour_seen_v4_0_0_${target}`, "1");
          }
          // Verify signed HttpOnly cookie with server when online (catches force-logout epoch)
          if (hasPersonalPin && navigator.onLine) {
            void fetch("/api/user-pin?action=session", { cache: "no-store" })
              .then((r) => (r.ok ? r.json() : null))
              .then((sess) => {
                if (sess && (!sess.authenticated || (sess.playerName && sess.playerName !== target))) {
                  setLoggedIn(false);
                  setPinModal({
                    mode: "verify",
                    targetPlayer: target,
                    fromLogin: true,
                    allowCancel: true,
                    reasonMessage: isEnglishPlayer(target)
                      ? "Your secure session expired. Please re-enter your personal PIN."
                      : "תוקף ההתחברות המאובטחת פג — נא להזין שוב את הקוד האישי.",
                  });
                }
              })
              .catch(() => undefined);
          }
        }
      } else {
        setLoggedIn(false);
      }
      lastSeenChatIdRef.current = localStorage.getItem("biohq_last_chat_id") || "";
    } catch {
      setLoggedIn(false);
    } finally {
      setAuthChecked(true);
    }
    void refreshAiStatus();
  }, [fetchBootstrap, initialData.hasPinByPlayer, initialData.pinEnabled, initialData.player, initialData.players, initialData.sessionTimeoutMinutes, markUserActive, refreshAiStatus]);

  // One-time celebration toast when app auto-updates to a newer version
  useEffect(() => {
    try {
      const prevVer = localStorage.getItem("biohq_last_seen_ver");
      if (prevVer !== sc.version) {
        localStorage.setItem("biohq_last_seen_ver", sc.version);
        if (prevVer) {
          toast(
            en
              ? `Auto-updated to v${sc.version}! New: Focus Timer (25/45/5) in the top bar.`
              : `העדכון האוטומטי הצליח — אתה ב-v${sc.version}! 🎉 נוסף טיימר מיקוד קבוע (25/45/5) בסרגל העליון.`,
            "success"
          );
        }
      }
    } catch {
      // ignore storage error
    }
  }, [sc.version, en, toast]);

  // Keep global AI status dot in sync when user connects via any PuterConnectBanner
  useEffect(() => {
    const onAiUpdated = () => void refreshAiStatus();
    window.addEventListener("biohq-ai-updated", onAiUpdated);
    return () => window.removeEventListener("biohq-ai-updated", onAiUpdated);
  }, [refreshAiStatus]);

  // If the server lost an ephemeral stage (e.g. serverless cold-start without Supabase), silently restore it
  useEffect(() => {
    if (!loggedIn || !player) return;
    const localStage = localStages[player];
    const serverStage = data.playerStages?.[player];
    if (!localStage?.stageText) return;
    if (serverStage?.stageText === localStage.stageText) return;
    if (serverStage?.updatedAt && localStage.updatedAt && serverStage.updatedAt >= localStage.updatedAt) return;
    const syncKey = `${player}|${localStage.stageText}`;
    if (restoredStageToServerRef.current.has(syncKey)) return;
    restoredStageToServerRef.current.add(syncKey);

    void fetch("/api/player-stage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: player,
        stageText: localStage.stageText,
        syncSubchapters: false,
      }),
    }).catch(() => undefined);
  }, [loggedIn, player, localStages, data.playerStages]);

  // Show Back-to-Top button after scrolling
  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Offline / Online detector + live pending IndexedDB sync counter
  useEffect(() => {
    setIsOffline(!navigator.onLine);
    void import("@/lib/offline-db")
      .then((m) => m.getPendingQueueCount())
      .then((c) => setPendingSyncCount(c))
      .catch(() => undefined);

    const goOff = () => setIsOffline(true);
    const goOn = () => setIsOffline(false);
    const onQueueStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ pending?: number }>).detail;
      if (typeof detail?.pending === "number") setPendingSyncCount(detail.pending);
    };
    window.addEventListener("offline", goOff);
    window.addEventListener("online", goOn);
    window.addEventListener("biohq-offline-status", onQueueStatus);
    return () => {
      window.removeEventListener("offline", goOff);
      window.removeEventListener("online", goOn);
      window.removeEventListener("biohq-offline-status", onQueueStatus);
    };
  }, []);

  // Close profile menu on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // Poll chat lightly for unread badge when on other tabs (skip when chat tab owns polling)
  useEffect(() => {
    if (!loggedIn || !sc.featureFlags.chat || activeTab === "chat") return;
    const poll = async () => {
      try {
        const j = await dedupFetchJson<{ messages?: Array<{ id: string; playerName: string }> }>("/api/chat", {
          cacheKey: "chat_messages_v1",
        });
        const msgs = j.messages || [];
        if (msgs.length === 0) return;
        const newest = msgs[msgs.length - 1];
        const seenId = lastSeenChatIdRef.current;
        if (!seenId) {
          lastSeenChatIdRef.current = newest.id;
          return;
        }
        const seenIdx = msgs.findIndex((m) => m.id === seenId);
        const newOnes = seenIdx >= 0 ? msgs.slice(seenIdx + 1) : [newest];
        const fromOthers = newOnes.filter((m) => m.playerName !== player).length;
        setUnreadChat(fromOthers);
      } catch {
        // ignore offline
      }
    };
    const kickoff = window.setTimeout(() => void poll(), 2500);
    const t = window.setInterval(() => void poll(), 25000);
    return () => {
      window.clearTimeout(kickoff);
      window.clearInterval(t);
    };
  }, [activeTab, loggedIn, player, sc.featureFlags.chat]);

  // Clear unread counter on entering chat tab
  useEffect(() => {
    if (activeTab === "chat") {
      setUnreadChat(0);
    }
  }, [activeTab]);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+M, Alt+Z, Alt+1..5, ?, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl &&
        (targetEl.tagName === "INPUT" ||
          targetEl.tagName === "TEXTAREA" ||
          targetEl.tagName === "SELECT" ||
          targetEl.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K" || e.key === "ל")) {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && (e.key === "m" || e.key === "M" || e.key === "צ")) {
        e.preventDefault();
        setAdminOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && (e.key === "l" || e.key === "L" || e.key === "ך")) {
        e.preventDefault();
        handleReturnToLogin();
      } else if (e.altKey && (e.key === "z" || e.key === "Z" || e.key === "ז")) {
        e.preventDefault();
        setZenMode((v) => !v);
      } else if (e.altKey && e.key >= "1" && e.key <= "6") {
        const idx = Number(e.key) - 1;
        const target = navItems[idx];
        if (target) {
          e.preventDefault();
          selectTab(target.id);
        }
      } else if (e.key === "?" && !isTyping) {
        e.preventDefault();
        setChangelogOpen((v) => !v);
      } else if ((e.key === "f" || e.key === "F" || e.key === "כ") && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setZenMode((v) => !v);
      } else if (e.key === "Escape") {
        setProfileMenuOpen(false);
        setTourOpen(false);
        setGlossaryOpen(false);
        setChangelogOpen(false);
        setWhatsNew349Open(false);
        setSettingsOpen(false);
        setSearchOpen(false);
        setAdminOpen(false);
        setPinModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleShareToFriends = async () => {
    setProfileMenuOpen(false);
    const appUrl = typeof window !== "undefined" ? window.location.origin : "";
    const msg = `היי! מוזמנים להצטרף אליי ל"${sc.title}" — מערכת הלמידה שלנו לבגרות 5 יח״ל בביולוגיה (שאלון 043381 + קמפוס IL): ${appUrl}`;
    try {
      await navigator.clipboard.writeText(msg);
      toast("הזמנת WhatsApp וקישור האתר הועתקו! אפשר להדביק ולשלוח לחברים.", "success");
    } catch {
      toast(`העתק ושלח לחברים: ${appUrl}`, "info");
    }
  };

  const toggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("biohq_theme", next ? "dark" : "light");
    } catch {}
    if (next) {
      toast(
        isDavidLalu(player)
          ? "דוד לאלו עבר למצב חוקר לילי 🧬"
          : "עברת לתגובת חושך (אבל המוח עדיין פעיל) 🌙",
        "info"
      );
    } else {
      toast("ברוך הבא לשלב האור ☀️ — זמן לייצר ATP", "info");
    }
  };

  // Konami code Easter egg (↑ ↑ ↓ ↓ ← → ← → b a)
  useEffect(() => {
    const seq = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
    let pos = 0;
    const onKonami = (e: KeyboardEvent) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === seq[pos]) {
        pos += 1;
        if (pos === seq.length) {
          pos = 0;
          launchSubtleConfetti();
          toast("קוד סודי הופעל! שיא ATP לכל החדר 🧬⚡", "success");
        }
      } else {
        pos = k === seq[0] ? 1 : 0;
      }
    };
    window.addEventListener("keydown", onKonami);
    return () => window.removeEventListener("keydown", onKonami);
  }, [toast]);

  // Welcome Easter egg (including David Lalu Gefilte line, late night, Friday G0)
  const welcomeEggShownForRef = useRef<string>("");
  useEffect(() => {
    if (!loggedIn || !player) return;
    if (welcomeEggShownForRef.current === player) return;
    welcomeEggShownForRef.current = player;
    const msg = getWelcomeEasterEgg(player);
    if (msg) {
      const t = window.setTimeout(() => toast(msg, "info"), 1100);
      return () => window.clearTimeout(t);
    }
  }, [loggedIn, player, toast]);

  const changeFontScale = (next: "sm" | "md" | "lg" | "xl") => {
    setFontScale(next);
    document.documentElement.setAttribute("data-font-scale", next);
    try {
      localStorage.setItem("biohq_font_scale", next);
    } catch {}
  };

  const toggleMuteFx = () => {
    const next = !fxMuted;
    setFxMuted(next);
    setEffectsMuted(next);
    toast(next ? "צלילים ואפקטים הושתקו" : "צלילים ואפקטים הופעלו", "info");
  };

  useEffect(() => {
    const onGlobalProgress = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      if (detail?.reason === "bootstrap_refresh") return;
      void fetchBootstrap(player);
    };
    window.addEventListener(PROGRESS_CHANGED_EVENT, onGlobalProgress);
    return () => window.removeEventListener(PROGRESS_CHANGED_EVENT, onGlobalProgress);
  }, [fetchBootstrap, player]);

  const completeSwitchPlayer = async (name: string, promptSetupIfMissing: boolean) => {
    setPlayer(name);
    markUserActive(name);
    welcomeEggShownForRef.current = "";
    try {
      localStorage.setItem("biohq_player", name);
    } catch {}
    await fetchBootstrap(name);
    toast(
      isEnglishPlayer(name) ? `Switched profile to ${name}` : `הוחלף משתמש ל-${name}`,
      "success"
    );
    if (promptSetupIfMissing) {
      setPinModal({ mode: "setup", targetPlayer: name });
    }
  };

  const handleSelectPlayerWithConfirm = async (name: string) => {
    if (name === player) return;
    setProfileMenuOpen(false);
    const hasPin = Boolean(effectiveData.hasPinByPlayer?.[name]);
    if (hasPin) {
      setPinModal({ mode: "verify", targetPlayer: name });
      return;
    }
    const ok = await confirm({
      title: "החלפת משתמש פעיל",
      message: `האם לעבור לפרופיל של ${name}? (${name} עדיין לא הגדיר קוד אישי — ייפתח חלון לבחירת קוד.)`,
      confirmLabel: `עבור אל ${name}`,
    });
    if (!ok) return;
    await completeSwitchPlayer(name, true);
  };

  const savePlayerStage = useCallback(
    async (targetPlayer: string, stageText: string, syncSubchapters: boolean) => {
      const res = await fetch("/api/player-stage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName: targetPlayer, stageText, syncSubchapters }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "שגיאה בשמירת השלב האישי.");
      if (json.stage) {
        const saved: PlayerStageEntry = json.stage;
        setLocalStages((prev) => ({ ...prev, [targetPlayer]: saved }));
        try {
          localStorage.setItem(`biohq_player_stage_${targetPlayer}`, JSON.stringify(saved));
        } catch {
          // ignore
        }
      }
      await fetchBootstrap(targetPlayer);
      emitProgressChanged({ player: targetPlayer, reason: "stage_saved" });
    },
    [fetchBootstrap]
  );

  const finalizeLogin = async (chosenPlayer: string, stageSelection?: LoginStageSelection, openPinSetup = false) => {
    try {
      localStorage.setItem("biohq_group_auth_v2", "1");
      localStorage.setItem("biohq_player", chosenPlayer);
      markUserActive(chosenPlayer);
      if (isSimpleModePlayer(chosenPlayer)) {
        if (!isInteractiveTourDismissed(chosenPlayer)) {
          setInteractiveTourOpen(true);
        }
      } else if (localStorage.getItem(`biohq_tour_seen_v4_0_0_${chosenPlayer}`) !== "1") {
        setTourInitialStep(0);
        setTourOpen(true);
        localStorage.setItem(`biohq_tour_seen_v4_0_0_${chosenPlayer}`, "1");
      }
    } catch {}
    setLoggedIn(true);
    setPlayer(chosenPlayer);

    if (stageSelection?.stageText) {
      try {
        await savePlayerStage(chosenPlayer, stageSelection.stageText, stageSelection.syncSubchapters);
        toast(
          isEnglishPlayer(chosenPlayer)
            ? `Welcome ${chosenPlayer}! Your stage (${stageSelection.stageText}) is saved.`
            : `ברוך הבא ${chosenPlayer}! השלב שלך (${stageSelection.stageText}) נשמר לתמיד.`,
          "success"
        );
      } catch {
        await fetchBootstrap(chosenPlayer);
      }
    } else {
      await fetchBootstrap(chosenPlayer);
    }
    if (openPinSetup) {
      setPinModal({ mode: "setup", targetPlayer: chosenPlayer });
    }
  };

  const handleGroupLoginSuccess = async (chosenPlayer: string, stageSelection?: LoginStageSelection) => {
    const hasPin = Boolean(effectiveData.hasPinByPlayer?.[chosenPlayer]);
    if (hasPin) {
      setPinModal({ mode: "verify", targetPlayer: chosenPlayer, stageSelection, fromLogin: true });
      return;
    }
    await finalizeLogin(chosenPlayer, stageSelection, true);
  };

  const handleReturnToLogin = () => {
    setProfileMenuOpen(false);
    setPreLockWarning(false);
    try {
      localStorage.removeItem(`biohq_last_active_at_${player}`);
      const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("biohq-auth") : null;
      bc?.postMessage({
        type: "lock",
        player,
        reasonHe: "התנתקת מהפרופיל — יש להזין סיסמה כדי להיכנס שוב.",
        reasonEn: "You signed out — please re-enter your PIN to continue.",
      });
      bc?.close();
    } catch {
      // ignore
    }
    void fetch("/api/user-pin", { method: "DELETE" }).catch(() => undefined);
    setLoggedIn(false);
  };

  // Enforce 30-min session timeout across ALL tabs via BroadcastChannel + 2-min warning + 5-min sliding cookie heartbeat
  useEffect(() => {
    if (!loggedIn || !player) return;
    const hasPersonalPin = Boolean(effectiveData.hasPinByPlayer?.[player]);
    let sharedPcEnabled = false;
    try {
      sharedPcEnabled = localStorage.getItem(`biohq_shared_pc_${player}`) === "1";
    } catch {
      sharedPcEnabled = false;
    }

    const syncFromEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ player?: string; sharedPcMode?: boolean }>).detail;
      if (detail?.player === player && typeof detail.sharedPcMode === "boolean") {
        sharedPcEnabled = detail.sharedPcMode;
      }
    };

    const effectiveTimeoutMs = sharedPcEnabled ? Math.min(sessionTimeoutMs, 15 * 60_000) : sessionTimeoutMs;
    const warnBeforeMs = Math.min(2 * 60_000, Math.floor(effectiveTimeoutMs * 0.25));
    const lastHeartbeatRef = { current: Date.now() };
    let idleTimer: number | undefined;
    let warnTimer: number | undefined;
    let authChannel: BroadcastChannel | null = null;

    const lockNow = async (reasonHe: string, reasonEn: string, broadcast = true) => {
      setPreLockWarning(false);
      try {
        const { flushAllCloudSaves } = await import("@/lib/cloud-sync");
        await flushAllCloudSaves();
      } catch {
        // ignore
      }
      try {
        sessionStorage.removeItem("biohq_admin_token");
      } catch {
        // ignore
      }
      if (broadcast && authChannel) {
        try {
          authChannel.postMessage({ type: "lock", player, reasonHe, reasonEn });
        } catch {
          // ignore
        }
      }
      void fetch("/api/admin/login", { method: "DELETE" }).catch(() => undefined);
      setAdminOpen(false);
      setSettingsOpen(false);
      setProfileMenuOpen(false);
      setLoggedIn(false);
      if (hasPersonalPin) {
        setPinModal({
          mode: "verify",
          targetPlayer: player,
          fromLogin: true,
          allowCancel: true,
          reasonMessage: isEnglishPlayer(player) ? reasonEn : reasonHe,
        });
      }
      toast(isEnglishPlayer(player) ? reasonEn : reasonHe, "info");
    };

    const scheduleTimers = () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      if (warnTimer) window.clearTimeout(warnTimer);
      if (hasPersonalPin || sharedPcEnabled) {
        warnTimer = window.setTimeout(() => {
          setPreLockWarning(true);
        }, Math.max(5_000, effectiveTimeoutMs - warnBeforeMs));
        idleTimer = window.setTimeout(() => {
          void lockNow(
            `הפרופיל ננעל אוטומטית לאחר ${Math.round(effectiveTimeoutMs / 60_000)} דקות ללא פעילות (כל הטיוטות נשמרו).`,
            `Profile auto-locked after ${Math.round(effectiveTimeoutMs / 60_000)} min of inactivity (all drafts saved).`
          );
        }, effectiveTimeoutMs);
      }
    };

    const recordActivity = (broadcast = true) => {
      setPreLockWarning(false);
      markUserActive(player);
      scheduleTimers();
      if (broadcast && authChannel) {
        try {
          authChannel.postMessage({ type: "active", player, at: Date.now() });
        } catch {
          // ignore
        }
      }

      // Gentle sliding refresh of signed HttpOnly cookie every 5 minutes while actively studying
      if (hasPersonalPin && navigator.onLine && Date.now() - lastHeartbeatRef.current > 5 * 60_000) {
        lastHeartbeatRef.current = Date.now();
        void fetch("/api/user-pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "touch_session" }),
        })
          .then((r) => {
            if (r.status === 401) {
              void lockNow(
                "תוקף ההתחברות המאובטחת פג — נא להזין שוב את הסיסמה האישית.",
                "Your secure session expired — please re-enter your personal PIN."
              );
            }
          })
          .catch(() => undefined);
      }
    };

    if (typeof BroadcastChannel !== "undefined") {
      try {
        authChannel = new BroadcastChannel("biohq-auth");
        authChannel.onmessage = (ev: MessageEvent<{ type?: string; player?: string; reasonHe?: string; reasonEn?: string }>) => {
          const msg = ev.data;
          if (!msg || msg.player !== player) return;
          if (msg.type === "lock") {
            void lockNow(
              msg.reasonHe || "הפרופיל ננעל מטאב אחר — נא להזין שוב את הקוד האישי.",
              msg.reasonEn || "Profile locked from another tab — please re-enter your PIN.",
              false
            );
          } else if (msg.type === "active") {
            setPreLockWarning(false);
            lastHeartbeatRef.current = Date.now();
            scheduleTimers();
          }
        };
      } catch {
        authChannel = null;
      }
    }

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") {
        markUserActive(player);
        return;
      }
      const lastActive = Number(localStorage.getItem(`biohq_last_active_at_${player}`) || "0");
      if ((hasPersonalPin || sharedPcEnabled) && lastActive && Date.now() - lastActive > effectiveTimeoutMs) {
        void lockNow(
          `עברו מעל ${Math.round(effectiveTimeoutMs / 60_000)} דקות מאז היציאה — יש להזין שוב את הסיסמה האישית.`,
          `More than ${Math.round(effectiveTimeoutMs / 60_000)} min have passed since you left — please re-enter your PIN.`
        );
      } else {
        recordActivity(true);
      }
      // Also quietly check for a newer live web version on tab return
      if (navigator.onLine) void fetchBootstrap(player);
    };

    const onPageExit = () => markUserActive(player);
    const onPointer = () => recordActivity(true);

    const events = ["pointerdown", "keydown", "scroll"];
    for (const ev of events) window.addEventListener(ev, onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("pagehide", onPageExit);
    window.addEventListener("beforeunload", onPageExit);
    window.addEventListener("biohq-privacy-changed", syncFromEvent);
    recordActivity(false);

    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      if (warnTimer) window.clearTimeout(warnTimer);
      if (authChannel) authChannel.close();
      for (const ev of events) window.removeEventListener(ev, onPointer);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("pagehide", onPageExit);
      window.removeEventListener("beforeunload", onPageExit);
      window.removeEventListener("biohq-privacy-changed", syncFromEvent);
    };
  }, [effectiveData.hasPinByPlayer, fetchBootstrap, loggedIn, markUserActive, player, sessionTimeoutMs, toast]);

  // Zero-click periodic web version check every 5 minutes
  useEffect(() => {
    if (!loggedIn) return;
    const t = window.setInterval(() => {
      if (navigator.onLine) void fetchBootstrap(player);
    }, 5 * 60_000);
    return () => window.clearInterval(t);
  }, [fetchBootstrap, loggedIn, player]);

  // Zero-click automatic web update once a newer version is detected (flushes saves first!)
  useEffect(() => {
    if (!pendingWebUpdate) {
      setAutoUpdateSecs(null);
      return;
    }
    let remaining = 4;
    setAutoUpdateSecs(remaining);
    const tick = window.setInterval(() => {
      const active = document.activeElement as HTMLElement | null;
      const isTyping =
        active &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable);
      if (isTyping) return; // gently wait until student finishes typing sentence
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(tick);
        setAutoUpdateSecs(0);
        void import("@/lib/cloud-sync")
          .then((m) => m.flushAllCloudSaves())
          .catch(() => undefined)
          .finally(() => {
            void refreshWebAppSafely(false);
          });
      } else {
        setAutoUpdateSecs(remaining);
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [pendingWebUpdate]);

  const anyOverlayOpen = Boolean(
    settingsOpen ||
      adminOpen ||
      searchOpen ||
      tourOpen ||
      interactiveTourOpen ||
      glossaryOpen ||
      changelogOpen ||
      whatsNew349Open ||
      pinModal ||
      profileMenuOpen ||
      preLockWarning ||
      pendingWebUpdate
  );

  useEffect(() => {
    if (anyOverlayOpen) {
      void window.bioDesktop?.campus?.hide().catch(() => undefined);
    }
  }, [anyOverlayOpen]);

  const handleJoinLiveRoom = (room: LiveRoom) => {
    setPracticeLaunch({
      section: "smart",
      liveRoomId: room.id,
      liveRoomQuestionIds: room.questionIds,
      liveRoomTitle: room.title,
    });
    setActiveTab("practice");
  };

  if (!authChecked) {
    return (
      <div className="app-canvas flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200/80 bg-white/90 p-7 shadow-xl dark:border-slate-800 dark:bg-[#111b2e]/95">
          <div className="mx-auto h-14 w-14 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="mx-auto h-6 w-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-2 pt-2">
            <div className="h-12 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-12 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="h-12 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (!loggedIn) {
    return (
      <>
        <GroupLoginScreen
          title={sc.title}
          subtitle={sc.subtitle}
          welcomeMessage={sc.welcomeMessage}
          players={effectiveData.players}
          pinEnabled={effectiveData.pinEnabled}
          hasPinByPlayer={effectiveData.hasPinByPlayer}
          units={effectiveData.units}
          playerStages={effectiveData.playerStages}
          onSuccess={handleGroupLoginSuccess}
        />
        <PersonalPinModal
          open={Boolean(pinModal)}
          mode={pinModal?.mode || "verify"}
          playerName={pinModal?.targetPlayer || player}
          reasonMessage={pinModal?.reasonMessage}
          onCancel={() => setPinModal(null)}
          onSuccess={async () => {
            const modal = pinModal;
            setPinModal(null);
            if (!modal) return;
            if (modal.mode === "verify") {
              await finalizeLogin(modal.targetPlayer, modal.stageSelection, false);
            } else {
              await fetchBootstrap(modal.targetPlayer);
              toast(t("הקוד האישי נשמר בענן!", "Your personal PIN is saved to the cloud!"), "success");
            }
          }}
        />
      </>
    );
  }

  const activeNav = navItems.find((n) => n.id === activeTab);
  const ActiveIcon = activeNav?.icon || Home;
  const playerIdx = Math.max(0, effectiveData.players.indexOf(player));
  const avatarColor = AVATAR_COLORS[playerIdx % AVATAR_COLORS.length];

  const myProgress = computeStudentProgress({
    player,
    playerStage: effectiveData.playerStage,
    subchapterDoneBy: effectiveData.subchapterDoneBy,
    units: effectiveData.units,
  });

  const aiDotColor =
    aiStatus === "ready" ? "bg-emerald-500" : aiStatus === "amber" ? "bg-amber-500" : "bg-rose-500";
  const aiDotLabel =
    aiStatus === "ready"
      ? t("מנוע AI מחובר", "AI engine connected")
      : aiStatus === "amber"
        ? t("מנוע AI חינמי מוכן להפעלה", "Free AI ready to connect")
        : t("נדרש מפתח API", "API key required");

  return (
    <div dir={en ? "ltr" : "rtl"} className="app-canvas flex min-h-screen text-slate-900 dark:text-slate-100">
      {preLockWarning && (
        <div
          dir={en ? "ltr" : "rtl"}
          data-overlay-open="true"
          className="no-print fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-amber-400 bg-amber-950/95 px-4 py-2.5 text-xs font-bold text-amber-100 shadow-2xl"
        >
          <span>
            {en
              ? "Session will auto-lock in ~2 min due to inactivity."
              : "הסשן יינעל אוטומטית בעוד כ-2 דקות מחוסר פעילות."}
          </span>
          <button
            type="button"
            onClick={() => {
              markUserActive(player);
              setPreLockWarning(false);
              void fetch("/api/user-pin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "touch_session" }),
              }).catch(() => undefined);
            }}
            className="rounded-xl bg-amber-400 px-3 py-1 text-[11px] font-black text-amber-950 hover:bg-amber-300 cursor-pointer"
          >
            {en ? "Stay signed in" : "המשך למידה"}
          </button>
        </div>
      )}

      {pendingWebUpdate && (
        <div
          dir={en ? "ltr" : "rtl"}
          data-overlay-open="true"
          className="no-print fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-emerald-400 bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-2xl"
        >
          <span>
            {autoUpdateSecs !== null && autoUpdateSecs > 0
              ? en
                ? `Updating automatically to v${pendingWebUpdate} in ${autoUpdateSecs}s (saves preserved)…`
                : `מעדכן אוטומטית לגרסה v${pendingWebUpdate} בעוד ${autoUpdateSecs} שנ׳ (הטיוטות נשמרות)…`
              : en
                ? `Updating now to v${pendingWebUpdate}…`
                : `מעדכן עכשיו לגרסה v${pendingWebUpdate}…`}
          </span>
          <button
            type="button"
            onClick={() => {
              void import("@/lib/cloud-sync")
                .then((m) => m.flushAllCloudSaves())
                .catch(() => undefined)
                .finally(() => void refreshWebAppSafely(false));
            }}
            className="rounded-xl bg-emerald-500 px-3 py-1 text-[11px] font-black text-emerald-950 hover:bg-emerald-400 cursor-pointer"
          >
            {en ? "Now" : "עכשיו"}
          </button>
        </div>
      )}

      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="no-print fixed top-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-brand bg-white/95 px-4 py-2 text-xs font-extrabold text-brand shadow-lg backdrop-blur-md dark:bg-slate-900/95 cursor-pointer"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span>{t("יציאה ממצב מיקוד (F)", "Exit focus mode (F)")}</span>
        </button>
      )}

      {/* Clean Desktop Sidebar (w-[272px], Full Unclipped Title) */}
      {!zenMode && !browserFullscreen && (
        <aside className="no-print sticky top-3 m-3 hidden h-[calc(100vh-1.5rem)] w-[272px] shrink-0 flex-col overflow-hidden rounded-[1.75rem] border border-white/70 bg-white/90 shadow-md backdrop-blur-xl lg:flex dark:border-white/10 dark:bg-[#111b2e]/95">
          <div className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-4 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                try {
                  const k = "biohq_dna_clicks";
                  const n = Number(sessionStorage.getItem(k) || "0") + 1;
                  sessionStorage.setItem(k, String(n));
                  if (n >= 7) {
                    sessionStorage.setItem(k, "0");
                    launchSubtleConfetti();
                    toast(
                      t(
                        "התא עבר מיטוזה! הכפיל את המוטיבציה, לא את החומר לבגרות 🧬",
                        "Mitosis complete! Motivation doubled (syllabus stays the same) 🧬"
                      ),
                      "success"
                    );
                  }
                } catch {}
              }}
              aria-label="לוגו ביולוגיה נהורא"
              className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-xs transition active:scale-95 cursor-pointer"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="לוגו ביולוגיה נהורא" className="h-11 w-11 object-contain" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[15px] leading-tight font-black tracking-tight">
                  {en ? "Biology HQ PRO" : sc.title}
                </span>
                <button
                  type="button"
                  onClick={() => setChangelogOpen(true)}
                  onDoubleClick={() => {
                    toast(
                      t(
                        "נבנה באהבה, קפאין ורצון עז לעבור את 043381 בשלום ☕🧬",
                        "Built with love, caffeine & pure Bagrut 043381 determination ☕🧬"
                      ),
                      "info"
                    );
                  }}
                  title={t("מה חדש ב-v4.0.0 וקיצורי מקלדת (?)", "What's new in v4.0.0 & shortcuts (?)")}
                  className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-extrabold text-brand hover:opacity-80 tabular-nums cursor-pointer"
                >
                  v{sc.version}
                </button>
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-brand">
                {en ? "Nehora Yeshiva • 5-Unit Biology" : sc.subtitle}
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-1.5 px-3 py-4">
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  type="button"
                  title={`Alt+${idx + 1}`}
                  onClick={() => selectTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold transition cursor-pointer ${
                    active
                      ? "btn-brand shadow-md"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {!simpleMode && item.id === "practice" && data.stats.wrongBankCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        active ? "bg-white/20 text-white" : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {data.stats.wrongBankCount}
                    </span>
                  )}
                  {item.id === "chat" && unreadChat > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                      {unreadChat}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-slate-200/80 p-3 dark:border-white/10">
            {!simpleMode && (
              <button
                type="button"
                onClick={() => openGuideAt(1)}
                title={t("לחץ לעדכון השלב האישי שלך (נשמר בענן)", "Click to update your saved cloud stage")}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-brand" />
                  <span className="truncate">
                    {effectiveData.playerStage?.stageText
                      ? t(`השלב שלי: ${effectiveData.playerStage.stageText}`, `My stage: ${effectiveData.playerStage.stageText}`)
                      : t("הגדר שלב אישי (3.4)", "Set my stage (3.4)")}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] font-extrabold text-brand">{t("ערוך", "Edit")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => (simpleMode ? setInteractiveTourOpen(true) : openGuideAt(0))}
              className="flex w-full items-center justify-between rounded-xl border border-brand/40 bg-brand-soft px-3.5 py-2 text-xs font-extrabold text-brand transition hover:opacity-90 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Compass className="h-4 w-4" />
                <span>
                  {simpleMode
                    ? t("סיור מודרך", "Quick Guide")
                    : t("מדריך מלא (8 שלבים)", "Full Guide (8 steps)")}
                </span>
              </span>
              <span className="text-[10px] opacity-80">{t("התמצאות", "Tour")}</span>
            </button>

            {!simpleMode && (
              <button
                type="button"
                onClick={() => setGlossaryOpen(true)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-brand" />
                  <span>{t("מילון מושגי בגרות", "Bagrut Glossary")}</span>
                </span>
                <span className="text-[10px] text-slate-400">{t("חיפוש מהיר", "Lookup")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title={aiDotLabel}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-brand" />
                <span>{t("הגדרות כלליות ו-AI", "Settings & AI")}</span>
              </span>
              <span className={`h-2.5 w-2.5 rounded-full ${aiDotColor}`} title={aiDotLabel} />
            </button>
          </div>
        </aside>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {!zenMode && !browserFullscreen && (
          <header className="no-print sticky top-3 z-30 mx-3 mt-3 flex items-center justify-between gap-3 overflow-visible rounded-2xl border border-white/70 bg-white/85 px-3.5 py-2 shadow-sm backdrop-blur-xl sm:mx-6 lg:mr-0 dark:border-white/10 dark:bg-[#111b2e]/90">
            {/* Item 1: Active Screen Title + Compact Hebrew Date Badge */}
            <div className="flex min-w-0 shrink-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl lg:hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/icon-192.png" alt="לוגו ביולוגיה נהורא" className="h-8 w-8 object-contain" />
              </div>
              <ActiveIcon className="hidden h-4 w-4 shrink-0 text-brand lg:inline" />
              <span className="whitespace-nowrap text-xs font-black text-slate-800 sm:text-sm dark:text-white">
                {activeNav?.shortLabel || (en ? "Biology HQ PRO" : sc.title)}
              </span>
              <span className="mx-0.5 hidden h-5 w-px shrink-0 bg-slate-200 xl:block dark:bg-slate-700" aria-hidden="true" />
              <div className="hidden shrink-0 whitespace-nowrap sm:block">
                <HeaderDateBadge player={player} />
              </div>
            </div>

            {/* Item 2: Compact Command Search (Ctrl+K) */}
            <button
              id="header-search-btn"
              type="button"
              onClick={() => setSearchOpen(true)}
              title={t("חיפוש מהיר (Ctrl+K)", "Quick search (Ctrl+K)")}
              className="hidden min-w-0 max-w-sm flex-1 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-brand md:inline-flex dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300 cursor-pointer"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-brand" />
                <span className="truncate">
                  {t("חיפוש ב-4 הקורסים ו-80 תתי-הפרקים...", "Search 4 courses & 80 subchapters...")}
                </span>
              </span>
              <kbd className="hidden shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500 shadow-2xs xl:inline dark:bg-slate-800 dark:text-slate-300" dir="ltr">
                Ctrl+K
              </kbd>
            </button>

            {/* Items 3 & 4: Focus Timer + Profile Switcher (consolidated tools) + Tiny Cloud Sync Dot */}
            <div className="flex shrink-0 items-center gap-2">
              <HeaderFocusTimerPill en={en} />
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="חיפוש מהיר"
                className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:border-brand md:hidden dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300 cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>

              {/* Item 3: Profile Avatar Pill + Consolidated Controls */}
              <div className="relative" ref={profileRef}>
                <button
                  id="header-profile-btn"
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-1 pl-2.5 text-xs font-bold text-slate-800 transition hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100 cursor-pointer"
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-black text-white ${avatarColor}`}>
                    {getInitials(player)}
                  </span>
                  <span className="hidden sm:inline">{player}</span>
                  {effectiveData.playerStage?.stageText && (
                    <span className="hidden rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-brand md:inline">
                      שלב {effectiveData.playerStage.stageText}
                    </span>
                  )}
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {profileMenuOpen && (
                  <div
                    data-overlay-open="true"
                    className="absolute left-0 top-full z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-[#111b2e]"
                  >
                    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-white/10">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-black text-white ${avatarColor}`}>
                        {getInitials(player)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-black">{player}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {myProgress.completedCount}/{myProgress.totalCellSubchapters} תתי-פרקים ({myProgress.percent}%) • שיא: {effectiveData.stats.bestSurvivalStreak}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            openGuideAt(1);
                          }}
                          className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-bold text-brand hover:underline cursor-pointer"
                        >
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span>
                            {effectiveData.playerStage?.stageText
                              ? `שלב שמור: ${effectiveData.playerStage.stageText} (ערוך)`
                              : "הגדר שלב אישי (לדוג׳ 3.4)"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Consolidated Controls: Display, Focus, Font, Sound, Guide, Shortcuts */}
                    <div className="mt-3 space-y-2 border-b border-slate-100 pb-3 dark:border-white/10">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-600 dark:text-slate-300">גודל גופן:</span>
                        <div className="flex gap-1">
                          {(
                            [
                              { id: "sm", label: "א-" },
                              { id: "md", label: "א" },
                              { id: "lg", label: "א+" },
                            ] as const
                          ).map((fs) => (
                            <button
                              key={fs.id}
                              type="button"
                              onClick={() => changeFontScale(fs.id)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-extrabold cursor-pointer ${
                                fontScale === fs.id
                                  ? "btn-brand"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {fs.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-600 dark:text-slate-300">צלילים ואנימציות:</span>
                        <button
                          type="button"
                          onClick={toggleMuteFx}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          {fxMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                          <span>{fxMuted ? "מושתק" : "פעיל"}</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-600 dark:text-slate-300">מצב תאורה:</span>
                        <button
                          type="button"
                          onClick={toggleDarkMode}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                          <span>{darkMode ? "בהיר" : "כהה"}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setPinModal({ mode: "setup", targetPlayer: player });
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                          effectiveData.hasPinByPlayer?.[player]
                            ? "border-emerald-300/70 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-950/35 dark:text-emerald-200"
                            : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
                        }`}
                      >
                        <span>
                          {effectiveData.hasPinByPlayer?.[player]
                            ? "שנה קוד אישי (PIN)"
                            : "הגדר קוד אישי (PIN) לפרופיל"}
                        </span>
                        <Lock className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setZenMode(true);
                        }}
                        className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
                      >
                        <span>מצב מיקוד נקי (F)</span>
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          openGuideAt(0);
                        }}
                        className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
                      >
                        <span>{t("מדריך המפקדה (8 שלבים)", "Complete Guide (8 steps)")}</span>
                        <Compass className="h-3.5 w-3.5 text-brand" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setChangelogOpen(true);
                        }}
                        className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
                      >
                        <span>{t("קיצורי מקלדת ומה חדש (?)", "Shortcuts & What's New (?)")}</span>
                        <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setGlossaryOpen(true);
                        }}
                        className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 lg:hidden dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
                      >
                        <span>{t("מילון מושגים", "Glossary")}</span>
                        <BookMarked className="h-3.5 w-3.5 text-teal-600" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShareToFriends()}
                        className="flex w-full items-center justify-between rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-extrabold text-brand hover:opacity-90 cursor-pointer"
                      >
                        <span>{t("שתף לחברים (WhatsApp)", "Share with friends")}</span>
                        <Share2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          setProfileMenuOpen(false);
                          const res = await checkAndRunAppUpdate();
                          toast(res.messageHe, res.ok ? "info" : "error");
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
                        className="flex w-full items-center justify-between rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/35 dark:text-teal-200 cursor-pointer"
                      >
                        <span>{t("בדוק ועדכן גרסה", "Check for updates")}</span>
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Explicit Safe User Switch */}
                    <div className="mt-3">
                      <div className="mb-1.5 flex items-center gap-1 text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>החלף משתמש (מוגן בקוד אישי):</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {effectiveData.players
                          .filter((p) => p !== player)
                          .map((p) => {
                            const locked = Boolean(effectiveData.hasPinByPlayer?.[p]);
                            return (
                              <button
                                key={p}
                                type="button"
                                onClick={() => void handleSelectPlayerWithConfirm(p)}
                                className="flex items-center justify-center gap-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold hover:border-brand dark:border-slate-700 dark:bg-[#172338] cursor-pointer"
                              >
                                {locked && <Lock className="h-3 w-3 shrink-0 text-amber-500" />}
                                <span className="truncate">{p}</span>
                              </button>
                            );
                          })}
                      </div>
                      <button
                        type="button"
                        onClick={handleReturnToLogin}
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{t("נעל פרופיל עכשיו (Ctrl+L)", "Lock profile now (Ctrl+L)")}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Item 4: Pending Offline Sync Pill + Minimal Cloud Sync Status Dot */}
              {pendingSyncCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void import("@/lib/offline-db").then((m) => m.flushOfflineQueue());
                  }}
                  title="שינויים שנשמרו אופליין ב-IndexedDB וממתינים לסנכרון אוטומטי לענן"
                  className="hidden items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10.5px] font-black text-amber-900 sm:inline-flex dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
                >
                  <span>{pendingSyncCount} שינויים ממתינים לסנכרון</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  try {
                    const k = "biohq_sync_clicks";
                    const n = Number(sessionStorage.getItem(k) || "0") + 1;
                    sessionStorage.setItem(k, String(n));
                    if (n >= 5) {
                      sessionStorage.setItem(k, "0");
                      toast("כל המיטוכונדריות מסונכרנות בענן ✓ 🔋", "success");
                      return;
                    }
                  } catch {}
                  if (isOffline) void fetchBootstrap(player);
                  else {
                    toast(
                      effectiveData.storageMode === "supabase"
                        ? lastSyncedAt
                          ? `הכל שמור בענן • ${lastSyncedAt}`
                          : "הכל שמור בענן"
                        : "שמור אצלך במכשיר",
                      "info"
                    );
                  }
                }}
                title={
                  isOffline
                    ? pendingSyncCount > 0
                      ? `מצב אופליין — ${pendingSyncCount} שינויים ממתינים לסנכרון`
                      : "מצב אופליין — שינויים נשמרים מקומית (לחץ לניסיון סנכרון)"
                    : effectiveData.storageMode === "supabase"
                      ? lastSyncedAt
                        ? `מסונכרן לענן • ${lastSyncedAt}`
                        : "מסונכרן לענן"
                      : lastSyncedAt
                        ? `שמור מקומית במכשיר • ${lastSyncedAt}`
                        : "שמור מקומית במכשיר"
                }
                aria-label={isOffline ? "מצב אופליין - שינויים נשמרים מקומית" : "מסונכרן לענן"}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-slate-50/80 hover:border-brand dark:border-slate-700 dark:bg-[#172338] cursor-pointer"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isOffline || pendingSyncCount > 0
                      ? "bg-amber-500 animate-pulse"
                      : effectiveData.storageMode === "supabase"
                        ? "bg-emerald-500"
                        : "bg-sky-500"
                  }`}
                />
              </button>
            </div>
          </header>
        )}

        <main
          className={`mx-auto w-full flex-1 ${
            activeTab === "browser"
              ? browserFullscreen
                ? "max-w-none p-0"
                : "max-w-[1640px] p-2 pb-20 sm:p-3 lg:pb-3"
              : `p-4 pb-24 sm:p-6 lg:pb-8 ${zenMode ? "max-w-5xl pt-20" : "max-w-6xl"}`
          }`}
        >
          {isOffline && !browserFullscreen && (
            <div className="no-print mb-4 flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-900 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                אין כרגע חיבור לאינטרנט — סיכומים, כרטיסיות ו-MiniSearch ממשיכים לעבוד כרגיל
                {pendingSyncCount > 0 ? ` (${pendingSyncCount} שינויים ממתינים לסנכרון)` : ""}.
              </span>
            </div>
          )}

          {sc.announcement && !zenMode && !browserFullscreen && activeTab !== "browser" && (
            <div className="no-print mb-4 flex items-center gap-2 rounded-2xl border border-brand bg-brand-soft px-4 py-2.5 text-xs font-bold text-brand">
              <Megaphone className="h-4 w-4 shrink-0" />
              <span>{sc.announcement}</span>
            </div>
          )}

          <ErrorBoundary key={activeTab} moduleName={activeNav?.label}>
            {activeTab === "home" && (
              <HomeTab
                data={effectiveData}
                player={player}
                onStartUnit={(unitId, subchapterId) => {
                  setPracticeLaunch({ section: "smart", unitId, subchapterId });
                  selectTab("practice");
                }}
                onStartSprint={() => {
                  setPracticeLaunch({ section: "smart", sprint: true });
                  selectTab("practice");
                }}
                onStartAdaptiveMock={() => {
                  setPracticeLaunch({ section: "bagrut", adaptiveMock: true });
                  selectTab("practice");
                }}
                onResumeSession={(kind) => {
                  setPracticeLaunch({ resumeSession: kind });
                  selectTab("practice");
                }}
                onOpenWrongBank={() => {
                  setPracticeLaunch({ section: "wrong_flash", wrongSub: "wrong" });
                  selectTab("practice");
                }}
                onNavigateTab={(t) => selectTab(t)}
                onDataChanged={() => fetchBootstrap(player)}
                onStageUpdated={(saved) => setLocalStages((prev) => ({ ...prev, [player]: saved }))}
              />
            )}

            {activeTab === "browser" && (
              <CampusIlAiWorkspace
                aiConfigured={effectiveData.aiConfigured}
                onQuestionSaved={() => fetchBootstrap(player)}
                player={player}
                units={effectiveData.units}
                playerStage={effectiveData.playerStage}
                suspended={anyOverlayOpen}
                onStageSync={(stageText) => savePlayerStage(player, stageText, false)}
                onFullscreenChange={setBrowserFullscreen}
                onJumpToContent={(tab, unitId, subchapterId) => {
                  if (tab === "practice" && unitId) {
                    setPracticeLaunch({ section: "smart", unitId, subchapterId });
                  }
                  selectTab(tab);
                }}
              />
            )}

            {activeTab === "practice" && (
              <PracticeHub
                data={effectiveData}
                player={player}
                launchConfig={practiceLaunch}
                onClearLaunch={() => setPracticeLaunch(null)}
                onDataChanged={() => fetchBootstrap(player)}
                onGoToChat={() => selectTab("chat")}
              />
            )}

            {activeTab === "summaries" && (
              <SummariesModule
                player={player}
                playerStage={effectiveData.playerStage}
                onQuestionsGenerated={() => fetchBootstrap(player)}
                onJumpToPractice={(unitId, subchapterId) => {
                  setPracticeLaunch({ section: "smart", unitId, subchapterId });
                  selectTab("practice");
                }}
              />
            )}

            {activeTab === "tutor" && (
              <TutorAndLabsTab
                aiConfigured={effectiveData.aiConfigured}
                labsEnabled={sc.featureFlags.labs}
                onQuestionSaved={() => fetchBootstrap(player)}
                player={player}
                units={effectiveData.units}
                playerStage={effectiveData.playerStage}
                onJumpToContent={(tab, unitId, subchapterId) => {
                  if (tab === "practice" && unitId) {
                    setPracticeLaunch({ section: "smart", unitId, subchapterId });
                  }
                  selectTab(tab);
                }}
              />
            )}

            {activeTab === "chat" && sc.featureFlags.chat && (
              <GroupChatTab data={effectiveData} player={player} onJoinLiveRoom={handleJoinLiveRoom} />
            )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar with Safe Area & Unread Badge */}
      {!zenMode && !browserFullscreen && (
        <nav className="no-print pb-safe-nav fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 pt-2 backdrop-blur-md lg:hidden dark:border-white/10 dark:bg-[#111b2e]/95">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-extrabold ${
                  active ? "text-brand" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.shortLabel}</span>
                {item.id === "chat" && unreadChat > 0 && (
                  <span className="absolute top-0.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white tabular-nums">
                    {unreadChat}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Floating Toolbox & Back to Top (hidden in browser fullscreen and simplified mode) */}
      {!zenMode && !browserFullscreen && !simpleMode && <FloatingToolbox player={player} />}
      {showScrollTop && !browserFullscreen && activeTab !== "browser" && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          title="חזרה לראש הדף"
          aria-label="חזרה לראש הדף"
          className="fixed bottom-16 left-4 z-30 rounded-full border border-slate-300 bg-white/90 p-2.5 text-slate-700 shadow-lg backdrop-blur-xs hover:border-brand dark:border-slate-700 dark:bg-[#111b2e]/90 dark:text-slate-200 cursor-pointer"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      {/* Modals (lazy-mounted on demand to keep initial `/` bundle lean) */}
      {settingsOpen && (
        <SettingsModal
          player={player}
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onOpenAdmin={() => setAdminOpen(true)}
          onSettingsChanged={async () => {
            await fetchBootstrap(player);
            await refreshAiStatus();
          }}
        />
      )}
      {searchOpen && (
        <QuickSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          player={player}
          units={effectiveData.units}
          subchapterDoneBy={effectiveData.subchapterDoneBy}
          onJump={(tab, unitId, subchapterId) => {
            if (tab === "practice" && unitId) {
              setPracticeLaunch({ section: "smart", unitId, subchapterId });
            }
            selectTab(tab);
          }}
        />
      )}
      {adminOpen && (
        <AdminPanel
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          onChanged={() => {
            void fetchBootstrap(player);
            emitProgressChanged({ player, reason: "bootstrap_refresh" });
          }}
        />
      )}
      {tourOpen && (
        <WelcomeTourModal
          open={tourOpen}
          initialStep={tourInitialStep}
          onClose={() => setTourOpen(false)}
          onOpenShortcuts={() => setChangelogOpen(true)}
          player={player}
          units={effectiveData.units}
          playerStage={effectiveData.playerStage}
          aiStatus={aiStatus}
          sessionTimeoutMinutes={effectiveData.sessionTimeoutMinutes || 30}
          onOpenSettings={() => setSettingsOpen(true)}
          onAiConnected={async () => {
            await refreshAiStatus();
            toast(
              t("מנוע ה-AI החינמי מחובר ומוכן לשימוש!", "Free AI engine connected and ready!"),
              "success"
            );
          }}
          onStageSaved={async (stageText, syncSubchapters) => {
            await savePlayerStage(player, stageText, syncSubchapters);
            toast(
              t(
                `השלב שלך (${stageText}) נשמר בענן בפרופיל!`,
                `Your stage (${stageText}) is saved to the cloud!`
              ),
              "success"
            );
          }}
        />
      )}
      {glossaryOpen && (
        <GlossaryDrawerModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
      )}
      {changelogOpen && (
        <ChangelogAndHelpModal
          open={changelogOpen}
          onClose={() => setChangelogOpen(false)}
          onOpenGuide={() => openGuideAt(0)}
        />
      )}
      {whatsNew349Open && (
        <WhatsNewModal349
          open={whatsNew349Open}
          onOpenGuide={() => openGuideAt(0)}
          onClose={() => {
            setWhatsNew349Open(false);
            try {
              localStorage.setItem("biohq_seen_4_0_0", "1");
            } catch {
              // ignore
            }
          }}
        />
      )}
      {pinModal && (
        <PersonalPinModal
          open={Boolean(pinModal)}
          mode={pinModal.mode}
          playerName={pinModal.targetPlayer}
          reasonMessage={pinModal.reasonMessage}
          allowCancel={pinModal.allowCancel !== false}
          onCancel={() => setPinModal(null)}
          onSuccess={async () => {
            const modal = pinModal;
            setPinModal(null);
            if (!modal) return;
            if (modal.mode === "verify") {
              await completeSwitchPlayer(modal.targetPlayer, false);
            } else {
              await fetchBootstrap(modal.targetPlayer);
              emitProgressChanged({ player: modal.targetPlayer, reason: "bootstrap_refresh" });
              toast(
                t(
                  "הקוד האישי נשמר ומאובטח באחסון החיצוני (PBKDF2)!",
                  "Your personal PIN is securely saved in cloud storage (PBKDF2)!"
                ),
                "success"
              );
            }
          }}
        />
      )}
      <InteractiveTourOverlay
        open={interactiveTourOpen}
        player={player}
        onClose={() => setInteractiveTourOpen(false)}
      />
    </div>
  );
}
