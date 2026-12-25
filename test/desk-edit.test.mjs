import {profileMode} from "../public/patch-model.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {addElement, arrangeElements, capturePreset, copyElements, createHistory, cueColor, elementsIn, exportPresets, importPresets, moveToPage, pasteElements, removeElements, snapToNeighbours, unusedPresets, updateFrames} from "../public/desk-edit.mjs";
import {movedItems} from "../public/lightkey-desk.mjs";
import {createLightkeyEngine, turnHue} from "../public/lightkey-engine.mjs";
import {applyDocumentedShutter, documentedGaps} from "../public/documented-ranges.mjs";
import {assertSafeProfiles} from "../public/universe-output.mjs";
import {applyPgbEffect, effectTemplates, newEffect, normalizeEffect, patternLevel} from "../public/lightkey-effects.mjs";

const map = {intensity: "d", color: {red: "r", green: "g", blue: "b"}, pan: {channel: "p", range: 540}, tilt: {channel: "t", range: 270}, zoom: "z", custom: {}};
const look = (intensity, color) => ({features: ["Intensity", "Color"], custom: {}, segments: [{intensity, color}]});
const show = () => ({format: 1, fixtures: {A: {fixture: "a", name: "A", map, cells: 1}, B: {fixture: "b", name: "B", map, cells: 1}},
  presets: {red: {name: "Rot", fixtures: {A: look(1, [1, 0, 0])}, effects: []}, blue: {name: "Blau", fixtures: {A: look(1, [0, 0, 1]), B: look(1, [0, 0, 1])}, effects: []}, free: {name: "Frei", fixtures: {}, effects: []}},
  sequences: {s: {name: "Folge", steps: [{preset: "blue", duration: -1}], hold: 1, crossfade: 0, speed: 1}},
  palette: [{kind: "group", id: "g", name: "Farben", exclusive: false, children: [{kind: "preset", id: "red"}, {kind: "preset", id: "blue"}]}, {kind: "preset", id: "free"}, {kind: "sequence", id: "s"}],
  cues: {}, pages: [{id: "p1", name: "Eins", fade: .3, priority: 0, items: []}, {id: "p2", name: "Zwei", fade: .3, priority: 0, items: []}], bindings: [], settings: {bpm: 120}, stage: {}, raw: {}});
const cue = (program, page, name, preset, extra = {}) => addElement(program, page, "button", {name, items: [{kind: "preset", id: preset}], ...extra});

test("Rückgängig und Wiederholen gehen Schritt für Schritt, das Tempo bleibt", () => {
  let program = show();
  const history = createHistory();
  history.reset(program);
  cue(program, program.pages[0], "Eins", "red"); history.record(program);
  program.settings.bpm = 90; history.record(program);
  cue(program, program.pages[0], "Zwei", "blue"); history.record(program);
  program = history.undo(program);
  assert.deepEqual([program.pages[0].items.length, Object.keys(program.cues).length, program.settings.bpm], [1, 1, 90]);
  program = history.undo(program);
  assert.deepEqual([program.pages[0].items.length, history.canUndo], [0, false], "eine Tempoänderung ist kein eigener Schritt");
  program = history.redo(history.redo(program));
  assert.deepEqual([program.pages[0].items.length, history.canRedo], [2, false]);
  history.record({...program, fixtures: {}}, true);
  assert.equal(history.canUndo, true);
  assert.equal(history.redo(program), null, "eine Patch-Änderung ist kein eigener Schritt");
});

