// Brightness over time: crossfades from what is on now to what is wished. Knows nothing about scenes, network or people.
export function createFader({now = () => performance.now(), size = 512} = {}) {
  const universes = new Map();
  const make = levels => ({value: Float64Array.from({length: size}, (_, index) => levels?.[index] ?? 0), from: null, target: Float64Array.from({length: size}, (_, index) => levels?.[index] ?? 0), start: 0, time: 0, map: null});
  const ease = share => share * share * (3 - 2 * share);
  return {
    /** Sets values without a fade, for example the last picture of the lighting desk. */
    jump(id, levels) { universes.set(id, make(levels)); },
    has: id => universes.has(id),
    remove: id => universes.delete(id),
    ids: () => [...universes.keys()],
    /** seconds: fade time. map: {smooth, fine} from light.mjs; channels that cannot glide change at once. */
    to(id, levels, seconds, map = null) {
      this.step();
      const item = universes.get(id) ?? make(null), at = now();
      universes.set(id, item);
      item.map = map;
      item.from = Float64Array.from(item.value);
      item.target = Float64Array.from({length: size}, (_, index) => levels[index] ?? 0);
      item.start = at; item.time = Math.max(0, seconds) * 1000;
      const fines = new Set(map?.fine.values() ?? []);
      for (let slot = 0; slot < size; slot += 1) if (map && !map.smooth[slot] && !fines.has(slot)) item.value[slot] = item.from[slot] = item.target[slot];
      if (!item.time) { item.value = Float64Array.from(item.target); item.from = null; }
    },
    /** Moves all fades to the present moment; true while something still changes. */
    step() {
      let moving = false;
      const at = now();
      for (const item of universes.values()) {
        if (!item.from) continue;
        const share = Math.min(1, (at - item.start) / item.time), part = ease(share);
        if (share >= 1) { item.value = Float64Array.from(item.target); item.from = null; continue; }
        moving = true;
        for (let slot = 0; slot < size; slot += 1) item.value[slot] = item.from[slot] + (item.target[slot] - item.from[slot]) * part;
        // 16-bit pairs move as one number, otherwise the fine channel would jump back and forth.
        for (const [coarse, fine] of item.map?.fine ?? []) {
          const from = item.from[coarse] * 256 + item.from[fine], to = item.target[coarse] * 256 + item.target[fine], value = Math.round(from + (to - from) * part);
          item.value[coarse] = Math.floor(value / 256); item.value[fine] = value % 256;
        }
      }
      return moving;
    },
    frames: () => new Map([...universes].map(([id, item]) => [id, Array.from(item.value, value => Math.round(value))])),
    targets: () => new Map([...universes].map(([id, item]) => [id, Array.from(item.target)])),
    moving: () => [...universes.values()].some(item => item.from)
  };
}
