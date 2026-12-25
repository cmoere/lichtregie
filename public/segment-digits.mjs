// Reads seven-segment displays (LED or LCD) of DMX fixtures from a photo. Text recognition is
// trained on printed letters and often fails on glowing digits; here every digit is checked
// segment by segment. Pure functions on RGBA pixels; results are suggestions with a confidence.

//      a
//    f   b      bit order: a b c d e f g
//      g
//    e   c
//      d
const patterns = new Map(Object.entries({
  "1111110": "0", "0110000": "1", "1101101": "2", "1111001": "3", "0110011": "4", "1011011": "5", "1011111": "6", "1110000": "7", "1110010": "7",
  "1111111": "8", "1111011": "9", "1110011": "9", "1110111": "A", "0011111": "b", "1001110": "C", "0001101": "c", "0111101": "d", "1001111": "E", "1000111": "F",
  "0110111": "H", "0010111": "h", "0001110": "L", "1100111": "P", "0010101": "n", "0011101": "o", "0000101": "r", "0001111": "t", "0111110": "U", "0000001": "-"
}));

function maps({data, width, height}) {
  const size = width * height;
  const bright = new Uint8Array(size), tint = new Uint8Array(size), dark = new Uint8Array(size);
  for (let index = 0; index < size; index++) {
    const r = data[index * 4], g = data[index * 4 + 1], b = data[index * 4 + 2];
    const high = Math.max(r, g, b);
    bright[index] = high;
    tint[index] = high - Math.min(r, g, b);
    dark[index] = 255 - Math.round(r * 0.3 + g * 0.59 + b * 0.11);
  }
  return [bright, tint, dark];
}

function otsu(values) {
  const histogram = new Uint32Array(256);
  for (const value of values) histogram[value]++;
  let total = 0;
  for (let value = 0; value < 256; value++) total += value * histogram[value];
  let below = 0, sum = 0, best = 0, threshold = 127;
  for (let value = 0; value < 255; value++) {
    below += histogram[value];
    sum += value * histogram[value];
    const above = values.length - below;
    if (!below || !above) continue;
    const spread = below * above * ((sum / below - (total - sum) / above) ** 2);
    if (spread > best) { best = spread; threshold = value; }
  }
  return threshold;
}

/** Sums for fast means of any window. */
function integral(values, width, height) {
  const sum = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) { row += values[y * width + x]; sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + row; }
  }
  return (x1, y1, x2, y2) => sum[y2 * (width + 1) + x2] - sum[y1 * (width + 1) + x2] - sum[y2 * (width + 1) + x1] + sum[y1 * (width + 1) + x1];
}

function* binaries(values, width, height) {
  const base = otsu(values);
  yield values.map(value => value > base ? 1 : 0);
  yield values.map(value => value > base + (255 - base) * 0.45 ? 1 : 0);
  // Uneven light: compare with the surroundings.
  const window = integral(values, width, height);
  const reach = Math.max(12, Math.round(height / 5));
  const local = new Uint8Array(values.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x1 = Math.max(0, x - reach), x2 = Math.min(width, x + reach + 1), y1 = Math.max(0, y - reach), y2 = Math.min(height, y + reach + 1);
    if (values[y * width + x] > window(x1, y1, x2, y2) / ((x2 - x1) * (y2 - y1)) + 26) local[y * width + x] = 1;
  }
  yield local;
}

/** Lit pixels of `mask` grouped by the connected areas of `wide`. */
function blocks(mask, wide, width, height) {
  const seen = new Uint8Array(mask.length);
  const found = [];
  const queue = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!wide[start] || seen[start]) continue;
    let head = 0, tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    const xs = [], ys = [];
    let left = width, right = 0, top = height, bottom = 0;
    while (head < tail) {
      const index = queue[head++];
      const x = index % width, y = (index - x) / width;
      if (mask[index]) { xs.push(x); ys.push(y); left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
      if (x && wide[index - 1] && !seen[index - 1]) { seen[index - 1] = 1; queue[tail++] = index - 1; }
      if (x < width - 1 && wide[index + 1] && !seen[index + 1]) { seen[index + 1] = 1; queue[tail++] = index + 1; }
      if (y && wide[index - width] && !seen[index - width]) { seen[index - width] = 1; queue[tail++] = index - width; }
      if (y < height - 1 && wide[index + width] && !seen[index + width]) { seen[index + width] = 1; queue[tail++] = index + width; }
    }
    const w = right - left + 1, h = bottom - top + 1;
    if (xs.length) found.push({xs, ys, left, right, top, bottom, w, h, cy: (top + bottom) / 2});
  }
  return found;
}

