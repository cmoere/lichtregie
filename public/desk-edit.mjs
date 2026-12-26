// Editing functions of the lighting desk as pure data operations: undo, new elements on live pages,
// copy and paste, arranging, preset files. No DOM and no DMX output.
import {newCue} from "./desk-convert.mjs";

const uid = () => crypto.randomUUID().toUpperCase();
const clone = value => structuredClone(value);

/* ---------- undo ---------- */

/** Steps back and forth through the desk. The tempo is live operation and never comes back with an undo. */
export function createHistory(limit = 60) {
  let current = "", past = [], future = [];
  const text = program => JSON.stringify({...program, settings: {...program.settings, bpm: undefined}});
  const step = (from, to, program) => {
    if (!from.length) return null;
    to.push(current);
    current = from.pop();
    const next = JSON.parse(current);
    next.settings.bpm = program.settings.bpm;
    return next;
  };
  return {
    reset(program) { current = text(program); past = []; future = []; },
    /** After an edit. sync: the desk only followed the patch, that is no step of its own. */
    record(program, sync = false) {
      const next = text(program);
      if (next === current) return;
      if (!sync) { past.push(current); if (past.length > limit) past.shift(); future = []; }
      current = next;
    },
    undo: program => step(past, future, program),
    redo: program => step(future, past, program),
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; }
  };
}

/* ---------- elements of a live page ---------- */

const sizes = {button: [120, 40], fader: [60, 180], cuelist: [230, 240], frame: [320, 220], text: [160, 24]};
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** First free place for an element, row by row. */
export function freePlace(items, width, height) {
  const taken = items.filter(item => item.rect && item.kind !== "frame").map(item => item.rect);
  for (let y = 20; y < 4000; y += 20) for (let x = 20; x + width <= Math.max(620, 40 + width); x += 20) {
    // Some distance to the neighbours: touching buttons would switch each other off.
    const rect = {x, y, width, height}, around = {x: x - 8, y: y - 8, width: width + 16, height: height + 16};
    if (!taken.some(other => overlaps(around, other))) return rect;
  }
  return {x: 20, y: 20, width, height};
}

/** New element; buttons and faders bring their own cue. Returns the item. */
export function addElement(program, page, kind, {name = "", items = [], rect} = {}) {
  const [width, height] = sizes[kind] ?? sizes.button;
  const item = {kind, id: `${page.id}-${uid().slice(0, 8)}`, rect: rect ?? freePlace(page.items, width, height)};
  if (kind === "button" || kind === "fader") {
    item.cue = uid();
    program.cues[item.cue] = {...newCue(name), items: clone(items)};
    if (kind === "button") Object.assign(item, {color: null, behavior: "toggle"});
    else item.vertical = true;
  } else if (kind === "cuelist") Object.assign(item, {name, cues: [], loops: false});
  else if (kind === "frame") Object.assign(item, {name, members: [], priority: 0, back: true, forward: true, modifiers: {}});
  else if (kind === "text") item.text = name;
  page.items.push(item);
  if (kind === "frame") updateFrames(page);
  else joinFrame(page, [item.id]);
  return item;
}

const centre = rect => [rect.x + rect.width / 2, rect.y + rect.height / 2];
const inside = (rect, frame) => { const [x, y] = centre(rect); return x > frame.x && x < frame.x + frame.width && y > frame.y && y < frame.y + frame.height; };

/** Buttons and faders belong to the frame they were put into. */
export function joinFrame(page, ids) {
  const frames = page.items.filter(item => item.kind === "frame" && item.rect);
  for (const id of ids) {
    const item = page.items.find(entry => entry.id === id);
    if (!item?.rect || !["button", "fader"].includes(item.kind)) continue;
    const home = frames.filter(frame => inside(item.rect, frame.rect)).sort((a, b) => a.rect.width * a.rect.height - b.rect.width * b.rect.height)[0];
    for (const frame of frames) {
      const at = frame.members.indexOf(id);
      if (frame === home && at < 0) frame.members.push(id);
      if (frame !== home && at >= 0) frame.members.splice(at, 1);
    }
  }
}
/** After a frame was added or resized. */
export function updateFrames(page) { joinFrame(page, page.items.map(item => item.id)); }

/** All cues a page item refers to. */
const cuesOf = item => item.kind === "cuelist" ? item.cues : item.cue ? [item.cue] : [];
const usedCues = program => new Set(program.pages.flatMap(page => page.items.flatMap(cuesOf)));

/** Removes elements; cues that are no longer on any page go too. Returns the removed cue IDs. */
export function removeElements(program, page, ids) {
  const gone = new Set(ids);
  const before = page.items.filter(item => gone.has(item.id)).flatMap(cuesOf);
  page.items = page.items.filter(item => !gone.has(item.id));
  for (const item of page.items) if (item.kind === "frame") item.members = item.members.filter(id => !gone.has(id));
  const used = usedCues(program), lost = [...new Set(before)].filter(id => !used.has(id));
  for (const id of lost) delete program.cues[id];
  return lost;
}

