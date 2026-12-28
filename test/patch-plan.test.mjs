import assert from "node:assert/strict";
import {test} from "node:test";
import {freeShort, planStarts, prefixOf, shortNames} from "../public/patch-plan.mjs";
import {fixtureTypes} from "../public/profile-model.mjs";
import {lampBody} from "../public/lamp-pictures.mjs";

const used = (universe, start, length) => ({universe, start: null, channels: Array.from({length}, (_, index) => start + index)});
test("Neue Geräte: jedes kommt auf den nächsten freien Platz im gewählten Universum", () => {
  assert.deepEqual(planStarts([], {universe: 1, footprint: 11, count: 4}), [1, 12, 23, 34]);
  const rig = [used(1, 12, 5), used(2, 1, 400)];
  assert.deepEqual(planStarts(rig, {universe: 1, footprint: 11, count: 3}), [1, 17, 28]);
  assert.deepEqual(planStarts(rig, {universe: 1, from: 14, footprint: 4, count: 1}), [17], "auf einem Gerät abgelegt: dahinter");
  assert.deepEqual(planStarts(rig, {universe: 1, from: 100, footprint: 4, count: 3, shared: true}), [100, 100, 100]);
  assert.throws(() => planStarts(rig, {universe: 2, footprint: 60, count: 2}), /fehlen 60/);
  assert.throws(() => planStarts([], {universe: 1, from: 510, footprint: 4}), /fehlen/);
  assert.throws(() => planStarts([], {universe: 1, from: 510, footprint: 4, shared: true}), /vollständig/);
  assert.equal(rig.length, 2, "die Planung ändert nichts");
});
test("Kurznamen: Buchstabe je Geräteart, weiterzählen nach dem letzten", () => {
  assert.equal(freeShort("led-par", []), "P1");
  assert.equal(freeShort("led-par", ["P1", "p4", "M9", "PX3", undefined, ""]), "P5");
  assert.equal(freeShort("moving-head-spot", ["P1", "M2"]), "M3");
  assert.deepEqual(shortNames("P5", 3), ["P5", "P6", "P7"]);
  assert.deepEqual(shortNames("F08", 3), ["F08", "F09", "F10"]);
  assert.deepEqual(shortNames("Kreuz", 1), ["Kreuz"]);
  assert.deepEqual(shortNames("Bar", 2), ["Bar1", "Bar2"]);
  assert.deepEqual(shortNames("  ", 2), ["", ""]);
  for (const {id} of fixtureTypes) { assert.match(prefixOf(id), /^[A-Z]{1,2}$/); assert.ok(lampBody(id)); }
});
