import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {aimAngles, headDirection, normalizeMount, normalizeTargets} from "../public/moving-head-geometry.mjs";
import {aimFixture, headReading, movementAxes, savePositionPreset} from "../public/moving-head-aim.mjs";
import {headKindNames, movingHeadSymbol} from "../public/moving-head-symbols.mjs";
import {bindDefinition, defaultUniverses} from "../public/patch-model.mjs";
import {normalizeProfile} from "../public/profile-model.mjs";
import {newLight, restoreProject} from "../public/show-model.mjs";
import {outputUniverseLevels} from "../public/universe-output.mjs";
import {importLightkeyProject} from "../public/lightkey-import.mjs";
import {fixtureBeam, fixtureHeight} from "../public/stage-view.mjs";
import {normalizeRoom, resizeRoom} from "../public/room-model.mjs";
import {demoProject} from "../public/demo-project.mjs";
import {packShow} from "../public/show-project.mjs";
import {localize} from "../public/i18n.mjs";

const channel = (number, fn, extra = {}) => ({id: `c-${fn}`, number, name: fn, function: fn, ...extra});
function head({mode = "fine", invert = false, physical = true, ...extra} = {}) {
  const angle = max => physical ? {physicalMin: 0, physicalMax: max, unit: "°"} : {};
  const profile = normalizeProfile({id: "test-head", manufacturer: "Test", model: "Head", type: "moving-head-spot", modes: [
    {id: "fine", name: "16 Bit", footprint: 5, channels: [channel(1, "pan", {fine: 2, default: 128, invert, ...angle(540)}), channel(2, "pan-fine"),
      channel(3, "tilt", {fine: 4, default: 128, ...angle(270)}), channel(4, "tilt-fine"), channel(5, "dimmer", {default: 0, blackout: 0})]},
    {id: "coarse", name: "8 Bit", footprint: 3, channels: [channel(1, "tilt", angle(270)), channel(2, "pan", {...angle(540), invert}), channel(3, "dimmer", {default: 0, blackout: 0})]},
    {id: "par", name: "Ohne Bewegung", footprint: 1, channels: [channel(1, "dimmer", {default: 0, blackout: 0})]}
  ]});
  const fixture = {id: "head-1", name: "Spot 1", profile: "custom", channels: Array(9).fill(null), universe: 1, start: 11, x: 50, y: 50, rotation: 0, groups: [],
    profileRef: {id: profile.id, revision: profile.revision, modeId: mode}, ...extra};
  return bindDefinition(fixture, profile);
}
/** Where the light really goes when the calculated values run through the normal DMX output. */
function outputDirection(fixture, result) {
  const light = {...newLight(), values: result.values};
  const frame = outputUniverseLevels({fixtures: [fixture], lights: [light], universes: defaultUniverses(), master: 100, blackout: false})[1];
  return headDirection({...headReading(fixture, frame), rotation: fixture.rotation, upright: ["floor", "stand"].includes(fixture.mount?.type)});
}
function missAngle(direction, origin, target) {
  const wanted = target.map((value, axis) => value - origin[axis]);
  const cos = wanted.reduce((sum, value, axis) => sum + value * direction[axis], 0) / Math.hypot(...wanted);
  return Math.acos(Math.min(1, cos)) * 180 / Math.PI;
}

test("Berechnete Zielwerte treffen den Punkt über den normalen DMX-Weg", () => {
  const origin = [5, 4.5, 6];
  for (const mode of ["fine", "coarse"]) for (const invert of [false, true]) for (const type of ["truss", "ceiling", "floor", "stand"]) {
    for (const rotation of [0, 90, 215]) for (const flip of [{}, {invertPan: true}, {invertTilt: true}]) {
      const height = type === "floor" || type === "stand" ? 0.4 : 4.5;
      const from = [origin[0], height, origin[2]];
      const fixture = head({mode, invert, rotation, mount: {type, ...flip}});
      for (const target of [[2, 1.6, 2], [9, 1.6, 1], [5.5, 3, 11]]) {
        const result = aimFixture(fixture, from, target);
        assert.ok(result.ok, JSON.stringify({type, rotation, target, result}));
        const miss = missAngle(outputDirection(fixture, result), from, target);
        assert.ok(miss < (mode === "fine" ? 0.05 : 1.3), `${mode} ${type} ${rotation} ${miss}`);
      }
    }
  }
});

test("Hängende und stehende Geräte schwenken spiegelbildlich, Richtungen folgen dem Plan", () => {
  const near = (actual, expected) => actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-9, `${actual}`));
  near(headDirection({}), [0, -1, 0]);
  near(headDirection({upright: true}), [0, 1, 0]);
  near(headDirection({tilt: 90}), [0, 0, 1]);
  near(headDirection({tilt: 90, rotation: 90}), [1, 0, 0]);
  near(headDirection({tilt: 90, pan: 90}), [1, 0, 0]);
  near(headDirection({tilt: 90, pan: 90, upright: true}), [-1, 0, 0]);
  const {solutions} = aimAngles({origin: [0, 5, 0], target: [0, 0, 0], panRange: 540, tiltRange: 270});
  assert.deepEqual([solutions[0].pan, Math.abs(solutions[0].tilt)], [0, 0]);
});

