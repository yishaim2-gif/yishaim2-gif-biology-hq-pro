/* eslint-disable @typescript-eslint/no-require-imports */
const { app, BrowserWindow, Menu, ipcMain, shell, session, screen } = require("electron");
const fs = require("fs");
const path = require("path");

const APP_VERSION = "3.6.0";
const SESSION_PARTITION = "persist:biohq";

let mainWindow = null;
let splashWindow = null;
let splashClosed = false;
let splashSafetyTimer = null;
let hasShownMain = false;
let pendingMaximize = false;
let isQuitting = false;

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

function checkForUpdatesInBackground() {
  setTimeout(async () => {
    try {
      const res = await fetch(GITHUB_RELEASE_API, {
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
  }, 5000).unref?.();
}

function createSplashWindow() {
  destroySplash();
  splashClosed = false;
  splashWindow = new BrowserWindow({
    width: 420,
    height: 310,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    alwaysOnTop: false,
    skipTaskbar: false,
    title: "מפקדת הביולוגיה PRO",
    backgroundColor: "#0f172a",
    icon: path.join(__dirname, "icon.png"),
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
  ses.setUserAgent(cleanUA);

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
    title: "מפקדת הביולוגיה PRO",
    icon: path.join(__dirname, "icon.png"),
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
  mainWindow.on("resized", () => saveWindowState());
  mainWindow.on("moved", () => saveWindowState());

  // Critical fix: when the main window closes, cleanly destroy splash + any child/OAuth popups
  // and terminate the app so no zombie background process can block the next launch!
  mainWindow.on("closed", () => {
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

  // Hidden Admin-only keyboard shortcut: Ctrl+Shift+, opens server config (DevTools: Ctrl+Shift+Alt+I)
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const ctrlOrCmd = input.control || input.meta;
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

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame) return;
      if (errorCode === -3) return; // ERR_ABORTED
      if (validatedURL && validatedURL.startsWith("file://")) return;
      // Show student-friendly offline screen instead of technical server config
      openOfflinePage();
      revealMainAndCloseSplash();
    }
  );

  loadAppOrConfig();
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
      const ok = openExternalSafe(rawUrl || (pendingUpdateInfo && pendingUpdateInfo.url));
      return { ok };
    });

    buildAppMenu();
    createWindow();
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
