"use strict";

const {basename,join} = require("node:path");
const {tmpdir} = require("node:os");
const {mkdtemp,readFile,rm,stat,writeFile} = require("node:fs/promises");
const {app, BrowserWindow, desktopCapturer, dialog, ipcMain, Menu, nativeTheme, powerSaveBlocker, safeStorage, screen, session, shell} = require("electron");
const {startServer, stopServer, startupError,authorizeLocalWorkspace} = require("./server.cjs");
const {findUpdate, downloadUpdate} = require("./lib/updates.cjs");
const {createUpdateManager, createUpdatePreferences} = require("./lib/update-manager.cjs");
const {launchInstaller} = require("./lib/update-install.cjs");
const {documentOutput} = require("./lib/document-output.cjs");
const {systemAudioMode} = require("./lib/system-audio.cjs");
const {createDesktopSettings,sizes} = require("./lib/desktop-settings.cjs");
const {menuTemplate} = require("./lib/menu-template.cjs");
const {createWindowLayouts,visibleBounds} = require("./lib/window-layouts.cjs");

const englishMenu=require("./public/locale-en.json");
let nativeLanguage="de";
function nativeText(text) {
  return nativeLanguage==="en" && Object.hasOwn(englishMenu,text) ? englishMenu[text] : text;
}
function localizedMenu(items) {
  return items.map(item=>({...item,...(item.label?{label:nativeText(item.label)}:{}),
    ...(item.submenu?{submenu:localizedMenu(item.submenu)}:{})}));
}
function localizedDialog(options) {
  const result={...options};
  for (const key of ["title","message","detail","buttonLabel"]) if (result[key]) result[key]=nativeText(result[key]);
  if (result.buttons) result.buttons=result.buttons.map(nativeText);
  return result;
}
const messageBox=(owner,options)=>dialog.showMessageBox(owner,localizedDialog(options));

const {powerMonitor} = require("electron");
const {accountPages}=require("./lib/firebase-workspace.cjs");
const {loginFlag,loginRegistration}=require("./lib/login-light-test.cjs");
let pendingLogin = process.argv.includes(loginFlag);
// "Mit PGB Light Software anmelden" on the own web pages. The address only names the page; the app
// asks first and then opens that page itself, so a foreign link cannot get at the sign-in.
const webScheme="pgb-light";
const webLoginPage=values=>values.map(value=>/^pgb-light:\/\/anmelden\/([a-z]+)\/?$/i.exec(String(value))?.[1].toLowerCase()).find(page=>accountPages.includes(page)) ?? "";
let pendingWebLogin=webLoginPage(process.argv);
function requestWebLogin(values) {
  const page=webLoginPage(values);
  if (!page) return;
  pendingWebLogin=page;
  if (window && !window.isDestroyed()) window.webContents.send("pgb-light:web-login-request");
}
let screenLocked = false;
const smokeTest = process.argv.includes("--smoke-test");
const licenseVersion = "2026-12-23";
// The licence agreement is accepted in the installer; people who updated from an older version (or use the
// mac app without the disk image) confirm it once at the first start of this version.
async function acceptLicense() {
  if (smokeTest) return;
  const fs = require("node:fs");
  const path = require("node:path");
  const file = path.join(app.getPath("userData"), "lizenzvereinbarung.json");
  try { if (JSON.parse(fs.readFileSync(file, "utf8")).version === licenseVersion) return; } catch {}
  const english = /^en/i.test(app.getLocale?.() ?? "");
  const text = english ? "The agreement covers free use, safe operation, local data, sharing, third-party components and updates. You can read the complete version supplied with this installation." :
    "Die Vereinbarung regelt die kostenlose Nutzung, den sicheren Betrieb, lokale Daten, Freigaben, Fremdkomponenten und Updates. Du kannst die vollständige Fassung dieser Installation lesen.";
  for (;;) {
    const {response} = await dialog.showMessageBox({type: "info", title: "PGB Light",
      message: english ? "Licence agreement" : "Lizenzvereinbarung",
      detail: text + (english ? "\n\nDo you accept the licence agreement?" : "\n\nStimmst du der Lizenzvereinbarung zu?"),
      buttons: english ? ["Accept", "Read in full", "Decline and quit"] : ["Zustimmen", "Vollständig lesen", "Ablehnen und beenden"],
      defaultId: 1, cancelId: 2, noLink: true});
    if (response === 0) {
      fs.mkdirSync(path.dirname(file), {recursive: true});
      fs.writeFileSync(file, JSON.stringify({version: licenseVersion, accepted: new Date().toISOString()}));
      return;
    }
    if (response === 1) {
      const language = english ? "en" : "de";
      const textPath = join(app.getPath("userData"), `PGB-Light-EULA-${licenseVersion}-${language}.txt`);
      try {
        fs.mkdirSync(path.dirname(textPath), {recursive: true});
        await writeFile(textPath, await readFile(join(__dirname, "licenses", `EULA-${language}.txt`)));
        const failure = await shell.openPath(textPath);
        if (failure) throw Error(failure);
      } catch (error) {
        dialog.showErrorBox(english ? "Could not open the licence text" : "Lizenztext konnte nicht geöffnet werden", error.message);
      }
      continue;
    }
    app.exit(0);
    throw new Error("Lizenzvereinbarung abgelehnt.");
  }
}
let window;
const auxiliaryWindows = new Map();
const liveWindows = new Set();
const previousAuxiliary = new Map();
const windowDefaults = {
  main: {width:1250,height:850,minWidth:430,minHeight:470},
  monitor: {width:760,height:590,minWidth:390,minHeight:350},
  stage: {width:820,height:620,minWidth:390,minHeight:350}
};
let windowLayouts;
let closingWorkspace = false;
let applyingWindowLayout = false;
let starting;
let closed = false;
let quitting = false;
let updates;
let updatePreferences;
let outputActive = false;
let smokeInventory;
let desktopSettings;

const appearanceChoices = new Map([["system", "Systemeinstellung"], ["light", "Hell"], ["dark", "Dunkel"]]);

function sendUpdateStatus(status) {
  if (window && !window.isDestroyed()) {
    window.webContents.send("pgb-light:update-status", status);
    window.setProgressBar(status.state === "downloading" ? Math.max(0, Math.min(1, (status.percent ?? 0) / 100)) : -1);
  }
}

function openUpdateSettings() {
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.focus();
  window.webContents.send("lichtregie:open-settings", "updates");
}

/* Same choices and order as GottesdienstRegie. */
async function promptForUpdate(update) {
  if (!window || window.isDestroyed() || quitting) return 4;
  const answer = await messageBox(window, {
    type: "info", title: "Neue Version verfügbar",
    message: nativeText("PGB Light [#1#] ist verfügbar.").replace("[#1#]", update.version),
    detail: `${nativeText("Möchtest du die neue Version installieren?")}\n\n${nativeText("Beim Installieren startet PGB Light neu. Eine laufende DMX-Ausgabe wird dabei beendet.")}`,
    buttons: ["Jetzt installieren", "Später", "Beim Beenden installieren", "In Einstellungen anzeigen", "Abbrechen"],
    defaultId: 0, cancelId: 4, noLink: true
  });
  return answer.response;
}

async function confirmUpdateInstall() {
  if (!outputActive || !window || window.isDestroyed()) return true;
  const answer = await messageBox(window, {
    type: "warning", title: "Update installieren",
    message: "Die DMX-Ausgabe läuft gerade.",
    detail: "Zum Installieren wird PGB Light beendet und die Lichtausgabe gestoppt. Installiere das Update besser nach der Veranstaltung.",
    buttons: ["Abbrechen", "Ausgabe beenden und installieren"], defaultId: 0, cancelId: 0
  });
  return answer.response === 1;
}

