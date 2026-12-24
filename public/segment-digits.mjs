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
    if (h >= 8 && h <= height * 0.98 && w / h <= 2.4 && w / h >= 0.05 && xs.length >= h) found.push({xs, ys, left, right, top, bottom, w, h, cy: (top + bottom) / 2});
  }
  return found;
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

const shears = [0, 0.09, 0.18, 0.27, -0.09];
const plausible = /^(?:[AdbcCn-]?\d{3}|\d{1,3}|[A-Za-z]\d{1,3})$/;

/**
 * Best reading of a display: {text, address, confidence (0 … 1), box: {x, y, w, h}} in pixels of the
 * given image, or null. address is null when the digits are no DMX address.
 */
export function readSegments(image) {
  const {width, height} = image;
  if (width < 24 || height < 16) return null;
  let best = null;
  for (const values of maps(image)) for (const mask of binaries(values, width, height)) {
    let lit = 0;
    for (const value of mask) lit += value;
    if (lit < 40 || lit > mask.length * 0.6) continue;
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
          const mean = digits.reduce((sum, digit) => sum + digit.confidence, 0) / digits.length;
          const number = Number(/\d{1,3}$/.exec(text)?.[0]);
          const address = number >= 1 && number <= 512 ? number : null;
          // Fixtures show addresses with three digits; fewer usually mean that one was not seen.
          // A row of "1" may be any stripe pattern.
          const usual = /\d{3}$/.test(text) ? 0 : 0.45;
          const confidence = clamp(mean - usual - (address === null ? 0.15 : 0) - (/^1+$/.test(text) ? 0.25 : 0), 0, 1);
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
  if (!best || best.confidence < 0.58) return null;
  const {score, ...result} = best;
  return result;
}
