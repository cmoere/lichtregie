/* PGB effect engine for the Lightkey area: effect templates with fanning across fixtures and
   pixels, beat sync, movement paths and fade curves. Effects are plain data inside presets
   ({engine: "pgb", type, fixtures, ...}) so they travel with the show file. */

import {copyCurve, curveTemplates, curveValue, normalizeCurve, pathAt, pathKinds, pathPoint, pathTemplates, stepAt} from "./effect-curves.mjs";

export {pathPoint, pathTemplates};
const TAU = Math.PI * 2;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const frac = value => value - Math.floor(value);
const smooth = value => { const t=clamp(value); return t*t*(3-2*t); };
const hill = value => (1-Math.cos(value*TAU))/2;

/** Fade curves for cues and sequence crossfades: progress 0..1 → level 0..1. */
export const fadeCurves = Object.freeze({
  linear: t => t,
  s: t => t * t * (3 - 2 * t),
  fast: t => 1 - (1 - t) ** 2,
  slow: t => t * t,
  sine: t => (1-Math.cos(Math.PI*t))/2,
  late: t => smooth((t-.35)/.65),
  early: t => smooth(t/.65)
});
export const curveNames = [["linear", "Linear"], ["s", "S-Kurve"], ["fast", "Schnell starten"], ["slow", "Langsam starten"], ["sine","Sinus"], ["late","Spät einsetzen"], ["early","Früh abschließen"]];
/** name: one of the curves above or a drawn one ({points, bends}). */
export function applyCurve(name, progress) {
  if (Array.isArray(name?.points) && name.points.length > 1) return progress >= 1 ? name.points.at(-1)[1] : curveValue(name, clamp(progress));
  return (Object.hasOwn(fadeCurves,name) ? fadeCurves[name] : fadeCurves.linear)(clamp(progress));
}

