// Brings scenes, cue lists and presets of the former scene pages into the lighting desk, and turns
// desk cues into plain scenes for the online scene plan. The DMX values stay the same; the
// original scenes remain in the project untouched. Pure functions, no output.
import {newEffect} from "./lightkey-effects.mjs";
import {cellMaps, fixturePixels, mapFromMode} from "./lightkey-fixtures.mjs";
import {profileMode} from "./patch-model.mjs";
import {newLight, supports} from "./show-model.mjs";

const uid = () => crypto.randomUUID().toUpperCase();
const primaries = ["red", "green", "blue"];
const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
const hex = color => "#" + color.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("");
const round = value => Math.round(value * 1e6) / 1e6;
const simpleNames = ["Dimmer", "Rot", "Grün", "Blau", "Pan", "Tilt", "Zoom", "Gobo", "Shutter"];
const simpleIds = ["dimmer", "red", "green", "blue", "pan", "tilt", "zoom", "gobo", "shutter"];

/** Profile mode of a fixture; fixtures with manual channels get a mode made of these channels. */
export function deskMode(fixture) {
  const mode = profileMode(fixture);
  if (mode || fixture.profileRef) return mode;
  const patched = fixture.channels?.some(Number.isInteger);
  const has = index => patched ? Number.isInteger(fixture.channels[index]) : index === 0 ? supports(fixture, "level") : index < 4 ? supports(fixture, "color") : supports(fixture, simpleIds[index]);
  return {id: "simple", name: "Manuell", footprint: 9, simple: true, channels: simpleIds.flatMap((id, index) => has(index)
    ? [{id, number: index + 1, name: simpleNames[index], function: id, ranges: [], min: 0, max: 255, fine: null, default: 0}] : [])};
}

/** Light of a manually patched fixture as the output expects it. */
export function simpleLight(light, out) {
  const share = id => out.values[id] === undefined ? undefined : out.values[id] / 255 * 100;
  return {...light, effect: null, pixelEffect: undefined, level: out.intensity * 100, color: hex(out.color),
    ...(out.values.pan === undefined ? {} : {pan: share("pan")}), ...(out.values.tilt === undefined ? {} : {tilt: share("tilt")}), ...(out.values.zoom === undefined ? {} : {zoom: share("zoom")}),
    ...(out.values.gobo === undefined ? {} : {gobo: out.values.gobo}), ...(out.values.shutter === undefined ? {} : {shutter: out.values.shutter})};
}

