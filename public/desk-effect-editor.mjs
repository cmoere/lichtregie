import {button, decimal, el, field, hex, iconButton, read, rgb} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {colorRing} from "./desk-dials.mjs";
import {curveEditor, pathEditor} from "./desk-curves.mjs";
import {pathAt, pathTemplates} from "./effect-curves.mjs";
import {applyPgbEffect, effectColorCount, effectFeature} from "./lightkey-effects.mjs";

/* Editor of one effect, laid out for wide and low space below the preview: time on the left, the drawing in the
   middle (curve, colours or movement paths), the values on the right. */

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const percent = value => `${Math.round(value * 100)} %`;
export const effectTitles = {Intensity: "Dimmer-Effekt", Color: "Farbeffekt", PanTilt: "Positionseffekt", Zoom: "Zoom-Effekt"};
const widths = ["dimmer-chase", "dimmer-sparkle", "dimmer-scan", "color-chase", "color-soft-chase", "dimmer-meteor", "color-meteor", "dimmer-snakes", "dimmer-rain", "color-rain"];

/** Flat bar with name and value inside: drag, wheel, arrow keys; a double click goes back to the usual value. */
export function paramBar({label, value, min = 0, max = 1, step = .01, usual = min, format = percent, onInput, onChange = () => {}}) {
  const node = el("div", "", "dk-param"), fill = el("i"), name = el("span", label), text = el("output");
  node.append(fill, name, text);
  node.tabIndex = 0;
  node.setAttribute("role", "slider");
  node.setAttribute("aria-label", localize(label));
  node.setAttribute("aria-valuemin", String(min));
  node.setAttribute("aria-valuemax", String(max));
  let now = value;
  const show = () => { const share = clamp((now - min) / (max - min)), zero = clamp((0 - min) / (max - min)); fill.style.left = `${Math.min(share, zero) * 100}%`; fill.style.width = `${Math.abs(share - zero) * 100}%`; text.textContent = format(now); node.setAttribute("aria-valuenow", String(now)); node.setAttribute("aria-valuetext", format(now)); };
  const put = next => { now = clamp(Math.round(next / step) * step, min, max); show(); onInput(now); };
  let box = null;
  node.addEventListener("pointerdown", event => { if (event.button) return; event.preventDefault(); node.focus({preventScroll: true}); node.setPointerCapture(event.pointerId); box = node.getBoundingClientRect(); put(min + (event.clientX - box.left) / box.width * (max - min)); });
  node.addEventListener("pointermove", event => { if (box) put(min + (event.clientX - box.left) / box.width * (max - min)); });
  for (const type of ["pointerup", "pointercancel"]) node.addEventListener(type, () => { if (box) { box = null; onChange(); } });
  node.addEventListener("dblclick", () => { put(usual); onChange(); });
  node.addEventListener("wheel", event => { event.preventDefault(); event.stopPropagation(); put(now - Math.sign(event.deltaY) * Math.max(step, (max - min) * (event.altKey ? .01 : .03))); onChange(); }, {passive: false});
  node.addEventListener("keydown", event => {
    const by = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[event.key], next = by ? now + by * Math.max(step, (max - min) * (event.altKey ? .01 : .1)) : event.key === "Home" ? min : event.key === "End" ? max : event.key === "Delete" ? usual : null;
    if (next === null) return;
    event.preventDefault(); event.stopPropagation(); put(next); onChange();
  });
  show();
  return node;
}

/** Fixtures of an effect in a new order. Pure, for tests. */
export function orderFixtures(kind, fixtures, {position, name, address}) {
  const by = {left: (a, b) => position(a).x - position(b).x || position(a).y - position(b).y, right: (a, b) => position(b).x - position(a).x || position(a).y - position(b).y,
    top: (a, b) => position(a).y - position(b).y || position(a).x - position(b).x, bottom: (a, b) => position(b).y - position(a).y || position(a).x - position(b).x,
    name: (a, b) => name(a).localeCompare(name(b), undefined, {numeric: true}), address: (a, b) => address(a) - address(b)}[kind];
  return by ? [...fixtures].sort(by) : [...fixtures].reverse();
}

