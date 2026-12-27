// Cable plan: which cable runs where, how long it is and what is wrong with it. Pure data and
// maths; nothing here touches scenes or the DMX output. Cables hang on fixtures ("f:<id>") and
// room objects ("o:<object id>"); bends are percent of the room like every other plan position.
import {normalizeObject, normalizeRoom, objectKinds, objectMeters} from "./room-model.mjs";

export const cableTypes = Object.freeze({
  dmx: {label: "DMX", letter: "D", color: "#9b7bff"}, power: {label: "Strom", letter: "S", color: "#ff9d3c"},
  network: {label: "Netzwerk", letter: "N", color: "#37b6e6"}, audio: {label: "Audio", letter: "A", color: "#3fc48a"},
  video: {label: "Video", letter: "V", color: "#e45fc0"}, usb: {label: "USB", letter: "U", color: "#c98a5e"}, other: {label: "Sonstiges", letter: "X", color: "#a7afba"}
});
export const cableTypeIds = Object.freeze(Object.keys(cableTypes));
export const cableLimit = 600;
export const defaultReserve = 10;
/** Lengths cables are usually sold in (metres). */
export const usualLengths = Object.freeze([0.5, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 75, 100]);
export const dmxDevices = 32;
const dmxMetres = 300, voltage = 230;

/** What an object does in the plan: supply (socket, fuse box), split (hands on), source (sends DMX). */
export const roles = Object.freeze({
  socket: {power: "supply"}, powerSocket: {power: "supply", only: "power"}, floorSocket: {power: "supply"}, ceeSocket: {power: "supply", only: "power", phases: 3}, fuseBox: {power: "supply", only: "power", phases: 3},
  multiSocket: {power: "split", only: "power"}, powerDistro: {power: "split", only: "power", phases: 3}, dimmerPack: {power: "split"},
  usbDmxInterface: {dmx: "source"}, dmxNode: {dmx: "source"}, dmxWall: {dmx: "source"}, dmxSplitter: {dmx: "split"}, wirelessDmx: {dmx: "source"},
  networkSocket: {network: "supply", only: "network"}, networkSwitch: {network: "split"}, router: {network: "split"}
});
/** Objects with their own circuit data. */
export const isSupply = kind => roles[kind]?.power === "supply";
export const hasOutlets = kind => Boolean(roles[kind]?.power);

const solidKinds = new Set(["wall", "stage", "balcony", "truss", "steps", "ramp", "area", "rug", "door", "window", "column", "curtain", "pews", "chairs", "railing"]);
/** Walls, platforms, lines and texts are no devices. */
export const connectable = item => {
  const info = objectKinds[item?.kind];
  return Boolean(info) && info.group !== "notes" && !solidKinds.has(item.kind) && (info.group !== "building" || Boolean(roles[item.kind]));
};

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;
const refPattern = /^[fo]:[A-Za-z0-9_-]{1,80}$/;
const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const share = value => Math.round(Math.min(100, Math.max(0, value)) * 1000) / 1000;
const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const cents = value => Math.round(value * 100) / 100;

export function normalizeCable(value) {
  if (!value || !idPattern.test(value.id ?? "") || !cableTypes[value.type] || !refPattern.test(value.from ?? "") || !refPattern.test(value.to ?? "") || value.from === value.to) return null;
  const points = (Array.isArray(value.points) ? value.points : []).slice(0, 40).filter(point => within(point?.x, 0, 100) && within(point?.y, 0, 100)).map(({x, y}) => ({x: share(x), y: share(y)}));
  const plug = text(value.plug, 40), note = text(value.note, 200);
  return {id: value.id, type: value.type, name: text(value.name, 30) || cableTypes[value.type].letter, from: value.from, to: value.to, points,
    ...(within(value.z, 0, 60) ? {z: cents(value.z)} : {}), ...(within(value.length, 0.1, 1000) ? {length: cents(value.length)} : {}), ...(plug ? {plug} : {}), ...(note ? {note} : {})};
}

