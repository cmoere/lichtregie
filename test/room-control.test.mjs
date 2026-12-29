import assert from "node:assert/strict";
import dgram from "node:dgram";
import https from "node:https";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {after, test} from "node:test";
import {fileURLToPath} from "node:url";
import {WebSocket} from "ws";
import {createApp} from "../room-control/lib/app.mjs";
import {createControl} from "../room-control/lib/control.mjs";
import {createFader} from "../room-control/lib/engine.mjs";
import {localTime} from "../room-control/lib/schedule.mjs";
import input from "../lib/dmx-input.cjs";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (work, limit = 4000) => { const end = Date.now() + limit; for (;;) { const value = await work(); if (value) return value; if (Date.now() > end) throw Error("Zeit abgelaufen"); await wait(20); } };
const cleanup = [];
after(async () => { for (const work of cleanup.reverse()) await work(); });

/** A stand-in for the DMX gateway: receives the real network packets. */
async function gateway() {
  const socket = dgram.createSocket("udp4"), sources = new Map(), history = [];
  socket.on("message", packet => {
    const sacn = input.parseDmxPacket("sacn", packet), art = sacn ? null : input.parseDmxPacket("artnet", packet);
    if (sacn) { sources.set(sacn.source, {...sacn, levels: [...sacn.levels], at: Date.now()}); history.push({source: sacn.source, levels: [...sacn.levels].slice(0, 8), at: Date.now()}); }
    else if (art) sources.set("artnet", {...art, levels: [...art.levels], at: Date.now()});
    else if (packet.length > 112 && packet[112] & 0x40) { sources.delete(packet.toString("hex", 22, 38)); history.push({source: packet.toString("hex", 22, 38), ended: true, at: Date.now()}); }
  });
  await new Promise(resolve => socket.bind(0, "127.0.0.1", resolve));
  cleanup.push(() => new Promise(resolve => socket.close(resolve)));
  return {port: socket.address().port, sources, history, level: slot => [...sources.values()].at(-1)?.levels[slot - 1], clear: () => { sources.clear(); history.length = 0; }};
}
async function server(options = {}) {
  const folder = options.folder ?? mkdtempSync(join(tmpdir(), "pgb-room-")), device = options.device ?? await gateway(), exits = [];
  const app = await createApp({dataFolder: folder, webFolder: fileURLToPath(new URL("../room-control/web", import.meta.url)), catalogueFolder: join(folder, "none"), version: "0.0.0", httpsPort: 0, httpPort: 0, bind: "127.0.0.1", mdns: false,
    outputs: {ports: {sacn: device.port, artnet: device.port}}, monitor: {listen: false, check: async () => options.online?.value ?? true}, exit: code => exits.push(code), ...options.app});
  if (options.prepare) options.prepare(app);
  const ports = await app.start();
  let open = true;
  const stop = async () => { if (open) { open = false; await app.stop(); } };
  cleanup.push(async () => { await stop(); rmSync(folder, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); });
  const request = (method, path, {body, token, cookie, headers = {}, raw} = {}) => new Promise((resolve, reject) => {
    const text = raw ?? (body === undefined ? undefined : JSON.stringify(body));
    const req = https.request({host: "127.0.0.1", port: ports.https, path: path.startsWith("/") && !path.startsWith("/api") && !headers.page ? `/api/v1${path}` : path, method, ...(headers.Host ? {checkServerIdentity: () => undefined} : {}), ca: app.certificates().ca, headers: {...(text === undefined ? {} : {"Content-Type": "application/json", "Content-Length": Buffer.byteLength(text)}), ...(token ? {Authorization: `Bearer ${token}`} : {}), ...(cookie ? {Cookie: cookie} : {}), ...headers}}, res => {
      const parts = []; res.on("data", part => parts.push(part)); res.on("end", () => { const answer = Buffer.concat(parts).toString("utf8"); let json = null; try { json = JSON.parse(answer); } catch { /* a page */ } resolve({status: res.statusCode, body: json, text: answer, headers: res.headers, cookie: (res.headers["set-cookie"] ?? []).map(item => item.split(";")[0]).join("; ")}); });
    });
    req.on("error", reject); req.end(text);
  });
  return {app, folder, device, exits, ports, request, stop, store: app.store};
}
/** Server with an administrator, one gateway, two hall lights, one coloured stage light and two scenes. */
async function ready(options) {
  const own = await server(options), code = own.app.auth.setupCode();
  const {cookie} = await own.request("POST", "/auth/setup", {body: {code, name: "technik", password: "Sommer-Licht-26"}});
  const admin = (method, path, body) => own.request(method, path, {body, cookie});
  const {body: key} = await admin("POST", "/keys", {name: "Test", scopes: ["read", "control", "config", "foh"]});
  assert.equal((await admin("PUT", "/universes/1", {protocol: "sacn", host: "127.0.0.1", address: 1})).status, 200);
  const add = async (path, body) => { const answer = await admin("POST", path, body); assert.equal(answer.status, 201, JSON.stringify(answer.body)); return answer.body; };
  const hall = await add("/fixtures", {name: "Saal 1", universe: 1, start: 1, profile: "dimmer"}), stage = await add("/fixtures", {name: "Bühne", universe: 1, start: 5, profile: "dimmerRgb"});
  const zoneHall = await add("/zones", {name: "Saal", fixtures: [hall.id]}), zoneStage = await add("/zones", {name: "Bühne", fixtures: [stage.id], colorable: true});
  const service = await add("/scenes", {name: "Gottesdienst", fade: 0, levels: {[zoneHall.id]: {level: 60}, [zoneStage.id]: {level: 100, color: "#ff8000"}}});
  const bright = await add("/scenes", {name: "Reinigung", fade: 0, levels: {[zoneHall.id]: {level: 100}}});
  const api = (method, path, body) => own.request(method, path, {body, token: key.token});
  const pair = async (settings = {}) => { const panel = await add("/panels", {name: "Eingang", ...settings}), {body} = await admin("POST", `/panels/${panel.id}/pairing`), answer = await own.request("POST", "/pair", {body: {code: body.code}}); return {id: panel.id, cookie: answer.cookie, request: (method, path, content) => own.request(method, path, {body: content, cookie: answer.cookie})}; };
  return {...own, admin, api, key: key.token, cookie, hall, stage, zoneHall, zoneStage, service, bright, pair};
}
const foh = [{protocol: "sacn", host: "127.0.0.1", address: 1}], fohKey = "sacn:127.0.0.1:1";
const picture = values => Object.assign(Array(512).fill(0), values);

