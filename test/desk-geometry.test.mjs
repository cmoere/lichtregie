import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {beamOf, fitView, headAngle, headPan, nearestTurn, neighbour, normalizeRaster, otherPan, otherTilt, placeLabels, planDrawings, cleanTag, tagAt, tagSpot, snapBox, snapValue, stageItems, stageTint, wrapAngle, distances} from "../public/desk-geometry.mjs";
import {closeGaps, inkOn, roundCorners} from "../public/desk-live.mjs";
import {importLightkeyProject, readStage} from "../public/lightkey-import.mjs";
import {mergePrograms} from "../public/desk-convert.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";

const degree = Math.PI / 180;
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, `${message ?? ""} ${a} ≠ ${b}`);
const bytes = new Uint8Array(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url)));

test("Bühnenbild aus Lightkey: alle Geräte, richtig herum, mit Lichtrichtung, Traversen und Figuren", () => {
  const stage = readStage(bytes), {lightkey, overlays} = importLightkeyProject(bytes, {fileName: "x"});
  assert.equal(Object.keys(stage.items).length, 46);
  assert.ok(Object.keys(stage.items).every(uuid => lightkey.fixtures[uuid]), "jedes Gerät der Bühne ist auch im Pult");
  assert.deepEqual(lightkey.stage.items, stage.items);
  const by = name => stage.items[Object.keys(lightkey.fixtures).find(uuid => lightkey.fixtures[uuid].name === name)];
  // The heading stands above its lamps, the drummer behind the guitarist – as in Lightkey.
  const heading = stage.drawings.find(item => item.text === "Ambienten Leuchten"), figure = name => stage.drawings.find(item => item.figure === name);
  assert.ok(heading.y < by("P19").y && figure("drums").y < figure("guitar").y);
  const label = overlays.find(item => item.text === "Ambienten Leuchten"), kind = name => overlays.find(item => item.kind === name);
  assert.ok(kind("drums").y < kind("person").y && label.y < 60, "auch der Raumplan steht richtig herum");
  near(by("MH1").home, 1.571);
  assert.equal(by("MH1").body, "head");
  assert.equal(by("B4").body, "bar");
  assert.equal(by("B4").width, 74);
  assert.equal(by("P13").hidden ?? false, by("P13").hidden ?? false);
  assert.equal(Object.values(stage.items).filter(item => item.hidden).length, 1);
  assert.equal(stage.drawings.filter(item => item.kind === "truss").length, 13);
  assert.ok(Object.values(stage.items).every(item => [item.x, item.y, item.width, item.height, item.home].every(Number.isFinite)));
});

test("Vorschau: eigene Plätze gehen vor, übrige Geräte stehen nach dem Raumplan", () => {
  const fixtures = [{id: "a", name: "A", x: 50, y: 50}, {id: "b", name: "B", x: 0, y: 100, definition: {type: "led-bar"}}, {id: "c", name: "C", x: 1, y: 1}];
  const program = {fixtures: {A: {fixture: "a", map: {pan: {}, tilt: {}}}, B: {fixture: "b"}, X: {fixture: "weg"}}, stage: {}};
  const plan = stageItems(program, fixtures, {room: {width: 10, depth: 5}});
  assert.deepEqual(plan.map(item => [item.uuid, item.x, item.y, item.kind]), [["A", 60, 30, "head"], ["B", 0, 60, "bar"]]);
  program.stage = {items: {A: {x: 5, y: 7, home: 0}}, box: [0, 0, 100, 50]};
  const own = stageItems(program, fixtures, {});
  assert.deepEqual([own[0].x, own[0].y, own[0].home], [5, 7, 0]);
  assert.ok(own[1].y > 50, "neue Geräte stehen unter dem übernommenen Bühnenbild");
  assert.deepEqual(planDrawings([{kind: "truss", name: "", x: 0, y: 0, width: 50, height: 10}, {kind: "wall", x: 0, y: 0, width: 1, height: 1}], {width: 10, depth: 10}).map(item => [item.kind, item.width]), [["truss", 60]]);
  const merged = mergePrograms({fixtures: {}, presets: {}, sequences: {}, cues: {}, raw: {}, palette: [], pages: [], settings: {}, stage: {items: {alt: {x: 1, y: 1}}}},
    {fixtures: {}, presets: {}, sequences: {}, cues: {}, raw: {}, palette: [], pages: [], settings: {}, stage: {items: {neu: {x: 2, y: 2}}}});
  assert.deepEqual(Object.keys(merged.stage.items), ["alt", "neu"], "ein weiterer Import lässt eigene Plätze stehen");
});