/** One fixture of a scene as preset entry of the desk; null if the scene leaves the fixture dark and untouched. */
export function lightToEntry(light, fixture, info) {
  const mode = deskMode(fixture);
  if (!mode || !light) return null;
  const map = info.map, channels = new Map(mode.channels.map(channel => [channel.id, channel]));
  const values = mode.simple ? {dimmer: light.level * 2.55, ...Object.fromEntries(primaries.map((id, index) => [id, rgb(light.color)[index] * 255])),
    pan: light.pan * 2.55, tilt: light.tilt * 2.55, zoom: light.zoom * 2.55, gobo: light.gobo, shutter: light.shutter} : light.values ?? {};
  const touched = mode.simple ? light.level > 0 || light.effect || ["pan", "tilt", "zoom", "gobo", "shutter"].some(id => channels.has(id) && light[id] !== newLight()[id]) : Object.keys(values).length > 0;
  if (!touched) return null;
  const share = id => {
    const channel = channels.get(id);
    if (!channel) return 0;
    const raw = values[id];
    if (Number.isFinite(raw)) return raw / (channel.fine ? 65535 : 255);
    return (channel.default ?? channel.home ?? channel.min ?? 0) / 255;
  };
  const entry = {features: [], custom: {}, segments: []};
  const add = feature => { if (!entry.features.includes(feature)) entry.features.push(feature); };
  const look = (colors, dimmer) => {
    // Without a dimmer the brightness is part of the colour channels.
    const parts = Object.fromEntries(Object.entries(colors).map(([name, id]) => [name, share(id)]));
    const top = dimmer === null ? Math.max(0, ...Object.values(parts)) : 1;
    const color = primaries.map(name => colors[name] ? top > 0 ? parts[name] / top : 0 : 1);
    return {intensity: round(dimmer === null ? top : dimmer), color: color.map(round), ...(colors.white ? {white: round(top > 0 ? parts.white / top : 0)} : {}), top};
  };
  const cells = mode.simple ? [] : cellMaps(fixture, mode);
  const main = map.intensity ? share(map.intensity) : null;
  let gain = 1;
  if (mode.simple) {
    entry.segments = [{intensity: round(light.level / 100), color: rgb(light.color)}];
    gain = 1;
  } else if (cells.length) {
    entry.segments = cells.map(cell => {
      const own = cell.intensity ? share(cell.intensity) : null;
      const part = look(cell.color, own ?? main);
      return {intensity: own !== null && main !== null ? round(own * main) : part.intensity, color: part.color, ...(part.white === undefined ? {} : {white: part.white})};
    });
  } else {
    const part = look(map.color, main);
    gain = main === null ? part.top : 1;
    entry.segments = [{intensity: part.intensity, color: part.color, ...(part.white === undefined ? {} : {white: part.white})}];
  }
  const lit = entry.segments.some(segment => segment.intensity > 0);
  if (lit) add("Intensity");
  const colored = map.color.red || cells.some(cell => cell.color.red) || map.color.white;
  const dimmed = map.intensity || cells.some(cell => cell.intensity);
  if (colored && (lit || dimmed)) add("Color");
  if (map.pan || map.tilt) {
    const pan = map.pan ? share(map.pan.channel) : 0.5, tilt = map.tilt ? share(map.tilt.channel) : 0.5, zero = info.tiltZero ?? Math.PI / 2;
    entry.segments[0].pan = (pan - 0.5) * (map.pan?.range || 540) / 180 * Math.PI * (info.invertPan ? -1 : 1);
    entry.segments[0].tilt = zero + (tilt - 0.5) * (map.tilt?.range || 270) / 180 * Math.PI * (info.invertTilt ? -1 : 1);
    add("PanTilt");
  }
  if (map.zoom && Number.isFinite(values[map.zoom])) { entry.segments[0].zoom = round(share(map.zoom)); add("Zoom"); }
  for (const [key, target] of Object.entries(map.custom ?? {})) {
    const channel = channels.get(target.channel), raw = values[target.channel];
    if (!channel || !Number.isFinite(raw)) continue;
    const byte = channel.fine ? raw / 256 : raw, value = target.gain && gain > 0 ? byte / gain : byte;
    const index = target.settings.findIndex(([min, max]) => value >= min && value <= max + 0.999);
    if (index < 0) continue;
    const [min, max] = target.settings[index];
    entry.custom[key] = [index, max > min ? (value - min) / (max - min) : 0];
    add(key);
  }
  // The desk opens the shutter by itself. A scene that kept it closed or used another range stays as it was.
  const shutter = map.shutter && channels.get(map.shutter.channel);
  if (shutter && (lit || Number.isFinite(values[shutter.id]))) {
    const byte = Math.round(share(shutter.id) * 255), open = map.shutter.modes["1"];
    if (!open || byte < open[0] || byte > open[1]) { entry.custom["custom--shutter"] = [1, byte / 255]; add("custom--shutter"); }
  }
  if (!lit) for (const segment of entry.segments) delete segment.intensity;
  return entry.features.length ? entry : null;
}

/** Effects of the former scenes → effects of the desk; tempo and size are taken over, the exact curve is similar. */
function deskEffect(light, uuid, info) {
  const effect = light.effect, beat = (effect?.bpm ?? 60) / 60, amount = (effect?.amount ?? 0) / 100;
  const swing = part => Math.min(1, part * amount * (info.map.pan?.range || 540) / 90);
  const made = {pulse: ["dimmer-breathe", {speed: beat, size: amount}], breathe: ["dimmer-breathe", {speed: beat / 4, size: amount * 0.85}], wave: ["dimmer-double", {speed: beat, size: amount * 0.6}],
    color: ["color-rainbow", {speed: beat, size: amount}], goldblue: ["color-fade", {speed: beat / 4, size: amount, colors: ["#ffa83b", "#4799ff"]}],
    circle: ["position-circle", {speed: beat, size: swing(0.35)}], pendulum: ["position-pan", {speed: beat / 2, size: swing(0.24)}], figureEight: ["position-eight", {speed: beat / 2, size: swing(0.27)}]}[effect?.kind];
  const list = made ? [newEffect(made[0], [uuid], {beatSync: false, fan: 0, pixels: false, ...made[1]})] : [];
  if (light.pixelEffect) list.push(newEffect("dimmer-chase", [uuid], {beatSync: false, speed: light.pixelEffect.bpm / 60 / light.pixelEffect.steps.length, size: light.pixelEffect.amount / 100, width: 1 / light.pixelEffect.steps.length}));
  return list;
}

