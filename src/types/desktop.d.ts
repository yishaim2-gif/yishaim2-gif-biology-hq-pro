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
}

export interface BioDesktopPageReadResult {
  ok: boolean;
  url?: string;
  title?: string;
  selectedText?: string;
  headings?: string[];
  problems?: string[];
  tables?: string[];
  visibleText?: string;
  formattedContext?: string;
  questionCount?: number;
  dataUrl?: string;
  error?: string;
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
      campus?: {
        show: (
          bounds: { x: number; y: number; width: number; height: number; viewportWidth?: number; viewportHeight?: number },
          initialUrl?: string
        ) => Promise<{ ok: boolean }>;
        setBounds: (bounds: {
          x: number;
          y: number;
          width: number;
          height: number;
          viewportWidth?: number;
          viewportHeight?: number;
        }) => Promise<{ ok: boolean }>;
        hide: () => Promise<{ ok: boolean }>;
        navigate: (url: string) => Promise<{ ok: boolean; error?: string }>;
        goBack: () => Promise<{ ok: boolean }>;
        goForward: () => Promise<{ ok: boolean }>;
        reload: () => Promise<{ ok: boolean }>;
        setZoom?: (action: "in" | "out" | "reset") => Promise<{ ok: boolean; zoomFactor?: number }>;
        capture: () => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
        readPage?: (includeScreenshot?: boolean) => Promise<BioDesktopPageReadResult>;
        getState: () => Promise<BioDesktopCampusState>;
        onState: (cb: (state: BioDesktopCampusState) => void) => () => void;
      };
    };
  }
}
