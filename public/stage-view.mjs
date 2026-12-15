// Stage and room views besides the flat plan: "2D" (true-to-scale top view in metres, with
// light pools) and "3D" (perspective view with beams, walls, platforms, trusses, pews …).
// Both can be edited: drag objects and fixtures, resize objects, select to change values.
// Plan coordinates are percent of the room: x from left to right, y from the back (altar/stage)
// to the front (audience/entrance).
import {fixtureTypeIconPaths} from "./fixture-type-icons.mjs";
import {normalizeRoom, objectKinds, objectMeters, objectFromMeters} from "./room-model.mjs";

const svgNS = "http://www.w3.org/2000/svg";
const floorTypes = new Set(["uplight", "fog", "hazer", "fazer", "low-fog"]);
const standHeights = {followspot: 1.6, "table-light": 0.8};
const beamAngles = {"moving-head-beam": 5, "laser": 2, "moving-head-spot": 16, "profile-spot": 18, followspot: 8, "moving-head": 18,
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
  if (floorTypes.has(type) || standHeights[type]) {
    const platform = overlays.filter(item => item.kind === "stage" || item.kind === "balcony").map(inside).filter(Boolean)
      .reduce((top, m) => Math.max(top, m.z + m.h), 0);
    return platform + (floorTypes.has(type) ? 0.25 : standHeights[type]);
  }
  const truss = overlays.filter(item => item.kind === "truss").map(inside).find(Boolean);
  return truss ? truss.z - 0.25 : Math.min(4.5, room.height - 0.5);
}

/** Where a fixture is and where its light goes (metres; y is up). */
export function fixtureBeam(fixture, output = {}, room = normalizeRoom(), overlays = []) {
  const type = fixture.type || "";
  const [x, z] = toWorld(room, fixture.x ?? 50, fixture.y ?? 50);
  const height = fixtureHeight(fixture, room, overlays);
  const floor = floorTypes.has(type);
  const rotation = (Number(fixture.rotation) || 0) * Math.PI / 180;
  // Default aim: hanging fixtures tilt 35° (or their own "Neigung") towards the audience, floor fixtures light up the back.
  let tilt = Number.isFinite(fixture.aim) ? fixture.aim : floor ? 160 : 35;
  let pan = rotation;
  if (Number.isFinite(output.tilt)) tilt = (output.tilt - 0.5) * 270;
  if (Number.isFinite(output.pan)) pan = rotation + (output.pan - 0.5) * 540 * Math.PI / 180;
  const t = tilt * Math.PI / 180;
  const dir = [Math.sin(t) * Math.sin(pan), -Math.cos(t), Math.sin(t) * Math.cos(pan)];
  if (floor && !Number.isFinite(output.tilt) && !Number.isFinite(fixture.aim)) { dir[0] = Math.sin(pan) * 0.15; dir[1] = 1; dir[2] = -0.35 * Math.cos(pan); }
  const length = Math.hypot(...dir);
  dir.forEach((value, index) => { dir[index] = value / length; });
  const origin = [x, height, z];
  const hit = dir[1] < -0.05 ? [x + dir[0] * height / -dir[1], 0, z + dir[2] * height / -dir[1]] : null;
  const reach = hit ? Math.hypot(hit[0] - x, height, hit[2] - z) : Math.max(2, room.height - height + 2);
  return {origin, dir, hit, reach, angle: beamAngles[type] ?? 24, beam: !noBeam.has(type), type};
}

