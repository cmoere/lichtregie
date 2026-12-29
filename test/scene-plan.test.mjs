import test from "node:test";
import assert from "node:assert/strict";
import {applyLook, can, comparePlans, planFixtures, planIsComplete, readLook, repairScenes, sceneDifferences, scenePlanExport, sceneOutputs} from "../public/scene-plan.mjs";
import {changeLight, newLight, normalizeCues} from "../public/show-model.mjs";
import {genericProfiles, normalizeProfile} from "../public/profile-model.mjs";
import {bindDefinition} from "../public/patch-model.mjs";
import {outputUniverseLevels} from "../public/universe-output.mjs";

const fixture = (id, profileId, extra = {}) => {
  const definition = normalizeProfile({...genericProfiles.find(item => item.id === profileId)});
  return bindDefinition({id, name: `Gerät ${id}`, profile: "custom", profileRef: {id: definition.id, revision: definition.revision, modeId: definition.modes[0].id}, universe: 1, start: 1, channels: [], groups: [], x: 50, y: 50, ...extra}, definition);
};
const simple = (id, profile = "dimmerRgb") => ({id, name: id, profile, channels: [1, 2, 3, 4, null, null, null, null, null], universe: 1, groups: ["Front"], x: 20, y: 30});
const frame = (item, light) => outputUniverseLevels({universes: [{id: 1}], fixtures: [item], lights: [light], master: 100}, 0)[1];

test("Helligkeit und Farbe aus dem Browser kommen bei Geräten mit Profil wirklich in den DMX-Werten an", () => {
  const rgb = fixture("a", "generic-rgb");
  assert.deepEqual(frame(rgb, applyLook(newLight(), rgb, {level: 100, color: "#ff8000"})).slice(0, 3), [255, 128, 0]);
  assert.deepEqual(frame(rgb, applyLook(applyLook(newLight(), rgb, {color: "#ff8000", level: 100}), rgb, {level: 50})).slice(0, 3), [128, 64, 0], "ohne Dimmer wird über die Farbe gedimmt");
  const par = fixture("b", "generic-dimmer-rgb");
  const names = par.definition.modes[0].channels.map(channel => channel.function);
  const values = frame(par, applyLook(newLight(), par, {level: 50, color: "#00ff00"}));
  assert.equal(values[names.indexOf("dimmer")], 128);
  assert.equal(values[names.indexOf("green")], 255);
  assert.equal(values[names.indexOf("red")], 0);
  // A light that is only switched on gets its stored colour and is not left black.
  assert.equal(Math.max(...["red", "green", "blue"].map(name => frame(par, applyLook(newLight(), par, {level: 80}))[names.indexOf(name)])), 255);
});

test("Werte lesen ergibt, was eingestellt wurde; andere Kanäle bleiben", () => {
  for (const id of ["generic-rgb", "generic-rgbw", "generic-dimmer-rgb", "generic-dimmer-rgbw", "generic-rgb-pixels", "generic-moving-wash-14"]) {
    const item = fixture("a", id);
    assert.ok(can(item, "level") && can(item, "color"), id);
    const light = applyLook(newLight(), item, {level: 60, color: "#ff0000"});
    assert.deepEqual([readLook(light, item).level, readLook(light, item).color, readLook(light, item).mixed], [60, "#ff0000", false], id);
    assert.equal(readLook(applyLook(light, item, {level: 0}), item).level, 0, id);
    const back = applyLook(applyLook(light, item, {level: 0}), item, {level: 40});
    assert.deepEqual([readLook(back, item).level, readLook(back, item).color], [40, "#ff0000"], `${id}: Farbe bleibt beim Ausblenden erhalten`);
  }
  const head = fixture("h", "generic-moving-spot-11");
  const pan = head.definition.modes[0].channels.find(channel => channel.function === "pan");
  const light = changeLight(newLight(), head, {pan: 25});
  assert.equal(applyLook(light, head, {level: 70}).values[pan.id], light.values[pan.id]);
  assert.equal(light.level, 0, "die Vorlage wird nicht verändert");
});

test("Bunte Segmente behalten ihre Farben beim Dimmen", () => {
  const bar = fixture("p", "generic-rgb-pixels");
  const light = {...newLight(), values: Object.fromEntries(bar.definition.modes[0].channels.map((channel, index) => [channel.id, index % 4 === 0 ? 200 : 0]))};
  const before = frame(bar, light).slice(0, 12), after = frame(bar, applyLook(light, bar, {level: Math.round(200 / 255 * 100 / 2)})).slice(0, 12);
  assert.ok(readLook(light, bar).mixed);
  before.forEach((value, index) => assert.ok(Math.abs(after[index] - value / 2) <= 2, `${index}: ${value} → ${after[index]}`));
});