/** Sliding maximum (sign 1) or minimum (sign -1) over 2 × reach + 1 pixels of a line. */
function slide(from, to, start, step, count, reach, sign, queue) {
  let head = 0, tail = 0;
  for (let position = 0; position < count + reach; position++) {
    if (position < count) {
      const value = from[start + position * step] * sign;
      while (tail > head && from[start + queue[tail - 1] * step] * sign <= value) tail--;
      queue[tail++] = position;
    }
    const middle = position - reach;
    if (middle < 0) continue;
    while (queue[head] < middle - reach) head++;
    to[start + middle * step] = from[start + queue[head] * step];
  }
}
/**
 * Strokes that are brighter than their surroundings and thinner than 2 × reach + 1 pixels. Finds weak
 * digits next to a bright case or a reflection, where one threshold for the whole picture fails.
 */
function strokes(values, width, height, reach) {
  const queue = new Int32Array(Math.max(width, height) + reach + 1);
  const pass = (source, sign) => {
    const lines = new Uint8Array(source.length), out = new Uint8Array(source.length);
    for (let y = 0; y < height; y++) slide(source, lines, y * width, 1, width, reach, sign, queue);
    for (let x = 0; x < width; x++) slide(lines, out, x, width, height, reach, sign, queue);
    return out;
  };
  const ground = pass(pass(values, -1), 1);
  return values.map((value, index) => value - ground[index]);
}

/** Connected shapes after closing gaps of up to 2 × radius: lists of the original pixels. */
function shapes(mask, width, height, radius) {
  let wide = mask;
  if (radius) {
    const window = integral(mask, width, height);
    wide = new Uint8Array(mask.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (window(Math.max(0, x - radius), Math.max(0, y - radius), Math.min(width, x + radius + 1), Math.min(height, y + radius + 1)) > 0) wide[y * width + x] = 1;
    }
  }
  return blocks(mask, wide, width, height).filter(({xs, w, h}) => h >= 8 && h <= height * 0.98 && w / h <= 2.4 && w / h >= 0.05 && xs.length >= h);
}

/** Joins stacked halves: "0", "1" and "7" often fall apart in the middle while other digits hold together. */
function joinHalves(found) {
  const joined = [];
  for (const upper of found) for (const lower of found) {
    if (lower.top <= upper.cy || lower.cy <= upper.bottom) continue;
    const gap = lower.top - upper.bottom, h = lower.bottom - upper.top + 1;
    const overlap = Math.min(upper.right, lower.right) - Math.max(upper.left, lower.left);
    if (gap > h * 0.16 || upper.h < h * 0.3 || lower.h < h * 0.3 || overlap < Math.min(upper.w, lower.w) * 0.35 - 1) continue;
    const left = Math.min(upper.left, lower.left), right = Math.max(upper.right, lower.right);
    const w = right - left + 1;
    if (w / h > 1.05) continue;
    joined.push({xs: upper.xs.concat(lower.xs), ys: upper.ys.concat(lower.ys), left, right, top: upper.top, bottom: lower.bottom, w, h, cy: (upper.top + lower.bottom) / 2});
  }
  return joined;
}

