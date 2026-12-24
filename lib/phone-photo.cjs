"use strict";
// Photos from a phone: a QR code opens the HTTPS page …/foto/, the encrypted photo travels through
// the existing Firebase relay and waits here in memory until the open dialog picks it up.
// The same path carries a copy of the stage plan to the browser editor (…/planen/) and back.
const {randomBytes} = require("node:crypto");

const lifetime = 10 * 60 * 1000;
const planLifetime = 90 * 60 * 1000;
const fault = (message, status = 400) => Object.assign(Error(message), {status});

function createPhonePhotos({relay, cloudStatus, qrCode = (url, options) => require("qrcode").toDataURL(url, options), now = Date.now}) {
  const requests = new Map();
  let lastPoll = 0;

  function sweep() {
    for (const [id, entry] of requests) if (entry.expires + 60_000 < now()) requests.delete(id);
  }

  /** Editing the stage plan in a browser: the packed copy goes out encrypted, the edited one comes back. */
  async function startPlan(plan) {
    const {sealText, openText} = await import("../public/photo-envelope.mjs");
    const {planTransferLimit, unpackPlan} = await import("../public/plan-edit.mjs");
    if (typeof plan !== "string") throw fault("Der Plan fehlt.");
    if (plan.length > planTransferLimit) throw fault("Der Plan ist für die Übertragung zu groß.", 413);
    await unpackPlan(plan);
    if (!cloudStatus().editor) throw Object.assign(fault("Zum Bearbeiten im Browser ist die Anmeldung im Synchronisationszentrum nötig.", 401), {signIn: true});
    sweep();
    if (requests.size >= 6) throw fault("Es sind bereits mehrere Links offen. Schließe zuerst einen davon.", 429);
    const token = randomBytes(32).toString("base64url");
    const id = randomBytes(12).toString("base64url");
    const expires = now() + planLifetime;
    const entry = {token, expires, photo: null, plan: true};
    const {url} = await relay.publish({token, expires, page: "planen", open: {v: 1, plan: await sealText(token, plan)},
      receive: async text => {
        const edited = await openText(token, text);
        await unpackPlan(edited);
        if (requests.get(id) !== entry) throw Error("Die Bearbeitung wurde am PC beendet.");
        entry.photo = edited;
        return {id: "plan"};
      }});
    requests.set(id, entry);
    return {id, url, expires, image: await qrCode(url, {width: 320, margin: 4, errorCorrectionLevel: "M"})};
  }

  async function start(kind) {
    const {photoKinds} = await import("../public/photo-envelope.mjs");
    if (!Object.hasOwn(photoKinds, kind)) throw fault("Unbekanntes Bildfeld.");
    if (!cloudStatus().editor) throw Object.assign(fault("Für Fotos vom Handy ist die Anmeldung im Synchronisationszentrum nötig.", 401), {signIn: true});
    sweep();
    if (requests.size >= 6) throw fault("Es sind bereits mehrere Foto-Links offen. Schließe zuerst einen davon.", 429);
    const token = randomBytes(32).toString("base64url");
    const id = randomBytes(12).toString("base64url");
    const expires = now() + lifetime;
    const entry = {token, expires, photo: null};
    const {url} = await relay.publish({token, expires, page: "foto", open: {v: 1, kind},
      receive: async text => {
        const {openPhoto} = await import("../public/photo-envelope.mjs");
        const bytes = await openPhoto(token, text);
        // Closed dialogs no longer take a photo.
        if (requests.get(id) !== entry) throw Error("Die Aufnahme wurde am PC beendet. Starte dort einen neuen QR-Code.");
        entry.photo = Buffer.from(bytes);
        return {id: "foto"};
      }});
    requests.set(id, entry);
    return {id, url, expires, image: await qrCode(url, {width: 320, margin: 4, errorCorrectionLevel: "M"})};
  }

  async function status(id) {
    const entry = requests.get(id);
    if (!entry) return {state: "closed"};
    if (!entry.photo && entry.expires < now()) { await cancel(id); return {state: "expired"}; }
    if (!entry.photo && now() - lastPoll > 1500) {
      lastPoll = now();
      await relay.poll().catch(() => {});
    }
    if (!entry.photo) return {state: "waiting"};
    // Handed over once; afterwards nothing of the photo stays in the server's memory.
    requests.delete(id);
    if (entry.plan) return {state: "done", plan: entry.photo};
    return {state: "done", mime: "image/jpeg", data: entry.photo.toString("base64")};
  }

  async function cancel(id) {
    const entry = requests.get(id);
    requests.delete(id);
    if (entry) await relay.remove(entry.token).catch(() => {});
    return {state: "closed"};
  }

  async function run(action, body) {
    if (action === "start") return start(body?.kind);
    if (action === "start-plan") return startPlan(body?.plan);
    if (action === "status") return status(body?.id);
    if (action === "cancel") return cancel(body?.id);
    throw fault("Unbekannte Foto-Aktion.");
  }
  return {run, async close() { await Promise.allSettled([...requests.keys()].map(cancel)); }};
}

module.exports = {createPhonePhotos};
