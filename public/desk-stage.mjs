import {button, el, iconButton, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {beamOf, fitView, headAngle, iconSize, neighbour, placeLabels, planDrawings, snapPoint, stageItems} from "./desk-geometry.mjs";
import {angleText, positionDial} from "./desk-dials.mjs";
import {figure, truss} from "./desk-figures.mjs";

/* Preview of the desk: the stage with trusses and people, every fixture with its real light – position,
   colour, brightness, beam angle and shutter. The light is painted on a canvas; names and click areas are
   ordinary buttons on top of it. Nothing here writes DMX. */

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const degree = Math.PI / 180;
const mac = /Mac/.test(globalThis.navigator?.platform ?? "");
const warm = [1, .93, .82];

/* ---------- light as pictures ---------- */

// A cone of light, brightest at the lens, soft at the sides. shape: width at the lens / width at the end.
const shapes = [.05, .1, .18, .3, .5, .8];
const coneSize = [96, 224];
const masks = new Map(), tints = new Map();
function mask(shape) {
  if (masks.has(shape)) return masks.get(shape);
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d"), glow = shape === "glow", [w, h] = glow ? [96, 96] : coneSize;
  canvas.width = w; canvas.height = h;
  const image = context.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let alpha;
    if (glow) { const far = Math.hypot(x + .5 - w / 2, y + .5 - h / 2) / (w / 2); alpha = far >= 1 ? 0 : (1 - far) ** 2.4; }
    else {
      const t = (y + .5) / h, half = (shape + (1 - shape) * t) * w / 2, e = Math.abs(x + .5 - w / 2) / half;
      if (e >= 1) alpha = 0;
      else {
        const side = clamp((1 - e) / (.42 + .4 * t)), soft = side * side * (3 - 2 * side);
        alpha = soft * (.94 * (1 - t) ** 1.55 + .1 * (1 - t)) * (.82 + .18 * (1 - e));
      }
    }
    image.data.set([255, 255, 255, Math.round(alpha * 255)], (y * w + x) * 4);
  }
  context.putImageData(image, 0, 0);
  masks.set(shape, canvas);
  return canvas;
}
/** The cone or glow in one colour; the last colours stay in memory. */
function tinted(shape, color) {
  const [r, g, b] = color.map(value => Math.round(clamp(value) * 31) * 8 + (value > .5 ? 7 : 0)), key = `${shape}|${r}|${g}|${b}`;
  let canvas = tints.get(key);
  if (canvas) { tints.delete(key); tints.set(key, canvas); return canvas; }
  const source = mask(shape);
  canvas = tints.size > 150 ? tints.values().next().value : document.createElement("canvas");
  if (tints.size > 150) tints.delete(tints.keys().next().value);
  canvas.width = source.width; canvas.height = source.height;
  const context = canvas.getContext("2d");
  context.drawImage(source, 0, 0);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = `rgb(${r},${g},${b})`;
  context.fillRect(0, 0, canvas.width, canvas.height);
  tints.set(key, canvas);
  return canvas;
}
const css = (color, alpha = 1) => `rgba(${color.map(value => Math.round(clamp(value) * 255)).join(",")},${alpha})`;
/** Visible colour of a light: white channel and lights without colours included. */
export function visibleColor(value, plain = false) {
  if (plain || !value.color) return warm;
  const white = clamp(value.white ?? 0);
  return value.color.map(part => clamp(part + white * (1 - part)));
}

/* ---------- preview ---------- */

