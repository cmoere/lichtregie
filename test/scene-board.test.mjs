import test from "node:test";
import assert from "node:assert/strict";
import {addGroup, boardGroups, clearValues, keepGroups, moveTiles, needOwnPreset, ownPreset, removeGroup, removeTiles, sceneKind, sceneLook, setGroupSliders, setValue} from "../public/scene-board.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {newCue} from "../public/desk-convert.mjs";

const map = {intensity: "d", color: {red: "r", green: "g", blue: "b"}, pan: {channel: "p", range: 540}, tilt: {channel: "t", range: 270}, custom: {}};
const look = (intensity, color) => ({features: ["Intensity", "Color"], custom: {}, segments: [{intensity, color}]});
const preset = (name, fixtures, effects = []) => ({name, fixtures, effects});
const key = (id, cue, x, y, extra = {}) => ({kind: "button", id, cue, rect: {x, y, width: 100, height: 40}, color: null, behavior: "toggle", ...extra});
function show() {
  const cues = Object.fromEntries([["red", "red"], ["blue", "blue"], ["dim", "dim"], ["move", "move"], ["run", null], ["none", null]].map(([id, look]) => [id, newCue(id, look, {fade: 0})]));
  cues.run.items = [{kind: "sequence", id: "s"}];
  return {format: 1, fixtures: {A: {fixture: "a", name: "A", map, cells: 1}, B: {fixture: "b", name: "B", map, cells: 1}},
    presets: {red: preset("Rot", {A: look(1, [1, 0, 0])}), blue: preset("Blau", {A: look(.5, [0, 0, 1])}), dim: preset("70 %", {B: {features: ["Intensity"], custom: {}, segments: [{intensity: .7}]}}),
      move: preset("Mitte", {B: {features: ["PanTilt"], custom: {}, segments: [{pan: 0, tilt: 1}]}})},
    sequences: {s: {name: "Wechsel", steps: [{preset: "red", duration: 1}, {preset: "blue", duration: 1}], hold: 1, crossfade: 0, speed: 1}},
    palette: ["red", "blue", "dim", "move"].map(id => ({kind: "preset", id})), cues, bindings: [], settings: {bpm: 120}, stage: {}, raw: {},
    pages: [{id: "p", name: "Seite", fade: 0, priority: 0, items: [key("k-red", "red", 0, 40), key("k-blue", "blue", 100, 40), key("k-dim", "dim", 300, 40), key("k-move", "move", 500, 40), key("k-run", "run", 700, 40), key("k-none", "none", 900, 40)]}]};
}

test("Eine unberührte Seite wird nach Inhalt sortiert, Rahmen und Überschriften geben die Namen", () => {
  const program = show(), page = program.pages[0];
  assert.deepEqual(["red", "run", "move", "dim", "none"].map(id => sceneKind(program, id)), ["color", "effect", "position", "level", "empty"]);
  assert.deepEqual(boardGroups(program, page).map(group => [group.name, group.items.length]), [["Szenen", 6]], "kleine Seiten bleiben in einer Gruppe");
  page.items.push({kind: "frame", id: "f", name: "Farben HB", rect: {x: 0, y: 0, width: 220, height: 90}, members: ["k-blue", "k-red"], modifiers: {}});
  const before = structuredClone(program);
  assert.deepEqual(boardGroups(program, page).map(group => [group.name, group.items.map(item => item.cue)]),
    [["Farben HB", ["red", "blue"]], ["Effekte", ["run"]], ["Positionen", ["move"]], ["Helligkeit", ["dim"]], ["Noch leer", ["none"]]]);
  assert.deepEqual(program, before, "das Anzeigen ändert das Projekt nicht");
  const heading = show();
  heading.pages[0].items = [{kind: "text", text: "Linker Kopf", rect: {x: 0, y: 10, width: 200, height: 20}}, ...heading.pages[0].items];
  assert.deepEqual(boardGroups(heading, heading.pages[0])[0].items.map(item => item.cue), ["red", "blue"]);
  assert.equal(boardGroups(heading, heading.pages[0])[0].name, "Linker Kopf");
  assert.deepEqual(sceneLook(program, "run").colors, ["#ff0000", "#0000ff"]);
  assert.equal(sceneLook(program, "dim").level, .7);
});

