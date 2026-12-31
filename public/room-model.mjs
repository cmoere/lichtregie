import {roomProps} from "./room-props.mjs";
import {models, shapesOf} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";

// Room model in metres: the size of the room and the objects in it (walls, platforms, trusses,
// pillars, balcony, pews …). Positions are stored in percent of the room (as the flat plan does),
// so every view and the printed plan stay in step; this module converts to and from metres.

export const defaultRoom = Object.freeze({width: 12, depth: 8, height: 6});

/**
 * Object kinds with default size (m): w = width, d = depth, z = height above floor, h = own height.
 * shape decides how the 2D and 3D views draw it, group sorts the picker, material the 3D surface.
 */
const kind = (label, group, w, d, z, h, shape = "box", material = "box") => ({label, group, w, d, z, h, shape, material});
export const objectGroups = Object.freeze({
  building: "Gebäude", stage: "Bühne und Technik", rigging: "Traversen, Strom und DMX", power: "Steckdosen, Strom und Netzwerk", ways: "Kabelwege", audio: "Ton und Instrumente",
  event: "Veranstaltungsausstattung", church: "Kirche", furniture: "Möbel und Ausstattung", people: "Personen und Pflanzen",
  decor: "Dekoration und Kulissen", notes: "Beschriftung und Maße"
});
/** Kinds that already existed and take the body of a model in 3D. */
export const roomBodies = Object.freeze({speaker: "speaker", sub: "subwoofer", wedge: "monitor", camera: "camera", lectern: "desk", altar: "altar", cross: "cross", font: "font", candle: "candle",
  christmastree: "tree", chair: "chair", piano: "piano", person: "person", plant: "plant", drumKit: "kit", table: "table", sofa: "sofa", standingTable: "hightable", communionTable: "communion",
  doubleDoor: "doordouble", ledwall: "ledwall", djBooth: "djbooth", crowdBarrier: "barrier", organ: "churchorgan"});
