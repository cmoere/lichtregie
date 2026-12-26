import {el} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {elementsIn, guideLines, neighbourPull} from "./desk-edit.mjs";

/* Parts of the lighting desk window: the divider below the preview, labels that fit into their
   buttons, and moving live elements with the mouse. */

/** Divider between preview and controls; share is the height of the preview (0–1). */
export function createDivider(area, {share, onChange}) {
  const node = el("div", "", "lk-divider");
  node.setAttribute("role", "separator");
  node.setAttribute("aria-orientation", "horizontal");
  node.setAttribute("aria-label", localize("Höhe der Vorschau"));
  node.tabIndex = 0;
  const set = (value, store = true) => {
    const next = Math.min(0.75, Math.max(0.15, value));
    area.style.setProperty("--preview-share", String(next));
    node.setAttribute("aria-valuenow", String(Math.round(next * 100)));
    node.setAttribute("aria-valuemin", "15");
    node.setAttribute("aria-valuemax", "75");
    if (store) onChange(next);
    return next;
  };
  let current = set(share(), false);
  node.addEventListener("pointerdown", event => { if (event.button) return; node.setPointerCapture(event.pointerId); event.preventDefault(); node.focus({preventScroll: true}); });
  node.addEventListener("pointermove", event => {
    if (!node.hasPointerCapture(event.pointerId)) return;
    const box = area.getBoundingClientRect();
    current = set((event.clientY - box.top) / box.height);
  });
  node.addEventListener("keydown", event => {
    const step = {ArrowUp: -0.03, ArrowDown: 0.03}[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    current = set(current + step);
  });
  return {node, update() { current = set(share(), false); }};
}

/** Text of the cue buttons: one size for the whole page, smaller only where a name would not fit; long names wrap. */
export function fitLabels(nodes, size = 13) {
  const texts = [...nodes].map(node => [node, node.querySelector(".lk-cue-name")]).filter(item => item[1]);
  let open = texts;
  for (const share of [1, .88, .78, .68, .6, .52, .45]) {
    const next = Math.max(6, Math.round(size * share * 2) / 2);
    // First write, then read: the browser lays the page out once per step.
    for (const [node] of open) node.style.fontSize = `${next}px`;
    open = open.filter(([node, text]) => text.scrollHeight > node.clientHeight || text.scrollWidth > node.clientWidth - 10);
    if (!open.length) break;
  }
}

/**
 * New rectangles while moving or resizing; members of a frame and other chosen elements move along.
 * Edges within reach of a neighbour stick to it, otherwise the element goes to the raster (grid 0: free). Pure, for tests.
 */
export function movedItems(items, id, {dx, dy, resize = false, chosen = [], grid = 5, reach = 6}) {
  const item = items.find(entry => entry.id === id);
  if (!item?.rect) return new Map();
  const {x, y, width, height} = item.rect, cents = value => Math.round(value * 100) / 100, snap = value => grid ? Math.round(value / grid) * grid : Math.round(value);
  if (resize) {
    // The right and lower edge stick to neighbours or to the raster.
    const edge = {x: x + width + dx, y: y + height + dy, width: 0, height: 0};
    const pull = neighbourPull([edge], items.filter(entry => entry !== item && entry.rect && entry.kind !== "frame").map(entry => entry.rect), reach);
    const right = pull.dx === null ? snap(edge.x) : edge.x + pull.dx, low = pull.dy === null ? snap(edge.y) : edge.y + pull.dy;
    return new Map([[id, {x, y, width: Math.max(30, cents(right - x)), height: Math.max(20, cents(low - y))}]]);
  }
  const ids = new Set([id, ...(chosen.includes(id) ? chosen : [])]);
  for (const entry of items) if (entry.kind === "frame" && ids.has(entry.id)) for (const member of entry.members ?? []) ids.add(member);
  const group = items.filter(entry => entry.rect && ids.has(entry.id));
  const left = Math.min(...group.map(entry => entry.rect.x)), top = Math.min(...group.map(entry => entry.rect.y));
  const pull = neighbourPull(group.filter(entry => entry.kind !== "frame").map(entry => ({...entry.rect, x: entry.rect.x + dx, y: entry.rect.y + dy})),
    items.filter(entry => entry.rect && entry.kind !== "frame" && !ids.has(entry.id)).map(entry => entry.rect), reach);
  const move = [pull.dx === null ? snap(x + dx) - x : cents(dx + pull.dx), pull.dy === null ? snap(y + dy) - y : cents(dy + pull.dy)];
  move[0] = Math.max(-left, move[0]); move[1] = Math.max(-top, move[1]);
  return new Map(group.map(entry => [entry.id, {...entry.rect, x: entry.rect.x + move[0], y: entry.rect.y + move[1]}]));
}

// The page is drawn anew after a click, so a double click is recognised here.
let lastClick = {};
/** Lets the elements of a live page be moved and resized while editing. */
export function makeMovable(canvas, items, {zoom, raster = () => 5, chosen = () => new Set(), onSelect, onArea = () => {}, onDone, onRename = () => {}}) {
  let drag = null, area = null, guides = [];
  /** Thin lines where the moved elements stand exactly in line with others. */
  const guide = rects => {
    for (const node of guides.splice(0)) node.remove();
    if (!rects) return;
    const list = items(), kinds = new Map(list.map(item => [item.id, item.kind]));
    for (const {axis, at, from, to} of guideLines([...rects].filter(([id]) => kinds.get(id) !== "frame").map(([, rect]) => rect), list.filter(item => item.rect && item.kind !== "frame" && !rects.has(item.id)).map(item => item.rect))) {
      const node = canvas.appendChild(el("i", "", "lk-guide")), thin = `${1.5 / zoom()}px`;
      Object.assign(node.style, axis === "x" ? {left: `${at}px`, top: `${from}px`, width: thin, height: `${to - from}px`} : {left: `${from}px`, top: `${at}px`, width: `${to - from}px`, height: thin});
      guides.push(node);
    }
  };
  const nodeOf = id => canvas.querySelector(`:scope > [data-item="${CSS.escape(id)}"]`);
  const show = rects => { for (const [id, rect] of rects) { const node = nodeOf(id); if (node) Object.assign(node.style, {left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px`}); } };
  const more = event => event.shiftKey || event.metaKey || event.ctrlKey;
  canvas.addEventListener("pointerdown", event => {
    const node = event.target.closest("[data-item]");
    if (event.button !== 0 || event.ctrlKey && /Mac/.test(navigator.platform) || event.target.closest(".lk-frame button, .lk-modifiers")) return;
    if (!node) {
      // Free space: draw a frame around several elements.
      const box = canvas.getBoundingClientRect(), at = [(event.clientX - box.left) / zoom(), (event.clientY - box.top) / zoom()];
      area = {id: event.pointerId, box, at, rect: null, node: canvas.appendChild(el("i", "", "lk-area")), more: more(event)};
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    event.preventDefault();
    drag = {id: event.pointerId, item: node.dataset.item, x: event.clientX, y: event.clientY, resize: Boolean(event.target.closest(".lk-resize")), rects: null};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (area?.id === event.pointerId) {
      const x = (event.clientX - area.box.left) / zoom(), y = (event.clientY - area.box.top) / zoom();
      if (!area.rect && Math.hypot(x - area.at[0], y - area.at[1]) < 4) return;
      area.rect = {x: Math.min(x, area.at[0]), y: Math.min(y, area.at[1]), width: Math.abs(x - area.at[0]), height: Math.abs(y - area.at[1])};
      Object.assign(area.node.style, {left: `${area.rect.x}px`, top: `${area.rect.y}px`, width: `${area.rect.width}px`, height: `${area.rect.height}px`});
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.rects && Math.hypot(dx, dy) < 4) return;
    drag.rects = movedItems(items(), drag.item, {dx: dx / zoom(), dy: dy / zoom(), resize: drag.resize, chosen: [...chosen()],
      // Ctrl or Cmd: without snapping.
      ...(event.ctrlKey || event.metaKey ? {grid: 0, reach: 0} : {grid: raster(), reach: (raster() ? 4 : 7) / zoom()})});
    show(drag.rects);
    guide(drag.rects);
  });
  const finish = event => {
    if (area?.id === event.pointerId) {
      const {rect, node, more: add} = area;
      area = null;
      node.remove();
      if (event.type === "pointercancel") return;
      if (rect) onArea(elementsIn(items(), rect), add); else if (chosen().size && !add) onSelect(null, false);
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const {rects, item, resize} = drag;
    drag = null;
    guide(null);
    if (event.type === "pointercancel") { if (rects) onDone(null); }
    else if (rects) onDone(rects, resize);
    else if (!more(event) && lastClick.item === item && event.timeStamp - lastClick.at < 450) { lastClick = {}; onRename(item); }
    else { lastClick = more(event) ? {} : {item, at: event.timeStamp}; onSelect(item, more(event)); }
  };
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
}
