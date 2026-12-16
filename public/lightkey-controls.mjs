import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {pickScreenColor} from "./eyedropper.mjs";

/* Lightkey-style property controls for the Design view: a colour wheel (hue around,
   saturation outwards) and a position pad (pan left/right, tilt up/down). */

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export function hsvToRgb(hue, saturation, value = 1) {
  const h = ((hue % 1) + 1) % 1 * 6;
  const c = value * saturation;
  const x = c * (1 - Math.abs(h % 2 - 1));
  const m = value - c;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.min(5, Math.floor(h))];
  return [r + m, g + m, b + m];
}

export function rgbToHsv([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue = ((hue / 6) % 1 + 1) % 1;
  }
  return {hue, saturation: max > 0 ? delta / max : 0, value: max};
}

let wheelImage = null;
function drawWheel(canvas) {
  const size = canvas.width;
  const context = canvas.getContext("2d");
  if (!context) return;
  if (!wheelImage || wheelImage.width !== size) {
    wheelImage = context.createImageData(size, size);
    const radius = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x + .5 - radius, dy = y + .5 - radius;
        const distance = Math.hypot(dx, dy) / radius;
        const offset = (y * size + x) * 4;
        if (distance > 1) { wheelImage.data[offset + 3] = 0; continue; }
        const [r, g, b] = hsvToRgb(Math.atan2(dy, dx) / (Math.PI * 2), distance);
        wheelImage.data.set([r * 255, g * 255, b * 255, distance > .985 ? 255 * (1 - distance) / .015 : 255], offset);
      }
    }
  }
  context.putImageData(wheelImage, 0, 0);
}

/** Colour wheel; onPick receives [r, g, b] (0..1) while dragging. */
export function colorWheel(color, onPick) {
  const wrap = document.createElement("div");
  wrap.className = "lk-wheel";
  wrap.setAttribute("role", "slider");
  wrap.setAttribute("aria-label", localize("Farbrad: Farbton im Kreis, Sättigung nach außen"));
  wrap.tabIndex = 0;
  const canvas = Object.assign(document.createElement("canvas"), {width: 240, height: 240});
  const dot = document.createElement("span");
  dot.className = "lk-wheel-dot";
  wrap.append(canvas, dot);
  drawWheel(canvas);
  let {hue, saturation} = rgbToHsv(color ?? [1, 1, 1]);
  const place = () => {
    const angle = hue * Math.PI * 2;
    dot.style.left = `${50 + Math.cos(angle) * saturation * 50}%`;
    dot.style.top = `${50 + Math.sin(angle) * saturation * 50}%`;
    dot.style.background = `rgb(${hsvToRgb(hue, saturation).map(value => Math.round(value * 255)).join(",")})`;
    wrap.setAttribute("aria-valuetext", `${Math.round(hue * 360)}°, ${Math.round(saturation * 100)} %`);
  };
  const pick = event => {
    const box = wrap.getBoundingClientRect();
    const dx = (event.clientX - box.left) / box.width * 2 - 1;
    const dy = (event.clientY - box.top) / box.height * 2 - 1;
    hue = ((Math.atan2(dy, dx) / (Math.PI * 2)) % 1 + 1) % 1;
    saturation = clamp(Math.hypot(dx, dy));
    place();
    onPick(hsvToRgb(hue, saturation));
  };
  wrap.addEventListener("pointerdown", event => { wrap.setPointerCapture(event.pointerId); pick(event); });
  wrap.addEventListener("pointermove", event => { if (wrap.hasPointerCapture(event.pointerId)) pick(event); });
  wrap.addEventListener("keydown", event => {
    const step = event.shiftKey ? .1 : .02;
    if (event.key === "ArrowLeft") hue = (hue - step + 1) % 1;
    else if (event.key === "ArrowRight") hue = (hue + step) % 1;
    else if (event.key === "ArrowUp") saturation = clamp(saturation + step);
    else if (event.key === "ArrowDown") saturation = clamp(saturation - step);
    else return;
    event.preventDefault();
    place();
    onPick(hsvToRgb(hue, saturation));
  });
  place();
  // Pipette: take a colour from anywhere on the screen.
  if (typeof globalThis.EyeDropper === "function") {
    const dropper = document.createElement("button");
    dropper.type = "button";
    dropper.className = "lk-wheel-eyedropper pgb-eyedropper";
    dropper.title = localize("Farbe vom Bildschirm auswählen");
    dropper.setAttribute("aria-label", dropper.title);
    attachIcon(dropper, "pipette");
    dropper.addEventListener("pointerdown", event => event.stopPropagation());
    dropper.addEventListener("click", async event => {
      event.stopPropagation();
      const hex = await pickScreenColor();
      if (!hex) return;
      const rgb = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
      ({hue, saturation} = rgbToHsv(rgb));
      place();
      onPick(hsvToRgb(hue, saturation));
    });
    wrap.append(dropper);
  }
  return {node: wrap, set(next) { ({hue, saturation} = rgbToHsv(next)); place(); }};
}

