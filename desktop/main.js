/* eslint-disable @typescript-eslint/no-require-imports */
const { app, BrowserWindow, WebContentsView, Menu, ipcMain, shell, session, screen, net } = require("electron");
const fs = require("fs");
const path = require("path");

// Critical fix for Hebrew/RTL Windows: keep Chromium Aura views::View coordinate system LTR
// so WebContentsView.setBounds({ x, y, width, height }) never mirrors x from the right edge.
try {
  app.commandLine.appendSwitch("lang", "en-US");
} catch {
  // ignore
}

let autoUpdater = null;
try {
  autoUpdater = require("electron-updater").autoUpdater;
} catch {
  autoUpdater = null;
}

const APP_VERSION = "4.0.0";
const ACCEPT_LANG_HE = "he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7";
const SESSION_PARTITION = "persist:biohq";
const CAMPUS_PARTITION = "persist:campusil";
const CAMPUS_HOME_URL = "https://campus.gov.il/";
const DIRECT_EXE_FALLBACK_URL =
  "https://github.com/yishaim2-gif/yishaim2-gif-biology-hq-pro/releases/latest/download/Biology-HQ-Setup.exe";

function applySystemProxyForRimon(ses) {
  if (!ses || typeof ses.setProxy !== "function") return;
  try {
    // Rimon / Israeli ISP compatibility: strictly respect Windows system proxy & certificates.
    // Never enable DNS-over-HTTPS or any filter-bypassing proxy.
    ses.setProxy({ mode: "system" }).catch(() => undefined);
  } catch {
    // ignore
  }
}

function getAppIconPath() {
  const ico = path.join(__dirname, "icon.ico");
  if (process.platform === "win32" && fs.existsSync(ico)) return ico;
  return path.join(__dirname, "icon.png");
}

let mainWindow = null;
let campusView = null;
let campusVisible = false;
let campusBlockedMessage = "";
let campusOauthError = false;
let campusRimonBlocked = false;
let mainOfflineRetried = false;
let splashWindow = null;
let splashClosed = false;
let splashSafetyTimer = null;
let hasShownMain = false;
let pendingMaximize = false;
let isQuitting = false;
let updaterWired = false;

function logDesktop(msg) {
  try {
    const logPath = path.join(app.getPath("userData"), "desktop.log");
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`, "utf8");
  } catch {
    // ignore logging failure
  }
}

process.on("uncaughtException", (err) => {
  logDesktop(`uncaughtException: ${err && err.stack ? err.stack : String(err)}`);
});

process.on("unhandledRejection", (reason) => {
  logDesktop(`unhandledRejection: ${String(reason)}`);
});

function buildCleanUserAgent() {
  const base = app.userAgentFallback || "";
  const cleaned = base
    .replace(/\s*Electron\/[^\s]+/gi, "")
    .replace(/\s*biology-hq-desktop\/[^\s]+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return (
    cleaned ||
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36"
  );
}

function getUserConfigPath() {
  return path.join(app.getPath("userData"), "config.json");
}

function readBundledDefaultUrl() {
  try {
    const defaultPath = path.join(__dirname, "default-url.json");
    if (fs.existsSync(defaultPath)) {
      const parsed = JSON.parse(fs.readFileSync(defaultPath, "utf8"));
      if (typeof parsed.appUrl === "string" && parsed.appUrl.trim()) {
        return normalizeUrl(parsed.appUrl);
      }
    }
  } catch {
    // ignore invalid default-url.json
  }
  return "";
}

function normalizeUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/\/+$/, "");
  }
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) {
    return `http://${trimmed}`.replace(/\/+$/, "");
  }
  return `https://${trimmed}`.replace(/\/+$/, "");
}

function readUserConfig() {
  try {
    const cfgPath = getUserConfigPath();
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      return {
        appUrl: typeof parsed.appUrl === "string" ? normalizeUrl(parsed.appUrl) : "",
      };
    }
  } catch {
    // ignore corrupt config
  }
  return { appUrl: "" };
}

function writeUserConfig(config) {
  const cfgPath = getUserConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2), "utf8");
}

function resolveEffectiveUrl() {
  const userCfg = readUserConfig();
  if (userCfg.appUrl) return userCfg.appUrl;
  if (process.env.BIOHQ_APP_URL) return normalizeUrl(process.env.BIOHQ_APP_URL);
  return readBundledDefaultUrl();
}

function stripWww(hostname) {
  return String(hostname || "")
    .toLowerCase()
    .replace(/^www\./, "");
}

function isAllowedInternalNavigation(targetUrl, appUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol === "file:") return true;
    const host = parsed.hostname.toLowerCase();
    if (appUrl) {
      const base = new URL(appUrl);
      if (parsed.origin === base.origin) return true;
      // Allow http <-> https or www. <-> bare-domain redirects for the configured app host
      if (stripWww(host) === stripWww(base.hostname)) return true;
    }
    if (
      host === "auth.puter.com" ||
      host === "puter.com" ||
      host.endsWith(".puter.com") ||
      host.endsWith(".puter.site") ||
      host === "accounts.google.com"
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function destroySplash() {
  if (splashSafetyTimer) {
    clearTimeout(splashSafetyTimer);
    splashSafetyTimer = null;
  }
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashClosed = true;
    try {
      splashWindow.destroy();
    } catch {
      try {
        splashWindow.close();
      } catch {
        // ignore
      }
    }
  }
  splashWindow = null;
  splashClosed = true;
}

function revealMainAndCloseSplash() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }
    if (pendingMaximize) {
      pendingMaximize = false;
      try {
        mainWindow.maximize();
      } catch {
        // ignore
      }
    }
    hasShownMain = true;
    try {
      mainWindow.moveTop();
    } catch {
      // moveTop is optional on some platforms
    }
    mainWindow.focus();
  }
  destroySplash();
}

function openConfigPage(reason = "") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const query = reason ? { error: reason } : undefined;
  mainWindow.loadFile(path.join(__dirname, "config.html"), { query }).catch(() => undefined);
}

function openOfflinePage() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadFile(path.join(__dirname, "offline.html")).catch(() => undefined);
}

function loadAppOrConfig() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const effectiveUrl = resolveEffectiveUrl();
  if (!effectiveUrl) {
    openConfigPage();
    return;
  }
  mainWindow.loadURL(effectiveUrl).catch((err) => {
    // Ignore benign ERR_ABORTED (-3) caused by redirects or manual reload
    if (err && (err.code === "ERR_ABORTED" || err.errno === -3)) return;
    openOfflinePage();
    revealMainAndCloseSplash();
  });
}

function buildAppMenu() {
  // Minimal student-friendly menu (hidden by default via autoHideMenuBar: true).
  // Server config and DevTools are intentionally hidden from normal UI (admin shortcut: Ctrl+Shift+,).
  const template = [
    {
      label: "מפקדת הביולוגיה",
      submenu: [
        {
          label: `דף הבית של המפקדה (v${APP_VERSION})`,
          accelerator: "Alt+Home",
          click: () => loadAppOrConfig(),
        },
        {
          label: "רענן חלון",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.reload();
          },
        },
        { type: "separator" },
        {
          label: "יציאה",
          accelerator: "Alt+F4",
          click: () => app.quit(),
        },
      ],
    },
    {
      label: "תצוגה",
      submenu: [
        {
          label: "רענון",
          accelerator: "F5",
          click: () => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.reload(),
        },
        {
          label: "רענון קשיח",
          accelerator: "CmdOrCtrl+Shift+R",
          click: () => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.reloadIgnoringCache(),
        },
        { type: "separator" },
        {
          label: "הגדלה (Zoom In)",
          accelerator: "CmdOrCtrl+=",
          click: () => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            const current = mainWindow.webContents.getZoomLevel();
            mainWindow.webContents.setZoomLevel(Math.min(3, current + 0.5));
          },
        },
        {
          label: "הקטנה (Zoom Out)",
          accelerator: "CmdOrCtrl+-",
          click: () => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            const current = mainWindow.webContents.getZoomLevel();
            mainWindow.webContents.setZoomLevel(Math.max(-3, current - 0.5));
          },
        },
        {
          label: "זום רגיל (100%)",
          accelerator: "CmdOrCtrl+0",
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.setZoomLevel(0);
          },
        },
        { type: "separator" },
        {
          label: "מסך מלא",
          accelerator: "F11",
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.setFullScreen(!mainWindow.isFullScreen());
            }
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function getWindowStatePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function isRectVisibleOnAnyDisplay(x, y, width, height) {
  try {
    const displays = screen.getAllDisplays();
    if (!displays || displays.length === 0) return false;
    return displays.some((display) => {
      const area = display.workArea || display.bounds;
      const overlapX = Math.max(0, Math.min(x + width, area.x + area.width) - Math.max(x, area.x));
      const overlapY = Math.max(0, Math.min(y + height, area.y + area.height) - Math.max(y, area.y));
      // Require at least 200x120 visible area on a live monitor
      return overlapX >= 200 && overlapY >= 120;
    });
  } catch {
    return false;
  }
}

