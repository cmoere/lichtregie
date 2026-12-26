import {localize, uiLanguage} from "./i18n.mjs";
import {el} from "./lightkey-ui.mjs";
import {hsvToRgb, rgbToHsv} from "./lightkey-controls.mjs";
import {nearestTurn} from "./desk-geometry.mjs";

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

/** Tall bar that fills from the bottom. value null: not set (mixed or without a value). */
export function levelBar({label, format = value => value >= .999 ? localize("Voll") : `${Math.round(value * 100)} %`, onInput, min = 0, max = 1, step = .01, className = "", tone = null}) {
  const node = el("div", "", `dk-bar ${className}`), fill = el("i"), text = el("output");
  node.append(fill, text);
  node.tabIndex = 0;
  node.setAttribute("role", "slider");
  node.setAttribute("aria-orientation", "vertical");
  node.setAttribute("aria-label", localize(label));
  node.setAttribute("aria-valuemin", String(min));
  node.setAttribute("aria-valuemax", String(max));
  let value = null;
  const show = () => {
    const share = value === null ? 0 : clamp((value - min) / (max - min));
    node.style.setProperty("--share", String(share));
    node.dataset.high = String(share > .16);
    node.dataset.empty = String(value === null);
    if (tone && value !== null) fill.style.background = tone(value);
    const words = value === null ? "–" : format(value);
    if (text.textContent !== words) { text.textContent = words; node.setAttribute("aria-valuetext", words); node.setAttribute("aria-valuenow", String(value ?? min)); }
  };
  const put = next => { value = clamp(Math.round(next / step) * step, min, max); show(); onInput(value); };
  let box = null;
  const drag = dragging(node, event => put(min + (1 - (event.clientY - box.top) / box.height) * (max - min)), {start: () => { box = node.getBoundingClientRect(); }});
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

/**
 * Position dial: the direction is pan, the distance from the centre is tilt; the shaded edge lies beyond 90°.
 * home: direction of pan 0 on the screen (radians, clockwise from the right).
 */
export function positionDial({onInput, className = "", limits = {pan: 270 * degree, tilt: 135 * degree}}) {
  const node = el("div", "", `dk-dial ${className}`), face = svg("svg", {viewBox: "-110 -110 220 220"});
  const reach = 100, right = 90 / 135 * reach;
  face.append(svg("circle", {r: reach, class: "dk-dial-edge"}), svg("circle", {r: right, class: "dk-dial-face"}));
  const marks = svg("g", {class: "dk-dial-marks"});
  for (let step = 0; step < 72; step++) {
    const long = step % 9 === 0, angle = step * 5 * degree, from = long ? reach - 11 : step % 2 ? reach - 4 : reach - 6;
    marks.append(svg("line", {x1: Math.cos(angle) * from, y1: Math.sin(angle) * from, x2: Math.cos(angle) * reach, y2: Math.sin(angle) * reach}));
  }
  const cross = svg("path", {d: `M-${reach} 0H${reach}M0 -${reach}V${reach}`, class: "dk-dial-cross"});
  const homeMark = svg("path", {d: `M${reach + 1} 0l8 -5v10z`, class: "dk-dial-home"});
  const cone = svg("path", {class: "dk-dial-cone"}), hand = svg("circle", {r: 7, class: "dk-dial-hand"});
  face.append(marks, cross, homeMark, cone, hand);
  node.append(face);
  node.tabIndex = 0;
  node.setAttribute("role", "slider");
  node.setAttribute("aria-label", localize("Position: Richtung ist Pan, Abstand zur Mitte ist Tilt"));
  let pan = null, tilt = null, home = Math.PI / 2, flip = false, limit = limits;
  const screen = () => home + (flip ? pan : -pan) + (tilt < 0 ? Math.PI : 0);
  const show = () => {
    homeMark.setAttribute("transform", `rotate(${home / degree})`);
    node.dataset.empty = String(pan === null);
    if (pan === null) { cone.setAttribute("d", ""); hand.setAttribute("cx", 0); hand.setAttribute("cy", 0); return; }
    const angle = screen(), far = Math.min(1, Math.abs(tilt) / (135 * degree)) * reach, x = Math.cos(angle) * far, y = Math.sin(angle) * far, wide = Math.max(5, far * .2);
    cone.setAttribute("d", far < 2 ? "" : `M0 0L${x + Math.sin(angle) * wide} ${y - Math.cos(angle) * wide}A${wide} ${wide} 0 0 1 ${x - Math.sin(angle) * wide} ${y + Math.cos(angle) * wide}Z`);
    hand.setAttribute("cx", x); hand.setAttribute("cy", y);
    node.dataset.beyond = String(tilt < 0);
    node.setAttribute("aria-valuetext", `Pan ${angleText(pan)}, Tilt ${angleText(tilt)}`);
  };
  const put = (nextPan, nextTilt) => { pan = clamp(nextPan, -limit.pan, limit.pan); tilt = clamp(nextTilt, -limit.tilt, limit.tilt); show(); onInput({pan, tilt}); };
  const move = event => {
    const box = face.getBoundingClientRect(), x = (event.clientX - box.left) / box.width * 220 - 110, y = (event.clientY - box.top) / box.height * 220 - 110;
    let angle = Math.atan2(y, x), far = Math.min(reach, Math.hypot(x, y)) / reach * 135 * degree;
    if (!(event.metaKey || event.ctrlKey)) {
      // Stops at every 45° and at 0° and 90° of tilt; Ctrl or Cmd moves freely.
      const nearHome = Math.round((angle - home) / (45 * degree)) * 45 * degree + home;
      if (Math.abs(angle - nearHome) < 2.4 * degree) angle = nearHome;
      if (Math.abs(far - 90 * degree) < 3 * degree) far = 90 * degree; else if (far < 5 * degree) far = 0;
    }
    const wanted = flip ? angle - home : home - angle;
    put(far < .001 ? pan ?? 0 : event.shiftKey ? pan ?? 0 : nearestTurn(wanted, pan ?? 0, limit.pan), event.altKey && tilt !== null ? tilt : far);
  };
  const drag = dragging(node, move);
  const nudge = (dPan, dTilt) => put((pan ?? 0) + dPan * degree, (tilt ?? 90 * degree) + dTilt * degree);
  node.addEventListener("keydown", event => {
    const step = event.shiftKey ? 10 : event.altKey ? .1 : 1, by = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}[event.key];
    if (!by) return;
    event.preventDefault();
    event.stopPropagation();
    nudge(...by);
  });
  node.addEventListener("wheel", event => { event.preventDefault(); const step = event.altKey ? .2 : 2; nudge(event.shiftKey ? -Math.sign(event.deltaY || event.deltaX) * step : 0, event.shiftKey ? 0 : -Math.sign(event.deltaY) * step); }, {passive: false});
  show();
  return {node, nudge, put, move, get busy() { return drag.busy; }, get value() { return {pan: pan ?? 0, tilt: tilt ?? 90 * degree}; },
    set(next, view = {}) {
      if (drag.busy) return;
      const same = (next?.pan ?? null) === pan && (next?.tilt ?? null) === tilt && (view.home ?? home) === home && Boolean(view.flip) === flip;
      if (view.limits) limit = view.limits;
      if (same) return;
      pan = next?.pan ?? null; tilt = next?.tilt ?? null; home = view.home ?? home; flip = Boolean(view.flip);
      show();
    }};
}