test("Szenen verschieben, Gruppen anlegen und auflösen: keine Szene geht verloren", () => {
  const program = show(), page = program.pages[0];
  keepGroups(program, page);
  const [first] = page.groups, extra = addGroup(page, "Extra");
  assert.equal(moveTiles(page, ["k-dim", "k-red"], extra.id), true);
  assert.equal(moveTiles(page, ["k-blue"], extra.id, "k-red"), true);
  assert.deepEqual(extra.items, ["k-dim", "k-blue", "k-red"]);
  assert.deepEqual(first.items, ["k-move", "k-run", "k-none"]);
  setGroupSliders(page, extra.id, true);
  const frame = page.items.find(item => item.id === extra.frame);
  assert.deepEqual(frame.members, extra.items);
  moveTiles(page, ["k-dim"], first.id);
  assert.deepEqual(frame.members, ["k-blue", "k-red"], "die Regler gehören immer zu den Szenen der Gruppe");
  page.items.push(key("k-new", "red", 0, 400));
  assert.deepEqual(boardGroups(program, page).at(-1).items.map(item => item.id), ["k-new"], "neue Szenen von außen erscheinen immer");
  removeTiles(program, page, ["k-new", "k-none"]);
  assert.equal(program.cues.none, undefined);
  assert.ok(program.cues.red, "die Szene liegt noch auf einer anderen Taste");
  assert.equal(removeGroup(page, extra.id), true);
  assert.equal(page.items.some(item => item.kind === "frame"), false);
  assert.deepEqual([...first.items].sort(), ["k-blue", "k-dim", "k-move", "k-red", "k-run"]);
  assert.equal(removeGroup(page, first.id), false, "die letzte Gruppe mit Szenen bleibt");
});

test("Tasten, die sich berührten, schalten sich weiter aus, bis die Gruppe es selbst festlegt", () => {
  const program = show(), page = program.pages[0], engine = createLightkeyEngine(program, {now: () => 0});
  const press = id => engine.toggleCue(page.items.find(item => item.id === id).cue, {source: id});
  const on = () => ["red", "blue", "dim"].filter(engine.cueActive);
  press("k-red"); press("k-blue"); press("k-dim");
  assert.deepEqual(on(), ["blue", "dim"]);
  keepGroups(program, page); engine.setProgram(program);
  press("k-red");
  assert.deepEqual(on(), ["red", "dim"], "das reine Anordnen ändert nichts");
  page.groups[0].exclusive = true; engine.setProgram(program);
  press("k-dim"); press("k-dim");
  assert.deepEqual(on(), ["dim"]);
  page.groups[0].exclusive = false; engine.setProgram(program);
  press("k-red"); press("k-blue");
  assert.deepEqual(on(), ["red", "blue", "dim"]);
});