const refs = value => [...new Set((Array.isArray(value) ? value : []).filter(item => refPattern.test(item)))].slice(0, 1000);
/** Checks a stored plan; null when there is nothing in it. */
export function normalizeCablePlan(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const seen = new Set();
  const cables = (Array.isArray(value.cables) ? value.cables : []).slice(0, cableLimit).map(normalizeCable).filter(cable => cable && !seen.has(cable.id) && seen.add(cable.id));
  const watts = Object.fromEntries(Object.entries(value.watts && typeof value.watts === "object" ? value.watts : {}).filter(([ref, amount]) => refPattern.test(ref) && within(amount, 1, 100000)).slice(0, 1000).map(([ref, amount]) => [ref, Math.round(amount)]));
  const free = {dmx: refs(value.free?.dmx), power: refs(value.free?.power)};
  const plan = {cables, reserve: within(value.reserve, 0, 100) ? Math.round(value.reserve) : defaultReserve,
    ...(Object.keys(watts).length ? {watts} : {}), ...(free.dmx.length || free.power.length ? {free} : {})};
  return cables.length || plan.watts || plan.free || plan.reserve !== defaultReserve ? plan : null;
}
export const emptyPlan = () => ({cables: [], reserve: defaultReserve});

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("");

/** Removes what hangs on deleted devices. Returns the same plan when nothing changed. */
export function prunePlan(plan, {fixtures = [], overlays = []}) {
  if (!plan) return plan;
  const known = new Set([...fixtures.map(item => `f:${item.id}`), ...overlays.filter(item => item?.id).map(item => `o:${item.id}`)]);
  const cables = plan.cables.filter(cable => known.has(cable.from) && known.has(cable.to));
  const watts = Object.fromEntries(Object.entries(plan.watts ?? {}).filter(([ref]) => known.has(ref)));
  const free = Object.fromEntries(Object.entries(plan.free ?? {}).map(([type, list]) => [type, list.filter(ref => known.has(ref))]));
  const next = normalizeCablePlan({...plan, cables, watts, free});
  return JSON.stringify(next) === JSON.stringify(normalizeCablePlan(plan)) ? plan : next;
}

/** Everything a cable can end on: Map ref → {ref, name, x, y, z (metres), kind | fixture}. */
export function cableEnds({room: roomValue, fixtures = [], overlays = [], heightOf = () => 0}) {
  const room = normalizeRoom(roomValue), ends = new Map();
  overlays.forEach((item, index) => {
    if (!item?.id || !connectable(item)) return;
    const m = objectMeters(item, room);
    ends.set(`o:${item.id}`, {ref: `o:${item.id}`, key: `o:${index}`, name: item.name || objectKinds[item.kind].label, kind: item.kind, x: m.cx, y: m.cy, z: m.z + Math.min(m.h / 2, 1.2),
      circuit: item.circuit ?? "", amps: item.amps ?? null, outlets: item.outlets ?? null});
  });
  for (const fixture of fixtures) ends.set(`f:${fixture.id}`, {ref: `f:${fixture.id}`, key: `f:${fixture.id}`, name: fixture.name, short: fixture.short || "", fixture: true, universe: fixture.universe ?? null, watts: fixture.watts ?? null,
    x: (fixture.x ?? 50) / 100 * room.width, y: (fixture.y ?? 50) / 100 * room.depth, z: heightOf(fixture)});
  return ends;
}

