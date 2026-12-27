"use strict";
// Online stage and cable plan, and "Mit PGB Light Software anmelden": storing, waiting changes, hand-over of the sign-in.
const test = require("node:test");
const assert = require("node:assert/strict");
const {createFirebaseWorkspace, relayId} = require("../lib/firebase-workspace.cjs");

const user = {uid: "u1", email: "a@example.test", stsTokenManager: {refreshToken: "geheim", accessToken: "x", expirationTime: 1}};
function cloud(role = "admin") {
  const docs = new Map(), time = {now: Date.now()};
  const client = {uid: "u1", email: user.email, read: async path => structuredClone(docs.get(path) ?? null), close: async () => {}, stamp: () => "stamp", time: ms => ({ms}),
    account: async () => user, write: async (path, data) => { docs.set(path, structuredClone(data)); }, remove: async path => { docs.delete(path); }, list: async () => [],
    roles: async () => ({organization: role, project: "lead"}), observe: (_path, next) => { next(null, true); return () => {}; }, observeLatest: (_path, next) => { next(null); return () => {}; }};
  const service = createFirebaseWorkspace({openClient: async () => client, verifyAccess: async () => {}, now: () => time.now});
  return {docs, time, service, login: () => service.run("login", {organization: "org", project: "show", email: user.email, password: "geheim"})};
}
const room = {width: 10, depth: 8, height: 5};
const table = name => ({kind: "table", name, x: 10, y: 10, width: 10, height: 10});

test("Online-Plan: Änderungen aus dem Web bleiben, bis die App sie geholt hat", async () => {
  const {planCopy, addPlanObject, planChanges, readPlan} = await import("../public/plan-edit.mjs");
  const {service, login, docs} = cloud();
  try {
    await assert.rejects(service.plan.stage(), {status: 401, signIn: true});
    await login();
    assert.deepEqual([(await service.plan.stage()).stage, (await service.plan.stage()).revision], [null, 0]);
    const stage = planCopy({projectName: "Saal", room, overlays: [table("A")]});
    assert.deepEqual(await service.plan.saveStage({revision: 0, stage}), {revision: 1});
    await assert.rejects(service.plan.saveStage({revision: 0, stage}), {status: 409});
    // The scenes are stored next to it and leave the plan alone.
    await service.plan.save({revision: 1, fixtures: [{id: "a"}], scenes: [{name: "S"}], stage});
    const fromWeb = addPlanObject(readPlan((await service.plan.stage()).stage), {kind: "powerSocket", name: "Dose", x: 1, y: 1, width: 1, height: 1});
    const path = "pgbLightV7/org/scenePlan/current", {encodePayload, decodePayload} = require("../lib/firebase-workspace.cjs");
    const content = JSON.parse(decodePayload(docs.get(path)));
    docs.set(path, {...docs.get(path), revision: 3, ...encodePayload(JSON.stringify({...content, stage: fromWeb}))});
    await service.plan.save({revision: 3, fixtures: [], scenes: [], stage});
    const waiting = await service.plan.stage();
    assert.equal(planChanges(readPlan(waiting.sent), readPlan(waiting.stage)).added[0].name, "Dose", "Szenen speichern überschreibt die Web-Änderung nicht");
    await service.plan.saveStage({revision: 4, stage: fromWeb});
    const done = await service.plan.stage();
    assert.equal(planChanges(readPlan(done.sent), readPlan(done.stage)).count, 0);
    await assert.rejects(service.plan.saveStage({revision: 5, stage: {v: 2}}), /ungültig/);
  } finally { await service.close(); }
});

