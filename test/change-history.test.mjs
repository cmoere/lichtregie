import assert from "node:assert/strict";
import {mkdtempSync, rmSync} from "node:fs";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {cleanPlanHistory, createChangeTracker, describeChanges, extendPlanHistory, historyDays} from "../public/change-log.mjs";
import {describeRequest, libraryChanges, watchSettings} from "../public/change-watch.mjs";
import {changeText, historyCsv} from "../public/history.mjs";

const require = createRequire(import.meta.url), {createChangeHistory, retention} = require("../lib/change-history.cjs"), {openInventory} = require("../lib/inventory-store.cjs");
const day = 86400000, room = {width: 10, depth: 10, height: 5};
const project = () => ({version: 2, projectName: "Test", room, master: 100, blackout: false, active: -1, lights: [{level: 0}], fixtures: [{id: "a", name: "PAR 1", x: 10, y: 10, universe: 1, start: 1}, {id: "b", name: "PAR 2", x: 20, y: 10, universe: 1, start: 9}],
  overlays: [{kind: "truss", name: "", x: 0, y: 0, width: 10, height: 3}, {kind: "powerSocket", id: "s", name: "Dose links", x: 0, y: 50, width: 1, height: 1}], universes: [{id: 1, name: "Universum 1", kind: "virtual"}], catalogue: {}, cues: [], presets: [],
  cablePlan: {reserve: 10, cables: [{id: "k", type: "power", name: "S1", from: "o:s", to: "f:a", points: []}]},
  lightkey: {format: 1, fixtures: {X1: {name: "PAR 1"}}, presets: {P1: {name: "Rot", fixtures: {X1: {segments: [{intensity: 1, color: [1, 0, 0]}]}}}}, cues: {C1: {name: "Predigt", items: [{kind: "preset", id: "P1"}], fadeIn: 1}}, pages: [{id: "G", name: "Seite 1", items: [{kind: "button", id: "B1", cue: "C1", rect: {x: 0, y: 0}}]}]}});
const edit = change => { const next = structuredClone(project()); change(next); return describeChanges(project(), next); };
const lines = list => list.map(({message, changes}) => [message, ...changes.map(changeText)].join(" | "));

test("Jede Änderung im Projekt wird mit altem und neuem Wert benannt", () => {
  assert.deepEqual(lines(edit(next => { next.fixtures[0].x = 30; next.fixtures[0].name = "Front"; next.fixtures[0].start = 17; })), ["Gerät geändert: Front | Name: PAR 1 → Front | Position: 1 / 1 m → 3 / 1 m | DMX-Adresse: 1 → 17"]);
  assert.deepEqual(lines(edit(next => { next.fixtures.pop(); next.fixtures.push({id: "c", name: "Neu", x: 5, y: 5}); })), ["Gerät hinzugefügt: Neu", "Gerät gelöscht: PAR 2"]);
  assert.deepEqual(lines(edit(next => { next.overlays.shift(); })), ["Objekt gelöscht: Traverse"], "die übrigen Objekte rutschen nur nach");
  assert.deepEqual(lines(edit(next => { next.cablePlan.cables[0].to = "f:b"; next.cablePlan.watts = {"f:a": 60}; })), ["Kabel geändert: S1 (Strom, Dose links → PAR 2) | Nach: PAR 1 → PAR 2", "Angaben zu Strom und festen Kabeln geändert | Leistung (W) › PAR 1: – → 60"]);
  assert.deepEqual(lines(edit(next => { next.lightkey.presets.P1.fixtures.X1.segments[0].color = [0, 0, 1]; next.lightkey.cues.C1.fadeIn = 2.5; next.lightkey.pages[0].items[0].rect.x = 40; })),
    ["Preset geändert: Rot | Geräte › PAR 1 › Farbe: #ff0000 → #0000ff", "Cue geändert: Predigt | Einblenden (s): 1 → 2,5", "Seite geändert: Seite 1 | Inhalt › Predigt › Lage auf der Seite › Position X: 0 → 40"]);
  assert.deepEqual(lines(edit(next => { next.projectName = "Anders"; next.unbekannt = {wert: 1}; })), ["Projektname geändert | Wert: Test → Anders", "unbekannt geändert | wert: – → 1"], "auch Teile, die es heute noch nicht gibt");
  assert.deepEqual(edit(next => { next.master = 20; next.blackout = true; next.active = 3; next.lights[0].level = 99; }), [], "Bedienen am Pult ist keine Änderung am Projekt");
  const many = edit(next => { next.fixtures.push(...Array.from({length: 30}, (_, index) => ({id: `n${index}`, name: `N${index}`, x: 1, y: 1}))); });
  assert.deepEqual([many.length, many[0].message, many[0].changes.length], [1, "30 Geräte hinzugefügt", 30]);
});