function readWindowState() {
  try {
    const p = getWindowStatePath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
      const width = Number.isFinite(Number(parsed.width)) && Number(parsed.width) >= 800
        ? Math.round(Number(parsed.width))
        : 1360;
      const height = Number.isFinite(Number(parsed.height)) && Number(parsed.height) >= 600
        ? Math.round(Number(parsed.height))
        : 860;
      const hasCoords =
        typeof parsed.x === "number" &&
        Number.isFinite(parsed.x) &&
        typeof parsed.y === "number" &&
        Number.isFinite(parsed.y) &&
        parsed.x > -10000 &&
        parsed.y > -10000;
      const visible = hasCoords && isRectVisibleOnAnyDisplay(parsed.x, parsed.y, width, height);
      return {
        width,
        height,
        x: visible ? Math.round(parsed.x) : undefined,
        y: visible ? Math.round(parsed.y) : undefined,
        isMaximized: Boolean(parsed.isMaximized),
      };
    }
  } catch {
    // fallback default
  }
  return { width: 1360, height: 860, x: undefined, y: undefined, isMaximized: false };
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || !hasShownMain) return;
  if (mainWindow.isMinimized() || !mainWindow.isVisible()) return;
  try {
    const isMaximized = mainWindow.isMaximized();
    const bounds = mainWindow.getNormalBounds();
    if (
      !bounds ||
      !Number.isFinite(bounds.x) ||
      !Number.isFinite(bounds.y) ||
      bounds.x <= -10000 ||
      bounds.y <= -10000 ||
      bounds.width < 600 ||
      bounds.height < 400
    ) {
      return;
    }
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({ ...bounds, isMaximized }, null, 2),
      "utf8"
    );
  } catch {
    // ignore disk error
  }
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function openExternalSafe(rawUrl) {
  if (!isSafeExternalUrl(rawUrl)) return false;
  shell.openExternal(String(rawUrl)).catch(() => undefined);
  return true;
}

function parseSemverParts(raw) {
  const m = String(raw || "").replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isNewerVersion(remoteVer, localVer) {
  const r = parseSemverParts(remoteVer);
  const l = parseSemverParts(localVer);
  if (!r || !l) return false;
  for (let i = 0; i < 3; i++) {
    if (r[i] > l[i]) return true;
    if (r[i] < l[i]) return false;
  }
  return false;
}

let pendingUpdateInfo = null;
const GITHUB_RELEASE_API = "https://api.github.com/repos/yishaim2-gif/yishaim2-gif-biology-hq-pro/releases/latest";

function injectUpdateBannerIfNeeded() {
  if (!pendingUpdateInfo || !mainWindow || mainWindow.isDestroyed()) return;
  hideCampusView();
  const safeTag = String(pendingUpdateInfo.version || "").replace(/[^0-9A-Za-z._-]/g, "");
  const safeUrl = isSafeExternalUrl(pendingUpdateInfo.url)
    ? pendingUpdateInfo.url
    : "https://github.com/yishaim2-gif/yishaim2-gif-biology-hq-pro/releases/latest";
  try {
    mainWindow.webContents.send("bio:update-available", pendingUpdateInfo);
  } catch {
    // ignore
  }
  // Subtle non-blocking RTL banner injected without needing web redeployment
  const script = `(() => {
    try {
      if (document.getElementById("biohq-update-banner")) return;
      const bar = document.createElement("div");
      bar.id = "biohq-update-banner";
      bar.setAttribute("data-overlay-open", "true");
      bar.dir = "rtl";
      bar.style.cssText = "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;align-items:center;gap:10px;background:#0f172a;color:#fff;border:1px solid #14b8a6;border-radius:14px;padding:8px 14px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:700;box-shadow:0 12px 30px rgba(0,0,0,.35);";
      const link = document.createElement("a");
      link.href = ${JSON.stringify(safeUrl)};
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "יצאה גרסה חדשה (v${safeTag}) — לחץ להורדה";
      link.style.cssText = "color:#5eead4;text-decoration:underline;cursor:pointer;";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "✕";
      btn.setAttribute("aria-label", "סגור הודעת עדכון");
      btn.style.cssText = "background:transparent;border:none;color:#94a3b8;font-size:13px;cursor:pointer;padding:0 4px;";
      btn.onclick = () => bar.remove();
      bar.appendChild(link);
      bar.appendChild(btn);
      document.body.appendChild(bar);
    } catch {}
  })();`;
  mainWindow.webContents.executeJavaScript(script, true).catch(() => undefined);
}

let autoInstallTimer = null;
let autoInstallPostponed = false;
let autoInstallInProgress = false;
let lastFocusUpdateCheckAt = 0;

function performQuitAndInstall(reason) {
  if (!autoUpdater) {
    openExternalSafe(DIRECT_EXE_FALLBACK_URL);
    return false;
  }
  if (autoInstallInProgress) return true;
  autoInstallInProgress = true;
  if (autoInstallTimer) {
    clearTimeout(autoInstallTimer);
    autoInstallTimer = null;
  }
  autoInstallPostponed = true;
  isQuitting = true;
  try {
    saveWindowState();
  } catch {
    // ignore
  }
  try {
    destroyCampusView();
  } catch {
    // ignore
  }
  try {
    destroySplash();
  } catch {
    // ignore
  }
  logDesktop(`performing quitAndInstall (reason=${reason})`);
  setImmediate(() => {
    try {
      // isSilent=false shows brief one-click NSIS progress bar so Windows users see the update
      // and avoids silent failures on unsigned builds; isForceRunAfter=true relaunches automatically.
      autoUpdater.quitAndInstall(false, true);
    } catch (err) {
      autoInstallInProgress = false;
      isQuitting = false;
      logDesktop(`quitAndInstall failed (${reason}): ${String(err)}`);
      openExternalSafe(DIRECT_EXE_FALLBACK_URL);
    }
  });
  return true;
}

function injectUpdateDownloadedBanner(version) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  hideCampusView();
  const safeTag = String(version || "").replace(/[^0-9A-Za-z._-]/g, "");
  autoInstallPostponed = false;
  autoInstallInProgress = false;
  if (autoInstallTimer) {
    clearTimeout(autoInstallTimer);
    autoInstallTimer = null;
  }
  const script = `(() => {
    try {
      const old = document.getElementById("biohq-update-banner");
      if (old) old.remove();
      const bar = document.createElement("div");
      bar.id = "biohq-update-banner";
      bar.setAttribute("data-overlay-open", "true");
      bar.dir = "rtl";
      bar.style.cssText = "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;align-items:center;gap:10px;background:#0f172a;color:#fff;border:1.5px solid #10b981;border-radius:16px;padding:9px 14px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:700;box-shadow:0 14px 36px rgba(0,0,0,.42);";
      let secs = 4;
      const label = document.createElement("span");
      const updateText = () => {
        label.textContent = "העדכון האוטומטי ירד" + (${JSON.stringify(safeTag)} ? " (v" + ${JSON.stringify(safeTag)} + ")" : "") + " — מתקין ומפעיל מחדש אוטומטית בעוד " + secs + " שנ׳…";
      };
      updateText();
      const timerId = window.setInterval(() => {
        secs -= 1;
        if (secs <= 0) {
          window.clearInterval(timerId);
          label.textContent = "מתקין עכשיו ומפעיל מחדש…";
        } else {
          updateText();
        }
      }, 1000);
      const installBtn = document.createElement("button");
      installBtn.type = "button";
      installBtn.textContent = "עכשיו";
      installBtn.style.cssText = "background:#10b981;color:#052e16;border:none;border-radius:10px;padding:5px 10px;font-size:12px;font-weight:900;cursor:pointer;";
      installBtn.onclick = () => {
        window.clearInterval(timerId);
        installBtn.disabled = true;
        label.textContent = "מתקין עכשיו ומפעיל מחדש…";
        if (window.bioDesktop && typeof window.bioDesktop.installUpdate === "function") {
          void window.bioDesktop.installUpdate();
        }
      };
      bar.appendChild(label);
      bar.appendChild(installBtn);
      document.body.appendChild(bar);
    } catch {}
  })();`;
  mainWindow.webContents.executeJavaScript(script, true).catch(() => undefined);

  // Zero-click update: cleanly close campusView/splash and launch NSIS one-click installer
  autoInstallTimer = setTimeout(() => {
    if (autoInstallPostponed || !autoUpdater) return;
    performQuitAndInstall(`auto-timer-v${safeTag}`);
  }, 4200);
  autoInstallTimer.unref?.();
}

