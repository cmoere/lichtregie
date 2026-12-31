import {previewOptics} from "./desk-space.mjs";
import {profileMode} from "./patch-model.mjs";
import {button, el, iconButton, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {beamOf, distances, fitView, headAngle, iconSize, neighbour, placeLabels, planDrawings, tagAt, tagSpot, rasterSteps, snapBox, snapValue, stageItems} from "./desk-geometry.mjs";
import {angleText, dialMenu, positionDial, rangeScale} from "./desk-dials.mjs";
import {figure, figures, truss} from "./desk-figures.mjs";
import {drawBody, drawMarks, glowsOnly, isFlat, isLong, isWide} from "./desk-bodies.mjs";
import {connectedTrusses, joinTruss, nearestOn, trussJoints, trussLine} from "./truss-join.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";
import {fitPicture, hasScreen, screenFaces} from "./screen-signal.mjs";
import {arcPoints, bendObject, hitObject, moveObject, normalizeObjects, resizeObject, toLocal, turnObject} from "./desk-objects.mjs";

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
  onOpen = () => {}, onMenu = () => {}, onScroll = () => {}, onPosition = () => {}, onStage = () => {}, onHome = () => {}, onEditing = () => {}, onObjects = () => {}, onDrop = () => {}, onText = () => {}, onDialMenu = () => {}, raster = () => ({snap: false, show: false, step: "middle"}), space3d = () => ({on: false}), onSpace = () => {}, onNotice = () => {}, groupOf = () => null, onTag = () => {}, signal = null, onSignal = () => {}}) {
  const node = el("section", "", "lk-preview");
  node.setAttribute("aria-label", localize("Vorschau der Bühne"));
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  const field = el("div", "", "lk-preview-field"), frame = el("i", "", "lk-preview-frame"), state = el("span", "", "lk-preview-state"), guides = el("div", "", "dk-guides"), grips = el("div", "", "dk-grips");
  frame.hidden = true;
  const view = {zoom: 1, x: .5, y: .5};
  const zoomBox = el("div", "", "lk-preview-zoom");
  const zoomOut = iconButton("Vorschau verkleinern", "minus", () => zoomTo(view.zoom / 1.4)), zoomIn = iconButton("Vorschau vergrößern", "plus", () => zoomTo(view.zoom * 1.4));
  const zoomAll = button("100 %", () => { Object.assign(view, {x: .5, y: .5}); zoomTo(1); });
  zoomAll.title = localize("Ganze Bühne zeigen");
  zoomBox.append(zoomOut, zoomAll, zoomIn);
  // 2D | 3D at the upper right; in 3D with a menu for the camera.
  const viewBox = el("div", "", "dk-view"), switchBox = el("div", "", "dk-view-switch");
  switchBox.setAttribute("role", "group");
  switchBox.setAttribute("aria-label", localize("Ansicht der Vorschau"));
  const flatButton = button("2D", () => change(false)), roomButton = button("3D", () => change(true));
  // Building the room takes a moment. The note is on screen before the work starts.
  const wait = el("div", "", "dk-wait"), waitText = el("span");
  wait.append(el("i"), waitText);
  wait.setAttribute("role", "status");
  wait.hidden = true;
  const painted = run => requestAnimationFrame(() => requestAnimationFrame(run));
  let waiting = 0, since = 0;
  function hold(text) { waiting++; since = performance.now(); waitText.textContent = localize(text); wait.hidden = false; }
  /** Gone when the picture is there, but not so fast that nobody could read it. */
  function release() { const mine = waiting; painted(() => setTimeout(() => { if (mine === waiting) wait.hidden = true; }, Math.max(0, 450 - (performance.now() - since)))); }
  function change(on) {
    if (Boolean(space3d().on) === on || editing) return;
    hold(on ? "3D-Ansicht wird geladen …" : "2D-Ansicht wird geladen …");
    flatButton.setAttribute("aria-pressed", String(!on)); roomButton.setAttribute("aria-pressed", String(on));
    painted(() => { onSpace({on}); if (!on || room3) release(); });
  }
  flatButton.title = localize("Vorschau als Zeichnung"); roomButton.title = localize("Vorschau räumlich: ziehen dreht, Mausrad zoomt");
  switchBox.append(flatButton, roomButton);
  const cameraButton = iconButton("Kamera und Raum", "camera", () => { const box = cameraButton.getBoundingClientRect(); onSpace({menu: {clientX: box.left, clientY: box.bottom + 5, preventDefault() {}, stopPropagation() {}}}); }, "dk-camera");
  cameraButton.setAttribute("aria-haspopup", "menu");
  const signalButton = iconButton("Beamer oder Videowall", "monitor", () => onSignal(), "dk-camera dk-signal-button");
  signalButton.hidden = !signal;
  signalButton.title = localize("Bild vom Beamer oder von der Videowall auf den Leinwänden zeigen");
  viewBox.append(zoomBox, cameraButton, signalButton, switchBox);
  const arrow = el("i", "", "dk-aim");
  arrow.hidden = true;
  arrow.title = localize("Ziehen: Lichtrichtung in der Vorschau");
  node.append(canvas, field, grips, guides, arrow, frame, state, wait, viewBox);

  let items = [], drawings = [], signature = "", map = null, back = null, front = [], screens = [], dirty = true, lastKey = "", editing = false, highlight = false, given = null, chosen = new Set(), fixedView = null;
  let hadPicture = false, forFile = false;
  let width = 0, height = 0, dpr = 1, last = {values: {}, master: 1};
  let room3 = null, loading = null;
  /** The room is shown while the stage is not being edited. */
  const inRoom = () => Boolean(space3d().on) && !editing;
  const roomInfo = uuid => ({tiltZero: getProgram().fixtures[uuid]?.tiltZero ?? Math.PI / 2, depth: getProgram().stage?.items?.[uuid]?.depth});
  function showRoom() {
    const on = inRoom();
    node.dataset.space = String(on && Boolean(room3));
    flatButton.setAttribute("aria-pressed", String(!on)); roomButton.setAttribute("aria-pressed", String(on));
    cameraButton.hidden = !on; roomButton.disabled = editing;
    if (!on) return;
    if (room3) { room3.set(space3d()); room3.update(items, drawings, roomInfo); return; }
    if (!loading) hold("3D-Ansicht wird geladen …");
    loading ??= import("./desk-stage3d.mjs").then(module => module.createStage3d({settings: space3d(), selected: selection, selectable, picture: pictureOf,
      onPick: (uuid, event) => { if (uuid) pick(uuid, event); else if (!event.shiftKey && selection().size) select(new Set()); },
      onOpen: uuid => { if (selectable()) onOpen(uuid); },
      onMenu: (event, uuid) => { if (uuid && !selection().has(uuid)) select(new Set([uuid])); onMenu(event, uuid); }}))
      .then(made => { room3 = made; if (hadPicture) room3.showPicture(signal); node.prepend(room3.node); room3.resize(width, height); dirty = true; refresh(); layout(); release(); })
      .catch(error => { loading = null; release(); onNotice(error); onSpace({on: false}); });
  }
  const byId = uuid => items.find(item => item.uuid === uuid);
  const px = item => clamp(item.width * map.scale, isLong(item.kind) ? 26 : 14, isWide(item.kind) || item.kind === "ring" ? 2000 : 60);
  /** Outline of a fixture on screen, for the name around it. */
  const bodyOf = item => ({hw: px(item) / 2, hh: py(item) / 2, turn: item.rotation * degree, round: !isWide(item.kind)});
  const py = item => isLong(item.kind) ? clamp(item.height * map.scale, item.kind === "hose" ? 4 : 7, 40) : isFlat(item.kind) ? Math.max(8, item.height * map.scale) : px(item);

  function refresh() {
    const program = getProgram(), room = getRoom?.();
    const next = JSON.stringify([getFixtures().map(item => [item.id, item.x, item.y, item.shortName, item.name, item.rotation, item.definition?.type]), Object.entries(program.fixtures).map(([uuid, info]) => [uuid, info.fixture, info.cells]),
      program.storage ?? 0, program.stage, program.stage?.drawings ? 0 : getObjects(), room?.width, room?.depth]);
    if (next !== signature) {
      signature = next;
      items = stageItems(program, getFixtures(), {room, cellsOf}).filter(item => !program.storage?.includes(item.uuid));
      drawings = normalizeObjects(program.stage?.drawings ?? planDrawings(getObjects(), room));
      given = drawings;
      chosen = new Set([...chosen].filter(id => drawings.some(item => item.id === id)));
      build();
      layout();
    }
    const picked = [...selection()], can = selectable();
    for (const item of items) {
      const index = picked.indexOf(item.uuid);
      item.node.setAttribute("aria-pressed", String(index >= 0));
      item.node.tabIndex = can && (index === 0 || !picked.length && item === items[0]) ? 0 : -1;
      item.node.dataset.marked = String(marked(item.uuid));
      item.order.textContent = index >= 0 && picked.length > 1 && picked.length < 13 ? String(index + 1) : "";
    }
    node.dataset.selectable = String(can);
    node.dataset.editing = String(editing);
    dirty = true;
    placeArrow();
    placeGrips();
    showRoom();
  }
  function build() {
    for (const item of items) {
      const box = button("", event => { if (event.detail === 0 && selectable()) pick(item.uuid, event); }, "lk-fixture");
      box.dataset.uuid = item.uuid; box.dataset.kind = item.kind;
      box.title = item.fixture.name;
      box.setAttribute("aria-label", item.fixture.name);
      const name = el("span", "", "lk-name");
      item.order = el("small");
      name.append(el("i"), named("span", item.name), item.order);
      box.append(name);
      name.title = editing ? localize("Ziehen: Kurzname um das Gerät herum verschieben") : "";
      Object.assign(item, {node: box, label: name});
    }
    field.replaceChildren(...items.map(item => item.node));
  }
  function layout() {
    ({clientWidth: width, clientHeight: height} = node);
    if (!width || !height) return;
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    room3?.resize(width, height);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    // Labels stand above the fixtures, so there is a little more room at the top.
    const boxes_ = () => [...items, ...drawings.filter(item => item.kind !== "text")].map(({x, y, width: w, height: h}) => ({x, y, width: w, height: h}));
    // While the stage is edited the view stays still, with some room around it.
    if (editing) fixedView ??= (() => {
      const all = boxes_();
      if (!all.length) return [{x: 100, y: 60, width: 200, height: 120}];
      const l = Math.min(...all.map(item => item.x - item.width / 2)), r = Math.max(...all.map(item => item.x + item.width / 2)), t = Math.min(...all.map(item => item.y - item.height / 2)), b = Math.max(...all.map(item => item.y + item.height / 2));
      return [{x: (l + r) / 2, y: (t + b) / 2, width: Math.max(60, r - l) * 1.1, height: Math.max(40, b - t) * 1.16}];
    })(); else fixedView = null;
    map = fitView(fixedView ?? boxes_(), {width, height, margin: Math.min(34, height * .09), view});
    zoomAll.lastChild.textContent = `${Math.round(view.zoom * 100)} %`;
    zoomOut.disabled = view.zoom <= 1; zoomIn.disabled = view.zoom >= 8;
    zoomBox.dataset.quiet = String(view.zoom === 1);
    const boxes = items.map(item => {
      const x = map.x(item.x), y = map.y(item.y), turn = item.rotation * degree, w = px(item) / 2, h = py(item) / 2;
      item.rx = Math.abs(Math.cos(turn)) * w + Math.abs(Math.sin(turn)) * h; item.ry = Math.abs(Math.sin(turn)) * w + Math.abs(Math.cos(turn)) * h;
      Object.assign(item.node.style, {left: `${x - item.rx - 2}px`, top: `${y - item.ry - 2}px`, width: `${item.rx * 2 + 4}px`, height: `${item.ry * 2 + 4}px`});
      item.wide ??= item.label.offsetWidth;
      return {x, y, rx: item.rx, ry: item.ry, width: item.wide || 24, height: 15, side: item.side, ...(item.tag ? {spot: tagSpot(item.tag, bodyOf(item), {width: item.wide || 24, height: 15})} : {})};
    });
    placeLabels(boxes, {width, height}).forEach(({side, crowded}, index) => { const spot = boxes[index].spot; items[index].node.dataset.side = side; items[index].node.dataset.crowded = String(crowded);
      Object.assign(items[index].label.style, spot ? {left: `calc(50% + ${spot.x}px)`, top: `calc(50% + ${spot.y}px)`} : {left: "", top: ""});
      // A name that lies on another light must not catch the click meant for that light.
      const {x, y, rx, ry, width: wide, height: high} = boxes[index], cx = x + (spot?.x ?? ({left: -1, right: 1}[side] ?? 0) * (rx + 2 + wide / 2)), cy = y + (spot?.y ?? ({top: -1, bottom: 1}[side] ?? 0) * (ry + 2 + high / 2));
      items[index].node.dataset.over = String(boxes.some((other, at) => at !== index && Math.abs(other.x - cx) < wide / 2 + other.rx * .7 && Math.abs(other.y - cy) < high / 2 + other.ry * .7));
    });
    paintDrawings();
    dirty = true;
    placeArrow();
    placeGrips();
    placeRaster();
  }
  const layer = () => { const sheet = document.createElement("canvas"); sheet.width = canvas.width; sheet.height = canvas.height; const paint = sheet.getContext("2d"); paint.scale(dpr, dpr); return [sheet, paint]; };

  const images = new Map();
  /** Picture of an object; undefined while it is loading. */
  function pictureOf(src) {
    if (typeof src !== "string" || !src.startsWith("data:image/")) return null;
    if (!images.has(src)) { const image = new Image(); images.set(src, null); image.onload = () => { images.set(src, image); if (map) { paintDrawings(); dirty = true; } }; image.src = src; }
    return images.get(src);
  }
  /** Trusses, areas and texts lie behind the light, people and equipment in front of it. */
  function paintDrawings() {
    let behind, before;
    [back, behind] = layer(); front = []; screens = [];
    const nextFront = () => { const [sheet, paint] = layer(); front.push(sheet); before = paint; };
    nextFront();
    const trusses = drawings.filter(item => item.kind === "truss"), joints = trussJoints(trusses.map(trussLine), .6);
    for (const item of drawings) {
      // What stands in front of a screen gets its own layer, so that the live picture is not drawn over it.
      if (signal?.video && screens.length && front.length === screens.length && (item.kind === "figure" || item.front)) nextFront();
      const paint = item.kind === "figure" || item.front ? before : behind, w = item.width * map.scale, h = item.height * map.scale, color = item.color ?? "#fff", strong = item.alpha ?? null;
      paint.save();
      paint.translate(map.x(item.x), map.y(item.y));
      if (item.rotation) paint.rotate(item.rotation * degree);
      paint.fillStyle = paint.strokeStyle = color;
      if (item.kind === "truss" || item.kind === "line") {
        const flat = w >= h, points = (item.arc ? arcPoints(item) : item.points ? item.points.map(([x, y]) => [x - item.x, y - item.y]) : flat ? [[-item.width / 2, 0], [item.width / 2, 0]] : [[0, -item.height / 2], [0, item.height / 2]]).map(([x, y]) => [x * map.scale, y * map.scale]);
        paint.globalAlpha = strong ?? .55;
        if (item.kind === "truss") truss(paint, points, item.thick ? Math.max(4, item.thick * map.scale) : clamp(Math.min(w, h), 5, 14));
        else { paint.lineWidth = clamp((item.thick ?? 1) * map.scale, 1, 40); paint.lineCap = paint.lineJoin = "round"; if (item.dashed) paint.setLineDash([paint.lineWidth * 3, paint.lineWidth * 2.4]); paint.beginPath(); points.forEach((point, index) => paint[index ? "lineTo" : "moveTo"](...point)); paint.stroke(); }
      } else if (item.kind === "area") {
        if (item.mirror || item.flipped) paint.scale(item.mirror ? -1 : 1, item.flipped ? -1 : 1);
        if (item.floor) {
          // Stage floor: a dark field that fades towards the audience, with a light edge at the back.
          const shade = paint.createLinearGradient(0, -h / 2, 0, h / 2);
          shade.addColorStop(0, "#000"); shade.addColorStop(1, "#0000");
          paint.globalAlpha = strong ?? .5; paint.fillStyle = shade; paint.fillRect(-w / 2, -h / 2, w, h);
          const edge = paint.createLinearGradient(-w / 2, 0, w / 2, 0); edge.addColorStop(0, "#fff0"); edge.addColorStop(.5, color); edge.addColorStop(1, "#fff0");
          paint.fillStyle = edge; paint.globalAlpha = .45; paint.fillRect(-w / 2, -h / 2 - .5, w, 1);
        } else {
          paint.beginPath();
          if (item.round) paint.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
          else if (item.triangle) { paint.moveTo(0, -h / 2); paint.lineTo(w / 2, h / 2); paint.lineTo(-w / 2, h / 2); paint.closePath(); }
          else paint.roundRect(-w / 2, -h / 2, w, h, item.corner !== undefined ? item.corner * Math.min(w, h) : Math.min(6, w / 8));
          paint.globalAlpha = item.soft ? .05 : item.filled ? strong ?? .16 : 0; paint.fill();
          paint.globalAlpha = item.soft ? .16 : item.filled ? Math.min(1, (strong ?? .16) * 2.1) : strong ?? .34; paint.lineWidth = clamp((item.thick ?? .25) * map.scale, 1, 30); paint.stroke();
        }
      } else if (item.kind === "figure") {
        paint.globalAlpha = strong ?? 1;
        if (item.mirror || item.flipped) paint.scale(item.mirror ? -1 : 1, item.flipped ? -1 : 1);
        // People are at least large enough to be recognised.
        const grow = Math.max(1, (figures[item.figure]?.group === "people" ? 26 : 9) / Math.max(1, h)), size = [w * grow, h * grow];
        paint.imageSmoothingQuality = "high";
        paint.drawImage(figure(item.figure, size[0] * dpr, size[1] * dpr, item.color?.slice(0, 7) ?? null), -size[0] / 2, -size[1] / 2, ...size);
        if (signal?.video && hasScreen(item) && screens.length < 8) screens.push({item, size, layer: front.length - 1});
      } else if (item.kind === "image") {
        const picture = pictureOf(item.src);
        if (item.mirror || item.flipped) paint.scale(item.mirror ? -1 : 1, item.flipped ? -1 : 1);
        paint.globalAlpha = strong ?? 1;
        if (picture) paint.drawImage(picture, -w / 2, -h / 2, w, h); else { paint.globalAlpha = .3; paint.lineWidth = 1; paint.strokeRect(-w / 2, -h / 2, w, h); }
      } else if (item.kind === "text") {
        paint.globalAlpha = strong ?? .7; paint.textAlign = "center"; paint.textBaseline = "middle";
        const lines = String(item.text ?? "").split("\n"), size = clamp(item.height / lines.length * map.scale * .82, 9, 220);
        paint.font = `${item.light ? 400 : 600} ${size}px -apple-system,"Segoe UI",system-ui,sans-serif`;
        lines.forEach((text, index) => paint.fillText(text, 0, (index - (lines.length - 1) / 2) * size * 1.18));
      }
      paint.restore();
    }
    // A corner block where trusses are connected.
    for (const {x, y, angle, members} of joints) {
      const thick = Math.max(6, Math.max(...members.map(index => trusses[index].thick ?? 5)) * map.scale) * 1.18, half = thick / 2;
      behind.save();
      behind.translate(map.x(x), map.y(y)); behind.rotate(angle);
      behind.fillStyle = "#3b3b42"; behind.globalAlpha = 1; behind.beginPath(); behind.roundRect(-half, -half, thick, thick, Math.min(2, thick / 6)); behind.fill();
      behind.strokeStyle = trusses[members[0]].color ?? "#fff"; behind.globalAlpha = .75; behind.lineWidth = clamp(thick / 9, .8, 2); behind.stroke();
      behind.beginPath(); behind.moveTo(-half, -half); behind.lineTo(half, half); behind.moveTo(half, -half); behind.lineTo(-half, half); behind.globalAlpha = .4; behind.stroke();
      behind.restore();
    }
  }
  /** The live picture of the projector or video wall on the screens of one layer. */
  function paintScreens(layer) {
    const picture = signal?.video, shown = signal?.size;
    if (!picture || !shown || forFile) return;
    for (const {item, size: [w, h]} of screens.filter(entry => entry.layer === layer)) {
      const [wide, tall] = modelSizes[item.figure], stretch = w / h / figures[item.figure].ratio;
      // The body keeps its proportions and stands at the bottom of its box, as in figure().
      const sy = Math.min(w / wide / stretch, h / tall), sx = sy * stretch;
      context.save();
      context.translate(map.x(item.x), map.y(item.y));
      if (item.rotation) context.rotate(item.rotation * degree);
      if (item.flipped) context.scale(1, -1);
      context.globalAlpha = item.alpha ?? 1;
      for (const [middle, low, fw, fh, , turn = 0, from = 0, share = 1] of screenFaces[item.figure]) {
        const width = fw * sx * Math.cos(turn * degree), height = fh * sy, x = (item.mirror ? -middle : middle) * sx - width / 2, y = h / 2 - (low + fh) * sy;
        const fit = fitPicture(shown, {w: fw * sx, h: height}, {fill: signal.choice.fill, from, share});
        if (!fit) continue;
        context.fillStyle = "#000"; context.fillRect(x, y, width, height);
        // Turned round (behind the stage) the picture still reads the right way.
        context.save(); context.translate(0, y + height / 2); if (item.flipped) context.scale(1, -1);
        context.drawImage(picture, fit.source.x, fit.source.y, fit.source.w, fit.source.h, x + fit.target.x * width, (fit.target.y - .5) * height, fit.target.w * width, fit.target.h * height);
        context.restore();
      }
      context.restore();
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
  /** What every fixture shows: brightness and colour as a whole and per cell. */
  const litOf = (values, master, time) => items.map(item => {
    const value = highlight && selection().has(item.uuid) ? {...values[item.uuid], intensity: 1, color: [1, 1, 1], white: 0, shutter: 1, cells: null} : values[item.uuid] ?? {};
    // Flashing light blinks slowly here, however fast the fixture does it.
    const open = value.shutter === 0 ? 0 : strobing(value) && Math.floor(time * 4) % 2 ? .12 : 1;
    const plain = !item.fixtureColor && !value.color && !value.cells?.some(cell => cell?.color);
    const cells = item.cells > 1 && value.cells?.length ? Array.from({length: item.cells}, (_, index) => { const cell = value.cells[index] ?? {}; return {level: clamp(cell.intensity ?? value.intensity ?? 0) * master * open, color: plain && item.gel ? item.gel : visibleColor({...value, ...cell}, plain)}; }) : null;
    const level = cells ? Math.max(...cells.map(cell => cell.level)) : clamp(value.intensity ?? 0) * master * open;
    let optics=null;
    if (inRoom() && value.custom) {
      const info=getProgram().fixtures[item.uuid];
      const fixture=getFixtures().find(f=>f.id===info?.fixture);
      optics=previewOptics(info?.map,profileMode(fixture),value.custom);
    }
    return {item, value, cells, level, optics, color: cells ? mix(cells) : plain && item.gel ? item.gel : visibleColor(value, plain)};
  });
  function draw(values, master, time) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.drawImage(back, 0, 0, width, height);
    context.globalCompositeOperation = "screen";
    const lit = litOf(values, master, time);
    for (const {item, value, cells, level, color} of lit) {
      const x = map.x(item.x), y = map.y(item.y), size = px(item), way = item.hidden || glowsOnly(item.kind) ? null : beamOf(item, value, level), bright = level ** .7;
      if (item.kind === "haze") continue;
      if (level > .004 && glowsOnly(item.kind) && !item.hidden) {
        // The glow follows the whole length.
        const thick = Math.max(py(item) * (item.kind === "hose" ? 7 : item.kind === "tube" ? 5 : 3), 16);
        context.save(); context.translate(x, y); context.rotate(item.rotation * degree);
        const parts = cells ? Math.min(cells.length, 8) : 1, step = size / parts;
        for (let index = 0; index < parts; index++) { const part = cells ? cells[Math.floor((index + .5) * cells.length / parts)] : {level, color}; if (part.level <= .004) continue; context.globalAlpha = part.level ** .7 * .85; context.drawImage(tinted("glow", part.color), -size / 2 + step * index - step * (parts > 1 ? .5 : .08), -thick / 2, step * (parts > 1 ? 2 : 1.16), thick); }
        context.restore();
      }
      if (level > .004 && !isLong(item.kind)) glow(x, y, size * (item.away ? 3.4 : 2.1), color, bright * (item.away ? .8 : .62));
      // A chosen moving head shows where it points even while its light is off.
      if (!way && item.moving && !item.hidden && selection().has(item.uuid)) aimLine(x, y, beamOf(item, value, 1) ?? beamOf(item, {...value, shutter: 1}, 1), size);
      if (!way) continue;
      const length = way.length * Math.max(iconSize * 8.5 * map.scale, size * 5.5);
      if (isLong(item.kind) || isFlat(item.kind) && cells) {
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
    front.forEach((sheet, index) => { context.globalAlpha = 1; context.drawImage(sheet, 0, 0, width, height); if (screens.length) paintScreens(index); });
    context.globalAlpha = 1;
    for (const entry of lit) body(entry);
  }
  const mix = cells => { const sum = [0, 0, 0]; let weight = 0; for (const {level, color} of cells) { for (let axis = 0; axis < 3; axis++) sum[axis] += color[axis] * level; weight += level; } return weight > 0 ? sum.map(value => value / weight) : cells[0].color; };

  function aimLine(x, y, way, size) {
    const far = way.length * Math.max(iconSize * 8.5 * map.scale, size * 5.5), wide = way.spread / 2, from = size * .55;
    context.save();
    context.globalCompositeOperation = "source-over"; context.globalAlpha = .75; context.strokeStyle = "#fff"; context.lineWidth = 1.2; context.setLineDash([5, 4]);
    for (const side of [-wide, wide]) { context.beginPath(); context.moveTo(x + Math.cos(way.angle) * from, y + Math.sin(way.angle) * from); context.lineTo(x + Math.cos(way.angle + side) * far, y + Math.sin(way.angle + side) * far); context.stroke(); }
    context.setLineDash([]); context.beginPath(); context.arc(x, y, far, way.angle - wide, way.angle + wide); context.globalAlpha = .5; context.stroke();
    context.restore();
  }
  /** Lens in the colour of the light: dark glass when the light is off. */
  const lens = (color, level) => css([.2, .2, .23].map((dark, axis) => dark + (color[axis] - dark) * clamp(level ** .55)));
  function body({item, value, cells, level, color}) {
    const w = px(item), h = py(item), angle = item.moving ? headAngle(item, value.pan ?? 0) + (Math.sin(value.tilt ?? Math.PI / 2) < 0 ? Math.PI : 0) : null;
    context.save();
    context.translate(map.x(item.x), map.y(item.y));
    if (isWide(item.kind)) context.rotate(item.rotation * degree);
    drawBody(context, {kind: item.kind, w, h, angle, closed: value.shutter === 0, cells: cells ? cells.map(cell => ({paint: lens(cell.color, cell.level), level: cell.level})) : Array.from({length: isWide(item.kind) || item.kind === "ring" ? item.cells : 1}, () => ({paint: lens(color, level), level}))});
    if (selection().has(item.uuid)) drawMarks(context, w, h);
    context.restore();
  }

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
    if (inRoom() && room3) { event.preventDefault(); room3.zoom(room3.zoomed * Math.exp(-delta * (Math.abs(delta) < 40 ? .01 : .0022))); return; }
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
    const all = groupOf(uuid) ?? [uuid];
    if (more && set.has(uuid)) for (const id of all) set.delete(id); else for (const id of [uuid, ...all]) set.add(id);
    select(set);
  }
  let press = null, held = 0;
  /** Alt over another object while something is chosen: distances between their edges, in the units of the stage. */
  function measure(event) {
    const on = editing && event.altKey && map && (chosen.size || selection().size), at = on ? local(event) : null;
    const uuid = on ? event.target.closest?.(".lk-fixture")?.dataset.uuid : null, over = !on ? null : uuid ? byId(uuid) : objectAt(at);
    const own = [...items.filter(item => selection().has(item.uuid)), ...drawings.filter(item => chosen.has(item.id))];
    if (!over || own.includes(over)) { if (guides.dataset.measure) { delete guides.dataset.measure; guides.replaceChildren(); } return; }
    const edges = list => ({left: Math.min(...list.map(item => item.x - item.width / 2)), right: Math.max(...list.map(item => item.x + item.width / 2)), top: Math.min(...list.map(item => item.y - item.height / 2)), bottom: Math.max(...list.map(item => item.y + item.height / 2))});
    const nodes = distances(edges(own), edges([over])).map(({axis, from, to, at: across, size}) => {
      const line = el("b", "", "dk-distance"), text = named("span", (Math.round(size * 10) / 10).toLocaleString(document.documentElement.lang || "de")), a = map[axis](from), b = map[axis](to), c = map[axis === "x" ? "y" : "x"](across);
      line.dataset.axis = axis;
      Object.assign(line.style, axis === "x" ? {left: `${a}px`, width: `${b - a}px`, top: `${c}px`} : {top: `${a}px`, height: `${b - a}px`, left: `${c}px`});
      line.append(text);
      return line;
    });
    guides.dataset.measure = "true";
    guides.replaceChildren(...nodes);
  }
  const local = event => { const box = node.getBoundingClientRect(); return {x: event.clientX - box.left, y: event.clientY - box.top}; };
  node.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest(".dk-view")) return;
    hud.close();
    if (event.target === room3?.node) return;
    if (!selectable() && view.zoom === 1) return;
    const uuid = event.target.closest(".lk-fixture")?.dataset.uuid ?? null, at = local(event), grip = event.target.closest(".dk-grip"), object = editing && !uuid && !grip && event.target !== arrow && !space ? objectAt(at) : null;
    event.preventDefault();
    node.focus({preventScroll: true});
    node.setPointerCapture(event.pointerId);
    press = {id: event.pointerId, uuid, at, start: at, moved: false, event, kind: editing && uuid && !event.shiftKey && event.target.closest(".lk-name") ? "name" : grip ? "grip" : object ? "object" : event.target === arrow ? "aim" : space || !selectable() ? "pan" : uuid ? "fixture" : "area", view: {...view}};
    if (press.kind === "grip") { const thing = gripThing(); press.grip = {...grip.dataset}; press.thing = thing; press.base = structuredClone(thing.item ? {x: thing.item.x, y: thing.item.y, width: thing.item.width, height: thing.item.height, rotation: thing.item.rotation} : thing.object); return; }
    if (press.kind === "object" || press.kind === "fixture" && editing) {
      const more = event.shiftKey || event.metaKey || event.ctrlKey;
      if (object) { if (!chosen.has(object.id)) { chosen = more ? new Set([...chosen, object.id]) : new Set([object.id]); if (!more && selection().size) select(new Set()); press.picked = true; onObjects(); refresh(); } }
      else if (!selection().has(uuid) && !more && chosen.size) { chosen = new Set(); }
      press.object = object?.id ?? null;
      press.objects = new Map(drawings.map(item => [item.id, item]));
    }
    if (press.kind === "object") { press.chosen = items.filter(item => selection().has(item.uuid)).map(item => ({item, x: item.x, y: item.y})); press.lead = {x: object.x, y: object.y}; }
    if (press.kind === "fixture" && editing) {
      if (!selection().has(uuid)) pick(uuid, event), press.picked = true;
      press.chosen = items.filter(item => selection().has(item.uuid)).map(item => ({item, x: item.x, y: item.y}));
      press.lead = press.chosen.find(entry => entry.item.uuid === uuid);
    } else if (press.kind === "fixture" && byId(uuid)?.moving) held = setTimeout(() => { if (press && !press.moved) { if (!selection().has(uuid)) pick(uuid, {}); press.kind = "hud"; hud.open(uuid, true); } }, 420);
  });
  node.addEventListener("pointermove", event => {
    if (!press) measure(event);
    if (press?.id !== event.pointerId) return;
    const at = local(event), dx = at.x - press.start.x, dy = at.y - press.start.y;
    if (!press.moved && Math.hypot(dx, dy) < 4) return;
    if (!press.moved && event.altKey && editing && chosen.size && (press.kind === "object" || press.kind === "fixture")) {
      // Alt leaves a copy of the objects where they were.
      drawings = drawings.flatMap(item => chosen.has(item.id) ? [{...structuredClone(item), id: crypto.randomUUID()}, item] : [item]);
      press.objects = new Map(drawings.map(item => [item.id, item]));
    }
    press.moved = true;
    if (press.kind === "hud") { hud.follow(event); return; }
    clearTimeout(held);
    if (press.kind === "pan") { view.x = press.view.x - dx / width / view.zoom; view.y = press.view.y - dy / height / view.zoom; limitView(); layout(); return; }
    if (press.kind === "name") {
      // The name slides around its fixture and never leaves it; with several chosen fixtures all names go to the same place.
      const item = byId(press.uuid), tag = tagAt(at.x - map.x(item.x), at.y - map.y(item.y), bodyOf(item), event.metaKey || event.ctrlKey);
      if (String(item.tag) === String(tag)) return;
      press.tag = tag;
      for (const one of selection().has(item.uuid) ? items.filter(other => selection().has(other.uuid) && isWide(other.kind) === isWide(item.kind)) : [item]) { one.tag = tag; one.side = undefined; (press.tags ??= new Set()).add(one.uuid); }
      item.node.dataset.sliding = "true";
      layout();
      return;
    }
    if (press.kind === "aim") { const item = byId([...selection()][0]); if (item) { const angle = Math.atan2(at.y - map.y(item.y), at.x - map.x(item.x)), step = 15 * degree, stop = Math.round(angle / step) * step; press.home = event.metaKey || event.ctrlKey || Math.abs(stop - angle) > 3 * degree ? angle : stop; item.home = press.home; placeArrow(); dirty = true; } return; }
    if (press.kind === "grip") { pullGrip(at, event); return; }
    if (press.kind === "fixture" || press.kind === "object") {
      if (!press.lead) return;
      let x = press.lead.x + dx / map.scale, y = press.lead.y + dy / map.scale;
      if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) y = press.lead.y; else x = press.lead.x; }
      const moving = new Set(press.chosen.map(entry => entry.item)), others = [...items.filter(item => !moving.has(item)), ...(editing ? drawings.filter(item => !chosen.has(item.id)) : [])];
      // Ctrl or Cmd: without snapping. What is dragged lines up with its neighbours, otherwise with the raster.
      const lead = press.kind === "object" ? {x, y, width: press.objects.get(press.object).width, height: press.objects.get(press.object).height} : {x, y, ...reachOf(press.lead.item)};
      const snapped = event.metaKey || event.ctrlKey ? {dx: 0, dy: 0, guides: []} : snapBox(lead, others.map(item => item.uuid ? {x: item.x, y: item.y, ...reachOf(item)} : item), snapping());
      // A truss near another one connects with it; that comes before lines and raster.
      const held = press.kind === "object" ? press.objects.get(press.object) : null, partners = held?.kind === "truss" && !(event.metaKey || event.ctrlKey) ? drawings.filter(item => item.kind === "truss" && !chosen.has(item.id)) : [], join = partners.length ? joinTruss(trussLine(moveObject(held, x - press.lead.x, y - press.lead.y)), partners.map(trussLine), Math.max(11 / map.scale, (held.thick ?? 5) * .9)) : null;
      press.join = join ? partners[join.other] : null;
      if (join) Object.assign(snapped, {dx: join.dx, dy: join.dy, guides: []});
      x += snapped.dx; y += snapped.dy;
      guides.replaceChildren(...snapped.guides.map(([axis, value]) => { const line = el("i"); line.dataset.axis = axis; line.style[axis === "x" ? "left" : "top"] = `${map[axis](value)}px`; return line; }), ...(join ? [Object.assign(el("i", "", "dk-joined"), {title: localize("Verbunden")})] : []));
      if (join) Object.assign(guides.lastChild.style, {left: `${map.x(join.x)}px`, top: `${map.y(join.y)}px`});
      for (const entry of press.chosen) { entry.item.x = entry.x + x - press.lead.x; entry.item.y = entry.y + y - press.lead.y; Object.assign(entry.item.node.style, {left: `${map.x(entry.item.x) - entry.item.rx - 2}px`, top: `${map.y(entry.item.y) - entry.item.ry - 2}px`}); }
      if (chosen.size) { drawings = [...press.objects.values()].map(item => chosen.has(item.id) ? moveObject(item, x - press.lead.x, y - press.lead.y) : item); paintDrawings(); }
      placeArrow(); placeGrips();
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
    if (done.kind === "name") { delete byId(done.uuid)?.node.dataset.sliding; if (done.tag) onTag([...done.tags], done.tag); else pick(done.uuid, done.event); return; }
    if (done.kind === "aim") { if (done.home !== undefined) onHome([...selection()], done.home); return; }
    if (done.kind === "grip") { if (done.moved) store(done.thing.item ? [done.thing.item] : []); return; }
    if (done.kind === "fixture") {
      if (!done.moved) { if (!done.picked) pick(done.uuid, done.event); }
      else if (done.lead) store(done.chosen.map(entry => entry.item));
      return;
    }
    if (done.kind === "object") {
      if (done.moved) {
        // What is connected also hangs at the same depth in 3D.
        if (done.join) drawings = drawings.map(item => { if (!chosen.has(item.id) || item.kind !== "truss") return item; const next = {...item}; if (Number.isFinite(done.join.depth)) next.depth = done.join.depth; else delete next.depth; return next; });
        store(done.chosen.map(entry => entry.item));
      } else if (!done.picked) { const more = done.event.shiftKey || done.event.metaKey || done.event.ctrlKey; if (more) chosen.delete(done.object); else chosen = new Set([done.object]); if (!more && selection().size) select(new Set()); onObjects(); refresh(); }
      return;
    }
    if (editing) {
      const inside = done.moved ? objectsIn(done.start, local(event)) : [];
      if (inside.length || chosen.size) { chosen = new Set([...(done.event.shiftKey ? chosen : []), ...inside]); onObjects(); }
    }
    if (done.moved) select(new Set([...(done.event.shiftKey ? selection() : []), ...(done.inside ?? []).map(item => item.uuid)]));
    else if (selection().size && !done.event.shiftKey) select(new Set());
    else refresh();
  };
  node.addEventListener("pointerup", finish);
  node.addEventListener("pointercancel", finish);
  node.addEventListener("dblclick", event => {
    if (event.target === room3?.node || event.target.closest(".dk-view")) return;
    // The preview holds the pointer while it is pressed, so the fixture is looked up by its place.
    const under = document.elementFromPoint(event.clientX, event.clientY), uuid = under?.closest(".lk-fixture")?.dataset.uuid;
    if (uuid && selectable() && groupOf(uuid)) select(new Set([uuid]));
    if (editing) { const object = under?.closest(".lk-fixture,.dk-grip") ? null : objectAt(local(event)); if (object?.kind === "text") onText(object.id); } else if (uuid && selectable()) onOpen(uuid);
  });
  node.addEventListener("contextmenu", event => {
    const uuid = event.target.closest(".lk-fixture")?.dataset.uuid ?? null;
    if (!selectable()) return;
    const object = editing && !uuid ? objectAt(local(event)) : null;
    if (object && !chosen.has(object.id)) { chosen = new Set([object.id]); if (selection().size) select(new Set()); onObjects(); refresh(); }
    if (uuid && !selection().has(uuid)) select(new Set([uuid]));
    onMenu(event, uuid, object);
  });

  /* ---------- objects of the stage ---------- */
  /** Round fixtures count with their middle, bars and panels with their edges, too. */
  const reachOf = item => isWide(item.kind) && !(item.rotation % 90) ? item.rotation % 180 ? {width: item.height, height: item.width} : {width: item.width, height: item.height} : {point: true};
  const rasterSize = () => { const set = raster(); return editing && set.snap ? rasterSteps.stage[set.step] : 0; };
  const snapping = () => { const grid = rasterSize(); return {grid, reach: (grid ? 4 : 7) / map.scale, near: 45 / map.scale}; };
  /** Dots of the raster, always where things really snap. */
  function placeRaster() {
    const set = raster(), on = editing && map && set.show;
    node.dataset.raster = String(Boolean(on));
    if (!on) return;
    let step = rasterSteps.stage[set.step] * map.scale;
    while (step < 9) step *= 2;
    node.style.backgroundSize = `${step}px ${step}px`;
    node.style.backgroundPosition = `${map.x(0) - step / 2}px ${map.y(0) - step / 2}px`;
  }
  const objectAt = at => [...drawings].reverse().find(item => hitObject(item, map.worldX(at.x), map.worldY(at.y), 4 / map.scale)) ?? null;
  /** Objects whose centre lies in a frame of the window. */
  const objectsIn = (a, b) => drawings.filter(item => { const x = map.x(item.x), y = map.y(item.y); return x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x) && y >= Math.min(a.y, b.y) && y <= Math.max(a.y, b.y); }).map(item => item.id);
  /** Hands the changed stage over: fixtures that were moved or resized and all objects. */
  const store = changed => onStage({objects: drawings === given ? null : drawings, items: changed});
  /** The one thing that shows handles: an object or a fixture. */
  function gripThing() {
    if (!editing || !map) return null;
    if (chosen.size === 1 && !selection().size) { const object = drawings.find(item => chosen.has(item.id)); return object ? {object, box: object} : null; }
    if (!chosen.size && selection().size === 1) { const item = byId([...selection()][0]); return item ? {item, box: item} : null; }
    return null;
  }
  const onScreen = (box, lx, ly) => { const turned = (box.rotation ?? 0) * degree; return [map.x(box.x) + lx * Math.cos(turned) - ly * Math.sin(turned), map.y(box.y) + lx * Math.sin(turned) + ly * Math.cos(turned)]; };
  function placeGrips() {
    grips.replaceChildren();
    if (!editing || !map) return;
    const add = (x, y, data, title) => { const grip = el("i", "", "dk-grip"); Object.assign(grip.dataset, data); if (title) grip.title = localize(title); Object.assign(grip.style, {left: `${x}px`, top: `${y}px`}); grips.append(grip); return grip; };
    for (const item of drawings) if (chosen.has(item.id)) { const mark = el("i", "", "dk-object-mark"), w = Math.max(6, item.width * map.scale) + 8, h = Math.max(6, item.height * map.scale) + 8; Object.assign(mark.style, {left: `${map.x(item.x) - w / 2}px`, top: `${map.y(item.y) - h / 2}px`, width: `${w}px`, height: `${h}px`, rotate: `${item.rotation ?? 0}deg`}); grips.append(mark); }
    const thing = gripThing();
    if (!thing) return;
    const {box, object, item} = thing, w = (item ? px(item) : box.width * map.scale) / 2 + 4, h = (item ? py(item) : box.height * map.scale) / 2 + 4, round = item && !isWide(item.kind);
    if (object?.points) {
      object.points.forEach(([x, y], index) => { add(map.x(x), map.y(y), {point: index}, "Ziehen: Punkt verschieben"); if (index) { const [ax, ay] = object.points[index - 1]; if (Math.hypot(x - ax, y - ay) * map.scale > 44) add(map.x((x + ax) / 2), map.y((y + ay) / 2), {insert: index}, "Ziehen: neuen Punkt einfügen"); } });
    } else {
      for (const [sx, sy] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) { if (round && !(sx && sy) || !round && !item && (sx === 0 && w < 20 || sy === 0 && h < 20)) continue; const [x, y] = onScreen(box, sx * w, sy * h); add(x, y, {sx, sy}, "Ziehen: Größe ändern"); }
      if (object?.arc && Math.abs(object.arc[1] - object.arc[0]) < 360) object.arc.forEach((angle, end) => { const [x, y] = onScreen(box, Math.cos(angle * degree) * box.width / 2 * map.scale, Math.sin(angle * degree) * box.height / 2 * map.scale); add(x, y, {arc: end}, "Ziehen: Anfang oder Ende des Bogens"); });
    }
    if (!round) { const [x, y] = onScreen(object?.points ? {...box, rotation: 0} : box, 0, -h - 20); add(x, y, {turn: "1"}, "Ziehen: drehen"); }
  }
  function pullGrip(at, event) {
    const {grip, base, thing} = press, free = event.metaKey || event.ctrlKey, size = free ? 0 : rasterSize(), change = next => {
      if (thing.item) { Object.assign(thing.item, {x: next.x, y: next.y, width: next.width, height: next.height, rotation: next.rotation ?? 0}); const turned = thing.item.rotation * degree, w = px(thing.item) / 2, h = py(thing.item) / 2; thing.item.rx = Math.abs(Math.cos(turned)) * w + Math.abs(Math.sin(turned)) * h; thing.item.ry = Math.abs(Math.sin(turned)) * w + Math.abs(Math.cos(turned)) * h; Object.assign(thing.item.node.style, {left: `${map.x(thing.item.x) - thing.item.rx - 2}px`, top: `${map.y(thing.item.y) - thing.item.ry - 2}px`, width: `${thing.item.rx * 2 + 4}px`, height: `${thing.item.ry * 2 + 4}px`}); thing.item.sized = true; }
      else { drawings = drawings.map(item => item.id === base.id ? next : item); paintDrawings(); }
      dirty = true; placeArrow();
      placeGrips();
    };
    // Edges and points stick to the raster or to the edges of neighbours, unless the thing is turned.
    const straight = !((base.rotation ?? 0) % 90), partners = grip.turn || !straight ? [] : [...items.filter(item => item !== thing.item), ...drawings.filter(item => item.id !== base.id)];
    const stick = (value, axis, side) => free || grip.turn || !straight ? value : snapValue(value, partners.flatMap(item => item.uuid && !isWide(item.kind) ? [item[axis]] : [item[axis] - item[side] / 2, item[axis], item[axis] + item[side] / 2]), {grid: size, reach: (size ? 3 : 5) / map.scale});
    const x = stick(map.worldX(at.x), "x", "width"), y = stick(map.worldY(at.y), "y", "height");
    if (grip.turn) {
      const from = Math.atan2(map.worldY(press.start.y) - base.y, map.worldX(press.start.x) - base.x), to = Math.atan2(y - base.y, x - base.x);
      let by = (to - from) / degree; const full = (base.rotation ?? 0) + by, stop = Math.round(full / 15) * 15;
      if (event.shiftKey) by += Math.round(full / 45) * 45 - full; else if (Math.abs(stop - full) < 3) by += stop - full;
      return change(turnObject(base, by));
    }
    if (grip.point !== undefined || grip.insert !== undefined) {
      const index = Number(grip.point ?? grip.insert), other = base.points[index ? index - 1 : 1];
      let [nx, ny] = [x, y];
      if (event.shiftKey && other) { const far = Math.hypot(x - other[0], y - other[1]), way = Math.round(Math.atan2(y - other[1], x - other[0]) / (45 * degree)) * 45 * degree; nx = other[0] + Math.cos(way) * far; ny = other[1] + Math.sin(way) * far; }
      else if (other) { if (Math.abs(nx - other[0]) * map.scale < 5) nx = other[0]; if (Math.abs(ny - other[1]) * map.scale < 5) ny = other[1]; }
      if (base.kind === "truss" && !free) {
        // The pulled end sticks to another truss.
        const near = drawings.filter(item => item.kind === "truss" && item.id !== base.id).flatMap(item => { const line = trussLine(item), tips = [line[0], line.at(-1)].map(([px, py]) => ({x: px, y: py, far: Math.hypot(px - map.worldX(at.x), py - map.worldY(at.y)) * .5})); return [nearestOn(line, [map.worldX(at.x), map.worldY(at.y)]), ...tips]; }).sort((a, b) => a.far - b.far)[0];
        if (near && near.far <= 11 / map.scale) [nx, ny] = [near.x, near.y];
      }
      return change(bendObject(base, index, nx, ny, {insert: grip.insert !== undefined}));
    }
    if (grip.arc !== undefined) {
      const [lx, ly] = toLocal(base, x, y), arc = [...base.arc], end = Number(grip.arc); let angle = Math.atan2(ly / (base.height || 1), lx / (base.width || 1)) / degree;
      const step = event.shiftKey ? 45 : 5; angle = Math.round(angle / step) * step;
      while (end && angle <= arc[0]) angle += 360; while (end && angle > arc[0] + 360) angle -= 360;
      while (!end && angle >= arc[1]) angle -= 360; while (!end && angle < arc[1] - 360) angle += 360;
      arc[end] = angle;
      return change({...base, arc});
    }
    const keep = thing.item ? !isWide(thing.item.kind) : event.shiftKey || ["figure", "image"].includes(base.kind);
    change(resizeObject(base, [Number(grip.sx), Number(grip.sy)], x, y, {keep: keep && !(thing.object && event.altKey), least: thing.item ? 4 : 3}));
  }
  /** Things dragged from the list of objects or a picture from the computer. */
  node.addEventListener("dragover", event => { if (!editing || ![...event.dataTransfer.types].some(type => type === "application/x-pgb-object" || type === "Files")) return; event.preventDefault(); event.dataTransfer.dropEffect = "copy"; });
  node.addEventListener("drop", event => {
    if (!editing || !map) return;
    const key = event.dataTransfer.getData("application/x-pgb-object"), file = [...event.dataTransfer.files].find(item => item.type.startsWith("image/")), at = local(event);
    if (!key && !file) return;
    event.preventDefault();
    onDrop({key, file, x: snapValue(map.worldX(at.x), [], {grid: rasterSize()}), y: snapValue(map.worldY(at.y), [], {grid: rasterSize()})});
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
      if (inRoom() && room3) { if (event.key === "0") room3.look(""); else room3.zoom(room3.zoomed * (event.key === "-" ? 1 / 1.25 : 1.25)); return true; }
      if (event.key === "0") { if (event.shiftKey) zoomToSelection(); else { Object.assign(view, {x: .5, y: .5}); zoomTo(1); } } else zoomTo(view.zoom * (event.key === "-" ? 1 / 1.4 : 1.4));
      return true;
    }
    if (event.key === "Tab" && event.ctrlKey && selectable() && items.length) {
      // Fixture after fixture in the order of their names.
      const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true})), now = sorted.findIndex(item => item.uuid === [...selection()].at(-1)), step = event.shiftKey ? -1 : 1;
      select(new Set([sorted[now < 0 ? step > 0 ? 0 : sorted.length - 1 : (now + step + sorted.length) % sorted.length].uuid]));
      return true;
    }
    if (!selectable() || primary) return false;
    if (event.key === " " && node.contains(document.activeElement)) { space = true; node.dataset.pan = "true"; return true; }
    if (event.key === "Escape" && chosen.size) { chosen = new Set(); onObjects(); if (selection().size) select(new Set()); else refresh(); return true; }
    if (event.key === "Escape") { if (hud.shown) { hud.close(); return true; } if (selection().size) { select(new Set()); return true; } return false; }
    if (event.key.startsWith("Arrow")) {
      const picked = [...selection()].map(byId).filter(Boolean);
      if (editing && (picked.length || chosen.size)) {
        const by = event.altKey ? chosen.size && !picked.length ? rasterSize() || 5 : .5 : event.shiftKey ? rasterSize() || 5 : 1, [dx, dy] = {ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by]}[event.key];
        if (event.altKey && chosen.size && !picked.length) drawings = drawings.flatMap(item => chosen.has(item.id) ? [{...structuredClone(item), id: crypto.randomUUID()}, item] : [item]);
        for (const item of picked) { item.x += dx; item.y += dy; }
        drawings = drawings.map(item => chosen.has(item.id) ? moveObject(item, dx, dy) : item);
        store(picked);
        return true;
      }
      const from = picked.at(-1), next = from ? neighbour(items, from, event.key) : [...items].sort((a, b) => a.y - b.y || a.x - b.x)[0];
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
  const limitsOf = uuid => { const map = getProgram().fixtures[uuid]?.map ?? {}; return {pan: (map.pan?.range || 540) / 2 * degree, tilt: Math.max(135, (map.tilt?.range || 270) / 2) * degree}; };
  const hud = (() => {
    const box = el("div", "", "dk-hud"), panel = el("div", "", "dk-hud-panel"), pan = el("output"), tilt = el("output");
    box.hidden = true;
    const dial = positionDial({onInput: value => { show(value); onPosition(value); }});
    const reading = (label, output) => { const row = el("span"); row.append(el("small", label), output); return row; };
    const set = change => { const value = {...dial.value, ...change(dial.value)}; dial.put(value.pan, value.tilt); };
    const row = el("div", "", "dk-hud-row");
    const scales = {pan: rangeScale({label: "Pan", onInput: value => set(() => ({pan: value}))}), tilt: rangeScale({label: "Tilt", onInput: value => set(() => ({tilt: value}))})};
    dial.node.addEventListener("contextmenu", event => onDialMenu(event, dialMenu(dial)));
    row.append(button("0°", () => set(() => ({pan: 0}))), button("180°", () => set(({pan}) => ({pan: pan > 0 ? pan - Math.PI : pan + Math.PI}))), button("Kippen", () => set(({tilt}) => ({tilt: -tilt}))));
    row.children[0].title = localize("Pan auf die Grundstellung"); row.children[1].title = localize("Pan um eine halbe Drehung"); row.children[2].title = localize("Kopf auf die andere Seite kippen, gleiche Richtung wie Pan 180°");
    panel.append(el("b", "Position"), reading("Pan", pan), scales.pan.node, reading("Tilt", tilt), scales.tilt.node, row);
    box.append(dial.node, panel);
    host.append(box);
    const show = value => { pan.textContent = angleText(value.pan); pan.dataset.sign = String(Math.sign(Math.round(value.pan * 100))); tilt.textContent = angleText(value.tilt); tilt.dataset.sign = String(Math.sign(Math.round(value.tilt * 100))); scales.pan.set(value.pan, dial.limits.pan); scales.tilt.set(value.tilt, dial.limits.tilt); };
    document.addEventListener("pointerdown", event => { if (!box.hidden && !box.contains(event.target) && !node.contains(event.target)) api.close(); });
    box.addEventListener("keydown", event => { if (event.key === "Escape" || event.key === "Enter") { event.preventDefault(); event.stopPropagation(); api.close(); node.focus({preventScroll: true}); } });
    const api = {
      get shown() { return !box.hidden; },
      open(uuid) {
        const item = byId(uuid);
        if (!item?.moving || !map) return;
        const value = last.values[uuid] ?? {}, now = {pan: value.pan ?? 0, tilt: value.tilt ?? Math.PI / 2};
        dial.set(now, {home: item.home, flip: item.flip, limits: limitsOf(uuid)});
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
    const item = editing && map && !chosen.size && selection().size === 1 ? byId([...selection()][0]) : null;
    arrow.hidden = !item;
    if (!item) return;
    const far = Math.max(item.rx, item.ry) + 40;
    Object.assign(arrow.style, {left: `${map.x(item.x) + Math.cos(item.home) * far}px`, top: `${map.y(item.y) + Math.sin(item.home) * far}px`, rotate: `${item.home / degree}deg`});
  }

  new ResizeObserver(layout).observe(node);
  let blink = -1;
  return {
    node, refresh, layout, key, typeName, zoomTo, zoomToSelection,
    /** Larger, smaller or, with 0, everything: in the drawing and in 3D. */
    step(by) { if (inRoom() && room3) { if (by) room3.zoom(room3.zoomed * by ** .7); else room3.look(""); } else if (by) zoomTo(view.zoom * by); else { Object.assign(view, {x: .5, y: .5}); zoomTo(1); } },
    get items() { return items; },
    get zoom() { return view.zoom; },
    get editing() { return editing; },
    setEditing(on) { editing = Boolean(on); chosen = new Set(); hud.close(); signature = ""; refresh(); onEditing(editing); },
    get objects() { return drawings; },
    get chosenObjects() { return chosen; },
    chooseObjects(ids) { chosen = new Set(ids); if (chosen.size && selection().size) select(new Set()); refresh(); onObjects(); },
    /** Middle of what is visible, for new objects. */
    centre: () => map ? {x: snapValue(map.worldX(width / 2), [], {grid: rasterSize()}), y: snapValue(map.worldY(height / 2), [], {grid: rasterSize()})} : {x: 0, y: 0},
    /** The raster was switched. */
    rasterChanged() { placeRaster(); },
    /** Puts what is chosen onto the raster. */
    toRaster() {
      const grid = rasterSteps.stage[raster().step], picked = items.filter(item => selection().has(item.uuid)), at = value => snapValue(value, [], {grid});
      for (const item of picked) { item.x = at(item.x); item.y = at(item.y); }
      drawings = drawings.map(item => chosen.has(item.id) ? moveObject(item, at(item.x) - item.x, at(item.y) - item.y) : item);
      store(picked);
    },
    /** Camera of the 3D view: "front", "left", "top" …; nothing: as at the start. */
    look(name) { room3?.look(name); },
    cameraPose:()=>room3?.cameraPose(),
    /** Chooses every truss that is connected with the chosen ones. */
    chooseConnected() {
      const trusses = drawings.filter(item => item.kind === "truss"), start = trusses.flatMap((item, index) => chosen.has(item.id) ? [index] : []);
      chosen = new Set([...chosen, ...connectedTrusses(trusses.map(trussLine), start, .6).map(index => trusses[index].id)]);
      onObjects(); refresh();
    },
    /** Changes between the drawing and the room, with a note while it is built. */
    showRoom: on => change(on),
    /** The window of the video input is open, or its picture is shown. */
    signalShown(open) { signalButton.setAttribute("aria-pressed", String(open)); signalButton.dataset.on = String(Boolean(signal && !["off", "error"].includes(signal.state))); },
    get hasScreens() { return drawings.some(hasScreen); },
    get highlight() { return highlight; },
    setHighlight(on) { highlight = Boolean(on); dirty = true; },
    openPosition(uuid) { hud.open(uuid); },
    closePosition: hud.close,
    get positionShown() { return hud.shown; },
    label(text) { if (state.textContent !== text) state.textContent = text; state.hidden = !text; },
    /** Same as in the room of the other fixture: used by "same kind". */
    sameKind(uuid) { const model = byId(uuid)?.fixture; return items.filter(item => (item.fixture.profileRef?.id ?? item.fixture.profile) === (model?.profileRef?.id ?? model?.profile)).map(item => item.uuid); },
    /** Small picture (JPEG) of what is drawn right now. */
    picture(onlyLit = false) {
      // Hidden: nothing to photograph, the picture from before stays.
      if (!width || !height || !canvas.width || !items.length) return null;
      if (onlyLit && !(last.master > .02 && items.some(item => { const value = last.values?.[item.uuid]; return value && (value.intensity ?? 0) > .05; }))) return null;
      // A new size or other fixtures leave the canvas empty until the next picture, which only comes while the desk is shown.
      // The small picture is stored with the project, so the picture of the video input stays out of it.
      if (dirty || screens.length && signal?.video) { if (!map) return null; forFile = true; try { draw(last.values, last.master, performance.now() / 1000); } finally { forFile = false; dirty = true; } }
      const sheet = document.createElement("canvas"), paint = sheet.getContext("2d");
      sheet.width = 480; sheet.height = 270;
      paint.fillStyle = "#101013";
      paint.fillRect(0, 0, 480, 270);
      // The part with the fixtures and their light; a few that hang far away do not make everything small.
      const spread = (key, low, high) => { const all = items.map(item => map[key](item[key])).sort((a, b) => a - b), cut = all.length > 20 ? Math.floor(all.length * .08) : 0; return [all[cut] - low, all[all.length - 1 - cut] + high]; };
      const [left, right] = spread("x", width * .06, width * .06), [top, bottom] = spread("y", height * .1, height * .3);
      const scale = Math.min(480 / Math.max(right - left, 40), 270 / Math.max(Math.min(bottom, height) - Math.max(top, 0), 40), 480 / width * 2.4);
      paint.imageSmoothingQuality = "high";
      paint.drawImage(canvas, 240 - (left + right) / 2 * scale, 135 - (Math.max(top, 0) + Math.min(bottom, height)) / 2 * scale, width * scale, height * scale);
      return sheet.toDataURL("image/jpeg", .8);
    },
    /** Called for every picture; paints only when something looks different. */
    paint(values, master, time = performance.now() / 1000) {
      if (!map || !width) return;
      const pictured = Boolean(signal?.video);
      if (pictured !== hadPicture) { hadPicture = pictured; paintDrawings(); dirty = true; if (room3) { room3.showPicture(signal); if (inRoom()) room3.update(items, drawings, roomInfo); } }
      if (pictured && signal.fresh(time * 1000) && (inRoom() ? room3?.newPicture() : screens.length)) dirty = true;
      let key = "", flashing = false;
      for (const item of items) {
        const value = values[item.uuid];
        if (!value) continue;
        const color = value.color, n = part => Math.round((part ?? -1) * 160);
        key += `${n(value.intensity)},${color ? `${n(color[0])},${n(color[1])},${n(color[2])}` : ""},${n(value.white)},${n(value.pan)},${n(value.tilt)},${n(value.zoom)},${value.shutter ?? 1}`;
        if (inRoom() && value.custom) key+=JSON.stringify(value.custom);
        if (value.cells) for (const cell of value.cells) key += `/${n(cell?.intensity)},${cell?.color ? `${n(cell.color[0])},${n(cell.color[1])},${n(cell.color[2])}` : ""}`;
        key += ";";
        flashing ||= strobing(value);
      }
      const step = flashing ? Math.floor(time * 4) % 2 : -1;
      if (inRoom() && room3) { last = {values, master}; dirty = true; lastKey = ""; const seen = `${key}|${master}|${step}|${highlight}`; room3.paint(room3.needs(seen) ? litOf(values, master, time) : null, seen); return; }
      if (!dirty && key === lastKey && master === last.master && step === blink) { last.values = values; return; }
      dirty = false; lastKey = key; blink = step; last = {values, master};
      draw(values, master, time);
    }
  };
}
export {headAngle};