test("Der Wächter fasst Ziehen zusammen, sichert den Stand davor und trennt Projekte", () => {
  let open = project(), id = "eins", time = 1e9;
  const records = [], kept = [], tracker = createChangeTracker({read: () => ({id, name: open.projectName, project: open}), record: entry => records.push(entry), keep: entry => { kept.push(entry); }, now: () => time});
  tracker.reset();
  for (let x = 11; x < 40; x++) open.fixtures[0].x = x;
  tracker.touch(); tracker.flush();
  assert.deepEqual([records.length, kept.length, JSON.parse(kept[0].json).fixtures[0].x], [1, 1, 10]);
  time += 60000; open.fixtures[0].x = 50; tracker.flush();
  assert.equal(kept.length, 1, "höchstens alle fünf Minuten");
  time += 300000; open.fixtures[0].x = 60; tracker.flush();
  assert.equal(JSON.parse(kept[1].json).fixtures[0].x, 50);
  tracker.finish();
  assert.equal(JSON.parse(kept[2].json).fixtures[0].x, 60, "vor dem Wechsel auch der letzte Stand");
  open = {...project(), projectName: "Zwei", fixtures: []}; id = "zwei"; tracker.reset(); tracker.flush(); tracker.finish();
  assert.deepEqual([records.length, kept.length], [3, 3], "ein anderes Projekt ist keine Änderung");
});

test("180 Tage auf der Festplatte: suchen, filtern, nichts doppelt, Altes verschwindet", () => {
  const folder = mkdtempSync(join(tmpdir(), "historie-"));
  let now = Date.UTC(2026, 11, 27, 12);
  const path = join(folder, "h.sqlite"), open = () => createChangeHistory(path, {clock: () => now});
  let store = open();
  try {
    assert.equal(retention, historyDays * day);
    const entry = (id, age, rest = {}) => ({id: `eintrag-${id}`, at: now - age * day, who: "Corbin", level: "change", area: "Geräte", message: `Gerät geändert: Nr-${id}`, changes: [{label: "Name", from: "Alt", to: id}], ...rest});
    assert.deepEqual(store.run("add", {entries: [entry("a", 0), entry("b", 179), entry("c", 181), {id: "x"}, entry("d", 1, {who: "Anna", area: "Musik", level: "error"})]}), {added: 3});
    store.run("add", {entries: [entry("a", 0, {count: 3})]});
    const all = store.run("list", {});
    assert.deepEqual([all.total, all.entries.map(({id}) => id), all.entries[0].count, all.people], [3, ["eintrag-a", "eintrag-d", "eintrag-b"], 3, ["Anna", "Corbin"]]);
    assert.deepEqual([store.run("list", {query: "alt NR-B"}).total, store.run("list", {area: "Musik"}).total, store.run("list", {who: "Corbin", level: "change", limit: 1}).entries.length, store.run("list", {from: now - 2 * day}).total], [1, 1, 1, 2]);
    assert.equal(store.run("list", {query: "%' OR 1=1"}).total, 0);
    store.close(); now += 2 * day; store = open();
    assert.deepEqual(store.run("list", {}).entries.map(({id}) => id), ["eintrag-a", "eintrag-d"], "nach dem Neustart noch da, nach 180 Tagen weg");
    assert.throws(() => store.run("clear", {}), /Unbekannte Aktion/);
    assert.match(historyCsv(store.run("list", {}).entries), /Name: Alt → a/);
  } finally { store.close(); rmSync(folder, {recursive: true, force: true}); }
});

