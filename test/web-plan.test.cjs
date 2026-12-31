"use strict";
// Online stage and cable plan, and "Mit PGB Light Software anmelden": storing, waiting changes, hand-over of the sign-in.
const test = require("node:test");
const assert = require("node:assert/strict");
const {createFirebaseWorkspace, relayId} = require("../lib/firebase-workspace.cjs");

const user = {uid: "u1", email: "a@example.test", stsTokenManager: {refreshToken: "geheim", accessToken: "x", expirationTime: 1}};
function cloud(role = "admin", docs = new Map()) {
  const time = {now: Date.now()}, signIns = [];
  const client = {uid: "u1", email: user.email, read: async path => structuredClone(docs.get(path) ?? null), close: async () => {}, stamp: () => "stamp", time: ms => ({ms}),
    account: async () => user, write: async (path, data) => { docs.set(path, structuredClone(data)); }, remove: async path => { docs.delete(path); }, list: async path => [...docs].filter(([key]) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes("/")).map(([key, value]) => ({id: key.split("/").at(-1), ...value})),
    batch: async entries => { for (const [path, data] of entries) { if (data === null) docs.delete(path); else { if (docs.has(path)) throw Object.assign(Error("rules"), {code: "permission-denied"}); docs.set(path, structuredClone(data)); } } },
    roles: async () => ({organization: role, project: "lead"}), observe: (_path, next) => { next(null, true); return () => {}; }, observeLatest: (_path, next) => { next(null); return () => {}; }};
  const service = createFirebaseWorkspace({openClient: async credentials => { signIns.push(credentials.email); return client; }, verifyAccess: async () => {}, now: () => time.now, readEntry: async path => docs.get(path)?.open ?? null});
  return {docs, time, service, signIns, login: (email = user.email) => service.run("login", {organization: "org", project: "show", email, password: "geheim"})};
}
const room = {width: 10, depth: 8, height: 5};
const table = name => ({kind: "table", name, x: 10, y: 10, width: 10, height: 10});

test("Neue Web-Geräte kommen ohne DMX-Patch an und behalten ihre Kabel und Fotos", async () => {
  const {addPlanFixture, editPlan, planChanges, planCopy, mergePlan, mergedObjects, rebasePlan, readPlan, unpatchedPlanFixture, withCables} = await import("../public/plan-edit.mjs");
  const {addCable, emptyPlan, changeCable} = await import("../public/cable-plan.mjs");
  const photo = {src: "data:image/jpeg;base64,/9j/2Q==", caption: "Typenschild"};
  const socket = {...table("Dose"), kind: "powerSocket", id: "s1"};
  const base = planCopy({room, overlays: [socket]});
  const mine = editPlan(addPlanFixture(base, {id: "web-1", name: "Saallicht", profile: "rgb", address: "U1.1"}), "f:web-1", {photos: [photo]});
  const cable = addCable(emptyPlan(), {type: "power", from: "o:s1", to: "f:web-1", id: "k1"});
  const saved = readPlan(withCables(mine, changeCable(cable, "k1", {photos: [photo]})));
  const {plan, skipped} = rebasePlan({...base, overlays: [...base.overlays, table("Neu")]}, base, saved);
  assert.deepEqual(skipped, []);
  const project = {fixtures: [], overlays: [socket], aimTargets: []};
  const merged = mergePlan(project, planChanges(base, plan));
  const fixture = unpatchedPlanFixture(merged.addedFixtures[0]);
  assert.deepEqual([fixture.name, fixture.channels.filter(Boolean), fixture.photos], ["Saallicht", [], [photo]]);
  const result = mergedObjects({...project, fixtures: [fixture]}, merged);
  assert.deepEqual(result.cablePlan.cables[0].photos, [photo]);
});

test("Planfotos sind begrenzt und bleiben bei der Bearbeitung über einen QR-Link erhalten", async () => {
  const {editPlan, mergePlan, planChanges, planCopy, planWithoutPhotos} = await import("../public/plan-edit.mjs");
  const {normalizePlanPhotos} = await import("../public/plan-photos.mjs");
  const photo = {src: "data:image/jpeg;base64,/9j/2Q==", caption: "Stecker"};
  assert.equal(normalizePlanPhotos(Array(16).fill(photo)).length, 15);
  assert.deepEqual(normalizePlanPhotos([{src:"https://example.test/a.jpg"}, {src:"data:image/jpeg;base64,"+"a".repeat(24000)}]), []);
  const fixture = {id: "a", name: "A", x: 20, y: 20, photos: [photo]};
  const project = {room, fixtures: [fixture], overlays: [{...table("A"), photos: [photo]}]};
  const base = planWithoutPhotos(planCopy(project));
  const mine = editPlan(editPlan(base, "f:a", {cx: 5}), "o:0", {cx: 5});
  const merged = mergePlan(project, planChanges(base, mine), {includePhotos: false});
  assert.deepEqual(merged.skipped, []);
  assert.deepEqual([merged.fixtures[0].to.photos, merged.overlays[0].to.photos], [[photo], [photo]]);
});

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

