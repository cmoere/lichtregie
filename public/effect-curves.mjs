/* Curves and movement paths of effects. Pure functions, no page needed.
   Curve: {points: [[x, y], …] with x and y 0..1, bends: [true = curved, false = straight] for every
   segment}. It repeats after x = 1. Path: points [pan, tilt] in -1..1, always closed. */

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const frac = value => value - Math.floor(value);
const round = value => Math.round(value * 1e4) / 1e4 + 0; // + 0: no negative zero

const wave = Array.from({length: 9}, (_, step) => [step / 8, round((1 - Math.cos(step / 4 * Math.PI)) / 2)]);
const make = (name, points, bend = false) => ({name, points, bends: points.slice(1).map((_, index) => Array.isArray(bend) ? bend[index] : bend)});
/** Curves for fades: from nothing to everything. */
export const fadeTemplates = Object.freeze({
  soft: make("Weich", [[0, 0], [1, 1]], true),
  straight: make("Gerade", [[0, 0], [1, 1]]),
  early: make("Erst schnell, dann langsam", [[0, 0], [.3, .8], [1, 1]], true),
  late: make("Erst langsam, dann schnell", [[0, 0], [.7, .2], [1, 1]], true),
  steps: make("Mit Pause in der Mitte", [[0, 0], [.35, .5], [.65, .5], [1, 1]], true),
  overshoot: make("Mit kurzem Aufblitzen", [[0, 0], [.12, 1], [.25, .15], [1, 1]])
});
export const curveTemplates = Object.freeze({
  sine: make("Sinus", wave, true),
  triangle: make("Dreieck", [[0, 0], [.5, 1], [1, 0]]),
  up: make("Sägezahn steigend", [[0, 0], [1, 1]]),
  down: make("Sägezahn fallend", [[0, 1], [1, 0]]),
  square: make("Rechteck", [[0, 1], [.5, 1], [.5, 0], [1, 0]]),
  pulse: make("Kurzer Puls", [[0, 1], [.2, 1], [.2, 0], [1, 0]]),
  gap: make("Kurze Lücke", [[0, 0], [.2, 0], [.2, 1], [1, 1]]),
  double: make("Doppelpuls", [[0, 1], [.12, 1], [.12, 0], [.24, 0], [.24, 1], [.36, 1], [.36, 0], [1, 0]]),
  trapeze: make("Trapez", [[0, 0], [.2, 1], [.5, 1], [.7, 0], [1, 0]]),
  soft: make("Weiches Trapez", [[0, 0], [.25, 1], [.5, 1], [.75, 0], [1, 0]], [true, false, true, false]),
  bump: make("Welle mit Pause", [[0, 0], [.125, .5], [.25, 1], [.375, .5], [.5, 0], [1, 0]], [true, true, true, true, false]),
  attack: make("Schnell an, langsam aus", [[0, 0], [.08, 1], [.3, .45], [.6, .12], [1, 0]], [false, true, true, true]),
  swell: make("Langsam an, schnell aus", [[0, 0], [.4, .12], [.7, .45], [.92, 1], [1, 0]], [true, true, true, false]),
  heart: make("Herzschlag", [[0, .1], [.08, 1], [.18, .2], [.28, .75], [.42, .1], [1, .1]], [true, true, true, true, false]),
  stairs: make("Treppe", [[0, 0], [.25, 0], [.25, .33], [.5, .33], [.5, .66], [.75, .66], [.75, 1], [1, 1]]),
  waves: make("Zwei Wellen", [[0, 0], [.125, .3], [.25, .6], [.375, .3], [.5, 0], [.625, .5], [.75, 1], [.875, .5], [1, 0]], true),
  lightning: make("Blitzen", [[0, 1], [.04, 1], [.04, 0], [.1, 0], [.1, .7], [.14, .7], [.14, 0], [.55, 0], [.55, .4], [.58, .4], [.58, 0], [1, 0]]),
  full: make("Gleichbleibend", [[0, 1], [1, 1]])
});
export const copyCurve = curve => ({points: curve.points.map(point => [...point]), bends: [...curve.bends]});

