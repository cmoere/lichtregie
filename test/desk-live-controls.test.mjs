import test from "node:test";
import assert from "node:assert/strict";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {applyCurve, newEffect} from "../public/lightkey-effects.mjs";
import {fadeTemplates} from "../public/effect-curves.mjs";
import {orderFixtures} from "../public/desk-effect-editor.mjs";
import {beamKind} from "../public/desk-design.mjs";

globalThis.window ??= {};
const {normalizeLightkey} = await import("../public/lightkey-workspace.mjs");

const preset = (name, intensity, effects = []) => ({name, fixtures: {a: {features: ["Intensity"], segments: [{intensity}]}}, effects});
const cue = (name, preset, rest = {}) => ({name, items: [{kind: "preset", id: preset}], fadeIn: 0, fadeOut: 0, hold: -1, priority: 0, intensity: 1, curve: "linear", ...rest});
function desk({cues, items, presets}) {
  let at = 100;
  const program = {fixtures: {a: {map: {intensity: {}}, cells: 1}}, presets: {full: preset("Voll", 1), half: preset("Halb", .5), ...presets}, sequences: {}, cues, palette: [], bindings: [], settings: {}, raw: {}, stage: {},
    pages: [{id: "p", name: "Seite", fade: 0, priority: 0, items}]};
  const engine = createLightkeyEngine(program, {now: () => at});
  return {engine, program, wait: seconds => { at += seconds; }, light: () => Math.round((engine.preview().values.a.intensity ?? 0) * 1000) / 1000};
}
const key = (id, cue, rest = {}) => ({kind: "button", id, cue, rect: {x: 0, y: 0, width: 100, height: 40}, behavior: "toggle", ...rest});
const ramp = {...newEffect("dimmer-curve", ["a"], {curve: {points: [[0, 0], [1, 1]], bends: [false]}}), speed: .1, beatSync: false, fan: 0, size: 1, base: 0};

