// Stage and room views besides the flat plan: "2D" (true-to-scale top view in metres, with
// light pools) and "3D" (perspective view with beams, walls, platforms, trusses, pews …).
// Both can be edited: drag objects and fixtures, resize objects, select to change values.
// Plan coordinates are percent of the room: x from left to right, y from the back (altar/stage)
// to the front (audience/entrance).
import {cableWays} from "./cable-ways.mjs";
import {beamShader} from "./desk-space.mjs";
import {fixtureTypeIconPaths} from "./fixture-type-icons.mjs";
import {arcPoints, dimensionLabel, normalizeRoom, objectKinds, objectMeters, objectFromMeters, roomBodies} from "./room-model.mjs";
import {headDirection, isMovingHead, isUpright} from "./moving-head-geometry.mjs";
import {headKindNames, movingHeadSymbol} from "./moving-head-symbols.mjs";
import {barSymbol, hasOwnSymbol, spotSymbol} from "./fixture-symbols.mjs";
import {isBar, litArea} from "./fixture-optics.mjs";
import {frontView} from "./stage-front-view.mjs";
import {joinTruss, planLine, trussJoints} from "./truss-join.mjs";
import {clampMove, itemsInside, layerOf, roundMove, snapMove} from "./room-layout.mjs";
import {propFootprint, propFootprintPart} from "./room-props.mjs";
import {modelGeometry} from "./model-mesh.mjs";
import {drawOutline} from "./model-outline.mjs";
import {plainColor} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";

const svgNS = "http://www.w3.org/2000/svg";
const floorTypes = new Set(["uplight", "fog", "hazer", "fazer", "low-fog"]);
const standHeights = {followspot: 1.6, "table-light": 0.8};
export const beamAngles = {"moving-head-beam": 5, "laser": 2, "moving-head-spot": 16, "profile-spot": 18, followspot: 8, "moving-head": 18,
  "moving-head-hybrid": 12, "moving-head-wash": 30, wash: 34, "led-par": 26, "halogen-par": 22, fresnel: 32, blinder: 60, strobe: 80,
  uplight: 40, panel: 70, "led-bar": 40, "pixel-bar": 40, matrix: 50, rgb: 26, rgbw: 26, rgbww: 26, halogen: 50};
const noBeam = new Set(["fog", "hazer", "fazer", "low-fog", "dmx-channel", "dmx-interface", "dmx-splitter", "dmx-node", "power-distributor",
  "truss", "dimmer", "relay-pack", "switch-pack", "fan", "emergency-light", "exit-light", "effect", "mirror-ball", "led-strip", "led-tube", "custom"]);

/** Metres from the room centre (x to the right, z towards the audience). */
const toWorld = (room, x, y) => [(x / 100 - 0.5) * room.width, (y / 100 - 0.5) * room.depth];

/** Height a fixture hangs or stands at: its own value, a truss above it, the platform under it, or a default. */
export function fixtureHeight(fixture, room = normalizeRoom(), overlays = []) {
  if (Number(fixture.z) > 0) return Number(fixture.z);
  const px = (fixture.x ?? 50) / 100 * room.width;
  const py = (fixture.y ?? 50) / 100 * room.depth;
  const inside = item => {
    const m = objectMeters(item, room);
    return Math.abs(px - m.cx) <= m.w / 2 + 0.25 && Math.abs(py - m.cy) <= m.d / 2 + 0.25 ? m : null;
  };
  const type = fixture.type || "";
  const upright = isUpright(fixture.mount);
  if (fixture.mount?.type ? upright : floorTypes.has(type) || standHeights[type]) {
    const platform = overlays.filter(item => item.kind === "stage" || item.kind === "balcony").map(inside).filter(Boolean)
      .reduce((top, m) => Math.max(top, m.z + m.h), 0);
    if (fixture.mount?.type === "stand") return platform + (standHeights[type] ?? 1.6);
    return platform + (floorTypes.has(type) ? 0.25 : standHeights[type] ?? 0.35);
  }
  const truss = overlays.filter(item => item.kind === "truss").map(inside).find(Boolean);
  return truss ? truss.z - 0.25 : Math.min(4.5, room.height - 0.5);
}

/** Where a fixture is and where its light goes (metres; y is up). */
export function fixtureBeam(fixture, output = {}, room = normalizeRoom(), overlays = []) {
  const type = fixture.type || "";
  const [x, z] = toWorld(room, fixture.x ?? 50, fixture.y ?? 50);
  const height = fixtureHeight(fixture, room, overlays);
  const floor = floorTypes.has(type) || (fixture.mount?.type === "floor" && !isMovingHead(type));
  const rotation = (Number(fixture.rotation) || 0) * Math.PI / 180;
  // Default aim: hanging fixtures tilt 35° (or their own "Neigung") towards the audience, floor fixtures light up the back.
  let tilt = Number.isFinite(fixture.aim) ? fixture.aim : floor ? 160 : 35;
  let pan = rotation;
  if (Number.isFinite(output.tilt)) tilt = (output.tilt - 0.5) * 270;
  if (Number.isFinite(output.pan)) pan = rotation + (output.pan - 0.5) * 540 * Math.PI / 180;
  const t = tilt * Math.PI / 180;
  const dir = [Math.sin(t) * Math.sin(pan), -Math.cos(t), Math.sin(t) * Math.cos(pan)];
  if (floor && !Number.isFinite(output.tilt) && !Number.isFinite(fixture.aim)) { dir[0] = Math.sin(pan) * 0.15; dir[1] = 1; dir[2] = -0.35 * Math.cos(pan); }
  // Moving heads: the head position read from the DMX values, or the default aim for their mounting.
  if (output.head) dir.splice(0, 3, ...headDirection({...output.head, rotation: fixture.rotation || 0, upright: isUpright(fixture.mount)}));
  else if (isMovingHead(type) && isUpright(fixture.mount) && !Number.isFinite(output.tilt)) {
    dir.splice(0, 3, ...headDirection({tilt: 35, rotation: fixture.rotation || 0, upright: true}));
  }
  const length = Math.hypot(...dir);
  dir.forEach((value, index) => { dir[index] = value / length; });
  const origin = [x, height, z];
  const hit = dir[1] < -0.05 ? [x + dir[0] * height / -dir[1], 0, z + dir[2] * height / -dir[1]] : null;
  const reach = hit ? Math.hypot(hit[0] - x, height, hit[2] - z) : Math.max(2, room.height - height + 2);
  return {origin, dir, hit, reach, angle: output.angle ?? fixture.angle ?? beamAngles[type] ?? 24, beam: !noBeam.has(type), type};
}

/** Direction of a bar on the plan as [right, front]. */
export const barDirection = fixture => {
  const angle = (Number(fixture.rotation) || 0) * Math.PI / 180;
  return [Math.cos(angle), -Math.sin(angle)];
};
/** Lit floor area of a fixture as shown in the previews; aims may hold a planned head position. */
export function fixtureLight(fixture, output, room, overlays, aims = []) {
  const head = aims.find(aim => aim.fixture === fixture.id)?.head;
  const beam = fixtureBeam(fixture, head ? {...output, head} : output, room, overlays);
  return beam.beam || isBar(beam.type) ? {beam, area: litArea(beam, isBar(beam.type) ? {length: fixture.length, along: barDirection(fixture)} : {})} : null;
}

const colorOf = output => {
  const [r, g, b] = output?.color ?? [0, 0, 0];
  return r || g || b ? [r, g, b] : [255, 226, 170];
};
const css = rgb => `rgb(${rgb.map(value => Math.round(value)).join(",")})`;
const metres = value => `${(Math.round(value * 100) / 100).toLocaleString("de-DE")} m`;

/** Signs of the small boxes on the plan: [drawing, colour]. */
const power = "#ff9d3c", signal = "#9b7bff", net = "#37b6e6";
/** Colour of the bands that stand for ducts and trays. */
export const wayLines = {cableDuct: "#b9c2cf", floorDuct: "#8d97a5", cableTray: "#d6b06a"};
export const powerSigns = {
  cablePass: ["M-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0", "#b9c2cf"],
  powerSocket: ["M-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M-3 0h.1M3 0h.1", power], floorSocket: ["M-7-7h14v14h-14zM-3 0h.1M3 0h.1", power], ceeSocket: ["M-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M0-3h.1M-3 2h.1M3 2h.1", "#ff5f57"],
  fuseBox: ["M-7-7h14v14h-14zM1-5l-4 6h6l-4 5", power], multiSocket: ["M-8-4h16v8h-16zM-4 0h.1M0 0h.1M4 0h.1", power], dimmerPack: ["M-8-5h16v10h-16zM-4-1v3M0-2v3M4 0v2", power],
  dmxWall: ["M-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M-3-1h.1M3-1h.1M0 3h.1", signal], wirelessDmx: ["M0 1v6M-4-3a5.5 5.5 0 0 1 8 0M-7-6a10 10 0 0 1 14 0M0 0h.1", signal],
  powerDistro: ["M-8-6h16v12h-16zM-4-2h.1M0-2h.1M4-2h.1M-4 2h8", power], usbDmxInterface: ["M-8-5h16v10h-16zM-4-2v4M0 0h.1M4-2v4", signal], dmxNode: ["M-8-5h16v10h-16zM-5 0h2M-1 0h2M3 0h2", signal],
  dmxSplitter: ["M-8 0h5M-3 0l5-6h6M-3 0h11M-3 0l5 6h6", signal], usbExtenderSender: ["M-7 0h12M1-4l4 4-4 4", "#c98a5e"], usbExtenderReceiver: ["M7 0h-12M-1-4l-4 4 4 4", "#c98a5e"], lightComputer: ["M-7-6h14v9h-14zM-3 7h6", "#a7afba"],
  networkSocket: ["M-7-7h14v14h-14zM-4 4v-6h2v-2h4v2h2v6z", net], networkSwitch: ["M-8-4h16v8h-16zM-5 1h2M-1 1h2M3 1h2", net], router: ["M-8 1h16v6h-16zM-5 1v-7M5 1v-7M-4 4h.1", net]
};

