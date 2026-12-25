import {button, el, field} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {copyCurve, curveTemplates, curveValue, pathAt, pathKinds, pathTemplates} from "./effect-curves.mjs";

/* Drawing areas for the curve and the movement path of an effect: drag points, double-click to add or change,
   Del to remove, arrow keys for small steps. Ctrl/Cmd while dragging switches the grid off. */

const svgNs = "http://www.w3.org/2000/svg";
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const node = (name, attributes) => { const item = document.createElementNS(svgNs, name); for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value); return item; };
const round = value => Math.round(value * 1000) / 1000;

/** Shared behaviour. box: size of the view, view/place: point ↔ view, moved: applies limits, line: draws the way. */
function pointEditor({label, box, points, view, place, grid, moved, insert, remove, line, onDouble, changed, min, overlay = () => {}}) {
  const pad = 12, svg = node("svg", {class: "dk-points", role: "group", tabindex: 0, "aria-label": localize(label)});
  let chosen = 0, drag = null;
  const spot = event => { const matrix = svg.getScreenCTM(), at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()); return place([at.x, at.y]); };
  const snap = (point, free) => free ? point : point.map((value, axis) => Math.round(value / grid[axis]) * grid[axis]);
  function draw() {
    const [width, height] = box;
    svg.setAttribute("viewBox", `${-pad} ${-pad} ${width + pad * 2} ${height + pad * 2}`);
    svg.replaceChildren(node("rect", {x: 0, y: 0, width, height, rx: 6, class: "dk-points-frame"}));
    for (let part = 1; part < 4; part++) svg.append(node("path", {d: `M${width * part / 4} 0V${height}M0 ${height * part / 4}H${width}`, class: "dk-points-grid"}));
    line(svg);
    points().forEach((point, index) => {
      const [cx, cy] = view(point), dot = node("circle", {cx, cy, r: index === chosen ? 6.5 : 5, class: "dk-point", "data-index": index});
      if (index === chosen) dot.dataset.chosen = "true";
      if (index === 0) dot.dataset.first = "true";
      svg.append(node("circle", {cx, cy, r: 14, class: "dk-point-hit", "data-index": index}), dot);
    });
    overlay(svg);
  }
  const move = (index, point, save) => { moved(index, point); draw(); changed(save); };
  svg.addEventListener("pointerdown", event => {
    const index = event.target.dataset?.index;
    svg.focus({preventScroll: true});
    if (index === undefined || event.button) return;
    event.preventDefault();
    chosen = Number(index); drag = {index: chosen, moved: false};
    svg.setPointerCapture(event.pointerId);
    draw();
  });
  svg.addEventListener("pointermove", event => { if (!drag) return; drag.moved = true; move(drag.index, snap(spot(event), event.ctrlKey || event.metaKey), false); });
  const stop = () => { if (drag?.moved) changed(true); drag = null; };
  svg.addEventListener("pointerup", stop);
  svg.addEventListener("pointercancel", stop);
  svg.addEventListener("dblclick", event => {
    event.preventDefault();
    const index = event.target.dataset?.index;
    if (index !== undefined && onDouble) { onDouble(Number(index)); draw(); changed(true); return; }
    if (index !== undefined || points().length >= 64) return;
    chosen = insert(snap(spot(event), event.ctrlKey || event.metaKey));
    draw(); changed(true);
  });
  const drop = () => { if (points().length <= min) return; chosen = clamp(remove(chosen), 0, points().length - 1); draw(); changed(true); };
  svg.addEventListener("keydown", event => {
    const step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[event.key];
    if (step) { const factor = event.shiftKey ? 1 : .2, point = points()[chosen]; move(chosen, [point[0] + step[0] * grid[0] * factor, point[1] + step[1] * grid[1] * factor], true); }
    else if (event.key === "Delete" || event.key === "Backspace") drop();
    else if (event.key === "," || event.key === ".") { chosen = (chosen + (event.key === "." ? 1 : points().length - 1)) % points().length; draw(); }
    else return;
    event.preventDefault(); event.stopPropagation();
  });
  draw();
  return {svg, draw, drop, get chosen() { return chosen; }, reset() { chosen = 0; draw(); }};
}

/**
 * Editor of a curve; curve is changed in place. It fills the width it gets. seconds(): length of a round, unit(value): its
 * text, phase(): place in the round for the moving line, scale: words at the bottom, middle and top, or a function for them.
 * ends: values the first and the last point keep (fade curves). Returns {node, axis}.
 */