test("Vorschau: alles ist sichtbar und nie verzerrt, hin und zurück stimmt", () => {
  const boxes = [{x: 0, y: 0, width: 10, height: 10}, {x: 300, y: 80, width: 10, height: 10}];
  for (const [width, height] of [[1200, 300], [500, 700]]) {
    const map = fitView(boxes, {width, height});
    for (const box of boxes) assert.ok(map.x(box.x) >= 30 && map.x(box.x) <= width - 30 && map.y(box.y) >= 30 && map.y(box.y) <= height - 30);
    near((map.x(100) - map.x(0)) / 100, (map.y(50) - map.y(0)) / 50);
    near(map.worldX(map.x(42)), 42); near(map.worldY(map.y(-7)), -7);
  }
  const zoomed = fitView(boxes, {width: 1000, height: 400, view: {zoom: 4, x: .5, y: .5}}), whole = fitView(boxes, {width: 1000, height: 400});
  near(zoomed.scale, whole.scale * 4); near(zoomed.x(150), 500);
});

test("Lichtstrahl: Richtung, Tilt und Zoom", () => {
  const spot = {home: Math.PI / 2, kind: "spot"}, head = {home: Math.PI / 2, moving: true, kind: "head"};
  assert.equal(beamOf(spot, {}, 0), null);
  assert.equal(beamOf(spot, {shutter: 0}, 1), null, "geschlossener Shutter: kein Strahl");
  near(beamOf(spot, {}, 1).angle, Math.PI / 2);
  near(beamOf(head, {pan: 0, tilt: Math.PI / 2}, 1).angle, Math.PI / 2);
  near(beamOf(head, {pan: 0, tilt: Math.PI / 2}, 1).length, 1);
  near(beamOf(head, {pan: Math.PI / 2, tilt: Math.PI / 2}, 1).angle, 0, "Pan dreht den Strahl");
  near(beamOf(head, {pan: 0, tilt: -Math.PI / 2}, 1).angle, -Math.PI / 2, "gekippter Kopf leuchtet zur anderen Seite");
  assert.ok(beamOf(head, {tilt: 0}, 1).length < .2);
  assert.ok(beamOf(spot, {zoom: 1}, 1).spread > beamOf(spot, {zoom: 0}, 1).spread * 4);
  for (const item of [head, {...head, flip: true}]) near(headPan(item, headAngle(item, .7)), .7);
  near(nearestTurn(0, Math.PI * 1.9, Math.PI * 1.5 * 2), Math.PI * 2); near(nearestTurn(0, Math.PI * 1.9, Math.PI * 1.5), 0);
  near(wrapAngle(Math.PI * 3), Math.PI);
});

test("Namen, Nachbarn, Einrasten und Fensterfarbe", () => {
  const boxes = [{x: 50, y: 50, r: 8, width: 24, height: 14}, {x: 50, y: 28, r: 8, width: 24, height: 14}, {x: 50, y: 72, r: 8, width: 24, height: 14}];
  const [middle] = placeLabels(boxes, {width: 200, height: 200});
  assert.ok(["left", "right"].includes(middle.side), "zwischen zwei Geräten steht der Name an der Seite");
  const items = [{x: 0, y: 0}, {x: 10, y: 1}, {x: 30, y: 0}, {x: 2, y: 20}];
  assert.equal(neighbour(items, items[0], "ArrowRight"), items[1]);
  assert.equal(neighbour(items, items[0], "ArrowDown"), items[3]);
  assert.equal(neighbour(items, items[0], "ArrowLeft"), null);
  assert.equal(stageTint({a: {intensity: 1, color: [1, 1, 1]}}), null, "Weiß färbt das Fenster nicht");
  assert.deepEqual(stageTint({a: {intensity: 1, color: [0, 0, .5]}, b: {intensity: 0, color: [1, 0, 0]}}), [0, 0, 1]);
});

