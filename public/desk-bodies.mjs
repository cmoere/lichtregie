/* Own drawings of the fixtures in the preview: seen from the front, the lens in the colour of the light.
   Everything is drawn around the origin in window pixels. */

const turn = Math.PI * 2;
/** Shapes to choose from. kind → name; "auto" follows the type of the fixture. */
export const bodyNames = Object.freeze({
  spot: "Scheinwerfer", par: "LED-PAR", head: "Moving Head", wash: "Moving Head Wash", lamp: "Halogen", bar: "LED-Bar", dots: "Bar mit runden Linsen", tube: "LED-Röhre",
  ring: "LED-Ring", matrix: "Matrix", panel: "Fläche", blinder: "Blinder", strobe: "Stroboskop", hose: "LED-Schlauch", chain: "Lichterkette", haze: "Nebelgerät"
});
/** Long bodies: light along the whole length. */
export const isLong = kind => ["bar", "dots", "tube", "hose", "chain"].includes(kind);
/** Glows along its length or gives no light at all: there is no beam. */
export const glowsOnly = kind => ["hose", "chain", "tube", "haze"].includes(kind);
/** Bulbs of a string of lights: places from -.5 to .5 across and 0 to 1 down, hanging between hooks. Pure, for tests. */
export function bulbs(width, height) {
  const swags = Math.max(1, Math.round(width / Math.max(1, height * 7))), each = Math.max(3, Math.min(9, Math.round(width / swags / Math.max(1, height * .9)))), list = [];
  for (let swag = 0; swag < swags; swag++) for (let index = 0; index < each; index++) { const share = (index + .5) / each; list.push([(swag + share) / swags - .5, 4 * share * (1 - share)]); }
  return {swags, list};
}
/** Bodies with their own width and height. */
export const isFlat = kind => ["panel", "matrix", "blinder", "strobe", "haze"].includes(kind);
export const isWide = kind => isLong(kind) || isFlat(kind);
/** Rows and columns of a matrix with this many cells. Pure, for tests. */
export function gridOf(count, width, height) {
  if (count <= 1) return [3, 4];
  let best = [1, count], miss = Infinity;
  for (let rows = 1; rows <= count; rows++) if (count % rows === 0) { const columns = count / rows, off = Math.abs(Math.log(columns / rows / (width / height))); if (off < miss) { miss = off; best = [rows, columns]; } }
  return best;
}

const casing = "#0c0c0f", rim = "#ffffffd4";
/** Lens with a soft edge; paint: css colour, bright: 0..1. */
function lens(context, x, y, r, paint, bright) {
  context.beginPath(); context.arc(x, y, r, 0, turn);
  context.fillStyle = paint; context.fill();
  if (r < 3) return;
  const edge = context.createRadialGradient(x, y, r * .55, x, y, r);
  edge.addColorStop(0, "#0000"); edge.addColorStop(1, bright > .02 ? "#0007" : "#000a");
  context.fillStyle = edge; context.fill();
  // Dark glass mirrors a little light, a lit lens has a bright centre.
  if (bright < .05) { context.beginPath(); context.arc(x, y, r * .72, Math.PI * 1.12, Math.PI * 1.55); context.strokeStyle = "#ffffff42"; context.lineWidth = Math.max(.8, r * .13); context.stroke(); }
  else { const glow = context.createRadialGradient(x, y, 0, x, y, r * .6); glow.addColorStop(0, `rgba(255,255,255,${(.5 * bright).toFixed(3)})`); glow.addColorStop(1, "#fff0"); context.fillStyle = glow; context.beginPath(); context.arc(x, y, r * .6, 0, turn); context.fill(); }
}
function shell(context, path, line) { context.beginPath(); path(); context.fillStyle = casing; context.fill(); context.strokeStyle = rim; context.lineWidth = line; context.stroke(); }

/**
 * w, h: size in pixels; cells: [{paint, level}] of the pixels or one entry for the whole fixture;
 * angle: direction of the light for the mark of a moving head; closed: shutter closed.
 */