test("Einrichtung: kein Standardpasswort, Code nur einmal, Anmeldung und Abmeldung", async () => {
  const own = await server(), code = own.app.auth.setupCode();
  assert.equal((await own.request("GET", "/ping")).body.setup, true);
  assert.equal((await own.request("GET", "/status")).status, 401);
  assert.equal((await own.request("POST", "/auth/login", {body: {name: "admin", password: "admin"}})).status, 401);
  assert.equal((await own.request("POST", "/auth/setup", {body: {code: "0000-0000", name: "a", password: "Sommer-Licht-26"}})).body.error.code, "wrong_code");
  assert.equal((await own.request("POST", "/auth/setup", {body: {code, name: "a", password: "kurz"}})).status, 400);
  const done = await own.request("POST", "/auth/setup", {body: {code, name: "Technik", password: "Sommer-Licht-26"}});
  assert.equal(done.status, 200);
  assert.match(done.headers["set-cookie"][0], /HttpOnly; Secure; SameSite=Strict/);
  assert.equal(own.app.auth.needsSetup(), false);
  assert.throws(() => own.app.auth.setup({code, name: "b", password: "Sommer-Licht-26"}), {code: "already_set_up"});
  assert.equal((await own.request("GET", "/users", {cookie: done.cookie})).body.users[0].password, undefined);
  await own.request("POST", "/auth/logout", {cookie: done.cookie, body: undefined});
  assert.equal((await own.request("GET", "/users", {cookie: done.cookie})).status, 401);
  assert.doesNotMatch(readFileSync(join(own.folder, "room-control.sqlite")).toString("latin1") + JSON.stringify(own.store.list("user")), /Sommer-Licht-26/);
});

test("Szenen geben echte DMX-Werte über sACN aus, Helligkeit und Bereiche wirken", async () => {
  const own = await ready(), {device} = own;
  const answer = await own.api("POST", `/scenes/${own.service.id}/activate`);
  assert.equal(answer.status, 200); assert.equal(answer.body.state.scene.name, "Gottesdienst");
  await until(() => device.level(1) === 153);
  assert.deepEqual([...device.sources.values()][0].levels.slice(4, 8), [255, 255, 128, 0]);
  assert.equal([...device.sources.values()][0].priority, 100);
  await own.api("PATCH", "/light", {brightness: 50, fade: 0});
  await until(() => device.level(1) === 77);
  await own.api("PATCH", `/zones/${own.zoneHall.id}`, {level: 100, fade: 0});
  await until(() => device.level(1) === 128);
  await own.api("POST", "/blackout", {confirm: true, fade: 0});
  await until(() => device.level(1) === 0 && device.level(5) === 0);
  await own.api("PATCH", "/light", {on: true, fade: 0});
  await until(() => device.level(1) === 153);
});

test("Art-Net-Ausgabe und Schutz gesperrter Ausgänge", async () => {
  const own = await ready();
  assert.equal((await own.admin("PATCH", "/settings", {output: {protected: [{protocol: "artnet", address: 3, name: "Notlicht"}]}})).status, 200);
  assert.equal((await own.admin("PUT", "/universes/2", {protocol: "artnet", host: "127.0.0.1", address: 3})).body.error.code, "protected_output");
  assert.equal((await own.admin("PUT", "/universes/2", {protocol: "sacn", host: "127.0.0.1", address: 1})).body.error.code, "conflict");
  assert.equal((await own.admin("PUT", "/universes/2", {protocol: "sacn", host: "255.255.255.255", address: 2})).status, 400);
  assert.equal((await own.admin("PUT", "/universes/2", {protocol: "artnet", host: "127.0.0.1", address: 4})).status, 200);
  const lamp = (await own.admin("POST", "/fixtures", {name: "Foyer", universe: 2, start: 10, profile: "dimmer"})).body, zone = (await own.admin("POST", "/zones", {name: "Foyer", fixtures: [lamp.id]})).body;
  await own.api("PATCH", `/zones/${zone.id}`, {level: 100, fade: 0});
  await until(() => own.device.sources.get("artnet")?.levels[9] === 255);
  assert.equal(own.device.sources.get("artnet").universe, 4);
  const emergency = {schemaVersion: 1, id: "not", revision: 1, manufacturer: "Test", model: "Notlicht", type: "emergency-light", modes: [{id: "m", name: "1", footprint: 1, channels: [{id: "a", number: 1, name: "Dimmer", function: "dimmer", min: 0, max: 255, ranges: []}]}]};
  const saved = await own.admin("POST", "/profiles", {profile: emergency});
  if (saved.status === 201) assert.equal((await own.admin("POST", "/fixtures", {name: "Notlicht", universe: 1, start: 100, profileRef: {id: "not", revision: 1, modeId: "m"}})).body.error.code, "unsafe_fixture");
  assert.equal((await own.admin("POST", "/fixtures", {name: "Doppelt", universe: 1, start: 1, profile: "dimmer"})).body.error.code, "conflict");
});

