import assert from "node:assert/strict";
import {test} from "node:test";
import {moveCue, profileChannels, validatePatch} from "../public/show-model.mjs";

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