const simpleKinds = {
  // Building
  wall: kind("Wand", "building", 4, 0.25, 0, null, "wall", "wall"),
  pillar: kind("Säule", "building", 0.6, 0.6, 0, null, "cylinder", "stone"),
  column: kind("Pfeiler (eckig)", "building", 0.6, 0.6, 0, null, "box", "stone"),
  door: kind("Tür", "building", 1.2, 0.25, 0, 2.1, "box", "door"),
  window: kind("Fenster", "building", 1.5, 0.25, 1.2, 2, "box", "window"),
  balcony: kind("Empore", "building", 8, 3, 3, 0.3, "balcony", "stage"),
  stairs: kind("Treppe", "building", 1.2, 3, 0, 1.5, "steps", "stage"),
  ramp: kind("Rampe", "building", 1.2, 3, 0, 0.4, "ramp", "stage"),
  railing: kind("Geländer", "building", 3, 0.08, 0, 1.0, "railing", "metal"),
  beam: kind("Deckenbalken", "building", 8, 0.3, 5, 0.3, "box", "wood"),
  niche: kind("Nische / Aussparung", "building", 2, 0.6, 0, 3, "flat", "outside"),
  exit: kind("Notausgang", "building", 1.2, 0.25, 0, 2.1, "box", "exit"),
  socket: kind("Stromanschluss", "building", 0.3, 0.2, 0.3, 0.15, "box", "socket"),
  // Stage and technology
  stage: kind("Podest / Bühne", "stage", 6, 3, 0, 0.6, "box", "stage"),
  steps: kind("Stufen", "stage", 4, 0.9, 0, 0.5, "steps", "stage"),
  truss: kind("Traverse", "stage", 6, 0.3, 4.5, 0.3, "truss", "truss"),
  trusstower: kind("Traversenturm", "stage", 0.3, 0.3, 0, 4, "truss", "truss"),
  pipe: kind("Hängezug / Stange", "stage", 6, 0.05, 5, 0.05, "cylinderX", "metal"),
  stand: kind("Lichtstativ", "stage", 0.8, 0.8, 0, 3, "stand", "metal"),
  screen: kind("Leinwand", "stage", 4, 0.1, 1.5, 2.25, "box", "screen"),
  ledwall: kind("LED-Wand", "stage", 4, 0.15, 0.5, 2.5, "box", "ledwall"),
  monitor: kind("Bildschirm / TV", "stage", 1.2, 0.08, 1.2, 0.7, "box", "ledwall"),
  speaker: kind("Lautsprecher", "stage", 0.5, 0.45, 0, 0.8, "speaker", "speaker"),
  sub: kind("Subwoofer", "stage", 0.7, 0.7, 0, 0.6, "speaker", "speaker"),
  wedge: kind("Bühnenmonitor", "stage", 0.6, 0.45, 0, 0.35, "box", "speaker"),
  foh: kind("Technikplatz / FOH", "stage", 2.4, 1, 0, 0.9, "box", "desk"),
  camera: kind("Kamera", "stage", 0.6, 0.6, 0, 1.6, "camera", "metal"),
  drums: kind("Schlagzeugpodest", "stage", 2.5, 2, 0, 0.4, "box", "stage"),
  riser: kind("Chorpodest", "stage", 4, 1.5, 0, 0.6, "steps", "stage"),
  curtain: kind("Vorhang", "stage", 6, 0.15, 0, 4, "curtain", "curtain"),
  backdrop: kind("Hintergrund / Prospekt", "stage", 6, 0.05, 0, 4, "box", "curtain"),
  hazer: kind("Nebel / Hazer", "stage", 0.5, 0.35, 0, 0.3, "box", "metal"),
  // Church
  altar: kind("Altar", "church", 2, 0.9, 0, 1, "box", "wood"),
  lectern: kind("Kanzel / Pult", "church", 0.8, 0.6, 0, 1.2, "box", "wood"),
  font: kind("Taufbecken", "church", 0.8, 0.8, 0, 1, "font", "stone"),
  cross: kind("Kreuz", "church", 1.2, 0.15, 1, 2, "cross", "wood"),
  organ: kind("Orgel", "church", 4, 2, 0, 5, "organ", "wood"),
  candle: kind("Kerzenständer", "church", 0.3, 0.3, 0, 1.2, "candle", "metal"),
  pews: kind("Bankreihen", "church", 4, 6, 0, 0.9, "pews", "wood"),
  christmastree: kind("Weihnachtsbaum", "church", 1.6, 1.6, 0, 3, "tree", "tree"),
  // Furniture
  chairs: kind("Stuhlreihen", "furniture", 4, 4, 0, 0.85, "chairs", "chair"),
  chair: kind("Stuhl", "furniture", 0.5, 0.5, 0, 0.85, "chairs", "chair"),
  table: kind("Tisch", "furniture", 1.6, 0.8, 0, 0.75, "box", "wood"),
  roundtable: kind("Runder Tisch", "furniture", 1.6, 1.6, 0, 0.75, "cylinder", "wood"),
  counter: kind("Theke", "furniture", 3, 0.7, 0, 1.1, "box", "desk"),
  piano: kind("Klavier / Flügel", "furniture", 1.5, 1.8, 0, 1, "box", "piano"),
  cabinet: kind("Schrank / Regal", "furniture", 1.2, 0.5, 0, 2, "box", "wood"),
  rug: kind("Teppich / Bodenfläche", "furniture", 3, 2, 0, 0.02, "flat", "rug"),
  box: kind("Objekt", "furniture", 1, 1, 0, 1, "box", "box"),
  // People and plants
  person: kind("Person", "people", 0.5, 0.35, 0, 1.75, "person", "person"),
  plant: kind("Pflanze", "people", 0.7, 0.7, 0, 1.2, "plant", "tree"),
  // Notes
  text: kind("Text", "notes", 3, 0.5, 0, 0.5, "text", "box"),
  dimension: kind("Maßlinie", "notes", 4, 0.2, 0, 0.01, "dimension", "box"),
  line: kind("Linie", "notes", 4, 0.1, 0, 0.01, "line", "box"),
  arc: kind("Bogen", "notes", 2, 2, 0, 0.01, "arc", "box"),
  area: kind("Bereich markieren", "notes", 3, 3, 0, 0.01, "flat", "area"),
  ...roomProps
};
/** Everything from the list of the light desk, with its real size and body. The kind is stored in projects as "model_…". */
const modelGroups = {people: "people", music: "audio", gear: "stage", build: "stage", church: "church", furniture: "furniture", nature: "people", deco: "decor", scenery: "decor"};
const known = new Set(Object.values(simpleKinds).map(({label}) => label.toLowerCase())), used = new Set(Object.values(roomBodies));
const modelKinds = Object.fromEntries(Object.entries(models).filter(([key, {name}]) => !used.has(key) && !known.has(name.toLowerCase())).map(([key, {name, group, hang, words, of}]) => {
  const [w, h, d] = modelSizes[key];
  return [`model_${key}`, {...kind(name, modelGroups[group], Math.max(.05, w), Math.max(.05, d), hang ? 2.2 : 0, h, "model", "model"), model: key, keywords: of ? `${words} ${models[of].name}` : words, ...(of ? {of} : {})}];
}));
export const objectKinds = Object.freeze({...simpleKinds, ...modelKinds});
export const objectKindIds = Object.keys(objectKinds);