test("Eigene Werte einer Szene lassen gemeinsame Bausteine in Ruhe", () => {
  const program = show();
  program.cues.other = newCue("Andere", "red");
  assert.equal(ownPreset(program, "blue"), null, "auch die Sequenz nutzt diesen Baustein");
  assert.equal(ownPreset(program, "dim"), "dim");
  const own = needOwnPreset(program, "red");
  assert.notEqual(own, "red");
  assert.equal(needOwnPreset(program, "red"), own);
  setValue(program.presets[own], "A", "Color", {color: [0, 1, 0]});
  setValue(program.presets[own], "A", "Intensity", {intensity: .4}, 1);
  setValue(program.presets[own], "A", "custom--x", {value: [2, .5]});
  assert.deepEqual(program.presets[own].fixtures.A, {features: ["Color", "Intensity", "custom--x"], custom: {"custom--x": [2, .5]}, segments: [{color: [0, 1, 0]}, {intensity: .4}]});
  setValue(program.presets[own], "A", "Intensity", {intensity: 1});
  assert.deepEqual(program.presets[own].fixtures.A.segments, [{color: [0, 1, 0], intensity: 1}, {}]);
  assert.deepEqual(program.presets.red.fixtures.A, look(1, [1, 0, 0]));
  const engine = createLightkeyEngine(program, {now: () => 1});
  engine.setCue("red", true, {fade: 0});
  assert.deepEqual(engine.preview().values.A.color, [0, 1, 0], "die eigenen Werte liegen über den Bausteinen");
  program.presets[own].effects = [{engine: "pgb", type: "dimmer-wave", fixtures: ["A", "B"]}, {engine: "pgb", type: "dimmer-wave", fixtures: ["A"]}];
  clearValues(program.presets[own], ["A"]);
  assert.deepEqual([program.presets[own].fixtures, program.presets[own].effects.map(effect => effect.fixtures)], [{}, [["B"]]]);
});

test("Beim Bearbeiten bleibt die Bühne unverändert, bis die Szene dort gezeigt wird", () => {
  let time = 0;
  const program = show(), engine = createLightkeyEngine(program, {now: () => time});
  engine.setCue("red", true, {fade: 0});
  const stage = () => { const {A, B} = engine.output().values; return [A.intensity ?? 0, A.color ?? null, B.intensity ?? 0]; };
  time = 1;
  const before = stage(), draft = structuredClone(program);
  engine.openDraft(draft);
  engine.setCue("blue", true, {fade: 0, force: true});
  draft.presets.red.fixtures.A.segments[0].intensity = .1;
  draft.presets.blue.fixtures.A.segments[0].intensity = .9;
  assert.deepEqual(stage(), before, "die Bühne kennt den Entwurf nicht");
  assert.equal(engine.preview().values.A.intensity, .9);
  engine.onStage(() => engine.setCue("dim", true, {fade: 0}));
  assert.deepEqual(stage(), [1, [1, 0, 0], .7], "Stream Deck und iPad bedienen weiter die Bühne");
  assert.equal(engine.preview().values.B.intensity ?? 0, 0);
  engine.setProgram({...program});
  assert.equal(engine.preview().values.A.intensity, .9, "eine Änderung am Projekt verdrängt den Entwurf nicht");
  engine.draftOnStage(true);
  assert.deepEqual(stage(), [.9, [0, 0, 1], 0]);
  engine.draftOnStage(false);
  assert.deepEqual(stage(), [1, [1, 0, 0], .7]);
  engine.closeDraft(program);
  assert.deepEqual([stage(), engine.cueActive("red"), engine.cueActive("blue"), engine.drafting], [[1, [1, 0, 0], .7], true, false, false]);
});

test("Eingefrorenes Licht und Vorschau-Modus überstehen das Bearbeiten", () => {
  let time = 0;
  const program = show(), engine = createLightkeyEngine(program, {now: () => time});
  engine.setCue("red", true, {fade: 0});
  engine.setBlind("enter");
  engine.setCue("dim", true, {fade: 0});
  engine.openDraft(structuredClone(program));
  time = 5;
  assert.equal(engine.blind, false);
  assert.equal(engine.output().values.B.intensity ?? 0, 0, "auf der Bühne steht weiter der Stand vor der Vorschau");
  engine.closeDraft(program);
  assert.deepEqual([engine.blind, engine.cueActive("dim")], [true, true]);
  engine.setBlind("exit");
  engine.setFreeze(true);
  engine.openDraft(structuredClone(program));
  engine.setCue("blue", true, {fade: 0});
  assert.equal(engine.preview().values.A.intensity, .5);
  assert.equal(engine.output().values.A.intensity, 1);
  engine.closeDraft(program);
  assert.equal(engine.frozen, true);
});
