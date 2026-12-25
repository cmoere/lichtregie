import {button, el, hex, iconButton, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {fitLabels, makeMovable} from "./lightkey-desk.mjs";
import {frameControls, frameShows} from "./desk-inspector.mjs";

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

export function createLivePage({engine, getProgram, color, isBlocked, isLocked, status, render, compact = () => false, zoomOf, onZoom}) {
  /** Small symbol that is dragged up and down; a click opens a slider, a double click resets. */
  function modifier(item, [key, label, min, max, step, neutral], blocked) {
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
    const node = button("", () => {
      // While editing, the page handles clicks itself (see makeMovable); this is for the keyboard.
      if (editing) return choose(item.id);
      if (isBlocked()) return;
      if (item.behavior !== "flash" && !engine.toggleCue(item.cue, {source: item.id}) && cue?.requiresUnlock && isLocked()) status("Dieser Cue ist nur entsperrt auslösbar.", "warning");
    }, "lk-cue");
    if (item.behavior === "flash") {
      node.addEventListener("pointerdown", event => { if (!editing && !isBlocked()) { node.setPointerCapture(event.pointerId); engine.setCue(item.cue, true, {source: item.id}); } });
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
    node.title = cue?.name ?? "";
    return node;
  }

  function fader(item) {
    const program = getProgram(), cue = program.cues[item.cue], node = el("div", "", "lk-fader"), name = cue ? named("span", cue.name) : el("span", "Fader"), fill = el("i"), text = el("output");
    const upright = item.vertical === true, tone = item.color ?? color(item.cue);
    if (tone) node.style.setProperty("--cue-color", tone);
    node.dataset.horizontal = String(!upright);
    node.dataset.slim = String(upright && item.rect.width < 64);
    node.dataset.fader = item.id;
    node.append(fill, name, text);
    node.tabIndex = 0;
    node.setAttribute("role", "slider");
    node.setAttribute("aria-label", cue?.name ?? localize("Fader"));
    node.setAttribute("aria-valuemin", "0");
    node.setAttribute("aria-valuemax", "100");
    const show = () => { const value = engine.fader(item.id); node.style.setProperty("--share", String(value)); const words = `${Math.round(value * 100)} %`; if (text.textContent !== words) { text.textContent = words; node.setAttribute("aria-valuenow", String(Math.round(value * 100))); node.setAttribute("aria-valuetext", words); } };
    const set = value => { if (isBlocked()) return; engine.setFader(item.id, clamp(value)); show(); };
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
    node.addEventListener("pointermove", event => { if (drag) set(upright ? 1 - (event.clientY - drag.box.top) / drag.box.height : (event.clientX - drag.box.left) / drag.box.width); });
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

  function cuelist(item, editing) {
    const program = getProgram(), blocked = isBlocked(), node = el("section", "", "lk-cuelist"), head = el("header"), list = el("ol");
    head.append(named("b", item.name));
    if (!blocked) head.append(button("GO", () => engine.cuelistGo(item.id), "lk-go"), iconButton("Zurück", "arrowLeft", () => engine.cuelistBack(item.id), "dk-mod"), iconButton("Stopp", "stop", () => engine.cuelistStop(item.id), "dk-mod"));
    item.cues.forEach((id, index) => {
      const cue = program.cues[id], row = el("li"), number = el("small");
      number.textContent = String(index + 1);
      row.append(number, cue ? named("span", cue.name) : el("span", "Cue fehlt"));
      if (cue) { const time = el("time"); time.textContent = `${cue.fadeIn} s${cue.hold > 0 ? ` · ${cue.hold} s` : ""}`; time.title = localize("Einblendzeit · Haltezeit"); row.append(time); }
      if (!blocked && !editing && cue) {
        row.tabIndex = 0;
        row.setAttribute("role", "button");
        row.addEventListener("click", () => engine.cuelistTo(item.id, index));
        row.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); engine.cuelistTo(item.id, index); } });
      }
      list.append(row);
    });
    node.append(head, list);
    let shown = -2;
    node.show = () => {
      const at = item.scenes ? item.cues.findIndex(id => engine.cueActive(id)) : engine.cuelistState(item.id).index;
      if (at === shown) return;
      shown = at;
      [...list.children].forEach((row, index) => { if (index === at) { row.dataset.current = "true"; list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2); } else delete row.dataset.current; row.dataset.next = String(index === at + 1); });
    };
    node.show();
    return node;
  }

  /** The whole page. edit: null while playing, otherwise {chosen, choose, area, done, dropped, menu}. */
  function page(data, {edit = null, onMenu, fresh}) {
    const editing = Boolean(edit), sheet = el("div", "", "lk-canvas");
    // While playing, wide empty strips are closed so the buttons are larger; the page itself stays as it was built.
    const shown = !editing && compact() ? closeGaps(data.items) : null, items = data.items.filter(item => item.rect).map(item => shown ? {...item, rect: shown.get(item) ?? item.rect} : item);
    const width = Math.max(320, ...items.map(item => item.rect.x + item.rect.width + 10)), height = Math.max(160, ...items.map(item => item.rect.y + item.rect.height + 10));
    // Free space at the left and top is not shown while playing, so the buttons become as large as possible.
    const left = editing || !items.length ? 0 : Math.max(0, Math.min(...items.map(item => item.rect.x)) - 8), top = editing || !items.length ? 0 : Math.max(0, Math.min(...items.map(item => item.rect.y)) - 8);
    const wide = width - left + (editing ? 60 : 0), high = height - top + (editing ? 60 : 0);
    Object.assign(sheet.style, {width: `${wide}px`, height: `${high}px`});
    const buttons = items.filter(item => item.kind === "button" || item.kind === "fader"), corners = roundCorners(buttons.map(item => item.rect));
    for (const item of [...items, ...data.items.filter(entry => !entry.rect)].sort((a, b) => (a.kind === "frame" ? -1 : 0) - (b.kind === "frame" ? -1 : 0))) {
      const node = item.kind === "frame" ? frame(item) : item.kind === "button" ? cueButton(item, {editing, choose: id => edit.choose(id, false)}) : item.kind === "fader" ? fader(item)
        : item.kind === "text" ? named("div", item.text ?? "", "lk-text") : item.kind === "cuelist" ? cuelist(item, editing) : el("div", `${item.class ?? "Element"} (aus Lightkey, gespeichert)`, "lk-unknown");
      const rect = item.rect ?? {x: 0, y: 0, width: 160, height: 40};
      Object.assign(node.style, {left: `${rect.x - left}px`, top: `${rect.y - top}px`, width: `${rect.width}px`, height: `${rect.height}px`});
      if (item.kind === "text" && ["left", "right"].includes(item.align)) node.dataset.align = item.align;
      if (item.kind === "text") node.style.fontSize = `min(calc(var(--page-text,13px)*.9),${Math.max(9, rect.height * .95)}px)`;
      const at = buttons.indexOf(item);
      if (at >= 0) node.style.borderRadius = corners[at].corners.map(value => `${value}px`).join(" ");
      if (item.id) node.dataset.item = item.id;
      if (editing && item.id) { node.append(el("i", "", "lk-resize")); if (edit.chosen.has(item.id)) node.dataset.selected = "true"; }
      sheet.append(node);
    }
    if (!data.items.length) sheet.append(el("p", editing ? "Leere Seite: Rechtsklick oder „+“ legt Tasten an, Presets kannst du aus der Palette hierher ziehen." : "Diese Seite ist noch leer. Klicke auf „Bearbeiten“, um Tasten anzulegen.", "dk-page-empty"));
    const fit = el("div", "", "lk-canvas-fit");
    fit.append(sheet);
    let zoom = 1, fitted = 0;
    const resize = () => {
      const roomX = fit.clientWidth - 12, roomY = fit.clientHeight - 10;
      if (roomX < 20 || roomY < 20) return;
      // The page fills the window; more zoom scrolls it.
      zoom = Math.max(.3, Math.min(1.5, roomX / wide, Math.max(roomY / high, roomX / wide * .62))) * zoomOf(data.id);
      sheet.style.zoom = String(zoom);
      // The same size on screen, no matter how much the page had to shrink.
      const size = clamp(10.5 / zoom, 10.5, 21);
      if (Math.abs(size - fitted) > .8) { fitted = size; sheet.style.setProperty("--page-text", `${size}px`); fitLabels(sheet.querySelectorAll(".lk-cue"), size); }
    };
    new ResizeObserver(resize).observe(fit);
    fit.addEventListener("wheel", event => { if (!event.ctrlKey && !event.altKey) return; event.preventDefault(); onZoom(data.id, zoomOf(data.id) * Math.exp(-(event.deltaY || event.deltaX) * (Math.abs(event.deltaY) < 40 ? .012 : .003))); resize(); }, {passive: false});
    const near = value => Math.max(0, Math.round(value / 5) * 5);
    const spot = event => { const box = sheet.getBoundingClientRect(); return [near((event.clientX - box.left) / zoom + left), near((event.clientY - box.top) / zoom + top)]; };
    if (editing) {
      sheet.dataset.editing = "true";
      makeMovable(sheet, () => data.items, {zoom: () => zoom, chosen: () => edit.chosen, onSelect: edit.choose, onArea: edit.area, onDone: edit.done, onRename: edit.rename});
      fit.addEventListener("dragover", event => { if (!event.dataTransfer.types.includes("application/x-pgb-preset")) return; event.preventDefault(); event.dataTransfer.dropEffect = "copy"; const over = event.target.closest(".lk-cue,.lk-fader"); for (const item of sheet.querySelectorAll("[data-over]")) if (item !== over) delete item.dataset.over; if (over) over.dataset.over = "true"; });
      fit.addEventListener("dragleave", () => { for (const item of sheet.querySelectorAll("[data-over]")) delete item.dataset.over; });
      fit.addEventListener("drop", event => {
        let dropped = null;
        try { dropped = JSON.parse(event.dataTransfer.getData("application/x-pgb-preset")); } catch { return; }
        event.preventDefault();
        edit.dropped(dropped, event.target.closest(".lk-cue,.lk-fader")?.dataset.item ?? null, spot(event));
      });
    }
    fit.addEventListener("contextmenu", event => onMenu(event, data.items.find(item => item.id === event.target.closest("[data-item]")?.dataset.item) ?? null, spot(event)));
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
    for (const node of root.querySelectorAll(".lk-fader,.lk-cuelist")) node.show?.();
  }
  return {page, tick, rename};
}
export {hex, attachIcon};
