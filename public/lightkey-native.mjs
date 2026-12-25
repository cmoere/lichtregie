/* Lightkey's own effects: their parameters are a small archive inside the project file. This turns them into
   PGB effects with the same colours, times, curves and paths. What is not understood stays as it is (null). */

import {parseBinaryPlist, unarchive} from "./lightkey-archive.mjs";
import {newEffect} from "./lightkey-effects.mjs";
import {normalizeCurve, stepsCurve} from "./effect-curves.mjs";

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Uint8Array);
const number = (value, fallback = null) => { const result = Number(value); return value !== null && value !== undefined && Number.isFinite(result) ? result : fallback; };
const fromBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
const hexOf = values => "#" + values.map(value => Math.round(clamp(value) * 255).toString(16).padStart(2, "0")).join("");

/** Readable parameters of an effect; null if the archive cannot be read. */
export function nativeParameters(effect) {
  if (typeof effect?.parameters !== "string" || !effect.parameters) return null;
  try { const {top} = unarchive(parseBinaryPlist(fromBase64(effect.parameters))); return isObject(top.root) ? top.root : null; } catch { return null; }
}
function curveOf(wrapped) {
  try {
    const data = parseBinaryPlist(wrapped.curveData), points = data.controlPoints.map(point => [number(point.x), number(point.y)]);
    if (points.some(point => point.includes(null))) return null;
    return normalizeCurve({points, bends: data.segmentTypes.map(type => type === "curved" || (isObject(type) && "curved" in type))});
  } catch { return null; }
}
function colorOf(value) {
  const parts = value?.color?.Cmps;
  if (parts instanceof Uint8Array && parts.length === 3) return {color: hexOf([...parts].map(part => part / 255)), white: clamp(number(value.coolWhite, 0))};
  return null;
}

/** Fixtures in the order of the effect. Without an own order: from left to right on the stage. */
function ordered(effect, places) {
  const refs = effect.order?.orderedPixelRefs, pairs = Array.isArray(refs) ? refs.reduce((list, item, index) => index % 2 ? list : [...list, [item, refs[index + 1]]], []) : isObject(refs) ? Object.entries(refs) : [];
  const rank = new Map();
  for (const [index, group] of pairs) for (const item of Array.isArray(group) ? group : []) {
    const uuid = String(item?.fixtureID ?? "").toUpperCase();
    if (effect.fixtures.includes(uuid) && !rank.has(uuid)) rank.set(uuid, Number(index));
  }
  if (rank.size && [...rank.values()].every(Number.isInteger)) {
    // Fixtures the order does not know (added later) follow at the end.
    let next = Math.max(...rank.values());
    for (const uuid of effect.fixtures) if (!rank.has(uuid)) rank.set(uuid, ++next);
    const fixtures = [...effect.fixtures].sort((a, b) => rank.get(a) - rank.get(b)), ranks = fixtures.map(uuid => rank.get(uuid));
    return {fixtures, ...(ranks.some((value, index) => value !== index) ? {ranks} : {})};
  }
  const place = uuid => places?.[uuid] ?? {x: 0, y: 0};
  return {fixtures: [...effect.fixtures].sort((a, b) => place(a).x - place(b).x || place(a).y - place(b).y)};
}

/** Lightkey effect → PGB effect, or null. paths: movement paths of the project, places: positions on the stage. */
export function readNativeEffect(effect, {paths = [], places = {}} = {}) {
  if (!effect || effect.engine || !effect.fixtures?.length) return null;
  const params = nativeParameters(effect);
  if (!params) return null;
  const beat = params.beatControlled === true, duration = number(params.duration);
  // beatMultiplier counts 24 to a beat, like the steps of a sequence.
  const speed = beat ? 24 / Math.max(1, number(params.beatMultiplier, 24)) : duration > 0 ? 1 / duration : null;
  if (!speed) return null;
  const base = {beatSync: beat, speed: clamp(speed, .01, 20), size: 1, absolute: true, pixels: number(effect.granularity, 0) === 1, native: effect, ...ordered(effect, places)};
  const make = (type, extra) => { const {fixtures, ...rest} = {...base, ...extra}; return newEffect(type, fixtures, rest); };
  if (effect.effectClass === 1000 && (params.pattern === undefined || Number(params.pattern) === 1000) && Array.isArray(params.values) && params.values.length) {
    const count = params.values.length, smooth = clamp(number(params.chaseSmoothness, 0)), offset = number(params.chaseShift, 1) / count;
    if (effect.feature === "Color") {
      const samples = params.values.map(colorOf);
      if (samples.some(sample => !sample) || count > 32) return null;
      return make("color-steps", {samples: samples.map(sample => sample.color), whites: samples.map(sample => sample.white), smooth, offset});
    }
    const values = params.values.map(value => number(value));
    if (!["Intensity", "Zoom"].includes(effect.feature) || values.includes(null) || count > 30) return null;
    return make(effect.feature === "Zoom" ? "zoom-curve" : "dimmer-curve", {curve: stepsCurve(values.map(value => clamp(value)), smooth), offset});
  }
  if (effect.effectClass === 2000 && effect.feature === "PanTilt") {
    const path = paths.find(item => item?.identifier === params.movementPathIdentifier), offset = number(params.phasing, 0), relative = params.relative === true;
    const places_ = (path?.keyPositions ?? []).map(point => [number(point.panAngle), number(point.tiltAngle)]);
    if (!places_.length || places_.length > 64 || places_.some(point => point.includes(null))) return null;
    const scale = relative ? [Math.PI / 2, Math.PI / 4] : [Math.PI * 1.5, Math.PI * .75];
    // A relative path is added to the position of other cues. If it is larger than that effect allows, nothing is cut off silently.
    const points = places_.map(([pan, tilt]) => [pan / scale[0], (tilt - Math.PI / 2) / scale[1]]);
    if (points.some(point => point.some(value => Math.abs(value) > 1.0001))) return null;
    return make("position-path", {points, offset, absolute: !relative, pathKind: ["line", "smooth", "points"][number(path.interpolationMethod, 1)] ?? "smooth"});
  }
  if (effect.effectClass === 3000 && ["Intensity", "Zoom"].includes(effect.feature)) {
    const curve = params.wrappedCurve0 && curveOf(params.wrappedCurve0);
    if (!curve) return null;
    return make(effect.feature === "Zoom" ? "zoom-curve" : "dimmer-curve", {curve, offset: number(params.shift0, 0)});
  }
  return null;
}

/** Replaces the readable Lightkey effects of a program in place. Returns {read, open}. */
export function readNativeEffects(program) {
  const options = {paths: program.raw?.movementPaths ?? [], places: program.stage?.items ?? {}};
  let read = 0, open = 0;
  for (const preset of Object.values(program.presets ?? {})) (preset.effects ?? []).forEach((effect, index) => {
    if (effect?.engine) return;
    const made = readNativeEffect(effect, options);
    if (made) { preset.effects[index] = made; read++; } else open++;
  });
  return {read, open};
}