/** Something digit-sized directly beside the row that was not read. The case around a display is larger and does not count. */
function unreadBeside(found, line, pitch, height) {
  const first = line[0], last = line.at(-1);
  return found.some(item => item.h > height * 0.42 && item.h < height * 1.15 && item.w < pitch * 1.3 && item.top > first.top - height * 0.35 && item.bottom < first.bottom + height * 0.35 &&
    ((item.right < first.left && item.right > first.left - pitch * 0.95) || (item.left > last.right && item.left < last.right + pitch * 0.95)));
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * One digit; shear straightens slanted displays, frame = [top, height] of the whole digit row at this
 * place ("4" and "1" have no top and bottom segment and are shorter). Returns {char, confidence} or null.
 */
function readDigit(shape, shear, [top, h] = [shape.top, shape.h]) {
  const {xs, ys} = shape;
  const cy = top + h / 2;
  let left = Infinity, right = -Infinity;
  const moved = new Float32Array(xs.length);
  for (let index = 0; index < xs.length; index++) {
    const x = xs[index] + shear * (ys[index] - cy);
    moved[index] = x;
    if (x < left) left = x;
    if (x > right) right = x;
  }
  const w = right - left + 1;
  const columns = 24, rows = 40;
  const grid = new Uint8Array(columns * rows);
  // Pixels are painted as small boxes so that small photos leave no holes.
  const stepX = columns / w, stepY = rows / h;
  for (let index = 0; index < moved.length; index++) {
    const x1 = clamp(Math.floor((moved[index] - left) * stepX), 0, columns - 1), x2 = clamp(Math.ceil((moved[index] - left + 1) * stepX) - 1, x1, columns - 1);
    const y1 = clamp(Math.floor((ys[index] - top) * stepY), 0, rows - 1), y2 = clamp(Math.ceil((ys[index] - top + 1) * stepY) - 1, y1, rows - 1);
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) grid[y * columns + x] = 1;
  }
  const on = (x, y) => grid[clamp(Math.floor(y * rows), 0, rows - 1) * columns + clamp(Math.floor(x * columns), 0, columns - 1)];
  const ratio = w / h;
  if (ratio < 0.36) {
    // A "1": one upright stroke, possibly with the gap in the middle.
    let filled = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) if (grid[y * columns + x]) { filled++; break; }
    const solid = xs.length / (w * h);
    const share = filled / rows;
    return share > 0.72 && solid > 0.45 && ratio > 0.07 ? {char: "1", confidence: Math.min(1, share * 0.55 + solid * 0.45)} : null;
  }
  // Share of scan lines along a segment that meet a lit pixel in the zone of this segment.
  const horizontal = (y1, y2) => {
    let hits = 0;
    for (let step = 0; step < 12; step++) { const x = 0.28 + step / 11 * 0.44; for (let y = y1; y <= y2; y += 0.02) if (on(x, y)) { hits++; break; } }
    return hits / 12;
  };
  const vertical = (x1, x2, y1, y2) => {
    let hits = 0;
    for (let step = 0; step < 12; step++) { const y = y1 + step / 11 * (y2 - y1); for (let x = x1; x <= x2; x += 0.03) if (on(x, y)) { hits++; break; } }
    return hits / 12;
  };
  const shares = [horizontal(0, 0.1), vertical(0.8, 0.999, 0.18, 0.4), vertical(0.8, 0.999, 0.6, 0.82), horizontal(0.9, 0.999),
    vertical(0, 0.2, 0.6, 0.82), vertical(0, 0.2, 0.18, 0.4), horizontal(0.44, 0.56)];
  const char = patterns.get(shares.map(share => share >= 0.5 ? 1 : 0).join(""));
  if (!char) return null;
  // The two openings of a digit stay dark; otherwise it is a blob or a printed letter.
  let filled = 0;
  for (const y of [0.22, 0.27, 0.32, 0.68, 0.73, 0.78]) for (const x of [0.42, 0.5, 0.58]) if (on(x, y)) filled++;
  if (filled > 5) return null;
  const clarity = shares.reduce((sum, share) => sum + Math.abs(share - 0.5) * 2, 0) / shares.length;
  const worst = Math.min(...shares.map(share => Math.abs(share - 0.5) * 2));
  return {char, confidence: clamp(clarity * 0.6 + worst * 0.25 + 0.15 - filled * 0.03 - Math.max(0, ratio - 0.85) * 1.5, 0, 1)};
}

