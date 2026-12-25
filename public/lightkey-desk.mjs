import {button, el, hex, iconButton, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {elementsIn, snapToNeighbours} from "./desk-edit.mjs";

/* Parts of the lighting desk window: the preview of the stage that is always visible, the divider
   below it, labels that fit into their buttons, and moving live elements with the mouse. */

/** Largest scale that shows all points; the plan is schematic, so one axis may stretch a little. */
export function previewLayout(points, {width, height, stage, margin = 34, stretch = 3}) {
  const at = points.map(({x, y}) => [x / 100 * stage.width, y / 100 * stage.height]);
  if (!at.length || width < 1 || height < 1) return {x: value => value / 100 * width, y: value => value / 100 * height, scale: 1};
  const xs = at.map(point => point[0]), ys = at.map(point => point[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = [Math.max(1, width - 2 * margin), Math.max(1, height - 2 * margin)];
  const wide = Math.max(right - left, 1), high = Math.max(bottom - top, 1);
  const scale = Math.min(room[0] / wide, room[1] / high, 3);
  const [sx, sy] = [Math.min(room[0] / wide, scale * stretch), Math.min(room[1] / high, scale * stretch)];
  return {scale, x: value => width / 2 + (value / 100 * stage.width - (left + right) / 2) * sx, y: value => height / 2 + (value / 100 * stage.height - (top + bottom) / 2) * sy};
}

/** Which labels can be shown without covering each other: rectangles [{x, y, width, height}] → [boolean]. */
export function freeLabels(boxes) {
  const shown = [];
  return boxes.map(box => {
    const free = shown.every(other => box.x + box.width <= other.x || other.x + other.width <= box.x || box.y + box.height <= other.y || other.y + other.height <= box.y);
    if (free) shown.push(box);
    return free;
  });
}

/** Preview with virtual beams. selection() returns the ordered Set, select(Set) stores it. */
export function createPreview({getProgram, getFixtures, getObjects, cellsOf, selection, select, selectable, onOpen}) {
  const node = el("section", "", "lk-preview");
  node.setAttribute("aria-label", localize("Vorschau der Bühne"));
  const objects = el("div", "", "lk-preview-objects");
  const field = el("div", "", "lk-preview-field");
  const state = el("span", "", "lk-preview-state");
  const tools = el("div", "", "lk-preview-tools");
  const frame = el("i", "", "lk-preview-frame");
  frame.hidden = true;
  tools.append(button("Alle auswählen", () => select(new Set(entries.map(item => item.uuid)))), button("Auswahl aufheben", () => select(new Set())));
  const zoomBox = el("div", "", "lk-preview-zoom");
  const view = {zoom: 1, x: .5, y: .5}; // enlarged part of the stage: centre in shares of the window
  const zoomTo = (next, at = [.5, .5]) => {
    const zoom = Math.min(6, Math.max(1, next));
    // The point under the pointer stays where it is.
    view.x += (at[0] - .5) * (1 / view.zoom - 1 / zoom);
    view.y += (at[1] - .5) * (1 / view.zoom - 1 / zoom);
    view.zoom = zoom;
    limitView();
    layout();
  };
  const limitView = () => { const half = .5 / view.zoom; view.x = Math.min(1 - half, Math.max(half, view.x)); view.y = Math.min(1 - half, Math.max(half, view.y)); };
  const zoomOut = iconButton("Vorschau verkleinern", "minus", () => zoomTo(view.zoom / 1.4)), zoomAll = button("100 %", () => { Object.assign(view, {x: .5, y: .5}); zoomTo(1); }), zoomIn = iconButton("Vorschau vergrößern", "plus", () => zoomTo(view.zoom * 1.4));
  zoomAll.title = localize("Ganze Bühne zeigen");
  zoomBox.append(zoomOut, zoomAll, zoomIn);
  node.append(objects, field, frame, state, tools, zoomBox);
  node.addEventListener("wheel", event => {
    // Pinching and Ctrl or Cmd with the wheel zooms; the wheel alone moves the enlarged stage.
    if (!event.ctrlKey && !event.metaKey && view.zoom === 1) return;
    event.preventDefault();
    const box = node.getBoundingClientRect();
    if (event.ctrlKey || event.metaKey) return zoomTo(view.zoom * Math.exp(-event.deltaY * (Math.abs(event.deltaY) < 40 ? .012 : .003)), [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height]);
    view.x += event.deltaX / box.width / view.zoom;
    view.y += event.deltaY / box.height / view.zoom;
    limitView();
    layout();
  }, {passive: false});
  let entries = [], signature = "";

  function refresh() {
    const program = getProgram(), fixtures = new Map(getFixtures().map(item => [item.id, item]));
    const list = Object.entries(program.fixtures).flatMap(([uuid, info]) => { const fixture = fixtures.get(info.fixture); return fixture ? [{uuid, fixture, cells: cellsOf(uuid)}] : []; });
    const next = JSON.stringify([list.map(({uuid, fixture, cells}) => [uuid, fixture.x, fixture.y, fixture.shortName, fixture.name, fixture.rotation, cells]), getObjects(), program.stage]);
    if (next !== signature) { signature = next; build(list); }
    const chosen = [...selection()];
    const can = selectable();
    for (const item of entries) {
      const index = chosen.indexOf(item.uuid);
      item.node.setAttribute("aria-pressed", String(index >= 0));
      item.node.tabIndex = can ? 0 : -1;
      item.order.textContent = index >= 0 && chosen.length > 1 ? String(index + 1) : "";
      item.order.hidden = !item.order.textContent;
    }
    node.dataset.selectable = String(can);
    tools.hidden = !can || !entries.length;
  }
  function build(list) {
    entries = list.map(({uuid, fixture, cells}) => {
      const item = button("", event => {
        if (!selectable()) return;
        const set = event.shiftKey || event.metaKey || event.ctrlKey ? new Set(selection()) : new Set();
        if (set.has(uuid)) set.delete(uuid); else set.add(uuid);
        select(set);
      }, "lk-fixture");
      item.addEventListener("dblclick", () => { if (selectable()) onOpen(); });
      item.dataset.uuid = uuid;
      let light;
      if (cells > 1) {
        light = el("span", "", "lk-cells");
        for (let index = 0; index < cells; index++) light.append(el("i", "", "lk-cell"));
        light.style.rotate = `${(fixture.rotation || 0) % 180}deg`;
      } else light = el("i", "", "lk-beam");
      const name = named("span", fixture.shortName || fixture.name, "lk-name");
      const order = el("b", "", "lk-order");
      item.append(light, name, order);
      item.setAttribute("aria-label", fixture.name);
      item.title = fixture.name;
      return {uuid, fixture, node: item, name, order, cells: cells > 1 ? [...light.children] : null, beam: cells > 1 ? null : light};
    });
    field.replaceChildren(...entries.map(item => item.node));
    objects.replaceChildren(...getObjects().filter(item => ["stage", "steps", "platform", "altar", "lectern", "pulpit", "truss"].includes(item.kind)).map(item => {
      const box = el("i");
      box.object = item;
      return box;
    }));
    layout();
  }
  function layout() {
    const {clientWidth: width, clientHeight: height} = node;
    if (!width || !height || !entries.length) return;
    const stage = {width: getProgram().stage?.width || 800, height: getProgram().stage?.height || 600};
    const whole = previewLayout(entries.map(item => item.fixture), {width, height, stage});
    const place = {x: value => (whole.x(value) / width - view.x) * view.zoom * width + width / 2, y: value => (whole.y(value) / height - view.y) * view.zoom * height + height / 2};
    node.style.setProperty("--beam-size", `${Math.round(Math.min(130, Math.max(54, height * 0.32)) * Math.sqrt(view.zoom))}px`);
    zoomAll.lastChild.textContent = `${Math.round(view.zoom * 100)} %`;
    zoomOut.disabled = view.zoom <= 1; zoomIn.disabled = view.zoom >= 6;
    for (const item of entries) { item.node.style.left = `${place.x(item.fixture.x)}px`; item.node.style.top = `${place.y(item.fixture.y)}px`; }
    for (const box of objects.children) {
      const {x, y, width: w, height: h} = box.object;
      Object.assign(box.style, {left: `${place.x(x)}px`, top: `${place.y(y)}px`, width: `${place.x(x + w) - place.x(x)}px`, height: `${place.y(y + h) - place.y(y)}px`});
    }
    // Labels that would cover another one appear when pointing at the fixture or selecting it.
    const free = freeLabels(entries.map(item => item.name.getBoundingClientRect()));
    entries.forEach((item, index) => { item.node.dataset.crowded = String(!free[index]); });
  }
  new ResizeObserver(layout).observe(node);

  // Drag a frame over free space to select several fixtures.
  let drag = null;
  node.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !selectable() || event.target.closest("button")) return;
    const box = node.getBoundingClientRect();
    drag = {id: event.pointerId, box, x: event.clientX - box.left, y: event.clientY - box.top, add: event.shiftKey, moved: false};
    node.setPointerCapture(event.pointerId);
  });
  const corners = event => {
    const x = Math.min(drag.box.width, Math.max(0, event.clientX - drag.box.left)), y = Math.min(drag.box.height, Math.max(0, event.clientY - drag.box.top));
    return {left: Math.min(x, drag.x), top: Math.min(y, drag.y), right: Math.max(x, drag.x), bottom: Math.max(y, drag.y)};
  };
  node.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const area = corners(event);
    drag.moved ||= area.right - area.left > 4 || area.bottom - area.top > 4;
    frame.hidden = !drag.moved;
    Object.assign(frame.style, {left: `${area.left}px`, top: `${area.top}px`, width: `${area.right - area.left}px`, height: `${area.bottom - area.top}px`});
  });
  const finish = event => {
    if (drag?.id !== event.pointerId) return;
    const area = corners(event), {moved, add} = drag;
    drag = null;
    frame.hidden = true;
    if (event.type === "pointercancel") return;
    const inside = moved ? entries.filter(item => { const x = parseFloat(item.node.style.left), y = parseFloat(item.node.style.top); return x >= area.left && x <= area.right && y >= area.top && y <= area.bottom; }).map(item => item.uuid) : [];
    if (moved || selection().size) select(new Set([...(add ? selection() : []), ...inside]));
  };
  node.addEventListener("pointerup", finish);
  node.addEventListener("pointercancel", finish);

  return {
    node, refresh, layout,
    get count() { return entries.length; },
    label(text) { if (state.textContent !== text) state.textContent = text; },
    paint(values, master) {
      for (const item of entries) {
        const value = values[item.uuid] ?? {};
        const paint = (target, part) => {
          target.style.setProperty("--beam", hex(part.color ?? value.color ?? [1, 1, 1]));
          target.style.setProperty("--beam-level", String((part.intensity ?? value.intensity ?? 0) * master));
        };
        if (item.beam) paint(item.beam, value);
        else item.cells.forEach((cell, index) => paint(cell, value.cells?.[index] ?? value));
      }
    }
  };
}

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

