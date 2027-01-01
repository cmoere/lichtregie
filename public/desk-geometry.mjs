/* Pure geometry of the desk preview: where fixtures stand, where their light goes, where labels fit.
   World units are the points of a stage drawing (a spotlight is 9 wide); y grows downwards. */

import {isFlat, isLong} from "./desk-bodies.mjs";

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const iconSize = 9;
const metre = 12; // world units for one metre of the room plan

const turn = Math.PI * 2;
/** Angle between -180° and 180°. */
export const wrapAngle = value => { const rest = ((value + Math.PI) % turn + turn) % turn - Math.PI; return rest === -Math.PI ? Math.PI : rest; };

/** Same direction as `angle`, in the turn closest to `current`, inside of ±limit. */
export function nearestTurn(angle, current, limit) {
  let best = null;
  for (let k = -3; k <= 3; k++) {
    const value = angle + k * turn;
    if (Math.abs(value) > limit + 1e-9) continue;
    // About equally far both ways: the one closer to the home position.
    const gain = best === null ? turn : Math.abs(best - current) - Math.abs(value - current);
    if (Math.abs(gain) < .07 ? Math.abs(value) < Math.abs(best) : gain > 0) best = value;
  }
  return best ?? clamp(current, -limit, limit);
}

/** The other pan that points the same way, a full turn further (-60° and +300°); null when the head cannot turn that far. */
export function otherPan(pan, limit) {
  const next = pan > 0 ? pan - turn : pan + turn;
  return Math.abs(next) <= limit + 1e-9 ? next : null;
}
/** The same direction with the head tilted to its other side: half a turn of pan and the opposite tilt. */
export function otherTilt({pan, tilt}, limit) {
  const next = pan > 0 ? pan - Math.PI : pan + Math.PI;
  return {pan: Math.abs(next) <= limit + 1e-9 ? next : pan - Math.sign(next) * Math.PI, tilt: -tilt};
}

/** Bodies the preview can draw. */
export function bodyKind(type, cells = 1, moving = false) {
  if (moving || /moving|scanner/.test(type ?? "")) return "head";
  if (/haze|hazer|fazer|fog/.test(type ?? "")) return "haze";
  if (/bar|strip|tube/.test(type ?? "")) return "bar";
  if (/panel|matrix|blinder/.test(type ?? "")) return "panel";
  if (/halogen|bulb|fresnel|profile|follow|dimmer/.test(type ?? "")) return "lamp";
  return cells > 4 ? "bar" : "spot";
}

/** More exact body where the type of the fixture says it. */
export function refineBody(kind, type, cells = 1) {
  const text = type ?? "";
  if (kind === "spot") return /led-par|wash|uplight/.test(text) ? "par" : "spot";
  if (kind === "head") return /wash/.test(text) ? "wash" : "head";
  if (kind === "bar") return /tube/.test(text) ? "tube" : /led-strip/.test(text) ? "hose" : "bar";
  if (kind === "panel") return /blinder/.test(text) ? "blinder" : /matrix/.test(text) && cells > 3 ? "matrix" : "panel";
  return kind === "lamp" && /strobe/.test(text) ? "strobe" : kind;
}

/**
 * Stage of the preview: every fixture with position, direction of its light and size.
 * Own places of the desk (`stage.items`, from an imported stage or from "Bearbeiten") come first,
 * other fixtures stand where the room plan has them.
 */
