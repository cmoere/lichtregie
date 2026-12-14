"use strict";

const {contextBridge, ipcRenderer} = require("electron");

contextBridge.exposeInMainWorld("lichtregie", {
  platform: process.platform,
  systemAudioCapture: () => ipcRenderer.invoke("pgb-light:system-audio"),
  desktopSettings: change => ipcRenderer.invoke("pgb-light:desktop-settings",change),
  authorizeLocalWorkspace: () => ipcRenderer.invoke("pgb-light:local-workspace"),
  update: () => ipcRenderer.invoke("lichtregie:update"),
  updates: {
    status: () => ipcRenderer.invoke("pgb-light:updates", "status"),
    check: () => ipcRenderer.invoke("pgb-light:updates", "check"),
    download: () => ipcRenderer.invoke("pgb-light:updates", "download"),
    cancelDownload: () => ipcRenderer.invoke("pgb-light:updates", "cancel"),
    install: () => ipcRenderer.invoke("pgb-light:updates", "install"),
    preferences: () => ipcRenderer.invoke("pgb-light:updates", "preferences"),
    setPreferences: patch => ipcRenderer.invoke("pgb-light:updates", "set-preferences", patch),
    metadata: () => ipcRenderer.invoke("pgb-light:updates", "metadata"),
    onStatus: callback => { ipcRenderer.on("pgb-light:update-status", (_event, status) => callback(status)); }
  },
  reportOutput: active => ipcRenderer.send("pgb-light:output-state", active === true),
  signIn: () => ipcRenderer.invoke("lichtregie:online-sign-in"),
  readOnlinePlan: () => ipcRenderer.invoke("lichtregie:online-plan"),
  saveOnlinePlan: plan => ipcRenderer.invoke("lichtregie:online-save", plan),
  openSource: url => ipcRenderer.invoke("lichtregie:open-source", url),
  printPatch: () => ipcRenderer.invoke("lichtregie:print-patch"),
  printDocument: payload => ipcRenderer.invoke("pgb-light:print-document",payload),
  saveDocumentPdf: payload => ipcRenderer.invoke("pgb-light:save-document-pdf",payload),
  openMonitor: () => ipcRenderer.invoke("pgb-light:open-monitor"),
  setAppearance: value => ipcRenderer.send("lichtregie:appearance", value),
  setLanguage: value => ipcRenderer.send("pgb-light:language", value),
  onCommand: callback => { ipcRenderer.on("pgb-light:command", (_event, id) => callback(id)); },
  onAppearance: callback => { ipcRenderer.on("lichtregie:select-appearance", (_event, value) => callback(value)); },
  onSettings: callback => { ipcRenderer.on("lichtregie:open-settings", (_event, section) => callback(section)); }
});
