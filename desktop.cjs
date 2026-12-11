"use strict";

const {app, BrowserWindow, dialog} = require("electron");
const {startServer, stopServer, startupError} = require("./server.cjs");

const smokeTest = process.argv.includes("--smoke-test");
let window;
let starting;
let closed = false;
let quitting = false;

async function openWindow() {
  starting = startServer();
  const url = await starting;
  if (quitting) return;

  window = new BrowserWindow({
    width: 1250,
    height: 850,
    minWidth: 430,
    minHeight: 470,
    show: !smokeTest,
    title: "Lichtregie",
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  window.webContents.setWindowOpenHandler(() => ({action: "deny"}));
  window.webContents.on("will-navigate", (event, target) => {
    if (target !== `${url}/`) event.preventDefault();
  });
  await window.loadURL(url);

  if (smokeTest) {
    const ready = await window.webContents.executeJavaScript(
      'document.querySelector("[data-cues]").children.length === 3'
    );
    if (!ready) throw Error("Die Lichtpult-Oberfläche wurde nicht initialisiert.");
    app.quit();
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", event => {
    if (!starting || closed) return;
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    const deadline = setTimeout(() => app.exit(1), 2500);
    starting.then(stopServer, () => {}).catch(error => {
      console.error(error.message);
    }).finally(() => {
      closed = true;
      clearTimeout(deadline);
      app.quit();
    });
  });
  app.whenReady().then(openWindow).catch(error => {
    const message = startupError(error);
    if (quitting) return;
    if (smokeTest) {
      console.error(message);
      app.exit(1);
    } else {
      dialog.showErrorBox("Lichtregie konnte nicht starten", message);
      app.quit();
    }
  });
}