/** The way of a cable in metres as [x, y, height]; null when an end is missing. */
export function cablePath(cable, ends, roomValue) {
  const room = normalizeRoom(roomValue), a = ends.get(cable.from), b = ends.get(cable.to);
  if (!a || !b) return null;
  const bends = cable.points.map(({x, y}) => [x / 100 * room.width, y / 100 * room.depth]);
  if (cable.z === undefined) {
    // Without a height of its own the cable changes its height evenly along the way.
    const flat = [[a.x, a.y], ...bends, [b.x, b.y]], lengths = flat.slice(1).map((point, index) => Math.hypot(point[0] - flat[index][0], point[1] - flat[index][1]));
    const total = lengths.reduce((sum, value) => sum + value, 0) || 1;
    let gone = 0;
    // The lower end goes straight up first: cables climb at the wall or stand, not through the room.
    const high = Math.max(a.z, b.z), low = Math.min(a.z, b.z);
    if (high - low > 1) return [[a.x, a.y, a.z], ...(a.z < b.z ? [[a.x, a.y, high]] : []), ...bends.map(([x, y]) => [x, y, high]), ...(b.z < a.z ? [[b.x, b.y, high]] : []), [b.x, b.y, b.z]];
    return flat.map(([x, y], index) => { if (index) gone += lengths[index - 1]; return [x, y, a.z + (b.z - a.z) * gone / total]; });
  }
  return [[a.x, a.y, a.z], [a.x, a.y, cable.z], ...bends.map(([x, y]) => [x, y, cable.z]), [b.x, b.y, cable.z], [b.x, b.y, b.z]];
}
/** Pure way along the plan, without reserve. */
export function pathLength(path) {
  let sum = 0;
  for (let index = 1; index < (path?.length ?? 0); index++) sum += Math.hypot(...path[index].map((value, axis) => value - path[index - 1][axis]));
  return cents(sum);
}
/** What is needed: way plus reserve, and the next usual length. */
export function cableLength(cable, ends, room, reserve = defaultReserve) {
  const way = pathLength(cablePath(cable, ends, room)), needed = cents(way * (1 + reserve / 100));
  return {way, needed, usual: usualLengths.find(value => value >= needed - 0.001) ?? Math.ceil(needed / 10) * 10};
}

const letters = plan => type => {
  const used = new Set(plan.cables.map(cable => cable.name));
  for (let number = 1; ; number++) if (!used.has(cableTypes[type].letter + number)) return cableTypes[type].letter + number;
};
/** Why two devices cannot be connected; "" when it is fine. */
export function connectProblem(plan, ends, type, from, to) {
  const a = ends.get(from), b = ends.get(to);
  if (!a || !b) return "Dieses Objekt hat keinen Kabelanschluss.";
  if (from === to) return "Ein Kabel braucht zwei verschiedene Geräte.";
  for (const end of [a, b]) {
    const only = roles[end.kind]?.only;
    if (only && only !== type) return only === "power" ? `An „${end.name}“ passt nur ein Stromkabel.` : only === "network" ? `An „${end.name}“ passt nur ein Netzwerkkabel.` : `An „${end.name}“ passt nur ein DMX-Kabel.`;
  }
  if (roles[a.kind]?.power === "supply" && roles[b.kind]?.power === "supply" && type === "power" && a.kind !== "fuseBox" && b.kind !== "fuseBox") return "Zwei Steckdosen werden nicht miteinander verbunden.";
  if (plan.cables.some(cable => cable.type === type && (cable.from === from && cable.to === to || cable.from === to && cable.to === from))) return "Diese zwei Geräte sind schon so verbunden.";
  if (plan.cables.length >= cableLimit) return "Es sind bereits 600 Kabel vorhanden.";
  return "";
}
export function addCable(plan, {type, from, to, points = [], id = newId()}) {
  const cable = normalizeCable({id, type, name: letters(plan)(type), from, to, points});
  return cable ? {...plan, cables: [...plan.cables, cable]} : plan;
}
export function changeCable(plan, id, values) {
  return {...plan, cables: plan.cables.map(cable => {
    if (cable.id !== id) return cable;
    const next = {...cable, ...values};
    for (const [key, value] of Object.entries(values)) if (value === null) delete next[key];
    return normalizeCable(next) ?? cable;
  })};
}
export const removeCables = (plan, ids) => ({...plan, cables: plan.cables.filter(cable => !ids.includes(cable.id))});
export function setWatts(plan, ref, watts) {
  const next = {...plan.watts};
  if (within(watts, 1, 100000)) next[ref] = Math.round(watts); else delete next[ref];
  return {...plan, watts: next};
}
/** Battery and radio devices need no cable of this type. */
export function setFree(plan, ref, type, on) {
  const list = (plan.free?.[type] ?? []).filter(item => item !== ref);
  return {...plan, free: {dmx: [], power: [], ...plan.free, [type]: on ? [...list, ref] : list}};
}