let periodicUpdateTimer = null;

async function runSingleBackgroundUpdateCheck() {
  // 1) Truly automatic silent check & download via electron-updater when running installed Windows EXE
  if (autoUpdater && app.isPackaged) {
    try {
      wireAutoUpdater();
      await autoUpdater.checkForUpdates();
      return;
    } catch (err) {
      logDesktop(`background autoUpdater failed, falling back to release check: ${String(err)}`);
    }
  }

  // 2) Safe fallback banner if electron-updater is unavailable (uses net.fetch for Rimon compatibility)
  try {
    const fetchFn = net && typeof net.fetch === "function" ? net.fetch.bind(net) : fetch;
    const res = await fetchFn(GITHUB_RELEASE_API, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": `biology-hq-desktop/${APP_VERSION}` },
    });
    if (!res.ok) return;
    const json = await res.json();
    const tag = String(json && json.tag_name ? json.tag_name : "").trim();
    const htmlUrl = String(json && json.html_url ? json.html_url : "").trim();
    if (tag && isNewerVersion(tag, APP_VERSION) && isSafeExternalUrl(htmlUrl)) {
      pendingUpdateInfo = { version: tag.replace(/^v/i, ""), url: htmlUrl };
      injectUpdateBannerIfNeeded();
    }
  } catch {
    // silent background check — never disrupts startup or offline mode
  }
}

function checkForUpdatesInBackground() {
  setTimeout(() => {
    void runSingleBackgroundUpdateCheck();
  }, 2000).unref?.();
  if (!periodicUpdateTimer) {
    periodicUpdateTimer = setInterval(() => {
      void runSingleBackgroundUpdateCheck();
    }, 10 * 60 * 1000);
    periodicUpdateTimer.unref?.();
  }
}

function maybeCheckUpdateOnFocus() {
  if (Date.now() - lastFocusUpdateCheckAt < 5 * 60 * 1000) return;
  lastFocusUpdateCheckAt = Date.now();
  void runSingleBackgroundUpdateCheck();
}

function createSplashWindow() {
  destroySplash();
  splashClosed = false;
  splashWindow = new BrowserWindow({
    width: 480,
    height: 320,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    alwaysOnTop: false,
    skipTaskbar: false,
    title: "מפקדת הביולוגיה PRO — ביולוגיה נהורא",
    backgroundColor: "#071320",
    icon: getAppIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  splashWindow.on("closed", () => {
    const wasManualClose = !splashClosed;
    splashWindow = null;
    splashClosed = true;
    if (wasManualClose && mainWindow && !mainWindow.isDestroyed() && !isQuitting) {
      revealMainAndCloseSplash();
    }
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html")).catch(() => undefined);
}

function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    revealMainAndCloseSplash();
    return;
  }

  hasShownMain = false;
  const cleanUA = buildCleanUserAgent();
  const ses = session.fromPartition(SESSION_PARTITION);
  ses.setUserAgent(cleanUA, ACCEPT_LANG_HE);
  applySystemProxyForRimon(session.defaultSession);
  applySystemProxyForRimon(ses);

  createSplashWindow();

  const winState = readWindowState();
  pendingMaximize = winState.isMaximized;

  const windowOptions = {
    width: winState.width,
    height: winState.height,
    minWidth: 960,
    minHeight: 640,
    show: false,
    center: winState.x === undefined || winState.y === undefined,
    title: "מפקדת הביולוגיה PRO — ביולוגיה נהורא",
    icon: getAppIconPath(),
    autoHideMenuBar: true,
    backgroundColor: "#f4f7fa",
    webPreferences: {
      partition: SESSION_PARTITION,
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  };
  if (winState.x !== undefined && winState.y !== undefined) {
    windowOptions.x = winState.x;
    windowOptions.y = winState.y;
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.webContents.setUserAgent(cleanUA);
  mainWindow.setMenuBarVisibility(false);

  mainWindow.once("ready-to-show", () => {
    revealMainAndCloseSplash();
  });

  mainWindow.webContents.on("did-finish-load", () => {
    revealMainAndCloseSplash();
    injectUpdateBannerIfNeeded();
  });

  // Safety timeout so splash NEVER blocks indefinitely
  if (splashSafetyTimer) clearTimeout(splashSafetyTimer);
  splashSafetyTimer = setTimeout(() => {
    revealMainAndCloseSplash();
  }, 4000);

  mainWindow.on("close", () => saveWindowState());
  mainWindow.on("focus", () => maybeCheckUpdateOnFocus());
  mainWindow.on("resized", () => saveWindowState());
  mainWindow.on("moved", () => saveWindowState());

  // Critical fix: when the main window closes, cleanly destroy splash + any child/OAuth popups
  // and terminate the app so no zombie background process can block the next launch!
  mainWindow.on("closed", () => {
    destroyCampusView();
    mainWindow = null;
    hasShownMain = false;
    pendingMaximize = false;
    destroySplash();

    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        try {
          win.destroy();
        } catch {
          // ignore
        }
      }
    }

    if (process.platform !== "darwin" && !isQuitting) {
      isQuitting = true;
      app.quit();
      // Safety net in case a lingering handle delays process exit on Windows
      setTimeout(() => {
        try {
          app.exit(0);
        } catch {
          // ignore
        }
      }, 1500).unref();
    }
  });

  // Recover gracefully if renderer crashes instead of staying invisible
  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    logDesktop(`render-process-gone: ${JSON.stringify(details)}`);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    openOfflinePage();
    revealMainAndCloseSplash();
  });

  // Hidden Admin-only keyboard shortcut: Ctrl+Shift+, opens server config (DevTools: Ctrl+Shift+Alt+I), F11 toggles fullscreen studio
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const ctrlOrCmd = input.control || input.meta;
    if (input.key === "F11" && !ctrlOrCmd && !input.alt) {
      if (campusVisible && mainWindow && !mainWindow.isDestroyed()) {
        event.preventDefault();
        mainWindow.webContents.send("bio:campus-f11");
      }
      return;
    }
    if (ctrlOrCmd && input.shift && (input.code === "Comma" || input.key === "," || input.key === "<")) {
      event.preventDefault();
      openConfigPage();
      return;
    }
    if (ctrlOrCmd && input.shift && input.alt && input.code === "KeyI") {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.toggleDevTools();
    }
  });

  // Clean Hebrew right-click context menu
  mainWindow.webContents.on("context-menu", (_event, params) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const menuItems = [
      ...(params.isEditable
        ? [
            { label: "גזור", role: "cut" },
            { label: "העתק", role: "copy" },
            { label: "הדבק", role: "paste" },
            { type: "separator" },
          ]
        : params.selectionText
          ? [
              { label: "העתק", role: "copy" },
              { type: "separator" },
            ]
          : []),
      { label: "בחר הכל", role: "selectAll" },
      { label: "רענן דף", click: () => mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.reload() },
    ];
    Menu.buildFromTemplate(menuItems).popup({ window: mainWindow });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const effectiveUrl = resolveEffectiveUrl();
    if (isAllowedInternalNavigation(url, effectiveUrl)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 980,
          height: 760,
          autoHideMenuBar: true,
          icon: path.join(__dirname, "icon.png"),
          webPreferences: {
            partition: SESSION_PARTITION,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    openExternalSafe(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-create-window", (childWin) => {
    childWin.webContents.setUserAgent(cleanUA);
    childWin.setMenuBarVisibility(false);
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const effectiveUrl = resolveEffectiveUrl();
    if (!isAllowedInternalNavigation(url, effectiveUrl)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });

  mainWindow.webContents.on("did-finish-load", () => {
    mainOfflineRetried = false;
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame) return;
      if (errorCode === -3) return; // ERR_ABORTED
      if (validatedURL && validatedURL.startsWith("file://")) return;
      logDesktop(`main did-fail-load: ${errorCode} ${errorDescription} ${validatedURL}`);
      // First offline retry: try loading from Electron HTTP/Service Worker cache before falling back to offline.html
      if (!mainOfflineRetried && validatedURL && /^https?:\/\//i.test(validatedURL)) {
        mainOfflineRetried = true;
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.loadURL(validatedURL).catch(() => {
              openOfflinePage();
              revealMainAndCloseSplash();
            });
          }
        }, 350);
        return;
      }
      // Show student-friendly offline screen (never clears CacheStorage or IndexedDB)
      openOfflinePage();
      revealMainAndCloseSplash();
    }
  );

  loadAppOrConfig();
}

