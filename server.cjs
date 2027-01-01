"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const {SerialPort} = require("serialport");
const {readFileSync,readdirSync} = require("node:fs");
const {join,dirname} = require("node:path");
const {mkdir} = require("node:fs/promises");
const {homedir, hostname} = require("node:os");
const QRCode = require("qrcode");
const {widgetHandshake} = require("./lib/dmx.cjs");
const {isSerialPort, availableSerialPorts, findSerialDevice, serialSettings, serialOpenError} = require("./lib/serial-ports.cjs");
const {createEuroliteUsb, directProfile, isEuroliteUsbPath} = require("./lib/eurolite-usb.cjs");
const {connectedUsbDevices} = require("./lib/usb-devices.cjs");
const {createOutputManager,assertProtectedOutputs} = require("./lib/multi-output.cjs");
const {createProfileAi} = require("./lib/profile-ai.cjs");
const {createLocalAssistant} = require("./lib/local-assistant.cjs");
const {createAiTools} = require("./lib/ai-tools.cjs");
const {createPhonePhotos} = require("./lib/phone-photo.cjs");
const {createLocalExchange} = require("./lib/local-exchange.cjs");
const {createBuiltinAi} = require("./lib/builtin-ai.cjs");
const {createVisionAi} = require("./lib/vision-ai.cjs");
const {getLocalKnowledge} = require("./lib/local-knowledge.cjs");
const {createInventoryApi} = require("./lib/inventory-api.cjs");
const {createFirebaseWorkspace} = require("./lib/firebase-workspace.cjs");
const {createSessionStore} = require("./lib/firebase-session-store.cjs");
const {createRegieLink} = require("./lib/regie-link.cjs");
const {createRoomLink} = require("./lib/room-link.cjs");
const {createIncidentControl} = require("./lib/incident-control.cjs");
const {createShowWorkspace} = require("./lib/show-workspace.cjs");
const {createProjectLibrary} = require("./lib/project-library.cjs");
const {createDailyTestHistory} = require("./lib/daily-test-history.cjs");
const {createChangeHistory} = require("./lib/change-history.cjs");
const {createMusicOsc, djInterfaces} = require("./lib/music-osc.cjs");
const {createHue} = require("./lib/hue.cjs");
const {createLightkeyOsc} = require("./lib/lightkey-osc.cjs");
const {createDmxInput} = require("./lib/dmx-input.cjs");
const {createInspectionPortal} = require("./lib/inspection-portal.cjs");
const {siteUrl} = require("./lib/firebase-workspace.cjs");
const {createAppLock} = require("./lib/app-lock.cjs");
const {createTouchControl} = require("./lib/touch-control.cjs");

const host = "127.0.0.1";
const portNumber = 4397;
const secret = crypto.randomBytes(24).toString("hex");
const printStyleNonce = crypto.randomBytes(24).toString("base64");
let probing = false;
let shuttingDown = false;
let openingOutputs = false;
let usbScan;
const euroliteUsb = createEuroliteUsb();
const musicOsc = createMusicOsc();
const lightkeyOsc = createLightkeyOsc();
const dmxInput = createDmxInput();
let showWorkspace;
const outputs = createOutputManager({euroliteUsb, handBack:picture=>roomLink?.handBack(picture) ?? null, assertOutputAllowed:(definitions,context,platform)=>{
  showWorkspace.assertPhysical();
  assertProtectedOutputs(definitions,context?.restrictions,context,platform);
}});
let profileAi;
let localAssistant;
let aiTools;
let phonePhotos;
let builtinAi;
let visionAi;
let regieLink;
let roomLink;
// llama.cpp cannot open model files below paths with umlauts on Windows (e.g. C:\Users\Jürgen):
// use the public folder there.
function aiModelDirectory(base) {
  const preferred = join(base, "ki-modelle");
  if (process.platform !== "win32" || /^[\x20-\x7e]*$/.test(preferred)) return preferred;
  return join(process.env.PUBLIC || "C:\\Users\\Public", "PGB Light", "ki-modelle");
}
let projectLibrary;
let inventorySession = null;
/** The personal inventory sign-in after a restart ("Angemeldet bleiben"), encrypted like the one for the cloud. */
function keepInventory(token) {
  try { if (token) inventorySession?.set("inventory", {token}); else inventorySession?.remove("inventory"); }
  catch { /* The sign-in works, it is only not remembered. */ }
}
async function rememberedInventory() {
  let available = false;
  try { available = Boolean(inventorySession?.available()); } catch { /* No key store on this computer. */ }
  const token = available ? inventorySession.get("inventory")?.token : null;
  if (!token) return {available, token: ""};
  if ((await inventory.renewSession(token)).renewed) return {available, token};
  keepInventory(null);
  return {available, token: ""};
}
let changeHistory;
let dailyTestHistory;
let inventory;
let incidentControl;
let activeOutput;
let inspectionPortal;
let appLock;
let touchControl;
let hue;
const firebaseEmulator = process.env.PGB_FIREBASE_EMULATOR==="1";
const firebaseWorkspace = createFirebaseWorkspace({emulator:firebaseEmulator,
  workstationId:()=>showWorkspace.status().workstation,
  releaseCursor:scope=>showWorkspace.releaseCursor(scope),
  saveReleaseCursor:(scope,revision)=>showWorkspace.saveReleaseCursor(scope,revision),
  cacheRelease:(scope,entry)=>showWorkspace.cacheRelease(scope,entry)});
