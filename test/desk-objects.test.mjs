import test from "node:test";
import assert from "node:assert/strict";
import {alignObjects, bendObject, boxOf, createObject, flipObject, hitObject, moveObject, normalizeObjects, orderObjects, resizeObject, shapeLibrary, turnObject} from "../public/desk-objects.mjs";
import {bodyNames, gridOf, isWide} from "../public/desk-bodies.mjs";
import {figures} from "../public/desk-figures.mjs";
import {refineBody, stageItems} from "../public/desk-geometry.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
const near = (a, b, by = .02) => assert.ok(Math.abs(a - b) <= by, `${a} ≈ ${b}`);
const box = (rest = {}) => ({id: "a", kind: "area", x: 100, y: 50, width: 40, height: 20, ...rest});

test("Objekte: jede Form lässt sich anlegen, verschieben und drehen", () => {
  for (const [key, , item] of shapeLibrary) {
    const made = createObject(item, {x: 10, y: 20}, key), moved = moveObject(made, 5, -5);
    assert.deepEqual([moved.x, moved.y], [15, 15]);
    if (made.points) { assert.deepEqual([boxOf(made.points).x, boxOf(made.points).y], [10, 20]); assert.deepEqual([boxOf(moved.points).x, boxOf(moved.points).y], [15, 15]); }
    let turned = made; for (let step = 0; step < 4; step++) turned = turnObject(turned, 90);
    near(turned.width, made.width, .1); near(turned.height, made.height, .1);
  }
  assert.equal(shapeLibrary.find(([key]) => key === "rect")[2].x, undefined, "die Vorlage bleibt unverändert");
});
test("Größe ändern hält die gegenüberliegende Ecke fest, auch gedreht", () => {
  const next = resizeObject(box(), [1, 1], 140, 80);
  assert.deepEqual([next.x - next.width / 2, next.y - next.height / 2, next.width, next.height], [80, 40, 60, 40]);
  const turned = box({rotation: 90}), corner = item => { const a = (item.rotation ?? 0) * Math.PI / 180; return [item.x - Math.cos(a) * item.width / 2 + Math.sin(a) * item.height / 2, item.y - Math.sin(a) * item.width / 2 - Math.cos(a) * item.height / 2]; };
  const before = corner(turned), after = corner(resizeObject(turned, [1, 1], 80, 90));
  near(before[0], after[0]); near(before[1], after[1]);
  const kept = resizeObject(box(), [1, 1], 160, 55, {keep: true}); near(kept.width / kept.height, 2);
  assert.ok(resizeObject(box(), [1, 0], -500, 0).width >= 3, "nie kleiner als das Mindestmaß");
});
test("Linien: Punkt ziehen, Punkt einfügen, spiegeln", () => {
  const line = createObject(shapeLibrary.find(([key]) => key === "line")[2], {x: 0, y: 0}, "l"), bent = bendObject(line, 1, 0, 30, {insert: true});
  assert.equal(bent.points.length, 3); assert.equal(bent.height, 30); assert.equal(line.points.length, 2);
  assert.deepEqual(flipObject(bent, "y").points[1], [0, 0]);
  const arc = flipObject({...box(), kind: "truss", arc: [-90, 0]}, "x"); assert.deepEqual(arc.arc, [180, 270]);
});
test("Treffer: leere Flächen nur am Rand, gefüllte überall, Bögen auf der Linie", () => {
  assert.equal(hitObject(box(), 100, 50), false); assert.equal(hitObject(box(), 80.5, 50), true); assert.equal(hitObject(box({filled: true}), 100, 50), true);
  const arc = {...box({width: 40, height: 40}), kind: "truss", arc: [-90, 0], thick: 2};
  assert.equal(hitObject(arc, 100 + 20 * Math.SQRT1_2, 50 - 20 * Math.SQRT1_2), true); assert.equal(hitObject(arc, 86, 64), false);
});
test("Reihenfolge, Ausrichten, gleichmäßig verteilen, fehlende Kennungen", () => {
  const list = normalizeObjects([box({id: undefined}), box({id: "a"}), box({id: "a"}), {kaputt: true}]);
  assert.equal(list.length, 3); assert.equal(new Set(list.map(item => item.id)).size, 3);
  assert.deepEqual(orderObjects([{id: 1}, {id: 2}, {id: 3}], new Set([1]), "front").map(item => item.id), [2, 3, 1]);
  const things = [box({id: "a", x: 0}), box({id: "b", x: 10, width: 10}), box({id: "c", x: 90})];
  assert.deepEqual([...alignObjects(things, "left").values()].map(([x]) => x), [0, -15, 0]);
  assert.deepEqual([...alignObjects(things, "spreadX")].map(([id, [x]]) => [id, x]), [["a", 0], ["b", 45], ["c", 90]]);
});
test("Gerätesymbole: Raster, genauere Formen und eigene Wahl", () => {
  assert.deepEqual(gridOf(25, 20, 20), [5, 5]); assert.deepEqual(gridOf(8, 40, 10), [1, 8]); assert.deepEqual(gridOf(3, 13, 7), [1, 3]);
  assert.equal(refineBody("spot", "led-par"), "par"); assert.equal(refineBody("head", "moving-head-wash"), "wash"); assert.equal(refineBody("panel", "matrix", 25), "matrix"); assert.equal(refineBody("bar", "pixel-bar"), "bar");
  const program = {fixtures: {u: {fixture: "f", map: {}}}, stage: {items: {u: {x: 1, y: 2, body: "spot", shape: "ring"}}}}, [item] = stageItems(program, [{id: "f", name: "P1", definition: {type: "led-par"}}], {});
  assert.equal(item.kind, "ring"); assert.ok(Object.keys(bodyNames).includes("ring") && !isWide("ring"));
  for (const entry of Object.values(figures)) assert.ok(entry.name && entry.ratio > 0 && (typeof entry.draw === "function" || entry.tall > 0));
  for (const key of ["singer", "guitar", "drums", "keys", "desk", "speaker"]) assert.ok(figures[key], `${key} aus älteren Projekten`);
});
test("Geräteoptionen: Dimmerbereich und Versatz ändern die DMX-Werte, der Master schaltet weiter ganz aus", () => {
  const mode = {channels: [{id: "d"}, {id: "p"}, {id: "t"}]}, map = {intensity: "d", color: {}, pan: {channel: "p", range: 540}, tilt: {channel: "t", range: 270}};
  const out = (info, value, master = 1) => {
    const program = {fixtures: {u: {fixture: "f", map, ...info}}, presets: {}, sequences: {}, cues: {}, pages: [], palette: [], bindings: [], settings: {}, raw: {}, stage: {}}, engine = createLightkeyEngine(program, {now: () => 1});
    engine.setMaster(master); engine.override("u", "Intensity", {intensity: value});
    return engine.lights(engine.output(), [{id: "f"}], () => mode)[0].values;
  };
  assert.equal(out({}, 1).d, 255); assert.equal(out({}, 0).d, 0);
  assert.equal(out({minDimmer: .2, maxDimmer: .6}, 0).d, 51); assert.equal(out({minDimmer: .2, maxDimmer: .6}, 1).d, 153);
  assert.equal(out({minDimmer: .2}, 1, 0).d, 0, "Master aus bleibt dunkel");
  assert.equal(out({panOffset: 54}, 1).p - out({}, 1).p, Math.round(255 * .6) - 128);
  assert.ok(out({tiltOffset: -27}, 1).t < out({}, 1).t);
});
