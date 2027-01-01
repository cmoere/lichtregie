import {trussJoints, trussLine} from "./truss-join.mjs";
import {el} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {figures} from "./desk-figures.mjs";
import {models} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";
import {lampsPerModel, lightModel, litMaterial, modelGeometry} from "./model-mesh.mjs";
import {fitPicture, hasScreen, screenFaces} from "./screen-signal.mjs";
import {bulbs, glowsOnly, isLong, isWide} from "./desk-bodies.mjs";
import {goboMask} from "./desk-tiles.mjs";
import {seatPose, beamShader, beamEnd, cameraDistance, fixturePlace, isHanging, lightDirection, linePoints, objectPlace, stageSpace, unitsPerMetre} from "./desk-space.mjs";

/* 3D view of the preview: the same stage and the same values as the drawing, with light beams in the haze, light on the
   floor and on the people. Drag turns, the wheel zooms, Shift or the right button moves, a click chooses a fixture. */

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value)), wall = -1.2;


export async function createStage3d({onPick = () => {}, onMenu = () => {}, onOpen = () => {}, selected = () => new Set(), selectable = () => true, picture = () => null, settings = {}}) {
  const THREE = await import("./three.mjs"), {Vector3} = THREE;
  const canvas = document.createElement("canvas");
  canvas.className = "dk-stage3d";
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", localize("3D-Ansicht der Bühne. Ziehen dreht, Mausrad zoomt, Umschalt und Ziehen verschiebt, Doppelklick auf freie Fläche setzt die Ansicht zurück."));
  let renderer;
  try { renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: "high-performance"}); }
  catch { throw Error("Die 3D-Ansicht braucht WebGL. Dieser Computer oder Browser unterstützt es nicht."); }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .1, 200), fixed = new THREE.Group(), lights = new THREE.Group();
  const ambient = new THREE.HemisphereLight(0xb8c4e0, 0x24242c, 1), sun = new THREE.DirectionalLight(0xffffff, .8);
  sun.position.set(-3, 9, 12);
  scene.add(ambient, sun, fixed, lights);

  const option = {names: true, haze: .7, house: .35, wall: true, ...settings};
  let space = stageSpace([], []), view = {yaw: .32, pitch: .16, zoom: 1, x: 0, y: 0}, width = 0, height = 0, dirty = true, units = [], people = [], pictures = [], signal = null, lastKey = "", stageSignature = "", lightSignature = "", roomSignature = "", corners = [];

  /* ---------- pictures and materials ---------- */
  const gradient = draw => { const sheet = document.createElement("canvas"); sheet.width = sheet.height = 128; draw(sheet.getContext("2d")); return new THREE.CanvasTexture(sheet); };
  const poolTexture = gradient(c => { const shade = c.createRadialGradient(64, 64, 0, 64, 64, 64); shade.addColorStop(0, "#fff"); shade.addColorStop(.45, "#ffffff8c"); shade.addColorStop(1, "#fff0"); c.fillStyle = shade; c.fillRect(0, 0, 128, 128); });
  const metal = new THREE.MeshStandardMaterial({color: 0x8b93a0, metalness: .55, roughness: .42}), dark = new THREE.MeshStandardMaterial({color: 0x24262c, metalness: .3, roughness: .55});
  const floorMaterial = new THREE.MeshStandardMaterial({color: 0x2a2c33, roughness: .9}), podium = new THREE.MeshStandardMaterial({color: 0x34363f, roughness: .82}), wallMaterial = new THREE.MeshStandardMaterial({color: 0x23252c, roughness: 1});
  const cone = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), tubeShape = new THREE.CylinderGeometry(1, 1, 1, 8), spotEnd = new Vector3();
  const shared = new Set([tubeShape, poolTexture, metal, dark, floorMaterial, podium, wallMaterial, cone]);
  const dispose = group => { for (const child of [...group.children]) { group.remove(child); child.traverse(node => { if (node.geometry && !shared.has(node.geometry) && !node.geometry.userData.kept) node.geometry.dispose(); const material = node.material; if (material && !shared.has(material)) { for (const map of [material.map, material.alphaMap]) if (map && !shared.has(map)) map.dispose(); material.dispose(); } }); } };
  const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  /** Tube between two points. */
  const rod = (from, to, radius, material = metal) => { const a = new Vector3(...from), b = new Vector3(...to), long = a.distanceTo(b), mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, Math.max(.01, long), 8), material); mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize()); return mesh; };
  function label(text, blue) {
    const sheet = document.createElement("canvas"), paint = sheet.getContext("2d"), font = "600 40px -apple-system,'Segoe UI',system-ui,sans-serif";
    paint.font = font;
    sheet.width = Math.ceil(paint.measureText(text).width) + 26; sheet.height = 56;
    paint.font = font; paint.textBaseline = "middle"; paint.textAlign = "center";
    if (blue) { paint.fillStyle = "#0a7aff"; paint.beginPath(); paint.roundRect(0, 2, sheet.width, 52, 12); paint.fill(); } else { paint.shadowColor = "#000"; paint.shadowBlur = 8; }
    paint.fillStyle = "#fff"; paint.fillText(text, sheet.width / 2, 29);
    const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map, depthTest: false, transparent: true, sizeAttenuation: false}));
    sprite.scale.set(.026 * sheet.width / sheet.height, .026, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  /* ---------- stage: floor, trusses, people ---------- */
  function trussMesh(points, thick) {
    const group = new THREE.Group(), half = thick / 2;
    const paths = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([side, deep]) => points.map((point, index) => {
      const before = points[Math.max(0, index - 1)], after = points[Math.min(points.length - 1, index + 1)], dx = after[0] - before[0], dy = after[1] - before[1], long = Math.hypot(dx, dy) || 1;
      return [point[0] - dy / long * side, point[1] + dx / long * side, point[2] + deep];
    }));
    const rods = [];
    for (const path of paths) for (let index = 1; index < path.length; index++) rods.push([path[index - 1], path[index], .022]);
    // Struts between the four tubes.
    let total = 0; const lengths = [0];
    for (let index = 1; index < points.length; index++) lengths.push(total += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
    const count = clamp(Math.round(total / thick / 1.3), 2, 60), at = (path, share) => { const want = share * total; let part = 1; while (part < lengths.length - 1 && lengths[part] < want) part++; const rest = (want - lengths[part - 1]) / Math.max(.001, lengths[part] - lengths[part - 1]); return path[part - 1].map((value, axis) => value + (path[part][axis] - value) * rest); };
    for (let step = 0; step < count; step++) for (const [a, b] of [[0, 1], [3, 2], [0, 3], [1, 2]]) rods.push([at(paths[step % 2 ? a : b], step / count), at(paths[step % 2 ? b : a], (step + 1) / count), .009]);
    // All tubes are one mesh, so that large trusses stay fast.
    const mesh = new THREE.InstancedMesh(tubeShape, metal, rods.length), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), start = new Vector3(), end = new Vector3(), size = new Vector3();
    rods.forEach(([from, to, radius], index) => { start.set(...from); end.set(...to); const long = Math.max(.01, start.distanceTo(end)); turn.setFromUnitVectors(size.set(0, 1, 0), spotEnd.copy(end).sub(start).normalize()); matrix.compose(start.add(end).multiplyScalar(.5), turn, size.set(radius, long, radius)); mesh.setMatrixAt(index, matrix); });
    mesh.frustumCulled = false;
    group.add(mesh);
    return group;
  }
  const flat = (texture, w, h, color = 0xffffff, opacity = 1) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: texture, color, transparent: true, opacity, side: THREE.DoubleSide, alphaTest: .04}));

  /** A person or thing with its real body; a size changed by hand stretches it. */
  function modelMesh(item, place) {
    const key = modelSizes[item.figure] ? item.figure : "person", real = modelSizes[key], entry = figures[key];
    const high = entry.lying ? place.width / real[0] * real[1] : place.people && real[1] > 1.3 ? Math.max(1.45, place.height) : place.height, stretch = entry.lying ? 1 : clamp(item.width / item.height / entry.ratio, .2, 5), scale = high / real[1];
    const node = new THREE.Group(), mesh = new THREE.Mesh(modelGeometry(THREE, key, item.color?.slice(0, 7) ?? null), litMaterial(THREE)), tilt = -(item.rotation ?? 0) * Math.PI / 180;
    mesh.scale.set(scale * stretch * (item.mirror ? -1 : 1), scale * (item.flipped ? -1 : 1), scale * Math.sqrt(stretch));
    mesh.position.y = high / 2 * (item.flipped ? 1 : -1);
    mesh.rotation.y = (item.turn ?? 0) * Math.PI / 180;
    node.add(mesh);
    node.rotation.z = tilt;
    const stands = !models[key].hang, above = clamp(item.lift ?? 0, 0, 8), wide = real[0] * scale * stretch, lift = (Math.abs(Math.cos(tilt)) * high + Math.abs(Math.sin(tilt)) * wide) / 2;
    node.position.set(place.x, stands ? lift + above : place.y, place.z);
    fixed.add(node);
    if (stands) {
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: poolTexture, color: 0x000000, transparent: true, opacity: .55, depthWrite: false}));
      shade.rotation.set(-Math.PI / 2, 0, (item.turn ?? 0) * Math.PI / 180); shade.scale.set(wide * 1.35 + .15, real[2] * scale * 1.35 + .15, 1); shade.position.set(place.x, above + .008, place.z); shade.renderOrder = 1;
      fixed.add(shade);
    }
    people.push({mesh, at: node.position, reach: Math.hypot(wide, high) / 2});
    if (signal && hasScreen(item)) for (const face of screenFaces[key]) pictureOn(mesh, face, {mirror: Boolean(item.mirror) !== Boolean(item.flipped), ratio: stretch});
  }
  /** The live picture of the projector or video wall, just in front of the face of a screen. */
  function pictureOn(body, [middle, low, w, h, front, turn = 0, from = 0, share = 1], {mirror, ratio}) {
    const sheet = document.createElement("canvas"), wide = w * ratio, most = 1024;
    sheet.width = Math.max(16, Math.round(wide >= h ? most : most * wide / h)); sheet.height = Math.max(16, Math.round(wide >= h ? most * h / wide : most));
    const map = new THREE.CanvasTexture(sheet), mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map}));
    map.colorSpace = THREE.SRGBColorSpace;
    mesh.position.set(middle, low + h / 2, front); mesh.rotation.y = turn * Math.PI / 180;
    body.add(mesh);
    pictures.push({sheet, map, from, share, mirror});
  }
  function drawPictures() {
    const video = signal?.video, size = signal?.size;
    if (!video || !size) return false;
    for (const {sheet, map, from, share, mirror} of pictures) {
      const paint = sheet.getContext("2d"), {width: w, height: h} = sheet, fit = fitPicture(size, {w, h}, {fill: signal.choice.fill, from, share});
      paint.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
      paint.fillStyle = "#000"; paint.fillRect(0, 0, w, h);
      if (fit) paint.drawImage(video, fit.source.x, fit.source.y, fit.source.w, fit.source.h, fit.target.x * w, fit.target.y * h, fit.target.w * w, fit.target.h * h);
      map.needsUpdate = true;
    }
    return pictures.length > 0;
  }
  function buildStage(drawings) {
    dispose(fixed);
    people = []; pictures = [];
    const wide = Math.max(14, space.width + 7), ground = box(60, .02, 60, floorMaterial);
    ground.position.set(0, -.36, 10);
    fixed.add(ground);
    const floor = drawings.find(item => item.floor), deck = box(floor ? Math.max(4, floor.width / unitsPerMetre) : wide, .34, 5.4, podium);
    deck.position.set(floor ? (floor.x - space.middle) / unitsPerMetre : 0, -.175, 1.5);
    fixed.add(deck);
    if (option.wall) { const back = box(46, space.height + 2.4, .06, wallMaterial); back.position.set(0, (space.height + 2.4) / 2 - .35, wall - .04); fixed.add(back); }
    // Corner blocks where trusses are connected.
    const trusses = drawings.filter(item => item.kind === "truss");
    for (const {x, y, members} of trussJoints(trusses.map(trussLine), .6)) {
      const line = linePoints(trusses[members[0]], space), own = trussLine(trusses[members[0]]);
      if (!line.length) continue;
      const near = own.map(([px, py], index) => [Math.hypot(px - x, py - y), index]).sort((a, b) => a[0] - b[0])[0][1], from = line[Math.min(near, line.length - 1)], thick = clamp((trusses[members[0]].thick ?? 5) / unitsPerMetre, .16, .5) * 1.12;
      const block = box(thick, thick, thick, metal);
      block.position.set(from[0] + (x - own[near][0]) / unitsPerMetre, from[1] - (y - own[near][1]) / unitsPerMetre, from[2]);
      fixed.add(block);
    }
    for (const item of drawings) {
      if (item.floor) continue;
      const place = objectPlace(item, space);
      if (item.kind === "truss" || item.kind === "line") {
        const points = linePoints(item, space);
        if (points.length < 2) continue;
        if (item.kind === "truss") fixed.add(trussMesh(points, clamp((item.thick ?? 5) / unitsPerMetre, .16, .5)));
        else for (let index = 1; index < points.length; index++) fixed.add(rod(points[index - 1], points[index], .02, new THREE.MeshStandardMaterial({color: new THREE.Color(item.color ?? "#aab2be")})));
      } else if (item.kind === "figure") {
        modelMesh(item, place);
      } else if (item.kind === "image") {
        const image = picture(item.src);
        if (!image) continue;
        const sheet = document.createElement("canvas"); sheet.width = image.naturalWidth || image.width || 64; sheet.height = image.naturalHeight || image.height || 64; sheet.getContext("2d").drawImage(image, 0, 0);
        const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace;
        const mesh = flat(map, place.width, place.height); mesh.position.set(place.x, place.y, place.z); mesh.rotation.z = -(item.rotation ?? 0) * Math.PI / 180; fixed.add(mesh);
      } else if (item.kind === "text") { const node = label(String(item.text ?? "").split("\n")[0].slice(0, 40), false); node.position.set(place.x, place.y, place.z); node.material.opacity = .7; fixed.add(node); }
      else {
        const mesh = item.round ? new THREE.Mesh(new THREE.CircleGeometry(.5, 40), new THREE.MeshBasicMaterial({side: THREE.DoubleSide})) : new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
        Object.assign(mesh.material, {transparent: true, opacity: .16, depthWrite: false}); mesh.material.color = new THREE.Color(item.fill ?? item.color ?? "#ffffff");
        mesh.scale.set(place.width, place.height, 1); mesh.position.set(place.x, place.y, place.z); mesh.rotation.z = -(item.rotation ?? 0) * Math.PI / 180; fixed.add(mesh);
      }
    }
  }

  /* ---------- fixtures with their light ---------- */
  const masks=new Map();
  function projection(optics) {
    if (!optics?.shape && optics?.focus == null) return poolTexture;
    const softness=Math.round(Math.min(1,optics.frost+2*Math.abs((optics.focus ?? .5)-.5))*16);
    const key=(optics.shape ?? "open")+":"+softness;
    if (masks.has(key)) return masks.get(key);
    const svg=optics.shape && goboMask(optics.shape);
    const texture=gradient(context=>{
      if (!svg) {
        const edge = .24 + softness / 16 * .56;
        const shade = context.createRadialGradient(64,64,0,64,64,64);
        shade.addColorStop(0,"#fff");
        shade.addColorStop(1-edge,"#fff");
        shade.addColorStop(1,"#fff0");
        context.fillStyle = shade;
        context.fillRect(0,0,128,128);
        return;
      }
      const image=new Image();
      image.onload=()=>{
        if (!masks.has(key)) return;
        context.filter="blur("+(softness*.65+.6)+"px)";
        context.drawImage(image,0,0);
        texture.needsUpdate=true;
        dirty=true;
      };
      image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
    });
    masks.set(key,texture);
    shared.add(texture);
    return texture;
  }
  function newBeam() {
    const material = new THREE.ShaderMaterial({...beamShader, uniforms: {color: {value: new THREE.Color(1, 1, 1)}, level: {value: 0}, fade: {value: .5}}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide});
    const mesh = new THREE.Mesh(cone, material), pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: poolTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0}));
    mesh.visible = pool.visible = false; mesh.renderOrder = 5; pool.renderOrder = 4; mesh.frustumCulled = pool.frustumCulled = false;
    lights.add(mesh, pool);
    return {mesh, pool};
  }
  let haloTexture = null;
  /** Soft light around long lamps: bright in the middle line, nothing at the edges. */
  function haloMap() {
    if (haloTexture) return haloTexture;
    const sheet = document.createElement("canvas"); sheet.width = sheet.height = 64;
    const paint = sheet.getContext("2d"), up = paint.createLinearGradient(0, 0, 0, 64);
    for (const [at, value] of [[0, 0], [.3, 40], [.5, 200], [.7, 40], [1, 0]]) up.addColorStop(at, `rgb(${value},${value},${value})`);
    paint.fillStyle = up; paint.fillRect(0, 0, 64, 64);
    const along = paint.createLinearGradient(0, 0, 64, 0);
    for (const [at, value] of [[0, 0], [.08, 255], [.92, 255], [1, 0]]) along.addColorStop(at, `rgb(${value},${value},${value})`);
    paint.globalCompositeOperation = "multiply"; paint.fillStyle = along; paint.fillRect(0, 0, 64, 64);
    return haloTexture = new THREE.CanvasTexture(sheet);
  }
  function haloOf(wide, high) { const halo = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({map: haloMap(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0})); halo.position.z = .07; return halo; }
  function buildFixtures(items, infoOf) {
    dispose(lights);
    corners = [...items.filter(item => !(item.kind === "lamp" && infoOf(item.uuid).depth > 6)).map(item => { const {x, y, z} = fixturePlace(item, space, infoOf(item.uuid).depth); return [x, y + .4, z]; }), ...people.map(({at}) => [at.x, at.y, at.z])];
    const chosen = selected();
    units = items.map(item => {
      const info = infoOf(item.uuid), place = fixturePlace(item, space, info.depth), hanging = isHanging(place, info.tiltZero), group = new THREE.Group(), turn = -item.rotation * Math.PI / 180;
      group.position.set(place.x, place.y, place.z);
      const lens = new THREE.MeshBasicMaterial({color: 0x17181c}), cells = [];
      let head = null;
      if (item.kind === "hose" || item.kind === "chain") {
        const long = Math.max(.22, item.width / unitsPerMetre), deep = item.kind === "chain" ? Math.max(.12, item.height / unitsPerMetre) : 0, body = new THREE.Group(), glass = new THREE.MeshBasicMaterial({color: 0x17181c});
        body.rotation.z = turn;
        if (deep) {
          const {swags, list} = bulbs(item.width, item.height), wire = new THREE.MeshStandardMaterial({color: 0x24262c}), drop = down => deep / 2 - down * deep * .8;
          for (let swag = 0; swag < swags; swag++) for (let part = 0; part < 8; part++) { const at = share => [((swag + share) / swags - .5) * long, drop(4 * share * (1 - share)), 0]; body.add(rod(at(part / 8), at((part + 1) / 8), .008, wire)); }
          const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 10, 8), glass, list.length), place = new THREE.Matrix4();
          list.forEach(([across, down], index) => mesh.setMatrixAt(index, place.makeTranslation(across * long, drop(down) - .05, 0)));
          mesh.frustumCulled = false; mesh.material = glass; body.add(mesh); cells.push(mesh);
        } else { const tube = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, long, 10), glass); tube.rotation.z = Math.PI / 2; body.add(tube); cells.push(tube); }
        // A soft glow around it.
        const halo = haloOf(long * 1.05, item.kind === "hose" ? .5 : deep + .5);
        body.add(halo); group.userData.halo = halo;
        group.add(body);
      } else if (isLong(item.kind) || isWide(item.kind)) {
        const long = Math.max(.22, item.width / unitsPerMetre), high = isLong(item.kind) ? .09 : Math.max(.16, item.height / unitsPerMetre), count = isLong(item.kind) ? clamp(item.cells, 1, 24) : clamp(item.cells, 1, 6), body = box(long, high, .11, dark);
        body.rotation.z = turn;
        // The lamps are on the side the light goes to.
        const face = lightDirection(item, {}, place, hanging), out = new Vector3(...face).applyAxisAngle(new Vector3(0, 0, 1), -turn), ahead = Math.abs(out.z) > .7;
        for (let index = 0; index < count; index++) { const lamp = new THREE.Mesh(new THREE.BoxGeometry(long / count * .82, ahead ? high * .72 : .02, ahead ? .02 : .08), new THREE.MeshBasicMaterial({color: 0x17181c})); lamp.position.set(-long / 2 + long / count * (index + .5), ahead ? 0 : Math.sign(out.y || -1) * high / 2, ahead ? .06 : 0); body.add(lamp); cells.push(lamp); }
        if (item.kind === "tube") { const halo = haloOf(long * 1.1, .7); body.add(halo); group.userData.halo = halo; }
        group.add(body);
      } else if (item.moving) {
        const side = hanging ? 1 : -1, base = box(.26, .09, .24, dark), yoke = new THREE.Group();
        base.position.y = side * .25; group.add(base);
        for (const x of [-.13, .13]) { const arm = box(.035, .25, .09, dark); arm.position.set(x, side * .1, 0); yoke.add(arm); }
        head = new THREE.Group();
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(.095, .075, .25, 20), dark), glass = new THREE.Mesh(new THREE.CircleGeometry(.082, 20), lens);
        glass.rotation.x = -Math.PI / 2; glass.position.y = .127; head.add(tube, glass); group.add(yoke, head); group.userData.yoke = yoke;
      } else {
        head = new THREE.Group();
        const small = item.kind === "lamp" ? .08 : .1, tube = new THREE.Mesh(new THREE.CylinderGeometry(small, small * .82, .2, 20), dark), glass = new THREE.Mesh(new THREE.CircleGeometry(small * .88, 20), lens);
        glass.rotation.x = -Math.PI / 2; glass.position.y = .102; head.add(tube, glass); group.add(head);
      }
      const touch = new THREE.Mesh(isWide(item.kind) ? new THREE.BoxGeometry(Math.max(.4, item.width / unitsPerMetre), .35, .35) : new THREE.SphereGeometry(.3, 8, 6), new THREE.MeshBasicMaterial());
      touch.visible = false; touch.rotation.z = isWide(item.kind) ? turn : 0; touch.userData.uuid = item.uuid; group.add(touch);
      const picked = chosen.has(item.uuid);
      if (option.names || picked) { const name = label(item.name, picked); name.position.set(0, place.y < .6 ? -.28 : .42, 0); group.add(name); }
      lights.add(group);
      const beams = Array.from({length: glowsOnly(item.kind) ? 0 : isLong(item.kind) ? Math.min(cells.length, 8) : isWide(item.kind) ? Math.min(cells.length, 2) : 1}, newBeam);
      return {item, place, hanging, group, head, lens, cells, beams, touch, turn, picked, long: Math.max(.22, item.width / unitsPerMetre)};
    });
    lastKey = "";
  }

  const up = new Vector3(0, 1, 0), back = new Vector3(0, -1, 0), spot = new Vector3(), quaternion = new THREE.Quaternion();
  function shine({mesh, pool}, from, direction, spread, color, level, narrow, item) {
    const on = level > .004 && !item.hidden;
    mesh.visible = pool.visible = on;
    if (!on) return null;
    const end = beamEnd({x: from.x, y: from.y, z: from.z}, direction, {wall: option.wall ? wall : -30, most: 13}), open = Math.min(1.35, Math.tan(spread / 2)), wide = narrow + open * end.far;
    // The cylinder becomes a cone: the narrow end at the lens, the wide one where the light lands.
    const top = narrow / wide, places = mesh.geometry === cone ? null : mesh.geometry;
    if (!places || Math.abs((places.userData.top ?? -1) - top) > .004) { if (places) places.dispose(); mesh.geometry = new THREE.CylinderGeometry(top, 1, 1, 28, 1, true); mesh.geometry.userData.top = top; }
    quaternion.setFromUnitVectors(back, spot.set(...direction));
    mesh.quaternion.copy(quaternion);
    mesh.scale.set(wide, end.far, wide);
    mesh.position.set(from.x + direction[0] * end.far / 2, from.y + direction[1] * end.far / 2, from.z + direction[2] * end.far / 2);
    mesh.material.uniforms.color.value.setRGB(...color);
    mesh.material.uniforms.level.value = level * option.haze * clamp(1.5 - wide * .16, .4, 1.4);
    mesh.material.uniforms.fade.value = end.on === "air" ? .75 : .06;
    pool.visible = end.on !== "air";
    if (pool.visible) {
      const slope = Math.max(.22, Math.abs(end.on === "floor" ? direction[1] : direction[2])), stretch = wide * 2.2;
      pool.material.color.setRGB(...color);
      pool.material.opacity = clamp(level * (end.on === "wall" ? .42 : .62) * slope ** .5 * (.45 + .8 / (1 + wide)));
      if (end.on === "floor") { const outside = Math.abs(end.point[2] - 1.5) > 2.75; pool.position.set(end.point[0], outside ? -.33 : .012, end.point[2]); pool.rotation.set(-Math.PI / 2, 0, -Math.atan2(direction[2], direction[0])); pool.scale.set(stretch / slope, stretch, 1); }
      else { pool.position.set(end.point[0], end.point[1], wall + .012); pool.rotation.set(0, 0, Math.atan2(direction[1], direction[0])); pool.scale.set(stretch / slope, stretch, 1); }
    }
    return end;
  }

  /** lit: what the drawing works out for every fixture {item, value, cells, level, color}. */
  function paintLights(lit) {
    const rays = [];
    for (const [index, unit] of units.entries()) {
      const {value = {}, cells = null, level = 0, color = [1, 1, 1]} = lit[index] ?? {}, {item, place} = unit, direction = lightDirection(item, value, place, unit.hanging), bright = level ** .75;
      const optics=lit[index]?.optics;
      const aperture=optics ? (1-.82*optics.iris)*(1+.45*optics.frost) : 1;
      for(const beam of unit.beams)beam.pool.material.map=projection(optics);
      const spread = aperture*(value.zoom !== undefined && value.zoom !== null ? (5 + clamp(value.zoom) * 45) * Math.PI / 180 : (item.spread || (item.kind === "lamp" ? 46 : item.kind === "blinder" ? 60 : 24)) * Math.PI / 180);
      if (unit.head) {
        unit.head.quaternion.setFromUnitVectors(up, spot.set(...direction));
        const yoke = unit.group.userData.yoke;
        if (yoke) yoke.rotation.y = -(item.home + (item.flip ? value.pan ?? 0 : -(value.pan ?? 0))) + Math.PI / 2;
        unit.lens.color.setRGB(...color.map(part => .07 + part * bright));
        shine(unit.beams[0], spot.set(place.x + direction[0] * .12, place.y + direction[1] * .12, place.z + direction[2] * .12).clone(), direction, spread, color, bright, .075, item);
        if (level > .02) rays.push({place, direction, color, level: bright, spread});
        // A chosen moving head shows where it points even while its light is off.
        else if (item.moving && unit.picked) shine(unit.beams[0], spot.set(place.x + direction[0] * .12, place.y + direction[1] * .12, place.z + direction[2] * .12).clone(), direction, spread, [.75, .85, 1], .34, .075, item);
      } else {
        const list = cells ?? [{level, color}];
        for (const [at, lamp] of unit.cells.entries()) { const cell = list[Math.floor(at * list.length / unit.cells.length)]; lamp.material.color.setRGB(...cell.color.map(part => .06 + part * cell.level ** .7)); }
        const halo = unit.group.userData.halo;
        if (halo) { halo.material.color.setRGB(...color); halo.material.opacity = bright * .55; if (level > .02) rays.push({place, direction: [0, 0, 1], color, level: level * .25, spread: 2.6}); }
        for (const [at, beam] of unit.beams.entries()) {
          const cell = list[Math.floor((at + .5) * list.length / unit.beams.length)], along = ((at + .5) / unit.beams.length - .5) * unit.long;
          const from = new Vector3(place.x + Math.cos(unit.turn) * along, place.y + Math.sin(unit.turn) * along, place.z);
          shine(beam, from, direction, spread, cell.color, cell.level ** .75 * (unit.beams.length > 2 ? .5 : .9), unit.long / unit.beams.length * .42, item);
          if (cell.level > .02) rays.push({place: from, direction, color: cell.color, level: cell.level * .4, spread});
        }
      }
    }
    // People and things are lit by the beams that meet them; the strongest ones count.
    for (const {mesh, at, reach} of people) {
      const near = [];
      for (const {place, direction, color, level, spread} of rays) {
        const x = at.x - place.x, y = at.y - place.y, z = at.z - place.z, far = Math.hypot(x, y, z) || 1, off = Math.acos(clamp((x * direction[0] + y * direction[1] + z * direction[2]) / far, -1, 1)) - Math.atan2(reach, far);
        if (off < spread / 2) near.push({weight: level * clamp(1.3 - off / Math.max(.1, spread / 2), .1, 2) / (1 + far * .09), at: [place.x, place.y, place.z], way: direction, color: color.map(part => part ** 2.2 * level), edge: Math.cos(spread / 2)});
      }
      lightModel(mesh.material, near.sort((a, b) => b.weight - a.weight).slice(0, lampsPerModel), .12 + option.house * .8);
    }
  }

  /* ---------- camera ---------- */
  function place() {
    // As far away as everything needs to be in the picture; a few things that hang far away do not count.
    const wide = Math.tan(camera.fov * Math.PI / 360), need = cameraDistance(corners, {yaw: view.yaw, pitch: view.pitch, middle: [0, space.height * .46, .6], wide: wide * .9, aspect: camera.aspect}), far = need / view.zoom, middle = new Vector3(view.x, space.height * .46 + view.y, .6);
    camera.position.set(middle.x + Math.sin(view.yaw) * Math.cos(view.pitch) * far, Math.max(-.1, middle.y + Math.sin(view.pitch) * far), middle.z + Math.cos(view.yaw) * Math.cos(view.pitch) * far);
    const seat=seatPose(view.seat);
    if (seat) {
      camera.position.set(space.width*seat.offset,seat.eye,seat.distance);
      const target=new Vector3(view.x,1.35+view.y,.6);
      target.sub(camera.position).applyAxisAngle(up,view.yaw);
      target.y+=Math.tan(view.pitch)*seat.distance;
      middle.copy(target.add(camera.position));
    }
    const lens=seat ? view.zoom : 1;
    if (camera.zoom!==lens) {camera.zoom=lens;camera.updateProjectionMatrix();}
    camera.lookAt(middle);
    // Seen from behind the wall would hide everything.
    for (const child of fixed.children) if (child.material === wallMaterial) child.visible = camera.position.z > wall;
  }
  function look(name) {
    if (name && typeof name==="object") {
      if (!["yaw","pitch","zoom","x","y"].every(k=>Number.isFinite(name[k]))) return;
      view={seat:seatPose(name.seat)?name.seat:null,yaw:name.yaw,pitch:clamp(name.pitch,-.12,1.5),zoom:clamp(name.zoom,.4,6),x:clamp(name.x,-20,20),y:clamp(name.y,-6,10)};
      dirty=true;
      return;
    }
    view.seat=seatPose(name) ? name : null;
    if (view.seat) { Object.assign(view,{yaw:0,pitch:0,x:0,y:0,zoom:1});dirty=true;return; }
    Object.assign(view, {zoom: 1, x: 0, y: 0}, {front: {yaw: 0, pitch: .1}, left: {yaw: -.62, pitch: .2}, right: {yaw: .62, pitch: .2}, audience: {yaw: .12, pitch: -.02, zoom: 1.12}, top: {yaw: 0, pitch: 1.45}, back: {yaw: Math.PI + .25, pitch: .16, zoom: 1.2}}[name] ?? {yaw: .32, pitch: .16});
    dirty = true;
  }
  let drag = null;
  canvas.addEventListener("pointerdown", event => {
    if (event.button > 2) return;
    canvas.focus({preventScroll: true});
    canvas.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, view: {...view}, move: event.shiftKey || event.button > 0, moved: false, button: event.button};
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.move) { const scale = (space.width + 2) / Math.max(300, width) / view.zoom; view.x = clamp(drag.view.x - dx * scale * Math.cos(view.yaw), -20, 20); view.y = clamp(drag.view.y + dy * scale, -6, 10); }
    else { view.yaw = drag.view.yaw - dx * .006; view.pitch = clamp(drag.view.pitch + dy * .005, -.12, 1.5); }
    dirty = true;
  });
  const under = event => {
    const area = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((event.clientX - area.left) / area.width * 2 - 1, 1 - (event.clientY - area.top) / area.height * 2), camera);
    for (const {group} of units) group.updateMatrixWorld();
    return ray.intersectObjects(units.map(unit => unit.touch), false)[0]?.object.userData.uuid ?? null;
  };
  for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, event => {
    if (drag?.id !== event.pointerId) return;
    const done = drag;
    drag = null;
    if (done.moved || type === "pointercancel" || !selectable()) return;
    if (done.button === 0) onPick(under(event), event); else if (done.button === 2) onMenu(event, under(event));
  });
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("dblclick", event => { const uuid = under(event); if (uuid) onOpen(uuid); else look(""); });
  const zoom = next => { view.zoom = clamp(next, .4, 6); dirty = true; };

  return {
    node: canvas, look, zoom, cameraPose:()=>({...view}),
    get zoomed() { return view.zoom; },
    get options() { return {...option}; },
    set({on, ...changes}) {
      const resize=changes.quality!==option.quality;
      Object.assign(option, changes);
      if (resize && width && height) this.resize(width,height);
    },
    needs: key => key !== lastKey,
    resize(w, h) { if (!w || !h) return; width = w; height = h; renderer.setPixelRatio(Math.min(option.quality ?? 1.5, globalThis.devicePixelRatio || 1)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; },
    /** The stage or the selection may have changed; infoOf(uuid) → {tiltZero, depth}. */
    update(items, drawings, infoOf) {
      const nextStage = JSON.stringify([items.map(({uuid, x, y, width: w, height: h}) => [uuid, x, y, w, h]), drawings, option.wall, drawings.filter(item => item.kind === "image").map(item => Boolean(picture(item.src)))]);
      const nextLight = JSON.stringify([nextStage.length, option.names, items.map(({uuid, name, rotation, home, kind, cells, hidden, away, flip, spread, moving}) => [uuid, name, rotation, home, kind, cells, hidden, away, flip, spread, moving, infoOf(uuid)]), [...selected()]]);
      const room = JSON.stringify([option.house, option.haze]);
      if (nextStage === stageSignature && nextLight === lightSignature && room === roomSignature) return;
      if (nextStage !== stageSignature) { space = stageSpace(items, drawings); buildStage(drawings); }
      if (nextStage !== stageSignature || nextLight !== lightSignature) buildFixtures(items, infoOf);
      stageSignature = nextStage; lightSignature = nextLight; roomSignature = room; lastKey = "";
      ambient.intensity = .45 + option.house * 3; sun.intensity = .25 + option.house * 2.1;
      dirty = true;
    },
    /** The live picture was switched on or off: the screens are built anew. */
    showPicture(source) { signal = source?.video ? source : null; stageSignature = ""; dirty = true; },
    /** A new picture of the video input; true if a screen shows it. */
    newPicture() { const drawn = drawPictures(); if (drawn) dirty = true; return drawn; },
    /** Paints only when the light or the view changed. */
    paint(lit, key) {
      if (!width || (!dirty && key === lastKey)) return;
      if (key !== lastKey && lit) paintLights(lit);
      lastKey = key; dirty = false;
      place();
      renderer.render(scene, camera);
    },
    /** Picture of the view, for "Als Bild sichern". */
    snapshot() { place(); renderer.render(scene, camera); return canvas.toDataURL("image/png"); },
    destroy() {
      dispose(fixed); dispose(lights);
      for(const texture of masks.values()) texture.dispose();
      masks.clear();
      renderer.dispose();canvas.remove();
    }
  };
}