test("iPad: nur Freigegebenes, Höchsthelligkeit, Sperre und Widerruf", async () => {
  const own = await ready(), pad = await own.pair({scenes: [own.service.id], maxBrightness: 50, functions: {scenes: true, brightness: true, zones: true, color: false, off: false, autoOff: false}});
  const view = (await pad.request("GET", "/panel")).body;
  assert.deepEqual(view.scenes.map(scene => scene.name), ["Gottesdienst"]);
  assert.equal(JSON.stringify(view).includes("looks"), false);
  assert.equal(JSON.stringify(view).includes("127.0.0.1"), false);
  for (const path of ["/devices", "/settings", "/system", "/users", "/logs", "/panels"]) assert.equal((await pad.request("GET", path)).status, 403, path);
  assert.equal((await pad.request("POST", "/scenes", {name: "x"})).status, 403);
  assert.equal((await pad.request("POST", "/control/acquire", {outputs: foh})).status, 403);
  assert.equal((await pad.request("POST", `/scenes/${own.bright.id}/activate`)).status, 404);
  assert.equal((await pad.request("POST", `/scenes/${own.service.id}/activate`)).body.state.brightness, 50);
  assert.equal((await pad.request("PATCH", "/light", {brightness: 90})).body.state.brightness, 50);
  assert.equal((await pad.request("PATCH", `/zones/${own.zoneStage.id}`, {color: "#ffffff"})).status, 403);
  assert.equal((await pad.request("POST", "/blackout", {confirm: true})).status, 403);
  await own.api("POST", "/control/lock", {reason: "Aufbau"});
  const locked = await pad.request("PATCH", "/light", {brightness: 20});
  assert.equal(locked.status, 423); assert.equal(locked.body.error.message, "Aufbau");
  await own.api("POST", "/control/unlock");
  await own.admin("PATCH", `/panels/${pad.id}`, {locked: true});
  assert.equal((await pad.request("PATCH", "/light", {brightness: 20})).status, 423);
  await own.admin("POST", `/panels/${pad.id}/revoke`);
  assert.equal((await pad.request("GET", "/panel")).status, 401);
});

test("Kopplungscode gilt einmal, falsche Codes werden gebremst", async () => {
  const own = await ready(), panel = (await own.admin("POST", "/panels", {name: "A"})).body, {code} = (await own.admin("POST", `/panels/${panel.id}/pairing`)).body;
  assert.equal((await own.request("POST", "/pair", {body: {code}})).status, 200);
  assert.equal((await own.request("POST", "/pair", {body: {code}})).body.error.code, "wrong_code");
  const answers = [];
  for (let count = 0; count < 8; count += 1) answers.push(await own.request("POST", "/pair", {body: {code: "00000000"}}));
  assert.equal(answers.at(-1).status, 429);
  assert.ok(Number(answers.at(-1).headers["retry-after"]) >= 1);
});

test("Eingaben werden geprüft, fremde Webseiten und Rechnernamen abgewiesen", async () => {
  const own = await ready();
  const bad = async (method, path, body, status = 400) => { const answer = await own.api(method, path, body); assert.equal(answer.status, status, `${method} ${path} ${JSON.stringify(answer.body)}`); assert.ok(answer.body.error.message); };
  await bad("PATCH", "/light", {brightness: 101}); await bad("PATCH", "/light", {brightness: "50"}); await bad("PATCH", "/light", {helligkeit: 5});
  await bad("POST", "/scenes", {name: ""}); await bad("POST", "/scenes", {name: "x", color: "rot"}); await bad("POST", "/scenes", {name: "x", levels: {fehlt: {level: 5}}});
  await bad("POST", "/schedules", {name: "x", time: "25:00", action: "off"}); await bad("GET", "/logs?limit=9999"); await bad("GET", "/scenes/gibtesnicht", undefined, 404); await bad("PUT", "/ping", undefined, 405);
  assert.equal((await own.request("PATCH", "/light", {token: own.key, raw: "{kaputt"})).body.error.code, "invalid_json");
  assert.equal((await own.request("PATCH", "/light", {token: own.key, raw: "{\"__proto__\":{\"on\":true}}"})).status, 400);
  assert.equal((await own.request("POST", "/control/lock", {cookie: own.cookie, body: {}, headers: {Origin: "https://boese.example"}})).body.error.code, "wrong_origin");
  assert.equal((await own.request("GET", "/ping", {headers: {Host: "boese.example"}})).status, 421);
  assert.equal((await own.request("GET", "/status", {token: "pgbk_falschfalschfalschfalsch"})).status, 401);
  // Without encryption there is no API at all.
  assert.equal((await fetch(`http://127.0.0.1:${own.ports.http}/api/v1/ping`)).status, 403);
});

test("API-Schlüssel haben nur ihre Rechte und laufen ab", async () => {
  const own = await ready(), button = (await own.admin("POST", "/keys", {name: "Taster", scopes: ["control"]})).body, old = (await own.admin("POST", "/keys", {name: "Alt", scopes: ["read"], expires: 1000})).body;
  assert.equal((await own.request("POST", `/scenes/${own.bright.id}/activate`, {token: button.token})).status, 200);
  assert.equal((await own.request("GET", "/scenes", {token: button.token})).status, 403);
  assert.equal((await own.request("GET", "/scenes", {token: old.token})).status, 401);
  assert.equal(JSON.stringify((await own.admin("GET", "/keys")).body).includes(button.token), false);
  await own.admin("DELETE", `/keys/${button.id}`);
  assert.equal((await own.request("POST", `/scenes/${own.bright.id}/activate`, {token: button.token})).status, 401);
});

