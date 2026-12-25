import test from "node:test";
import assert from "node:assert/strict";
import {movedItems} from "../public/lightkey-desk.mjs";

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
