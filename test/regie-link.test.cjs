"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {createRegieLink, normalizeOrigin} = require("../lib/regie-link.cjs");

test("GottesdienstRegie-Adressen: nur HTTPS im lokalen Netz, Standard regie.local:43171", () => {
  assert.equal(normalizeOrigin(""), "https://regie.local:43171");
  assert.equal(normalizeOrigin("regie.local"), "https://regie.local:43171");
  assert.equal(normalizeOrigin("https://regie.local:43171/lichtoperator"), "https://regie.local:43171");
  assert.equal(normalizeOrigin("https://192.168.1.20:43171"), "https://192.168.1.20:43171");
  assert.throws(() => normalizeOrigin("http://regie.local"), /HTTPS/);
  assert.throws(() => normalizeOrigin("https://example.com"), /lokalen Netzwerk/);
  assert.throws(() => normalizeOrigin("https://8.8.8.8"), /lokalen Netzwerk/);
});

test("Verbindung merkt sich den Zertifikats-Fingerabdruck und liest Elemente und Folienbilder", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "regie-")), "link.json");
  const calls = [];
  let fingerprint = "AA:BB";
  const state = {onAir: true, title: "Gottesdienst", lightingColorsAllowed: true, current: {id: "s1", title: "Strophe 1", body: "geheim"},
    currentItem: {id: "song", title: "Großer Gott"}, nextItem: {id: "read", title: "Lesung", lightingColorsAllowed: true},
    upcoming: [{slide: {id: "s2", title: "Strophe 2"}, itemTitle: "Großer Gott"}], nextPreviewRevision: 7};
  const fetcher = async (origin, pathname, options = {}) => {
    calls.push({origin, pathname, pin: options.pin});
    if (options.pin && options.pin !== fingerprint) throw Object.assign(Error("Zertifikat stimmt nicht"), {status: 495});
    if (pathname.startsWith("/api/state")) return {status: 200, type: "application/json", body: Buffer.from(JSON.stringify(state)), fingerprint};
    if (pathname.includes("revision=6")) return {status: 409, type: "application/json", body: Buffer.from("{}"), fingerprint};
    return {status: 200, type: "image/jpeg", body: Buffer.from([0xff, 0xd8, 0xff]), fingerprint};
  };
  const link = createRegieLink({file, fetcher});
  assert.equal(link.status().connected, false);
  await assert.rejects(link.state(), /nicht verbunden/);
  const status = await link.connect("regie.local");
  assert.equal(status.fingerprint, "AA:BB");
  const live = await link.state();
  assert.equal(live.currentItem.title, "Großer Gott");
  assert.equal(live.nextItem.title, "Lesung");
  assert.equal(live.current.body, undefined, "Folientexte werden nicht weitergegeben");
  assert.equal(live.itemsSupported, true);
  assert.equal(calls.at(-1).pin, "AA:BB");
  assert.match((await link.frame({index: 0, revision: 7})).frame, /^data:image\/jpeg;base64,/);
  assert.equal((await link.frame({index: 0, revision: 6})).reason, "changed");
  // A restarted PGB Light keeps the pairing.
  assert.equal(createRegieLink({file, fetcher}).status().fingerprint, "AA:BB");
  fingerprint = "CC:DD";
  await assert.rejects(link.state(), /Zertifikat/);
  link.disconnect();
  assert.equal(fs.existsSync(file), false);
});

test("Ohne Lichtoperator in GottesdienstRegie gibt es einen klaren Hinweis", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "regie-")), "link.json");
  const link = createRegieLink({file, fetcher: async () => ({status: 403, type: "application/json", body: Buffer.from("{}"), fingerprint: "AA"})});
  await assert.rejects(link.connect("regie.local"), /Lichtoperator/);
});
