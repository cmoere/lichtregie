// Puts everything together: storage, light, DMX output, API, WebSocket and web pages.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import http from "node:http";
import https from "node:https";
import {cpus, freemem, hostname, loadavg, totalmem} from "node:os";
import {join} from "node:path";
import QRCode from "qrcode";
import {WebSocketServer} from "ws";
import {createAuth, createLimiter} from "./auth.mjs";
import {createBackup} from "./backup.mjs";
import {createCatalogue} from "./catalogue.mjs";
import {createDiscovery} from "./discovery.mjs";
import {ApiError, fail} from "./errors.mjs";
import {createMonitor} from "./monitor.mjs";
import {createOpenApi} from "./openapi.mjs";
import {createOutputs} from "./outputs.mjs";
import {createRoom} from "./room.mjs";
import {createRoutes} from "./routes.mjs";
import {createSchedule} from "./schedule.mjs";
import {check, validate} from "./schema.mjs";
import {createStore} from "./store.mjs";
import {appleProfile, createCertificates, isLocalAddress, localAddresses} from "./tls.mjs";

const types = {html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", webmanifest: "application/manifest+json", png: "image/png", svg: "image/svg+xml", ico: "image/x-icon"};
const pages = {"/": "setup.html", "/licht": "licht.html", "/admin": "admin.html", "/api/docs": "docs.html"};
const assets = /^\/assets\/([a-z0-9][a-z0-9.-]{0,60}\.(?:js|mjs|css|png|svg|json|webmanifest))$/;
const baseHeaders = {"X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Cross-Origin-Opener-Policy": "same-origin", "Permissions-Policy": "camera=(), microphone=(), geolocation=()"};
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
// The API documentation (Swagger UI) sets styles from its script.
// The iPad page is one file with its script inside, may use Google fonts and reads the parish calendar; the light itself needs neither.
const lichtCsp = hash => `default-src 'none'; script-src 'sha256-${hash}'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://philippusgemeindebie-default-rtdb.europe-west1.firebasedatabase.app https://pgb-light-default-rtdb.firebaseio.com; worker-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`;
const docsCsp = csp.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");

export async function createApp({dataFolder, webFolder, swaggerFolder = webFolder, catalogueFolder, version, httpsPort = 443, httpPort = 80, bind, allowPublic = false, mdns = true, discovery = {}, monitor: monitorOptions = {}, outputs: outputOptions = {}, now = Date.now, exit = () => {}, say = () => {}}) {
  const store = createStore(join(dataFolder, "room-control.sqlite"), {now});
  let cid = store.setting("cid");
  if (!cid) cid = store.save("cid", Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("hex"));
  let room;
  const outputErrors = new Map();
  const outputs = createOutputs({cid: Buffer.from(cid, "hex"), networkInterface: store.setting("settings")?.output?.networkInterface ?? "", ...outputOptions, onError(universe, error) {
    const key = `${universe?.id ?? ""}:${error.code ?? error.message}`;
    if (now() - (outputErrors.get(key) ?? 0) < 60000) return;
    outputErrors.set(key, now());
    store.log({level: "error", area: "network", message: `DMX-Ausgabe${universe ? ` „${universe.name}“` : ""}: ${error.message}`, actor: "System"});
  }});
  room = createRoom({store, outputs, now});
  const auth = createAuth({store, now}), clients = new Set(), catalogue = createCatalogue(catalogueFolder), started = now();
  const app = {store, room, auth, version, catalogue};
  const settings = () => room.settings();
  const names = () => [`${settings().network.name}.local`, ...settings().network.extraNames];
  const tlsFolder = join(dataFolder, "tls");
  let certificates = await createCertificates(tlsFolder, {names: names(), title: "PGB Light"});
  const actualPort = {https: httpsPort, http: httpPort};
  const suffix = (port, normal) => port === normal ? "" : `:${port}`;
  app.origin = () => `https://${settings().network.name}.local${suffix(actualPort.https, 443)}`;
  app.setupUrl = () => `http://${settings().network.name}.local${suffix(actualPort.http, 80)}/`;
  app.qr = text => QRCode.toDataURL(text, {margin: 1, width: 480});
  app.monitor = createMonitor({universes: () => store.list("universe"), ownAddresses: localAddresses, log: room.log, changed: () => room.changed("system"), cid: Buffer.from(cid, "hex"), quiet: () => room.control.state() !== "room", ...monitorOptions});
  app.backup = createBackup({store, folder: join(dataFolder, "backups"), tlsFolder, version, room, now, restart: () => setTimeout(() => exit(75), 300)});
  const schedule = createSchedule({store, room, now});
  const routes = createRoutes(app).map(route => ({...route, pattern: new RegExp(`^${route.path.replace(/[.]/g, "\\.").replace(/\{(\w+)\}/g, "(?<$1>[^/]{1,128})")}$`)}));
  // Fixed paths win over paths with a placeholder (/scenes/order before /scenes/{id}).
  routes.sort((a, b) => a.path.includes("{") - b.path.includes("{"));
  app.routes = routes;
  app.openapi = () => createOpenApi({routes, version, origin: app.origin()});

  // ---- Numbers for the overview ----
  let load = {cpu: 0, at: cpus()};
  const measure = () => { const next = cpus(), sum = list => list.reduce((total, {times}) => ({idle: total.idle + times.idle, all: total.all + Object.values(times).reduce((a, b) => a + b, 0)}), {idle: 0, all: 0}), a = sum(load.at), b = sum(next); load = {at: next, cpu: b.all > a.all ? Math.round((1 - (b.idle - a.idle) / (b.all - a.all)) * 100) : load.cpu}; };
  const temperature = () => { try { return Math.round(Number(readFileSync("/sys/class/thermal/thermal_zone0/temp", "utf8")) / 100) / 10; } catch { return null; } };
  app.system = () => {
    const control = room.control.publicState(), gateways = app.monitor.gateways(), others = app.monitor.others();
    const outputsNow = store.list("universe").map(item => { const stats = outputs.stats(Number(item.id)); return {id: Number(item.id), name: item.name, protocol: item.protocol, mode: item.mode, host: item.host, address: item.address, enabled: item.enabled !== false, sending: item.enabled !== false && room.control.sends(Number(item.id)) && !room.state.muted, ...stats, gateway: gateways.find(gateway => gateway.host === item.host) ?? null}; });
    const problems = [];
    if (!outputsNow.length) problems.push({level: "warning", text: "Es ist noch kein DMX-Ausgang eingerichtet."});
    for (const item of outputsNow) { if (item.gateway?.online === false) problems.push({level: "error", text: `DMX-Gateway ${item.host} („${item.name}“) antwortet nicht.`}); if (item.lastError) problems.push({level: "error", text: `„${item.name}“: ${item.lastError}`}); }
    for (const item of others) problems.push({level: "warning", text: `Ein anderes Gerät (${item.from}${item.name ? `, ${item.name}` : ""}) sendet auf Universum ${item.universe}.`});
    for (const item of room.problems) problems.push({level: "warning", text: item.message});
    if (room.state.muted) problems.push({level: "error", text: "Nach dem Verlust des Lichtpults sendet niemand. Wähle eine Szene."});
    if (certificates.validTo - now() < 14 * 86400000) problems.push({level: "warning", text: "Das Zertifikat läuft bald ab."});
    return {version, host: hostname(), started, uptime: Math.round((now() - started) / 1000), time: now(), addresses: localAddresses(), origin: app.origin(), certificate: {fingerprint: certificates.fingerprint, validTo: certificates.validTo, names: certificates.names, addresses: certificates.addresses},
      load: {cpu: load.cpu, average: loadavg()[0], memory: Math.round((1 - freemem() / totalmem()) * 100), process: Math.round(process.memoryUsage().rss / 1048576), temperature: temperature()}, outputs: outputsNow, gateways, others, control, clients: clientList(), catalogue: catalogue.size(), problems};
  };
  const clientList = () => [...clients].map(({actor, address, since}) => ({kind: actor.kind, id: actor.id, name: actor.name, address, since}));
  const asked = new Map();
  app.online = id => [...clients].some(client => client.actor.id === id) || now() - (asked.get(id) ?? 0) < 15000;
  app.disconnect = id => { for (const client of clients) if (client.actor.id === id) client.socket.close(4001, "revoked"); };
  app.pushState = () => { for (const client of clients) push(client); };
  app.settingsChanged = change => { if (change.network || change.general) void renewCertificates(true); };

  // ---- Requests ----
  const general = createLimiter({burst: 80, perSecond: 25, now}), strict = createLimiter({burst: 6, perSecond: 0.1, now}), anonymous = createLimiter({burst: 60, perSecond: 15, now});
  const cookies = header => Object.fromEntries(String(header ?? "").split(";").map(part => part.trim().split("=")).filter(pair => pair.length === 2));
  const addressOf = req => String(req.socket.remoteAddress ?? "").replace(/^::ffff:/i, "");
  function hostAllowed(host) {
    const name = String(host ?? "").toLowerCase().replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
    return names().includes(name) || name === "localhost" || name.endsWith(".local") || name === hostname().toLowerCase() || isLocalAddress(name) || (allowPublic && certificates.names.includes(name));
  }
  function identify(req, prefer) {
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
    if (bearer) return {actor: auth.identify(bearer), token: bearer, cookie: false};
    const jar = cookies(req.headers.cookie), order = prefer === "panel" ? ["pgb_panel", "pgb_session"] : ["pgb_session", "pgb_panel"];
    for (const name of order) { const actor = jar[name] && auth.identify(jar[name]); if (actor) return {actor, token: jar[name], cookie: true}; }
    return {actor: null, token: null, cookie: Boolean(jar.pgb_session || jar.pgb_panel)};
  }
  function originAllowed(req) { const origin = req.headers.origin; if (!origin) return true; try { return new URL(origin).host === req.headers.host; } catch { return false; } }
  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      const parts = []; let size = 0;
      req.on("data", part => { size += part.length; if (size > limit) { reject(new ApiError("too_large")); req.resume(); } else parts.push(part); });
      req.on("error", reject);
      req.on("end", () => { const text = Buffer.concat(parts).toString("utf8"); if (!text) return resolve(undefined); try { resolve(JSON.parse(text)); } catch { reject(new ApiError("invalid_json")); } });
    });
  }
  const seen = new Map();
  function noteUse(actor) {
    if (actor?.kind === "panel") asked.set(actor.id, now());
    if (!["panel", "desk", "key"].includes(actor?.kind) || now() - (seen.get(actor.id) ?? 0) < 60000) return;
    seen.set(actor.id, now());
    const kind = actor.kind === "key" ? "key" : "panel", item = store.get(kind, actor.id);
    if (item) store.put(kind, {...item, [actor.kind === "key" ? "lastUsed" : "lastSeen"]: now()});
  }
  async function api(req, res, url) {
    const path = url.pathname.slice(7) || "/", head = {};
    const send = (status, body) => { res.writeHead(status, {...baseHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...head}); res.end(JSON.stringify(body)); };
    try {
      const matches = routes.filter(route => route.pattern.test(path)), route = matches.find(item => item.method === req.method);
      const foreignOrigin = req.headers.origin && !originAllowed(req);
      // Web pages named in the settings may use the API with their own token; cookies are never sent there.
      const guest = foreignOrigin && settings().network.allowedOrigins.includes(req.headers.origin);
      if (guest) { Object.assign(head, {"Access-Control-Allow-Origin": req.headers.origin, "Access-Control-Allow-Private-Network": "true", Vary: "Origin", "Cross-Origin-Resource-Policy": "cross-origin"}); if (req.method === "OPTIONS") { res.writeHead(204, {...baseHeaders, ...head, "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept", "Access-Control-Max-Age": "600"}); return res.end(); } }
      if (!matches.length) fail("not_found", "Diese Adresse gibt es in der Schnittstelle nicht.");
      if (!route) { head.Allow = matches.map(item => item.method).join(", "); fail("method_not_allowed"); }
      const found = identify(req, req.headers["x-pgb-client"]), {token, cookie} = found, actor = guest && cookie ? null : found.actor, address = addressOf(req);
      const wait = Math.max(route.strict ? strict(address) : 0, actor ? general(`${actor.kind}:${actor.id}`) : anonymous(address));
      if (wait) { head["Retry-After"] = String(wait); fail("too_many_requests"); }
      // Cookies are sent by the browser on its own, so a foreign web page must not be able to use them.
      if (req.method !== "GET" && foreignOrigin && !guest || req.method !== "GET" && cookie && !req.headers.origin && req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") fail("wrong_origin");
      if (route.scope !== "public") {
        if (!actor) fail("not_authenticated");
        if (!actor.scopes.includes(route.scope) || (route.people && actor.kind === "panel")) fail("forbidden");
      }
      let body = {}, query = {};
      if (route.query) {
        query = Object.fromEntries([...url.searchParams].map(([name, value]) => [name, ["integer", "number"].includes(route.query.properties[name]?.type) && value !== "" ? Number(value) : value]));
        validate(route.query, query);
      }
      if (route.body) {
        if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "") && Number(req.headers["content-length"] ?? 0) > 0) fail("unsupported_type");
        body = await readBody(req, route.large ? 16 * 1048576 : 1048576) ?? {};
        if (actor?.kind === "panel" && body.panelId !== undefined && body.panelId !== actor.id) fail("forbidden", "Der Zugang gehört zu einem anderen iPad.");
        validate(route.body, body);
      }
      const params = route.pattern.exec(path).groups ?? {};
      for (const name of Object.keys(params)) { try { params[name] = decodeURIComponent(params[name]); } catch { fail("invalid_request"); } }
      const setCookies = [], reply = {cookie: (name, value, age) => setCookies.push(`${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`)};
      const result = await route.handler({params, query, body, actor, token, reply});
      if (setCookies.length) head["Set-Cookie"] = setCookies;
      noteUse(actor);
      send(route.status, result);
    } catch (error) {
      const known = error instanceof ApiError;
      if (!known) { say(error); store.log({level: "error", area: "system", message: `${req.method} ${path}: ${error.message}`, actor: "System"}); }
      if (res.headersSent) return res.destroy();
      send(known ? error.status : 500, {error: {code: known ? error.code : "internal", message: known ? error.message : new ApiError("internal").message, ...(error.details ? {details: error.details} : {})}});
    }
  }
  const fileCache = new Map();
  function file(res, name, extra = {}) {
    let data = fileCache.get(name);
    if (!data) { try { data = readFileSync(join(name.startsWith("swagger-ui") ? swaggerFolder : webFolder, name)); } catch { return plain(res, 404, "Nicht gefunden"); } fileCache.set(name, data); }
    const type = types[name.split(".").pop()] ?? "application/octet-stream";
    res.writeHead(200, {...baseHeaders, "Content-Type": /^(?:text|application)/.test(type) ? `${type}; charset=utf-8` : type, "Cache-Control": "no-cache", "Content-Security-Policy": name === "docs.html" ? docsCsp : csp, ...extra});
    res.end(data);
  }
  /** The same page as on the parish website; here it knows its server already. */
  let lichtPage = null;
  function licht(res) {
    if (!lichtPage) {
      let html; try { html = readFileSync(join(webFolder, "licht.html"), "utf8"); } catch { return plain(res, 404, "Nicht gefunden"); }
      html = html.replace("<html lang=\"de\"", "<html lang=\"de\" data-server=\"self\"").replace(/(<link rel="apple-touch-icon" href=")[^"]+/, "$1/assets/icon-180.png");
      const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
      lichtPage = {html, csp: lichtCsp(createHash("sha256").update(script).digest("base64"))};
    }
    res.writeHead(200, {...baseHeaders, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "Content-Security-Policy": lichtPage.csp, "Permissions-Policy": "camera=(self), microphone=(), geolocation=()"}); res.end(lichtPage.html);
  }
  const plain = (res, status, text, head = {}) => { res.writeHead(status, {...baseHeaders, "Content-Type": "text/plain; charset=utf-8", ...head}); res.end(text); };
  function common(req, res) {
    if (!allowPublic && !isLocalAddress(addressOf(req))) { plain(res, 403, "Nur im eigenen Netzwerk erreichbar."); return true; }
    if (!hostAllowed(req.headers.host)) { plain(res, 421, "Unbekannter Rechnername."); return true; }
    return false;
  }
  function trust(req, res, path) {
    if (path === "/pgb-light.crt") { res.writeHead(200, {...baseHeaders, "Content-Type": "application/x-x509-ca-cert", "Content-Disposition": "attachment; filename=\"pgb-light.crt\""}); res.end(certificates.ca); return true; }
    if (path === "/pgb-light.mobileconfig") { res.writeHead(200, {...baseHeaders, "Content-Type": "application/x-apple-aspen-config", "Content-Disposition": "attachment; filename=\"pgb-light.mobileconfig\""}); res.end(appleProfile(certificates, {url: `${app.origin()}/licht`, icon: readFileSync(join(webFolder, "icon-180.png")), name: settings().general.name})); return true; }
    if (path === "/setup.json") { res.writeHead(200, {...baseHeaders, "Content-Type": "application/json", "Cache-Control": "no-store"}); res.end(JSON.stringify({name: settings().general.name, origin: app.origin(), fingerprint: certificates.fingerprint, certificate: certificates.commonName, addresses: localAddresses().map(address => `https://${address}${suffix(actualPort.https, 443)}`)})); return true; }
    return false;
  }
  function secure(req, res) {
    if (common(req, res)) return;
    let url; try { url = new URL(req.url, "https://local"); } catch { return plain(res, 400, "Ungültige Adresse"); }
    res.setHeader("Strict-Transport-Security", "max-age=0");
    if (url.pathname.startsWith("/api/v1")) return void api(req, res, url);
    if (!["GET", "HEAD"].includes(req.method)) return plain(res, 405, "Nicht erlaubt");
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : "/", asset = assets.exec(path)?.[1];
    if (path === "/room") { res.writeHead(302, {...baseHeaders, Location: `/licht${url.search}`}); return res.end(); }
    if (path === "/licht") return licht(res);
    if (pages[path]) return file(res, pages[path]);
    if (path === "/licht-sw.js") return file(res, "licht-sw.js", {"Service-Worker-Allowed": "/licht"});
    if (path === "/favicon.ico") return file(res, "icon-180.png");
    if (asset) return file(res, asset);
    if (trust(req, res, path)) return;
    plain(res, 404, "Nicht gefunden");
  }
  /** Without encryption there is only the page that explains the certificate; everything else moves to HTTPS. */
  function open(req, res) {
    if (common(req, res)) return;
    const path = String(req.url).split("?")[0], asset = assets.exec(path)?.[1];
    if (req.method !== "GET" && req.method !== "HEAD") return plain(res, 405, "Nur verschlüsselt (https).");
    if (path === "/") return file(res, "setup.html");
    if (asset && /^(?:setup\.|base\.css|icon-|text\.js)/.test(asset)) return file(res, asset);
    if (trust(req, res, path)) return;
    const host = String(req.headers.host).replace(/:\d+$/, "");
    if (["/licht", "/room", "/admin", "/api/docs"].includes(path)) { res.writeHead(302, {...baseHeaders, Location: `https://${host}${suffix(actualPort.https, 443)}${path}`}); return res.end(); }
    plain(res, 403, "Nur verschlüsselt (https).");
  }

  // ---- Real time ----
  const sockets = new WebSocketServer({noServer: true, maxPayload: 512 * 1024});
  const sendTo = (client, data) => { if (client.socket.readyState === 1 && client.socket.bufferedAmount < 1048576) client.socket.send(JSON.stringify(data)); };
  const push = client => sendTo(client, {type: "state", state: room.view(client.actor)});
  function upgrade(req, socket, head) {
    const refuse = status => { socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
    socket.on("error", () => {});
    let url; try { url = new URL(req.url, "https://local"); } catch { return refuse("400 Bad Request"); }
    if (url.pathname !== "/api/v1/events" || (!allowPublic && !isLocalAddress(addressOf(req))) || !hostAllowed(req.headers.host)) return refuse("404 Not Found");
    const {actor, token} = identify(req, url.searchParams.get("client"));
    if (!actor || !originAllowed(req)) return refuse("401 Unauthorized");
    if (clients.size >= 200) return refuse("503 Service Unavailable");
    sockets.handleUpgrade(req, socket, head, ws => {
      const client = {socket: ws, actor, token, address: addressOf(req), since: now(), alive: true};
      const budget = createLimiter({burst: 60, perSecond: 20, now});
      clients.add(client);
      sendTo(client, {type: "hello", version, actor: {kind: actor.kind, name: actor.name}}); push(client); noteUse(actor); room.changed("clients");
      ws.on("pong", () => { client.alive = true; });
      ws.on("error", () => {});
      ws.on("close", () => { clients.delete(client); room.changed("clients"); });
      ws.on("message", data => {
        client.alive = true;
        if (budget("all")) return;
        let message; try { message = JSON.parse(data.toString("utf8")); } catch { return; }
        if (message?.type === "ping") return sendTo(client, {type: "pong", time: now()});
        if (message?.type !== "beat" || !actor.scopes.includes("foh")) return;
        const route = routes.find(item => item.path === "/control/heartbeat"), body = {lease: message.lease, ...(message.frames ? {frames: message.frames} : {})};
        try { if (check(route.body, body).length) fail("invalid_request"); room.beat(body.lease, body.frames); sendTo(client, {type: "beat"}); }
        catch (error) { sendTo(client, {type: "error", error: {code: error.code ?? "internal", message: error.message, details: error.details}}); }
      });
    });
  }
  let queued = null;
  room.events.on("state", () => { queued ??= setTimeout(() => { queued = null; app.pushState(); }, 40); });
  room.events.on("changed", topics => { for (const client of clients) if (!(client.actor.kind === "panel" && topics.every(topic => ["system", "clients", "users", "log"].includes(topic)))) sendTo(client, {type: "changed", topics}); });
  room.events.on("warning", warning => { for (const client of clients) sendTo(client, {type: "warning", ...warning}); });
  room.events.on("log", entry => { for (const client of clients) if (client.actor.scopes.includes("config")) sendTo(client, {type: "log", entry}); });

  // ---- Start and stop ----
  const secureServer = https.createServer({key: certificates.key, cert: certificates.cert, minVersion: "TLSv1.2", headersTimeout: 15000, requestTimeout: 30000, keepAliveTimeout: 20000}, secure);
  secureServer.on("upgrade", upgrade);
  secureServer.on("tlsClientError", () => {});
  const openServer = http.createServer({headersTimeout: 15000, requestTimeout: 30000}, open);
  const listen = (server, port) => new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, bind, () => { server.off("error", reject); server.on("error", say); resolve(server.address().port); }); });
  let addressKey = localAddresses().join(), advertise = {close() {}};
  function startDiscovery() { advertise.close(); advertise = mdns ? createDiscovery({name: settings().network.name, port: actualPort.https, addresses: localAddresses, title: settings().general.name, version, onError: error => say(error), options: discovery}) : {close() {}}; }
  async function renewCertificates(force = false) {
    const key = localAddresses().join();
    if (!force && key === addressKey && certificates.validTo - now() > 30 * 86400000) return;
    if (key !== addressKey) { addressKey = key; store.log({area: "network", message: `Netzwerkadresse: ${key.replaceAll(",", ", ") || "keine"}`, actor: "System"}); room.changed("system"); }
    try { certificates = await createCertificates(tlsFolder, {names: names(), title: "PGB Light"}); secureServer.setSecureContext({key: certificates.key, cert: certificates.cert, minVersion: "TLSv1.2"}); startDiscovery(); }
    catch (error) { store.log({level: "error", area: "system", message: `Zertifikat: ${error.message}`, actor: "System"}); }
  }
  const timers = [];
  app.start = async () => {
    await outputs.open();
    room.boot();
    // The light runs before the web pages: after a power cut it must not wait for anything else.
    timers.push(setInterval(() => { void room.send(); }, 30), setInterval(() => { room.tick(); schedule.tick(); app.backup.tick(); }, 1000), setInterval(measure, 5000), setInterval(() => void renewCertificates(), 30000),
      setInterval(() => { for (const client of clients) { if (!client.alive) { client.socket.terminate(); continue; } client.alive = false; client.socket.ping(); if (!auth.identify(client.token)) client.socket.close(4001, "revoked"); } }, 15000));
    app.monitor.start();
    actualPort.https = await listen(secureServer, httpsPort);
    if (httpPort !== null) actualPort.http = await listen(openServer, httpPort);
    startDiscovery();
    store.log({area: "system", message: `Server gestartet (Version ${version})`, actor: "System"});
    return {...actualPort};
  };
  app.ports = actualPort;
  app.certificates = () => certificates;
  app.outputs = outputs;
  /** The picture stays on the gateways; the server only says goodbye to the clients. */
  app.stop = async () => {
    for (const timer of timers) clearInterval(timer);
    clearTimeout(queued);
    advertise.close(); app.monitor.close();
    for (const client of clients) client.socket.terminate();
    sockets.close();
    await Promise.all([secureServer, openServer].map(server => new Promise(resolve => { if (!server.listening) return resolve(); server.close(resolve); server.closeAllConnections(); })));
    room.close(); outputs.close(); store.close();
  };
  return app;
}
