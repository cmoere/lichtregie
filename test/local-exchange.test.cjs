"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const https = require("node:https");
const {mkdtempSync, readFileSync, rmSync, statSync} = require("node:fs");
const {join} = require("node:path");
const {tmpdir} = require("node:os");
const {createLocalExchange} = require("../lib/local-exchange.cjs");
const {createPhonePhotos} = require("../lib/phone-photo.cjs");
const {localPages} = require("../scripts/build-local-pages.cjs");

function ask(url, {method = "GET", headers = {}, body} = {}) {
  return new Promise((resolve, reject) => {
    const request = https.request(url, {method, headers, rejectUnauthorized: false}, response => {
      const chunks = [];
      const certificate = response.socket.getPeerCertificate().fingerprint256;
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => { const data = Buffer.concat(chunks); let json = null; try { json = JSON.parse(data); } catch { /* A page. */ } resolve({status: response.statusCode, headers: response.headers, data, json, certificate}); });
    });
    request.on("error", reject);
    request.end(body);
  });
}
function setup(t) {
  const folder = mkdtempSync(join(tmpdir(), "pgb-wlan-"));
  const clock = {offset: 0};
  const make = () => createLocalExchange({certificateFile: join(folder, "zertifikat.json"), addresses: () => ["127.0.0.1"], ports: [0], now: () => Date.now() + clock.offset});
  const local = make();
  const photos = createPhonePhotos({local, relay: {}, cloudStatus: () => ({editor: false}), qrCode: async url => url, now: () => Date.now() + clock.offset});
  t.after(async () => { await photos.close(); rmSync(folder, {recursive: true, force: true}); });
  return {folder, make, local, photos, clock};
}
const jpeg = Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(4000, 7)]);
const parts = url => ({origin: new URL(url).origin, auth: {Authorization: `Bearer ${url.split("#")[1]}`}});

test("Foto im selben WLAN: ohne Anmeldung, genau einmal, danach ist der Link tot", async t => {
  const {photos, local} = setup(t);
  assert.deepEqual(await photos.run("ways"), {addresses: ["127.0.0.1"], online: false});
  assert.equal(local.active, false, "ohne offenen QR-Code gibt es keinen Netzwerk-Port");
  const link = await photos.run("start", {kind: "display", via: "wlan", address: "127.0.0.1"});
  const {origin, auth} = parts(link.url);
  const page = await ask(`${origin}/foto/`);
  assert.equal(page.status, 200);
  assert.match(page.headers["content-security-policy"], /default-src 'none'/);
  assert.equal(page.certificate, link.fingerprint);
  for (const file of ["foto.js", "lang.js", "foto.css", "inspection.css", "gemeinde.png"]) assert.equal((await ask(`${origin}/assets/${file}`)).status, 200, file);
  assert.deepEqual((await ask(`${origin}/api/open`, {headers: auth})).json, {kind: "display"});
  assert.equal((await photos.run("status", {id: link.id})).state, "waiting");
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: "<html>"})).status, 400, "kein JPEG");
  const sent = await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: jpeg});
  assert.deepEqual([sent.status, sent.json], [200, {received: true}]);
  const result = await photos.run("status", {id: link.id});
  assert.deepEqual(Buffer.from(result.data, "base64"), jpeg);
  assert.equal((await ask(`${origin}/api/open`, {headers: auth})).status, 401);
  assert.equal((await photos.run("status", {id: link.id})).state, "closed");
});

test("fremde Zugriffe im WLAN erreichen nichts außer den beiden Seiten", async t => {
  const {photos} = setup(t);
  const link = await photos.run("start", {kind: "plan", via: "wlan", address: "127.0.0.1"});
  const {origin, auth} = parts(link.url);
  for (const path of ["/", "/app.js", "/outputs/frame", "/show-workspace", "/assets/../server.cjs", "/assets/app.js"]) {
    const answer = await ask(origin + path);
    assert.ok([401, 404].includes(answer.status), path);
  }
  assert.equal((await ask(`${origin}/api/open`)).status, 401);
  assert.equal((await ask(`${origin}/api/open`, {headers: {Authorization: `Bearer ${"A".repeat(43)}`}})).status, 401);
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: "https://boese.example"}, body: jpeg})).status, 403);
  assert.equal((await ask(`${origin}/foto/`, {headers: {Host: "boese.example"}})).status, 403);
  const large = await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: Buffer.concat([jpeg, Buffer.alloc(6 * 1024 * 1024)])}).catch(() => ({status: 413}));
  assert.equal(large.status, 413);
  await assert.rejects(photos.run("start", {kind: "plan", via: "wlan", address: "8.8.8.8"}), {status: 409});
});