/** Elements for the clipboard; a frame takes its members along. */
export function copyElements(program, page, ids) {
  const wanted = new Set(ids);
  for (const item of page.items) if (item.kind === "frame" && wanted.has(item.id)) for (const id of item.members) wanted.add(id);
  const items = clone(page.items.filter(item => wanted.has(item.id)));
  const cues = Object.fromEntries(items.flatMap(cuesOf).filter(id => program.cues[id]).map(id => [id, clone(program.cues[id])]));
  return items.length ? {items, cues} : null;
}

/** Pastes with new IDs and cues of their own; returns the new item IDs. */
export function pasteElements(program, page, clip, {offset = 20, keepCues = false} = {}) {
  if (!clip?.items?.length) return [];
  const cueIds = new Map();
  for (const [id, cue] of Object.entries(clip.cues)) {
    if (keepCues && program.cues[id]) { cueIds.set(id, id); continue; }
    const next = uid(), copy = clone(cue);
    // A key belongs to one cue, and the link to a former scene stays with the original.
    delete copy.shortcut; delete copy.scene;
    cueIds.set(id, next);
    program.cues[next] = copy;
  }
  // Move down until the copy covers nothing it covered before.
  let shift = offset;
  const blocked = () => clip.items.some(item => item.kind !== "frame" && item.rect && page.items.some(other => other.kind !== "frame" && other.rect &&
    overlaps({...item.rect, x: item.rect.x + shift, y: item.rect.y + shift}, other.rect)));
  while (offset && shift < 2000 && blocked()) shift += 20;
  const itemIds = new Map(clip.items.map(item => [item.id, `${page.id}-${uid().slice(0, 8)}`]));
  for (const item of clone(clip.items)) {
    item.id = itemIds.get(item.id);
    if (item.rect) item.rect = {...item.rect, x: item.rect.x + shift, y: item.rect.y + shift};
    if (item.cue) item.cue = cueIds.get(item.cue) ?? item.cue;
    if (item.kind === "cuelist") {
      const own = ids => ids.map(id => cueIds.get(id) ?? id).filter(id => program.cues[id]);
      item.cues = own(item.cues);
      if (item.skip) item.skip = own(item.skip);
      if (item.groups) item.groups = item.groups.map(({before, ...group}) => ({...group, id: uid(), cues: own(group.cues ?? []), ...(before ? {before: cueIds.get(before) ?? before} : {})}));
    }
    if (item.kind === "frame") item.members = item.members.map(id => itemIds.get(id)).filter(Boolean);
    page.items.push(item);
  }
  joinFrame(page, [...itemIds.values()]);
  return [...itemIds.values()];
}

/** Moves elements to another live page; the cues stay the same. Returns the new item IDs. */
export function moveToPage(program, from, to, ids) {
  const clip = copyElements(program, from, ids);
  if (!clip || from === to) return [];
  const added = pasteElements(program, to, clip, {offset: 0, keepCues: true});
  removeElements(program, from, clip.items.map(item => item.id));
  return added;
}

/** New rectangles for elements placed edge to edge in a row or column; touching buttons switch each other off. */
export function arrangeElements(items, direction) {
  const list = items.filter(item => item.rect && item.kind !== "frame").sort((a, b) => direction === "row" ? a.rect.x - b.rect.x || a.rect.y - b.rect.y : a.rect.y - b.rect.y || a.rect.x - b.rect.x);
  if (list.length < 2) return new Map();
  let {x, y} = list[0].rect;
  const width = Math.max(...list.map(item => item.rect.width)), height = Math.max(...list.map(item => item.rect.height));
  return new Map(list.map(item => {
    const rect = direction === "row" ? {...item.rect, x, y, height} : {...item.rect, x, y, width};
    if (direction === "row") x += rect.width; else y += rect.height;
    return [item.id, rect];
  }));
}

/** Correction for each axis so that moved elements stick to the edges of their neighbours; null: no neighbour is close enough. */
export function neighbourPull(rects, others, distance = 6) {
  const pull = (own, foreign) => {
    let best = null, near = distance + 0.001;
    for (const a of own) for (const b of foreign) if (Math.abs(b - a) < near) { near = Math.abs(b - a); best = b - a; }
    return best;
  };
  const edges = (list, start, size) => list.flatMap(rect => [rect[start], rect[start] + rect[size]]);
  const close = others.filter(other => rects.some(rect => rect.x < other.x + other.width + 60 && other.x < rect.x + rect.width + 60 && rect.y < other.y + other.height + 60 && other.y < rect.y + rect.height + 60));
  return {dx: pull(edges(rects, "x", "width"), edges(close, "x", "width")), dy: pull(edges(rects, "y", "height"), edges(close, "y", "height"))};
}
export function snapToNeighbours(rects, others, distance = 6) {
  const {dx, dy} = neighbourPull(rects, others, distance);
  return {dx: dx ?? 0, dy: dy ?? 0};
}