export const effectTemplates = Object.freeze([
  {type: "dimmer-wave", feature: "Intensity", name: "Dimmer-Welle", width: .5},
  {type: "dimmer-chase", feature: "Intensity", name: "Lauflicht", width: .3},
  {type: "dimmer-ramp", feature: "Intensity", name: "Rampe", width: .5},
  {type: "dimmer-sparkle", feature: "Intensity", name: "Funkeln", width: .2, speed: 2},
  {type: "dimmer-breathe", feature: "Intensity", name: "Sanftes Atmen", speed:.125, fan:0},
  {type: "dimmer-double", feature: "Intensity", name: "Doppelwelle", speed:.25},
  {type: "dimmer-scan", feature: "Intensity", name: "Pendellauflicht", width:.35, speed:.25},
  {type: "dimmer-fill", feature: "Intensity", name: "Füllen", speed:.25, step:true},
  {type: "dimmer-meteor", feature: "Intensity", name: "Meteor", width:.5, speed:.25, step:true},
  {type: "dimmer-snakes", feature: "Intensity", name: "Schlangen", width:.3, speed:.125, step:true},
  {type: "dimmer-rain", feature: "Intensity", name: "Regen", width:.4, speed:.5},
  {type: "dimmer-fire", feature: "Intensity", name: "Feuer", speed:.5, size:.7, fan:0},
  {type: "color-rainbow", feature: "Color", name: "Regenbogen", speed: .25},
  {type: "color-fade", feature: "Color", name: "Zwei Farben überblenden", speed: .25, colorCount:2},
  {type: "color-chase", feature: "Color", name: "Farblauf", width: .5, colorCount:2},
  {type: "color-soft-chase", feature: "Color", name: "Weicher Farblauf", width:.35, speed:.25, colorCount:2},
  {type: "color-gradient", feature: "Color", name: "Dreifarbverlauf", speed:.25, colorCount:3},
  {type: "color-fill", feature: "Color", name: "Farbe füllen", speed:.25, colorCount:2, step:true},
  {type: "color-meteor", feature: "Color", name: "Farb-Meteor", width:.5, speed:.25, colorCount:2, step:true},
  {type: "color-rain", feature: "Color", name: "Farbregen", width:.4, speed:.5, colorCount:2},
  {type: "color-fire", feature: "Color", name: "Feuerfarben", speed:.5, fan:0, colorCount:2, palette:["#ff2a00","#ffb03a"]},
  {type: "color-steps", feature: "Color", name: "Farbfolge", speed:.125, smooth:1, offset:.1},
  {type: "dimmer-curve", feature: "Intensity", name: "Eigene Dimmer-Kurve", speed:.25, curve:"sine"},
  {type: "zoom-curve", feature: "Zoom", name: "Eigene Zoom-Kurve", speed:.25, curve:"sine"},
  {type: "white-curve", feature: "Color", name: "Eigene Weiß-Kurve", speed:.125, curve:"sine"},
  {type: "position-curve", feature: "PanTilt", name: "Eigene Kurven für Pan und Tilt", speed:.125, size:.5, curve:"sine", curve2:"waves"},
  {type: "zoom-wave", feature: "Zoom", name: "Zoom-Welle", speed:.25, fan:0, size:.5},
  {type: "white-wave", feature: "Color", name: "Weißanteil-Welle", speed:.125, fan:0, size:.6},
  {type: "position-circle", feature: "PanTilt", name: "Kreis", speed: .25},
  {type: "position-eight", feature: "PanTilt", name: "Acht", speed: .25},
  {type: "position-pan", feature: "PanTilt", name: "Schwenken", speed: .25},
  {type: "position-tilt", feature: "PanTilt", name: "Nicken", speed: .25},
  {type: "position-ellipse", feature: "PanTilt", name: "Ellipse", speed:.125, size:.4},
  {type: "position-diagonal", feature: "PanTilt", name: "Diagonalpendel", speed:.125, size:.4},
  {type: "position-path", feature: "PanTilt", name: "Eigene Bewegungsbahn", speed: .25}
]);
const curved = (type, key, name, extra = {}) => ({key: `${type}:${key}`, type, name, extra: {curve: curveTemplates[key], ...extra}});
const steps = (key, name, samples, extra = {}) => ({key: `color-steps:${key}`, type: "color-steps", name, extra: {samples, ...extra}});
/** Ready-made settings of the drawn effects: curves, colour lists and movement paths. */
export const effectLooks = Object.freeze([
  curved("dimmer-curve", "up", "Anschwellen und aus"), curved("dimmer-curve", "down", "An und abklingen"), curved("dimmer-curve", "square", "Ein und aus"),
  curved("dimmer-curve", "pulse", "Kurzer Puls"), curved("dimmer-curve", "gap", "Kurze Lücke"), curved("dimmer-curve", "double", "Doppelpuls"),
  curved("dimmer-curve", "trapeze", "Trapez"), curved("dimmer-curve", "soft", "Weiches Trapez"), curved("dimmer-curve", "bump", "Welle mit Pause"),
  curved("dimmer-curve", "attack", "Schnell an, langsam aus"), curved("dimmer-curve", "swell", "Langsam an, schnell aus"),
  curved("dimmer-curve", "heart", "Herzschlag", {fan: 0, speed: .5}), curved("dimmer-curve", "stairs", "Treppe"), curved("dimmer-curve", "waves", "Zwei Wellen"),
  curved("dimmer-curve", "lightning", "Gewitter", {fanMode: "random", speed: .125}), {key: "dimmer-curve:middle", type: "dimmer-curve", name: "Welle aus der Mitte", extra: {curve: curveTemplates.sine, fanMode: "mirror"}},
  steps("advent", "Advent · Violett und Gold", ["#54207c","#71368b","#f1a948","#71368b"], {speed:.025,beatSync:false,fan:.25}),
  steps("dawn", "Morgenlicht", ["#283965","#ec8163","#ffcf86","#fff1d2","#ffcf86","#ec8163"], {speed:.015,beatSync:false,fan:0}),
  steps("sanctuary", "Besinnung · Blau und Petrol", ["#183476","#225482","#187689","#225482"], {speed:.02,beatSync:false,fan:.2,fanMode:"mirror"}),
  steps("candle-glow", "Warmes Kerzenlicht", ["#ff9730","#ffbc65","#ffae49","#ffd27e"], {speed:.12,beatSync:false,fanMode:"random"}),
  steps("ocean", "Ozean", ["#0a3cff", "#0a8cff", "#12d6e0", "#0a8cff"]), steps("sunset", "Sonnenuntergang", ["#ff3a1c", "#ff7a1c", "#ffb84a", "#ff5a6a"]),
  steps("forest", "Wald", ["#0c8a2a", "#5ac83a", "#c8e04a", "#1c9a5a"]), steps("ice", "Eis", ["#e6f6ff", "#8cd8ff", "#3a9aff", "#8cd8ff"]),
  steps("campfire", "Lagerfeuer", ["#ff2a00", "#ff7a14", "#ffb03a", "#ff5a0a"], {speed: .25}), steps("pastel", "Pastell", ["#ffb8c8", "#ffe0b0", "#c8f0c0", "#b8d8ff", "#e0c8ff"]),
  steps("aurora", "Nordlicht", ["#0ad68a", "#12c8c8", "#6a4aff", "#12c8c8"]), steps("blossom", "Blüten", ["#ff4a9a", "#ffa0c8", "#ffffff", "#ffa0c8"]),
  steps("gold", "Gold", ["#ffb030", "#ffd88a", "#ff9a1c", "#ffd88a"]), steps("night", "Blaue Nacht", ["#0a14c8", "#3a1cff", "#0a50ff"]),
  steps("spectrum", "Regenbogen in Stufen", ["#ff0000", "#ffa000", "#ffff00", "#00ff00", "#00c8ff", "#0040ff", "#c000ff"], {smooth: 0}),
  steps("redwhite", "Rot und Weiß", ["#ff0000", "#ffffff"], {smooth: .2, offset: .5}), steps("bluewhite", "Blau und Weiß", ["#0040ff", "#ffffff"], {smooth: .2, offset: .5}),
  steps("warmcold", "Warm und kalt", ["#ffc88a", "#d8ecff"], {offset: .5}),
  ...["square", "triangle", "diamond", "zigzag", "arc", "stadium", "line", "flower", "star", "spiral", "bow", "cross", "audience", "search", "jumps"].map(key => ({key: `position-path:${key}`, type: "position-path", name: pathTemplates[key].name,
    extra: {points: pathTemplates[key].points.map(point => [...point]), pathKind: pathTemplates[key].kind ?? "even", speed: .125, size: .5}})),
  curved("zoom-curve", "pulse", "Zoom-Puls"), curved("zoom-curve", "heart", "Zoom-Herzschlag", {fan: 0}), curved("zoom-curve", "stairs", "Zoom-Treppe"), curved("zoom-curve", "attack", "Zoom schnell auf, langsam zu")
]);
/** Everything the chooser shows: the basic effects, then the ready-made settings. */
export const effectChoices = Object.freeze([...effectTemplates.map(item => ({key: item.type, type: item.type, name: item.name, extra: {}})), ...effectLooks]);
const templateByType = new Map(effectTemplates.map(item => [item.type, item]));

