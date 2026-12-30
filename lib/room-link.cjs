"use strict";

/* Connection of the lighting desk to a PGB Light Room Control server in the local network.
   The desk only uses the documented API of the server (https://…/api/docs). At the first connection the
   desk remembers the root certificate of the server; afterwards it only talks to exactly this server.
   While the desk has the control ("lease"), it sends signs of life with its present picture, so that the
   server can continue without a jump if this computer fails. */

const https = require("node:https");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const {X509Certificate} = require("node:crypto");
const {WebSocket} = require("ws");
const multicastDns = require("multicast-dns");

const serviceType = "_pgb-room._tcp.local";
const fault = (message, status = 400, code = "") => Object.assign(Error(message), {status, code});
const outputKey = output => `${output.kind ?? output.protocol}:${output.host}:${output.address}`;

/** "licht.local", "192.168.1.20:443", "https://licht.local/admin" → "https://licht.local"; only addresses of the own network. */
function normalizeOrigin(value) {
  let text = String(value ?? "").trim();
  if (!text) throw fault("Trage die Adresse des Raumservers ein, zum Beispiel licht.local.");
  if (!/^[a-z]+:\/\//i.test(text)) text = "https://" + text;
  let url;
  try { url = new URL(text); } catch { throw fault("Die Adresse des Raumservers ist ungültig."); }
  if (url.protocol !== "https:" || url.username || url.password) throw fault("Die Adresse des Raumservers ist ungültig.");
  const host = url.hostname;
  if (!/\.local$/i.test(host) && !(net.isIP(host) === 4 && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host))) throw fault("Der Raumserver muss im eigenen Netzwerk sein (zum Beispiel licht.local).");
  return url.origin;
}

function call(origin, method, pathname, {ca = null, token = "", body, timeout = 6000, resolve: address = null} = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, origin), text = body === undefined ? undefined : JSON.stringify(body);
    // The certificate authority belongs to this one server. Which of its names or addresses is used does not matter.
    const req = https.request(url, {method, agent: false, timeout, ...(ca ? {ca, checkServerIdentity: () => undefined} : {rejectUnauthorized: false}), ...(address ? {lookup: (host, options, done) => options.all ? done(null, [{address, family: 4}]) : done(null, address, 4)} : {}),
      headers: {Accept: "application/json", ...(token ? {Authorization: `Bearer ${token}`} : {}), ...(text === undefined ? {} : {"Content-Type": "application/json", "Content-Length": Buffer.byteLength(text)})}}, res => {
      const parts = [];
      let size = 0;
      res.on("data", part => { size += part.length; if (size > 8 * 1024 * 1024) { res.destroy(); reject(fault("Die Antwort des Raumservers ist zu groß.", 502)); } else parts.push(part); });
      res.on("error", reject);
      res.on("end", () => {
        const answer = Buffer.concat(parts).toString("utf8");
        if (!/json/.test(res.headers["content-type"] ?? "")) return resolve(answer);
        let data; try { data = JSON.parse(answer); } catch { return reject(fault("Der Raumserver hat unverständlich geantwortet.", 502)); }
        if (res.statusCode >= 400) return reject(Object.assign(fault(data?.error?.message ?? "Der Raumserver hat die Anfrage abgelehnt.", res.statusCode, data?.error?.code), {details: data?.error?.details}));
        resolve(data);
      });
    });
    req.on("timeout", () => req.destroy(fault("Der Raumserver antwortet nicht.", 504, "offline")));
    req.on("error", error => reject(error.status ? error : /CERT|SELF_SIGNED|UNABLE_TO/.test(error.code ?? "") ? fault("Das Zertifikat gehört nicht zum verbundenen Raumserver. Wurde er neu eingerichtet, verbinde ihn neu.", 502, "certificate") :
      fault("Der Raumserver ist nicht erreichbar. Hat er Strom, und ist dieser Computer im selben Netzwerk?", 504, "offline")));
    req.end(text);
  });
}

