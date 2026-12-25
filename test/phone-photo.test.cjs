"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {createHash, randomBytes} = require("node:crypto");
const {createFirebaseWorkspace} = require("../lib/firebase-workspace.cjs");
const {createPhonePhotos} = require("../lib/phone-photo.cjs");

/** In-memory stand-in for the Firestore client, so the whole path runs without a network. */
function fakeClient(role) {
  const store = new Map();
  return {store, uid: "u1", email: "a@b.de", close: async () => {}, stamp: () => Date.now(), time: ms => ms,
    read: async path => structuredClone(store.get(path) ?? null),
    write: async (path, data) => { store.set(path, structuredClone(data)); },
    remove: async path => { store.delete(path); },
    list: async path => [...store].filter(([key]) => key.startsWith(path + "/")).map(([key, value]) => ({id: key.split("/").at(-1), ...structuredClone(value)})),
    batch: async entries => { for (const [path, data] of entries) data === null ? store.delete(path) : store.set(path, data); },
    roles: async () => ({organization: role, project: role === "viewer" ? "viewer" : "lead"}),
    observe: (path, next) => { next(null, true); return () => {}; }, observeLatest: (path, next) => { next(null); return () => {}; }};
}
async function setup(t, role = "admin", online = {page: true}) {
  const client = fakeClient(role);
  const clock = {offset: 0};
  const workspace = createFirebaseWorkspace({openClient: async () => client, verifyAccess: async () => {}, now: () => Date.now() + clock.offset});
  t.after(() => workspace.close());
  await workspace.run("login", {organization: "org", project: "show", email: "a@b.de", password: "nur-ein-test"});
  const photos = createPhonePhotos({relay: workspace.relay, cloudStatus: () => workspace.cloudStatus(), pageReady: async () => online.page, qrCode: async url => `qr:${url}`, now: () => Date.now() + clock.offset});
  return {client, photos, clock};
}
/** What the phone page does: encrypt with the secret from the QR code and upload in parts. */
async function phone(client, url, bytes, secret = null) {
  const {sealPhoto} = await import("../public/photo-envelope.mjs");
  const token = url.split("#")[1];
  const text = await sealPhoto(secret ?? token, bytes);
  const id = createHash("sha256").update(token).digest("hex");
  const half = Math.ceil(text.length / 2);
  await client.write(`pgbLightRelay/${id}/parts/abc-0`, {data: text.slice(0, half)});
  await client.write(`pgbLightRelay/${id}/parts/abc-1`, {data: text.slice(half)});
  await client.write(`pgbLightRelay/${id}/submission/current`, {parts: 2, attempt: "abc", sha256: createHash("sha256").update(text).digest("hex")});
  return {id, text};
}
const jpeg = Buffer.concat([Buffer.from([255, 216, 255, 224]), randomBytes(5000), Buffer.from([255, 217])]);

