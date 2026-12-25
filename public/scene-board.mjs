// How scenes are arranged on the "Szenen" page, as pure data operations: groups of tiles, what a tile shows,
// and the values a scene sets on its fixtures. No DOM and no DMX output.
import {freePlace, removeElements} from "./desk-edit.mjs";

const uid = () => crypto.randomUUID().toUpperCase();
const hex = color => "#" + color.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("");
const isTile = item => item.kind === "button" || item.kind === "fader";
const inOrder = (a, b) => (a.rect?.y ?? 0) - (b.rect?.y ?? 0) || (a.rect?.x ?? 0) - (b.rect?.x ?? 0);

/* ---------- what a scene is ---------- */

/** Presets a scene uses, with the steps of its sequences. */
function presetsOf(program, cue) {
  return (cue?.items ?? []).flatMap(item => item.kind === "preset" ? [program.presets[item.id]] : (program.sequences[item.id]?.steps ?? []).map(step => program.presets[step.preset])).filter(Boolean);
}

/** Kind of a scene: "scene" | "color" | "effect" | "position" | "level" | "empty". */
export function sceneKind(program, cueId) {
  const cue = program.cues[cueId], presets = presetsOf(program, cue);
  if (!presets.length) return "empty";
  if (cue.whole || cue.items.length > 2) return "scene";
  if (cue.items.some(item => item.kind === "sequence" && program.sequences[item.id]?.steps.length > 1) || presets.some(preset => preset.effects?.length)) return "effect";
  const features = new Set(presets.flatMap(preset => Object.values(preset.fixtures ?? {})).flatMap(entry => entry.features ?? []));
  return features.has("PanTilt") ? "position" : features.has("Color") ? "color" : features.size ? "level" : "empty";
}

/** What a tile shows: kind, up to four colours of the light and the brightness of a plain dimmer scene. */
export function sceneLook(program, cueId) {
  const cue = program.cues[cueId], kind = sceneKind(program, cueId), weights = new Map();
  let level = 0;
  const add = (color, weight) => { if (weight <= 0) return; const key = color.map(value => Math.round(value * 6)).join(); const known = weights.get(key); if (known) known.weight += weight; else weights.set(key, {color, weight}); };
  for (const preset of presetsOf(program, cue)) {
    for (const entry of Object.values(preset.fixtures ?? {})) for (const segment of entry.segments ?? []) {
      if (Number.isFinite(segment?.intensity)) level = Math.max(level, segment.intensity);
      if (Array.isArray(segment?.color) && Math.max(...segment.color) > .05) add(segment.color, segment.intensity ?? 1);
    }
    for (const effect of preset.effects ?? []) if (effect.engine === "pgb" && effect.type.startsWith("color-") && effect.type !== "color-rainbow")
      for (const color of effect.colors ?? []) add([1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16) / 255), 5);
  }
  const all = [...weights.values()].sort((a, b) => b.weight - a.weight), most = all[0]?.weight ?? 0;
  // Traces of a colour on a single lamp would only make the tile restless.
  const colors = all.filter(entry => entry.weight >= most * .2).slice(0, 4).map(entry => hex(entry.color));
  return {kind, colors, level: Math.min(1, level * (cue?.intensity ?? 1))};
}

/* ---------- groups ---------- */

export const kindGroups = Object.freeze([["scene", "Szenen"], ["color", "Farben"], ["effect", "Effekte"], ["position", "Positionen"], ["level", "Helligkeit"], ["empty", "Noch leer"]]);

/** Tiles that lie close together on the former page layout. */
function clusters(items, gap = 14) {
  const rest = new Set(items), result = [];
  const near = (a, b) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
  for (const first of items) {
    if (!rest.delete(first)) continue;
    const found = [first];
    for (let index = 0; index < found.length; index++) for (const other of [...rest]) if (near(found[index].rect, other.rect)) { rest.delete(other); found.push(other); }
    result.push(found);
  }
  return result;
}

