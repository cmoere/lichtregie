"use strict";
// Photos from a phone and the stage plan edited in a browser. A QR code opens a page; the result
// waits here in memory until the open dialog picks it up. Two ways: directly in the same network
// (local-exchange.cjs, no account and no internet) or over the internet, encrypted through the
// existing Firebase relay with the pages on GitHub Pages.
const {randomBytes} = require("node:crypto");

const lifetime = 10 * 60 * 1000;
const planLifetime = 90 * 60 * 1000;
const fault = (message, status = 400) => Object.assign(Error(message), {status});

/** pageReady(url) → true, false (page missing) or null (unknown, for example offline). */
async function publishedPage(url) {
  try {
    const response = await fetch(url, {method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(6000)});
    return response.status === 404 ? false : response.ok ? true : null;
  } catch { return null; }
}

function createPhonePhotos({relay, cloudStatus, local = null, pageReady = publishedPage, qrCode = (url, options) => require("qrcode").toDataURL(url, options), now = Date.now}) {
  const requests = new Map();
  let lastPoll = 0;

  function sweep() {
    for (const [id, entry] of requests) if (entry.expires + 60_000 < now()) requests.delete(id);
    if (requests.size >= 6) throw fault("Es sind bereits mehrere Links offen. Schließe zuerst einen davon.", 429);
  }

  /** What a page gets and how its answer is read, for the open and the encrypted way. */
  async function task({kind, plan}) {
    const envelope = await import("../public/photo-envelope.mjs");
    if (plan !== undefined) {
      const {planTransferLimit, unpackPlan} = await import("../public/plan-edit.mjs");
      if (typeof plan !== "string") throw fault("Der Plan fehlt.");
      if (plan.length > planTransferLimit) throw fault("Der Plan ist für die Übertragung zu groß.", 413);
      await unpackPlan(plan);
      const read = async text => { await unpackPlan(text); return text; };
      return {page: "planen", life: planLifetime, closed: "Die Bearbeitung wurde am PC beendet.", plan: true, open: id => ({id, plan}), read: async bytes => read(bytes.toString("utf8")),
        seal: async token => ({v: 1, plan: await envelope.sealText(token, plan)}), unseal: async (token, text) => read(await envelope.openText(token, text))};
    }
    if (kind === "webscan") {
      const {scanDimensions}=await import("../public/webscan.mjs");
      return {page:kind,life:30*60*1000,closed:"WebScan wurde beendet.",open:()=>({kind}),
        read:async bytes=>{
          try { return scanDimensions(JSON.parse(bytes.toString("utf8"))); }
          catch { throw fault("Ungültige Raummaße."); }
        }};
    }
    if (!Object.hasOwn(envelope.photoKinds, kind)) throw fault("Unbekanntes Bildfeld.");
    return {page: "foto", life: lifetime, closed: "Die Aufnahme wurde am PC beendet. Starte dort einen neuen QR-Code.", open: () => ({kind}),
      read: async bytes => {
        if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw fault("Die übertragene Datei ist kein Foto.");
        return bytes;
      },
      seal: async () => ({v: 1, kind}), unseal: async (token, text) => Buffer.from(await envelope.openPhoto(token, text))};
  }

  async function start(body) {
    if (body.kind==="webscan" && body.via!=="wlan") throw fault("WebScan benötigt eine WLAN-Verbindung.");
    const work = await task(body);
    const id = randomBytes(12).toString("base64url");
    const expires = now() + work.life;
    const entry = {expires, result: null, scan:work.page==="webscan", plan: work.plan === true};
    const keep = value => {
      // Closed dialogs no longer take a result.
      if (requests.get(id) !== entry) throw fault(work.closed, 410);
      entry.result = value;
      return {id: work.page};
    };
    let link;
    if (body.via === "wlan") {
      if (!local) throw fault("Die Verbindung im WLAN ist hier nicht verfügbar.");
      sweep();
      link = await local.publish({address: body.address, page: work.page, open: work.open(id), expires, english: body.english === true, receive: async bytes => { keep(await work.read(bytes)); }});
      entry.remove = async () => local.remove(link.key);
      entry.seen = () => local.seen(link.key);
    } else {
      if (!cloudStatus().editor) throw Object.assign(fault("Über das Internet ist die Anmeldung im Synchronisationszentrum nötig (Rolle Administrator oder Bearbeitung).", 401), {signIn: true});
      sweep();
      if (await pageReady(`${cloudStatus().site}/${work.page}/`) === false) throw fault("Die Internetseite dafür ist noch nicht veröffentlicht. Nutze die Verbindung im WLAN.", 409);
      const token = randomBytes(32).toString("base64url");
      link = await relay.publish({token, expires, page: work.page, open: await work.seal(token), receive: async text => keep(await work.unseal(token, text))});
      entry.online = true;
      entry.remove = () => relay.remove(token);
    }
    requests.set(id, entry);
    return {id, url: link.url, expires, image: await qrCode(link.url, {width: 320, margin: 4, errorCorrectionLevel: "M"})};
  }

  async function status(id) {
    const entry = requests.get(id);
    if (!entry) return {state: "closed"};
    if (entry.result === null && entry.expires < now()) { await cancel(id); return {state: "expired"}; }
    if (entry.result === null && entry.online && now() - lastPoll > 1500) {
      lastPoll = now();
      await relay.poll().catch(() => {});
    }
    if (entry.result === null) return {state: "waiting", ...(entry.seen?.() ? {opened: true} : {})};
    // Handed over once; afterwards nothing of the result stays in the server's memory.
    requests.delete(id);
    if (entry.scan) return {state:"done",room:entry.result};
    return entry.plan ? {state: "done", plan: entry.result} : {state: "done", mime: "image/jpeg", data: entry.result.toString("base64")};
  }

  async function cancel(id) {
    const entry = requests.get(id);
    requests.delete(id);
    await entry?.remove?.().catch(() => {});
    return {state: "closed"};
  }

  async function run(action, body) {
    if (action === "ways") return {addresses: await local?.addresses() ?? [], online: cloudStatus().editor === true};
    if (action === "start") return start({kind: body?.kind, via: body?.via, address: body?.address, english: body?.english});
    if (action === "start-plan") return start({plan: body?.plan ?? null, via: body?.via, address: body?.address, english: body?.english});
    if (action === "status") return status(body?.id);
    if (action === "cancel") return cancel(body?.id);
    throw fault("Unbekannte Foto-Aktion.");
  }
  return {run, async close() { await Promise.allSettled([...[...requests.keys()].map(cancel), local?.close()]); }};
}

module.exports = {createPhonePhotos};
