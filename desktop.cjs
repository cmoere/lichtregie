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
    await window.webContents.executeJavaScript(`(async () => {
      const field = name => document.querySelector('[data-' + name + ']');
      const scenes = field('scene-grid');
      const expect = (condition, message) => { if (!condition) throw Error(message); };
      await document.querySelector('.lp-brand img').decode();
      expect(scenes.children.length === 6 && field('setup').hidden, 'Gottesdienst-Ansicht fehlt');
      scenes.children[2].click();
      expect(scenes.children[2].getAttribute('aria-current') === 'true', 'Szene wurde nicht gewählt');
      expect(field('live-state').textContent.includes('Predigt'), 'Szenenname fehlt');
      expect(!field('live-progress').hidden, 'Überblendung fehlt');
      field('black').click();
      expect(field('live-state').textContent === 'Licht ist aus', 'Licht aus fehlt');
      field('black').click();
      field('setup-tab').click();
      expect(!field('setup').hidden && field('live').hidden, 'Einrichtung fehlt');
      const form = document.querySelector('.lp-form');
      form.elements.cueName.value = 'Abendgottesdienst';
      form.elements.fade.value = '0';
      form.requestSubmit();
      field('live-tab').click();
      expect(scenes.children[6].textContent === 'Abendgottesdienst', 'Eigene Szene fehlt');
      scenes.children[6].click();
      await new Promise(resolve => setTimeout(resolve, 50));
      const saved = JSON.parse(localStorage.getItem('lichtpult-simulator-v1'));
      expect(saved.active === 6 && saved.cues[6].name === 'Abendgottesdienst', 'Szene wurde nicht gespeichert');
    })()`);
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
