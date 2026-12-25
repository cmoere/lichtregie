import test from "node:test";
import assert from "node:assert/strict";
import {channelTopic, rangeColors, rangeTile, tilePicture} from "../public/desk-tiles.mjs";
import {foreignParts, removeForeign} from "../public/desk-convert.mjs";
import {newEffect, effectTemplates} from "../public/lightkey-effects.mjs";

test("Farben und Gobos: nur was der Name im Profil sagt, sonst die Nummer", () => {
  assert.deepEqual(rangeColors("Red + Green"), ["#ff0000", "#00e03a"]);
  assert.deepEqual(rangeColors("Rot/Dunkelblau").length, 2);
  assert.equal(rangeColors("Cold White (Repeated)")[0], "#dfeaff");
  assert.equal(rangeColors("LED Jump Mode"), null);
  assert.deepEqual(rangeTile("color", "Color 7", 0), {number: 7});
  assert.deepEqual(rangeTile("color", "Schwarz", 0), {off: true});
  assert.deepEqual(rangeTile("gobo", "Gobo 4 Shake", 9), {number: 4, shaken: true});
  assert.deepEqual(rangeTile("gobo", "Stars", 2), {shape: "star"});
  assert.deepEqual(rangeTile("prism", "3-facet prism", 1), {facets: 3});
  assert.ok(tilePicture({shape: "dots"}).startsWith("<svg") && tilePicture({number: 3}) === "");
  assert.equal(channelTopic({function: "gobo", name: "Gobo Wheel"}), "gobo");
  assert.equal(channelTopic({function: "gobo-rotation", name: "Gobo Rotation"}), "list");
  assert.equal(channelTopic({function: "effect", name: "Makro", ranges: [{name: "Red"}, {name: "Green"}, {name: "Blue"}]}), "color");
  assert.equal(channelTopic({function: "effect", name: "Auto", ranges: [{name: "Off"}, {name: "Auto"}]}), "list");
});

test("Feuerfarben sind rot und orange", () => {
  assert.deepEqual(newEffect("color-fire", ["a"]).colors, ["#ff2a00", "#ffb03a"]);
  assert.equal(newEffect("color-gradient", ["a"]).colors.length, 3);
  assert.ok(effectTemplates.every(item => newEffect(item.type, ["a"]).colors.every(color => /^#[0-9a-f]{6}$/.test(color))));
});

test("Vermischte Projekte: fremde Seiten gehen, eigene und leere bleiben", () => {
  const preset = uuid => ({name: uuid, fixtures: {[uuid]: {features: ["Intensity"], segments: [{intensity: 1}]}}, effects: []}), cue = id => ({name: id, items: [{kind: "preset", id}]});
  const program = {fixtures: {A: {fixture: "a"}, X: {fixture: "x"}}, presets: {own: preset("A"), strange: preset("X"), empty: {name: "", fixtures: {}, effects: []}},
    sequences: {s: {steps: [{preset: "strange"}]}}, cues: {c1: cue("own"), c2: cue("strange"), c3: {name: "S", items: [{kind: "sequence", id: "s"}]}, both: cue("strange")},
    pages: [{id: "p1", name: "Eigene", items: [{kind: "button", cue: "c1"}, {kind: "button", cue: "both"}]}, {id: "p2", name: "Fremd", items: [{kind: "button", cue: "c2"}, {kind: "button", cue: "c3"}, {kind: "cuelist", cues: ["c2"]}]}, {id: "p3", name: "Leer", items: []}],
    palette: [{kind: "preset", id: "own"}, {kind: "group", id: "g", children: [{kind: "preset", id: "strange"}, {kind: "sequence", id: "s"}]}, {kind: "group", id: "h", children: []}], stage: {width: 8, items: {X: {x: 1, y: 1}}, drawings: [], box: [0, 0, 1, 1]}};
  assert.deepEqual(foreignParts(program, ["a"]), {pages: ["p2"], presets: ["strange"]});
  assert.deepEqual(foreignParts(program, ["a", "x"]), {pages: [], presets: []});
  assert.deepEqual(removeForeign(program, ["a"]), {pages: 1, presets: 1});
  assert.deepEqual([program.pages.map(page => page.id), Object.keys(program.cues), Object.keys(program.presets), Object.keys(program.sequences), Object.keys(program.fixtures)], [["p1", "p3"], ["c1", "both"], ["own", "empty"], [], ["A"]]);
  assert.deepEqual([program.palette.map(node => node.id), program.cues.both.items, program.stage], [["own", "h"], [], {width: 8}]);
});