function setupUpdates(directory) {
  updatePreferences = createUpdatePreferences(directory);
  updates = createUpdateManager({
    currentVersion: app.getVersion(), isPackaged: app.isPackaged && !smokeTest, preferences: updatePreferences,
    find: findUpdate, download: downloadUpdate,
    install: (installer, options) => launchInstaller(installer, {...options, open: path => shell.openPath(path)}),
    publish: sendUpdateStatus, prompt: promptForUpdate, openSettings: openUpdateSettings,
    confirmInstall: confirmUpdateInstall, quit: () => app.quit()
  });
}

async function updateMetadata() {
  const file = await stat(process.execPath);
  return {version: app.getVersion(), installedAt: file.birthtime.toISOString(), modifiedAt: file.mtime.toISOString(),
    fileSize: file.size, executable: basename(process.execPath), platform: process.platform, arch: process.arch,
    packaged: app.isPackaged};
}

function checkUpdates() {
  openUpdateSettings();
  return updates?.check();
}

/** First menu on a Mac, named like the program. */
function applicationMenu() {
  return {label:"PGB Light",submenu:localizedMenu([
    {label:"Über PGB Light",role:"about"},{label:"Nach Updates suchen …",click:checkUpdates},{type:"separator"},
    {label:"Einstellungen …",accelerator:"CmdOrCtrl+,",click:()=>window?.webContents.send("lichtregie:open-settings")},{type:"separator"},
    {label:"Dienste",role:"services"},{type:"separator"},
    {label:"PGB Light ausblenden",role:"hide"},{label:"Andere ausblenden",role:"hideOthers"},{label:"Alle einblenden",role:"unhide"},{type:"separator"},
    {label:"PGB Light beenden",role:"quit"}
  ])};
}
/** The whole interface larger or smaller; menu and settings share the value. */
function setSize(size) {
  try { desktopSettings.update("size",size); } catch (error) { console.error(error.message); return; }
  showSize();
  setMenu();
}
function showSize() {
  if (window && !window.isDestroyed()) window.webContents.setZoomFactor(desktopSettings.status().size);
}
function setMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(localizedMenu([
    {label: process.platform === "darwin" ? "PGB Light" : "Datei", submenu: [
      {label: "Einstellungen …", click: () => window?.webContents.send("lichtregie:open-settings")},
      {type: "separator"},
      {label: "Neues Projekt …", click:()=>window?.webContents.send("pgb-light:command","project.new")},
      {label: "Projekt öffnen …", accelerator:"CmdOrCtrl+O", click:()=>window?.webContents.send("pgb-light:command","project.open")},
      {label: "Projekt schließen", accelerator:"CmdOrCtrl+W", click:()=>window?.webContents.send("pgb-light:command","project.close")},
      {label: "Projekt speichern", click:()=>window?.webContents.send("pgb-light:command","project.save")},
      {label: "Druckvorschau …", click:()=>window?.webContents.send("pgb-light:command","print.preview")},
      {label: "Nach Updates suchen …", click: checkUpdates},
      {type: "separator"},
      {label: "PGB Light beenden", role: "quit"}
    ]},
    {label: "Bearbeiten", submenu: [
      {label: "Rückgängig", click:()=>window?.webContents.send("pgb-light:command","edit.undo")},
      {label: "Wiederholen", click:()=>window?.webContents.send("pgb-light:command","edit.redo")},
      {type: "separator"},
      {label: "Ausschneiden", role: "cut"}, {label: "Kopieren", role: "copy"},
      {label: "Einfügen", role: "paste"}, {label: "Alles auswählen",click:()=>window?.webContents.send("pgb-light:command","edit.select-all")}
    ]},
    {label: "Ansicht", submenu: [
      ...[["Live-Steuerung", "live"], ["Design", "setup"], ["DMX-Patch", "patch"], ["DMX-Ausgabe", "outputs"], ["Musikshow","music"]]
        .map(([label,page]) => ({label,click:()=>window?.webContents.send("pgb-light:command",`workspace.${page}`)})),
      {label:"Befehlssuche …",click:()=>window?.webContents.send("pgb-light:command","search.global")},
      {type: "separator"},
      {label: "Darstellung", submenu: Array.from(appearanceChoices, ([value, label]) => ({
        type: "radio", label, checked: nativeTheme.themeSource === value,
        click: () => window?.webContents.send("lichtregie:select-appearance", value)
      }))},
      {type: "separator"},
      {label: "Größe", submenu: sizes.map(size => ({type: "radio", label: `${Math.round(size * 100)} %`, checked: desktopSettings?.status().size === size, click: () => setSize(size)}))},
      {label: "Vollbild", role: "togglefullscreen"}
    ]},
    {label:"Fenster",submenu:[
      {label:"Fensteranordnungen …",click:()=>window?.webContents.send("lichtregie:open-settings","window-layouts")},
      {label:"Ausgabemonitor öffnen",click:()=>openAuxiliary("monitor")?.catch(console.error)},
      {label:"Bühnenfenster öffnen",click:()=>openAuxiliary("stage")?.catch(console.error)}
    ]}
  ])));
}
// In full screen the size and state of the window before it stay remembered.
const maximizedBefore = new WeakMap();
function windowBounds(view) {
  if (!view.isFullScreen()) maximizedBefore.set(view,view.isMaximized());
  return {...view.getNormalBounds(),maximized:maximizedBefore.get(view) ?? false};
}
/** Resolves when the window is a window again (macOS animates the way out of full screen). */
function leaveFullScreen(view) {
  if (!view.isFullScreen()) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { clearTimeout(limit); view.off("leave-full-screen",done); resolve(); };
    const limit = setTimeout(done,2000);
    view.on("leave-full-screen",done);
    view.setFullScreen(false);
  });
}
function workspaceBounds() {
  return Object.fromEntries([["main",window],...auxiliaryWindows].flatMap(([kind,view]) =>
    view && !view.isDestroyed() ? [[kind,windowBounds(view)]] : []));
}
function rememberWindowLayout() {
  if (!closingWorkspace && !applyingWindowLayout && windowLayouts) windowLayouts.remember(workspaceBounds());
}
function trackWindow(view) {
  for (const event of ["resize","move","maximize","unmaximize"]) view.on(event,rememberWindowLayout);
}
function fitted(kind,saved) { return visibleBounds(saved,windowDefaults[kind],screen.getAllDisplays().map(display=>display.workArea)); }
function placeWindow(view,kind,saved) {
  if (view.isMaximized()) view.unmaximize();
  view.setBounds(fitted(kind,saved));
  if (saved?.maximized) view.maximize();
}
async function openAuxiliary(kind,saved,focus = true) {
  if (!starting || quitting || !["monitor","stage"].includes(kind)) return;
  const url = await starting;
  if (quitting || closingWorkspace) return;
  const existing = auxiliaryWindows.get(kind);
  if (existing && !existing.isDestroyed()) {
    if (saved) placeWindow(existing,kind,saved);
    if (focus) existing.focus();
    return;
  }
  const bounds = saved ?? previousAuxiliary.get(kind);
  const title = kind === "stage" ? "Bühnenfenster" : "Ausgabemonitor";
  const view = new BrowserWindow({...windowDefaults[kind],...fitted(kind,bounds),title:nativeText(title)+" · PGB Light",show:false,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,
      ...(smokeTest?{partition:"lichtregie-smoke"}:{})}});
  auxiliaryWindows.set(kind,view);
  view.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  view.webContents.on("will-navigate",event=>event.preventDefault());
  trackWindow(view);
  view.on("close",()=>previousAuxiliary.set(kind,windowBounds(view)));
  view.on("closed",()=>{if (auxiliaryWindows.get(kind)===view) auxiliaryWindows.delete(kind);rememberWindowLayout();});
  try {
    await view.loadURL(url+"/monitor"+(kind==="stage"?"?view=stage":""));
    if (view.isDestroyed()) return;
    if (bounds?.maximized) view.maximize();
    if (!smokeTest) {
      if (focus) view.show();
      else view.showInactive();
    }
    rememberWindowLayout();
  } catch (error) {
    if (!view.isDestroyed()) view.destroy();
    throw error;
  }
}
async function applyWindowLayout(layout, {startup=false} = {}) {
  applyingWindowLayout = true;
  try {
    if (!startup) { await leaveFullScreen(window); placeWindow(window,"main",layout.main); }
    for (const kind of ["monitor","stage"]) {
      if (layout[kind]) await openAuxiliary(kind,layout[kind],false);
      else auxiliaryWindows.get(kind)?.close();
    }
  } finally { applyingWindowLayout = false; rememberWindowLayout(); }
}

