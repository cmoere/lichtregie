"use strict";

const https = require("node:https");
const tls = require("node:tls");
const {isIPv4} = require("node:net");

const privateIPv4 = value => typeof value === "string" && isIPv4(value) && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(value);
const fingerprintPattern = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;
const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const fault = (message, status = 400) => Object.assign(Error(message), {status});

function hueFailure() { return fault("Die Hue Bridge hat nicht geantwortet oder die Anfrage abgelehnt.", 502); }

function handshake(host, pin, callback, connect = tls.connect) {
  // A local Hue certificate names the bridge rather than the IP address. Establish
  // trust with the reviewed fingerprint and check it before sending any HTTP bytes.
  const socket = connect({host, port: 443, rejectUnauthorized: false, minVersion: "TLSv1.2"});
  socket.setTimeout(2800, () => socket.destroy(hueFailure()));
  let finished = false;
  function done(error, certificate) {
    if (finished) return;
    finished = true;
    callback(error, socket, certificate);
  }
  socket.once("error", () => done(hueFailure()));
  socket.once("close", () => done(hueFailure()));
  socket.once("secureConnect", () => {
    const cert = socket.getPeerCertificate();
    const now = Date.now();
    if (!fingerprintPattern.test(cert?.fingerprint256 ?? "") ||
        !(Date.parse(cert.valid_from) <= now && now <= Date.parse(cert.valid_to)) ||
        (pin && pin !== cert.fingerprint256)) {
      const error = fault("Das Zertifikat der Hue Bridge stimmt nicht überein oder ist abgelaufen. Prüfe die Bridge und kopple sie erneut.", 409);
      done(error);
      socket.destroy(error);
      return;
    }
    socket.setTimeout(0);
    done(null, cert);
  });
  return socket;
}

async function probeBridge(host) {
  return new Promise((resolve, reject) => {
    handshake(host, null, (error, socket, cert) => {
      socket.destroy();
      if (error) reject(error);
      else resolve({pin: cert.fingerprint256, identity: String(cert.subject?.CN ?? "").slice(0, 100)});
    });
  });
}

function bridgeRequest({host, pin, key}, path, {method = "GET", data} = {}) {
  const agent = new https.Agent();
  agent.createConnection = (_options, done) => {
    handshake(host, pin, (error, socket) => done(error, error ? undefined : socket));
  };
  return new Promise((resolve, reject) => {
    const payload = data === undefined ? undefined : Buffer.from(JSON.stringify(data));
    const headers = {accept: "application/json"};
    if (payload) Object.assign(headers, {"content-type": "application/json", "content-length": payload.length});
    if (key) headers["hue-application-key"] = key;
    const signal = AbortSignal.timeout(4500);
    const req = https.request({host, path, method, headers, agent, signal}, response => {
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.destroy();
        reject(response.statusCode === 401 || response.statusCode === 403 ?
          fault("Die Hue Bridge hat die Freigabe abgelehnt. Kopple sie erneut.", 409) : hueFailure());
        return;
      }
      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) response.destroy(hueFailure());
        else chunks.push(chunk);
      });
      response.on("error", () => reject(hueFailure()));
      response.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
        catch { reject(hueFailure()); }
      });
    });
    req.on("error", error => reject(error.status ? error : hueFailure()));
    req.end(payload);
  }).finally(() => agent.destroy());
}

