// People and things for the stage: pictures of their bodies, seen from the front, in one colour with light and shade.
import {models} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";
import {modelCanvas} from "./model-picture.mjs";

/** Width : height of the first figures. Projects store sizes made with them, so they stay as they are. */
const firstRatios = {singer: .5, vocalist: .52, guitar: .82, acoustic: .72, bass: .9, drums: 1.12, keys: .95, person: .42, speech: .62, dancer: .8, choir: 1.35, violin: .6, dj: 1.1, kit: 1.12, piano: 1.4, keyboard: 1.5, micstand: .4, amp: 1.1, notes: .6, speaker: .62, subwoofer: 1, linearray: .75, topstand: .42, monitor: 1.7, screen: 1.6, camera: .7, desk: .7, cross: .62, altar: 1.6, table: 1.8, chairs: 2.4, plant: .75, tree: .7, carpet: 6, cable: 6, curtain: 1.3};
/** Seen from the front these would only be a line, so they are seen a little from above. */
const lying = new Set(["carpet", "carpetround", "carpetrunner", "cable", "cablelong", "pond"]), lean = 15;
const seenHigh = ([, h, d]) => h * Math.cos(lean * Math.PI / 180) + d * Math.sin(lean * Math.PI / 180);

/** Everything that can stand on the stage. of: another version of that object. */
export const figures = Object.freeze(Object.fromEntries(Object.entries(models).map(([key, {name, group, words, of}]) => {
  const size = modelSizes[key], [w, h] = size, flat = lying.has(key), ratio = firstRatios[key] ?? w / (flat ? seenHigh(size) : h);
  return [key, Object.freeze({name, group, words, of, ratio, tall: flat ? w / ratio : h, lying: flat})];
})));

const cache = new Map();
/** Sizes of the pictures go in steps, so that zooming does not draw every body anew each time. */
const step = value => Math.max(12, Math.min(900, Math.round(1.18 ** Math.ceil(Math.log(Math.max(1, value)) / Math.log(1.18)))));
/**
 * Picture of a figure for a box of width × height points; it is drawn into that box. The body keeps its proportions and
 * stands at the bottom; a box changed by hand stretches it. People never get stretched.
 */
export function figure(name, width, height, color = null) {
  const key = figures[name] ? name : "person", entry = figures[key], h = step(height), w = Math.max(4, Math.round(h * width / Math.max(1, height))), id = `${key}|${w}|${h}|${color ?? ""}`;
  if (cache.has(id)) return cache.get(id);
  const stretch = entry.group === "people" ? 1 : w / h / entry.ratio, canvas = modelCanvas(key, w, h, {color, pitch: entry.lying ? lean : 0, keep: !entry.lying, stretch, fine: 1});
  if (cache.size > 400) cache.clear();
  cache.set(id, canvas);
  return canvas;
}
/** Picture for lists and the choice of versions: turned a little, so that the shape can be seen. */
export function figureTile(key, width, height) {
  const entry = figures[key], h = Math.min(height, width / Math.min(entry.lying ? 1.8 : 3, Math.max(.4, entry.ratio)) * 1.1);
  const canvas = modelCanvas(key, width, h, {turn: -24, ...(entry.lying ? {pitch: 32} : {}), keep: true, fine: 2});
  Object.assign(canvas.style, {width: `${width}px`, height: `${h}px`});
  return canvas;
}

/** Truss between two points: two tubes with the zigzag between them and a plate at both ends. */
export function truss(context, points, thick) {
  const half = thick / 2;
  context.lineCap = "round";
  const line = [];
  for (let index = 1; index < points.length; index++) {
    const [ax, ay] = points[index - 1], [bx, by] = points[index], long = Math.hypot(bx - ax, by - ay);
    if (long < .01) continue;
    const nx = -(by - ay) / long, ny = (bx - ax) / long;
    if (!line.length) line.push([ax, ay, nx, ny]);
    line.push([bx, by, nx, ny]);
  }
  if (line.length < 2) return;
  // Corners share the direction of both parts, so the tubes meet.
  for (let index = 1; index < line.length - 1; index++) { const [, , nx, ny] = line[index], next = line[index + 1], x = nx + next[2], y = ny + next[3], long = Math.hypot(x, y) || 1; line[index] = [line[index][0], line[index][1], x / long, y / long]; }
  // A soft field between the tubes gives the truss a body.
  const alpha = context.globalAlpha;
  context.globalAlpha = alpha * .16;
  context.beginPath();
  line.forEach(([x, y, nx, ny], index) => context[index ? "lineTo" : "moveTo"](x + nx * half, y + ny * half));
  [...line].reverse().forEach(([x, y, nx, ny]) => context.lineTo(x - nx * half, y - ny * half));
  context.fillStyle = context.strokeStyle; context.fill();
  context.globalAlpha = alpha;
  // Zigzag: evenly spread over the whole length, no matter how many parts the line has.
  const lengths = [0];
  for (let index = 1; index < line.length; index++) lengths.push(lengths[index - 1] + Math.hypot(line[index][0] - line[index - 1][0], line[index][1] - line[index - 1][1]));
  const total = lengths.at(-1), count = Math.max(2, Math.round(total / thick / 2) * 2);
  context.lineWidth = Math.max(.7, thick * .1);
  context.beginPath();
  for (let step = 0, part = 1; step <= count; step++) {
    const at = total * step / count;
    while (part < line.length - 1 && lengths[part] < at) part++;
    const share = (at - lengths[part - 1]) / Math.max(.001, lengths[part] - lengths[part - 1]), [ax, ay, anx, any] = line[part - 1], [bx, by, bnx, bny] = line[part], side = step % 2 ? 1 : -1;
    context[step ? "lineTo" : "moveTo"](ax + (bx - ax) * share + (anx + (bnx - anx) * share) * half * side, ay + (by - ay) * share + (any + (bny - any) * share) * half * side);
  }
  context.stroke();
  context.lineWidth = Math.max(1, thick * .17);
  for (const side of [-1, 1]) { context.beginPath(); line.forEach(([x, y, nx, ny], index) => context[index ? "lineTo" : "moveTo"](x + nx * half * side, y + ny * half * side)); context.stroke(); }
  for (const [x, y, nx, ny] of [line[0], line.at(-1)]) { context.beginPath(); context.moveTo(x + nx * half, y + ny * half); context.lineTo(x - nx * half, y - ny * half); context.stroke(); }
}
