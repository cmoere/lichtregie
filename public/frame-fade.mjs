// Crossfade between two DMX pictures. Used by the Room Control server and by the desk when the control changes hands.
import {profileMode} from "./patch-model.mjs";

const smooth = new Set(["dimmer", "red", "green", "blue", "white", "warm-white", "cold-white", "amber", "uv", "lime", "cyan", "magenta", "yellow", "indigo",
  "pan", "tilt", "pan-fine", "tilt-fine", "fine", "zoom", "focus", "iris", "color-temperature"]);

/** DMX channels that may glide; the others (gobo, colour wheel, shutter, programs) jump at the start of a fade. */
export function fadeMap(fixtures) {
  const maps = new Map();
  const at = universe => { if (!maps.has(universe)) maps.set(universe, {smooth: new Uint8Array(512), fine: new Map()}); return maps.get(universe); };
  for (const fixture of fixtures) {
    const map = at(fixture.universe);
    if (!fixture.profileRef) { (fixture.channels ?? []).forEach((address, index) => { if (address && index < 7) map.smooth[address - 1] = 1; }); continue; }
    const mode = profileMode(fixture);
    if (!mode || !fixture.start) continue;
    for (const channel of mode.channels) {
      const slot = fixture.start + channel.number - 2;
      if (smooth.has(channel.function) && !channel.ranges.length) map.smooth[slot] = 1;
      if (channel.fine) map.fine.set(slot, fixture.start + channel.fine - 2);
    }
  }
  return maps;
}

/** Picture between `from` and `to`; share 0–1. */
export function blendLevels(from, to, share, map) {
  const part = share * share * (3 - 2 * share), fines = new Set(map?.fine.values() ?? []);
  const levels = to.map((value, slot) => map && !map.smooth[slot] && !fines.has(slot) ? value : Math.round(from[slot] + (value - from[slot]) * part));
  // 16-bit pairs move as one number.
  for (const [coarse, fine] of map?.fine ?? []) {
    const start = from[coarse] * 256 + from[fine], value = Math.round(start + (to[coarse] * 256 + to[fine] - start) * part);
    levels[coarse] = Math.floor(value / 256); levels[fine] = value % 256;
  }
  return levels;
}