test("Abbrechen und Ablauf sperren den Link, das Zertifikat bleibt für später gleich", async t => {
  const {photos, make, clock, folder} = setup(t);
  const first = await photos.run("start", {kind: "logo", via: "wlan", address: "127.0.0.1"});
  await photos.run("cancel", {id: first.id});
  assert.equal((await ask(`${parts(first.url).origin}/api/open`, {headers: parts(first.url).auth})).status, 401);
  const second = await photos.run("start", {kind: "logo", via: "wlan", address: "127.0.0.1"});
  clock.offset = 11 * 60 * 1000;
  assert.equal((await ask(`${parts(second.url).origin}/api/open`, {headers: parts(second.url).auth})).status, 401);
  assert.equal((await photos.run("status", {id: second.id})).state, "expired");
  if (process.platform !== "win32") assert.equal(statSync(join(folder, "zertifikat.json")).mode & 0o077, 0, "nur für dieses Benutzerkonto lesbar");
  const again = make();
  const link = await again.publish({address: "127.0.0.1", page: "foto", open: {}, expires: Date.now() + 1e9, receive: async () => {}});
  assert.equal(link.fingerprint, first.fingerprint);
  await again.close();
  assert.equal(again.active, false);
});

test("der Port schließt sich kurz nach dem letzten Link und öffnet sich für einen neuen wieder", async t => {
  const folder = mkdtempSync(join(tmpdir(), "pgb-wlan-"));
  const exchange = createLocalExchange({certificateFile: join(folder, "zertifikat.json"), addresses: () => ["127.0.0.1"], ports: [0], grace: 60});
  t.after(async () => { await exchange.close(); rmSync(folder, {recursive: true, force: true}); });
  const open = () => exchange.publish({address: "127.0.0.1", page: "foto", open: {}, expires: Date.now() + 60000, receive: async () => {}});
  const wait = () => new Promise(resolve => setTimeout(resolve, 200));
  const [first, second] = [await open(), await open()];
  exchange.remove(first.key);
  await wait();
  assert.equal(exchange.active, true, "ein Link ist noch offen");
  exchange.remove(second.key);
  await wait();
  assert.equal(exchange.active, false);
  await open();
  await wait();
  assert.equal(exchange.active, true);
});

test("Bühnenplan im WLAN bearbeiten und zurückgeben", async t => {
  const {photos} = setup(t);
  const {editPlan, packPlan, planCopy, unpackPlan} = await import("../public/plan-edit.mjs");
  const plan = await packPlan(planCopy({room: {width: 10, depth: 10, height: 4}, fixtures: [{id: "a", name: "PAR", x: 10, y: 10, type: "led-par"}]}));
  const link = await photos.run("start-plan", {plan, via: "wlan", address: "127.0.0.1", english: true});
  assert.match(link.url, /\/planen\/\?lang=en#/);
  const {origin, auth} = parts(link.url);
  const open = (await ask(`${origin}/api/open`, {headers: auth})).json;
  assert.equal(open.plan, plan);
  const back = await packPlan(editPlan(await unpackPlan(open.plan), "f:a", {cx: 5}));
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: "Unsinn"})).status, 400);
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: back})).status, 200);
  assert.equal((await unpackPlan((await photos.run("status", {id: link.id})).plan)).fixtures[0].x, 50);
});

test("die Seiten für das WLAN entsprechen dem Quelltext (npm run local-pages)", async () => {
  // Git may check files out with other line ends on Windows.
  const text = data => data.toString("utf8").replace(/\r\n/g, "\n");
  for (const [name, data] of await localPages()) assert.ok(text(readFileSync(join(__dirname, "..", "public", "handy", name))) === text(data), `${name} ist veraltet`);
});
