"use strict";

const {join} = require("node:path");
const {tmpdir} = require("node:os");
const {mkdtemp,readFile,rm,writeFile} = require("node:fs/promises");
const {app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, screen, session, shell} = require("electron");
const {startServer, stopServer, startupError} = require("./server.cjs");
const {findUpdate, downloadUpdate} = require("./lib/updates.cjs");
const {documentOutput} = require("./lib/document-output.cjs");

const smokeTest = process.argv.includes("--smoke-test");
const onlineOrigin = "https://lichtregie-szenenplan.corbinmoerchen.chatgpt.site";
let window;
let onlineWindow;
let monitorWindow;
let starting;
let closed = false;
let quitting = false;
let checkingUpdate = false;
let smokeInventory;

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
    {label: process.platform === "darwin" ? "PGB Light" : "Datei", submenu: [
      {label: "Einstellungen …", click: () => window?.webContents.send("lichtregie:open-settings")},
      {label: "Druckvorschau …", accelerator:"CmdOrCtrl+P", click:()=>window?.webContents.send("pgb-light:open-print-preview")},
      {label: "Nach Updates suchen …", click: checkUpdates},
      {type: "separator"},
      {label: "PGB Light beenden", role: "quit"}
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
async function openMonitorWindow(url) {
  if (monitorWindow && !monitorWindow.isDestroyed()) { monitorWindow.focus(); return; }
  const file = join(smokeInventory || app.getPath("userData"),"pgb-light-monitor.json");
  let bounds = {width:760,height:590};
  try {
    const saved = JSON.parse(await readFile(file,"utf8"));
    if ([saved.x,saved.y,saved.width,saved.height].every(Number.isInteger) && screen.getAllDisplays().some(({workArea})=>
      saved.x+80>=workArea.x && saved.x+80<workArea.x+workArea.width &&
      saved.y+40>=workArea.y && saved.y+40<workArea.y+workArea.height)) {
      bounds = {x:saved.x,y:saved.y,width:Math.max(390,saved.width),height:Math.max(350,saved.height)};
    }
  } catch { /* Start with the default window bounds. */ }
  if (monitorWindow && !monitorWindow.isDestroyed()) { monitorWindow.focus(); return; }
  const view = new BrowserWindow({...bounds,minWidth:390,minHeight:350,title:"Ausgabemonitor · PGB Light",show:!smokeTest,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,
      ...(smokeTest?{partition:"lichtregie-smoke"}:{})}});
  monitorWindow = view;
  view.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  view.webContents.on("will-navigate",event=>event.preventDefault());
  view.on("close",()=>{const current=view.getNormalBounds(); writeFile(file,JSON.stringify(current)).catch(()=>{});});
  view.on("closed",()=>{if (monitorWindow===view) monitorWindow=null;});
  await view.loadURL(url+"/monitor");
}

async function openWindow() {
  if (smokeTest) smokeInventory = await mkdtemp(join(tmpdir(), "lichtregie-smoke-inventory-"));
  const inventoryPath = smokeInventory ? join(smokeInventory, "inventory.sqlite") :
    process.env.LICHTREGIE_INVENTORY_DB || join(app.getPath("userData"), "inventory.sqlite");
  starting = startServer({inventoryPath, inventoryEnvironment: smokeTest ? {} : process.env});
  const url = await starting;
  if (quitting) return;

  window = new BrowserWindow({
    width: 1250,
    height: 850,
    minWidth: 430,
    minHeight: 470,
    show: !smokeTest,
    title: "PGB Light",
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      ...(smokeTest ? {partition: "lichtregie-smoke"} : {}),
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  window.webContents.setWindowOpenHandler(() => ({action: "deny"}));
  window.on("closed",()=>{if (monitorWindow && !monitorWindow.isDestroyed()) monitorWindow.close();});
  window.webContents.on("will-navigate", (event, target) => {
    if (target !== `${url}/`) event.preventDefault();
  });
  const isLocal = event => event.sender === window.webContents && event.senderFrame?.url === `${url}/`;
  ipcMain.handle("lichtregie:update", event => isLocal(event) ? checkUpdates() : undefined);
  ipcMain.handle("lichtregie:online-sign-in", event => isLocal(event) ? openOnline() : undefined);
  ipcMain.handle("lichtregie:online-plan", event => isLocal(event) ? requestOnlinePlan() : undefined);
  ipcMain.handle("lichtregie:open-source", (event, url) => {
    if (!isLocal(event) || typeof url !== "string" || url.length > 2048) return;
    const target = new URL(url);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) return;
    return shell.openExternal(target.href);
  });
  ipcMain.handle("pgb-light:open-monitor",event=>isLocal(event)?openMonitorWindow(url):undefined);
  ipcMain.handle("pgb-light:print-document",(event,payload)=>isLocal(event)?documentOutput(window,url,payload,"print"):undefined);
  ipcMain.handle("pgb-light:save-document-pdf",(event,payload)=>isLocal(event)?documentOutput(window,url,payload,"pdf"):undefined);
  ipcMain.handle("lichtregie:print-patch", async event => {
    if (!isLocal(event)) return;
    const choice = await dialog.showMessageBox(window, {
      type: "question", message: "DMX-Patch ausgeben", buttons: ["Als PDF speichern", "Drucken", "Abbrechen"],
      defaultId: 0, cancelId: 2
    });
    if (choice.response === 0) {
      const file = await dialog.showSaveDialog(window, {
        title: "DMX-Patch als PDF speichern", defaultPath: "lichtregie-patch.pdf", filters: [{name: "PDF", extensions: ["pdf"]}]
      });
      if (!file.canceled && file.filePath) {
        const pdf = await window.webContents.printToPDF({printBackground: true, pageSize: "A4"});
        await writeFile(file.filePath, pdf);
      }
    } else if (choice.response === 1) {
      await new Promise((resolve, reject) => window.webContents.print({printBackground: true}, (success, reason) => {
        if (success || /cancel/i.test(reason)) resolve();
        else reject(Error(reason || "Der Druckauftrag konnte nicht gestartet werden."));
      }));
    }
  });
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
      expect(scenes.children.length === 0 && !field('empty').hidden && field('setup').hidden, 'Ein neues Projekt muss leer sein');
      expect(!document.querySelector('canvas'), 'Bühnenanimation im Pult');
      expect(field('go').disabled && field('black').disabled && field('live-progress').hidden, 'Live-Steuerung ist ohne USB aktiv');
      expect(field('live-state').textContent === 'Ausgabe aus', 'Ausgabestatus ohne USB ist falsch');
      const key = document.querySelector('meta[name=lichtregie-session]').content;
      const inventory = async (action, body) => {
        const response = await fetch('/inventory', {
          method: 'POST', headers: {'Content-Type': 'application/json', 'X-Lichtpult-Key': key},
          body: JSON.stringify({action, body})
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error);
        return result;
      };
      expect((await inventory('snapshot')).assets.length === 0, 'Inventar ist nicht leer');
      const [asset] = await inventory('create', {request: crypto.randomUUID(), kind: 'device', code: 'M', name: 'Starttest'});
      const qr = await inventory('label', {id: asset.id});
      expect(asset.label === 'M01' && qr.value === 'PGB:device:' + asset.id && qr.image.startsWith('data:image/png;base64,'), 'Inventaretikett fehlt');
      expect(document.querySelector('[data-inventory-open]'), 'Inventar-Navigation fehlt');
      const rejected = await fetch('/outputs/start', {
        method: 'POST', headers: {'Content-Type': 'application/json', 'X-Lichtpult-Key': key},
        body: JSON.stringify({outputs: []})
      });
      expect(!rejected.ok && !(await rejected.json()).id, 'DMX konnte ohne USB-Interface gestartet werden');
      field('patch-tab').click();
      const ports = await fetch('/ports', {headers: {'X-Lichtpult-Key': key}});
      expect(ports.ok && Array.isArray(await ports.json()), 'Serielle Anschlusssuche ist nicht verfügbar');
      const nativeUsb = ${JSON.stringify(["darwin", "win32"].includes(process.platform))};
      if (nativeUsb) {
        const usb = await fetch('/usb-devices', {headers: {'X-Lichtpult-Key': key}});
        expect(usb.ok && Array.isArray(await usb.json()), 'USB-Geräteliste ist nicht verfügbar');
      }
      const usbDirect = await fetch('/eurolite-usb', {headers: {'X-Lichtpult-Key': key}});
      const directList = await usbDirect.json();
      expect(usbDirect.ok && directList.supported === ${JSON.stringify(process.platform === "darwin")} && Array.isArray(directList.devices), 'Direkte USB-Erkennung fehlt');
      field('hardware-usb').click();
      expect(!field('outputs').hidden && field('dmx-methods').children.length === 4, 'DMX-Ausgabemethoden fehlen');
      field('dmx-methods').querySelector('[data-method=eurolite]').click();
      expect(field('dmx-method-title').textContent === 'EUROLITE PRO' && field('dmx-configure').disabled &&
        field('dmx-method-status').textContent.includes('Ausgabe aus'), 'EUROLITE-Ansicht aktiviert ungefragt einen Ausgang');
      field('patch-tab').click();
      field('patch-grid').querySelector('[data-pg=universe]').click();
      const dialog = field('local-dialog');
      const [kind, port, profile] = dialog.querySelectorAll('select');
      expect(dialog.open && kind.value === 'virtual', 'Ein neuer Patch hat einen vorkonfigurierten Ausgang');
      kind.value = 'usb';
      kind.dispatchEvent(new Event('change', {bubbles: true}));
      expect(port.value === '' && profile.value === '', 'USB-Port oder Protokoll wurde automatisch ausgewählt');
      dialog.close();
      expect(field('dmx-addresses').children.length === 0, 'Vorgefüllte Geräte im neuen Projekt');
      expect(getComputedStyle(field('monitor')).display === 'none' && !field('monitor-offline').hidden, 'DMX-Werte ohne laufende Ausgabe');
      const add = field('add-device');
      add.elements.fixtureName.value = 'Dimmer vorne';
      add.elements.fixtureProfile.value = 'dimmer';
      add.elements.fixtureStart.value = '21';
      add.requestSubmit();
      field('setup-tab').click();
      expect(!field('setup').hidden && field('live').hidden, 'Programmer fehlt');
      expect(field('pan').closest('label').hidden && field('gobo').closest('label').hidden, 'Ungepatchte Eigenschaften sind sichtbar');
      const form = document.querySelector('.lp-form');
      form.elements.cueName.value = 'Predigt';
      form.elements.fade.value = '0';
      field('level').value = '37';
      field('level').dispatchEvent(new Event('input', {bubbles: true}));
      form.requestSubmit();
      const project = () => JSON.parse(localStorage.getItem('lichtregie-project-v2'));
      expect(project().cues[0].lights[0].level === 37, 'Gerätewert wurde nicht gespeichert');
      expect(project().universes[0].kind === 'virtual', 'Ein ungepatchter Ausgang wurde gespeichert');
      expect(project().lights[0].level === 0 && field('draft-output').disabled, 'Offline-Entwurf verändert die Live-Ausgabe');
      field('live-tab').click();
      expect(scenes.children[0].textContent === 'Predigt' && scenes.children[0].disabled, 'Szenentaste ist offline bedienbar oder fehlt');
      scenes.children[0].click();
      expect(project().active === -1 && scenes.children[0].getAttribute('aria-current') === 'false', 'Offline-Szene wird als aktiv angezeigt');
      field('patch-tab').click();
      expect(project().fixtures[0].channels[0] === 21, 'DMX-Startadresse fehlt');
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
      const beforeLayout = project().fixtures[1].x;
      field('stage-layout').click();
      field('stage-hits').lastElementChild.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
      const afterLayout = project().fixtures[1].x;
      expect(afterLayout === beforeLayout + 1, 'Position im Bühnenlayout wurde nicht gespeichert');
      field('stage-layout').click();
      field('pan').value = '75';
      field('pan').dispatchEvent(new Event('input', {bubbles: true}));
      field('effect-kind').value = 'circle';
      field('effect-kind').dispatchEvent(new Event('change', {bubbles: true}));
      form.requestSubmit();
      const programmedHead = project();
      expect(programmedHead.cues[0].lights[1].pan === 75 && programmedHead.cues[0].lights[1].effect.kind === 'circle', 'Der Bewegungseffekt fehlt in der Szene');
      expect(programmedHead.lights[1].pan === 50, 'Programmer verändert die Live-Position');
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
      localStorage.setItem('lichtpult-simulator-v1', JSON.stringify(project()));
      localStorage.removeItem('lichtregie-project-v2');
    })()`);
    await window.loadURL(url);
    await window.webContents.executeJavaScript(`(() => {
      const scene = document.querySelector('[data-scene-grid] button');
      const dimmer = document.querySelector('[data-dmx-channel="0"]');
      if (scene?.textContent !== 'Predigt' || !scene.disabled || dimmer?.value !== '21') {
        throw Error('Szenenliste oder DMX-Patch aus dem bisherigen Projekt fehlt');
      }
    })()`);
    const pdfPath = join(smokeInventory,"kalibrierung.pdf");
    const saveDialog = dialog.showSaveDialog;
    try {
      dialog.showSaveDialog = async()=>({canceled:false,filePath:pdfPath});
      const saved = await window.webContents.executeJavaScript(`(async () => {
        const button = document.querySelector('[data-hardware-print]');
        document.querySelector('[data-settings-tab]').click();
        button.click();
        await new Promise((resolve,reject) => {
          let attempts = 0;
          const poll = setInterval(() => {
            const ready = document.querySelector('.pc-print-button:not(:disabled)');
            if (ready) { clearInterval(poll); resolve(); }
            if (++attempts > 100) { clearInterval(poll); reject(Error('Druckvorschau fehlt')); }
          },40);
        });
        const save = Array.from(document.querySelectorAll('.pc-dialog button')).find(node => node.textContent === 'Als PDF speichern');
        if (!save) throw Error('Native PDF-Funktion fehlt');
        save.click();
        for (let attempt=0;attempt<100;attempt++) {
          if (document.querySelector('.pc-status').textContent.includes('PDF gespeichert')) return true;
          await new Promise(resolve=>setTimeout(resolve,40));
        }
        return false;
      })()`);
      const pdf = await readFile(pdfPath);
      if (!saved || pdf.subarray(0,5).toString()!=="%PDF-") throw Error("Nativer PDF-Export konnte nicht geprüft werden.");
    } finally { dialog.showSaveDialog = saveDialog; }
    await openMonitorWindow(url);
    const showedCue = await monitorWindow.webContents.executeJavaScript(`(async () => {
      for (let attempt=0;attempt<50;attempt++) {
        if (document.querySelector('[data-cues]').textContent.includes('Predigt')) return true;
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      return false;
    })()`);
    if (!showedCue) throw Error("Der zweite Ausgabemonitor empfängt keine Projektdaten.");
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
    starting.then(stopServer, () => {}).then(() => smokeInventory && rm(smokeInventory, {recursive: true, force: true})).catch(error => {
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