/** Groups for a page nobody has arranged yet: named frames and headings first, everything else by kind. */
function suggestedGroups(program, page) {
  const tiles = page.items.filter(isTile).sort(inOrder), byId = new Map(tiles.map(item => [item.id, item])), left = new Set(tiles), named = [];
  const take = (id, name, items, extra = {}) => { for (const item of items) left.delete(item); named.push({id, name, items, ...extra}); };
  for (const frame of page.items.filter(item => item.kind === "frame")) {
    const members = frame.members.map(id => byId.get(id)).filter(item => item && left.has(item)).sort(inOrder);
    if (members.length) take(frame.id, frame.name || "Gruppe", members, {frame: frame.id});
  }
  const headings = page.items.filter(item => item.kind === "text" && item.text?.trim() && item.rect);
  if (headings.length) for (const cluster of clusters([...left].filter(item => item.rect))) {
    const top = Math.min(...cluster.map(item => item.rect.y)), from = Math.min(...cluster.map(item => item.rect.x)), to = Math.max(...cluster.map(item => item.rect.x + item.rect.width));
    const heading = headings.find(({rect}) => rect.y <= top && top - rect.y < 45 && rect.x < to && from < rect.x + rect.width);
    if (heading && cluster.length > 1) take(`text-${page.items.indexOf(heading)}`, heading.text.trim(), cluster.sort(inOrder));
  }
  const rest = [...left];
  if (!rest.length) return named;
  if (!named.length && rest.length <= 12) return [{id: "auto-scene", name: "Szenen", auto: true, items: rest}];
  const kinds = kindGroups.map(([kind, name]) => ({id: `auto-${kind}`, name, auto: true, items: rest.filter(item => sceneKind(program, item.cue) === kind)})).filter(group => group.items.length);
  const scenes = kinds.filter(group => group.id === "auto-scene");
  return [...scenes, ...named, ...kinds.filter(group => !scenes.includes(group))];
}

/** Groups of a page in display order: [{id, name, auto, frame, exclusive, items: [page items]}]. */
export function boardGroups(program, page) {
  if (!page) return [];
  if (!Array.isArray(page.groups)) return suggestedGroups(program, page);
  const left = new Map(page.items.filter(isTile).map(item => [item.id, item]));
  const groups = page.groups.map(group => ({...group, items: group.items.flatMap(id => { const item = left.get(id); left.delete(id); return item ? [item] : []; })}));
  // Scenes that came in another way, for example from the online plan.
  if (left.size) groups.push({id: "auto-more", name: "Weitere", auto: true, items: [...left.values()].sort(inOrder)});
  return groups;
}

/** Stores the shown arrangement in the page, so that it can be changed. text translates the suggested names. */
export function keepGroups(program, page, text = value => value) {
  page.groups = boardGroups(program, page).map(({items, auto, id, name, ...group}) => ({...group, id: auto ? uid() : id, name: auto ? text(name) : name, items: items.map(item => item.id)}));
  return page.groups;
}
const frameOf = (page, group) => group?.frame ? page.items.find(item => item.id === group.frame && item.kind === "frame") : null;