test("Rollen: Techniker ändert Szenen, aber keine Benutzer; der letzte Administrator bleibt", async () => {
  const own = await ready();
  await own.admin("POST", "/users", {name: "Paul", password: "Orgel-Pfeife-7", role: "technician"});
  const {cookie} = await own.request("POST", "/auth/login", {body: {name: "paul", password: "Orgel-Pfeife-7"}});
  assert.equal((await own.request("POST", "/scenes", {cookie, body: {name: "Neu"}})).status, 201);
  assert.equal((await own.request("GET", "/users", {cookie})).status, 403);
  assert.equal((await own.request("PATCH", "/settings", {cookie, body: {network: {name: "x"}}})).status, 403);
  const [me] = (await own.admin("GET", "/users")).body.users.filter(user => user.role === "admin");
  assert.equal((await own.admin("PATCH", `/users/${me.id}`, {role: "viewer"})).status, 409);
  assert.equal((await own.admin("DELETE", `/users/${me.id}`)).status, 409);
});

test("Übergabe: erst wenn das Lichtpult sendet, verstummt der Server; danach geht es ohne Sprung zurück", async () => {
  const own = await ready(), {device} = own, pad = await own.pair();
  await own.api("POST", `/scenes/${own.service.id}/activate`);
  await until(() => device.level(1) === 153);
  const taken = await own.api("POST", "/control/acquire", {outputs: foh});
  assert.equal(taken.body.frames[fohKey][0], 153);
  // Still the server's turn: no gap while the desk gets ready.
  device.clear(); await until(() => device.level(1) === 153);
  assert.equal((await own.api("POST", "/control/confirm", {lease: taken.body.lease})).body.state.control.owner, "foh");
  await until(() => device.history.some(entry => entry.ended));
  await wait(50); device.clear(); await wait(350);
  assert.equal(device.history.length, 0, "der Server darf jetzt nicht senden");
  const refused = await pad.request("PATCH", "/light", {brightness: 10});
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.message, "Die Beleuchtung wird derzeit durch die Veranstaltungstechnik gesteuert. Die Raumsteuerung ist vorübergehend eingeschränkt.");
  const other = (await own.admin("POST", "/keys", {name: "Zweites Pult", scopes: ["foh"]})).body;
  assert.equal((await own.request("POST", "/control/acquire", {token: other.token, body: {outputs: foh}})).body.error.code, "owned_by_other");
  await own.api("POST", "/control/release", {lease: taken.body.lease, frames: {[fohKey]: picture({0: 200, 4: 90})}});
  await until(() => device.level(1) === 200);
  await wait(300);
  assert.equal(device.history[0].levels[0], 200); assert.equal(device.level(5), 90);
  const state = (await own.api("GET", "/status")).body;
  assert.equal(state.held, true); assert.equal(state.control.owner, "room");
  assert.equal(state.zones[own.zoneHall.id].level, 78); assert.equal(state.zones[own.zoneStage.id].level, 35);
  // Only the zone somebody touches leaves the picture of the desk.
  await own.api("PATCH", `/zones/${own.zoneHall.id}`, {level: 20, fade: 0});
  await until(() => device.level(1) === 51); assert.equal(device.level(5), 90);
  assert.equal((await own.api("PATCH", "/light", {brightness: 50})).status, 409);
  await own.api("POST", `/scenes/${own.bright.id}/activate`);
  await until(() => device.level(1) === 255 && device.level(5) === 0);
});

test("Absturz des Lichtpults: der Server übernimmt mit dem letzten Bild, das Pult kann zurückkommen", async () => {
  const own = await ready(), {device} = own;
  await own.admin("PATCH", "/settings", {control: {heartbeatTimeout: 2}});
  const socket = new WebSocket(`wss://127.0.0.1:${own.ports.https}/api/v1/events`, {ca: own.app.certificates().ca, headers: {Authorization: `Bearer ${own.key}`}}), messages = [];
  socket.on("message", data => messages.push(JSON.parse(data))); await new Promise(resolve => socket.on("open", resolve));
  const {body: {lease}} = await own.api("POST", "/control/acquire", {outputs: foh});
  await own.api("POST", "/control/confirm", {lease});
  for (let count = 0; count < 5; count += 1) { socket.send(JSON.stringify({type: "beat", lease, frames: {[fohKey]: picture({0: 111, 4: 222, 5: 10})}})); await wait(500); }
  assert.equal(own.app.room.control.state(), "foh");
  socket.terminate(); device.clear();
  await until(() => own.app.room.control.state() === "room", 5000);
  await until(() => device.level(1) === 111);
  assert.equal(device.history[0].levels[0], 111); assert.equal(device.level(5), 222);
  assert.ok((await own.api("GET", "/logs?level=error&area=control")).body.entries.some(entry => entry.message.includes("verloren")));
  assert.equal((await own.api("POST", "/control/heartbeat", {lease})).body.error.code, "lease_lost");
  const again = await own.api("POST", "/control/acquire", {outputs: foh});
  assert.equal(again.body.frames[fohKey][0], 111);
  assert.ok(messages.some(message => message.type === "state" && message.state.control.owner === "foh"));
});