export function curveEditor(title, curve, changed, {seconds = null, unit = value => String(value), phase = null, scale = ["0 %", "50 %", "100 %"], ends = null, templates = curveTemplates} = {}) {
  const box = el("div", "", "dk-curve dk-curve-wide"), size = [420, 130];
  const view = ([x, y]) => [x * size[0], (1 - y) * size[1]];
  const swap = next => { curve.points = next.points; curve.bends = next.bends; if (ends) { curve.points[0][1] = ends[0]; curve.points.at(-1)[1] = ends[1]; } editor.reset(); changed(true); };
  const editor = pointEditor({label: title, box: size, points: () => curve.points, view, place: ([x, y]) => [x / size[0], 1 - y / size[1]], grid: [.05, .05], min: 2, changed,
    moved(index, [x, y]) {
      const last = curve.points.length - 1;
      curve.points[index] = [index === 0 ? 0 : index === last ? 1 : round(clamp(x, curve.points[index - 1][0], curve.points[index + 1][0])), ends && index === 0 ? ends[0] : ends && index === last ? ends[1] : round(clamp(y, 0, 1))];
    },
    insert([x, y]) {
      let index = curve.points.findIndex(point => point[0] > x);
      if (index < 1) index = curve.points.length - 1;
      curve.points.splice(index, 0, [round(clamp(x, 0, 1)), round(clamp(y, 0, 1))]);
      curve.bends.splice(index - 1, 0, curve.bends[index - 1]);
      return index;
    },
    remove(index) {
      if (index === 0 || index === curve.points.length - 1) return index;
      curve.points.splice(index, 1); curve.bends.splice(index, 1);
      return index - 1;
    },
    // The section behind the point: straight ↔ curved.
    onDouble(index) { const part = Math.min(index, curve.bends.length - 1); curve.bends[part] = !curve.bends[part]; },
    line(svg) {
      const way = [];
      curve.points.slice(1).forEach((end, index) => {
        const start = curve.points[index], steps = curve.bends[index] ? 16 : 1;
        way.push(start);
        for (let step = 1; step < steps; step++) { const x = start[0] + (end[0] - start[0]) * step / steps; way.push([x, curveValue(curve, Math.min(x, .99999))]); }
        way.push(end);
      });
      const text = way.map(point => view(point).map(value => value.toFixed(1)).join(" ")).join("L");
      svg.append(node("path", {d: `M0 ${size[1]}L${text}L${size[0]} ${size[1]}Z`, class: "dk-points-fill"}), node("path", {d: `M${text}`, class: "dk-points-line"}));
    }});
  const template = field("Kurvenform", "select", "", {choices: [["", "Vorlage wählen …"], ...Object.entries(templates).map(([key, item]) => [key, item.name])]});
  template.input.addEventListener("change", () => { const item = templates[template.input.value]; if (item) swap(copyCurve(item)); template.input.value = ""; });
  const actions = el("div", "", "lk-actions"), flip = [button("Seiten tauschen", () => swap({points: curve.points.map(([x, y]) => [round(1 - x), y]).reverse(), bends: [...curve.bends].reverse()})),
    button("Oben und unten tauschen", () => swap({points: curve.points.map(([x, y]) => [x, round(1 - y)]), bends: [...curve.bends]}))];
  actions.append(template.input, button("Gerade oder gebogen", () => { const part = Math.min(editor.chosen, curve.bends.length - 1); curve.bends[part] = !curve.bends[part]; editor.draw(); changed(true); }),
    ...(ends ? [] : flip), button("Punkt löschen", () => editor.drop(), "", "trash"));
  // Words beside and below the drawing, and the line that shows where the effect is.
  const sheet = el("div", "", "dk-curve-sheet"), side = el("div", "", "dk-curve-side"), times = el("div", "", "dk-curve-times"), hand = el("i", "", "dk-curve-hand");
  const axis = () => { side.replaceChildren(...[...typeof scale === "function" ? scale() : scale].reverse().map(text => { const mark = document.createElement("small"); mark.textContent = localize(text); return mark; })); times.replaceChildren(...(seconds ? [0, .25, .5, .75, 1].map(part => { const mark = document.createElement("small"); mark.textContent = unit(seconds() * part); return mark; }) : [])); };
  axis();
  sheet.append(editor.svg, side, times);
  if (phase) sheet.append(hand);
  box.append(sheet, actions);
  const fit = new ResizeObserver(() => { const room = editor.svg.getBoundingClientRect(); if (room.width < 60 || room.height < 40) return; size[0] = Math.round(room.width - 24); size[1] = Math.round(room.height - 24); editor.draw(); });
  fit.observe(editor.svg);
  if (phase) { const run = () => { if (!box.isConnected && started) return; started ||= box.isConnected; requestAnimationFrame(run); const at = phase(); hand.hidden = at === null; if (at !== null) hand.style.left = `${12 + at * size[0]}px`; }; let started = false; requestAnimationFrame(run); }
  return {node: box, axis};
}