test("Frühere Projektstände: gleiche nur einmal, später ausgedünnt, vollständig zurück", () => {
  const folder = mkdtempSync(join(tmpdir(), "stand-"));
  let now = Date.UTC(2026, 0, 1, 12);
  const store = createChangeHistory(join(folder, "h.sqlite"), {clock: () => now});
  try {
    const put = x => { const value = project(); value.fixtures[0].x = x; return store.run("keep", {project: "eins", name: "Test", who: "Corbin", json: JSON.stringify(value)}); };
    const first = put(1);
    assert.equal(put(1).id, first.id);
    for (let index = 0; index < 24; index++) { now += 10 * 60000; put(10 + index); }
    assert.equal(store.run("versions", {project: "eins"}).versions.length, 25);
    now += 8 * day; store.purge();
    const hourly = store.run("versions", {}).versions;
    assert.ok(hourly.length >= 4 && hourly.length <= 6, String(hourly.length));
    assert.equal(store.run("version", {id: hourly[0].id}).project.fixtures[0].x, 33, "der letzte Stand bleibt");
    now += 30 * day; store.purge();
    assert.equal(store.run("versions", {}).versions.length, 1);
    now += 180 * day; store.purge();
    assert.equal(store.run("versions", {}).versions.length, 0);
    assert.throws(() => store.run("keep", {project: "eins", json: "{}"}), /ungültig/);
    assert.throws(() => store.run("version", {id: "weg"}), /nicht mehr/);
  } finally { store.close(); rmSync(folder, {recursive: true, force: true}); }
});

test("Einstellungen, Gerätebibliothek und Vorgänge außerhalb des Projekts, ohne Passwörter", () => {
  const data = new Map([["lichtregie-appearance", "dark"], ["pgb-anderes", "1"]]), storage = {get length() { return data.size; }, key: index => [...data.keys()][index], getItem: key => data.get(key) ?? null}, seen = [];
  const watch = watchSettings({record: entry => seen.push(entry), storage});
  data.set("lichtregie-appearance", "light"); data.set("pgb-anderes", "2"); data.set("pgb-light-keyboard-v1:x", JSON.stringify({go: "Space"}));
  watch.check(); watch.check(); watch.stop();
  assert.deepEqual(lines(seen), ["Einstellung geändert: Darstellung (hell oder dunkel) | Wert: Dunkel → Hell", "Einstellung geändert: Tastenkürzel | go: – → Space"]);
  const library = (...list) => JSON.stringify({entries: list.map(([id, revision]) => ({profile: {id, revision, manufacturer: "Eurolite", model: id}}))});
  assert.deepEqual(libraryChanges(library(["a", 1], ["b", 1]), library(["a", 1], ["a", 2])).map(({message}) => message), ["Geräteprofil gespeichert: Eurolite a (Revision 2)", "Geräteprofil gelöscht: Eurolite b"]);
  const labelOf = () => "DMX3-0001 · Kabel";
  assert.equal(describeRequest("/inventory", {action: "edit", body: {id: "x"}}, {id: "x"}, {labelOf}).message, "Inventar, bearbeitet: DMX3-0001 · Kabel");
  assert.equal(describeRequest("/inventory", {action: "create"}, [1, 2, 3, 4].map(number => ({label: `P0${number}`}))).message, "Inventar, angelegt: P01 bis P04");
  for (const action of ["snapshot", "ops-loan-create", "auth-create", "auth-login"]) assert.equal(describeRequest("/inventory", {action, body: {}}, {}), null);
  assert.ok(!JSON.stringify(describeRequest("/app-lock", {action: "configure", password: "geheim"}, {})).includes("geheim"));
});

