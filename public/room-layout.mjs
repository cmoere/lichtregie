// Geometry of the plan editor: grid, snapping, alignment guides, group moves, aligning and
// distributing, and the visible/locked layers. Pure functions in metres; nothing here knows
// about scenes or DMX.
import {objectKinds} from "./room-model.mjs";

export const gridSteps = Object.freeze([0.25, 0.5, 1, 2]);
export const defaultGrid = 0.5;

/** Layers of the plan. Objects follow their group in the object library, with a few exceptions. */
export const planLayers = Object.freeze([
  {id: "fixtures", label: "Scheinwerfer"}, {id: "targets", label: "Zielpunkte"}, {id: "building", label: "Gebäude"},
  {id: "stage", label: "Bühne und Ausstattung"}, {id: "rigging", label: "Traversen, Strom und DMX"}, {id: "cables", label: "Kabel"}, {id: "notes", label: "Beschriftung und Maße"}
]);
const riggingKinds = new Set(["truss", "trusstower", "pipe", "stand", "socket"]);

/** Layer of a plan key ("f:…" fixture, "t:…" aiming point, "o:<index>" object). */
export function layerOf(key, overlays = []) {
  if (key.startsWith("f:")) return "fixtures";
  if (key.startsWith("t:")) return "targets";
  const kind = overlays[Number(key.slice(2))]?.kind;
  if (riggingKinds.has(kind)) return "rigging";
  const group = objectKinds[kind]?.group;
  if (group === "power" || group === "ways") return "rigging";
  return ["building", "rigging", "notes"].includes(group) ? group : "stage";
}

/** View settings of this computer; invalid or missing entries fall back to the defaults. */
export function normalizePlanView(value) {
  const layers = Object.fromEntries(planLayers.flatMap(({id}) => {
    const state = value?.layers?.[id];
    const clean = {...(state?.hidden === true ? {hidden: true} : {}), ...(state?.locked === true ? {locked: true} : {})};
    return Object.keys(clean).length ? [[id, clean]] : [];
  }));
  return {grid: gridSteps.includes(value?.grid) ? value.grid : defaultGrid, snap: value?.snap !== false, layers};
}

const cents = value => Math.round(value * 100) / 100;

/** Outline of an item on the plan, including its rotation. */
export function itemBounds({cx, cy, w = 0, d = 0, rotation = 0}) {
  const angle = rotation * Math.PI / 180;
  const width = Math.abs(w * Math.cos(angle)) + Math.abs(d * Math.sin(angle));
  const depth = Math.abs(w * Math.sin(angle)) + Math.abs(d * Math.cos(angle));
  return {left: cx - width / 2, right: cx + width / 2, top: cy - depth / 2, bottom: cy + depth / 2, cx, cy};
}

export function groupBounds(items) {
  const all = items.map(itemBounds);
  const left = Math.min(...all.map(item => item.left));
  const right = Math.max(...all.map(item => item.right));
  const top = Math.min(...all.map(item => item.top));
  const bottom = Math.max(...all.map(item => item.bottom));
  return {left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2};
}

/** Limits a move so that every item stays in the room and the distances inside the group stay equal. */
export function clampMove(items, dx, dy, room) {
  const range = (centre, size, max) => [Math.min(0, size / 2 - centre), Math.max(0, max - size / 2 - centre)];
  const limit = (value, ranges) => Math.min(Math.min(...ranges.map(item => item[1])), Math.max(Math.max(...ranges.map(item => item[0])), value));
  return [limit(dx, items.map(item => range(item.cx, item.w ?? 0, room.width))), limit(dy, items.map(item => range(item.cy, item.d ?? 0, room.depth)))];
}

/**
 * Snaps a move of items (the first one is the dragged item). others: items to align with.
 * Alignment within the tolerance goes first, then the grid. near: only items this close (metres) count as
 * partners, so that the grid stays noticeable in a full plan. Returns {dx, dy, guides}.
 */
