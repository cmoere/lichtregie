import {button, decimal, el, hex, iconButton, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {fitLabels, makeMovable} from "./lightkey-desk.mjs";
import {controlRange} from "./lightkey-engine.mjs";
import {frameControls, frameShows} from "./desk-inspector.mjs";
import {barScale, typedValue} from "./desk-dials.mjs";
import {darkMoveReason} from "./dark-move.mjs";

/* Page of the Live view: buttons that touch each other form one block, active buttons light up in their
   colour, faders are bars, frames carry their controls as small symbols in the title. */

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const symbols = {speed: "gauge", fadeTime: "ramp", intensity: "sun", hue: "hue", warmth: "warm", pan: "pan", tilt: "tilt"};
const wording = {speed: value => `${Math.round(value * 100)} %`, fadeTime: value => `${Math.round(value * 100)} %`, intensity: value => `${Math.round(value * 100)} %`,
  hue: value => `${Math.round(value * 360)}°`, warmth: value => `${Math.round(value * 100)}`, pan: value => `${Math.round(value * 180 / Math.PI)}°`, tilt: value => `${Math.round(value * 180 / Math.PI)}°`};

/** Which corners of a button are free, so that a block of touching buttons is only rounded outside. Pure, for tests. */
export function roundCorners(rects, radius = 7) {
  const near = 1.5, touch = (a, b, side) => side === "x" ? Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 2 : Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 2;
  return rects.map(a => {
    const side = {left: false, right: false, top: false, bottom: false};
    const corner = (x, y) => rects.some(b => b !== a && x >= b.x - near && x <= b.x + b.width + near && y >= b.y - near && y <= b.y + b.height + near);
    for (const b of rects) {
      if (a === b) continue;
      if (Math.abs(b.x + b.width - a.x) < near && touch(a, b, "x")) side.left = true;
      if (Math.abs(a.x + a.width - b.x) < near && touch(a, b, "x")) side.right = true;
      if (Math.abs(b.y + b.height - a.y) < near && touch(a, b, "y")) side.top = true;
      if (Math.abs(a.y + a.height - b.y) < near && touch(a, b, "y")) side.bottom = true;
    }
    const points = [[a.x, a.y], [a.x + a.width, a.y], [a.x + a.width, a.y + a.height], [a.x, a.y + a.height]];
    return {corners: points.map(point => corner(...point) ? 1.5 : radius), side};
  });
}

/**
 * Closes wide empty strips between the elements of a page: what stands left, right, above or below stays there,
 * things that touch keep touching. Returns Map(item → new rectangle). Pure, for tests.
 */
export function closeGaps(items, most = 18) {
  const placed = items.filter(item => item.rect), result = new Map(placed.map(item => [item, {...item.rect}]));
  for (const [at, size] of [["x", "width"], ["y", "height"]]) {
    const spans = placed.map(item => [item.rect[at], item.rect[at] + item.rect[size]]).sort((a, b) => a[0] - b[0]), cuts = [];
    let end = 0;
    for (const [from, to] of spans) { if (from - end > most) cuts.push([from, from - end - (end ? most : 8)]); end = Math.max(end, to); }
    for (const item of placed) result.get(item)[at] = Math.round((item.rect[at] - cuts.reduce((sum, [from, cut]) => sum + (item.rect[at] >= from ? cut : 0), 0)) * 100) / 100;
  }
  return result;
}

/** Text colour on a lit button. */
export const inkOn = color => { const [r, g, b] = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255).map(value => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b > .2 ? "#000" : "#fff"; };

export function createLivePage({engine, getProgram, color, isBlocked, isLocked, status, render, compact = () => false, zoomOf, onZoom, saved = () => {}, openCue = () => {}}) {
  /** Small symbol that is dragged up and down; a click opens a slider, a double click resets. */
  function modifier(item, [key, label, min, max, step, neutral], blocked) {
    [min,max]=controlRange(item,[key,label,min,max]);
    const node = iconButton(label, symbols[key], () => {}, "dk-mod"), bubble = el("output");
    node.append(bubble);
    const value = () => engine.frameModifierValues(item.id)[key] ?? neutral;
    const show = () => { const now = value(); node.dataset.set = String(Math.abs(now - neutral) > step / 2); node.title = `${localize(label)}: ${wording[key](now)} – ${localize("ziehen oder Mausrad, Doppelklick setzt zurück")}`; bubble.textContent = wording[key](now); };
    const set = next => { engine.setFrameModifier(item.id, key, Math.abs(next - neutral) < step * .75 ? neutral : clamp(next, min, max)); show(); };
    let from = null;
    node.disabled = blocked;
    node.addEventListener("pointerdown", event => { if (event.button || blocked) return; event.stopPropagation(); node.setPointerCapture(event.pointerId); from = {y: event.clientY, x: event.clientX, value: value()}; node.dataset.busy = "true"; });
    node.addEventListener("pointermove", event => { if (from) set(from.value + (from.y - event.clientY + (event.clientX - from.x) * .5) / 140 * (max - min) / (neutral === 1 && max > 1 ? 1.5 : 1)); });
    for (const type of ["pointerup", "pointercancel"]) node.addEventListener(type, () => { from = null; delete node.dataset.busy; });
    node.addEventListener("dblclick", () => set(neutral));
    node.addEventListener("wheel", event => { if (blocked) return; event.preventDefault(); event.stopPropagation(); set(value() - Math.sign(event.deltaY) * (max - min) / 40); }, {passive: false});
    node.addEventListener("keydown", event => { const by = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[event.key]; if (!by) return; event.preventDefault(); event.stopPropagation(); set(value() + by * step * 5); });
    show();
    return node;
  }

  function cueButton(item, {editing, choose}) {
    const program = getProgram(), cue = program.cues[item.cue], blocked = isBlocked();
    const node = button("", event => {
      // Ctrl or Cmd: the settings of the button instead of its light.
      if (!editing && (event.ctrlKey || event.metaKey)) return openCue(item.id);
      // While editing, the page handles clicks itself (see makeMovable); this is for the keyboard.
      if (editing) return choose(item.id);
      if (isBlocked()) return;
      if (item.behavior === "flash" || engine.toggleCue(item.cue, {source: item.id})) return;
      if (cue?.requiresUnlock && isLocked()) status("Dieser Cue ist nur entsperrt auslösbar.", "warning");
      else if (engine.darkMoveProblem) status(darkMoveReason(engine.darkMoveProblem.reason), "warning");
    }, "lk-cue");
    if (item.behavior === "flash") {
      node.addEventListener("pointerdown", event => { if (!editing && !isBlocked() && !event.ctrlKey && !event.metaKey) { node.setPointerCapture(event.pointerId); engine.setCue(item.cue, true, {source: item.id}); } });
      for (const type of ["pointerup", "pointercancel"]) node.addEventListener(type, () => { if (!editing && !isBlocked() && engine.cueActive(item.cue)) engine.setCue(item.cue, false, {source: item.id}); });
    }
    node.dataset.cue = item.cue;
    node.dataset.button = item.id;
    if (blocked || (cue?.requiresUnlock && isLocked())) node.setAttribute("aria-disabled", "true");
    if (cue?.requiresUnlock) node.dataset.protected = "true";
    if (item.behavior === "flash") node.dataset.flash = "true";
    const tone = item.color ?? color(item.cue);
    if (tone) { node.style.setProperty("--cue-color", tone); node.style.setProperty("--cue-ink", inkOn(tone)); node.dataset.tone = "true"; }
    node.append(el("i", "", "lk-cue-level"), cue ? named("span", cue.name, "lk-cue-name") : el("span", "Cue fehlt", "lk-cue-name"));
    if (Object.keys(cue?.darkMove ?? {}).length) {
      node.dataset.darkMove = "true";
      node.append(el("small", "Dunkelfahrt", "lk-dark-move-badge"));
    }
    node.title = cue?.name ?? "";
    return node;
  }

  /** Live controls of one button: small symbols at its right edge. */
  function buttonMods(item, editing) {
    const node = el("div", "", "dk-button-mods"), blocked = isBlocked() || editing;
    for (const entry of frameControls) if (item.controls.includes(entry[0])) node.append(modifier(item, entry, blocked));
    return node;
  }

  function fader(item) {
    const program = getProgram(), cue = program.cues[item.cue], node = el("div", "", "lk-fader"), name = cue ? named("span", cue.name) : el("span", "Fader"), fill = el("i"), text = el("output");
    const upright = item.vertical === true, tone = item.color ?? color(item.cue);
    if (tone) node.style.setProperty("--cue-color", tone);
    node.dataset.horizontal = String(!upright);
    node.dataset.slim = String(upright && item.rect.width < 64);
    node.dataset.fader = item.id;
    node.append(fill, barScale(!upright), name, text);
    node.tabIndex = 0;
    node.setAttribute("role", "slider");
    node.setAttribute("aria-label", cue?.name ?? localize("Fader"));
    node.setAttribute("aria-valuemin", "0");
    node.setAttribute("aria-valuemax", String(Math.round((item.faderMax ?? 1)*100)));
    let typed = null;
    const show = () => { const value = engine.fader(item.id); node.style.setProperty("--share", String(value)); const words = typed !== null ? `${typed}_` : `${Math.round(value * 100)} %`; if (text.textContent !== words) { text.textContent = words; node.setAttribute("aria-valuenow", String(Math.round(value * 100))); node.setAttribute("aria-valuetext", words); } };
    const set = value => { if (isBlocked()) return; engine.setFader(item.id, clamp(value)); show(); };
    typedValue(node, {put: set, now: () => engine.fader(item.id), allowed: () => !isBlocked() && !node.closest("[data-editing=true]"), show(next) { typed = next; show(); }});
    let drag = null;
    node.addEventListener("pointerdown", event => {
      if (event.button || isBlocked() || node.closest("[data-editing=true]")) return;
      event.preventDefault();
      node.focus({preventScroll: true});
      node.setPointerCapture(event.pointerId);
      const box = node.getBoundingClientRect(), at = upright ? 1 - (event.clientY - box.top) / box.height : (event.clientX - box.left) / box.width;
      drag = {box, off: 0};
      set(at);
    });
    node.addEventListener("pointermove", event => {
      if (!drag) return;
      if (event.shiftKey) { drag.fine ??= {x: event.clientX, y: event.clientY, value: engine.fader(item.id)}; return set(drag.fine.value + (upright ? (drag.fine.y - event.clientY) / drag.box.height : (event.clientX - drag.fine.x) / drag.box.width) / 5); }
      if (drag.fine) { const at = engine.fader(item.id); drag.box = {top: event.clientY - (1 - at) * drag.box.height, left: event.clientX - at * drag.box.width, width: drag.box.width, height: drag.box.height}; drag.fine = null; }
      set(upright ? 1 - (event.clientY - drag.box.top) / drag.box.height : (event.clientX - drag.box.left) / drag.box.width);
    });
    for (const type of ["pointerup", "pointercancel"]) node.addEventListener(type, () => { drag = null; });
    node.addEventListener("wheel", event => { if (node.closest("[data-editing=true]")) return; event.preventDefault(); set(engine.fader(item.id) - Math.sign(event.deltaY) * .03); }, {passive: false});
    node.addEventListener("keydown", event => { const by = {ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05}[event.key], next = by ? engine.fader(item.id) + by : event.key === "Home" ? 0 : event.key === "End" ? 1 : null; if (next === null) return; event.preventDefault(); event.stopPropagation(); set(next); });
    node.show = show;
    show();
    return node;
  }

  function frame(item) {
    const node = el("section", "", "lk-frame"), head = el("header"), blocked = isBlocked();
    head.append(item.name ? named("b", item.name) : el("b", ""));
    if (item.back) head.append(iconButton("Einen Schritt zurück", "arrowLeft", () => engine.frameStep(item.id, -1), "dk-mod lk-step"));
    if (item.forward) head.append(iconButton("Einen Schritt weiter", "arrowRight", () => engine.frameStep(item.id, 1), "dk-mod lk-step"));
    for (const entry of frameControls) if (frameShows(item).includes(entry[0])) head.append(modifier(item, entry, blocked));
    if (blocked) for (const step of head.querySelectorAll("button")) step.disabled = true;
    node.append(head);
    return node;
  }

  /** Fade and hold time of a cue; a click makes them fields. */
  function times(cue, open) {
    const box = el("time"), text = () => `${decimal(cue.fadeIn)} s${cue.hold > 0 ? ` · ${decimal(cue.hold)} s` : ""}`;
    box.textContent = text();
    box.title = localize(open ? "Einblendzeit · Haltezeit – klicken zum Ändern" : "Einblendzeit · Haltezeit");
    if (!open) return box;
    box.dataset.open = "true";
    box.addEventListener("click", event => {
      event.stopPropagation();
      if (box.querySelector("input")) return;
      const make = (value, label) => { const input = Object.assign(document.createElement("input"), {type: "number", min: 0, step: .1, value, placeholder: "–"}); input.setAttribute("aria-label", localize(label)); input.title = localize(label); return input; };
      const fade = make(cue.fadeIn, "Einblendzeit (s)"), hold = make(cue.hold > 0 ? cue.hold : "", "Haltezeit (s, leer = bis GO)");
      let done = false;
      const finish = keep => {
        if (done) return;
        done = true;
        const before = text();
        if (keep) { if (Number.isFinite(fade.valueAsNumber)) cue.fadeIn = Math.max(0, fade.valueAsNumber); cue.hold = hold.valueAsNumber > 0 ? hold.valueAsNumber : -1; }
        box.textContent = text();
        if (text() !== before) saved();
      };
      for (const input of [fade, hold]) input.addEventListener("keydown", key => { key.stopPropagation(); if (key.key === "Enter") finish(true); else if (key.key === "Escape") finish(false); });
      box.addEventListener("focusout", next => { if (!done && !box.contains(next.relatedTarget)) finish(true); });
      box.replaceChildren(fade, hold);
      fade.select();
    });
    return box;
  }
  /** Fades to the next cue by hand. At the right end the next cue has taken over and the slider starts again. */
  function crossfader(item) {
    const box = el("label", "", "dk-xfade"), input = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 100, step: 1, value: 0});
    let over = false;
    input.setAttribute("aria-label", localize("Von Hand zum nächsten Cue überblenden"));
    box.title = localize("Von Hand zum nächsten Cue überblenden");
    const back = () => { if (over) { over = false; input.value = "0"; } };
    input.addEventListener("input", () => { if (isBlocked()) return void (input.value = "0"); if (over) return void (input.value = "100"); over = engine.cuelistFade(item.id, input.valueAsNumber / 100); });
    input.addEventListener("change", back);
    input.addEventListener("keydown", event => event.stopPropagation());
    box.append(el("small", "Überblenden"), input);
    return box;
  }

  function listControls(item,blocked) {
    return frameControls.filter(([key])=>item.controls?.includes(key)).map(entry=>modifier(item,entry,blocked));
  }

  function cuelist(item, editing) {
    const program = getProgram(), blocked = isBlocked(), node = el("section", "", "lk-cuelist"), head = el("header"), list = el("ol");
    head.append(named("b", item.name));
    head.append(...listControls(item,blocked || editing));
    const pause = button("Pause", () => engine.cuelistPause(item.id, !engine.cuelistState(item.id).paused), "dk-mod");
    if (!blocked) head.append(pause, button("GO", () => engine.cuelistGo(item.id), "lk-go"), iconButton("Zurück", "arrowLeft", () => engine.cuelistBack(item.id), "dk-mod"), iconButton("Stopp", "stop", () => engine.cuelistStop(item.id), "dk-mod"));
    const open = !blocked && !isLocked();
    item.cues.forEach((id, index) => {
      const cue = program.cues[id], row = el("li"), number = el("small"), skipped = item.skip?.includes(id) === true;
      number.textContent = String(index + 1);
      const use = Object.assign(document.createElement("input"), {type: "checkbox", checked: !skipped, disabled: !open});
      use.title = localize("Ohne Haken überspringt GO diesen Cue");
      use.setAttribute("aria-label", `${cue?.name ?? ""}: ${localize("Ohne Haken überspringt GO diesen Cue")}`);
      for (const type of ["click", "keydown"]) use.addEventListener(type, event => event.stopPropagation());
      use.addEventListener("change", () => { const real = program.pages.flatMap(page => page.items).find(entry => entry.id === item.id) ?? item, left = (real.skip ?? []).filter(entry => entry !== id && real.cues.includes(entry)); if (!use.checked) left.push(id); if (left.length) real.skip = left; else delete real.skip; row.dataset.skip = String(!use.checked); saved(); });
      row.dataset.skip = String(skipped);
      row.append(use, number, cue ? named("span", cue.name) : el("span", "Cue fehlt"));
      if (cue) row.append(times(cue, open));
      if (!blocked && !editing && cue) {
        row.tabIndex = 0;
        row.setAttribute("role", "button");
        row.addEventListener("click", event => event.ctrlKey || event.metaKey ? openCue(item.id) : engine.cuelistTo(item.id, index));
        row.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); engine.cuelistTo(item.id, index); } });
      }
      list.append(row);
    });
    if (!blocked && !editing && item.cues.length > 1) node.append(crossfader(item));
    node.prepend(head, list);
    let shown = -2;
    node.show = () => {
      const at = item.scenes ? item.cues.findIndex(id => engine.cueActive(id)) : engine.cuelistState(item.id).index;
      const state = engine.cuelistState(item.id);
      pause.disabled = !state.running;
      const caption = state.paused ? localize("Fortsetzen") : localize("Pause");
      if (pause.textContent !== caption) pause.textContent = caption;
      if (at === shown) return;
      shown = at;
      const next = engine.cuelistUpcoming(item.id);
      [...list.children].forEach((row, index) => { if (index === at) { row.dataset.current = "true"; list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2); } else delete row.dataset.current; row.dataset.next = String(index === next); });
    };
    node.show();
    return node;
  }

  /** The whole page. edit: null while playing, otherwise {chosen, choose, area, done, dropped, menu}. */
  function page(data, {edit = null, onMenu, fresh}) {
    const editing = Boolean(edit), sheet = el("div", "", "lk-canvas"), withMods = [];
    // While playing, wide empty strips are closed so the buttons are larger; the page itself stays as it was built.
    const shown = !editing && compact() ? closeGaps(data.items) : null, items = data.items.filter(item => item.rect).map(item => shown ? {...item, rect: shown.get(item) ?? item.rect} : item);
    const width = Math.max(editing || !items.length ? 320 : 40, ...items.map(item => item.rect.x + item.rect.width + 10)), height = Math.max(160, ...items.map(item => item.rect.y + item.rect.height + 10));
    // Free space at the left and top is not shown while playing, so the buttons become as large as possible.
    const left = editing || !items.length ? 0 : Math.max(0, Math.min(...items.map(item => item.rect.x)) - 8), top = editing || !items.length ? 0 : Math.max(0, Math.min(...items.map(item => item.rect.y)) - 8);
    const wide = width - left + (editing ? 60 : 0), high = height - top + (editing ? 60 : 0);
    Object.assign(sheet.style, {width: `${wide}px`, height: `${high}px`});
    const buttons = items.filter(item => item.kind === "button" || item.kind === "fader"), corners = roundCorners(buttons.map(item => item.rect)), placed = [];
    for (const item of [...items, ...data.items.filter(entry => !entry.rect)].sort((a, b) => (a.kind === "frame" ? -1 : 0) - (b.kind === "frame" ? -1 : 0))) {
      const node = item.kind === "frame" ? frame(item) : item.kind === "button" ? cueButton(item, {editing, choose: id => edit.choose(id, false)}) : item.kind === "fader" ? fader(item)
        : item.kind === "text" ? named("div", item.text ?? "", "lk-text") : item.kind === "cuelist" ? cuelist(item, editing) : el("div", `${item.class ?? "Element"} (aus Lightkey, gespeichert)`, "lk-unknown");
      const rect = item.rect ?? {x: 0, y: 0, width: 160, height: 40};
      Object.assign(node.style, {left: `${rect.x - left}px`, top: `${rect.y - top}px`, width: `${rect.width}px`, height: `${rect.height}px`});
      placed.push([node, rect, item.kind === "fader" && item.vertical === true]);
      if (item.kind === "text" && ["left", "right"].includes(item.align)) node.dataset.align = item.align;
      if (item.kind === "text") node.style.fontSize = `min(calc(var(--page-text,13px)*.9),${Math.max(9, rect.height * .95)}px)`;
      const at = buttons.indexOf(item);
      if (at >= 0) node.style.borderRadius = corners[at].corners.map(value => `${value}px`).join(" ");
      if (item.id) node.dataset.item = item.id;
      if (item.kind === "button" && item.rect && item.controls?.length) {
        const mods = buttonMods(item, editing);
        Object.assign(mods.style, {left: `${rect.x - left}px`, top: `${rect.y - top}px`, width: `${rect.width}px`, height: `${rect.height}px`});
        withMods.push([node, mods, rect]);
        placed.push([mods, rect, false]);
        queueMicrotask(() => node.after(mods));
      }
      if (editing && item.id) { node.append(el("i", "", "lk-resize")); if (edit.chosen.has(item.id)) node.dataset.selected = "true"; }
      sheet.append(node);
    }
    if (!data.items.length) sheet.append(el("p", editing ? "Leere Seite: Rechtsklick oder „+“ legt Tasten an, Presets kannst du aus der Palette hierher ziehen." : "Diese Seite ist noch leer. Klicke auf „Bearbeiten“, um Tasten anzulegen.", "dk-page-empty"));
    const fit = el("div", "", "lk-canvas-fit");
    fit.append(sheet);
    let zoom = 1, stretch = 1, rise = 1, fitted = 0, spread = "1 1";
    const first = items.length ? Math.min(...items.map(item => item.rect.x)) : 0, inner = Math.max(1, width - 10 - first), upper = items.length ? Math.min(...items.map(item => item.rect.y)) : 0, tallness = Math.max(1, height - 10 - upper);
    const resize = () => {
      const roomX = fit.clientWidth - 12, roomY = fit.clientHeight - 10;
      if (roomX < 20 || roomY < 20) return;
      // The page fills the window; more zoom scrolls it.
      zoom = Math.max(.3, Math.min(1.5, roomX / wide, Math.max(roomY / high, Math.min(.75, roomX / wide * .62)))) * zoomOf(data.id);
      sheet.style.zoom = String(zoom);
      // The page takes the whole width of the window, and more of its height: places and sizes are stretched, never the writing. While editing it shows its real measures.
      stretch = editing || !items.length ? 1 : Math.min(12, Math.max(1, (roomX / zoom - wide + inner) / inner));
      rise = editing || !items.length ? 1 : Math.min(2, Math.max(1, (roomY / zoom - high + tallness) / tallness));
      const now = `${stretch.toFixed(3)} ${rise.toFixed(3)}`;
      if (now !== spread) {
        spread = now;
        fitted = 0;
        Object.assign(sheet.style, {width: `${wide + inner * (stretch - 1)}px`, height: `${high + tallness * (rise - 1)}px`});
        for (const [node, rect, upright] of placed) { Object.assign(node.style, {left: `${first - left + (rect.x - first) * stretch}px`, width: `${rect.width * stretch}px`, top: `${upper - top + (rect.y - upper) * rise}px`, height: `${rect.height * rise}px`}); if (upright) node.dataset.slim = String(rect.width * stretch < 64); }
      }
      // While editing, the page with its raster covers the whole space.
      const step = editing ? edit.rasterShown(zoom) : 0;
      if (step) { sheet.dataset.raster = "true"; sheet.style.backgroundSize = `${step}px ${step}px`; sheet.style.backgroundPosition = `${-step / 2}px ${-step / 2}px`; }
      if (editing) Object.assign(sheet.style, {width: `${Math.max(wide, Math.floor(roomX / zoom))}px`, height: `${Math.max(high, Math.floor(roomY / zoom))}px`});
      // Small buttons keep their name: the symbols show up when the pointer is over them or when they are set.
      for (const [node, mods, rect] of withMods) { const count = mods.children.length, tall = count > 1 && rect.height * rise * zoom >= 34, need = 58 + (tall ? Math.ceil(count / 2) : count) * 17; node.dataset.mods = mods.dataset.mods = rect.width * stretch * zoom < need ? "hover" : tall ? "column" : String(Math.min(4, count)); }
      // The same size on screen, no matter how much the page had to shrink.
      const size = clamp(10.5 / zoom, 10.5, 21);
      if (Math.abs(size - fitted) > .8) { fitted = size; sheet.style.setProperty("--page-text", `${size}px`); fitLabels(sheet.querySelectorAll(".lk-cue"), size); }
    };
    new ResizeObserver(resize).observe(fit);
    fit.addEventListener("wheel", event => { if (!event.ctrlKey && !event.altKey) return; event.preventDefault(); onZoom(data.id, zoomOf(data.id) * Math.exp(-(event.deltaY || event.deltaX) * (Math.abs(event.deltaY) < 40 ? .012 : .003))); resize(); }, {passive: false});
    const near = value => Math.max(0, Math.round(value / (edit?.raster(zoom) || 5)) * (edit?.raster(zoom) || 5));
    const spot = event => { const box = sheet.getBoundingClientRect(); return [near(((event.clientX - box.left) / zoom + left - first) / stretch + first), near(((event.clientY - box.top) / zoom + top - upper) / rise + upper), zoom]; };
    if (editing) {
      sheet.dataset.editing = "true";
      makeMovable(sheet, () => data.items, {zoom: () => zoom, raster: () => edit.raster(zoom), chosen: () => edit.chosen, onSelect: edit.choose, onArea: edit.area, onDone: edit.done, onRename: edit.rename});
      fit.addEventListener("dragover", event => { if (!event.dataTransfer.types.some(type=>type==="application/x-pgb-preset" || type==="application/x-pgb-lines")) return; event.preventDefault(); event.dataTransfer.dropEffect = "copy"; const over = event.target.closest(".lk-cue,.lk-fader"); for (const item of sheet.querySelectorAll("[data-over]")) if (item !== over) delete item.dataset.over; if (over) over.dataset.over = "true"; });
      fit.addEventListener("dragleave", () => { for (const item of sheet.querySelectorAll("[data-over]")) delete item.dataset.over; });
      fit.addEventListener("drop", event => {
        let dropped = null;
        try {
          const lines=event.dataTransfer.getData("application/x-pgb-lines");
          dropped=lines ? {...JSON.parse(lines),kind:"lines"} : JSON.parse(event.dataTransfer.getData("application/x-pgb-preset"));
        } catch { return; }
        for(const node of sheet.querySelectorAll("[data-over]")) delete node.dataset.over;
        event.preventDefault();
        edit.dropped(dropped, event.target.closest(".lk-cue,.lk-fader")?.dataset.item ?? null, spot(event));
      });
    }
    fit.addEventListener("contextmenu", event => onMenu(event, data.items.find(item => item.id && item.id === event.target.closest("[data-item]")?.dataset.item) ?? null, spot(event)));
    fit.resize = resize;
    return fit;
  }

  /** Text field right on an element: Enter or leaving keeps the name, Esc drops it. */
  function rename(root, id, value, done) {
    const node = root.querySelector(`[data-item="${CSS.escape(id)}"]`);
    if (!node) return false;
    const input = Object.assign(document.createElement("input"), {type: "text", value, maxLength: 120, className: "lk-rename"});
    input.setAttribute("aria-label", localize("Name"));
    let open = true;
    const finish = keep => { if (!open) return; open = false; const text = input.value.trim(); input.remove(); delete node.dataset.renaming; if (keep && text && text !== value) done(text); };
    input.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter") { event.preventDefault(); finish(true); } else if (event.key === "Escape") { event.preventDefault(); finish(false); } });
    for (const type of ["pointerdown", "pointerup", "click", "dblclick"]) input.addEventListener(type, event => event.stopPropagation());
    input.addEventListener("blur", () => finish(true));
    node.dataset.renaming = "true";
    node.append(input);
    input.focus({preventScroll: true});
    input.select();
    return true;
  }

  /** Lights of the buttons, positions of faders and lists; runs for every picture. */
  function tick(root) {
    for (const node of root.querySelectorAll(".lk-cue")) {
      // A button answers at once, even when its light fades in slowly.
      const real = engine.cueLevel(node.dataset.cue), level = engine.cueActive(node.dataset.cue) ? .55 + real * .45 : real, text = level.toFixed(3);
      if (node.levelShown === text) continue;
      node.levelShown = text;
      node.dataset.active = String(level > .001);
      node.setAttribute("aria-pressed", String(level > .001));
      node.style.setProperty("--level", text);
      node.dataset.full = String(level > .5);
    }
    for (const node of root.querySelectorAll(".lk-fader,.lk-cuelist,.dk-list")) node.show?.();
  }
  return {page, tick, rename, listControls};
}
export {hex, attachIcon};