/** Body → kind of the plan: its own kind, or the one that already existed under this name. */
const byLabel = new Map(Object.entries(simpleKinds).map(([id, {label}]) => [label.toLowerCase(), id])), byBody = new Map(Object.entries(roomBodies).map(([id, key]) => [key, id]));
const kindOfBody = key => modelKinds[`model_${key}`] ? `model_${key}` : byBody.get(key) ?? byLabel.get(models[key].name.toLowerCase());
const versions = new Map();
for (const key of Object.keys(models)) if (!models[key].of) { const all = shapesOf(key).map(shape => ({kind: kindOfBody(shape), body: shape})); if (all.length > 1) for (const {kind} of all) versions.set(kind, all); }
/** All versions of an object: [{kind, body}], the usual one first; empty if there is only one. */
export const kindVersions = id => versions.get(id) ?? [];
/** The usual version of an object; lists for browsing show only this one. */
export const mainKind = id => versions.get(id)?.[0].kind ?? id;
export const mainKindIds = objectKindIds.filter(id => mainKind(id) === id);

export function searchRoomObjects(query, translate = text => text) {
  const normalize = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("ß","ss");
  const terms = normalize(query).trim().split(/\s+/u).filter(Boolean);
  if (!terms.length) return mainKindIds;
  return objectKindIds.filter(id => {
    const {label,group,keywords} = objectKinds[id];
    const category = objectGroups[group];
    const text = normalize([id,label,translate(label),category,translate(category),keywords].join(" "));
    return terms.every(term=>text.includes(term));
  });
}

const finite = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const round = (value, step = 0.01) => Math.round(value / step) * step;
const hexColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;

export function normalizeRoom(value) {
  const room = {
    width: finite(value?.width, 2, 200) ? round(value.width) : defaultRoom.width,
    depth: finite(value?.depth, 2, 200) ? round(value.depth) : defaultRoom.depth,
    height: finite(value?.height, 2, 60) ? round(value.height) : defaultRoom.height
  };
  const background = value?.background;
  if (background && typeof background.src === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(background.src) &&
    background.src.length <= 2_000_000) {
    room.background = {src: background.src, opacity: finite(background.opacity, 0.05, 1) ? background.opacity : 0.5};
  }
  return room;
}

/** Normalizes a plan object (percent coordinates) incl. the 3D details; null if invalid. */
export function normalizeObject(item) {
  if (!item || !objectKindIds.includes(item.kind) || typeof item.name !== "string" ||
    ![item.x, item.y, item.width, item.height].every(value => finite(value, 0, 100))) return null;
  const text = typeof item.text === "string" ? item.text.trim().slice(0, 200) : "";
  const color = hexColor(item.color);
  return withPlanPhotos({kind: item.kind, name: item.name.trim().slice(0, 40), x: item.x, y: item.y, width: item.width, height: item.height,
    ...(finite(item.z, 0, 60) ? {z: round(item.z)} : {}), ...(finite(item.h, 0.01, 60) ? {h: round(item.h)} : {}),
    ...(finite(item.rotation, -360, 360) && item.rotation ? {rotation: Math.round(item.rotation) % 360} : {}),
    ...(text ? {text} : {}), ...(finite(item.size, 0.05, 5) ? {size: round(item.size)} : {}),
    ...(color ? {color} : {}), ...(item.locked === true ? {locked: true} : {}), ...(item.hidden3d === true ? {hidden3d: true} : {}),
    // What the cable plan needs: a name of its own for the cables, and the data of sockets.
    ...(typeof item.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(item.id) ? {id: item.id} : {}),
    ...(typeof item.circuit === "string" && item.circuit.trim() ? {circuit: item.circuit.trim().slice(0, 40)} : {}),
    ...(finite(item.amps, 1, 400) ? {amps: Math.round(item.amps)} : {}), ...(finite(item.outlets, 1, 64) ? {outlets: Math.round(item.outlets)} : {}),
    ...(item.kind === "arc" && finite(item.start, -720, 720) && finite(item.end, -720, 720) ? {start: Math.round(item.start), end: Math.round(item.end)} : {})}, item.photos);
}