test("Hochgeladener Plan enthält Gruppen, Raum und Profile und ergibt dieselbe Vorschau", () => {
  const fixtures = [fixture("a", "generic-rgb", {groups: ["Bühne"]}), simple("b"), fixture("p", "generic-rgb-pixels")];
  const lights = [applyLook(newLight(), fixtures[0], {level: 100, color: "#0000ff"}), {...newLight(), level: 50, color: "#ff0000"}, applyLook(newLight(), fixtures[2], {level: 100, color: "#00ff00"})];
  const plan = JSON.parse(JSON.stringify(scenePlanExport({fixtures, scenes: [{name: "S", fade: 1, lights}], projectName: "T", room: {width: 10, depth: 8, height: 5}, typeOf: item => item.definition?.type ?? "led-par"})));
  assert.ok(planIsComplete(plan));
  assert.equal(plan.stage.room.width, 10);
  const restored = planFixtures(plan);
  assert.deepEqual(restored.map(item => item.groups), [["Bühne"], ["Front"], []]);
  const outputs = sceneOutputs(restored, plan.scenes[0].lights);
  assert.deepEqual([outputs.get("a").color, outputs.get("a").level], [[0, 0, 255], 1]);
  assert.deepEqual([outputs.get("b").color, outputs.get("b").level], [[255, 0, 0], 0.5]);
  assert.deepEqual(outputs.get("p").cells[0], [0, 255, 0]);
  // The app still accepts the scenes, and plans from before stay readable.
  assert.ok(normalizeCues(plan.scenes, 3));
  const old = {fixtures: plan.fixtures.map(({groups: _groups, ...item}) => item), scenes: plan.scenes};
  assert.equal(planIsComplete(old), false);
  assert.equal(sceneOutputs(planFixtures(old), old.scenes[0].lights).get("b").level, 0.5);
});

test("Änderungen der früheren Webseite werden beim Übernehmen nachgetragen, eigene Kanalwerte nicht angetastet", () => {
  const fixtures = [fixture("a", "generic-rgb"), fixture("b", "generic-rgb"), fixture("c", "generic-rgb"), fixture("d", "generic-rgb")];
  const lit = applyLook(newLight(), fixtures[0], {level: 100, color: "#ff0000"});
  const local = {scenes: [{name: "S", fade: 1, lights: [lit, lit, newLight(), lit]}], fixtures};
  const changed = {...lit, color: "#00ff00"};
  const fresh = {...newLight(), level: 100, color: "#0000ff"};
  const other = {...applyLook(lit, fixtures[3], {color: "#ffffff"}), color: "#ff0000"};
  const [scene] = repairScenes([{name: "S", fade: 1, lights: [changed, lit, fresh, other]}], fixtures, local);
  assert.deepEqual(scene.lights.map((light, index) => frame(fixtures[index], light).slice(0, 3)), [[0, 255, 0], [255, 0, 0], [0, 0, 255], [255, 255, 255]]);
  assert.equal(repairScenes([{name: "Neu", fade: 1, lights: [newLight()]}], [fixtures[0]])[0].lights[0].values, undefined, "dunkel bleibt dunkel");
});

const scene = (name, level = 0, id) => ({...(id ? {id, revision: 1} : {}), name, fade: 2, lights: [{...newLight(), level}, newLight()]});
const plan = (...scenes) => ({fixtures: [simple("a"), simple("b")], scenes});

test("Zwei Fassungen: getrennte Änderungen bleiben beide erhalten, Überschneidungen werden gefragt", () => {
  const base = plan(scene("A", 10), scene("B", 10), scene("C", 10));
  const mine = plan(scene("A", 50), scene("B", 30), scene("C", 10), scene("Neu", 5));
  const theirs = plan(scene("A", 10), scene("B", 70), scene("C", 90));
  const {rows, merge} = comparePlans(base, mine, theirs);
  assert.deepEqual(rows.map(row => [row.name, row.by]), [["A", "mine"], ["B", "both"], ["C", "theirs"], ["Neu", "mine"]]);
  const levels = value => value.scenes.map(item => [item.name, item.lights[0].level]);
  assert.deepEqual(levels(merge({[rows[1].key]: "theirs"})), [["A", 50], ["B", 70], ["C", 90], ["Neu", 5]]);
  assert.deepEqual(levels(merge({[rows[1].key]: "mine"}))[1], ["B", 30]);
  assert.deepEqual(sceneDifferences(rows[1].theirs, rows[1].mine, theirs.fixtures), [{name: "a", what: "Helligkeit", from: "70 %", to: "30 %"}]);
  assert.equal(comparePlans(base, mine, mine).rows.length, 0);
});