/** selection() returns the ordered Set, select(Set) stores it; values are read with paint(). */
export function createStage({host, getProgram, getFixtures, getObjects, getRoom, cellsOf, selection, select, selectable, marked = () => false,
  onOpen = () => {}, onMenu = () => {}, onScroll = () => {}, onPosition = () => {}, onPlace = () => {}, onHome = () => {}, onEditing = () => {}}) {
  const node = el("section", "", "lk-preview");
  node.setAttribute("aria-label", localize("Vorschau der Bühne"));
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  const field = el("div", "", "lk-preview-field"), frame = el("i", "", "lk-preview-frame"), state = el("span", "", "lk-preview-state"), guides = el("div", "", "dk-guides");
  frame.hidden = true;
  const view = {zoom: 1, x: .5, y: .5};
  const zoomBox = el("div", "", "lk-preview-zoom");
  const zoomOut = iconButton("Vorschau verkleinern", "minus", () => zoomTo(view.zoom / 1.4)), zoomIn = iconButton("Vorschau vergrößern", "plus", () => zoomTo(view.zoom * 1.4));
  const zoomAll = button("100 %", () => { Object.assign(view, {x: .5, y: .5}); zoomTo(1); });
  zoomAll.title = localize("Ganze Bühne zeigen");
  zoomBox.append(zoomOut, zoomAll, zoomIn);
  const arrow = el("i", "", "dk-aim");
  arrow.hidden = true;
  arrow.title = localize("Ziehen: Lichtrichtung in der Vorschau");
  node.append(canvas, field, guides, arrow, frame, state, zoomBox);

  let items = [], drawings = [], signature = "", map = null, back = null, front = null, dirty = true, lastKey = "", editing = false, highlight = false;
  let width = 0, height = 0, dpr = 1, last = {values: {}, master: 1};
  const byId = uuid => items.find(item => item.uuid === uuid);
  const px = item => clamp(item.width * map.scale, item.kind === "bar" ? 26 : 14, item.kind === "bar" ? 2000 : 46);
  const py = item => item.kind === "bar" ? clamp(item.height * map.scale, 7, 20) : item.kind === "panel" ? px(item) * .6 : px(item);

  function refresh() {
    const program = getProgram(), room = getRoom?.();
    const next = JSON.stringify([getFixtures().map(item => [item.id, item.x, item.y, item.shortName, item.name, item.rotation, item.definition?.type]), Object.entries(program.fixtures).map(([uuid, info]) => [uuid, info.fixture, info.cells]),
      program.storage ?? 0, program.stage, program.stage?.drawings ? 0 : getObjects(), room?.width, room?.depth]);
    if (next !== signature) {
      signature = next;
      items = stageItems(program, getFixtures(), {room, cellsOf}).filter(item => !program.storage?.includes(item.uuid));
      drawings = program.stage?.drawings ?? planDrawings(getObjects(), room);
      build();
      layout();
    }
    const chosen = [...selection()], can = selectable();
    for (const item of items) {
      const index = chosen.indexOf(item.uuid);
      item.node.setAttribute("aria-pressed", String(index >= 0));
      item.node.tabIndex = can && (index === 0 || !chosen.length && item === items[0]) ? 0 : -1;
      item.node.dataset.marked = String(marked(item.uuid));
      item.order.textContent = index >= 0 && chosen.length > 1 && chosen.length < 13 ? String(index + 1) : "";
    }
    node.dataset.selectable = String(can);
    node.dataset.editing = String(editing);
    dirty = true;
    placeArrow();
  }
  function build() {
    for (const item of items) {
      const box = button("", event => { if (event.detail === 0 && selectable()) pick(item.uuid, event); }, "lk-fixture");
      box.dataset.uuid = item.uuid;
      box.title = item.fixture.name;
      box.setAttribute("aria-label", item.fixture.name);
      const name = el("span", "", "lk-name");
      item.order = el("small");
      name.append(el("i"), named("span", item.name), item.order);
      box.append(name);
      Object.assign(item, {node: box, label: name});
    }
    field.replaceChildren(...items.map(item => item.node));
  }
  function layout() {
    ({clientWidth: width, clientHeight: height} = node);
    if (!width || !height) return;
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    // Labels stand above the fixtures, so there is a little more room at the top.
    map = fitView([...items, ...drawings.filter(item => item.kind !== "text")].map(item => item.points ? bounds(item) : item), {width, height, margin: Math.min(34, height * .09), view});
    zoomAll.lastChild.textContent = `${Math.round(view.zoom * 100)} %`;
    zoomOut.disabled = view.zoom <= 1; zoomIn.disabled = view.zoom >= 8;
    zoomBox.dataset.quiet = String(view.zoom === 1);
    const boxes = items.map(item => {
      const x = map.x(item.x), y = map.y(item.y), turn = item.rotation * degree, w = px(item) / 2, h = py(item) / 2;
      item.rx = Math.abs(Math.cos(turn)) * w + Math.abs(Math.sin(turn)) * h; item.ry = Math.abs(Math.sin(turn)) * w + Math.abs(Math.cos(turn)) * h;
      Object.assign(item.node.style, {left: `${x - item.rx - 2}px`, top: `${y - item.ry - 2}px`, width: `${item.rx * 2 + 4}px`, height: `${item.ry * 2 + 4}px`});
      item.wide ??= item.label.offsetWidth;
      return {x, y, rx: item.rx, ry: item.ry, width: item.wide || 24, height: 15};
    });
    placeLabels(boxes, {width, height}).forEach(({side, crowded}, index) => { items[index].node.dataset.side = side; items[index].node.dataset.crowded = String(crowded); });
    paintDrawings();
    dirty = true;
    placeArrow();
  }
  const bounds = ({points}) => { const xs = points.map(point => point[0]), ys = points.map(point => point[1]), [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; return {x: (l + r) / 2, y: (t + b) / 2, width: r - l, height: b - t}; };
  const layer = () => { const sheet = document.createElement("canvas"); sheet.width = canvas.width; sheet.height = canvas.height; const paint = sheet.getContext("2d"); paint.scale(dpr, dpr); return [sheet, paint]; };

  /** Trusses, areas and texts lie behind the light, people and loudspeakers in front of it. */
  function paintDrawings() {
    let behind, before;
    [back, behind] = layer(); [front, before] = layer();
    for (const item of drawings) {
      const paint = item.kind === "figure" ? before : behind, x = map.x(item.x), y = map.y(item.y), w = item.width * map.scale, h = item.height * map.scale;
      paint.save();
      if (item.points || item.arc) {
        let points = item.points?.map(point => [map.x(point[0]), map.y(point[1])]);
        if (item.arc) {
          points = [];
          const [from, to] = item.arc, steps = Math.max(6, Math.round(Math.abs(to - from) / 9));
          for (let step = 0; step <= steps; step++) { const angle = (from + (to - from) * step / steps) * degree; points.push([x + Math.cos(angle) * w / 2, y + Math.sin(angle) * h / 2]); }
        }
        paint.strokeStyle = item.color ?? "#fff";
        paint.globalAlpha = .5;
        if (item.kind === "truss") truss(paint, points, Math.max(4, item.thick * map.scale));
        else { paint.lineWidth = clamp(item.thick * map.scale, 1, 6); paint.beginPath(); points.forEach((point, index) => paint[index ? "lineTo" : "moveTo"](...point)); paint.stroke(); }
        paint.restore();
        continue;
      }
      paint.translate(x, y);
      if (item.rotation) paint.rotate(item.rotation * degree);
      if (item.kind === "truss" || item.kind === "line") {
        paint.strokeStyle = "#fff"; paint.globalAlpha = .5;
        const flat = w >= h, ends = flat ? [[-w / 2, 0], [w / 2, 0]] : [[0, -h / 2], [0, h / 2]];
        if (item.kind === "truss") truss(paint, ends, clamp(Math.min(w, h), 5, 14)); else { paint.lineWidth = 1.5; paint.beginPath(); paint.moveTo(...ends[0]); paint.lineTo(...ends[1]); paint.stroke(); }
      } else if (item.kind === "area") {
        paint.beginPath();
        if (item.round) paint.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); else paint.roundRect(-w / 2, -h / 2, w, h, Math.min(6, w / 8));
        paint.fillStyle = item.color ?? "#fff"; paint.globalAlpha = item.soft ? .05 : item.filled ? .16 : 0; paint.fill();
        paint.strokeStyle = "#fff"; paint.globalAlpha = item.soft ? .16 : .34; paint.lineWidth = 1; paint.stroke();
      } else if (item.kind === "figure") {
        paint.globalAlpha = item.figure === "speaker" ? .34 : .5;
        if (item.mirror) paint.scale(-1, 1);
        // People are at least large enough to be recognised.
        const grow = Math.max(1, 26 / Math.max(1, h));
        const picture = figure(item.figure, w * grow * dpr, h * grow * dpr);
        paint.drawImage(picture, -w * grow / 2, -h * grow / 2, w * grow, h * grow);
      } else if (item.kind === "text") {
        paint.fillStyle = "#fff"; paint.globalAlpha = .6; paint.textAlign = "center"; paint.textBaseline = "middle";
        paint.font = `600 ${clamp(item.height * map.scale * .82, 9, 24)}px -apple-system,"Segoe UI",system-ui,sans-serif`;
        paint.fillText(item.text, 0, 0);
      }
      paint.restore();
    }
  }

  /** One beam: from the lens at (x, y) into `angle`; half: half width at the lens. */
  function beam(x, y, angle, length, half, spread, color, alpha) {
    const end = half + Math.tan(Math.min(spread, 2.2) / 2) * length, ratio = half / end;
    const shape = shapes.reduce((best, item) => Math.abs(item - ratio) < Math.abs(best - ratio) ? item : best);
    context.save();
    context.translate(x, y);
    context.rotate(angle - Math.PI / 2);
    context.globalAlpha = alpha;
    context.drawImage(tinted(shape, color), -end, 0, end * 2, length);
    context.restore();
  }
  function glow(x, y, r, color, alpha) { context.globalAlpha = alpha; context.drawImage(tinted("glow", color), x - r, y - r, r * 2, r * 2); }

  const strobing = value => value.shutter === 2 && value.strobe > 0;
  function draw(values, master, time) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.drawImage(back, 0, 0, width, height);
    context.globalCompositeOperation = "screen";
    const lit = items.map(item => {
      const value = highlight && selection().has(item.uuid) ? {...values[item.uuid], intensity: 1, color: [1, 1, 1], white: 0, shutter: 1, cells: null} : values[item.uuid] ?? {};
      // Flashing light blinks slowly here, however fast the fixture does it.
      const open = value.shutter === 0 ? 0 : strobing(value) && Math.floor(time * 4) % 2 ? .12 : 1;
      const plain = !item.fixtureColor && !value.color && !value.cells?.some(cell => cell?.color);
      const cells = item.cells > 1 && value.cells?.length ? Array.from({length: item.cells}, (_, index) => { const cell = value.cells[index] ?? {}; return {level: clamp(cell.intensity ?? value.intensity ?? 0) * master * open, color: visibleColor({...value, ...cell}, plain)}; }) : null;
      const level = cells ? Math.max(...cells.map(cell => cell.level)) : clamp(value.intensity ?? 0) * master * open;
      return {item, value, cells, level, color: cells ? mix(cells) : visibleColor(value, plain)};
    });
    for (const {item, value, cells, level, color} of lit) {
      const x = map.x(item.x), y = map.y(item.y), size = px(item), way = item.hidden ? null : beamOf(item, value, level), bright = level ** .7;
      if (level > .004 && item.kind !== "bar") glow(x, y, size * (item.away ? 3.4 : 2.1), color, bright * (item.away ? .8 : .62));
      if (!way) continue;
      const length = way.length * Math.max(iconSize * 8.5 * map.scale, size * 5.5);
      if (item.kind === "bar" || item.kind === "panel" && cells) {
        const count = Math.min(cells?.length ?? 4, 12), turn = item.rotation * degree, step = size / count;
        // The light leaves the bar on its whole length; seen along the bar it is only as wide as the bar is thick.
        const half = Math.max(3, step / 2 * Math.abs(Math.sin(way.angle - turn)));
        for (let index = 0; index < count; index++) {
          const part = cells ? cells[Math.floor(index * cells.length / count)] : {level, color}, at = (index + .5) * step - size / 2;
          if (part.level > .004) beam(x + Math.cos(turn) * at, y + Math.sin(turn) * at, way.angle, length * .8, half, way.spread, part.color, part.level ** .7 * .75);
        }
      } else beam(x, y, way.angle, length, size * .3, way.spread, color, bright * .95);
    }
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.drawImage(front, 0, 0, width, height);
    for (const entry of lit) body(entry);
  }
  const mix = cells => { const sum = [0, 0, 0]; let weight = 0; for (const {level, color} of cells) { for (let axis = 0; axis < 3; axis++) sum[axis] += color[axis] * level; weight += level; } return weight > 0 ? sum.map(value => value / weight) : cells[0].color; };

  /** Lens in the colour of the light: dark glass when the light is off. */
  const lens = (color, level) => css([.13, .13, .15].map((dark, axis) => dark + (color[axis] - dark) * clamp(level ** .55)));
  function body({item, value, cells, level, color}) {
    const x = map.x(item.x), y = map.y(item.y), w = px(item), h = py(item), r = w / 2;
    context.save();
    context.translate(x, y);
    context.lineWidth = Math.max(1, w * .055);
    if (item.kind === "bar" || item.kind === "panel") {
      context.rotate(item.rotation * degree);
      context.lineWidth = Math.max(1, h * .1);
      shell(() => context.roundRect(-w / 2, -h / 2, w, h, Math.min(4, h / 3)));
      const count = cells ? Math.min(cells.length, Math.max(3, Math.floor(w / 5))) : Math.max(3, Math.min(8, Math.floor(w / 7))), step = (w - 4) / count;
      for (let index = 0; index < count; index++) {
        const part = cells ? cells[Math.floor(index * cells.length / count)] : {level, color};
        context.fillStyle = lens(part.color, part.level);
        context.beginPath(); context.roundRect(-w / 2 + 2 + index * step + .5, -h / 2 + 2, Math.max(1.5, step - 1), h - 4, 1.5); context.fill();
      }
      context.restore();
      return;
    }
    if (item.kind === "head") {
      // Yoke and head: a rounded square with two arms.
      shell(() => context.roundRect(-r, -r, w, w, w * .24));
      context.beginPath(); context.moveTo(-r * .98, -r * .3); context.lineTo(-r * .98, r * .3); context.moveTo(r * .98, -r * .3); context.lineTo(r * .98, r * .3); context.lineWidth = Math.max(1.5, w * .1); context.stroke(); context.lineWidth = Math.max(1, w * .055);
    } else shell(() => context.arc(0, 0, r * .96, 0, Math.PI * 2));
    const inside = item.kind === "head" ? r * .7 : r * .72;
    if (cells) {
      // Rings from the outside to the centre.
      const rings = Math.min(cells.length, 4);
      for (let ring = rings - 1; ring >= 0; ring--) { const part = cells[Math.floor(ring * cells.length / rings)]; context.beginPath(); context.arc(0, 0, inside * (ring + 1) / rings, 0, Math.PI * 2); context.fillStyle = lens(part.color, part.level); context.fill(); }
    } else { context.beginPath(); context.arc(0, 0, inside, 0, Math.PI * 2); context.fillStyle = lens(color, level); context.fill(); }
    if (item.kind === "lamp") {
      // Bulb: a small cross as filament.
      context.beginPath(); const c = inside * .62; context.moveTo(-c, -c); context.lineTo(c, c); context.moveTo(c, -c); context.lineTo(-c, c); context.strokeStyle = level > .3 ? "#0006" : "#fff6"; context.lineWidth = Math.max(1, w * .06); context.stroke();
    }
    if (value.shutter === 0) { context.beginPath(); context.moveTo(-inside * .7, inside * .7); context.lineTo(inside * .7, -inside * .7); context.strokeStyle = "#fff"; context.lineWidth = 1.5; context.stroke(); }
    context.restore();
  }
  function shell(path) { context.beginPath(); path(); context.fillStyle = "#121215"; context.fill(); context.strokeStyle = "#ffffffd9"; context.stroke(); }

  /* ---------- zoom ---------- */
  const limitView = () => { const half = .5 / view.zoom; for (const axis of ["x", "y"]) view[axis] = clamp(view[axis], half, 1 - half); };
  function zoomTo(next, at = [.5, .5]) {
    const zoom = clamp(next, 1, 8);
    for (const [index, axis] of ["x", "y"].entries()) view[axis] += (at[index] - .5) * (1 / view.zoom - 1 / zoom);
    view.zoom = zoom;
    if (zoom === 1) Object.assign(view, {x: .5, y: .5});
    limitView();
    layout();
  }
  /** Shows the whole selection as large as possible. */
  function zoomToSelection() {
    const chosen = items.filter(item => selection().has(item.uuid));
    if (!chosen.length || !map) return;
    const xs = chosen.map(item => map.x(item.x)), ys = chosen.map(item => map.y(item.y));
    const w = Math.max(...xs) - Math.min(...xs) + 120, h = Math.max(...ys) - Math.min(...ys) + 120;
    const share = [((Math.min(...xs) + Math.max(...xs)) / 2 / width - .5) / view.zoom + view.x, ((Math.min(...ys) + Math.max(...ys)) / 2 / height - .5) / view.zoom + view.y];
    view.zoom = clamp(view.zoom * Math.min(width / w, height / h), 1, 8);
    [view.x, view.y] = share;
    limitView();
    layout();
  }
  node.addEventListener("wheel", event => {
    const box = node.getBoundingClientRect(), at = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height], delta = event.deltaY || event.deltaX;
    // Cmd (Mac) or Shift with the wheel turns the dimmer, together with Alt the hue – as on the desk itself.
    const value = mac ? event.metaKey : event.shiftKey && !event.ctrlKey;
    if (value && selection().size) { event.preventDefault(); onScroll(event.altKey ? "hue" : "dimmer", -delta); return; }
    if (event.ctrlKey || event.altKey) { event.preventDefault(); zoomTo(view.zoom * Math.exp(-delta * (Math.abs(delta) < 40 ? .012 : .003)), at); return; }
    if (view.zoom === 1) return;
    event.preventDefault();
    view.x += event.deltaX / box.width / view.zoom; view.y += event.deltaY / box.height / view.zoom;
    limitView();
    layout();
  }, {passive: false});

  /* ---------- pointer ---------- */
  function pick(uuid, event) {
    const more = event.shiftKey || event.metaKey || event.ctrlKey, set = more ? new Set(selection()) : new Set();
    if (more && set.has(uuid)) set.delete(uuid); else set.add(uuid);
    select(set);
  }
  let press = null, held = 0;
  const local = event => { const box = node.getBoundingClientRect(); return {x: event.clientX - box.left, y: event.clientY - box.top}; };
  node.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest(".lk-preview-zoom")) return;
    hud.close();
    if (!selectable() && view.zoom === 1) return;
    const uuid = event.target.closest(".lk-fixture")?.dataset.uuid ?? null, at = local(event);
    event.preventDefault();
    node.focus({preventScroll: true});
    node.setPointerCapture(event.pointerId);
    press = {id: event.pointerId, uuid, at, start: at, moved: false, event, kind: event.target === arrow ? "aim" : space || !selectable() ? "pan" : uuid ? "fixture" : "area", view: {...view}};
    if (press.kind === "fixture" && editing) {
      if (!selection().has(uuid)) pick(uuid, event), press.picked = true;
      press.chosen = items.filter(item => selection().has(item.uuid)).map(item => ({item, x: item.x, y: item.y}));
      press.lead = press.chosen.find(entry => entry.item.uuid === uuid);
    } else if (press.kind === "fixture" && byId(uuid)?.moving) held = setTimeout(() => { if (press && !press.moved) { if (!selection().has(uuid)) pick(uuid, {}); press.kind = "hud"; hud.open(uuid, true); } }, 420);
  });
  node.addEventListener("pointermove", event => {
    if (press?.id !== event.pointerId) return;
    const at = local(event), dx = at.x - press.start.x, dy = at.y - press.start.y;
    if (!press.moved && Math.hypot(dx, dy) < 4) return;
    press.moved = true;
    if (press.kind === "hud") { hud.follow(event); return; }
    clearTimeout(held);
    if (press.kind === "pan") { view.x = press.view.x - dx / width / view.zoom; view.y = press.view.y - dy / height / view.zoom; limitView(); layout(); return; }
    if (press.kind === "aim") { const item = byId([...selection()][0]); if (item) { const angle = Math.atan2(at.y - map.y(item.y), at.x - map.x(item.x)), step = 15 * degree, stop = Math.round(angle / step) * step; press.home = event.metaKey || event.ctrlKey || Math.abs(stop - angle) > 3 * degree ? angle : stop; item.home = press.home; placeArrow(); dirty = true; } return; }
    if (press.kind === "fixture") {
      if (!press.lead) return;
      let x = press.lead.x + dx / map.scale, y = press.lead.y + dy / map.scale;
      const chosen = new Set(press.chosen.map(entry => entry.item)), others = items.filter(item => !chosen.has(item));
      const snapped = event.metaKey || event.ctrlKey ? {x, y, guides: []} : snapPoint({x, y}, others, 4 / map.scale);
      ({x, y} = snapped);
      guides.replaceChildren(...snapped.guides.map(([axis, value]) => { const line = el("i"); line.dataset.axis = axis; line.style[axis === "x" ? "left" : "top"] = `${map[axis](value)}px`; return line; }));
      for (const entry of press.chosen) { entry.item.x = entry.x + x - press.lead.x; entry.item.y = entry.y + y - press.lead.y; Object.assign(entry.item.node.style, {left: `${map.x(entry.item.x) - entry.item.rx - 2}px`, top: `${map.y(entry.item.y) - entry.item.ry - 2}px`}); }
      placeArrow();
      dirty = true;
      return;
    }
    const area = {left: Math.min(at.x, press.start.x), top: Math.min(at.y, press.start.y), right: Math.max(at.x, press.start.x), bottom: Math.max(at.y, press.start.y)};
    frame.hidden = false;
    Object.assign(frame.style, {left: `${area.left}px`, top: `${area.top}px`, width: `${area.right - area.left}px`, height: `${area.bottom - area.top}px`});
    press.inside = items.filter(item => { const x = map.x(item.x), y = map.y(item.y); return x >= area.left && x <= area.right && y >= area.top && y <= area.bottom; });
    // The frame already shows what it will select.
    for (const item of items) item.node.toggleAttribute("data-hit", press.inside.includes(item));
  });
  const finish = event => {
    if (press?.id !== event.pointerId) return;
    clearTimeout(held);
    const done = press;
    press = null;
    frame.hidden = true;
    guides.replaceChildren();
    for (const item of items) item.node.removeAttribute("data-hit");
    if (event.type === "pointercancel") { signature = ""; refresh(); return; }
    if (done.kind === "hud") { if (done.moved) hud.close(); return; }
    if (done.kind === "pan") return;
    if (done.kind === "aim") { if (done.home !== undefined) onHome([...selection()], done.home); return; }
    if (done.kind === "fixture") {
      if (!done.moved) { if (!done.picked) pick(done.uuid, done.event); }
      else if (done.lead) onPlace(new Map(items.map(item => [item.uuid, item])), done.chosen.map(entry => entry.item.uuid));
      return;
    }
    if (done.moved) select(new Set([...(done.event.shiftKey ? selection() : []), ...(done.inside ?? []).map(item => item.uuid)]));
    else if (selection().size && !done.event.shiftKey) select(new Set());
  };
  node.addEventListener("pointerup", finish);
  node.addEventListener("pointercancel", finish);
  node.addEventListener("dblclick", event => { const uuid = event.target.closest(".lk-fixture")?.dataset.uuid; if (uuid && selectable() && !editing) onOpen(uuid); });
  node.addEventListener("contextmenu", event => {
    const uuid = event.target.closest(".lk-fixture")?.dataset.uuid ?? null;
    if (!selectable()) return;
    if (uuid && !selection().has(uuid)) select(new Set([uuid]));
    onMenu(event, uuid);
  });

  /* ---------- keys ---------- */
  let space = false, typed = "", typedAt = 0;
  node.tabIndex = 0;
  node.addEventListener("blur", () => { space = false; node.dataset.pan = "false"; });
  node.addEventListener("keyup", event => { if (event.key === " ") { space = false; node.dataset.pan = "false"; } });
  /** Keys of the preview; true when the key was used. */
  function key(event) {
    const primary = mac ? event.metaKey : event.ctrlKey;
    if (primary && ["+", "=", "-", "0"].includes(event.key)) {
      if (event.key === "0") { if (event.shiftKey) zoomToSelection(); else { Object.assign(view, {x: .5, y: .5}); zoomTo(1); } } else zoomTo(view.zoom * (event.key === "-" ? 1 / 1.4 : 1.4));
      return true;
    }
    if (!selectable() || primary) return false;
    if (event.key === " " && node.contains(document.activeElement)) { space = true; node.dataset.pan = "true"; return true; }
    if (event.key === "Escape") { if (hud.shown) { hud.close(); return true; } if (selection().size) { select(new Set()); return true; } return false; }
    if (event.key.startsWith("Arrow")) {
      const chosen = [...selection()].map(byId).filter(Boolean);
      if (editing && chosen.length) {
        const by = event.shiftKey ? 5 : 1, [dx, dy] = {ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by]}[event.key];
        for (const item of chosen) { item.x += dx; item.y += dy; }
        onPlace(new Map(items.map(item => [item.uuid, item])), chosen.map(item => item.uuid));
        return true;
      }
      const from = chosen.at(-1), next = from ? neighbour(items, from, event.key) : [...items].sort((a, b) => a.y - b.y || a.x - b.x)[0];
      if (next) { select(new Set([...(event.shiftKey ? selection() : []), next.uuid])); next.node.scrollIntoView?.({block: "nearest"}); }
      return true;
    }
    return false;
  }
  /** Typing a short name selects the fixture ("P12"); true while the letters fit a name. */
  function typeName(letter) {
    if (!selectable()) return false;
    const now = performance.now();
    typed = now - typedAt < 1100 ? typed + letter.toLocaleLowerCase() : letter.toLocaleLowerCase();
    typedAt = now;
    const fits = items.filter(item => item.name.toLocaleLowerCase().startsWith(typed));
    if (!fits.length || typed.length < 2) return typed.length > 1 && fits.length > 0;
    const exact = fits.filter(item => item.name.toLocaleLowerCase() === typed);
    if (exact.length) select(new Set(exact.map(item => item.uuid)));
    return exact.length > 0;
  }

  /* ---------- position in the preview ---------- */
  const hud = (() => {
    const box = el("div", "", "dk-hud"), panel = el("div", "", "dk-hud-panel"), pan = el("output"), tilt = el("output");
    box.hidden = true;
    const dial = positionDial({onInput: value => { show(value); onPosition(value); }});
    const reading = (label, output) => { const row = el("span"); row.append(el("small", label), output); return row; };
    const set = change => { const value = {...dial.value, ...change(dial.value)}; dial.put(value.pan, value.tilt); };
    const row = el("div", "", "dk-hud-row");
    row.append(button("0°", () => set(() => ({pan: 0}))), button("180°", () => set(({pan}) => ({pan: pan > 0 ? pan - Math.PI : pan + Math.PI}))), button("Kippen", () => set(({tilt}) => ({tilt: -tilt}))));
    row.children[0].title = localize("Pan auf die Grundstellung"); row.children[1].title = localize("Pan um eine halbe Drehung"); row.children[2].title = localize("Kopf auf die andere Seite kippen, gleiche Richtung wie Pan 180°");
    panel.append(el("b", "Position"), reading("Pan", pan), reading("Tilt", tilt), row);
    box.append(dial.node, panel);
    host.append(box);
    const show = value => { pan.textContent = angleText(value.pan); pan.dataset.sign = String(Math.sign(Math.round(value.pan * 100))); tilt.textContent = angleText(value.tilt); };
    document.addEventListener("pointerdown", event => { if (!box.hidden && !box.contains(event.target) && !node.contains(event.target)) api.close(); });
    box.addEventListener("keydown", event => { if (event.key === "Escape" || event.key === "Enter") { event.preventDefault(); event.stopPropagation(); api.close(); node.focus({preventScroll: true}); } });
    const api = {
      get shown() { return !box.hidden; },
      open(uuid) {
        const item = byId(uuid);
        if (!item?.moving || !map) return;
        const value = last.values[uuid] ?? {}, now = {pan: value.pan ?? 0, tilt: value.tilt ?? Math.PI / 2};
        dial.set(now, {home: item.home, flip: item.flip});
        show(now);
        const outer = host.getBoundingClientRect(), inner = node.getBoundingClientRect(), half = 100;
        const x = clamp(inner.left - outer.left + map.x(item.x), half + 4, outer.width - half - 4), y = clamp(inner.top - outer.top + map.y(item.y), half + 4, outer.height - half - 4);
        Object.assign(box.style, {left: `${x}px`, top: `${y}px`});
        box.dataset.side = x > outer.width - half - 190 ? "left" : "right";
        box.hidden = false;
      },
      follow(event) { dial.move(event); },
      close() { if (!box.hidden) box.hidden = true; }
    };
    return api;
  })();

  /** Handle for the direction of the light while the preview is edited. */
  function placeArrow() {
    const item = editing && map && selection().size === 1 ? byId([...selection()][0]) : null;
    arrow.hidden = !item;
    if (!item) return;
    const far = Math.max(item.rx, item.ry) + 30;
    Object.assign(arrow.style, {left: `${map.x(item.x) + Math.cos(item.home) * far}px`, top: `${map.y(item.y) + Math.sin(item.home) * far}px`, rotate: `${item.home / degree}deg`});
  }

  new ResizeObserver(layout).observe(node);
  let blink = -1;
  return {
    node, refresh, layout, key, typeName, zoomTo, zoomToSelection,
    get items() { return items; },
    get zoom() { return view.zoom; },
    get editing() { return editing; },
    setEditing(on) { editing = Boolean(on); hud.close(); refresh(); onEditing(editing); },
    get highlight() { return highlight; },
    setHighlight(on) { highlight = Boolean(on); dirty = true; },
    openPosition(uuid) { hud.open(uuid); },
    closePosition: hud.close,
    get positionShown() { return hud.shown; },
    label(text) { if (state.textContent !== text) state.textContent = text; state.hidden = !text; },
    /** Same as in the room of the other fixture: used by "same kind". */
    sameKind(uuid) { const model = byId(uuid)?.fixture; return items.filter(item => (item.fixture.profileRef?.id ?? item.fixture.profile) === (model?.profileRef?.id ?? model?.profile)).map(item => item.uuid); },
    /** Called for every picture; paints only when something looks different. */
    paint(values, master, time = performance.now() / 1000) {
      if (!map || !width) return;
      let key = "", flashing = false;
      for (const item of items) {
        const value = values[item.uuid];
        if (!value) continue;
        const color = value.color, n = part => Math.round((part ?? -1) * 160);
        key += `${n(value.intensity)},${color ? `${n(color[0])},${n(color[1])},${n(color[2])}` : ""},${n(value.white)},${n(value.pan)},${n(value.tilt)},${n(value.zoom)},${value.shutter ?? 1}`;
        if (value.cells) for (const cell of value.cells) key += `/${n(cell?.intensity)},${cell?.color ? `${n(cell.color[0])},${n(cell.color[1])},${n(cell.color[2])}` : ""}`;
        key += ";";
        flashing ||= strobing(value);
      }
      const step = flashing ? Math.floor(time * 4) % 2 : -1;
      if (!dirty && key === lastKey && master === last.master && step === blink) { last.values = values; return; }
      dirty = false; lastKey = key; blink = step; last = {values, master};
      draw(values, master, time);
    }
  };
}
export {headAngle};
