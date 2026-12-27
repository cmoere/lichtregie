// Cable ways: how a stretch of cable is laid (floor, duct, ceiling, truss …), the things in the
// room that cables run along, and finding a way over them. Pure geometry in metres.
import {normalizeRoom, objectKinds, objectMeters} from "./room-model.mjs";

/** z: fixed height of the stretch; without it the height of the duct or truss counts. dash: line in the plan, cover: drawn in a casing. */
export const cableWays = Object.freeze({
  floor: {label: "Auf dem Boden", z: () => 0}, bridge: {label: "Unter der Kabelbrücke", z: () => 0, cover: true}, stage: {label: "Unter der Bühne", z: () => 0, dash: "5 4"}, floorDuct: {label: "Im Bodenkanal", z: () => 0, cover: true},
  duct: {label: "Im Kabelkanal", cover: true}, tray: {label: "Auf der Kabelrinne", cover: true}, wall: {label: "An der Wand", dash: "14 4"}, ceiling: {label: "An der Decke", z: room => room.height, dash: "9 5"},
  truss: {label: "An der Traverse", dash: "3 5"}, hang: {label: "Frei gehängt", dash: "1 6"}
});
export const cableWayIds = Object.freeze(Object.keys(cableWays));
/** Objects that cables run along: kind → way. */
export const routeKinds = Object.freeze({cableDuct: "duct", cableTray: "tray", floorDuct: "floorDuct", cableBridge: "bridge", truss: "truss", pipe: "truss"});
const heights = {duct: m => m.z + m.h / 2, tray: m => m.z + m.h, truss: m => m.z, bridge: () => 0, floorDuct: () => 0};
const reach = 0.35;

/** Middle lines of all cable ways: [{key, name, way, a, b, z, half}] with a and b as [x, y]. */
export function cableRoutes(overlays, roomValue) {
  const room = normalizeRoom(roomValue);
  return overlays.flatMap((item, index) => {
    const way = routeKinds[item?.kind];
    if (!way) return [];
    const m = objectMeters(item, room), long = Math.max(m.w, m.d) / 2, angle = (m.rotation + (m.d > m.w ? 90 : 0)) * Math.PI / 180, dx = Math.cos(angle) * long, dy = Math.sin(angle) * long;
    return [{key: `o:${index}`, name: item.name || objectKinds[item.kind].label, way, a: [m.cx - dx, m.cy - dy], b: [m.cx + dx, m.cy + dy], z: Math.min(room.height, heights[way](m)), half: Math.min(m.w, m.d) / 2}];
  });
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Nearest point of a line and how far away it is. */
export function nearestOn({a, b}, point) {
  const long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = long ? Math.min(1, Math.max(0, ((point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1])) / long)) : 0;
  const at = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return {at, far: apart(at, point), t};
}
const along = (route, from, to) => apart(from, to) > 0.05 && [from, to].every(point => nearestOn(route, point).far <= reach + route.half);
/** A bend beside a duct or truss slips onto it. */
export function snapToRoute(point, routes) {
  const best = routes.map(route => nearestOn(route, point)).sort((a, b) => a.far - b.far)[0];
  return best && best.far <= reach ? best.at.map(value => Math.round(value * 1000) / 1000) : point;
}

/** Stretches of a cable: [{way, z (null: rises evenly), route, set}] between the given floor points. */
export function cableLegs(cable, points, routes, room) {
  return points.slice(1).map((to, index) => {
    const from = points[index], own = cable.ways?.[index] ?? (cable.way || cable.z !== undefined ? {way: cable.way, z: cable.z} : null);
    const route = routes.find(item => (!own?.way || own.way === item.way) && along(item, from, to)) ?? null;
    if (!own) return {way: route?.way ?? "", z: route?.z ?? null, route, set: false};
    const near = route ?? (own.way && !cableWays[own.way]?.z ? routes.filter(item => item.way === own.way).sort((a, b) => nearestOn(a, from).far - nearestOn(b, from).far).find(item => nearestOn(item, from).far < 1.5) : null);
    return {way: own.way ?? route?.way ?? "", z: own.z ?? cableWays[own.way]?.z?.(room) ?? near?.z ?? null, route, set: true};
  });
}

