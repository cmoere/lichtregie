/* Objects of the stage drawing: shapes, trusses, people, equipment, pictures and texts. Pure geometry, no window.
   An object is {id, kind, x, y, width, height, rotation?, mirror?, color?, alpha?, …} with its centre at (x, y). */

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const degree = Math.PI / 180, round = value => Math.round(value * 1000) / 1000;
/** New objects: [key, name, properties]. Sizes in units of the stage (a spotlight is 9 wide). */
export const shapeLibrary = Object.freeze([
  ["rect", "Viereck", {kind: "area", width: 70, height: 42}], ["rounded", "Abgerundet", {kind: "area", corner: .25, width: 70, height: 42}], ["oval", "Oval", {kind: "area", round: true, width: 60, height: 40}],
  ["triangle", "Dreieck", {kind: "area", triangle: true, width: 50, height: 42}], ["floor", "Bühnenboden", {kind: "area", floor: true, width: 150, height: 40}], ["line", "Linie", {kind: "line", thick: 1, points: [[-35, 0], [35, 0]], width: 70, height: 0}],
  ["truss", "Traverse", {kind: "truss", thick: 5, points: [[-45, 0], [45, 0]], width: 90, height: 0}], ["tower", "Stehende Traverse", {kind: "truss", thick: 5, points: [[0, -38], [0, 38]], width: 0, height: 76}],
  ["corner", "Traversen-Bogen", {kind: "truss", thick: 5, arc: [-90, 0], width: 40, height: 40}], ["arch", "Halbrunde Traverse", {kind: "truss", thick: 5, arc: [-180, 0], width: 120, height: 110}], ["circle", "Traversen-Kreis", {kind: "truss", thick: 5, arc: [-180, 180], width: 80, height: 80}],
  ["text", "Text", {kind: "text", text: "Text", width: 24, height: 8}]
]);

