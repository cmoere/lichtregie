// Simple solid shapes for the objects on the stage, as plain triangles in metres: x to the right, y up, z to the audience.
// No 3D library here: the same triangles become the bodies of the 3D view and the drawings of the flat preview.
const degree = Math.PI / 180, circle = Math.PI * 2;

/* A part is {type, tone, …}. Its place [x, y, z] is the middle of its lower side (box, tube, lathe, plate) or its centre
   (ball, ring); rot turns it around that place, in degrees around x, y and z. */
export const box = (w, h, d, place, tone, options = {}) => ({type: "box", w, h, d, place, tone, ...options});
export const tube = (top, bottom, h, place, tone, options = {}) => ({type: "lathe", profile: [[0, 0], [bottom, 0], [top, h], [0, h]], sharp: true, place, tone, ...options});
export const ball = (rx, ry, rz, place, tone, options = {}) => ({type: "ball", rx, ry, rz, place, tone, ...options});
/** Chain of [x, y, z, radius]: arms, legs, stands, cables. */
export const limb = (tone, ...chain) => ({type: "limb", chain, tone, place: [0, 0, 0]});
/** Profile [[radius, height], …] turned around the vertical. */
export const lathe = (tone, profile, place, options = {}) => ({type: "lathe", profile, place, tone, ...options});
/** Flat shape [[x, y], …] with a thickness. */
export const plate = (tone, points, depth, place, options = {}) => ({type: "plate", points, depth, place, tone, ...options});
export const ring = (radius, thick, place, tone, options = {}) => ({type: "ring", radius, thick, place, tone, ...options});
/** Moves a group of parts: turned around the vertical, scaled, shifted. */
export const moved = (parts, shift = [0, 0, 0], turn = 0, scale = 1) => parts.map(part => ({...part, moves: [...(part.moves ?? []), {shift, turn, scale}]}));

const turned = ([x, y, z], [ax = 0, ay = 0, az = 0]) => {
  let c = Math.cos(ax * degree), s = Math.sin(ax * degree); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ay * degree); s = Math.sin(ay * degree); [x, z] = [x * c + z * s, z * c - x * s];
  c = Math.cos(az * degree); s = Math.sin(az * degree);
  return [x * c - y * s, x * s + y * c, z];
};
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const long = Math.hypot(...v) || 1; return [v[0] / long, v[1] / long, v[2] / long]; };