test("Ausfallverhalten: Ersatzszene, stumm bleiben und dunkle vorige Szene ohne plötzliches Dunkel", async () => {
  const own = await ready(), {device} = own, {room} = own.app;
  const lose = async () => { const {body: {lease}} = await own.api("POST", "/control/acquire", {outputs: foh}); await own.api("POST", "/control/confirm", {lease}); await own.api("POST", "/control/heartbeat", {lease, frames: {[fohKey]: picture({0: 99})}}); room.control.lease.beat -= 60000; room.control.watch(); };
  await own.admin("PATCH", "/settings", {control: {fallback: "scene", fallbackScene: own.bright.id, fallbackFade: 0}});
  await lose(); await until(() => device.level(1) === 255);
  assert.equal((await own.admin("DELETE", `/scenes/${own.bright.id}`)).body.error.code, "in_use");
  await own.admin("PATCH", "/settings", {control: {fallback: "previous"}});
  await own.api("POST", "/blackout", {confirm: true, fade: 0}); await lose();
  await until(() => device.level(1) === 99); assert.equal(room.state.held, true);
  await own.admin("PATCH", "/settings", {control: {fallback: "silent"}});
  await lose(); await wait(80); device.clear(); await wait(300); assert.equal(device.history.length, 0);
  assert.ok((await own.admin("GET", "/system")).body.problems.some(problem => problem.text.includes("sendet niemand")));
  await own.api("POST", `/scenes/${own.bright.id}/activate`); await until(() => device.level(1) === 255);
});

test("Teilweise Sperre: Bereiche auf freien Ausgängen bleiben bedienbar", async () => {
  const own = await ready(), pad = await own.pair();
  await own.admin("PUT", "/universes/2", {protocol: "sacn", host: "127.0.0.1", address: 2});
  const lamp = (await own.admin("POST", "/fixtures", {name: "Foyer", universe: 2, start: 1, profile: "dimmer"})).body, zone = (await own.admin("POST", "/zones", {name: "Foyer", fixtures: [lamp.id], duringFoh: true})).body;
  const {body: {lease}} = await own.api("POST", "/control/acquire", {outputs: foh}); await own.api("POST", "/control/confirm", {lease});
  assert.equal((await pad.request("PATCH", `/zones/${zone.id}`, {level: 50, fade: 0})).status, 409);
  await own.admin("PATCH", "/settings", {control: {panelsDuringFoh: "partial"}});
  assert.equal((await pad.request("PATCH", `/zones/${zone.id}`, {level: 50, fade: 0})).status, 200);
  assert.equal((await pad.request("PATCH", `/zones/${own.zoneHall.id}`, {level: 50})).status, 409);
  await until(() => [...own.device.sources.values()].at(-1)?.universe === 2 && own.device.level(1) === 128);
});

test("Stromausfall: Zustand kommt nach dem Neustart zurück, auch ohne geordnetes Beenden", async () => {
  const own = await ready(), {device, folder} = own;
  await own.api("POST", `/scenes/${own.service.id}/activate`); await own.api("PATCH", "/light", {brightness: 50, fade: 0});
  await until(() => device.level(1) === 77); await wait(1600);
  // Copy of the data as it lies on the disk while the program is running = pulled plug.
  const copy = mkdtempSync(join(tmpdir(), "pgb-room-")), {cpSync} = await import("node:fs");
  cpSync(folder, copy, {recursive: true}); await own.stop(); device.clear();
  const next = await server({folder: copy, device});
  await until(() => device.level(1) === 77);
  assert.equal(device.history[0].levels[0], 77, "kein Sprung über Null");
  assert.equal(next.app.room.view(null).scene.name, "Gottesdienst");
  await next.stop();
  const off = await server({folder: copy, device, prepare: app => { app.store.save("settings", {start: {mode: "off", fade: 0}}); app.room.rebuild(); }});
  device.clear(); await until(() => device.level(1) === 0); assert.equal(off.app.room.state.on, false);
});

test("Neustart während das Lichtpult steuert: der Server schweigt, bis sich das Pult meldet oder die Zeit um ist", async () => {
  const own = await ready(), {device, folder} = own;
  const {body: {lease}} = await own.api("POST", "/control/acquire", {outputs: foh}); await own.api("POST", "/control/confirm", {lease});
  await own.stop(); device.clear();
  const next = await server({folder, device});
  await wait(400); assert.equal(device.history.filter(entry => entry.levels).length, 0);
  assert.equal((await next.request("POST", "/control/heartbeat", {token: own.key, body: {lease}})).status, 200);
  assert.equal(next.app.room.control.state(), "foh");
});

test("Netzausfall: Gateway weg wird gemeldet, die Ausgabe läuft weiter", async () => {
  const online = {value: true}, own = await ready({online});
  await own.app.monitor.round(); online.value = false; await own.app.monitor.round();
  const system = (await own.admin("GET", "/system")).body;
  assert.ok(system.problems.some(problem => problem.text.includes("antwortet nicht")));
  await own.api("POST", `/scenes/${own.bright.id}/activate`); await until(() => own.device.level(1) === 255);
  online.value = true; await own.app.monitor.round();
  assert.equal((await own.admin("GET", "/system")).body.gateways[0].online, true);
  const packet = (await import("../lib/network-dmx.cjs")).default.sacnDataPacket(1, 1, Buffer.alloc(16, 7), Array(512).fill(1));
  own.app.monitor.heard("sacn", packet, "192.168.1.77");
  assert.ok((await own.admin("GET", "/system")).body.problems.some(problem => problem.text.includes("192.168.1.77")));
});

