import test from "node:test";
import assert from "node:assert/strict";
import {beamEnd, cameraDistance, fixturePlace, isHanging, lightDirection, linePoints, objectPlace, stageSpace, unitsPerMetre} from "../public/desk-space.mjs";

const near = (a, b, message) => a.forEach((value, index) => assert.ok(Math.abs(value - b[index]) < .01, `${message ?? ""} ${a} / ${b}`));
const floor = {kind: "area", floor: true, x: 0, y: 78, width: 270, height: 34};
const space = stageSpace([{x: -90, y: -54}, {x: 90, y: -54}], [floor]);

test("the floor of the drawing is height 0, higher in the drawing is higher in the room", () => {
  assert.equal(space.ground, 61);
  assert.equal(space.middle, 0);
  const lamp = fixturePlace({x: 19, y: 61 - unitsPerMetre * 3}, space);
  near([lamp.x, lamp.y, lamp.z], [1, 3, 0]);
  const front = fixturePlace({x: 0, y: -100}, space, 5);
  assert.equal(front.z, 5);
  const below = fixturePlace({x: 0, y: 70}, space);
  assert.ok(below.y > 0 && below.y < .2 && below.z > .8, "fixtures in front of the floor stand on it, nearer to the audience");
});
test("people stand on the floor, a cross keeps its height", () => {
  const person = objectPlace({kind: "figure", figure: "singer", x: 0, y: 40, width: 17, height: 34}, space), cross = objectPlace({kind: "figure", figure: "cross", x: 0, y: -14, width: 27, height: 44}, space);
  assert.equal(person.y, person.height / 2);
  assert.ok(cross.y > 3 && cross.z < 0);
  assert.equal(objectPlace({kind: "truss", x: 0, y: 0, width: 10, height: 0, depth: 5}, space).z, 5);
  near(linePoints({kind: "truss", depth: 5, points: [[-19, 61], [19, 42]]}, space)[1], [1, 1, 5]);
});
test("moving heads: the lower edge of the position circle is the audience", () => {
  const head = {moving: true, home: Math.PI / 2, flip: false}, place = {x: 0, y: 5, z: 0};
  near(lightDirection(head, {pan: 0, tilt: 0}, place, true), [0, -1, 0], "hanging, middle of the circle: down");
  near(lightDirection(head, {pan: 0, tilt: 0}, place, false), [0, 1, 0], "standing: up");
  near(lightDirection(head, {pan: 0, tilt: Math.PI / 2}, place, true), [0, 0, 1], "to the audience");
  near(lightDirection(head, {pan: Math.PI / 2, tilt: Math.PI / 2}, place, true), [1, 0, 0], "pan as in the drawing");
  assert.equal(isHanging({y: 5}, Math.PI / 2), true);
  assert.equal(isHanging({y: .2}, Math.PI / 2), false);
  assert.equal(isHanging({y: .2}, -Math.PI / 2), true);
});
test("lights from the front shine back onto the stage, house lights straight down", () => {
  const front = lightDirection({home: Math.PI / 2, kind: "par"}, {}, {x: 0, y: 5, z: 5}, true);
  assert.ok(front[2] < 0 && front[1] < 0);
  near(lightDirection({home: Math.PI / 2, kind: "lamp"}, {}, {x: 0, y: 5, z: 8}, true), [0, -1, 0]);
  assert.ok(lightDirection({away: true, home: 0}, {}, {x: 0, y: 3, z: 0}, true)[2] > .8);
});
test("beams end on the floor, on the wall or in the air", () => {
  assert.deepEqual(beamEnd({x: 0, y: 4, z: 0}, [0, -1, 0]), {far: 4, on: "floor", point: [0, 0, 0]});
  assert.equal(beamEnd({x: 0, y: 2, z: 1}, [0, 0, -1]).on, "wall");
  assert.equal(beamEnd({x: 0, y: 2, z: 1}, [0, 0, 1], {most: 9}).far, 9);
});
test("the camera goes back until everything is in the picture", () => {
  const view = {yaw: 0, pitch: 0, middle: [0, 0, 0], wide: .5, aspect: 2};
  assert.equal(cameraDistance([[0, 5, 0], [0, -5, 0]], view), 10);
  assert.equal(cameraDistance([[0, 5, 3]], view), 13);
  assert.equal(cameraDistance([[10, 0, 0]], view), 10);
});
