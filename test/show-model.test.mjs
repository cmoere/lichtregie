import assert from "node:assert/strict";
import {test} from "node:test";
import {legacyFixtures, moveCue, newLight, normalizeFixture, outputLevels, profileChannels, restoreProject, sampleLight, supports, validatePatch} from "../public/show-model.mjs";

test("berechnet absolute DMX-Kanäle für die gewählte Profilreihenfolge", () => {
  assert.deepEqual(profileChannels("dimmer", 512), [512, null, null, null]);
  assert.deepEqual(profileChannels("rgb", 510), [null, 510, 511, 512]);
  assert.deepEqual(profileChannels("rgbDimmer", 509), [512, 509, 510, 511]);
  assert.throws(() => profileChannels("dimmerRgb", 510), /DMX-Universum/);
});

test("erhält manuelle Zuordnungen und verhindert doppelte Kanalbelegung", () => {
  const manual = [[12, 21, 23, 24]];
  assert.equal(validatePatch(manual), manual);
  assert.throws(() => validatePatch([...manual, profileChannels("rgb", 22)]), /Kanal 23/);
  assert.throws(() => validatePatch([[12, null, 23, null]]), /alle drei/);
});

test("behält beim Sortieren die aktive Szene", () => {
  const [first, second, third] = ["Einlass", "Predigt", "Ausklang"].map(name => ({name}));
  const state = {cues: [first, second, third], active: 1};
  assert.equal(moveCue(state, third, -1), true);
  assert.deepEqual(state.cues, [first, third, second]);
  assert.equal(state.cues[state.active], second);
  assert.equal(moveCue(state, first, -1), false);
});

test("übernimmt Szenen und DMX-Adressen aus einem bestehenden Projekt", () => {
  const lights = Array.from({length: 4}, () => ({level: 55, color: "#d8b286"}));
  const old = {version: 1, master: 75, blackout: false, active: 0, lights, cues: [{name: "Probe", fade: 2, lights}]};
  const project = restoreProject(old, [[21, 22, 23, 24]]);
  assert.equal(project.version, 2);
  assert.equal(project.fixtures[0].id, "legacy-1");
  assert.deepEqual(project.fixtures[0].channels.slice(0, 4), [21, 22, 23, 24]);
  assert.equal(project.cues[0].lights[0].color, "#d8b286");
  assert.equal(project.cues[0].lights[0].pan, 50);
});

test("zeigt Eigenschaften nur bei passenden Geräten und prüft weitere DMX-Kanäle auf Kollision", () => {
  const plain = legacyFixtures()[0];
  assert.equal(supports(plain, "pan"), false);
  const head = normalizeFixture({id: "head", name: "Kopf", profile: "moving", channels: [1, 2, 3, 4, 5, 6, null, null, null]});
  assert.ok(supports(head, "position"));
  assert.equal(supports(head, "gobo"), false);
  assert.throws(() => validatePatch([head.channels, [5, null, null, null]]), /Kanal 5/);
});

test("berechnet Bewegung und legt beim Blackout nur die Lichtintensität still", () => {
  const fixture = normalizeFixture({id: "head", name: "Kopf", profile: "moving", channels: [1, 2, 3, 4, 5, 6]});
  const light = {...newLight(), level: 100, pan: 50, tilt: 50, effect: {kind: "circle", amount: 100, bpm: 60}};
  assert.equal(sampleLight(light, fixture, 0).pan, 85);
  const state = {fixtures: [fixture], lights: [light], master: 100, blackout: true};
  const frame = outputLevels([fixture.channels], state, 0);
  assert.deepEqual(frame.slice(0, 6), [0, 0, 0, 0, 217, 128]);
  assert.equal(frame.length, 512);
});