/** Moves scenes into a group, before the scene `before` or to the end. */
export function moveTiles(page, ids, groupId, before = null) {
  const target = page.groups.find(group => group.id === groupId), moving = ids.filter(id => page.items.some(item => item.id === id));
  if (!target || !moving.length) return false;
  const home = new Map(page.groups.flatMap(group => group.items.map(id => [id, group.id])));
  for (const group of page.groups) group.items = group.items.filter(id => !moving.includes(id));
  const at = before ? target.items.indexOf(before) : -1;
  target.items.splice(at < 0 ? target.items.length : at, 0, ...moving);
  for (const id of moving) {
    if (home.get(id) === groupId) continue;
    for (const frame of page.items) if (frame.kind === "frame") frame.members = frame.members.filter(member => member !== id);
    // Buttons that touch in the old layout switch each other off. In its new group a scene stands on its own.
    const item = page.items.find(entry => entry.id === id);
    if (item.rect) item.rect = freePlace(page.items.filter(entry => entry !== item), item.rect.width, item.rect.height);
  }
  syncFrames(page);
  return true;
}
/** Shared sliders always belong to the scenes that are in their group. */
export function syncFrames(page) {
  for (const group of page.groups ?? []) { const frame = frameOf(page, group); if (frame) frame.members = [...group.items]; }
}
export function addGroup(page, name) {
  const group = {id: uid(), name: name.trim().slice(0, 60), items: []};
  page.groups.push(group);
  return group;
}
/** Removes a group. Its scenes go to the group before it, or to the next one. */
export function removeGroup(page, id) {
  const at = page.groups.findIndex(group => group.id === id);
  if (at < 0 || page.groups.length < 2 && page.groups[at].items.length) return false;
  const heir = page.groups[at - 1] ?? page.groups[at + 1];
  if (page.groups[at].items.length) moveTiles(page, [...page.groups[at].items], heir.id);
  const [gone] = page.groups.splice(at, 1);
  const frame = frameOf(page, gone);
  if (frame) page.items.splice(page.items.indexOf(frame), 1);
  return true;
}
/** Shared sliders (speed, fade, brightness …) for the scenes of a group. */
export function setGroupSliders(page, id, on) {
  const group = page.groups.find(item => item.id === id), frame = frameOf(page, group);
  if (!group || on === Boolean(frame)) return;
  if (on) {
    const created = {kind: "frame", id: `${page.id}-${uid().slice(0, 8)}`, name: group.name, rect: {x: 0, y: 0, width: 1, height: 1}, members: [...group.items], priority: 0, back: true, forward: true, modifiers: {}};
    for (const other of page.items) if (other.kind === "frame") other.members = other.members.filter(member => !group.items.includes(member));
    page.items.push(created);
    group.frame = created.id;
  } else { page.items.splice(page.items.indexOf(frame), 1); delete group.frame; }
}
/** Deletes scenes from the page; returns the removed scene IDs. */
export function removeTiles(program, page, ids) {
  for (const group of page.groups ?? []) group.items = group.items.filter(id => !ids.includes(id));
  const gone = removeElements(program, page, ids);
  syncFrames(page);
  return gone;
}

/* ---------- values of a scene ---------- */

const usedBy = (program, id) => Object.values(program.cues).filter(cue => cue.items.some(item => item.id === id)).length +
  Object.values(program.sequences).filter(sequence => sequence.steps.some(step => step.preset === id)).length +
  (program.bindings ?? []).filter(binding => binding.action?.preset === id).length + (program.defaults === id ? 1 : 0);
export const usageOf = usedBy;

/** The values that belong to this scene alone: its last building block, if nothing else uses it. */
export function ownPreset(program, cueId) {
  const last = program.cues[cueId]?.items.at(-1);
  return last?.kind === "preset" && program.presets[last.id] && !program.presets[last.id].step && usedBy(program, last.id) === 1 ? last.id : null;
}
/** The same, created when the scene only consists of shared building blocks. */
export function needOwnPreset(program, cueId) {
  const known = ownPreset(program, cueId);
  if (known) return known;
  const cue = program.cues[cueId], id = uid();
  program.presets[id] = {name: cue.name, fixtures: {}, effects: []};
  program.palette.push({kind: "preset", id});
  cue.items.push({kind: "preset", id});
  return id;
}
const perPixel = new Set(["intensity", "color", "white"]);
/** Sets a value of a fixture in a preset; cell: only this pixel. */
export function setValue(preset, uuid, feature, data, cell = null) {
  const entry = preset.fixtures[uuid] ??= {features: [], custom: {}, segments: [{}]};
  if (!entry.features.includes(feature)) entry.features.push(feature);
  if (feature.startsWith("custom--")) { entry.custom = {...entry.custom, [feature]: data.value}; return; }
  entry.segments = entry.segments?.length ? entry.segments : [{}];
  if (Number.isInteger(cell) && cell >= 0 && Object.keys(data).every(key => perPixel.has(key))) {
    while (entry.segments.length <= cell) entry.segments.push({});
    entry.segments[cell] = {...entry.segments[cell], ...data};
    return;
  }
  entry.segments[0] = {...entry.segments[0], ...data};
  // A value for the whole fixture replaces earlier values of its pixels.
  for (let index = 1; index < entry.segments.length; index++) for (const key of Object.keys(data)) delete entry.segments[index][key];
}
/** Takes fixtures out of a preset, with their part in its effects. */
export function clearValues(preset, uuids) {
  for (const uuid of uuids) delete preset.fixtures[uuid];
  for (const effect of preset.effects ?? []) effect.fixtures = effect.fixtures.filter(uuid => !uuids.includes(uuid));
  preset.effects = (preset.effects ?? []).filter(effect => effect.fixtures.length);
}
