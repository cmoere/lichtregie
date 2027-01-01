/* Lightkey-style playback for imported (or newly built) Lightkey programming.
   Precedence like Lightkey: Design overrides > active presets > cues. Among cues the Live page
   priority, then the cue or frame priority, then the latest activation wins (LTP). Fades blend
   from what is on stage. Output: per-fixture DMX values for Lichtregie's safe output pipeline. */

import {applyCurve, applyPgbEffect, effectFeature} from "./lightkey-effects.mjs";
import {cellMaps} from "./lightkey-fixtures.mjs";
import {darkMoveTarget, darkMoveTiming} from "./dark-move.mjs";

const TAU = Math.PI * 2;

export const frameControls = Object.freeze([
  ["speed", "Tempo", 0, 4, .05, 1], ["fadeTime", "Fade", 0, 2, .05, 1], ["intensity", "Dimmer", 0, 1, .01, 1],
  ["hue", "Farbton", -.5, .5, .01, 0], ["warmth", "Farbwärme", -1, 1, .02, 0], ["pan", "Pan", -1, 1, .01, 0], ["tilt", "Tilt", -1, 1, .01, 0]
]);
export function controlRange(item,[key,,low,high]) {
  const limits=item?.controlBounds?.[key];
  if (!Array.isArray(limits) || limits.length!==2 || !limits.every(Number.isFinite) || limits[0]<low || limits[1]>high || limits[0]>=limits[1]) return [low,high];
  return limits;
}
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const discreteFeatures = new Set(["Shutter"]);
const DEFAULT_TILT_ZERO = Math.PI / 2;

export const featureKeys = {Intensity: ["intensity"], Color: ["color", "white"], PanTilt: ["pan", "tilt"], Shutter: ["shutter", "strobe"], Zoom: ["zoom"]};
/** Keys that exist per pixel (cell); everything else belongs to the whole fixture. */
const cellKeys = new Set(["intensity", "color", "white"]);
const extraColors = ["amber", "uv", "lime", "cyan", "warm-white", "cold-white", "indigo"];
// A lamp with nothing but warm/cold white or UV has no colour to mix: its dimmer is these channels.
const plainLamp = color => !color.red && !color.green && !color.blue && !color.white;

function rectsAttached(a, b) {
  const touchX = Math.abs(a.x + a.width - b.x) <= 1.5 || Math.abs(b.x + b.width - a.x) <= 1.5;
  const touchY = Math.abs(a.y + a.height - b.y) <= 1.5 || Math.abs(b.y + b.height - a.y) <= 1.5;
  const overlapY = a.y < b.y + b.height && b.y < a.y + a.height;
  const overlapX = a.x < b.x + b.width && b.x < a.x + a.width;
  return (touchX && overlapY) || (touchY && overlapX);
}

/** Groups of attached buttons per page: only one cue of a group is active at a time. */
export function attachedGroups(page) {
  const buttons = page.items.filter(item => item.kind === "button");
  const group = new Map(buttons.map(button => [button.id, button.id]));
  const find = key => group.get(key) === key ? key : find(group.get(key));
  for (let a = 0; a < buttons.length; a++) for (let b = a + 1; b < buttons.length; b++) {
    if (rectsAttached(buttons[a].rect, buttons[b].rect)) group.set(find(buttons[a].id), find(buttons[b].id));
  }
  const result = new Map();
  for (const button of buttons) {
    const root = find(button.id);
    if (!result.has(root)) result.set(root, []);
    result.get(root).push(button.id);
  }
  return [...result.values()].filter(ids => ids.length > 1);
}

function mixValue(feature, key, from, to, weight) {
  if (to === undefined) return from;
  if (from === undefined || weight >= 1) return to;
  if (weight <= 0) return from;
  if (discreteFeatures.has(feature) || key.startsWith("custom--")) return weight >= .5 ? to : from;
  if (Array.isArray(to)) return to.map((value, index) => lerp(Array.isArray(from) ? from[index] ?? value : value, value, weight));
  return typeof to === "number" && typeof from === "number" ? lerp(from, to, weight) : (weight >= .5 ? to : from);
}

function hsvColor(hue) {
  const h = ((hue % 1) + 1) % 1 * 6;
  const x = 1 - Math.abs(h % 2 - 1);
  return [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][Math.floor(h)];
}

/** Turns a colour round the colour wheel; brightness and saturation stay. */
export function turnHue(color, turn) {
  const top = Math.max(...color), low = Math.min(...color), span = top - low;
  if (span <= 0) return color;
  const [r, g, b] = color;
  const hue = (top === r ? ((g - b) / span + 6) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4) / 6;
  return hsvColor(hue + turn).map(value => low + value * span);
}

/** Approximation of a Lightkey effect that lightkey-native.mjs could not read. Colours stay as they are: a wrong colour is worse than none. */
function applyEffect(effect, values, time, index, count, rate) {
  const phase = count > 1 ? index / count : 0;
  const cycle = time * rate / 2 - phase;
  if (effect.feature === "Intensity" && values.intensity !== undefined) {
    const wave = effect.effectClass === 3000 ? (1 + Math.sin(cycle * TAU)) / 2 : Math.max(0, Math.sin(cycle * TAU));
    values.intensity *= .15 + .85 * wave;
  } else if (effect.feature === "PanTilt") {
    values.pan = (values.pan ?? 0) + Math.cos(cycle * TAU) * .35;
    values.tilt = (values.tilt ?? DEFAULT_TILT_ZERO) + Math.sin(cycle * TAU) * .2;
  }
}