export function stageItems(program, fixtures, {room, cellsOf = () => 1} = {}) {
  const own = program.stage?.items ?? {}, byId = new Map(fixtures.map(item => [item.id, item]));
  const placed = Object.keys(own).length > 0;
  return Object.entries(program.fixtures ?? {}).flatMap(([uuid, info]) => {
    const fixture = byId.get(info.fixture);
    if (!fixture) return [];
    const at = own[uuid], cells = Math.max(1, cellsOf(uuid)), moving = Boolean(info.map?.pan && info.map?.tilt);
    const type = fixture.definition?.type ?? fixture.type ?? fixture.profile ?? "";
    const kind = at?.shape ?? refineBody(at?.body ?? bodyKind(type, cells, moving), type, cells);
    const spot = at && Number.isFinite(at.x) ? at : planSpot(fixture, room, placed ? program.stage : null);
    const long = isLong(kind), wide = long ? 26 : isFlat(kind) ? 13 : kind === "ring" ? 14 : iconSize, high = kind === "hose" ? 2 : kind === "chain" ? 8 : long ? 4 : kind === "matrix" ? 10 : isFlat(kind) ? 7 : kind === "ring" ? 14 : iconSize;
    return [{uuid, fixture, cells, moving, kind, name: fixture.shortName || fixture.name, x: spot.x, y: spot.y,
      width: at?.width > 0 && (!at.shape || at.sized) ? at.width : wide, height: at?.height > 0 && (!at.shape || at.sized) ? at.height : high, rotation: at?.rotation ?? fixture.rotation ?? 0,
      home: Number.isFinite(at?.home) ? at.home : Math.PI / 2, flip: at?.flip === true, away: at?.away === true, spread: at?.spread > 0 ? at.spread : 0, hidden: at?.hidden === true, side: ["top", "bottom", "left", "right"].includes(at?.label) ? at.label : undefined, tag: cleanTag(at?.label), gel: /^#[0-9a-f]{6}$/i.test(at?.gel ?? "") ? [1, 3, 5].map(from => parseInt(at.gel.slice(from, from + 2), 16) / 255) : null}];
  });
}
/** Place from the room plan. Next to an imported stage new fixtures line up below it. */
function planSpot(fixture, room, stage) {
  const x = (fixture.x ?? 50) / 100, y = (fixture.y ?? 50) / 100;
  if (stage?.box) return {x: stage.box[0] + x * stage.box[2], y: stage.box[1] + stage.box[3] + 14 + y * 16};
  return {x: x * (room?.width ?? 12) * metre, y: y * (room?.depth ?? 8) * metre};
}

/** Objects of the room plan as drawings of the preview (same units). */
export function planDrawings(objects, room) {
  const w = (room?.width ?? 12) * metre / 100, d = (room?.depth ?? 8) * metre / 100;
  const figures = {speaker: "speaker", sub: "speaker", drums: "drums", person: "singer", piano: "keys", lectern: "desk", pulpit: "desk"};
  return (objects ?? []).flatMap(item => {
    const base = {x: (item.x + item.width / 2) * w, y: (item.y + item.height / 2) * d, width: item.width * w, height: item.height * d, rotation: item.rotation ?? 0};
    if (["truss", "trusstower", "pipe"].includes(item.kind)) return [{...base, kind: "truss"}];
    if (["stage", "steps", "platform", "riser", "altar"].includes(item.kind)) return [{...base, kind: "area", soft: true}];
    if (item.kind === "line") return [{...base, kind: "line", thick: 1}];
    if (item.kind?.startsWith("model_")) return [{...base, kind: "figure", figure: item.kind.slice(6)}];
    if (item.kind === "text" && item.text) return [{...base, kind: "text", text: item.text}];
    const figure = item.kind === "person" && /gitar|guitar|bass/i.test(item.name) ? "guitar" : figures[item.kind];
    return figure ? [{...base, kind: "figure", figure}] : [];
  });
}

/** World → window: everything visible, never distorted. view = {zoom, x, y}: centre in shares of the window. */
export function fitView(boxes, {width, height, margin = 30, view = {zoom: 1, x: .5, y: .5}, most = 4.5}) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    left = Math.min(left, box.x - box.width / 2); right = Math.max(right, box.x + box.width / 2);
    top = Math.min(top, box.y - box.height / 2); bottom = Math.max(bottom, box.y + box.height / 2);
  }
  if (!Number.isFinite(left)) [left, top, right, bottom] = [0, 0, 100, 60];
  const scale = Math.max(.05, Math.min((width - 2 * margin) / Math.max(1, right - left), (height - 2 * margin) / Math.max(1, bottom - top), most)) * view.zoom;
  const [cx, cy] = [(left + right) / 2 + (view.x - .5) * width / (scale / view.zoom), (top + bottom) / 2 + (view.y - .5) * height / (scale / view.zoom)];
  return {scale, x: value => (value - cx) * scale + width / 2, y: value => (value - cy) * scale + height / 2,
    worldX: value => (value - width / 2) / scale + cx, worldY: value => (value - height / 2) / scale + cy};
}

/**
 * Light of a fixture in the preview. Tilt 0 points away from the viewer (no visible beam), 90° lies flat.
 * Returns {angle (0 = right, clockwise), length 0…1, spread (full angle)}; null when it is dark.
 */
export function beamOf(item, value, level) {
  if (!(level > .004) || value.shutter === 0) return null;
  const spread = value.zoom !== undefined ? (8 + clamp(value.zoom) * 47) * Math.PI / 180 : (item.spread || (item.kind === "lamp" ? 40 : 26)) * Math.PI / 180;
  if (!item.moving) return {angle: item.home, length: item.away ? .5 : 1, spread};
  const reach = Math.sin(value.tilt ?? Math.PI / 2);
  const angle = headAngle(item, value.pan ?? 0) + (reach < 0 ? Math.PI : 0);
  return {angle: wrapAngle(angle), length: Math.max(.16, Math.abs(reach)), spread};
}
/** Direction on screen for a pan value, and back. */
export const headAngle = (item, pan) => item.home + (item.flip ? pan : -pan);
export const headPan = (item, angle) => item.flip ? angle - item.home : item.home - angle;

