import assert from "node:assert/strict";
import {test} from "node:test";
import {bindDefinition, defaultUniverses, migrateLook, moveFixture, nextAddress, profileKey, validateRig} from "../public/patch-model.mjs";
import {genericProfiles, importProfiles, normalizeProfile, validateProfile} from "../public/profile-model.mjs";
import {newLight, normalizeFixture, restoreProject} from "../public/show-model.mjs";
import {assertSafeProfiles, outputUniverseLevels} from "../public/universe-output.mjs";

const findProfile = id => genericProfiles.find(profile => profile.id === id);
const universe = id => ({id, name: "Universum " + id, kind: "virtual"});

function patch(profile, {id = "test", start = 1, modeId = profile.modes[0].id, universe = 1, shared = false} = {}) {
  const fixture = normalizeFixture({id, name: id, profile: "custom", universe, start, shared,
    profileRef: {id: profile.id, revision: profile.revision, modeId}});
  return bindDefinition(fixture, profile);
}

test("prüft Kanäle, Wertebereiche, Feinkanäle, Pixel und Pflichtfelder unabhängig vom Import", () => {
  const input = {
    id: "inkonsistent", model: "Tabellenprüfung", pixels: [{id: "p1", name: "Pixel 1"}], modes: [{
      id: "standard", name: "Standard", footprint: 3, channels: [
        {id: "x", number: 1, name: "Pan", fine: 1, default: 300, pixel: "p2",
          ranges: [{min: 0, max: 30, name: "A"}, {min: 30, max: 80, name: "B"}]},
        {id: "y", number: 1, name: "Tilt"}
      ]
    }]
  };
  const issues = validateProfile(input).join("\n");
  assert.match(issues, /doppelt/);
  assert.match(issues, /überschneidet/);
  assert.match(issues, /Feinkanal/);
  assert.match(issues, /Pixel/);
  assert.match(issues, /Standardwert/);
  assert.match(issues, /Kanal .*fehlt/);
  assert.throws(() => importProfiles({profiles: [input]}));
});

test("belegt nur zusammenhängende Bereiche und prüft Überschneidungen pro Universum", () => {
  const profile = findProfile("generic-rgbw");
  const first = patch(profile, {id: "links", start: 5});
  const right = patch(profile, {id: "rechts", start: 7});
  const universes = [universe(1), universe(2)];
  assert.throws(() => validateRig([first, right], universes), /Universum 1, Kanal 7/);
  assert.equal(nextAddress([first], 1, 4, 5), 9);
  validateRig([first, moveFixture(right, 2, 0)], universes);
  assert.throws(() => validateRig([first, moveFixture(right, 2, 503)], universes), /Kanal 512/);
  const a = patch(profile, {id: "a", start: 5, shared: true});
  const b = patch(profile, {id: "b", start: 5, shared: true});
  validateRig([a, b], universes);
});

test("archivierte Profilrevisionen und Kanalwerte bleiben nach einer neuen DMX-Adresse erhalten", () => {
  const profile = findProfile("generic-rgb");
  const fixture = patch(profile, {start: 61});
  const light = {...newLight(), values: {"channel-1": 201, "channel-2": 127}};
  const snapshot = {version: 2, master: 100, blackout: false, active: 0, fixtures: [fixture],
    lights: [light], cues: [{name: "Probe", fade: 1, lights: [light]}],
    universes: [universe(1), universe(2)], catalogue: {[profileKey(profile.id, profile.revision)]: profile}};
  const restored = restoreProject(JSON.parse(JSON.stringify(snapshot)));
  assert.equal(restored.fixtures[0].definition.revision, profile.revision);
  restored.fixtures[0] = moveFixture(restored.fixtures[0], 2, 1);
  assert.equal(restored.cues[0].lights[0].values["channel-1"], 201);
  const frame = outputUniverseLevels(restored);
  assert.deepEqual(frame[2].slice(61, 64), [201,127,0]);
  assert.equal(frame[1][60], 0);
});

test("überträgt beim Moduswechsel Pan und Tilt nach Funktion und passender Auflösung", () => {
  const profile = findProfile("generic-pan-tilt");
  const [before, after] = profile.modes;
  const changed = migrateLook({...newLight(), values: {"channel-1": 160, "channel-2": 77}}, before, after);
  assert.deepEqual(changed.values, {"channel-1": 160 * 257, "channel-3": 77 * 257});
});

test("Blackout erhält 16-Bit-Positionen, Dimmer folgen Master und Reset braucht ein erlaubtes Testsignal", () => {
  const profile = normalizeProfile({id: "kontrollwerte", model: "Kanalprüfung", modes: [{
    id: "8-bit", name: "Kanalprüfung", footprint: 4, channels: [
      {id: "intensity", number: 1, name: "Dimmer", function: "dimmer", min: 20, max: 100, default: 20, blackout: 20},
      {id: "pan", number: 2, name: "Pan", function: "pan", fine: 3, default: 128},
      {id: "pan-fine", number: 3, name: "Pan fein", function: "fine", default: 0},
      {id: "cmd", number: 4, name: "Reset", function: "reset", default: 0,
        ranges: [{min: 0, max: 199, name: "Keine Funktion", function: "no-function"},
          {min: 200, max: 255, name: "Reset", function: "reset"}]}
    ]
  }]});
  const fixture = patch(profile);
  const light = {...newLight(), values: {intensity: 100, pan: 0x7f88, cmd: 250}};
  const state = {fixtures: [fixture], lights: [light], master: 50, blackout: false, universes: defaultUniverses()};
  assert.doesNotThrow(() => assertSafeProfiles([fixture]));
  assert.deepEqual(outputUniverseLevels(state)[1].slice(0, 4), [60,0x7f,0x88,0]);
  assert.deepEqual(outputUniverseLevels({...state, blackout: true})[1].slice(0, 4), [20,0x7f,0x88,0]);
  const test = {id: fixture.id, light, raw: {intensity: 77, cmd: 250}, allowed: new Set(["cmd"])};
  assert.deepEqual(outputUniverseLevels(state, 0, test)[1].slice(0, 4), [77,0x7f,0x88,250]);
  assert.deepEqual(outputUniverseLevels({...state, blackout: true}, 0, test)[1].slice(0, 4), [20,0x7f,0x88,0]);
});

test("RGB-Lauflicht schaltet die Farbkanäle der Pixel gemeinsam", () => {
  const fixture = patch(findProfile("generic-rgb-pixels"));
  const light = {...newLight(),
    values: {"channel-1": 222, "channel-2": 18, "channel-3": 91, "channel-4": 9, "channel-5": 181, "channel-6": 255},
    pixelEffect: {kind: "chase", bpm: 60, amount: 100, steps: [["channel-1", "channel-2", "channel-3"], ["channel-4", "channel-5", "channel-6"]]}};
  const state = {fixtures: [fixture], lights: [light], master: 100, blackout: false, universes: defaultUniverses()};
  assert.deepEqual(outputUniverseLevels(state, 0)[1].slice(0, 6), [222, 18, 91, 0, 0, 0]);
  assert.deepEqual(outputUniverseLevels(state, 1)[1].slice(0, 6), [0, 0, 0, 9, 181, 255]);
});