/** Valid curve from a file or the editor: 2 to 64 points from 0 to 1, sorted; null if there is none. */
export function normalizeCurve(input) {
  if (!Array.isArray(input?.points)) return null;
  const points = input.points.filter(point => Array.isArray(point) && point.length === 2 && point.every(value => Number.isFinite(Number(value))))
    .slice(0, 64).map(([x, y]) => [clamp(Number(x)), clamp(Number(y))]);
  if (points.length < 2) return null;
  for (let index = 1; index < points.length; index++) if (points[index][0] < points[index - 1][0]) points[index][0] = points[index - 1][0];
  points[0][0] = 0; points.at(-1)[0] = 1;
  return {points, bends: points.slice(1).map((_, index) => input.bends?.[index] === true)};
}

/** Value 0..1 of a curve at position c (repeats every 1). */
export function curveValue(curve, c) {
  const {points, bends} = curve, x = frac(c), last = points.length - 1;
  let at = 0;
  while (at < last - 1 && points[at + 1][0] <= x) at++;
  const [x0, y0] = points[at], [x1, y1] = points[at + 1], width = x1 - x0;
  if (width <= 0) return y1;
  const t = clamp((x - x0) / width);
  if (!bends[at]) return lerp(y0, y1, t);
  // Curved: the slope at a point follows its neighbours, as long as the line goes on curved there.
  const round_ = Math.abs(points[0][1] - points[last][1]) < 1e-3;
  const slope = index => {
    const before = index > 0 ? index - 1 : round_ ? last - 1 : null, after = index < last ? index + 1 : round_ ? 1 : null;
    if (before === null || after === null || !bends[index > 0 ? index - 1 : last - 1] || !bends[index < last ? index : 0]) return 0;
    const left = index > 0 ? points[before][0] : points[before][0] - 1, right = index < last ? points[after][0] : points[after][0] + 1;
    return right > left ? (points[after][1] - points[before][1]) / (right - left) : 0;
  };
  const m0 = slope(at) * width, m1 = slope(at + 1) * width, t2 = t * t, t3 = t2 * t;
  return clamp((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1);
}

/** Curve of values that follow one another; smooth 0..1 is the part of each step that blends into the next value. */
export function stepsCurve(values, smooth = 0) {
  const count = values.length, hold = 1 - clamp(smooth), points = [];
  values.forEach((value, index) => {
    points.push([index / count, value]);
    if (hold > 0) points.push([(index + hold) / count, value]);
  });
  points.push([1, values[0]]);
  return normalizeCurve({points, bends: []});
}

/** Sample of a list of colours at position c (one pass through all of them = 1). */
export function stepAt(count, c, smooth = 0) {
  const place = frac(c) * count, index = Math.min(count - 1, Math.floor(place)), part = place - index, blend = clamp(smooth);
  return {from: index, to: (index + 1) % count, weight: blend > 0 ? clamp((part - (1 - blend)) / blend) : 0};
}

/** Point on a closed Catmull-Rom path through `points` at position t (0..1), the same time for every section. */
export function pathPoint(points, t) {
  if (!points?.length) return [0, 0];
  if (points.length === 1) return points[0];
  const count = points.length, scaled = frac(t) * count, index = Math.floor(scaled), local = scaled - index;
  const p = offset => points[(index + offset + count) % count], [p0, p1, p2, p3] = [p(-1), p(0), p(1), p(2)];
  const t2 = local * local, t3 = t2 * local;
  return [0, 1].map(axis => .5 * (2 * p1[axis] + (-p0[axis] + p2[axis]) * local +
    (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t2 + (-p0[axis] + 3 * p1[axis] - 3 * p2[axis] + p3[axis]) * t3));
}
export const pathKinds = [["even", "Weich, gleiche Zeit je Abschnitt"], ["smooth", "Weich, gleiches Tempo"], ["line", "Gerade Linien"], ["points", "Von Punkt zu Punkt springen"]];
const ways = new WeakMap();
/** Place on a closed path. smooth and line keep the speed, points jumps and waits, even gives every section the same time. */
export function pathAt(points, t, kind = "even") {
  if (!points?.length || points.length === 1 || kind === "even") return pathPoint(points, t);
  const count = points.length;
  if (kind === "points") return points[Math.min(count - 1, Math.floor(frac(t) * count))];
  const mark = kind + points.join(";");
  let way = ways.get(points);
  if (way?.mark !== mark) {
    const parts = kind === "line" ? 1 : 24, places = [];
    for (let step = 0; step <= count * parts; step++) places.push(kind === "line" ? points[step % count] : pathPoint(points, step / (count * parts)));
    const length = [0];
    for (let step = 1; step < places.length; step++) length.push(length[step - 1] + Math.hypot(places[step][0] - places[step - 1][0], places[step][1] - places[step - 1][1]));
    way = {mark, places, length};
    ways.set(points, way);
  }
  const {places, length} = way, goal = frac(t) * length.at(-1);
  if (!length.at(-1)) return points[0];
  let low = 0, high = length.length - 1;
  while (high - low > 1) { const middle = (low + high) >> 1; if (length[middle] <= goal) low = middle; else high = middle; }
  const part = length[high] > length[low] ? (goal - length[low]) / (length[high] - length[low]) : 0;
  return [0, 1].map(axis => lerp(places[low][axis], places[high][axis], part));
}

const ring = (count, make_) => Array.from({length: count}, (_, step) => make_(step / count * Math.PI * 2).map(round));
/** Ready-made movement paths. */
export const pathTemplates = Object.freeze({
  square: {name: "Quadrat", points: [[-1, -1], [1, -1], [1, 1], [-1, 1]]},
  triangle: {name: "Dreieck", points: [[0, -1], [1, 1], [-1, 1]]},
  diamond: {name: "Raute", points: [[0, -1], [1, 0], [0, 1], [-1, 0]]},
  zigzag: {name: "Zickzack", points: [[-1, -1], [-.5, 1], [0, -1], [.5, 1], [1, -1], [.5, 1], [0, -1], [-.5, 1]]},
  arc: {name: "Bogenpendel", points: [[-.9, .2], [-.65, -.45], [0, -.7], [.65, -.45], [.9, .2], [.55, .28], [0, .32], [-.55, .28]]},
  stadium: {name: "Abgerundetes Rechteck", points: [[-.65, -.65], [.65, -.65], [.95, -.3], [.95, .3], [.65, .65], [-.65, .65], [-.95, .3], [-.95, -.3]]},
  line: {name: "Linie", points: [[-1, 0], [1, 0]]},
  circle: {name: "Kreis", kind: "smooth", points: ring(8, a => [Math.cos(a), Math.sin(a)])},
  flower: {name: "Blume", kind: "smooth", points: ring(20, a => { const r = .6 + .4 * Math.cos(a * 5); return [r * Math.cos(a), r * Math.sin(a)]; })},
  star: {name: "Stern", kind: "line", points: ring(10, a => { const r = Math.round(a / Math.PI * 5) % 2 ? .42 : 1; return [r * Math.sin(a), -r * Math.cos(a)]; })},
  spiral: {name: "Schnecke", kind: "smooth", points: [[0, 0], [.22, 0], [0, .35], [-.48, 0], [0, -.62], [.75, 0], [0, .88], [-1, 0], [-.55, .35], [-.2, .15]]},
  bow: {name: "Schleife", kind: "line", points: [[-1, -.7], [1, .7], [1, -.7], [-1, .7]]},
  cross: {name: "Kreuz", kind: "line", points: [[-1, 0], [1, 0], [0, 0], [0, -1], [0, 1], [0, 0]]},
  audience: {name: "Über das Publikum", kind: "smooth", points: [[-1, .3], [-.5, .75], [0, .9], [.5, .75], [1, .3], [.5, .45], [0, .5], [-.5, .45]]},
  search: {name: "Suchscheinwerfer", kind: "smooth", points: [[-.8, .4], [.1, -.5], [.9, .1], [.2, .8], [-.4, -.2], [.6, -.7], [-.9, -.5], [-.1, .3]]},
  jumps: {name: "Zufällige Punkte", kind: "points", points: [[.6, .3], [-.7, .8], [.1, -.4], [-.9, -.2], [.9, .7], [-.2, .1], [.4, -.8], [-.5, .5]]}
});
