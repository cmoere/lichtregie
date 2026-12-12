import {profileChannelHazard} from "./profile-controls.mjs";
import {profileMode} from "./patch-model.mjs";
import {outputLevels} from "./show-model.mjs";

const colorFunctions = new Set(["red", "green", "blue", "white", "warm-white", "cold-white", "cool-white", "amber", "uv", "lime", "cyan", "mint", "indigo"]);
const palette = [[1, .12, .05], [1, .58, .08], [.1, .85, .12], [.12, .7, 1], [.28, .12, 1], [1, .12, .62]];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const hasDarkness = channel => channel.function === "dimmer" || channel.function === "shutter";

function dangerousAt(channel, value) {
  return profileChannelHazard(channel, channel.fine ? value * 256 : value) !== null;
}

function safeByte(channel) {
  const byDefault = channel.default ?? channel.home;
  if (byDefault !== null && byDefault !== undefined && !dangerousAt(channel, byDefault)) return byDefault;
  const idle = (channel.ranges ?? []).find(range => ["no-function", "none", "idle"].includes(range.function));
  if (idle) return idle.min;
  const first = channel.min ?? 0;
  if (!dangerousAt(channel, first)) return first;
  const safe = (channel.ranges ?? []).find(range => profileChannelHazard(channel, range) === null);
  return safe ? safe.min : null;
}

export function assertSafeProfiles(fixtures) {
  for (const fixture of fixtures) {
    if (!fixture.profileRef) continue;
    const mode = profileMode(fixture);
    if (!mode) throw Error("Das gespeicherte Profil von „" + fixture.name + "“ fehlt.");
    for (const channel of mode.channels) {
      if (safeByte(channel) === null) {
        throw Error("„" + fixture.name + "“ benötigt für „" + channel.name + "“ einen dokumentierten sicheren Standardwert.");
      }
      if (channel.blackout !== null && channel.blackout !== undefined && dangerousAt(channel, channel.blackout)) {
        throw Error("Der Blackout-Wert von „" + fixture.name + "“ würde „" + channel.name + "“ auslösen.");
      }
    }
  }
}

function scaleChannel(channel, value, max, gain, low, high) {
  const darkest = channel.blackout == null ? (channel.invert ? high : low) : channel.blackout * (max === 255 ? 1 : 257);
  return Math.round(darkest + (value - darkest) * gain);
}

function fixtureValues(frame, fixture, light, master, blackout, elapsed, test) {
  const mode = profileMode(fixture);
  if (!mode || fixture.start === null) return;
  const coarse = new Map(mode.channels.filter(channel => channel.fine != null).map(channel => [channel.fine, channel]));
  const dimmers = new Set(mode.channels.filter(channel => channel.function === "dimmer" ||
    channel.ranges.some(range => range.function === "dimmer")).map(channel => channel.pixel || ""));
  const chase = light.pixelEffect;
  const chaseIndex = chase ? Math.floor(elapsed * chase.bpm / 60) % chase.steps.length : -1;
  const inactivePixels = new Set(chase?.steps.flatMap((step, index) => index === chaseIndex ? [] : step) ?? []);
  const effect = blackout || test ? null : light.effect;
  const cycle = effect ? elapsed * effect.bpm / 60 : 0;
  const amount = (effect?.amount ?? 0) / 100;
  const pulse = effect?.kind === "pulse" ? 1 - amount * (1 - Math.sin(cycle * Math.PI * 2)) / 2 : 1;
  for (const channel of mode.channels) {
    if (coarse.has(channel.number)) continue;
    const fine = channel.fine == null ? null : mode.channels.find(candidate => candidate.number === channel.fine);
    const max = fine ? 65535 : 255;
    const from = (channel.min ?? 0) * (fine ? 256 : 1);
    const to = (channel.max ?? 255) * (fine ? 256 : 1) + (fine ? 255 : 0);
    const direct = test?.raw[channel.id];
    const raw = direct ?? light.values?.[channel.id];
    const baseline = (safeByte(channel) ?? 0) * (fine ? 256 : 1) + (fine ? fine.default ?? 0 : 0);
    let value = Number.isInteger(raw) ? clamp(raw, from, to) : baseline;
    let byte = fine ? value >> 8 : value;
    if (dangerousAt(channel, byte) && !test?.allowed.has(channel.id)) value = baseline;
    if (blackout && channel.blackout != null && hasDarkness(channel)) {
      value = channel.blackout * (fine ? 257 : 1);
    } else if (direct == null) {
      if (Number.isInteger(raw) && channel.invert && !(channel.ranges?.length)) value = to - (value - from);
      const activeByte = fine ? value >> 8 : value;
      const segment = channel.ranges.find(range => range.min <= activeByte && range.max >= activeByte);
      const role = segment?.function || channel.function;
      const low = segment ? segment.min * (fine ? 256 : 1) : from;
      const high = segment ? segment.max * (fine ? 256 : 1) + (fine ? 255 : 0) : to;
      if (effect?.kind === "circle" && ["pan", "tilt"].includes(role)) {
        const offset = role === "pan" ? Math.cos(cycle * Math.PI * 2) * .35 : Math.sin(cycle * Math.PI * 2) * .25;
        value = clamp(value + offset * amount * (high - low), low, high);
      }
      const primary = ["red", "green", "blue"].indexOf(role);
      if (effect?.kind === "color" && primary >= 0) {
        const step = (cycle % 1) * palette.length;
        const before = Math.floor(step);
        const a = palette[before][primary];
        const b = palette[(before + 1) % palette.length][primary];
        const target = low + (high - low) * (a + (b - a) * (step - before));
        value += (target - value) * amount;
      }
      const chaseGain = inactivePixels.has(channel.id) ? 1 - chase.amount / 100 : 1;
      if (role === "dimmer") {
        const gain = blackout ? 0 : master / 100 * pulse * chaseGain;
        value = scaleChannel(channel, value, max, gain, low, high);
      }
      if (colorFunctions.has(role)) {
        const gain = dimmers.has(channel.pixel || "") || dimmers.has("") ? 1 : master / 100 * pulse;
        value = scaleChannel(channel, value, max, blackout ? 0 : gain * chaseGain, low, high);
      }
    }
    value = Math.round(clamp(value, 0, max));
    byte = fine ? value >> 8 : value;
    if (dangerousAt(channel, byte) && !test?.allowed.has(channel.id)) value = baseline;
    frame[fixture.start + channel.number - 2] = fine ? value >> 8 : value;
    if (fine) frame[fixture.start + fine.number - 2] = value & 255;
  }
}

export function outputUniverseLevels(state, elapsed = 0, test = null) {
  const frames = Object.fromEntries(state.universes.map(universe => [universe.id, Array(512).fill(0)]));
  const affected = state.blackout ? null : test;
  for (let index = 0; index < state.fixtures.length; index += 1) {
    const fixture = state.fixtures[index];
    const frame = frames[fixture.universe];
    if (!frame) continue;
    const inTest = affected?.id === fixture.id;
    const light = inTest ? affected.light : state.lights[index];
    if (fixture.profileRef) {
      fixtureValues(frame, fixture, light, state.master, state.blackout, elapsed, inTest ? affected : null);
    } else {
      outputLevels([fixture.channels], {...state, fixtures: [fixture], lights: [light]}, elapsed, [index], frame);
    }
  }
  return frames;
}