test("Automatisch aus, Zeitplan und Sommerzeit", async () => {
  let shift = 0;
  const own = await ready({app: {now: () => Date.now() + shift}});
  await own.api("POST", `/scenes/${own.bright.id}/activate`);
  await own.api("PATCH", "/light", {autoOff: 10}); assert.equal(own.app.room.state.on, true);
  shift += 11 * 60000; own.app.room.tick(); assert.equal(own.app.room.state.on, false);
  assert.deepEqual(localTime(Date.parse("2026-07-01T21:30:00Z"), "Europe/Berlin"), {date: "2026-07-01", time: "23:30", day: 3});
  assert.deepEqual(localTime(Date.parse("2026-12-01T22:30:00Z"), "Europe/Berlin"), {date: "2026-12-01", time: "23:30", day: 2});
  const {createSchedule} = await import("../room-control/lib/schedule.mjs");
  let at = Date.parse("2026-07-05T07:59:30Z");
  const plan = createSchedule({store: own.store, room: own.app.room, now: () => at});
  await own.admin("POST", "/schedules", {name: "Sonntag", days: [0], time: "10:00", action: "scene", scene: own.service.id});
  plan.tick(); assert.equal(own.app.room.state.on, false);
  at += 60000; plan.tick(); assert.equal(own.app.room.state.scene, own.service.id);
  assert.equal((await own.admin("DELETE", `/scenes/${own.service.id}`)).body.error.code, "in_use");
});

test("Sicherung: verschlüsselt, falsches Passwort scheitert, Wiederherstellung behält Zugänge", async () => {
  const own = await ready(), pad = await own.pair(), {body: backup} = await own.admin("POST", "/backup", {password: "Sicher-Heit-9"});
  assert.equal(JSON.stringify(backup).includes("Gottesdienst"), false);
  assert.equal((await own.admin("POST", "/restore", {backup, password: "falsch-falsch"})).status, 400);
  await own.admin("DELETE", `/scenes/${own.service.id}`);
  assert.equal((await own.admin("POST", "/restore", {backup, password: "Sicher-Heit-9"})).status, 200);
  await until(() => own.exits.length); assert.equal(own.exits[0], 75);
  const ca = own.app.certificates().fingerprint; await own.stop();
  const next = await server({folder: own.folder, device: own.device});
  assert.deepEqual(next.store.list("scene").map(scene => scene.name), ["Gottesdienst", "Reinigung"]);
  assert.equal((await next.request("GET", "/panel", {cookie: pad.cookie})).status, 200);
  assert.equal(next.app.certificates().fingerprint, ca);
  // The nightly backup may have been written as well, depending on the time of day.
  assert.equal(next.app.backup.list().filter(item => item.file.includes("vor-Wiederherstellung")).length, 1);
});