function colorXY(hex) {
  if (typeof hex !== "string" || !/^#[a-f0-9]{6}$/i.test(hex) || hex.toLowerCase() === "#000000") throw fault("Wähle eine Farbe mit Helligkeit. Zum Ausschalten verwende Aus.");
  const [r, g, b] = [1, 3, 5].map(offset => {
    const srgb = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb > .04045 ? ((srgb + .055) / 1.055) ** 2.4 : srgb / 12.92;
  });
  const x = .4124564 * r + .3575761 * g + .1804375 * b;
  const y = .2126729 * r + .7151522 * g + .072175 * b;
  const sum = x + y + .0193339 * r + .119192 * g + .9503041 * b;
  return {x: x / sum, y: y / sum};
}

function catalog(items) {
  const byId = new Map(items.filter(item => uuid(item?.id)).map(item => [item.id, item]));
  const name = item => String(item?.metadata?.name || item?.id || "").slice(0, 100);
  const lightsByDevice = new Map();
  for (const item of byId.values()) {
    if (item.type !== "light" || !item.owner?.rid) continue;
    const lights = lightsByDevice.get(item.owner.rid) ?? [];
    lights.push(item);
    lightsByDevice.set(item.owner.rid, lights);
  }
  const things = [];
  for (const resource of byId.values()) {
    const {id, type, owner, on, dimming, color} = resource;
    if (type === "scene") {
      const group = byId.get(resource.group?.rid);
      if (group?.type === "room" || group?.type === "zone") things.push({id, type, name: name(resource), group: name(group)});
    } else if (type === "light" && typeof on?.on === "boolean") {
      things.push({id, type, name: name(resource.metadata?.name ? resource : byId.get(owner?.rid) ?? resource), on: on.on,
        dimmable: Boolean(dimming), color: Boolean(color)});
    } else if (type === "grouped_light" && typeof on?.on === "boolean") {
      const group = byId.get(owner?.rid);
      if (group?.type !== "room" && group?.type !== "zone") continue;
      const children = Array.isArray(group.children) ? group.children : [];
      const lights = children.flatMap(child => {
        if (child?.rtype === "light") return [byId.get(child.rid)].filter(Boolean);
        if (child?.rtype === "device") return lightsByDevice.get(child.rid) ?? [];
        return [];
      });
      things.push({id, type, name: name(group), group: group.type, on: on.on,
        dimmable: Boolean(dimming) || lights.some(item => Boolean(item.dimming)),
        color: Boolean(color) || lights.some(item => Boolean(item.color))});
    }
  }
  return things;
}

function createHue({store, probe = probeBridge, request = bridgeRequest, allowed = () => true} = {}) {
  let bridge = store?.get("bridge") ?? null;
  let pairing = null, resources = [], busy = false;

  function status() {
    return {paired: Boolean(bridge), host: bridge?.host ?? "", identity: bridge?.identity ?? "", persistent: Boolean(bridge?.persistent)};
  }

  async function clip(path = "", options) {
    if (!bridge) throw fault("Kopple zuerst eine Hue Bridge.", 409);
    const value = await request(bridge, "/clip/v2/resource" + path, options);
    if (!Array.isArray(value?.data) || !Array.isArray(value.errors) || value.errors.length) throw hueFailure();
    return value.data;
  }

  async function run(data = {}) {
    const {action, host, pin, id, on, brightness, color} = data;
    if (action === "status") return status();
    if (!allowed()) throw fault("Philips Hue ist nur am entsperrten lokalen Lichtpult verfügbar. Registriere den Arbeitsplatz unter Projekte.", 403);
    if (busy) throw fault("Die Hue Bridge verarbeitet noch eine Anfrage.", 409);
    busy = true;
    try {
      if (action === "inspect") {
        if (!privateIPv4(host)) throw fault("Gib die private IPv4-Adresse der Hue Bridge ein.");
        pairing = null;
        const found = await probe(host);
        pairing = {host, ...found, at: Date.now()};
        return {host, pin: found.pin, identity: found.identity};
      }
      if (action === "pair") {
        if (bridge) throw fault("Trenne zuerst die vorhandene Hue Bridge.", 409);
        if (!pairing || pairing.host !== host || pairing.pin !== pin || Date.now() - pairing.at >= 120_000) {
          throw fault("Prüfe den Fingerabdruck der Hue Bridge erneut.", 409);
        }
        const {identity} = pairing;
        const result = await request({host, pin}, "/api", {method: "POST", data: {devicetype: "pgb_light#lichtpult"}});
        if (result?.[0]?.error?.type === 101) throw fault("Drücke die Taste an der Hue Bridge und versuche es erneut.", 409);
        const key = result?.[0]?.success?.username;
        if (typeof key !== "string" || !/^[a-z0-9_-]{16,128}$/i.test(key)) throw hueFailure();
        bridge = {host, pin, identity, key, persistent: false};
        try {
          if (store?.available()) {
            store.set("bridge", {...bridge, persistent: true});
            bridge.persistent = true;
          }
        } catch { /* Leave the connection available until the application exits. */ }
        pairing = null;
        return status();
      }
      if (action === "forget") {
        store?.remove("bridge");
        bridge = null;
        pairing = null;
        resources = [];
        return status();
      }
      if (action === "list") {
        resources = catalog(await clip());
        return {resources};
      }
      if (action === "set") {
        const target = resources.find(item => item.id === id);
        if (!target) throw fault("Lade die Hue-Ziele erneut und wähle eine Leuchte, einen Raum oder eine Szene.");
        let body;
        if (target.type === "scene") body = {recall: {action: "active"}};
        else {
          if (typeof on !== "boolean") throw fault("Wähle Ein oder Aus.");
          body = {on: {on}};
          if (on && brightness !== undefined) {
            if (!target.dimmable || !Number.isFinite(brightness) || brightness < 1 || brightness > 100) throw fault("Für dieses Ziel ist die Helligkeit ungültig.");
            body.dimming = {brightness};
          }
          if (on && color !== undefined) {
            if (!target.color) throw fault("Für dieses Ziel steht keine Farbauswahl zur Verfügung.");
            body.color = {xy: colorXY(color)};
          }
        }
        await clip("/" + target.type + "/" + target.id, {method: "PUT", data: body});
        return {applied: true};
      }
      throw fault("Unbekannte Hue-Aktion.");
    } finally { busy = false; }
  }

  return {run};
}

module.exports = {createHue, handshake, colorXY};