/** The cable in the room: {path: [[x, y, height]], tags: leg of every piece}. */
export function legPath(a, b, points, legs) {
  const path = [[a.x, a.y, a.z]], tags = [];
  const go = ([x, y], z, leg) => { const last = path.at(-1); if (Math.abs(last[0] - x) + Math.abs(last[1] - y) + Math.abs(last[2] - z) < 1e-6) return; path.push([x, y, z]); tags.push(leg); };
  let height = a.z;
  for (let index = 0; index < legs.length;) {
    if (legs[index].z !== null) { height = legs[index].z; go(points[index], height, index); go(points[index + 1], height, index); index++; continue; }
    // Without a height of its own the cable rises or falls towards the next known height.
    let end = index;
    while (end < legs.length && legs[end].z === null) end++;
    const goal = end < legs.length ? legs[end].z : b.z, run = points.slice(index, end + 1);
    if (Math.abs(goal - height) > 1) {
      // Cables climb at the wall or stand, not through the room: up at once, down at the end.
      const high = Math.max(goal, height);
      go(run[0], high, index);
      run.slice(1).forEach((point, step) => go(point, high, index + step));
      go(run.at(-1), goal, end - 1);
    } else {
      const lengths = run.slice(1).map((point, step) => apart(point, run[step])), total = lengths.reduce((sum, value) => sum + value, 0) || 1;
      let gone = 0;
      run.slice(1).forEach((point, step) => { gone += lengths[step]; go(point, height + (goal - height) * gone / total, index + step); });
    }
    height = goal;
    index = end;
  }
  go([b.x, b.y], b.z, legs.length - 1);
  return {path, tags};
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function meeting(a, b, c, d) {
  const u = cross(a, b, c), v = cross(a, b, d);
  if (u * v >= 0 || cross(c, d, a) * cross(c, d, b) >= 0) return null;
  const t = u / (u - v);
  return [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t];
}
/**
 * Bends (metres) for a cable that prefers ducts, trays and trusses; walls are only crossed at an
 * opening. Returns [] when the straight way is the best one.
 */
export function routeCable(start, goal, {routes, overlays = [], room: roomValue}) {
  const room = normalizeRoom(roomValue);
  const objects = overlays.filter(Boolean).map(item => ({kind: item.kind, ...objectMeters(item, room)}));
  const walls = objects.filter(({kind}) => kind === "wall").map(m => { const long = Math.max(m.w, m.d) / 2, angle = (m.rotation + (m.d > m.w ? 90 : 0)) * Math.PI / 180; return {a: [m.cx - Math.cos(angle) * long, m.cy - Math.sin(angle) * long], b: [m.cx + Math.cos(angle) * long, m.cy + Math.sin(angle) * long]}; });
  const holes = objects.filter(({kind}) => kind === "cablePass" || kind === "door").map(m => [m.cx, m.cy]);
  const nodes = [{at: [start.x, start.y], z: start.z}, {at: [goal.x, goal.y], z: goal.z}];
  routes.forEach((route, index) => {
    const spots = [route.a, route.b, nearestOn(route, nodes[0].at).at, nearestOn(route, nodes[1].at).at, ...holes.map(hole => nearestOn(route, hole)).filter(({far}) => far < 1).map(({at}) => at)];
    routes.forEach(other => {
      if (other === route) return;
      const hit = meeting(route.a, route.b, other.a, other.b);
      if (hit) spots.push(hit);
      for (const end of [other.a, other.b]) { const near = nearestOn(route, end); if (near.far < 2) spots.push(near.at); }
    });
    for (const at of spots) if (!nodes.some(node => node.route === index && apart(node.at, at) < 0.05)) nodes.push({at, z: route.z, route: index});
  });
  for (const at of holes) nodes.push({at, z: null, hole: true});
  const cost = (from, to) => {
    const flat = apart(from.at, to.at), climb = from.z === null || to.z === null ? 0 : Math.abs(from.z - to.z);
    if (from.route !== undefined && from.route === to.route) return flat * 0.4;
    // A wall in between counts like a long detour, unless an opening is right there.
    const blocked = walls.some(wall => { const hit = meeting(from.at, to.at, wall.a, wall.b); return hit && apart(hit, from.at) > 0.3 && apart(hit, to.at) > 0.3 && !holes.some(hole => apart(hole, hit) < 0.6); });
    return flat + climb * 0.5 + 0.2 + (blocked ? 40 : 0);
  };
  const best = nodes.map(() => Infinity), before = nodes.map(() => -1), done = new Set();
  best[0] = 0;
  while (true) {
    let here = -1;
    nodes.forEach((_, index) => { if (!done.has(index) && best[index] < Infinity && (here < 0 || best[index] < best[here])) here = index; });
    if (here < 0 || here === 1) break;
    done.add(here);
    nodes.forEach((node, index) => { if (done.has(index)) return; const total = best[here] + cost(nodes[here], node); if (total < best[index] - 1e-9) { best[index] = total; before[index] = here; } });
  }
  const chain = [];
  for (let index = before[1]; index > 0; index = before[index]) chain.unshift(nodes[index]);
  // Points in the middle of one straight way are not needed.
  return chain.filter((node, index) => !(index && index < chain.length - 1 && node.route !== undefined && chain[index - 1].route === node.route && chain[index + 1].route === node.route))
    .map(({at}) => at).filter((at, index, all) => apart(at, index ? all[index - 1] : nodes[0].at) > 0.05 && (index < all.length - 1 || apart(at, nodes[1].at) > 0.05));
}
