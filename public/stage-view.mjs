// Stage views besides the flat plan: "2D" (top view with light pools on the floor) and "3D"
// (perspective view with beams, trusses and walls). Used in PGB Light and on the online page.
// Plan coordinates: x 0–100 % from left to right, y 0–100 % from upstage (back) to downstage (front).
import {fixtureTypeIconPaths} from "./fixture-type-icons.mjs";

export const stageSize = {width: 12, depth: 8};
const svgNS = "http://www.w3.org/2000/svg";
const floorTypes = new Set(["uplight", "fog", "hazer", "fazer", "low-fog"]);
const standHeights = {followspot: 1.6, "table-light": 0.8};
const beamAngles = {"moving-head-beam": 5, "laser": 2, "moving-head-spot": 16, "profile-spot": 18, followspot: 8, "moving-head": 18,
  "moving-head-hybrid": 12, "moving-head-wash": 30, wash: 34, "led-par": 26, "halogen-par": 22, fresnel: 32, blinder: 60, strobe: 80,
  uplight: 40, panel: 70, "led-bar": 40, "pixel-bar": 40, matrix: 50, rgb: 26, rgbw: 26, rgbww: 26, halogen: 50};
const noBeam = new Set(["fog", "hazer", "fazer", "low-fog", "dmx-channel", "dmx-interface", "dmx-splitter", "dmx-node", "power-distributor",
  "truss", "dimmer", "relay-pack", "switch-pack", "fan", "emergency-light", "exit-light", "effect", "mirror-ball", "led-strip", "led-tube", "custom"]);

const toWorld = (x, y) => [(x / 100 - 0.5) * stageSize.width, (y / 100 - 0.5) * stageSize.depth];

/** Where a fixture is and where its light goes (metres; y is up). */
export function fixtureBeam(fixture, output = {}) {
  const type = fixture.type || "";
  const [x, z] = toWorld(fixture.x ?? 50, fixture.y ?? 50);
  const height = Number(fixture.z) > 0 ? Number(fixture.z) : floorTypes.has(type) ? 0.25 : standHeights[type] ?? 4.5;
  const floor = height < 1;
  const rotation = (Number(fixture.rotation) || 0) * Math.PI / 180;
  // Default aim: hanging fixtures tilt 35° towards the audience, floor fixtures light up the back.
  let tilt = floor ? 160 : 35;
  let pan = rotation;
  if (Number.isFinite(output.tilt)) tilt = (output.tilt - 0.5) * 270;
  if (Number.isFinite(output.pan)) pan = rotation + (output.pan - 0.5) * 540 * Math.PI / 180;
  const t = tilt * Math.PI / 180;
  const dir = [Math.sin(t) * Math.sin(pan), -Math.cos(t), Math.sin(t) * Math.cos(pan)];
  if (floor && !Number.isFinite(output.tilt)) { dir[0] = Math.sin(pan) * 0.15; dir[1] = 1; dir[2] = -0.35 * Math.cos(pan); }
  const length = Math.hypot(...dir);
  dir.forEach((value, index) => { dir[index] = value / length; });
  const origin = [x, height, z];
  const hit = dir[1] < -0.05 ? [x + dir[0] * height / -dir[1], 0, z + dir[2] * height / -dir[1]] : null;
  const reach = hit ? Math.hypot(hit[0] - x, height, hit[2] - z) : 6;
  return {origin, dir, hit, reach, angle: beamAngles[type] ?? 24, beam: !noBeam.has(type), type};
}

const colorOf = output => {
  const [r, g, b] = output?.color ?? [0, 0, 0];
  return r || g || b ? [r, g, b] : [255, 226, 170];
};
const css = rgb => `rgb(${rgb.map(value => Math.round(value)).join(",")})`;