test("Anmelden mit Benutzername: anlegen, benutzen, ändern, doppelte ablehnen", async () => {
  const {cleanLoginName} = await import("../public/login-name.mjs");
  assert.deepEqual(["Corbin", " jörg.m ", "a", "zwei worte", "x@y.de", "-kurz", "<b>"].map(cleanLoginName), ["corbin", "jörg.m", "", "", "", "", ""]);
  const {service, login, docs, signIns} = cloud();
  docs.set("pgbLightV7/org/members/u2", {role: "viewer", email: "leser@example.test"});
  docs.set("pgbLightV7/org/members/u3", {role: "viewer"});
  try {
    const {token, loginName} = await login();
    assert.equal(loginName, "");
    assert.deepEqual(await service.run("set-login-name", {token, name: "Corbin"}), {uid: "u1", loginName: "corbin"});
    assert.equal((await service.run("status", {token})).loginName, "corbin");
    assert.equal((await login("CORBIN")).loginName, "corbin", "Groß- und Kleinschreibung ist egal");
    assert.deepEqual(signIns, [user.email, user.email], "Firebase bekommt immer die E-Mail-Adresse");
    await assert.rejects(login("unbekannt"), {status: 401, message: /Anmeldung fehlgeschlagen/});
    await assert.rejects(login("zwei worte"), {status: 401});
    await assert.rejects(service.run("login", {organization: "andere", project: "show", email: "corbin", password: "geheim"}), {status: 401});
    await assert.rejects(service.run("set-login-name", {token, uid: "u2", name: "corbin"}), {status: 409, message: /schon vergeben/});
    await assert.rejects(service.run("set-login-name", {token, uid: "u3", name: "ohne.mail"}), {status: 409});
    await assert.rejects(service.run("set-login-name", {token, name: "a b"}), {status: 400});
    await service.run("set-login-name", {token, uid: "u2", name: "leser"});
    assert.deepEqual((await service.run("members", {token})).organization.map(item => [item.uid, item.loginName]), [["u2", "leser"], ["u3", ""]]);
    await service.run("set-login-name", {token, name: "corbin.m"});
    await assert.rejects(login("corbin"), {status: 401}, "der alte Name gilt nicht mehr");
    await login("corbin.m");
    await service.run("set-role", {token, level: "organization", uid: "u2", role: null});
    await assert.rejects(login("leser"), {status: 401}, "mit dem Mitglied verschwindet sein Benutzername");
    await service.run("set-login-name", {token, name: ""});
    assert.equal([...docs.keys()].filter(path => path.startsWith("pgbLightRelay/")).length, 0);
    assert.ok(![...docs.values()].some(value => JSON.stringify(value).includes("geheim")));
  } finally { await service.close(); }
  const other = cloud("viewer", docs);
  try {
    const {token} = await other.login();
    await assert.rejects(other.service.run("set-login-name", {token, name: "leser"}), {status: 403});
  } finally { await other.service.close(); }
});

test("Online-Plan behält unabhängige Änderungen an Leistung und Reserve bei", async () => {
  const {planCopy, rebasePlan, withCables} = await import("../public/plan-edit.mjs");
  const fixtures = ["a","b"].map((id,index)=>({id,name:id,type:"par",x:20+index*20,y:20}));
  const base = planCopy({room,fixtures,overlays:[],cablePlan:{reserve:10,cables:[],watts:{"f:a":10,"f:b":20}}});
  const theirs = withCables(base,{...base.cablePlan,reserve:15,watts:{"f:a":11,"f:b":20}});
  const mine = withCables(base,{...base.cablePlan,watts:{"f:a":12,"f:b":21}});
  const {plan,skipped} = rebasePlan(theirs,base,mine);
  assert.deepEqual(plan.cablePlan.watts,{"f:a":11,"f:b":21});
  assert.equal(plan.cablePlan.reserve,15);
  assert.deepEqual(skipped,["Leistung · f:a"]);
});
