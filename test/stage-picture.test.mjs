import test from "node:test";
import assert from "node:assert/strict";
import {freeLabels, previewLayout} from "../public/stage-picture.mjs";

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