/**
 * Place of a short name that was put somewhere around its fixture by hand: [u, v], a point on the edge of the fixture in
 * shares of its half width and height, turned with the fixture. So it stays at the fixture, whatever the zoom or size.
 */
export function cleanTag(value) {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isFinite)) return undefined;
  const reach = Math.max(Math.abs(value[0]), Math.abs(value[1]));
  return reach > .01 && reach <= 1.001 ? value.map(part => clamp(part, -1, 1)) : undefined;
}
/** Centre of the name, from the centre of the fixture (pixels). body: {hw, hh, turn (radians), round}, name: {width, height}. */
export function tagSpot([u, v], {hw, hh, turn = 0, round = false}, {width, height}, gap = 2) {
  const far = Math.hypot(u, v), sin = Math.sin(turn), cos = Math.cos(turn), radius = Math.max(hw, hh);
  let edge, out;
  if (round) { out = [u / far, v / far]; edge = [out[0] * radius, out[1] * radius]; }
  else {
    // On a long side the name stands above or below, on a short one beside it.
    const side = Math.abs(u) >= .999 && Math.abs(v) < .999 ? [Math.sign(u), 0] : [0, Math.sign(v)];
    const local = [u * hw, v * hh];
    out = [side[0] * cos - side[1] * sin, side[0] * sin + side[1] * cos];
    edge = [local[0] * cos - local[1] * sin, local[0] * sin + local[1] * cos];
  }
  // As far out as the name needs in this direction, not further.
  const push = gap + Math.abs(out[0]) * width / 2 + Math.abs(out[1]) * height / 2;
  return {x: edge[0] + out[0] * push, y: edge[1] + out[1] * push};
}
/** The nearest place around the fixture for a pointer at x, y (from the centre of the fixture). free: without the catch at the middles. */
export function tagAt(x, y, {hw, hh, turn = 0, round = false}, free = false) {
  const tidy = value => Math.round(value * 1000) / 1000 + 0;
  if (round) {
    let angle = Math.atan2(y, x);
    const step = Math.PI / 4, stop = Math.round(angle / step) * step;
    if (!free && Math.abs(stop - angle) < 7 * Math.PI / 180) angle = stop;
    return [tidy(Math.cos(angle)), tidy(Math.sin(angle))];
  }
  const sin = Math.sin(turn), cos = Math.cos(turn), lx = x * cos + y * sin, ly = y * cos - x * sin;
  const beyond = Math.abs(lx) - hw > Math.max(4, Math.abs(ly) - hh);
  let u = beyond ? Math.sign(lx) : clamp(lx / hw, -.998, .998), v = beyond ? clamp(ly / hh, -.998, .998) : ly < 0 ? -1 : 1;
  if (!free) { if (!beyond && Math.abs(u) * hw < 6) u = 0; if (beyond && Math.abs(v) * hh < 6) v = 0; }
  return [tidy(u), tidy(v)];
}

/** Best side for each label so that names cover neither fixtures nor each other. boxes: [{x, y, r, width, height}] (pixels). */
export function placeLabels(boxes, window = {width: Infinity, height: Infinity}) {
  const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const bodies = boxes.map(({x, y, r, rx = r, ry = r}) => [x - rx, y - ry, x + rx, y + ry]);
  const handmade = ({x, y, width, height, spot}) => [x + spot.x - width / 2, y + spot.y - height / 2, x + spot.x + width / 2, y + spot.y + height / 2];
  // Names that were placed by hand stay; the others keep clear of them.
  const taken = boxes.filter(box => box.spot).map(handmade);
  return boxes.map((box, index) => {
    const {x, y, width, height, r, rx = r, ry = r} = box, gap = 2;
    const spots = {
      top: [x - width / 2, y - ry - gap - height, x + width / 2, y - ry - gap], bottom: [x - width / 2, y + ry + gap, x + width / 2, y + ry + gap + height],
      right: [x + rx + gap, y - height / 2, x + rx + gap + width, y + height / 2], left: [x - rx - gap - width, y - height / 2, x - rx - gap, y + height / 2]
    };
    if (box.spot) return {side: "free", crowded: false, offset: box.spot};
    let best = null;
    // A side that was chosen by hand counts more than any overlap.
    for (const [side, spot] of Object.entries(spots).filter(([name]) => !box.side || name === box.side)) {
      let cost = 0;
      for (const other of taken) cost += overlap(spot, other) * 2;
      bodies.forEach((body, at) => { if (at !== index) cost += overlap(spot, body); });
      if (spot[0] < 0 || spot[1] < 0 || spot[2] > window.width || spot[3] > window.height) cost += width * height;
      if (!best || cost < best.cost - .01) best = {side, cost, spot};
    }
    taken.push(best.spot);
    return {side: best.side, crowded: best.cost > width * height * .45,
      offset: {x: (best.spot[0] + best.spot[2]) / 2 - x, y: (best.spot[1] + best.spot[3]) / 2 - y}};
  });
}