const ns = "http://www.w3.org/2000/svg";
/** Small round picture of a movement path. */
function pathPicture(points, kind) {
  const svg = document.createElementNS(ns, "svg"), make = (tag, attributes) => { const item = document.createElementNS(ns, tag); for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value); svg.append(item); };
  svg.setAttribute("viewBox", "-1.25 -1.25 2.5 2.5");
  for (const r of [1.2, .8, .4]) make("circle", {r, class: "dk-path-ring"});
  make("path", {d: "M-1.2 0H1.2M0 -1.2V1.2", class: "dk-path-ring"});
  const at = ([x, y]) => `${(x * .95).toFixed(3)} ${(-y * .95).toFixed(3)}`;
  if (kind !== "points" && points.length > 1) make("path", {d: "M" + Array.from({length: 97}, (_, step) => at(pathAt(points, step / 96 % 1, kind))).join("L"), class: "dk-path-way"});
  for (const [x, y] of points) make("circle", {cx: x * .95, cy: -y * .95, r: .07, class: "dk-path-spot"});
  return svg;
}

/**
 * effect is changed in place; changed(save) passes it on, render() builds the editor again.
 * place: {position, name, address} of a fixture, menu(event, entries), choose(anchor) opens the templates,
 * phase(): place in the current round 0..1 for the moving line, selection(): fixtures chosen in the preview.
 */