test("Kopieren legt eigene Cues an, Verschieben behält sie, Löschen räumt auf", () => {
  const program = show(), [one, two] = program.pages;
  const frame = addElement(program, one, "frame", {name: "Rahmen", rect: {x: 0, y: 0, width: 400, height: 200}});
  const a = cue(program, one, "A", "red", {rect: {x: 20, y: 40, width: 120, height: 40}}), b = cue(program, one, "B", "blue", {rect: {x: 500, y: 40, width: 120, height: 40}});
  const list = addElement(program, one, "cuelist", {name: "Ablauf"});
  list.cues.push(a.cue, b.cue);
  program.cues[a.cue].shortcut = "1";
  assert.deepEqual(frame.members, [a.id]);
  const added = pasteElements(program, one, copyElements(program, one, [frame.id]));
  assert.equal(added.length, 2, "Rahmen samt Taste");
  const copy = one.items.find(item => item.kind === "button" && added.includes(item.id));
  assert.notEqual(copy.cue, a.cue);
  assert.deepEqual([program.cues[copy.cue].name, program.cues[copy.cue].shortcut], ["A", undefined]);
  const moved = moveToPage(program, one, two, [a.id]);
  assert.deepEqual([two.items[0].cue, two.items[0].id, frame.members], [a.cue, moved[0], []]);
  assert.deepEqual(removeElements(program, two, moved), [], "steht noch im Ablauf");
  assert.deepEqual(removeElements(program, one, [list.id, b.id]).sort(), [a.cue, b.cue].sort());
  assert.deepEqual(Object.keys(program.cues), [copy.cue]);
});

test("Anordnen, Einrasten, Rahmenauswahl und gemeinsames Verschieben", () => {
  const items = [{id: "a", kind: "button", rect: {x: 20, y: 20, width: 100, height: 40}}, {id: "b", kind: "button", rect: {x: 300, y: 33, width: 120, height: 60}}, {id: "c", kind: "button", rect: {x: 700, y: 20, width: 100, height: 40}}];
  const row = arrangeElements(items.slice(0, 2), "row");
  assert.deepEqual([row.get("a"), row.get("b")], [{x: 20, y: 20, width: 100, height: 60}, {x: 120, y: 20, width: 120, height: 60}]);
  assert.deepEqual(arrangeElements(items.slice(0, 2), "column").get("b"), {x: 20, y: 60, width: 120, height: 60});
  assert.deepEqual(snapToNeighbours([{x: 123, y: 22, width: 50, height: 40}], [items[0].rect]), {dx: -3, dy: -2});
  assert.deepEqual(elementsIn(items, {x: 0, y: 0, width: 310, height: 100}), ["a", "b"]);
  const moved = movedItems(items, "b", {dx: -177, dy: -11, chosen: []});
  assert.deepEqual(moved.get("b"), {x: 120, y: 20, width: 120, height: 60}, "rastet an der Nachbartaste ein");
  assert.deepEqual([...movedItems(items, "a", {dx: 10, dy: 200, chosen: ["a", "c"]}).keys()], ["a", "c"]);
  assert.equal(movedItems(items, "a", {dx: -900, dy: 0, chosen: ["a", "c"]}).get("a").x, 0, "nichts verlässt die Seite");
  const page = {id: "p", items: [...items, {id: "f", kind: "frame", rect: {x: 0, y: 0, width: 200, height: 100}, members: ["c"]}]};
  updateFrames(page);
  assert.deepEqual(page.items[3].members, ["a"]);
});

test("Bühne als Preset, Farbe aus dem Inhalt und unbenutzte Presets", () => {
  const program = show(), page = program.pages[0];
  const red = cue(program, page, "Rot", "red");
  let time = 0;
  const engine = createLightkeyEngine(program, {now: () => time});
  engine.setCue(red.cue, true, {fade: 0});
  time = 1;
  const fixtures = capturePreset(program, engine.preview().values);
  assert.deepEqual([Object.keys(fixtures), fixtures.A.segments[0].color, fixtures.A.features], [["A"], [1, 0, 0], ["Intensity", "Color", "PanTilt"]]);
  program.presets.stage = {name: "Bühne", fixtures, effects: []};
  const values = structuredClone(engine.preview().values.A);
  engine.setProgram(program);
  engine.setCue(red.cue, false, {fade: 0});
  engine.setPreset("stage", true);
  time = 2;
  const again = engine.preview().values.A;
  assert.deepEqual([again.intensity, again.color], [values.intensity, values.color]);
  assert.deepEqual(cueColor(program, red.cue), [1, 0, 0]);
  assert.deepEqual([...unusedPresets(program)], ["free", "s"]);
});

