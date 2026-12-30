// Online scene plan: what the app hands to the web page, how a fixture's basic values are read and
// changed there, what a scene looks like, and how two versions of a plan are brought together.
// Used by the app and by site/szenenplan. Never writes DMX.
import {documentedWatts} from "./cable-plan.mjs";
import {fixtureOptics, frameDetails} from "./fixture-optics.mjs";
import {headReading} from "./moving-head-aim.mjs";
import {bindDefinition, profileKey, profileMode} from "./patch-model.mjs";
import {planCopy} from "./plan-edit.mjs";
import {profileChannelHazard} from "./profile-controls.mjs";
import {newLight, supports} from "./show-model.mjs";
import {previewUniverseLevels} from "./universe-output.mjs";

const primaries = ["red", "green", "blue"];
const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
const hex = values => "#" + values.map(value => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0")).join("");
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const clamp = (value, max) => Math.min(max, Math.max(0, value));

/* ---------- light output for the plan views ---------- */

/** Colour, brightness (0–1) and position of one fixture read from a DMX frame. */
export function frameOutput(fixture, frame) {
  const mode = profileMode(fixture);
  if (!mode) {
    const [dimmer, ...colors] = fixture.channels;
    const color = colors.slice(0, 3).map(address => address ? frame[address - 1] ?? 0 : 0);
    return {color, level: (dimmer ? frame[dimmer - 1] ?? 0 : Math.max(...color)) / 255};
  }
  const readings = mode.channels.map(channel => ({...channel, value: frame[fixture.start + channel.number - 2] ?? 0}));
  let color = primaries.map(key => Math.max(0, ...readings.filter(channel => channel.function === key).map(channel => channel.value)));
  const white = Math.max(0, ...readings.filter(channel => ["white","warm-white","cold-white"].includes(channel.function)).map(channel => channel.value));
  if (white) color = color.map(value => Math.min(255, value + white));
  const dimmers = readings.filter(channel => channel.function === "dimmer");
  const axis = key => { const channel = readings.find(item => item.function === key); return channel ? channel.value / 255 : undefined; };
  return {color, level: (dimmers.length ? Math.max(...dimmers.map(channel => channel.value)) : Math.max(...color, 0)) / 255, pan: axis("pan"), tilt: axis("tilt")};
}

/** The same with single segments, beam angle and head position in degrees (16 bit). */
export function detailedOutput(fixture, output, frame) {
  const head = headReading(fixture, frame);
  return {...output, ...frameDetails(fixture, frame), ...(head ? {head} : {})};
}

/** What the lights of a scene look like: Map(fixture id → output) for the plan views, without the patch. */
export function sceneOutputs(fixtures, lights) {
  const outputs = new Map();
  fixtures.forEach((fixture, index) => {
    const light = lights[index];
    if (!light) return;
    const mode = profileMode(fixture);
    try {
      if (!mode) throw Error("simple");
      // Every fixture gets a universe of its own, so addresses do not matter here.
      const placed = bindDefinition({...fixture, universe: 1, start: 1, channels: []}, fixture.definition);
      const {frames, skipped} = previewUniverseLevels({fixtures: [placed], lights: [light], universes: [{id: 1}], master: 100, blackout: false});
      if (!skipped.length) outputs.set(fixture.id, detailedOutput(placed, frameOutput(placed, frames[1]), frames[1]));
    } catch {
      const color = rgb(light.color);
      const colored = can(fixture, "color");
      outputs.set(fixture.id, {color: colored ? color : [0, 0, 0], level: light.level / 100, ...(can(fixture, "pan") ? {pan: light.pan / 100, tilt: light.tilt / 100} : {})});
    }
  });
  return outputs;
}

/* ---------- basic values of one fixture ---------- */

const plain = channel => !channel.ranges?.length;
/** Channels of a role with their usable range; a documented range of the same name counts, nothing else. */
function roleChannels(mode, role) {
  return mode.channels.flatMap(channel => {
    if (channel.function !== role) return [];
    const range = plain(channel) ? null : channel.ranges.find(item => item.function === role && !item.risk);
    if (!plain(channel) && !range) return [];
    const scale = channel.fine ? 256 : 1;
    return [{channel, low: (range?.min ?? channel.min ?? 0) * scale, high: (range?.max ?? channel.max ?? 255) * scale + (channel.fine ? 255 : 0)}];
  });
}
const shareOf = ({channel, low, high}, values) => {
  const raw = values?.[channel.id];
  return Number.isInteger(raw) ? clamp((raw - low) / (high - low || 1), 1) : null;
};
/** Whether a fixture has a basic value; without a profile the list from the app decides. */
export function can(fixture, property) {
  const mode = profileMode(fixture);
  if (!mode && fixture.profileRef) return false;
  if (!mode) return (fixture.capabilities ?? ["level", "color"]).includes(property);
  if (property === "white") return roleChannels(mode, "white").length > 0;
  if (property === "color") return primaries.every(role => roleChannels(mode, role).length);
  if (property === "level") return roleChannels(mode, "dimmer").length > 0 || can(fixture, "color");
  return supports(fixture, property);
}

/** Brightness and white in percent, colour as hex; mixed: segments with different colours. */
export function readLook(light, fixture) {
  const mode = profileMode(fixture);
  if (!mode) return {level: light.level, color: light.color, white: 0, mixed: false};
  const read = role => roleChannels(mode, role).map(item => shareOf(item, light.values));
  const dimmers = read("dimmer"), colors = primaries.map(read), whites = read("white");
  const base = rgb(light.color).map(value => value / 255);
  const first = colors.map((list, index) => list.find(value => value !== null) ?? (dimmers.length ? base[index] : 0));
  const mixed = colors.some(list => list.some(value => value !== list[0]));
  const colored = colors.every(list => list.length);
  const brightest = colored ? Math.max(...colors.flat().map(value => value ?? 0)) : 0;
  const level = dimmers.length ? Math.max(...dimmers.map(value => value ?? 0)) : colored ? brightest : light.level / 100;
  const top = Math.max(...first);
  return {level: Math.round(level * 100), white: Math.round(Math.max(0, ...whites.map(value => value ?? 0)) * 100), mixed,
    color: !colored ? light.color : dimmers.length ? hex(first.map(value => value * 255)) : top > 0 ? hex(first.map(value => value / top * 255)) : light.color};
}

/** Changes level (0–100), color (#rrggbb) or white (0–100) including the channels of the profile. */
export function applyLook(light, fixture, patch) {
  const before = readLook(light, fixture);
  const {white, ...basic} = patch;
  const next = {...light, ...basic, ...(light.values ? {values: {...light.values}} : {})};
  const mode = profileMode(fixture);
  if (!mode) return fixture.profileRef ? light : next;
  const values = next.values ??= {};
  const set = ({channel, low, high}, share) => {
    const raw = Math.round(low + (high - low) * clamp(share, 1));
    if (!profileChannelHazard(channel, raw)) values[channel.id] = raw;
  };
  const dimmers = roleChannels(mode, "dimmer"), colors = primaries.map(role => roleChannels(mode, role));
  const colored = colors.every(list => list.length);
  const level = basic.level ?? before.level, color = rgb(basic.color ?? before.color).map(value => value / 255);
  if (basic.level !== undefined) {
    const main = dimmers.filter(({channel}) => !channel.pixel), single = dimmers.filter(({channel}) => channel.pixel);
    for (const item of main.length ? main : single) set(item, level / 100);
    if (main.length && level > 0 && single.every(item => !shareOf(item, values))) for (const item of single) set(item, 1);
  }
  const unset = colored && colors.flat().every(item => shareOf(item, values) === null);
  if (colored && dimmers.length) {
    if (basic.color || (unset && level > 0)) colors.forEach((list, index) => list.forEach(item => set(item, color[index])));
  } else if (colored) {
    // No dimmer: brightness is part of the colour. Segments keep their own colours while dimming.
    if (basic.color || unset || before.level === 0) colors.forEach((list, index) => list.forEach(item => set(item, color[index] * level / 100)));
    else if (basic.level !== undefined) for (const item of colors.flat()) set(item, (shareOf(item, values) ?? 0) * level / before.level);
  }
  if (white !== undefined) for (const item of roleChannels(mode, "white")) set(item, white / 100);
  // A light that is switched on for the first time needs an open shutter; only a documented range is used.
  if (level > 0) for (const channel of mode.channels) {
    const open = channel.pixel || Object.hasOwn(values, channel.id) ? null : channel.ranges?.find(range => range.function === "shutter-open");
    if (open && !profileChannelHazard(channel, open.min * (channel.fine ? 256 : 1))) values[channel.id] = open.min * (channel.fine ? 256 : 1);
  }
  if (!Object.keys(values).length) delete next.values;
  return next;
}

/* ---------- exchange between app and web page ---------- */

const profileId = fixture => `${profileKey(fixture.profileRef.id, fixture.profileRef.revision)}:${fixture.profileRef.modeId}`;

// Plans store individual modes. Project catalogues store all modes of one revision together.
function resolveProfile(plan, fixture) {
  const ref = fixture.profileRef;
  if (!ref) return;
  const key = profileKey(ref.id, ref.revision);
  for (const profile of [plan.profiles?.[profileId(fixture)], plan.catalogue?.[key], plan.profiles?.[key]]) {
    if (profile?.id !== ref.id || profile?.revision !== ref.revision || !Array.isArray(profile.modes)) continue;
    const mode = profile.modes.find(item => item?.id === ref.modeId);
    if (Array.isArray(mode?.channels) && mode.channels.length) return profile;
  }
}

/** Upload from the app: scenes as before, plus groups, room and the used modes for the preview. */
export function scenePlanExport({fixtures, catalogue, scenes, projectName = "", room, overlays = [], targets = [], cablePlan = null, typeOf, addressOf = () => ""}) {
  fixtures = fixtures.map(fixture => {
    if (!fixture.profileRef) return fixture;
    const profile = resolveProfile({catalogue}, fixture) ?? fixture.definition;
    if (!profile || profile.id !== fixture.profileRef.id || profile.revision !== fixture.profileRef.revision ||
        !Array.isArray(profile.modes) || !profile.modes.some(mode => mode.id === fixture.profileRef.modeId && mode.channels?.length)) {
      throw Error("Geräteprofil oder DMX-Modus fehlt: " + fixture.name);
    }
    return bindDefinition({...fixture}, profile);
  });
  const profiles = {};
  for (const fixture of fixtures) {
    const mode = fixture.profileRef && profileMode(fixture);
    if (!mode) continue;
    const {id, revision, type, physical, manufacturer, model} = fixture.definition;
    profiles[profileId(fixture)] ??= {id, revision, type, manufacturer, model, ...(physical ? {physical} : {}), modes: [mode]};
  }
  const drawing = fixtures.map(fixture => {
    const {angle, length, segments} = fixtureOptics(fixture, typeOf(fixture));
    return {...fixture, short: fixture.shortName || fixture.number || "", type: typeOf(fixture), address: addressOf(fixture), angle, length, segments, universe: fixture.universe, watts: documentedWatts(fixture) ?? undefined};
  });
  return {
    fixtures: fixtures.map(fixture => ({id: fixture.id, name: fixture.name, profile: fixture.profile, ...(fixture.profileRef ? {profileRef: fixture.profileRef} : {}), x: fixture.x, y: fixture.y,
      groups: fixture.groups ?? [], capabilities: ["level", "color", "pan", "tilt", "zoom", "gobo", "shutter"].filter(property => supports(fixture, property))})),
    scenes, profiles, stage: planCopy({projectName, room, fixtures: drawing, overlays, targets, cablePlan})
  };
}

const typeByProfile = {dimmer: "halogen", moving: "moving-head"};
/** Fixtures for editing and drawing; plans from before 0.29 have no profiles and no room. */
export function planFixtures(plan) {
  const drawn = new Map((plan.stage?.fixtures ?? []).map(item => [item.id, item]));
  return (plan.fixtures ?? []).map(fixture => {
    const {id, name, type, x, y, z, aim, rotation, mount, short, address, angle, length, segments} = {type: typeByProfile[fixture.profile] ?? "led-par", ...fixture, ...drawn.get(fixture.id), name: fixture.name || fixture.id};
    const item = {id, name, type, x: x ?? 50, y: y ?? 50, z, aim, rotation, mount, short, address, angle, length, segments, profile: fixture.profile, profileRef: fixture.profileRef, capabilities: fixture.capabilities,
      groups: Array.isArray(fixture.groups) ? fixture.groups.filter(group => typeof group === "string") : [], channels: []};
    const definition = resolveProfile(plan, fixture);
    return definition ? bindDefinition(item, definition) : item;
  });
}

/** Whether the app has uploaded what an exact preview needs. */
export const planIsComplete = plan => Boolean(plan.stage && plan.fixtures.every(fixture => !fixture.profileRef || resolveProfile(plan, fixture)));

/**
 * The web page before 0.29 changed only level and color, not the channels of the profile, so the
 * light stayed as it was. Puts such changes right when the app takes over a plan.
 */
export function repairScenes(scenes, fixtures, local = {scenes: [], fixtures: []}) {
  const slots = new Map(local.fixtures.map((fixture, index) => [fixture.id, index]));
  return scenes.map(scene => {
    const known = local.scenes.find(item => scene.id ? item.id === scene.id : item.name === scene.name);
    return {...scene, lights: scene.lights.map((light, index) => {
      const fixture = fixtures[index];
      if (!fixture || !profileMode(fixture)) return light;
      if (!light.values || !Object.keys(light.values).length) return light.level > 0 ? applyLook(light, fixture, {level: light.level, color: light.color}) : light;
      const before = known?.lights[slots.get(fixture.id)];
      if (!before || !same(Object.entries(before.values ?? {}).sort(), Object.entries(light.values).sort())) return light;
      const patch = Object.fromEntries(["level", "color"].filter(key => before[key] !== light[key]).map(key => [key, light[key]]));
      return Object.keys(patch).length ? applyLook(light, fixture, patch) : light;
    })};
  });
}

/* ---------- two versions of a plan ---------- */

const sceneKeys = scenes => {
  const seen = new Map();
  return scenes.map(scene => {
    if (scene.id) return `id:${scene.id}`;
    const count = (seen.get(scene.name) ?? 0) + 1;
    seen.set(scene.name, count);
    return `name:${scene.name}#${count}`;
  });
};
const indexed = plan => new Map(sceneKeys(plan.scenes).map((key, index) => [key, plan.scenes[index]]));
/** A scene independent of the order of the fixtures and of its revision number. */
const comparable = (scene, plan, ids) => {
  if (!scene) return null;
  const {lights, revision: _revision, ...rest} = scene;
  const slots = new Map(plan.fixtures.map((fixture, index) => [fixture.id, index]));
  return JSON.stringify([Object.entries(rest).sort(([a], [b]) => a < b ? -1 : 1), ids.map(id => { const light = lights?.[slots.get(id)]; return light ? Object.entries({...light, values: Object.entries(light.values ?? {}).sort(([a], [b]) => a < b ? -1 : 1)}).sort(([a], [b]) => a < b ? -1 : 1) : null; })]);
};

/**
 * base: the version both started from; mine and theirs: the two versions now.
 * Returns {rows: [{key, name, by: "mine"|"theirs"|"both", mine, theirs}], merge(choices)}; rows with
 * by "both" need choices[key] = "mine"|"theirs".
 */
export function comparePlans(base, mine, theirs) {
  const ids = theirs.fixtures.map(fixture => fixture.id);
  const known = ids.filter(id => mine.fixtures.some(fixture => fixture.id === id));
  const [b, m, t] = [base, mine, theirs].map(indexed);
  const text = (map, plan, key) => comparable(map.get(key), plan, known);
  const own = new Map(mine.fixtures.map((fixture, index) => [fixture.id, index]));
  // Fixtures the own version does not know yet keep the light of the other version.
  const moved = (scene, their) => scene ? {...scene, lights: ids.map((id, index) => scene.lights[own.get(id)] ?? their?.lights[index] ?? newLight())} : null;
  const order = [...t.keys(), ...[...m.keys()].filter(key => !t.has(key))];
  for (const key of b.keys()) if (!order.includes(key)) order.push(key);
  const rows = [];
  for (const key of order) {
    const [old, my, their] = [text(b, base, key), text(m, mine, key), text(t, theirs, key)];
    if (my === old && their === old) continue;
    const by = my === their ? null : my !== old && their !== old ? "both" : my !== old ? "mine" : "theirs";
    if (by) rows.push({key, name: (m.get(key) ?? t.get(key) ?? b.get(key)).name, by, mine: moved(m.get(key), t.get(key)), theirs: t.get(key) ?? null});
  }
  const sequence = (map, keys) => [...map.keys()].filter(key => keys.has(key)).join("\n");
  const common = new Set([...b.keys()].filter(key => m.has(key) && t.has(key)));
  const myOrder = sequence(m, common) !== sequence(b, common) && sequence(t, common) === sequence(b, common);
  return {rows, merge(choices = {}) {
    const byKey = new Map(rows.map(row => [row.key, row]));
    const pick = key => {
      const row = byKey.get(key);
      if (!row) return t.get(key) ?? null;
      return (row.by === "both" ? choices[key] ?? "mine" : row.by) === "mine" ? row.mine : row.theirs;
    };
    // New scenes are placed after the scene they followed in the own version.
    const keys = myOrder ? [...m.keys()] : [...t.keys()];
    const other = myOrder ? [...t.keys()] : [...m.keys()];
    other.forEach((key, index) => {
      if (keys.includes(key)) return;
      const before = other.slice(0, index).reverse().find(item => keys.includes(item));
      keys.splice(before ? keys.indexOf(before) + 1 : 0, 0, key);
    });
    return {...theirs, scenes: keys.map(pick).filter(Boolean)};
  }};
}

/** Differences of two versions of a scene in words the page can show: [{name|null, what, from, to}]. */
export function sceneDifferences(before, after, fixtures) {
  const list = [];
  if (!before || !after) return list;
  if (before.name !== after.name) list.push({name: null, what: "Name", from: before.name, to: after.name});
  if (before.fade !== after.fade) list.push({name: null, what: "Überblendzeit", from: `${before.fade} s`, to: `${after.fade} s`});
  fixtures.forEach((fixture, index) => {
    const [a, b] = [before.lights[index], after.lights[index]];
    if (!a || !b || same(a, b)) return;
    const [old, now] = [readLook(a, fixture), readLook(b, fixture)];
    const count = list.length;
    if (old.level !== now.level) list.push({name: fixture.name, what: "Helligkeit", from: `${old.level} %`, to: `${now.level} %`});
    if (old.color !== now.color && can(fixture, "color")) list.push({name: fixture.name, what: "Farbe", from: old.color, to: now.color});
    if (old.white !== now.white) list.push({name: fixture.name, what: "Weiß", from: `${old.white} %`, to: `${now.white} %`});
    if (list.length === count) list.push({name: fixture.name, what: "Weitere Werte", from: "", to: ""});
  });
  return list;
}
