/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bioDesktop", {
  getConfig: () => ipcRenderer.invoke("bio:get-config"),
  saveUrl: (appUrl) => ipcRenderer.invoke("bio:save-url", appUrl),
  resetDefault: () => ipcRenderer.invoke("bio:reset-default"),
  retryLoad: () => ipcRenderer.invoke("bio:retry-load"),
  openConfig: () => ipcRenderer.invoke("bio:open-config"),
});
