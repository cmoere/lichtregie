import assert from "node:assert/strict";
import test from "node:test";
import {connectedTrusses, joinTruss, nearestOn, planLine, trussJoints, trussLine} from "../public/truss-join.mjs";

const bar = (x, y, width, height, more = {}) => ({kind: "truss", x, y, width, height, ...more});

test("the middle line of a truss follows its shape and turn", () => {
  assert.deepEqual(trussLine(bar(50, 10, 40, 5)), [[30, 10], [70, 10]]);
  assert.deepEqual(trussLine(bar(50, 10, 5, 40)), [[50, -10], [50, 30]]);
  const turned = trussLine(bar(0, 0, 20, 5, {rotation: 90}));
  assert.ok(Math.abs(turned[0][0]) < 1e-9 && Math.abs(turned[0][1] + 10) < 1e-9);
  assert.deepEqual(trussLine(bar(5, 5, 10, 10, {points: [[0, 0], [10, 10]]})), [[0, 0], [10, 10]]);
  assert.deepEqual(planLine({cx: 2, cy: 1, w: 4, d: .3}), [[0, 1], [4, 1]]);
  assert.deepEqual(planLine({cx: 2, cy: 1, w: .4, d: .4}), [[2, 1]]);
});

test("a truss dragged near another one connects end to end or on its side", () => {
  const beam = [[0, 0], [100, 0]];
  assert.deepEqual(joinTruss([[103, 2], [150, 2]], [beam], 6), {dx: -3, dy: -2, x: 100, y: 0, other: 0});
  // The top of a leg hangs under the beam.
  assert.deepEqual(joinTruss([[40, 4], [40, 60]], [beam], 6), {dx: 0, dy: -4, x: 40, y: 0, other: 0});
  // An end is more important than a nearer place on the side.
  assert.deepEqual(joinTruss([[97, 1], [97, 60]], [beam], 6), {dx: 3, dy: -1, x: 100, y: 0, other: 0});
  assert.equal(joinTruss([[40, 9], [40, 60]], [beam], 6), null);
  assert.equal(joinTruss([[0, 0], [1, 1]], [], 6), null);
});

test("joints are found once and connected trusses belong together", () => {
  const lines = [[[0, 0], [100, 0]], [[0, 0], [0, 80]], [[100, 0], [100, 80]], [[300, 0], [400, 0]]], joints = trussJoints(lines, .5);
  assert.equal(joints.length, 2);
  assert.deepEqual(joints.map(({x, y}) => [x, y]).sort((a, b) => a[0] - b[0]), [[0, 0], [100, 0]]);
  assert.deepEqual(connectedTrusses(lines, [1], .5).sort(), [0, 1, 2]);
  assert.deepEqual(connectedTrusses(lines, [3], .5), [3]);
  assert.equal(nearestOn([[0, 0], [10, 0]], [4, 3]).far, 3);
});
