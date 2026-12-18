import assert from "node:assert/strict";
import {test} from "node:test";
import {buildRoomTemplate, createObject, normalizeObject, objectMeters, objectFromMeters, resizeRoom, normalizeRoom, searchRoomObjects} from "../public/room-model.mjs";
import {roomProps, propFootprint} from "../public/room-props.mjs";
import {localize} from "../public/i18n.mjs";
import {restoreProject} from "../public/show-model.mjs";
import {demoProject} from "../public/demo-project.mjs";
import {fixtureHeight} from "../public/stage-view.mjs";

test("Kirchen-Vorlage baut einen maßstäblichen Raum", () => {
  const {room, objects} = buildRoomTemplate("church", {width: 14, depth: 26, height: 10, balcony: 4, pillars: 3});
  assert.deepEqual([room.width, room.depth, room.height], [14, 26, 10]);
  const kinds = objects.map(item => item.kind);
  for (const kind of ["wall", "stage", "steps", "altar", "pews", "balcony", "pillar", "truss", "door"]) assert.ok(kinds.includes(kind), kind);
  assert.equal(kinds.filter(kind => kind === "pillar").length, 6);
  const altarRoom = objectMeters(objects.find(item => item.kind === "stage"), room);
  assert.ok(Math.abs(altarRoom.h - 0.45) < 0.01);
});

test("Meter und Prozent werden verlustfrei umgerechnet", () => {
  const room = normalizeRoom({width: 20, depth: 10, height: 6});
  const item = objectFromMeters({kind: "stage", name: "Bühne", cx: 10, cy: 2, w: 8, d: 4, h: 1}, room);
  const back = objectMeters(item, room);
  assert.ok(Math.abs(back.cx - 10) < 0.01 && Math.abs(back.w - 8) < 0.01 && Math.abs(back.h - 1) < 0.01);
  assert.equal(normalizeObject({kind: "rakete", name: "", x: 1, y: 1, width: 1, height: 1}), null);
});

test("Raumgröße ändern behält die Positionen in Metern", () => {
  const state = {room: {width: 10, depth: 10, height: 5}, fixtures: [{x: 50, y: 50}], overlays: []};
  resizeRoom(state, {width: 20});
  assert.equal(state.fixtures[0].x, 25);
  assert.equal(state.room.width, 20);
});

test("Raum und Höhen bleiben im Projekt erhalten", () => {
  const project = demoProject();
  project.room = {width: 14, depth: 26, height: 10};
  project.overlays = [{kind: "truss", name: "T1", x: 10, y: 20, width: 80, height: 2, z: 5}];
  project.fixtures[0].z = 5.2;
  project.fixtures[0].aim = 40;
  const restored = restoreProject(project);
  assert.equal(restored.room.depth, 26);
  assert.equal(restored.overlays[0].z, 5);
  assert.equal(restored.fixtures[0].z, 5.2);
  assert.equal(restored.fixtures[0].aim, 40);
});

test("Scheinwerfer unter einer Traverse hängen an der Traverse", () => {
  const room = normalizeRoom({width: 10, depth: 10, height: 8});
  const overlays = [{kind: "truss", name: "", x: 10, y: 48, width: 80, height: 4, z: 6}];
  assert.equal(fixtureHeight({x: 50, y: 50, type: "led-par"}, room, overlays), 5.75);
  assert.equal(fixtureHeight({x: 50, y: 50, type: "uplight"}, room, overlays), 0.25);
});

test("Neue Raumobjekte bleiben maßstäblich und lassen sich in beiden Sprachen finden", () => {
  const project = demoProject();
  const room = normalizeRoom({width:20,depth:16,height:7});
  project.room = room;
  project.overlays = Object.keys(roomProps).map(id => createObject(id,room));
  const restored = restoreProject(project);
  assert.deepEqual(restored.overlays, project.overlays);
  for (const item of restored.overlays) {
    const {w,d} = objectMeters(item,room);
    const prop = roomProps[item.kind];
    assert.ok(Math.abs(w-prop.w)<0.001 && Math.abs(d-prop.d)<0.001,item.kind);
    assert.equal(propFootprint(prop.parts,w,d).length,prop.parts.length);
  }
  assert.deepEqual(searchRoomObjects("KABELSchutz"),["cableBridge"]);
  assert.deepEqual(searchRoomObjects("truss corner",text=>localize(text,"en")),["trussCorner"]);
  assert.deepEqual(searchRoomObjects("kein passender Begriff"),[]);
});