/** Reads a digit; a shorter one is placed in the middle, at the top or at the bottom of the row. */
function readInRow(shape, shear, height) {
  const missing = height - shape.h;
  if (missing < height * 0.05) return readDigit(shape, shear);
  const options = [[shape.top - missing / 2, height], [shape.top, height], [shape.bottom + 1 - height, height], [shape.top, shape.h]];
  return options.map(frame => readDigit(shape, shear, frame)).filter(Boolean).sort((a, b) => b.confidence - a.confidence)[0] ?? null;
}
const follows = (a, b, height) => b.left > a.right - height * 0.12 && b.left - a.right <= height * 1.3 && b !== a &&
  Math.abs(b.cy - a.cy) < height * 0.28 && b.h > height * 0.62 && a.h > height * 0.62 && Math.max(a.h, b.h) <= height * 1.12;

/** From here on a reading may be filled in; measured with photos of real displays. */
const sureFrom = 0.7;
const shears = [0, 0.09, 0.18, 0.27, -0.09];
const plausible = /^(?:[AdbcCn-]?\d{3}|\d{1,3}|[A-Za-z]\d{1,3})$/;

/** Rates a text: {address, confidence}. */
function rate(text, mean) {
  const number = Number(/\d{1,3}$/.exec(text)?.[0]);
  const address = number >= 1 && number <= 512 ? number : null;
  // Fixtures show addresses with three digits; fewer usually mean that one was not seen.
  // A row of "1" may be any stripe pattern.
  const usual = /\d{3}$/.test(text) ? 0 : 0.45;
  return {address, confidence: clamp(mean - usual - (address === null ? 0.15 : 0) - (/^1+$/.test(text) ? 0.25 : 0), 0, 1)};
}

/* Second way: the whole row as one block. Every digit touches the right edge of its place, so places
   of equal width are laid over the row from the right; gaps between segments do not matter. */
const rowHeight = 48;
/**
 * Keeps what may belong to digits. The dark case around an LCD is one large area, and dust, scratches and
 * reflections are small specks; both would join the row and shift the places.
 */
function withoutCase(mask, width, height) {
  const speck = Math.max(4, (height / 50) ** 2);
  const clean = mask.slice();
  for (const {xs, ys, w, h} of blocks(mask, mask, width, height)) {
    const line = Math.min(w, h) < height / 110 && Math.max(w, h) > height / 12;
    if (w > width * 0.7 || h > height * 0.9 || xs.length < speck || line) for (let index = 0; index < xs.length; index++) clean[ys[index] * width + xs[index]] = 0;
  }
  return clean;
}
/** The same row without a taller part at its left or right end, such as the shadow of the window frame. */
function withoutEnds(block) {
  const {xs, ys, left, w, h} = block;
  const top = new Int32Array(w).fill(1e9), bottom = new Int32Array(w).fill(-1);
  for (let index = 0; index < xs.length; index++) { const x = xs[index] - left; top[x] = Math.min(top[x], ys[index]); bottom[x] = Math.max(bottom[x], ys[index]); }
  const parts = [];
  for (let x = 0, start = -1; x <= w; x++) {
    if (x < w && bottom[x] >= 0) { if (start < 0) start = x; continue; }
    if (start >= 0) parts.push({from: start, to: x - 1, h: Math.max(...bottom.subarray(start, x)) - Math.min(...top.subarray(start, x)) + 1});
    start = -1;
  }
  if (parts.length < 3) return [];
  const variants = [];
  for (const [end, rest] of [[parts.at(-1), parts.slice(0, -1)], [parts[0], parts.slice(1)]]) {
    if (end.h < h * 0.97 || Math.max(...rest.map(part => part.h)) > end.h * 0.93) continue;
    const [from, to] = [rest[0].from + left, rest.at(-1).to + left];
    const next = {xs: [], ys: []};
    for (let index = 0; index < xs.length; index++) if (xs[index] >= from && xs[index] <= to) { next.xs.push(xs[index]); next.ys.push(ys[index]); }
    const [upper, lower] = next.ys.reduce(([low, high], y) => [Math.min(low, y), Math.max(high, y)], [1e9, -1]);
    variants.push({...next, left: from, right: to, top: upper, bottom: lower, w: to - from + 1, h: lower - upper + 1, cy: (upper + lower) / 2});
  }
  return variants;
}

