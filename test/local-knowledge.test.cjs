"use strict";

const assert = require("node:assert/strict");
const {mkdtemp, rm} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {test} = require("node:test");
const {createLocalKnowledge} = require("../lib/local-knowledge.cjs");

const scope = {manufacturer: "Bühnenlicht", model: "Beam 200", firmware: "2.10", mode: "18 CH"};
const correction = {
  kind: "correction", name: "Kanal 7", topic: "Kanal 7", group: "Dimmer",
  scope, text: "0–7 geschlossen; 8–255 Dimmer 0–100 %",
  original: "0–255 offen", proposal: "0–9 geschlossen", modelVersion: "local:version-1",
  source: {name: "Originalhandbuch", id: "document-x", page: "15–16", table: "DMX 18 CH", checksum: "c".repeat(64)},
  author: "Alex", reason: "Tabellenfortsetzung auf der nächsten Seite geprüft",
  profileRefs: [{id: "profile-x", version: 3}]
};

async function temporaryFile(t, name = "knowledge.json") {
  const directory = await mkdtemp(join(tmpdir(), "pgb-light-knowledge-"));
  t.after(() => rm(directory, {recursive: true, force: true}));
  return join(directory, name);
}

function review(store, record, action, changes = {}) {
  return store.review({id: record.id, expectedVersion: record.version, action, actor: "Lichttechnik", confirmed: true, ...changes});
}

test("restarts with only eligible active knowledge and isolates exact model, firmware and mode", async t => {
  const file = await temporaryFile(t);
  let store = createLocalKnowledge({file});
  const draft = await store.save(correction);
  assert.deepEqual(await store.retrieve(scope), {matches: [], conflicts: []});
  assert.equal((await store.list()).counts.draft, 1);
  await assert.rejects(review(store, draft, "approve", {confirmed: false}), {status: 400});
  const approved = await review(store, draft, "approve");
  store = createLocalKnowledge({file});
  const matches = (await store.retrieve({...scope, manufacturer: "BÜHNENLICHT", mode: " 18   ch "})).matches;
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, approved.id);
  assert.equal(matches[0].version, 2);
  assert.equal(matches[0].original, correction.original);
  assert.equal(matches[0].modelVersion, correction.modelVersion);
  assert.equal(matches[0].proposal, correction.proposal);
  assert.equal(matches[0].author, "Alex");
  assert.equal(matches[0].actor, "Lichttechnik");
  assert.deepEqual(matches[0].source, correction.source);
  assert.deepEqual(matches[0].profileRefs, [{id: "profile-x", version: "3"}]);
  for (const changes of [{model: "Beam 200 Pro"}, {firmware: "2.1"}, {mode: "18CH"}, {firmware: ""}, {manufacturer: "anderer Hersteller"}]) {
    assert.deepEqual(await store.retrieve({...scope, ...changes}), {matches: [], conflicts: []});
  }
  const edit = await store.save({...correction, id: approved.id, expectedVersion: 2, text: "neuer, offener Entwurf"});
  assert.equal((await store.retrieve(scope)).matches[0].text, correction.text);
  const declined = await review(store, edit, "reject");
  assert.equal((await store.retrieve(scope)).matches[0].text, correction.text);
  await assert.rejects(review(store, edit, "archive"), {status: 409});
  const withdrawn = await review(store, declined, "withdraw", {note: "Freigabe zurückgezogen"});
  assert.deepEqual(await createLocalKnowledge({file}).retrieve(scope), {matches: [], conflicts: []});
  assert.equal((await store.list()).counts.withdrawn, 1);
  await review(store, withdrawn, "rollback", {version: approved.version});
  const restored = await createLocalKnowledge({file}).retrieve(scope);
  assert.equal(restored.matches[0].version, 6);
  assert.equal(restored.matches[0].previousVersion, 2);
  assert.equal(restored.matches[0].text, correction.text);
});