export const fanModes = [["linear", "Gleichmäßig"], ["mirror", "Von der Mitte"], ["random", "Zufällig"]];

export function effectFeature(effect) {
  return templateByType.get(effect?.type)?.feature ?? "Intensity";
}

export function effectColorCount(effect) {
  return templateByType.get(effect?.type)?.colorCount ?? 0;
}

const sampleColors = ["#3a7bff", "#22d3c8", "#7a4dff"];
const colorList = (list, fallback) => { const good = (Array.isArray(list) ? list : []).filter(color => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)).slice(0, 32).map(color => color.toLowerCase()); return good.length ? good : [...fallback]; };
/** Does the effect follow a drawn curve? position-curve has a second one for tilt. */
export const hasCurve = effect => templateByType.get(effect?.type)?.curve !== undefined;
/** Fields only some effects have: offset per fixture, colour list, curves, kind of path, values that replace instead of change. */
function special(effect, template) {
  const number = (value, min, max) => Number.isFinite(value) ? clamp(value, min, max) : null, offset = number(effect.offset, -8, 8), extra = {};
  if (offset !== null) extra.offset = offset;
  if (template.type === "color-steps") {
    extra.samples = colorList(effect.samples, sampleColors);
    extra.smooth = number(effect.smooth, 0, 1) ?? 1;
    if (Array.isArray(effect.whites) && effect.whites.some(value => value > 0)) extra.whites = extra.samples.map((_, index) => number(effect.whites[index], 0, 1) ?? 0);
  }
  if (template.curve) extra.curve = normalizeCurve(effect.curve) ?? copyCurve(curveTemplates[template.curve]);
  if (template.curve2) extra.curve2 = normalizeCurve(effect.curve2) ?? copyCurve(curveTemplates[template.curve2]);
  if (template.type === "position-path" && pathKinds.some(([key]) => key === effect.pathKind) && effect.pathKind !== "even") extra.pathKind = effect.pathKind;
  if (effect.absolute === true) extra.absolute = true;
  if (Array.isArray(effect.ranks) && effect.ranks.length === effect.fixtures?.length && effect.ranks.every(rank => Number.isInteger(rank) && rank >= 0 && rank < 4096)) extra.ranks = [...effect.ranks];
  if (effect.native && typeof effect.native === "object") extra.native = effect.native;
  return extra;
}

