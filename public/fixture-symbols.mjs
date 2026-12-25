// Top-view symbols of static fixtures for the true-to-scale plan: bars with their real length and
// segments, PARs and profile spots with their light direction. Drawn towards the audience (+y).
import {isBar} from "./fixture-optics.mjs";

export const directedTypes = Object.freeze(["led-par", "halogen-par", "wash", "rgb", "rgbw", "rgbww", "profile-spot", "followspot", "fresnel"]);
export const hasOwnSymbol = type => isBar(type) || directedTypes.includes(type);

const bodies = {
  // Short can with a wide lens.
  par: '<path d="M-5 -7.5h10l1.6 9.5h-13.2z" class="fx-body"/><path d="M-6.6 2a6.6 3.4 0 0 0 13.2 0z" class="fx-lens"/><path d="M-3 -4.6h6" class="fx-line"/>',
  // Long barrel with the four framing shutters.
  profile: '<rect x="-4.6" y="-11" width="9.2" height="8.4" rx="1.4" class="fx-body"/><path d="M-3.2 -2.6h6.4l.8 11h-8z" class="fx-body"/><path d="M-6.4 -1.4h3M3.4 -1.4h3M-6.4 .8h3M3.4 .8h3" class="fx-line"/><path d="M-4 8.4a4 1.6 0 0 0 8 0z" class="fx-lens"/>',
  // Box with barn doors.
  fresnel: '<rect x="-5.6" y="-7" width="11.2" height="10" rx="1.4" class="fx-body"/><path d="M-5.6 3l-3 4.6M5.6 3l3 4.6" class="fx-line"/><path d="M-4.6 3a4.6 2.2 0 0 0 9.2 0z" class="fx-lens"/>'
};
const bodyOf = type => type === "profile-spot" || type === "followspot" ? bodies.profile : type === "fresnel" ? bodies.fresnel : bodies.par;
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;

/** PAR, Fresnel or profile spot in units of -12 … 12; the arrow gets shorter the steeper the light is. */
export function spotSymbol({type, rotation = 0, direction = null}) {
  const flat = direction ? Math.hypot(direction[0], direction[2]) : 0;
  const heading = flat > 0.02 ? Math.atan2(direction[0], direction[2]) * 180 / Math.PI : rotation;
  const reach = 10 + flat * 15;
  const arrow = flat > 0.08 ? `<path d="M0 10V${reach.toFixed(1)}M-2.6 ${(reach - 3.6).toFixed(1)}L0 ${reach.toFixed(1)}L2.6 ${(reach - 3.6).toFixed(1)}" class="mh-aim"/>` : "";
  return `<g transform="rotate(${(-heading).toFixed(2)})">${arrow}${bodyOf(type)}</g>`;
}

/** Bar in drawing units: length to scale, one field per segment the DMX mode can address. */
export function barSymbol({length, segments = 0, cells = null, color = null, rotation = 0, thickness = 10, direction = null}) {
  const half = length / 2;
  const flat = direction ? Math.hypot(direction[0], direction[2]) : 0;
  const reach = thickness / 2 + 4 + flat * 14;
  const arrow = flat > 0.08 ? `<path d="M0 ${thickness / 2 + 1}V${reach.toFixed(1)}M-2.6 ${(reach - 3.6).toFixed(1)}L0 ${reach.toFixed(1)}L2.6 ${(reach - 3.6).toFixed(1)}" class="mh-aim"/>` : "";
  const count = Math.max(1, segments);
  const gap = length / count > 5 ? 1 : 0;
  const lit = index => cells ? cells[index]?.some(value => value > 3) ? css(cells[index]) : null : color ? css(color) : null;
  // Colours are attributes: the app's content security policy blocks inline styles.
  const fields = Array.from({length: count}, (_, index) => {
    const fill = lit(index);
    return `<rect x="${(-half + length / count * index + gap / 2).toFixed(2)}" y="${(-thickness / 2 + 2).toFixed(2)}" width="${(length / count - gap).toFixed(2)}" height="${(thickness - 4).toFixed(2)}" class="fx-cell${fill ? " is-lit" : ""}"${fill ? ` fill="${fill}"` : ""}/>`;
  }).join("");
  return `<g transform="rotate(${-rotation})">${arrow}<rect x="${-half}" y="${-thickness / 2}" width="${length}" height="${thickness}" rx="1.5" class="fx-body fx-outline"/>${fields}</g>`;
}
