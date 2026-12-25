"use strict";
// Direct exchange with a phone or tablet in the same network: an HTTPS server on one private
// address with its own certificate, like the iPad control. It only runs while a QR code is open,
// serves two fixed pages and accepts exactly one photo or plan per link. No DMX, no project data
// beyond the plan copy of that link.
const https = require("node:https");
const {createHash, randomBytes, X509Certificate} = require("node:crypto");
const {networkInterfaces} = require("node:os");
const {readFileSync, writeFileSync, chmodSync} = require("node:fs");
const {join} = require("node:path");

const privateAddress = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/;
const pages = new Map([["/foto/", ["handy/foto.html", "text/html"]], ["/planen/", ["handy/planen.html", "text/html"]],
  ...["foto.js", "planen.js", "lang.js"].map(name => [`/assets/${name}`, [`handy/${name}`, "text/javascript"]]),
  ...["foto.css", "plan.css", "site.css"].map(name => [`/assets/${name}`, [`handy/${name}`, "text/css"]]),
  ...["inspection.css", "stage-view.css"].map(name => [`/assets/${name}`, [name, "text/css"]]), ["/assets/gemeinde.png", ["gemeinde.png", "image/png"]]]);
const day = 24 * 60 * 60 * 1000;
const photoLimit = 6 * 1024 * 1024;
const planLimit = 400000;
const fault = (message, status = 400) => Object.assign(Error(message), {status});
const digest = value => createHash("sha256").update(value).digest("hex");

