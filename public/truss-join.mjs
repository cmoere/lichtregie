// Trusses connect by themselves: the end of one sticks to the end of another or anywhere along it, and a corner block shows
// the connection. Pure geometry; a truss is a line of points in any unit.
import {arcPoints} from "./desk-objects.mjs";

const degree = Math.PI / 180;
/** Middle line of a truss of the stage drawing, in units of the stage. */
export function trussLine(item) {
  if (item.points && !item.arc) return item.points;
  const turn = (item.rotation ?? 0) * degree, flat = item.width >= item.height, own = item.arc ? arcPoints(item) : flat ? [[-item.width / 2, 0], [item.width / 2, 0]] : [[0, -item.height / 2], [0, item.height / 2]];
  return own.map(([x, y]) => [item.x + x * Math.cos(turn) - y * Math.sin(turn), item.y + x * Math.sin(turn) + y * Math.cos(turn)]);
}
/** Middle line of a truss of the room plan, in metres. */
export function planLine({cx, cy, w, d, rotation = 0}) {
  const long = w >= d, half = (long ? w : d) / 2, turn = rotation * degree, [ux, uy] = long ? [Math.cos(turn), Math.sin(turn)] : [-Math.sin(turn), Math.cos(turn)];
  // A tower is a point seen from above.
  return Math.max(w, d) < .7 ? [[cx, cy]] : [[cx - ux * half, cy - uy * half], [cx + ux * half, cy + uy * half]];
}
const ends = line => line.length > 1 ? [line[0], line.at(-1)] : line;
const closed = line => line.length > 2 && Math.hypot(line[0][0] - line.at(-1)[0], line[0][1] - line.at(-1)[1]) < .01;
/** Nearest place on a line of points: {x, y, far, angle}. */
export function nearestOn(line, [px, py]) {
  let best = null;
  if (line.length === 1) return {x: line[0][0], y: line[0][1], far: Math.hypot(line[0][0] - px, line[0][1] - py), angle: 0};
  for (let index = 1; index < line.length; index++) {
    const [ax, ay] = line[index - 1], [bx, by] = line[index], dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy, share = long ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / long)) : 0, x = ax + dx * share, y = ay + dy * share, far = Math.hypot(x - px, y - py);
    if (!best || far < best.far) best = {x, y, far, angle: Math.atan2(dy, dx)};
  }
  return best;
}
/**
 * How a truss has to move so that it connects: {dx, dy, x, y, other}, or null. line: the truss where it is held now; others: lines;
 * reach: how close it has to be. End to end comes before the end on the side of another one.
 */
export function joinTruss(line, others, reach) {
  let best = null;
  const offer = (dx, dy, x, y, other, rank) => { const far = Math.hypot(dx, dy); if (far <= reach && (!best || rank < best.rank || rank === best.rank && far < best.far)) best = {dx, dy, x, y, other, rank, far}; };
  others.forEach((other, index) => {
    const mine = closed(line) ? [] : ends(line), theirs = closed(other) ? [] : ends(other);
    for (const [ax, ay] of mine) {
      for (const [bx, by] of theirs) offer(bx - ax, by - ay, bx, by, index, 0);
      const side = nearestOn(other, [ax, ay]);
      offer(side.x - ax, side.y - ay, side.x, side.y, index, 1);
    }
    for (const [bx, by] of theirs) { const side = nearestOn(line, [bx, by]); offer(bx - side.x, by - side.y, bx, by, index, 1); }
  });
  return best && {dx: best.dx, dy: best.dy, x: best.x, y: best.y, other: best.other};
}
/** Places where trusses are connected: [{x, y, angle, members: [indexes]}]. near: how exact they have to meet. */
export function trussJoints(lines, near) {
  const found = [];
  lines.forEach((line, index) => {
    if (closed(line)) return;
    for (const end of ends(line)) lines.forEach((other, at) => {
      if (at === index) return;
      const place = nearestOn(other, end);
      if (place.far > near) return;
      const same = found.find(joint => Math.hypot(joint.x - place.x, joint.y - place.y) <= near * 2);
      if (same) same.members = [...new Set([...same.members, index, at])]; else found.push({x: place.x, y: place.y, angle: place.angle, members: [index, at]});
    });
  });
  return found;
}
/** Every truss that hangs together with one of the given ones. */
export function connectedTrusses(lines, start, near) {
  const all = new Set(start), joints = trussJoints(lines, near);
  for (let grown = true; grown;) { grown = false; for (const {members} of joints) if (members.some(index => all.has(index))) for (const index of members) if (!all.has(index)) { all.add(index); grown = true; } }
  return [...all];
}
