"use strict";
// Direct exchange with a phone or tablet in the same network: a small web server on one private
// address. It only runs while a QR code is open, serves fixed local pages and accepts exactly one
// photo or plan per link. No DMX, no project data beyond the plan copy of that link.
// Plain HTTP on purpose: a certificate nobody has signed makes phones show warnings and drop the
// connection. The content itself is encrypted with the secret of the QR code (AES-256-GCM). That
// secret stays in the address fragment and never travels through the network.
const http = require("node:http");
const {createHash, createCipheriv, createDecipheriv, hkdfSync, randomBytes} = require("node:crypto");
const {createSocket} = require("node:dgram");
const {networkInterfaces} = require("node:os");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");

const privateAddress = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/;
const pages = new Map([["/webscan/", ["handy/webscan.html", "text/html"]], ["/foto/", ["handy/foto.html", "text/html"]], ["/planen/", ["handy/planen.html", "text/html"]],
  ...["webscan.js", "foto.js", "planen.js", "lang.js"].map(name => [`/assets/${name}`, [`handy/${name}`, "text/javascript"]]),
  ...["webscan.css", "foto.css", "plan.css", "site.css"].map(name => [`/assets/${name}`, [`handy/${name}`, "text/css"]]),
  ...["inspection.css", "stage-view.css"].map(name => [`/assets/${name}`, [name, "text/css"]]), ["/assets/gemeinde.png", ["gemeinde.png", "image/png"]]]);
const day = 24 * 60 * 60 * 1000;
const photoLimit = 6 * 1024 * 1024;
const planLimit = 400000;
const fault = (message, status = 400) => Object.assign(Error(message), {status});
const digest = value => createHash("sha256").update(value).digest("hex");
const keyOf = token => Buffer.from(hkdfSync("sha256", token, "pgb-light-wlan-v1", "transfer", 32));

/** Same format as site/src/local-transport.mjs: 12 bytes nonce, ciphertext, 16 bytes tag; the direction is authenticated too. */
function seal(key, direction, bytes) {
  const nonce = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, nonce).setAAD(Buffer.from(direction));
  return Buffer.concat([nonce, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}
function unseal(key, direction, bytes) {
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), {authTagLength: 16}).setAAD(Buffer.from(direction)).setAuthTag(bytes.subarray(-16));
    return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
  } catch { throw fault("Die Übertragung konnte nicht entschlüsselt werden. Scanne den QR-Code noch einmal."); }
}

// Adapters of virtual machines and VPNs also have private addresses, but no phone reaches them.
const virtualAdapter = /virtual|vethernet|vbox|vmware|vmnet|docker|wsl|hyper-v|tailscale|zerotier|wireguard|vpn|^utun|^bridge|^br-|^veth|^awdl|^llw/i;
function privateAddresses(interfaces = networkInterfaces()) {
  return Object.entries(interfaces).flatMap(([name, entries]) => entries.filter(entry => !entry.internal && entry.family === "IPv4" && privateAddress.test(entry.address))
    .map(entry => ({address: entry.address, virtual: virtualAdapter.test(name)}))).sort((a, b) => a.virtual - b.virtual).map(entry => entry.address);
}
/** Address of the adapter that leads to the router. Nothing is sent: connecting a UDP socket only asks the routing table. */
function routedAddress() {
  return new Promise(resolve => {
    const socket = createSocket("udp4"), done = value => { try { socket.close(); } catch { /* Already closed. */ } resolve(value); };
    socket.once("error", () => done(null));
    socket.connect(53, "192.0.2.1", () => { try { done(socket.address().address); } catch { done(null); } });
  });
}

function createLocalExchange({now = Date.now, ports = [4399, 0], grace = 20000, addresses = privateAddresses, preferred = routedAddress} = {}) {
  const links = new Map();
  let running = null;
  let starting = null;
  let timer = null;

  function write(res, status, body, type = "application/json") {
    res.writeHead(status, {"Content-Type": type.startsWith("image/") ? type : `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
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
    const link = links.get(digest(/^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization ?? "")?.[1] ?? ""));
    if (!link || link.expires < now()) return write(res, 401, {error: "Der QR-Code ist abgelaufen oder wurde schon verwendet. Erzeuge am PC einen neuen."});
    if (req.method === "GET" && path === "/api/open") {
      link.seen = true;
      return write(res, 200, seal(link.secret, "open", Buffer.from(JSON.stringify(link.open))), "application/octet-stream");
    }
    if (req.method !== "POST" || path !== "/api/submit" || req.headers.origin !== origin) return write(res, 404, {error: "Diese Seite wurde nicht gefunden."});
    if (link.busy) return write(res, 409, {error: "Die Übertragung läuft bereits."});
    link.busy = true;
    try {
      await link.receive(unseal(link.secret, "submit", await readBody(req, link.limit + 28)));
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
    const server = http.createServer({headersTimeout: 80000, keepAliveTimeout: 75000, requestTimeout: 300000}, (req, res) => {
      handle(req, res).catch(error => { if (!res.headersSent) write(res, error.status ?? 400, {error: error.status ? error.message : error.message || "Die Anfrage konnte nicht verarbeitet werden."}); else res.end(); });
    });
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
    running = {address, server, origin: `http://${address}:${server.address().port}`};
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
    /** The address a phone most likely reaches comes first. */
    async addresses() {
      const all = [...new Set(addresses())], first = all.length > 1 ? await preferred() : null;
      return all.includes(first) ? [first, ...all.filter(item => item !== first)] : all;
    },
    /** open: answer for the page; receive(bytes) stores the result or throws a message for the person. */
    async publish({address, page, open, expires, receive, english = false}) {
      if (!addresses().includes(address)) throw fault("Der PC ist nicht mehr mit diesem Netzwerk verbunden. Wähle die Verbindung neu.", 409);
      starting = (starting ?? Promise.resolve()).catch(() => {}).then(() => listen(address));
      const {origin} = await starting;
      const token = randomBytes(32).toString("base64url");
      // The page identifies itself with the SHA-256 of the secret, never with the secret itself.
      const key = digest(digest(token));
      links.set(key, {key, secret: keyOf(token), seen: false, open, expires, receive, limit: page === "webscan" ? 1024 : page === "foto" ? photoLimit : planLimit, busy: false});
      rest();
      return {key, url: `${origin}/${page}/${english ? "?lang=en" : ""}#${token}`};
    },
    /** Has a phone opened the page of this link? */
    seen: key => links.get(key)?.seen === true,
    remove(key) { links.delete(key); rest(); },
    get active() { return Boolean(running); },
    async close() { links.clear(); await starting?.catch(() => {}); await stop(); }
  };
}

module.exports = {createLocalExchange, privateAddresses};
