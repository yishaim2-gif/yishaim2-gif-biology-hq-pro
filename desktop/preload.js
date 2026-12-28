/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require("electron");

/**
 * Strictly scoped, validated IPC surface exposed to the renderer (v3.8.1).
 * No Node.js APIs, raw ipcRenderer, or arbitrary channel access are exposed.
 */
contextBridge.exposeInMainWorld("bioDesktop", {
  appVersion: "3.8.1",
  getConfig: () => ipcRenderer.invoke("bio:get-config"),
  saveUrl: (appUrl) => ipcRenderer.invoke("bio:save-url", typeof appUrl === "string" ? appUrl : ""),
  resetDefault: () => ipcRenderer.invoke("bio:reset-default"),
  retryLoad: () => ipcRenderer.invoke("bio:retry-load"),
  openConfig: () => ipcRenderer.invoke("bio:open-config"),
  getPendingUpdate: () => ipcRenderer.invoke("bio:get-pending-update"),
  openExternalUpdate: (url) =>
    ipcRenderer.invoke("bio:open-external-update", typeof url === "string" ? url : ""),
  onUpdateAvailable: (cb) => {
    if (typeof cb !== "function") return () => undefined;
    const listener = (_event, info) => cb(info);
    ipcRenderer.on("bio:update-available", listener);
    return () => ipcRenderer.removeListener("bio:update-available", listener);
  },
  checkForUpdate: () => ipcRenderer.invoke("bio:check-update"),
  downloadAndInstallUpdate: () => ipcRenderer.invoke("bio:install-update"),
  onUpdateStatus: (cb) => {
    if (typeof cb !== "function") return () => undefined;
    const listener = (_event, status) => cb(status);
    ipcRenderer.on("bio:update-status", listener);
    return () => ipcRenderer.removeListener("bio:update-status", listener);
  },
  toggleFullscreen: (enable) =>
    ipcRenderer.invoke("bio:toggle-fullscreen", typeof enable === "boolean" ? enable : undefined),
  campus: {
    show: (bounds, initialUrl) =>
      ipcRenderer.invoke("bio:campus-show", bounds, typeof initialUrl === "string" ? initialUrl : ""),
    setBounds: (bounds) => ipcRenderer.invoke("bio:campus-bounds", bounds),
    hide: () => ipcRenderer.invoke("bio:campus-hide"),
    navigate: (url) => ipcRenderer.invoke("bio:campus-navigate", typeof url === "string" ? url : ""),
    openExternal: (url) =>
      ipcRenderer.invoke("bio:campus-open-external", typeof url === "string" ? url : ""),
    goBack: () => ipcRenderer.invoke("bio:campus-back"),
    goForward: () => ipcRenderer.invoke("bio:campus-forward"),
    reload: () => ipcRenderer.invoke("bio:campus-reload"),
    setZoom: (action) =>
      ipcRenderer.invoke("bio:campus-zoom", typeof action === "string" ? action : "reset"),
    capture: () => ipcRenderer.invoke("bio:campus-capture"),
    captureRegion: (rect) => ipcRenderer.invoke("bio:campus-capture-region", rect),
    readPage: (includeScreenshot = "auto") =>
      ipcRenderer.invoke("bio:campus-read-page", includeScreenshot),
    getState: () => ipcRenderer.invoke("bio:campus-state"),
    onState: (cb) => {
      if (typeof cb !== "function") return () => undefined;
      const listener = (_event, state) => cb(state);
      ipcRenderer.on("bio:campus-state-changed", listener);
      return () => ipcRenderer.removeListener("bio:campus-state-changed", listener);
    },
    onHighlight: (cb) => {
      if (typeof cb !== "function") return () => undefined;
      const listener = (_event, payload) => cb(payload);
      ipcRenderer.on("bio:campus-highlight", listener);
      return () => ipcRenderer.removeListener("bio:campus-highlight", listener);
    },
    onFullscreenToggle: (cb) => {
      if (typeof cb !== "function") return () => undefined;
      const listener = () => cb();
      ipcRenderer.on("bio:campus-f11", listener);
      return () => ipcRenderer.removeListener("bio:campus-f11", listener);
    },
  },
});