/* ---------- 2D top view ---------- */
function topView(host) {
  const scale = 80;
  const width = stageSize.width * scale;
  const depth = stageSize.depth * scale;
  const pad = 24;
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `${-pad} ${-pad} ${width + 2 * pad} ${depth + 2 * pad + 22}`);
  svg.setAttribute("class", "pgb-stage-top");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Draufsicht der Bühne mit Lichtkegeln");
  host.append(svg);
  const add = (parent, tag, attributes, text) => {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  const px = (x, z) => [(x / stageSize.width + 0.5) * width, (z / stageSize.depth + 0.5) * depth];
  return {
    render({fixtures, overlays, outputs}) {
      svg.replaceChildren();
      const defs = add(svg, "defs", {});
      add(svg, "rect", {x: 0, y: 0, width, height: depth, rx: 6, class: "floor"});
      for (let m = 1; m < stageSize.width; m++) add(svg, "line", {x1: m * scale, y1: 0, x2: m * scale, y2: depth, class: "grid"});
      for (let m = 1; m < stageSize.depth; m++) add(svg, "line", {x1: 0, y1: m * scale, x2: width, y2: m * scale, class: "grid"});
      add(svg, "text", {x: width / 2, y: depth + 18, class: "edge"}, "Publikum / Bühnenkante");
      add(svg, "text", {x: width / 2, y: -8, class: "edge"}, "Hinten");
      for (const overlay of overlays) {
        add(svg, "rect", {x: overlay.x / 100 * width, y: overlay.y / 100 * depth, width: overlay.width / 100 * width, height: overlay.height / 100 * depth,
          rx: 3, class: "overlay " + (overlay.kind || "truss")});
        if (overlay.name) add(svg, "text", {x: overlay.x / 100 * width + 5, y: overlay.y / 100 * depth + 14, class: "overlay-name"}, overlay.name);
      }
      const pools = add(svg, "g", {class: "pools"});
      fixtures.forEach((fixture, index) => {
        const output = outputs.get(fixture.id);
        const beam = fixtureBeam(fixture, output);
        if (!beam.beam || !output?.level) return;
        const rgb = colorOf(output);
        const gradient = add(defs, "radialGradient", {id: `pgb-pool-${index}`});
        add(gradient, "stop", {offset: "0", "stop-color": css(rgb), "stop-opacity": Math.min(0.95, 0.35 + output.level * 0.6)});
        add(gradient, "stop", {offset: "1", "stop-color": css(rgb), "stop-opacity": 0});
        const target = beam.hit ?? [beam.origin[0], 0, beam.origin[2] - 0.8];
        const radius = Math.max(0.35, Math.tan(beam.angle * Math.PI / 360) * beam.reach) * scale;
        const [cx, cy] = px(target[0], target[2]);
        add(pools, "ellipse", {cx, cy, rx: radius, ry: radius * (beam.hit ? Math.min(1.6, 1 / Math.max(0.4, -beam.dir[1])) : 1), fill: `url(#pgb-pool-${index})`});
      });
      fixtures.forEach(fixture => {
        const output = outputs.get(fixture.id);
        const [cx, cy] = px(...toWorld(fixture.x ?? 50, fixture.y ?? 50));
        const group = add(svg, "g", {class: "fixture" + (output?.level ? " is-on" : ""), transform: `translate(${cx} ${cy})`});
        add(group, "title", {}, fixture.name);
        const ring = add(group, "circle", {r: 15});
        if (output?.level) ring.style.setProperty("--glow", css(colorOf(output)));
        const icon = add(group, "g", {transform: `rotate(${fixture.rotation || 0}) translate(-10 -10) scale(${20 / 24})`, class: "icon"});
        icon.innerHTML = fixtureTypeIconPaths[fixture.type] ?? fixtureTypeIconPaths["led-par"];
        add(group, "text", {y: 29, class: "label"}, fixture.short || fixture.name);
      });
    },
    resize() {},
    destroy() { svg.remove(); }
  };
}

