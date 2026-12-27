// Small building blocks for the bodies: rods, discs, arches, wheels, animals. Everything has one colour, so nothing here
// asks for a material.
import {ball, box, limb, plate, ring, tube} from "./solid.mjs";

export const t = "plain", rad = Math.PI / 180;
export const row = (count, make) => Array.from({length: count}, (_, index) => make(index, index - (count - 1) / 2)).flat();
export const around = (count, make) => row(count, index => make(index / count * Math.PI * 2, index));
export const pair = make => [-1, 1].flatMap(make);
export const four = (x, z, make) => [[-x, -z], [x, -z], [-x, z], [x, z]].flatMap(([a, b]) => make(a, b));
/** Another version of an object. */
export const of = (first, more = {}) => ({of: first, ...more});
/** Bar of one thickness through points [x, y, z]. */
export const rod = (r, ...points) => limb(t, ...points.map(([x, y, z = 0]) => [x, y, z, r]));
export const upright = (r, h, place = [0, 0, 0], seg = 18) => tube(r, r, h, place, t, {seg});
export const disc = (r, h, y = 0, seg = 28) => tube(r, r, h, [0, y, 0], t, {seg});
export const post = (x, h, r = .02) => rod(r, [x, 0], [x, h]);
/** Round plate that faces the audience. */
export const facing = (r, deep, place, seg = 26) => tube(r, r, deep, place, t, {rot: [90, 0, 0], seg});
export const level = (r, thick, place, options = {}) => ring(r, thick, place, t, {rot: [90, 0, 0], seg: 30, ...options});
export const arch = (w, h) => [[-w / 2, 0], [w / 2, 0], ...Array.from({length: 13}, (_, step) => { const way = step / 12 * Math.PI; return [Math.cos(way) * w / 2, h - w / 2 + Math.sin(way) * w / 2]; })];
export const pointed = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h * .62], [w * .38, h * .78], [w * .2, h * .92], [0, h], [-w * .2, h * .92], [-w * .38, h * .78], [-w / 2, h * .62]];
export const round = (r, count = 28, flat = 1) => Array.from({length: count}, (_, step) => { const way = step / count * Math.PI * 2; return [Math.cos(way) * r, Math.sin(way) * r * flat]; });
export const legs = (w, d, h, r) => four(w / 2, d / 2, (x, z) => tube(r, r, h, [x, 0, z], t, {seg: 8}));
export const table = (w, d, h, r = .026) => [box(w, .04, d, [0, h - .04, 0], t), ...legs(w - .12, d - .12, h - .04, r), ...pair(side => box(w - .16, .06, .02, [0, h - .1, side * (d / 2 - .07)], t))];
/** Stand with three feet. */
export const feet = (r, h, spread = .22) => [upright(r, h, [0, .03, 0], 10), ...[0, 120, 240].map(way => rod(r * .9, [0, .16], [Math.sin(way * rad) * spread, .01, Math.cos(way * rad) * spread]))];
export const tyre = (r, x, z, w = .12) => [tube(r, r, w, [x, r, z - w / 2], t, {rot: [90, 0, 0], seg: 20}), tube(r * .55, r * .55, w + .02, [x, r, z - w / 2 - .01], t, {rot: [90, 0, 0], seg: 14})];
export const panes = (count, w, h, y, z, step, x = 0) => row(count, (_, at) => box(w, h, .014, [x + at * step, y, z], t));
/** Adds parts of growing height: make(index, height so far) → [parts, height]. */
export const pile = (list, make) => { let top = 0; return list.flatMap((entry, index) => { const [parts, high] = make(entry, top, index); top += high; return parts; }); };
/** Arms of a person: left elbow, left hand, right elbow, right hand. */
export const arms = {
  up: [[-.34, 1.62, .04], [-.42, 1.92, .06], [.34, 1.62, .04], [.42, 1.92, .06]], wave: [[-.265, 1.13, -.01], [-.25, .88, .06], [.36, 1.44, .04], [.44, 1.72, .06]], hips: [[-.4, 1.16, -.04], [-.18, 1, .06], [.4, 1.16, -.04], [.18, 1, .06]],
  folded: [[-.27, 1.12, .08], [.08, 1.2, .16], [.27, 1.12, .08], [-.08, 1.16, .17]], wide: [[-.42, 1.36, 0], [-.68, 1.38, .02], [.42, 1.36, 0], [.68, 1.38, .02]], mic: [[-.27, 1.13, .02], [-.27, .9, .1], [.29, 1.2, .14], [.1, 1.47, .2]],
  book: [[-.24, 1.14, .1], [-.09, 1.14, .24], [.24, 1.14, .1], [.09, 1.14, .24]], desk: [[-.3, 1.12, .12], [-.22, .98, .36], [.3, 1.12, .12], [.24, .98, .36]]
};
/** Animal on four legs, looking to the right. */
export function beast({long = .8, high = .8, girth = .2, neck = [.2, .3], head = .1, nose = .16, leg = .04, tail = [.2, -.3], ears = .08}) {
  const l = long / 2, belly = high - girth * .7, hx = l * .9 + neck[0], hy = belly + girth * .3 + neck[1];
  return [ball(l * 1.08, girth, girth * .86, [0, belly, 0], t), limb(t, [l * .72, belly + girth * .25, 0, girth * .62], [hx - head * .3, hy - head * .3, 0, head * .8]), limb(t, [hx, hy, 0, head], [hx + nose, hy - nose * .4, 0, head * .62]),
    ...pair(side => limb(t, [hx - head * .4, hy + head * .7, side * head * .55, ears * .4], [hx - head * .5, hy + head * .7 + ears, side * head * .8, ears * .16])), limb(t, [-l * .95, belly + girth * .4, 0, .025], [-l - tail[0], belly + girth * .4 + tail[1], 0, .02]),
    ...four(l * .7, girth * .5, (x, z) => limb(t, [x, belly - girth * .2, z, leg * 1.4], [x + (x > 0 ? .02 : -.02), belly * .5, z, leg], [x, .04, z, leg * 1.05]))];
}
export const horns = (hx, hy, points, r = .02) => pair(side => limb(t, ...points.map(([x, y, z], index) => [hx + x, hy + y, side * z, r * (1 - index / points.length * .7)])));
export const wings = (place, tilt = -18) => pair(side => plate(t, [[0, .1], [.18, .42], [.5, .62], [.62, .5], [.52, .1], [.36, -.28], [.16, -.5], [.05, -.3]].map(([x, y]) => [x * side, y]), .03, [side * place[0], place[1], place[2]], {rot: [0, side * tilt, 0]}));
