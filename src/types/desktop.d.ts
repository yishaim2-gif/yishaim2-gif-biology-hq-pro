export {};

export interface BioDesktopUpdateStatus {
  phase: "checking" | "available" | "not-available" | "downloading" | "downloaded" | "error";
  version?: string;
  percent?: number;
  messageHe?: string;
  fallbackUrl?: string;
}

export interface BioDesktopCampusState {
  visible: boolean;
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
  zoomFactor?: number;
  blockedMessage?: string;
  oauthError?: boolean;
  rimonBlocked?: boolean;
}

export interface BioDesktopPageReadResult {
  ok: boolean;
  url?: string;
  title?: string;
  selectedText?: string;
  headings?: string[];
  problems?: string[];
  tables?: string[];
  transcript?: string;
  visibleText?: string;
  formattedContext?: string;
  questionCount?: number;
  hasVisuals?: boolean;
  visualCount?: number;
  hasTranscript?: boolean;
  visionCaptured?: boolean;
  dataUrl?: string;
  error?: string;
}

export interface BioDesktopBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth?: number;
  viewportHeight?: number;
}

export interface BioDesktopCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

declare global {
  interface Window {
    bioDesktop?: {
      appVersion?: string;
      getConfig: () => Promise<{ appUrl: string; userUrl: string; bundledUrl: string }>;
      saveUrl: (appUrl: string) => Promise<{ ok: boolean; appUrl?: string; error?: string }>;
      resetDefault: () => Promise<{ ok: boolean; appUrl?: string }>;
      retryLoad: () => Promise<{ ok: boolean }>;
      openConfig: () => Promise<{ ok: boolean }>;
      getPendingUpdate: () => Promise<{ version: string; url: string } | null>;
      openExternalUpdate: (url?: string) => Promise<{ ok: boolean }>;
      onUpdateAvailable: (cb: (info: { version: string; url: string }) => void) => () => void;
      checkForUpdate?: () => Promise<{
        ok: boolean;
        hasUpdate?: boolean;
        version?: string;
        fallbackUrl?: string;
        reasonHe?: string;
      }>;
      downloadAndInstallUpdate?: () => Promise<{
        ok: boolean;
        fallbackUrl?: string;
        reasonHe?: string;
      }>;
      onUpdateStatus?: (cb: (status: BioDesktopUpdateStatus) => void) => () => void;
      toggleFullscreen?: (enable?: boolean) => Promise<{ ok: boolean; isFullScreen?: boolean }>;
      campus?: {
        show: (bounds: BioDesktopBounds, initialUrl?: string) => Promise<{ ok: boolean }>;
        setBounds: (bounds: BioDesktopBounds) => Promise<{ ok: boolean }>;
        hide: () => Promise<{ ok: boolean }>;
        navigate: (url: string) => Promise<{ ok: boolean; error?: string }>;
        openExternal?: (url?: string) => Promise<{ ok: boolean }>;
        goBack: () => Promise<{ ok: boolean }>;
        goForward: () => Promise<{ ok: boolean }>;
        reload: () => Promise<{ ok: boolean }>;
        setZoom?: (action: "in" | "out" | "reset") => Promise<{ ok: boolean; zoomFactor?: number }>;
        capture: () => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
        captureRegion?: (rect: BioDesktopCropRect) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
        readPage?: (includeScreenshot?: boolean | "auto") => Promise<BioDesktopPageReadResult>;
        getState: () => Promise<BioDesktopCampusState>;
        onState: (cb: (state: BioDesktopCampusState) => void) => () => void;
        onHighlight?: (cb: (payload: { text: string; url?: string }) => void) => () => void;
        onFullscreenToggle?: (cb: () => void) => () => void;
      };
    };
  }
}
