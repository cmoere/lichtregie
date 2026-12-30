"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const {createHash, webcrypto} = require("node:crypto");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {createLocalExchange, privateAddresses} = require("../lib/local-exchange.cjs");
const {createPhonePhotos} = require("../lib/phone-photo.cjs");
const {localPages} = require("../scripts/build-local-pages.cjs");

function ask(url, {method = "GET", headers = {}, body} = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request(url, {method, headers}, response => {
      const chunks = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => { const data = Buffer.concat(chunks); let json = null; try { json = JSON.parse(data); } catch { /* A page. */ } resolve({status: response.statusCode, headers: response.headers, data, json}); });
    });
    request.on("error", reject);
    request.end(body);
  });
}
function setup(t) {
  const clock = {offset: 0};
  const local = createLocalExchange({addresses: () => ["127.0.0.1"], ports: [0], now: () => Date.now() + clock.offset});
  const photos = createPhonePhotos({local, relay: {}, cloudStatus: () => ({editor: false}), qrCode: async url => url, now: () => Date.now() + clock.offset});
  t.after(() => photos.close());
  return {local, photos, clock};
}
// The phone's side, written with the browser's own encryption as a second opinion on the format.
const utf8 = text => new TextEncoder().encode(text);
async function sealed(token) {
  const material = await webcrypto.subtle.importKey("raw", utf8(token), "HKDF", false, ["deriveKey"]);
  const key = await webcrypto.subtle.deriveKey({name: "HKDF", hash: "SHA-256", salt: utf8("pgb-light-wlan-v1"), info: utf8("transfer")}, material, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
  return {
    async seal(bytes, direction = "submit") { const iv = webcrypto.getRandomValues(new Uint8Array(12)); return Buffer.concat([iv, Buffer.from(await webcrypto.subtle.encrypt({name: "AES-GCM", iv, additionalData: utf8(direction)}, key, typeof bytes === "string" ? utf8(bytes) : bytes))]); },
    async open(data, direction = "open") { return JSON.parse(Buffer.from(await webcrypto.subtle.decrypt({name: "AES-GCM", iv: data.subarray(0, 12), additionalData: utf8(direction)}, key, data.subarray(12)))); }
  };
}
const jpeg = Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(4000, 7)]);
const parts = url => ({origin: new URL(url).origin, token: url.split("#")[1], auth: {Authorization: `Bearer ${createHash("sha256").update(url.split("#")[1]).digest("hex")}`}});

test("Foto im selben WLAN: ohne Anmeldung, genau einmal, danach ist der Link tot", async t => {
  const {photos, local} = setup(t);
  assert.deepEqual(await photos.run("ways"), {addresses: ["127.0.0.1"], online: false});
  assert.equal(local.active, false, "ohne offenen QR-Code gibt es keinen Netzwerk-Port");
  const link = await photos.run("start", {kind: "display", via: "wlan", address: "127.0.0.1"});
  const {origin, auth, token} = parts(link.url);
  const phone = await sealed(token);
  assert.match(link.url, /^http:/, "kein Zertifikat, keine Warnung am Handy");
  const page = await ask(`${origin}/foto/`);
  assert.equal(page.status, 200);
  assert.match(page.headers["content-security-policy"], /default-src 'none'/);
  for (const file of ["foto.js", "lang.js", "foto.css", "inspection.css", "gemeinde.png"]) assert.equal((await ask(`${origin}/assets/${file}`)).status, 200, file);
  assert.deepEqual(await photos.run("status", {id: link.id}), {state: "waiting"});
  const open = await ask(`${origin}/api/open`, {headers: auth});
  assert.ok(!open.data.includes("display"), "Inhalt ist im Netzwerk nicht lesbar");
  assert.deepEqual(await phone.open(open.data), {kind: "display"});
  assert.deepEqual(await photos.run("status", {id: link.id}), {state: "waiting", opened: true});
  for (const body of [jpeg, await (await sealed("B".repeat(43))).seal(jpeg), await phone.seal(jpeg, "open")]) {
    assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body})).status, 400, "nicht mit dem QR-Code verschlüsselt");
  }
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: await phone.seal("<html>")})).status, 400, "kein JPEG");
  const sent = await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: await phone.seal(jpeg)});
  assert.deepEqual([sent.status, sent.json], [200, {received: true}]);
  const result = await photos.run("status", {id: link.id});
  assert.deepEqual(Buffer.from(result.data, "base64"), jpeg);
  assert.equal((await ask(`${origin}/api/open`, {headers: auth})).status, 401);
  assert.equal((await photos.run("status", {id: link.id})).state, "closed");
});