function neighbours(cables) {
  const map = new Map(), put = (from, cable, to) => { if (!map.has(from)) map.set(from, []); map.get(from).push({cable, to}); };
  for (const cable of cables) { put(cable.from, cable, cable.to); put(cable.to, cable, cable.from); }
  return map;
}
function groups(links) {
  const seen = new Set(), result = [];
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const members = [], cables = new Set(), queue = [start];
    seen.add(start);
    while (queue.length) {
      const ref = queue.shift();
      members.push(ref);
      for (const {cable, to} of links.get(ref) ?? []) { cables.add(cable); if (!seen.has(to)) { seen.add(to); queue.push(to); } }
    }
    result.push({members, cables: [...cables]});
  }
  return result;
}
const names = list => list.length > 6 ? `${list.slice(0, 6).join(", ")} … (${list.length})` : list.join(", ");

/** Circuits with everything that hangs on them. Without known power figures nothing is guessed. */
export function circuits(plan, ends) {
  const links = neighbours(plan.cables.filter(cable => cable.type === "power")), rows = new Map();
  const supplies = [...ends.values()].filter(end => isSupply(end.kind));
  const owner = new Map();
  for (const supply of supplies) {
    const key = supply.circuit || supply.ref;
    if (!rows.has(key)) rows.set(key, {name: supply.circuit || supply.name, named: Boolean(supply.circuit), supplies: [], amps: null, phases: roles[supply.kind].phases ?? 1, users: [], watts: 0, open: []});
    const row = rows.get(key);
    row.supplies.push(supply);
    if (supply.amps) row.amps = row.amps ? Math.min(row.amps, supply.amps) : supply.amps;
    row.phases = Math.min(row.phases, roles[supply.kind].phases ?? 1);
    const queue = [supply.ref];
    while (queue.length) for (const {to} of links.get(queue.shift()) ?? []) {
      const end = ends.get(to);
      if (!end || owner.has(to) || isSupply(end.kind)) continue;
      owner.set(to, row);
      queue.push(to);
      if (roles[end.kind]?.only === "power") continue;
      row.users.push(end);
      const watts = plan.watts?.[to] ?? end.watts;
      if (watts) row.watts += watts; else row.open.push(end);
    }
  }
  return {rows: [...rows.values()].map(row => ({...row, limit: row.amps ? row.amps * voltage * row.phases : null})), owner};
}

