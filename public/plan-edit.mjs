// Stage plan editing outside the desktop app (site/planen): the desktop hands out a copy of the
// geometry, the browser returns it, and the desktop applies only what was really changed. The copy
// contains positions, mounting data and aiming points – no scenes, no DMX values, no profiles.
import {normalizeMount, normalizeTargets} from "./moving-head-geometry.mjs";
import {normalizeObject, normalizeRoom, objectFromMeters, objectMeters} from "./room-model.mjs";

export const planTransferLimit = 14000;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const share = value => Math.round(Math.min(100, Math.max(0, value)) * 1000) / 1000;
const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const optional = (value, min, max) => within(value, min, max) ? Math.round(value * 100) / 100 : undefined;

const geometry = item => ({id: item.id, x: share(item.x ?? 50), y: share(item.y ?? 50), z: optional(item.z, 0, 60), aim: optional(item.aim, 0, 180),
  rotation: within(item.rotation, 0, 360) ? Math.round(item.rotation) % 360 : 0, mount: normalizeMount(item.mount)});

/** Copy for the browser. fixtures: drawing data of the plan views (including type, address, optics). */
export function planCopy({projectName = "", room, fixtures = [], overlays = [], targets = []}) {
  const {width, depth, height} = normalizeRoom(room);
  return {v: 1, name: String(projectName).slice(0, 60), room: {width, depth, height},
    fixtures: fixtures.map(item => ({...geometry(item), name: item.name, short: item.short || undefined, type: item.type, address: item.address || undefined,
      angle: item.angle, length: item.length, segments: item.segments || undefined})),
    overlays: overlays.map(normalizeObject), targets: normalizeTargets(targets)};
}

/** Checks a returned plan; unknown or damaged entries are dropped. */
export function readPlan(value) {
  if (value?.v !== 1 || !Array.isArray(value.fixtures) || !Array.isArray(value.overlays)) throw Error("Der übertragene Plan ist ungültig.");
  const {width, depth, height} = normalizeRoom(value.room);
  return {v: 1, name: String(value.name ?? "").slice(0, 60), room: {width, depth, height},
    fixtures: value.fixtures.filter(item => typeof item?.id === "string").slice(0, 600).map(item => ({...item, ...geometry(item), name: String(item.name ?? "").slice(0, 60)})),
    overlays: value.overlays.slice(0, 300).map(normalizeObject), targets: normalizeTargets(value.targets)};
}

/** Changes one item ("f:id", "o:index", "t:id") of a plan copy; values in metres and degrees, null clears. */
export function editPlan(plan, key, values) {
  const id = key.slice(2);
  const {room} = plan;
  if (key.startsWith("o:")) {
    const item = plan.overlays[Number(id)];
    if (!item) return plan;
    const changed = objectFromMeters({...objectMeters(item, room), ...values}, room);
    if (!changed) return plan;
    const next = {...changed, ...Object.fromEntries(["z", "h"].flatMap(field => values[field] === null ? [[field, undefined]] : item[field] !== undefined || values[field] !== undefined ? [[field, values[field] ?? item[field]]] : []))};
    return {...plan, overlays: plan.overlays.map((entry, index) => index === Number(id) ? normalizeObject(next) : entry)};
  }
  const place = item => ({...item, ...(within(values.cx, -1000, 1000) ? {x: share(values.cx / room.width * 100)} : {}), ...(within(values.cy, -1000, 1000) ? {y: share(values.cy / room.depth * 100)} : {})});
  if (key.startsWith("t:")) {
    return {...plan, targets: normalizeTargets(plan.targets.map(item => item.id === id ? {...place(item), ...(within(values.z, 0, 60) ? {z: values.z} : {}), ...(values.name ? {name: values.name} : {})} : item))};
  }
  return {...plan, fixtures: plan.fixtures.map(item => {
    if (item.id !== id) return item;
    const next = place(item);
    for (const field of ["z", "aim", "rotation"]) if (values[field] !== undefined) next[field] = values[field] ?? undefined;
    if (values.mount) next.mount = {...item.mount, ...values.mount};
    return {...next, ...geometry(next)};
  })};
}

/** What differs between the handed out copy and the returned plan. */
export function planChanges(sent, edited) {
  if (!same(sent.room, edited.room)) throw Error("Die Raummaße im bearbeiteten Plan passen nicht mehr.");
  const before = new Map(sent.fixtures.map(item => [item.id, geometry(item)]));
  const fixtures = edited.fixtures.flatMap(item => {
    const from = before.get(item.id), to = geometry(item);
    return from && !same(from, to) ? [{id: item.id, from, to}] : [];
  });
  const overlays = sent.overlays.flatMap((from, index) => {
    const to = edited.overlays[index];
    return from && to && to.kind === from.kind && !same(from, to) ? [{index, from, to}] : [];
  });
  const known = new Map(sent.targets.map(item => [item.id, item]));
  const targets = edited.targets.flatMap(to => same(known.get(to.id), to) ? [] : [{id: to.id, from: known.get(to.id) ?? null, to}]);
  return {fixtures, overlays, targets, count: fixtures.length + overlays.length + targets.length};
}

/**
 * Prepares the changes for the project as it is now. Items that were also changed on the computer in
 * the meantime are left alone and listed in `skipped`.
 */
export function mergePlan(project, changes) {
  const applied = {fixtures: [], overlays: [], targets: []};
  const skipped = [];
  const byId = new Map(project.fixtures.map(item => [item.id, item]));
  for (const change of changes.fixtures) {
    const now = byId.get(change.id);
    if (now && same(geometry(now), change.from)) applied.fixtures.push({...change, name: now.name});
    else skipped.push(now?.name ?? "Gelöschtes Gerät");
  }
  for (const change of changes.overlays) {
    const now = project.overlays[change.index];
    if (now && same(normalizeObject(now), change.from)) applied.overlays.push(change);
    else skipped.push(change.from.name || change.from.kind);
  }
  const targets = normalizeTargets(project.aimTargets);
  for (const change of changes.targets) {
    const now = targets.find(item => item.id === change.id);
    if (same(now, change.from)) applied.targets.push(change); else skipped.push(change.to.name);
  }
  return {...applied, skipped, count: applied.fixtures.length + applied.overlays.length + applied.targets.length};
}

const toText = bytes => { let text = ""; for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000)); return btoa(text); };
const pump = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** Compressed text form for the transfer. */
export const packPlan = async plan => toText(await pump(new TextEncoder().encode(JSON.stringify(plan)), new CompressionStream("deflate-raw")));
export async function unpackPlan(text) {
  if (typeof text !== "string" || text.length > 400000) throw Error("Der übertragene Plan ist ungültig.");
  // A small text must not unfold into an endless one.
  const reader = new Blob([Uint8Array.from(atob(text), char => char.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts = [];
  let size = 0;
  for (let next; !(next = await reader.read()).done;) {
    size += next.value.length;
    if (size > 4_000_000) { await reader.cancel(); throw Error("Der übertragene Plan ist ungültig."); }
    parts.push(next.value);
  }
  return readPlan(JSON.parse(await new Blob(parts).text()));
}