/** Shrinks the text of cue buttons until it fits; long names wrap to several lines. */
export function fitLabels(nodes) {
  for (const node of nodes) {
    const text = node.querySelector(".lk-cue-name");
    if (!text) continue;
    for (const size of [13, 12, 11, 10, 9, 8]) {
      node.style.fontSize = `${size}px`;
      if (text.scrollHeight <= node.clientHeight - 2 && text.scrollWidth <= node.clientWidth) break;
    }
  }
}

const snap = value => Math.round(value / 5) * 5;
/** New rectangles while moving or resizing; members of a frame and other chosen elements move along. Pure, for tests. */
export function movedItems(items, id, {dx, dy, resize = false, chosen = []}) {
  const item = items.find(entry => entry.id === id);
  if (!item?.rect) return new Map();
  const {x, y, width, height} = item.rect;
  if (resize) {
    const next = {x, y, width: Math.max(30, snap(width + dx)), height: Math.max(20, snap(height + dy))};
    // The right and lower edge stick to neighbours, too.
    const edge = {x: x + next.width, y: y + next.height, width: 0, height: 0};
    const pull = snapToNeighbours([edge], items.filter(entry => entry !== item && entry.rect && entry.kind !== "frame").map(entry => entry.rect));
    return new Map([[id, {...next, width: Math.max(30, next.width + pull.dx), height: Math.max(20, next.height + pull.dy)}]]);
  }
  const ids = new Set([id, ...(chosen.includes(id) ? chosen : [])]);
  for (const entry of items) if (entry.kind === "frame" && ids.has(entry.id)) for (const member of entry.members ?? []) ids.add(member);
  const group = items.filter(entry => entry.rect && ids.has(entry.id));
  const left = Math.min(...group.map(entry => entry.rect.x)), top = Math.min(...group.map(entry => entry.rect.y));
  const move = [snap(x + dx) - x, snap(y + dy) - y];
  const pull = snapToNeighbours(group.filter(entry => entry.kind !== "frame").map(entry => ({...entry.rect, x: entry.rect.x + dx, y: entry.rect.y + dy})),
    items.filter(entry => entry.rect && entry.kind !== "frame" && !ids.has(entry.id)).map(entry => entry.rect));
  if (pull.dx) move[0] = Math.round((dx + pull.dx) * 100) / 100;
  if (pull.dy) move[1] = Math.round((dy + pull.dy) * 100) / 100;
  move[0] = Math.max(-left, move[0]); move[1] = Math.max(-top, move[1]);
  return new Map(group.map(entry => [entry.id, {...entry.rect, x: entry.rect.x + move[0], y: entry.rect.y + move[1]}]));
}

/** Lets the elements of a live page be moved and resized while editing. */
export function makeMovable(canvas, items, {zoom, chosen = () => new Set(), onSelect, onArea = () => {}, onDone}) {
  let drag = null, area = null;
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
    drag.rects = movedItems(items(), drag.item, {dx: dx / zoom(), dy: dy / zoom(), resize: drag.resize, chosen: [...chosen()]});
    show(drag.rects);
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
    if (event.type === "pointercancel") { if (rects) onDone(null); }
    else if (rects) onDone(rects, resize);
    else onSelect(item, more(event));
  };
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
}
