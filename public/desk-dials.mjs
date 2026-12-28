import {localize, uiLanguage} from "./i18n.mjs";
import {el} from "./lightkey-ui.mjs";
import {hsvToRgb, rgbToHsv} from "./lightkey-controls.mjs";
import {nearestTurn, otherPan, otherTilt} from "./desk-geometry.mjs";

/* Controls of the Design view: tall bars, the colour ring and the position dial. Every control keeps its
   nodes for good; set() only moves the hands, so dragging stays smooth while the light changes. */

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const css = color => `rgb(${color.map(value => Math.round(clamp(value) * 255)).join(",")})`;
const degree = Math.PI / 180;

/** Pointer handling shared by all controls: move(event) runs while the button is held. */
function dragging(node, move, {start = () => {}, end = () => {}} = {}) {
  const state = {busy: false};
  node.addEventListener("pointerdown", event => {
    if (event.button !== 0 || node.getAttribute("aria-disabled") === "true") return;
    event.preventDefault();
    node.focus({preventScroll: true});
    node.setPointerCapture(event.pointerId);
    state.busy = true;
    start(event);
    move(event);
  });
  node.addEventListener("pointermove", event => { if (state.busy) move(event); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) node.addEventListener(type, () => { if (state.busy) { state.busy = false; end(); } });
  return state;
}

/** Lines at every tenth; 20, 40, 50, 60 and 80 are stronger. flat: the bar runs from left to right. */
export function barScale(flat = false) {
  const node = el("span", "", "dk-scale");
  node.setAttribute("aria-hidden", "true");
  node.dataset.flat = String(flat);
  for (let tenth = 1; tenth < 10; tenth++) { const line = el("i"); line.dataset.at = String(tenth); if ([2, 4, 5, 6, 8].includes(tenth)) line.dataset.strong = "true"; node.append(line); }
  return node;
}
/**
 * Typing a value while a bar has the focus: "20" and Enter, or a short moment later by itself. Escape drops it, Backspace
 * takes back a digit, a double click opens a field. scale: 100 for per cent. put(value); show(text or null) writes what is typed.
 */
export function typedValue(node, {scale = 100, digits = 3, put, show, now, allowed = () => true}) {
  let text = "", timer = 0;
  const stop = () => { clearTimeout(timer); text = ""; show(null); };
  const take = () => { const value = Number(text.replace(",", ".")); const some = text !== ""; stop(); if (some && Number.isFinite(value)) put(value / scale); };
  node.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target !== node || !allowed()) return;
    const digit = /^\d$/.test(event.key);
    if (!digit && !(text && ["Enter", "Escape", "Backspace", ",", "."].includes(event.key))) { if (text && event.key.length > 1 && /^Arrow|Home|End/.test(event.key)) stop(); return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Enter") return take();
    if (event.key === "Escape") return stop();
    clearTimeout(timer);
    text = event.key === "Backspace" ? text.slice(0, -1) : digit ? `${text}${event.key}`.slice(-digits - (/[.,]/.test(text) ? 2 : 0)) : /[.,]/.test(text) ? text : `${text},`;
    if (!text) return stop();
    show(text);
    // "100" is complete at once, "1" could still become "15".
    if (scale === 100 && Number(text) >= 100) return take();
    timer = setTimeout(take, scale === 100 ? 1100 : 1800);
  });
  node.addEventListener("blur", () => { if (text) take(); });
  node.addEventListener("dblclick", event => {
    if (event.target.closest("input,button") || !allowed()) return;
    const input = Object.assign(document.createElement("input"), {type: "text", inputMode: "decimal", className: "dk-bar-field", value: String(Math.round((now() ?? 0) * scale))});
    let open = true;
    const close = keep => { if (!open) return; open = false; const value = Number(input.value.replace("%", "").replace(",", ".").trim()); input.remove(); if (keep && input.value.trim() !== "" && Number.isFinite(value)) put(value / scale); node.focus({preventScroll: true}); };
    input.setAttribute("aria-label", localize("Wert eingeben"));
    input.addEventListener("keydown", key => { key.stopPropagation(); if (key.key === "Enter") close(true); else if (key.key === "Escape") { key.preventDefault(); close(false); } });
    for (const type of ["pointerdown", "dblclick", "wheel"]) input.addEventListener(type, item => item.stopPropagation());
    input.addEventListener("blur", () => close(true));
    node.append(input);
    input.focus({preventScroll: true});
    input.select();
  });
}

