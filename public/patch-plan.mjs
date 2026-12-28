// Where new devices go in a universe and how they are called. Pure, so the preview in the grid and the patch itself always agree.
import {nextAddress} from "./patch-model.mjs";

const prefixes = [[/moving|scanner/, "M"], [/uplight/, "U"], [/bar|strip|tube/, "B"], [/matrix|panel/, "X"], [/blinder/, "BL"], [/strobe/, "ST"], [/profile|follow/, "S"], [/fresnel|halogen$/, "F"], [/hazer|fazer/, "H"], [/fog/, "N"], [/dimmer|pack|channel/, "D"], [/laser/, "L"], [/effect|mirror/, "E"], [/fan/, "V"]];
/** Letter(s) of the short name for a type of device: P for PAR, M for moving head … */
export const prefixOf = (type = "") => prefixes.find(([pattern]) => pattern.test(type))?.[1] ?? "P";
/** First free short name of a type: "P5" when P1 to P4 exist. */
export function freeShort(type, taken) {
  const prefix = prefixOf(type), used = taken.map(name => new RegExp(`^${prefix}(\\d+)$`, "i").exec(name ?? "")?.[1]).filter(Boolean).map(Number);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}
/** Short names for several devices: "F5" goes on with F6, F7; a name without a number gets one when there are more. */
export function shortNames(first, count) {
  const text = first.trim();
  if (!text) return Array(count).fill("");
  const match = /^(.*?)(\d+)$/.exec(text);
  if (!match) return count === 1 ? [text.slice(0, 20)] : Array.from({length: count}, (_, index) => `${text.slice(0, 16)}${index + 1}`);
  const digits = match[2].length;
  return Array.from({length: count}, (_, index) => `${match[1]}${String(Number(match[2]) + index).padStart(match[2][0] === "0" ? digits : 0, "0")}`.slice(0, 20));
}
/** Start addresses of new devices from an address on, each at the next free place; shared ones all at the same. Throws when there is no room. */
export function planStarts(fixtures, {universe, from = 1, footprint, count = 1, shared = false}) {
  if (shared) { if (from + footprint - 1 > 512) throw Error("Das Gerät muss vollständig in das Universum passen."); return Array(count).fill(from); }
  const all = [...fixtures], starts = [];
  for (let index = 0, at = from; index < count; index++) {
    const start = nextAddress(all, universe, footprint, at);
    starts.push(start);
    all.push({universe, start: null, channels: Array.from({length: footprint}, (_, offset) => start + offset)});
    at = start + footprint;
  }
  return starts;
}