/** Blocks of lit pixels that may be a row of digits, joined over wide horizontal and narrow vertical gaps. */
function rows(mask, width, height) {
  const window = integral(mask, width, height);
  const found = [];
  for (const share of [0.12, 0.2, 0.32]) {
    const reachX = Math.max(3, Math.round(height * share * 0.6)), reachY = Math.max(1, Math.round(height * share * 0.12));
    const wide = new Uint8Array(mask.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (window(Math.max(0, x - reachX), Math.max(0, y - reachY), Math.min(width, x + reachX + 1), Math.min(height, y + reachY + 1)) > 0) wide[y * width + x] = 1;
    }
    for (const block of blocks(mask, wide, width, height).flatMap(item => [item, ...withoutEnds(item)])) {
      const ratio = block.w / block.h;
      if (block.h >= 16 && ratio > 1 && ratio < 6.9 && !found.some(item => Math.abs(item.left - block.left) + Math.abs(item.right - block.right) + Math.abs(item.top - block.top) + Math.abs(item.bottom - block.bottom) < 4)) found.push(block);
    }
  }
  return found;
}

function fitRow({xs, ys, top, h}, tilt, shear, [least, most]) {
  // Straighten: tilt levels the row, shear sets slanted digits upright.
  const cy = top + h / 2;
  const moved = new Float32Array(xs.length), level = new Float32Array(xs.length);
  let left = Infinity, right = -Infinity, up = Infinity, down = -Infinity;
  const cx = (xs[0] + xs.at(-1)) / 2;
  for (let index = 0; index < xs.length; index++) {
    const y = ys[index] - tilt * (xs[index] - cx);
    const x = xs[index] + shear * (y - cy);
    moved[index] = x; level[index] = y;
    if (x < left) left = x; if (x > right) right = x;
    if (y < up) up = y; if (y > down) down = y;
  }
  const scale = rowHeight / (down - up + 1);
  const columns = Math.ceil((right - left + 1) * scale);
  if (columns < rowHeight * 0.9 || columns > rowHeight * (most * 1.15)) return null;
  const grid = new Uint8Array(columns * rowHeight);
  for (let index = 0; index < xs.length; index++) {
    const x1 = Math.floor((moved[index] - left) * scale), x2 = Math.max(x1, Math.ceil((moved[index] - left + 1) * scale) - 1);
    const y1 = Math.floor((level[index] - up) * scale), y2 = Math.max(y1, Math.ceil((level[index] - up + 1) * scale) - 1);
    for (let y = y1; y <= y2 && y < rowHeight; y++) for (let x = x1; x <= x2 && x < columns; x++) grid[y * columns + x] = 1;
  }
  // Sums make every test of a segment zone cheap.
  const sum = integral(grid, columns, rowHeight);
  const lit = sum(0, 0, columns, rowHeight);
  const area = (x1, y1, x2, y2) => {
    const [a, b, c, d] = [clamp(Math.round(x1), 0, columns), clamp(Math.round(y1), 0, rowHeight), clamp(Math.round(x2), 0, columns), clamp(Math.round(y2), 0, rowHeight)];
    return a >= c || b >= d ? 0 : sum(a, b, c, d) / ((c - a) * (d - b));
  };
  const H = rowHeight;
  let best = null;
  for (let w = 0.4; w <= 0.66; w += 0.04) for (let pitch = w + 0.1; pitch <= Math.min(1.15, w * 2); pitch += 0.03) {
    const count = Math.round((columns / H - w) / pitch) + 1;
    for (const places of [count, count + 1]) {
      if (places < least || places > most) continue;
      const start = columns - ((places - 1) * pitch + w) * H;
      if (start < -0.07 * H - (places > count ? w * H : 0)) continue;
      let text = "", quality = 0, weakest = 1, explained = 0;
      for (let place = 0; place < places; place++) {
        const x = start + place * pitch * H, W = w * H;
        // Mean brightness in the core of each segment.
        const t = 0.13 * H;
        const cores = [area(x + W * 0.3, 0, x + W * 0.7, t), area(x + W - t, H * 0.17, x + W, H * 0.38), area(x + W - t, H * 0.62, x + W, H * 0.83),
          area(x + W * 0.3, H - t, x + W * 0.7, H), area(x, H * 0.62, x + t, H * 0.83), area(x, H * 0.17, x + t, H * 0.38), area(x + W * 0.3, H * 0.5 - t / 2, x + W * 0.7, H * 0.5 + t / 2)];
        const char = patterns.get(cores.map(value => value > 0.42 ? 1 : 0).join(""));
        const open = Math.max(area(x + W * 0.38, H * 0.2, x + W * 0.62, H * 0.36), area(x + W * 0.38, H * 0.64, x + W * 0.62, H * 0.8));
        if (!char || open > 0.45) { text = ""; break; }
        const margins = cores.map(value => Math.min(1, Math.abs(value - 0.42) * 2.4));
        quality += margins.reduce((total, value) => total + value, 0) / 7 - open * 0.4;
        weakest = Math.min(weakest, ...margins);
        text += char;
        const from = clamp(Math.round(x - 1), 0, columns), to = clamp(Math.round(x + W + 1), 0, columns);
        if (to > from) explained += sum(from, 0, to, H);
      }
      // Light between the places means that the places are wrong.
      if (!text || !(most > 4 ? /^\d+$/ : /^[AdbCn]?\d{3}$/).test(text) || explained / lit < 0.93) continue;
      const score = quality / places * 0.75 + weakest * 0.25 - (1 - explained / lit) * 2;
      if (!best || score > best.score) best = {text, score};
    }
  }
  return best;
}

