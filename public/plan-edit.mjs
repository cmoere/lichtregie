// Stage plan editing outside the desktop app (site/planen): the desktop hands out a copy of the
// geometry, the browser returns it, and the desktop applies only what was really changed. The copy
// contains planning data. New devices from the online plan are always imported unpatched.
import {normalizeMount, normalizeTargets} from "./moving-head-geometry.mjs";
import {emptyPlan, normalizeCablePlan, prunePlan} from "./cable-plan.mjs";
import {normalizePlugs} from "./device-plugs.mjs";
import {mainKind, normalizeObject, normalizeRoom, objectFromMeters, objectMeters} from "./room-model.mjs";
import {withPlanPhotos} from "./plan-photos.mjs";
import {deviceProfiles, fixtureLimit, normalizeFixture} from "./show-model.mjs";
import {cleanProjectName} from "./project-name.mjs";

export const planTransferLimit = 14000;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const share = value => Math.round(Math.min(100, Math.max(0, value)) * 1000) / 1000;
const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const optional = (value, min, max) => within(value, min, max) ? Math.round(value * 100) / 100 : undefined;

const geometry = item => ({id: item.id, x: share(item.x ?? 50), y: share(item.y ?? 50), z: optional(item.z, 0, 60), aim: optional(item.aim, 0, 180),
  rotation: within(item.rotation, 0, 360) ? Math.round(item.rotation) % 360 : 0, mount: normalizeMount(item.mount)});
const fixtureDetails = item => withPlanPhotos({...geometry(item), name: item.name}, item.photos);

export function newPlanFixture(item) {
  const name = typeof item?.name === "string" ? item.name.trim().slice(0, 40) : "";
  if (!name || !/^[a-z0-9-]{1,48}$/i.test(item.id ?? "") || !Object.hasOwn(deviceProfiles, item.profile ?? "")) return null;
  const type = item.profile === "moving" ? "moving-head" : item.profile === "dimmer" ? "halogen" : "led-par";
  return {...fixtureDetails({...item, name}), webAdded: true, profile: item.profile, type};
}

export function addPlanFixture(plan, device) {
  const fixture = newPlanFixture(device);
  if (!fixture || plan.fixtures.length >= fixtureLimit || plan.fixtures.some(item => item.id === fixture.id)) return plan;
  return {...plan, fixtures: [...plan.fixtures, fixture]};
}

export function removePlanFixture(plan, id) {
  const fixtures = plan.fixtures.filter(item => item.id !== id);
  return withCables({...plan, fixtures}, prunePlan(plan.cablePlan, {fixtures, overlays: plan.overlays}));
}

/** Strip photos from the small, temporary QR transfer. They travel with the signed-in online plan. */
export function planWithoutPhotos(plan) {
  const omit = item => item && withPlanPhotos(item, null);
  const copy = {...plan, fixtures: plan.fixtures.map(omit), overlays: plan.overlays.map(omit)};
  return plan.cablePlan ? {...copy, cablePlan: {...plan.cablePlan, cables: plan.cablePlan.cables.map(omit)}} : copy;
}

/** Copy for the browser. fixtures: drawing data of the plan views (including type, address, optics). */
export function planCopy({projectName = "", room, fixtures = [], overlays = [], targets = [], cablePlan = null}) {
  const cables = normalizeCablePlan(cablePlan);
  const {width, depth, height} = normalizeRoom(room);
  return {v: 1, name: cleanProjectName(projectName), room: {width, depth, height},
    fixtures: fixtures.map(item => ({...fixtureDetails(item), short: item.short || undefined, type: item.type, address: item.address || undefined,
      angle: item.angle, length: item.length, segments: item.segments || undefined, universe: item.universe, watts: item.watts, profile: item.profile, plugs: normalizePlugs(item.plugs) ?? undefined})),
    overlays: overlays.map(normalizeObject), targets: normalizeTargets(targets), ...(cables ? {cablePlan: cables} : {})};
}

/** Checks a returned plan; unknown or damaged entries are dropped. */
export function readPlan(value) {
  if (value?.v !== 1 || !Array.isArray(value.fixtures) || !Array.isArray(value.overlays)) throw Error("Der übertragene Plan ist ungültig.");
  const {width, depth, height} = normalizeRoom(value.room), cables = normalizeCablePlan(value.cablePlan);
  return {v: 1, name: cleanProjectName(value.name), room: {width, depth, height},
    fixtures: value.fixtures.filter(item => typeof item?.id === "string").slice(0, 600).flatMap(item => {
      if (item.webAdded === true) return newPlanFixture(item) ?? [];
      return withPlanPhotos({...item, ...geometry(item), name: String(item.name ?? "").slice(0, 60), plugs: normalizePlugs(item.plugs) ?? undefined}, item.photos);
    }),
    overlays: value.overlays.slice(0, 300).map(normalizeObject), targets: normalizeTargets(value.targets), ...(cables ? {cablePlan: cables} : {})};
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
    const name = typeof values.name === "string" ? values.name.trim().slice(0, 40) : "";
    const next = place({...item, ...(name ? {name} : {})});
    for (const field of ["z", "aim", "rotation"]) if (values[field] !== undefined) next[field] = values[field] ?? undefined;
    if (values.mount) next.mount = {...item.mount, ...values.mount};
    return withPlanPhotos({...next, ...geometry(next)}, values.photos ?? next.photos);
  })};
}