/* ---------- 3D view ---------- */
async function perspectiveView(host) {
  const THREE = await import("./three.mjs");
  const canvas = document.createElement("canvas");
  canvas.className = "pgb-stage-3d";
  canvas.setAttribute("aria-label", "3D-Ansicht der Bühne. Ziehen zum Drehen, Mausrad zum Zoomen, Doppelklick setzt die Ansicht zurück.");
  host.append(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: false}); }
  catch { canvas.remove(); throw Error("Die 3D-Ansicht braucht WebGL. Dieser Computer oder Browser unterstützt es nicht."); }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d12);
  scene.fog = new THREE.Fog(0x0b0d12, 14, 34);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  const view = {yaw: 0, pitch: 0.38, distance: 15.5};
  const target = new THREE.Vector3(0, 1.6, 0);
  scene.add(new THREE.HemisphereLight(0xa0b0d0, 0x202028, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(-4, 9, 8);
  scene.add(key);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(stageSize.width + 6, stageSize.depth + 8),
    new THREE.MeshStandardMaterial({color: 0x24272d, roughness: 0.95}));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = 1;
  scene.add(floor);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(stageSize.width, 0.06, stageSize.depth), new THREE.MeshStandardMaterial({color: 0x3b3f47, roughness: 0.8}));
  deck.position.y = 0.03;
  scene.add(deck);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(stageSize.width + 6, 7), new THREE.MeshStandardMaterial({color: 0x2e323a, roughness: 1}));
  back.position.set(0, 3.5, -stageSize.depth / 2 - 0.4);
  scene.add(back);
  const dynamic = new THREE.Group();
  scene.add(dynamic);
  const disposables = [];
  const keep = item => { disposables.push(item); return item; };
  let frame = 0;

  function place() {
    const {yaw, pitch, distance} = view;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * distance, target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(target);
  }
  function draw() {
    frame = 0;
    place();
    renderer.render(scene, camera);
  }
  const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function resize() {
    const width = host.clientWidth || 800;
    const height = Math.max(320, Math.round(width * 0.56));
    renderer.setSize(width, height, false);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    request();
  }
  // Drag to orbit; two fingers pinch to zoom.
  const pointers = new Map();
  let pinch = 0;
  canvas.addEventListener("pointerdown", event => {
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener("pointermove", event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const next = {x: event.clientX, y: event.clientY};
    pointers.set(event.pointerId, next);
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) view.distance = Math.min(32, Math.max(5, view.distance * pinch / distance));
      pinch = distance;
    } else {
      view.yaw -= (next.x - last.x) * 0.006;
      view.pitch = Math.min(1.45, Math.max(0.05, view.pitch + (next.y - last.y) * 0.005));
    }
    request();
  });
  const release = event => { pointers.delete(event.pointerId); if (pointers.size < 2) pinch = 0; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    view.distance = Math.min(32, Math.max(5, view.distance * (1 + Math.sign(event.deltaY) * 0.08)));
    request();
  }, {passive: false});
  canvas.addEventListener("dblclick", () => { Object.assign(view, {yaw: 0, pitch: 0.38, distance: 15.5}); request(); });
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  const bodyMaterial = keep(new THREE.MeshStandardMaterial({color: 0x5a616b, roughness: 0.5, metalness: 0.3}));
  // Soft round light pool on the floor.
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
  const trussMaterial = keep(new THREE.LineBasicMaterial({color: 0x9aa3ad}));
  const trussFill = keep(new THREE.MeshStandardMaterial({color: 0x4b525b, metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.35}));
  const wallMaterial = keep(new THREE.MeshStandardMaterial({color: 0x30343b, roughness: 1}));
  const platformMaterial = keep(new THREE.MeshStandardMaterial({color: 0x3a3530, roughness: 0.9}));

  function render({fixtures, overlays, outputs}) {
    for (const child of [...dynamic.children]) {
      dynamic.remove(child);
      child.traverse?.(item => { item.geometry?.dispose(); if (item.material && !disposables.includes(item.material)) item.material.dispose(); });
    }
    for (const overlay of overlays) {
      const [x, z] = toWorld(overlay.x + overlay.width / 2, overlay.y + overlay.height / 2);
      const w = overlay.width / 100 * stageSize.width;
      const d = overlay.height / 100 * stageSize.depth;
      if (overlay.kind === "wall") {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.15, w), 4.5, Math.max(0.15, d)), wallMaterial);
        wall.position.set(x, 2.25, z);
        dynamic.add(wall);
      } else if (overlay.kind === "stage") {
        const platform = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), platformMaterial);
        platform.position.set(x, 0.2, z);
        dynamic.add(platform);
      } else {
        const geometry = new THREE.BoxGeometry(Math.max(0.3, w), 0.3, Math.max(0.3, Math.min(d, 0.4)));
        const truss = new THREE.Mesh(geometry, trussFill);
        truss.position.set(x, 4.75, z);
        truss.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), trussMaterial));
        dynamic.add(truss);
      }
    }
    for (const fixture of fixtures) {
      const output = outputs.get(fixture.id);
      const beam = fixtureBeam(fixture, output);
      const group = new THREE.Group();
      group.position.set(...beam.origin);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 16), bodyMaterial);
      const level = output?.level ?? 0;
      const rgb = colorOf(output).map(value => value / 255);
      const color = new THREE.Color(...rgb);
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
        group.add(cone);
        if (beam.hit) {
          const pool = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.4, radius * 2.4), Math.max(0.4, radius * 2.4)), new THREE.MeshBasicMaterial({color,
            map: poolTexture, transparent: true, opacity: 0.15 + level * 0.45, blending: THREE.AdditiveBlending, depthWrite: false}));
          pool.rotation.x = -Math.PI / 2;
          pool.scale.set(1, Math.min(1.8, 1 / Math.max(0.45, -beam.dir[1])), 1);
          pool.rotation.z = -Math.atan2(beam.dir[0], beam.dir[2]);
          pool.position.set(beam.hit[0], 0.07, beam.hit[2]);
          dynamic.add(pool);
        }
      }
      dynamic.add(group);
    }
    request();
  }
  resize();
  return {
    render,
    resize,
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      render({fixtures: [], overlays: [], outputs: new Map()});
      for (const item of disposables) item.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
}

/** host: container. mode "2d" or "3d". Call update() with fixtures, overlays and the light output. */
export function createStageView(host, {onError} = {}) {
  let mode = null;
  let renderer = null;
  let last = {fixtures: [], overlays: [], outputs: new Map()};
  let pending = Promise.resolve();
  async function setMode(next) {
    if (next === mode) return;
    mode = next;
    renderer?.destroy();
    renderer = null;
    host.replaceChildren();
    if (!next) return;
    try {
      renderer = next === "3d" ? await perspectiveView(host) : topView(host);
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
      last = {fixtures: data.fixtures ?? [], overlays: data.overlays ?? [], outputs: data.outputs ?? new Map()};
      renderer?.render(last);
    },
    get mode() { return mode; },
    destroy() { renderer?.destroy(); renderer = null; mode = null; }
  };
}