test("Der Online-Plan trägt seine Historie mit: Person, Web oder App, höchstens 180 Tage", () => {
  const now = Date.UTC(2026, 11, 27), stage = {room, fixtures: [{id: "a", name: "PAR 1", x: 10, y: 10}], overlays: [], targets: []}, lights = [{level: 0, color: "#ffffff"}];
  const before = {fixtures: [{id: "a", name: "PAR 1"}], scenes: [{id: "s", name: "Predigt", revision: 1, lights}], stage, history: [{id: "alt-aaaaaa", at: now - 181 * day, who: "x", message: "alt"}, {id: "neu-bbbbbb", at: now - day, who: "Anna", source: "web", message: "Gerät geändert: PAR 1"}]};
  const after = structuredClone(before); after.stage.fixtures[0].x = 50; after.scenes[0].lights[0].level = 80; after.scenes[0].revision = 2;
  const list = extendPlanHistory(before, after, {who: "technik@example.org", source: "web", at: now});
  assert.deepEqual(list.map(({who, source, message, changes}) => [who, source, message, changes.map(changeText).join()]), [["technik@example.org", "web", "Gerät geändert: PAR 1", "Position: 1 / 1 m → 5 / 1 m"], ["technik@example.org", "web", "Szene geändert: Predigt", "Licht › PAR 1 › Pegel: 0 → 80"], ["Anna", "web", "Gerät geändert: PAR 1", ""]]);
  assert.deepEqual(extendPlanHistory(before, structuredClone(before), {who: "x", source: "app", at: now}).length, 1, "gleicher Plan, kein Eintrag");
  assert.equal(extendPlanHistory({scenes: [], fixtures: []}, {scenes: [], fixtures: [], stage}, {who: "x", source: "app", at: now})[0].message, "Plan ins Web hochgeladen");
  assert.deepEqual(cleanPlanHistory([{id: "<b>", at: now, message: "x"}, null, {id: "gut-cccccc", at: now, who: "a".repeat(500), message: "y", changes: "nein"}], now).map(({who, changes}) => [who.length, changes]), [[120, []]]);
});

test("Das Inventar zeigt mehr als 100 Vorgänge, mit altem und neuem Wert", () => {
  const folder = mkdtempSync(join(tmpdir(), "inventar-")), store = openInventory(join(folder, "i.sqlite")), actor = {role: "admin", username: "corbin", legacy: true};
  let number = 0;
  const run = (action, body) => store.apply(action, {...body, request: `r${++number}`}, actor);
  try {
    const [cable] = run("create", {kind: "cable", code: "DMX3", name: "Kabel", signal: "DMX", meters: 5});
    run("edit", {id: cable.id, version: 1, kind: "cable", name: "Kabel lang", signal: "DMX", meters: 10, status: "active"});
    for (let index = 0; index < 120; index++) run("create", {kind: "cable", code: "CAT", name: `Netz ${index}`});
    const first = store.apply("history", {limit: 100}, actor), rest = store.apply("history", {limit: 100, before: first.rows.at(-1).seq}, actor);
    assert.deepEqual([first.rows.length, first.more, rest.rows.length, rest.more], [100, true, 22, false]);
    const changed = store.apply("history", {query: "kabel lang"}, actor).rows;
    assert.deepEqual([changed.length, changed[0].subject, changed[0].changes.filter(({field}) => ["name", "meters", "status"].includes(field)).map(({field, from, to}) => `${field}:${from}→${to}`).sort()], [1, "DMX3-0001", ["meters:5→10", "name:Kabel→Kabel lang", "status:storage→active"]]);
  } finally { store.close(); rmSync(folder, {recursive: true, force: true}); }
});