function effectColors(effect) {
  const defaults=templateByType.get(effect?.type)?.palette ?? (effectColorCount(effect)===3 ? ["#ffaf56","#58daca","#6956fa"] : ["#ff0000","#0040ff"]);
  return defaults.map((fallback,index)=>{
    const color=effect.colors?.[index];
    return typeof color==="string" && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : fallback;
  });
}

/** New effect with the template's defaults for the given fixtures (ordered). */
export function newEffect(type, fixtures, extra = {}) {
  const template = templateByType.get(type) ?? effectTemplates[0];
  const effect = {engine: "pgb", id: crypto.randomUUID().toUpperCase(), type: template.type, fixtures: [...fixtures],
    speed: template.speed ?? 1, beatSync: true, size: template.size ?? 1, fan: template.fan ?? 1, fanMode: "linear", blocks: 1, direction: 1,
    width: template.width ?? .5, base: 0, pixels: true, colors: effectColors(template),
    mirrorPan: false, mirrorTilt: false,
    points: template.type === "position-path" ? pathTemplates.square.points.map(point => [...point]) : [], offset: template.offset, smooth: template.smooth, ...extra};
  if (effect.offset === undefined) delete effect.offset;
  if (effect.smooth === undefined) delete effect.smooth;
  if (effect.pathKind === "even") delete effect.pathKind;
  if (!effect.absolute) delete effect.absolute;
  return Object.assign(effect, special(effect, template));
}

/** Cleans an effect from a file or the editor; returns null if it is not a PGB effect. */
export function normalizeEffect(input) {
  if (input?.engine !== "pgb" || !templateByType.has(input.type)) return null;
  const number = (value, fallback, min, max) => Number.isFinite(Number(value)) ? clamp(Number(value), min, max) : fallback;
  return {engine: "pgb", id: typeof input.id === "string" ? input.id : crypto.randomUUID().toUpperCase(), type: input.type,
    fixtures: Array.isArray(input.fixtures) ? input.fixtures.filter(item => typeof item === "string").slice(0, 512) : [],
    speed: number(input.speed, 1, .01, 20), beatSync: input.beatSync !== false, size: number(input.size, 1, 0, 1),
    fan: number(input.fan, 1, 0, 4), fanMode: fanModes.some(([key]) => key === input.fanMode) ? input.fanMode : "linear",
    blocks: Math.trunc(number(input.blocks, 1, 1, 64)), direction: Number(input.direction) < 0 ? -1 : 1,
    width: number(input.width, .5, .02, 1), base: number(input.base, 0, 0, 1), pixels: input.pixels !== false,
    colors: effectColors(input), ...(input.mirrorPan === true ? {mirrorPan: true} : {}), ...(input.mirrorTilt === true ? {mirrorTilt: true} : {}),
    points: Array.isArray(input.points) ? input.points.filter(point => Array.isArray(point) && point.length === 2)
      .slice(0, 64).map(([x, y]) => [number(x, 0, -1, 1), number(y, 0, -1, 1)]) : [], ...special(input, templateByType.get(input.type))};
}