async function openWindow() {
  if (smokeTest) smokeInventory = await mkdtemp(join(tmpdir(), "lichtregie-smoke-inventory-"));
  const inventoryPath = smokeInventory ? join(smokeInventory, "inventory.sqlite") :
    process.env.LICHTREGIE_INVENTORY_DB || join(app.getPath("userData"), "inventory.sqlite");
  starting = startServer({inventoryPath, inventoryEnvironment: smokeTest ? {} : process.env, aiAutoDownload: !smokeTest,
    remoteOnly:process.argv.includes("--remote") || process.env.PGB_LIGHT_REMOTE_ONLY==="1",
    secureStore:smokeTest ? null : {available:()=>safeStorage.isEncryptionAvailable(),
      encrypt:text=>safeStorage.encryptString(text),decrypt:buffer=>safeStorage.decryptString(buffer)}});
  const url = await starting;
  if (quitting) return;
  desktopSettings = createDesktopSettings({app,powerSaveBlocker,directory:smokeInventory || app.getPath("userData"),
    platform:process.platform,executable:process.execPath,allowLogin:!smokeTest});
  desktopSettings.start();
  setupUpdates(smokeInventory || app.getPath("userData"));
  windowLayouts = createWindowLayouts(smokeInventory || app.getPath("userData"));
  if (windowLayouts.previousMonitor) previousAuxiliary.set("monitor",windowLayouts.previousMonitor);
  const startupLayout = windowLayouts.last;

  window = new BrowserWindow({
    ...windowDefaults.main,
    ...fitted("main",startupLayout.main),
    show: false,
    title: "PGB Light",
    // The colour of the loading screen, so that nothing flashes.
    backgroundColor: "#14161b",
    ...(process.platform === "darwin" ? {titleBarStyle:"hiddenInset", trafficLightPosition:{x:14,y:15}} : {}),
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      ...(smokeTest ? {partition: "lichtregie-smoke"} : {}),
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  trackWindow(window);
  window.webContents.on("dom-ready",showSize);
  if (!smokeTest) window.once("ready-to-show", () => {
    maximizedBefore.set(window,Boolean(startupLayout.main?.maximized));
    if (startupLayout.main?.maximized) window.maximize();
    window.show();
    if (desktopSettings.status().fullScreen) window.setFullScreen(true);
    updates?.workspaceReady();
    void applyWindowLayout(startupLayout,{startup:true}).catch(console.error);
  });
  for (const event of ["enter-full-screen","leave-full-screen"]) window.on(event,()=>{
    if (!window.isDestroyed()) window.webContents.send("pgb-light:full-screen-state",window.isFullScreen());
  });
  // Only the empty windows for Live pages may open; the page itself fills them.
  window.webContents.setWindowOpenHandler(({url:target,frameName}) => target==="about:blank" && /^pgb-live-[0-9a-f-]{36}$/.test(frameName) && liveWindows.size<4
    ? {action:"allow",overrideBrowserWindowOptions:{title:"PGB Light",autoHideMenuBar:true,minWidth:360,minHeight:240,backgroundColor:"#1c1c1f",
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}}} : {action:"deny"});
  window.webContents.on("did-create-window",view => {
    liveWindows.add(view);
    view.setMenuBarVisibility(false);
    view.webContents.setWindowOpenHandler(()=>({action:"deny"}));
    view.webContents.on("will-navigate",event=>event.preventDefault());
    view.on("closed",()=>liveWindows.delete(view));
  });
  // On Windows the menus are part of the window.
  if (process.platform !== "darwin") window.setMenuBarVisibility(false);
  let canClose=false;
  let closingWindow=false;
  window.webContents.on("render-process-gone", async (_event, details) => {
    if (quitting || smokeTest || details.reason === "clean-exit" || window.isDestroyed()) return;
    console.error("PGB Light renderer", details.reason, details.exitCode);
    const owner = window;
    try {
      const {response} = await messageBox(owner, {type:"error", title:"PGB Light",
        message:"Die Oberfläche wurde unerwartet beendet.",
        detail:"Ungespeicherte Änderungen können verloren sein. Prüfe nach dem Neuladen die DMX-Ausgabe.",
        buttons:["Neu laden","Abbrechen"], cancelId:1});
      if (response === 0 && !quitting && !owner.isDestroyed()) owner.reload();
    } catch (error) { console.error(error.message); }
  });
  window.on("close", event=>{
    if (canClose || quitting) {
      if (!closingWorkspace) {
        rememberWindowLayout();
        try { windowLayouts.flush(); } catch (error) { console.error(error.message); }
      }
      closingWorkspace = true;
      return;
    }
    event.preventDefault();
    if (closingWindow) return;
    closingWindow=true;
    window.webContents.executeJavaScript("window.pgbFlushShow?.()").then(()=>{
      canClose=true;
      window.close();
    }).catch(error=>{
      closingWindow=false;
      dialog.showErrorBox(nativeText("Offline-Projekt konnte nicht gespeichert werden"),nativeText(error.message));
    });
  });
  window.on("closed",()=>{for(const auxiliary of [...auxiliaryWindows.values(),...liveWindows]) auxiliary.close();});
  window.webContents.on("will-navigate", (event, target) => {
    if (target !== `${url}/`) event.preventDefault();
  });
  const isLocal = event => event.sender === window.webContents && event.senderFrame?.url === `${url}/`;
  const systemAudio=systemAudioMode(process.platform,process.getSystemVersion());
  window.webContents.session.setPermissionRequestHandler((contents,permission,callback,details)=>{
    const main=contents===window?.webContents && details.isMainFrame && details.requestingUrl===`${url}/`;
    const audioOnly=permission==="media" && details.mediaTypes?.length===1 && details.mediaTypes[0]==="audio";
    const cameraOnly=permission==="media" && details.mediaTypes?.length===1 && details.mediaTypes[0]==="video";
    const display=Boolean(systemAudio) && permission==="display-capture";
    callback(Boolean(main && (audioOnly || cameraOnly || display || ["midi","fullscreen","clipboard-sanitized-write"].includes(permission))));
  });
  // Elgato Stream Deck over WebHID: only Elgato devices (vendor 0x0fd9), only for the local app page.
  const elgato=0x0fd9;
  const localOrigin=new URL(url).origin;
  window.webContents.session.on("select-hid-device",(event,details,callback)=>{
    event.preventDefault();
    const local=details.frame?.url===`${url}/` || details.frame?.origin===localOrigin;
    callback(local ? details.deviceList.find(device=>device.vendorId===elgato)?.deviceId ?? "" : "");
  });
  window.webContents.session.setDevicePermissionHandler(details=>
    details.deviceType==="hid" && details.origin===localOrigin && details.device?.vendorId===elgato);
  window.webContents.session.setPermissionCheckHandler((contents,permission,requestingOrigin)=>
    permission==="hid" ? requestingOrigin===localOrigin : true);
  if (systemAudio) window.webContents.session.setDisplayMediaRequestHandler(async(request,grant)=>{
    if (request.frame!==window?.webContents.mainFrame || request.frame?.url!==`${url}/` || !request.userGesture || !request.audioRequested) {
      grant(null);return;
    }
    try {
      const choice=await messageBox(window,{type:"question",title:"Systemaudio",
        message:"Systemaudio für die lokale Musikanalyse freigeben?",
        detail:"Die Freigabe erfasst den Ton laufender Anwendungen. PGB Light wertet den Ton lokal aus und legt keine Aufnahme an. Das Betriebssystem kann zusätzlich nach einer Bildschirmfreigabe fragen.",
        buttons:["Abbrechen","Audio analysieren"],defaultId:0,cancelId:0});
      if (choice.response!==1) {grant(null);return;}
      const [source]=await desktopCapturer.getSources({types:["screen"],thumbnailSize:{width:0,height:0}});
      grant(source?{video:source,audio:"loopback"}:null);
    } catch {grant(null);}
  });
  const login=loginRegistration({app,platform:process.platform,executable:process.execPath,home:app.getPath("home")});
  ipcMain.handle("pgb-light:login-option",(event,value)=>{
    if(!isLocal(event) || quitting || smokeTest || !app.isPackaged) return null;
    try {
      if(value!==undefined) login.set(value);
      return login.enabled();
    } catch {return null;}
  });
  powerMonitor.on("lock-screen",()=>{screenLocked=true;});
  powerMonitor.on("unlock-screen",()=>{screenLocked=false;});
  ipcMain.handle("pgb-light:login-test",event=>{
    if(!isLocal(event) || quitting || smokeTest || !pendingLogin) return false;
    pendingLogin=false;
    try {return login.enabled();} catch {return false;}
  });
  ipcMain.handle("pgb-light:web-login",event=>{
    if (!isLocal(event) || quitting || smokeTest) return "";
    const page=pendingWebLogin;
    pendingWebLogin="";
    return page;
  });
  ipcMain.handle("pgb-light:unlocked",event=>isLocal(event) && !quitting && !smokeTest &&
    !screenLocked && ["active","idle"].includes(powerMonitor.getSystemIdleState(60)));
  ipcMain.handle("pgb-light:system-audio",event=>isLocal(event)?systemAudio:null);
  // Changing the language restarts the program (the language is only read at start-up).
  // Default for "Dein Name": the full name of the computer account (macOS/Windows), else the login name.
  ipcMain.handle("pgb-light:user-name",async event=>{
    if (!isLocal(event)) return "";
    const os=require("node:os");
    let login="";
    try { login=os.userInfo().username; } catch {}
    return require("./lib/account-name.cjs").accountName({platform:process.platform,login});
  });
  ipcMain.handle("pgb-light:relaunch",event=>{
    if (!isLocal(event) || quitting || smokeTest) return false;
    app.relaunch({args:process.argv.slice(1).filter(arg=>arg!==loginFlag && !webLoginPage([arg]))});
    setTimeout(()=>app.quit(),50);
    return true;
  });
  ipcMain.handle("pgb-light:desktop-settings",(event,change)=>{
    if (!isLocal(event) || quitting) return undefined;
    if (change == null) return desktopSettings.status();
    try {
      const state=desktopSettings.update(change.setting,change.enabled);
      if (change.setting==="size") { showSize(); if (process.platform!=="darwin") setMenu(); }
      return state;
    }
    catch (error) {return {...desktopSettings.status(),error:error.message};}
  });
  ipcMain.handle("pgb-light:full-screen",(event,change)=>{
    if (!isLocal(event) || quitting) return undefined;
    if (change==="close") { window.close(); return; }
    if (change==="minimize") {
      const owner = window;
      if (process.platform === "darwin" && owner.isFullScreen()) {
        owner.once("leave-full-screen", () => { if (!owner.isDestroyed()) owner.minimize(); });
        owner.setFullScreen(false);
      } else owner.minimize();
      return;
    }
    if (change==="toggle") window.setFullScreen(!window.isFullScreen());
    return window.isFullScreen();
  });
  ipcMain.on("pgb-light:language",(event,value)=>{
    if (!isLocal(event) || !["de","en"].includes(value) || value===nativeLanguage) return;
    nativeLanguage=value;
    setMenu();
    for (const auxiliary of auxiliaryWindows.values()) auxiliary.webContents.reload();
  });
  ipcMain.handle("lichtregie:update", event => isLocal(event) ? checkUpdates() : undefined);
  ipcMain.on("pgb-light:output-state", (event, active) => { if (isLocal(event)) outputActive = active === true; });
  ipcMain.handle("pgb-light:updates", async (event, action, value) => {
    if (!isLocal(event) || quitting || !updates) return undefined;
    switch (action) {
      case "status": return updates.status();
      case "check": return updates.check();
      case "download": return updates.download();
      case "cancel": return updates.cancelDownload();
      case "install": return updates.install();
      case "preferences": return updatePreferences.get();
      case "set-preferences": return updatePreferences.update(value);
      case "metadata": return updateMetadata();
      default: return undefined;
    }
  });
  ipcMain.handle("pgb-light:local-workspace", async event=>{
    if (!isLocal(event)) return;
    const choice=await messageBox(window,{type:"question",title:"Licht mit diesem Computer steuern",
      message:"Soll dieser Computer das echte Licht steuern dürfen?",
      detail:"Wähle „Ja“ für den Computer am Lichtpult. PGB Light öffnet danach die hier gespeicherte Show. Das Licht geht an, sobald ein passendes DMX-Interface angeschlossen ist.",
      buttons:["Abbrechen","Ja, dieser Computer steuert das Licht"],defaultId:1,cancelId:0});
    if (choice.response===1) return authorizeLocalWorkspace();
  });
  ipcMain.handle("lichtregie:open-source", (event, url) => {
    if (!isLocal(event) || typeof url !== "string" || url.length > 2048) return;
    const target = new URL(url);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) return;
    return shell.openExternal(target.href);
  });
  ipcMain.handle("pgb-light:open-monitor",(event,kind)=>isLocal(event)?openAuxiliary(kind==="stage"?"stage":"monitor"):undefined);
  ipcMain.on("pgb-light:menus",(event,menus)=>{
    if (!isLocal(event) || process.platform!=="darwin") return;
    const list=menuTemplate(menus,id=>window?.webContents.send("pgb-light:command",id));
    if (list.length) Menu.setApplicationMenu(Menu.buildFromTemplate([applicationMenu(),...list]));
  });
  ipcMain.handle("pgb-light:window-layouts",async (event,command)=>{
    if (!isLocal(event) || quitting) return null;
    if (command?.action==="open") await openAuxiliary(command.kind);
    if (command?.action==="save") windowLayouts.save(command.name,workspaceBounds());
    if (command?.action==="select") await applyWindowLayout(windowLayouts.select(command.name));
    if (command?.action==="remove") windowLayouts.remove(command.name);
    return windowLayouts.status();
  });
  ipcMain.handle("pgb-light:print-document",(event,payload)=>isLocal(event)?documentOutput(window,url,payload,"print"):undefined);
  ipcMain.handle("pgb-light:save-document-pdf",(event,payload)=>isLocal(event)?documentOutput(window,url,payload,"pdf"):undefined);
  ipcMain.handle("lichtregie:print-patch", async event => {
    if (!isLocal(event)) return;
    const choice = await messageBox(window, {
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
  ipcMain.on("lichtregie:appearance", (event, value) => {
    if (!isLocal(event) || !appearanceChoices.has(value) || nativeTheme.themeSource === value) return;
    nativeTheme.themeSource = value;
    setMenu();
  });
  setMenu();
  await window.loadURL(url);

  if (smokeTest) {
    // Built-in AI: engine (llama.cpp), PDF reader and OCR must work in the packaged app without extra programs.
    const step = async (label, run) => {
      console.log(`Smoke-Test: ${label} …`);
      let timer;
      try {
        const result = await Promise.race([run(), new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`${label}: Zeitlimit überschritten`)), 90_000); })]);
        console.log(`Smoke-Test: ${label} ok`);
        return result;
      } catch (error) {
        console.log(`Smoke-Test: ${label} FEHLER: ${error.message}`);
        throw error;
      } finally { clearTimeout(timer); }
    };
    await step("KI-Laufzeit (llama.cpp)", () => require("./lib/builtin-ai.cjs").createBuiltinAi({directory: join(smokeInventory, "ki-modelle")}).selfTest());
    const documentReader = require("./lib/document-reader.cjs");
    await step("PDF-Leser", () => documentReader.selfTest());
    await step("Ladebild", () => window.webContents.executeJavaScript(`new Promise(resolve => {
      const poll = setInterval(() => { if (!document.getElementById("pgb-boot")) { clearInterval(poll); resolve(true); } }, 50);
    })`));
    const screenshot = await step("Bildschirmfoto", async () => {
      // The window stays hidden in this check: the first picture may still be the loading screen.
      await window.webContents.capturePage();
      window.webContents.invalidate();
      await new Promise(resolve => setTimeout(resolve, 600));
      return (await window.webContents.capturePage()).toPNG();
    });
    const recognized = await step("Texterkennung", () => documentReader.ocrImage(screenshot));
    if (!/[A-Za-zÄÖÜäöü]{3,}/.test(recognized)) throw Error("Texterkennung (OCR) liefert keinen Text");
    await window.webContents.executeJavaScript(`(async () => {
      const field = name => document.getElementById('lps').querySelector('[data-' + name + ']');
      const desk = field('lightkey-desk');
      const press = (text, host = desk) => {
        const found = [...host.querySelectorAll('button')].find(node => node.textContent.trim() === text && !node.closest('[hidden]'));
        if (!found) throw Error('Taste „' + text + '“ fehlt');
        found.click();
      };
      const fill = name => {
        const form = field('local-dialog').querySelector('form');
        form.querySelector('input').value = name;
        form.requestSubmit();
      };
      const answerYes = async () => {
        const question = [...document.querySelectorAll('dialog[open]')].at(-1);
        if (!question) throw Error('Rückfrage fehlt');
        question.querySelector('.lp-dialog-actions button:last-child').click();
        await new Promise(resolve => setTimeout(resolve, 50));
      };
      const cues = () => [...desk.querySelectorAll('.lk-cue')];
      const expect = (condition, message) => { if (!condition) throw Error(message); };
      await document.querySelector('.lp-brand img').decode();
      // The app opens on the start page with the project list; the new project has nothing in it yet.
      const library = field('start-content'), cards = () => [...library.querySelectorAll('.pgb-start-card')];
      // The AI, PDF and text recognition checks above can keep the program busy while the page loads its list.
      for (let i = 0; i < 450 && !cards().length; i++) await new Promise(resolve => setTimeout(resolve, 100));
      expect(!field('start').hidden && cards().length === 8, 'Projektübersicht fehlt (ausgeblendet: ' + field('start').hidden + ', Inhalt: ' + library.textContent.slice(0, 200) + ')');
      await Promise.all(cards().map(card => card.querySelector('img').decode()));
      press('Neues Projekt …', library);
      fill('Selbsttest');
      for (let i = 0; i < 50 && field('live').hidden; i++) await new Promise(resolve => setTimeout(resolve, 100));
      expect(!field('live').hidden && field('project-title').textContent === 'Selbsttest', 'Neues Projekt öffnet nicht im Lichtpult');
      // The simple menu is the default; the rest of this test uses the full menu ("Profi-Ansicht").
      expect(!document.querySelector('[data-route=protocols]') && document.querySelector('[data-route=build]'), 'Einfache Ansicht fehlt');
      expect(field('workspace-nav').closest('.pgb-top') && !document.querySelector('.pgb-workspace nav[data-workspace-nav]'),
        'Das Menü muss oberhalb der Arbeitsfläche liegen');
      const proView=document.querySelector('[data-pro-view]');
      if (!proView.checked) proView.click();
      expect(document.querySelector('[data-route=protocols]'), 'Profi-Ansicht zeigt nicht alle Bereiche');
      document.querySelector('[data-route=live]').click();
      expect(!cues().length && desk.querySelector('.lk-start') && field('stage').hidden, 'Ein neues Projekt muss leer sein');
      expect(!document.querySelector('[data-route=lightkey], [data-route=setup], [data-scene-grid]'), 'Neben dem Lichtpult gibt es noch einen zweiten Bereich für Szenen');
      expect(document.querySelector('.pgb-windowbar') && field('master').closest('.pgb-output-dock') && document.querySelector('#lps').dataset.desktop,
        'Desktop-Symbolleiste oder globale Ausgabesteuerung fehlt');
      expect(!field('stage-view').querySelector('canvas'), 'Die 3D-Bühne läuft im Pult mit');
      expect(field('black').disabled, 'Live-Steuerung ist ohne USB aktiv');
      for (let i=0;i<30 && field('dmx-toggle').disabled;i++) await new Promise(resolve=>setTimeout(resolve,100));
      expect(!field('dmx-toggle').disabled && field('dmx-toggle').dataset.live === 'false',
        'Der DMX-Start muss die erstmalige Freigabe am Lichtrechner anbieten');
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
      const wiring = field('dmx-eurolite-path');
      expect(!wiring.hidden && wiring.querySelectorAll('ol > li').length === 4 &&
        wiring.textContent.includes('Sender → CAT-Kabel → Empfänger'), 'Signalweg des EUROLITE MK2 fehlt');
      wiring.querySelector('summary').click();
      expect(wiring.querySelector('details').open, 'Fehlersuche am Mac lässt sich nicht öffnen');
      wiring.querySelector('summary').click();
      field('dmx-methods').querySelector('[data-method=artnet]').click();
      expect(wiring.hidden, 'Der USB-Signalweg wird bei Art-Net angezeigt');
      field('dmx-methods').querySelector('[data-method=eurolite]').click();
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
      const project = () => JSON.parse(localStorage.getItem('lichtregie-project-v2'));
      const pult = () => project().lightkey;
      field('design-tab').click();
      expect(!field('live').hidden && field('stage').hidden, 'Das Lichtpult fehlt');
      const lamp = [...desk.querySelectorAll('.lk-fixture')].find(node => node.textContent.includes('Dimmer vorne'));
      expect(lamp, 'Ein gepatchtes Gerät steht nicht von selbst im Pult');
      lamp.click();
      const dimmer = desk.querySelector('[data-prop=dimmer] .dk-bar');
      expect(dimmer && desk.querySelector('.lk-preview canvas'), 'Dimmer oder Vorschau fehlt im Pult');
      dimmer.focus();
      for (const key of ['3', '7']) dimmer.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}));
      for (let i = 0; i < 50 && !desk.querySelector('.lk-bar-tools .lk-primary'); i++) await new Promise(resolve => setTimeout(resolve, 40));
      press('Als Preset speichern');
      fill('Predigt');
      const stored = Object.values(pult().presets);
      expect(stored.length === 1 && Object.values(stored[0].fixtures)[0].segments[0].intensity === 0.37, 'Gerätewert wurde nicht als Preset gespeichert');
      field('live-tab').click();
      press('Neue Seite');
      press('Cue aus aktiven Presets');
      fill('Predigt');
      press('Fertig');
      expect(Object.values(pult().cues)[0]?.name === 'Predigt' && cues().length === 1, 'Die Cue-Taste fehlt');
      expect(project().universes[0].kind === 'virtual', 'Ein ungepatchter Ausgang wurde gespeichert');
      expect(project().lights[0].level === 0 && field('dmx-toggle').dataset.live === 'false', 'Die Vorschau verändert die Live-Ausgabe');
      expect(field('live-keyboard').disabled && field('live-keyboard').getAttribute('aria-pressed') === 'false', 'Offline sind Live-Tasten freigegeben');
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
      field('design-tab').click();
      const head2 = [...desk.querySelectorAll('.lk-fixture')].find(node => node.textContent.includes('Proben-Head'));
      expect(head2 && Object.keys(pult().fixtures).length === 2, 'Der neue Moving Head fehlt im Pult');
      field('stage').hidden || expect(false, 'Bühnenplan ist im Pult sichtbar');
      document.querySelector('[data-route=stage]').click();
      expect(!field('stage').hidden && field('live').hidden && field('stage-view').children.length, 'Der Bühnenplan fehlt');
      field('patch-tab').click();
      field('dmx-addresses').lastElementChild.querySelector('th button').click();
      await answerYes();
      field('design-tab').click();
      expect(Object.keys(pult().fixtures).length === 1 && ![...desk.querySelectorAll('.lk-fixture')].some(node => node.textContent.includes('Proben-Head')),
        'Entfernte Geräte erscheinen weiter im Pult');
      field('settings-tab').click();
      expect(field('settings').open && !field('update-setting').hidden, 'Einstellungen fehlen');
      const wake = field('keep-awake');
      const waitForWake = async expected=>{
        for (let attempt=0;attempt<80;attempt++) {
          if (!wake.disabled && wake.checked===expected) {
            const state=await window.lichtregie.desktopSettings();
            if (state?.wakeActive===expected) return;
          }
          await new Promise(resolve=>setTimeout(resolve,30));
        }
        throw Error('Der Wachhaltemodus entspricht nicht der Einstellung.');
      };
      await waitForWake(false);
      wake.click();
      await waitForWake(true);
      wake.click();
      await waitForWake(false);
      const appearance = field('appearance');
      appearance.value = 'dark';
      appearance.dispatchEvent(new Event('change', {bubbles: true}));
      expect(getComputedStyle(document.documentElement).colorScheme === 'dark', 'Dunkelmodus fehlt');
      appearance.value = 'light';
      appearance.dispatchEvent(new Event('change', {bubbles: true}));
      expect(localStorage.getItem('lichtregie-appearance') === 'light', 'Darstellung wurde nicht gespeichert');
      // The next start opens a project from the time of the former scene pages.
      const {lightkey, ...old} = project();
      localStorage.setItem('lichtpult-simulator-v1', JSON.stringify({...old, cues: [{name: 'Predigt', fade: 0, lights: [{...old.lights[0], level: 37}]}]}));
      localStorage.removeItem('lichtregie-project-v2');
    })()`);
    await window.loadURL(url);
    await window.webContents.executeJavaScript(`(() => {
      const scene = document.querySelector('.lk-cue');
      const dimmer = document.querySelector('[data-dmx-channel="0"]');
      const saved = JSON.parse(localStorage.getItem('lichtregie-project-v2'));
      const look = Object.values(saved.lightkey.presets)[0];
      if (!scene?.textContent.includes('Predigt') || dimmer?.value !== '21') throw Error('Szene oder DMX-Patch aus dem bisherigen Projekt fehlt im Pult');
      if (saved.cues[0].lights[0].level !== 37 || Object.values(look.fixtures)[0].segments[0].intensity !== 0.37) throw Error('Die bisherige Szene wurde nicht unverändert übernommen');
    })()`);
    const pdfPath = join(smokeInventory,"kalibrierung.pdf");
    const protocolPdfPath = join(smokeInventory,"geraeteprotokoll.pdf");
    const saveDialog = dialog.showSaveDialog;
    try {
      let savePath = pdfPath;
      dialog.showSaveDialog = async()=>({canceled:false,filePath:savePath});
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
      savePath = protocolPdfPath;
      await window.webContents.executeJavaScript(`(async () => {
        const find = (area,title)=>[...area.querySelectorAll('button')].find(button=>button.textContent===title);
        const wait = async (check,reason,attempts=130)=>{
          for (let attempt=0;attempt<attempts;attempt++) {
            const result=check();
            if (result) return result;
            await new Promise(resolve=>setTimeout(resolve,35));
          }
          throw Error(reason);
        };
        document.querySelector('.pc-dialog').close();
        document.querySelector('[data-patch-tab]').click();
        document.querySelector('[data-patch-grid] [data-fixture]').click();
        find(document.querySelector('[data-inspector-content]'),'Protokolle zum Gerät').click();
        const page=document.querySelector('[data-protocols-content]');
        await wait(()=>[...page.querySelectorAll('button')].find(node=>node.textContent==='Neues Protokoll' && !node.disabled),
          'Neues Geräteprotokoll fehlt').then(button=>button.click());
        const editor=page.querySelector('dialog[open]');
        const field=title=>[...editor.querySelectorAll('label')].find(item=>item.firstChild.textContent===title).querySelector('input,textarea,select');
        if (field('Protokollart').value!=='inspection') throw Error('Gerätebezogene Prüfung fehlt');
        field('Dokumenttitel').value='Startprüfung';
        field('Befund / Messwert').value='Prüfbefund der Geräteakte';
        find(editor,'Protokoll speichern').click();
        await wait(()=>editor.textContent.includes('Protokoll gespeichert.'),'Speichern des Protokolls fehlgeschlagen');
        find(editor,'Schließen').click();
        await wait(()=>find(page,'Startprüfung'),'Geräteprotokoll fehlt in der Liste').then(button=>button.click());
        await wait(()=>editor.open,'Geräteprotokoll lässt sich nicht erneut öffnen');
        if (field('Befund / Messwert').value!=='Prüfbefund der Geräteakte') throw Error('Gespeicherter Prüfbefund fehlt');
        find(editor,'Druckvorschau / PDF').click();
        await wait(()=>document.querySelector('.pc-print-button:not(:disabled)'),'Druckvorschau des Protokolls fehlt');
        find(document.querySelector('.pc-dialog'),'Als PDF speichern').click();
        await wait(()=>document.querySelector('.pc-status').textContent.includes('PDF gespeichert'),'PDF des Protokolls fehlt',600);
        document.querySelector('.pc-dialog').close();
        find(editor,'Schließen').click();
      })()`);
      const protocolPdf = await readFile(protocolPdfPath);
      if (protocolPdf.subarray(0,5).toString()!=="%PDF-") throw Error("Das Geräteprotokoll wurde nicht als PDF exportiert.");
    } finally { dialog.showSaveDialog = saveDialog; }
    await openAuxiliary("monitor");
    const showedCue = await auxiliaryWindows.get("monitor").webContents.executeJavaScript(`(async () => {
      for (let attempt=0;attempt<50;attempt++) {
        if (document.querySelector('[data-cues]').textContent.includes('Predigt')) return true;
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      return false;
    })()`);
    if (!showedCue) throw Error("Der zweite Ausgabemonitor empfängt keine Projektdaten.");
    await openAuxiliary("stage");
    const savedWindows = workspaceBounds();
    windowLayouts.save("Probe", savedWindows);
    auxiliaryWindows.get("stage").close();
    await applyWindowLayout(windowLayouts.select("Probe"));
    if (!auxiliaryWindows.has("stage") || !auxiliaryWindows.has("monitor")) {
      throw Error("Eine gespeicherte Anordnung stellt die Zusatzfenster nicht wieder her.");
    }
    await window.webContents.executeJavaScript(`(async () => {
      const field = name => document.querySelector('[data-' + name + ']');
      const expect = (condition, message) => {if (!condition) throw Error(message);};
      const wait = async check => {
        for (let attempt=0;attempt<80;attempt++) {
          if (check()) return;
          await new Promise(resolve=>setTimeout(resolve,35));
        }
        throw Error('Remote-Projekt erscheint nicht.');
      };
      const headers = {'Content-Type':'application/json','X-Lichtpult-Key':document.querySelector('meta[name=lichtregie-session]').content};
      const send = (path,body) => fetch(path,{method:'POST',headers,body:JSON.stringify(body)});
      const copied = [...field('remote-workspace').querySelectorAll('button')].find(item=>item.textContent.startsWith('Kopie dieser Show'));
      copied.click();
      await wait(()=>field('workstation-status').textContent.includes('Vorbereitungsmodus') &&
        field('workstation-status').textContent.includes('gespeichert · Stand'));
      expect(!field('mode-banner').hidden,'Hinweis zum Vorbereitungsmodus fehlt.');
      const desk=field('lightkey-desk');
      field('live-tab').click();
      const cue=desk.querySelector('.lk-cue');
      expect(cue?.textContent.includes('Predigt'),'Die Kopie enthält die vorhandene Szene nicht.');
      cue.click();
      await wait(()=>desk.querySelector('.lk-cue').dataset.active==='true');
      const output=await send('/outputs/start',{outputs:[{kind:'artnet',universe:1,host:'127.0.0.1',address:0}],frames:{},safeFrames:{}});
      expect(output.status===403 && (await output.json()).error.includes('Remote-Programmiermodus'),'Remote-Ausgabesperre greift nicht im Dienst.');
      desk.querySelector('.lk-fixture').click();
      field('design-tab').click();
      const level=desk.querySelector('[data-prop=dimmer] .dk-bar');
      level.focus();
      for (const key of ['4','8']) level.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
      await wait(()=>desk.querySelector('.lk-bar-tools .lk-primary'));
      [...desk.querySelectorAll('button')].find(node=>node.textContent.trim()==='Als Preset speichern').click();
      const form=field('local-dialog').querySelector('form');
      form.querySelector('input').value='Entwurf';form.requestSubmit();
      await window.pgbFlushShow();
      const state=await (await send('/show-workspace',{action:'status'})).json();
      const saved=await (await send('/show-workspace',{action:'read',body:{id:state.active}})).json();
      const names=item=>Object.values(item.lightkey.presets).map(preset=>preset.name);
      expect(names(saved.project).includes('Entwurf') && saved.project.cues[0].lights[0].level===37 &&
        !names(JSON.parse(localStorage.getItem('lichtregie-project-v2'))).includes('Entwurf'),'Remote-Entwurf wurde nicht getrennt gespeichert.');
    })()`);
    await window.loadURL(url);
    await window.webContents.executeJavaScript(`(async () => {
      document.querySelector('[data-design-tab]').click();
      for (let attempt=0;attempt<80;attempt++) {
        if (document.querySelector('[data-lightkey-desk]').textContent.includes('Entwurf') &&
          document.querySelector('[data-workstation-status]').textContent.includes('Vorbereitungsmodus')) return;
        await new Promise(resolve=>setTimeout(resolve,35));
      }
      throw Error('Der Offline-Entwurf wurde nach dem Neuladen nicht wiederhergestellt.');
    })()`);
    await window.webContents.executeJavaScript(`(async () => {
      const nav=[...document.querySelectorAll('[data-workspace-nav] button')].find(item=>item.textContent.trim()==='Musikshow');
      if (!nav) throw Error('Musikshow fehlt in der Arbeitsfläche.');
      nav.click();
      const desk=document.querySelector('[data-music-desk]');
      const select=caption=>[...desk.querySelectorAll('label')].find(label=>label.firstChild?.textContent===caption)?.querySelector('select');
      const targets=select('Gerätefreigabe für diese Show');
      const mode=select('Betriebsart');
      if (!targets || !mode) throw Error('Gerätefreigabe oder Musikmodus fehlt.');
      targets.value='@all';
      targets.dispatchEvent(new Event('change'));
      mode.value='bpm';
      mode.dispatchEvent(new Event('change'));
      const buttons=[...desk.querySelectorAll('button')];
      buttons.find(button=>button.textContent.includes('Virtuelle Vorschau')).click();
      for (let attempt=0;attempt<80 && !desk.querySelector('.music-fixture');attempt++) {
        await new Promise(resolve=>setTimeout(resolve,35));
      }
      if (!desk.querySelector('.music-fixture') || !buttons.find(button=>button.textContent.includes('AutoShow vor Ort starten')).disabled) {
        throw Error('Die Musikvorschau fehlt oder der Remote-Arbeitsplatz erlaubt physischen Start.');
      }
      await window.pgbFlushShow();
      const headers={'Content-Type':'application/json','X-Lichtpult-Key':document.querySelector('meta[name=lichtregie-session]').content};
      const send=async (action,body)=> (await fetch('/show-workspace',{method:'POST',headers,body:JSON.stringify({action,body})})).json();
      const local=await send('status');
      const saved=await send('read',{id:local.active});
      if (saved.project.musicShow?.profiles.party?.mode!=='bpm') throw Error('Musikprofil fehlt im gespeicherten Projekt.');
      const sampleCount=3200;
      const wave=new Uint8Array(44+2*sampleCount);
      const view=new DataView(wave.buffer);
      for (const [offset,label] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']]) {
        wave.set(Array.from(label,ch=>ch.charCodeAt(0)),offset);
      }
      view.setUint32(4,wave.length-8,true);
      view.setUint32(16,16,true);
      view.setUint16(20,1,true);view.setUint16(22,1,true);
      view.setUint32(24,16000,true);view.setUint32(28,32000,true);
      view.setUint16(32,2,true);view.setUint16(34,16,true);
      view.setUint32(40,2*sampleCount,true);
      for (let i=0;i<sampleCount;i++) view.setInt16(44+i*2,Math.round(6000*Math.sin(i*Math.PI/20)),true);
      const transfer=new DataTransfer();
      transfer.items.add(new File([wave],'Prüfton.wav',{type:'audio/wav'}));
      const file=desk.querySelector('input[type=file]');
      file.files=transfer.files;
      file.dispatchEvent(new Event('change'));
      const calculate=buttons.find(button=>button.textContent.includes('Wellenform berechnen'));
      const canCalculate=()=>desk.querySelector('canvas[data-waveform=grid]') && calculate && !calculate.disabled;
      for (let attempt=0;attempt<300 && !canCalculate();attempt++) {
        await new Promise(resolve=>setTimeout(resolve,35));
      }
      if (!canCalculate()) throw Error('WAV-Metadaten oder freigegebene Wellenformtaste fehlen.');
      calculate.click();
      for (let attempt=0;attempt<300;attempt++) {
        if (desk.querySelector('canvas[data-waveform=ready]')) return;
        await new Promise(resolve=>setTimeout(resolve,35));
      }
      throw Error('Die lokale WAV-Datei wurde nicht als Wellenform entschlüsselt.');
    })()`);
    window.focus();
    window.webContents.sendInputEvent({type:"keyDown",keyCode:"F1"});
    window.webContents.sendInputEvent({type:"keyUp",keyCode:"F1"});
    await window.webContents.executeJavaScript(`(async () => {
      const help=document.querySelector('[data-help]');
      const handbook=help.querySelector('.pgb-handbook');
      for (let attempt=0;attempt<30 && help.hidden;attempt++) await new Promise(resolve=>setTimeout(resolve,35));
      if (help.hidden || !handbook.querySelector('h3')?.textContent.includes('Musik')) {
        throw Error('F1 öffnet das Kapitel zur Musikshow nicht.');
      }
      const search=handbook.querySelector('input[type=search]');
      search.value='GottesdienstRegie';
      search.dispatchEvent(new Event('input'));
      const result=[...handbook.querySelectorAll('.pgb-handbook-results button')].find(button=>button.textContent.includes('Folienfarben'));
      if (!result) throw Error('Die Handbuchsuche findet Folienfarben nicht.');
      result.click();
      await handbook.querySelector('article img').decode();
      handbook.querySelector('.pgb-handbook-enlarge').click();
      const image=handbook.querySelector('dialog[open]');
      if (!image) throw Error('Die Abbildung lässt sich nicht vergrößern.');
      image.querySelector('button').click();
      const guided=[...help.querySelectorAll('.help-navigation button')].find(button=>button.textContent==='Geführte Anleitungen');
      guided.click();
      if (!handbook.hidden || !help.querySelector('.help-topics')?.textContent.includes('Stream Deck')) {
        throw Error('Bestehende geführte Anleitungen fehlen.');
      }
    })()`);
    const languageLoad=new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error("Der Wechsel auf die englische Oberfläche wurde nicht abgeschlossen.")),8000);
      window.webContents.once("did-finish-load",()=>{clearTimeout(timeout);resolve();});
    });
    await window.webContents.executeJavaScript(`(() => {
      const language=document.querySelector('[data-language]');
      language.value='en';
      language.dispatchEvent(new Event('change'));
      const question=[...document.querySelectorAll('dialog[open]')].at(-1);
      if (!question) throw Error('Vor dem Sprachwechsel fehlt die Rückfrage.');
      question.querySelector('.lp-dialog-actions button:last-child').click();
    })()`);
    await languageLoad;
    await window.webContents.executeJavaScript(`(async () => {
      const safety=document.querySelector('[data-route="safety-guide"]');
      if (document.documentElement.lang!=='en' || !safety?.textContent.includes('Safety guide')) {
        throw Error('Die englische Navigation fehlt nach dem Sprachwechsel.');
      }
      if (document.querySelector('[data-route="protocols"]')?.textContent!=='Records') {
        throw Error('Die englische Protokollnavigation fehlt.');
      }
      document.querySelector('[data-route="help"]').click();
      if (document.querySelector('.pgb-handbook h3')?.textContent!=='Getting started' ||
          document.querySelector('[data-help] input[type=search]')?.placeholder!=='Search the handbook') {
        throw Error('Das englische Handbuch fehlt nach dem Sprachwechsel.');
      }
      safety.click();
      const guide=document.querySelector('[data-safety-guide-content]');
      if (guide.closest('[hidden]') || !guide.textContent.includes('Fog, haze, fazers and low-lying effects')) {
        throw Error('Der englische Sicherheitsleitfaden ist nicht verfügbar.');
      }
      const search=guide.querySelector('input[type="search"]');
      if (guide.querySelectorAll('details').length<24) throw Error('Die erweiterten Sicherheitskapitel fehlen.');
      search.value='dry ice';
      search.dispatchEvent(new Event('input'));
      if (!guide.querySelector('[data-safety-topic="gas"]') || guide.querySelector('[data-safety-topic="optics"]')) {
        throw Error('Die Sicherheitskapitel lassen sich nicht thematisch durchsuchen.');
      }
      const test=new OfflineAudioContext(1,7680,48000);
      await test.audioWorklet.addModule('/ltc-worklet.mjs');
      const ltc=new AudioWorkletNode(test,'pgb-ltc-input',{processorOptions:{rate:'25',channel:0}});
      const silence=test.createConstantSource();
      silence.offset.value=0;
      silence.connect(ltc).connect(test.destination);
      silence.start();
      await test.startRendering();
    })()`);
    app.quit();
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event,args) => {
    if(args.includes(loginFlag)) {
      pendingLogin = true;
      if(window && !window.isDestroyed()) window.webContents.send("pgb-light:login-request");
      return;
    }
    requestWebLogin(args);
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  // macOS hands the address over as an event, also before the window exists.
  app.on("open-url",(event,url)=>{
    event.preventDefault();
    requestWebLogin([url]);
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  if (app.isPackaged && !smokeTest) app.setAsDefaultProtocolClient(webScheme);
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", event => {
    if (!starting || closed) return;
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    if (!closingWorkspace && windowLayouts) {
      rememberWindowLayout();
      try { windowLayouts.flush(); } catch (error) { console.error(error.message); }
      closingWorkspace = true;
    }
    desktopSettings?.stop();
    const deadline = setTimeout(() => app.exit(1), 2500);
    const save=window && !window.isDestroyed()
      ? window.webContents.executeJavaScript("window.pgbFlushShow?.()").catch(error=>console.error(error.message))
      : Promise.resolve();
    starting.then(()=>save).then(()=>updates?.installOnQuit().catch(error=>console.error(error.message))).then(stopServer, () => {}).then(() => smokeInventory && rm(smokeInventory, {recursive: true, force: true})).catch(error => {
      console.error(error.message);
    }).finally(() => {
      closed = true;
      clearTimeout(deadline);
      app.quit();
    });
  });
  app.whenReady().then(acceptLicense).then(openWindow).catch(error => {
    const message = startupError(error);
    if (quitting) return;
    if (smokeTest) {
      console.error(message);
      // Native helpers must never keep a failed check alive.
      setTimeout(() => process.kill(process.pid, "SIGKILL"), 3000).unref?.();
      app.exit(1);
    } else {
      dialog.showErrorBox(nativeText("Lichtregie konnte nicht starten"),nativeText(message));
      app.quit();
    }
  });
}