/** New object at the end of the list; deleted ones leave a gap (null), so that the others keep their number. */
export const addPlanObject = (plan, item) => ({...plan, overlays: [...plan.overlays, normalizeObject(item)]});
export function removePlanObject(plan, index) {
  const overlays = plan.overlays.map((item, position) => position === index ? null : item);
  return withCables({...plan, overlays}, prunePlan(plan.cablePlan, {fixtures: plan.fixtures, overlays}));
}
export function withCables(plan, cablePlan) {
  const next = {...plan}, clean = normalizeCablePlan(cablePlan);
  if (clean) next.cablePlan = clean; else delete next.cablePlan;
  return next;
}
const cableRest = plan => ({reserve: plan.reserve, watts: plan.watts ?? {}, leads: plan.leads ?? {}, free: {dmx: plan.free?.dmx ?? [], power: plan.free?.power ?? []}});

/** What differs between the handed out copy and the returned plan. */
export function planChanges(sent, edited) {
  if (!same(sent.room, edited.room)) throw Error("Die Raummaße im bearbeiteten Plan passen nicht mehr.");
  const before = new Map(sent.fixtures.map(item => [item.id, fixtureDetails(item)]));
  const fixtures = edited.fixtures.flatMap(item => {
    const from = before.get(item.id), to = fixtureDetails(item);
    return from && !same(from, to) ? [{id: item.id, from, to}] : [];
  });
  const addedFixtures = edited.fixtures.flatMap(item => !before.has(item.id) && item.webAdded === true ? newPlanFixture(item) ?? [] : []);
  const overlays = sent.overlays.flatMap((from, index) => {
    const to = edited.overlays[index] ?? null;
    return from && !same(from, to) && (!to || mainKind(to.kind) === mainKind(from.kind)) ? [{index, from, to}] : [];
  });
  const added = edited.overlays.slice(sent.overlays.length).filter(Boolean);
  const old = sent.cablePlan ?? emptyPlan(), now = edited.cablePlan ?? emptyPlan();
  const oldCables = new Map(old.cables.map(cable => [cable.id, cable])), nowCables = new Map(now.cables.map(cable => [cable.id, cable]));
  const cables = [...new Set([...oldCables.keys(), ...nowCables.keys()])].flatMap(id => same(oldCables.get(id), nowCables.get(id)) ? [] : [{id, from: oldCables.get(id) ?? null, to: nowCables.get(id) ?? null}]);
  const cableData = same(cableRest(old), cableRest(now)) ? null : {from: cableRest(old), to: cableRest(now)};
  const known = new Map(sent.targets.map(item => [item.id, item]));
  const targets = edited.targets.flatMap(to => same(known.get(to.id), to) ? [] : [{id: to.id, from: known.get(to.id) ?? null, to}]);
  return {fixtures, addedFixtures, overlays, added, targets, cables, cableData, count: fixtures.length + addedFixtures.length + overlays.length + added.length + targets.length + cables.length + (cableData ? 1 : 0)};
}

/**
 * Prepares the changes for the project as it is now. Items that were also changed on the computer in
 * the meantime are left alone and listed in `skipped`.
 */
