import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mergeLearned, planUpToDate, sameLearned, sharedItem, withLearned} from "../public/ai-shared.mjs";
import {createLearning} from "../public/ai-learn.mjs";

const {createFirebaseWorkspace, encodePayload, decodePayload} = createRequire(import.meta.url)("../lib/firebase-workspace.cjs");
const item = (id, question, text, at, rest = {}) => ({id, kind: "fact", question, text, scope: "projekt:a", at, ...rest});

test("Gelerntes zusammenführen: das Neueste gilt, Gelöschtes bleibt gelöscht, Reihenfolge egal", () => {
  const a = {items: [item("a1", "Wie hell?", "alt", 1), item("a2", "Wo?", "links", 2)]}, b = {items: [item("b1", "wie hell", "neu", 5)], gone: [{id: "a2", at: 4}]};
  const merged = mergeLearned(a, b);
  assert.deepEqual(merged.items.map(({text}) => text), ["neu"]);
  assert.ok(sameLearned(merged, mergeLearned(b, a)));
  assert.ok(sameLearned(merged, mergeLearned(merged, a, b)));
  assert.equal(sharedItem({id: "s", kind: "style", question: "", text: "short"}), null, "persönliche Wünsche werden nicht geteilt");
  assert.equal(sharedItem({id: "../x", kind: "fact", question: "a", text: "b"}), null);
  assert.deepEqual(mergeLearned(null, {items: "x", gone: 5}), {items: [], gone: []});
});

test("Online-Plan gilt weiter, wenn nur Gelerntes dazukam", () => {
  let content = {scenes: []}, revision = 4;
  content = withLearned(content, revision, {items: [], gone: []}); revision++;
  content = withLearned(content, revision, {items: [], gone: []}); revision++;
  assert.deepEqual([4, 5, 6].map(known => planUpToDate(content, revision, known)), [true, true, true]);
  assert.deepEqual([3, 7, null, undefined].map(known => planUpToDate(content, revision, known)), [false, false, false, false]);
  // Then somebody saved the plan itself.
  assert.equal(planUpToDate(content, 7, 6), false);
  assert.equal(withLearned(content, 7, {items: [], gone: []}).ai.since, 7);
});

function workspace(docs, role) {
  let shield = 0;
  const client = {uid: "u1", email: "a@example.test", read: async path => structuredClone(docs.get(path) ?? null), close: async () => {}, stamp: () => "stamp", time: ms => ({ms}), account: async () => ({}), remove: async () => {}, list: async () => [], batch: async () => {},
    write: async (path, data) => { if (shield) { shield--; docs.set(path, {...docs.get(path), revision: docs.get(path).revision + 1}); } if (data.revision !== (docs.get(path)?.revision ?? 0) + 1) throw Error("rules"); docs.set(path, structuredClone(data)); },
    roles: async () => ({organization: role, project: "lead"}), observe: (_path, next) => { next(null, true); return () => {}; }, observeLatest: (_path, next) => { next(null); return () => {}; }};
  const service = createFirebaseWorkspace({openClient: async () => client, verifyAccess: async () => {}, readEntry: async () => null});
  return {service, login: () => service.run("login", {organization: "org", project: "show", email: "a@example.test", password: "x"}), busy(times) { shield = times; }};
}

test("Cloud: zwei Computer lernen voneinander, Szenen und Bühnenplan bleiben unberührt", async () => {
  const docs = new Map(), path = "pgbLightV7/org/scenePlan/current", one = workspace(docs, "admin"), two = workspace(docs, "editor"), guest = workspace(docs, "viewer");
  const memory = () => { let value = null; return createLearning({read: () => value, write: next => { value = next; }}); };
  const first = memory(), second = memory();
  try {
    assert.deepEqual(await one.service.plan.learned(first.shared()), {signedIn: false});
    await one.login(); await two.login(); await guest.login();
    await one.service.plan.save({revision: 0, fixtures: [], scenes: [{name: "S"}]});
    first.add({kind: "meaning", question: "Mach es knuffig", text: "Mach Predigt wärmer"});
    first.add({kind: "style", text: "short"});
    first.join(await one.service.plan.learned(first.shared()));
    const fromCloud = await two.service.plan.learned(second.shared());
    assert.equal(fromCloud.organization, "org");
    assert.equal(second.join(fromCloud), true);
    assert.equal(second.meaning("Mach es bitte knuffig"), "Mach Predigt wärmer");
    assert.equal(second.style, "", "kurz oder lang bleibt persönlich");
    // Nothing new: nothing is written.
    const before = docs.get(path).revision;
    await two.service.plan.learned(second.shared());
    assert.equal(docs.get(path).revision, before);
    // The scene plan that was opened before can still be saved and keeps what was learned.
    assert.deepEqual(await one.service.plan.save({revision: 1, fixtures: [], scenes: [{name: "T"}]}), {revision: before + 1});
    const content = JSON.parse(decodePayload(docs.get(path)));
    assert.equal(content.scenes[0].name, "T");
    assert.equal(content.ai.items.length, 1);
    await assert.rejects(one.service.plan.save({revision: 1, fixtures: [], scenes: []}), {status: 409});
    // Deleted on one computer, gone on the other. Somebody saves in the same moment.
    second.remove(second.items()[0].id);
    two.busy(1);
    assert.equal((await two.service.plan.learned(second.shared())).stored, true);
    first.join(await one.service.plan.learned(first.shared()));
    assert.equal(first.meaning("Mach es knuffig"), null);
    assert.equal(first.style, "short");
    // Who may only read gets the list and stores nothing.
    const revision = docs.get(path).revision;
    assert.equal((await guest.service.plan.learned({items: [item("g1", "Frage", "Antwort", 9)]})).stored, false);
    assert.equal(docs.get(path).revision, revision);
  } finally { for (const {service} of [one, two, guest]) await service.close(); }
  assert.ok(encodePayload("{}").payload);
});