/** Findings of the plan: [{level: "error" | "warning" | "info", text, refs, cables}]. */
export function checkPlan(plan, ends, room) {
  const found = [], tell = (level, message, refs = [], cables = []) => found.push({level, text: message, refs, cables: cables.map(cable => cable.id)});
  const label = ref => ends.get(ref)?.short || ends.get(ref)?.name || "?";
  const fixtures = [...ends.values()].filter(end => end.fixture);
  const lengthOf = new Map(plan.cables.map(cable => [cable, cableLength(cable, ends, room, plan.reserve)]));
  const metres = value => String(Math.round(value * 10) / 10).replace(".", ",");
  for (const [cable, {way}] of lengthOf) if (cable.length !== undefined && cable.length < way) tell("error", `Kabel ${cable.name} ist zu kurz: ${metres(cable.length)} m vorhanden, der Weg ist ${metres(way)} m lang.`, [], [cable]);

  const dmx = plan.cables.filter(cable => cable.type === "dmx");
  if (dmx.length) {
    const links = neighbours(dmx);
    for (const fixture of fixtures) if ((links.get(fixture.ref)?.length ?? 0) > 2) tell("error", `${fixture.name} hat mehr als zwei DMX-Kabel. Zum Verzweigen brauchst du einen DMX-Splitter.`, [fixture.ref]);
    for (const {members, cables} of groups(links)) {
      const sources = members.filter(ref => roles[ends.get(ref)?.kind]?.dmx === "source");
      const lamps = members.filter(ref => ends.get(ref)?.fixture);
      if (cables.length >= members.length) tell("error", `DMX-Ring gefunden: ${names(members.map(label))}. DMX läuft von Gerät zu Gerät und endet am letzten.`, members, cables);
      if (sources.length > 1) tell("error", `Zwei DMX-Quellen hängen zusammen: ${names(sources.map(label))}.`, sources);
      if (!sources.length && lamps.length) tell("warning", `Diese DMX-Linie hat keine Quelle: ${names(lamps.map(label))}. Verbinde sie mit dem DMX-Interface oder einem Splitter daran.`, lamps);
    }
    // One line reaches from a splitter or interface to the last fixture; a splitter starts new ones.
    const between = neighbours(dmx.filter(cable => ends.get(cable.from)?.fixture && ends.get(cable.to)?.fixture));
    for (const fixture of fixtures) if (links.has(fixture.ref) && !between.has(fixture.ref)) between.set(fixture.ref, []);
    for (const {members, cables} of groups(between)) {
      if (members.length > dmxDevices) tell("error", `${members.length} Geräte in einer DMX-Linie. Erlaubt sind höchstens 32, danach kommt ein DMX-Splitter.`, members);
      const universes = [...new Set(members.map(ref => ends.get(ref).universe).filter(value => value !== null))];
      if (universes.length > 1) tell("error", `In einer DMX-Linie sind Geräte aus verschiedenen Universen: ${names(members.map(label))}.`, members);
      const feed = dmx.filter(cable => members.includes(cable.from) !== members.includes(cable.to));
      const long = [...cables, ...feed].reduce((sum, cable) => sum + (cable.length ?? lengthOf.get(cable).needed), 0);
      if (long > dmxMetres) tell("warning", `Eine DMX-Linie ist ${Math.round(long)} m lang. Ab 300 m brauchst du einen DMX-Splitter oder Verstärker.`, members, cables);
      const last = members.filter(ref => (links.get(ref)?.length ?? 0) === 1);
      if (last.length === 1) tell("info", `Am letzten Gerät ${label(last[0])} gehört ein DMX-Abschlussstecker (120 Ω) in den Ausgang.`, last);
    }
    const missing = fixtures.filter(fixture => !links.has(fixture.ref) && !plan.free?.dmx?.includes(fixture.ref));
    if (missing.length) tell("warning", `Ohne DMX-Kabel: ${names(missing.map(({ref}) => label(ref)))}.`, missing.map(({ref}) => ref));
  }

  const power = plan.cables.filter(cable => cable.type === "power");
  if (power.length) {
    const links = neighbours(power), {rows, owner} = circuits(plan, ends);
    const missing = fixtures.filter(fixture => !owner.has(fixture.ref) && !plan.free?.power?.includes(fixture.ref));
    if (missing.length) tell("warning", `Ohne Strom: ${names(missing.map(({ref}) => label(ref)))}.`, missing.map(({ref}) => ref));
    for (const end of ends.values()) {
      if (!hasOutlets(end.kind) || !end.outlets) continue;
      const used = (links.get(end.ref)?.length ?? 0) - (roles[end.kind].power === "split" && owner.has(end.ref) ? 1 : 0);
      if (used > end.outlets) tell("error", `„${end.name}“ hat ${end.outlets} Anschlüsse, im Plan hängen ${used} Kabel daran.`, [end.ref]);
    }
    for (const row of rows) if (row.limit && row.watts > row.limit) tell("error", `Stromkreis „${row.name}“ ist überlastet: ${row.watts} W eingetragen, ${row.amps} A reichen für ${row.limit} W.`, [...row.supplies, ...row.users].map(({ref}) => ref));
  }
  const order = {error: 0, warning: 1, info: 2};
  return found.sort((a, b) => order[a.level] - order[b.level]);
}

