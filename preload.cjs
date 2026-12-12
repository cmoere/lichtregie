"use strict";

const {contextBridge, ipcRenderer} = require("electron");

contextBridge.exposeInMainWorld("lichtregie", {
  update: () => ipcRenderer.invoke("lichtregie:update"),
  signIn: () => ipcRenderer.invoke("lichtregie:online-sign-in"),
  readOnlinePlan: () => ipcRenderer.invoke("lichtregie:online-plan"),
  saveOnlinePlan: plan => ipcRenderer.invoke("lichtregie:online-save", plan),
  openSource: url => ipcRenderer.invoke("lichtregie:open-source", url),
  printPatch: () => ipcRenderer.invoke("lichtregie:print-patch"),
  setAppearance: value => ipcRenderer.send("lichtregie:appearance", value),
  onAppearance: callback => { ipcRenderer.on("lichtregie:select-appearance", (_event, value) => callback(value)); },
  onSettings: callback => { ipcRenderer.on("lichtregie:open-settings", () => callback()); }
});