/* Third way: one clearly readable digit gives size, slant and height; its neighbours must stand in equal
   steps beside it. Dirt, frame shadows or labels around the row do not matter. */
const digitCores = [[0.3, 0.7, 0, 0], [1, 1, 0.17, 0.38], [1, 1, 0.62, 0.83], [0.3, 0.7, 1, 1], [0, 0, 0.62, 0.83], [0, 0, 0.17, 0.38], [0.3, 0.7, 0.5, 0.5]];
function fitAround(mask, width, height, seed, [least, most]) {
  let best = null;
  const {top, h, xs, ys} = seed;
  const cy = top + h / 2, half = h * 0.065;
  for (const shear of shears) {
    const own = readDigit(seed, shear);
    if (!own || own.char === "1" || own.confidence < 0.55) continue;
    let left = Infinity, right = -Infinity;
    for (let index = 0; index < xs.length; index++) { const x = xs[index] + shear * (ys[index] - cy); if (x < left) left = x; if (x > right) right = x; }
    const w = right - left + 1;
    if (w < h * 0.36 || w > h * 0.72) continue;
    const middle = left + w / 2;
    for (const tilt of [0, 0.035, -0.035, 0.07, -0.07]) {
      const lit = (x, y) => {
        const row = Math.round(y + tilt * (x - middle)), column = Math.round(x - shear * (row - cy));
        return row >= 0 && row < height && column >= 0 && column < width ? mask[row * width + column] : 0;
      };
      const cell = origin => {
        const values = digitCores.map(([x1, x2, y1, y2]) => {
          let hits = 0;
          // Five places along the segment, three across it.
          for (let step = 0; step < 5; step++) for (const across of [-0.5, 0, 0.5]) {
            const upright = x1 === x2;
            const x = upright ? origin + (x1 ? w - half : half) + across * half : origin + (x1 + (x2 - x1) * step / 4) * w;
            const y = upright ? top + (y1 + (y2 - y1) * step / 4) * h : top + clamp(y1 * h, half, h - half) + across * half;
            hits += lit(x, y);
          }
          return hits / 15;
        });
        let open = 0;
        for (const y of [0.24, 0.3, 0.7, 0.76]) for (const x of [0.4, 0.5, 0.6]) open += lit(origin + x * w, top + y * h);
        const char = open > 5 ? null : patterns.get(values.map(value => value > 0.45 ? 1 : 0).join(""));
        const margins = values.map(value => Math.min(1, Math.abs(value - 0.45) * 2.2));
        return {char, busy: values.filter(value => value > 0.45).length, quality: margins.reduce((sum, value) => sum + value, 0) / 7 * 0.75 + Math.min(...margins) * 0.25 - open * 0.03};
      };
      const first = cell(left);
      if (!first.char) continue;
      for (let pitch = Math.max(0.58 * h, w * 1.12); pitch <= h * 1.15; pitch += h * 0.02) {
        const run = [first];
        const ends = [];
        for (const direction of [-1, 1]) for (let place = 1; place <= most; place++) {
          const next = cell(left + direction * place * pitch);
          if (!next.char) { ends.push(next.busy); break; }
          if (direction < 0) run.unshift(next); else run.push(next);
        }
        const text = run.map(item => item.char).join("");
        if (run.length < least || run.length > most || !(most > 4 ? /^\d+$/ : /^[AdbCn]?\d{3}$/).test(text)) continue;
        const score = run.reduce((sum, item) => sum + item.quality, 0) / run.length - (ends.some(busy => busy > 2) ? 0.25 : 0);
        if (!best || score > best.score) best = {text, score, pitch, w, left};
      }
    }
  }
  return best;
}