test("ein Handyfoto kommt verschlüsselt über das Relay an, genau einmal, und wird online gelöscht", async t => {
  const {client, photos} = await setup(t);
  const link = await photos.run("start", {kind: "plan"});
  assert.match(link.url, /^https:\/\/[^#]+\/foto\/#[A-Za-z0-9_-]{43}$/);
  assert.equal(link.image, `qr:${link.url}`);
  assert.equal((await photos.run("status", {id: link.id})).state, "waiting");
  const {id, text} = await phone(client, link.url, jpeg);
  assert.ok(!JSON.stringify([...client.store]).includes(link.url.split("#")[1]), "der Schlüssel steht nie im Relay");
  assert.ok(!text.includes(jpeg.toString("base64").slice(100, 200)), "das Foto liegt nicht lesbar im Relay");
  await new Promise(resolve => setTimeout(resolve, 1600));
  const result = await photos.run("status", {id: link.id});
  assert.equal(result.state, "done");
  assert.deepEqual(Buffer.from(result.data, "base64"), jpeg);
  assert.equal((await photos.run("status", {id: link.id})).state, "closed", "wird nur einmal übergeben");
  assert.deepEqual([...client.store.keys()].filter(key => key.startsWith(`pgbLightRelay/${id}/`)), [], "Teile sind gelöscht");
  assert.ok(client.store.get(`pgbLightRelay/${id}`).receipt, "das Handy sieht die Bestätigung");
});

test("falscher Schlüssel, beendete Aufnahme und abgelaufene Links liefern kein Foto", async t => {
  const {client, photos, clock} = await setup(t);
  const wrong = await photos.run("start", {kind: "profile"});
  const {id} = await phone(client, wrong.url, jpeg, randomBytes(32).toString("base64url"));
  assert.equal((await photos.run("status", {id: wrong.id})).state, "waiting");
  assert.match(client.store.get(`pgbLightRelay/${id}`).error, /entschlüsselt/);
  assert.equal((await photos.run("cancel", {id: wrong.id})).state, "closed");
  assert.equal([...client.store.keys()].filter(key => key.startsWith("pgbLightRelay/")).length, 0, "Abbrechen löscht den Link");
  const late = await photos.run("start", {kind: "logo"});
  clock.offset = 11 * 60 * 1000;
  assert.equal((await photos.run("status", {id: late.id})).state, "expired");
  await assert.rejects(photos.run("start", {kind: "unbekannt"}), {status: 400});
});

test("ohne Anmeldung oder nur mit Leserecht gibt es keinen Foto-Link", async t => {
  const {photos} = await setup(t, "viewer");
  await assert.rejects(photos.run("start", {kind: "plan"}), error => error.status === 401 && error.signIn === true);
});

test("ist die Internetseite noch nicht veröffentlicht, wird kein toter QR-Code gezeigt", async t => {
  const {photos, client} = await setup(t, "admin", {page: false});
  await assert.rejects(photos.run("start", {kind: "plan"}), /noch nicht veröffentlicht/);
  assert.equal([...client.store.keys()].filter(key => key.startsWith("pgbLightRelay/")).length, 0);
});

test("nur echte JPEG-Bilder werden angenommen", async () => {
  const {sealPhoto, openPhoto} = await import("../public/photo-envelope.mjs");
  const token = randomBytes(32).toString("base64url");
  await assert.rejects(async () => openPhoto(token, await sealPhoto(token, Buffer.from("<html>kein Bild</html>"))));
});

test("der Bühnenplan geht verschlüsselt in den Browser und bearbeitet zurück", async t => {
  const {client, photos} = await setup(t);
  const {openText, sealText} = await import("../public/photo-envelope.mjs");
  const {editPlan, packPlan, planCopy, unpackPlan} = await import("../public/plan-edit.mjs");
  const sent = planCopy({projectName: "Geheimer Name", room: {width: 10, depth: 10, height: 4}, fixtures: [{id: "a", name: "PAR", x: 10, y: 10, type: "led-par"}]});
  const link = await photos.run("start-plan", {plan: await packPlan(sent)});
  assert.match(link.url, /\/planen\/#[A-Za-z0-9_-]{43}$/);
  const token = link.url.split("#")[1];
  const id = createHash("sha256").update(token).digest("hex");
  const head = client.store.get(`pgbLightRelay/${id}`);
  assert.ok(head.open.length <= 20000 && !head.open.includes("Geheimer"));
  const plan = await unpackPlan(await openText(token, JSON.parse(head.open).plan));
  const text = await sealText(token, await packPlan(editPlan(plan, "f:a", {cx: 5})));
  await client.write(`pgbLightRelay/${id}/parts/abc-0`, {data: text});
  await client.write(`pgbLightRelay/${id}/submission/current`, {parts: 1, attempt: "abc", sha256: createHash("sha256").update(text).digest("hex")});
  await new Promise(resolve => setTimeout(resolve, 1600));
  const answer = await photos.run("status", {id: link.id});
  assert.equal(answer.state, "done");
  assert.equal((await unpackPlan(answer.plan)).fixtures[0].x, 50);
  await assert.rejects(photos.run("start-plan", {plan: "x".repeat(20000)}), {status: 413});
  await assert.rejects(photos.run("start-plan", {plan: "kaputt"}));
});