/** Tall bar that fills from the bottom. value null: not set (mixed or without a value). */
export function levelBar({label, format = value => value >= .999 ? localize("Voll") : `${Math.round(value * 100)} %`, onInput, min = 0, max = 1, step = .01, className = "", tone = null}) {
  const node = el("div", "", `dk-bar ${className}`), fill = el("i"), text = el("output");
  node.append(fill, barScale(), text);
  node.tabIndex = 0;
  node.title = localize("Ziehen oder Mausrad · Umschalt: fein · Zahl tippen, z. B. 20 · Doppelklick: Wert eingeben");
  node.setAttribute("role", "slider");
  node.setAttribute("aria-orientation", "vertical");
  node.setAttribute("aria-label", localize(label));
  node.setAttribute("aria-valuemin", String(min));
  node.setAttribute("aria-valuemax", String(max));
  let value = null, typed = null;
  const show = () => {
    const share = value === null ? 0 : clamp((value - min) / (max - min));
    node.style.setProperty("--share", String(share));
    node.dataset.high = String(share > .16);
    node.dataset.empty = String(value === null);
    if (tone && value !== null) fill.style.background = tone(value);
    const words = typed !== null ? `${typed}_` : value === null ? "–" : format(value);
    node.dataset.typing = String(typed !== null);
    if (text.textContent !== words) { text.textContent = words; node.setAttribute("aria-valuetext", words); node.setAttribute("aria-valuenow", String(value ?? min)); }
  };
  const put = next => { value = clamp(Math.round(next / step) * step, min, max); show(); onInput(value); };
  let box = null, fine = null;
  const scale = max === 1 ? 100 : 1;
  typedValue(node, {scale, digits: max === 1 ? 3 : 4, put, now: () => value, allowed: () => node.getAttribute("aria-disabled") !== "true", show(next) { typed = next; show(); }});
  // Shift: a fifth of the way, from where the bar stands.
  const drag = dragging(node, event => {
    if (event.shiftKey) { fine ??= {y: event.clientY, value: value ?? min}; put(fine.value + (fine.y - event.clientY) / box.height * (max - min) / 5); }
    else if (fine) { box = {top: event.clientY - (1 - ((value ?? min) - min) / (max - min)) * box.height, height: box.height}; fine = null; }
    else put(min + (1 - (event.clientY - box.top) / box.height) * (max - min));
  }, {start: () => { box = node.getBoundingClientRect(); fine = null; }});
  node.addEventListener("wheel", event => { event.preventDefault(); put((value ?? min) - Math.sign(event.deltaY) * Math.max(step, (max - min) * (event.altKey ? .01 : .03))); }, {passive: false});
  node.addEventListener("keydown", event => {
    const by = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[event.key];
    const next = by ? (value ?? min) + by * (max - min) * (event.altKey ? .01 : .1) : event.key === "Home" ? min : event.key === "End" ? max : null;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    put(next);
  });
  show();
  return {node, get busy() { return drag.busy; }, get value() { return value; }, put, set(next) { if (drag.busy || next === value) return; value = next; show(); }};
}