test("Mit PGB Light anmelden: verschlüsselt, nur mit dem Geheimnis lesbar, nach drei Minuten weg", async () => {
  const {openText} = await import("../public/photo-envelope.mjs");
  const {service, login, docs, time} = cloud();
  try {
    await assert.rejects(service.webLogin({page: "kabelplan"}), {status: 401, signIn: true});
    await login();
    await assert.rejects(service.webLogin({page: "../boese"}), {status: 400});
    const {url, expires} = await service.webLogin({page: "kabelplan"});
    const [, page, token] = /^https:\/\/cmoere\.github\.io\/lichtregie\/([a-z]+)\/#pgb=([A-Za-z0-9_-]{43})$/.exec(url);
    assert.equal(page, "kabelplan");
    assert.equal(expires, time.now + 180000);
    const stored = docs.get(`pgbLightRelay/${relayId(token)}`);
    assert.ok(!JSON.stringify([...docs]).includes("geheim") && !JSON.stringify([...docs]).includes(token), "weder Anmeldung noch Geheimnis liegen lesbar in der Cloud");
    assert.ok(stored.open.length <= 20000 && stored.receipt === null);
    const account = JSON.parse(await openText(token, JSON.parse(stored.open).account, "account"));
    assert.deepEqual([account.user.uid, account.organization], ["u1", "org"]);
    await assert.rejects(openText(token, JSON.parse(stored.open).account), "ein Plan-Link kann keine Anmeldung öffnen");
    await assert.rejects(openText("A".repeat(43), JSON.parse(stored.open).account, "account"));
    assert.notEqual((await service.webLogin({page: "szenenplan"})).url.split("=")[1], token);
    time.now += 181000;
    await service.relay.poll();
    assert.equal([...docs.keys()].filter(path => path.startsWith("pgbLightRelay/")).length, 0, "nicht benutzte Anmeldungen werden gelöscht");
  } finally { await service.close(); }
});

test("Ein Konto mit Leserecht gibt keine Anmeldung weiter und lädt nichts hoch", async () => {
  const {service, login, docs} = cloud("viewer");
  try {
    await login();
    await assert.rejects(service.webLogin({page: "kabelplan"}), {status: 403});
    await assert.rejects(service.plan.saveStage({revision: 0, stage: {}}), {status: 403});
    assert.equal(docs.size, 0);
  } finally { await service.close(); }
});

test("Zwei Personen ändern den Plan gleichzeitig", async () => {
  const {planCopy, addPlanObject, editPlan, removePlanObject, rebasePlan, withCables, planChanges, mergePlan, mergedObjects} = await import("../public/plan-edit.mjs");
  const fixtures = ["a", "b"].map((id, index) => ({id, name: id.toUpperCase(), type: "par", x: 20 + index * 20, y: 20, universe: 1}));
  const base = JSON.parse(JSON.stringify(planCopy({room, fixtures, overlays: [table("A"), table("B")]})));
  const cable = {id: "k1", type: "dmx", name: "D1", from: "f:a", to: "f:b", points: []};
  const theirs = withCables(addPlanObject(editPlan(base, "f:a", {cx: 1}), table("Neu 1")), {cables: [cable], reserve: 10});
  const mine = addPlanObject(removePlanObject(editPlan(editPlan(base, "f:a", {cx: 5}), "f:b", {cx: 6}), 0), table("Neu 2"));
  const {plan, skipped} = rebasePlan(theirs, base, mine);
  assert.deepEqual(plan.fixtures.map(item => item.x), [10, 60], "A bleibt wie bei der anderen Person, B wie bei mir");
  assert.deepEqual(skipped, ["A"]);
  assert.deepEqual(plan.overlays.map(item => item?.name ?? null), [null, "B", "Neu 1", "Neu 2"]);
  assert.equal(plan.cablePlan.cables.length, 1);
  assert.throws(() => rebasePlan({...theirs, room: {...room, width: 12}}, base, mine), /Raummaße/);
  // The app takes all of it over in one go.
  const project = {fixtures, overlays: base.overlays, aimTargets: []}, merged = mergePlan(project, planChanges(base, JSON.parse(JSON.stringify(plan))));
  const objects = mergedObjects(project, merged);
  assert.deepEqual([objects.overlays.map(item => item.name), objects.cablePlan.cables[0].name, merged.skipped], [["B", "Neu 1", "Neu 2"], "D1", []]);
});