export function snapMove({items, others = [], dx, dy, grid = defaultGrid, tolerance = 0.1, near = Infinity, room}) {
  const box = groupBounds(items);
  const anchor = itemBounds(items[0]);
  const lines = {x: [0, room.width / 2, room.width], y: [0, room.depth / 2, room.depth]};
  const apart = (a, b, low, high) => Math.max(0, b[low] - a[high], a[low] - b[high]);
  for (const other of others.map(itemBounds)) {
    const moved = {left: box.left + dx, right: box.right + dx, top: box.top + dy, bottom: box.bottom + dy};
    if (Math.max(apart(moved, other, "left", "right"), apart(moved, other, "top", "bottom")) > near) continue;
    lines.x.push(other.left, other.cx, other.right);
    lines.y.push(other.top, other.cy, other.bottom);
  }
  const guides = [];
  const snapAxis = (axis, delta, edges, anchors) => {
    let best = null;
    for (const line of lines[axis]) for (const edge of edges) {
      const change = line - (edge + delta);
      if (Math.abs(change) <= tolerance && (!best || Math.abs(change) < Math.abs(best.change) - 1e-9)) best = {change, line};
    }
    if (best) { guides.push({axis, at: best.line}); return delta + best.change; }
    // Grid: the edge or centre of the dragged item that is closest to a grid line.
    const nearest = anchors.map(edge => Math.round((edge + delta) / grid) * grid - (edge + delta)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    return delta + nearest;
  };
  const wanted = [snapAxis("x", dx, [box.left, box.cx, box.right], [anchor.cx, anchor.left, anchor.right]),
    snapAxis("y", dy, [box.top, box.cy, box.bottom], [anchor.cy, anchor.top, anchor.bottom])];
  const [x, y] = clampMove(items, ...wanted, room);
  return {dx: x, dy: y, guides: guides.filter(({axis}) => Math.abs(axis === "x" ? x - wanted[0] : y - wanted[1]) < 1e-6)};
}

export const alignModes = Object.freeze({left: "Linksbündig", centerX: "Mittig (links/rechts)", right: "Rechtsbündig",
  top: "Hinten bündig", centerY: "Mittig (vorne/hinten)", bottom: "Vorne bündig"});

/** New centres [{key, cx, cy}] that align all items at the outline of the group. */
export function alignItems(items, mode) {
  const box = groupBounds(items);
  return items.map(item => {
    const own = itemBounds(item);
    const horizontal = ["left", "centerX", "right"].includes(mode);
    const side = {centerX: "cx", centerY: "cy"}[mode] ?? mode;
    const change = box[side] - own[side];
    return {key: item.key, cx: horizontal ? item.cx + change : item.cx, cy: horizontal ? item.cy : item.cy + change};
  });
}

/** Equal gaps between neighbours; the two outer items stay where they are. */
export function distributeItems(items, axis) {
  const [start, end, centre] = axis === "x" ? ["left", "right", "cx"] : ["top", "bottom", "cy"];
  const sorted = items.map(item => ({item, box: itemBounds(item)})).sort((a, b) => a.box[centre] - b.box[centre]);
  if (sorted.length < 3) return items.map(({key, cx, cy}) => ({key, cx, cy}));
  const size = ({box}) => box[end] - box[start];
  const inner = sorted.slice(1, -1).reduce((sum, entry) => sum + size(entry), 0);
  const gap = (sorted.at(-1).box[start] - sorted[0].box[end] - inner) / (sorted.length - 1);
  let position = sorted[0].box[end] + gap;
  return sorted.map((entry, index) => {
    const {key, cx, cy} = entry.item;
    if (index === 0 || index === sorted.length - 1) return {key, cx, cy};
    const middle = position + size(entry) / 2;
    position += size(entry) + gap;
    return axis === "x" ? {key, cx: middle, cy} : {key, cx, cy: middle};
  });
}

/** Items that lie completely inside a selection frame. */
export function itemsInside(items, [x1, y1], [x2, y2]) {
  const [left, right, top, bottom] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
  return items.filter(item => {
    const box = itemBounds(item);
    return box.left >= left && box.right <= right && box.top >= top && box.bottom <= bottom;
  });
}

export const roundMove = values => ({...values, cx: cents(values.cx * 10) / 10, cy: cents(values.cy * 10) / 10});
