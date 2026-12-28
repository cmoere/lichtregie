"use strict";

const {Worker, isMainThread, workerData, parentPort} = require("node:worker_threads");
const {createHash, randomUUID, timingSafeEqual} = require("node:crypto");
const {mkdirSync} = require("node:fs");
const {copyFile, mkdtemp, readFile, rename, rm, readdir, writeFile} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {dirname, basename, join} = require("node:path");
const {canPerform} = require("./inventory-auth.cjs");
const {topologyFrozen} = require("./inventory-safety.cjs");

if (!isMainThread) {
  try {
    mkdirSync(dirname(workerData), {recursive: true, mode: 0o700});
    const db = require("./inventory-store.cjs").openInventory(workerData);
    let lastBackup = 0;
    let saving;
    let failedLogins = 0;
    let loginWindow = 0;
    async function makeBackup() {
      if (saving) return saving;
      const directory = join(dirname(workerData), basename(workerData) + "-backups");
      const name = new Date().toISOString().replaceAll(":", "-") + "-" + randomUUID().slice(0,8) + ".sqlite";
      const file = join(directory, name);
      saving = (async () => {
        mkdirSync(directory, {recursive: true, mode: 0o700});
        const partial = file + ".partial";
        try {
          await db.backup(partial);
          await rename(partial,file);
        } finally {
          await rm(partial,{force:true});
        }
        lastBackup = Date.now();
        const files = (await readdir(directory)).filter(item=>/^\d{4}-.*\.sqlite$/.test(item)).sort();
        await Promise.all(files.slice(0, -8).map(item=>rm(join(directory,item),{force:true})));
        return {file};
      })();
      try { return await saving; } finally { saving = undefined; }
    }

    parentPort.on("message", async ({id, action, body, legacy, token, outputActive, internal}) => {
      try {
        const send = data => parentPort.postMessage({id, data});
        if (internal === "output-restrictions") return send(db.outputRestrictions());
        if (internal === "cloud-export") { await db.backup(body.target); return send({file: body.target}); }
        if (internal === "renew-session") return send(db.auth.renew(body?.token));
        if (internal === "cloud-backup") return send(await makeBackup());
        if (internal === "inspection-link") return send(db.inspectionLink(body));
        if (internal === "inspection-submit") {
          send(db.submitInspection(body));
          if (Date.now() - lastBackup >= 1800000 && !saving) makeBackup().catch(() => {});
          return;
        }
        const hasAccounts = db.auth.hasAccounts();
        const actor = db.auth.authenticate(token) || (legacy?.implicit && hasAccounts ? null : legacy);
        const canBootstrap = !hasAccounts && Boolean(actor && (actor.role === "admin" || actor.legacy && actor.role === "editor"));
        const deny = () => { throw Object.assign(Error("Der Inventarzugriff ist gesperrt."), {status:403}); };
        if (action === "auth-status") return send({...db.auth.status(actor), canBootstrap});
        if (action === "auth-login") {
          if (Date.now() >= loginWindow) {
            loginWindow = Date.now() + 60000;
            failedLogins = 0;
          }
          if (failedLogins >= 6) throw Object.assign(Error("Zu viele Anmeldeversuche. Versuche es in einer Minute erneut."), {status:429});
          try {
            const result = db.auth.login(body);
            failedLogins = 0;
            return send(result);
          } catch (error) {
            if (error.status === 401) failedLogins += 1;
            throw error;
          }
        }
        if (action === "auth-bootstrap") {
          if (!canBootstrap) deny();
          return send(db.applyAccount(action, body, actor));
        }
        if (!canPerform(actor, action, body)) deny();
        if (action === "auth-logout") return send(db.auth.logout(token));
        if (action === "auth-users") return send(db.auth.listUsers());
        if (Object.hasOwn(db.auth.managementActions, action)) return send(db.applyAccount(action, body, actor));
        if (outputActive && topologyFrozen(action, body)) {
          throw Object.assign(Error("Beende zuerst die Lichtausgabe, um die Installation zu ändern."), {status:409});
        }
        if (action === "backup") {
          parentPort.postMessage({id, data: await makeBackup()});
          return;
        }
        if (action === "label") {
          const value = db.label(body?.id);
          const qrcode = require("qrcode");
          const image = await qrcode.toDataURL(value, {width: 200, margin: 4, errorCorrectionLevel: "M"});
          const {modules} = qrcode.create(value,{errorCorrectionLevel:"M"});
          parentPort.postMessage({id, data:{value,image,size:modules.size,modules:Array.from(modules.data)}});
          return;
        }
        if (action === "lookup") {
          parentPort.postMessage({id, data:{ids:db.lookup(body?.value)}});
          return;
        }
        const data = db.apply(action, body, actor);
        send(action === "snapshot" ? {...data, access: db.auth.status(actor), readOnly: actor.role === "viewer"} : data);
        if (!["snapshot","protocol-list","protocol-get","inspection-issue","inspection-revoke"].includes(action) && Date.now() - lastBackup >= 1800000 && !saving) makeBackup().catch(() => {});
      }
      catch (error) {
        const status = error.status || 500;
        parentPort.postMessage({id, status, message: status === 500 ? "Die Inventardatenbank konnte den Vorgang nicht speichern." : error.message});
      }
    });
  } catch {
    parentPort.postMessage({fatal: "Die lokale Inventardatenbank konnte nicht geöffnet werden."});
  }
}