test("suppresses disputed values, ranks scoped terms and retains each source version", async t => {
  const file = await temporaryFile(t);
  const store = createLocalKnowledge({file});
  await store.save({...correction, confirmed: true});
  const disputed = await store.save({
    ...correction, text: "0–9 geschlossen; 10–255 offen", source: {...correction.source, name: "Abweichende Tabelle"}, confirmed: true
  });
  const separate = await store.save({...correction, scope: {...scope, firmware: "2.11"}, confirmed: true});
  const differentFocus = await store.save({...correction, name: "Kanal 8", topic: "Kanal 8", text: "0–255 Focus", confirmed: true});
  await store.save({...correction, name: "Kanal 9", topic: "Kanal 9", text: "0–255 Pan", confirmed: true});
  let result = await store.retrieve(scope, {query: "Welcher Kanal regelt den Fokus?"});
  assert.equal(result.matches[0].id, differentFocus.id);
  assert.ok(result.matches.every(entry => entry.topic !== correction.topic));
  assert.deepEqual(result.conflicts[0].sources.map(item => item.source.name), ["Originalhandbuch", "Abweichende Tabelle"]);
  assert.equal((await store.retrieve({...scope, firmware: "2.11"})).matches[0].id, separate.id);
  const filtered = await store.list({...scope, search: "Fokus", source: "Originalhandbuch", group: "Dimmer"});
  assert.equal(filtered.records[0].id, differentFocus.id);
  assert.equal(filtered.counts.conflicts, 1);
  await review(store, disputed, "archive");
  result = await store.retrieve(scope);
  assert.equal(result.conflicts.length, 0);
  assert.ok(result.matches.some(entry => entry.topic === correction.topic));
});

test("checks and merges backups without replacing divergent revisions", async t => {
  const from = createLocalKnowledge({file: await temporaryFile(t, "original.json")});
  const file = await temporaryFile(t, "restore.json");
  let to = createLocalKnowledge({file});
  const record = await from.save({...correction, confirmed: true});
  const backup = await from.export();
  await assert.rejects(to.import({confirmed: false, backup}), {status: 400});
  assert.deepEqual(await to.import({confirmed: true, backup}), {imported: 1});
  assert.deepEqual(await to.import({confirmed: true, backup}), {imported: 0});
  const altered = structuredClone(backup);
  altered.records[0].versions[0].text = "abweichende Historie";
  await assert.rejects(to.import({confirmed: true, backup: altered}), {status: 409});
  assert.equal((await to.retrieve(scope)).matches[0].id, record.id);
  const status = await to.rebuild();
  assert.ok(Date.parse(status.indexedAt));
  assert.ok(Date.parse(status.indexCheck));
  to = createLocalKnowledge({file});
  assert.equal((await to.list()).indexCheck, status.indexCheck);
  assert.equal((await to.retrieve(scope)).matches[0].text, correction.text);
  await review(from, record, "withdraw");
  assert.deepEqual(await to.import({confirmed: true, backup: await from.export()}), {imported: 1});
  assert.deepEqual(await to.import({confirmed: true, backup}), {imported: 0});
  assert.deepEqual(await to.retrieve(scope), {matches: [], conflicts: []});
});

test("requires complete provenance before approval and rejects concurrent stale revisions", async t => {
  const store = createLocalKnowledge({file: await temporaryFile(t)});
  const incomplete = await store.save({...correction, scope: {...scope, mode: ""}});
  await assert.rejects(review(store, incomplete, "approve"), /DMX-Modus/);
  await assert.rejects(store.save({...correction, kind: "profile", confirmed: true, profileRefs: []}), /Profil-ID/);
  const saved = await store.save({...correction, kind: "profile", confirmed: true});
  const outcomes = await Promise.allSettled([
    store.save({...correction, kind: "profile", id: saved.id, expectedVersion: saved.version}),
    review(store, saved, "withdraw")
  ]);
  assert.deepEqual(outcomes.map(outcome => outcome.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(outcomes.find(outcome => outcome.status === "rejected").reason.status, 409);
  assert.equal((await store.list()).counts.profiles, outcomes[0].status === "fulfilled" ? 1 : 0);
});

test("keeps revisions of the same approved profile and mode in one auditable history", async t => {
  const store = createLocalKnowledge({file: await temporaryFile(t)});
  const profile = {...correction, kind: "profile", confirmed: true};
  const first = await store.save(profile);
  assert.deepEqual(await store.save(profile), first);
  await assert.rejects(store.save({...profile, text: "abweichende Belegung derselben Revision"}), {status: 409});
  const next = await store.save({...profile, text: "neue bestätigte Kanalbelegung", profileRefs: [{id: "profile-x", version: 4}]});
  assert.equal(next.id, first.id);
  assert.equal(next.version, 2);
  assert.equal((await store.list()).records[0].versions[0].text, correction.text);
  assert.equal((await store.retrieve(scope)).matches[0].text, "neue bestätigte Kanalbelegung");
});