/** Object in metres: centre (cx, cy), size (w, d), base height z, own height h, rotation. */
export function objectMeters(item, room) {
  const kind = objectKinds[item.kind] ?? objectKinds.box;
  const w = item.width / 100 * room.width;
  const d = item.height / 100 * room.depth;
  return {kind: item.kind, name: item.name, w, d, cx: item.x / 100 * room.width + w / 2, cy: item.y / 100 * room.depth + d / 2,
    z: item.z ?? kind.z, h: item.h ?? kind.h ?? room.height, rotation: item.rotation ?? 0,
    text: item.text ?? "", size: item.size ?? 0.4, color: item.color ?? null, locked: item.locked === true, hidden3d: item.hidden3d === true,
    start: item.start ?? 0, end: item.end ?? 90, id: item.id, circuit: item.circuit, amps: item.amps, outlets: item.outlets, photos: item.photos};
}

/** Back to percent (clamped into the room). */
export function objectFromMeters({kind, name, cx, cy, w, d, z, h, rotation, text, size, color, locked, hidden3d, start, end, id, circuit, amps, outlets, photos}, room) {
  const width = Math.min(100, Math.max(0.2, w / room.width * 100));
  const height = Math.min(100, Math.max(0.2, d / room.depth * 100));
  const x = Math.min(100 - width, Math.max(0, (cx - w / 2) / room.width * 100));
  const y = Math.min(100 - height, Math.max(0, (cy - d / 2) / room.depth * 100));
  const defaults = objectKinds[kind] ?? objectKinds.box;
  return normalizeObject({kind, name: name ?? "", x: round(x, 0.001), y: round(y, 0.001), width: round(width, 0.001), height: round(height, 0.001),
    ...(Number.isFinite(z) && z !== defaults.z ? {z} : {}), ...(Number.isFinite(h) && h !== defaults.h ? {h} : {}), rotation: rotation || 0,
    text, ...(Number.isFinite(size) && size !== 0.4 ? {size} : {}), color, locked, hidden3d, start, end, id, circuit, amps, outlets, photos});
}

/** The same object in another version: place, turn, colour and own scale stay; the usual name changes with it. */
export function otherVersion(item, next, room) {
  const m = objectMeters(item, room), from = objectKinds[item.kind], to = objectKinds[next];
  const scale = (value, old, now) => value * now / old;
  return {...objectFromMeters({...m, kind: next, name: !item.name || item.name === from.label ? to.label : item.name, w: scale(m.w, from.w, to.w), d: scale(m.d, from.d, to.d),
    h: item.h === undefined ? undefined : scale(m.h, from.h ?? m.h, to.h ?? m.h), z: item.z}, room), ...(item.id ? {id: item.id} : {})};
}

/** New object of a kind in the middle of the room (or at a point in metres). */
export function createObject(kind, room, at = null) {
  const defaults = objectKinds[kind] ?? objectKinds.box;
  const w = Math.min(defaults.w, room.width);
  const d = Math.min(defaults.d, room.depth);
  return objectFromMeters({kind, name: kind === "text" ? "" : defaults.label, cx: at?.[0] ?? room.width / 2, cy: at?.[1] ?? room.depth / 2, w, d,
    ...(kind === "text" ? {text: "Text", size: 0.4} : {})}, room);
}

