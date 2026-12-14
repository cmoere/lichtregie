"use strict";

const {Worker, isMainThread, workerData, parentPort} = require("node:worker_threads");
const {createHash, randomUUID, timingSafeEqual} = require("node:crypto");
const {mkdirSync} = require("node:fs");
const {rename, rm, readdir} = require("node:fs/promises");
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

  return {
    run: (action, body, token, outputActive) => dispatch({action, body, token, outputActive, legacy: checkToken(token)}),
    inspectionLink: body => dispatch({internal:"inspection-link",body}),
    submitInspection: body => dispatch({internal:"inspection-submit",body}),
    outputRestrictions: () => dispatch({internal: "output-restrictions"}),
    close
  };
}

module.exports = {createInventoryApi};
