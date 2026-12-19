"use strict";

/* Connection to GottesdienstRegie (Windows) in the local network.
   PGB Light reads the read-only "Lichtoperator" view of GottesdienstRegie over HTTPS
   (https://regie.local:43171, announced by GottesdienstRegie via Bonjour/mDNS): the live
   state (current/next element, on air) and the current and upcoming slide images.
   GottesdienstRegie uses its own self-signed certificate; PGB Light remembers its
   fingerprint at the first connection and afterwards only talks to exactly that
   certificate (the same fingerprint is shown in GottesdienstRegie). Nothing is sent to
   GottesdienstRegie except these read requests. */

const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");

const defaultPort = 43171;
const defaultHost = "regie.local";

function fault(message, status = 400) {
  return Object.assign(Error(message), {status});
}

/** "regie.local", "https://regie.local:43171/lichtoperator" … → "https://regie.local:43171" */
function normalizeOrigin(value) {
  let text = String(value ?? "").trim() || defaultHost;
  if (!/^[a-z]+:\/\//i.test(text)) text = "https://" + text;
  let url;
  try { url = new URL(text); } catch { throw fault("Die Adresse von GottesdienstRegie ist ungültig."); }
  if (url.protocol !== "https:") throw fault("GottesdienstRegie wird nur über HTTPS verbunden.");
  if (url.username || url.password) throw fault("Die Adresse darf keine Anmeldedaten enthalten.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // Only the local network: Bonjour names (.local) or private addresses.
  const local = /\.local$/i.test(host) || (net.isIP(host) === 4 && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host));
  if (!local) throw fault("GottesdienstRegie muss im selben lokalen Netzwerk sein (z. B. https://regie.local).");
  return `https://${url.hostname}:${url.port || defaultPort}`;
}

function request(origin, pathname, {pin = null, timeout = 4000, maxBytes = 4 * 1024 * 1024} = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, origin);
    const req = https.request(url, {method: "GET", rejectUnauthorized: false, timeout, headers: {accept: "application/json, image/jpeg"},
      // A new connection per request: the certificate is checked every time.
      agent: false}, res => {
      const fingerprint = res.socket.getPeerCertificate?.()?.fingerprint256 ?? "";
      if (!fingerprint || (pin && fingerprint !== pin)) {
        res.destroy();
        return reject(fault("Das Zertifikat von GottesdienstRegie stimmt nicht mit dem gespeicherten überein. Verbinde neu, wenn GottesdienstRegie neu eingerichtet wurde.", 495));
      }
      const chunks = [];
      let size = 0;
      res.on("data", chunk => {
        size += chunk.length;
        if (size > maxBytes) { res.destroy(); reject(fault("Antwort von GottesdienstRegie ist zu groß.", 502)); return; }
        chunks.push(chunk);
      });
      res.on("end", () => resolve({status: res.statusCode, type: String(res.headers["content-type"] ?? ""), body: Buffer.concat(chunks), fingerprint}));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(fault("GottesdienstRegie antwortet nicht. Läuft das Programm und ist der Computer im selben WLAN?", 504)));
    req.on("error", error => reject(error.status ? error : fault(error.code === "ENOTFOUND"
      ? "GottesdienstRegie wurde im Netzwerk nicht gefunden (regie.local). Läuft GottesdienstRegie und ist der Remote-Service bereit?"
      : `Keine Verbindung zu GottesdienstRegie (${error.code || error.message}).`, 504)));
    req.end();
  });
}