test("Fehlende oder unerreichbare Werte werden begründet statt geraten", () => {
  const from = [5, 4.5, 6];
  const target = [2, 1.6, 2];
  const reason = (fixture, to = target, origin = from) => aimFixture(fixture, origin, to).reason;
  assert.equal(reason(head({mode: "par"})), "axis");
  assert.equal(reason(head({physical: false})), "range");
  assert.equal(aimFixture(head({physical: false, mount: {panRange: 540, tiltRange: 270}}), from, target).ok, true);
  assert.equal(reason(head({mount: {tiltRange: 60}})), "tilt");
  assert.equal(reason(head({mount: {panRange: 90, tiltRange: 200}}), [9, 4.4, 6]), "pan");
  assert.equal(reason(head({movementLimits: {pan: [49, 51], tilt: [49, 51]}})), "limits");
  assert.equal(reason(head(), from), "same");
  assert.equal(reason(bindDefinition({...head()}, undefined)), "profile");
  const macros = head();
  macros.definition.modes[0].channels[0].ranges = [{min: 0, max: 100, name: "A", function: "pan"}, {min: 101, max: 255, name: "B", function: "pan"}];
  assert.equal(reason(macros), "unclear");
});

test("MH1 und MH2 verwenden den Bereich der Herstelleranleitung, andere Geräte keinen angenommenen", () => {
  const project = importLightkeyProject(readFileSync(new URL("../public/vorlagen/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
  for (const name of ["MH1", "MH2"]) {
    const fixture = project.fixtures.find(item => item.name === name);
    const profile = normalizeProfile(project.profiles.find(item => item.id === fixture.profileRef.id));
    const before = JSON.stringify(profile);
    for (const mode of profile.modes) {
      const patched = bindDefinition({...fixture, profileRef: {...fixture.profileRef, modeId: mode.id}}, profile);
      const {pan, tilt} = movementAxes(patched);
      assert.deepEqual([pan.range, pan.source, tilt.range], [540, "manufacturer", 270]);
      assert.ok(aimFixture(patched, [3, 4, 5], [6, 1.6, 2]).ok);
    }
    assert.equal(JSON.stringify(profile), before);
  }
  assert.equal(movementAxes(head({physical: false})).pan.range, null);
});

function showWith(fixture) {
  const lights = [{...newLight(), level: 80, values: {"c-dimmer": 200, "c-pan": 30000, "c-tilt": 20000}}];
  return {version: 2, master: 100, blackout: false, active: -1, fixtures: [{...fixture}], lights,
    cues: [{name: "Predigt", fade: 2, lights}], universes: defaultUniverses(), catalogue: {"test-head:1": fixture.definition}, presets: [], overlays: [],
    room: {width: 10, depth: 12, height: 6}};
}

test("Montage und Zielpunkte bleiben im Projekt erhalten, Szenen und DMX-Werte bleiben gleich", () => {
  const old = restoreProject(showWith(head()));
  assert.equal("mount" in old.fixtures[0], false);
  assert.equal("aimTargets" in old, false);
  const frames = outputUniverseLevels(old);
  const scenes = JSON.stringify([old.cues, old.lights]);
  const planned = JSON.parse(JSON.stringify(old));
  Object.assign(planned.fixtures[0], {mount: {type: "truss", panRange: 540, invertTilt: true}, z: 4.2, rotation: 180});
  planned.aimTargets = [{id: "ziel-1", name: "Rednerpult", x: 40, y: 20, z: 1.6}];
  const saved = restoreProject(JSON.parse(JSON.stringify(restoreProject(planned))));
  assert.deepEqual(saved.fixtures[0].mount, {type: "truss", panRange: 540, invertTilt: true});
  assert.deepEqual(saved.aimTargets, planned.aimTargets);
  assert.equal(JSON.stringify([saved.cues, saved.lights]), scenes);
  assert.deepEqual(outputUniverseLevels(saved), frames);
  assert.deepEqual(packShow(saved).project.aimTargets, planned.aimTargets);
  // Metres stay the same when the room grows.
  resizeRoom(saved, {width: 20});
  assert.equal(saved.aimTargets[0].x, 20);
  const demo = restoreProject(demoProject());
  assert.ok(demo.fixtures.every(fixture => !("mount" in fixture)));
});

test("Ungültige Montageangaben und Zielpunkte verhindern das Laden nicht", () => {
  assert.equal(normalizeMount({type: "rakete", panRange: -4}), undefined);
  assert.equal(normalizeMount(null), undefined);
  assert.deepEqual(normalizeTargets([{id: "a", name: "Pult", x: 1, y: 2}, {id: "a", name: "Doppelt", x: 1, y: 2}, {id: "b", name: "", x: 1, y: 1}, null]),
    [{id: "a", name: "Pult", x: 1, y: 2, z: 0}]);
  assert.deepEqual(normalizeTargets("x"), []);
});

test("Positionspresets speichern Geräte- und Kanal-IDs und überstehen Laden und Aktualisieren", () => {
  const project = restoreProject(showWith(head()));
  const fixture = project.fixtures[0];
  const result = aimFixture(fixture, [5, 4.5, 6], [2, 1.6, 2]);
  project.presets.push({name: "Rednerpult", kind: "color", lights: {}}, {id: "preset-1", revision: 3, name: "Rednerpult", kind: "position", lights: {"head-1": newLight()}});
  const preset = savePositionPreset(project.presets, "Rednerpult", [["head-1", result], ["head-2", {ok: false}]]);
  assert.equal(project.presets.length, 2);
  assert.deepEqual([preset.id, preset.revision, Object.keys(preset.lights)], ["preset-1", 4, ["head-1"]]);
  assert.deepEqual(Object.keys(preset.lights["head-1"].values).sort(), ["c-pan", "c-tilt"]);
  const loaded = restoreProject(JSON.parse(JSON.stringify(project))).presets[1];
  assert.deepEqual({...loaded.lights["head-1"].values}, result.values);
  assert.throws(() => savePositionPreset(project.presets, "Leer", [["head-1", {ok: false}]]), /mindestens ein Gerät/);
});

test("Montageart bestimmt automatische Höhe und Blickrichtung im Plan", () => {
  const room = normalizeRoom({width: 10, depth: 10, height: 6});
  const overlays = [{kind: "truss", name: "", x: 10, y: 48, width: 80, height: 4, z: 5}, {kind: "stage", name: "", x: 0, y: 0, width: 100, height: 60, h: 0.8}];
  const fixture = {x: 50, y: 50, type: "moving-head-wash"};
  assert.equal(fixtureHeight(fixture, room, overlays), 4.75);
  assert.equal(fixtureHeight({...fixture, mount: {type: "truss"}}, room, overlays), 4.75);
  assert.ok(Math.abs(fixtureHeight({...fixture, mount: {type: "floor"}}, room, overlays) - 1.15) < 1e-9);
  assert.equal(fixtureHeight({...fixture, mount: {type: "floor"}, z: 2}, room, overlays), 2);
  assert.ok(fixtureBeam({...fixture, mount: {type: "floor"}}, {}, room, overlays).dir[1] > 0);
  assert.ok(fixtureBeam(fixture, {}, room, overlays).dir[1] < 0);
  const lit = fixtureBeam(fixture, {head: {pan: 90, tilt: 45}}, room, overlays);
  assert.ok(lit.dir[0] > 0.7 && Math.abs(lit.dir[2]) < 1e-9);
});

test("Spot, Wash und Beam haben unterscheidbare Symbole", () => {
  const symbols = Object.keys(headKindNames).map(type => movingHeadSymbol({type}));
  assert.equal(new Set(symbols).size, symbols.length);
  assert.notEqual(movingHeadSymbol({type: "moving-head", mount: {type: "floor"}}), movingHeadSymbol({type: "moving-head", mount: {type: "truss"}}));
  assert.ok(!movingHeadSymbol({type: "moving-head"}).includes("mh-aim"));
  assert.ok(movingHeadSymbol({type: "moving-head", direction: [0.8, -0.6, 0]}).includes("mh-aim"));
});

test("Meldungen zu Zielpunkten sind auf Englisch vorhanden", () => {
  const from = [5, 4.5, 6];
  for (const fixture of [head({mode: "par"}), head({physical: false}), head({mount: {tiltRange: 60}}), head({movementLimits: {pan: [49, 51]}})]) {
    const {message} = aimFixture(fixture, from, [2, 1.6, 2]);
    assert.notEqual(localize(message, "en"), message, message);
  }
  assert.equal(localize("Zielpunkt hinzufügen", "en"), "Add aiming point");
});

test("Der lokale App-Server gibt alle Module der Oberfläche frei", () => {
  const server = readFileSync(new URL("../server.cjs", import.meta.url), "utf8");
  const seen = new Set();
  const visit = file => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
    for (const [, name] of source.matchAll(/^(?:import|export)\b[^;"']*?["']\.\/([\w-]+\.mjs)["']/gm)) visit(name);
  };
  visit("app.js");
  assert.ok(seen.size > 50);
  const missing = [...seen].filter(file => file !== "app.js" && !server.includes(`"${file.replace(/\.mjs$/, "")}"`) && !server.includes(`/${file}`));
  assert.deepEqual(missing, []);
});