const scripts = ["ask-dialog", "show-model", "patch-model", "universe-output", "profile-model", "fixture-library", "fixture-catalogue",
  "gdtf-import", "profile-ai", "patch-grid", "patch-browser", "patch-plan", "lamp-pictures", "profile-controls", "inventory", "icons", "inventory-planning", "inventory-operations",
  "phone-photo", "web-plan", "photo-envelope", "photo-match", "scene-draft", "service-order", "project-check", "floor-plan", "ai-tools", "group-aim", "fixture-optics", "fixture-symbols", "segment-digits", "plan-edit", "plan-browser", "plan-photos", "scene-plan", "lightkey-desk", "link-way", "head-check", "head-check-dialog",
  "room-layout", "moving-head-geometry", "moving-head-aim", "moving-head-symbols", "moving-head-panel", "stage-front-view",
  "technical-table", "frame-fade", "room-control", "workspace", "workspace-data", "live-groups", "room-light", "touch-panel", "event-log", "brand-assets", "local-assistant",
  "print-document", "print-stand", "print-center", "print-sources", "label-editor", "label-model", "monitor-window","firebase-workspace",
  "login-light-test","daily-light-test","daily-test-history","daily-test-report",
  "commands", "keyboard-settings", "programmer-command", "show-project", "project-name", "remote-workspace", "show-merge",
  "music-model", "music-audio", "music-engine", "music-workspace", "timecode", "ltc-worklet", "i18n", "safety-guide", "safety-procedures",
  "demo-show", "demo-shows", "demo-colors", "ai-words", "ai-project", "ai-faults", "ai-look", "ai-stage", "ai-place", "ai-effect", "ai-names", "ai-understand", "ai-spell", "wheel-colors", "truss-join", "ai-say", "ai-web", "ai-document", "ai-learn","ai-shared", "ai-suggest", "ai-learn-settings", "ai-text", "lumi-store", "lumi-work", "lumi-work-view", "lumi-space","lumi-diagnosis", "lumi-photo", "ai-helper", "ai-notice", "vision-ai", "desk-dress", "desk-model-kit", "desk-models-new", "desk-models-versions", "model-picture", "object-versions", "start-season", "settings-window", "protocol-model", "protocol-workspace", "lucide-icons", "update-settings", "lightkey-archive", "lightkey-import", "lightkey-engine", "dark-move", "dark-move-view", "lightkey-workspace", "desk-convert", "desk-edit", "documented-ranges", "auto-output", "page-windows", "desk-inspector", "desk-geometry", "menu-bar", "live-window", "menu-keys", "cue-list", "cable-plan", "cable-plugs", "cable-stock", "device-plugs", "change-log", "change-watch", "cable-ways", "cable-view", "login-name", "solid", "desk-models", "desk-models-more", "desk-model-sizes", "model-mesh", "model-outline", "desk-list", "desk-stage", "screen-signal", "signal-panel", "desk-stage3d", "desk-space", "desk-figures", "desk-dials", "desk-design", "desk-live", "desk-tiles", "desk-effects", "desk-curves", "desk-effect-editor", "desk-bodies", "desk-objects", "desk-stage-tools", "desk-inputs", "effect-curves", "lightkey-native", "lightkey-control", "lightkey-effects", "lightkey-fixtures", "lightkey-palette", "lightkey-ui", "lightkey-controls", "streamdeck", "streamdeck-model", "streamdeck-hid", "help", "app-lock", "builtin-ai", "fixture-type-icons", "fixture-catalogue-worker", "manufacturers", "inspection-page", "inspection-controls", "protocol-photos", "scan-qr", "language-flags", "project-library", "stage-view", "webscan","webscan-import","webscan-dialog","room-model", "room-props", "stage-share", "qr-code", "three", "print-stand", "eyedropper", "history", "ambient", "ambient-colors"];
const styles = ["ai-tools", "ai-helper", "fixture-library", "profile-ai", "patch-grid", "patch-browser", "profile-controls", "inventory", "inventory-planning", "inventory-operations",
  "technical-table", "room-control", "workspace", "local-assistant", "print-center", "label-editor", "monitor-window", "music-workspace","inspection","operator-design","controls","desk","settings-window","boot","streamdeck","help","app-lock","builtin-ai","start-page","stage-view","ambient","hover"];
const publicFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/monitor", ["monitor-window.html", "text/html; charset=utf-8"]],
  ["/pruefung", ["inspection.html", "text/html; charset=utf-8"]],
  ["/handbuch/", ["handbuch/index.html","text/html; charset=utf-8"]],
  ["/handbuch/handbook.css", ["handbuch/handbook.css","text/css; charset=utf-8"]],
  ...["handbook","handbook-page","help-content-de","help-content-en","help-pictures"].map(name=>
    [`/handbuch/${name}.mjs`,[`handbuch/${name}.mjs`,"text/javascript; charset=utf-8"]]),
  ...readdirSync(join(__dirname,"public","handbuch","help-media")).filter(name=>/^[a-z0-9-]+\.webp$/.test(name))
    .map(name=>[`/handbuch/help-media/${name}`,[`handbuch/help-media/${name}`,"image/webp"]]),
  ["/power-notices.js", ["power-notices.js","text/javascript; charset=utf-8"]],
  ["/power-notices.css", ["power-notices.css","text/css; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/boot.js", ["boot.js", "text/javascript; charset=utf-8"]],
  ["/locale-en.json", ["locale-en.json", "application/json; charset=utf-8"]],
  ["/releases.json", ["releases.json", "application/json; charset=utf-8"]],
  ["/fixture-catalogue-data.json", ["fixture-catalogue-data.json", "application/json; charset=utf-8"]],
  ...scripts.map(name => [`/${name}.mjs`, [`${name}.mjs`, "text/javascript; charset=utf-8"]]),
  ...styles.map(name => [`/${name}.css`, [`${name}.css`, "text/css; charset=utf-8"]]),
  ...["adj","akg","allen_heath","american_dj","behringer","bose","botex","cameo","chauvet_dj","chauvet_professional","dbx","dpa","elation","enttec","etc","eurolite","godox","harley_benton","jbl","korg","ld_systems","martin","ma_lighting","neutrik","pioneer_dj","prolyte","robe","roland","sennheiser","showtec","shure","soundcraft","stairville","varytec","yamaha","zoom"].map(name=>["/brands/"+name+".gif",["brands/"+name+".gif","image/gif"]]),
  ["/gemeinde.png", ["gemeinde.png", "image/png"]],
  ["/service-stage.json", ["service-stage.json", "application/json; charset=utf-8"]],
  ["/demo-geraete.json", ["demo-geraete.json", "application/json; charset=utf-8"]],
  ...["demo", "andacht", "kleinkunst", "theater", "gottesdienst", "konzert", "openair", "festival"].map(name => [`/projekt-${name}.jpg`, [`projekt-${name}.jpg`, "image/jpeg"]]),
  ["/fixture-catalogue-qlc.json.gz", ["fixture-catalogue-qlc.json.gz", "application/gzip"]],
  ["/fixture-catalogue-extra.json", ["fixture-catalogue-extra.json", "application/json; charset=utf-8"]]
].map(([route, [file, type]]) => [
  route, {type, body: type.startsWith("text/")
    ? readFileSync(join(__dirname, "public", file), "utf8").replace("__LOCAL_API_KEY__", secret).replace("__PRINT_STYLE_NONCE__",printStyleNonce)
    : readFileSync(join(__dirname, "public", file))}
]));
publicFiles.set("/qr-decoder.js",{type:"text/javascript; charset=utf-8",body:readFileSync(require.resolve("jsqr"),"utf8")});

function portCall(port, method, ...args) {
  return new Promise((resolve, reject) => {
    port[method](...args, error => error ? reject(error) : resolve());
  });
}

async function probeInterface({path, profile, identity}) {
  showWorkspace.assertPhysical();
  if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
  if (probing || outputs.busy || openingOutputs) throw Error("Es läuft bereits eine DMX-Verbindung.");
  if (profile !== directProfile && !isSerialPort(path)) throw Error("Wähle den USB-Seriell-Port deines Interfaces.");
  probing = true;
  let port;
  let portError;
  let direct;
  try {
    if (profile === directProfile) {
      direct = euroliteUsb.transport(path);
      await direct.open();
      return;
    }
    const devices = await SerialPort.list();
    const device = findSerialDevice(devices, {path, identity});
    port = new SerialPort({path:device.path, ...serialSettings(device, profile), autoOpen:false, lock:true});
    port.on("error",error=>{portError=error;});
    await portCall(port,"open").catch(error => { throw serialOpenError(device.path, error); });
    if (profile==="usb-dmx-pro") await widgetHandshake(port);
    if (portError) throw portError;
    if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
  } finally {
    try { if (direct) await direct.close(); else if (port?.isOpen) await portCall(port,"close"); }
    finally { probing = false; }
  }
}

async function requestJson(req, limit = 4096) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Error("Anfrage zu groß.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function response(res, status, data, mime = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": mime,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": `default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'nonce-${printStyleNonce}'; img-src 'self' https: data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`
  });
  res.end(Buffer.isBuffer(data) || mime.startsWith("text/") ? data : JSON.stringify(data));
}