const colorOf = output => {
  const [r, g, b] = output?.color ?? [0, 0, 0];
  return r || g || b ? [r, g, b] : [255, 226, 170];
};
const css = rgb => `rgb(${rgb.map(value => Math.round(value)).join(",")})`;
const metres = value => `${(Math.round(value * 100) / 100).toLocaleString("de-DE")} m`;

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

  const toPoint = event => {
    const matrix = svg.getScreenCTM()?.inverse();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    return [point.x / scale, point.y / scale];
  };

  function render(data) {
    const {room, fixtures, overlays, outputs, selected} = data;
    scale = 1000 / Math.max(room.width, room.depth * 0.6);
    const width = room.width * scale;
    const depth = room.depth * scale;
    const pad = 46;
    svg.setAttribute("viewBox", `${-pad} ${-pad} ${width + 2 * pad} ${depth + 2 * pad}`);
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
    const step = room.width > 30 ? 5 : room.width > 14 ? 2 : 1;
    for (let m = 0; m <= room.width + 0.001; m += step) add(svg, "text", {x: m * scale, y: -10, class: "ruler"}, `${m}`);
    for (let m = 0; m <= room.depth + 0.001; m += step) add(svg, "text", {x: -10, y: m * scale + 4, class: "ruler side"}, `${m}`);
    add(svg, "text", {x: width + 8, y: -10, class: "ruler unit"}, "m");
    add(svg, "text", {x: width / 2, y: depth + 30, class: "edge"}, `Vorne / Publikum · Raum ${metres(room.width)} × ${metres(room.depth)} · Höhe ${metres(room.height)}`);
    add(svg, "text", {x: width / 2, y: -26, class: "edge"}, "Hinten / Altar · Bühne");
    overlays.forEach((item, index) => {
      const m = objectMeters(item, room);
      const key = `o:${index}`;
      const group = add(svg, "g", {class: `object ${item.kind}${selected === key ? " is-selected" : ""}`, "data-key": key,
        transform: `translate(${m.cx * scale} ${m.cy * scale}) rotate(${m.rotation})`});
      add(group, "title", {}, `${item.name || objectKinds[item.kind]?.label} · ${metres(m.w)} × ${metres(m.d)}${m.z ? ` · ${metres(m.z)} über Boden` : ""}`);
      add(group, "rect", {x: -m.w * scale / 2, y: -m.d * scale / 2, width: m.w * scale, height: m.d * scale, rx: item.kind === "pillar" ? m.w * scale / 2 : 2});
      if (item.kind === "pews") {
        for (let row = 0.9; row < m.d - 0.2; row += 0.9) add(group, "line", {x1: -m.w * scale / 2 + 3, x2: m.w * scale / 2 - 3, y1: (-m.d / 2 + row) * scale, y2: (-m.d / 2 + row) * scale, class: "detail"});
      }
      if (item.kind === "steps") {
        for (let stepIndex = 1; stepIndex < 3; stepIndex++) add(group, "line", {x1: -m.w * scale / 2, x2: m.w * scale / 2, y1: (-m.d / 2 + m.d * stepIndex / 3) * scale, y2: (-m.d / 2 + m.d * stepIndex / 3) * scale, class: "detail"});
      }
      if (m.w * scale > 40 && m.d * scale > 14 && item.name) add(group, "text", {x: 0, y: 4, class: "object-name"}, item.name);
      if (selected === key && controller.editable) {
        add(group, "text", {x: 0, y: -m.d * scale / 2 - 6, class: "dimension"}, metres(m.w));
        add(group, "text", {x: m.w * scale / 2 + 6, y: 4, class: "dimension start"}, metres(m.d));
        add(group, "rect", {x: m.w * scale / 2 - 6, y: m.d * scale / 2 - 6, width: 12, height: 12, class: "handle", "data-handle": key});
      }
    });
    const pools = add(svg, "g", {class: "pools"});
    fixtures.forEach((fixture, index) => {
      const output = outputs.get(fixture.id);
      const beam = fixtureBeam(fixture, output, room, overlays);
      if (!beam.beam || !output?.level) return;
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
    fixtures.forEach(fixture => {
      const output = outputs.get(fixture.id);
      const key = `f:${fixture.id}`;
      const group = add(svg, "g", {class: "fixture" + (output?.level ? " is-on" : "") + (selected === key ? " is-selected" : ""), "data-key": key,
        transform: `translate(${fixture.x / 100 * room.width * scale} ${fixture.y / 100 * room.depth * scale})`});
      add(group, "title", {}, `${fixture.name} · ${metres(fixtureHeight(fixture, room, overlays))} Höhe`);
      const ring = add(group, "circle", {r: size});
      if (output?.level) ring.style.setProperty("--glow", css(colorOf(output)));
      const icon = add(group, "g", {transform: `rotate(${fixture.rotation || 0}) translate(${-size * 0.68} ${-size * 0.68}) scale(${size * 1.36 / 24})`, class: "icon"});
      icon.innerHTML = fixtureTypeIconPaths[fixture.type] ?? fixtureTypeIconPaths["led-par"];
      add(group, "text", {y: size + 13, class: "label"}, fixture.short || fixture.name);
    });
  }

  svg.addEventListener("pointerdown", event => {
    if (!controller.editable || event.button !== 0) return;
    svg.focus({preventScroll: true});
    const handle = event.target.closest("[data-handle]");
    const target = event.target.closest("[data-key]");
    if (!target && !handle) { controller.select(null); return; }
    const key = handle?.dataset.handle ?? target.dataset.key;
    controller.select(key);
    drag = {key, start: toPoint(event), resize: Boolean(handle), id: event.pointerId, original: controller.itemMeters(key), moved: false};
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const [x, y] = toPoint(event);
    const snap = value => event.altKey ? value : Math.round(value * 10) / 10;
    const dx = x - drag.start[0];
    const dy = y - drag.start[1];
    if (!drag.moved && Math.hypot(dx, dy) * scale < 3) return;
    drag.moved = true;
    const o = drag.original;
    controller.preview(drag.key, drag.resize
      ? {w: Math.max(0.1, snap(o.w + dx * 2)), d: Math.max(0.1, snap(o.d + dy * 2))}
      : {cx: snap(o.cx + dx), cy: snap(o.cy + dy)});
  });
  const finish = event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.moved) controller.commit(drag.key);
    drag = null;
  };
  svg.addEventListener("pointerup", finish);
  svg.addEventListener("pointercancel", finish);
  svg.addEventListener("keydown", event => controller.key(event));
  return {render, resize() {}, destroy() { svg.remove(); }};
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
    stage: keep(new THREE.MeshStandardMaterial({color: 0x4a4038, roughness: 0.9})),
    wood: keep(new THREE.MeshStandardMaterial({color: 0x6b4f37, roughness: 0.8})),
    stone: keep(new THREE.MeshStandardMaterial({color: 0x8a8580, roughness: 0.9})),
    screen: keep(new THREE.MeshStandardMaterial({color: 0xe8e8e8, roughness: 0.6})),
    window: keep(new THREE.MeshStandardMaterial({color: 0x7fa6c9, roughness: 0.2, transparent: true, opacity: 0.45})),
    door: keep(new THREE.MeshStandardMaterial({color: 0x2b2320, roughness: 0.8})),
    box: keep(new THREE.MeshStandardMaterial({color: 0x5c6470, roughness: 0.8})),
    selected: keep(new THREE.LineBasicMaterial({color: 0x4fb3ff})),
    outside: keep(new THREE.MeshStandardMaterial({color: 0x15171b, roughness: 1})),
    outline: keep(new THREE.LineBasicMaterial({color: 0x3c4450, transparent: true, opacity: 0.6}))
  };

  function clear(group) {
    for (const child of [...group.children]) {
      group.remove(child);
      child.traverse?.(item => { item.geometry?.dispose(); if (item.material && !disposables.includes(item.material)) item.material.dispose?.(); });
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
    const height = Math.max(320, Math.round(width * 0.58));
    renderer.setSize(width, height, false);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    request();
  }

  const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d)), material);
  function objectMesh(item) {
    const m = objectMeters(item, room);
    const group = new THREE.Group();
    const add = (mesh, y) => { mesh.position.y = y; group.add(mesh); return mesh; };
    switch (item.kind) {
      case "truss": {
        const mesh = add(box(m.w, m.h, m.d, materials.truss), m.z + m.h / 2);
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), materials.trussLine));
        break;
      }
      case "wall": add(box(m.w, m.h, m.d, materials.wall), m.z + m.h / 2).userData.wall = true; break;
      case "stage": add(box(m.w, m.h, m.d, materials.stage), m.z + m.h / 2); break;
      case "steps":
        for (let step = 0; step < 3; step++) {
          const depth = m.d * (3 - step) / 3;
          const mesh = add(box(m.w, m.h * (step + 1) / 3, depth, materials.stage), m.z + m.h * (step + 1) / 6);
          mesh.position.z = -m.d / 2 + depth / 2;
        }
        break;
      case "pillar": add(new THREE.Mesh(new THREE.CylinderGeometry(Math.min(m.w, m.d) / 2, Math.min(m.w, m.d) / 2, m.h, 20), materials.stone), m.z + m.h / 2); break;
      case "balcony": {
        add(box(m.w, m.h, m.d, materials.stage), m.z + m.h / 2);
        const rail = add(box(m.w, 1, 0.08, materials.wood), m.z + m.h + 0.5);
        rail.position.z = -m.d / 2;
        for (const side of [-1, 1]) {
          const post = add(box(0.3, m.z, 0.3, materials.stone), m.z / 2);
          post.position.set(side * (m.w / 2 - 0.3), m.z / 2, -m.d / 2 + 0.3);
        }
        break;
      }
      case "pews":
        for (let row = 0.45; row < m.d - 0.2; row += 0.9) {
          const seat = add(box(m.w, 0.45, 0.45, materials.wood), m.z + 0.225);
          seat.position.z = -m.d / 2 + row;
          const back = add(box(m.w, Math.max(0.1, m.h - 0.45), 0.08, materials.wood), m.z + 0.45 + Math.max(0.1, m.h - 0.45) / 2);
          back.position.z = -m.d / 2 + row + 0.22;
        }
        break;
      case "altar": case "lectern": case "table": add(box(m.w, m.h, m.d, materials.wood), m.z + m.h / 2); break;
      case "screen": add(box(m.w, m.h, Math.max(0.03, m.d), materials.screen), m.z + m.h / 2); break;
      case "window": add(box(m.w, m.h, m.d, materials.window), m.z + m.h / 2); break;
      case "door": add(box(m.w, m.h, m.d, materials.door), m.z + m.h / 2); break;
      default: add(box(m.w, m.h, m.d, materials.box), m.z + m.h / 2);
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
      const group = objectMesh(item);
      group.userData.key = `o:${index}`;
      if (data.selected === `o:${index}`) {
        const m = objectMeters(item, room);
        const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(m.w + 0.08, Math.max(0.1, m.h) + 0.08, m.d + 0.08)), materials.selected);
        outline.position.y = m.z + m.h / 2;
        group.add(outline);
      }
      dynamic.add(group);
    });
    for (const fixture of data.fixtures) {
      const output = data.outputs.get(fixture.id);
      const beam = fixtureBeam(fixture, output, room, data.overlays);
      const group = new THREE.Group();
      group.userData.key = `f:${fixture.id}`;
      group.position.set(...beam.origin);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 16), data.selected === `f:${fixture.id}` ? materials.bodySelected : materials.body);
      const level = output?.level ?? 0;
      const color = new THREE.Color(...colorOf(output).map(value => value / 255));
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), new THREE.MeshBasicMaterial({color: level ? color : new THREE.Color(0x30343a)}));
      lens.position.y = -0.181;
      lens.rotation.x = Math.PI / 2;
      body.add(lens);
      const aim = new THREE.Vector3(...beam.dir);
      body.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aim);
      group.add(body);
      if (beam.beam && level > 0.01) {
        const radius = Math.tan(beam.angle * Math.PI / 360) * beam.reach;
        const coneGeometry = new THREE.ConeGeometry(Math.max(0.05, radius), beam.reach, 32, 1, true);
        coneGeometry.translate(0, -beam.reach / 2, 0);
        const cone = new THREE.Mesh(coneGeometry, new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.035 + level * 0.09,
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
      const snap = value => event.altKey ? value : Math.round(value * 10) / 10;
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
  canvas.addEventListener("keydown", event => controller.key(event));
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  return {
    render,
    resize,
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
 * host: container. setMode("2d" | "3d" | null). update({room, fixtures, overlays, outputs, selected}).
 * With editable: true objects and fixtures can be selected and dragged; onSelect(key) and
 * onChange(key, metres) report it (key "o:<index>" for objects, "f:<fixture id>" for fixtures).
 */
export function createStageView(host, {onError, editable = false, onSelect, onChange, onKey} = {}) {
  let mode = null;
  let renderer = null;
  let last = {room: normalizeRoom(), fixtures: [], overlays: [], outputs: new Map(), selected: null};
  let preview = null;
  let pending = Promise.resolve();

  const merged = () => {
    if (!preview) return last;
    const type = preview.key.slice(0, 1);
    const id = preview.key.slice(2);
    if (type === "o") {
      const index = Number(id);
      const item = last.overlays[index];
      const changed = objectFromMeters({...objectMeters(item, last.room), ...preview.values}, last.room);
      return {...last, overlays: last.overlays.map((entry, position) => position === index && changed ? {...changed, ...(entry.z !== undefined ? {z: entry.z} : {}),
        ...(entry.h !== undefined ? {h: entry.h} : {})} : entry)};
    }
    return {...last, fixtures: last.fixtures.map(item => item.id === id ? {...item,
      x: Math.min(100, Math.max(0, preview.values.cx / last.room.width * 100)), y: Math.min(100, Math.max(0, preview.values.cy / last.room.depth * 100))} : item)};
  };
  const controller = {
    editable,
    select(key) { if (last.selected !== key) { last = {...last, selected: key}; renderer?.render(last); onSelect?.(key); } },
    itemMeters(key) {
      if (key.startsWith("o:")) return objectMeters(last.overlays[Number(key.slice(2))], last.room);
      const fixture = last.fixtures.find(item => `f:${item.id}` === key);
      return {cx: fixture.x / 100 * last.room.width, cy: fixture.y / 100 * last.room.depth};
    },
    preview(key, values) { preview = {key, values: {...(preview?.key === key ? preview.values : {}), ...values}}; renderer?.render(merged()); },
    commit(key) {
      if (!preview || preview.key !== key) return;
      const values = preview.values;
      last = merged();
      preview = null;
      onChange?.(key, values);
    },
    key(event) { onKey?.(event, last.selected); }
  };
  async function setMode(next) {
    if (next === mode) return;
    mode = next;
    renderer?.destroy();
    renderer = null;
    host.replaceChildren();
    if (!next) return;
    try {
      renderer = next === "3d" ? await perspectiveView(host, controller) : topView(host, controller);
      if (mode !== next) { renderer.destroy(); return; }
      renderer.render(last);
    } catch (error) {
      host.replaceChildren(Object.assign(document.createElement("p"), {className: "pgb-stage-view-error", textContent: error.message}));
      onError?.(error);
    }
  }
  return {
    setMode(next) { pending = pending.then(() => setMode(next)); return pending; },
    update(data) {
      last = {room: normalizeRoom(data.room), fixtures: data.fixtures ?? [], overlays: data.overlays ?? [], outputs: data.outputs ?? new Map(),
        selected: data.selected === undefined ? last.selected : data.selected};
      if (!preview) renderer?.render(last);
    },
    select(key) { last = {...last, selected: key}; renderer?.render(last); },
    get mode() { return mode; },
    get selected() { return last.selected; },
    destroy() { renderer?.destroy(); renderer = null; mode = null; }
  };
}