function hash(value) {
  const seed = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return frac(seed);
}

/** Phase offset 0..1 of unit `index` among `count` units. */
export function fanPhase(effect, index, count) {
  if (count <= 1) return 0;
  const blocks = Math.max(1, Math.min(count, effect.blocks || 1));
  const size = Math.ceil(count / blocks);
  const local = index % size;
  const span = Math.min(size, count);
  let position;
  // A fixed offset per fixture instead of one round spread over all of them.
  if (Number.isFinite(effect.offset)) {
    const step = effect.fanMode === "mirror" ? Math.abs(local - (span - 1) / 2) : effect.fanMode === "random" ? Math.floor(hash(local + 1) * span) : local;
    return step * effect.offset * (effect.direction < 0 ? -1 : 1);
  }
  if (effect.fanMode === "mirror") position = span > 1 ? Math.abs(local - (span - 1) / 2) / span : 0;
  else if (effect.fanMode === "random") position = hash(local + 1);
  else position = local / span;
  return position * (effect.fan ?? 1) * (effect.direction < 0 ? -1 : 1);
}

/** Place of a unit in its block, counted in the direction of the effect. */
function orderInRow(effect, unit, units) {
  const count = Math.ceil(units / Math.max(1, Math.min(units, effect.blocks || 1)));
  let index = unit % count;
  if (effect.fanMode === "mirror") return {index: Math.round(Math.abs(index - (count - 1) / 2)), count: Math.max(1, Math.ceil(count / 2))};
  if (effect.fanMode === "random") index = Array.from({length: count}, (_, at) => at).sort((a, b) => hash(a + 1) - hash(b + 1)).indexOf(index);
  return {index: effect.direction < 0 ? count - 1 - index : index, count};
}

const hex = value => [1, 3, 5].map(offset => parseInt(value.slice(offset, offset + 2), 16) / 255);
function hsvColor(hue) {
  const h = frac(hue) * 6;
  const x = 1 - Math.abs(h % 2 - 1);
  return [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][Math.min(5, Math.floor(h))];
}

/** Movement offset (-1..1, -1..1) for position effects at cycle position c. */
export function movement(effect, c) {
  switch (effect.type) {
    case "position-circle": return [Math.cos(c * TAU), Math.sin(c * TAU)];
    case "position-eight": return [Math.sin(c * TAU), Math.sin(c * TAU * 2) / 2];
    case "position-pan": return [Math.sin(c * TAU), 0];
    case "position-tilt": return [0, Math.sin(c * TAU)];
    case "position-ellipse": return [Math.cos(c * TAU), Math.sin(c * TAU)*.45];
    case "position-diagonal": { const x=Math.sin(c*TAU); return [x,x*.55]; }
    case "position-path": return pathAt(effect.points?.length ? effect.points : pathTemplates.square.points, c, effect.pathKind);
    case "position-curve": return [curveValue(effect.curve, c) * 2 - 1, curveValue(effect.curve2, c) * 2 - 1];
    default: return [0, 0];
  }
}