test("Presets lassen sich in ein anderes Projekt bringen", () => {
  const describe = program => uuid => ({id: program.fixtures[uuid].fixture, name: program.fixtures[uuid].name, model: "PAR"});
  const from = show(), to = show();
  to.fixtures = {X: {fixture: "x", name: "A", map, cells: 1}};
  const file = JSON.parse(JSON.stringify(exportPresets(from, ["red", "s"], describe(from))));
  assert.deepEqual(importPresets(to, file, describe(to), "Datei"), {presets: 2, sequences: 1, missing: 1});
  const group = to.palette.at(-1);
  const [red, blue] = group.children.map(node => to.presets[node.id]).filter(Boolean);
  assert.deepEqual([group.name, red.name, Object.keys(red.fixtures), Object.keys(blue.fixtures)], ["Datei", "Rot", ["X"], ["X"]]);
  assert.equal(to.sequences[group.children.at(-1).id].steps.length, 1);
  assert.equal(importPresets(to, {format: "etwas"}, describe(to), "x"), null);
});

test("Neue Effekte bleiben im erlaubten Bereich und laufen der Reihe nach", () => {
  for (const {type, feature} of effectTemplates) {
    const effect = normalizeEffect(newEffect(type, ["a", "b", "c", "d"], {beatSync: false}));
    assert.equal(effect.type, type);
    for (let time = 0; time < 9; time += .13) for (let unit = 0; unit < 4; unit++) {
      const part = applyPgbEffect(effect, {intensity: 1, color: [1, 1, 1], white: 0, zoom: .5, pan: 0, tilt: 0}, {time, unit, units: 4});
      const values = {Intensity: [part.intensity], Color: [...part.color, part.white], Zoom: [part.zoom], PanTilt: [Math.abs(part.pan) / 2, Math.abs(part.tilt) / 2]}[feature];
      assert.ok(values.every(value => value >= -1e-9 && value <= 1 + 1e-9), `${type} ${values}`);
    }
  }
  const level = (type, c, index) => patternLevel({type, width: .5}, {c, position: c, unit: index, index, count: 4});
  assert.deepEqual([0, 1, 2, 3].map(index => level("dimmer-fill", .2, index) > .5), [true, true, false, false], "füllt von vorn");
  assert.ok(level("dimmer-meteor", .4, 2) > level("dimmer-meteor", .4, 1) && level("dimmer-meteor", .4, 1) > level("dimmer-meteor", .4, 0), "Schweif wird nach hinten dunkler");
  // No flashes: the fire changes smoothly.
  for (let position = 0; position < 20; position += .01) assert.ok(Math.abs(patternLevel({type: "dimmer-fire"}, {c: 0, position, unit: 1, index: 0, count: 1}) - patternLevel({type: "dimmer-fire"}, {c: 0, position: position + .01, unit: 1, index: 0, count: 1})) < .08);
  const mirrored = unit => applyPgbEffect(newEffect("position-pan", ["a", "b"], {beatSync: false, fan: 0, mirrorPan: true}), {pan: 0, tilt: 0}, {time: 1, unit, units: 2}).pan;
  assert.ok(Math.abs(mirrored(0) + mirrored(1)) < 1e-9 && Math.abs(mirrored(0)) > .1);
});

test("Rahmen-Regler für Farbton, Farbwärme, Pan und Tilt wirken nur auf Cues im Rahmen", () => {
  const program = show(), page = program.pages[0];
  const frame = addElement(program, page, "frame", {name: "R", rect: {x: 0, y: 0, width: 300, height: 200}});
  const red = cue(program, page, "Rot", "red", {rect: {x: 20, y: 40, width: 120, height: 40}});
  program.presets.red.fixtures.A.features.push("PanTilt");
  Object.assign(program.presets.red.fixtures.A.segments[0], {pan: 0, tilt: 1});
  let time = 0;
  const engine = createLightkeyEngine(program, {now: () => time});
  engine.setCue(red.cue, true, {fade: 0, source: red.id});
  time = 1;
  engine.setFrameModifier(frame.id, "hue", 1 / 3);
  engine.setFrameModifier(frame.id, "pan", .5);
  const value = engine.preview().values.A;
  assert.deepEqual([value.color.map(part => Math.round(part)), value.pan, value.tilt], [[0, 1, 0], .5, 1]);
  assert.deepEqual(program.presets.red.fixtures.A.segments[0].color, [1, 0, 0], "das Preset selbst bleibt");
  engine.resetFrameModifier(frame.id);
  assert.deepEqual(engine.preview().values.A.color, [1, 0, 0]);
  assert.deepEqual(turnHue([.5, .5, .5], .4), [.5, .5, .5]);
});