/* ---------- 2D: true-to-scale top view ---------- */
function topView(host, controller) {
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "pgb-stage-top");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Draufsicht des Raums im Maßstab");
  svg.tabIndex = 0;
  host.append(svg);
  const add = (parent, tag, attributes, text) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  };
  let scale = 50;
  let drag = null;
  // Zoom and pan (2D): factor and centre offset in SVG units; the base view shows the whole room.
  let zoom = 1;
  let pan = [0, 0];
  let base = [0, 0, 1000, 600];
  const applyView = () => {
    const [x, y, w, h] = base;
    const vw = w / zoom;
    const vh = h / zoom;
    svg.setAttribute("viewBox", `${x + w / 2 - vw / 2 + pan[0]} ${y + h / 2 - vh / 2 + pan[1]} ${vw} ${vh}`);
  };
  const zoomAt = (factor, point = null) => {
    const next = Math.min(12, Math.max(0.5, zoom * factor));
    if (point) {
      const [x, y, w, h] = base;
      const cx = x + w / 2 + pan[0];
      const cy = y + h / 2 + pan[1];
      const k = 1 - zoom / next;
      pan = [pan[0] + (point[0] - cx) * k, pan[1] + (point[1] - cy) * k];
    }
    zoom = next;
    if (zoom === 1 && !point) pan = [0, 0];
    applyView();
  };
  const svgPoint = event => {
    const matrix = svg.getScreenCTM()?.inverse();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return [point.x, point.y];
  };

  const toPoint = event => {
    const matrix = svg.getScreenCTM()?.inverse();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return [point.x / scale, point.y / scale];
  };

  function render(data) {
    const {room, fixtures, overlays, outputs, selected, targets = [], aims = [], options = {}} = data;
    const chosen = new Set(controller.selection());
    const single = chosen.size < 2 && controller.editable;
    const shown = key => !controller.layer(key).hidden;
    const layerClass = key => (chosen.has(key) ? " is-selected" : "") + (controller.layer(key).locked ? " is-layer-locked" : "");
    scale = 1000 / Math.max(room.width, room.depth * 0.6);
    const width = room.width * scale;
    const depth = room.depth * scale;
    const pad = 46;
    base = [-pad, -pad, width + 2 * pad, depth + 2 * pad];
    applyView();
    svg.replaceChildren();
    const defs = add(svg, "defs", {});
    add(svg, "rect", {x: 0, y: 0, width, height: depth, class: "floor"});
    if (room.background?.src) {
      const image = add(svg, "image", {href: room.background.src, x: 0, y: 0, width, height: depth, preserveAspectRatio: "none", class: "plan-image"});
      image.style.opacity = String(room.background.opacity ?? 0.5);
    }
    // Grid every metre, stronger every 5 m, rulers with metre labels.
    for (let m = 1; m < room.width; m++) add(svg, "line", {x1: m * scale, y1: 0, x2: m * scale, y2: depth, class: m % 5 ? "grid" : "grid major"});
    for (let m = 1; m < room.depth; m++) add(svg, "line", {x1: 0, y1: m * scale, x2: width, y2: m * scale, class: m % 5 ? "grid" : "grid major"});
    // Finer or coarser grid of the plan editor.
    const grid = controller.editable && options.grid;
    if (grid && grid !== 1 && grid * scale >= 5) {
      for (let m = grid; m < room.width; m += grid) if (grid > 1 || m % 1) add(svg, "line", {x1: m * scale, y1: 0, x2: m * scale, y2: depth, class: "grid " + (grid < 1 ? "fine" : "coarse")});
      for (let m = grid; m < room.depth; m += grid) if (grid > 1 || m % 1) add(svg, "line", {x1: 0, y1: m * scale, x2: width, y2: m * scale, class: "grid " + (grid < 1 ? "fine" : "coarse")});
    }
    const step = room.width > 30 ? 5 : room.width > 14 ? 2 : 1;
    for (let m = 0; m <= room.width + 0.001; m += step) add(svg, "text", {x: m * scale, y: -10, class: "ruler"}, `${m}`);
    for (let m = 0; m <= room.depth + 0.001; m += step) add(svg, "text", {x: -10, y: m * scale + 4, class: "ruler side"}, `${m}`);
    add(svg, "text", {x: width + 8, y: -10, class: "ruler unit"}, "m");
    add(svg, "text", {x: width / 2, y: depth + 30, class: "edge"}, `Vorne / Publikum · Raum ${metres(room.width)} × ${metres(room.depth)} · Höhe ${metres(room.height)}`);
    add(svg, "text", {x: width / 2, y: -26, class: "edge"}, "Hinten / Altar · Bühne");
    overlays.forEach((item, index) => {
      if (item.ghost) return;
      const m = objectMeters(item, room);
      const key = `o:${index}`;
      if (!shown(key)) return;
      const info = objectKinds[item.kind] ?? objectKinds.box;
      const shape = info.shape, body = info.model ?? roomBodies[item.kind];
      const group = add(svg, "g", {class: `object ${item.kind} shape-${shape} m-${info.material}${layerClass(key)}${m.locked ? " is-locked" : ""}`, "data-key": key,
        transform: `translate(${m.cx * scale} ${m.cy * scale}) rotate(${m.rotation})`});
      add(group, "title", {}, `${item.name || item.text || info.label} · ${metres(m.w)} × ${metres(m.d)}${m.z ? ` · ${metres(m.z)} über Boden` : ""}${m.locked ? " · gesperrt" : ""}`);
      const W = m.w * scale;
      const D = m.d * scale;
      if (shape === "text") {
        // Text: a transparent hit area plus the words, sized in metres.
        add(group, "rect", {x: -W / 2, y: -D / 2, width: W, height: D, class: "hit"});
        const label = add(group, "text", {x: 0, y: m.size * scale * 0.35, class: "object-text"}, item.text || "Text");
        label.style.setProperty("font-size", `${Math.max(6, m.size * scale)}px`);
        if (m.color) label.style.setProperty("fill", m.color);
      } else if (shape === "dimension") {
        add(group, "rect", {x: -W / 2, y: -Math.max(D, 12) / 2, width: W, height: Math.max(D, 12), class: "hit"});
        const line = add(group, "line", {x1: -W / 2, y1: 0, x2: W / 2, y2: 0, class: "dimension-line"});
        for (const x of [-W / 2, W / 2]) add(group, "line", {x1: x, y1: -8, x2: x, y2: 8, class: "dimension-line"});
        for (const sign of [-1, 1]) add(group, "path", {d: `M${sign * W / 2} 0 l${-sign * 9} -4 v8 z`, class: "dimension-arrow"});
        add(group, "text", {x: 0, y: -6, class: "dimension-label"}, dimensionLabel(item, room));
        if (m.color) line.style.setProperty("stroke", m.color);
      } else if (shape === "line" || shape === "arc") {
        add(group, "rect", {x: -W / 2, y: -Math.max(D, 10) / 2, width: W, height: Math.max(D, 10), class: "hit"});
        const d = shape === "line" ? `M${-W / 2} 0H${W / 2}` : arcPoints(m).map(([x, y], index) => `${index ? "L" : "M"}${x * scale} ${y * scale}`).join("");
        const path = add(group, "path", {d, class: "drawing-line"});
        if (m.color) path.style.setProperty("stroke", m.color);
      } else if (body) {
        add(group, "rect", {x: -W / 2, y: -D / 2, width: W, height: D, class: "hit"});
        drawOutline(add, group, body, "top", W, D, m.color);
        if (item.name && (selected === key || W >= 48)) add(group, "text", {x: 0, y: D / 2 + 13, class: "object-name prop-name"}, item.name);
      } else if (shape === "prop" && wayLines[item.kind] && Math.min(W, D) < 12) {
        // Ducts are only a few centimetres wide: a band with rails keeps them visible.
        const flatWay = W >= D, long = flatWay ? W : D, wide = Math.max(9, Math.min(W, D)), band = add(group, "g", {class: "way-band", ...(flatWay ? {} : {transform: "rotate(90)"})});
        band.style.setProperty("--way", m.color ?? wayLines[item.kind]);
        add(band, "rect", {x: -long / 2, y: -Math.max(wide, 16) / 2, width: long, height: Math.max(wide, 16), class: "hit"});
        add(band, "rect", {x: -long / 2, y: -wide / 2, width: long, height: wide, rx: 2, class: "way-body"});
        if (item.name && (selected === key || long > 90)) add(group, "text", {x: 0, y: flatWay ? 17 : 0, class: "object-name prop-name", "data-localized": ""}, item.name);
      } else if (shape === "prop" && powerSigns[item.kind] && Math.max(W, D) < 34) {
        // Sockets are tiny: a clear sign stands for them, the real size is kept.
        const [label, tone] = powerSigns[item.kind];
        const sign = add(group, "g", {transform: `rotate(${-m.rotation})`, class: "power-sign"});
        sign.style.setProperty("--cable", tone);
        add(sign, "rect", {x: -12, y: -12, width: 24, height: 24, rx: 6});
        add(sign, "path", {d: label});
        if (item.name && selected === key || item.circuit) add(sign, "text", {x: 0, y: 25, class: "object-name prop-name", "data-localized": ""}, item.circuit || item.name);
      } else if (shape === "prop") {
        add(group, "rect", {x:-W/2,y:-D/2,width:W,height:D,class:"hit"});
        for (const {tag,attrs} of propFootprint(info.parts,W,D)) {
          const part = add(group,tag,{...attrs,class:"prop-part"});
          if (m.color) part.style.setProperty("fill",m.color);
        }
        if (item.name && (selected === key || W >= 48)) {
          add(group,"text",{x:0,y:D/2+13,class:"object-name prop-name"},item.name);
        }
      } else {
        const round = ["cylinder", "font", "plant", "tree", "candle", "stand", "camera", "person"].includes(shape);
        const outer = add(group, round ? "ellipse" : "rect", round ? {cx: 0, cy: 0, rx: W / 2, ry: D / 2, class: "body"} :
          {x: -W / 2, y: -D / 2, width: W, height: D, rx: 2, class: "body"});
        if (m.color) outer.style.setProperty("fill", m.color);
        if (shape === "pews" || shape === "chairs") {
          const pitch = shape === "chairs" ? 0.9 : 0.9;
          for (let row = pitch; row < m.d - 0.2; row += pitch) add(group, "line", {x1: -W / 2 + 3, x2: W / 2 - 3, y1: (-m.d / 2 + row) * scale, y2: (-m.d / 2 + row) * scale, class: "detail"});
          if (shape === "chairs") for (let col = 0.55; col < m.w - 0.2; col += 0.55) add(group, "line", {x1: (-m.w / 2 + col) * scale, x2: (-m.w / 2 + col) * scale, y1: -D / 2 + 2, y2: D / 2 - 2, class: "detail faint"});
        }
        if (shape === "steps" || shape === "ramp") {
          const count = shape === "ramp" ? 1 : Math.max(2, Math.round(m.h / 0.17));
          for (let stepIndex = 1; stepIndex < Math.min(count, 16); stepIndex++) add(group, "line", {x1: -W / 2, x2: W / 2, y1: -D / 2 + D * stepIndex / count, y2: -D / 2 + D * stepIndex / count, class: "detail"});
          add(group, "path", {d: `M0 ${D / 2 - 4} L0 ${-D / 2 + 6} M-5 ${-D / 2 + 12} L0 ${-D / 2 + 6} L5 ${-D / 2 + 12}`, class: "detail arrow"});
        }
        if (shape === "truss") {
          add(group, "path", {d: `M${-W / 2} ${-D / 2} L${W / 2} ${D / 2} M${-W / 2} ${D / 2} L${W / 2} ${-D / 2}`, class: "detail faint"});
        }
        if (shape === "cross") {
          add(group, "line", {x1: 0, y1: -D / 2, x2: 0, y2: D / 2, class: "detail"});
        }
        if (shape === "person") add(group, "circle", {r: Math.min(W, D) * 0.28, class: "detail head"});
        if (shape === "curtain") for (let fold = 0.3; fold < m.w; fold += 0.3) add(group, "line", {x1: (-m.w / 2 + fold) * scale, x2: (-m.w / 2 + fold) * scale, y1: -D / 2, y2: D / 2, class: "detail faint"});
        if (W > 40 && D > 14 && item.name) add(group, "text", {x: 0, y: 4, class: "object-name"}, item.name);
        else if (item.name && selected === key) add(group, "text", {x: 0, y: D / 2 + 14, class: "object-name"}, item.name);
      }
      if (selected === key && single) {
        if (!["text", "dimension", "line", "arc"].includes(shape)) {
          add(group, "text", {x: 0, y: -D / 2 - 6, class: "dimension"}, metres(m.w));
          add(group, "text", {x: W / 2 + 6, y: 4, class: "dimension start"}, metres(m.d));
        }
        if (!m.locked) {
          add(group, "rect", {x: W / 2 - 6, y: D / 2 - 6, width: 12, height: 12, class: "handle", "data-handle": key});
          // Rotation handle above the object.
          const top = -Math.max(D, 12) / 2 - 26;
          add(group, "line", {x1: 0, y1: -Math.max(D, 12) / 2, x2: 0, y2: top + 7, class: "rotate-stem"});
          add(group, "circle", {cx: 0, cy: top, r: 7, class: "rotate-handle", "data-rotate": key});
        }
      }
    });
    const rig = overlays.flatMap((item, index) => !item.ghost && ["truss", "pipe", "trusstower"].includes(item.kind) && shown(`o:${index}`) ? [objectMeters(item, room)] : []);
    for (const {x, y, angle, members} of trussJoints(rig.map(planLine), .06)) {
      const size = Math.max(...members.map(index => Math.min(rig[index].w, rig[index].d))) * scale * 1.1, joint = add(svg, "g", {class: "truss-joint", transform: `translate(${x * scale} ${y * scale}) rotate(${angle * 180 / Math.PI})`});
      add(joint, "rect", {x: -size / 2, y: -size / 2, width: size, height: size, rx: 2});
    }
    const pools = add(svg, "g", {class: "pools"});
    fixtures.forEach((fixture, index) => {
      const output = outputs.get(fixture.id);
      const beam = fixtureBeam(fixture, output, room, overlays);
      if (!beam.beam || !output?.level || !shown(`f:${fixture.id}`)) return;
      const rgb = colorOf(output);
      const gradient = add(defs, "radialGradient", {id: `pgb-pool-${index}`});
      add(gradient, "stop", {offset: "0", "stop-color": css(rgb), "stop-opacity": Math.min(0.95, 0.35 + output.level * 0.6)});
      add(gradient, "stop", {offset: "1", "stop-color": css(rgb), "stop-opacity": 0});
      const target = beam.hit ?? [beam.origin[0], 0, beam.origin[2] - 0.8];
      const radius = Math.max(0.35, Math.tan(beam.angle * Math.PI / 360) * beam.reach) * scale;
      add(pools, "ellipse", {cx: (target[0] + room.width / 2) * scale, cy: (target[2] + room.depth / 2) * scale, rx: radius,
        ry: radius * (beam.hit ? Math.min(1.6, 1 / Math.max(0.4, -beam.dir[1])) : 1), fill: `url(#pgb-pool-${index})`});
    });
    const size = Math.max(14, Math.min(22, scale * 0.35));
    host.classList.toggle("is-cabling", Boolean(data.cables && controller.cables && controller.editable));
    host.classList.toggle("is-laying", Boolean(data.cables?.tool));
    if (data.cables) renderCables(data);
    // Lit area of the selected fixtures, computed from height, direction and beam angle (preview only).
    if (options.lit !== false) {
      const lit = fixtures.filter(fixture => chosen.has(`f:${fixture.id}`) && shown(`f:${fixture.id}`)).slice(0, 24);
      if (lit.length) {
        const clip = add(defs, "clipPath", {id: "pgb-room-clip"});
        add(clip, "rect", {x: 0, y: 0, width, height: depth});
        const layer = add(svg, "g", {"clip-path": "url(#pgb-room-clip)", class: "lit-areas"});
        for (const fixture of lit) {
          const area = fixtureLight(fixture, outputs.get(fixture.id), room, overlays, aims)?.area;
          if (area) add(layer, "polygon", {points: area.points.map(([x, y]) => `${((x + room.width / 2) * scale).toFixed(1)},${((y + room.depth / 2) * scale).toFixed(1)}`).join(" "), class: "lit-area"});
        }
      }
    }
    // Computed lines from the fixtures to the selected aiming point (preview, no output).
    for (const aim of aims) {
      if (!shown(`f:${aim.fixture}`) || !shown(`t:${aim.target}`)) continue;
      const fixture = fixtures.find(item => item.id === aim.fixture);
      // Mirrored and fanned heads have their own point instead of the shared one.
      const target = aim.to ?? targets.find(item => item.id === aim.target);
      if (fixture && target) add(svg, "line", {x1: fixture.x / 100 * width, y1: fixture.y / 100 * depth, x2: target.x / 100 * width,
        y2: target.y / 100 * depth, class: "aim-line" + (aim.ok ? "" : " is-unreachable")});
      if (fixture && aim.to) add(svg, "circle", {cx: target.x / 100 * width, cy: target.y / 100 * depth, r: 4, class: "aim-point" + (aim.ok ? "" : " is-unreachable")});
    }
    for (const target of targets) {
      const key = `t:${target.id}`;
      if (!shown(key)) continue;
      const group = add(svg, "g", {class: "aim-target" + layerClass(key), "data-key": key,
        transform: `translate(${target.x / 100 * width} ${target.y / 100 * depth})`});
      add(group, "title", {}, `${target.name} · ${metres(target.z)} Höhe`);
      add(group, "circle", {r: 10});
      add(group, "path", {d: "M-15 0H15M0 -15V15"});
      add(group, "text", {y: -19, class: "label", "data-localized": ""}, target.name);
    }
    fixtures.forEach(fixture => {
      const output = outputs.get(fixture.id);
      const key = `f:${fixture.id}`;
      if (!shown(key)) return;
      const group = add(svg, "g", {class: "fixture" + (output?.level ? " is-on" : "") + layerClass(key), "data-key": key,
        transform: `translate(${fixture.x / 100 * room.width * scale} ${fixture.y / 100 * room.depth * scale})`});
      add(group, "title", {}, `${[fixture.name, headKindNames[fixture.type], `${metres(fixtureHeight(fixture, room, overlays))} Höhe`, fixture.address].filter(Boolean).join(" · ")}`);
      // Moving heads carry more detail and get a larger symbol.
      const bar = isBar(fixture.type);
      const radius = bar ? 9 : isMovingHead(fixture.type) ? size * 1.3 : size;
      const ring = add(group, "circle", {r: radius, ...(bar ? {class: "bar-center"} : {})});
      if (output?.level) group.style.setProperty("--glow", css(colorOf(output)));
      if (isMovingHead(fixture.type)) {
        const head = add(group, "g", {transform: `scale(${radius / 13})`, class: "moving-head"});
        head.innerHTML = movingHeadSymbol({...fixture, direction: output?.head ? fixtureBeam(fixture, output, room, overlays).dir : null});
      }
      else if (hasOwnSymbol(fixture.type)) {
        const direction = fixtureBeam(fixture, output, room, overlays).dir;
        const symbol = add(group, "g", {...(bar ? {} : {transform: `scale(${radius / 13})`}), class: "fixture-symbol"});
        symbol.innerHTML = bar ? barSymbol({length: (fixture.length ?? 1) * scale, segments: fixture.segments, cells: output?.cells, rotation: fixture.rotation || 0,
          thickness: Math.max(9, Math.min(16, scale * 0.12)), color: output?.level ? colorOf(output).map(Math.round) : null, direction}) : spotSymbol({...fixture, direction});
      }
      const icon = isMovingHead(fixture.type) || hasOwnSymbol(fixture.type) ? null : add(group, "g", {transform: `rotate(${fixture.rotation || 0}) translate(${-size * 0.68} ${-size * 0.68}) scale(${size * 1.36 / 24})`, class: "icon"});
      if (icon) icon.innerHTML = fixtureTypeIconPaths[fixture.type] ?? fixtureTypeIconPaths["led-par"];
      // The name of a turned bar stands below its lower end.
      const below = radius + (bar ? Math.abs(barDirection(fixture)[1]) * (fixture.length ?? 1) * scale / 2 : 0);
      add(group, "text", {y: below + 13, class: "label", "data-localized": ""}, fixture.short || fixture.name);
      if (options.addresses && fixture.address) add(group, "text", {y: below + 25, class: "label address"}, fixture.address);
    });
    if (data.cables) renderCableTools(data);
    for (const {axis, at} of data.guides ?? []) {
      add(svg, "line", axis === "x" ? {x1: at * scale, y1: 0, x2: at * scale, y2: depth, class: "guide"} : {x1: 0, y1: at * scale, x2: width, y2: at * scale, class: "guide"});
    }
    if (drag?.frame) {
      const [x1, y1] = drag.start;
      const [x2, y2] = drag.end;
      add(svg, "rect", {x: Math.min(x1, x2) * scale, y: Math.min(y1, y2) * scale, width: Math.abs(x2 - x1) * scale, height: Math.abs(y2 - y1) * scale, class: "frame"});
    }
  }

  /* Cables: lines between the devices. While a cable type is chosen, clicks connect devices. */
  let laying = null, bending = null;
  const cableShift = (type, lane = 0) => lane * 3 + (["dmx", "power", "network", "audio", "video", "usb", "other"].indexOf(type) - .5) * 2.6;
  const flat = (points, shift = 0) => points.map(([x, y], index) => `${index ? "L" : "M"}${(x * scale + shift).toFixed(1)} ${(y * scale + shift).toFixed(1)}`).join("");
  /** The first metres of a line. */
  function cutPath(points, length) {
    const cut = [points[0]];
    let left = length;
    for (let index = 1; index < points.length && left > 0; index++) {
      const [a, b] = [points[index - 1], points[index]], far = Math.hypot(b[0] - a[0], b[1] - a[1]), part = far ? Math.min(1, left / far) : 0;
      cut.push([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]);
      left -= far;
    }
    return cut;
  }
  /** Middle of a device, also while it is being dragged. */
  const middle = ({room, fixtures, overlays}, key) => {
    if (key.startsWith("o:")) { const m = objectMeters(overlays[Number(key.slice(2))], room); return [m.cx, m.cy]; }
    const fixture = fixtures.find(item => `f:${item.id}` === key);
    return [fixture.x / 100 * room.width, fixture.y / 100 * room.depth];
  };
  function renderCables(data) {
    const {cables} = data;
    const layer = add(svg, "g", {class: "cables"});
    for (const lead of cables.loose ?? []) {
      const [x, y] = middle(data, lead.key).map(value => value * scale), out = 13 + lead.index * 9, group = add(layer, "g", {class: "cable is-loose"});
      group.style.setProperty("--cable", lead.color);
      add(group, "title", {}, lead.title);
      add(group, "path", {d: `M${x + out - 6} ${y + 8}c0 9 9 6 9 14`, class: "cable-line"});
      add(group, "circle", {cx: x + out + 3, cy: y + 25, r: 3.4, class: "cable-plug"});
    }
    for (const item of cables.items) {
      const bends = bending?.id === item.id ? bending.points : item.bends, points = [middle(data, item.from), ...bends, middle(data, item.to)], shift = cableShift(item.type, item.lane), d = flat(points, shift);
      const group = add(layer, "g", {class: "cable" + (item.id === cables.selected ? " is-selected" : ""), "data-cable": item.id});
      group.style.setProperty("--cable", item.color);
      add(group, "title", {}, item.title);
      add(group, "path", {d, class: "cable-hit"});
      add(group, "path", {d, class: "cable-shade"});
      // Every stretch shows how it is laid: in a casing (duct, bridge) or with its own dashes.
      points.slice(1).forEach((point, index) => {
        const look = cableWays[item.ways?.[index]], piece = flat([points[index], point], shift);
        if (look?.cover) add(group, "path", {d: piece, class: "cable-casing"});
        add(group, "path", {d: piece, class: "cable-line", ...(look?.dash ? {"stroke-dasharray": look.dash} : {})});
      });
      // The part that is fixed to the device carries a light core.
      for (const [length, way] of [[item.fixed?.from, points], [item.fixed?.to, [...points].reverse()]]) if (length) add(group, "path", {d: flat(cutPath(way, length), shift), class: "cable-fixed"});
      if (!item.label) continue;
      // The name stands in the middle of the longest straight part.
      let best = 0, long = -1;
      for (let index = 1; index < points.length; index++) { const far = Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]); if (far > long) { long = far; best = index; } }
      if (long * scale < 34 && item.id !== cables.selected) continue;
      const x = (points[best][0] + points[best - 1][0]) / 2 * scale + shift, y = (points[best][1] + points[best - 1][1]) / 2 * scale + shift, wide = item.label.length * 6.2 + 8;
      add(group, "rect", {x: x - wide / 2, y: y - 7.5, width: wide, height: 15, rx: 4, class: "cable-tag"});
      add(group, "text", {x, y: y + 3.6, class: "cable-name", "data-localized": ""}, item.label);
    }
  }
  function renderCableTools(data) {
    const {cables} = data;
    const item = !cables.tool && controller.editable && cables.items.find(({id}) => id === cables.selected);
    if (item) {
      const bends = bending?.id === item.id ? bending.points : item.bends, points = [middle(data, item.from), ...bends, middle(data, item.to)], shift = cableShift(item.type, item.lane);
      const group = add(svg, "g", {class: "cable-bends"});
      group.style.setProperty("--cable", item.color);
      for (let index = 1; index < points.length; index++) if (Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]) * scale > 40) {
        add(group, "circle", {cx: (points[index][0] + points[index - 1][0]) / 2 * scale + shift, cy: (points[index][1] + points[index - 1][1]) / 2 * scale + shift, r: 6, class: "cable-new", "data-new-bend": index - 1});
      }
      bends.forEach(([x, y], index) => add(group, "circle", {cx: x * scale + shift, cy: y * scale + shift, r: 7, class: "cable-bend", "data-bend": index}));
    }
    if (laying) {
      const type = cables.tool, start = controller.itemMeters(laying.from), group = add(svg, "g", {class: "cable is-laying"});
      group.style.setProperty("--cable", laying.color);
      add(group, "path", {d: flat([[start.cx, start.cy], ...laying.points, laying.over ? [controller.itemMeters(laying.over).cx, controller.itemMeters(laying.over).cy] : laying.at], cableShift(type)), class: "cable-line"});
      for (const key of [laying.from, laying.over].filter(Boolean)) { const m = controller.itemMeters(key); add(group, "circle", {cx: m.cx * scale, cy: m.cy * scale, r: 20, class: "cable-end"}); }
    }
  }
  const deviceAt = event => document.elementsFromPoint(event.clientX, event.clientY).map(node => node.closest?.("[data-key]")?.dataset.key).find(key => key && controller.cables.can(key)) ?? null;
  const gridPoint = event => {
    const [x, y] = toPoint(event), {grid: size, snap: sticks} = controller.options(), step = event.altKey || sticks === false || !size ? .05 : Math.min(size, .5), {room} = controller.data();
    return [Math.min(room.width, Math.max(0, Math.round(x / step) * step)), Math.min(room.depth, Math.max(0, Math.round(y / step) * step))];
  };
  const stopLaying = () => { if (laying || bending) { laying = null; bending = null; controller.redraw(); } };
  svg.addEventListener("pointerdown", event => {
    const {cables} = controller.data();
    if (!cables || !controller.cables || event.button !== 0 || !controller.editable || event.pointerType === "touch" && !event.isPrimary) return;
    const own = () => { event.stopImmediatePropagation(); event.preventDefault(); svg.focus({preventScroll: true}); };
    if (!cables.tool) {
      const bend = event.target.closest("[data-bend],[data-new-bend]"), line = event.target.closest("[data-cable]");
      const item = cables.items.find(({id}) => id === (bend ? cables.selected : line?.dataset.cable));
      if (!item) return;
      own();
      if (!bend) { controller.cables.choose(item.id); return; }
      const points = item.bends.map(point => [...point]);
      let index = Number(bend.dataset.bend);
      if (bend.dataset.newBend !== undefined) { index = Number(bend.dataset.newBend); points.splice(index, 0, gridPoint(event)); }
      bending = {id: item.id, points, index, pointer: event.pointerId, moved: false, fresh: bend.dataset.newBend !== undefined};
      svg.setPointerCapture(event.pointerId);
      return;
    }
    const key = deviceAt(event);
    if (!laying && !key) return;
    own();
    if (!laying) { laying = {from: key, points: [], at: toPoint(event), over: null, pointer: event.pointerId, down: [event.clientX, event.clientY], color: cables.color}; svg.setPointerCapture(event.pointerId); controller.redraw(); return; }
    if (key && key !== laying.from) { const done = laying; laying = null; controller.cables.connect(done.from, key, done.points); return; }
    if (!key) laying.points.push(gridPoint(event));
    laying.at = toPoint(event);
    controller.redraw();
  });
  svg.addEventListener("pointermove", event => {
    if (bending?.pointer === event.pointerId) {
      event.stopImmediatePropagation();
      bending.points[bending.index] = gridPoint(event);
      bending.moved = true;
      controller.redraw();
      return;
    }
    if (!laying) return;
    if (!controller.data().cables?.tool) { laying = null; return; }
    event.stopImmediatePropagation();
    laying.at = toPoint(event);
    const over = deviceAt(event);
    laying.over = over && over !== laying.from ? over : null;
    if (laying.down && Math.hypot(event.clientX - laying.down[0], event.clientY - laying.down[1]) > 8) laying.dragged = true;
    controller.redraw();
  });
  svg.addEventListener("pointerup", event => {
    if (bending?.pointer === event.pointerId) {
      event.stopImmediatePropagation();
      const done = bending;
      bending = null;
      // A click on a bend removes it.
      if (!done.moved && !done.fresh) done.points.splice(done.index, 1);
      controller.cables.bend(done.id, done.points);
      return;
    }
    if (!laying || laying.pointer !== event.pointerId || !laying.down) return;
    event.stopImmediatePropagation();
    const key = deviceAt(event), dragged = laying.dragged;
    laying.down = null;
    if (!dragged) return;
    if (key && key !== laying.from) { const done = laying; laying = null; controller.cables.connect(done.from, key, done.points); }
    else if (!key) { laying.points.push(gridPoint(event)); controller.redraw(); }
  });
  svg.addEventListener("pointercancel", stopLaying);
  // Two fingers move and zoom the view, also above objects; a started drag is taken back.
  const fingers = new Map();
  let pinch = null;
  const spread = () => { const [a, b] = [...fingers.values()]; return {clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2, distance: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))}; };
  svg.addEventListener("pointerdown", event => {
    if (event.pointerType !== "touch") return;
    if (event.isPrimary) { fingers.clear(); pinch = null; }
    fingers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (fingers.size < 2) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    if (drag) { drag = null; controller.cancel(); }
    if (fingers.size === 2) pinch = spread();
  });
  svg.addEventListener("pointermove", event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (!pinch || fingers.size < 2) return;
    event.stopImmediatePropagation();
    const next = spread();
    const from = svgPoint(pinch), to = svgPoint(next);
    if (from && to) { pan = [pan[0] + from[0] - to[0], pan[1] + from[1] - to[1]]; applyView(); }
    zoomAt(next.distance / pinch.distance, svgPoint(next));
    pinch = next;
  });
  for (const type of ["pointerup", "pointercancel"]) svg.addEventListener(type, event => {
    fingers.delete(event.pointerId);
    if (!pinch) return;
    event.stopImmediatePropagation();
    // The view stays until both fingers are lifted.
    if (!fingers.size) pinch = null;
  });
  svg.addEventListener("pointerdown", event => {
    const empty = event.target === svg || !event.target.closest("[data-key]") || Boolean(event.target.closest(".is-layer-locked"));
    // Shift or the frame tool: draw a selection frame, also across large objects such as pews.
    // Without dragging, it is a click on the item below.
    if (event.button === 0 && controller.editable && (event.shiftKey || controller.options().frame)) {
      svg.focus({preventScroll: true});
      const start = toPoint(event);
      drag = {frame: true, add: event.shiftKey, key: empty ? null : event.target.closest("[data-key]").dataset.key, id: event.pointerId, start, end: start, moved: false};
      svg.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (event.button === 1 || (event.button === 0 && (empty || !controller.editable))) {
      // Empty space (or middle button): pan the view; a click without moving clears the selection.
      drag = {pan: true, id: event.pointerId, start: svgPoint(event), screen: [event.clientX, event.clientY], original: [...pan], moved: false, button: event.button};
      svg.setPointerCapture(event.pointerId);
      return;
    }
    if (!controller.editable || event.button !== 0) return;
    svg.focus({preventScroll: true});
    const rotate = event.target.closest("[data-rotate]");
    const handle = event.target.closest("[data-handle]");
    const target = event.target.closest("[data-key]");
    const key = rotate?.dataset.rotate ?? handle?.dataset.handle ?? target.dataset.key;
    // Dragging one item of a selection moves the whole selection.
    const together = !rotate && !handle && controller.selection().length > 1 && controller.selection().includes(key);
    if (!together) controller.select(key);
    const original = controller.itemMeters(key);
    if (original.locked) return;
    drag = {key, together, start: toPoint(event), resize: Boolean(handle), rotate: Boolean(rotate), id: event.pointerId, original, moved: false,
      move: rotate || handle ? null : controller.beginMove(key)};
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.pan) {
      const point = svgPoint(event);
      if (!point || !drag.start) return;
      // Moving the view shifts the CTM, so compare in screen pixels converted with the current zoom.
      const dx = event.clientX - drag.screen[0];
      const dy = (event.clientY - drag.screen[1]);
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      const pixel = (base[2] / zoom) / (svg.clientWidth || 800);
      pan = [drag.original[0] - dx * pixel, drag.original[1] - dy * pixel];
      applyView();
      return;
    }
    if (drag.frame) {
      drag.end = toPoint(event);
      drag.moved ||= Math.hypot(drag.end[0] - drag.start[0], drag.end[1] - drag.start[1]) * scale >= 4;
      controller.redraw();
      return;
    }
    const [x, y] = toPoint(event);
    const snap = value => event.altKey ? value : Math.round(value * 10) / 10;
    const dx = x - drag.start[0];
    const dy = y - drag.start[1];
    if (!drag.moved && Math.hypot(dx, dy) * scale < 3) return;
    drag.moved = true;
    const o = drag.original;
    if (drag.rotate) {
      let angle = Math.atan2(x - o.cx, -(y - o.cy)) * 180 / Math.PI;
      angle = event.altKey ? Math.round(angle) : Math.round(angle / 15) * 15;
      controller.preview(drag.key, {rotation: ((angle % 360) + 360) % 360});
      return;
    }
    // The size follows the raster, too (both sides move, so the edges lie on half steps at the finest).
    const {grid: size, snap: sticks} = controller.options(), sized = value => event.altKey ? value : sticks === false || !size ? snap(value) : Math.round(value / size) * size;
    if (drag.resize) controller.preview(drag.key, {w: Math.max(0.1, sized(o.w + dx * 2)), d: Math.max(0.1, sized(o.d + dy * 2))});
    // The tolerance of the alignment guides is constant on screen.
    else controller.moveBy(drag.move, dx, dy, {free: event.altKey, tolerance: 7 * (base[2] / zoom) / (svg.clientWidth || 800) / scale});
  });
  const finish = event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.pan) { if (!drag.moved && drag.button === 0) controller.select(null); drag = null; return; }
    const done = drag;
    drag = null;
    if (done.frame) {
      if (event.type === "pointercancel") controller.redraw();
      else if (!done.moved && done.key) (done.add ? controller.toggle : controller.select)(done.key);
      else controller.selectFrame(done.moved ? [done.start, done.end] : null, done.add);
      return;
    }
    if (!done.moved) { if (done.together) controller.select(done.key); return; }
    if (event.type === "pointercancel") controller.cancel();
    else if (done.move) controller.commitMove();
    else controller.commit(done.key);
  };
  svg.addEventListener("pointerup", finish);
  svg.addEventListener("pointercancel", finish);
  svg.addEventListener("wheel", event => {
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 1.15 : 1 / 1.15, svgPoint(event));
  }, {passive: false});
  svg.addEventListener("dblclick", event => { if (!event.target.closest("[data-key]")) { zoom = 1; pan = [0, 0]; applyView(); } });
  svg.addEventListener("keydown", event => {
    if (event.key === "Escape" && (laying || bending)) { event.preventDefault(); event.stopPropagation(); stopLaying(); return; }
    if (event.key === "Backspace" && laying?.points.length) { event.preventDefault(); laying.points.pop(); controller.redraw(); return; }
    if ((event.key === "+" || event.key === "=") && !event.metaKey && !event.ctrlKey) { event.preventDefault(); zoomAt(1.25); return; }
    if (event.key === "-" && !event.metaKey && !event.ctrlKey) { event.preventDefault(); zoomAt(0.8); return; }
    if (event.key === "0" && !event.metaKey && !event.ctrlKey) { event.preventDefault(); zoom = 1; pan = [0, 0]; applyView(); return; }
    controller.key(event);
  });
  return {render, resize() {}, destroy() { svg.remove(); },
    view(action) {
      if (action === "in") zoomAt(1.25);
      else if (action === "out") zoomAt(0.8);
      else { zoom = 1; pan = [0, 0]; applyView(); }
    }};
}