/**
 * Position pad: x = pan, y = tilt (up = higher tilt). Values in radians within the ranges.
 * onMove receives {pan, tilt}.
 */
export function positionPad({pan, tilt, panRange = [-Math.PI * 1.5, Math.PI * 1.5], tiltRange = [-Math.PI, Math.PI], onMove}) {
  const wrap = document.createElement("div");
  wrap.className = "lk-pad-wrap";
  const pad = document.createElement("div");
  pad.className = "lk-pad";
  pad.setAttribute("role", "slider");
  pad.setAttribute("aria-label", localize("Position: links/rechts ist Pan, oben/unten ist Tilt"));
  pad.tabIndex = 0;
  const dot = document.createElement("span");
  dot.className = "lk-pad-dot";
  pad.append(dot);
  const readout = document.createElement("div");
  readout.className = "lk-pad-readout";
  const panText = document.createElement("span");
  const tiltText = document.createElement("span");
  readout.append(panText, tiltText);
  wrap.append(pad, readout);
  let current = {pan: pan ?? 0, tilt: tilt ?? Math.PI / 2};
  const toUnit = (value, [min, max]) => clamp((value - min) / (max - min));
  const fromUnit = (unit, [min, max]) => min + clamp(unit) * (max - min);
  const degrees = value => `${Math.round(value * 180 / Math.PI)}°`;
  const place = () => {
    dot.style.left = `${toUnit(current.pan, panRange) * 100}%`;
    dot.style.top = `${(1 - toUnit(current.tilt, tiltRange)) * 100}%`;
    panText.textContent = `Pan ${degrees(current.pan)}`;
    tiltText.textContent = `Tilt ${degrees(current.tilt)}`;
    pad.setAttribute("aria-valuetext", `Pan ${degrees(current.pan)}, Tilt ${degrees(current.tilt)}`);
  };
  const move = event => {
    const box = pad.getBoundingClientRect();
    current = {pan: fromUnit((event.clientX - box.left) / box.width, panRange), tilt: fromUnit(1 - (event.clientY - box.top) / box.height, tiltRange)};
    place();
    onMove(current);
  };
  pad.addEventListener("pointerdown", event => { pad.setPointerCapture(event.pointerId); move(event); });
  pad.addEventListener("pointermove", event => { if (pad.hasPointerCapture(event.pointerId)) move(event); });
  pad.addEventListener("keydown", event => {
    const step = (event.shiftKey ? 10 : 1) * Math.PI / 180;
    const next = {...current};
    if (event.key === "ArrowLeft") next.pan -= step;
    else if (event.key === "ArrowRight") next.pan += step;
    else if (event.key === "ArrowUp") next.tilt += step;
    else if (event.key === "ArrowDown") next.tilt -= step;
    else return;
    event.preventDefault();
    current = {pan: clamp(next.pan, ...panRange), tilt: clamp(next.tilt, ...tiltRange)};
    place();
    onMove(current);
  });
  place();
  return wrap;
}