test("Live-Seite: Tasten als Block, Lücken schließen, lesbare Schrift", () => {
  const block = [{x: 0, y: 0, width: 50, height: 20}, {x: 50, y: 0, width: 50, height: 20}, {x: 0, y: 20, width: 50, height: 20}];
  const [first, second, third] = roundCorners(block, 7);
  assert.deepEqual([first.corners[0], first.corners[1], first.corners[2]], [7, 1.5, 1.5]);
  assert.deepEqual([second.corners[1], second.corners[2], third.corners[3]], [7, 7, 7]);
  const items = [{id: "a", rect: {x: 100, y: 0, width: 50, height: 20}}, {id: "b", rect: {x: 150, y: 0, width: 50, height: 20}}, {id: "c", rect: {x: 600, y: 300, width: 40, height: 20}}, {id: "d"}];
  const before = structuredClone(items), closed = closeGaps(items, 18);
  assert.deepEqual(items, before, "die gespeicherte Seite ändert sich nicht");
  assert.deepEqual([closed.get(items[0]).x, closed.get(items[1]).x, closed.get(items[2]).x, closed.get(items[2]).y], [8, 58, 126, 38]);
  assert.deepEqual([inkOn("#ffff00"), inkOn("#0000ff"), inkOn("#ffffff")], ["#000", "#fff", "#000"]);
});

test("Eine Eigenschaft zurücknehmen lässt die anderen stehen", () => {
  const engine = createLightkeyEngine({fixtures: {A: {fixture: "a"}}, presets: {}, sequences: {}, cues: {}, pages: [], palette: []}, {now: () => 0});
  engine.override("A", "Intensity", {intensity: .5});
  engine.override("A", "Color", {color: [1, 0, 0]});
  engine.clearOverride("A", "Intensity");
  assert.deepEqual([engine.preview().values.A.intensity, engine.preview().values.A.color], [undefined, [1, 0, 0]]);
  engine.clearOverride("A", "Color");
  assert.equal(engine.overrides().size, 0);
});

test("Raster: neben einem Nachbarn einrasten, sonst auf dem Raster", () => {
  const others = [{x: 100, y: 50, point: true}, {x: 200, y: 80, width: 40, height: 10}];
  assert.deepEqual(snapBox({x: 98, y: 13, point: true}, others, {reach: 3, grid: 6}), {dx: 2, dy: -1, guides: [["x", 100]]});
  assert.deepEqual(snapBox({x: 91, y: 13, point: true}, others, {reach: 3, grid: 6}), {dx: -1, dy: -1, guides: []});
  // Edge to edge: 160 + 20 = 180 is the left edge of the bar.
  assert.equal(snapBox({x: 159, y: 80, width: 40, height: 10}, others, {reach: 3, grid: 0}).dx, 1);
  assert.deepEqual(snapBox({x: 98, y: 400, point: true}, others, {reach: 3, near: 50, grid: 0}), {dx: 0, dy: 0, guides: []}, "weit entfernte zählen nicht");
  assert.equal(snapValue(17, [18], {reach: 2, grid: 6}), 18);
  assert.equal(snapValue(16, [], {grid: 6}), 18);
  assert.deepEqual(normalizeRaster({step: "riesig", snap: false}), {snap: false, show: true, step: "middle"});
});

test("Pan und Tilt: verschiedene Winkel, gleiche Richtung", () => {
  const near = (value, wanted) => assert.ok(Math.abs(value - wanted * degree) < 1e-9, `${value / degree} statt ${wanted}`);
  near(otherPan(-120 * degree, 270 * degree), 240);
  assert.equal(otherPan(-60 * degree, 270 * degree), null, "300° sind mehr, als der Kopf kann");
  near(otherPan(-60 * degree, 315 * degree), 300);
  const over = otherTilt({pan: -60 * degree, tilt: 45 * degree}, 270 * degree);
  near(over.pan, 120); near(over.tilt, -45);
  near(nearestTurn(90 * degree, -90.1 * degree, 270 * degree), 90);
});