/* ---------- 3D: perspective view ---------- */
async function perspectiveView(host, controller) {
  const THREE = await import("./three.mjs");
  const canvas = document.createElement("canvas");
  canvas.className = "pgb-stage-3d";
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "3D-Ansicht des Raums. Ziehen zum Drehen, Mausrad zum Zoomen, Doppelklick setzt die Ansicht zurück.");
  host.append(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: false}); }
  catch { canvas.remove(); throw Error("Die 3D-Ansicht braucht WebGL. Dieser Computer oder Browser unterstützt es nicht."); }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d12);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  let room = normalizeRoom();
  const home = () => ({yaw: 0.35, pitch: 0.62, distance: Math.max(room.width, room.depth) * 1.2 + 4});
  let view = home();
  let roomKey = "";
  const target = new THREE.Vector3(0, 1.4, 0);
  scene.add(new THREE.HemisphereLight(0xa0b0d0, 0x202028, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(-4, 12, 10);
  scene.add(sun);
  const shell = new THREE.Group();
  const dynamic = new THREE.Group();
  scene.add(shell, dynamic);
  const disposables = [];
  const keep = item => { disposables.push(item); return item; };
  let frame = 0;
  let last = null;

  const poolCanvas = document.createElement("canvas");
  poolCanvas.width = poolCanvas.height = 128;
  const poolContext = poolCanvas.getContext("2d");
  const poolGradient = poolContext.createRadialGradient(64, 64, 0, 64, 64, 64);
  poolGradient.addColorStop(0, "rgba(255,255,255,1)");
  poolGradient.addColorStop(0.55, "rgba(255,255,255,0.55)");
  poolGradient.addColorStop(1, "rgba(255,255,255,0)");
  poolContext.fillStyle = poolGradient;
  poolContext.fillRect(0, 0, 128, 128);
  const poolTexture = keep(new THREE.CanvasTexture(poolCanvas));
  const materials = {
    body: keep(new THREE.MeshStandardMaterial({color: 0x5a616b, roughness: 0.5, metalness: 0.3})),
    bodySelected: keep(new THREE.MeshStandardMaterial({color: 0x4fb3ff, roughness: 0.5})),
    trussLine: keep(new THREE.LineBasicMaterial({color: 0x9aa3ad})),
    truss: keep(new THREE.MeshStandardMaterial({color: 0x4b525b, metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.35})),
    wall: keep(new THREE.MeshStandardMaterial({color: 0x454a53, roughness: 1})),
    wallCut: keep(new THREE.MeshStandardMaterial({color: 0x454a53, roughness: 1, transparent: true, opacity: 0.12, depthWrite: false})),
    stage: keep(new THREE.MeshStandardMaterial({color: 0x59606a, roughness: 0.9})),
    model: keep(new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.75, side: THREE.DoubleSide})),
    window: keep(new THREE.MeshStandardMaterial({color: 0xaeb4bd, roughness: 0.3, transparent: true, opacity: 0.45})),
    // Every object has one colour. All kinds share this one until a colour is chosen.
    box: keep(new THREE.MeshStandardMaterial({color: plainColor, roughness: 0.75, side: THREE.DoubleSide})),
    area: keep(new THREE.MeshBasicMaterial({color: 0x4fb3ff, transparent: true, opacity: 0.18, depthWrite: false})),
    selected: keep(new THREE.LineBasicMaterial({color: 0x4fb3ff})),
    litArea: keep(new THREE.LineBasicMaterial({color: 0xffd27a, depthTest: false})),
    outside: keep(new THREE.MeshStandardMaterial({color: 0x15171b, roughness: 1})),
    outline: keep(new THREE.LineBasicMaterial({color: 0x3c4450, transparent: true, opacity: 0.6}))
  };

  function clear(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse?.(item => { if (!item.geometry?.userData.kept) item.geometry?.dispose(); if (item.material && !disposables.includes(item.material)) item.material.dispose?.(); });
    }
  }
  function buildShell() {
    clear(shell);
    const floorMaterial = new THREE.MeshStandardMaterial({color: 0x2c2f35, roughness: 0.95});
    if (room.background?.src) {
      const image = new Image();
      image.onload = () => {
        const texture = new THREE.CanvasTexture(image);
        texture.colorSpace = THREE.SRGBColorSpace;
        floorMaterial.map = texture;
        floorMaterial.color = new THREE.Color(0x8c8c8c);
        floorMaterial.needsUpdate = true;
        request();
      };
      image.src = room.background.src;
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(room.width, room.depth), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    shell.add(floor);
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(room.width + 40, room.depth + 40), materials.outside);
    outside.rotation.x = -Math.PI / 2;
    outside.position.y = -0.01;
    shell.add(outside);
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(room.width, room.height, room.depth)), materials.outline);
    outline.position.y = room.height / 2;
    shell.add(outline);
  }

  function place() {
    const {yaw, pitch, distance} = view;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * distance, target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(target);
  }
  // Walls between the camera and the room are see-through (doll's house view).
  function cutAway() {
    const toCamera = new THREE.Vector3().subVectors(camera.position, target).setY(0).normalize();
    dynamic.traverse(node => {
      if (!node.userData.wall) return;
      const center = new THREE.Vector3();
      node.getWorldPosition(center);
      const offset = new THREE.Vector3(center.x - target.x, 0, center.z - target.z);
      const near = offset.length() > 0.5 && offset.normalize().dot(toCamera) > 0.35;
      node.material = near ? materials.wallCut : materials.wall;
    });
  }
  function draw() { frame = 0; place(); cutAway(); renderer.render(scene, camera); }
  const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function resize() {
    const width = host.clientWidth || 800;
    // data-fill: the page gives the view a height of its own.
    const height = host.dataset.fill !== undefined && host.clientHeight ? host.clientHeight : Math.max(320, Math.round(width * 0.58));
    renderer.setSize(width, height, false);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    request();
  }

  const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d)), material);
  // Text drawn into a texture, shown as a flat label (always readable from the camera).
  function textSprite(text, height, color = "#ffffff") {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const font = 64;
    context.font = `600 ${font}px system-ui, sans-serif`;
    const width = Math.max(8, Math.ceil(context.measureText(text).width) + 24);
    canvas.width = width;
    canvas.height = font + 24;
    context.font = `600 ${font}px system-ui, sans-serif`;
    context.fillStyle = "rgba(10,12,16,0.55)";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = color;
    context.textBaseline = "middle";
    context.fillText(text, 12, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: texture, depthTest: false, transparent: true}));
    sprite.scale.set(height * canvas.width / canvas.height, height, 1);
    sprite.renderOrder = 10;
    sprite.material.addEventListener?.("dispose", () => texture.dispose());
    return sprite;
  }

  function objectMesh(item) {
    const m = objectMeters(item, room);
    const info = objectKinds[item.kind] ?? objectKinds.box;
    const group = new THREE.Group();
    const add = (mesh, y) => { mesh.position.y = y; group.add(mesh); return mesh; };
    let material = materials[info.material] ?? materials.box;
    if (m.color) material = new THREE.MeshStandardMaterial({color: new THREE.Color(m.color), roughness: 0.8,
      ...(info.material === "area" ? {transparent: true, opacity: 0.25, depthWrite: false} : {})});
    const cylinder = (radius, height, mat = material, segments = 20) => new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, Math.max(0.01, height), segments), mat);
    const top = m.z + m.h;
    const body = info.model ?? roomBodies[item.kind];
    if (body) {
      const [w, h, d] = modelSizes[body], mesh = add(new THREE.Mesh(modelGeometry(THREE, body, m.color), materials.model), m.z);
      mesh.scale.set(m.w / w, m.h / h, m.d / d);
      // A stage monitor plays towards the people on the stage.
      if (item.kind === "wedge") mesh.rotation.y = Math.PI;
    } else switch (info.shape) {
      case "prop": {
        for (const part of info.parts) {
          const footprint = propFootprintPart(part,m.w,m.d);
          const geometry = part.type === "cylinder" ? new THREE.CylinderGeometry(.5,.5,1,16)
            : part.type === "sphere" ? new THREE.SphereGeometry(.5,12,8) : new THREE.BoxGeometry(1,1,1);
          const mesh = add(new THREE.Mesh(geometry,material),m.z+part.y*m.h);
          mesh.scale.set(footprint.w,part.h*m.h,footprint.d);
          mesh.position.x = footprint.x;
          mesh.position.z = footprint.z;
          mesh.rotation.y = -footprint.angle;
        }
        break;
      }
      case "truss": {
        const mesh = add(box(m.w, m.h, m.d, materials.truss), m.z + m.h / 2);
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), materials.trussLine));
        break;
      }
      case "wall": add(box(m.w, m.h, m.d, m.color ? material : materials.wall), m.z + m.h / 2).userData.wall = true; break;
      case "steps": {
        const count = Math.max(2, Math.min(16, Math.round(m.h / 0.17)));
        for (let step = 0; step < count; step++) {
          const depth = m.d * (count - step) / count;
          const mesh = add(box(m.w, m.h * (step + 1) / count, depth, material), m.z + m.h * (step + 1) / count / 2);
          mesh.position.z = -m.d / 2 + depth / 2;
        }
        break;
      }
      case "ramp": {
        const length = Math.hypot(m.d, m.h);
        const slab = add(box(m.w, 0.05, length, material), m.z + m.h / 2);
        slab.rotation.x = Math.atan2(m.h, m.d);
        break;
      }
      case "cylinder": add(cylinder(Math.min(m.w, m.d) / 2, m.h), m.z + m.h / 2).scale.set(m.w / Math.min(m.w, m.d), 1, m.d / Math.min(m.w, m.d)); break;
      case "cylinderX": {
        const pipe = add(cylinder(Math.max(0.025, m.d / 2), m.w, material, 10), m.z + m.h / 2);
        pipe.rotation.z = Math.PI / 2;
        break;
      }
      case "balcony": {
        add(box(m.w, m.h, m.d, material), m.z + m.h / 2);
        const rail = add(box(m.w, 1, 0.08, material), m.z + m.h + 0.5);
        rail.position.z = -m.d / 2;
        for (const side of [-1, 1]) {
          const post = add(box(0.3, m.z, 0.3, material), m.z / 2);
          post.position.set(side * (m.w / 2 - 0.3), m.z / 2, -m.d / 2 + 0.3);
        }
        break;
      }
      case "railing": {
        add(box(m.w, 0.05, Math.max(0.04, m.d), material), top);
        add(box(m.w, 0.03, Math.max(0.03, m.d), material), m.z + m.h * 0.5);
        for (let x = -m.w / 2; x <= m.w / 2 + 0.01; x += Math.max(0.5, m.w / Math.ceil(m.w / 1.2))) add(box(0.04, m.h, 0.04, material), m.z + m.h / 2).position.x = x;
        break;
      }
      case "pews":
        for (let row = 0.45; row < m.d - 0.2; row += 0.9) {
          const seat = add(box(m.w, 0.45, 0.45, material), m.z + 0.225);
          seat.position.z = -m.d / 2 + row;
          const back = add(box(m.w, Math.max(0.1, m.h - 0.45), 0.08, material), m.z + 0.45 + Math.max(0.1, m.h - 0.45) / 2);
          back.position.z = -m.d / 2 + row + 0.22;
        }
        break;
      case "chairs": {
        const rows = Math.max(1, Math.floor(m.d / 0.9 + 0.01));
        const cols = Math.max(1, Math.floor(m.w / 0.55 + 0.01));
        const pitchX = m.w / cols;
        const pitchZ = m.d / rows;
        if (rows * cols > 400) { add(box(m.w, 0.45, m.d, material), m.z + 0.225); break; }
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const x = -m.w / 2 + pitchX * (c + 0.5);
          const z = -m.d / 2 + pitchZ * (r + 0.5);
          const seat = add(box(0.45, 0.05, 0.42, material), m.z + 0.45);
          seat.position.set(x, m.z + 0.45, z);
          const back = add(box(0.45, Math.max(0.1, m.h - 0.45), 0.04, material), m.z + 0.45 + Math.max(0.1, m.h - 0.45) / 2);
          back.position.set(x, back.position.y, z + 0.2);
          for (const [lx, lz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) {
            const leg = add(box(0.03, 0.45, 0.03, material), m.z + 0.225);
            leg.position.set(x + lx, leg.position.y, z + lz);
          }
        }
        break;
      }
      case "speaker": {
        const cabinet = add(box(m.w, m.h, m.d, material), m.z + m.h / 2);
        const cone = new THREE.Mesh(new THREE.CircleGeometry(Math.min(m.w, m.h) * 0.32, 24), material);
        cone.position.z = m.d / 2 + 0.005;
        cabinet.add(cone);
        break;
      }
      case "camera": {
        add(cylinder(0.03, m.h - 0.25, material, 8), m.z + (m.h - 0.25) / 2);
        add(box(0.25, 0.22, 0.4, material), m.z + m.h - 0.11);
        break;
      }
      case "stand": {
        add(cylinder(0.03, m.h, material, 8), m.z + m.h / 2);
        add(box(Math.max(0.4, m.w), 0.04, 0.04, material), top);
        for (let leg = 0; leg < 3; leg++) {
          const foot = add(box(0.03, 0.03, Math.max(0.3, m.d / 2), material), m.z + 0.05);
          foot.rotation.y = leg * Math.PI * 2 / 3;
          foot.position.set(Math.sin(leg * Math.PI * 2 / 3) * m.d / 4, m.z + 0.05, Math.cos(leg * Math.PI * 2 / 3) * m.d / 4);
        }
        break;
      }
      case "curtain": {
        const folds = Math.max(2, Math.round(m.w / 0.3));
        for (let fold = 0; fold < folds; fold++) {
          const panel = add(box(m.w / folds * 1.05, m.h, Math.max(0.02, m.d * 0.3), material), m.z + m.h / 2);
          panel.position.x = -m.w / 2 + m.w / folds * (fold + 0.5);
          panel.position.z = (fold % 2 ? 1 : -1) * m.d * 0.3;
        }
        break;
      }
      case "cross": {
        add(box(Math.max(0.08, m.w * 0.14), m.h, Math.max(0.06, m.d), material), m.z + m.h / 2);
        add(box(m.w, Math.max(0.08, m.w * 0.14), Math.max(0.06, m.d), material), m.z + m.h * 0.7);
        break;
      }
      case "font": {
        add(cylinder(Math.min(m.w, m.d) * 0.18, m.h * 0.8), m.z + m.h * 0.4);
        add(cylinder(Math.min(m.w, m.d) / 2, m.h * 0.2), m.z + m.h * 0.9);
        break;
      }
      case "candle": {
        add(cylinder(0.04, m.h, material, 10), m.z + m.h / 2);
        add(cylinder(0.035, 0.25, material, 10), top + 0.125);
        add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), material), top + 0.28);
        break;
      }
      case "organ": {
        add(box(m.w, m.h * 0.45, m.d, material), m.z + m.h * 0.225);
        const pipes = Math.max(3, Math.min(40, Math.round(m.w / 0.18)));
        for (let pipe = 0; pipe < pipes; pipe++) {
          const height = m.h * (0.35 + 0.55 * (1 - Math.abs(pipe - (pipes - 1) / 2) / ((pipes - 1) / 2 || 1)));
          const mesh = add(cylinder(0.06, height, material, 10), m.z + m.h * 0.45 + height / 2);
          mesh.position.x = -m.w / 2 + m.w / pipes * (pipe + 0.5);
          mesh.position.z = m.d / 4;
        }
        break;
      }
      case "tree": {
        add(cylinder(Math.min(m.w, m.d) * 0.06, m.h * 0.2, material, 8), m.z + m.h * 0.1);
        const cone = add(new THREE.Mesh(new THREE.ConeGeometry(Math.min(m.w, m.d) / 2, m.h * 0.82, 18), material), m.z + m.h * 0.2 + m.h * 0.41);
        cone.castShadow = false;
        break;
      }
      case "plant": {
        add(cylinder(Math.min(m.w, m.d) * 0.22, m.h * 0.3, material, 12), m.z + m.h * 0.15);
        add(new THREE.Mesh(new THREE.SphereGeometry(Math.min(m.w, m.d) / 2, 16, 12), material), m.z + m.h * 0.3 + Math.min(m.w, m.d) / 2 * 0.9);
        break;
      }
      case "person": {
        // Legs, trunk with arms, neck and head in the proportions of a grown-up.
        const part = (top, bottom, high, x, y, turn = 0) => { const mesh = add(new THREE.Mesh(new THREE.CylinderGeometry(m.w * top, m.w * bottom, m.h * high, 14), material), m.z + m.h * y); mesh.position.x = m.w * x; mesh.rotation.z = turn; return mesh; };
        for (const side of [-1, 1]) { part(.15, .11, .47, side * .17, .235); part(.09, .075, .36, side * .46, .63, side * .13); }
        part(.36, .27, .35, 0, .645).scale.z = .62;
        part(.09, .1, .06, 0, .84);
        add(new THREE.Mesh(new THREE.SphereGeometry(m.h * 0.068, 16, 12), material), m.z + m.h * 0.925).scale.y = 1.2;
        break;
      }
      case "flat": add(box(m.w, Math.max(0.01, Math.min(m.h, 0.05)), m.d, material), m.z + 0.012); break;
      case "text": {
        const sprite = textSprite(item.text || "Text", Math.max(0.15, m.size), m.color ?? "#ffffff");
        add(sprite, Math.max(m.z, 0) + Math.max(0.15, m.size) / 2 + 0.05);
        break;
      }
      case "line": case "arc": {
        const lineMaterial = new THREE.MeshBasicMaterial({color: new THREE.Color(m.color ?? "#c9d1db")});
        const points = info.shape === "line" ? [[-m.w / 2, 0], [m.w / 2, 0]] : arcPoints(m, 12);
        for (let index = 1; index < points.length; index++) {
          const [ax, az] = points[index - 1];
          const [bx, bz] = points[index];
          const segment = add(box(Math.hypot(bx - ax, bz - az) + 0.02, 0.02, 0.06, lineMaterial), m.z + 0.02);
          segment.position.x = (ax + bx) / 2;
          segment.position.z = (az + bz) / 2;
          segment.rotation.y = -Math.atan2(bz - az, bx - ax);
        }
        break;
      }
      case "dimension": {
        const line = add(box(m.w, 0.02, 0.03, new THREE.MeshBasicMaterial({color: new THREE.Color(m.color ?? "#ffd166")})), m.z + 0.03);
        for (const x of [-m.w / 2, m.w / 2]) { const tick = add(box(0.03, 0.02, 0.3, line.material), m.z + 0.03); tick.position.x = x; }
        add(textSprite(dimensionLabel(item, room), 0.3, m.color ?? "#ffd166"), m.z + 0.3);
        break;
      }
      default: add(box(m.w, m.h, m.d, material), m.z + m.h / 2);
    }
    group.position.set(m.cx - room.width / 2, 0, m.cy - room.depth / 2);
    group.rotation.y = -m.rotation * Math.PI / 180;
    return group;
  }

  function render(data) {
    last = data;
    room = data.room;
    const nextKey = JSON.stringify([room.width, room.depth, room.height, room.background?.src?.length ?? 0]);
    if (nextKey !== roomKey) { roomKey = nextKey; buildShell(); view = home(); }
    clear(dynamic);
    data.overlays.forEach((item, index) => {
      if (item.hidden3d || item.ghost || controller.layer(`o:${index}`).hidden) return;
      const group = objectMesh(item);
      if (!controller.layer(`o:${index}`).locked) group.userData.key = `o:${index}`;
      if (data.selected === `o:${index}`) {
        const m = objectMeters(item, room);
        const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(m.w + 0.08, Math.max(0.1, m.h) + 0.08, m.d + 0.08)), materials.selected);
        outline.position.y = m.z + m.h / 2;
        group.add(outline);
      }
      dynamic.add(group);
    });
    for (const fixture of data.fixtures) {
      const layer = controller.layer(`f:${fixture.id}`);
      if (layer.hidden) continue;
      const output = data.outputs.get(fixture.id);
      const beam = fixtureBeam(fixture, output, room, data.overlays);
      const group = new THREE.Group();
      if (!layer.locked) group.userData.key = `f:${fixture.id}`;
      group.position.set(...beam.origin);
      const picked = data.selected === `f:${fixture.id}` || controller.selection().includes(`f:${fixture.id}`);
      const material = picked ? materials.bodySelected : materials.body;
      const level = output?.level ?? 0;
      const color = new THREE.Color(...colorOf(output).map(value => value / 255));
      const aim = new THREE.Vector3(...beam.dir);
      const bar = isBar(fixture.type);
      let body;
      if (bar) {
        // Bars: true length, one light field per segment of the DMX mode.
        const length = fixture.length ?? 1;
        const count = Math.max(1, fixture.segments || 0);
        body = new THREE.Mesh(new THREE.BoxGeometry(length, 0.1, 0.1), material);
        for (let index = 0; index < count; index++) {
          const cell = output?.cells ? output.cells[index] : level ? colorOf(output) : null;
          const lit = cell?.some(value => value > 3);
          const field = new THREE.Mesh(new THREE.PlaneGeometry(length / count * 0.88, 0.075), new THREE.MeshBasicMaterial({color: lit ? new THREE.Color(...cell.map(value => value / 255)) : new THREE.Color(0x30343a)}));
          field.position.set(-length / 2 + length / count * (index + 0.5), -0.051, 0);
          field.rotation.x = Math.PI / 2;
          body.add(field);
        }
        const [right, front] = barDirection(fixture);
        const along = new THREE.Vector3(right, 0, front);
        const up = aim.clone().negate();
        along.addScaledVector(up, -along.dot(up)).normalize();
        body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, new THREE.Vector3().crossVectors(along, up)));
      } else {
        const long = fixture.type === "profile-spot" || fixture.type === "followspot";
        const height = long ? 0.62 : 0.36;
        body = new THREE.Mesh(new THREE.CylinderGeometry(long ? 0.12 : 0.16, long ? 0.11 : 0.2, height, 16), material);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(long ? 0.09 : 0.14, 20), new THREE.MeshBasicMaterial({color: level ? color : new THREE.Color(0x30343a)}));
        lens.position.y = -height / 2 - 0.001;
        lens.rotation.x = Math.PI / 2;
        body.add(lens);
        body.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aim);
      }
      // Selected fixtures show their lit area even when they are dark.
      const area = picked && data.options?.lit !== false ? fixtureLight(fixture, output, room, data.overlays, data.aims)?.area : null;
      if (area) {
        const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(area.points.map(([x, z]) => new THREE.Vector3(x, 0.03, z))), materials.litArea);
        outline.renderOrder = 5;
        outline.raycast = () => {};
        dynamic.add(outline);
      }
      group.add(body);
      if (beam.beam && level > 0.01) {
        const radius = Math.tan(beam.angle * Math.PI / 360) * beam.reach;
        const coneGeometry = new THREE.CylinderGeometry(0.07, Math.max(0.09, radius), beam.reach, 32, 1, true);
        coneGeometry.translate(0, -beam.reach / 2, 0);
        const cone = new THREE.Mesh(coneGeometry, new THREE.ShaderMaterial({...beamShader, uniforms: {color: {value: new THREE.Color(color)}, level: {value: 0.08 + level * 0.75}, fade: {value: beam.hit ? 0.06 : 0.75}}, transparent: true,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide}));
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aim);
        cone.raycast = () => {};
        group.add(cone);
        if (beam.hit) {
          const pool = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.4, radius * 2.4), Math.max(0.4, radius * 2.4)), new THREE.MeshBasicMaterial({color,
            map: poolTexture, transparent: true, opacity: 0.15 + level * 0.45, blending: THREE.AdditiveBlending, depthWrite: false}));
          pool.rotation.x = -Math.PI / 2;
          pool.scale.set(1, Math.min(1.8, 1 / Math.max(0.45, -beam.dir[1])), 1);
          pool.rotation.z = -Math.atan2(beam.dir[0], beam.dir[2]);
          pool.position.set(beam.hit[0], 0.02, beam.hit[2]);
          pool.raycast = () => {};
          dynamic.add(pool);
        }
      }
      dynamic.add(group);
    }
    for (const item of data.cables?.items ?? []) {
      const chosen = item.id === data.cables.selected, wire = new THREE.MeshStandardMaterial({color: new THREE.Color(item.color), emissive: new THREE.Color(item.color), emissiveIntensity: chosen ? .9 : .35, roughness: .6});
      const way = item.path.map(([x, y, z]) => new THREE.Vector3(x - room.width / 2, Math.max(.02, z), y - room.depth / 2)).filter((point, index, all) => !index || point.distanceTo(all[index - 1]) > .001);
      for (let index = 1; index < way.length; index++) {
        const long = way[index].distanceTo(way[index - 1]), piece = new THREE.Mesh(new THREE.CylinderGeometry(chosen ? .035 : .02, chosen ? .035 : .02, long + .02, 8), wire);
        piece.position.lerpVectors(way[index - 1], way[index], .5);
        piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way[index].clone().sub(way[index - 1]).normalize());
        piece.raycast = () => {};
        dynamic.add(piece);
      }
    }
    for (const target of data.targets ?? []) {
      const key = `t:${target.id}`;
      if (controller.layer(key).hidden) continue;
      const mark = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({color: data.selected === key ? 0x4fb3ff : 0xffb347}));
      if (!controller.layer(key).locked) mark.userData.key = key;
      const [x, z] = toWorld(room, target.x, target.y);
      mark.position.set(x, target.z, z);
      dynamic.add(mark);
    }
    request();
  }

  // Pointer: on an object or fixture (when editable) it moves it across the floor; elsewhere it orbits.
  const pointers = new Map();
  const raycaster = new THREE.Raycaster();
  let pinch = 0;
  let drag = null;
  const ray = event => {
    const bounds = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1), camera);
    return raycaster.ray;
  };
  const floorPoint = (event, height) => {
    const {origin, direction} = ray(event);
    if (Math.abs(direction.y) < 1e-4) return null;
    const t = (height - origin.y) / direction.y;
    return t > 0 ? [origin.x + direction.x * t + room.width / 2, origin.z + direction.z * t + room.depth / 2] : null;
  };
  const keyOf = node => { while (node && !node.userData.key) node = node.parent; return node?.userData.key ?? null; };
  canvas.addEventListener("pointerdown", event => {
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = null; return; }
    if (!controller.editable || event.button !== 0) return;
    canvas.focus({preventScroll: true});
    ray(event);
    const key = raycaster.intersectObjects(dynamic.children, true).map(item => keyOf(item.object)).find(Boolean);
    if (!key) return;
    controller.select(key);
    if (controller.itemMeters(key).locked) return;
    const start = floorPoint(event, 0);
    if (start) drag = {key, start, original: controller.itemMeters(key), moved: false, id: event.pointerId};
  });
  canvas.addEventListener("pointermove", event => {
    const lastPoint = pointers.get(event.pointerId);
    if (!lastPoint) return;
    const next = {x: event.clientX, y: event.clientY};
    pointers.set(event.pointerId, next);
    if (drag?.id === event.pointerId) {
      const point = floorPoint(event, 0);
      if (!point) return;
      const {grid: size, snap: sticks} = controller.options(), step = sticks === false || !size ? .1 : size;
      const snap = value => event.altKey ? value : Math.round(value / step) * step;
      drag.moved = true;
      controller.preview(drag.key, {cx: snap(drag.original.cx + point[0] - drag.start[0]), cy: snap(drag.original.cy + point[1] - drag.start[1])});
      return;
    }
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) view.distance = Math.min(250, Math.max(3, view.distance * pinch / distance));
      pinch = distance;
    } else {
      view.yaw -= (next.x - lastPoint.x) * 0.006;
      view.pitch = Math.min(1.5, Math.max(0.05, view.pitch + (next.y - lastPoint.y) * 0.005));
    }
    request();
  });
  const release = event => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (drag?.id === event.pointerId) { if (drag.moved) controller.commit(drag.key); drag = null; }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    view.distance = Math.min(250, Math.max(3, view.distance * (1 + Math.sign(event.deltaY) * 0.08)));
    request();
  }, {passive: false});
  canvas.addEventListener("dblclick", () => { view = home(); request(); });
  const presets = {
    home: () => home(),
    front: () => ({yaw: 0, pitch: 0.18, distance: Math.max(room.width, room.height) * 1.25 + 3}),
    top: () => ({yaw: 0, pitch: 1.5, distance: Math.max(room.width, room.depth) * 1.3 + 2}),
    side: () => ({yaw: Math.PI / 2, pitch: 0.22, distance: Math.max(room.depth, room.height) * 1.3 + 3}),
    back: () => ({yaw: Math.PI, pitch: 0.35, distance: Math.max(room.width, room.depth) * 1.2 + 3})
  };
  canvas.addEventListener("keydown", event => controller.key(event));
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  return {
    render,
    resize,
    view(action) {
      if (action === "in") view.distance = Math.max(3, view.distance * 0.8);
      else if (action === "out") view.distance = Math.min(250, view.distance * 1.25);
      else if (presets[action]) { view = presets[action](); target.set(0, action === "top" ? 0 : 1.4, 0); }
      else view = home();
      request();
    },
    snapshot() { draw(); return canvas.toDataURL("image/png"); },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clear(dynamic);
      clear(shell);
      for (const item of disposables) item.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
}