/** Preset with everything a scene sets. */
export function sceneToPreset(name, lights, fixtures, program) {
  const uuids = new Map(Object.entries(program.fixtures).map(([uuid, info]) => [info.fixture, uuid]));
  const preset = {name, fixtures: {}, effects: []};
  fixtures.forEach((fixture, index) => {
    const uuid = uuids.get(fixture.id), light = lights[index];
    if (!uuid || !light) return;
    const entry = lightToEntry(light, fixture, program.fixtures[uuid]);
    if (entry) preset.fixtures[uuid] = entry;
    if (light.effect || light.pixelEffect) preset.effects.push(...deskEffect(light, uuid, program.fixtures[uuid]));
  });
  // The same effect on several fixtures becomes one effect.
  const merged = [];
  for (const effect of preset.effects) {
    const same = merged.find(item => JSON.stringify({...item, id: 0, fixtures: 0}) === JSON.stringify({...effect, id: 0, fixtures: 0}));
    if (same) same.fixtures.push(...effect.fixtures); else merged.push(effect);
  }
  preset.effects = merged;
  // A scene that leaves everything dark is meant that way ("Aus").
  if (!Object.keys(preset.fixtures).length && !merged.length) preset.dark = true;
  return preset;
}

export function newCue(name, preset, {fade = 1, ...extra} = {}) {
  return {name: String(name).slice(0, 60), items: preset ? [{kind: "preset", id: preset}] : [], fadeIn: fade, fadeOut: fade, hold: -1, priority: 0, intensity: 1, curve: "linear", startup: false, shutdown: false, modifiers: {}, ...extra};
}

export const sceneKey = (cue, index) => cue.id ?? `index-${index}`;
const kinds = {level: ["Intensity"], color: ["Color"], position: ["PanTilt"]};

/** Makes every fixture of the patch usable in the desk and forgets removed ones; returns the number of changes. */
export function adoptPatch(program, fixtures) {
  let gone = 0;
  for (const [uuid, info] of Object.entries(program.fixtures)) if (info.native && !fixtures.some(fixture => fixture.id === info.fixture)) { delete program.fixtures[uuid]; gone += 1; }
  const used = new Set(Object.values(program.fixtures).map(info => info.fixture));
  let added = 0;
  for (const fixture of fixtures) {
    if (used.has(fixture.id)) continue;
    const mode = deskMode(fixture);
    if (!mode) continue;
    const map = mapFromMode(mode), pixels = mode.simple ? 0 : fixturePixels(fixture, mode).length;
    if (!mode.channels.length) continue;
    program.fixtures[uid()] = {fixture: fixture.id, name: fixture.name, map, cells: pixels > 1 ? pixels : 1, native: true};
    added += 1;
  }
  return added + gone;
}

/**
 * Adds one live page per cue list with a button for every scene (touching buttons switch each other
 * off, like scenes did) and a cue list for GO. Former presets go into a group of the palette.
 * Runs once per project; returns {scenes, presets}.
 */