/** Smallest box around points. */
export function boxOf(points) {
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  return {x: round((left + right) / 2), y: round((top + bottom) / 2), width: round(right - left), height: round(bottom - top)};
}
/** Every object gets an identifier; broken ones are left out. Changes the list only where something is missing. */
export function normalizeObjects(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter(item => item && typeof item === "object" && [item.x, item.y, item.width, item.height].every(Number.isFinite)).map((item, index) => {
    let id = typeof item.id === "string" && item.id ? item.id : `o${index}`;
    while (seen.has(id)) id += "x";
    seen.add(id);
    return id === item.id ? item : {...item, id};
  });
}
export function createObject(properties, {x, y}, id) {
  const item = {...structuredClone(properties), id, x: round(x), y: round(y)};
  if (item.points) item.points = item.points.map(([px, py]) => [round(px + x), round(py + y)]);
  return item;
}
export function moveObject(item, dx, dy) {
  return {...item, x: round(item.x + dx), y: round(item.y + dy), ...(item.points ? {points: item.points.map(([x, y]) => [round(x + dx), round(y + dy)])} : {})};
}
/** Turns by an angle in degrees. Lines keep their direction in the points, everything else in `rotation`. */
export function turnObject(item, by) {
  if (!item.points) { const rotation = ((item.rotation ?? 0) + by) % 360; const next = {...item, rotation: round(rotation < 0 ? rotation + 360 : rotation)}; if (!next.rotation) delete next.rotation; return next; }
  const cos = Math.cos(by * degree), sin = Math.sin(by * degree), points = item.points.map(([x, y]) => [round(item.x + (x - item.x) * cos - (y - item.y) * sin), round(item.y + (x - item.x) * sin + (y - item.y) * cos)]);
  return {...item, points, ...boxOf(points)};
}
/** A point of the window in the turned system of the object, measured from its centre. */
export function toLocal(item, x, y) {
  const turned = -(item.rotation ?? 0) * degree, dx = x - item.x, dy = y - item.y;
  return [dx * Math.cos(turned) - dy * Math.sin(turned), dx * Math.sin(turned) + dy * Math.cos(turned)];
}
/** Pulls a handle (sx, sy in -1, 0, 1) to a point; the opposite side stays where it is. keep: same proportions. */
export function resizeObject(item, [sx, sy], x, y, {keep = false, least = 3} = {}) {
  const [lx, ly] = toLocal(item, x, y), flat = {x: item.width === 0, y: item.height === 0};
  let width = sx && !flat.x ? Math.max(least, lx * sx + item.width / 2) : item.width, height = sy && !flat.y ? Math.max(least, ly * sy + item.height / 2) : item.height;
  if (keep && item.width && item.height) {
    const grow = sx && sy ? Math.max(width / item.width, height / item.height) : sx ? width / item.width : height / item.height;
    width = Math.max(least, item.width * grow); height = Math.max(least, item.height * grow);
  }
  const mx = sx * (width - item.width) / 2, my = sy * (height - item.height) / 2, turned = (item.rotation ?? 0) * degree;
  const next = {...item, width: round(width), height: round(height), x: round(item.x + mx * Math.cos(turned) - my * Math.sin(turned)), y: round(item.y + mx * Math.sin(turned) + my * Math.cos(turned))};
  if (item.points) next.points = item.points.map(([px, py]) => [round(next.x + (px - item.x) * (item.width ? width / item.width : 1)), round(next.y + (py - item.y) * (item.height ? height / item.height : 1))]);
  return next;
}
/** Moves one point of a line or adds one (insert). */
export function bendObject(item, index, x, y, {insert = false} = {}) {
  const points = item.points.map(point => [...point]);
  if (insert) points.splice(index, 0, [round(x), round(y)]); else points[index] = [round(x), round(y)];
  return {...item, points, ...boxOf(points)};
}
export function flipObject(item, axis) {
  if (item.points) { const points = item.points.map(([x, y]) => axis === "x" ? [round(2 * item.x - x), y] : [x, round(2 * item.y - y)]); return {...item, points}; }
  if (item.arc) return {...item, arc: (axis === "x" ? [180 - item.arc[1], 180 - item.arc[0]] : [-item.arc[1], -item.arc[0]]).map(round), ...(item.rotation ? {rotation: round(360 - item.rotation)} : {})};
  const next = {...item, ...(axis === "x" ? {mirror: !item.mirror} : {flipped: !item.flipped}), ...(item.rotation ? {rotation: round(360 - item.rotation)} : {})};
  for (const key of ["mirror", "flipped"]) if (!next[key]) delete next[key];
  return next;
}
const segment = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, share = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(px - ax - dx * share, py - ay - dy * share); };
/** Points of an arc truss in the system of the object. */
export function arcPoints(item) {
  const [from, to] = item.arc, steps = Math.max(6, Math.round(Math.abs(to - from) / 6));
  return Array.from({length: steps + 1}, (_, step) => { const angle = (from + (to - from) * step / steps) * degree; return [Math.cos(angle) * item.width / 2, Math.sin(angle) * item.height / 2]; });
}
/** Is this place on the object? near: reach around thin lines. Empty areas are only held at their edge. */
export function hitObject(item, x, y, near = 2) {
  const [lx, ly] = toLocal(item, x, y), half = Math.max(item.width / 2, 0), high = Math.max(item.height / 2, 0);
  const line = item.arc ? arcPoints(item) : item.points?.map(([px, py]) => [px - item.x, py - item.y]);
  if (line) { const reach = near + (item.thick ?? 1) / 2; return line.some((point, index) => index && segment(lx, ly, line[index - 1], point) <= reach); }
  if (Math.abs(lx) > half + near || Math.abs(ly) > high + near) return false;
  if (item.kind === "area" && !item.filled && !item.floor && Math.min(item.width, item.height) > near * 8) return Math.abs(lx) > half - near * 1.5 || Math.abs(ly) > high - near * 1.5;
  return true;
}
/** Order in the drawing: "front" or "back". */
export function orderObjects(list, ids, place) {
  const chosen = list.filter(item => ids.has(item.id)), rest = list.filter(item => !ids.has(item.id));
  return place === "front" ? [...rest, ...chosen] : [...chosen, ...rest];
}
/** New centres for things {id, x, y, width, height}: align at an edge or the middle, or spread evenly. Returns Map(id → [x, y]). */
export function alignObjects(things, how) {
  const side = (item, axis, at) => item[axis] + at * (axis === "x" ? item.width : item.height) / 2, result = new Map();
  if (how === "spreadX" || how === "spreadY") {
    const axis = how === "spreadX" ? "x" : "y", sorted = [...things].sort((a, b) => a[axis] - b[axis]), first = sorted[0]?.[axis], last = sorted.at(-1)?.[axis];
    sorted.forEach((item, index) => { const place = sorted.length > 1 ? round(first + (last - first) * index / (sorted.length - 1)) : first; result.set(item.id, axis === "x" ? [place, item.y] : [item.x, place]); });
    return result;
  }
  const [axis, at] = {left: ["x", -1], center: ["x", 0], right: ["x", 1], top: ["y", -1], middle: ["y", 0], bottom: ["y", 1]}[how];
  const edges = things.map(item => side(item, axis, at)), target = at < 0 ? Math.min(...edges) : at > 0 ? Math.max(...edges) : (Math.min(...things.map(item => side(item, axis, -1))) + Math.max(...things.map(item => side(item, axis, 1)))) / 2;
  for (const item of things) { const place = round(target - at * (axis === "x" ? item.width : item.height) / 2); result.set(item.id, axis === "x" ? [place, item.y] : [item.x, place]); }
  return result;
}