function createRegieLink({file, fetcher = request}) {
  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(file, "utf8")); } catch { saved = null; }
  if (!saved?.origin || !saved?.fingerprint) saved = null;
  let lastOk = 0;
  let lastError = "";

  function save(value) {
    saved = value;
    if (!value) { fs.rmSync(file, {force: true}); return; }
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, JSON.stringify(value), {mode: 0o600});
  }

  function readState(result) {
    if (result.status === 403) throw fault("In GottesdienstRegie ist noch kein Lichtoperator eingerichtet: Einstellungen → Anzeige & Web-Steuerung → „+ Lichtoperator“.", 409);
    if (result.status !== 200 || !result.type.includes("json")) throw fault("GottesdienstRegie hat unerwartet geantwortet.", 502);
    const data = JSON.parse(result.body.toString("utf8"));
    const text = (value, max = 300) => typeof value === "string" ? value.slice(0, max) : "";
    const item = value => value && typeof value === "object" ? {id: text(value.id, 200), title: text(value.title), lightingColorsAllowed: value.lightingColorsAllowed !== false} : null;
    const slide = value => value && typeof value === "object" ? {id: text(value.id, 200), title: text(value.title)} : null;
    const timing = data.serviceTiming;
    const timestamp = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
    return {
      onAir: data.onAir === true,
      title: text(data.title),
      lightingColorsAllowed: data.lightingColorsAllowed !== false,
      currentItem: item(data.currentItem),
      nextItem: item(data.nextItem),
      current: slide(data.current),
      upcoming: Array.isArray(data.upcoming) ? data.upcoming.slice(0, 4).map(packet => ({slide: slide(packet?.slide),
        itemTitle: text(packet?.itemTitle), lightingColorsAllowed: packet?.lightingColorsAllowed !== false})) : [],
      revision: Number.isInteger(data.nextPreviewRevision) ? data.nextPreviewRevision : null,
      ...(timestamp(timing?.plannedAtMs) ? {serviceTiming:{plannedAtMs:timing.plannedAtMs,
        ...(timestamp(timing.startedAtMs) ? {startedAtMs:timing.startedAtMs} : {})}} : {}),
      ...(timestamp(data.serverNowMs) ? {serverNowMs:data.serverNowMs} : {}),
      // Older GottesdienstRegie versions do not name the elements yet.
      itemsSupported: "currentItem" in data
    };
  }

  return {
    status() {
      return {connected: Boolean(saved), origin: saved?.origin ?? null, fingerprint: saved?.fingerprint ?? null,
        lastOk: lastOk || null, lastError: lastError || null};
    },
    async connect(address) {
      const origin = normalizeOrigin(address);
      const result = await fetcher(origin, "/api/state?token=lighting");
      readState(result);
      save({origin, fingerprint: result.fingerprint, connectedAt: new Date().toISOString()});
      lastOk = Date.now();
      lastError = "";
      return this.status();
    },
    disconnect() { save(null); lastOk = 0; lastError = ""; return this.status(); },
    async state() {
      if (!saved) throw fault("GottesdienstRegie ist nicht verbunden.", 409);
      try {
        const value = readState(await fetcher(saved.origin, "/api/state?token=lighting", {pin: saved.fingerprint}));
        lastOk = Date.now();
        lastError = "";
        return value;
      } catch (error) {
        lastError = error.message;
        throw error;
      }
    },
    /** Slide image (JPEG, as data URL) of the current slide or one of the next four. */
    async frame({index = -1, revision = null} = {}) {
      if (!saved) throw fault("GottesdienstRegie ist nicht verbunden.", 409);
      const next = Number.isInteger(index) && index >= 0 && index <= 3;
      const pathname = next ? `/api/next-frame?token=lighting&index=${index}${Number.isInteger(revision) ? `&revision=${revision}` : ""}` : "/api/frame?token=lighting";
      const result = await fetcher(saved.origin, pathname, {pin: saved.fingerprint});
      if (result.status === 409) return {frame: null, reason: "changed"};
      if (result.status !== 200 || !result.type.includes("image/jpeg")) return {frame: null, reason: "unavailable"};
      return {frame: "data:image/jpeg;base64," + result.body.toString("base64")};
    }
  };
}

module.exports = {createRegieLink, normalizeOrigin, defaultPort};