/** Cells of a part: each is convex and has points, normals and triangles. */
function cells(part) {
  const list = [], cell = () => { const made = {points: [], normals: [], faces: []}; list.push(made); return made; };
  const quad = (made, a, b, c, d) => made.faces.push([a, b, c], [a, c, d]);
  /** Bands of points around an axis; every band is a cell of its own, so that hollow outlines stay hollow. */
  const bands = (rows, count, closed = true) => {
    for (let row = 1; row < rows.length; row++) {
      const made = cell();
      for (const side of [rows[row - 1], rows[row]]) for (let step = 0; step <= count; step++) { const {point, normal} = side(step, row); made.points.push(point); made.normals.push(normal); }
      for (let step = 0; step < count; step++) quad(made, step, step + 1, count + 2 + step, count + 1 + step);
      if (!closed) made.open = true;
    }
  };
  if (part.type === "box") {
    const made = cell(), {w, h, d, top = 1, topD = top} = part, at = (x, y, z) => [x * w / 2 * (y ? top : 1), y * h, z * d / 2 * (y ? topD : 1)];
    for (const [a, b, c, e] of [[[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]]) {
      const from = made.points.length, face = [a, b, c, e].map(corner => at(...corner)), normal = unit(cross(minus(face[1], face[0]), minus(face[3], face[0])));
      made.points.push(...face); made.normals.push(normal, normal, normal, normal); quad(made, from, from + 1, from + 2, from + 3);
    }
  } else if (part.type === "ball") {
    const across = part.seg ?? 16, down = Math.max(6, across / 2 | 0), made = cell(), {rx, ry, rz} = part, from = part.half ? 0 : -Math.PI / 2;
    for (let row = 0; row <= down; row++) for (let step = 0; step <= across; step++) {
      const lift = from + (Math.PI / 2 - from) * row / down, way = circle * step / across, v = [Math.cos(lift) * Math.sin(way), Math.sin(lift), Math.cos(lift) * Math.cos(way)];
      made.points.push([v[0] * rx, v[1] * ry, v[2] * rz]); made.normals.push(unit([v[0] / rx, v[1] / ry, v[2] / rz]));
    }
    for (let row = 0; row < down; row++) for (let step = 0; step < across; step++) { const a = row * (across + 1) + step; quad(made, a, a + 1, a + across + 2, a + across + 1); }
  } else if (part.type === "lathe") {
    const count = part.seg ?? 18, {profile, sz = 1, sharp = false} = part;
    const slope = index => { const [r0, y0] = profile[index - 1], [r1, y1] = profile[index], long = Math.hypot(r1 - r0, y1 - y0) || 1; return [(y1 - y0) / long, (r0 - r1) / long]; };
    for (let index = 1; index < profile.length; index++) {
      const flat = slope(index), near = at => { if (sharp) return flat; const other = at === index ? index + 1 : index - 1; if (other < 1 || other >= profile.length) return flat; const beside = slope(other); return flat[0] * beside[0] + flat[1] * beside[1] < .55 ? flat : [flat[0] + beside[0], flat[1] + beside[1]]; };
      bands([index - 1, index].map(at => step => { const way = circle * step / count, [r, y] = profile[at], [out, up] = near(at); return {point: [Math.sin(way) * r, y, Math.cos(way) * r * sz], normal: unit([Math.sin(way) * out, up, Math.cos(way) * out / sz])}; }), count);
    }
  } else if (part.type === "limb") {
    const count = part.seg ?? 10;
    part.chain.forEach((node, index) => {
      const [x, y, z, r] = node;
      for (const made of cells({type: "ball", rx: r, ry: r, rz: r, seg: count})) list.push({...made, points: made.points.map(point => [point[0] + x, point[1] + y, point[2] + z])});
      const next = part.chain[index + 1];
      if (!next) return;
      const way = unit(minus(next, node)), side = unit(Math.abs(way[1]) > .9 ? cross(way, [1, 0, 0]) : cross(way, [0, 1, 0])), other = cross(way, side);
      const lean = (r - next[3]) / (Math.hypot(...minus(next, node)) || 1);
      bands([node, next].map(([cx, cy, cz, radius]) => step => { const angle = circle * step / count, out = [0, 1, 2].map(axis => side[axis] * Math.cos(angle) + other[axis] * Math.sin(angle)); return {point: [cx + out[0] * radius, cy + out[1] * radius, cz + out[2] * radius], normal: unit(out.map((value, axis) => value + way[axis] * lean))}; }), count);
    });
  } else if (part.type === "ring") {
    const {radius, thick, from = 0, to = 360, seg = 28} = part, count = Math.max(4, Math.round(seg * (to - from) / 360)), around = 8;
    for (let index = 0; index < count; index++) bands([index, index + 1].map(at => step => { const way = (from + (to - from) * at / count) * degree, turn = -circle * step / around, out = Math.cos(turn); return {point: [Math.cos(way) * (radius + out * thick), Math.sin(way) * (radius + out * thick), Math.sin(turn) * thick], normal: [Math.cos(way) * out, Math.sin(way) * out, Math.sin(turn)]}; }), around);
  } else if (part.type === "plate") {
    const area = part.points.reduce((sum, [x, y], index) => { const [nx, ny] = part.points[(index + 1) % part.points.length]; return sum + x * ny - nx * y; }, 0), outline = area < 0 ? [...part.points].reverse() : part.points, half = part.depth / 2;
    for (const corners of triangles(outline)) for (const face of [1, -1]) {
      const made = cell();
      for (const index of corners) { made.points.push([...outline[index], half * face]); made.normals.push([0, 0, face]); }
      made.faces.push(face > 0 ? [0, 1, 2] : [0, 2, 1]);
    }
    const rim = cell();
    rim.rim = true;
    outline.forEach((a, index) => {
      const b = outline[(index + 1) % outline.length], normal = unit([b[1] - a[1], a[0] - b[0], 0]), from = rim.points.length;
      rim.points.push([...a, half], [...a, -half], [...b, -half], [...b, half]); rim.normals.push(normal, normal, normal, normal); quad(rim, from, from + 1, from + 2, from + 3);
    });
  }
  return list;
}
/** Triangles of a simple outline (counter-clockwise), by cutting off ears. */
function triangles(outline) {
  const left = outline.map((_, index) => index), out = [], side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; left.length > 3 && guard < 2000; guard++) {
    const at = left.findIndex((_, index) => {
      const [a, b, c] = [-1, 0, 1].map(by => outline[left[(index + by + left.length) % left.length]]);
      return side(a, b, c) > 1e-12 && !left.some(other => { const p = outline[other]; return p !== a && p !== b && p !== c && side(a, b, p) >= 0 && side(b, c, p) >= 0 && side(c, a, p) >= 0; });
    }), index = at < 0 ? 0 : at;
    out.push([-1, 0, 1].map(by => left[(index + by + left.length) % left.length]));
    left.splice(index, 1);
  }
  if (left.length === 3) out.push(left);
  return out;
}

/** Everything of a list of parts at its place: [{tone, cells: [{points, normals, faces}]}]. */
export function solidOf(parts) {
  return parts.map(part => {
    const place = point => { let next = part.rot ? turned(point, part.rot) : point; next = [next[0] + part.place[0], next[1] + part.place[1], next[2] + part.place[2]]; for (const {shift, turn, scale} of part.moves ?? []) { next = turned(next.map(value => value * scale), [0, turn, 0]); next = [next[0] + shift[0], next[1] + shift[1], next[2] + shift[2]]; } return next; };
    const way = normal => { let next = part.rot ? turned(normal, part.rot) : normal; for (const {turn} of part.moves ?? []) next = turned(next, [0, turn, 0]); return next; };
    return {tone: part.tone, cells: cells(part).map(cell => ({points: cell.points.map(place), normals: cell.normals.map(way), faces: cell.faces, rim: cell.rim === true}))};
  });
}
/** Outer corners of a cloud of points, for outlines. */
export function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = list => { const out = []; for (const point of list) { while (out.length > 1 && side(out.at(-2), out.at(-1), point) <= 1e-9) out.pop(); out.push(point); } out.pop(); return out; };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}
/** Size of a solid: {min, max, size}. */
export function boundsOf(solid) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const {cells: list} of solid) for (const {points} of list) for (const point of points) for (let axis = 0; axis < 3; axis++) { if (point[axis] < min[axis]) min[axis] = point[axis]; if (point[axis] > max[axis]) max[axis] = point[axis]; }
  return {min, max, size: max.map((value, axis) => value - min[axis])};
}