export function convertScenes(project, program, text = value => value) {
  const lists = [{name: project.cueListName || "Hauptliste", cues: project.cues ?? [], active: true}, ...(project.cueLists ?? [])].filter(list => list.cues.length);
  const result = {scenes: 0, presets: 0};
  if (program.settings.scenesConverted) return result;
  if (!lists.length && !project.presets?.length) return result;
  program.settings.scenesConverted = true;
  const pages = [];
  for (const list of lists) {
    const order = list.cues.map((cue, index) => ({cue, index})).sort((a, b) => (a.cue.tile?.order ?? a.index) - (b.cue.tile?.order ?? b.index));
    const name = list.name === "Hauptliste" ? text("Szenen") : list.name;
    const page = {id: uid(), name, fade: 0.3, priority: 0, items: []};
    const group = {kind: "group", id: uid(), name, exclusive: false, children: []};
    const ids = new Map();
    order.forEach(({cue, index}, place) => {
      const presetId = uid(), cueId = uid();
      program.presets[presetId] = sceneToPreset(cue.name, cue.lights, project.fixtures, program);
      group.children.push({kind: "preset", id: presetId});
      program.cues[cueId] = newCue(cue.name, presetId, {fade: cue.fade, startup: list.active === true && cue.startup === true, shutdown: list.active === true && cue.shutdown === true,
        // A scene is a complete look: it replaces every other scene, also after buttons were moved apart.
        whole: true, scene: sceneKey(cue, index), ...(list.active && cue.tile?.shortcut ? {shortcut: cue.tile.shortcut} : {})});
      ids.set(index, cueId);
      page.items.push({kind: "button", id: `${page.id}-${cueId.slice(0, 8)}`, cue: cueId, rect: {x: 20 + place % 4 * 150, y: 20 + Math.floor(place / 4) * 60, width: 150, height: 60}, color: cue.tile?.color ?? null, behavior: "toggle"});
      result.scenes += 1;
    });
    page.items.push({kind: "cuelist", id: `${page.id}-ablauf`, name: text("Ablauf"), rect: {x: 650, y: 20, width: 230, height: Math.max(240, Math.ceil(order.length / 4) * 60, Math.min(600, 60 + order.length * 28))}, cues: list.cues.map((_, index) => ids.get(index)), loops: false, scenes: true});
    pages.push(page);
    program.palette.push(group);
  }
  program.pages.push(...pages);
  if (project.presets?.length) {
    const group = {kind: "group", id: uid(), name: text("Bisherige Presets"), exclusive: false, children: []};
    for (const preset of project.presets) {
      const id = uid();
      const made = sceneToPreset(preset.name, project.fixtures.map(fixture => preset.lights[fixture.id]), project.fixtures, program);
      const wanted = kinds[preset.kind];
      if (wanted) {
        made.effects = [];
        for (const [uuid, entry] of Object.entries(made.fixtures)) {
          entry.features = entry.features.filter(feature => wanted.includes(feature));
          entry.custom = {};
          if (!entry.features.length) delete made.fixtures[uuid];
        }
      }
      program.presets[id] = made;
      group.children.push({kind: "preset", id});
      result.presets += 1;
    }
    program.palette.push(group);
  }
  return result;
}

/**
 * A fixture belongs to the desk only once: beside an imported entry the empty one made from the patch is removed.
 * Entries that presets already use stay. Returns how many were removed.
 */
export function dropDoubles(program) {
  const known = new Map(), used = new Set(Object.values(program.presets).flatMap(preset => [...Object.keys(preset.fixtures ?? {}), ...(preset.effects ?? []).flatMap(effect => effect.fixtures ?? [])]));
  let removed = 0;
  for (const [uuid, info] of Object.entries(program.fixtures)) known.set(info.fixture, [...(known.get(info.fixture) ?? []), uuid]);
  for (const list of known.values()) for (const uuid of list) {
    if (list.length < 2 || !program.fixtures[uuid].native || used.has(uuid) || !list.some(other => other !== uuid && program.fixtures[other] && !program.fixtures[other].native)) continue;
    delete program.fixtures[uuid];
    removed += 1;
  }
  return removed;
}

/**
 * Pages and presets of another project. Up to 0.31 a change of projects could write them into the project that
 * was opened. They only use fixtures this project does not have. Returns {pages: [ids], presets: [ids]}.
 */