/** Next fixture in the direction of an arrow key. */
export function neighbour(items, from, direction) {
  const [dx, dy] = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[direction];
  let best = null;
  for (const item of items) {
    if (item === from) continue;
    const along = (item.x - from.x) * dx + (item.y - from.y) * dy, aside = Math.abs((item.x - from.x) * dy) + Math.abs((item.y - from.y) * dx);
    if (along <= .5) continue;
    // What lies more beside than ahead only counts when nothing else is there.
    const cost = along + aside * 2.2 + (aside > along * 2 ? 1e6 : 0);
    if (!best || cost < best.cost) best = {item, cost};
  }
  return best?.item ?? null;
}

/** Colour of the light that dominates the stage, for the tint of the window; null when it is dark or white. */
export function stageTint(values, master = 1) {
  const sum = [0, 0, 0];
  let weight = 0;
  for (const value of Object.values(values)) {
    const level = value.shutter === 0 ? 0 : (value.intensity ?? 0) * master;
    if (!(level > .01) || !value.color) continue;
    const high = Math.max(...value.color), low = Math.min(...value.color), strength = high > 0 ? (high - low) / high * high * level : 0;
    for (let axis = 0; axis < 3; axis++) sum[axis] += value.color[axis] * strength;
    weight += strength;
  }
  if (weight < .15) return null;
  const color = sum.map(value => value / weight), top = Math.max(...color, .001);
  return color.map(value => value / top);
}

/** Lines up a dragged point with other points: {x, y, guides: [["x"|"y", value]]}. */
/** Steps of the raster in the desk: the stage in its own units, a Live page in its points. */
export const rasterSteps = Object.freeze({stage: {fine: 3, middle: 6, coarse: 12}, live: {fine: 5, middle: 10, coarse: 20}});
/** Settings of a raster; anything unknown falls back to a visible raster of middle size. */
export const normalizeRaster = value => ({snap: value?.snap !== false, show: value?.show !== false, step: Object.hasOwn(rasterSteps.stage, value?.step ?? "") ? value.step : "middle"});

/**
 * Correction for something that is being moved. box: where it would lie {x, y, width, height} (x, y is the middle),
 * others: what it can line up with (the same, point: only its middle counts), reach: how close a line has to be,
 * near: only things this close count, grid: size of the raster (0: none). A neighbour within reach goes first, else the raster.
 */
export function snapBox(box, others, {reach = 0, near = Infinity, grid = 0, anchor = box} = {}) {
  const result = {dx: 0, dy: 0, guides: []};
  const lines = (item, axis, size) => item.point || !item[size] ? [item[axis]] : [item[axis], item[axis] - item[size] / 2, item[axis] + item[size] / 2];
  const close = others.filter(other => Math.abs(other.x - box.x) - (other.width ?? 0) / 2 - (box.width ?? 0) / 2 <= near && Math.abs(other.y - box.y) - (other.height ?? 0) / 2 - (box.height ?? 0) / 2 <= near);
  for (const [axis, size, key] of [["x", "width", "dx"], ["y", "height", "dy"]]) {
    let best = null;
    for (const other of close) for (const line of lines(other, axis, size)) for (const own of lines(box, axis, size)) {
      const gap = line - own;
      if (Math.abs(gap) <= reach && (!best || Math.abs(gap) < Math.abs(best.gap) - 1e-6)) best = {gap, line};
    }
    if (best) { result[key] = best.gap; result.guides.push([axis, best.line]); }
    else if (grid > 0) result[key] = Math.round(anchor[axis] / grid) * grid - anchor[axis];
  }
  return result;
}
/** A single edge or point on the raster, or on a line of a neighbour within reach. */
export function snapValue(value, lines, {reach = 0, grid = 0} = {}) {
  const line = lines.filter(item => Math.abs(item - value) <= reach).sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0];
  return line ?? (grid > 0 ? Math.round(value / grid) * grid : value);
}


/** Gaps between two boxes {left, right, top, bottom}: next to each other, above each other or both. */
export function distances(a, b) {
  const list = [], middle = (low, high) => (low + high) / 2;
  const across = (first, second, low, high) => { const from = Math.max(first[low], second[low]), to = Math.min(first[high], second[high]); return from <= to ? middle(from, to) : middle(second[low], second[high]); };
  for (const [axis, low, high, crossLow, crossHigh] of [["x", "left", "right", "top", "bottom"], ["y", "top", "bottom", "left", "right"]]) {
    const [from, to] = a[high] <= b[low] ? [a[high], b[low]] : b[high] <= a[low] ? [b[high], a[low]] : [0, 0];
    if (to > from) list.push({axis, from, to, at: across(a, b, crossLow, crossHigh), size: to - from});
  }
  return list;
}
