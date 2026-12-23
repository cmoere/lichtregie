import {occupied, profileMode} from "./patch-model.mjs";
import {profileChannelHazard} from "./profile-controls.mjs";

export const dailyTestDuration = 60000;

const roles = ["red", "green", "blue", "white"];
const palette = ["#e75d58", "#59cd80", "#629bff", "#fff4d9", "#fff4d9"];
const supportedType = /^(?:moving-head(?:-[a-z]+)?|led-par|led-bar|led-strip|led-tube|pixel-bar|matrix|panel|wash|uplight|table-light|rgb|rgbw|rgbww)$/;
const excludedFunction = /^(?:laser|fog|haze|relay|switch|confetti|pyro|spark|hoist|winch|flame)(?:-|$)/;

export function localTestDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
}

export function dailyTestPhase(elapsed) {
  const phase = Math.min(4, Math.floor(Math.max(elapsed, 0) / 12000));
  const position = Math.max(0, Math.min(1, (elapsed - phase * 12000) / 12000));
  const intensity = Math.min(1, position * 8, (1 - position) * 8);
  return {phase, color: palette[phase], intensity, position, role: roles[phase] ?? "white"};
}

function control(channel, mode, start) {
  if (channel.ranges.length || profileChannelHazard(channel)) return null;
  const fine = mode.channels.find(candidate => candidate.number === channel.fine);
  if (channel.fine != null && (!fine || fine.ranges.length || profileChannelHazard(fine))) return null;
  const factor = fine ? 256 : 1;
  const low = channel.min * factor;
  const high = channel.max * factor + factor - 1;
  return {role: channel.function, slot: start + channel.number - 2, fine: fine ? start + fine.number - 2 : null,
    low, high, factor, invert: channel.invert,
    dark:channel.blackout == null ? (channel.invert ? high : low) : channel.blackout * (fine ? 257 : 1)};
}

export function dailyTestPlan(fixtures, {physical = false, allowed = () => true} = {}) {
  const reservations = new Map();
  for (const fixture of fixtures) {
    for (const address of occupied(fixture)) {
      const key = fixture.universe + ":" + address;
      reservations.set(key, (reservations.get(key) ?? 0) + 1);
    }
  }
  return fixtures.flatMap(fixture => {
    const mode = profileMode(fixture);
    if (!mode || !supportedType.test(fixture.definition.type) || !Number.isInteger(fixture.start) ||
        fixture.start < 1 || fixture.start + mode.footprint > 513 ||
        mode.channels.some(channel => excludedFunction.test(channel.function) ||
          channel.ranges.some(range => excludedFunction.test(range.function))) || !allowed(fixture)) return [];
    if (physical && (fixture.shared || occupied(fixture).some(address => reservations.get(fixture.universe + ":" + address) !== 1))) return [];
    const colors = mode.channels.filter(channel => roles.includes(channel.function) || channel.function === "dimmer")
      .map(channel => control(channel, mode, fixture.start)).filter(Boolean);
    const axes = ["pan", "tilt"].flatMap(role => {
      const channel = mode.channels.find(item => item.function === role);
      const bounds = fixture.movementLimits?.[role];
      const axis = channel && control(channel, mode, fixture.start);
      if (!axis || (physical && (!bounds || bounds[0] < 0 || bounds[1] > 100 || bounds[0] >= bounds[1]))) return [];
      return [{...axis, bounds: bounds ?? [0, 100]}];
    });
    if (!colors.some(item => roles.includes(item.role)) && !axes.length) return [];
    return [{id: fixture.id, universe: fixture.universe, colors, axes}];
  });
}

function write(frame, channel, value) {
  const byte = Math.round(value);
  frame[channel.slot] = Math.floor(byte / channel.factor);
  if (channel.fine !== null) frame[channel.fine] = byte % channel.factor;
}

export function dailyTestFrames(baseline, plan, elapsed, master) {
  if (elapsed < 0 || elapsed >= dailyTestDuration) return baseline;
  const {phase, intensity, position, role} = dailyTestPhase(elapsed);
  const frames = Object.fromEntries(Object.entries(baseline).map(([id, values]) => [id, values.slice()]));
  const level = Math.max(0, Math.min(100, master)) / 500;
  for (const fixture of plan) {
    const frame = frames[fixture.universe];
    if (!frame) continue;
    const hasColor = fixture.colors.some(channel => channel.role === role);
    for (const channel of fixture.colors) {
      const active = hasColor && (channel.role === "dimmer" || channel.role === role);
      const amplitude = active ? intensity * level : 0;
      const bright = channel.invert ? channel.low : channel.high;
      write(frame, channel, channel.dark + (bright - channel.dark) * amplitude);
    }
    if (phase !== 4) continue;
    for (const axis of fixture.axes) {
      const raw = frame[axis.slot] * axis.factor + (axis.fine === null ? 0 : frame[axis.fine]);
      const range = axis.high - axis.low;
      const toByte = value => axis.low + range * (axis.invert ? 1 - value / 100 : value / 100);
      const safe = axis.bounds.map(toByte).sort((a, b) => a - b);
      if (raw < safe[0] || raw > safe[1]) continue;
      const swing = Math.min(raw - safe[0], safe[1] - raw, range * 0.06);
      const sign = axis.role === "pan" ? 1 : -1;
      write(frame, axis, raw + sign * Math.sin(position * 2 * Math.PI) * swing);
    }
  }
  return frames;
}