export function interfaceRouteObjects(room) {
  const y = room.depth*.77;
  const nodes = [[.1,"Gemeinde-Mac","lightComputer"],[.28,"USB-Sender","usbExtenderSender"],[.51,"USB-Empfänger","usbExtenderReceiver"],
    [.71,"EUROLITE MK2","usbDmxInterface"],[.9,"DMX-Strang","dmxSplitter"]];
  const links = [["USB","#3c6f7b"],["CAT","#3c6f7b"],["USB","#3c6f7b"],["DMX","#8055af"]];
  const w = room.width*.14;
  const d = room.depth*.12;
  const result = nodes.map(([fraction,name,kind]) => objectFromMeters({kind,name,cx:fraction*room.width,cy:y,w,d},room));
  links.forEach(([text,color],index) => {
    const [from] = nodes[index];
    const [to] = nodes[index+1];
    const cx = (from+to)/2*room.width;
    result.push(objectFromMeters({kind:"line",name:text+"-Leitung",cx,cy:y,w:(to-from)*room.width-w,d:.06,color},room),
      objectFromMeters({kind:"text",text,cx,cy:y-d*.72,w:(to-from)*room.width,d:d*.66,
        size:Math.max(.16,Math.min(.4,room.depth*.04)),color},room));
  });
  return result.filter(Boolean);
}
/** Points of an arc (Lightkey "Bogen") inside its box, in metres relative to the centre. */
export function arcPoints(m, steps = 16) {
  const from = m.start * Math.PI / 180;
  const to = m.end * Math.PI / 180;
  return Array.from({length: steps + 1}, (_, index) => {
    const angle = from + (to - from) * index / steps;
    return [Math.cos(angle) * m.w / 2, -Math.sin(angle) * m.d / 2];
  });
}

/** Length shown on a dimension line (its width in metres). */
export function dimensionLabel(item, room) {
  const m = objectMeters(item, room);
  return (item.text ? item.text + " · " : "") + `${(Math.round(m.w * 100) / 100).toLocaleString("de-DE")} m`;
}

/** Keeps every position in metres when the room size changes. */
export function resizeRoom(state, next) {
  const before = normalizeRoom(state.room);
  const after = normalizeRoom({...before, ...next});
  const sx = before.width / after.width;
  const sy = before.depth / after.depth;
  const clamp = value => Math.min(100, Math.max(0, value));
  for (const fixture of [...(state.fixtures ?? []), ...(state.aimTargets ?? [])]) {
    fixture.x = round(clamp(fixture.x * sx), 0.001);
    fixture.y = round(clamp(fixture.y * sy), 0.001);
  }
  state.overlays = (state.overlays ?? []).map(item => normalizeObject({...item, x: clamp(item.x * sx), y: clamp(item.y * sy),
    width: Math.min(100, item.width * sx), height: Math.min(100, item.height * sy)})).filter(Boolean)
    .map(item => ({...item, width: Math.min(item.width, 100 - item.x), height: Math.min(item.height, 100 - item.y)}));
  // Bends of the cables stay at their place, too.
  if (state.cablePlan) state.cablePlan = {...state.cablePlan, cables: state.cablePlan.cables.map(cable => ({...cable, points: cable.points.map(point => ({x: round(clamp(point.x * sx), 0.001), y: round(clamp(point.y * sy), 0.001)}))}))};
  state.room = {...after, ...(before.background ? {background: before.background} : {})};
  return state.room;
}

/* ---------- Room templates: so a church or hall does not have to be drawn by hand ---------- */
const rect = (kind, name, x, y, w, d, extra = {}) => ({kind, name, cx: x + w / 2, cy: y + d / 2, w, d, ...extra});

// Venue presets contain reusable geometry only. Device IDs, cable references and photos stay in the project.
export function venueLayout({room,overlays}) {
  const {width,depth,height}=normalizeRoom(room);
  const objects=(Array.isArray(overlays)?overlays:[]).slice(0,300).map(normalizeObject).filter(Boolean);
  for (const object of objects) {
    delete object.id;
    delete object.photos;
  }
  return {room:{width,depth,height},overlays:objects};
}

export const roomTemplates = Object.freeze({
  church: "Kirche (Altarraum vorne, Bankreihen, Mittelgang)",
  hall: "Saal mit Bühne",
  stage: "Bühne / Altarraum allein",
  empty: "Leerer Raum (nur Wände)"
});

/**
 * Builds the objects of a template. Options in metres:
 * width, depth, height, chancel (depth of the raised area at the front), chancelHeight,
 * aisle (width of the centre aisle, 0 = none), balcony (depth of the balcony at the back, 0 = none),
 * pillars (per side), walls (draw the outer walls).
 */
