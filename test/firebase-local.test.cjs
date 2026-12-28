"use strict";

const assert = require("node:assert/strict");
const {mkdtempSync, readFileSync, rmSync, existsSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {test} = require("node:test");
const {createSessionStore, storedPersistence} = require("../lib/firebase-session-store.cjs");
const {createFirebaseWorkspace, encodePayload, decodePayload} = require("../lib/firebase-workspace.cjs");

test("Projekte werden komprimiert und bleiben mit alten Entwürfen lesbar", () => {
  const json = JSON.stringify({version: 2, notes: "Gottesdienst ".repeat(200000)});
  const encoded = encodePayload(json);
  assert.equal(encoded.encoding, "gzip-base64");
  assert.ok(encoded.payload.length < json.length / 20);
  assert.equal(decodePayload(encoded), json);
  assert.equal(decodePayload({payload: "{\"version\":2}"}), "{\"version\":2}", "unkomprimierte Fassungen älterer Versionen");
  assert.equal(decodePayload({payload: "x", encoding: "brotli"}), null);
});

test("die gespeicherte Anmeldung liegt nur verschlüsselt auf der Platte", async () => {
  const folder = mkdtempSync(join(tmpdir(), "pgb-session-"));
  try {
    const file = join(folder, "sessions.bin");
    const store = createSessionStore({file, encrypt: text => Buffer.from(text).reverse(), decrypt: buffer => Buffer.from(buffer).reverse().toString()});
    const values = {};
    const Persistence = storedPersistence(values, () => store.set("org/show", {email: "a@b.de", organization: "org", project: "show", values}));
    const instance = new Persistence();
    await instance._set("firebase:authUser", {refreshToken: "geheim"});
    assert.ok(!readFileSync(file, "utf8").includes("geheim"), "Klartext darf nicht in der Datei stehen");
    const reopened = createSessionStore({file, encrypt: text => Buffer.from(text).reverse(), decrypt: buffer => Buffer.from(buffer).reverse().toString()});
    assert.deepEqual(reopened.get("org/show").values["firebase:authUser"], {refreshToken: "geheim"});
    assert.deepEqual(reopened.list().map(entry => entry.email), ["a@b.de"]);
    reopened.remove("org/show");
    assert.equal(existsSync(file), false);
    const locked = createSessionStore({file, encrypt: () => assert.fail(), decrypt: () => assert.fail(), available: () => false});
    assert.throws(() => locked.set("x", {}), /verschlüsselt/);
  } finally {
    rmSync(folder, {recursive: true, force: true});
  }
});

test("ohne Verschlüsselung gibt es kein „Angemeldet bleiben“", async () => {
  const service = createFirebaseWorkspace({verifyAccess: async () => {}, openClient: () => assert.fail("keine Anmeldung")});
  try {
    assert.deepEqual(await service.run("remembered"), {available: false, entries: []});
    await assert.rejects(service.run("login", {organization: "org", project: "show", email: "a@b.de", password: "x", remember: true}), {status: 409});
    await assert.rejects(service.run("members", {token: "unbekannt"}), {status: 401});
  } finally {
    await service.close();
  }
});

test("Inventar-Export ohne Sitzungen und Übernahme mit vorheriger Sicherung", async () => {
  const {createInventoryApi} = require("../lib/inventory-api.cjs");
  const folder = mkdtempSync(join(tmpdir(), "pgb-inventory-cloud-"));
  const source = createInventoryApi(join(folder, "a.sqlite"), {});
  const target = createInventoryApi(join(folder, "b.sqlite"), {});
  try {
    await source.run("create", {request: "r1", kind: "device", code: "M", name: "Gerät für den Test", profile: "fixture:1", mode: "standard", count: 1});
    const exported = await source.exportDatabase();
    assert.equal(exported.counts.assets, 1);
    await target.run("snapshot");
    const result = await target.importDatabase(exported.data);
    assert.equal(result.replaced, true);
    assert.ok(existsSync(result.backup), "vorher gesichert");
    const snapshot = await target.run("snapshot");
    assert.equal(snapshot.assets.length, 1);
    await assert.rejects(target.importDatabase(Buffer.from("keine Datenbank")), {status: 409});
    assert.equal((await target.run("snapshot")).assets.length, 1, "ungültige Daten ändern nichts");
  } finally {
    await source.close();
    await target.close();
    rmSync(folder, {recursive: true, force: true});
  }
});

test("gespeicherte Anmeldung ist unabhängig vom zufälligen App-Namen", async () => {
  const values = {};
  const Persistence = storedPersistence(values, () => {});
  const first = new Persistence();
  await first._set("firebase:authUser:KEY:pgb-light-1b4e28ba-2fa1-11d2-883f-0016d3cca427", {uid: "u1"});
  const second = new Persistence();
  assert.deepEqual(await second._get("firebase:authUser:KEY:pgb-light-6fa459ea-ee8a-3ca4-894e-db77e160355e"), {uid: "u1"});
  await second._remove("firebase:authUser:KEY:pgb-light-6fa459ea-ee8a-3ca4-894e-db77e160355e");
  assert.deepEqual(values, {});
});

test("Angemeldet bleiben: ein Neustart ohne Internet vergisst die Anmeldung nicht, ein gesperrtes Konto schon", async () => {
  const folder = mkdtempSync(join(tmpdir(), "pgb-stay-")), scope = {organization: "gemeinde", project: "show"}, flip = data => Buffer.from(data).reverse();
  const store = () => createSessionStore({file: join(folder, "sessions.bin"), encrypt: flip, decrypt: buffer => flip(buffer).toString()});
  const client = {uid: "u1", email: "a@b.de", read: async () => null, close: async () => {}, roles: async () => ({organization: "admin", project: "lead"}), observe: () => () => {}, observeLatest: () => () => {}, recent: async () => []};
  let fault = null;
  const start = () => createFirebaseWorkspace({sessionStore: store(), verifyAccess: async () => {}, async openClient(credentials, _emulator, {persistence} = {}) {
    if (fault) throw fault;
    if (persistence && !credentials.restore) await new persistence()._set("firebase:authUser:key:pgb-light-1", {refreshToken: "r"});
    if (credentials.restore) assert.deepEqual(await new persistence()._get("firebase:authUser:key:pgb-light-2"), {refreshToken: "r"});
    return client;
  }});
  try {
    let service = start();
    assert.equal((await service.run("login", {...scope, email: "a@b.de", password: "geheim", remember: true})).remembered, true);
    await service.close();
    for (const code of ["auth/network-request-failed", "unavailable", "auth/internal-error"]) {
      fault = Object.assign(Error("offline"), {code});
      service = start();
      await assert.rejects(service.run("restore", scope));
      assert.equal((await service.run("remembered")).entries.length, 1, code);
      await service.close();
    }
    fault = null;
    service = start();
    assert.equal((await service.run("restore", scope)).email, "a@b.de");
    await service.close();
    fault = Object.assign(Error("gesperrt"), {code: "auth/user-disabled"});
    service = start();
    await assert.rejects(service.run("restore", scope));
    assert.equal((await service.run("remembered")).entries.length, 0);
    await service.close();
  } finally { rmSync(folder, {recursive: true, force: true}); }
});

test("Sperre des Lichtpults: das Passwort des Kontos wird geprüft, auch ohne Internet, und steht nirgends im Klartext", async () => {
  const folder = mkdtempSync(join(tmpdir(), "pgb-lock-")), scope = {organization: "gemeinde", project: "show"}, email = "a@b.de", plain = data => Buffer.from(data);
  // Not encrypted here on purpose: so the test sees everything that would be stored.
  const store = () => createSessionStore({file: join(folder, "sessions.bin"), encrypt: plain, decrypt: buffer => buffer.toString()});
  const client = {uid: "u1", email, read: async () => null, close: async () => {}, roles: async () => ({organization: "admin", project: "lead"}), observe: () => () => {}, observeLatest: () => () => {}, recent: async () => []};
  let online = true, asked = 0;
  const start = () => createFirebaseWorkspace({sessionStore: store(), verifyAccess: async () => {}, async openClient(credentials, _emulator, {persistence} = {}) {
    if (credentials.restore) return client;
    asked++;
    if (!online) throw Object.assign(Error("offline"), {code: "auth/network-request-failed"});
    if (credentials.password !== "geheimes Wort") throw Object.assign(Error("falsch"), {code: "auth/invalid-credential"});
    if (persistence) await new persistence()._set("firebase:authUser:key:x", {refreshToken: "r"});
    return client;
  }});
  try {
    let service = start();
    assert.equal((await service.run("secret-known", {...scope, email})).known, false);
    await service.run("login", {...scope, email, password: "geheimes Wort", remember: true});
    assert.equal((await service.run("secret-known", {...scope, email})).known, true);
    await service.close();
    assert.ok(!readFileSync(join(folder, "sessions.bin"), "utf8").includes("geheimes Wort"));
    online = false; asked = 0;
    service = start();
    assert.deepEqual(await service.run("check-password", {...scope, email, password: "geheimes Wort"}), {valid: true});
    assert.equal(asked, 0, "ohne Internet reicht der gespeicherte Prüfwert");
    await assert.rejects(service.run("check-password", {...scope, email, password: "geraten"}), {status: 401});
    online = true;
    await assert.rejects(service.run("check-password", {...scope, email, password: "geraten"}), {status: 401});
    assert.equal((await service.run("secret-known", {...scope, email: "c@d.de"})).known, false);
    await service.close();
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