function createRoomLink({file, name = () => "PGB Light", report = error => console.error(error.message), beatMs = 500, now = Date.now, mdns = multicastDns} = {}) {
  let saved = null, socket = null, timer = null, beat = null, state = null, online = false, problem = "", closed = false, wait = 500, since = 0;
  let lease = null, covered = [], outputs = [], frames = null, lost = "", bypass = false, yielded = null;
  try { saved = JSON.parse(fs.readFileSync(file, "utf8")); if (!saved?.origin || !saved.token || !saved.ca) saved = null; } catch { saved = null; }
  function store() {
    if (!saved) return fs.rmSync(file, {force: true});
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file + ".new", JSON.stringify(saved), {mode: 0o600});
    fs.renameSync(file + ".new", file);
  }
  const api = (method, pathname, body, options = {}) => { if (!saved) throw fault("Es ist noch kein Raumserver verbunden.", 409); return call(saved.origin, method, `/api/v1${pathname}`, {ca: saved.ca, token: saved.token, body, resolve: saved.address && !net.isIP(new URL(saved.origin).hostname) ? saved.address : null, ...options}); };

  function connect() {
    clearTimeout(timer);
    if (!saved || closed) return;
    since ||= now();
    const url = saved.origin.replace(/^https/, "wss") + "/api/v1/events", address = saved.address;
    const current = socket = new WebSocket(url, {ca: saved.ca, checkServerIdentity: () => undefined, handshakeTimeout: 4000, headers: {Authorization: `Bearer ${saved.token}`}, ...(address && !net.isIP(new URL(saved.origin).hostname) ? {lookup: (host, options, done) => options.all ? done(null, [{address, family: 4}]) : done(null, address, 4)} : {})});
    let heard = now();
    const watch = setInterval(() => { if (current.readyState === 1 && now() - heard > 6000) current.terminate(); else if (current.readyState === 1 && now() - heard > 2000) current.send("{\"type\":\"ping\"}"); }, 1000);
    watch.unref();
    current.on("open", () => { online = true; problem = ""; wait = 500; bypass = false; void readOutputs(); if (lease) void renew(); });
    current.on("message", data => {
      heard = now();
      let message; try { message = JSON.parse(data.toString("utf8")); } catch { return; }
      if (message.type === "state") state = message.state;
      else if (message.type === "changed" && message.topics.includes("devices")) void readOutputs();
      else if (message.type === "error" && message.error.code === "lease_lost") void ended(message.error.details?.reason);
    });
    current.on("unexpected-response", (req, res) => { problem = res.statusCode === 401 ? "Der Zugang wurde am Raumserver entfernt. Verbinde PGB Light neu." : "Der Raumserver lehnt die Verbindung ab."; res.destroy(); current.terminate(); });
    current.on("error", error => { if (!problem) problem = /CERT|SELF_SIGNED|UNABLE_TO/.test(error.code ?? "") ? "Das Zertifikat gehört nicht zum verbundenen Raumserver. Wurde er neu eingerichtet, verbinde ihn neu." : ""; });
    current.on("close", () => {
      clearInterval(watch);
      if (socket !== current) return;
      if (online) since = now();
      online = false; socket = null;
      if (closed || !saved) return;
      timer = setTimeout(connect, wait); timer.unref(); wait = Math.min(4000, wait * 1.5);
      // The address may have changed (DHCP): the name service knows the new one.
      if (/\.local$/.test(new URL(saved.origin).hostname)) void discover(1200).then(list => { const found = list.find(item => `https://${item.host}` === saved?.origin.replace(/:\d+$/, "")); if (found && saved && found.addresses[0] !== saved.address) { saved.address = found.addresses[0]; store(); } }, () => {});
    });
  }
  async function readOutputs() {
    try { const {universes} = await api("GET", "/devices"); outputs = universes.filter(item => item.enabled !== false); saved.outputs = outputs; store(); } catch (error) { if (error.code !== "offline") problem = error.message; }
  }
  const mine = output => ["sacn", "artnet"].includes(output?.kind) && (outputs.length ? outputs : saved?.outputs ?? []).some(item => item.protocol === output.kind && item.address === output.address && (item.mode === "multicast" || output.multicast === true || item.host === output.host));
  function pulse() {
    if (!lease) return;
    const picture = frames && Object.fromEntries(covered.filter(item => frames.get(item.universe)).map(item => [item.key, Array.from(frames.get(item.universe))]));
    if (socket?.readyState === 1) socket.send(JSON.stringify({type: "beat", lease, ...(picture ? {frames: picture} : {})}));
  }
  function startBeat() { clearInterval(beat); beat = setInterval(pulse, beatMs); beat.unref(); }
  /** After an interruption: is the control still ours? If the server continued in the meantime, the desk that is still sending takes it again. */
  async function renew() {
    try { await api("POST", "/control/heartbeat", {lease}); }
    catch (error) { if (error.code === "lease_lost") await ended(error.details?.reason); }
  }
  /** Somebody else sends now: when the outputs close, they must not go dark. */
  function yieldControl() { yielded = new Set(covered.map(item => item.universe)); lease = null; clearInterval(beat); }
  let ending = false;
  async function ended(reason) {
    if (ending || !lease) return;
    ending = true;
    try {
      if (reason === "lost" || reason === "unknown") {
        const answer = await api("POST", "/control/acquire", {outputs: covered.map(({kind, host, address}) => ({protocol: kind, host, address}))});
        await api("POST", "/control/confirm", {lease: answer.lease});
        lease = answer.lease; return;
      }
      lost = "Die Steuerung wurde am Raumserver zurückgeholt.";
      yieldControl();
    } catch (error) { if (error.code === "owned_by_other") { lost = "Ein anderes Lichtpult hat die Steuerung übernommen."; yieldControl(); } else report(error); }
    finally { ending = false; }
  }
  async function discover(ms = 1800) {
    const found = new Map(), hosts = new Map(), client = mdns({reuseAddr: true});
    const entry = instance => { if (!found.has(instance)) found.set(instance, {name: instance.slice(0, -serviceType.length - 1), host: "", port: 443, addresses: []}); return found.get(instance); };
    client.on("error", () => {}); client.on("warning", () => {});
    client.on("response", packet => {
      for (const record of [...packet.answers, ...packet.additionals]) {
        if (record.type === "PTR" && record.name === serviceType) entry(record.data);
        else if (record.type === "SRV" && record.name.endsWith(serviceType)) Object.assign(entry(record.name), {host: record.data.target, port: record.data.port});
        else if (record.type === "A") hosts.set(record.name.toLowerCase(), [...new Set([...hosts.get(record.name.toLowerCase()) ?? [], record.data])]);
      }
    });
    const ask = () => client.query({questions: [{name: serviceType, type: "PTR"}]}, () => {});
    client.on("ready", ask);
    const again = setInterval(ask, 600);
    await new Promise(resolve => setTimeout(resolve, ms));
    clearInterval(again); client.destroy();
    return [...found.values()].filter(item => item.host).map(item => ({...item, addresses: hosts.get(item.host.toLowerCase()) ?? [], address: `${item.host}${item.port === 443 ? "" : `:${item.port}`}`}));
  }
  async function inspect(value, address = null) {
    const origin = normalizeOrigin(value), info = await call(origin, "GET", "/api/v1/ping", {resolve: address});
    if (info?.service !== "pgb-light-room-control") throw fault("Unter dieser Adresse läuft kein Room-Control-Server.");
    if (info.api !== 1) throw fault("Dieser Raumserver gehört zu einer anderen Version. Aktualisiere PGB Light und den Raumserver.");
    const ca = await call(origin, "GET", "/pgb-light.crt", {resolve: address});
    let certificate; try { certificate = new X509Certificate(ca); } catch { throw fault("Der Raumserver hat kein gültiges Zertifikat."); }
    // The server must really own this certificate; otherwise this second request fails.
    await call(origin, "GET", "/api/v1/ping", {ca, resolve: address});
    return {origin, address, ca, name: info.name, setupUrl: info.setupUrl, version: info.version, setup: info.setup, fingerprint: certificate.fingerprint256};
  }
  const link = {
    discover, normalizeOrigin,
    async inspect(value, address) { const {ca, ...info} = await inspect(value, address); return info; },
    async pair({address, resolve = null, fingerprint, code}) {
      const info = await inspect(address, resolve);
      if (info.fingerprint !== fingerprint) throw fault("Der Fingerabdruck hat sich geändert. Prüfe die Adresse des Raumservers.");
      const answer = await call(info.origin, "POST", "/api/v1/pair", {ca: info.ca, resolve, body: {code: String(code), name: name().slice(0, 60)}});
      if (!answer.token) throw fault("Dieser Code gehört zu einem iPad. Erstelle in der Verwaltung einen Code für PGB Light.");
      link.forget(); closed = false;
      saved = {origin: info.origin, address: resolve, ca: info.ca, token: answer.token, name: info.name, setupUrl: info.setupUrl, fingerprint, id: answer.id, outputs: []};
      store(); connect();
      return link.status();
    },
    forget() { clearInterval(beat); clearTimeout(timer); const old = socket; socket = null; old?.terminate(); saved = null; state = null; lease = null; online = false; outputs = []; problem = lost = ""; since = 0; bypass = false; store(); return link.status(); },
    status() {
      const waiting = Boolean(saved && !online && now() - since < 6000);
      return {configured: Boolean(saved), online, waiting, name: state && saved?.name || saved?.name || "", origin: saved?.origin ?? "", fingerprint: saved?.fingerprint ?? "", problem: problem || (saved && !online && !waiting ? "Der Raumserver ist nicht erreichbar." : ""), lost, bypass,
        owns: Boolean(lease), state, outputs: (outputs.length ? outputs : saved?.outputs ?? []).map(({id, name, protocol, host, address, mode}) => ({id, name, protocol, host, address, mode}))};
    },
    mine,
    setupUrl() { if (!saved) throw fault("Es ist noch kein Raumserver verbunden.", 409); return saved.setupUrl; },
    /** Outputs that must not be opened now, because the room server drives them. */
    blocked: list => saved && !lease && !bypass ? list.filter(mine) : [],
    /** Without an answer of the server the user may decide to send anyway. */
    allowOffline() { if (!saved || online) throw fault("Der Raumserver ist erreichbar. Übernimm die Steuerung."); bypass = true; return link.status(); },
    async acquire(list, force = false) {
      const wanted = list.filter(mine);
      if (wanted.some(route=>route.multicast && (outputs.length ? outputs : saved?.outputs ?? []).some(item=>
        item.protocol===route.kind && item.address===route.address && item.mode!=="multicast"))) {
        throw fault("Stimme zuerst den sACN-Ausgabemodus mit dem Raumserver ab. Dort ist für dasselbe Universum Unicast eingerichtet.",409,"multicast-conflict");
      }
      if (!wanted.length) throw fault("Keiner deiner DMX-Ausgänge gehört zur Raumsteuerung. Vergleiche Protokoll, IP-Adresse und Universum.", 409, "no-output");
      const answer = await api("POST", "/control/acquire", {outputs: wanted.map(({kind, host, address}) => ({protocol: kind, host, address})), force});
      lost = ""; lease = answer.lease; frames = null; yielded = null;
      covered = wanted.map(({universe, kind, host, address}) => ({universe, kind, host, address, key: outputKey({kind, host, address})})).filter(item => answer.frames[item.key]);
      startBeat();
      return {priority: answer.priority, frames: Object.fromEntries(covered.map(item => [item.universe, answer.frames[item.key]]))};
    },
    /** The outputs are open and send the picture of the room: now the server may fall silent. */
    async confirm() { if (lease) await api("POST", "/control/confirm", {lease}); },
    get leased() { return Boolean(lease); },
    note(picture) { if (lease && picture) frames = picture instanceof Map ? picture : new Map(Object.entries(picture).map(([id, levels]) => [Number(id), levels])); },
    /** Gives the control back with the last picture; returns the universes that stay lit. */
    async handBack(picture) {
      if (!lease) { const others = yielded; yielded = null; return others; }
      if (picture) link.note(picture);
      const id = lease, kept = new Set(covered.map(item => item.universe)), last = Object.fromEntries(covered.filter(item => frames?.get(item.universe)).map(item => [item.key, Array.from(frames.get(item.universe))]));
      lease = null; clearInterval(beat);
      try { await api("POST", "/control/release", {lease: id, frames: last}, {timeout: 1300}); } catch (error) { report(error); }
      return kept;
    },
    async lock(on, reason) { return api("POST", on ? "/control/lock" : "/control/unlock", on ? (reason ? {reason} : {}) : undefined); },
    send: data => api("POST", "/import/pgb-light", data, {timeout: 60000}),
    async close() { closed = true; clearTimeout(timer); clearInterval(beat); socket?.terminate(); socket = null; }
  };
  if (saved) connect();
  return link;
}

module.exports = {createRoomLink, normalizeOrigin, outputKey};