export function drawBody(context, {kind, w, h, cells, angle = null, closed = false}) {
  const r = w / 2, line = Math.max(1, Math.min(w, h) * .05), one = cells[0], many = cells.length > 1 && (isWide(kind) || kind === "ring" || cells.some(cell => cell.paint !== one.paint));
  const at = share => cells[Math.min(cells.length - 1, Math.floor(share * cells.length))];
  if (kind === "bar" || kind === "dots" || kind === "tube") {
    const thin = Math.max(1, h * .1);
    shell(context, () => context.roundRect(-w / 2, -h / 2, w, h, kind === "tube" ? h / 2 : Math.min(4, h / 3)), thin);
    const count = kind === "tube" && !many ? 1 : many ? Math.min(cells.length, Math.max(3, Math.floor(w / (kind === "dots" ? h * .8 : 4)))) : kind === "dots" ? Math.max(3, Math.min(12, Math.floor(w / (h * 1.05)))) : Math.max(3, Math.min(8, Math.floor(w / 7))), step = (w - h * .35) / count;
    for (let index = 0; index < count; index++) {
      const cell = at((index + .5) / count), x = -w / 2 + h * .175 + step * index;
      if (kind === "dots") { lens(context, x + step / 2, 0, Math.min(step * .42, h * .33), cell.paint, cell.level); continue; }
      context.fillStyle = cell.paint; context.beginPath(); context.roundRect(x + .5, -h / 2 + h * .2, Math.max(1.5, step - 1), h * .6, kind === "tube" ? (count === 1 ? h * .3 : 1) : 1.5); context.fill();
    }
    return;
  }
  if (kind === "hose") {
    // A flexible tube: the whole length shines, a lighter core in the middle.
    context.lineCap = "round";
    const edge = Math.max(0, w / 2 - h / 2);
    for (const [color, thick] of [[casing, h], [one.paint, h * .74], [one.level > .05 ? "#ffffff8c" : "#ffffff26", h * .22]]) { context.strokeStyle = color; context.lineWidth = thick; context.beginPath(); context.moveTo(-edge, 0); context.lineTo(edge, 0); context.stroke(); }
    return;
  }
  if (kind === "chain") {
    const {swags, list} = bulbs(w, h), size = Math.max(1.6, h * .2), top = -h / 2, fall = h - size * 2;
    context.strokeStyle = "#ffffff70"; context.lineWidth = Math.max(.8, h * .06); context.beginPath();
    for (let swag = 0; swag < swags; swag++) { const from = -w / 2 + w * swag / swags, to = from + w / swags; context.moveTo(from, top); context.quadraticCurveTo((from + to) / 2, top + fall * 2, to, top); }
    context.stroke();
    list.forEach(([across, down], index) => { const cell = at((index + .5) / list.length); lens(context, across * w, top + fall * down + size * .8, size, cell.paint, cell.level); });
    return;
  }
  if (kind === "haze") {
    shell(context, () => context.roundRect(-w / 2, -h / 2, w, h, Math.min(4, h / 5)), line);
    context.fillStyle = "#ffffffb0";
    for (const [x, y, size] of [[-.16, .06, .17], [.02, -.06, .22], [.2, .07, .16]]) { context.beginPath(); context.arc(x * w, y * h, size * Math.min(w, h * 1.4), 0, turn); context.fill(); }
    return;
  }
  if (kind === "panel" || kind === "matrix") {
    shell(context, () => context.roundRect(-w / 2, -h / 2, w, h, Math.min(4, h / 6)), line);
    const [rows, columns] = gridOf(kind === "matrix" || many ? cells.length : 1, w, h), pad = Math.max(1.5, Math.min(w, h) * .1), cw = (w - pad * 2) / columns, ch = (h - pad * 2) / rows, gap = Math.min(1.2, cw * .16);
    if (kind === "panel" && !many) { context.fillStyle = one.paint; context.beginPath(); context.roundRect(-w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2, 1.5); context.fill(); return; }
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) { context.fillStyle = (many ? cells[row * columns + column] ?? one : one).paint; context.fillRect(-w / 2 + pad + column * cw + gap / 2, -h / 2 + pad + row * ch + gap / 2, Math.max(1, cw - gap), Math.max(1, ch - gap)); }
    return;
  }
  if (kind === "blinder" || kind === "strobe") {
    shell(context, () => context.roundRect(-w / 2, -h / 2, w, h, Math.min(4, h / 5)), line);
    if (kind === "strobe") { context.fillStyle = one.paint; context.beginPath(); context.roundRect(-w * .38, -h * .22, w * .76, h * .44, h * .22); context.fill(); context.strokeStyle = "#ffffff55"; context.lineWidth = 1; context.beginPath(); context.moveTo(-w * .42, -h * .36); context.lineTo(w * .42, -h * .36); context.moveTo(-w * .42, h * .36); context.lineTo(w * .42, h * .36); context.stroke(); return; }
    const count = Math.max(2, many ? Math.min(8, cells.length) : 2), rows = count > 3 && w / h < 1.6 ? 2 : 1, columns = Math.ceil(count / rows), size = Math.min(w / columns, h / rows);
    for (let index = 0; index < count; index++) { const cell = at((index + .5) / count); lens(context, (index % columns - (columns - 1) / 2) * w / columns * .94, (Math.floor(index / columns) - (rows - 1) / 2) * h / rows * .9, size * .36, cell.paint, cell.level); }
    return;
  }
  if (kind === "ring") {
    shell(context, () => { context.arc(0, 0, r * .96, 0, turn); context.moveTo(r * .58, 0); context.arc(0, 0, r * .58, 0, turn, true); }, line);
    const count = many ? Math.min(cells.length, 32) : 12, size = Math.min(r * .13, Math.PI * r * .77 / count * .8);
    for (let index = 0; index < count; index++) { const way = index / count * turn - Math.PI / 2, cell = at((index + .5) / count); context.beginPath(); context.arc(Math.cos(way) * r * .77, Math.sin(way) * r * .77, Math.max(.9, size), 0, turn); context.fillStyle = cell.paint; context.fill(); }
    return;
  }
  // Round bodies
  if (kind === "head" || kind === "wash") {
    // Yoke: lugs at both sides, at right angles to the light.
    context.save();
    context.rotate((angle ?? Math.PI / 2) - Math.PI / 2);
    context.fillStyle = casing; context.strokeStyle = rim; context.lineWidth = line * .8;
    for (const side of [-1, 1]) { context.beginPath(); context.roundRect(side * r * 1.05 - r * .13, -r * .24, r * .26, r * .48, r * .07); context.fill(); context.stroke(); }
    context.restore();
  }
  shell(context, () => context.arc(0, 0, r * .95, 0, turn), line);
  const inside = r * (kind === "lamp" ? .74 : .7);
  if (many) {
    // Rings from the outside to the centre.
    const rings = Math.min(cells.length, 4);
    for (let ring = rings - 1; ring >= 0; ring--) { const cell = at(ring / rings); context.beginPath(); context.arc(0, 0, inside * (ring + 1) / rings, 0, turn); context.fillStyle = cell.paint; context.fill(); }
  } else lens(context, 0, 0, inside, one.paint, one.level);
  if ((kind === "par" || kind === "wash") && !many && r > 10) {
    // Single LEDs of the lamp.
    context.fillStyle = one.level > .3 ? "#ffffff80" : "#ffffff30";
    for (let index = 0; index < 7; index++) { const way = index * turn / 6; context.beginPath(); context.arc(index < 6 ? Math.cos(way) * inside * .58 : 0, index < 6 ? Math.sin(way) * inside * .58 : 0, inside * .15, 0, turn); context.fill(); }
  }
  if (kind === "lamp") {
    // Filament in front of the mirror.
    context.beginPath(); const c = inside * .5;
    context.moveTo(-c, c * .5); context.lineTo(-c * .5, -c * .4); context.lineTo(0, c * .4); context.lineTo(c * .5, -c * .4); context.lineTo(c, c * .5);
    context.strokeStyle = one.level > .3 ? "#0007" : "#ffffff80"; context.lineWidth = Math.max(1, w * .05); context.stroke();
  }
  if ((kind === "head" || kind === "wash") && angle !== null) {
    // The mark shows where the head points.
    context.save(); context.rotate(angle);
    context.beginPath(); context.moveTo(r * 1.32, 0); context.lineTo(r * .9, -r * .27); context.lineTo(r * .9, r * .27); context.closePath();
    context.fillStyle = "#fff"; context.fill(); context.strokeStyle = casing; context.lineWidth = line * .7; context.stroke();
    context.restore();
  }
  if (closed) { context.beginPath(); context.moveTo(-inside * .7, inside * .7); context.lineTo(inside * .7, -inside * .7); context.strokeStyle = "#fff"; context.lineWidth = Math.max(1.4, w * .06); context.stroke(); }
}
/** Marks around a chosen fixture: four corners. */
export function drawMarks(context, w, h) {
  const x = w / 2 + 3.5, y = h / 2 + 3.5, long = Math.min(5, w / 3, h / 2 + 1);
  context.strokeStyle = "#fff"; context.lineWidth = 1.6; context.lineCap = "round";
  context.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { context.moveTo(sx * x, sy * (y - long)); context.lineTo(sx * x, sy * y); context.lineTo(sx * (x - long), sy * y); }
  context.stroke();
}