/** Lines where edges or centres of the moved elements meet those of others: [{x} or {y}, from, to]. Pure, for tests. */
export function guideLines(rects, others) {
  const lines = new Map(), near = .6;
  for (const [axis, size, cross, length] of [["x", "width", "y", "height"], ["y", "height", "x", "width"]]) for (const a of rects) for (const b of others) {
    const edges = rect => [rect[axis], rect[axis] + rect[size]], middle = rect => rect[axis] + rect[size] / 2;
    const hits = edges(a).flatMap(own => edges(b).filter(foreign => Math.abs(own - foreign) < near));
    if (Math.abs(middle(a) - middle(b)) < near) hits.push(middle(b));
    for (const at of hits) {
      const key = `${axis}${Math.round(at)}`, line = lines.get(key) ?? {axis, at, from: Infinity, to: -Infinity};
      line.from = Math.min(line.from, a[cross], b[cross]); line.to = Math.max(line.to, a[cross] + a[length], b[cross] + b[length]);
      lines.set(key, line);
    }
  }
  return [...lines.values()];
}
/** The same size for all: that of the first element. */
export const sameSize = (items, keys) => new Map(items.filter(item => item.rect).map(item => [item.id, {...item.rect, ...Object.fromEntries(keys.map(key => [key, items[0].rect[key]]))}]));

/** Elements whose rectangle touches the selection frame. */
export const elementsIn = (items, area) => items.filter(item => item.rect && overlaps(item.rect, area) &&
  (item.kind !== "frame" || area.x <= item.rect.x && area.y <= item.rect.y && area.x + area.width >= item.rect.x + item.rect.width && area.y + area.height >= item.rect.y + item.rect.height)).map(item => item.id);

/* ---------- presets ---------- */

/** Colour for a button without a colour of its own, taken from what its cue shows. */
export function cueColor(program, cueId) {
  const cue = program.cues[cueId];
  const counts = new Map();
  const add = (color, weight) => { const key = color.map(value => Math.round(value * 8) / 8).join(); counts.set(key, {color, weight: (counts.get(key)?.weight ?? 0) + weight}); };
  for (const item of cue?.items ?? []) {
    const ids = item.kind === "preset" ? [item.id] : (program.sequences[item.id]?.steps ?? []).slice(0, 1).map(step => step.preset);
    for (const id of ids) {
      for (const entry of Object.values(program.presets[id]?.fixtures ?? {})) for (const segment of entry.segments ?? []) if (Array.isArray(segment?.color)) add(segment.color, segment.intensity ?? 1);
      for (const effect of program.presets[id]?.effects ?? []) if (effect.engine === "pgb" && effect.type.startsWith("color-") && effect.type !== "color-rainbow" && effect.colors?.[0]) add([1, 3, 5].map(at => parseInt(effect.colors[0].slice(at, at + 2), 16) / 255), effect.fixtures.length);
    }
  }
  const colorful = [...counts.values()].filter(({color, weight}) => weight > 0 && Math.max(...color) - Math.min(...color) > 0.2);
  return colorful.sort((a, b) => b.weight - a.weight)[0]?.color ?? null;
}

/** What is on stage right now as preset fixtures; dark fixtures without other values are left out. */
export function capturePreset(program, values, defaults = {}) {
  const fixtures = {};
  for (const [uuid, value] of Object.entries(values)) {
    const map = program.fixtures[uuid]?.map ?? {};
    const lit = (value.intensity ?? 0) > 0 || value.cells?.some(cell => cell?.intensity > 0);
    if (!lit) continue;
    const entry = {features: ["Intensity"], custom: {}, segments: []};
    const part = source => ({...(source.intensity === undefined ? {} : {intensity: source.intensity}), ...(source.color ? {color: [...source.color]} : {}), ...(source.white === undefined ? {} : {white: source.white})});
    entry.segments = value.cells?.length ? value.cells.map(cell => part({...value, cells: null, ...cell})) : [part(value)];
    if (entry.segments.some(segment => segment.color)) entry.features.push("Color");
    if (map.pan || map.tilt) { Object.assign(entry.segments[0], {pan: value.pan ?? 0, tilt: value.tilt ?? defaults.tilt ?? Math.PI / 2}); entry.features.push("PanTilt"); }
    if (map.zoom && value.zoom !== undefined) { entry.segments[0].zoom = value.zoom; entry.features.push("Zoom"); }
    if (map.shutter && value.shutter !== undefined) { entry.segments[0].shutter = value.shutter; if (value.strobe !== undefined) entry.segments[0].strobe = value.strobe; entry.features.push("Shutter"); }
    for (const [key, raw] of Object.entries(value.custom ?? {})) if (raw !== undefined) { entry.custom[key] = clone(raw); entry.features.push(key); }
    fixtures[uuid] = entry;
  }
  return fixtures;
}