/**
 * host: container. setMode("2d" | "front" | "3d" | null). update({room, fixtures, overlays, outputs, targets, aims, options, selected}).
 * With editable: true (or a function that returns true) objects and fixtures can be selected and
 * dragged; onSelect(key, keys), onChange(key, metres) and onMove([{key, cx, cy}]) report it (key "o:<index>" for objects, "f:<fixture id>" for fixtures, "t:<target id>" for aiming points).
 */
export function createStageView(host, {onError, editable = false, onSelect, onChange, onMove, onKey, cables = null} = {}) {
  let mode = null;
  let renderer = null;
  let last = {room: normalizeRoom(), fixtures: [], overlays: [], outputs: new Map(), targets: [], aims: [], options: {}, selected: null};
  let preview = null;
  let pending = Promise.resolve();

  const applyValues = (data, key, values) => {
    const type = key.slice(0, 1);
    const id = key.slice(2);
    if (type === "o") {
      const index = Number(id);
      const changed = objectFromMeters({...objectMeters(data.overlays[index], data.room), ...values}, data.room);
      return {...data, overlays: data.overlays.map((entry, position) => position === index && changed ? {...changed, ...(entry.z !== undefined ? {z: entry.z} : {}),
        ...(entry.h !== undefined ? {h: entry.h} : {}), rotation: changed.rotation} : entry)};
    }
    const {cx, cy, z} = values;
    const list = type === "t" ? "targets" : "fixtures";
    return {...data, [list]: data[list].map(item => item.id === id ? {...item,
      ...(cx === undefined ? {} : {x: Math.min(100, Math.max(0, cx / data.room.width * 100))}),
      ...(cy === undefined ? {} : {y: Math.min(100, Math.max(0, cy / data.room.depth * 100))}), ...(z === undefined ? {} : {z})} : item)};
  };
  const merged = () => !preview ? last : preview.moves
    ? {...preview.moves.reduce((data, {key, ...values}) => applyValues(data, key, values), last), guides: preview.guides}
    : applyValues(last, preview.key, preview.values);
  const selection = () => last.selection?.includes(last.selected) ? last.selection : last.selected ? [last.selected] : [];
  const layer = key => last.options.layers?.[layerOf(key, last.overlays)] ?? {};
  const reachable = key => !layer(key).hidden && !layer(key).locked;
  const itemMeters = key => {
    if (key.startsWith("o:")) return objectMeters(last.overlays[Number(key.slice(2))], last.room);
    const target = key.startsWith("t:") && last.targets.find(item => `t:${item.id}` === key);
    const fixture = target || last.fixtures.find(item => `f:${item.id}` === key);
    return {cx: fixture.x / 100 * last.room.width, cy: fixture.y / 100 * last.room.depth, z: target ? target.z : fixtureHeight(fixture, last.room, last.overlays)};
  };
  const allKeys = () => [...last.overlays.map((_, index) => `o:${index}`), ...last.targets.map(item => `t:${item.id}`), ...last.fixtures.map(item => `f:${item.id}`)];
  const withKey = key => ({...itemMeters(key), key});
  function setSelection(keys, primary = keys.at(-1) ?? null) {
    const before = selection();
    if (primary === last.selected && keys.length === before.length && keys.every(key => before.includes(key))) return;
    last = {...last, selected: primary, selection: keys.length > 1 ? keys : []};
    renderer?.render(last);
    onSelect?.(primary, keys);
  }
  const controller = {
    get editable() { return typeof editable === "function" ? editable() : editable; },
    options: () => last.options,
    /** Cable plan: {can(key), connect(from, to, points), bend(id, points), choose(id)}; the drawing data comes with update(). */
    cables,
    data: () => last,
    layer,
    selection,
    select(key) { setSelection(key ? [key] : []); },
    toggle(key) {
      const keys = selection();
      setSelection(keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key]);
    },
    /** Everything completely inside the frame; corners in metres, null for a click without a frame. */
    selectFrame(corners, add) {
      const found = corners ? itemsInside(allKeys().filter(reachable).map(withKey).filter(item => !item.locked), ...corners).map(item => item.key) : [];
      const keys = add ? [...new Set([...selection(), ...found])] : found;
      setSelection(keys);
      renderer?.render(last);
    },
    selectAll() { setSelection(allKeys().filter(key => reachable(key) && !itemMeters(key).locked)); },
    redraw() { renderer?.render(merged()); },
    itemMeters,
    preview(key, values) { preview = {key, values: {...(preview?.key === key ? preview.values : {}), ...values}}; renderer?.render(merged()); },
    commit(key) {
      if (!preview || preview.key !== key) return;
      const values = preview.values;
      last = merged();
      preview = null;
      onChange?.(key, values);
    },
    /** Starts moving the selection that contains key; locked objects stay where they are. */
    beginMove(key) {
      const keys = [key, ...selection().filter(item => item !== key)].filter(reachable);
      const items = keys.map(withKey).filter(item => !item.locked);
      const moving = new Set(items.map(item => item.key));
      // Text and lines would only add noise as alignment partners.
      const others = allKeys().filter(item => !moving.has(item) && !layer(item).hidden && layerOf(item, last.overlays) !== "notes").map(withKey);
      return {items, others};
    },
    moveBy({items, others}, dx, dy, {free = false, tolerance = 0.1} = {}) {
      const {grid, snap} = last.options;
      const result = free || snap === false ? {guides: []} : snapMove({items, others, dx, dy, grid, tolerance: tolerance * .55, near: 1, room: last.room});
      let [x, y] = free || snap === false ? clampMove(items, dx, dy, last.room) : [result.dx, result.dy];
      // A truss close to another one connects with it, before raster and guide lines.
      const lead = items[0], hangs = item => item.key.startsWith("o:") && ["truss", "pipe", "trusstower"].includes(last.overlays[Number(item.key.slice(2))]?.kind);
      if (!free && snap !== false && lead && hangs(lead)) {
        const partners = others.filter(hangs), join = joinTruss(planLine({...lead, cx: lead.cx + dx, cy: lead.cy + dy}), partners.map(planLine), .32);
        if (join) { [x, y] = clampMove(items, dx + join.dx, dy + join.dy, last.room); result.guides = []; }
      }
      preview = {moves: items.map(item => roundMove({key: item.key, cx: item.cx + x, cy: item.cy + y})), guides: result.guides};
      renderer?.render(merged());
    },
    commitMove() {
      if (!preview?.moves) return;
      const {moves} = preview;
      preview = null;
      last = moves.reduce((data, {key, ...values}) => applyValues(data, key, values), last);
      renderer?.render(last);
      onMove?.(moves);
    },
    cancel() { preview = null; renderer?.render(last); },
    key(event) { onKey?.(event, last.selected); }
  };
  /** Note above the plan while another view is being built; it is painted before the work starts. */
  async function loadingNote(next) {
    const note = Object.assign(document.createElement("div"), {className: "pgb-stage-wait"}), text = document.createElement("span"), since = performance.now();
    note.setAttribute("role", "status");
    text.textContent = {"2d": "2D-Ansicht wird geladen …", front: "Vorderansicht wird geladen …", "3d": "3D-Ansicht wird geladen …"}[next];
    note.append(document.createElement("i"), text);
    host.append(note);
    await new Promise(resolve => { const timer = setTimeout(resolve, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); resolve(); })); });
    return () => setTimeout(() => note.remove(), Math.max(0, 450 - (performance.now() - since)));
  }
  async function setMode(next) {
    if (next === mode) return;
    const before = mode;
    mode = next;
    renderer?.destroy();
    renderer = null;
    host.replaceChildren();
    if (!next) return;
    const done = before ? await loadingNote(next) : () => {};
    if (mode !== next) return;
    try {
      renderer = next === "3d" ? await perspectiveView(host, controller)
        : next === "front" ? frontView(host, controller, {fixtureHeight, fixtureBeam, fixtureLight, barDirection}) : topView(host, controller);
      if (mode !== next) { renderer.destroy(); return; }
      renderer.render(last);
      done();
    } catch (error) {
      host.replaceChildren(Object.assign(document.createElement("p"), {className: "pgb-stage-view-error", textContent: error.message}));
      onError?.(error);
    }
  }
  return {
    setMode(next) { pending = pending.then(() => setMode(next)); return pending; },
    update(data) {
      last = {room: normalizeRoom(data.room), fixtures: data.fixtures ?? [], overlays: data.overlays ?? [], outputs: data.outputs ?? new Map(),
        targets: data.targets ?? [], aims: data.aims ?? [], options: data.options ?? {}, selected: data.selected === undefined ? last.selected : data.selected,
        selection: data.selection ?? (data.selected === undefined ? last.selection : []), cables: data.cables ?? null};
      if (!preview) renderer?.render(last);
    },
    select(key, keys = []) { last = {...last, selected: key, selection: keys}; renderer?.render(last); },
    selectAll() { controller.selectAll(); },
    itemMeters,
    view(action) { renderer?.view?.(action); },
    snapshot() { return renderer?.snapshot?.() ?? null; },
    get mode() { return mode; },
    get selected() { return last.selected; },
    destroy() { renderer?.destroy(); renderer = null; mode = null; }
  };
}