function isAllowedStudyDomain(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "about:" ||
      parsed.protocol === "blob:" ||
      parsed.protocol === "data:"
    );
  } catch {
    return false;
  }
}

function isAllowedCampusPopup(rawUrl) {
  return isAllowedStudyDomain(rawUrl);
}

function buildBlockedNoticeHtml(blockedUrl) {
  const safeUrl = String(blockedUrl || "").replace(/[<>"'&]/g, "");
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><title>כתובת חסומה ללימוד בלבד</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:"Segoe UI",Tahoma,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;}
.card{max-width:440px;background:#fff;border:1px solid #cbd5e1;border-radius:20px;padding:28px;text-align:center;box-shadow:0 12px 30px rgba(15,23,42,.08);}
h1{margin:0 0 8px;font-size:18px;color:#0f766e;}p{margin:6px 0;font-size:13px;line-height:1.6;color:#475569;}
.url{font-size:11px;color:#94a3b8;word-break:break-all;margin-top:10px;direction:ltr;}
button{margin-top:16px;border:0;border-radius:12px;background:#0d9488;color:#fff;font-weight:700;padding:10px 20px;cursor:pointer;}</style></head>
<body><div class="card">
<h1>🛡️ הדפדפן מוגבל לאתרי לימוד בלבד</h1>
<p>למען המיקוד והתאימות המלאה לאינטרנט רימון, דפדפן המפקדה פותח רק את קמפוס IL, אתרי משרד החינוך, התחברות Google ואתר המפקדה.</p>
<div class="url">${safeUrl}</div>
<button onclick="location.href='https://campus.gov.il/'">חזור לקמפוס IL</button>
</div></body></html>`)}`;
}

function getCampusState() {
  if (!campusView || !campusView.webContents || campusView.webContents.isDestroyed()) {
    return {
      visible: false,
      url: CAMPUS_HOME_URL,
      title: "קמפוס IL",
      canGoBack: false,
      canGoForward: false,
      loading: false,
      zoomFactor: 1,
      blockedMessage: campusBlockedMessage || undefined,
      oauthError: campusOauthError || undefined,
      rimonBlocked: campusRimonBlocked || undefined,
    };
  }
  const wc = campusView.webContents;
  let zoomFactor = 1;
  try {
    zoomFactor = Math.round((wc.getZoomFactor() || 1) * 100) / 100;
  } catch {
    zoomFactor = 1;
  }
  return {
    visible: campusVisible,
    url: wc.getURL() || CAMPUS_HOME_URL,
    title: wc.getTitle() || "קמפוס IL",
    canGoBack: wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack(),
    canGoForward: wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward(),
    loading: wc.isLoading(),
    zoomFactor,
    blockedMessage: campusBlockedMessage || undefined,
    oauthError: campusOauthError || undefined,
    rimonBlocked: campusRimonBlocked || undefined,
  };
}

function broadcastCampusState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.webContents.send("bio:campus-state-changed", getCampusState());
  } catch {
    // ignore
  }
}

function clampCampusBounds(bounds) {
  if (!mainWindow || mainWindow.isDestroyed() || !bounds) return null;
  const [cw, ch] = mainWindow.getContentSize();
  const vw = Number(bounds.viewportWidth) || 0;
  const vh = Number(bounds.viewportHeight) || 0;
  // Use Math.round for Windows DPI crispness; scale only when renderer page is zoomed
  const scaleX = vw > 0 && Math.abs(cw - vw) > 8 ? cw / vw : 1;
  const scaleY = vh > 0 && Math.abs(ch - vh) > 8 ? ch / vh : 1;
  const x = Math.max(0, Math.min(cw - 10, Math.round((Number(bounds.x) || 0) * scaleX)));
  const y = Math.max(0, Math.min(ch - 10, Math.round((Number(bounds.y) || 0) * scaleY)));
  const width = Math.max(80, Math.min(cw - x, Math.round((Number(bounds.width) || 400) * scaleX)));
  const height = Math.max(80, Math.min(ch - y, Math.round((Number(bounds.height) || 400) * scaleY)));
  return { x, y, width, height };
}

const CAMPUS_HIGHLIGHT_INJECT_SCRIPT = `(() => {
  try {
    if (window.__biohqHighlightWired) return;
    window.__biohqHighlightWired = true;
    const host = document.createElement("div");
    host.id = "biohq-highlight-host";
    host.style.cssText = "all:initial;position:fixed;z-index:2147483647;top:0;left:0;pointer-events:none;";
    const shadow = host.attachShadow({ mode: "closed" });
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "שאל AI על הסימון ✨";
    btn.style.cssText = "pointer-events:auto;display:none;position:fixed;direction:rtl;font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;font-weight:800;color:#fff;background:linear-gradient(135deg,#0d9488,#0f766e);border:1px solid #5eead4;border-radius:999px;padding:5px 12px;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.3);white-space:nowrap;";
    shadow.appendChild(btn);
    let lastText = "";
    const hide = () => { btn.style.display = "none"; };
    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (lastText) {
        console.log("__BIOHQ_HL__:" + JSON.stringify({ text: lastText.slice(0, 1200), url: location.href }));
      }
      hide();
    });
    document.addEventListener("mouseup", () => {
      setTimeout(() => {
        try {
          const sel = window.getSelection();
          const txt = sel ? String(sel.toString() || "").replace(/\\s+/g, " ").trim() : "";
          if (txt.length >= 4 && txt.length <= 1500 && sel && sel.rangeCount > 0) {
            const rect = sel.getRangeAt(0).getBoundingClientRect();
            if (rect.width > 2 && rect.height > 2) {
              lastText = txt;
              const top = Math.max(8, Math.round(rect.top - 36));
              const left = Math.max(8, Math.min(window.innerWidth - 150, Math.round(rect.left + rect.width / 2 - 65)));
              btn.style.top = top + "px";
              btn.style.left = left + "px";
              btn.style.display = "inline-block";
              return;
            }
          }
          hide();
        } catch { hide(); }
      }, 40);
    }, true);
    document.addEventListener("scroll", hide, { passive: true, capture: true });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); }, true);
    (document.documentElement || document.body).appendChild(host);
  } catch {}
})()`;

const CAMPUS_FRAME_READER_SCRIPT = `(() => {
  try {
    const clean = (s) => String(s || "").replace(/\\s+/g, " ").trim();
    const selectedText = clean(window.getSelection ? window.getSelection().toString() : "");

    const headings = [];
    const seenH = new Set();
    document.querySelectorAll("nav[aria-label*='breadcrumb'], .breadcrumbs, h1, h2, h3, .page-title, .unit-title, .problem-header").forEach((el) => {
      const t = clean(el.innerText || el.textContent);
      if (t && t.length > 1 && t.length < 220 && !seenH.has(t)) {
        seenH.add(t);
        headings.push(t);
      }
    });

    const problems = [];
    const seenP = new Set();
    const probNodes = document.querySelectorAll(
      ".problems-wrapper, .xblock-student_view-problem, .problem, .xmodule_CapaModule, fieldset, [role='radiogroup'], .drag-and-drop-problem"
    );
    probNodes.forEach((node, idx) => {
      const rawText = clean(node.innerText || node.textContent);
      if (!rawText || rawText.length < 10) return;
      const sig = rawText.slice(0, 120);
      if (seenP.has(sig)) return;
      seenP.add(sig);

      const choices = [];
      node.querySelectorAll("label, [role='radio'], [role='checkbox'], .choicegroup label, .field").forEach((lbl) => {
        const lt = clean(lbl.innerText || lbl.textContent);
        if (!lt) return;
        const inp = lbl.querySelector("input") || (lbl.htmlFor ? document.getElementById(lbl.htmlFor) : null);
        const checked = Boolean((inp && inp.checked) || lbl.getAttribute("aria-checked") === "true");
        const entry = checked ? "• [מסומן כעת] " + lt : "• " + lt;
        if (!choices.includes(entry)) choices.push(entry);
      });

      node.querySelectorAll("select").forEach((sel, sIdx) => {
        const opts = Array.from(sel.options || [])
          .map((o) => clean(o.text))
          .filter(Boolean);
        if (opts.length > 0) {
          choices.push("תיבת בחירה " + (sIdx + 1) + ": " + opts.join(" / "));
        }
      });

      const draggables = [];
      node.querySelectorAll("[draggable='true'], .draggable, .drag-item, .bank-item, .option-pill").forEach((d) => {
        const dt = clean(d.innerText || d.textContent);
        if (dt && !draggables.includes(dt)) draggables.push(dt);
      });

      let block = "שאלה/תרגיל #" + (idx + 1) + ":\\n" + rawText.slice(0, 1600);
      if (choices.length > 0) block += "\\nאפשרויות שזוהו:\\n" + choices.slice(0, 16).join("\\n");
      if (draggables.length > 0) block += "\\nפריטים לגרירה/שיבוץ במפה: " + draggables.slice(0, 25).join(" | ");
      problems.push(block);
    });

    const tables = [];
    document.querySelectorAll("table").forEach((tbl) => {
      const rows = [];
      tbl.querySelectorAll("tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("th, td")).map((c) => clean(c.innerText || c.textContent));
        if (cells.some(Boolean)) rows.push(cells.join(" | "));
      });
      if (rows.length > 0) tables.push(rows.slice(0, 20).join("\\n"));
    });

    // Video transcript extraction (Open edX transcripts / captions)
    const transcriptChunks = [];
    document.querySelectorAll(
      ".subtitles, .subtitles-menu, .transcript-text, .tc-text, [data-transcript], .closed-captions, .video-transcript, .vjs-text-track-display"
    ).forEach((el) => {
      const t = clean(el.innerText || el.textContent);
      if (t && t.length > 20) transcriptChunks.push(t);
    });
    const transcript = transcriptChunks.join(" ").slice(0, 3500);

    // Visual detection so hybrid mode only runs capturePage() Vision when graphs/images/canvas exist
    let visualCount = 0;
    document.querySelectorAll("img").forEach((im) => {
      const r = im.getBoundingClientRect();
      if (r.width >= 120 && r.height >= 80 && im.complete && !/avatar|logo|icon|badge/i.test(im.className + " " + im.src)) {
        visualCount += 1;
      }
    });
    document.querySelectorAll("canvas").forEach((cv) => {
      const r = cv.getBoundingClientRect();
      if (r.width >= 100 && r.height >= 70) visualCount += 1;
    });
    document.querySelectorAll("svg").forEach((sv) => {
      const r = sv.getBoundingClientRect();
      if (r.width >= 160 && r.height >= 110 && sv.querySelectorAll("path,line,rect,circle,polyline,polygon").length >= 4) {
        visualCount += 1;
      }
    });

    const imageAlts = [];
    document.querySelectorAll("img[alt], figure figcaption, svg title").forEach((im) => {
      const alt = clean(im.getAttribute ? im.getAttribute("alt") || im.textContent : im.textContent);
      if (alt && alt.length > 3 && alt.length < 240 && !imageAlts.includes(alt)) imageAlts.push(alt);
    });

    const mainRoot =
      document.querySelector("#seq_content, .course-wrapper, main, [role='main'], article") || document.body;
    const visibleText = clean(mainRoot ? mainRoot.innerText : "").slice(0, 5500);

    return {
      frameUrl: location.href,
      frameTitle: clean(document.title),
      selectedText,
      headings: headings.slice(0, 14),
      problems: problems.slice(0, 10),
      tables: tables.slice(0, 5),
      transcript,
      imageAlts: imageAlts.slice(0, 12),
      visualCount,
      visibleText,
    };
  } catch (e) {
    return null;
  }
})()`;

async function extractCampusPageData(includeScreenshot = "auto") {
  if (!campusView || !campusView.webContents || campusView.webContents.isDestroyed()) {
    return { ok: false, error: "דפדפן קמפוס IL אינו פתוח כרגע." };
  }
  const wc = campusView.webContents;
  const frames = wc.mainFrame && Array.isArray(wc.mainFrame.framesInSubtree)
    ? wc.mainFrame.framesInSubtree
    : [wc.mainFrame].filter(Boolean);

  const allHeadings = [];
  const allProblems = [];
  const allTables = [];
  const allAlts = [];
  const textChunks = [];
  const transcriptChunks = [];
  let selectedText = "";
  let totalVisuals = 0;

  for (const frame of frames) {
    if (!frame || frame.isDestroyed?.()) continue;
    const fUrl = String(frame.url || "");
    if (!fUrl || fUrl === "about:blank") continue;
    try {
      const snap = await Promise.race([
        frame.executeJavaScript(CAMPUS_FRAME_READER_SCRIPT, true),
        new Promise((resolve) => setTimeout(() => resolve(null), 1400)),
      ]);
      if (!snap) continue;
      if (snap.selectedText && !selectedText) selectedText = snap.selectedText;
      totalVisuals += Number(snap.visualCount || 0);
      if (snap.transcript && snap.transcript.length > 20) {
        transcriptChunks.push(snap.transcript);
      }
      for (const h of snap.headings || []) {
        if (!allHeadings.includes(h)) allHeadings.push(h);
      }
      for (const p of snap.problems || []) {
        if (!allProblems.includes(p)) allProblems.push(p);
      }
      for (const tb of snap.tables || []) {
        if (!allTables.includes(tb)) allTables.push(tb);
      }
      for (const alt of snap.imageAlts || []) {
        if (!allAlts.includes(alt)) allAlts.push(alt);
      }
      if (snap.visibleText && snap.visibleText.length > 25) {
        textChunks.push(snap.visibleText);
      }
    } catch {
      // skip cross-origin or disposed frame error safely
    }
  }

  const url = wc.getURL() || CAMPUS_HOME_URL;
  const title = wc.getTitle() || allHeadings[0] || "קמפוס IL";
  const visibleText = textChunks.join("\n---\n").slice(0, 6500);
  const transcript = transcriptChunks.join("\n").slice(0, 4000);
  const hasVisuals = totalVisuals > 0;
  const shouldCaptureVision = includeScreenshot === true || (includeScreenshot === "auto" && hasVisuals);

  const sections = [
    `כותרת העמוד: ${title}`,
    `כתובת (URL): ${url}`,
  ];
  if (selectedText) {
    sections.push(`טקסט שהתלמיד סימן עם העכבר:\n"${selectedText.slice(0, 1800)}"`);
  }
  if (allHeadings.length > 0) {
    sections.push(`כותרות ומיקום בקורס:\n${allHeadings.slice(0, 12).join(" • ")}`);
  }
  if (allProblems.length > 0) {
    sections.push(`שאלות ותרגילים שזוהו בעמוד (${allProblems.length}):\n${allProblems.join("\n\n").slice(0, 5500)}`);
  }
  if (transcript) {
    sections.push(`תמליל סרטון מהשיעור (נשלף בחינם מה-DOM):\n${transcript.slice(0, 3200)}`);
  }
  if (allTables.length > 0) {
    sections.push(`טבלאות בעמוד:\n${allTables.join("\n\n").slice(0, 2200)}`);
  }
  if (allAlts.length > 0) {
    sections.push(`תיאורי איורים/תמונות בעמוד: ${allAlts.join(" | ")}`);
  }
  if (visibleText) {
    sections.push(`טקסט גלוי מלא מהעמוד:\n${visibleText.slice(0, 4500)}`);
  }

  let dataUrl = undefined;
  let visionCaptured = false;
  if (shouldCaptureVision) {
    try {
      const img = await wc.capturePage();
      const size = img.getSize();
      if (size.width > 10 && size.height > 10) {
        const resized = size.width > 1280 ? img.resize({ width: 1280, quality: "good" }) : img;
        const jpegBuf = resized.toJPEG(78);
        dataUrl = `data:image/jpeg;base64,${jpegBuf.toString("base64")}`;
        visionCaptured = true;
      }
    } catch (err) {
      logDesktop(`readPage screenshot warning: ${String(err)}`);
    }
  }

  return {
    ok: true,
    url,
    title,
    selectedText,
    headings: allHeadings,
    problems: allProblems,
    tables: allTables,
    transcript,
    visibleText,
    questionCount: allProblems.length,
    hasVisuals,
    visualCount: totalVisuals,
    hasTranscript: transcript.length > 20,
    visionCaptured,
    formattedContext: sections.join("\n\n").slice(0, 11800),
    dataUrl,
  };
}

function injectHighlightPillInFrames(wc) {
  if (!wc || wc.isDestroyed()) return;
  const frames = wc.mainFrame && Array.isArray(wc.mainFrame.framesInSubtree)
    ? wc.mainFrame.framesInSubtree
    : [wc.mainFrame].filter(Boolean);
  for (const frame of frames) {
    if (!frame || frame.isDestroyed?.()) continue;
    const fUrl = String(frame.url || "");
    if (!fUrl || fUrl.startsWith("data:") || fUrl === "about:blank") continue;
    frame.executeJavaScript(CAMPUS_HIGHLIGHT_INJECT_SCRIPT, true).catch(() => undefined);
  }
}

function ensureCampusView(initialUrl) {
  if (campusView && campusView.webContents && !campusView.webContents.isDestroyed()) {
    return campusView;
  }
  const cleanUA = buildCleanUserAgent();
  const campusSession = session.fromPartition(CAMPUS_PARTITION);
  campusSession.setUserAgent(cleanUA, ACCEPT_LANG_HE);
  applySystemProxyForRimon(campusSession);

  campusView = new WebContentsView({
    webPreferences: {
      partition: CAMPUS_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  const wc = campusView.webContents;
  wc.setUserAgent(cleanUA, ACCEPT_LANG_HE);

  // Forward F11 fullscreen shortcut when Campus IL view has keyboard focus
  wc.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F11" && !input.control && !input.meta && !input.alt) {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("bio:campus-f11");
      }
    }
  });

  // Listen for Shadow DOM Highlight-to-Ask clicks from inside Campus IL frames
  wc.on("console-message", (_event, _level, message) => {
    if (typeof message === "string" && message.startsWith("__BIOHQ_HL__:")) {
      try {
        const parsed = JSON.parse(message.slice("__BIOHQ_HL__:".length));
        if (parsed?.text && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("bio:campus-highlight", {
            text: String(parsed.text).slice(0, 1200),
            url: parsed.url ? String(parsed.url) : undefined,
          });
        }
      } catch {
        // ignore malformed payload
      }
    }
  });

  // Study-only domain guard for navigations (Rimon safe!)
  wc.on("will-navigate", (ev, url) => {
    if (!isAllowedStudyDomain(url)) {
      ev.preventDefault();
      campusBlockedMessage = "כתובת זו חסומה — הדפדפן מוגבל לקמפוס IL ולאתרי לימוד מאושרים בלבד.";
      broadcastCampusState();
      wc.loadURL(buildBlockedNoticeHtml(url)).catch(() => undefined);
    } else {
      campusBlockedMessage = "";
      campusRimonBlocked = false;
    }
  });

  // Detect Google OAuth disallowed_useragent error & offer emergency external login button
  const checkOauthIssue = (url) => {
    if (typeof url === "string" && /disallowed_useragent|Error%3A%20disallowed/i.test(url)) {
      campusOauthError = true;
      broadcastCampusState();
    } else if (typeof url === "string" && /campus\.gov\.il/i.test(url) && !url.includes("accounts.google.com")) {
      campusOauthError = false;
    }
  };

  // Smooth Google OAuth / Ministry unified SSO popup handling inside persistent Campus IL session
  wc.setWindowOpenHandler(({ url }) => {
    if (isAllowedCampusPopup(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 620,
          height: 760,
          autoHideMenuBar: true,
          title: "התחברות לקמפוס IL",
          icon: getAppIconPath(),
          webPreferences: {
            partition: CAMPUS_PARTITION,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    campusBlockedMessage = "קישור חיצוני נפתח בדפדפן המחשב כדי לשמור על מיקוד ותאימות לסינון.";
    broadcastCampusState();
    openExternalSafe(url);
    return { action: "deny" };
  });

  wc.on("did-create-window", (childWin) => {
    childWin.webContents.setUserAgent(cleanUA);
    childWin.setMenuBarVisibility(false);
    childWin.webContents.on("will-navigate", (ev, url) => {
      checkOauthIssue(url);
      if (!isAllowedCampusPopup(url)) {
        ev.preventDefault();
        openExternalSafe(url);
      }
    });
    childWin.webContents.on("did-navigate", (_e, url) => checkOauthIssue(url));
  });

  wc.on("did-fail-load", (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (errorCode === -3) return;
    if (isMainFrame && /CERT|BLOCKED|RESET|REFUSED|ABORTED/i.test(String(errorDescription || ""))) {
      campusRimonBlocked = true;
      campusBlockedMessage = "נראה שרכיב בדף נחסם בסינון הרשת (רימון) או שהחיבור נקטע — אפשר לנסות שוב או לפתוח בדפדפן החיצוני.";
      logDesktop(`campus did-fail-load: ${errorCode} ${errorDescription} ${validatedURL}`);
      broadcastCampusState();
    }
  });

  wc.on("did-start-loading", broadcastCampusState);
  wc.on("did-stop-loading", () => {
    injectHighlightPillInFrames(wc);
    broadcastCampusState();
  });
  wc.on("did-navigate", (_e, url) => {
    checkOauthIssue(url);
    broadcastCampusState();
  });
  wc.on("did-navigate-in-page", (_e, url) => {
    checkOauthIssue(url);
    broadcastCampusState();
  });
  wc.on("page-title-updated", broadcastCampusState);

  const rawTarget = isSafeExternalUrl(initialUrl) ? String(initialUrl) : CAMPUS_HOME_URL;
  const target = isAllowedStudyDomain(rawTarget) ? rawTarget : CAMPUS_HOME_URL;
  wc.loadURL(target).catch((err) => logDesktop(`campus loadURL failed: ${String(err)}`));
  return campusView;
}

function hideCampusView() {
  if (!campusView || !mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.contentView.removeChildView(campusView);
  } catch {
    // ignore if already removed
  }
  campusVisible = false;
  broadcastCampusState();
}

function destroyCampusView() {
  if (!campusView) return;
  hideCampusView();
  try {
    if (campusView.webContents && !campusView.webContents.isDestroyed()) {
      campusView.webContents.close({ waitForBeforeUnload: false });
    }
  } catch {
    // ignore
  }
  campusView = null;
  campusVisible = false;
}

function sendUpdateStatus(status) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.webContents.send("bio:update-status", status);
  } catch {
    // ignore
  }
}

function wireAutoUpdater() {
  if (!autoUpdater || updaterWired) return;
  updaterWired = true;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = {
    info: (m) => logDesktop(`[updater] ${m}`),
    warn: (m) => logDesktop(`[updater:warn] ${m}`),
    error: (m) => logDesktop(`[updater:err] ${m}`),
    debug: () => undefined,
  };

  autoUpdater.on("checking-for-update", () => {
    sendUpdateStatus({ phase: "checking", messageHe: "בודק אם יש גרסה חדשה…" });
  });
  autoUpdater.on("update-available", (info) => {
    const ver = info && info.version ? String(info.version) : "";
    sendUpdateStatus({
      phase: "available",
      version: ver,
      messageHe: ver ? `נמצאה גרסה חדשה (v${ver})! מוריד ברקע…` : "נמצאה גרסה חדשה! מוריד ברקע…",
    });
  });
  autoUpdater.on("update-not-available", () => {
    sendUpdateStatus({ phase: "not-available", messageHe: "אתה כבר בגרסה העדכנית ביותר!" });
  });
  autoUpdater.on("download-progress", (p) => {
    const pct = p && typeof p.percent === "number" ? Math.round(p.percent) : 0;
    sendUpdateStatus({ phase: "downloading", percent: pct, messageHe: `מוריד עדכון (${pct}%)…` });
  });
  autoUpdater.on("update-downloaded", (info) => {
    const ver = info && info.version ? String(info.version) : "";
    sendUpdateStatus({
      phase: "downloaded",
      version: ver,
      messageHe: "העדכון מוכן! הפעל מחדש כדי להתקין.",
    });
    injectUpdateDownloadedBanner(ver);
  });
  autoUpdater.on("error", (err) => {
    logDesktop(`autoUpdater error: ${err && err.message ? err.message : String(err)}`);
    sendUpdateStatus({
      phase: "error",
      fallbackUrl: DIRECT_EXE_FALLBACK_URL,
      messageHe: "העדכון האוטומטי לא הצליח כרגע (ייתכן בגלל חוסר חתימת קוד). אפשר להוריד ישירות את קובץ ההתקנה המעודכן.",
    });
  });
}

function isTrustedIpcSender(event) {
  try {
    const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
    if (!senderUrl) return false;
    return isAllowedInternalNavigation(senderUrl, resolveEffectiveUrl());
  } catch {
    return false;
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      try {
        mainWindow.moveTop();
      } catch {
        // ignore
      }
      mainWindow.focus();
      destroySplash();
    } else if (app.isReady()) {
      isQuitting = false;
      createWindow();
    }
  });

  app.whenReady().then(() => {
    ipcMain.handle("bio:get-config", (event) => {
      if (!isTrustedIpcSender(event)) return { appUrl: "", userUrl: "", bundledUrl: "" };
      return {
        appUrl: resolveEffectiveUrl(),
        userUrl: readUserConfig().appUrl,
        bundledUrl: readBundledDefaultUrl(),
      };
    });

    ipcMain.handle("bio:save-url", (event, rawUrl) => {
      if (!isTrustedIpcSender(event)) return { ok: false, error: "מקור לא מורשה" };
      const normalized = normalizeUrl(rawUrl);
      if (!normalized) {
        return { ok: false, error: "נא להזין כתובת תקינה" };
      }
      try {
        const parsed = new URL(normalized);
        const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
        if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
          return { ok: false, error: "יש להשתמש בכתובת HTTPS מאובטחת (או localhost לפיתוח)." };
        }
      } catch {
        return { ok: false, error: "פורמט כתובת לא תקין (למשל https://bio.vercel.app)" };
      }
      writeUserConfig({ appUrl: normalized });
      loadAppOrConfig();
      return { ok: true, appUrl: normalized };
    });

    ipcMain.handle("bio:reset-default", (event) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      writeUserConfig({ appUrl: "" });
      const effective = resolveEffectiveUrl();
      if (effective) {
        loadAppOrConfig();
      }
      return { ok: true, appUrl: effective };
    });

    ipcMain.handle("bio:retry-load", (event) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      loadAppOrConfig();
      return { ok: true };
    });

    ipcMain.handle("bio:open-config", (event) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      openConfigPage();
      return { ok: true };
    });

    ipcMain.handle("bio:get-pending-update", (event) => {
      if (!isTrustedIpcSender(event)) return null;
      return pendingUpdateInfo;
    });

    ipcMain.handle("bio:open-external-update", (event, rawUrl) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      const ok = openExternalSafe(rawUrl || (pendingUpdateInfo && pendingUpdateInfo.url) || DIRECT_EXE_FALLBACK_URL);
      return { ok };
    });

    // Safe electron-updater check with fallback to direct Release EXE download
    ipcMain.handle("bio:check-update", async (event) => {
      if (!isTrustedIpcSender(event)) return { ok: false, fallbackUrl: DIRECT_EXE_FALLBACK_URL };
      if (!autoUpdater || !app.isPackaged) {
        return {
          ok: false,
          hasUpdate: false,
          fallbackUrl: DIRECT_EXE_FALLBACK_URL,
          reasonHe: "העדכון האוטומטי פעיל רק בגרסת Windows מותקנת. אפשר להוריד את קובץ ההתקנה המעודכן ישירות.",
        };
      }
      try {
        wireAutoUpdater();
        const result = await autoUpdater.checkForUpdates();
        const remoteVer = result?.updateInfo?.version ? String(result.updateInfo.version) : "";
        const hasUpdate = Boolean(remoteVer && isNewerVersion(remoteVer, APP_VERSION));
        return {
          ok: true,
          hasUpdate,
          version: remoteVer || APP_VERSION,
        };
      } catch (err) {
        logDesktop(`check-update failed: ${err && err.message ? err.message : String(err)}`);
        return {
          ok: false,
          fallbackUrl: DIRECT_EXE_FALLBACK_URL,
          reasonHe: "העדכון האוטומטי לא היה זמין (ייתכן בגלל חוסר חתימת קוד). פותח הורדה ישירה של הגרסה האחרונה.",
        };
      }
    });

    ipcMain.handle("bio:install-update", (event) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      if (!autoUpdater) {
        openExternalSafe(DIRECT_EXE_FALLBACK_URL);
        return { ok: false, fallbackUrl: DIRECT_EXE_FALLBACK_URL };
      }
      const started = performQuitAndInstall("ipc-manual-or-banner");
      if (!started) {
        return {
          ok: false,
          fallbackUrl: DIRECT_EXE_FALLBACK_URL,
          reasonHe: "ההתקנה האוטומטית נכשלה — הורדה ישירה נפתחה בדפדפן.",
        };
      }
      return { ok: true };
    });

    // Campus IL WebContentsView IPC controls
    ipcMain.handle("bio:campus-show", (event, bounds, initialUrl) => {
      if (!isTrustedIpcSender(event) || !mainWindow || mainWindow.isDestroyed()) return { ok: false };
      if (autoInstallTimer || autoInstallInProgress) return { ok: false };
      const view = ensureCampusView(initialUrl);
      const clamped = clampCampusBounds(bounds);
      if (clamped) view.setBounds(clamped);
      if (!campusVisible) {
        try {
          mainWindow.contentView.addChildView(view);
          campusVisible = true;
        } catch (err) {
          logDesktop(`addChildView failed: ${String(err)}`);
        }
      }
      broadcastCampusState();
      return { ok: true };
    });

    ipcMain.handle("bio:campus-bounds", (event, bounds) => {
      if (!isTrustedIpcSender(event) || !campusView || !campusVisible) return { ok: false };
      const clamped = clampCampusBounds(bounds);
      if (clamped) campusView.setBounds(clamped);
      return { ok: true };
    });

    ipcMain.handle("bio:campus-hide", (event) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      hideCampusView();
      return { ok: true };
    });

    ipcMain.handle("bio:toggle-fullscreen", (event, enable) => {
      if (!isTrustedIpcSender(event) || !mainWindow || mainWindow.isDestroyed()) return { ok: false };
      const target = typeof enable === "boolean" ? enable : !mainWindow.isFullScreen();
      mainWindow.setFullScreen(target);
      return { ok: true, isFullScreen: mainWindow.isFullScreen() };
    });

    ipcMain.handle("bio:campus-navigate", (event, rawUrl) => {
      if (!isTrustedIpcSender(event)) return { ok: false, error: "מקור לא מורשה" };
      const normalized = normalizeUrl(rawUrl);
      if (!isSafeExternalUrl(normalized)) return { ok: false, error: "כתובת לא תקינה" };
      if (!isAllowedStudyDomain(normalized)) {
        campusBlockedMessage = "כתובת זו חסומה — הדפדפן מוגבל לקמפוס IL ולאתרי לימוד מאושרים בלבד (אינטרנט רימון בטוח).";
        broadcastCampusState();
        return {
          ok: false,
          error: "הדפדפן מוגבל לקמפוס IL, אתרי משרד החינוך, התחברות Google ואתר המפקדה בלבד.",
        };
      }
      campusBlockedMessage = "";
      campusRimonBlocked = false;
      const view = ensureCampusView(normalized);
      view.webContents.loadURL(normalized).catch((err) => logDesktop(`campus nav error: ${String(err)}`));
      return { ok: true };
    });

    ipcMain.handle("bio:campus-open-external", (event, rawUrl) => {
      if (!isTrustedIpcSender(event)) return { ok: false };
      const target =
        rawUrl ||
        (campusView && !campusView.webContents.isDestroyed() ? campusView.webContents.getURL() : "") ||
        CAMPUS_HOME_URL;
      const ok = openExternalSafe(target);
      return { ok };
    });

    ipcMain.handle("bio:campus-back", (event) => {
      if (!isTrustedIpcSender(event) || !campusView || campusView.webContents.isDestroyed()) return { ok: false };
      if (campusView.webContents.navigationHistory?.canGoBack()) campusView.webContents.navigationHistory.goBack();
      else if (campusView.webContents.canGoBack()) campusView.webContents.goBack();
      return { ok: true };
    });

    ipcMain.handle("bio:campus-forward", (event) => {
      if (!isTrustedIpcSender(event) || !campusView || campusView.webContents.isDestroyed()) return { ok: false };
      if (campusView.webContents.navigationHistory?.canGoForward()) campusView.webContents.navigationHistory.goForward();
      else if (campusView.webContents.canGoForward()) campusView.webContents.goForward();
      return { ok: true };
    });

    ipcMain.handle("bio:campus-reload", (event) => {
      if (!isTrustedIpcSender(event) || !campusView || campusView.webContents.isDestroyed()) return { ok: false };
      campusRimonBlocked = false;
      campusBlockedMessage = "";
      campusView.webContents.reload();
      return { ok: true };
    });

    ipcMain.handle("bio:campus-zoom", (event, action) => {
      if (!isTrustedIpcSender(event) || !campusView || campusView.webContents.isDestroyed()) {
        return { ok: false, zoomFactor: 1 };
      }
      try {
        const cur = campusView.webContents.getZoomFactor() || 1;
        const next =
          action === "in"
            ? Math.min(1.6, Math.round((cur + 0.1) * 100) / 100)
            : action === "out"
              ? Math.max(0.7, Math.round((cur - 0.1) * 100) / 100)
              : 1;
        campusView.webContents.setZoomFactor(next);
        broadcastCampusState();
        return { ok: true, zoomFactor: next };
      } catch {
        return { ok: false, zoomFactor: 1 };
      }
    });

    ipcMain.handle("bio:campus-capture", async (event) => {
      if (!isTrustedIpcSender(event) || !campusView || campusView.webContents.isDestroyed()) {
        return { ok: false, error: "דפדפן קמפוס IL אינו פתוח כרגע." };
      }
      try {
        const img = await campusView.webContents.capturePage();
        const size = img.getSize();
        const resized = size.width > 1280 ? img.resize({ width: 1280, quality: "good" }) : img;
        const jpegBuf = resized.toJPEG(78);
        return { ok: true, dataUrl: `data:image/jpeg;base64,${jpegBuf.toString("base64")}` };
      } catch (err) {
        logDesktop(`campus capture failed: ${String(err)}`);
        return { ok: false, error: "לא הצלחנו לצלם את המסך כרגע. נסה לרענן את החלון." };
      }
    });

    ipcMain.handle("bio:campus-capture-region", async (event, rect) => {
      if (!isTrustedIpcSender(event) || !campusView || campusView.webContents.isDestroyed()) {
        return { ok: false, error: "דפדפן קמפוס IL אינו פתוח כרגע." };
      }
      try {
        const bounds = campusView.getBounds();
        const rx = Math.max(0, Math.round(Number(rect?.x) || 0));
        const ry = Math.max(0, Math.round(Number(rect?.y) || 0));
        const rw = Math.max(20, Math.min(bounds.width - rx, Math.round(Number(rect?.width) || bounds.width)));
        const rh = Math.max(20, Math.min(bounds.height - ry, Math.round(Number(rect?.height) || bounds.height)));
        const img = await campusView.webContents.capturePage({ x: rx, y: ry, width: rw, height: rh });
        const size = img.getSize();
        const resized = size.width > 1280 ? img.resize({ width: 1280, quality: "good" }) : img;
        const jpegBuf = resized.toJPEG(82);
        return { ok: true, dataUrl: `data:image/jpeg;base64,${jpegBuf.toString("base64")}` };
      } catch (err) {
        logDesktop(`campus capture-region failed: ${String(err)}`);
        return { ok: false, error: "חיתוך האזור נכשל — נסה שוב." };
      }
    });

    ipcMain.handle("bio:campus-read-page", async (event, includeScreenshot = "auto") => {
      if (!isTrustedIpcSender(event)) {
        return { ok: false, error: "מקור לא מורשה." };
      }
      const mode = includeScreenshot === "auto" ? "auto" : Boolean(includeScreenshot);
      return extractCampusPageData(mode);
    });

    ipcMain.handle("bio:campus-state", (event) => {
      if (!isTrustedIpcSender(event)) return getCampusState();
      return getCampusState();
    });

    buildAppMenu();
    createWindow();
    wireAutoUpdater();
    checkForUpdatesInBackground();

    app.on("activate", () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        isQuitting = false;
        createWindow();
      }
    });
  });

  app.on("before-quit", () => {
    isQuitting = true;
    destroyCampusView();
    destroySplash();
  });

  app.on("window-all-closed", () => {
    destroySplash();
    if (process.platform !== "darwin") {
      isQuitting = true;
      app.quit();
    }
  });
}