export function mergePlan(project, changes, {includePhotos = true} = {}) {
  const applied = {fixtures: [], addedFixtures: [], overlays: [], targets: [], cables: [], added: changes.added ?? [], cableData: null};
  const skipped = [];
  const compare = item => item && (includePhotos ? item : withPlanPhotos(item, null));
  const preserve = (next, current) => next && (includePhotos ? next : withPlanPhotos(next, current?.photos));
  const byId = new Map(project.fixtures.map(item => [item.id, item]));
  for (const draft of changes.addedFixtures ?? []) {
    const item = newPlanFixture(draft);
    if (!item || byId.has(item.id) || byId.size >= fixtureLimit) {
      skipped.push(draft.name);
      continue;
    }
    applied.addedFixtures.push(item);
    byId.set(item.id, item);
  }
  for (const change of changes.fixtures) {
    const now = byId.get(change.id);
    if (!now) { skipped.push("Gelöschtes Gerät"); continue; }
    const current = compare(fixtureDetails(now)), next = {...current};
    for (const key of ["x", "y", "z", "aim", "rotation", "mount", "name", "photos"]) {
      if (same(change.from[key], change.to[key])) continue;
      if (same(current[key], change.from[key]) || same(current[key], change.to[key])) next[key] = change.to[key];
      else if (!skipped.includes(now.name)) skipped.push(now.name);
    }
    if (!same(current, next)) applied.fixtures.push({...change, to: preserve(next, now), name: now.name});
  }
  for (const change of changes.overlays) {
    const now = project.overlays[change.index];
    if (now && same(compare(normalizeObject(now)), change.from)) applied.overlays.push({...change, to: preserve(change.to, now)});
    else skipped.push(change.from.name || change.from.kind);
  }
  const targets = normalizeTargets(project.aimTargets);
  for (const change of changes.targets) {
    const now = targets.find(item => item.id === change.id);
    if (same(now, change.from)) applied.targets.push(change); else skipped.push(change.to.name);
  }
  const plan = normalizeCablePlan(project.cablePlan) ?? emptyPlan(), current = new Map(plan.cables.map(cable => [cable.id, cable]));
  for (const change of changes.cables ?? []) {
    const now = current.get(change.id);
    if (same(compare(now), change.from)) applied.cables.push({...change, to: preserve(change.to, now)});
    else skipped.push((change.to ?? change.from).name);
  }
  if (changes.cableData) {
    const current = cableRest(plan), next = structuredClone(current);
    const {from, to} = changes.cableData;
    function mergeValue(before, desired, actual, label) {
      if (same(before, desired)) return actual;
      if (same(before, actual) || same(desired, actual)) return desired;
      skipped.push(label);
      return actual;
    }
    next.reserve = mergeValue(from.reserve, to.reserve, current.reserve, "Kabelreserve");
    for (const [field,label] of [["watts","Leistung"],["leads","Festes Kabel"]]) {
      for (const ref of new Set([...Object.keys(from[field]), ...Object.keys(to[field])])) {
        const value = mergeValue(from[field][ref], to[field][ref], current[field][ref], label + " · " + ref);
        if (value === undefined) delete next[field][ref];
        else Object.defineProperty(next[field],ref,{value,enumerable:true,writable:true,configurable:true});
      }
    }
    for (const type of ["dmx","power"]) {
      const flags = new Set(current.free[type]);
      for (const ref of new Set([...from.free[type],...to.free[type]])) {
        const value = mergeValue(from.free[type].includes(ref), to.free[type].includes(ref), flags.has(ref), "Kabelfreie Geräte");
        if (value) flags.add(ref); else flags.delete(ref);
      }
      next.free[type] = [...flags];
    }
    if (!same(current,next)) applied.cableData = {from:current,to:next};
  }
  return {...applied, skipped, count: applied.fixtures.length + applied.addedFixtures.length + applied.overlays.length + applied.added.length + applied.targets.length + applied.cables.length + (applied.cableData ? 1 : 0)};
}

export const unpatchedPlanFixture = item => normalizeFixture(newPlanFixture(item));
/** Objects and cables of the project after the merge; cables without their devices are left out. */
export function mergedObjects(project, {overlays, added, cables, cableData}) {
  const changed = new Map(overlays.map(({index, to}) => [index, to]));
  const list = [...project.overlays.flatMap((item, index) => changed.has(index) ? changed.get(index) ? [changed.get(index)] : [] : [item]), ...added];
  const plan = normalizeCablePlan(project.cablePlan) ?? emptyPlan(), byId = new Map(plan.cables.map(cable => [cable.id, cable]));
  for (const {id, to} of cables) if (to) byId.set(id, to); else byId.delete(id);
  return {overlays: list, cablePlan: normalizeCablePlan(prunePlan({...plan, ...(cableData?.to ?? {}), cables: [...byId.values()]}, {fixtures: project.fixtures, overlays: list}))};
}

/** Own changes on top of a plan that somebody else stored in the meantime: {plan, skipped}. */
export function rebasePlan(theirs, base, mine) {
  if (!same(theirs.room, base.room)) throw Error("Die Raummaße wurden inzwischen geändert. Lade den Plan neu.");
  const merged = mergePlan({...theirs, aimTargets: theirs.targets}, planChanges(base, mine));
  const moved = new Map(merged.fixtures.map(({id, to}) => [id, to])), points = new Map(merged.targets.map(({id, to}) => [id, to]));
  const objects = new Map(merged.overlays.map(({index, to}) => [index, to]));
  const overlays = [...theirs.overlays.map((item, index) => objects.has(index) ? objects.get(index) : item), ...merged.added];
  const fixtures = [...theirs.fixtures.map(item => moved.has(item.id) ? {...item, z: undefined, aim: undefined, mount: undefined, photos: undefined, ...moved.get(item.id)} : item), ...merged.addedFixtures];
  const known = new Set(theirs.targets.map(({id}) => id));
  const targets = normalizeTargets([...theirs.targets.map(item => points.get(item.id) ?? item), ...[...points].filter(([id]) => !known.has(id)).map(([, item]) => item)]);
  const {cablePlan} = mergedObjects({fixtures, overlays, cablePlan: theirs.cablePlan}, {...merged, overlays: [], added: []});
  return {plan: withCables({...theirs, fixtures, overlays, targets}, cablePlan), skipped: merged.skipped};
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