async function route(req, res) {
  const originHost = host + ":" + server.address().port;
  if (req.headers.host !== originHost || (req.headers.origin && req.headers.origin !== "http://" + originHost)) {
    response(res, 403, {error: "Diese App ist nur lokal aufrufbar."});
    return;
  }
  const filePath = req.url?.startsWith("/handbuch/?") ? "/handbuch/" : req.url;
  if (req.method === "GET" && filePath !== "/pruefung" && publicFiles.has(filePath)) {
    const {type, body} = publicFiles.get(filePath);
    return response(res, 200, body, type);
  }
  if (req.headers["x-lichtpult-key"] !== secret) {
    response(res, 403, {error: "Lade das lokale Lichtpult erneut."});
    return;
  }
  try {
    if (req.method === "POST" && req.url === "/touch-control") {
      try {
        const {action,body} = await requestJson(req,16384);
        if (action === "status") return response(res,200,touchControl.status());
        if (action === "stop") return response(res,200,await touchControl.stop());
        if (action === "poll") return response(res,200,touchControl.poll(body));
        if (action === "start") return response(res,200,await touchControl.start(body));
        return response(res,400,{error:"Unbekannte Aktion der iPad-Steuerung."});
      } catch (error) {
        return response(res,error.status ?? 400,{error:error.message});
      }
    }
    if (req.url==="/wled/state" && req.method==="POST") {
      try {return response(res,200,await require("./lib/wled.cjs").sendWled(await requestJson(req,1024)));}
      catch(error) {return response(res,400,{error:error.message});}
    }
    if (req.url === "/hue" && req.method === "POST") {
      try { return response(res, 200, await hue.run(await requestJson(req, 2048))); }
      catch (error) { return response(res, error.status ?? 502, {error: error.status ? error.message : "Hue ist derzeit nicht erreichbar."}); }
    }
    if (req.url === "/music/dj-interfaces" && req.method === "GET") return response(res, 200, {interfaces: djInterfaces()});
    if (req.url==="/music/osc" && req.method==="GET") return response(res,200,musicOsc.status());
    if (req.url==="/music/osc" && req.method==="POST") {
      try {
        const {action, port, protocol, address, peer, discover} = await requestJson(req);
        if (action === "start") await musicOsc.start(port, protocol, {address, peer, discover});
        else if (action === "stop") await musicOsc.stop();
        else return response(res, 400, {error: "Unbekannte OSC-Aktion."});
      } catch (error) { return response(res, 400, {error: error.message}); }
      return response(res,200,musicOsc.status());
    }
    if (req.url==="/artnet/discovery" && req.method==="POST") {
      const {artNetworks,pollNodes}=require("./lib/network-dmx.cjs");
      const {address}=await requestJson(req,1024);
      if (!address) return response(res,200,{networks:artNetworks().map(({name,address})=>({name,address}))});
      showWorkspace.assertPhysical();
      if (outputs.busy || openingOutputs || dmxInput.status().protocols.includes("artnet"))
        return response(res,409,{error:"Beende vor der Suche die Ausgabe und den Art-Net-Eingang."});
      try { return response(res,200,{nodes:await pollNodes(address)}); }
      catch(error){return response(res,400,{error:error.code==="EADDRINUSE"?"Der Art-Net-Port ist bereits belegt.":error.message});}
    }
    if (req.url==="/dmx-input" && req.method==="POST") {
      try {
        const {action,protocols,sacn,since}=await requestJson(req);
        if (action==="start") return response(res,200,await dmxInput.start({protocols,sacn}));
        if (action==="stop") return response(res,200,await dmxInput.stop());
        if (action==="poll") return response(res,200,dmxInput.poll(since));
        return response(res,400,{error:"Unbekannte Aktion des DMX-Eingangs."});
      } catch (error) { return response(res,400,{error:error.message}); }
    }
    if (req.url==="/lightkey/osc" && req.method==="POST") {
      const {action,port,network}=await requestJson(req);
      if (action==="start") return response(res,200,await lightkeyOsc.start(port,network===true));
      if (action==="stop") return response(res,200,await lightkeyOsc.stop());
      if (action==="poll") return response(res,200,lightkeyOsc.poll());
      return response(res,400,{error:"Unbekannte OSC-Aktion."});
    }
    if (req.method === "POST" && req.url === "/project-library") {
      try {
        const {action,body}=await requestJson(req,25*1024*1024);
        if (action==="remove") {
          // A deleted project can still be brought back from the history.
          try { const record=projectLibrary.read(body); changeHistory.run("keep",{project:record.id,name:record.name,json:JSON.stringify(record.project)}); } catch { /* Unknown project: reported below. */ }
        }
        return response(res,200,projectLibrary.run(action,body));
      } catch(error) {
        return response(res,error.status || 400,{error:error.message});
      }
    }
    if (req.method === "POST" && req.url === "/change-history") {
      try {
        const {action,body}=await requestJson(req,50*1024*1024);
        return response(res,200,changeHistory.run(action,body));
      } catch(error) {
        return response(res,error.status || 400,{error:error.message});
      }
    }
    if (req.method === "POST" && req.url === "/light-test-history") {
      const {action,body} = await requestJson(req,512*1024);
      return response(res,200,dailyTestHistory.run(action,body));
    }
    if (req.method === "POST" && req.url === "/show-workspace") {
      const {action,body}=await requestJson(req,5*1024*1024);
      return response(res,200,showWorkspace.run(action,body));
    }
    if (req.method==="POST" && req.url==="/firebase/plan") {
      try {
        const {action,plan,page}=await requestJson(req,5*1024*1024);
        if (action==="read") return response(res,200,await firebaseWorkspace.plan.read());
        if (action==="save") return response(res,200,await firebaseWorkspace.plan.save(plan));
        if (action==="stage") return response(res,200,await firebaseWorkspace.plan.stage());
        if (action==="save-stage") return response(res,200,await firebaseWorkspace.plan.saveStage(plan));
        if (action==="learned") return response(res,200,await firebaseWorkspace.plan.learned(plan ?? {}));
        if (action==="web-login" || action==="web-login-code") {
          if (appLock.status().locked) return response(res,423,{error:"PGB Light ist gesperrt."});
          const link=await firebaseWorkspace.webLogin({page});
          return response(res,200,action==="web-login" ? link : {expires:link.expires,email:link.email,organization:link.organization,image:await require("qrcode").toDataURL(link.url,{width:320,margin:4,errorCorrectionLevel:"M"})});
        }
        if (action==="status") return response(res,200,firebaseWorkspace.cloudStatus());
        return response(res,400,{error:"Unbekannte Aktion des Online-Szenenplans."});
      } catch(error) {
        return response(res,error.status || 400,{error:error.message,...(error.signIn ? {signIn:true} : {})});
      }
    }
    if (req.method==="POST" && req.url==="/firebase/workspace") {
      try {
        const {action,body}=await requestJson(req,2*1024*1024);
        if (["publish","approve","releases","inventory-download"].includes(action) && (openingOutputs || outputs.busy || probing)) {
          return response(res,409,{error:"Während der lokalen Ausgabe oder Anschlussprüfung ist die Cloud-Übertragung pausiert.",paused:true});
        }
        return response(res,200,await firebaseWorkspace.run(action,body));
      } catch(error) {
        return response(res,error.status || 400,{error:error.message,...(error.canRequest?{canRequest:true}:{})});
      }
    }
    if (req.method === "POST" && req.url === "/inventory") {
      try {
        const {action, body, token} = await requestJson(req, 2 * 1024 * 1024);
        // The lock of the desk only checked a password: that session ends, the remembered one stays.
        if (action === "auth-check-done") return response(res, 200, await inventory.run("auth-logout", null, token));
        if (action === "auth-remembered") return response(res, 200, await rememberedInventory());
        const result = await inventory.run(action, body, token, Boolean(openingOutputs || outputs.busy));
        // A revoked phone link also disappears from the HTTPS relay.
        if (action === "inspection-revoke" && typeof body?.token === "string") void firebaseWorkspace.relay.remove(body.token).catch(() => {});
        if (action === "auth-login" && body?.remember === true) keepInventory(result.token);
        if (["auth-logout", "auth-password"].includes(action)) keepInventory(null);
        return response(res, 200, result);
      } catch (error) {
        return response(res, error.status || 400, {error: error.message});
      }
    }
    // GottesdienstRegie (slide colours for the ambient light): read-only link in the local network.
    if (req.method === "POST" && req.url === "/regie-link") {
      const {action, address, index, revision} = await requestJson(req);
      try {
        if (action === "status") return response(res, 200, regieLink.status());
        if (action === "connect") return response(res, 200, await regieLink.connect(address));
        if (action === "disconnect") return response(res, 200, regieLink.disconnect());
        if (action === "state") return response(res, 200, await regieLink.state());
        if (action === "frame") return response(res, 200, await regieLink.frame({index, revision}));
        return response(res, 400, {error: "Unbekannte Aktion."});
      } catch (error) {
        return response(res, error.status || 400, {error: error.message});
      }
    }
    // Room Control: the server that keeps the hall light usable without this computer.
    if (req.method === "POST" && req.url === "/room-control") {
      const {action, address, resolve, fingerprint, code, outputs: wanted, force, on, data} = await requestJson(req, 16 * 1024 * 1024);
      try {
        if (action === "status") return response(res, 200, roomLink.status());
        if (action === "discover") return response(res, 200, await roomLink.discover());
        if (action === "inspect") return response(res, 200, await roomLink.inspect(address, resolve || null));
        if (action === "pair") return response(res, 200, await roomLink.pair({address, resolve: resolve || null, fingerprint, code}));
        if (action === "forget") return response(res, 200, roomLink.forget());
        if (action === "acquire") { showWorkspace.assertPhysical(); const taken = await roomLink.acquire(Array.isArray(wanted) ? wanted.slice(0, 64) : [], force === true); outputs.setPriority(taken.priority,Object.keys(taken.frames ?? {}).map(Number)); return response(res, 200, taken); }
        if (action === "release") { await roomLink.handBack(); outputs.setPriority(null); return response(res, 200, {}); }
        if (action === "offline") return response(res, 200, roomLink.allowOffline());
        if (action === "lock") { await roomLink.lock(on === true); return response(res, 200, {}); }
        if (action === "import") return response(res, 200, await roomLink.send(data));
        if (action === "qr") return response(res, 200, {qr: await QRCode.toDataURL(roomLink.setupUrl(), {margin: 1, width: 480}), url: roomLink.setupUrl()});
        return response(res, 400, {error: "Unbekannte Aktion."});
      } catch (error) {
        return response(res, error.status || 400, {error: error.message});
      }
    }
    if (req.method === "POST" && req.url === "/app-lock") {
      const {action, password, current, mode, onStart, username} = await requestJson(req);
      try {
        if (action === "status") return response(res, 200, appLock.status());
        if (action === "configure") return response(res, 200, appLock.configure({current, password, mode, onStart}));
        if (action === "lock") return response(res, 200, appLock.lock());
        if (action === "unlock") return response(res, 200, appLock.unlock(password));
        if (action === "remove") return response(res, 200, appLock.remove(current));
        if (action === "recover") {
          // A forgotten lock password is reset by an inventory administrator.
          const login = await inventory.run("auth-login", {username, password}, null);
          try {
            const access = await inventory.run("auth-status", null, login.token);
            if (access.role !== "admin") return response(res, 403, {error: "Nur ein Inventar-Administrator kann die Sperre aufheben."});
            return response(res, 200, appLock.reset());
          } finally {
            await inventory.run("auth-logout", null, login.token).catch(() => {});
          }
        }
        return response(res, 400, {error: "Unbekannte Aktion der Sperre."});
      } catch (error) {
        return response(res, error.status || 400, {error: error.message});
      }
    }
    if (req.method === "POST" && req.url === "/inspection-portal") {
      const {action,token,body} = await requestJson(req);
      const {capabilities} = await inventory.run("auth-status",null,token);
      if (!capabilities.includes("inspection-issue")) return response(res,403,{error:"Für Prüf-Links fehlt die Inventarberechtigung."});
      if (action === "start") return response(res,200,await inspectionPortal.start());
      if (action === "stop") return response(res,200,await inspectionPortal.stop());
      if (action === "status") return response(res,200,inspectionPortal.status());
      if (action === "qr") {
        const urls = inspectionPortal.status().urls;
        const link = new URL(body?.url);
        const base = link.origin+link.pathname;
        if (!urls.includes(base) || link.protocol !== "https:" || !/^#[A-Za-z0-9_-]{43}$/.test(link.hash) || body.url.length > 390) {
          return response(res,400,{error:"Ungültige Adresse des Prüfportals."});
        }
        const open = await inventory.inspectionLink({token:link.hash.slice(1)});
        if (base === inspectionPortal.cloudUrl) {
          await firebaseWorkspace.relay.publish({token:link.hash.slice(1),open,expires:Number.isFinite(body?.expires) ? body.expires : undefined});
        }
        const image = await require("qrcode").toDataURL(link.href,{width:320,margin:4,errorCorrectionLevel:"M"});
        return response(res,200,{image});
      }
    }
    if (builtinAi.matches(req)) return await builtinAi.handle(req, res, {response});
    if (visionAi.matches(req)) return await visionAi.handle(req, res, {response});
    if (profileAi.matches(req)) return await profileAi.handle(req, res, {response});
    if (req.method === "POST" && req.url === "/phone-photo") {
      try {
        const {action, body} = await requestJson(req, 20_000);
        return response(res, 200, await phonePhotos.run(action, body));
      } catch (error) {
        return response(res, error.status || 400, {error: error.message, ...(error.signIn ? {signIn: true} : {})});
      }
    }
    if (aiTools.matches(req)) {
      if (openingOutputs || outputs.busy) return response(res, 409, {error: "Lokale Analyse pausiert während der DMX-Ausgabe."});
      return await aiTools.handle(req, res, {response, requestJson});
    }
    if (localAssistant.matches(req)) {
      if (req.method==="POST" && ["/local-assistant/chat","/local-assistant/document"].includes(req.url) &&
           (openingOutputs || outputs.busy)) {
        return response(res,409,{error:"Lokale Analyse pausiert während der DMX-Ausgabe."});
      }
      return await localAssistant.handle(req,res,{response,requestJson});
    }
    if (req.method==="POST" && req.url==="/outputs/incident") {
      const {action,id,token}=await requestJson(req);
      if (action==="status") return response(res,200,await incidentControl.status());
      showWorkspace.assertPhysical();
      if (!["activate","release","resume"].includes(action)) throw Error("Unbekannter Vorgang für den zusätzlichen Notfallmodus.");
      return response(res,200,await incidentControl.run(action,id,activeOutput,token));
    }
    if (req.method === "POST" && ["/outputs/start", "/outputs/frame", "/outputs/stop"].includes(req.url)) {
      if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
      const body = await requestJson(req, 512 * 1024);
      if (req.url!=="/outputs/stop") showWorkspace.assertPhysical();
      if (req.url === "/outputs/start") {
        if (probing || openingOutputs || outputs.busy) throw Error("Es läuft bereits eine DMX-Verbindung.");
        openingOutputs = true;
        try {
          const restrictions=await inventory.outputRestrictions();
          const fixturePatch=Array.isArray(body.fixturePatch) ? body.fixturePatch.slice(0,256) : [];
          const fixtureIds=fixturePatch.flatMap(item=>typeof item?.id==="string" && item.id.length<=48 ? [item.id] : []);
          const context={outputs:body.outputs,fixturePatch,fixtureIds,restrictions};
          const held=roomLink.blocked(Array.isArray(body.outputs) ? body.outputs : []);
          if (held.length) throw Error("Die Raumsteuerung hat gerade das Licht. Übernimm zuerst die Steuerung unter „Room Control“.");
          const recovery=await incidentControl.restore(context);
          const started=await outputs.start(body.outputs,body.frames,{safeFrames:body.safeFrames,context,...recovery});
          activeOutput={...context,id:started.id};
          if (roomLink.leased) {
            roomLink.note(body.frames);
            // Another project without these outputs: nobody would send there, so the room server gets them back.
            if (body.outputs.some(roomLink.mine)) await roomLink.confirm(); else { await roomLink.handBack(); outputs.setPriority(null); }
          }
          const plan=recovery.incidentPlan;
          const mode=recovery.incidentMode;
          return response(res,200,{...started,...(mode?{mode,version:plan.version,
            frames:mode==="incident"?plan.incidentFrames:plan.neutralFrames}:{})});
        } finally {
          openingOutputs = false;
        }
      }
      if (typeof body.id !== "string" || !body.id) throw Error("Die DMX-Verbindung ist unterbrochen.");
      if (req.url === "/outputs/stop") {
        await outputs.stop(body.id, body.safeFrames, {reopening: body.reopening === true});
        activeOutput=null;
        return response(res, 200, {});
      }
      const answer = await outputs.frame(body.id, body.frames) ?? {};
      if (!answer.mode) roomLink.note(body.frames);
      return response(res, 200, answer);
    }
    if (req.method === "GET" && req.url === "/ports") {
      if (!["darwin", "win32"].includes(process.platform)) return response(res, 200, []);
      return response(res, 200, availableSerialPorts(await SerialPort.list()));
    }
    if (req.method === "GET" && req.url === "/usb-devices") {
      usbScan ??= connectedUsbDevices().finally(() => { usbScan = null; });
      try { return response(res, 200, await usbScan); }
      catch { return response(res, 503, {error:"Die USB-Geräteliste des Betriebssystems ist gerade nicht verfügbar."}); }
    }
    if (req.method === "GET" && req.url === "/eurolite-usb") {
      if (probing || openingOutputs || outputs.busy) return response(res, 409, {error:"Beende zuerst die laufende DMX-Ausgabe oder Anschlussprüfung."});
      return response(res, 200, {supported:euroliteUsb.supported, devices:await euroliteUsb.list()});
    }
    if (req.method === "POST" && req.url === "/probe") {
      showWorkspace.assertPhysical();
      const body = await requestJson(req);
      if (!(body?.profile === directProfile ? isEuroliteUsbPath(body.path) && euroliteUsb.supported : isSerialPort(body?.path))) {
        throw Error("Wähle einen erkannten USB-Anschluss deines Interfaces.");
      }
      assertProtectedOutputs([{kind:"usb",path:body.path,profile:body.profile}],await inventory.outputRestrictions());
      await probeInterface(body);
      return response(res,200,{});
    }
    return response(res,404,{error:"Unbekannte Aktion."});
  } catch (error) {
    response(res, error.status || 400, {error: error.message});
  }
}