test("Ein Effekt beginnt mit seinem Cue, und Tempo 0 hält ihn ohne Sprung an", () => {
  const {engine, wait, light} = desk({presets: {ramp: preset("Rampe", 1, [ramp])}, cues: {c: cue("Rampe", "ramp")}, items: [key("b", "c", {controls: ["speed"]})]});
  engine.setCue("c", true, {source: "b"});
  assert.ok(light() < .02, "beginnt vorne");
  wait(3);
  assert.ok(Math.abs(light() - .3) < .01, String(light()));
  engine.setFrameModifier("b", "speed", 0); light(); wait(5);
  assert.ok(Math.abs(light() - .3) < .01, "steht still");
  engine.setFrameModifier("b", "speed", 2); light(); wait(1);
  assert.ok(Math.abs(light() - .5) < .01, "läuft von derselben Stelle weiter");
});
test("Regler einer Taste wirken nur auf ihren Cue und zusammen mit dem Rahmen", () => {
  const {engine, light} = desk({cues: {c: cue("Voll", "full")}, items: [{kind: "frame", id: "f", rect: {x: 0, y: 0, width: 300, height: 200}, members: ["b"]}, key("b", "c", {controls: ["intensity"]})]});
  engine.setCue("c", true, {source: "b"});
  engine.setFrameModifier("b", "intensity", .5);
  assert.equal(light(), .5);
  engine.setFrameModifier("f", "intensity", .5);
  assert.equal(light(), .25);
});
test("GO lässt übersprungene Cues aus, auch beim Neubeginn", () => {
  const {engine} = desk({cues: {x: cue("1", "full"), y: cue("2", "half"), z: cue("3", "full")}, items: [{kind: "cuelist", id: "l", name: "Ablauf", cues: ["x", "y", "z"], skip: ["y"], loops: true, rect: {x: 0, y: 0, width: 1, height: 1}}]});
  engine.cuelistGo("l"); assert.equal(engine.cuelistState("l").index, 0);
  assert.equal(engine.cuelistUpcoming("l"), 2);
  engine.cuelistGo("l"); assert.equal(engine.cuelistState("l").index, 2);
  engine.cuelistGo("l"); assert.equal(engine.cuelistState("l").index, 0);
  assert.equal(engine.runningCue, "x");
});
test("Überblenden von Hand: halb gemischt, zurück ohne Rest, am Ende übernimmt der nächste Cue", () => {
  const {engine, light} = desk({cues: {x: cue("1", "half"), y: cue("2", "full")}, items: [{kind: "cuelist", id: "l", name: "Ablauf", cues: ["x", "y"], rect: {x: 0, y: 0, width: 1, height: 1}}]});
  engine.cuelistGo("l"); assert.equal(light(), .5);
  assert.equal(engine.cuelistFade("l", .5), false);
  assert.equal(light(), .75);
  engine.cuelistFade("l", 0);
  assert.equal(light(), .5); assert.equal(engine.cueActive("y"), false);
  engine.cuelistFade("l", .4);
  assert.equal(engine.cuelistFade("l", 1), true);
  assert.equal(light(), 1); assert.equal(engine.cueActive("x"), false); assert.equal(engine.cuelistState("l").index, 1);
});
test("Gezeichnete Fade-Kurven gelten getrennt beim Ein- und Ausblenden und enden immer genau", () => {
  for (const curve of Object.values(fadeTemplates)) { assert.equal(applyCurve(curve, 0), 0); assert.equal(applyCurve(curve, 1), 1); }
  const {engine, wait, light} = desk({cues: {c: cue("Voll", "full", {fadeIn: 10, fadeOut: 10, curve: {points: [[0, 0], [.5, .8], [1, 1]], bends: [false, false]}, curveOut: "linear"})}, items: [key("b", "c")]});
  engine.setCue("c", true, {source: "b"}); wait(5); assert.equal(light(), .8);
  wait(5); assert.equal(light(), 1);
  engine.setCue("c", false, {source: "b"}); wait(5); assert.equal(light(), .5);
});
test("Reihenfolge der Geräte im Effekt", () => {
  const spots = {a: {x: 5, y: 1}, b: {x: 1, y: 9}, c: {x: 3, y: 4}}, place = {position: id => spots[id], name: id => ({a: "P10", b: "P2", c: "P1"})[id], address: id => ({a: 7, b: 1, c: 30})[id]};
  const order = kind => orderFixtures(kind, ["a", "b", "c"], place).join("");
  assert.deepEqual(["left", "right", "top", "bottom", "name", "address", "reverse"].map(order), ["bca", "acb", "acb", "bca", "cba", "bac", "cba"]);
});
test("Fokus, Iris und Frost werden erkannt, Automatik und Feinkanäle nicht", () => {
  assert.equal(beamKind({name: "Focus"}), "Fokus"); assert.equal(beamKind({name: "Iris"}), "Iris"); assert.equal(beamKind({name: "Frost"}), "Frost");
  assert.equal(beamKind({name: "Auto Focus"}), null); assert.equal(beamKind({name: "Focus fine"}), null); assert.equal(beamKind({name: "Speed"}), null);
});
test("Ältere Projekte: Beschriftungen ohne Kennung bekommen eine feste, defekte Kurven werden gerade", () => {
  const old = () => ({format: 1, pages: [{id: "p", name: "S", items: [{kind: "text", text: "A"}, {kind: "text", text: "B"}, {kind: "button", id: "b", cue: "c"}]}], cues: {c: {name: "C", items: [], curve: {points: "kaputt"}}}});
  const first = normalizeLightkey(old()), second = normalizeLightkey(old());
  assert.deepEqual(first.pages[0].items.map(item => item.id), second.pages[0].items.map(item => item.id));
  assert.equal(new Set(first.pages[0].items.map(item => item.id)).size, 3);
  assert.equal(first.cues.c.curve, undefined);
});