function createLocalExchange({certificateFile = null, now = Date.now, ports = [4399, 0], grace = 20000, generate = (...args) => require("selfsigned").generate(...args),
  addresses = () => Object.values(networkInterfaces()).flat().filter(entry => !entry.internal && entry.family === "IPv4" && privateAddress.test(entry.address)).map(entry => entry.address)} = {}) {
  const links = new Map();
  let running = null;
  let starting = null;
  let timer = null;

  /** One certificate per address for several months, so that a phone has to accept it only once. */
  async function certificateFor(address) {
    let stored = {};
    try { stored = JSON.parse(readFileSync(certificateFile, "utf8")); } catch { /* First use or unreadable: create a new one. */ }
    const known = stored[address];
    try { if (known && new Date(new X509Certificate(known.cert).validTo).getTime() > now() + 7 * day) return known; } catch { /* Damaged entry: replace it. */ }
    const made = await generate([{name: "commonName", value: address}], {keyType: "ec", curve: "P-256", algorithm: "sha256", notAfterDate: new Date(now() + 180 * day),
      extensions: [{name: "subjectAltName", altNames: [{type: 7, ip: address}]}, {name: "keyUsage", digitalSignature: true}, {name: "extKeyUsage", serverAuth: true}]});
    const pair = {private: made.private, cert: made.cert};
    if (certificateFile) {
      try {
        writeFileSync(certificateFile, JSON.stringify({...stored, [address]: pair}), {mode: 0o600});
        chmodSync(certificateFile, 0o600);
      } catch { /* Not stored: the next start creates another certificate. */ }
    }
    return pair;
  }

  function write(res, status, body, type = "application/json") {
    res.writeHead(status, {"Content-Type": type.startsWith("image/") ? type : `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
    res.end(type === "application/json" ? JSON.stringify(body) : body);
  }
  async function readBody(req, limit) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw fault("Die Übertragung ist zu groß.", 413);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function handle(req, res) {
    const origin = running?.origin;
    if (!origin || req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) return write(res, 403, {error: "Ungültige Verbindung."});
    const path = String(req.url).split("?")[0];
    if (req.method === "GET" && pages.has(path)) {
      const [file, type] = pages.get(path);
      return write(res, 200, readFileSync(join(__dirname, "..", "public", file)), type);
    }
    // The token is looked up by its digest, so comparing takes the same time for every guess.
    const link = links.get(digest(/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization ?? "")?.[1] ?? ""));
    if (!link || link.expires < now()) return write(res, 401, {error: "Der QR-Code ist abgelaufen oder wurde schon verwendet. Erzeuge am PC einen neuen."});
    if (req.method === "GET" && path === "/api/open") return write(res, 200, link.open);
    if (req.method !== "POST" || path !== "/api/submit" || req.headers.origin !== origin) return write(res, 404, {error: "Diese Seite wurde nicht gefunden."});
    if (link.busy) return write(res, 409, {error: "Die Übertragung läuft bereits."});
    link.busy = true;
    try {
      await link.receive(await readBody(req, link.limit));
      links.delete(link.key);
      rest();
      return write(res, 200, {received: true});
    } finally { link.busy = false; }
  }

  async function listen(address) {
    if (running?.address === address) return running;
    if (running) {
      if ([...links.values()].some(link => link.expires > now())) throw fault("Es ist noch ein Link für eine andere Netzwerkadresse offen. Schließe ihn zuerst.", 409);
      await stop();
    }
    const certificate = await certificateFor(address);
    const server = https.createServer({key: certificate.private, cert: certificate.cert, headersTimeout: 5000, requestTimeout: 90000}, (req, res) => {
      handle(req, res).catch(error => { if (!res.headersSent) write(res, error.status ?? 400, {error: error.status ? error.message : error.message || "Die Anfrage konnte nicht verarbeitet werden."}); else res.end(); });
    });
    server.on("tlsClientError", () => {});
    let problem;
    for (const port of ports) {
      try {
        await new Promise((resolve, reject) => {
          const failed = error => reject(error);
          server.once("error", failed);
          server.listen(port, address, () => { server.off("error", failed); resolve(); });
        });
        problem = null;
        break;
      } catch (error) { problem = error; }
    }
    if (problem) throw fault("Die Verbindung im WLAN konnte nicht geöffnet werden. Prüfe die Firewall und die Netzwerkverbindung des PCs.", 503);
    server.on("error", () => {});
    running = {address, server, origin: `https://${address}:${server.address().port}`, fingerprint: new X509Certificate(certificate.cert).fingerprint256};
    clearInterval(timer);
    timer = setInterval(tidy, 30000);
    timer.unref?.();
    return running;
  }

  function tidy() {
    for (const [key, link] of links) if (link.expires < now()) links.delete(key);
    rest();
  }
  /** Closes the network port shortly after the last link was used, cancelled or expired; the page still gets its answer. */
  function rest() {
    if (links.size) { clearTimeout(idle); idle = null; }
    else if (running && !idle) { idle = setTimeout(() => { idle = null; if (!links.size) void stop(); }, grace); idle.unref?.(); }
  }
  let idle = null;

  async function stop() {
    clearInterval(timer);
    clearTimeout(idle);
    const current = running;
    running = null;
    idle = null;
    if (current) await new Promise(resolve => { current.server.close(resolve); current.server.closeAllConnections(); });
  }

  return {
    addresses: () => [...new Set(addresses())],
    /** open: answer for the page; receive(bytes) stores the result or throws a message for the person. */
    async publish({address, page, open, expires, receive, english = false}) {
      if (!addresses().includes(address)) throw fault("Der PC ist nicht mehr mit diesem Netzwerk verbunden. Wähle die Verbindung neu.", 409);
      starting = (starting ?? Promise.resolve()).catch(() => {}).then(() => listen(address));
      const {origin, fingerprint} = await starting;
      const token = randomBytes(32).toString("base64url");
      const key = digest(token);
      links.set(key, {key, open, expires, receive, limit: page === "foto" ? photoLimit : planLimit, busy: false});
      rest();
      return {key, url: `${origin}/${page}/${english ? "?lang=en" : ""}#${token}`, fingerprint};
    },
    remove(key) { links.delete(key); rest(); },
    get active() { return Boolean(running); },
    async close() { links.clear(); await starting?.catch(() => {}); await stop(); }
  };
}

module.exports = {createLocalExchange};