/** Colour ring: hue outside, saturation on the left inside, brightness on the right inside. */
export function colorRing({onInput}) {
  const node = el("div", "", "dk-ring"), canvas = document.createElement("canvas"), size = 340, half = size / 2;
  canvas.width = canvas.height = size;
  node.append(canvas);
  node.tabIndex = 0;
  node.setAttribute("role", "slider");
  node.setAttribute("aria-label", localize("Farbring: außen Farbton, innen links Sättigung, innen rechts Helligkeit"));
  const context = canvas.getContext("2d");
  const outer = [half * .985, half * .76], inner = [half * .69, half * .53];
  // Inner arcs: from the bottom up to the top, a small gap between them.
  const gap = 12 * degree, leftArc = [90 * degree + gap, 270 * degree - gap], rightArc = [90 * degree - gap, -90 * degree + gap];
  let hue = 0, saturation = 0, bright = 1, part = null, empty = true;
  let ring = null;
  const band = (from, to, [far, near]) => { context.beginPath(); context.arc(half, half, far, from, to, to < from); context.arc(half, half, near, to, from, to > from); context.closePath(); };
  const knob = (angle, radius, color, wide) => {
    context.beginPath(); context.arc(half + Math.cos(angle) * radius, half + Math.sin(angle) * radius, wide, 0, Math.PI * 2);
    context.fillStyle = color; context.shadowColor = "#000a"; context.shadowBlur = 8; context.fill(); context.shadowBlur = 0;
    context.lineWidth = 5; context.strokeStyle = "#fff"; context.stroke();
  };
  function hueRing() {
    ring = document.createElement("canvas");
    ring.width = ring.height = size;
    const paint = ring.getContext("2d"), sweep = paint.createConicGradient(-Math.PI / 2, half, half);
    for (let index = 0; index <= 24; index++) sweep.addColorStop(index / 24, css(hsvToRgb(index / 24, 1)));
    paint.fillStyle = sweep;
    paint.beginPath(); paint.arc(half, half, outer[0], 0, Math.PI * 2); paint.arc(half, half, outer[1], 0, Math.PI * 2, true); paint.fill();
  }
  function draw() {
    if (!ring) hueRing();
    context.clearRect(0, 0, size, size);
    context.globalAlpha = empty ? .45 : 1;
    context.drawImage(ring, 0, 0);
    const pure = hsvToRgb(hue, 1), full = hsvToRgb(hue, saturation);
    let shade = context.createLinearGradient(0, half + inner[0], 0, half - inner[0]);
    shade.addColorStop(.06, "#fff"); shade.addColorStop(.94, css(pure));
    context.fillStyle = shade; band(leftArc[0], leftArc[1], inner); context.fill();
    shade = context.createLinearGradient(0, half + inner[0], 0, half - inner[0]);
    shade.addColorStop(.06, "#000"); shade.addColorStop(.94, css(full));
    context.fillStyle = shade; band(rightArc[1], rightArc[0], inner); context.fill();
    context.beginPath(); context.arc(half, half, half * .42, 0, Math.PI * 2); context.fillStyle = css(full.map(value => value * bright)); context.fill();
    context.globalAlpha = 1;
    if (empty) return;
    knob(hue * Math.PI * 2 - Math.PI / 2, (outer[0] + outer[1]) / 2, css(pure), 15);
    knob(leftArc[0] + (leftArc[1] - leftArc[0]) * saturation, (inner[0] + inner[1]) / 2, css(full), 11);
    knob(rightArc[0] + (rightArc[1] - rightArc[0]) * bright, (inner[0] + inner[1]) / 2, css(full.map(value => value * bright)), 11);
  }
  // What is being changed stands in the centre: "Helligkeit 75 %". It goes a moment after the last change.
  const say = el("div", "", "dk-ring-say"), sayName = el("span"), sayValue = el("b");
  const parts = {hue: ["Farbton", () => `${Math.round(hue * 360) % 360}°`], saturation: ["Sättigung", () => `${Math.round(saturation * 100)} %`], bright: ["Helligkeit", () => `${Math.round(bright * 100)} %`]};
  let sayTimer = 0;
  say.setAttribute("aria-hidden", "true");
  say.append(sayName, sayValue);
  node.append(say);
  const quiet = (after = 0) => { clearTimeout(sayTimer); sayTimer = setTimeout(() => { delete say.dataset.on; }, after); };
  function speak(which, stay = false) {
    if (empty || !parts[which]) return;
    const [red, green, blue] = hsvToRgb(hue, saturation, bright);
    clearTimeout(sayTimer);
    sayName.textContent = localize(parts[which][0]);
    sayValue.textContent = parts[which][1]();
    say.dataset.dark = String(red * .299 + green * .587 + blue * .114 < .55);
    say.dataset.on = "true";
    if (!stay) quiet(1200);
  }
  const words = () => node.setAttribute("aria-valuetext", empty ? "–" : `${Math.round(hue * 360)}°, ${Math.round(saturation * 100)} %, ${Math.round(bright * 100)} %`);
  const put = () => { empty = false; draw(); words(); onInput(hsvToRgb(hue, saturation, bright)); };
  const at = event => { const box = canvas.getBoundingClientRect(), x = (event.clientX - box.left) / box.width * 2 - 1, y = (event.clientY - box.top) / box.height * 2 - 1; return {radius: Math.hypot(x, y), angle: Math.atan2(y, x)}; };
  const under = event => { const {radius, angle} = at(event); return radius > .72 ? "hue" : Math.abs(angle) > Math.PI / 2 ? "saturation" : "bright"; };
  const drag = dragging(node, event => {
    const {angle} = at(event), snap = (value, stops, reach) => event.metaKey || event.ctrlKey ? value : stops.find(stop => Math.abs(stop - value) < reach) ?? value;
    if (part === "hue") {
      hue = ((angle + Math.PI / 2) / (Math.PI * 2) % 1 + 1) % 1;
      hue = snap(hue, [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1], .008) % 1;
      if (saturation < .02) saturation = 1;
    } else if (part) {
      // Share of the arc from the bottom (0) to the top (1), on either side.
      const up = Math.abs(((angle - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI), share = clamp((up - gap) / (Math.PI - 2 * gap));
      if (part === "saturation") saturation = share; else bright = share;
    }
    put();
    speak(part, true);
  }, {start: event => { part = under(event); }, end: () => { part = null; quiet(1200); }});
  // Resting on a ring names it and its value.
  node.addEventListener("pointermove", event => { if (!drag.busy && event.pointerType === "mouse") speak(under(event), true); });
  node.addEventListener("pointerleave", () => { if (!drag.busy) quiet(); });
  /** Changes by keys and the wheel: hue in turns, the others in shares. */
  const nudge = ({hue: turn = 0, saturation: more = 0, bright: light = 0}) => {
    hue = ((hue + turn) % 1 + 1) % 1;
    if (turn && saturation < .02) saturation = 1;
    saturation = clamp(saturation + more);
    bright = clamp(bright + light);
    put();
    speak(turn ? "hue" : more ? "saturation" : "bright");
  };
  node.addEventListener("wheel", event => {
    event.preventDefault();
    const by = -Math.sign(event.deltaY), which = under(event);
    nudge({[which]: which === "hue" ? by / 120 : by * .03});
  }, {passive: false});
  node.addEventListener("keydown", event => {
    const change = {ArrowUp: {hue: event.altKey ? 1 / 360 : 10 / 360}, ArrowDown: {hue: event.altKey ? -1 / 360 : -10 / 360}, ArrowRight: {saturation: event.altKey ? .01 : .1}, ArrowLeft: {saturation: event.altKey ? -.01 : -.1}}[event.key];
    if (!change) return;
    event.preventDefault();
    event.stopPropagation();
    nudge(change);
  });
  draw();
  let last = "";
  return {node, nudge, get busy() { return drag.busy; }, get color() { return hsvToRgb(hue, saturation, bright); },
    set(color) {
      if (drag.busy) return;
      const key = color ? color.map(value => value.toFixed(3)).join() : "";
      if (key === last) return;
      last = key;
      empty = !color;
      if (color) {
        const next = rgbToHsv(color);
        // Without colour the hue stays where it was, so the way back is the same.
        if (next.saturation > .004 && next.value > .004) hue = next.hue;
        if (next.value > .004) saturation = next.saturation;
        bright = next.value;
      }
      draw(); words();
    }};
}

const svg = (tag, attributes = {}) => { const node = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value); return node; };
export const angleText = value => { const text = (value / degree).toFixed(1).replace(/^-0\.0$/, "0.0"); return `${value > .0008 ? "+" : ""}${uiLanguage === "en" ? text : text.replace(".", ",")}°`; };

/** Red for turns to the negative side, green for the positive one, as on the scale of the dial. */
const sideOf = value => value < -.0005 ? "minus" : value > .0005 ? "plus" : "zero";
const stopAt = (value, step, reach) => { const stop = Math.round(value / step) * step; return Math.abs(value - stop) < reach ? stop : value; };

/** Scale from one end of the range to the other with a triangle to drag: changes only pan or only tilt. */
export function rangeScale({label, onInput, limit = Math.PI}) {
  const node = el("div", "", "dk-range"), fill = el("i", "", "dk-range-fill"), grip = el("i", "", "dk-range-grip"), marks = el("i", "", "dk-range-marks");
  node.append(marks, fill, grip);
  node.tabIndex = 0;
  node.setAttribute("role", "slider");
  node.setAttribute("aria-label", localize(label));
  let value = 0, most = limit;
  const show = () => {
    const at = (value / most + 1) / 2 * 100;
    grip.style.left = `${at}%`;
    Object.assign(fill.style, {left: `${Math.min(at, 50)}%`, width: `${Math.abs(at - 50)}%`});
    node.style.setProperty("--range-step", `${45 * degree / most * 50}%`);
    node.dataset.side = sideOf(value);
    node.setAttribute("aria-valuemin", String(Math.round(-most / degree))); node.setAttribute("aria-valuemax", String(Math.round(most / degree)));
    node.setAttribute("aria-valuenow", String(Math.round(value / degree))); node.setAttribute("aria-valuetext", angleText(value));
  };
  const put = next => { value = clamp(next, -most, most); show(); onInput(value); };
  const drag = dragging(node, event => {
    const box = node.getBoundingClientRect(), wanted = (clamp((event.clientX - box.left) / box.width) * 2 - 1) * most;
    put(event.ctrlKey ? wanted : stopAt(wanted, 45 * degree, most * .025));
  });
  node.addEventListener("keydown", event => {
    const step = event.shiftKey ? 10 : event.altKey || event.ctrlKey || event.metaKey ? .1 : 1, by = {ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step}[event.key];
    if (by === undefined && event.key !== "Home") return;
    event.preventDefault(); event.stopPropagation();
    put(event.key === "Home" ? 0 : value + by * degree);
  });
  node.addEventListener("wheel", event => { event.preventDefault(); put(value - Math.sign(event.deltaY || event.deltaX) * (event.altKey ? .2 : event.shiftKey ? 10 : 2) * degree); }, {passive: false});
  node.addEventListener("dblclick", () => put(0));
  show();
  return {node, get busy() { return drag.busy; }, set(next, range = most) { if (drag.busy || next === value && range === most) return; value = next; most = range; show(); }};
}

let dials = 0;
/** A small head that moves along: for pan from above, for tilt from the side. set(angle, {hanging, sense}) in radians. */
export function headPicture(kind) {
  const face = svg("svg", {viewBox: "-20 -20 40 40", class: `dk-head dk-head-${kind}`}), part = svg("g", {}), whole = svg("g", {});
  face.setAttribute("aria-hidden", "true");
  if (kind === "pan") {
    whole.append(svg("rect", {x: -11, y: -11, width: 22, height: 22, rx: 5, class: "is-base"}), part);
    part.append(svg("path", {d: "M5 -3.5L19 -8V8L5 3.5z", class: "is-beam"}), svg("path", {d: "M-6 -10h12v4h-12zM-6 6h12v4h-12z", class: "is-arm"}), svg("rect", {x: -6, y: -5, width: 13, height: 10, rx: 3, class: "is-lens"}));
  } else {
    whole.append(svg("rect", {x: -9, y: 12, width: 18, height: 6, rx: 1.8, class: "is-base"}), part, svg("path", {d: "M-3.2 13V1a3.2 3.2 0 0 1 6.4 0v12z", class: "is-arm"}));
    part.append(svg("path", {d: "M-4 -7L-9 -21H9L4 -7z", class: "is-beam"}), svg("rect", {x: -5.5, y: -8, width: 11, height: 15, rx: 3.4, class: "is-lens"}));
  }
  face.append(whole);
  return {node: face, set(angle, {hanging = false, home = Math.PI / 2, sense = -1} = {}) {
    part.setAttribute("transform", `rotate(${((kind === "pan" ? home + sense * angle : angle) / degree).toFixed(1)})`);
    whole.setAttribute("transform", kind === "tilt" && hanging ? "scale(1 -1)" : "");
  }};
}

/**
 * Position dial: the direction is pan, the distance from the centre is tilt; the shaded edge lies beyond 90°.
 * The dot is red on the negative side of pan and green on the positive one, lighter while the head is tilted to its other side.
 * The head in the middle is seen from above; its light ends at the cross. others: more heads as small dots.
 * home: direction of pan 0 on the screen (radians, clockwise from the right).
 */
export function positionDial({onInput, className = "", limits = {pan: 270 * degree, tilt: 135 * degree}}) {
  const node = el("div", "", `dk-dial ${className}`), face = svg("svg", {viewBox: "-112 -112 224 224"});
  const reach = 100, radius = tilt => Math.min(1, Math.abs(tilt) / (135 * degree)) * reach;
  const serial = ++dials, light = svg("radialGradient", {id: `dk-beam-${serial}`, gradientUnits: "userSpaceOnUse", cx: 0, cy: 0, r: reach}), spot = svg("radialGradient", {id: `dk-spot-${serial}`});
  light.append(svg("stop", {offset: "0", "stop-color": "currentColor", "stop-opacity": ".95"}), svg("stop", {offset: "1", "stop-color": "currentColor", "stop-opacity": ".16"}));
  spot.append(svg("stop", {offset: "0", "stop-color": "currentColor", "stop-opacity": ".85"}), svg("stop", {offset: "1", "stop-color": "currentColor", "stop-opacity": "0"}));
  const defs = svg("defs", {});
  defs.append(light, spot);
  face.append(defs, svg("circle", {r: reach, class: "dk-dial-edge"}), svg("circle", {r: radius(90 * degree), class: "dk-dial-face"}));
  // A scale on the rim like on a compass, spokes every 45° of pan, rings at 45° and 90° of tilt; all turns with the home direction.
  const grid = svg("g", {class: "dk-dial-grid"}), words = svg("g", {class: "dk-dial-words"});
  for (let step = 0; step < 72; step++) { const angle = step * 5 * degree, long = step % 9 === 0 ? 9 : step % 3 === 0 ? 5.5 : 3; grid.append(svg("line", {x1: Math.cos(angle) * (reach - long), y1: Math.sin(angle) * (reach - long), x2: Math.cos(angle) * reach, y2: Math.sin(angle) * reach, class: step % 9 === 0 ? "dk-dial-mark" : "dk-dial-tick"})); }
  for (let step = 0; step < 8; step++) { const angle = step * 45 * degree; grid.append(svg("line", {x1: Math.cos(angle) * 9, y1: Math.sin(angle) * 9, x2: Math.cos(angle) * (reach - 9), y2: Math.sin(angle) * (reach - 9)})); }
  for (const tilt of [45, 90]) grid.append(svg("circle", {r: radius(tilt * degree)}));
  grid.append(svg("line", {x1: 9, y1: 0, x2: reach, y2: 0, class: "dk-dial-axis"}), svg("path", {d: `M${reach + 1.5} 0l9 -5.5v11z`, class: "dk-dial-home"}));
  // Numbers stay upright: pan on the rim, tilt on its rings, and where the audience is.
  const word = (text, className) => { const node = svg("text", {class: className, "text-anchor": "middle", "dominant-baseline": "central"}); node.textContent = text; words.append(node); return node; };
  const panWords = [-135, -90, -45, 45, 90, 135, 180].map(value => [value * degree, word(`${value === 180 ? "±180" : value > 0 ? `+${value}` : String(value).replace("-", "−")}°`, "dk-dial-pan")]), tiltWords = [45, 90].map(value => [value * degree, word(`${value}°`, "dk-dial-tilt")]);
  const others = svg("g", {class: "dk-dial-others"}), sweep = svg("path", {class: "dk-dial-sweep"}), arrow = svg("path", {class: "dk-dial-arrow"}), cone = svg("path", {class: "dk-dial-cone", fill: `url(#dk-beam-${serial})`}), glow = svg("ellipse", {class: "dk-dial-glow", fill: `url(#dk-spot-${serial})`}), hub = svg("g", {class: "dk-dial-head"}), hand = svg("g", {class: "dk-dial-hand"});
  // The head from above: two arms and the lens; it turns with pan.
  hub.append(svg("circle", {r: 12, class: "dk-dial-hub"}), svg("path", {d: "M-6 -9.5h12v3.4h-12zM-6 6.1h12v3.4h-12z"}), svg("rect", {x: -5.5, y: -4.6, width: 12, height: 9.2, rx: 2.6}));
  hand.append(svg("circle", {r: 8.5}), svg("path", {d: "M-13 0h7M6 0h7M0 -13v7M0 6v7"}));
  face.append(grid, words, cone, glow, others, sweep, arrow, hub, hand);
  node.append(face);
  node.tabIndex = 0;
  node.setAttribute("role", "slider");
  node.setAttribute("aria-label", localize("Position: Richtung ist Pan, Abstand zur Mitte ist Tilt"));
  let pan = null, tilt = null, home = Math.PI / 2, flip = false, limit = limits, rest = [], restKey = "";
  const way = value => home + (flip ? value : -value), screen = () => way(pan) + (tilt < 0 ? Math.PI : 0);
  const show = () => {
    grid.setAttribute("transform", `rotate(${home / degree})`);
    for (const [value, text] of panWords) { const at = way(value), far = reach - 18; text.setAttribute("x", Math.cos(at) * far); text.setAttribute("y", Math.sin(at) * far); }
    // The numbers of the rings stand beside the axis, where the light rarely points.
    for (const [value, text] of tiltWords) { const at = way(158 * degree), far = radius(value); text.setAttribute("x", Math.cos(at) * far); text.setAttribute("y", Math.sin(at) * far); }
    node.dataset.empty = String(pan === null);
    others.replaceChildren(...rest.map(item => { const at = (item.home ?? home) + ((item.flip ?? flip) ? item.pan : -item.pan) + (item.tilt < 0 ? Math.PI : 0), far = radius(item.tilt); return svg("circle", {cx: Math.cos(at) * far, cy: Math.sin(at) * far, r: 4}); }));
    if (pan === null) { for (const part of [cone, sweep, arrow]) part.setAttribute("d", ""); glow.setAttribute("rx", 0); hub.setAttribute("transform", `rotate(${home / degree})`); hand.setAttribute("transform", ""); return; }
    const angle = screen(), far = radius(tilt), x = Math.cos(angle) * far, y = Math.sin(angle) * far, wide = Math.max(7, far * .24), turned = `translate(${x} ${y})`;
    cone.setAttribute("d", far < 2 ? "" : `M${Math.sin(angle) * 3.5} ${-Math.cos(angle) * 3.5}L${x + Math.sin(angle) * wide} ${y - Math.cos(angle) * wide}A${wide} ${wide} 0 0 1 ${x - Math.sin(angle) * wide} ${y + Math.cos(angle) * wide}L${-Math.sin(angle) * 3.5} ${Math.cos(angle) * 3.5}Z`);
    // The spot on the floor: round below the head, longer the flatter the light comes.
    for (const [key, value] of Object.entries({rx: 15 + far * .1, ry: 15, transform: `${turned} rotate(${angle / degree})`})) glow.setAttribute(key, value);
    hub.setAttribute("transform", `rotate(${way(pan) / degree})`);
    hand.setAttribute("transform", turned);
    // The way the yoke has turned from its home position, on the rim: +300° and -60° look different.
    const steps = Math.max(1, Math.ceil(Math.abs(pan) / (6 * degree)));
    sweep.setAttribute("d", Math.abs(pan) < .5 * degree ? "" : "M" + Array.from({length: steps + 1}, (_, step) => { const at = way(pan * step / steps), rim = reach - 3 - (Math.abs(pan) * step / steps > Math.PI * 2 ? 4 : 0); return `${(Math.cos(at) * rim).toFixed(1)} ${(Math.sin(at) * rim).toFixed(1)}`; }).join("L"));
    const tip = way(pan), sense = Math.sign(way(pan) - way(0)), rim = reach - 3 - (Math.abs(pan) > Math.PI * 2 ? 4 : 0);
    arrow.setAttribute("d", Math.abs(pan) < 4 * degree ? "" : `M${[[rim - 6, -5], [rim, 3], [rim + 6, -5]].map(([far_, along]) => { const at = tip + sense * along / rim; return `${(Math.cos(at) * far_).toFixed(1)} ${(Math.sin(at) * far_).toFixed(1)}`; }).join("L")}Z`);
    node.dataset.side = sideOf(pan);
    node.dataset.other = String(tilt < 0);
    node.setAttribute("aria-valuetext", `Pan ${angleText(pan)}, Tilt ${angleText(tilt)}`);
  };
  const put = (nextPan, nextTilt) => { pan = clamp(nextPan, -limit.pan, limit.pan); tilt = clamp(nextTilt, -limit.tilt, limit.tilt); show(); onInput({pan, tilt}); };
  const panAt = angle => nearestTurn(flip ? angle - home : home - angle, pan ?? 0, limit.pan);
  const move = event => {
    const box = face.getBoundingClientRect(), x = (event.clientX - box.left) / box.width * 224 - 112, y = (event.clientY - box.top) / box.height * 224 - 112;
    // Ctrl: without stops. Cmd or Alt: only tilt. Shift: only pan.
    const free = event.ctrlKey, onlyTilt = event.altKey || event.metaKey, onlyPan = event.shiftKey && !onlyTilt, scale = 135 * degree / reach;
    let angle = Math.atan2(y, x), far = Math.min(reach, Math.hypot(x, y)) * scale;
    if (onlyTilt) {
      // Along the direction of pan; across the centre the head tilts to its other side.
      const along = way(pan ?? 0), signed = clamp((x * Math.cos(along) + y * Math.sin(along)) * scale, -limit.tilt, limit.tilt);
      return put(pan ?? 0, free ? signed : stopAt(signed, 45 * degree, 3 * degree));
    }
    if (!free) {
      // Stops at every 45° of pan and at 0°, 45° and 90° of tilt.
      angle = stopAt(angle - home, 45 * degree, 2.4 * degree) + home;
      far = far < 5 * degree ? 0 : stopAt(far, 45 * degree, 2.5 * degree);
    }
    // The head stays on the side it is tilted to, so nothing jumps while dragging.
    const other = (tilt ?? 0) < 0;
    if (far < .001 && !onlyPan) return put(pan ?? 0, 0);
    put(panAt(other ? angle + Math.PI : angle), onlyPan ? tilt ?? 0 : other ? -far : far);
  };
  const drag = dragging(node, move);
  const nudge = (dPan, dTilt) => put((pan ?? 0) + dPan * degree, (tilt ?? 90 * degree) + dTilt * degree);
  node.addEventListener("keydown", event => {
    // Keys of the number pad: the direction in which they lie. 5 is the middle.
    const pad = {Numpad8: -90, Numpad9: -45, Numpad6: 0, Numpad3: 45, Numpad2: 90, Numpad1: 135, Numpad4: 180, Numpad7: -135}[event.code];
    const step = event.shiftKey ? 10 : event.altKey || event.ctrlKey || event.metaKey ? .1 : 1, by = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}[event.key];
    if (pad === undefined && event.code !== "Numpad5" && !by) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.code === "Numpad5") put(pan ?? 0, 0);
    else if (pad !== undefined) put(panAt(pad * degree), Math.abs(tilt ?? 0) < 5 * degree ? 45 * degree : Math.abs(tilt));
    else nudge(...by);
  });
  // The wheel turns pan, with Ctrl or Cmd tilt; Shift is faster, Alt slower.
  node.addEventListener("wheel", event => { event.preventDefault(); const step = -Math.sign(event.deltaY || event.deltaX) * (event.altKey ? .2 : event.shiftKey ? 10 : 2); nudge(event.ctrlKey || event.metaKey ? 0 : step, event.ctrlKey || event.metaKey ? step : 0); }, {passive: false});
  show();
  const read = () => ({pan: pan ?? 0, tilt: tilt ?? 90 * degree});
  return {node, nudge, put, move, get busy() { return drag.busy; }, get value() { return read(); }, get limits() { return limit; },
    /** Same direction, a full turn of pan further. */
    get otherPan() { return otherPan(read().pan, limit.pan); },
    /** Same direction with the head tilted to its other side. */
    turnOver() { const next = otherTilt(read(), limit.pan); put(next.pan, next.tilt); },
    set(next, view = {}) {
      if (view.limits) limit = view.limits;
      if (drag.busy) return;
      const key = JSON.stringify(view.others ?? []);
      const same = key === restKey && (next?.pan ?? null) === pan && (next?.tilt ?? null) === tilt && (view.home ?? home) === home && Boolean(view.flip) === flip;
      if (same) return;
      pan = next?.pan ?? null; tilt = next?.tilt ?? null; home = view.home ?? home; flip = Boolean(view.flip); rest = view.others ?? []; restKey = key;
      show();
    }};
}
/** Entries for the right-click menu of a position dial. */
export const dialMenu = dial => [
  ["Pan-Vorzeichen wechseln (gleiche Richtung)", () => dial.put(dial.otherPan, dial.value.tilt), {disabled: dial.otherPan === null}],
  ["Tilt-Vorzeichen wechseln (gleiche Richtung)", () => dial.turnOver()],
  null,
  ["Auf die andere Seite kippen", () => dial.put(dial.value.pan, -dial.value.tilt)],
  ["Grundstellung", () => dial.put(0, 0)]
];