function createInventoryApi(path, env = process.env) {
  let worker;
  let next = 0;
  let stopped = false;
  const waiting = new Map();
  const hash = value => createHash("sha256").update(value).digest();
  const edit = env.LICHTREGIE_INVENTORY_EDITOR_TOKEN;
  const read = env.LICHTREGIE_INVENTORY_READER_TOKEN;
  const admin = env.LICHTREGIE_INVENTORY_ADMIN_TOKEN;

  function checkToken(input) {
    if (!edit && !read && !admin) return {role:"admin",username:"lokaler Inhaber",implicit:true};
    const candidate = typeof input === "string" && input.length <= 512 ? hash(input) : null;
    if (candidate && admin && timingSafeEqual(candidate, hash(admin))) return {role:"admin",username:"Administrationsschlüssel",legacy:true};
    if (candidate && edit && timingSafeEqual(candidate, hash(edit))) return {role:"editor",username:"Inventarbearbeitung",legacy:true};
    if (candidate && read && timingSafeEqual(candidate, hash(read))) return {role:"viewer",username:"Inventar lesen",legacy:true};
    return null;
  }

  function rejectAll(message) {
    for (const {reject, timer} of waiting.values()) {
      clearTimeout(timer);
      reject(Object.assign(Error(message), {status: 503}));
    }
    waiting.clear();
  }

  function openWorker() {
    if (worker) return worker;
    const instance = new Worker(__filename, {workerData: path});
    worker = instance;
    instance.on("message", ({id, data, status, message, fatal}) => {
      if (fatal) {
        rejectAll(fatal);
        instance.terminate().catch(() => {});
        return;
      }
      const request = waiting.get(id);
      if (!request) return;
      waiting.delete(id);
      clearTimeout(request.timer);
      if (status) request.reject(Object.assign(Error(message), {status}));
      else request.resolve(data);
    });
    instance.on("error", () => { if (worker === instance) rejectAll("Die Inventardatenbank ist nicht erreichbar."); });
    instance.on("exit", () => {
      if (worker === instance) {
        worker = undefined;
        rejectAll("Die Inventardatenbank ist nicht erreichbar.");
      }
    });
    return instance;
  }

  async function dispatch(message) {
    if (stopped) throw Object.assign(Error("Die Inventardatenbank wird beendet."), {status: 503});
    const service = openWorker();
    if (waiting.size >= 24) throw Object.assign(Error("Das lokale Inventar verarbeitet zu viele Aufträge."), {status: 429});
    return new Promise((resolve, reject) => {
      const id = ++next;
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(Object.assign(Error("Zeitüberschreitung beim Inventar. Lade den Bestand vor einem erneuten Versuch neu."), {status: 503}));
      }, 10000);
      waiting.set(id, {resolve, reject, timer});
      service.postMessage({id, ...message});
    });
  }

  async function close() {
    stopped = true;
    if (worker) await worker.terminate();
  }

  async function requireAdmin(token) {
    const access = await dispatch({action: "auth-status", body: null, token, legacy: checkToken(token)});
    if (access.role !== "admin") {
      throw Object.assign(Error("Für den Cloud-Abgleich des Inventars ist ein Inventarkonto mit Administratorrolle nötig."), {status: 403});
    }
  }

  /** Copy of the database for the cloud, without local sign-in sessions and phone inspection links. */
  async function exportDatabase(token) {
    await requireAdmin(token);
    const folder = await mkdtemp(join(tmpdir(), "pgb-inventory-export-"));
    const target = join(folder, "inventory.sqlite");
    try {
      await dispatch({internal: "cloud-export", body: {target}});
      const {DatabaseSync} = require("node:sqlite");
      const copy = new DatabaseSync(target);
      let counts;
      try {
        for (const table of ["inventory_sessions", "inspection_links"]) {
          if (copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) copy.exec(`DELETE FROM ${table}`);
        }
        copy.exec("VACUUM");
        const count = table => copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)
          ? copy.prepare(`SELECT count(*) AS n FROM ${table}`).get().n : 0;
        counts = {assets: count("assets"), protocols: count("protocols"), accounts: count("inventory_accounts")};
      } finally { copy.close(); }
      return {data: await readFile(target), counts};
    } finally {
      await rm(folder, {recursive: true, force: true});
    }
  }

  /** Replaces the local database with a verified copy; the current one is backed up first. */
  async function importDatabase(data, token) {
    await requireAdmin(token);
    const folder = await mkdtemp(join(tmpdir(), "pgb-inventory-import-"));
    const candidate = join(folder, "inventory.sqlite");
    try {
      await writeFile(candidate, data, {mode: 0o600});
      const {DatabaseSync} = require("node:sqlite");
      const check = new DatabaseSync(candidate, {readOnly: true});
      try {
        if (check.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw Error("damaged");
        const version = check.prepare("PRAGMA user_version").get().user_version;
        if (version < 1 || version > 3) throw Object.assign(Error("Der Inventarstand stammt aus einer anderen PGB-Light-Version."), {status: 409});
        for (const table of ["assets", "installations", "inventory_accounts"]) {
          if (!check.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) throw Error("incomplete");
        }
      } catch (error) {
        throw Object.assign(Error(error.status ? error.message : "Der Inventarstand aus der Cloud ist keine gültige Inventardatenbank."), {status: 409});
      } finally { check.close(); }
      const backup = await dispatch({internal: "cloud-backup"});
      const instance = worker;
      worker = undefined;
      if (instance) await instance.terminate();
      await Promise.all(["-wal", "-shm", "-journal"].map(suffix => rm(path + suffix, {force: true})));
      await copyFile(candidate, path + ".incoming");
      await rename(path + ".incoming", path);
      return {replaced: true, backup: backup.file};
    } finally {
      await rm(folder, {recursive: true, force: true});
    }
  }

  return {
    run: (action, body, token, outputActive) => dispatch({action, body, token, outputActive, legacy: checkToken(token)}),
    inspectionLink: body => dispatch({internal:"inspection-link",body}),
    submitInspection: body => dispatch({internal:"inspection-submit",body}),
    renewSession: token => dispatch({internal: "renew-session", body: {token}}),
    outputRestrictions: () => dispatch({internal: "output-restrictions"}),
    exportDatabase,
    importDatabase,
    close
  };
}

module.exports = {createInventoryApi};