/** Editor of a movement path; effect.points and effect.pathKind are changed in place. */
export function pathEditor(effect, changed) {
  const box = el("div", "", "dk-curve"), size = [240, 240], view = ([x, y]) => [(x + 1) * 120, (1 - y) * 120];
  const editor = pointEditor({label: "Bewegungsbahn: links und rechts ist Pan, oben und unten ist Tilt", box: size, points: () => effect.points, view, place: ([x, y]) => [x / 120 - 1, 1 - y / 120], grid: [.05, .05], min: 1, changed,
    moved(index, point) { effect.points[index] = point.map(value => round(clamp(value, -1, 1))); },
    insert(point) {
      const goal = point.map(value => round(clamp(value, -1, 1)));
      // Into the section that is closest, so the way keeps its order.
      let best = effect.points.length, least = Infinity;
      effect.points.forEach((start, index) => {
        const end = effect.points[(index + 1) % effect.points.length], dx = end[0] - start[0], dy = end[1] - start[1], length = dx * dx + dy * dy, t = length ? clamp(((goal[0] - start[0]) * dx + (goal[1] - start[1]) * dy) / length, 0, 1) : 0;
        const away = Math.hypot(start[0] + dx * t - goal[0], start[1] + dy * t - goal[1]);
        if (away < least) { least = away; best = index + 1; }
      });
      effect.points.splice(best, 0, goal);
      return best;
    },
    remove(index) { effect.points.splice(index, 1); return index - 1; },
    line(svg) {
      if (effect.points.length < 2) return;
      const jumps = effect.pathKind === "points", steps = jumps ? effect.points.length : 160;
      const text = Array.from({length: steps + 1}, (_, step) => view(jumps ? effect.points[step % effect.points.length] : pathAt(effect.points, step / steps % 1, effect.pathKind)).map(value => value.toFixed(1)).join(" ")).join("L");
      const way = node("path", {d: `M${text}`, class: "dk-points-line"});
      if (jumps) way.dataset.jumps = "true";
      svg.append(way);
    }});
  const replace = points => { effect.points = points; editor.reset(); changed(true); };
  const kind = field("Weg zwischen den Punkten", "select", effect.pathKind ?? "even", {choices: pathKinds});
  kind.input.addEventListener("change", () => { effect.pathKind = kind.input.value; editor.draw(); changed(true); });
  const template = field("Bahn", "select", "", {choices: [["", "Vorlage wählen …"], ...Object.entries(pathTemplates).map(([key, item]) => [key, item.name])]});
  template.input.addEventListener("change", () => {
    const item = pathTemplates[template.input.value];
    template.input.value = "";
    if (!item) return;
    effect.pathKind = item.kind ?? "even"; kind.input.value = effect.pathKind;
    replace(item.points.map(point => [...point]));
  });
  const actions = el("div", "", "lk-actions");
  actions.append(button("Links und rechts tauschen", () => replace(effect.points.map(([x, y]) => [-x, y]))), button("Oben und unten tauschen", () => replace(effect.points.map(([x, y]) => [x, -y]))),
    button("Richtung umkehren", () => replace([effect.points[0], ...effect.points.slice(1).reverse()])),
    button("Als Startpunkt", () => replace([...effect.points.slice(editor.chosen), ...effect.points.slice(0, editor.chosen)])), button("Punkt löschen", () => editor.drop(), "", "trash"));
  const tools = el("div", "", "dk-path-tools");
  tools.append(el("p", effect.absolute ? "Die Bahn gilt fest: Pan von −270° bis 270°, Tilt von −135° bis 135°." : "Die Bahn läuft um die Position, die das Gerät gerade hat. Der grüne Punkt ist der Start.", "lk-hint"), kind.wrap, template.wrap, actions);
  box.classList.add("dk-path-edit");
  box.append(editor.svg, tools);
  return box;
}