test("Vertrag der Seiten /licht und /admin-licht der Gemeinde-Website", async () => {
  const own = await ready(), site = "https://pgbielefeld.neocities.org", call = (token, method, path, body, headers = {}) => own.request(method, path, {token, body, headers: {Origin: site, ...headers}});
  const preflight = await call(null, "OPTIONS", "/room/status", undefined, {"Access-Control-Request-Method": "PATCH"});
  assert.equal(preflight.status, 204); assert.equal(preflight.headers["access-control-allow-origin"], site); assert.match(preflight.headers["access-control-allow-headers"], /Authorization/); assert.equal(preflight.headers["access-control-allow-private-network"], "true");
  assert.equal((await own.request("OPTIONS", "/room/status", {headers: {Origin: "https://boese.example"}})).headers["access-control-allow-origin"], undefined);
  // A cookie of the administrator must never work from there.
  assert.equal((await own.request("GET", "/users", {cookie: own.cookie, headers: {Origin: site}})).status, 401);
  const panel = (await own.admin("POST", "/panels", {id: "foyer", name: "iPad Saal", room: "Gemeindesaal", maxBrightness: 90, theme: "auto", enabled: true, brightness: true, zoneControl: true, scenes: []})).body;
  assert.equal(panel.id, "foyer");
  const {token} = (await own.admin("POST", "/panels/foyer/token")).body, pad = (method, path, body) => call(token, method, path, body), status = async () => (await pad("GET", "/room/status?panelId=foyer")).body;
  const shape = r => { assert.ok(["room", "foh"].includes(r.owner)); assert.ok(Number.isFinite(r.brightness)); assert.equal(typeof r.locked, "boolean"); for (const scene of r.scenes) assert.ok(scene.id && scene.name && Array.isArray(scene.zones) && typeof scene.visible === "boolean" && Number.isFinite(scene.brightness) && Number.isFinite(scene.fade) && scene.icon); for (const zone of r.zones) assert.ok(zone.id && zone.name && typeof zone.on === "boolean" && Number.isFinite(zone.brightness) && /^#/.test(zone.color) && typeof zone.room === "string" && Number.isInteger(zone.universe)); assert.ok(Array.isArray(r.panel.scenes) && r.panel.enabled === true && r.panel.theme === "auto"); };
  let now = await status(); shape(now); assert.equal(now.brightness, 0); assert.equal(now.active, null);
  assert.equal((await pad("POST", `/scenes/${own.service.id}/activate`, {brightness: 80, panelId: "foyer"})).status, 200);
  now = await status(); shape(now); assert.equal(now.active, own.service.id); assert.equal(now.activeSceneId, own.service.id); assert.equal(now.brightness, 80);
  assert.equal((await pad("PATCH", "/brightness", {brightness: 40, panelId: "foyer"})).status, 200); assert.equal((await status()).brightness, 40);
  assert.equal((await pad("PATCH", "/brightness", {brightness: 40, panelId: "anderes"})).status, 403);
  assert.equal((await pad("PATCH", `/zones/${own.zoneHall.id}`, {on: false, brightness: 0, panelId: "foyer"})).status, 200);
  assert.equal((await status()).zones.find(zone => zone.id === own.zoneHall.id).on, false);
  assert.equal((await pad("PATCH", `/zones/${own.zoneHall.id}`, {name: "x"})).status, 403);
  const event = {id: "ev1", text: "Lichtszene gewählt: Gottesdienst", textEn: "Lighting scene selected", detail: "iPad", source: "ipad", kind: "ui_click", action: "activate", targetId: own.service.id, panelId: "foyer", time: new Date().toISOString(), icon: "activity"};
  assert.equal((await pad("POST", "/logs/events", {events: [event]})).body.saved, 1); assert.equal((await pad("POST", "/logs/events", {events: [event]})).body.saved, 0);
  assert.equal((await pad("POST", "/blackout", {panelId: "foyer"})).status, 200); assert.equal((await status()).brightness, 0);

  const key = (await own.admin("POST", "/keys", {name: "admin-licht", scopes: ["read", "control", "config", "foh"]})).body.token, admin = (method, path, body) => call(key, method, path, body), read = async path => (await admin("GET", path)).body;
  const state = await read("/status"); assert.equal(state.owner, "room"); assert.equal(typeof state.locked, "boolean");
  const logs = await read(`/logs?since=${encodeURIComponent(new Date(Date.now() - 86400000).toISOString())}`); assert.deepEqual(logs.logs.map(item => [item.eventId, item.source, item.kind]), [["ev1", "ipad", "ui_click"]]);
  const made = await admin("POST", "/scenes", {id: "lob1", name: "Lobpreis", description: "", icon: "music", color: "#9fafff", brightness: 60, fade: 0, visible: true, zones: [own.zoneStage.id]});
  assert.equal(made.status, 201, JSON.stringify(made.body)); assert.equal(made.body.id, "lob1"); assert.deepEqual(made.body.zones, [own.zoneStage.id]);
  const changed = await admin("PATCH", "/scenes/lob1", {...made.body && {id: "lob1", name: "Lobpreis", description: "", icon: "music", color: "#9fafff", brightness: 60, fade: 0, visible: false, zones: [own.zoneStage.id, own.zoneHall.id]}});
  assert.equal(changed.body.zones.length, 2); assert.equal((await status()).scenes.some(scene => scene.id === "lob1"), false);
  assert.equal((await admin("PATCH", "/scenes/order", {ids: ["lob1", own.service.id]})).status, 200); assert.equal((await read("/scenes")).scenes[0].id, "lob1");
  await admin("POST", "/scenes/lob1/activate", {brightness: 60}); await until(() => own.device.level(5) === 153 && own.device.level(1) === 153);
  const zone = (await read("/zones")).zones.find(item => item.id === own.zoneHall.id), edited = await admin("PATCH", `/zones/${zone.id}`, {id: zone.id, name: "Saallicht", room: "Gemeindesaal", icon: zone.icon, universe: 1, color: zone.color, visible: true, brightness: zone.brightness, on: zone.on});
  assert.equal(edited.status, 200, JSON.stringify(edited.body)); assert.equal(edited.body.room, "Gemeindesaal"); assert.deepEqual(edited.body.fixtures, [own.hall.id]);
  const {settings} = await read("/settings"); assert.equal(settings.host, "127.0.0.1"); assert.equal(settings.protocol, "sACN");
  const saved = await admin("PATCH", "/settings", {...settings, room: "Gemeindesaal", startup: "default", defaultScene: "lob1", autoOff: 90, autoOffEnabled: true, priority: 95, fohPriority: 120});
  assert.equal(saved.status, 200, JSON.stringify(saved.body)); assert.deepEqual([saved.body.start.mode, saved.body.start.scene, saved.body.autoOff.minutes, saved.body.control.fohPriority, saved.body.settings.priority], ["scene", "lob1", 90, 120, 95]);
  assert.equal((await admin("PATCH", "/settings", {...settings, priority: 120, fohPriority: 110})).status, 400);
  assert.equal((await admin("PATCH", "/panels/foyer", {enabled: false})).body.enabled, false); assert.equal((await pad("POST", "/blackout", {panelId: "foyer"})).status, 423); await admin("PATCH", "/panels/foyer", {enabled: true});
  // Handing over by hand: the server is silent until somebody gives the control back.
  assert.equal((await admin("POST", "/control/takeover", {})).body.state.owner, "foh"); assert.equal((await status()).owner, "foh");
  await wait(150); own.device.clear(); await wait(300); assert.equal(own.device.history.filter(entry => entry.levels).length, 0);
  assert.equal((await admin("POST", "/control/release", {})).body.state.owner, "room"); await until(() => own.device.level(1) > 0);
  assert.equal((await admin("DELETE", "/panels/foyer")).status, 200); assert.equal((await pad("GET", "/room/status")).status, 401);
});

test("Übernahme aus PGB Light: Geräte und Szenen, zweites Mal ohne Doppelte", async () => {
  const own = await ready(), manual = {id: "par-1", name: "PAR 1", profile: "dimmerRgb", universe: 1, start: null, profileRef: null, channels: [20, 21, 22, 23, null, null, null, null, null]};
  const data = {project: "Gemeinde", profiles: [], fixtures: [manual, {...manual, id: "kollision", channels: [1, null, null, null, null, null, null, null, null], profile: "dimmer"}], scenes: [{key: "cue-1", name: "Blau", color: "#0000ff", fade: 0, looks: {"par-1": {level: 80, color: "#0000ff"}}}]};
  const first = await own.api("POST", "/import/pgb-light", data);
  assert.equal(first.status, 200, JSON.stringify(first.body)); assert.equal(first.body.fixtures.added, 1); assert.equal(first.body.fixtures.skipped.length, 1);
  const scene = own.store.list("scene").find(item => item.name === "Blau");
  await own.admin("PATCH", `/scenes/${scene.id}`, {name: "Blaue Stunde"});
  assert.equal((await own.api("POST", "/import/pgb-light", data)).body.scenes.updated, 1);
  assert.equal(own.store.list("scene").filter(item => item.source).length, 1);
  await own.api("POST", `/scenes/${scene.id}/activate`);
  await until(() => own.device.level(20) === 204 && own.device.level(23) === 255);
  assert.equal((await own.api("GET", "/status")).body.scene.name, "Blaue Stunde");
});

test("Geräteprofil mit 16 Bit, Farben ohne Dimmer und festen Kanälen", async () => {
  const own = await ready(), channel = (number, name, fn, more = {}) => ({id: `c${number}`, number, name, function: fn, min: 0, max: 255, ranges: [], ...more});
  const profile = {schemaVersion: 1, id: "test-par", revision: 1, manufacturer: "Test", model: "PAR", type: "par", modes: [{id: "m", name: "6 Kanäle", footprint: 6, channels: [channel(1, "Dimmer", "dimmer", {fine: 2}), channel(2, "Dimmer fein", "dimmer-fine"), channel(3, "Rot", "red"), channel(4, "Grün", "green"), channel(5, "Blau", "blue"), channel(6, "Warmweiß", "warm-white")]}]};
  assert.equal((await own.admin("POST", "/profiles", {profile})).status, 201);
  const lamp = await own.admin("POST", "/fixtures", {name: "PAR", universe: 1, start: 40, profile: "custom", profileRef: {id: "test-par", revision: 1, modeId: "m"}});
  assert.equal(lamp.status, 201, JSON.stringify(lamp.body));
  const zone = (await own.admin("POST", "/zones", {name: "PAR", colorable: true, fixtures: [lamp.body.id]})).body;
  await own.api("PATCH", `/zones/${zone.id}`, {level: 50, fade: 0});
  const values = () => [...own.device.sources.values()].at(-1)?.levels.slice(39, 45);
  await until(() => values()?.[0] >= 127); assert.deepEqual(values().slice(2), [255, 255, 255, 255]);
  await own.api("PATCH", `/zones/${zone.id}`, {color: "#ff0000", fade: 0});
  await until(() => values()[3] === 0); assert.deepEqual(values().slice(2), [255, 0, 0, 0]);
});

test("Beschreibung der Schnittstelle passt zu den Adressen, Beispiele sind gültig", async () => {
  const own = await server(), doc = (await own.request("GET", "/openapi.json")).body, {check} = await import("../room-control/lib/schema.mjs");
  assert.equal(doc.openapi, "3.1.0");
  for (const path of ["/status", "/scenes", "/scenes/{id}/activate", "/zones", "/zones/{id}", "/blackout", "/control/status", "/control/lock", "/control/unlock", "/devices", "/settings"]) assert.ok(doc.paths[`/api/v1${path}`], path);
  const operations = Object.values(doc.paths).flatMap(Object.values);
  assert.equal(new Set(operations.map(item => item.operationId)).size, operations.length);
  for (const route of own.app.routes) if (route.body && route.example) assert.deepEqual(check(route.body, route.example), [], route.path);
  for (const route of own.app.routes) if (route.body) assert.ok(route.example, `Beispiel fehlt: ${route.method} ${route.path}`);
});

test("Überblendung ohne Sprünge, 16-Bit-Kanäle laufen gemeinsam", () => {
  let at = 0; const fader = createFader({now: () => at}), smooth = new Uint8Array(512); smooth[0] = smooth[1] = 1;
  fader.jump(1, picture({0: 10, 2: 5}));
  fader.to(1, picture({0: 20, 1: 0, 2: 200}), 1, {smooth, fine: new Map([[0, 1]])});
  let last = 10 * 256;
  for (at = 0; at <= 1000; at += 20) { fader.step(); const [coarse, fine, jump] = fader.frames().get(1), value = coarse * 256 + fine; assert.ok(value >= last - 1 && value - last < 160, `${value} nach ${last}`); assert.equal(jump, 200); last = value; }
  assert.equal(last, 20 * 256); assert.equal(fader.moving(), false);
});

test("Nur ein Besitzer: Angebot verfällt, erzwungene Übernahme macht die alte ungültig", () => {
  let at = 0, saved = null; const reasons = [], control = createControl({now: () => at, settings: () => ({heartbeatTimeout: 4}), save: value => { saved = value; }, onChange: ({reason}) => reasons.push(reason)});
  const first = control.offer({device: "a", name: "A", universes: [1]}).id;
  assert.equal(control.sends(1), true); at = 6000; control.watch(); assert.equal(control.state(), "room");
  assert.throws(() => control.confirm(first), {code: "lease_lost"});
  const second = control.offer({device: "a", name: "A", universes: [1]}).id; control.confirm(second);
  assert.equal(control.sends(1), false); assert.equal(control.sends(2), true);
  const third = control.offer({device: "b", name: "B", universes: [1], force: true}).id;
  assert.throws(() => control.beat(second), {code: "lease_lost"}); control.confirm(third); assert.equal(saved.name, "B");
  control.release(third); assert.equal(saved, null);
  assert.deepEqual(reasons, ["offered", "offer-expired", "offered", "taken", "offered", "taken", "released"]);
});
