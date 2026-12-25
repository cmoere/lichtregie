import test from "node:test";
import assert from "node:assert/strict";
import {freeLabels, movedItems, previewLayout} from "../public/lightkey-desk.mjs";

test("Vorschau: alle Geräte liegen in der Fläche, die Anordnung bleibt erhalten", () => {
  const points = [{x: 10, y: 20}, {x: 40, y: 80}, {x: 65, y: 5}];
  for (const [width, height] of [[1400, 200], [600, 500], [300, 700]]) {
    const place = previewLayout(points, {width, height, stage: {width: 800, height: 600}});
    const at = points.map(point => [place.x(point.x), place.y(point.y)]);
    for (const [x, y] of at) assert.ok(x >= 33 && x <= width - 33 && y >= 33 && y <= height - 33, `${width}×${height}: ${x}, ${y}`);
    assert.ok(at[0][0] < at[1][0] && at[1][0] < at[2][0] && at[2][1] < at[0][1] && at[0][1] < at[1][1]);
  }
  const single = previewLayout([{x: 90, y: 90}], {width: 400, height: 300, stage: {width: 800, height: 600}});
  assert.deepEqual([single.x(90), single.y(90)], [200, 150], "ein einzelnes Gerät steht in der Mitte");
});

test("Beschriftungen verdecken sich nicht", () => {
  const box = (x, y) => ({x, y, width: 30, height: 12});
  assert.deepEqual(freeLabels([box(0, 0), box(10, 5), box(40, 0), box(0, 12)]), [true, false, true, true]);
});

test("Live-Tasten verschieben: am Raster, nicht über den Rand, Rahmen nehmen ihre Tasten mit", () => {
  const items = [{id: "a", kind: "button", rect: {x: 11, y: 20, width: 100, height: 40}}, {id: "b", kind: "button", rect: {x: 200, y: 50, width: 80, height: 30}},
    {id: "f", kind: "frame", members: ["b"], rect: {x: 190, y: 30, width: 120, height: 90}}];
  const before = structuredClone(items);
  assert.deepEqual([...movedItems(items, "a", {dx: 22, dy: -3})], [["a", {x: 35, y: 15, width: 100, height: 40}]]);
  assert.deepEqual(movedItems(items, "a", {dx: -500, dy: -500}).get("a"), {x: 0, y: 0, width: 100, height: 40});
  assert.deepEqual(movedItems(items, "a", {dx: -500, dy: 13, resize: true}).get("a"), {x: 11, y: 20, width: 30, height: 55});
  const frame = movedItems(items, "f", {dx: 10, dy: 20});
  assert.deepEqual([frame.get("f").x, frame.get("f").y, frame.get("b").x, frame.get("b").y], [200, 50, 210, 70]);
  assert.deepEqual(items, before, "die Seite selbst ändert sich erst beim Loslassen");
  assert.equal(movedItems(items, "fehlt", {dx: 1, dy: 1}).size, 0);
});
