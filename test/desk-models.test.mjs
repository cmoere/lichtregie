import assert from "node:assert/strict";
import {test} from "node:test";
import {models, outlinePaths, outlines, plainColor, shapesOf, solid} from "../public/desk-models.mjs";
import {modelSizes} from "../public/desk-model-sizes.mjs";
import {figures} from "../public/desk-figures.mjs";
import {objectFrom, objectGroups, otherFigure} from "../public/desk-stage-tools.mjs";
import {modelGeometry} from "../public/model-mesh.mjs";
import {renderModel} from "../public/model-picture.mjs";
import {objectPlace} from "../public/desk-space.mjs";
import {createObject, kindVersions, mainKind, mainKindIds, normalizeObject, objectKinds, objectMeters, otherVersion, roomBodies, searchRoomObjects} from "../public/room-model.mjs";
import {planDrawings} from "../public/desk-geometry.mjs";

test("Jedes Bühnenobjekt hat einen echten Körper, eine gespeicherte Größe und eine Ansicht von vorn und oben", () => {
  const groups = new Set(objectGroups.map(([key]) => key));
  assert.ok(Object.keys(models).length >= 630);
  assert.deepEqual(Object.keys(modelSizes), Object.keys(models), "node scripts/build-model-sizes.mjs ausführen");
  for (const [key, model] of Object.entries(models)) {
    const {parts, size} = solid(key);
    assert.ok(groups.has(model.group), key);
    size.forEach((value, axis) => { assert.ok(value > 0 && value < 12, `${key} ${axis} ${value}`); assert.ok(Math.abs(value - modelSizes[key][axis]) < .002, `${key}: Größe veraltet`); });
    for (const {cells} of parts) for (const {points, normals, faces} of cells) { assert.equal(points.length, normals.length, key); assert.ok(faces.every(face => face.length === 3 && face.every(index => points[index])), key); assert.ok(points.flat().every(Number.isFinite), key); }
    for (const side of ["front", "top"]) assert.ok(outlines(key, side).length && outlinePaths(key, side).every(d => /^M[-\d. LMZe]+Z$/.test(d)), `${key} ${side}`);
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

test("Jedes Objekt hat genau eine Farbe: grau oder die gewählte, auf Bildern und in 3D", () => {
  const THREE = {BufferGeometry: class { userData = {}; attributes = {}; setAttribute(name, value) { this.attributes[name] = value; } computeBoundingSphere() {} computeBoundingBox() {} }, Float32BufferAttribute: class { constructor(array) { this.array = array; } }, Color: class {}};
  for (const key of ["tree", "bus", "choir", "flowers", "rainbow", "trafficlight", "drums"]) for (const color of [null, "#cc3322"]) {
    const {array} = modelGeometry(THREE, key, color).attributes.color, tones = new Set();
    for (let at = 0; at < array.length; at += 3) tones.add(array.slice(at, at + 3).join());
    assert.equal(tones.size, 1, key);
    // The picture has light and shade of the same colour: the parts of red, green and blue stay the same.
    const {data} = renderModel(key, 60, 60, {color}), tone = [1, 3, 5].map(at => parseInt((color ?? plainColor).slice(at, at + 2), 16));
    for (let at = 0; at < data.length; at += 4) if (data[at + 3] && Math.max(...data.slice(at, at + 3)) < 250) { const share = data[at] / tone[0]; assert.ok(Math.abs(data[at + 1] - tone[1] * share) < 2.5 && Math.abs(data[at + 2] - tone[2] * share) < 2.5, key); }
  }
});

test("Objekte haben Versionen; beim Wechsel bleiben Ort, Farbe, Drehung und eigene Größe", () => {
  const shapes = Object.values(models).filter(({of}) => of);
  assert.ok(shapes.length > 200);
  for (const [key, {of}] of Object.entries(models)) if (of) { assert.ok(models[of] && !models[of].of, key); assert.ok(shapesOf(key).includes(key) && shapesOf(key)[0] === of, key); }
  const chair = {id: "a", ...objectFrom("chair"), x: 5, y: 10, color: "#cc3322", turn: 45}, stool = otherFigure(chair, "chairoffice");
  assert.deepEqual([stool.x, stool.color, stool.turn, stool.id, stool.figure], [5, "#cc3322", 45, "a", "chairoffice"]);
  assert.ok(Math.abs(stool.y + stool.height / 2 - chair.y - chair.height / 2) < .11, "steht weiter am Boden");
  const big = otherFigure({...chair, width: chair.width * 2, height: chair.height * 2}, "chairoffice");
  assert.ok(Math.abs(big.height / stool.height - 2) < .02);
  // The plan of the room
  const room = {width: 20, depth: 16, height: 7};
  assert.ok(mainKindIds.every(kind => !objectKinds[kind].of) && !searchRoomObjects("").includes("model_chairoffice") && searchRoomObjects("Bürostuhl").includes("model_chairoffice"));
  for (const kind of Object.keys(objectKinds)) for (const version of kindVersions(kind)) assert.ok(objectKinds[version.kind] && models[version.body] && mainKind(version.kind) === kindVersions(kind)[0].kind, kind);
  for (const kind of Object.keys(objectKinds)) if (objectKinds[kind].of) assert.ok(kindVersions(kind).length > 1, kind);
  const item = {...createObject("sofa", room), rotation: 30, color: "#cc3322", id: "s1"}, next = otherVersion(item, "model_sofacorner", room), before = objectMeters(item, room), after = objectMeters(next, room);
  assert.deepEqual([next.kind, next.rotation, next.color, next.id, next.name], ["model_sofacorner", 30, "#cc3322", "s1", objectKinds.model_sofacorner.label]);
  assert.ok(Math.abs(before.cx - after.cx) < .01 && Math.abs(before.cy - after.cy) < .01 && normalizeObject(next));
});

test("Eine andere Version aus dem Web-Plan kommt am PC an, ein ganz anderes Objekt nicht", async () => {
  const {mergedObjects, mergePlan, planChanges, planCopy} = await import("../public/plan-edit.mjs"), room = {width: 12, depth: 8, height: 5};
  const project = {room, fixtures: [], aimTargets: [], overlays: [createObject("sofa", room)]}, sent = planCopy(project), edit = kind => ({...sent, overlays: [otherVersion(sent.overlays[0], kind, room)]});
  const merged = mergePlan(project, planChanges(sent, edit("model_sofatwo")));
  assert.equal(mergedObjects(project, merged).overlays[0].kind, "model_sofatwo");
  assert.equal(planChanges(sent, edit("altar")).count, 0);
});