/** Presets and sequences no cue and no sequence uses. */
export function unusedPresets(program) {
  const used = new Set([program.defaults]);
  const cueItems = Object.values(program.cues).flatMap(cue => cue.items);
  for (const item of cueItems) used.add(item.id);
  for (const sequence of Object.values(program.sequences)) for (const step of sequence.steps) used.add(step.preset);
  const walk = nodes => nodes.flatMap(node => node.kind === "group" ? walk(node.children) : [node]);
  return new Set(walk(program.palette).filter(node => !used.has(node.id)).map(node => node.id));
}

export const presetFormat = "pgb-light-presets";
/** Presets as a file; fixtures are described so that another project can find its own. */
export function exportPresets(program, ids, describe) {
  const presets = {}, sequences = {};
  const take = id => { if (program.presets[id]) presets[id] = clone(program.presets[id]); };
  for (const id of ids) {
    take(id);
    if (program.sequences[id]) { sequences[id] = clone(program.sequences[id]); for (const step of program.sequences[id].steps) take(step.preset); }
  }
  const uuids = new Set(Object.values(presets).flatMap(preset => [...Object.keys(preset.fixtures ?? {}), ...(preset.effects ?? []).flatMap(effect => effect.fixtures ?? [])]));
  return {format: presetFormat, version: 1, presets, sequences, fixtures: Object.fromEntries([...uuids].filter(uuid => program.fixtures[uuid]).map(uuid => [uuid, describe(uuid)]))};
}

/** Adds presets of a file to a new group. Fixtures are matched by ID, then by name. Returns {presets, sequences, missing}. */
export function importPresets(program, file, describe, groupName) {
  if (file?.format !== presetFormat || file.version !== 1 || typeof file.presets !== "object" || !file.presets) return null;
  const own = Object.keys(program.fixtures).map(uuid => [uuid, describe(uuid)]);
  const match = new Map(), missing = new Set(), taken = new Set();
  for (const pass of ["id", "name"]) for (const [uuid, info] of Object.entries(file.fixtures ?? {})) {
    if (match.has(uuid)) continue;
    const hit = own.find(([id, mine]) => !taken.has(id) && info?.[pass] && mine[pass] === info[pass] && (pass === "id" || mine.model === info.model));
    if (hit) { match.set(uuid, hit[0]); taken.add(hit[0]); }
  }
  const ids = new Map([...Object.keys(file.presets), ...Object.keys(file.sequences ?? {})].map(id => [id, uid()]));
  const children = [];
  const steps = new Set(Object.values(file.sequences ?? {}).flatMap(sequence => (sequence.steps ?? []).map(step => step.preset)));
  for (const [id, preset] of Object.entries(file.presets)) {
    const next = {name: String(preset?.name ?? "Preset").slice(0, 60), fixtures: {}, effects: []};
    for (const [uuid, entry] of Object.entries(preset?.fixtures ?? {})) {
      if (!match.has(uuid)) { missing.add(uuid); continue; }
      if (Array.isArray(entry?.features) && Array.isArray(entry.segments)) next.fixtures[match.get(uuid)] = clone(entry);
    }
    for (const effect of preset?.effects ?? []) next.effects.push({...clone(effect), ...(effect.engine === "pgb" ? {id: uid()} : {}), fixtures: (effect.fixtures ?? []).filter(uuid => match.has(uuid)).map(uuid => match.get(uuid))});
    program.presets[ids.get(id)] = next;
    if (steps.has(id) && preset?.step) next.step = true;
    else children.push({kind: "preset", id: ids.get(id)});
  }
  for (const [id, sequence] of Object.entries(file.sequences ?? {})) {
    program.sequences[ids.get(id)] = {...clone(sequence), name: String(sequence.name ?? "Sequenz").slice(0, 60), steps: (sequence.steps ?? []).filter(step => ids.has(step.preset)).map(step => ({...step, preset: ids.get(step.preset)}))};
    children.push({kind: "sequence", id: ids.get(id)});
  }
  if (children.length) program.palette.push({kind: "group", id: uid(), name: groupName, exclusive: false, children});
  return {presets: Object.keys(file.presets).length, sequences: Object.keys(file.sequences ?? {}).length, missing: missing.size};
}
