/* eslint-disable @typescript-eslint/no-require-imports */
const { app, BrowserWindow, Menu, ipcMain, shell, session } = require("electron");
const fs = require("fs");
const path = require("path");

const APP_VERSION = "3.2";
const SESSION_PARTITION = "persist:biohq";

let mainWindow = null;
let splashWindow = null;
let splashClosed = false;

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

function isAllowedInternalNavigation(targetUrl, appUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol === "file:") return true;
    if (appUrl) {
      const base = new URL(appUrl);
      if (parsed.origin === base.origin) return true;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "auth.puter.com" ||
      host === "puter.com" ||
      host.endsWith(".puter.com") ||
      host.endsWith(".puter.site")
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function revealMainAndCloseSplash() {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
    mainWindow.show();
    mainWindow.focus();
  }
  if (splashWindow && !splashWindow.isDestroyed() && !splashClosed) {
    splashClosed = true;
    splashWindow.close();
    splashWindow = null;
  }
}

function openConfigPage(reason = "") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const query = reason ? { error: reason } : undefined;
  mainWindow.loadFile(path.join(__dirname, "config.html"), { query });
}

function openOfflinePage() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadFile(path.join(__dirname, "offline.html"));
}

function loadAppOrConfig() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const effectiveUrl = resolveEffectiveUrl();
  if (!effectiveUrl) {
    openConfigPage();
    return;
  }
  mainWindow.loadURL(effectiveUrl).catch(() => {
    openOfflinePage();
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
          click: () => mainWindow && mainWindow.webContents.reload(),
        },
        {
          label: "רענון קשיח",
          accelerator: "CmdOrCtrl+Shift+R",
          click: () => mainWindow && mainWindow.webContents.reloadIgnoringCache(),
        },
        { type: "separator" },
        {
          label: "הגדלה (Zoom In)",
          accelerator: "CmdOrCtrl+=",
          click: () => {
            if (!mainWindow) return;
            const current = mainWindow.webContents.getZoomLevel();
            mainWindow.webContents.setZoomLevel(Math.min(3, current + 0.5));
          },
        },
        {
          label: "הקטנה (Zoom Out)",
          accelerator: "CmdOrCtrl+-",
          click: () => {
            if (!mainWindow) return;
            const current = mainWindow.webContents.getZoomLevel();
            mainWindow.webContents.setZoomLevel(Math.max(-3, current - 0.5));
          },
        },
        {
          label: "זום רגיל (100%)",
          accelerator: "CmdOrCtrl+0",
          click: () => {
            if (mainWindow) mainWindow.webContents.setZoomLevel(0);
          },
        },
        { type: "separator" },
        {
          label: "מסך מלא",
          accelerator: "F11",
          click: () => {
            if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen());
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

function readWindowState() {
  try {
    const p = getWindowStatePath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
      return {
        width: Number(parsed.width) >= 800 ? Number(parsed.width) : 1360,
        height: Number(parsed.height) >= 600 ? Number(parsed.height) : 860,
        x: typeof parsed.x === "number" ? parsed.x : undefined,
        y: typeof parsed.y === "number" ? parsed.y : undefined,
        isMaximized: Boolean(parsed.isMaximized),
      };
    }
  } catch {
    // fallback default
  }
  return { width: 1360, height: 860, x: undefined, y: undefined, isMaximized: false };
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const isMaximized = mainWindow.isMaximized();
    const bounds = mainWindow.getNormalBounds();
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

function createSplashWindow() {
  splashClosed = false;
  splashWindow = new BrowserWindow({
    width: 420,
    height: 310,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#0f172a",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"));
}

function createWindow() {
  const cleanUA = buildCleanUserAgent();
  const ses = session.fromPartition(SESSION_PARTITION);
  ses.setUserAgent(cleanUA);

  createSplashWindow();

  const winState = readWindowState();
  mainWindow = new BrowserWindow({
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: "מפקדת הביולוגיה PRO",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    backgroundColor: "#f4f7fa",
    webPreferences: {
      partition: SESSION_PARTITION,
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  mainWindow.webContents.setUserAgent(cleanUA);
  mainWindow.setMenuBarVisibility(false);

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once("ready-to-show", () => {
    revealMainAndCloseSplash();
  });

  mainWindow.webContents.on("did-finish-load", () => {
    revealMainAndCloseSplash();
  });

  // Safety timeout so splash never blocks indefinitely
  setTimeout(() => {
    revealMainAndCloseSplash();
  }, 6000);

  mainWindow.on("close", () => saveWindowState());
  mainWindow.on("resized", () => saveWindowState());
  mainWindow.on("moved", () => saveWindowState());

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
      if (mainWindow) mainWindow.webContents.toggleDevTools();
    }
  });

  // Clean Hebrew right-click context menu
  mainWindow.webContents.on("context-menu", (_event, params) => {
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
      { label: "רענן דף", click: () => mainWindow && mainWindow.webContents.reload() },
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
          },
        },
      };
    }
    shell.openExternal(url);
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
      shell.openExternal(url);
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

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    ipcMain.handle("bio:get-config", () => ({
      appUrl: resolveEffectiveUrl(),
      userUrl: readUserConfig().appUrl,
      bundledUrl: readBundledDefaultUrl(),
    }));

    ipcMain.handle("bio:save-url", (_event, rawUrl) => {
      const normalized = normalizeUrl(rawUrl);
      if (!normalized) {
        return { ok: false, error: "נא להזין כתובת תקינה" };
      }
      try {
        new URL(normalized);
      } catch {
        return { ok: false, error: "פורמט כתובת לא תקין (למשל https://bio.vercel.app)" };
      }
      writeUserConfig({ appUrl: normalized });
      loadAppOrConfig();
      return { ok: true, appUrl: normalized };
    });

    ipcMain.handle("bio:reset-default", () => {
      writeUserConfig({ appUrl: "" });
      const effective = resolveEffectiveUrl();
      if (effective) {
        loadAppOrConfig();
      }
      return { ok: true, appUrl: effective };
    });

    ipcMain.handle("bio:retry-load", () => {
      loadAppOrConfig();
      return { ok: true };
    });

    ipcMain.handle("bio:open-config", () => {
      openConfigPage();
      return { ok: true };
    });

    buildAppMenu();
    createWindow();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