/** Cables to pack: [{type, length, count}] in usual lengths, own lengths count as entered. */
export function shoppingList(plan, ends, room) {
  const rows = new Map();
  for (const cable of plan.cables) {
    const length = cable.length ?? cableLength(cable, ends, room, plan.reserve).usual, key = `${cable.type}|${length}`;
    rows.set(key, {type: cable.type, length, count: (rows.get(key)?.count ?? 0) + 1});
  }
  return [...rows.values()].sort((a, b) => cableTypeIds.indexOf(a.type) - cableTypeIds.indexOf(b.type) || a.length - b.length);
}

/**
 * DMX suggestion: from one source through all fixtures of a universe that have no DMX cable yet,
 * always on to the nearest one, then smoothed. Returns {plan, added, left (names without a free source)}.
 */
export function suggestDmx(plan, ends, {source, universe = null} = {}) {
  const start = ends.get(source);
  if (!start) return {plan, added: 0, left: []};
  const links = neighbours(plan.cables.filter(cable => cable.type === "dmx"));
  const open = [...ends.values()].filter(end => end.fixture && !links.has(end.ref) && !plan.free?.dmx?.includes(end.ref) && (universe === null || end.universe === universe));
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) + Math.abs(a.z - b.z);
  const splitter = roles[start.kind]?.dmx === "split";
  const lines = [], rest = [...open];
  while (rest.length && (splitter || !lines.length)) {
    const line = [start];
    while (rest.length && line.length <= dmxDevices) {
      const here = line.at(-1);
      let best = 0;
      rest.forEach((end, index) => { if (far(here, end) < far(here, rest[best])) best = index; });
      line.push(rest.splice(best, 1)[0]);
    }
    // Turning a stretch around removes crossings.
    for (let better = true, round = 0; better && round < 60; round++) {
      better = false;
      for (let i = 1; i < line.length - 1; i++) for (let j = i + 1; j < line.length; j++) {
        const before = far(line[i - 1], line[i]) + (line[j + 1] ? far(line[j], line[j + 1]) : 0), after = far(line[i - 1], line[j]) + (line[j + 1] ? far(line[i], line[j + 1]) : 0);
        if (after < before - 0.001) { line.splice(i, j - i + 1, ...line.slice(i, j + 1).reverse()); better = true; }
      }
    }
    lines.push(line);
  }
  let next = plan, added = 0;
  for (const line of lines) for (let index = 1; index < line.length; index++) { const before = next; next = addCable(next, {type: "dmx", from: line[index - 1].ref, to: line[index].ref}); if (next !== before) added++; }
  return {plan: next, added, left: rest.map(({name}) => name)};
}

/** Gives an object an id so that a cable can hold on to it. */
export const withId = item => item.id ? item : normalizeObject({...item, id: newId()});

/** Power figure of the fixture profile ("Leistung 107 W"); null when the profile has none. */
export function documentedWatts(fixture) {
  const value = fixture.definition?.physical?.find(({label}) => /^(?:Leistung|Leistungsaufnahme|Power(?: consumption)?)$/i.test(label))?.value.match(/^(\d+(?:[.,]\d+)?)\s*W$/i)?.[1];
  const watts = value ? Number(value.replace(",", ".")) : NaN;
  return within(watts, 1, 100000) ? Math.round(watts) : null;
}
