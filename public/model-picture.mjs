// Pictures of the bodies: from the front for the flat preview, a little turned for the lists. One colour with light and
// shade; the triangles are drawn here point by point, so no 3D library is needed and the pictures also work on the website.
import {plainColor, solid} from "./desk-models.mjs";

const degree = Math.PI / 180;

/** Outer size of the picture of a body, in metres: {ratio, tall}. */
function frame(key, turn, pitch) {
  const {parts} = solid(key), ct = Math.cos(turn), st = Math.sin(turn), cp = Math.cos(pitch), sp = Math.sin(pitch);
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const {cells} of parts) for (const {points} of cells) for (const [x, y, z] of points) {
    const u = x * ct + z * st, depth = z * ct - x * st, v = y * cp - depth * sp;
    if (u < left) left = u; if (u > right) right = u; if (v < low) low = v; if (v > high) high = v;
  }
  return {left, right, low, high};
}
/** Seen a little from above, but never so far that the picture gets much taller than the thing. */
export function pitchOf(key) { const {size: [, h, d]} = solid(key); return Math.asin(Math.min(.24, .16 * h / Math.max(.01, d))); }

/**
 * Pure picture: {width, height, data (RGBA)}. turn and pitch in degrees; keep: same proportions (times stretch in the width), standing at the bottom,
 * otherwise the body fills the picture.
 */
export function renderModel(key, width, height, {color = null, turn = 0, pitch = null, keep = false, stretch = 1, fine = 2} = {}) {
  const W = Math.max(4, Math.round(width * fine)), H = Math.max(4, Math.round(height * fine)), way = turn * degree, lean = pitch === null ? pitchOf(key) : pitch * degree;
  const {left, right, low, high} = frame(key, way, lean), {parts} = solid(key), ct = Math.cos(way), st = Math.sin(way), cp = Math.cos(lean), sp = Math.sin(lean);
  const pad = fine * .75, wide = Math.max(.001, right - left), tall = Math.max(.001, high - low);
  let sx = (W - pad * 2) / wide, sy = (H - pad * 2) / tall;
  if (keep) { sy = Math.min(sx / stretch, sy); sx = sy * stretch; }
  const ox = W / 2 - (left + right) / 2 * sx, oy = H - pad + low * sy, size = W * H, tone = [1, 3, 5].map(at => parseInt((color ?? plainColor).slice(at, at + 2), 16));
  const bright = new Float32Array(size), near = new Float32Array(size).fill(-Infinity), owner = new Uint16Array(size);
  parts.forEach((part, index) => {
    for (const {points, normals, faces} of part.cells) {
      const placed = points.map(([x, y, z]) => { const depth = z * ct - x * st; return [(x * ct + z * st) * sx + ox, oy - (y * cp - depth * sp) * sy, depth * cp + y * sp]; });
      const lit = normals.map(([x, y, z]) => {
        let a = x * ct + z * st; const deep = z * ct - x * st;
        let up = y * cp - deep * sp, front = deep * cp + y * sp;
        if (front < 0) { a = -a; up = -up; front = -front; }
        return .34 + Math.max(0, a * -.42 + up * .58 + front * .7) * .7 + Math.max(0, a * .75 + front * .3) * .14;
      });
      for (const [i, j, k] of faces) {
        const [ax, ay, az] = placed[i], [bx, by, bz] = placed[j], [cx, cy, cz] = placed[k], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(area) < 1e-6) continue;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + .5, py = y + .5, wb = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area, wc = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area, wa = 1 - wb - wc;
          if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
          const depth = az * wa + bz * wb + cz * wc, at = y * W + x;
          if (depth <= near[at]) continue;
          near[at] = depth; owner[at] = index + 1; bright[at] = lit[i] * wa + lit[j] * wb + lit[k] * wc;
        }
      }
    }
  });
  // Thin darker lines where one part ends in front of another: with one colour they show the single parts.
  const data = new Uint8ClampedArray(size * 4), step = Math.max(.012, tall * .012);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = y * W + x;
    if (!owner[at]) continue;
    let dim = 1;
    for (const other of [x ? at - 1 : -1, x < W - 1 ? at + 1 : -1, y ? at - W : -1, y < H - 1 ? at + W : -1]) {
      if (other < 0 || !owner[other] || owner[other] === owner[at]) continue;
      dim = Math.min(dim, near[other] - near[at] > step ? .55 : .78);
    }
    for (let part = 0; part < 3; part++) data[at * 4 + part] = tone[part] * bright[at] * dim;
    data[at * 4 + 3] = 255;
  }
  return {width: W, height: H, data};
}
/** Width : height of the picture of a body. */
export function pictureRatio(key, {turn = 0, pitch = null} = {}) { const {left, right, low, high} = frame(key, turn * degree, pitch === null ? pitchOf(key) : pitch * degree); return (right - left) / Math.max(.001, high - low); }

/** The picture as a canvas, smooth at its edges. */
export function modelCanvas(key, width, height, options = {}) {
  const picture = renderModel(key, width, height, options), full = document.createElement("canvas"), canvas = document.createElement("canvas");
  full.width = picture.width; full.height = picture.height;
  full.getContext("2d").putImageData(new ImageData(picture.data, picture.width, picture.height), 0, 0);
  canvas.width = Math.max(2, Math.round(width)); canvas.height = Math.max(2, Math.round(height));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(full, 0, 0, canvas.width, canvas.height);
  return canvas;
}
