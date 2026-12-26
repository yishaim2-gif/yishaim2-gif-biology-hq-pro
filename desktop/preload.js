/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require("electron");

/**
 * Strictly scoped, validated IPC surface exposed to the renderer.
 * No Node.js APIs, raw ipcRenderer, or arbitrary channel access are exposed.
 */
contextBridge.exposeInMainWorld("bioDesktop", {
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
});