export function createLightkeyEngine(program, {now = () => performance.now() / 1000} = {}) {
  let locked = false;
  let lightkey = program;
  let master = 1;
  let frozen = null;
  let blind = null;
  let bpm = program.settings?.bpm ?? 120;
  let beatOrigin = 0;
  let taps = [];
  let order = 0;
  const cues = new Map();          // cueId → activation
  const presets = new Map();       // presetId → activation (Preset Palette)
  const sequences = new Map();     // sequenceId → activation (Preset Palette)
  const darkMoves = new Map();
  const overrides = new Map();     // fixtureUuid → {feature → values}
  const faders = new Map();        // buttonId → 0..1
  const frameModifiers = new Map();// frameId → {speed, fadeTime, intensity}
  const cuelists = new Map();      // cuelistId → {index, running, paused, changedAt}
  const listeners = new Set();

  const pageOf = new Map();
  const buttonOf = new Map();
  const frameOfButton = new Map();
  let groups = [];
  function index() {
    pageOf.clear(); buttonOf.clear(); frameOfButton.clear();
    groups = [];
    for (const page of lightkey.pages ?? []) {
      for (const item of page.items) {
        if (item.kind === "button" || item.kind === "fader" || item.kind === "cuelist") { pageOf.set(item.id, page); buttonOf.set(item.id, item); }
        if (item.kind === "frame") for (const member of item.members) frameOfButton.set(member, item);
      }
      groups.push(...attachedGroups(page));
    }
  }
  index();

  const changed = () => { for (const listener of listeners) listener(); };
  const time = () => frozen ? frozen.time : now();

  /** Live changes of a frame on top of its cues: hue, warmth, pan and tilt. */
  function shiftSegment(segment, {hue = 0, warmth = 0, pan = 0, tilt = 0}) {
    if (segment.color && hue) segment.color = turnHue(segment.color, hue);
    if (segment.color && warmth) segment.color = segment.color.map((value, axis) => value * (1 - Math.abs(warmth) * (warmth > 0 ? [0, .35, .8] : [.7, .25, 0])[axis]));
    if (segment.pan !== undefined) segment.pan += pan;
    if (segment.tilt !== undefined) segment.tilt += tilt;
  }
  function faderValue(id) {
    const limit=buttonOf.get(id)?.faderMax;
    return Math.min(Number.isFinite(limit) && limit>0 && limit<=1 ? limit : 1,faders.get(id) ?? 0);
  }
  function frameModifier(frame) {
    const values={speed: 1, fadeTime: 1, intensity: 1, ...frame?.modifiers, ...frameModifiers.get(frame?.id)};
    if (frame?.controlBounds) for (const entry of frameControls) {
      const [key,,,,,neutral]=entry;
      if (!frame.controlBounds[key] || Array.isArray(frame.controls) && !frame.controls.includes(key)) continue;
      const [min,max]=controlRange(frame,entry);
      values[key]=Math.max(min,Math.min(max,values[key] ?? neutral));
    }
    return values;
  }
  /** Live controls of a frame and of the button inside it work together: factors multiply, shifts add up. */
  function sourceModifier(source) {
    const frame = frameModifier(source ? frameOfButton.get(source) : null), own = source && buttonOf.has(source) ? frameModifier(buttonOf.get(source)) : null;
    if (!own) return frame;
    const result = {...frame};
    for (const [key, value] of Object.entries(own)) result[key] = ["speed", "fadeTime", "intensity"].includes(key) ? (frame[key] ?? 1) * value : (frame[key] ?? 0) + value;
    return result;
  }
  /** Seconds the effects and sequences of a cue have run. Counts on with the present speed, so changing the speed never makes them jump. */
  function runTime(activation, at, speed) {
    activation.run ??= 0;
    activation.runAt ??= activation.started ?? at;
    if (at > activation.runAt) { activation.run += (at - activation.runAt) * speed; activation.runAt = at; }
    return activation.run;
  }
  const cuePresets = cueId => new Set((lightkey.cues[cueId]?.items ?? []).filter(item => item.kind === "preset" && lightkey.presets[item.id]?.effects?.length).map(item => item.id));

  function cueFadeFor(cue, direction, source) {
    const page = source ? pageOf.get(source) : null;
    const scale = sourceModifier(source).fadeTime;
    const base = direction === "in" ? cue?.fadeIn : cue?.fadeOut;
    return Math.max(0, (base ?? page?.fade ?? .3) * scale);
  }

  /** Capture the transition when GO is pressed. Editing the cue affects its next transition. */
  function cueTransition(cue, direction, source, fade, ignoreTiming = false) {
    const incoming = direction === "in";
    const duration = fade ?? cueFadeFor(cue, direction, source);
    const curve = (incoming ? cue.curve : cue.curveOut ?? cue.curve) ?? "linear";
    const properties = Object.create(null), fixtures = Object.create(null);
    const suffix = incoming ? "In" : "Out";
    const scale = sourceModifier(source).fadeTime;
    const seconds = value => Number.isFinite(value) && value >= 0 ? Math.min(value, 600) * scale : undefined;
    let span = duration;
    function plan(timing, shape, inherited) {
      const ownDuration = ignoreTiming ? undefined : seconds(timing?.["fade" + suffix]);
      const ownDelay = ignoreTiming ? undefined : seconds(timing?.["delay" + suffix]);
      if (ownDuration === undefined && ownDelay === undefined && typeof shape !== "string") return null;
      const result = {
        curve: typeof shape === "string" ? shape : inherited?.curve ?? curve,
        duration: ownDuration ?? inherited?.duration ?? duration,
        delay: ownDelay ?? inherited?.delay ?? 0
      };
      span = Math.max(span, result.delay + result.duration);
      return result;
    }
    for (const feature of Object.keys(featureKeys)) {
      const rule = plan(cue.propertyTiming?.[feature], cue.propertyCurves?.[feature]);
      if (rule) properties[feature] = rule;
    }
    const ids = new Set([...Object.keys(cue.fixtureTiming ?? {}), ...Object.keys(cue.fixtureCurves ?? {})]);
    for (const id of ids) {
      if (!Object.hasOwn(lightkey.fixtures, id)) continue;
      const rules = Object.create(null);
      for (const feature of Object.keys(featureKeys)) {
        const rule = plan(cue.fixtureTiming?.[id]?.[feature], cue.fixtureCurves?.[id]?.[feature], properties[feature]);
        if (rule) rules[feature] = rule;
      }
      if (Object.keys(rules).length) fixtures[id] = rules;
    }
    return {duration, curve, span, properties, fixtures};
  }

  function level(activation, at) {
    if (!activation) return 0;
    if (activation.manual !== undefined) return activation.manual;
    const elapsed = at - activation.changed - (activation.delay ?? 0);
    if (elapsed < 0) return activation.from;
    const progress = activation.duration > 0 ? clamp(elapsed / activation.duration) : 1;
    return lerp(activation.from, activation.target, applyCurve(activation.curve, progress));
  }

  function featureLevels(activation, at, rules, startingLevels) {
    if (!rules) return null;
    const values = {};
    for (const [feature, timing] of Object.entries(rules)) {
      const from = startingLevels?.[feature] ?? activation.from;
      values[feature] = level({...activation, ...timing, from}, at);
    }
    return values;
  }

  function fixtureLevels(activation, at) {
    if (!activation?.fixtures) return null;
    const values = Object.create(null);
    for (const [id, rules] of Object.entries(activation.fixtures)) {
      const startingLevels = {...activation.featureFrom, ...activation.fixtureFrom?.[id]};
      values[id] = featureLevels(activation, at, rules, startingLevels);
    }
    return values;
  }

  const axes = ["pan", "tilt"];
  const positionOf = (id, value) => ({pan: value?.pan ?? 0, tilt: value?.tilt ?? lightkey.fixtures[id]?.tiltZero ?? DEFAULT_TILT_ZERO});
  const samePosition = (a, b) => axes.every(axis => Math.abs(a[axis] - b[axis]) < 0.0001);
  let darkMoveProblem = null;

  function prepareDarkMoves(cue, cueId, source, at) {
    const configurations = Object.entries(cue.darkMove ?? {});
    const plans = [];
    for (const [id, config] of configurations) {
      const fixture = lightkey.fixtures[id];
      if (lightkey.storage?.includes(id) || !fixture) continue;
      const {position, problem} = darkMoveTarget(lightkey, cue, id);
      if (problem) {
        darkMoveProblem = {id, reason: problem};
        return null;
      }
      plans.push({id, position, timing: darkMoveTiming(config)});
    }
    if (!plans.length) return plans;
    // Read the present command before attached buttons or complete scenes are released.
    const picture = evaluate(at, {advance: false}).values;
    const shift = sourceModifier(source);
    return plans.flatMap(({id, position, timing}) => {
      const from = positionOf(id, picture[id]);
      const target = {...from};
      for (const axis of axes) if (position[axis] !== undefined) target[axis] = position[axis] + (shift[axis] || 0);
      if (samePosition(from, target) && !darkMoves.has(id)) return [];
      return [[id, {cue: cueId, from, target, phase: "close", since: null, timing}]];
    });
  }

  function cancelDarkMove(cueId) {
    for (const move of darkMoves.values()) if (move.cue === cueId && move.phase !== "cancelled") {
      move.from = move.phase === "close" ? move.from : move.target;
      move.phase = "cancelled";
    }
  }

  function applyDarkMoves(values, at, advance) {
    const moves = {};
    for (const [id, original] of darkMoves) {
      const value = values[id];
      if (!value) {
        if (advance) darkMoves.delete(id);
        continue;
      }
      const move = advance ? original : {...original};
      const {timing} = move;
      const underlying = positionOf(id, value);
      const matched = samePosition(underlying, move.target);
      move.since ??= at;
      function phase(next) { move.phase = next; move.since = at; }
      // Start each wait when its command first appears in a rendered frame.
      if (advance) {
        if (move.phase === "close" && at - move.since >= timing.before) phase("travel");
        else if (move.phase === "travel" && at - move.since >= timing.travel) phase(matched ? "fade" : "waiting");
        else if (move.phase === "waiting" && matched) phase("fade");
        else if (move.phase === "fade" && !matched) phase("waiting");
      }
      const gain = move.phase === "fade" ? (timing.fade > 0 ? clamp((at - move.since) / timing.fade) : 1) : 0;
      if (gain === 1) {
        if (advance) darkMoves.delete(id);
        continue;
      }
      Object.assign(value, move.phase === "close" || move.phase === "cancelled" ? move.from : move.target);
      value.intensity = (value.intensity ?? 0) * gain;
      if (value.cells) value.cells = value.cells.map(cell => ({...cell, intensity: (cell?.intensity ?? 0) * gain}));
      const instantShutter = !lightkey.fixtures[id]?.map?.intensity && !lightkey.fixtures[id]?.map?.dimmers?.length;
      const closed = gain === 0 || instantShutter;
      if (closed) { value.shutter = 0; value.strobe = 0; }
      moves[id] = {phase: move.phase, gain, closed, cue: move.cue, from: move.from, target: move.target, timing};
    }
    return moves;
  }

  function setCue(cueId, on, {source = null, fade, force = false, synchronized = false, release = null} = {}) {
    const cue = lightkey.cues[cueId];
    if (!cue || (locked && cue.requiresUnlock && !force)) return false;
    const at = time();
    const current = cues.get(cueId);
    const from = level(current, at);
    const featureFrom = featureLevels(current, at, current?.properties, current?.featureFrom);
    const fixtureFrom = fixtureLevels(current, at);
    const origin = on ? source ?? current?.source ?? null : current?.source;
    const timing = cueTransition(cue, on ? "in" : "out", origin, fade, fade !== undefined && !synchronized);
    darkMoveProblem = null;
    const plans = on && fade === undefined ? prepareDarkMoves(cue, cueId, origin, at) : [];
    if (!plans) return false;
    for (const previous of Array.isArray(release) ? release : release ? [release] : []) {
      if (previous !== cueId) setCue(previous, false);
    }
    if (!on) cancelDarkMove(cueId);
    // A previous direction can have an override even when the new direction inherits the base time.
    // Keep its starting level so changing direction does not jump.
    for (const feature of Object.keys(featureFrom ?? {})) {
      timing.properties[feature] ??= {duration: timing.duration, curve: timing.curve, delay: 0};
    }
    for (const [id, features] of Object.entries(fixtureFrom ?? {})) {
      if (!Object.hasOwn(lightkey.fixtures, id)) continue;
      timing.fixtures[id] ??= {};
      for (const feature of Object.keys(features)) {
        timing.fixtures[id][feature] ??= timing.properties[feature] ?? {duration: timing.duration, curve: timing.curve, delay: 0};
      }
    }
    if (on) {
      // Attached buttons that show the same preset go on with its effect instead of starting it again.
      let shared = current?.target > 0 ? {run: current.run, runAt: current.runAt} : null;
      const mine = cuePresets(cueId);
      for (const group of groups) {
        if (!source || !group.includes(source)) continue;
        for (const other of group) {
          const button = buttonOf.get(other);
          if (other !== source && button?.cue && cues.get(button.cue)?.target > 0) {
            const before = cues.get(button.cue);
            if (!shared && mine.size && [...cuePresets(button.cue)].some(id => mine.has(id))) shared = {run: before.run, runAt: before.runAt};
            setCue(button.cue, false, {source: other});
          }
        }
      }
      // A complete scene uses the incoming cue's base fade for the outgoing scene.
      if (cue.whole) for (const [other, state] of cues) {
        if (other !== cueId && state.target > 0 && lightkey.cues[other]?.whole) {
          setCue(other, false, {fade: timing.duration, synchronized: fade === undefined || synchronized});
        }
      }
      cues.set(cueId, {from, featureFrom, fixtureFrom, target: 1, changed: at, ...timing, order: ++order, source: origin,
        started: current?.target > 0 ? current.started : at, ...shared});
      for (const [id, move] of plans) darkMoves.set(id, move);
      if (plans.length) cues.get(cueId).darkSpan = Math.max(...plans.map(([, {timing}]) => timing.before + timing.travel + timing.fade));
    } else if (current) {
      cues.set(cueId, {...current, manual: undefined, from, featureFrom, fixtureFrom, target: 0, changed: at, ...timing});
    }
    changed();
    return true;
  }

  function cueActive(cueId) { return (cues.get(cueId)?.target ?? 0) > 0; }

  function paletteParent(id, nodes = lightkey.palette ?? [], parent = null) {
    for (const node of nodes) {
      if (node.id === id) return parent;
      if (node.kind === "group") {
        const found = paletteParent(id, node.children, node);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  }

  function setPreset(presetId, on) {
    if (!lightkey.presets[presetId]) return false;
    if (on) {
      const parent = paletteParent(presetId);
      if (parent?.exclusive) for (const sibling of parent.children) if (sibling.id !== presetId) { presets.delete(sibling.id); sequences.delete(sibling.id); }
      presets.set(presetId, {order: ++order, started: time()});
    } else presets.delete(presetId);
    changed();
    return true;
  }

  function setSequence(sequenceId, on) {
    if (!lightkey.sequences[sequenceId]) return false;
    if (on) {
      const parent = paletteParent(sequenceId);
      if (parent?.exclusive) for (const sibling of parent.children) if (sibling.id !== sequenceId) { presets.delete(sibling.id); sequences.delete(sibling.id); }
      sequences.set(sequenceId, {order: ++order, started: time()});
    } else sequences.delete(sequenceId);
    changed();
    return true;
  }

  function beatSeconds() { return 60 / clamp(bpm, 20, 300); }

  /** Current step of a sequence: {from, to, weight, finished}. */
  function sequenceState(sequence, started, at, speed) {
    const steps = sequence.steps;
    if (!steps.length) return null;
    const rate = Math.max(0, (sequence.speed || 1) * speed);
    const fadeOf = step => step.fade >= 0 ? step.fade : sequence.crossfade;
    const stepTime = step => sequence.beatControlled
      ? Math.max(.02, (Number.isFinite(step.beats) && step.beats>=.25 && step.beats<=64 ? step.beats : (sequence.beatMultiplier || 24) / 24) * beatSeconds())
      : Math.max(.02, (step.duration > 0 ? step.duration : sequence.hold) + fadeOf(step));
    const path = steps.map((_, i) => i);
    if (sequence.reversed) path.reverse();
    if (sequence.autoreverse && steps.length > 2) path.push(...path.slice(1, -1).reverse());
    const cycle = path.reduce((sum, i) => sum + stepTime(steps[i]), 0);
    let elapsed = Math.max(0, at - started) * rate;
    const pass = Math.floor(elapsed / cycle);
    if (sequence.repeat > 0 && pass >= sequence.repeat) {
      return sequence.freeze ? {from: path.at(-1), to: path.at(-1), weight: 1, finished: true} : {finished: true, ended: true};
    }
    elapsed -= pass * cycle;
    let position = 0;
    while (position < path.length - 1 && elapsed >= stepTime(steps[path[position]])) elapsed -= stepTime(steps[path[position++]]);
    const pick = offset => {
      if (!sequence.random) return path[(position + offset) % path.length];
      const seed = Math.sin((pass * 97 + position + offset) * 12.9898) * 43758.5453;
      return Math.floor((seed - Math.floor(seed)) * steps.length);
    };
    const step = steps[path[position]];
    const fade = sequence.beatControlled ? Math.min(fadeOf(step), stepTime(step)) : fadeOf(step);
    const hold = stepTime(step) - fade;
    const weight = fade > 0 && elapsed > hold ? applyCurve(typeof step.curve==="string" ? step.curve : sequence.curve, (elapsed - hold) / fade) : 0;
    return {from: pick(0), to: pick(1), weight, finished: false};
  }

  /** Step a sequence is at, wherever it runs (palette or cue); -1 when it stands still. */
  function sequenceStep(sequenceId) {
    const sequence = lightkey.sequences[sequenceId], at = time();
    if (!sequence?.steps.length) return -1;
    let started = sequences.get(sequenceId)?.started;
    if (started === undefined) for (const [cueId, activation] of cues) if (activation.target > 0 && lightkey.cues[cueId]?.items.some(item => item.id === sequenceId)) started = at - (activation.run ?? 0);
    const state = started === undefined ? null : sequenceState(sequence, started, at, 1);
    return !state || state.ended ? -1 : state.weight >= .5 ? state.to : state.from;
  }

  /** Place of an effect in its round (0..1) for the first fixture, while its preset is on; null when it stands still. */
  function effectPhase(presetId, effect) {
    const activation = presets.get(presetId);
    if (!activation) return null;
    const at = frozen ? frozen.time : now(), rounds = effectTime(effect, at - activation.started, at) * (effect.beatSync ? bpm / 60 : 1) * (effect.speed ?? 1);
    return rounds - Math.floor(rounds);
  }
  /** Seconds an effect has run: with the beat it follows the tapped beat, otherwise it starts together with its cue. */
  function effectTime(effect, run, at) { return effect.beatSync ? Math.max(0, at - beatOrigin) : run; }

  function presetValues(presetId) {
    return lightkey.presets[presetId]?.fixtures ?? {};
  }

  /** Contributions of one palette node (preset or sequence) at time `at`. */
  function nodeContributions(node, started, at, speed, push) {
    if (node.kind === "preset") {
      const preset = lightkey.presets[node.id];
      if (preset) push(preset.fixtures, preset.effects, 1);
      return;
    }
    const sequence = lightkey.sequences[node.id];
    const state = sequence && sequenceState(sequence, started, at, speed);
    if (!state || state.ended) return;
    const from = lightkey.presets[sequence.steps[state.from]?.preset];
    const to = lightkey.presets[sequence.steps[state.to]?.preset];
    if (from) push(from.fixtures, from.effects, 1);
    if (to && state.weight > 0) push(to.fixtures, to.effects, state.weight);
  }

  function evaluate(at = time(), {advance = true, advanceDark = advance} = {}) {
    if (frozen) return frozen.result;
    const layers = [];
    const push = (precedence, weight, intensity, speed, run, modifier = null, weights = null, byFixture = null) => (fixtures, effects, stepWeight) => {
      const shift = modifier && (modifier.hue || modifier.warmth || modifier.pan || modifier.tilt) ? modifier : null;
      layers.push({precedence, weights, byFixture, stepWeight, weight: weight * stepWeight, intensity, fixtures, effects, speed, run, shift});
    };
    for (const [cueId, activation] of cues) {
      const value = level(activation, at);
      if (value <= 0 && activation.target === 0 && at - activation.changed >= (activation.span ?? activation.duration)) {
        if (advance) cues.delete(cueId);
        continue;
      }
      const cue = lightkey.cues[cueId];
      if (!cue) continue;
      const button = activation.source ? buttonOf.get(activation.source) : null;
      const frame = activation.source ? frameOfButton.get(activation.source) : null;
      const page = activation.source ? pageOf.get(activation.source) : null;
      const modifier = sourceModifier(activation.source);
      const fader = activation.source && faders.has(activation.source) ? faderValue(activation.source) : 1;
      const priority = frame?.priority || button?.priority || cue.priority || 0;
      const speed = modifier.speed * (cue.modifiers?.speed ?? 1);
      // A list owns its hold time, including pause and resume.
      const owner = cuelists.get(activation.source);
      if (advance && !(owner?.running && button?.cues?.[owner.index] === cueId) && cue.hold > 0 && activation.target > 0 &&
          !(activation.darkSpan && [...darkMoves.values()].some(move => move.cue === cueId && move.phase !== "cancelled")) &&
          at - activation.started >= Math.max(activation.span ?? cueTransition(cue, "in", activation.source).span, activation.darkSpan ?? 0) + cue.hold) {
        setCue(cueId, false);
      }
      const run = runTime(advance ? activation : {...activation}, at, speed);
      const weights = featureLevels(activation, at, activation.properties, activation.featureFrom);
      const byFixture = fixtureLevels(activation, at);
      let ended = cue.items.length > 0;
      for (const item of cue.items) {
        nodeContributions(item, at - run, at, 1, push([1, page?.priority ?? 0, priority, activation.order], value, cue.intensity * modifier.intensity * fader * (cue.modifiers?.intensity ?? 1), speed, run, modifier, weights, byFixture));
        if (item.kind !== "sequence" || !sequenceState(lightkey.sequences[item.id], at - run, at, 1)?.ended) ended = false;
      }
      if (advance && ended && activation.target > 0) setCue(cueId, false);
    }
    for (const [presetId, activation] of presets) nodeContributions({kind: "preset", id: presetId}, activation.started, at, 1, push([2, 0, 0, activation.order], 1, 1, 1, at - activation.started));
    for (const [sequenceId, activation] of sequences) nodeContributions({kind: "sequence", id: sequenceId}, activation.started, at, 1, push([2, 0, 0, activation.order], 1, 1, 1, at - activation.started));
    for (const [fixture, features] of overrides) layers.push({precedence: [3, 0, 0, features.order ?? 0], weight: 1, intensity: 1, speed: 1, fixtures: {[fixture]: features.data}, effects: []});
    // Lightkey "Standardwerte": what every fixture shows where no cue or preset sets a value (e.g. home position, open shutter).
    const base = lightkey.defaults ? lightkey.presets?.[lightkey.defaults] : null;
    if (base?.fixtures) layers.push({precedence: [0, 0, 0, 0], weight: 1, intensity: 1, speed: 1, fixtures: base.fixtures, effects: []});
    layers.sort((a, b) => a.precedence[0] - b.precedence[0] || a.precedence[1] - b.precedence[1] || a.precedence[2] - b.precedence[2] || a.precedence[3] - b.precedence[3]);

    const fixtureIds = Object.keys(lightkey.fixtures ?? {});
    const values = Object.fromEntries(fixtureIds.map(id => [id, {}]));
    const cellsOf = fixtureId => Math.max(1, Math.trunc(lightkey.fixtures?.[fixtureId]?.cells ?? 1));
    for (const layer of layers) {
      const entries = {...layer.fixtures};
      const units = new Map();
      for (const effect of layer.effects ?? []) {
        if (effect.engine !== "pgb") continue;
        let total = 0;
        const offsets = new Map();
        for (const fixtureId of effect.fixtures) {
          if (!values[fixtureId]) continue;
          if (!entries[fixtureId]) entries[fixtureId] = {features: [], segments: [{}]};
          // Fixtures that share a place in the order move together.
          if (effect.ranks) { offsets.set(fixtureId, effect.ranks[effect.fixtures.indexOf(fixtureId)] ?? 0); total = Math.max(total, offsets.get(fixtureId) + 1); continue; }
          offsets.set(fixtureId, total);
          total += effect.pixels && !["PanTilt", "Zoom"].includes(effectFeature(effect)) ? cellsOf(fixtureId) : 1;
        }
        units.set(effect, {offsets, total});
      }
      for (const [fixtureId, entry] of Object.entries(entries)) {
        const target = values[fixtureId];
        if (!target) continue;
        const info = lightkey.fixtures[fixtureId];
        const count = cellsOf(fixtureId);
        const features = new Set(entry.features ?? []);
        const segments = [];
        for (let cell = 0; cell < count; cell++) {
          const segment = {...entry.segments?.[0], ...(cell > 0 ? entry.segments?.[cell] : null)};
          if (segment.intensity !== undefined) segment.intensity *= layer.intensity;
          segments.push(segment);
        }
        const replaced = new Set();
        for (const effect of layer.effects ?? []) {
          if (effect.engine === "pgb") {
            const unit = units.get(effect);
            if (!unit?.offsets.has(fixtureId)) continue;
            const feature = effectFeature(effect), overlay = replaced.has(feature);
            features.add(feature);
            if (effect.absolute) replaced.add(feature);
            const perCell = !effect.ranks && effect.pixels && !["PanTilt", "Zoom"].includes(feature);
            segments.forEach((segment, cell) => {
              // Effects run on top of what lower layers already put on stage.
              for (const key of featureKeys[feature] ?? []) {
                if (segment[key] !== undefined) continue;
                const below = cell > 0 && cellKeys.has(key) ? target.cells?.[cell]?.[key] ?? target[key] : target[key];
                if (key === "intensity") segment.intensity = (below ?? 1) * layer.intensity;
                else if (below !== undefined) segment[key] = Array.isArray(below) ? [...below] : below;
              }
              applyPgbEffect(effect, segment, {time: effectTime(effect, layer.run, at), bpm, speed: effect.beatSync ? layer.speed : 1, unit: unit.offsets.get(fixtureId) + (perCell ? cell : 0),
                units: unit.total, tiltZero: info?.tiltZero ?? DEFAULT_TILT_ZERO, gain: layer.intensity, overlay});
            });
          } else if (!effect.fixtures.length || effect.fixtures.includes(fixtureId)) {
            for (const segment of segments) applyEffect(effect, segment, layer.run ?? at, Math.max(0, effect.fixtures.indexOf(fixtureId)), effect.fixtures.length, bpm / 60);
          }
        }
        if (layer.shift) for (const segment of segments) shiftSegment(segment, layer.shift);
        for (const feature of features) {
          const override=layer.byFixture?.[fixtureId]?.[feature] ?? layer.weights?.[feature];
          const weight=override===undefined ? layer.weight : override*layer.stepWeight;
          if (feature.startsWith("custom--")) {
            target.custom = {...target.custom, [feature]: mixValue(feature, feature, target.custom?.[feature], entry.custom?.[feature], layer.weight)};
            continue;
          }
          for (const key of featureKeys[feature] ?? []) {
            if (count > 1 && cellKeys.has(key)) {
              target.cells ??= Array.from({length: count}, () => ({}));
              segments.forEach((segment, cell) => {
                if (segment[key] === undefined) return;
                const slot = target.cells[cell] ??= {};
                slot[key] = mixValue(feature, key, slot[key] ?? defaults(key), segment[key], weight);
              });
              if (target.cells[0]?.[key] !== undefined) target[key] = target.cells[0][key];
              continue;
            }
            if (segments[0][key] === undefined) continue;
            target[key] = mixValue(feature, key, target[key] ?? defaults(key), segments[0][key], weight);
          }
        }
      }
    }
    const result = {values, at, darkMoves: darkMoves.size ? applyDarkMoves(values, at, advanceDark) : {}};
    return result;
  }

  function defaults(key) {
    return {intensity: 0, color: [1, 1, 1], white: 0, pan: 0, tilt: DEFAULT_TILT_ZERO, shutter: 1, strobe: 0, zoom: 0}[key];
  }

  /** Converts feature values into raw DMX values for each Lichtregie fixture (profile channels). */
  function lights(result, fixtureList, profileMode) {
    const out = [];
    for (const fixture of fixtureList) {
      const entry = Object.entries(lightkey.fixtures ?? {}).find(([, item]) => item.fixture === fixture.id);
      if (!entry) { out.push(null); continue; }
      const [uuid, info] = entry;
      const mode = profileMode(fixture);
      const map = {color: {}, ...info.map};
      const guard = result.darkMoves?.[uuid];
      const state = lightkey.storage?.includes(uuid) ? {} : result.values[uuid] ?? {}; // in storage: stays dark
      const channelById = new Map((mode?.channels ?? []).map(channel => [channel.id, channel]));
      const raw = {};
      const put = (channelId, fraction) => {
        const channel = channelById.get(channelId);
        if (!channel) return;
        const full = channel.fine ? 65535 : 255;
        raw[channelId] = Math.round(clamp(fraction) * full);
      };
      // Options of the fixture: usable range of the dimmer. The master works on the result, so it can still switch off.
      const stored = lightkey.storage?.includes(uuid), low = stored ? 0 : clamp(info.minDimmer ?? 0), high = clamp(info.maxDimmer ?? 1), within = value => clamp(low + (high - low) * clamp(value));
      const guardGain = guard?.gain ?? 1;
      const scaleLevel = value => clamp((guard ? low * guardGain + (high - low) * clamp(value) : within(value)) * (info.ignoresMaster ? 1 : master));
      const intensity = scaleLevel(state.intensity ?? 0);
      if (map.intensity) put(map.intensity, intensity);
      for (const id of map.dimmers ?? []) put(id, intensity);
      const gain = map.intensity ? 1 : intensity;
      const color = state.color ?? [1, 1, 1];
      if (map.color.red) put(map.color.red, color[0] * gain);
      if (map.color.green) put(map.color.green, color[1] * gain);
      if (map.color.blue) put(map.color.blue, color[2] * gain);
      if (map.color.white) put(map.color.white, (state.white ?? 0) * gain);
      for (const name of extraColors) if (map.color[name]) put(map.color[name], plainLamp(map.color) ? gain : 0);
      const cells = cellMaps(fixture, mode);
      let cellOutput = null;
      if (cells.length) {
        const states = cells.map((_, cell) => state.cells?.[cell] ?? state);
        const levels = states.map(cell => scaleLevel(cell.intensity ?? state.intensity ?? 0));
        const peak = Math.max(0, ...levels);
        if (map.intensity) put(map.intensity, peak);
        cellOutput = [];
        cells.forEach((cellMap, cell) => {
          const relative = map.intensity ? (peak > 0 ? levels[cell] / peak : 0) : levels[cell];
          let cellGain = relative;
          if (cellMap.intensity) { put(cellMap.intensity, relative); cellGain = 1; }
          const cellColor = states[cell].color ?? [1, 1, 1];
          if (cellMap.color.red) put(cellMap.color.red, cellColor[0] * cellGain);
          if (cellMap.color.green) put(cellMap.color.green, cellColor[1] * cellGain);
          if (cellMap.color.blue) put(cellMap.color.blue, cellColor[2] * cellGain);
          if (cellMap.color.white) put(cellMap.color.white, (states[cell].white ?? 0) * cellGain);
          for (const name of extraColors) if (cellMap.color[name]) put(cellMap.color[name], plainLamp(cellMap.color) ? cellGain : 0);
          cellOutput.push({intensity: levels[cell], color: cellColor});
        });
      }
      const tiltZero = info.tiltZero ?? DEFAULT_TILT_ZERO;
      if (map.pan) put(map.pan.channel, .5 + ((state.pan ?? 0) * 180 / Math.PI + (info.panOffset ?? 0)) / (map.pan.range || 540) * (info.invertPan ? -1 : 1));
      if (map.tilt) put(map.tilt.channel, .5 + (((state.tilt ?? tiltZero) - tiltZero) * 180 / Math.PI + (info.tiltOffset ?? 0)) / (map.tilt.range || 270) * (info.invertTilt ? -1 : 1));
      if (map.zoom && state.zoom !== undefined) put(map.zoom, state.zoom);
      if (map.shutter) {
        // Lightkey stores "strobe" without a speed for lights that know nothing else: no speed, no flashing.
        const flashing = state.shutter === 2 && state.strobe > 0;
        const range = map.shutter.modes[state.shutter === 2 && !flashing && map.shutter.modes["1"] ? "1" : String(state.shutter ?? 1)] ?? map.shutter.modes["1"];
        if (range) {
          const channel = channelById.get(map.shutter.channel);
          const fraction = flashing ? clamp(state.strobe / 20) : 0;
          const byte = Math.round(range[0] + (range[1] - range[0]) * fraction);
          if (channel) raw[map.shutter.channel] = channel.fine ? byte * 256 : byte;
        }
      }
      const guardedChannels = guard ? new Set([map.pan?.channel, map.tilt?.channel, map.intensity, ...(map.dimmers ?? []),
        ...cells.map(cell => cell.intensity)].filter(Boolean)) : null;
      for (const [key, value] of Object.entries(state.custom ?? {})) {
        // Shutter value of a former scene: open again (0) or exactly as it was (1).
        const target = key === "custom--shutter" && map.shutter ? {channel: map.shutter.channel, settings: [map.shutter.modes["1"] ?? [0, 255], [0, 255]]} : map.custom?.[key];
        const range = target?.settings[value?.[0] ?? 0] ?? target?.settings[0];
        const channel = target && channelById.get(target.channel);
        if (!range || !channel || guardedChannels?.has(channel.id)) continue;
        // Colour channels of fixtures without a dimmer get darker together with the others.
        const fraction = clamp(value?.[1] ?? 0);
        const byte = (range[0] + (range[1] - range[0]) * fraction) * (target.gain ? intensity : 1);
        if (channel.fine && channel.function === "focus") {
          // A whole fine channel is available at each coarse value in the selected range.
          raw[target.channel] = Math.round(range[0] * 256 + ((range[1] - range[0]) * 256 + 255) * fraction);
        } else raw[target.channel] = Math.round(byte) * (channel.fine ? 256 : 1);
      }
      if (guard?.closed) {
        // Enforce darkness after raw/custom channels, including minimum-dimmer and pixel mappings.
        for (const id of [map.intensity, ...(map.dimmers ?? []), ...cells.map(cell => cell.intensity)]) put(id, 0);
        const closed = map.shutter?.modes?.[0]?.[0], channel = channelById.get(map.shutter?.channel);
        if (channel && Number.isInteger(closed) && closed >= 0 && closed <= 255) raw[channel.id] = channel.fine ? closed * 256 : closed;
      }
      out.push({values: raw, intensity, color, pan: state.pan, tilt: state.tilt, shutter: state.shutter ?? 1, cells: cellOutput});
    }
    return out;
  }

  // Cuelists: GO, back, stop, crossfade like Lightkey.
  function cuelist(listId) {
    for (const page of lightkey.pages ?? []) {
      const item = page.items.find(entry => entry.kind === "cuelist" && entry.id === listId);
      if (item) return item;
    }
    return null;
  }
  function cuelistGo(listId, direction = 1) {
    const list = cuelist(listId);
    if (!list?.cues.length) return false;
    const state = cuelists.get(listId) ?? {index: -1, running: false};
    // A list of scenes goes on from the scene that is on, no matter how it was started.
    if (list.scenes) state.index = list.cues.findIndex(id => cueActive(id));
    cancelFade(listId);
    const next = cuelistNext(list, state.index, direction);
    const previous = list.cues[state.index];
    if (next >= 0 && !setCue(list.cues[next], true, {source:listId, release:previous})) return false;
    if (next < 0 && previous) setCue(previous, false);
    cuelists.set(listId, {index: next, running: next >= 0, changed: time()});
    changed();
    return true;
  }
  /** Next cue of a list that is not skipped; -1 at the end. */
  function cuelistNext(list, from, direction) {
    const open = index => list.cues[index] !== undefined && !list.skip?.includes(list.cues[index]);
    for (let step = 1; step <= list.cues.length; step++) {
      let index = from + direction * step;
      if (index >= list.cues.length) { if (!list.loops) return -1; index %= list.cues.length; }
      if (index < 0) return direction < 0 && from > 0 && open(0) ? 0 : -1;
      if (open(index)) return index;
    }
    return -1;
  }
  const fades = new Map(); // list → cue that is being faded in by hand
  function cancelFade(listId) { const id = fades.get(listId); fades.delete(listId); if (id && cues.get(id)?.manual !== undefined) cues.delete(id); }
  /** Fades by hand to the next cue: share 0..1. At 1 the next cue has taken over; returns true then. */
  function cuelistFade(listId, share) {
    const list = cuelist(listId), state = cuelists.get(listId) ?? {index: -1, running: false};
    if (!list?.cues.length) return false;
    if (list.scenes) state.index = list.cues.findIndex(id => cueActive(id) && id !== fades.get(listId));
    const next = cuelistNext(list, state.index, 1), id = list.cues[next];
    if (id === undefined || next === state.index || Object.keys(lightkey.cues[id]?.darkMove ?? {}).length) return false;
    if (share <= 0) { cancelFade(listId); changed(); return false; }
    const at = time();
    if (share < 1) {
      if (!fades.has(listId)) { fades.set(listId, id); cues.set(id, {from: 0, target: 1, changed: at, duration: 0, order: ++order, source: listId, started: at, curve: "linear", manual: share}); }
      else if (cues.has(id)) cues.get(id).manual = share;
      return false;
    }
    if (!fades.has(listId)) cues.set(id, {from: 1, target: 1, changed: at, duration: 0, order: ++order, source: listId, started: at, curve: "linear"});
    else { fades.delete(listId); Object.assign(cues.get(id), {manual: undefined, from: 1, changed: at}); }
    if (state.index >= 0 && list.cues[state.index]) setCue(list.cues[state.index], false, {fade: 0});
    cuelists.set(listId, {index: next, running: true, changed: at});
    changed();
    return true;
  }
  function cuelistStop(listId) {
    cancelFade(listId);
    const list = cuelist(listId);
    const state = cuelists.get(listId);
    if (list && state?.index >= 0) setCue(list.cues[state.index], false);
    cuelists.set(listId, {index: -1, running: false});
    changed();
  }
  // Pause the list clock. Effects and fades keep running, GO/stop remain available.
  function cuelistPause(listId, paused = true) {
    const state = cuelists.get(listId);
    if (!state?.running || Boolean(state.paused) === paused) return;
    if (paused) state.pausedAt = time();
    else {
      state.changed += time() - state.pausedAt;
      delete state.pausedAt;
    }
    state.paused = paused;
    changed();
  }
  function cuelistAutoFollow() {
    const at = time();
    for (const [listId, state] of cuelists) {
      const list = cuelist(listId);
      const cueId = list?.cues[state.index];
      const cue = cueId && lightkey.cues[cueId];
      const active = cues.get(cueId);
      const moving = active?.darkSpan && [...darkMoves.values()].some(move => move.cue === cueId && move.phase !== "cancelled");
      if (state.running && !state.paused && cue?.hold > 0 && !moving &&
          at - state.changed >= Math.max(active?.span ?? cueTransition(cue, "in", listId).span, active?.darkSpan ?? 0) + cue.hold) cuelistGo(listId, 1);
    }
  }

  function frameStep(frameId, direction) {
    const page = (lightkey.pages ?? []).find(item => item.items.some(entry => entry.id === frameId));
    const frame = page?.items.find(entry => entry.id === frameId);
    if (!frame) return false;
    const members = frame.members.map(id => buttonOf.get(id)).filter(Boolean)
      .sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
    if (!members.length) return false;
    const current = members.findIndex(button => cueActive(button.cue));
    const next = members[(current + direction + members.length) % members.length];
    const release = members.filter(button => button !== next && cueActive(button.cue)).map(button => button.cue);
    return setCue(next.cue, true, {source: next.id, release});
  }

  function startup() {
    for (const [cueId, cue] of Object.entries(lightkey.cues ?? {})) {
      if (!cue.startup) continue;
      const source = [...buttonOf.values()].find(button => button.cue === cueId)?.id ?? null;
      setCue(cueId, true, {source, fade: 0});
    }
  }

  /** Cues marked "Beim Beenden aktivieren": switched on when PGB Light quits. Returns the longest fade in seconds. */
  function shutdown() {
    let longest = 0;
    for (const [cueId, cue] of Object.entries(lightkey.cues ?? {})) {
      if (!cue.shutdown) continue;
      const source = [...buttonOf.values()].find(button => button.cue === cueId)?.id ?? null;
      setCue(cueId, true, {source, force: true});
      longest = Math.max(longest, cues.get(cueId)?.span ?? 0);
    }
    return longest;
  }

  function tap() {
    const at = now();
    taps = [...taps.filter(value => at - value < 2.5), at].slice(-4);
    if (taps.length >= 2) {
      const intervals = taps.slice(1).map((value, i) => value - taps[i]);
      bpm = Math.round(60 / (intervals.reduce((a, b) => a + b) / intervals.length) * 10) / 10;
      beatOrigin = at;
      changed();
    }
    return bpm;
  }

  function snapshot() {
    return {cues: new Map([...cues].map(([key,state])=>[key,{...state}])),
      darkMoves: new Map([...darkMoves].map(([id, move]) => [id, {...move}])),
      cuelists:new Map([...cuelists].map(([key,state])=>[key,{...state}])),fades:new Map(fades),presets: new Map(presets), sequences: new Map(sequences), overrides: new Map([...overrides].map(([k, v]) => [k, structuredClone(v)])),
      faders: new Map(faders), frameModifiers: new Map([...frameModifiers].map(([k, v]) => [k, {...v}])), master};
  }
  function restore(state) {
    for (const [target, source] of [[cues, state.cues], [darkMoves, state.darkMoves], [cuelists,state.cuelists], [fades,state.fades], [presets, state.presets], [sequences, state.sequences], [overrides, state.overrides], [faders, state.faders], [frameModifiers, state.frameModifiers]]) {
      target.clear();
      for (const [key, value] of source) target.set(key, value);
    }
    master = state.master;
  }

  return {
    get program() { return lightkey; },
    setProgram(next) { lightkey = next; index(); for (const id of [...cues.keys()]) if (!lightkey.cues[id]) cues.delete(id); changed(); },
    toggleCue(cueId, options) {
      const current = cues.get(cueId);
      if (!(current?.target > 0)) return setCue(cueId, true, options);
      const cue = lightkey.cues[cueId];
      if (options?.fade === undefined && Object.keys(cue?.darkMove ?? {}).length) {
        const list = prepareDarkMoves(cue, cueId, options?.source ?? current.source, time());
        // Independent buttons can both stay active. Recall the earlier look if its head has
        // since been taken over by another destination. Clicking the current move still cancels it.
        if (list?.some(([id]) => darkMoves.get(id)?.cue !== cueId)) return setCue(cueId, true, options);
      }
      return setCue(cueId, false, options);
    },
    setCue, cueActive,
    get darkMoveProblem() { return darkMoveProblem; },
    cueLevel: cueId => level(cues.get(cueId), time()),
    togglePreset: presetId => setPreset(presetId, !presets.has(presetId)),
    setPreset, presetActive: presetId => presets.has(presetId),
    toggleSequence: sequenceId => setSequence(sequenceId, !sequences.has(sequenceId)),
    sequenceStep, effectPhase, setSequence, sequenceActive: sequenceId => sequences.has(sequenceId),
    setFader(buttonId, value) {
      const button = buttonOf.get(buttonId);
      if (!button?.cue || !Number.isFinite(value)) return;
      faders.set(buttonId, clamp(value,0,Number.isFinite(button.faderMax) && button.faderMax>0 && button.faderMax<=1 ? button.faderMax : 1));
      if (value > 0 && !cueActive(button.cue)) setCue(button.cue, true, {source: buttonId, fade: 0});
      if (value <= 0 && cueActive(button.cue)) setCue(button.cue, false, {source: buttonId, fade: 0});
      changed();
    },
    fader: faderValue,
    frameStep,
    setFrameModifier(frameId, key, value) { frameModifiers.set(frameId, {...frameModifiers.get(frameId), [key]: value}); changed(); },
    intensitySources() {
      const result = [];
      for (const [cue, activation] of cues) {
        if (!activation.target) continue;
        const source = buttonOf.get(activation.source);
        const add = (kind, name, value) => {
          if (Number.isFinite(value) && value !== 1) result.push({cue, name, kind, percent:Math.round(value * 100)});
        };
        for (const item of [frameOfButton.get(activation.source), source]) {
          if (item) add(item.kind, item.name || lightkey.cues[cue]?.name, frameModifier(item).intensity);
        }
        if (faders.has(activation.source)) add("fader", source?.name || lightkey.cues[cue]?.name, faderValue(activation.source));
        const c = lightkey.cues[cue];
        if (c) add("cue", c.name, (c.intensity ?? 1) * (c.modifiers?.intensity ?? 1));
      }
      return result;
    },
    frameModifierValues: frameId => {
      const frame = (lightkey.pages ?? []).flatMap(page => page.items).find(item => item.id === frameId);
      return frameModifier(frame);
    },
    resetFrameModifier(frameId) { frameModifiers.delete(frameId); changed(); },
    deactivateFrame(frameId) {
      const frame = (lightkey.pages ?? []).flatMap(page => page.items).find(item => item.id === frameId);
      for (const member of frame?.members ?? []) { const button = buttonOf.get(member); if (button && cueActive(button.cue)) setCue(button.cue, false, {source: member}); }
    },
    deactivateAll() {
      for (const listId of fades.keys()) cancelFade(listId);
      cuelists.clear();
      for (const id of [...cues.keys()]) if (cueActive(id)) setCue(id,false);
      presets.clear();
      sequences.clear();
      changed();
    },
    cuelistFade,
    /** Index of the cue GO starts next; -1 at the end. */
    cuelistUpcoming(listId) { const list = cuelist(listId); if (!list) return -1; return cuelistNext(list, list.scenes ? list.cues.findIndex(cueActive) : cuelists.get(listId)?.index ?? -1, 1); },
    /** Cue that a running list shows now. */
    get runningCue() { for (const [listId, state] of cuelists) if (state.running && state.index >= 0) { const id = cuelist(listId)?.cues[state.index]; if (id && cueActive(id)) return id; } return null; },
    cuelistPause, cuelistGo, cuelistBack: listId => cuelistGo(listId, -1), cuelistStop,
    /** Starts one cue of the list directly. */
    cuelistTo(listId, index) {
      const list = cuelist(listId);
      if (!list?.cues[index] || !lightkey.cues[list.cues[index]]) return false;
      const state = cuelists.get(listId) ?? {index: -1};
      if (!setCue(list.cues[index], true, {source:listId, release:list.cues[state.index]})) return false;
      cuelists.set(listId, {index, running: true, changed: time()});
      changed();
      return true;
    },
    cuelistState: listId => cuelists.get(listId) ?? {index: -1, running: false},
    /** The running cue of a list with its times; elapsed counts from GO. */
    cuelistTiming(listId) {
      const list = cuelist(listId), state = cuelists.get(listId);
      const index = !list ? -1 : list.scenes ? list.cues.findIndex(id => cueActive(id)) : state?.index ?? -1, cue = lightkey.cues[list?.cues[index]];
      const active = cue && cues.get(list.cues[index]);
      return {index, elapsed: cue && state?.running && state.index === index ? Math.max(0, (state.pausedAt ?? time()) - state.changed) : Infinity,
        fade: cue ? Math.max(active?.span ?? cueTransition(cue, "in", listId).span, active?.darkSpan ?? 0) : 0, hold: cue?.hold > 0 ? cue.hold : 0,
        release: cue ? cueTransition(cue, "out", listId).span : 0};
    },
    /** The order of a list was edited while it runs: the running cue has another place now. Changes no light. */
    cuelistSeek(listId, index) { const state = cuelists.get(listId); if (state) { state.index = index; if (index < 0) state.running = false; } },
    override(fixtureUuid, feature, data, cell = null) {
      const current = overrides.get(fixtureUuid) ?? {data: {features: [], segments: [{}], custom: {}}, order: 0};
      const next = structuredClone(current);
      if (!next.data.features.includes(feature)) next.data.features.push(feature);
      if (feature.startsWith("custom--")) next.data.custom[feature] = data.value;
      else if (Number.isInteger(cell) && cell >= 0 && Object.keys(data).every(key => cellKeys.has(key))) {
        while (next.data.segments.length <= cell) next.data.segments.push({});
        Object.assign(next.data.segments[cell], data);
      } else {
        Object.assign(next.data.segments[0], data);
        // A fixture-wide value replaces earlier per-pixel values of the same keys.
        for (const segment of next.data.segments.slice(1)) for (const key of Object.keys(data)) delete segment[key];
      }
      next.order = ++order;
      overrides.set(fixtureUuid, next);
      changed();
    },
    overrides: () => new Map(overrides),
    /** Takes back one property (all of its values); without the last one the fixture is free again. */
    clearOverride(fixtureUuid, feature) {
      const current = overrides.get(fixtureUuid);
      if (!current?.data.features.includes(feature)) return;
      const next = structuredClone(current);
      next.data.features = next.data.features.filter(item => item !== feature);
      delete next.data.custom[feature];
      for (const segment of next.data.segments) for (const key of featureKeys[feature] ?? []) delete segment[key];
      if (next.data.features.length) overrides.set(fixtureUuid, next); else overrides.delete(fixtureUuid);
      changed();
    },
    clearOverrides(fixtureUuid) { if (fixtureUuid) overrides.delete(fixtureUuid); else overrides.clear(); changed(); },
    setMaster(value) { master = clamp(value); changed(); },
    get master() { return master; },
    get bpm() { return bpm; },
    setBpm(value) { bpm = clamp(Number(value) || 120, 20, 300); changed(); },
    halveBeat() { bpm = clamp(bpm / 2, 20, 300); changed(); },
    doubleBeat() { bpm = clamp(bpm * 2, 20, 300); changed(); },
    syncBeat() { beatOrigin = now(); },
    beatPhase: () => ((now() - beatOrigin) / beatSeconds()) % 1,
    tap,
    setFreeze(on) { frozen = on ? {time: now(), result: evaluate(now())} : null; changed(); },
    get frozen() { return Boolean(frozen); },
    setBlind(mode) {
      if (mode === "enter" && !blind) blind = {saved: snapshot()};
      else if (mode === "cancel" && blind) { restore(blind.saved); blind = null; }
      else if (mode === "exit") blind = null;
      changed();
    },
    get blind() { return Boolean(blind); },
    /** Output for DMX: in blind mode the stage keeps the state from before blind mode. */
    output(at = time()) {
      cuelistAutoFollow();
      if (!blind) return evaluate(at);
      const editing = snapshot();
      restore(blind.saved);
      try {
        cuelistAutoFollow();
        const live = evaluate(at);
        blind.saved = snapshot();
        return live;
      } finally {restore(editing);}
    },
    preview: (at, options) => evaluate(at ?? time(), options),
    /** Without DMX output nobody asks for output(): lists with hold times go on in the preview too. */
    follow: cuelistAutoFollow,
    /** Running state for "restore last state on start" (no fades, no Design overrides). */
    exportState() {
      const ids = map => [...map.keys()];
      return {version: 1, cues: [...cues].filter(([, activation]) => activation.target > 0).map(([id, activation]) => [id, activation.source ?? null]),
        presets: ids(presets), sequences: ids(sequences), faders: [...faders], frameModifiers: [...frameModifiers],
        cuelists: [...cuelists].filter(([, state]) => state.index >= 0).map(([id, state]) => state.paused ? [id, state.index, state.pausedAt - state.changed] : [id, state.index]), master, bpm};
    },
    importState(state) {
      if (state?.version !== 1) return false;
      cues.clear(); darkMoves.clear(); presets.clear(); sequences.clear(); faders.clear(); frameModifiers.clear(); cuelists.clear(); fades.clear();
      const at = time();
      for (const [id, value] of Array.isArray(state.faders) ? state.faders : []) if (buttonOf.has(id) && Number.isFinite(value)) faders.set(id, clamp(value));
      for (const [id, value] of Array.isArray(state.frameModifiers) ? state.frameModifiers : []) if (value && typeof value === "object") frameModifiers.set(id, {...value});
      for (const [id, source] of Array.isArray(state.cues) ? state.cues : []) {
        if (!lightkey.cues[id]) continue;
        cues.set(id, {from: 1, target: 1, changed: at, duration: 0, order: ++order, source: buttonOf.has(source) ? source : null, started: at, curve: "linear"});
      }
      for (const id of Array.isArray(state.presets) ? state.presets : []) if (lightkey.presets[id]) presets.set(id, {order: ++order, started: at});
      for (const id of Array.isArray(state.sequences) ? state.sequences : []) if (lightkey.sequences[id]) sequences.set(id, {order: ++order, started: at});
      for (const [id, index, elapsed] of Array.isArray(state.cuelists) ? state.cuelists : []) {
        const list = cuelist(id);
        if (list && Number.isInteger(index) && index >= 0 && index < list.cues.length) cuelists.set(id, Number.isFinite(elapsed) && elapsed >= 0
          ? {index, running:true, changed:at-elapsed, paused:true, pausedAt:at}
          : {index, running:true, changed:at});
      }
      if (Number.isFinite(state.master)) master = clamp(state.master);
      if (Number.isFinite(state.bpm)) bpm = clamp(state.bpm, 20, 300);
      changed();
      return true;
    },
    setLocked(value) { locked = Boolean(value); changed(); },
    get locked() { return locked; },
    lights,
    startup,
    shutdown,
    get hasShutdown() { return Object.values(lightkey.cues ?? {}).some(cue => cue.shutdown); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
}