test("distances between two boxes, side by side and above each other", () => {
  const box = (left, top, width, height) => ({left, top, right: left + width, bottom: top + height});
  assert.deepEqual(distances(box(0, 0, 10, 10), box(30, 0, 10, 10)), [{axis: "x", from: 10, to: 30, at: 5, size: 20}]);
  assert.deepEqual(distances(box(0, 0, 10, 10), box(20, 40, 10, 10)).map(({axis, size}) => [axis, size]), [["x", 10], ["y", 30]]);
  assert.deepEqual(distances(box(0, 0, 10, 10), box(5, 5, 10, 10)), []);
});
test("a name stays on the side it was dragged to", () => {
  const boxes = [{x: 100, y: 100, r: 10, width: 30, height: 15, side: "left"}, {x: 200, y: 100, r: 10, width: 30, height: 15}];
  assert.deepEqual(placeLabels(boxes).map(label => label.side), ["left", "top"]);
});

test("Kurzname rund um das Gerät: bleibt bei jeder Größe und Drehung direkt am Gerät", () => {
  const name = {width: 30, height: 15}, round = {hw: 8, hh: 8, round: true}, bar = {hw: 60, hh: 5, turn: 0};
  // Free corner of the name to the fixture: never overlapping, never far away.
  const gapTo = (body, at) => { let near = Infinity; for (let i = 0; i <= 60; i++) for (let k = 0; k <= 30; k++) { const px = at.x - 15 + i / 2, py = at.y - 7.5 + k / 2, cos = Math.cos(body.turn ?? 0), sin = Math.sin(body.turn ?? 0), lx = px * cos + py * sin, ly = py * cos - px * sin; near = Math.min(near, body.round ? Math.hypot(px, py) - body.hw : Math.hypot(Math.max(0, Math.abs(lx) - body.hw), Math.max(0, Math.abs(ly) - body.hh))); } return near; };
  for (const body of [round, bar, {...bar, turn: Math.PI / 2}, {...bar, turn: .6}, {hw: 26, hh: 12, turn: 0}]) for (let degrees = 0; degrees < 360; degrees += 11) for (const far of [5, 40, 900]) {
    const tag = tagAt(Math.cos(degrees / 57.3) * far, Math.sin(degrees / 57.3) * far, body);
    assert.deepEqual(cleanTag(tag), tag);
    const gap = gapTo(body, tagSpot(tag, body, name));
    assert.ok(gap > .9 && gap < 12, `${JSON.stringify(body)} ${degrees}° ${far}: ${gap}`);
  }
  assert.deepEqual(tagAt(2, -50, round), [0, -1], "oben rastet ein");
  assert.notDeepEqual(tagAt(2, -50, round, true), [0, -1], "mit Strg frei");
  assert.deepEqual(tagAt(30, -40, bar), [.5, -1], "entlang der langen Seite");
  assert.deepEqual(tagAt(200, 1, bar), [1, 0]);
  assert.deepEqual(tagSpot([1, 0], round, name), {x: 25, y: 0});
  for (const wrong of [undefined, "top", [0, 0], [5, 0], [NaN, 1], [1]]) assert.equal(cleanTag(wrong), undefined);
});
test("Von Hand verschobene Kurznamen bleiben, andere weichen ihnen aus", () => {
  const box = {x: 100, y: 100, rx: 8, ry: 8, width: 30, height: 15}, spots = placeLabels([{...box, y: 130}, {...box, spot: {x: 0, y: 17.5}}], {width: 400, height: 400});
  assert.equal(spots[1].side, "free");
  assert.deepEqual(spots[1].offset, {x: 0, y: 17.5});
  assert.notEqual(spots[0].side, "top");
  const [item] = stageItems({fixtures: {a: {fixture: "f"}}, stage: {items: {a: {x: 1, y: 2, label: [0, -1]}}}}, [{id: "f", name: "PAR"}]);
  assert.deepEqual(item.tag, [0, -1]);
  assert.equal(item.side, undefined);
});

test("Kurznamen nutzen für die Darstellung dieselbe Kante wie die Kollisionsprüfung", () => {
  const [label] = placeLabels([{x:100, y:100, rx:20, ry:10, width:30, height:15, side:"right"}]);
  assert.deepEqual(label.offset, {x:37, y:0});
});
