import {button, el} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {applyPgbEffect, effectChoices, effectFeature, newEffect} from "./lightkey-effects.mjs";

/* Chooser for effects: every template runs as a small picture, calculated by the same code as on stage. */

export const effectKinds = [["Intensity", "Dimmer"], ["Color", "Farbe"], ["PanTilt", "Bewegung"], ["Zoom", "Zoom"]];
const lamps = 8, names = Array.from({length: lamps}, (_, index) => String(index));

/** State of the eight lamps of a picture at a moment. Pure, for tests. */
export function sampleEffect(effect, time) {
  return names.map((_, unit) => {
    const segment = {intensity: 1, color: /^white-/.test(effect.type) ? [0, .15, .55] : [1, 1, 1], white: 0, pan: 0, tilt: Math.PI / 2, zoom: .5};
    applyPgbEffect(effect, segment, {time, bpm: 60, unit, units: lamps});
    return segment;
  });
}

let close = () => {};
/** anchor: button the chooser belongs to; able(feature): can the chosen fixtures do it; choose(type, {extra, name}); only: one group, to change the template of an effect. */
export function openEffectChooser(root, anchor, {able, choose, count, only = null, replace = false}) {
  close();
  const box = el("section", "", "dk-effects"), search = Object.assign(document.createElement("input"), {type: "search", placeholder: localize("Effekt suchen …")}), list = el("div", "", "dk-effects-list");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", localize("Effekt für die gewählten Geräte"));
  search.setAttribute("aria-label", localize("Effekt suchen …"));
  const head = el("header");
  head.append(el("b", replace ? "Vorlage wählen" : count ? "Effekt hinzufügen" : "Wähle zuerst Geräte in der Vorschau aus."), search);
  box.append(head, list);
  const tiles = [], feature_ = tile => tile.feature === "PanTilt";
  for (const [feature, title] of effectKinds.filter(([feature]) => !only || feature === only)) {
    const section = el("section"), grid = el("div", "", "dk-effects-grid"), ready = able(feature);
    section.append(el("h4", title), grid);
    if (count && !ready) section.append(el("p", "Die gewählten Geräte können das nicht.", "lk-hint"));
    for (const template of effectChoices.filter(item => effectFeature(item) === feature)) {
      const node = button("", () => { close(); choose(template.type, {extra: template.extra, name: template.name}); }, "dk-effect"), canvas = Object.assign(document.createElement("canvas"), {width: 176, height: 72});
      node.append(canvas, el("span", template.name));
      node.disabled = !ready;
      grid.append(node);
      tiles.push({node, canvas, context: canvas.getContext("2d"), section, feature, effect: newEffect(template.type, names, template.extra), words: `${template.name} ${localize(template.name)}`.toLocaleLowerCase()});
    }
    if (grid.children.length) list.append(section);
  }
  function draw(tile, time) {
    if (feature_(tile) && !tile.scale) {
      const way = Array.from({length: 60}, (_, step) => sampleEffect(tile.effect, step / 60 / Math.max(.05, tile.effect.speed))[0]);
      tile.scale = Math.min(74 / Math.max(.01, ...way.map(item => Math.abs(item.pan))), 28 / Math.max(.01, ...way.map(item => Math.abs(item.tilt - Math.PI / 2))));
    }
    const {context: c, feature, effect} = tile, state = sampleEffect(effect, time);
    c.clearRect(0, 0, 176, 72);
    if (feature === "PanTilt") {
      // The way of the light: a trail with the lamps on it, as large as the picture allows.
      const at = segment => [88 + segment.pan * tile.scale, 36 - (segment.tilt - Math.PI / 2) * tile.scale];
      c.strokeStyle = "#ffffff38"; c.lineWidth = 2; c.beginPath();
      const round = 1 / Math.max(.05, effect.speed);
      for (let step = 0; step <= 60; step++) { const [x, y] = at(sampleEffect(effect, time + step / 60 * round)[0]); c[step ? "lineTo" : "moveTo"](x, y); }
      c.stroke();
      for (const unit of [0, 2, 4, 6]) { const [x, y] = at(state[unit]); c.fillStyle = "#5cb0ff"; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill(); }
      return;
    }
    state.forEach((segment, index) => {
      const x = 14 + index * 21.2, white = segment.white ?? 0, color = (segment.color ?? [1, 1, 1]).map(value => Math.round(255 * Math.min(1, value + white * (1 - value)) * Math.min(1, segment.intensity ?? 1)));
      const wide = feature === "Zoom" ? 3 + (segment.zoom ?? 0) * 13 : 7, glow = c.createLinearGradient(0, 22, 0, 66);
      glow.addColorStop(0, `rgb(${color})`); glow.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = "#ffffff1f"; c.beginPath(); c.arc(x, 15, 7.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = glow; c.beginPath(); c.moveTo(x - 3, 20); c.lineTo(x + 3, 20); c.lineTo(x + wide, 66); c.lineTo(x - wide, 66); c.fill();
      c.fillStyle = `rgb(${color})`; c.beginPath(); c.arc(x, 15, 5.5, 0, Math.PI * 2); c.fill();
    });
  }
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  let frame = 0, last = 0;
  const run = now => {
    frame = requestAnimationFrame(run);
    if (now - last < 45) return;
    last = now;
    const view = list.getBoundingClientRect();
    for (const tile of tiles) { const at = tile.node.getBoundingClientRect(); if (at.height && at.bottom > view.top && at.top < view.bottom) draw(tile, now / 1000); }
  };
  search.addEventListener("input", () => {
    const text = search.value.trim().toLocaleLowerCase();
    for (const tile of tiles) tile.node.hidden = !tile.words.includes(text);
    for (const section of list.children) section.hidden = ![...section.querySelectorAll(".dk-effect")].some(node => !node.hidden);
  });
  const outside = event => { if (!box.contains(event.target) && !anchor.contains(event.target)) close(); };
  close = () => { cancelAnimationFrame(frame); box.remove(); document.removeEventListener("pointerdown", outside, true); close = () => {}; };
  box.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "Escape") { close(); anchor.focus(); }
    if (event.key === "Enter" && event.target === search) { const first = tiles.find(tile => !tile.node.hidden && !tile.node.disabled); if (first) { event.preventDefault(); first.node.click(); } }
  });
  root.append(box);
  const at = anchor.getBoundingClientRect(), {width} = box.getBoundingClientRect();
  Object.assign(box.style, {left: `${Math.max(8, Math.min(at.left - 40, innerWidth - width - 8))}px`, top: `${replace ? Math.max(8, Math.min(at.bottom + 6, innerHeight - box.getBoundingClientRect().height - 8)) : at.bottom + 6}px`});
  for (const tile of tiles) draw(tile, 1.3);
  if (!still) frame = requestAnimationFrame(run);
  document.addEventListener("pointerdown", outside, true);
  search.focus({preventScroll: true});
}