test("fremde Zugriffe im WLAN erreichen nichts außer den Freigabeseiten", async t => {
  const {photos} = setup(t);
  const link = await photos.run("start", {kind: "plan", via: "wlan", address: "127.0.0.1"});
  const {origin, auth} = parts(link.url);
  for (const path of ["/", "/app.js", "/outputs/frame", "/show-workspace", "/assets/../server.cjs", "/assets/app.js"]) {
    const answer = await ask(origin + path);
    assert.ok([401, 404].includes(answer.status), path);
  }
  assert.equal((await ask(`${origin}/api/open`)).status, 401);
  assert.equal((await ask(`${origin}/api/open`, {headers: {Authorization: `Bearer ${"a".repeat(64)}`}})).status, 401);
  assert.equal((await ask(`${origin}/api/open`, {headers: {Authorization: `Bearer ${parts(link.url).token}`}})).status, 401, "das Geheimnis selbst ist kein Ausweis");
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: "https://boese.example"}, body: jpeg})).status, 403);
  assert.equal((await ask(`${origin}/foto/`, {headers: {Host: "boese.example"}})).status, 403);
  const large = await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: Buffer.concat([jpeg, Buffer.alloc(6 * 1024 * 1024)])}).catch(() => ({status: 413}));
  assert.equal(large.status, 413);
  await assert.rejects(photos.run("start", {kind: "plan", via: "wlan", address: "8.8.8.8"}), {status: 409});
});

test("Abbrechen und Ablauf sperren den Link", async t => {
  const {photos, clock} = setup(t);
  const first = await photos.run("start", {kind: "logo", via: "wlan", address: "127.0.0.1"});
  await photos.run("cancel", {id: first.id});
  assert.equal((await ask(`${parts(first.url).origin}/api/open`, {headers: parts(first.url).auth})).status, 401);
  const second = await photos.run("start", {kind: "logo", via: "wlan", address: "127.0.0.1"});
  clock.offset = 11 * 60 * 1000;
  assert.equal((await ask(`${parts(second.url).origin}/api/open`, {headers: parts(second.url).auth})).status, 401);
  assert.equal((await photos.run("status", {id: second.id})).state, "expired");
});

test("das echte WLAN steht vor virtuellen Adaptern", async () => {
  const card = address => [{address, family: "IPv4", internal: false}];
  assert.deepEqual(privateAddresses({"vEthernet (WSL)": card("172.20.0.1"), "VirtualBox Host-Only": card("192.168.56.1"), "WLAN": card("192.168.178.20"), "Öffentlich": card("93.1.2.3")}), ["192.168.178.20", "172.20.0.1", "192.168.56.1"]);
  const exchange = createLocalExchange({addresses: () => ["10.0.0.5", "192.168.1.7"], preferred: async () => "192.168.1.7"});
  assert.deepEqual(await exchange.addresses(), ["192.168.1.7", "10.0.0.5"]);
});

test("der Port schließt sich kurz nach dem letzten Link und öffnet sich für einen neuen wieder", async t => {
  const exchange = createLocalExchange({addresses: () => ["127.0.0.1"], ports: [0], grace: 60});
  t.after(() => exchange.close());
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
  const {origin, auth, token} = parts(link.url);
  const phone = await sealed(token);
  const open = await phone.open((await ask(`${origin}/api/open`, {headers: auth})).data);
  assert.equal(open.plan, plan);
  const back = await packPlan(editPlan(await unpackPlan(open.plan), "f:a", {cx: 5}));
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: await phone.seal("Unsinn")})).status, 400);
  assert.equal((await ask(`${origin}/api/submit`, {method: "POST", headers: {...auth, Origin: origin}, body: await phone.seal(back)})).status, 200);
  assert.equal((await unpackPlan((await photos.run("status", {id: link.id})).plan)).fixtures[0].x, 50);
});

test("die Seiten für das WLAN entsprechen dem Quelltext (npm run local-pages)", async () => {
  // Git may check files out with other line ends on Windows.
  const text = data => data.toString("utf8").replace(/\r\n/g, "\n");
  for (const [name, data] of await localPages()) assert.ok(text(readFileSync(join(__dirname, "..", "public", "handy", name))) === text(data), `${name} ist veraltet`);
});

test("WebScan: WLAN, nur gültige Maße und einmalige Rückgabe",async t=>{
  const {photos}=setup(t);
  await assert.rejects(photos.run("start",{kind:"webscan",via:"online"}),/WLAN/);
  const link=await photos.run("start",{kind:"webscan",via:"wlan",address:"127.0.0.1"});
  const {origin,auth,token}=parts(link.url),phone=await sealed(token);
  for(const path of ["/webscan/","/assets/webscan.js","/assets/webscan.css"])assert.equal((await ask(origin+path)).status,200);
  const send=async value=>ask(origin+"/api/submit",{method:"POST",headers:{...auth,Origin:origin},body:await phone.seal(JSON.stringify(value))});
  assert.equal((await send({height:-3})).status,400);
  const room={width:12,depth:15,height:5};
  assert.equal((await send({...room,extra:true})).status,200);
  assert.deepEqual(await photos.run("status",{id:link.id}),{state:"done",room});
  assert.equal((await send(room)).status,401);
});