/** Waveform 0..1 of dimmer effects at cycle position c. */
export function dimmerWave(effect, c, cycleIndex, unit) {
  const width = clamp(effect.width ?? .5, .02, 1);
  switch (effect.type) {
    case "dimmer-curve": return curveValue(effect.curve, c);
    case "dimmer-chase": return c < width ? Math.sin(Math.PI * c / width) : 0;
    case "dimmer-ramp": return 1 - c;
    case "dimmer-sparkle": return hash(cycleIndex * 131 + unit * 17) < width ? 1 : 0;
    case "dimmer-breathe": return .23+.77*hill(c)**2;
    case "dimmer-double": return .18+.51*hill(c)+.31*hill(2*c);
    default: return hill(c);
  }
}

/** Smooth flicker 0..1 without flashes: neighbouring random values are blended. */
function flicker(position, unit) {
  const step = Math.floor(position), at = position - step, value = offset => hash((step + offset) * 7.13 + unit * 31.7);
  return lerp(value(0), value(1), smooth(at)) * .7 + (Math.sin((position * .37 + hash(unit + 3)) * TAU) + 1) / 2 * .3;
}
/** Patterns that run over the ordered fixtures: value 0..1 for unit `index` of `count` at cycle position c. */
export function patternLevel(effect, {c, position, unit, index, count}) {
  const width = clamp(effect.width ?? .5, .02, 1), at = count > 1 ? index / count : 0;
  switch (effect.type.replace(/^(dimmer|color)-/, "")) {
    // One after the other comes on, then they go out in the same order.
    case "fill": return smooth((c < .5 ? c * 2 - at : 1 - (c * 2 - 1) + at) * count);
    // A bright head with a fading tail that leaves the row before it starts again.
    case "meteor": { const behind = c * (1 + width) - at; return behind < 0 ? smooth(1 + behind * count) : behind < width ? (1 - behind / width) ** 2 : 0; }
    // Two heads crawl in opposite directions and wrap around.
    case "snakes": return Math.max(...[frac(c - at), frac(at + c)].map(behind => behind < width ? 1 - smooth(behind / width) * .85 : 0));
    // Every fixture gets its own drops at its own time.
    case "rain": { const own = position + hash(unit + 1), drop = Math.floor(own), age = own - drop; return hash(drop * 13.7 + unit * 5.3) < width ? Math.min(1, age * 8) * (1 - age) ** 2 : 0; }
    case "fire": return .25 + .75 * flicker(position * 4, unit);
    default: return 0;
  }
}
const isPattern = type => /-(fill|meteor|snakes|rain|fire)$/.test(type);

/** Angles of an absolute path: ±1 is ±270° pan and ±135° tilt around the middle. */
export const absolutePan = Math.PI * 1.5, absoluteTilt = Math.PI * .75;
/**
 * Applies a PGB effect to one segment (fixture or pixel) in place.
 * time in seconds, bpm for beat sync, speed = cue/frame speed modifier.
 * An absolute effect replaces the value (gain = brightness of the cue); overlay: it lies on top of another effect
 * of the same preset, then values add up and colours blend like light.
 */
