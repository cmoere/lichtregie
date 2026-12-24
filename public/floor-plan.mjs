// Floor plan from a photo: straightens the picture from four corners, finds long straight walls
// and places objects at recognised words such as "Bühne". Works for drawn plans, not for photos
// of a room. Everything is a proposal; the real room size always comes from the user.

/** Projective map from the unit square to four corners (tl, tr, br, bl) as [a, b, c, d, e, f, g, h]. */
export function squareToQuad([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const base = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(base) < 1e-9) throw Error("Die vier Ecken ergeben keine Fläche. Ziehe sie auf die Raumecken.");
  const g = (dx3 * dy2 - dx2 * dy3) / base;
  const h = (dx1 * dy3 - dx3 * dy1) / base;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
export function mapPoint([a, b, c, d, e, f, g, h], u, v) {
  const w = g * u + h * v + 1;
  return [(a * u + b * v + c) / w, (d * u + e * v + f) / w];
}

/** Straightens an RGBA picture; corners in pixels, clockwise from the top left. */
export function straighten({data, width, height}, corners, outWidth, outHeight) {
  const map = squareToQuad(corners);
  const out = new Uint8ClampedArray(outWidth * outHeight * 4);
  for (let y = 0; y < outHeight; y++) for (let x = 0; x < outWidth; x++) {
    const [sx, sy] = mapPoint(map, (x + 0.5) / outWidth, (y + 0.5) / outHeight);
    const px = Math.min(width - 1, Math.max(0, Math.round(sx - 0.5)));
    const py = Math.min(height - 1, Math.max(0, Math.round(sy - 0.5)));
    const from = (py * width + px) * 4;
    const to = (y * outWidth + x) * 4;
    out[to] = data[from]; out[to + 1] = data[from + 1]; out[to + 2] = data[from + 2]; out[to + 3] = 255;
  }
  return {data: out, width: outWidth, height: outHeight};
}

/** Dark strokes against their surroundings (uneven light on paper is fine): 1 = stroke. */
export function strokes({data, width, height}) {
  const gray = new Float32Array(width * height);
  for (let index = 0; index < gray.length; index++) gray[index] = data[index * 4] * 0.3 + data[index * 4 + 1] * 0.59 + data[index * 4 + 2] * 0.11;
  const sum = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) { row += gray[y * width + x]; sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + row; }
  }
  const reach = Math.max(8, Math.round(Math.max(width, height) / 24));
  const dark = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x1 = Math.max(0, x - reach), x2 = Math.min(width, x + reach + 1), y1 = Math.max(0, y - reach), y2 = Math.min(height, y + reach + 1);
    const mean = (sum[y2 * (width + 1) + x2] - sum[y1 * (width + 1) + x2] - sum[y2 * (width + 1) + x1] + sum[y1 * (width + 1) + x1]) / ((x2 - x1) * (y2 - y1));
    if (gray[y * width + x] < mean * 0.82 - 4) dark[y * width + x] = 1;
  }
  return dark;
}

/** Long horizontal and vertical strokes as [{x, y, w, h}] in shares of the picture (0 … 1). */
export function findWalls({data, width, height}, {minLength = 0.14, maxThickness = 0.045} = {}) {
  const dark = strokes({data, width, height});
  const scan = (length, count, at) => {
    const pieces = [];
    let open = [];
    for (let line = 0; line < count; line++) {
      const runs = [];
      let start = -1, gap = 0;
      for (let position = 0; position <= length; position++) {
        if (position < length && at(line, position)) { if (start < 0) start = position; gap = 0; }
        else if (start >= 0 && (++gap > 3 || position === length)) { const end = position - gap + 1; if (end - start >= length * 0.03) runs.push([start, end]); start = -1; gap = 0; }
      }
      // Slightly tilted lines are steps of short runs; join runs that touch in neighbouring rows.
      const next = [];
      for (const [from, to] of runs) {
        const touching = open.filter(piece => piece.last[0] <= to + 2 && piece.last[1] >= from - 2);
        const piece = touching.shift() ?? {from, to, first: line, end: line};
        for (const other of touching) { piece.from = Math.min(piece.from, other.from); piece.to = Math.max(piece.to, other.to); piece.first = Math.min(piece.first, other.first); other.gone = true; }
        piece.from = Math.min(piece.from, from); piece.to = Math.max(piece.to, to); piece.end = line;
        piece.last = piece.next ? [Math.min(piece.next[0], from), Math.max(piece.next[1], to)] : [from, to];
        piece.next = piece.last;
        if (!next.includes(piece)) next.push(piece);
      }
      for (const piece of open) if (!next.includes(piece) && !piece.gone) pieces.push(piece);
      for (const piece of next) piece.next = null;
      open = next.filter(piece => !piece.gone);
    }
    pieces.push(...open);
    return pieces.map(piece => ({from: piece.from / length, to: piece.to / length, start: piece.first / count, end: (piece.end + 1) / count}))
      .filter(piece => piece.to - piece.from >= minLength && piece.end - piece.start <= maxThickness);
  };
  const rows = scan(width, height, (line, position) => dark[line * width + position]).map(piece => ({x: piece.from, y: piece.start, w: piece.to - piece.from, h: piece.end - piece.start}));
  const columns = scan(height, width, (line, position) => dark[position * width + line]).map(piece => ({x: piece.start, y: piece.from, w: piece.end - piece.start, h: piece.to - piece.from}));
  return [...rows, ...columns].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h)).slice(0, 40);
}

const labels = [["stage", /^buhne|^altarraum|^podest|^stage$/], ["altar", /^altar$/], ["lectern", /kanzel|pult$|ambo/], ["balcony", /empore/], ["stairs", /^treppe/],
  ["exit", /notausgang|fluchtweg/], ["door", /eingang|^tur$|^ausgang/], ["foh", /^technik|^foh$|regie|mischpult/], ["screen", /leinwand/], ["font", /taufbecken|taufstein/],
  ["piano", /klavier|flugel/], ["organ", /^orgel/], ["pillar", /^saule/]];
const plain = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ß", "ss").replace(/ue/g, "u").replace(/[^a-z]/g, "");

/** Objects at recognised words: [{kind, name, x, y}] with the centre in shares of the picture. */
export function findLabels(words, width, height) {
  return words.flatMap(word => {
    const kind = labels.find(([, pattern]) => pattern.test(plain(word.text)))?.[0];
    return kind ? [{kind, name: word.text.replace(/[^\p{L}\p{N} -]/gu, ""), x: (word.x0 + word.x1) / 2 / width, y: (word.y0 + word.y1) / 2 / height}] : [];
  }).slice(0, 40);
}

/** Smallest box formed by found walls around a point; used as the outline of a stage. */
export function boxAround(walls, x, y) {
  const covers = (from, size, at) => at >= from - 0.02 && at <= from + size + 0.02;
  const rows = walls.filter(wall => wall.w > wall.h && covers(wall.x, wall.w, x));
  const columns = walls.filter(wall => wall.h >= wall.w && covers(wall.y, wall.h, y));
  const top = Math.max(0, ...rows.filter(wall => wall.y < y).map(wall => wall.y + wall.h));
  const bottom = Math.min(1, ...rows.filter(wall => wall.y > y).map(wall => wall.y));
  const left = Math.max(0, ...columns.filter(wall => wall.x < x).map(wall => wall.x + wall.w));
  const right = Math.min(1, ...columns.filter(wall => wall.x > x).map(wall => wall.x));
  return {x: left, y: top, w: right - left, h: bottom - top};
}
