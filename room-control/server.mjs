#!/usr/bin/env node
// PGB Light Room Control: runs on a Raspberry Pi or small Linux computer and keeps the room light usable without the lighting desk.
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {Worker} from "node:worker_threads";
import {createApp} from "./lib/app.mjs";
import {createAuth} from "./lib/auth.mjs";
import {createBackup} from "./lib/backup.mjs";
import {createStore} from "./lib/store.mjs";
import {defaultSettings, merge} from "./lib/room.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const configFile = process.env.PGB_ROOM_CONFIG ?? "/etc/pgb-room-control/config.json";
const config = {dataFolder: "/var/lib/pgb-room-control", httpsPort: 443, httpPort: 80, mdns: true, allowPublic: false, ...(existsSync(configFile) ? JSON.parse(readFileSync(configFile, "utf8")) : {})};
if (process.env.PGB_ROOM_DATA) config.dataFolder = process.env.PGB_ROOM_DATA;
const version = JSON.parse(readFileSync(existsSync(join(here, "version.json")) ? join(here, "version.json") : join(here, "..", "package.json"), "utf8")).version;
const setupFile = join(config.dataFolder, "setup-code.txt");
const [command = "run", ...rest] = process.argv.slice(2);

function newSetupCode(auth) {
  const code = auth.setupCode();
  mkdirSync(config.dataFolder, {recursive: true, mode: 0o700});
  writeFileSync(setupFile, `${code}\n`, {mode: 0o600});
  return code;
}
const openStore = () => createStore(join(config.dataFolder, "room-control.sqlite"));
const tools = {
  version() { console.log(version); },
  "setup-code"() {
    const store = openStore(), auth = createAuth({store});
    console.log(auth.needsSetup() ? `Einrichtungscode: ${existsSync(setupFile) ? readFileSync(setupFile, "utf8").trim() : newSetupCode(auth)}` : "Der Server ist schon eingerichtet. Passwort vergessen? → pgb-room-control reset-admin");
    store.close();
  },
  "reset-admin"() {
    const store = openStore(), auth = createAuth({store});
    // The other administrators stay in the list but lose this role, until the new one is set up.
    for (const user of store.list("user")) if (user.role === "admin") store.put("user", {...user, role: "technician"});
    console.log(`Neuer Einrichtungscode: ${newSetupCode(auth)}\nÖffne die Verwaltung und lege damit einen neuen Administrator an.`);
    store.close();
  },
  backup() {
    const store = openStore(), backup = createBackup({store, folder: join(config.dataFolder, "backups"), tlsFolder: join(config.dataFolder, "tls"), version, room: {settings: () => merge(defaultSettings, store.setting("settings") ?? {})}});
    const target = rest[0], text = JSON.stringify(backup.content());
    if (target) { writeFileSync(target, text, {mode: 0o600}); console.log(`Gespeichert: ${target}`); } else console.log(`Gespeichert: ${join(config.dataFolder, "backups", backup.save(`-${Math.floor(Date.now() / 1000)}`))}`);
    store.close();
  },
  restore() {
    if (!rest[0]) throw Error("Aufruf: pgb-room-control restore DATEI [PASSWORT]");
    const store = openStore(), backup = createBackup({store, folder: join(config.dataFolder, "backups"), tlsFolder: join(config.dataFolder, "tls"), version, room: {settings: () => merge(defaultSettings, store.setting("settings") ?? {})}});
    const data = backup.open(JSON.parse(readFileSync(rest[0], "utf8")), process.env.PGB_BACKUP_PASSWORD ?? rest[1]);
    if (store.list("user").length) backup.save(`-vor-Wiederherstellung-${Math.floor(Date.now() / 1000)}`);
    backup.apply(data); rmSync(setupFile, {force: true}); store.close();
    console.log("Sicherung eingespielt.");
  }
};

async function run() {
  // A program that hangs is worse than one that ends: systemd starts it again within seconds.
  const beat = new Int32Array(new SharedArrayBuffer(4));
  const guard = new Worker(`const {workerData}=require("node:worker_threads");let last=-1,quiet=0;setInterval(()=>{const now=Atomics.load(workerData,0);quiet=now===last?quiet+1:0;last=now;if(quiet>=5){console.error("Der Server reagiert nicht mehr und wird neu gestartet.");process.kill(process.pid,"SIGKILL");}},3000);`, {eval: true, workerData: beat});
  guard.unref();
  setInterval(() => Atomics.add(beat, 0, 1), 1000).unref();
  const app = await createApp({dataFolder: config.dataFolder, webFolder: join(here, "web"), swaggerFolder: existsSync(join(here, "web", "swagger-ui.css")) ? join(here, "web") : join(here, "..", "node_modules", "swagger-ui-dist"), catalogueFolder: join(here, "catalogue"), version, httpsPort: config.httpsPort, httpPort: config.httpPort, bind: config.bind, allowPublic: config.allowPublic === true, mdns: config.mdns !== false,
    exit: code => void leave(code), say: error => console.error(new Date().toISOString(), error?.stack ?? error)});
  let leaving = false;
  async function leave(code) {
    if (leaving) return;
    leaving = true;
    setTimeout(() => process.exit(code), 4000).unref();
    try { await app.stop(); } catch (error) { console.error(error); }
    process.exit(code);
  }
  for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => void leave(0));
  for (const name of ["uncaughtException", "unhandledRejection"]) process.on(name, error => {
    console.error(name, error);
    try { app.store.log({level: "error", area: "system", message: `Neustart nach Fehler: ${error?.message ?? error}`, actor: "System"}); } catch { /* the store itself failed */ }
    void leave(1);
  });
  if (app.auth.needsSetup()) { if (!existsSync(setupFile)) newSetupCode(app.auth); console.log(`Einrichtungscode: ${readFileSync(setupFile, "utf8").trim()}`); } else rmSync(setupFile, {force: true});
  app.setupDone = () => rmSync(setupFile, {force: true});
  const ports = await app.start();
  console.log(`PGB Light Room Control ${version} läuft: ${app.origin()}/admin (HTTPS ${ports.https}, HTTP ${ports.http})`);
}

if (command === "run") run().catch(error => { console.error(error); process.exit(1); });
else if (Object.hasOwn(tools, command)) { try { tools[command](); } catch (error) { console.error(error.message); process.exit(1); } }
else { console.error(`Unbekannter Befehl. Möglich: run, ${Object.keys(tools).join(", ")}`); process.exit(2); }