/**
 * Best reading of a display: {text, address, confidence (0 … 1), sure, box: {x, y, w, h}} in pixels of the
 * given image, or null. address is null when the digits are no DMX address. digits: allowed length of the row.
 */
export function readSegments(image, {digits = [3, 4]} = {}) {
  const {width, height} = image;
  if (width < 24 || height < 16) return null;
  let best = null;
  // Votes of the second way: address → best score.
  const votes = new Map();
  const count = (fit, box) => {
    const address = digits[1] > 4 ? null : rate(fit.text, 1).address;
    const key = address ?? fit.text;
    const known = votes.get(key);
    if (!known || fit.score > known.score) votes.set(key, {text: fit.text, score: fit.score, address, box, seen: (known?.seen ?? 0) + 1}); else known.seen++;
  };
  function vote(mask) {
    const pieces = blocks(mask, mask, width, height).filter(({h, w}) => h >= 8 && w < width * 0.4);
    const seeds = pieces.length > 160 ? [] : [...pieces, ...joinHalves(pieces), ...shapes(mask, width, height, 2)].filter(({w, h}) => h >= 16 && w / h > 0.36 && w / h < 1);
    const used = [];
    for (const seed of seeds.slice(0, 40)) {
      if (used.some(item => Math.abs(item.left - seed.left) + Math.abs(item.right - seed.right) + Math.abs(item.top - seed.top) + Math.abs(item.bottom - seed.bottom) < 6)) continue;
      used.push(seed);
      const fit = fitAround(mask, width, height, seed, digits);
      if (fit && fit.score >= 0.35) {
        const from = Math.max(0, seed.left - fit.pitch * (fit.text.length - 1));
        count(fit, {x: from, y: seed.top, w: Math.min(width - from, fit.pitch * (fit.text.length * 2 - 1)), h: seed.h});
      }
    }
    for (const block of rows(mask, width, height).slice(0, 12)) {
      for (const tilt of [0, 0.035, -0.035, 0.07, -0.07]) for (const shear of shears) {
        const fit = fitRow(block, tilt, shear, digits);
        if (!fit || fit.score < 0.35) continue;
        count(fit, {x: block.left, y: block.top, w: block.w, h: block.h});
      }
    }
  }
  function verdict() {
    const ranked = [...votes.values()].sort((x, y) => y.score - x.score);
    // A longer reading that contains the best one saw a digit which the other one missed.
    const longer = ranked.find(item => item !== ranked[0] && item.text.length > ranked[0].text.length && item.text.includes(ranked[0].text) && item.score >= 0.5);
    const [first, second] = longer ? [longer, ranked.find(item => !longer.text.includes(item.text))] : ranked;
    if (!first || first.score < 0.5) return null;
    // Two different readings that are equally good: better none than a wrong one.
    const doubt = second ? Math.max(0, second.score - first.score + 0.25) : 0;
    const confidence = clamp(first.score - doubt * 1.6 - (first.address === null && digits[1] <= 4 ? 0.3 : 0), 0, 1);
    return {text: first.text, address: first.address, confidence, sure: confidence >= sureFrom, box: first.box};
  }
  const usable = mask => { let lit = 0; for (const value of mask) lit += value; return lit >= 40 && lit <= mask.length * 0.6; };
  const [bright, tint, dark] = maps(image);
  const masks = [];
  for (const values of [bright, tint, dark]) for (const raw of binaries(values, width, height)) {
    const mask = withoutCase(raw, width, height);
    if (!usable(mask)) continue;
    masks.push(mask);
    vote(mask);
  }
  let answer = verdict();
  if (answer?.confidence >= 0.92) return answer;
  for (const reach of [Math.round(height / 28), Math.round(height / 14)]) for (const values of [bright, dark]) {
    const weak = strokes(values, width, height, Math.max(2, reach));
    for (const limit of [10, 18, 32, 56]) {
      const mask = withoutCase(weak.map(value => value > limit ? 1 : 0), width, height);
      if (usable(mask)) vote(mask);
    }
  }
  answer = verdict();
  if (answer) return answer.confidence >= 0.5 ? answer : null;
  if (digits[1] > 4) return null;
  // Last resort: digits one by one.
  for (const mask of masks) {
    for (const radius of [0, 1, 2, 4, 7]) {
      if (radius > height / 20) continue;
      const pieces = shapes(mask, width, height, radius);
      if (pieces.length > 240) continue;
      const found = [...pieces, ...joinHalves(pieces)].filter(item => item.h >= 14 && item.w / item.h <= 1.05).sort((a, b) => a.left - b.left);
      for (const seed of found) {
        // Only complete rows count: a skipped neighbour would silently change the address.
        const height = seed.h;
        if (seed.w / height < 0.36 || found.some(item => item.h > height * 1.12 && (follows(seed, item, item.h) || follows(item, seed, item.h)))) continue;
        const line = [seed];
        for (let next; line.length < 6 && (next = found.find(item => item.left > line.at(-1).left && follows(line.at(-1), item, height)));) line.push(next);
        for (let next; line.length < 6 && (next = found.findLast(item => item.left < line[0].left && follows(item, line[0], height)));) line.unshift(next);
        if (line.length > 4 || (line.length < 2 && found.length > 3)) continue;
        // Digits stand in equal steps; "1" keeps to the right edge of its place.
        const steps = line.slice(1).map((item, index) => item.right - line[index].right);
        const pitch = steps.length ? steps.reduce((sum, step) => sum + step, 0) / steps.length : height * 0.85;
        if (pitch > height * 1.2 || steps.some(step => Math.abs(step - pitch) > pitch * 0.2)) continue;
        if (unreadBeside(found, line, pitch, height)) continue;
        for (const shear of shears) {
          const digits = line.map(shape => readInRow(shape, shear, height));
          if (digits.some(digit => !digit)) continue;
          const text = digits.map(digit => digit.char).join("");
          if (!plausible.test(text)) continue;
          const {address, confidence} = rate(text, digits.reduce((sum, digit) => sum + digit.confidence, 0) / digits.length);
          const area = seed.h / height;
          const score = confidence + Math.min(0.1, area * 0.2);
          if (!best || score > best.score) {
            const box = {x: Math.min(...line.map(item => item.left)), y: Math.min(...line.map(item => item.top))};
            best = {text, address, confidence, score, box: {...box, w: Math.max(...line.map(item => item.right)) - box.x + 1, h: Math.max(...line.map(item => item.bottom)) - box.y + 1}};
          }
        }
      }
    }
  }
  if (!best || best.confidence < 0.7) return null;
  const {score, ...result} = best;
  return {...result, sure: false};
}
