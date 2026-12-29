"use strict";
const assert = require("node:assert/strict");
const dgram = require("node:dgram");
const {mkdtempSync, rmSync, statSync, readFileSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {test, after} = require("node:test");
const {createRoomLink, normalizeOrigin} = require("../lib/room-link.cjs");
const {createOutputManager} = require("../lib/multi-output.cjs");
const {parseDmxPacket} = require("../lib/dmx-input.cjs");

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (work, limit = 6000) => { const end = Date.now() + limit; for (;;) { const value = await work(); if (value) return value; if (Date.now() > end) throw Error("Zeit abgelaufen"); await wait(20); } };
const cleanup = [];
after(async () => { for (const work of cleanup.reverse()) await work(); });
const picture = values => Object.assign(Array(512).fill(0), values);
const route = {universe: 1, kind: "sacn", host: "127.0.0.1", address: 1};

async function room() {
  const {createApp} = await import("../room-control/lib/app.mjs"), folder = mkdtempSync(join(tmpdir(), "pgb-link-")), socket = dgram.createSocket("udp4"), log = [];
  socket.on("message", packet => { const data = parseDmxPacket("sacn", packet); if (data) log.push({source: data.source, priority: data.priority, first: data.levels[0], at: Date.now()}); else if (packet[112] & 0x40) log.push({source: packet.toString("hex", 22, 38), ended: true}); });
  await new Promise(resolve => socket.bind(0, "127.0.0.1", resolve)); const port = socket.address().port;
  let app, ports;
  const start = async (https = 0) => { app = await createApp({dataFolder: folder, webFolder: join(__dirname, "../room-control/web"), catalogueFolder: folder, version: "0.0.0", httpsPort: https, httpPort: 0, bind: "127.0.0.1", mdns: false, outputs: {ports: {sacn: port, artnet: port}}, monitor: {listen: false, check: async () => true}}); ports = await app.start(); };
  await start();
  const actor = {kind: "user", id: "t", name: "Technik", scopes: ["read", "control", "config", "foh", "admin"]};
  app.store.put("universe", {id: "1", name: "Saal", protocol: "sacn", mode: "unicast", host: "127.0.0.1", address: 1, priority: 100, enabled: true});
  app.room.rebuild(); app.store.put("fixture", app.room.checkFixture({id: "saal", name: "Saal", profile: "dimmer", universe: 1, start: 1}));
  const zone = app.store.add("zone", {name: "Saal", fixtures: ["saal"], groups: [], visible: true}), scene = app.store.add("scene", {name: "Saallicht", kind: "scene", fade: 0, brightness: 100, levels: {[zone.id]: {level: 60}}, looks: {}, panels: []});
  app.room.refresh(); app.room.activate(scene.id, {}, actor);
  cleanup.push(async () => { await app.stop().catch(() => {}); socket.close(); rmSync(folder, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); });
  // The outputs of the desk use the fixed port 5568; the test sends them to its own receiver.
  const createSocket = type => { const real = dgram.createSocket(type), send = real.send.bind(real); real.send = (packet, _, host, done) => send(packet, port, host, done); return real; };
  return {get app() { return app; }, get port() { return ports.https; }, start, actor, log, createSocket, folder, last: source => log.filter(item => !item.ended && (!source || item.source === source)).at(-1), sources: since => [...new Set(log.filter(item => !item.ended && item.at > since).map(item => item.source))]};
}
async function desk(server) {
  const file = join(server.folder, `link-${Math.random()}.json`), errors = [], link = createRoomLink({file, name: () => "FOH Mac", report: error => errors.push(error), beatMs: 100}), address = `127.0.0.1:${server.port}`;
  cleanup.push(() => link.close());
  const info = await link.inspect(address), {code} = server.app.auth.pairingCode({kind: "desk"});
  await link.pair({address, fingerprint: info.fingerprint, code}); await until(() => link.status().online && link.status().outputs.length);
  const outputs = createOutputManager({createSocket: server.createSocket, platform: "darwin", SerialPort: {list: async () => []}, euroliteUsb: {supported: false}, handBack: frames => link.handBack(frames), reportError: error => errors.push(error)});
  cleanup.push(() => outputs.shutdown().catch(() => {}));
  return {link, outputs, file, errors, info};
}

test("Adresse: nur eigenes Netzwerk und nur verschlüsselt", () => {
  assert.equal(normalizeOrigin("licht.local/admin"), "https://licht.local");
  assert.equal(normalizeOrigin("192.168.1.20:8443"), "https://192.168.1.20:8443");
  for (const bad of ["", "http://licht.local", "example.com", "8.8.8.8", "https://a:b@licht.local"]) assert.throws(() => normalizeOrigin(bad));
});

test("Verbinden mit Code, Übernehmen, Zurückgeben – ohne Dunkel und ohne zwei Sender", async () => {
  const server = await room(), {link, outputs, file, info} = await desk(server);
  assert.ok(readFileSync(file, "utf8").includes("BEGIN CERTIFICATE"));
  if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(info.ca, undefined);
  assert.equal(link.blocked([{...route}]).length, 1); assert.equal(link.blocked([{...route, address: 2}]).length, 0);
  await until(() => server.last()?.first === 153); const roomSource = server.last().source;
  const {frames, priority} = await link.acquire([route]); assert.equal(frames[1][0], 153); assert.equal(priority, 110); outputs.setPriority(priority);
  const {id} = await outputs.start([route], frames, {safeFrames: {1: picture({})}}); link.note(frames); await link.confirm();
  await until(() => server.log.some(item => item.ended && item.source === roomSource)); await wait(80);
  const since = Date.now(); for (let count = 0; count < 12; count += 1) { const next = {1: picture({0: 153 + count})}; await outputs.frame(id, next); link.note(next); await wait(40); }
  const own = server.sources(since); assert.equal(own.length, 1); assert.notEqual(own[0], roomSource); assert.equal(server.last(own[0]).priority, 110);
  const handed = Date.now(); await outputs.stop(id, {1: picture({})});
  await until(() => server.last().source === roomSource); await wait(150);
  assert.ok(server.log.filter(item => !item.ended && item.at >= handed).every(item => item.first === 164), "das Licht darf bei der Rückgabe nicht dunkel werden");
  assert.equal(server.app.room.control.state(), "room"); assert.equal(link.status().owns, false);
});

test("Von Hand zurückgeholt: das Pult hört auf und macht das Licht nicht dunkel", async () => {
  const server = await room(), {link, outputs} = await desk(server), {frames} = await link.acquire([route]), {id} = await outputs.start([route], frames, {safeFrames: {1: picture({})}});
  link.note(frames); await link.confirm(); await wait(250);
  server.app.room.revoke(server.actor);
  await until(() => link.status().lost); assert.equal(link.status().owns, false);
  const at = Date.now(); await outputs.stop(id, {1: picture({})}); await wait(150);
  assert.ok(server.log.filter(item => !item.ended && item.at >= at).every(item => item.first === 153));
});

test("Verbindungsabbruch: der Server springt ein, das wiederkehrende Pult bekommt die Steuerung zurück", async () => {
  const server = await room(), {link, outputs} = await desk(server);
  server.app.store.save("settings", {control: {heartbeatTimeout: 2}}); server.app.room.rebuild();
  const {frames} = await link.acquire([route]), {id} = await outputs.start([route], frames, {safeFrames: {1: picture({})}});
  link.note(frames); await link.confirm(); await wait(200);
  // The server restarts while the desk goes on sending.
  const port = server.port; await server.app.stop(); await until(() => !link.status().online);
  const keep = setInterval(() => { void outputs.frame(id, {1: picture({0: 200})}).catch(() => {}); link.note({1: picture({0: 200})}); }, 40);
  await wait(300); await server.start(port);
  await until(() => link.status().online); await wait(400);
  assert.equal(server.app.room.control.state(), "foh"); assert.equal(link.status().owns, true);
  // The lease ran out in the meantime: it is taken again without a question, because this desk is still sending.
  server.app.room.control.lease.beat -= 60000; server.app.room.control.watch();
  await until(() => server.app.room.control.state() === "foh"); await wait(200); assert.equal(link.status().owns, true);
  clearInterval(keep); await outputs.stop(id, {1: picture({})});
});

test("Falsches Zertifikat und entfernter Zugang werden verständlich gemeldet", async () => {
  const server = await room(), {link} = await desk(server);
  await assert.rejects(link.pair({address: `127.0.0.1:${server.port}`, fingerprint: "AA", code: "12345678"}), /Fingerabdruck/);
  const id = server.app.store.list("panel").find(item => item.kind === "desk").id; server.app.store.remove("panel", id); server.app.disconnect(id);
  await until(() => /Zugang wurde am Raumserver entfernt/.test(link.status().problem));
  assert.equal(link.blocked([route]).length, 1);
  assert.equal(link.allowOffline().bypass, true); assert.equal(link.blocked([route]).length, 0);
});
