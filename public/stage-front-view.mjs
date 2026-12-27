// Front view (seen from the audience, true to scale): shows and edits mounting heights of
// fixtures and aiming points. Room objects are drawn for orientation and can be selected.
import {objectKinds, objectMeters, roomBodies} from "./room-model.mjs";
import {fixtureTypeIconPaths} from "./fixture-type-icons.mjs";
import {isMovingHead, isUpright} from "./moving-head-geometry.mjs";
import {drawOutline} from "./model-outline.mjs";
import {hull, isBar} from "./fixture-optics.mjs";

const svgNS = "http://www.w3.org/2000/svg";
const metres = value => `${(Math.round(value * 100) / 100).toLocaleString("de-DE")} m`;

/** helpers: fixtureHeight, fixtureBeam, fixtureLight and barDirection from stage-view.mjs. */
export function frontView(host, controller, {fixtureHeight, fixtureBeam, fixtureLight, barDirection}) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "pgb-stage-top pgb-stage-front");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Vorderansicht des Raums im Maßstab");
  svg.tabIndex = 0;
  host.append(svg);
  let scale = 60;
  let zoom = 1;
  let base = [0, 0, 1000, 500];
  let drag = null;
  const add = (parent, tag, attributes, text) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  };
  const applyView = () => {
    const [x, y, w, h] = base;
    svg.setAttribute("viewBox", `${x + w / 2 - w / zoom / 2} ${y + h / 2 - h / zoom / 2} ${w / zoom} ${h / zoom}`);
  };
  const toPoint = event => {
    const matrix = svg.getScreenCTM()?.inverse();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return [point.x / scale, -point.y / scale];
  };

  function render({room, fixtures, overlays, outputs, selected, targets = [], aims = [], options = {}, cables = null}) {
    const chosen = new Set(controller.selection());
    const mark = key => (chosen.has(key) ? " is-selected" : "") + (controller.layer(key).locked ? " is-layer-locked" : "");
    scale = 1000 / Math.max(room.width, room.height * 1.6);
    const width = room.width * scale;
    const height = room.height * scale;
    base = [-52, -height - 34, width + 104, height + 78];
    applyView();
    svg.replaceChildren();
    add(svg, "rect", {x: 0, y: -height, width, height, class: "floor"});
    for (let m = 1; m < room.width; m++) add(svg, "line", {x1: m * scale, y1: 0, x2: m * scale, y2: -height, class: m % 5 ? "grid" : "grid major"});
    for (let m = 1; m < room.height; m++) add(svg, "line", {x1: 0, y1: -m * scale, x2: width, y2: -m * scale, class: m % 5 ? "grid" : "grid major"});
    const step = room.width > 30 ? 5 : room.width > 14 ? 2 : 1;
    for (let m = 0; m <= room.width + 0.001; m += step) add(svg, "text", {x: m * scale, y: 16, class: "ruler"}, `${m}`);
    for (let m = 0; m <= room.height + 0.001; m++) add(svg, "text", {x: -10, y: -m * scale + 4, class: "ruler side"}, `${m}`);
    add(svg, "text", {x: width / 2, y: 36, class: "edge"}, "Vorderansicht vom Publikum · Höhe in Metern");
    // Farther objects first; fixtures are always on top.
    overlays.map((item, index) => ({item, index, m: objectMeters(item, room), info: objectKinds[item.kind] ?? objectKinds.box}))
      // The wall on the audience side would hide the whole room.
      .filter(({item, info, m}) => !item.ghost && info.group !== "notes" && !(info.group === "building" && m.cy > room.depth - 1)).sort((a, b) => a.m.cy - b.m.cy).forEach(({item, index, m, info}) => {
        const angle = m.rotation * Math.PI / 180;
        const w = (Math.abs(m.w * Math.cos(angle)) + Math.abs(m.d * Math.sin(angle))) * scale;
        const key = `o:${index}`;
        if (controller.layer(key).hidden) return;
        const body = info.model ?? roomBodies[item.kind], group = add(svg, "g", {class: `object ${item.kind} m-${info.material}${mark(key)}`, "data-key": key,
          transform: `translate(${m.cx * scale} ${-m.z * scale})`});
        add(group, "title", {}, `${item.name || info.label} · ${metres(m.z)}–${metres(m.z + m.h)}`);
        add(group, "rect", {x: -w / 2, y: -m.h * scale, width: w, height: Math.max(2, m.h * scale), class: body ? "hit" : "body"});
        if (body) drawOutline(add, group, body, "front", w, m.h * scale, m.color);
        if (selected === key) add(group, "text", {x: 0, y: -m.h * scale - 6, class: "object-name"}, item.name || info.label);
      });
    for (const target of targets) {
      const key = `t:${target.id}`;
      if (controller.layer(key).hidden) continue;
      const group = add(svg, "g", {class: "aim-target" + mark(key), "data-key": key,
        transform: `translate(${target.x / 100 * width} ${-target.z * scale})`});
      add(group, "title", {}, `${target.name} · ${metres(target.z)} Höhe`);
      add(group, "circle", {r: 8});
      add(group, "path", {d: "M-12 0H12M0 -12V12"});
      add(group, "text", {y: -15, class: "label", "data-localized": ""}, target.name);
    }
    const size = Math.max(13, Math.min(19, scale * 0.24));
    // Light cone of the selected fixtures seen from the front (preview only).
    if (options.lit !== false) {
      const defs = add(svg, "defs", {});
      const clip = add(defs, "clipPath", {id: "pgb-front-clip"});
      add(clip, "rect", {x: 0, y: -height, width, height});
      const layer = add(svg, "g", {"clip-path": "url(#pgb-front-clip)"});
      for (const fixture of fixtures.filter(item => chosen.has(`f:${item.id}`) && !controller.layer(`f:${item.id}`).hidden).slice(0, 24)) {
        const light = fixtureLight(fixture, outputs.get(fixture.id), room, overlays, aims);
        if (!light?.area) continue;
        const [x, up] = light.beam.origin;
        const half = isBar(fixture.type) ? Math.abs(barDirection(fixture)[0]) * (fixture.length ?? 1) / 2 : 0;
        const outline = hull([[x - half, up], [x + half, up], ...light.area.points.map(([right]) => [right, 0])]);
        add(layer, "polygon", {points: outline.map(([right, top]) => `${((right + room.width / 2) * scale).toFixed(1)},${(-top * scale).toFixed(1)}`).join(" "), class: "lit-area"});
      }
    }
    for (const item of cables?.items ?? []) {
      const line = add(svg, "g", {class: "cable" + (item.id === cables.selected ? " is-selected" : ""), "data-cable": item.id});
      line.style.setProperty("--cable", item.color);
      const d = item.path.map(([x, , z], index) => `${index ? "L" : "M"}${(x * scale).toFixed(1)} ${(-z * scale).toFixed(1)}`).join("");
      add(line, "title", {}, item.title);
      add(line, "path", {d, class: "cable-shade"});
      add(line, "path", {d, class: "cable-line"});
    }
    for (const fixture of fixtures) {
      const key = `f:${fixture.id}`;
      if (controller.layer(key).hidden) continue;
      const output = outputs.get(fixture.id);
      const h = fixtureHeight(fixture, room, overlays);
      const group = add(svg, "g", {class: "fixture" + (output?.level ? " is-on" : "") + mark(key), "data-key": key,
        transform: `translate(${fixture.x / 100 * width} ${-h * scale})`});
      add(group, "title", {}, `${fixture.name} · ${metres(h)} Höhe`);
      const upright = isUpright(fixture.mount);
      if (selected === key) {
        add(group, "line", {x1: 0, y1: 0, x2: 0, y2: h * scale, class: "height-line"});
        add(group, "text", {x: 6, y: h * scale / 2, class: "dimension start"}, metres(h));
      }
      if (output?.head || !isMovingHead(fixture.type)) {
        const [right, up] = fixtureBeam(fixture, output, room, overlays).dir;
        if (Math.hypot(right, up) > 0.05) add(group, "line", {x1: 0, y1: 0, x2: right * size * 2.6, y2: -up * size * 2.6, class: "front-aim"});
      }
      if (fixture.mount?.type) add(group, "path", {d: upright ? `M${-size} ${size * 1.25}H${size}` : `M${-size} ${-size * 1.25}H${size}`, class: "front-base"});
      const bar = isBar(fixture.type);
      if (bar) {
        const long = Math.max(12, Math.abs(barDirection(fixture)[0]) * (fixture.length ?? 1) * scale);
        const count = Math.max(1, fixture.segments || 0);
        add(group, "rect", {x: -long / 2, y: -5, width: long, height: 10, rx: 1.5, class: "fx-body fx-outline"});
        for (let index = 0; index < count && long / count > 1.5; index++) {
          const cell = output?.cells ? output.cells[index] : output?.level ? output.color : null;
          const field = add(group, "rect", {x: -long / 2 + long / count * index, y: -3, width: Math.max(1, long / count - 1), height: 6, class: "fx-cell"});
          if (cell?.some(value => value > 3)) field.classList.add("is-lit"), field.style.setProperty("fill", `rgb(${cell.map(value => Math.round(value)).join(",")})`);
        }
      }
      add(group, "circle", {r: size, ...(bar ? {class: "bar-center"} : {})});
      // The device icons show the side view; hanging devices are drawn upside down.
      const turned = fixture.mount?.type && !upright && isMovingHead(fixture.type) ? "rotate(180) " : "";
      const icon = add(bar ? document.createElementNS(svgNS, "g") : group, "g", {transform: `${turned}translate(${-size * 0.68} ${-size * 0.68}) scale(${size * 1.36 / 24})`, class: "icon"});
      icon.innerHTML = fixtureTypeIconPaths[fixture.type] ?? fixtureTypeIconPaths["led-par"];
      add(group, "text", {y: upright ? size + 22 : size + 14, class: "label", "data-localized": ""}, fixture.short || fixture.name);
      if (options.addresses && fixture.address) add(group, "text", {y: (upright ? size + 22 : size + 14) + 12, class: "label address"}, fixture.address);
    }
  }

  svg.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !controller.editable) return;
    const key = event.target.closest(".is-layer-locked") ? null : event.target.closest("[data-key]")?.dataset.key ?? null;
    if (key && event.shiftKey) { controller.toggle(key); return; }
    controller.select(key);
    if (!key || key.startsWith("o:")) return;
    svg.focus({preventScroll: true});
    drag = {key, id: event.pointerId, start: toPoint(event), original: controller.itemMeters(key), moved: false};
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const [x, z] = toPoint(event);
    const dx = x - drag.start[0];
    const dz = z - drag.start[1];
    if (!drag.moved && Math.hypot(dx, dz) * scale < 3) return;
    drag.moved = true;
    const snap = value => event.altKey ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
    // A coordinate is only written once it was really moved, so an automatic height stays automatic.
    drag.x ||= Math.abs(dx) >= 0.1;
    drag.z ||= Math.abs(dz) >= 0.1;
    controller.preview(drag.key, {...(drag.x ? {cx: snap(drag.original.cx + dx)} : {}),
      ...(drag.z ? {z: Math.max(0.05, snap(drag.original.z + dz))} : {})});
  });
  const finish = event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.moved) controller.commit(drag.key);
    drag = null;
  };
  svg.addEventListener("pointerup", finish);
  svg.addEventListener("pointercancel", finish);
  svg.addEventListener("keydown", event => controller.key(event));
  return {render, resize() {}, destroy() { svg.remove(); },
    view(action) { zoom = action === "in" ? Math.min(6, zoom * 1.25) : action === "out" ? Math.max(0.5, zoom * 0.8) : 1; applyView(); }};
}
