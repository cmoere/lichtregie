// Aiming several moving heads together: one point, mirrored or as a fan. Only computes the point
// every head has to hit; pan and tilt still come from the profile (moving-head-aim.mjs).
// Coordinates in metres: [right, up, front].

export const groupAimModes = Object.freeze({point: "Alle auf einen Punkt", mirror: "Spiegelbildlich", fan: "Fächer"});
export const fanLimit = 30;

/** Heads from left to right; equal positions keep a stable order. */
const ordered = items => [...items].sort((a, b) => a.position[0] - b.position[0] || a.position[2] - b.position[2] || String(a.id).localeCompare(String(b.id)));

/**
 * items: [{id, position}]. Returns Map(id → point).
 * mirror: the heads of one side ("left"/"right") hit the target, the other side its mirror image
 * around the middle of the selection; a head in the middle aims straight at the axis.
 * fan: the points lie side by side over `spread` metres at the target; crossed: left aims right.
 */
export function groupPoints(items, {mode = "point", target, side = "left", spread = 4, crossed = false}) {
  const heads = ordered(items);
  if (mode === "mirror") {
    const xs = heads.map(item => item.position[0]);
    const axis = (Math.min(...xs) + Math.max(...xs)) / 2;
    return new Map(heads.map(({id, position}) => {
      const offset = position[0] - axis;
      const x = Math.abs(offset) < 0.05 ? axis : (offset < 0) === (side === "left") ? target[0] : 2 * axis - target[0];
      return [id, [x, target[1], target[2]]];
    }));
  }
  if (mode === "fan" && heads.length > 1) {
    const width = Math.min(fanLimit, Math.max(0, spread)) * (crossed ? -1 : 1);
    return new Map(heads.map(({id}, index) => [id, [target[0] + (index / (heads.length - 1) - 0.5) * width, target[1], target[2]]]));
  }
  return new Map(heads.map(({id}) => [id, [...target]]));
}

/** Position in the Lightkey area (radians) for the shares computed by aimFixture. */
export function lightkeyPosition({shares}, info) {
  const radians = (share, range, invert) => (share - 0.5) * range * Math.PI / 180 * (invert ? -1 : 1);
  return {pan: radians(shares.pan, info.map.pan.range || 540, info.invertPan),
    tilt: (info.tiltZero ?? Math.PI / 2) + radians(shares.tilt, info.map.tilt.range || 270, info.invertTilt)};
}
