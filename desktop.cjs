"use strict";

const {join} = require("node:path");
const {app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell} = require("electron");
const {startServer, stopServer, startupError} = require("./server.cjs");
const {findUpdate, downloadUpdate} = require("./lib/updates.cjs");

const smokeTest = process.argv.includes("--smoke-test");
const onlineOrigin = "https://lichtregie-szenenplan.corbinmoerchen.chatgpt.site";
let window;
let onlineWindow;
let starting;
let closed = false;
let quitting = false;
let checkingUpdate = false;

const appearanceChoices = new Map([["system", "Systemeinstellung"], ["light", "Hell"], ["dark", "Dunkel"]]);

async function checkUpdates() {
  if (!window || window.isDestroyed() || checkingUpdate || quitting) return;
  checkingUpdate = true;
  try {
    const installed = app.getVersion();
    const update = await findUpdate(installed);
    if (!update) {
      await dialog.showMessageBox(window, {
        type: "info", title: "Softwareupdate", message: `Lichtregie ${installed} ist aktuell.`, buttons: ["OK"]
      });
      return;
    }
    const answer = await dialog.showMessageBox(window, {
      type: "info", title: "Softwareupdate", message: `Lichtregie ${update.version} ist verfügbar.`,
      detail: `Installiert ist ${installed}. Zum Öffnen des Installers wird Lichtregie geschlossen und die DMX-Ausgabe beendet.`,
      buttons: ["Herunterladen und öffnen", "Später"], defaultId: 0, cancelId: 1
    });
    if (answer.response !== 0 || quitting) return;
    window.setProgressBar(0);
    const installer = await downloadUpdate(update, value => {
      if (!window.isDestroyed()) window.setProgressBar(value);
    });
    if (quitting) return;
    const error = await shell.openPath(installer);
    if (error) throw Error(error);
    app.quit();
  } catch (error) {
    if (!quitting) await dialog.showMessageBox(window, {
      type: "error", title: "Softwareupdate", message: "Das Update konnte nicht geöffnet werden.",
      detail: error.message, buttons: ["OK"]
    });
  } finally {
    checkingUpdate = false;
    if (!window.isDestroyed()) window.setProgressBar(-1);
  }
}

function onlineSession() {
  return session.fromPartition("persist:lichtregie-online");
}

async function openOnline() {
  if (onlineWindow && !onlineWindow.isDestroyed()) {
    onlineWindow.focus();
    return;
  }
  onlineWindow = new BrowserWindow({
    parent: window, width: 940, height: 730, title: "Lichtregie · Szenenplan",
    webPreferences: {session: onlineSession(), sandbox: true, contextIsolation: true, nodeIntegration: false}
  });
  onlineWindow.webContents.on("will-navigate", (event, target) => {
    if (new URL(target).protocol !== "https:") event.preventDefault();
  });
  onlineWindow.webContents.setWindowOpenHandler(({url}) => new URL(url).protocol === "https:"
    ? {action: "allow", overrideBrowserWindowOptions: {webPreferences: {session: onlineSession(), sandbox: true, contextIsolation: true, nodeIntegration: false}}}
    : {action: "deny"});
  await onlineWindow.loadURL(onlineOrigin);
}

async function requestOnlinePlan(options) {
  const response = await onlineSession().fetch(`${onlineOrigin}/api/plan`, {
    credentials: "include", redirect: "manual", signal: AbortSignal.timeout(10000),
    ...options
  });
  if ([401, 403, 302, 307].includes(response.status) || response.type === "opaqueredirect") {
    throw Error("Melde dich zuerst über „Online-Szenenplan öffnen“ an.");
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw Error("Der Szenenplan ist gerade nicht erreichbar. Prüfe deine Anmeldung und die Internetverbindung.");
  }
  const plan = await response.json();
  if (!response.ok) throw Error(plan.error || "Der Szenenplan ist gerade nicht erreichbar.");
  return plan;
}

function setMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label: process.platform === "darwin" ? "Lichtregie" : "Datei", submenu: [
      {label: "Einstellungen …", click: () => window?.webContents.send("lichtregie:open-settings")},
      {label: "Nach Updates suchen …", click: checkUpdates},
      {type: "separator"},
      {label: "Lichtregie beenden", role: "quit"}
    ]},
    {label: "Bearbeiten", submenu: [
      {label: "Rückgängig", role: "undo"}, {label: "Wiederholen", role: "redo"},
      {type: "separator"},
      {label: "Ausschneiden", role: "cut"}, {label: "Kopieren", role: "copy"},
      {label: "Einfügen", role: "paste"}, {label: "Alles auswählen", role: "selectAll"}
    ]},
    {label: "Ansicht", submenu: [
      {label: "Darstellung", submenu: Array.from(appearanceChoices, ([value, label]) => ({
        type: "radio", label, checked: nativeTheme.themeSource === value,
        click: () => window?.webContents.send("lichtregie:select-appearance", value)
      }))},
      {type: "separator"},
      {label: "Vergrößern", role: "zoomIn"}, {label: "Verkleinern", role: "zoomOut"},
      {label: "Originalgröße", role: "resetZoom"}, {label: "Vollbild", role: "togglefullscreen"}
    ]}
  ]));
}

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
      preload: join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  window.webContents.setWindowOpenHandler(() => ({action: "deny"}));
  window.webContents.on("will-navigate", (event, target) => {
    if (target !== `${url}/`) event.preventDefault();
  });
  const isLocal = event => event.sender === window.webContents && event.senderFrame?.url === `${url}/`;
  ipcMain.handle("lichtregie:update", event => isLocal(event) ? checkUpdates() : undefined);
  ipcMain.handle("lichtregie:online-sign-in", event => isLocal(event) ? openOnline() : undefined);
  ipcMain.handle("lichtregie:online-plan", event => isLocal(event) ? requestOnlinePlan() : undefined);
  ipcMain.handle("lichtregie:online-save", (event, plan) => isLocal(event) ? requestOnlinePlan({
    method: "PUT", headers: {"Content-Type": "application/json", Origin: onlineOrigin}, body: JSON.stringify(plan)
  }) : undefined);
  ipcMain.on("lichtregie:appearance", (event, value) => {
    if (!isLocal(event) || !appearanceChoices.has(value) || nativeTheme.themeSource === value) return;
    nativeTheme.themeSource = value;
    setMenu();
  });
  setMenu();
  await window.loadURL(url);

  if (smokeTest) {
    await window.webContents.executeJavaScript(`(async () => {
      const field = name => document.getElementById('lps').querySelector('[data-' + name + ']');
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
      expect(!field('setup').hidden && field('live').hidden, 'Programmer fehlt');
      expect(field('pan').closest('label').hidden && field('gobo').closest('label').hidden, 'Ungepatchte Eigenschaften sind sichtbar');
      const form = document.querySelector('.lp-form');
      field('cues').children[2].firstElementChild.click();
      expect(form.elements.cueName.value === 'Predigt', 'Szene wurde nicht zum Bearbeiten geladen');
      document.querySelector('[data-fixture-group=all]').click();
      field('level').value = '37';
      field('level').dispatchEvent(new Event('input', {bubbles: true}));
      form.requestSubmit();
      const programmed = JSON.parse(localStorage.getItem('lichtpult-simulator-v1'));
      expect(programmed.cues[2].lights.every(light => light.level === 37), 'Gruppenprogrammierung fehlt');
      expect(programmed.lights[0].level === 90, 'Der Programmer hat die Live-Ausgabe geändert');
      field('new-cue').click();
      form.elements.cueName.value = 'Abendgottesdienst';
      form.elements.fade.value = '0';
      form.requestSubmit();
      field('live-tab').click();
      expect(scenes.children[6].textContent === 'Abendgottesdienst', 'Eigene Szene fehlt');
      scenes.children[6].click();
      await new Promise(resolve => setTimeout(resolve, 50));
      const saved = JSON.parse(localStorage.getItem('lichtpult-simulator-v1'));
      expect(saved.active === 6 && saved.cues[6].name === 'Abendgottesdienst', 'Szene wurde nicht gespeichert');
      field('patch-tab').click();
      const patchRow = field('dmx-addresses').firstElementChild;
      patchRow.querySelector('select').value = 'dimmerRgb';
      patchRow.querySelector('.lp-profile input').value = '21';
      patchRow.querySelector('.lp-profile button').click();
      const patch = JSON.parse(localStorage.getItem('lichtpult-simulator-v1')).fixtures;
      expect(patch[0].channels.slice(0, 4).join(',') === '21,22,23,24', 'Geräteprofil fehlt');
      expect(field('monitor').children[20].classList.contains('lp-channel-assigned'), 'DMX-Monitor fehlt');
      const add = field('add-device');
      add.elements.fixtureName.value = 'Proben-Head';
      add.elements.fixtureProfile.value = 'moving';
      add.elements.fixtureProfile.dispatchEvent(new Event('change', {bubbles: true}));
      add.requestSubmit();
      const head = field('dmx-addresses').lastElementChild;
      const slots = head.querySelectorAll('[data-dmx-channel]');
      for (let index = 0; index < 6; index += 1) {
        slots[index].value = String(31 + index);
        slots[index].dispatchEvent(new Event('change', {bubbles: true}));
      }
      field('setup-tab').click();
      expect(!field('pan').closest('label').hidden && field('gobo').closest('label').hidden, 'Geräteauswahl filtert die Eigenschaften nicht');
      const beforeLayout = JSON.parse(localStorage.getItem('lichtpult-simulator-v1')).fixtures[4].x;
      field('stage-layout').click();
      field('stage-hits').lastElementChild.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
      const afterLayout = JSON.parse(localStorage.getItem('lichtpult-simulator-v1')).fixtures[4].x;
      expect(afterLayout === beforeLayout + 1, 'Position im Bühnenlayout wurde nicht gespeichert');
      field('stage-layout').click();
      field('pan').value = '75';
      field('pan').dispatchEvent(new Event('input', {bubbles: true}));
      field('effect-kind').value = 'circle';
      field('effect-kind').dispatchEvent(new Event('change', {bubbles: true}));
      form.requestSubmit();
      const programmedHead = JSON.parse(localStorage.getItem('lichtpult-simulator-v1'));
      expect(programmedHead.cues[6].lights[4].pan === 75 && programmedHead.cues[6].lights[4].effect.kind === 'circle', 'Der Bewegungseffekt fehlt in der Szene');
      expect(programmedHead.lights[4].pan === 50, 'Programmer verändert die Live-Position');
      field('patch-tab').click();
      window.confirm = () => true;
      field('dmx-addresses').lastElementChild.querySelector('th button').click();
      field('setup-tab').click();
      expect(field('pan').closest('label').hidden, 'Entfernte Geräte erscheinen weiter im Programmer');
      field('settings-tab').click();
      expect(!field('settings').hidden && !field('update-setting').hidden, 'Einstellungen fehlen');
      const appearance = field('appearance');
      appearance.value = 'dark';
      appearance.dispatchEvent(new Event('change', {bubbles: true}));
      expect(getComputedStyle(document.documentElement).colorScheme === 'dark', 'Dunkelmodus fehlt');
      appearance.value = 'light';
      appearance.dispatchEvent(new Event('change', {bubbles: true}));
      expect(localStorage.getItem('lichtregie-appearance') === 'light', 'Darstellung wurde nicht gespeichert');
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
