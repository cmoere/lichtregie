"use strict";

const {Worker, isMainThread, workerData, parentPort} = require("node:worker_threads");
const {createHash, randomUUID, timingSafeEqual} = require("node:crypto");
const {mkdirSync} = require("node:fs");
const {rename, rm, readdir} = require("node:fs/promises");
const {dirname, basename, join} = require("node:path");

if (!isMainThread) {
  try {
    mkdirSync(dirname(workerData), {recursive: true, mode: 0o700});
    const db = require("./inventory-store.cjs").openInventory(workerData);
    let lastBackup = 0;
    let saving;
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

    parentPort.on("message", async ({id, action, body, actor}) => {
      try {
        if (action === "backup") {
          parentPort.postMessage({id, data: await makeBackup()});
          return;
        }
        if (action === "label") {
          const value = db.label(body?.id);
          const image = await require("qrcode").toDataURL(value, {width: 200, margin: 4, errorCorrectionLevel: "M"});
          parentPort.postMessage({id, data:{value,image}});
          return;
        }
        if (action === "lookup") {
          parentPort.postMessage({id, data:{ids:db.lookup(body?.value)}});
          return;
        }
        const data = db.apply(action, body, actor);
        parentPort.postMessage({id, data: action === "snapshot" ? {...data, readOnly: actor === "Inventar lesen"} : data});
        if (action !== "snapshot" && Date.now() - lastBackup >= 1800000 && !saving) makeBackup().catch(() => {});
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

  function checkToken(input) {
    if (!edit && !read) return "lokaler Inhaber";
    const candidate = typeof input === "string" && input.length <= 512 ? hash(input) : null;
    if (candidate && edit && timingSafeEqual(candidate, hash(edit))) return "Inventarbearbeitung";
    if (candidate && read && timingSafeEqual(candidate, hash(read))) return "Inventar lesen";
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

  async function run(action, body, token, outputActive) {
    const actor = checkToken(token);
    if (!actor || actor === "Inventar lesen" && !["snapshot","label","lookup"].includes(action)) {
      throw Object.assign(Error("Der Inventarzugriff ist gesperrt."), {status: 403});
    }
    if (outputActive && ["assign", "connect", "disconnect"].includes(action)) {
      throw Object.assign(Error("Beende zuerst die Lichtausgabe, um die Installation zu ändern."), {status: 409});
    }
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
      service.postMessage({id, action, body, actor});
    });
  }

  async function close() {
    stopped = true;
    if (worker) await worker.terminate();
  }

  return {run, close};
}

module.exports = {createInventoryApi};
