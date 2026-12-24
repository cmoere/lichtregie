// Mounting, aiming points and head geometry of moving heads. Pure functions without imports, so
// the plan views, the project model and the tests share one definition.
//
// Plan directions: 0° points to the audience (front), 90° to the right of the plan.
// Reference position of a head: pan centre = basic orientation of the base ("Grundausrichtung"),
// tilt centre = straight away from the mounting surface. Devices that count the other way round
// are corrected with invertPan / invertTilt after a check on site.

export const mountTypes = Object.freeze({
  floor: {label: "Boden / Podest (stehend)", upright: true},
  stand: {label: "Stativ (stehend)", upright: true},
  truss: {label: "Traverse (hängend)", upright: false},
  ceiling: {label: "Decke (hängend)", upright: false}
});
export const targetLimit = 32;

const record = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const cents = value => Math.round(value * 100) / 100;
const radians = degrees => degrees * Math.PI / 180;
const degrees = radian => radian * 180 / Math.PI;

export const isMovingHead = type => /^moving-head(?:-|$)/.test(type || "");
export const isUpright = mount => mountTypes[mount?.type]?.upright === true;

/** Optional mounting details of a fixture; undefined for older projects without them. */
export function normalizeMount(value) {
  if (!record(value)) return undefined;
  const mount = {
    ...(Object.hasOwn(mountTypes, value.type) ? {type: value.type} : {}),
    ...(within(value.panRange, 1, 1080) ? {panRange: cents(value.panRange)} : {}),
    ...(within(value.tiltRange, 1, 720) ? {tiltRange: cents(value.tiltRange)} : {}),
    ...(value.invertPan === true ? {invertPan: true} : {}),
    ...(value.invertTilt === true ? {invertTilt: true} : {}),
    // Drawing data the profile may not contain: beam angle in degrees, length of a bar in metres.
    ...(within(value.beam, 1, 170) ? {beam: cents(value.beam)} : {}),
    ...(within(value.length, 0.1, 10) ? {length: cents(value.length)} : {})
  };
  return Object.keys(mount).length ? mount : undefined;
}

/** Aiming points: x/y in percent of the room (like fixtures), z in metres above the floor. */
export function normalizeTargets(value) {
  const ids = new Set();
  return (Array.isArray(value) ? value : []).flatMap(item => {
    if (!record(item) || typeof item.id !== "string" || !/^[a-z\d][a-z\d_-]{0,79}$/i.test(item.id) || ids.has(item.id) ||
      typeof item.name !== "string" || !item.name.trim() || !within(item.x, 0, 100) || !within(item.y, 0, 100)) return [];
    ids.add(item.id);
    return [{id: item.id, name: item.name.trim().slice(0, 40), x: item.x, y: item.y, z: within(item.z, 0, 60) ? cents(item.z) : 0}];
  }).slice(0, targetLimit);
}

/** Unit vector [right, up, front] of the light for mechanical pan/tilt angles (0° = centre). */
export function headDirection({pan = 0, tilt = 0, rotation = 0, upright = false}) {
  // Turning a device upside down mirrors its pan direction as seen from above.
  const azimuth = radians(rotation + (upright ? -pan : pan));
  const t = radians(tilt);
  return [Math.sin(t) * Math.sin(azimuth), (upright ? 1 : -1) * Math.cos(t), Math.sin(t) * Math.cos(azimuth)];
}

/** Turns between -180° and 180°. */
const shortest = angle => ((angle + 180) % 360 + 360) % 360 - 180;

/**
 * All pan/tilt angles that point from origin to target ([right, up, front] in metres) within the
 * given total ranges in degrees, nearest to the centre position first.
 */
export function aimAngles({origin, target, rotation = 0, upright = false, panRange, tiltRange}) {
  const [dx, dy, dz] = target.map((value, axis) => value - origin[axis]);
  const distance = Math.hypot(dx, dy, dz);
  if (distance < 0.05) return {distance, neededTilt: 0, solutions: []};
  const needed = degrees(Math.acos(Math.min(1, Math.max(-1, (upright ? dy : -dy) / distance))));
  // Straight along the pan axis every pan angle fits; the centre position is the calmest one.
  const vertical = needed < 0.01 || needed > 179.99;
  const heading = vertical ? 0 : shortest((degrees(Math.atan2(dx, dz)) - rotation) * (upright ? -1 : 1));
  const solutions = [];
  for (const [pan, tilt] of [[heading, needed], [heading + 180, -needed]]) {
    if (Math.abs(tilt) > tiltRange / 2 + 1e-6) continue;
    for (let turn = -3; turn <= 3; turn++) {
      const angle = pan + turn * 360;
      if (Math.abs(angle) <= panRange / 2 + 1e-6) solutions.push({pan: angle, tilt});
    }
  }
  // Equal travel: the lower half of the pan range, so identical devices choose the same way.
  solutions.sort((a, b) => Math.abs(a.pan) - Math.abs(b.pan) || b.tilt - a.tilt);
  return {distance, neededTilt: needed, solutions};
}