export function buildRoomTemplate(template, options = {}) {
  const room = normalizeRoom(options);
  const {width: W, depth: D, height: H} = room;
  const items = [];
  const t = 0.25;
  if (options.walls !== false) {
    items.push(rect("wall", "Wand hinten", 0, 0, W, t), rect("wall", "Wand links", 0, 0, t, D), rect("wall", "Wand rechts", W - t, 0, t, D));
    if (template !== "stage") {
      const door = Math.min(2.4, W / 4);
      items.push(rect("wall", "Wand vorne links", 0, D - t, (W - door) / 2, t), rect("wall", "Wand vorne rechts", (W + door) / 2, D - t, (W - door) / 2, t),
        rect("door", "Eingang", (W - door) / 2, D - t, door, t, {h: 2.4}));
    }
  }
  const chancel = Math.min(Math.max(options.chancel ?? (template === "church" ? Math.min(6, D * 0.25) : template === "hall" ? Math.min(5, D * 0.3) : D * 0.6), 1), D - 1);
  const chancelHeight = options.chancelHeight ?? (template === "church" ? 0.45 : 0.8);
  if (template === "church" || template === "hall" || template === "stage") {
    const inset = template === "church" ? Math.min(1.5, W * 0.1) : 0.3;
    items.push(rect("stage", template === "church" ? "Altarraum" : "Bühne", inset, t, W - 2 * inset, chancel - t, {h: chancelHeight}));
    const stepsWidth = Math.min(W - 2 * inset, template === "church" ? W * 0.5 : W * 0.4);
    items.push(rect("steps", "Stufen", (W - stepsWidth) / 2, chancel, stepsWidth, 0.9, {h: chancelHeight}));
    items.push(rect("truss", "Traverse Front", inset + 0.5, chancel + 1.5, W - 2 * inset - 1, 0.3, {z: Math.min(H - 0.5, 4.5)}));
  }
  if (template === "church") {
    items.push(rect("altar", "Altar", W / 2 - 1, chancel * 0.35, 2, 0.9, {z: chancelHeight}));
    items.push(rect("lectern", "Kanzel", W * 0.18, chancel * 0.55, 0.9, 0.7, {z: chancelHeight}));
    items.push(rect("lectern", "Lesepult", W * 0.78, chancel * 0.55, 0.8, 0.6, {z: chancelHeight}));
  }
  if (template === "hall") items.push(rect("screen", "Leinwand", W / 2 - 2, t + 0.1, 4, 0.1, {z: chancelHeight + 1.2}));
  const balcony = template === "church" ? Math.max(0, options.balcony ?? 0) : 0;
  const front = chancel + 1.6;
  const back = D - t - 1.2 - (balcony ? 0 : 0);
  if (template === "church" || template === "hall") {
    const aisle = Math.max(0, options.aisle ?? (template === "church" ? 1.8 : 1.4));
    const side = Math.max(0.8, Math.min(1.5, W * 0.08));
    const blockWidth = (W - 2 * side - aisle) / 2;
    if (blockWidth > 1 && back - front > 1) {
      const name = template === "church" ? "Bankreihen" : "Stuhlreihen";
      if (aisle > 0) {
        items.push(rect("pews", `${name} links`, side, front, blockWidth, back - front));
        items.push(rect("pews", `${name} rechts`, side + blockWidth + aisle, front, blockWidth, back - front));
      } else items.push(rect("pews", name, side, front, W - 2 * side, back - front));
    }
  }
  if (balcony > 0) items.push(rect("balcony", "Empore", t, D - t - balcony, W - 2 * t, balcony, {z: Math.min(H - 2.2, 3.2)}));
  const pillars = Math.max(0, Math.min(10, Math.round(options.pillars ?? 0)));
  if (pillars > 0) {
    const spanStart = chancel;
    const spanEnd = D - 1;
    for (let index = 0; index < pillars; index++) {
      const y = spanStart + (spanEnd - spanStart) * (index + 0.5) / pillars;
      for (const x of [Math.max(0.6, W * 0.09), W - Math.max(0.6, W * 0.09)]) items.push(rect("pillar", "Säule", x - 0.3, y - 0.3, 0.6, 0.6));
    }
  }
  return {room, objects: items.map(item => objectFromMeters(item, room)).filter(Boolean)};
}

/** Moves a new object aside while another one already stands exactly there. */
export function besideOthers(item, overlays) {
  let {x, y} = item;
  const taken = () => overlays.some(other => other && Math.abs(other.x + other.width / 2 - x - item.width / 2) < 1 && Math.abs(other.y + other.height / 2 - y - item.height / 2) < 1);
  for (let step = 0; step < 24 && taken(); step++) {
    x += 4;
    if (x + item.width > 100) { x = item.x; y = Math.min(100 - item.height, y + 6); }
  }
  return {...item, x: Math.min(100 - item.width, x), y};
}
import {withPlanPhotos} from "./plan-photos.mjs";
