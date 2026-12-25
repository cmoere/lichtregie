// Finds out how a moving head is really mounted: the user sees where the light goes in two known
// positions and names the direction. Pure functions; the output itself runs through the device test.
import {isUpright} from "./moving-head-geometry.mjs";
import {movementAxes} from "./moving-head-aim.mjs";
import {profileChannelHazard} from "./profile-controls.mjs";
import {profileMode} from "./patch-model.mjs";
import {changeLight, newLight, supports} from "./show-model.mjs";

/** Directions on the plan in degrees (0° = audience, 90° = right in the plan). */
export const headings = Object.freeze([[0, "Zum Publikum"], [45, "Publikum, rechts"], [90, "Nach rechts"], [135, "Altar, rechts"], [180, "Zum Altar"], [225, "Altar, links"], [270, "Nach links"], [315, "Publikum, links"]]);
const lean = 45;
const turn = 90;

/** Why the check is not possible for this fixture, or "" . */
export function headCheckProblem(fixture) {
  const {pan, tilt} = movementAxes(fixture);
  if (!profileMode(fixture) || !pan?.channel || !tilt?.channel) return "Dafür braucht das Gerät ein Profil mit Pan und Tilt.";
  if (pan.unclear || tilt.unclear) return "Pan oder Tilt ist im Profil nicht eindeutig beschrieben.";
  if (!pan.range || !tilt.range) return "Trage zuerst den Pan- und Tilt-Bereich aus der Anleitung ein.";
  if (tilt.range < lean * 2 || pan.range < turn * 2) return "Der Bewegungsbereich ist für diese Prüfung zu klein.";
  return "";
}

/**
 * Light for one step, independent of the entered directions: "centre" (pan and tilt in the middle),
 * "lean" (tilt 45° further), "turn" (also pan 90° further), or the shares of an aimed position.
 */
export function headCheckLight(fixture, step) {
  const axes = movementAxes(fixture);
  const shares = typeof step === "object" ? step : {pan: 0.5 + (step === "turn" ? turn / axes.pan.range : 0), tilt: 0.5 + (step === "centre" ? 0 : lean / axes.tilt.range)};
  const light = changeLight(newLight(), fixture, {level: 40, ...(supports(fixture, "color") ? {color: "#ffffff"} : {})});
  light.values ||= {};
  for (const key of ["pan", "tilt"]) {
    const axis = axes[key];
    const raw = Math.round(axis.min + Math.min(1, Math.max(0, shares[key])) * (axis.max - axis.min));
    if (profileChannelHazard(axis.channel, raw)) throw Error("Diese Position ist im Geräteprofil gesperrt.");
    light.values[axis.channelId] = raw;
    light[key] = shares[key] * 100;
  }
  // White light at reduced brightness, also on heads whose rings are patched as single pixels.
  const mode = profileMode(fixture);
  const dimmed = mode.channels.some(channel => channel.function === "dimmer" && !channel.pixel);
  for (const channel of mode.channels) {
    if (channel.ranges.length || (channel.function !== "dimmer" && !["red", "green", "blue", "white"].includes(channel.function)) || (channel.function === "dimmer" && !channel.pixel)) continue;
    const low = (channel.min ?? 0) * (channel.fine ? 256 : 1), high = (channel.max ?? 255) * (channel.fine ? 256 : 1) + (channel.fine ? 255 : 0);
    const raw = Math.round(low + (high - low) * (dimmed ? 1 : 0.4));
    if (!profileChannelHazard(channel, raw)) light.values[channel.id] = raw;
  }
  // Only a documented "open" range opens the shutter; nothing is guessed.
  for (const channel of mode.channels) {
    const open = channel.pixel ? null : channel.ranges.find(range => range.function === "shutter-open");
    if (open && !profileChannelHazard(channel, open.min)) light.values[channel.id] = open.min * (channel.fine ? 256 : 1);
  }
  return light;
}

const shortest = angle => ((angle + 180) % 360 + 360) % 360 - 180;

/**
 * first/second: headings seen after "lean" and "turn". Returns {ok, rotation, invertPan} or
 * {ok: false, message, panRange?}. Turning the base by 180° and reversing tilt look the same, so
 * tilt always counts as normal and the basic orientation takes the direction that was seen.
 */
export function solveHead(fixture, first, second) {
  const moved = shortest(second - first);
  if (Math.abs(moved) === turn) {
    // Hanging heads turn the other way round when seen from above.
    const expected = isUpright(fixture.mount) ? -turn : turn;
    return {ok: true, rotation: first, invertPan: moved !== expected};
  }
  if (moved === 0) return {ok: false, message: "Der Kopf hat sich beim Drehen nicht bewegt. Prüfe Adresse und DMX-Modus und ob Pan am Gerät gesperrt ist."};
  const range = Math.round(movementAxes(fixture).pan.range * Math.abs(moved) / turn);
  return {ok: false, panRange: range, message: `Der Kopf hat sich um etwa ${Math.abs(moved)}° statt 90° gedreht. Vielleicht ist der Pan-Bereich falsch eingetragen. Dazu würden ${range}° passen. Vergleiche das mit der Anleitung.`};
}