test("Zwei Fassungen: Löschen, Umbenennen, Reihenfolge und geänderte Gerätereihenfolge", () => {
  const base = plan(scene("A", 10, "a1"), scene("B", 10, "b1"), scene("C", 10, "c1"));
  const names = value => value.scenes.map(item => item.name);
  assert.deepEqual(names(comparePlans(base, plan(base.scenes[0], base.scenes[2]), plan(scene("A", 20, "a1"), ...base.scenes.slice(1))).merge()), ["A", "C"]);
  assert.deepEqual(names(comparePlans(base, plan(...[...base.scenes].reverse()), base).merge()), ["C", "B", "A"]);
  assert.deepEqual(names(comparePlans(base, plan({...base.scenes[0], name: "Anfang"}, ...base.scenes.slice(1)), plan(base.scenes[0], scene("Neu"), ...base.scenes.slice(1))).merge()), ["Anfang", "Neu", "B", "C"]);
  const both = comparePlans(base, plan(base.scenes[0], base.scenes[2]), plan(base.scenes[0], scene("B", 99, "b1"), base.scenes[2]));
  assert.deepEqual(both.rows.map(row => [row.by, row.mine]), [["both", null]]);
  assert.deepEqual([names(both.merge({"id:b1": "mine"})), names(both.merge({"id:b1": "theirs"}))], [["A", "C"], ["A", "B", "C"]]);
  // The app added a fixture in front: the own change still belongs to the same fixture.
  const theirs = {fixtures: [simple("neu"), simple("a"), simple("b")], scenes: base.scenes.map(item => ({...item, lights: [{...newLight(), level: 77}, ...item.lights]}))};
  const merged = comparePlans(base, plan(scene("A", 55, "a1"), ...base.scenes.slice(1)), theirs);
  assert.deepEqual(merged.rows.map(row => [row.name, row.by]), [["A", "mine"]]);
  assert.deepEqual(merged.merge().scenes[0].lights.map(light => light.level), [77, 55, 0]);
});

test("Projektkatalog: nur den gewählten Modus übertragen und nach JSON-Rundlauf bearbeiten", () => {
  const device = fixture("a", "generic-rgb");
  const profile = device.definition;
  const key = profile.id + ":" + profile.revision;
  const catalogue = {[key]: {...profile, modes: [{...profile.modes[0], id: "unused"}, ...profile.modes]}};
  const fixtures = [{...device}];
  const plan = JSON.parse(JSON.stringify(scenePlanExport({fixtures, catalogue, scenes: [], typeOf: () => "led-par"})));
  const [saved] = Object.values(plan.profiles);
  assert.deepEqual(saved.modes.map(mode => mode.id), [device.profileRef.modeId]);
  assert.equal(saved.model, profile.model);
  assert.equal(fixtures[0].definition, undefined);
  for (const data of [plan, {...plan, profiles: {}, catalogue}, {...plan, profiles: catalogue}]) {
    assert.ok(planIsComplete(data));
    const [item] = planFixtures(data);
    const light = applyLook(newLight(), item, {level: 100, color: "#00ff00"});
    assert.deepEqual(sceneOutputs([item], [light]).get("a").color, [0, 255, 0]);
  }
});

test("Fehlende oder abweichende Profile bleiben bei Gruppenänderungen unangetastet", () => {
  const device = fixture("a", "generic-rgb");
  const config = {fixtures: [device], scenes: [], typeOf: () => "led-par"};
  const plan = scenePlanExport(config);
  const [key] = Object.keys(plan.profiles);
  for (const change of [{revision: 99}, {id: "other"}, {modes: []}, {modes: null}]) {
    const data = {...plan, profiles: {[key]: {...device.definition, ...change}}};
    assert.equal(planIsComplete(data), false);
    const [item] = planFixtures(data);
    assert.equal(can(item, "color"), false);
    const original = newLight();
    assert.equal(applyLook(original, item, {level: 25}), original);
  }
  assert.throws(() => scenePlanExport({...config, fixtures: [{...device}]}), /DMX-Modus/);
});
