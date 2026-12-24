import assert from "node:assert/strict";
import {test} from "node:test";
import {alignItems, clampMove, distributeItems, groupBounds, itemBounds, itemsInside, layerOf, normalizePlanView, planLayers, snapMove} from "../public/room-layout.mjs";
import {createObject, interfaceRouteObjects, normalizeRoom, objectKindIds, objectMeters, searchRoomObjects} from "../public/room-model.mjs";
import {localize} from "../public/i18n.mjs";
import {demoProject} from "../public/demo-project.mjs";
import {newLight, restoreProject} from "../public/show-model.mjs";
import {outputUniverseLevels} from "../public/universe-output.mjs";

const room = {width: 12, depth: 8, height: 5};
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} statt ${expected}`);

test("Verschieben rastet in jeder Rasterweite ein", () => {
  const light = {key: "f:1", cx: 3.1, cy: 2.2};
  for (const grid of [0.25, 0.5, 1, 2]) {
    const {dx, dy, guides} = snapMove({items: [light], dx: 1.33, dy: 1.07, grid, tolerance: 0.001, room});
    near((light.cx + dx) / grid % 1, 0);
    near((light.cy + dy) / grid % 1, 0);
    assert.deepEqual(guides, []);
  }
});

test("Ausrichtungshilfen gehen vor dem Raster und melden ihre Linie", () => {
  const {dx, guides} = snapMove({items: [{key: "f:1", cx: 1, cy: 1}], others: [{cx: 4.13, cy: 6, w: 0, d: 0}], dx: 3.1, dy: 1.02, grid: 0.5, tolerance: 0.08, room});
  near(1 + dx, 4.13);
  assert.deepEqual(guides, [{axis: "x", at: 4.13}]);
});

test("Gruppen behalten ihre Abstände, auch am Raumrand", () => {
  const items = [{key: "a", cx: 1, cy: 1, w: 1, d: 1}, {key: "b", cx: 4, cy: 2, w: 2, d: 1}];
  assert.deepEqual(clampMove(items, -9, -9, room), [-0.5, -0.5]);
  assert.deepEqual(clampMove(items, 99, 99, room), [7, 5.5]);
  const {dx, dy} = snapMove({items, dx: 20, dy: 0.4, grid: 1, tolerance: 0.05, room});
  assert.ok(items[1].cx + dx + 1 <= room.width + 1e-9 && Number.isFinite(dy));
});

test("Ausrichten und Verteilen berücksichtigen Größe und Drehung", () => {
  const items = [{key: "a", cx: 1, cy: 1, w: 2, d: 1}, {key: "b", cx: 6, cy: 3, w: 1, d: 3, rotation: 90}, {key: "c", cx: 10, cy: 2, w: 1, d: 1}];
  const moved = mode => alignItems(items, mode).map((move, index) => itemBounds({...items[index], ...move}));
  for (const [mode, side] of [["left", "left"], ["right", "right"], ["top", "top"], ["bottom", "bottom"], ["centerX", "cx"], ["centerY", "cy"]]) {
    const values = moved(mode).map(box => box[side]);
    values.forEach(value => near(value, groupBounds(items)[side]));
  }
  const boxes = distributeItems(items, "x").map(move => itemBounds({...items.find(item => item.key === move.key), ...move})).sort((a, b) => a.left - b.left);
  near(boxes[1].left - boxes[0].right, boxes[2].left - boxes[1].right);
  near(boxes[0].left, 0);
  near(boxes[2].right, 10.5);
});

test("Der Auswahlrahmen nimmt nur vollständig umschlossene Elemente", () => {
  const items = [{key: "a", cx: 2, cy: 2, w: 1, d: 1}, {key: "b", cx: 5, cy: 2, w: 4, d: 1}];
  assert.deepEqual(itemsInside(items, [4, 4], [1, 1]).map(item => item.key), ["a"]);
});

test("Jedes Objekt gehört zu einer Ebene, ungültige Ansichtswerte werden ersetzt", () => {
  const ids = planLayers.map(layer => layer.id);
  const overlays = objectKindIds.map(kind => ({kind}));
  overlays.forEach((_, index) => assert.ok(ids.includes(layerOf(`o:${index}`, overlays))));
  const layer = kind => layerOf("o:0", [{kind}]);
  assert.deepEqual(["truss", "socket", "usbDmxInterface", "wall", "altar", "text"].map(layer), ["rigging", "rigging", "rigging", "building", "stage", "notes"]);
  assert.equal(layerOf("f:x"), "fixtures");
  assert.deepEqual(normalizePlanView(null), {grid: 0.5, snap: true, layers: {}});
  assert.deepEqual(normalizePlanView({grid: 3, snap: false, layers: {building: {locked: true, hidden: "ja"}, x: {hidden: true}}}),
    {grid: 0.5, snap: false, layers: {building: {locked: true}}});
});

test("Technik-Symbole und Signalweg bleiben im Projekt erhalten und verändern keine Szenen", () => {
  const project = demoProject();
  const before = restoreProject(project);
  project.room = normalizeRoom(room);
  project.overlays = [...["lightComputer", "usbExtenderSender", "usbExtenderReceiver", "usbDmxInterface"].map(kind => createObject(kind, project.room)), ...interfaceRouteObjects(project.room)];
  const after = restoreProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(after.overlays, project.overlays);
  assert.deepEqual([after.cues, after.lights], [before.cues, before.lights]);
  const lights = after.fixtures.map(() => ({...newLight(), level: 60}));
  assert.deepEqual(outputUniverseLevels({...after, lights}), outputUniverseLevels({...before, lights}));
  assert.ok(after.overlays.some(item => item.kind === "usbDmxInterface" && item.name === "EUROLITE MK2"));
  assert.ok(after.overlays.every(item => objectMeters(item, project.room).w > 0));
  assert.deepEqual(searchRoomObjects("lighting computer", text => localize(text, "en")), ["lightComputer"]);
});

test("Unbekannte Symbole einer anderen Version bleiben als Objekt im Plan", () => {
  const project = demoProject();
  project.overlays = [{kind: "neuesSymbol", name: "Extender 2", x: 10, y: 20, width: 5, height: 4, rotation: 90}, {kind: "neuesSymbol", name: "kaputt", x: 400}, null];
  assert.deepEqual(restoreProject(project).overlays, [{kind: "box", name: "Extender 2", x: 10, y: 20, width: 5, height: 4, rotation: 90}]);
});
