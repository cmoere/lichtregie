import assert from "node:assert/strict";
import {test} from "node:test";
import {models, outlinePaths, outlines, solid, tintTone, tones} from "../public/desk-models.mjs";
import {modelSizes} from "../public/desk-model-sizes.mjs";
import {figures} from "../public/desk-figures.mjs";
import {objectFrom, objectGroups} from "../public/desk-stage-tools.mjs";
import {objectPlace} from "../public/desk-space.mjs";
import {createObject, objectKinds, objectMeters, roomBodies, searchRoomObjects} from "../public/room-model.mjs";
import {planDrawings} from "../public/desk-geometry.mjs";

test("Jedes Bühnenobjekt hat einen echten Körper, eine gespeicherte Größe und eine Ansicht von vorn und oben", () => {
  const groups = new Set(objectGroups.map(([key]) => key));
  assert.ok(Object.keys(models).length >= 250);
  assert.deepEqual(Object.keys(modelSizes), Object.keys(models), "node scripts/build-model-sizes.mjs ausführen");
  for (const [key, model] of Object.entries(models)) {
    const {parts, size} = solid(key);
    assert.ok(groups.has(model.group), key);
    size.forEach((value, axis) => { assert.ok(value > 0 && value < 9, `${key} ${axis} ${value}`); assert.ok(Math.abs(value - modelSizes[key][axis]) < .002, `${key}: Größe veraltet`); });
    for (const {tone, cells} of parts) { assert.ok(tones[tone], `${key}: ${tone}`); for (const {points, normals, faces} of cells) { assert.equal(points.length, normals.length, key); assert.ok(faces.every(face => face.length === 3 && face.every(index => points[index])), key); assert.ok(points.flat().every(Number.isFinite), key); } }
    for (const side of ["front", "top"]) assert.ok(outlines(key, side).length && outlinePaths(key, side).every(({d}) => /^M[-\d. LMZe]+Z$/.test(d)), `${key} ${side}`);
    assert.ok(tones[tintTone(key)], key);
  }
  assert.equal(new Set(Object.values(models).map(({name}) => name)).size, Object.keys(models).length, "Namen sind eindeutig");
});

test("Objekte kommen in echter Größe auf die Bühne; Hängendes behält seine Höhe, Stehendes steht am Boden", () => {
  assert.deepEqual(Object.keys(figures), Object.keys(models));
  for (const key of Object.keys(figures)) { const item = objectFrom(key); assert.ok(item.kind === "figure" && item.width > 0 && item.height > 0, key); }
  const sofa = objectFrom("sofa");
  assert.ok(Math.abs(sofa.width / 19 - modelSizes.sofa[0]) < .06);
  const space = {ground: 60, middle: 0, width: 10, height: 5};
  assert.equal(objectPlace({...sofa, x: 0, y: -20}, space).y, sofa.height / 19 / 2);
  assert.ok(objectPlace({...sofa, x: 0, y: -20, lift: .5}, space).y - sofa.height / 19 / 2 > .49);
  assert.ok(objectPlace({...objectFrom("mirrorball"), x: 0, y: -20}, space).y > 3);
});

test("Dieselben Objekte stehen im Raumplan bereit und werden gespeichert", () => {
  const room = {width: 20, depth: 16, height: 7}, own = Object.entries(objectKinds).filter(([, info]) => info.model);
  assert.ok(own.length > 200);
  for (const [kind, info] of own) { const item = createObject(kind, room), m = objectMeters(item, room); assert.equal(kind, `model_${info.model}`); assert.ok(Math.abs(m.w - info.w) < .002 && Math.abs(m.d - info.d) < .002, kind); }
  for (const key of Object.values(roomBodies)) assert.ok(models[key], key);
  assert.ok(searchRoomObjects("Krippenspiel").includes("model_nativity"));
  assert.equal(planDrawings([{kind: "model_sofa", x: 1, y: 1, width: 10, height: 5}], room)[0].figure, "sofa");
});