const server = http.createServer((req, res) => {
  route(req, res).catch(error => {
    if (!res.headersSent) response(res, 500, {error: error.message});
    else res.end();
  });
});

async function startServer({inventoryPath = process.env.LICHTREGIE_INVENTORY_DB || join(homedir(), ".lichtregie", "inventory.sqlite"),
    inventoryEnvironment = process.env, remoteOnly = process.env.PGB_LIGHT_REMOTE_ONLY === "1", secureStore = null,
    aiAutoDownload = false} = {}) {
  await mkdir(dirname(inventoryPath),{recursive:true});
  const {offlineShow}=await import("./public/show-project.mjs");
  const showsPath=inventoryPath+(firebaseEmulator?".shows-emulator.sqlite":".shows.sqlite");
  projectLibrary=createProjectLibrary(inventoryPath+(firebaseEmulator?".projects-emulator.sqlite":".projects.sqlite"));
  changeHistory=createChangeHistory(inventoryPath+(firebaseEmulator?".changes-emulator.sqlite":".changes.sqlite"));
  dailyTestHistory=createDailyTestHistory(inventoryPath+".light-tests.sqlite");
  showWorkspace=createShowWorkspace(showsPath,{offlineShow,remoteOnly:remoteOnly || firebaseEmulator,
    isBusy:()=>probing || openingOutputs || outputs.busy});
  inventory = createInventoryApi(inventoryPath, inventoryEnvironment);
  appLock = createAppLock({file: inventoryPath + ".app-lock.json"});
  hue = createHue({
    store: secureStore ? createSessionStore({file: inventoryPath + ".hue.bin", ...secureStore}) : null,
    allowed() {
      const current = showWorkspace.status();
      return current.mode === "local" && current.authorized && !appLock.status().locked && !shuttingDown;
    }
  });
  touchControl = createTouchControl({readJson:requestJson,canControl(){
    const workplace = showWorkspace.status();
    return outputs.active && outputs.mode === "show" && workplace.mode === "local" && workplace.authorized && !appLock.status().locked && !shuttingDown;
  }});
  roomLink = createRoomLink({file: inventoryPath + ".room-control.json", name:()=>`PGB Light (${hostname()})`});
  regieLink = createRegieLink({file: inventoryPath + ".gottesdienstregie.json"});
  firebaseWorkspace.setInventory(inventory);
  inventorySession = secureStore ? createSessionStore({file:inventoryPath+".inventory-session.bin",
    encrypt:secureStore.encrypt,decrypt:secureStore.decrypt,available:secureStore.available}) : null;
  if (secureStore) firebaseWorkspace.setSessionStore(createSessionStore({file:inventoryPath+(firebaseEmulator?".firebase-emulator-sessions.bin":".firebase-sessions.bin"),
    encrypt:secureStore.encrypt,decrypt:secureStore.decrypt,available:secureStore.available}));
  inspectionPortal = createInspectionPortal({inventory,files:publicFiles,readJson:requestJson,respond:response,
    publicUrl:process.env.PGB_INSPECTION_PUBLIC_URL,cloud:{site:siteUrl,status:()=>firebaseWorkspace.cloudStatus()}});
  const knowledge=getLocalKnowledge(process.env.LICHTREGIE_KNOWLEDGE_FILE || inventoryPath+".knowledge.json");
  builtinAi=createBuiltinAi({isLive:()=>Boolean(openingOutputs || outputs.busy),directory:process.env.PGB_LIGHT_AI_MODELS || aiModelDirectory(dirname(inventoryPath)),
    // In the desktop app use Chromium's network stack: it follows the system proxy settings.
    ...(process.versions.electron ? {fetchImpl:(url,options)=>require("electron").net.fetch(url,options)} : {})});
  // Desktop app: fetch the AI model in the background on its own, nobody has to start it.
  if (aiAutoDownload ? process.env.PGB_LIGHT_AI_AUTO !== "0" : process.env.PGB_LIGHT_AI_AUTO === "1") builtinAi.autoStart();
  profileAi=createProfileAi({builtinAi,isLive:()=>Boolean(openingOutputs || outputs.busy),retrieveKnowledge:scope=>knowledge.retrieve(scope)});
  // Pictures: loaded only on request. The language model makes room in the memory first.
  visionAi=createVisionAi({directory:process.env.PGB_LIGHT_AI_MODELS || aiModelDirectory(dirname(inventoryPath)),isLive:()=>Boolean(openingOutputs || outputs.busy),
    beforeStart:async()=>{if (!builtinAi.status().busy) await builtinAi.unload();},
    ...(process.versions.electron ? {fetchImpl:(url,options)=>require("electron").net.fetch(url,options)} : {})});
  process.once("exit",()=>visionAi.stop());
  aiTools=createAiTools({builtinAi,visionAi});
  phonePhotos=createPhonePhotos({relay:firebaseWorkspace.relay,cloudStatus:()=>firebaseWorkspace.cloudStatus(),
    local:createLocalExchange()});
  localAssistant=createLocalAssistant({knowledge,builtinAi,async authorizeProfile(token){
    const access=await inventory.run("auth-status",null,token);
    if (!access.account || !["admin","editor"].includes(access.role)) {
      throw Object.assign(Error("Für bestätigtes Profilwissen ist ein berechtigtes persönliches Inventarkonto erforderlich."),{status:403});
    }
    return access.account.username;
  }});
  incidentControl=createIncidentControl({
    planPath:process.env.PGB_INCIDENT_PLAN || inventoryPath+".incident-plan.json",
    intentPath:inventoryPath+".incident-state.json",
    logPath:inventoryPath+".incident-events.jsonl",
    output:outputs,
    restrictions:()=>inventory.outputRestrictions(),
    async authorize(token,action) {
      const access=await inventory.run("auth-status",null,token);
      if (!access.account || (action==="release" ? access.role!=="admin" : !["admin","editor"].includes(access.role))) {
        throw Object.assign(Error("Für diesen Vorgang ist ein persönliches, berechtigtes Inventarkonto erforderlich."),{status:403});
      }
      return access.account;
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(portNumber, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  return `http://${host}:${portNumber}`;
}

async function stopServer() {
  shuttingDown = true;
  // Open photo links are withdrawn while the cloud session still exists.
  await Promise.race([phonePhotos?.close(), new Promise(resolve => setTimeout(resolve, 1500).unref())]);
  const closed = new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
  await outputs.shutdown().catch(error => console.error(error.message));
  await Promise.all([closed, roomLink?.close(), inspectionPortal?.stop(), touchControl?.stop(), inventory?.close(),firebaseWorkspace.close(),musicOsc.stop(),lightkeyOsc.stop(),dmxInput.stop()]);
  showWorkspace?.close();
  projectLibrary?.close();
  changeHistory?.close();
  projectLibrary=null;
  dailyTestHistory?.close();
}

function startupError(error) {
  return error.code === "EADDRINUSE"
    ? "Port 4397 ist bereits belegt. Schließe eine andere laufende Instanz von Lichtregie."
    : error.message;
}

module.exports = {startServer, stopServer, startupError, authorizeLocalWorkspace:()=>showWorkspace.local()};

if (require.main === module) {
  startServer().then(url => console.log("Lichtpult öffnen: " + url), error => {
    console.error(startupError(error));
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      const deadline = setTimeout(() => process.exit(1), 2500);
      stopServer().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
      }).finally(() => clearTimeout(deadline));
    });
  }
}