export function applyPgbEffect(effect, segment, {time, bpm = 120, speed = 1, unit = 0, units = 1, tiltZero = Math.PI / 2, gain = 1, overlay = false}) {
  const rate = (effect.beatSync ? (effect.speed ?? 1) * bpm / 60 : (effect.speed ?? 1)) * speed;
  const position = time * rate - fanPhase(effect, unit, units);
  const c = frac(position);
  const size = clamp(effect.size ?? 1);
  const feature = effectFeature(effect);
  // Patterns know the row themselves: the fan setting only turns the direction round.
  const row = isPattern(effect.type) ? orderInRow(effect, unit, units) : null;
  const pattern = row && patternLevel(effect, {c: frac(time * rate), position: time * rate, unit, ...row});
  if (feature === "Intensity") {
    const base = clamp(effect.base ?? 0);
    let level=pattern ?? dimmerWave(effect,c,Math.floor(position*4),unit);
    if (effect.type === "dimmer-scan" && units>1) {
      const step=frac(time*rate);
      const head=effect.direction<0 ? Math.abs(2*step-1) : 1-Math.abs(2*step-1);
      const phase=Math.abs(fanPhase(effect,unit,units));
      const ordered=frac(phase)*units/(units-1);
      level=smooth(1-Math.abs(head-clamp(ordered))/clamp(effect.width ?? .35,.02,1));
    }
    const wave = base + (1 - base) * level;
    if (effect.absolute) segment.intensity = clamp((overlay ? segment.intensity ?? 0 : 0) + wave * size * gain);
    else segment.intensity = (segment.intensity ?? 1) * (1 - size + size * wave);
  } else if (feature === "Zoom") {
    const level = effect.type === "zoom-curve" ? curveValue(effect.curve, c) : hill(c);
    segment.zoom = effect.absolute ? clamp((overlay ? segment.zoom ?? 0 : 0) + level * size) : clamp((segment.zoom ?? .5) + (level - .5) * size);
  } else if (effect.type === "white-wave" || effect.type === "white-curve") {
    segment.white = clamp((segment.white ?? 0) + (1 - (segment.white ?? 0)) * (effect.type === "white-curve" ? curveValue(effect.curve, c) : hill(c)) * size);
  } else if (effect.type === "color-steps") {
    const {from, to, weight} = stepAt(effect.samples.length, c, effect.smooth), a = hex(effect.samples[from]), b = hex(effect.samples[to]);
    const color = a.map((value, index) => lerp(value, b[index], weight)), current = segment.color ?? [1, 1, 1];
    segment.color = overlay && effect.absolute ? color.map((value, index) => 1 - (1 - current[index]) * (1 - value * size)) : color.map((value, index) => lerp(current[index], value, size));
    if (effect.absolute || effect.whites) segment.white = lerp(segment.white ?? 0, lerp(effect.whites?.[from] ?? 0, effect.whites?.[to] ?? 0, weight), size);
  } else if (feature === "Color") {
    const colors=effectColors(effect).map(hex);
    const [first, second] = colors;
    let color;
    if (effect.type === "color-rainbow") color = hsvColor(c);
    else if (effect.type === "color-chase") color = c < clamp(effect.width ?? .5, .02, 1) ? second : first;
    else if (effect.type === "color-gradient") {
      const step=c*colors.length;
      const i=Math.floor(step);
      color=colors[i].map((value,index)=>lerp(value,colors[(i+1)%colors.length][index],smooth(step-i)));
    } else {
      const t=pattern ?? (effect.type==="color-soft-chase" ? smooth(1-Math.abs(2*c-1)/clamp(effect.width ?? .35,.02,1)) : hill(c));
      color = first.map((value,index)=>lerp(value,second[index],t));
    }
    const current = segment.color ?? [1, 1, 1];
    segment.color = color.map((value, index) => lerp(current[index], value, size));
  } else if (feature === "PanTilt") {
    const [ownX, ownY] = movement(effect, c);
    // Mirrored: the second half of the row moves the other way round.
    const far = units > 1 && unit >= units / 2;
    const x = effect.mirrorPan && far ? -ownX : ownX, y = effect.mirrorTilt && far ? -ownY : ownY;
    if (effect.absolute) { segment.pan = x * absolutePan; segment.tilt = Math.PI / 2 + y * absoluteTilt; return segment; }
    segment.pan = (segment.pan ?? 0) + x * size * Math.PI / 2;
    segment.tilt = (segment.tilt ?? tiltZero) + y * size * Math.PI / 4;
  }
  return segment;
}

/**
 * Static fan for the Design view: spreads `from`..`to` over the ordered selection.
 * mode "linear" runs edge to edge, "mirror" from the centre outwards.
 */
export function fanValues(count, from, to, mode = "linear") {
  return Array.from({length: count}, (_, index) => {
    if (count <= 1) return from;
    const t = mode === "mirror" ? Math.abs(index - (count - 1) / 2) / ((count - 1) / 2) : index / (count - 1);
    return Array.isArray(from) ? from.map((value, axis) => lerp(value, to[axis], t)) : lerp(from, to, t);
  });
}