export function foreignParts(program, fixtureIds) {
  const here = new Set(fixtureIds), known = uuid => here.has(program.fixtures[uuid]?.fixture);
  const lampsOf = id => { const preset = program.presets[id]; return preset ? [...Object.keys(preset.fixtures ?? {}), ...(preset.effects ?? []).flatMap(effect => effect.fixtures ?? [])] : []; };
  const strange = lamps => lamps.length > 0 && !lamps.some(known);
  const presets = Object.keys(program.presets).filter(id => id !== program.defaults && strange(lampsOf(id)));
  // Presets without any content cannot be told apart by their lamps. They only go when no preset at all belongs to this project.
  const imported = id => /^[0-9A-F]{8}-[0-9A-F-]{27}$/.test(id);
  if (presets.some(imported) && !Object.keys(program.presets).some(id => imported(id) && lampsOf(id).some(known)))
    presets.push(...Object.keys(program.presets).filter(id => id !== program.defaults && imported(id) && !lampsOf(id).length));
  const lampsOfCue = id => (program.cues[id]?.items ?? []).flatMap(item => item.kind === "preset" ? lampsOf(item.id) : (program.sequences[item.id]?.steps ?? []).flatMap(step => lampsOf(step.preset)));
  const pages = program.pages.filter(page => strange(page.items.flatMap(item => item.kind === "cuelist" ? item.cues.flatMap(lampsOfCue) : item.cue ? lampsOfCue(item.cue) : []))).map(page => page.id);
  return {pages, presets};
}
/** Takes these parts out, together with everything only they used. */
export function removeForeign(program, fixtureIds) {
  const {pages, presets} = foreignParts(program, fixtureIds), gone = new Set(presets), away = new Set(pages);
  const cuesOf = list => new Set(list.flatMap(page => page.items.flatMap(item => [item.cue, ...(item.kind === "cuelist" ? item.cues : [])]).filter(Boolean)));
  const left = program.pages.filter(page => !away.has(page.id)), kept = cuesOf(left);
  for (const id of cuesOf(program.pages.filter(page => away.has(page.id)))) if (!kept.has(id)) delete program.cues[id];
  program.pages = left;
  for (const id of presets) delete program.presets[id];
  for (const cue of Object.values(program.cues)) cue.items = cue.items.filter(item => !gone.has(item.id));
  for (const [id, sequence] of Object.entries(program.sequences)) { const steps = sequence.steps.filter(step => !gone.has(step.preset)); if (sequence.steps.length && !steps.length) { delete program.sequences[id]; gone.add(id); } else sequence.steps = steps; }
  const tidy = nodes => nodes.flatMap(node => { if (node.kind !== "group") return gone.has(node.id) ? [] : [node]; const full = node.children.length, children = tidy(node.children); return full && !children.length ? [] : [{...node, children}]; });
  program.palette = tidy(program.palette);
  const here = new Set(fixtureIds);
  for (const [uuid, info] of Object.entries(program.fixtures)) if (!here.has(info.fixture)) delete program.fixtures[uuid];
  // A stage on which none of the fixtures stands belongs to the other project, too.
  if (program.stage?.items && !Object.keys(program.stage.items).some(uuid => program.fixtures[uuid])) { const {items, drawings, box, ...stage} = program.stage; program.stage = stage; }
  return {pages: pages.length, presets: presets.length};
}

/** An import adds to what is in the desk; parts with the same ID (the same file again) are replaced. */
export function mergePrograms(old, next) {
  const merged = {...next};
  for (const key of ["fixtures", "presets", "sequences", "cues", "raw"]) merged[key] = {...old[key], ...next[key]};
  for (const key of ["palette", "pages"]) merged[key] = [...next[key], ...old[key].filter(item => !next[key].some(other => other.id === item.id))];
  // Own places in the preview stay; the drawing of the new stage replaces the old one.
  if (old.stage?.items || next.stage?.items) merged.stage = {...old.stage, ...next.stage, items: {...old.stage?.items, ...next.stage?.items}};
  if (old.settings.scenesConverted) merged.settings = {...next.settings, scenesConverted: true};
  return merged;
}

/* ---------- online scene plan ---------- */

/** Cues that can be shown as a plain scene: presets without effects, on a live page. */
export function plainCues(program) {
  const seen = new Set();
  return program.pages.flatMap(page => page.items).flatMap(item => {
    const cue = item.kind === "button" && !seen.has(item.cue) ? program.cues[item.cue] : null;
    if (!cue || !cue.items.length) return [];
    seen.add(item.cue);
    if (cue.items.some(part => part.kind !== "preset" || !program.presets[part.id] || program.presets[part.id].effects?.length)) return [];
    return [{id: item.cue, cue, color: item.color ?? null}];
  });
}

/** Desk values of one fixture as light of a plain scene. */
export function deskLight(out, fixture) {
  if (!out) return newLight();
  if (!fixture.profileRef) return {...newLight(), ...Object.fromEntries(Object.entries(simpleLight(newLight(), out)).filter(([key]) => key !== "pixelEffect"))};
  const mode = deskMode(fixture), values = {};
  for (const channel of mode?.channels ?? []) if (out.values[channel.id] !== undefined) values[channel.id] = out.values[channel.id];
  return {...newLight(), level: Math.round(out.intensity * 1000) / 10, color: hex(out.color), values};
}

