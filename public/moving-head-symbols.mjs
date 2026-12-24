// Top-view symbols of moving heads for the true-to-scale plan. One construction for all kinds:
// base (mounting), yoke and head; only the head differs. Units: -12 … 12 around the pan axis.
// Drawn towards the audience (+y) at 0°; the caller's rotation follows the plan directions.
import {isUpright} from "./moving-head-geometry.mjs";

export const headKindNames = Object.freeze({"moving-head-spot": "Moving Head Spot", "moving-head-wash": "Moving Head Wash",
  "moving-head-beam": "Moving Head Beam", "moving-head-hybrid": "Moving Head Hybrid", "moving-head": "Moving Head"});

const ring = (count, radius, size) => Array.from({length: count}, (_, index) => {
  const angle = index / count * Math.PI * 2;
  return `<circle cx="${(Math.cos(angle) * radius).toFixed(2)}" cy="${(Math.sin(angle) * radius).toFixed(2)}" r="${size}" class="mh-dot"/>`;
}).join("");
const heads = {
  // Spot: hard edge with a gobo crosshair. Wash: wide LED face. Beam: slim barrel with a narrow ray.
  "moving-head-spot": '<rect x="-4.6" y="-5.4" width="9.2" height="10.8" rx="2" class="mh-head"/><circle r="3.1" class="mh-lens"/><path d="M-3.1 0H3.1M0 -3.1V3.1" class="mh-line"/>',
  "moving-head-wash": `<circle r="6" class="mh-head"/>${ring(6, 3.7, .95)}<circle r=".95" class="mh-dot"/>`,
  "moving-head-beam": '<rect x="-2.7" y="-6.4" width="5.4" height="12.8" rx="2.7" class="mh-head"/><circle cy="3.2" r="1.5" class="mh-dot"/><path d="M0 -4.4V.6" class="mh-line"/>',
  "moving-head-hybrid": '<rect x="-5" y="-5.4" width="10" height="10.8" rx="3.4" class="mh-head"/><circle r="3.1" class="mh-lens"/><path d="M0 -2 1.8 1.2H-1.8z" class="mh-line"/>',
  "moving-head": '<rect x="-5" y="-5.4" width="10" height="10.8" rx="3.4" class="mh-head"/><circle r="2.4" class="mh-lens"/>'
};

/**
 * SVG markup. rotation: basic orientation; direction: computed light direction [right, up, front]
 * or null when no head position is known. The arrow gets shorter the steeper the light is.
 */
export function movingHeadSymbol({type, mount, rotation = 0, direction = null}) {
  const upright = isUpright(mount);
  const known = Boolean(mount?.type);
  const base = `<g transform="rotate(${-rotation})"><rect x="-9" y="-9" width="18" height="18" rx="${upright ? 3 : 1}" class="mh-base${known ? upright ? " is-standing" : " is-hanging" : ""}"/>` +
    (known && !upright ? '<path d="M-6 -11.4V-8M6 -11.4V-8M-8 -11.4H-4M4 -11.4H8" class="mh-clamp"/>' : "") +
    '<path d="M-3 9.4H3L0 12.6z" class="mh-front"/></g>';
  const flat = direction ? Math.hypot(direction[0], direction[2]) : 0;
  const heading = flat > 0.02 ? Math.atan2(direction[0], direction[2]) * 180 / Math.PI : rotation;
  const reach = 9 + flat * 17;
  const arrow = flat > 0.08 ? `<path d="M0 8V${reach.toFixed(1)}M-2.6 ${(reach - 3.6).toFixed(1)}L0 ${reach.toFixed(1)}L2.6 ${(reach - 3.6).toFixed(1)}" class="mh-aim"/>` : "";
  return `${base}<g transform="rotate(${(-heading).toFixed(2)})">${arrow}<path d="M-7.4 -2.4V2.4M7.4 -2.4V2.4" class="mh-yoke"/>${heads[type] ?? heads["moving-head"]}</g>`;
}