export function effectEditor(effect, {changed, render, place, menu, choose, phase, selection, status, cells, title}) {
  const feature = effectFeature(effect), root = el("div", "", "dk-fx"), time = el("section", "", "dk-fx-time"), main = el("section", "", "dk-fx-main"), values = el("section", "", "dk-fx-values");
  const save = () => changed(true), draw = store => { changed(store); };

  // Time
  const mode = el("div", "", "dk-fx-mode"), clock = iconButton("Feste Dauer", "clock", () => { if (effect.beatSync) { effect.beatSync = false; save(); render(); } }, ""), pulse = iconButton("Im Takt (Beat)", "activity", () => { if (!effect.beatSync) { effect.beatSync = true; save(); render(); } }, "");
  clock.setAttribute("aria-pressed", String(!effect.beatSync));
  pulse.setAttribute("aria-pressed", String(effect.beatSync));
  mode.append(clock, pulse);
  const length = field(effect.beatSync ? "Schläge je Durchlauf" : "Dauer eines Durchlaufs (s)", "number", Math.round(1000 / effect.speed) / 1000, {min: .05, max: 100, step: effect.beatSync ? 1 : .1});
  const setLength = store => { const value = read(length.input); if (!(value > 0)) return; effect.speed = 1 / clamp(value, .05, 100); changed(store); axis?.(); };
  length.input.addEventListener("input", () => setLength(false));
  length.input.addEventListener("change", () => setLength(true));
  const options = el("details", "", "dk-fx-options"), optionList = el("div", "", "lk-menu"), summary = el("summary", "Optionen");
  const check = (label, on, set) => { const item = field(label, "checkbox", on); item.input.addEventListener("change", () => { set(item.input.checked); save(); render(); }); optionList.append(item.wrap); };
  if (feature === "PanTilt") {
    check("Zur Position dazurechnen (relativ)", !effect.absolute, on => {
      if (on) delete effect.absolute; else effect.absolute = true;
    });
    check("Pan spiegeln (zweite Hälfte gegenläufig)", effect.mirrorPan === true, on => { effect.mirrorPan = on; });
    check("Tilt spiegeln (zweite Hälfte gegenläufig)", effect.mirrorTilt === true, on => { effect.mirrorTilt = on; });
  } else {
    if (cells) check("Über einzelne Pixel laufen", effect.pixels !== false, on => { effect.pixels = on; });
    check(feature === "Intensity" ? "Ersetzt den Dimmer, statt ihn zu verändern" : "Ersetzt andere Werte ganz", effect.absolute === true, on => { if (on) effect.absolute = true; else delete effect.absolute; });
  }
  options.append(summary, optionList);
  const count = el("p", `${effect.fixtures.length} ${localize(effect.fixtures.length === 1 ? "Gerät" : "Geräte")}`, "lk-hint");
  count.title = effect.fixtures.map(place.name).join(", ");
  time.append(mode, length.wrap, count, options);

  // Middle
  let axis = null, repaint = () => {};
  const seconds = () => 1 / effect.speed, unit = value => decimal(value) + (effect.beatSync ? "" : " s");
  if (effect.type === "position-curve") {
    const row = el("div", "", "dk-fx-tabs"), slot = el("div", "", "dk-fx-slot"), show = key => {
      for (const node of row.children) node.setAttribute("aria-pressed", String(node.dataset.key === key));
      const editor = curveEditor(key === "curve" ? "Kurve für Pan" : "Kurve für Tilt", effect[key], draw, {seconds, unit, phase, scale: () => { const most = Math.round((effect.absolute ? [270, 135] : [90 * effect.size, 45 * effect.size])[key === "curve" ? 0 : 1]); return [`−${most}°`, "0°", `+${most}°`]; }});
      axis = editor.axis; slot.replaceChildren(editor.node);
    };
    for (const [key, name] of [["curve", "Pan"], ["curve2", "Tilt"]]) { const node = button(name, () => show(key)); node.dataset.key = key; row.append(node); }
    main.append(row, slot);
    show("curve");
  } else if (effect.curve) {
    const editor = curveEditor("Kurve", effect.curve, draw, {seconds, unit, phase, scale: ["0 %", "50 %", "100 %"]});
    axis = editor.axis;
    main.append(editor.node);
  } else if (effect.type === "position-path") main.append(paths());
  else if (effect.type === "color-steps" || effectColorCount(effect)) main.append(colors());
  else main.append(waveform());

  /** Large colour fields; a click opens the colour ring above the field. */
  function colors() {
    const list = effect.type === "color-steps" ? effect.samples : effect.colors, free = effect.type === "color-steps", row = el("div", "", "dk-samples");
    const store = () => { delete effect.whites; save(); };
    let from = null;
    list.forEach((color, index) => {
      const node = button("", () => ring(node, index), "dk-sample");
      node.style.background = color;
      node.title = localize("Klicken: Farbe ändern · Ziehen: Reihenfolge · Rechtsklick: mehr");
      node.setAttribute("aria-label", localize(`Farbe ${index + 1}`));
      if (free) {
        node.draggable = true;
        node.addEventListener("dragstart", event => { from = index; event.dataTransfer.setData("application/x-pgb-color", String(index)); event.dataTransfer.effectAllowed = "copyMove"; });
        node.addEventListener("dragover", event => { if (from !== null) event.preventDefault(); });
        node.addEventListener("drop", event => { event.preventDefault(); if (from === null || from === index && !event.altKey) return; const [moved] = event.altKey ? [list[from]] : list.splice(from, 1); list.splice(index, 0, moved); from = null; store(); render(); });
        // Dragged out of the row: the colour goes.
        node.addEventListener("dragend", event => { const box = row.getBoundingClientRect(), out = event.dataTransfer.dropEffect === "none" && from !== null && (event.clientY < box.top - 20 || event.clientY > box.bottom + 20); if (out && list.length > 1) { list.splice(from, 1); store(); render(); } from = null; });
        const remove = () => { if (list.length < 2) return; list.splice(index, 1); store(); render(); };
        node.addEventListener("keydown", event => { if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); event.stopPropagation(); remove(); } });
        node.addEventListener("contextmenu", event => menu(event, [["Duplizieren", () => { list.splice(index, 0, color); store(); render(); }, {icon: "copy", disabled: list.length >= 32}], ["Farbe entfernen", remove, {icon: "trash", danger: true, disabled: list.length < 2}]]));
      }
      row.append(node);
    });
    if (free && list.length < 32) row.append(iconButton("Farbe hinzufügen", "plus", () => { list.push(list.at(-1)); store(); render(); }, "dk-sample dk-sample-add"));
    function ring(node, index) {
      const box = el("div", "", "dk-sample-ring"), code = Object.assign(document.createElement("input"), {type: "text", value: list[index], maxLength: 7, className: "dk-code"});
      const put = color => { list[index] = hex(color); node.style.background = list[index]; code.value = list[index]; delete effect.whites; changed(false); };
      const dial = colorRing({onInput: put});
      dial.set(rgb(list[index]));
      code.setAttribute("aria-label", localize("Farbe als Hex-Wert"));
      code.addEventListener("change", () => { const text = code.value.trim().replace(/^#?/, "#"); if (/^#[0-9a-f]{6}$/i.test(text)) { put(rgb(text)); dial.set(rgb(text)); } });
      box.append(dial.node, code);
      const close = () => { box.remove(); document.removeEventListener("pointerdown", outside, true); save(); }, outside = event => { if (!box.contains(event.target)) close(); };
      box.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Escape" || event.key === "Enter" && event.target === code) { code.blur(); close(); node.focus(); } });
      root.closest("#lps, body").append(box);
      const at = node.getBoundingClientRect();
      Object.assign(box.style, {left: `${clamp(at.left + at.width / 2 - 95, 8, innerWidth - 198)}px`, top: `${Math.max(8, at.top - 236)}px`});
      dial.set(rgb(list[index]));
      document.addEventListener("pointerdown", outside, true);
    }
    const box = el("div", "", "dk-fx-colors");
    box.append(row, stripes());
    return box;
  }
  /** The effect over one round for eight lamps: time runs to the right. */
  function stripes() {
    const canvas = Object.assign(document.createElement("canvas"), {width: 480, height: 64, className: "dk-fx-strip"}), context = canvas.getContext("2d"), lamps = 8;
    const paint = () => {
      for (let unitAt = 0; unitAt < lamps; unitAt++) for (let x = 0; x < 120; x++) {
        const segment = {intensity: 1, color: [1, 1, 1], white: 0};
        applyPgbEffect({...effect, absolute: false}, segment, {time: x / 120 / effect.speed, bpm: 60, unit: unitAt, units: lamps});
        context.fillStyle = hex((segment.color ?? [1, 1, 1]).map(value => value * clamp(segment.intensity ?? 1))); context.fillRect(x * 4, unitAt * 8, 4, 7);
      }
    };
    canvas.title = localize("So laufen die Farben über acht Geräte. Die Zeit läuft nach rechts.");
    paint();
    repaint = paint;
    return canvas;
  }
  /** Course of a ready-made effect that has nothing to draw. */
  function waveform() {
    const box = el("div", "", "dk-fx-colors");
    box.append(stripesOrWave(), el("p", "Diese Vorlage hat eine feste Form. Tempo, Versatz und Größe stellst du daneben ein; zum Zeichnen wählst du eine eigene Kurve.", "lk-hint"));
    return box;
  }
  function stripesOrWave() {
    if (feature === "Color" || feature === "Intensity") return stripes();
    const canvas = Object.assign(document.createElement("canvas"), {width: 480, height: 110, className: "dk-fx-strip"}), context = canvas.getContext("2d");
    const paint = () => {
      context.clearRect(0, 0, 480, 110); context.strokeStyle = "#5cb0ff"; context.lineWidth = 2; context.beginPath();
      for (let step = 0; step <= 240; step++) {
        const segment = {pan: 0, tilt: Math.PI / 2, zoom: .5};
        applyPgbEffect({...effect, absolute: false}, segment, {time: step / 240 / effect.speed, bpm: 60, unit: 0, units: 1});
        const [x, y] = feature === "Zoom" ? [step * 2, 105 - segment.zoom * 100] : [240 + segment.pan / Math.PI * 200, 55 - (segment.tilt - Math.PI / 2) / Math.PI * 200];
        context[step ? "lineTo" : "moveTo"](x, y);
      }
      context.stroke();
    };
    paint();
    repaint = paint;
    return canvas;
  }
  /** Every ready-made path as a picture; the chosen one can be drawn by hand. */
  function paths() {
    const box = el("div", "", "dk-fx-paths"), same = item => JSON.stringify(item.points) === JSON.stringify(effect.points) && (item.kind ?? "even") === (effect.pathKind ?? "even");
    const list = Object.values(pathTemplates), found = list.some(same);
    const tile = (name, points, kind, active, run) => { const node = button("", run, "dk-path-tile"); node.append(pathPicture(points, kind), el("span", name)); node.setAttribute("aria-pressed", String(active)); box.append(node); return node; };
    const edit = () => { const editor = pathEditor(effect, store => { changed(store); }), wrap = el("div", "", "dk-fx-path-edit"); wrap.append(button("Alle Bahnen zeigen", () => render(), "", "arrowLeft"), editor); main.replaceChildren(wrap); };
    if (!found) tile("Eigene Bahn", effect.points, effect.pathKind ?? "even", true, edit).title = localize("Klicken: Bahn bearbeiten");
    for (const item of list) {
      const active = same(item), node = tile(item.name, item.points, item.kind ?? "even", active, () => {
        if (active) return edit();
        effect.points = item.points.map(point => [...point]);
        if (item.kind) effect.pathKind = item.kind; else delete effect.pathKind;
        // A ready-made path runs around the position of the fixture.
        delete effect.absolute;
        save(); render();
      });
      node.title = localize(active ? "Klicken: Bahn bearbeiten" : "Klicken: diese Bahn verwenden");
    }
    return box;
  }

  // Right side
  const template = button("", () => choose(template), "dk-fx-template", "effect");
  template.append(el("span", title));
  values.append(template);
  const bar = (label, key, rest = {}) => values.append(paramBar({label, value: effect[key] ?? rest.usual ?? 0, ...rest, onInput: value => { effect[key] = value; changed(false); repaint(); axis?.(); }, onChange: save}));
  if (feature !== "PanTilt" || !effect.absolute) bar("Größe", "size", {usual: 1});
  const each = Number.isFinite(effect.offset);
  if (each) bar("Versatz je Gerät", "offset", {min: -1, max: 1, usual: 0}); else bar("Auffächern", "fan", {max: 2, step: .05, usual: 1});
  if (widths.includes(effect.type)) bar(["dimmer-sparkle", "dimmer-rain", "color-rain"].includes(effect.type) ? "Dichte" : "Breite", "width", {min: .02, usual: .5});
  if (effect.type === "color-steps") bar("Weicher Übergang", "smooth", {usual: 1});
  if (feature === "Intensity" && !effect.absolute) bar("Grundhelligkeit", "base", {usual: 0});
  bar("Blöcke", "blocks", {min: 1, max: Math.max(2, Math.min(16, effect.fixtures.length)), step: 1, usual: 1, format: value => String(value)});
  if (effect.native) values.append(el("p", "Aus Lightkey übernommen", "lk-hint"));
  root.append(time, main, values);

  /** Menu for the order the effect runs in. */
  function orderMenu(event) {
    const sort = kind => () => { delete effect.ranks; effect.fixtures = orderFixtures(kind, effect.fixtures, place); save(); render(); }, on = (test, label, run) => [label, run, {icon: test ? "check" : null, gap: true}];
    const from = (fanMode, direction) => () => { effect.fanMode = fanMode; effect.direction = direction; save(); render(); };
    menu(event, [["Links → rechts", sort("left")], ["Rechts → links", sort("right")], ["Oben → unten", sort("top")], ["Unten → oben", sort("bottom")], ["Nach Kurzname", sort("name")], ["Nach DMX-Adresse", sort("address")], ["Umkehren", sort("reverse")], null,
      on(effect.fanMode === "linear" && effect.direction > 0, "Vom Anfang zum Ende", from("linear", 1)), on(effect.fanMode === "linear" && effect.direction < 0, "Vom Ende zum Anfang", from("linear", -1)),
      on(effect.fanMode === "mirror" && effect.direction > 0, "Aus der Mitte", from("mirror", 1)), on(effect.fanMode === "mirror" && effect.direction < 0, "Zur Mitte", from("mirror", -1)), on(effect.fanMode === "random", "Zufällig", from("random", 1)), null,
      on(!each, "Einen Durchlauf auf alle verteilen", () => { delete effect.offset; save(); render(); }), on(each, "Fester Versatz je Gerät", () => { effect.offset ??= Math.round((effect.fan ?? 1) / Math.max(1, effect.fixtures.length) * 100) / 100; save(); render(); }), null,
      ["Gewählte Geräte verwenden", () => { const chosen = selection(); if (!chosen.length) return status("Wähle zuerst Geräte in der Vorschau aus.", "warning"); delete effect.ranks; effect.fixtures = chosen; save(); render(); }, {icon: "check"}]]);
  }
  return {node: root, orderMenu};
}