test("Cueliste: ein Cue lässt sich direkt starten, GO macht dort weiter", () => {
  const program = show(), page = program.pages[0], buttons = ["red", "blue", "red"].map((preset, index) => cue(program, page, `C${index}`, preset));
  const list = addElement(program, page, "cuelist", {name: "Ablauf"});
  list.cues.push(...buttons.map(item => item.cue));
  const engine = createLightkeyEngine(program, {now: () => 0});
  engine.cuelistTo(list.id, 1);
  assert.deepEqual([engine.cuelistState(list.id).index, engine.cueActive(buttons[1].cue)], [1, true]);
  engine.cuelistGo(list.id);
  assert.deepEqual(buttons.map(item => engine.cueActive(item.cue)), [false, false, true]);
});

test("Dokumentierte Shutter-Werte schließen nur die bekannte Lücke", () => {
  const channel = (extra = {}) => ({id: "s", number: 5, name: "Shutter", function: "shutter", min: 0, max: 255, default: null, ranges: [{min: 0, max: 255, name: "Stroboskop", function: "strobe"}], ...extra});
  const make = (manufacturer, model, item = channel()) => ({id: "x", name: "B1", profileRef: {id: "p", revision: 1, modeId: "m"}, definition: {manufacturer, model, modes: [{id: "m", name: "M", footprint: 5, channels: [item]}]}});
  const bar = make("Stairville", "LED Bar 240/8 RGB"), other = make("Stairville", "Unbekannt");
  assert.throws(() => assertSafeProfiles([bar]), /sicheren Standardwert/);
  const gaps = documentedGaps([bar, other]);
  assert.deepEqual(gaps.map(item => [item.fixture.definition.model, item.open]), [["LED Bar 240/8 RGB", [0, 2]]]);
  assert.equal(applyDocumentedShutter(bar.definition, gaps[0].open), true);
  assertSafeProfiles([bar]);
  assert.deepEqual(bar.definition.modes[0].channels[0].ranges.map(range => [range.min, range.max, range.function]), [[0, 2, "shutter-open"], [3, 255, "strobe"]]);
  assert.deepEqual(documentedGaps([bar]), []);
  assert.throws(() => assertSafeProfiles([other]), /sicheren Standardwert/, "Unbekanntes bleibt gesperrt");
});

test("Strobe ohne Tempo blitzt nicht", () => {
  const channels = ["dimmer", "shutter"].map((name, index) => ({id: `c${index + 1}`, number: index + 1, name, function: name, min: 0, max: 255, default: 0, ranges: []}));
  const fixture = {id: "f", name: "P21", shortName: "P21", universe: 1, start: 1, profileRef: {id: "p", revision: 1, modeId: "m"}, definition: {modes: [{id: "m", name: "M", footprint: 2, channels}]}};
  const preset = strobe => ({name: "P", fixtures: {u: {features: ["Intensity", "Shutter"], segments: [{intensity: 1, shutter: 2, ...(strobe === undefined ? {} : {strobe})}], custom: {}}}, effects: []});
  const program = {fixtures: {u: {fixture: "f", map: {intensity: "c1", color: {}, shutter: {channel: "c2", modes: {"1": [0, 9], "2": [10, 255]}}, custom: {}, other: {}}}},
    presets: {still: preset(), blitz: preset(20)}, sequences: {}, cues: {}, pages: [], palette: [{kind: "preset", id: "still"}, {kind: "preset", id: "blitz"}]};
  const shutterOf = id => {
    let time = 0;
    const engine = createLightkeyEngine(program, {now: () => time});
    engine.setPreset(id, true); time = 10;
    return engine.lights(engine.output(), [fixture], profileMode)[0].values.c2;
  };
  assert.equal(shutterOf("still"), 0);
  assert.equal(shutterOf("blitz"), 255);
});
