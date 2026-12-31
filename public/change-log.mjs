// What was changed: compares two versions of a project (or of the online plan) and says it in words,
// with the old and the new value. Pure data; used by the app, its server and the web pages.
import {cableTypes, defaultReserve} from "./cable-plan.mjs";
import {cablePlugs} from "./cable-plugs.mjs";
import {cableWays} from "./cable-ways.mjs";
import {normalizeRoom, objectKinds} from "./room-model.mjs";

export const historyDays = 180;
export const historyTime = historyDays * 24 * 60 * 60 * 1000;

/** Running light and bookkeeping: no changes to the project. */
const ignored = new Set(["version", "lights", "master", "blackout", "active", "showId", "cueListId", "cueListRevision", "catalogue"]);
const names = {
  name: "Name", shortName: "Kurzname", short: "Kurzname", number: "Gerätenummer", universe: "Universum", start: "DMX-Adresse", address: "Adresse", profileRef: "Geräteprofil und Modus", profile: "Geräteprofil", position: "Position", z: "Höhe (m)", h: "Eigene Höhe (m)",
  rotation: "Ausrichtung (°)", tilt3d: "Drehung in 3D (°)", aim: "Neigung (°)", mount: "Montage", groups: "Gruppen", location: "Installationsposition", notes: "Bemerkungen", note: "Notiz", movementLimits: "Bewegungsgrenzen", channels: "Kanäle", shared: "Gemeinsame Adresse", installedAsset: "Inventargerät", optics: "Optik",
  width: "Breite (m)", depth: "Tiefe (m)", height: "Höhe (m)", length: "Länge (m)", color: "Farbe", colour: "Farbe", kind: "Art", type: "Art", layer: "Ebene", locked: "Schreibschutz", text: "Text", circuit: "Stromkreis", amps: "Absicherung (A)", outlets: "Steckplätze",
  from: "Von", to: "Nach", points: "Verlauf", way: "Verlegung", ways: "Verlegung je Abschnitt", plugs: "Stecker", asset: "Inventarkabel", reserve: "Reserve (%)", watts: "Leistung (W)", leads: "Feste Kabel", free: "Ohne Kabel (Funk oder Akku)", path: "Anschluss", host: "Netzwerkadresse", identity: "Interface",
  fixtures: "Geräte", features: "Eigenschaften", segments: "", custom: "Weitere Kanäle", intensity: "Helligkeit", shutter: "Shutter", extra: "Zusatzfarben", zoom: "Zoom", pan: "Pan", tilt: "Tilt", effects: "Effekte", effect: "Effekt", items: "Inhalt", steps: "Schritte", duration: "Dauer (s)", fade: "Überblendung (s)", fadeIn: "Einblenden (s)", fadeOut: "Ausblenden (s)", priority: "Priorität", rect: "Lage auf der Seite", members: "Zugehörige Tasten",
  exclusive: "Nur eins zur Zeit", children: "Inhalt", x: "Position X", y: "Position Y", settings: "Einstellungen", bpm: "Tempo (BPM)", speed: "Tempo", level: "Pegel", light: "Licht", keys: "Tasten", pages: "Seiten", actions: "Aktionen", events: "Veranstaltungen", entries: "Einträge", tracks: "Titel", title: "Titel", mode: "Modus", modes: "Modi", enabled: "Eingeschaltet", values: "Werte", presets: "Presets", sequences: "Sequenzen", cues: "Cues", bindings: "Tastenbelegung", scenes: "Szenen", active: "Aktiv", hold: "Haltezeit (s)", startup: "Beim Start aktivieren", shutdown: "Beim Beenden aktivieren", requiresUnlock: "Nur entsperrt", behavior: "Verhalten", cue: "Cue", preset: "Preset", modifiers: "Regler", modifierDefaults: "Grundwerte der Regler", colorName: "Farbname", vertical: "Senkrecht", target: "Ziel", trigger: "Auslöser", action: "Aktion", back: "Zurück-Taste", forward: "Weiter-Taste", ids: "Reihenfolge",
  panInversion: "Pan umgekehrt", colorFavorites: "Farbfavoriten", restoreState: "Zustand beim Start wiederherstellen", invertPan: "Pan umgekehrt", invertTilt: "Tilt umgekehrt", warmWhite: "Warmweiß", coldWhite: "Kaltweiß", white: "Weiß", amber: "Amber", uv: "UV", parameters: "Werte", strobe: "Strobe", step: "Versatz", focus: "Fokus", zoomAngle: "Zoom (°)", order: "Reihenfolge", feature: "Eigenschaft", effectClass: "Effektart", container: "Fläche", crossfade: "Überblendung (s)", autoreverse: "Vor und zurück", random: "Zufällige Reihenfolge", reversed: "Rückwärts", repeat: "Wiederholen", freeze: "Am Ende stehen bleiben", beatControlled: "Im Takt", smooth: "Weiche Übergänge", selected: "Ausgewählt", source: "Quelle", channel: "Kanal", background: "Hintergrund", end: "Ende", size: "Größe", defaults: "Grundwerte", raw: "Weitere Angaben", key: "Taste", stage: "Bühne", cables: "Kabel", angle: "Abstrahlwinkel (°)"
};
/** Parts of a project that are lists of things with a name: area, singular, plural. */
const groups = {
  fixtures: ["Geräte", "Gerät", "Geräte"], universes: ["DMX-Ausgabe", "Universum", "Universen"], overlays: ["Bühne und Kabel", "Objekt", "Objekte"], aimTargets: ["Bühne und Kabel", "Zielpunkt", "Zielpunkte"], cables: ["Bühne und Kabel", "Kabel", "Kabel"],
  presets: ["Lichtpult", "Preset", "Presets"], sequences: ["Lichtpult", "Sequenz", "Sequenzen"], cues: ["Lichtpult", "Cue", "Cues"], pages: ["Lichtpult", "Seite", "Seiten"], cueLists: ["Lichtpult", "Cueliste", "Cuelisten"], macros: ["Lichtpult", "Makro", "Makros"], scenes: ["Online-Szenenplan", "Szene", "Szenen"]
};
const single = {projectName: ["Projekt", "Projektname geändert"], createdBy: ["Projekt", "Ersteller geändert"], locked: ["Projekt", "Schreibschutz geändert"], room: ["Bühne und Kabel", "Raum geändert"], roomLight: ["Bühne und Kabel", "Raumlicht geändert"], musicShow: ["Musik", "Musikshow geändert"], streamDeck: ["Stream Deck", "Stream-Deck-Belegung geändert"],
  eventLog: ["Veranstaltungen", "Veranstaltungsprotokoll geändert"], shortcutProfile: ["Einstellungen", "Tastenbelegung geändert"], cueListName: ["Lichtpult", "Cueliste umbenannt"],
  palette: ["Lichtpult", "Reihenfolge und Gruppen der Presets geändert"], bindings: ["Lichtpult", "Steuerung per Taste, MIDI oder OSC geändert"], settings: ["Lichtpult", "Einstellungen des Lichtpults geändert"], stage: ["Lichtpult", "Bühnenbild im Lichtpult geändert"], defaults: ["Lichtpult", "Grundstellung geändert"]};

/** Written instead of the short words the plan stores. */
const cableWords = new Map([...Object.entries(cableWays), ...Object.entries(cablePlugs)].map(([id, {label}]) => [id, label]));
const same = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const short = (value, max = 120) => value.length > max ? `${value.slice(0, max - 1)}…` : value;
const round = value => Math.round(value * 100) / 100;
/** A value as one would write it down; null when it is too much for one line. */
function written(value) {
  if (value === undefined || value === null || value === "") return "–";
  if (typeof value === "boolean") return value ? "ja" : "nein";
  if (typeof value === "number") return String(round(value)).replace(".", ",");
  if (typeof value === "string") return short(value);
  if (Array.isArray(value) && !value.length) return "–";
  if (Array.isArray(value) && value.length <= 12 && value.every(item => ["string", "number"].includes(typeof item))) return short(value.map(written).join(", "));
  return null;
}
const label = key => key === "photos" ? "Fotos" : Object.hasOwn(names, key) ? names[key] : key;
const lineLimit = 40;

/** Lists all differences inside one thing: [{label, from, to}]; labels of nested things are joined with " › ". */
export function differences(before, after, {rename = new Map(), special = {}, skip = new Set()} = {}) {
  const found = [];
  const add = (path, from, to) => { if (found.length <= lineLimit) found.push({label: path.filter(Boolean).join(" › ") || "Inhalt", ...(from === undefined && to === undefined ? {} : {from, to})}); };
  const called = (item, key) => String(item?.name || item?.title || item?.text || [key, item?.id, item?.cue, item?.preset, item?.sequence, item?.target].map(id => rename.get(id)).find(Boolean) || "").slice(0, 60);
  const hex = value => Array.isArray(value) && value.length === 3 && value.every(part => typeof part === "number" && part >= 0 && part <= 1) ? `#${value.map(part => Math.round(part * 255).toString(16).padStart(2, "0")).join("")}` : null;
  function walk(a, b, path, depth) {
    if (same(a, b) || found.length > lineLimit) return;
    if (path.at(-1) === "Fotos") return add(path, String(a?.length ?? 0), `${b?.length ?? 0} (geändert)`);
    if (path.at(-1) === "Farbe" && (hex(a) || hex(b))) return add(path, hex(a) ?? "–", hex(b) ?? "–");
    const known = value => typeof value === "string" && rename.has(value) ? String(rename.get(value)) : written(value), from = known(a), to = known(b);
    if (from !== null && to !== null) return add(path, from, to);
    if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].every(item => isObject(item) && (typeof item.id === "string" || typeof item.id === "number"))) {
      const count = found.length, old = new Map(a.map(item => [item.id, item])), now = new Map(b.map(item => [item.id, item]));
      for (const [id, item] of old) if (!now.has(id)) add([...path, called(item, id)], "vorhanden", "gelöscht");
      for (const [id, item] of now) if (!old.has(id)) add([...path, called(item, id)], "–", "hinzugefügt"); else walk(old.get(id), item, [...path, called(item, id)], depth + 1);
      if (found.length === count) add(path, "Reihenfolge", "neu geordnet");
      return;
    }
    // Lists of things without a number of their own, for example the buttons of a page.
    if (depth < 7 && Array.isArray(a) && Array.isArray(b) && [...a, ...b].every(isObject) && a.length + b.length <= 1200) {
      const title = item => called(item) || String(item.kind ?? "");
      const before = found.length;
      for (const [old, now] of paired(a, b)) if (!old) add([...path, title(now)], "–", "hinzugefügt"); else if (!now) add([...path, title(old)], "vorhanden", "gelöscht"); else walk(old, now, [...path, title(now)], depth + 1);
      if (found.length === before) add(path, "Reihenfolge", "neu geordnet");
      return;
    }
    if (depth < 7 && isObject(a ?? {}) && isObject(b ?? {}) && (isObject(a) || isObject(b))) {
      for (const key of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) if (key !== "id" || path.length > 1) walk(a?.[key], b?.[key], [...path, rename.get(key) ?? label(key)], depth + 1);
      return;
    }
    if (depth < 7 && Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.length <= 64) { a.forEach((item, index) => walk(item, b[index], a.length > 1 ? [...path, String(index + 1)] : path, depth + 1)); return; }
    add(path, from ?? "…", to ?? "geändert");
  }
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
    if (key === "id" || skip.has(key) || same(before?.[key], after?.[key])) continue;
    if (special[key]) { const pair = special[key](before, after); if (pair) add([pair[0]], pair[1], pair[2]); } else walk(before?.[key], after?.[key], [label(key)], 0);
  }
  if (found.length > lineLimit) found.splice(lineLimit, found.length, {label: "Weitere Änderungen", from: "", to: "…"});
  return found;
}

/** Pairs two lists: by id, and for things without one by their content and then by their place. */
function paired(before, after) {
  const old = before.map((item, index) => ({item, index})).filter(({item}) => item), pairs = [];
  const take = test => { const at = old.findIndex(test); return at < 0 ? null : old.splice(at, 1)[0].item; };
  const now = after.map((item, index) => ({item, index})).filter(({item}) => item), open = [];
  const known = new Map(old.filter(({item}) => item.id !== undefined).map(entry => [entry.item.id, entry]));
  for (const entry of now) {
    const match = entry.item.id !== undefined ? known.get(entry.item.id) : null;
    if (match) { known.delete(entry.item.id); old.splice(old.indexOf(match), 1); pairs.push([match.item, entry.item]); } else open.push(entry);
  }
  const texts = new Map();
  for (const entry of old) { const text = JSON.stringify(entry.item); texts.set(text, [...(texts.get(text) ?? []), entry]); }
  const rest = open.filter(entry => { const match = texts.get(JSON.stringify(entry.item))?.pop(); if (match) old.splice(old.indexOf(match), 1); return !match; });
  for (const {item, index} of rest) pairs.push([take(entry => (entry.item.id === undefined || item.id === undefined) && entry.item.kind === item.kind && (entry.item.name && entry.item.name === item.name || entry.index === index)) , item]);
  return [...pairs, ...old.map(({item}) => [item, null])];
}

function compareGroup(key, before, after, {title, options = {}}) {
  const [area, noun, plural] = groups[key], result = {added: [], removed: [], changed: []};
  for (const [old, now] of paired(before, after)) {
    if (!old) result.added.push({name: title(now), changes: []});
    else if (!now) result.removed.push({name: title(old), changes: []});
    else { const changes = same(old, now) ? [] : differences(old, now, options); if (changes.length) result.changed.push({name: title(now), changes}); }
  }
  const verbs = {added: "hinzugefügt", removed: "gelöscht", changed: "geändert"};
  return Object.entries(result).flatMap(([what, list]) => list.length > 12
    ? [{area, message: `${list.length} ${plural} ${verbs[what]}`, changes: [...list.slice(0, 200).map(({name, changes}) => changes.length === 1 ? {...changes[0], label: `${name} › ${changes[0].label}`} : {label: name, ...(changes.length ? {from: "", to: `${changes.length} Angaben geändert`} : {})})]}]
    : list.map(({name, changes}) => ({area, message: `${noun} ${verbs[what]}: ${name}`, changes})));
}
const listOf = value => Array.isArray(value) ? value : isObject(value) ? Object.entries(value).map(([id, item]) => isObject(item) ? {id, ...item} : {id, value: item}) : [];

/** All differences between two projects: [{area, message, changes: [{label, from, to}]}]. */
export function describeChanges(before, after) {
  const old = before ?? {}, now = after ?? {}, found = [];
  const place = project => { const {width, depth} = normalizeRoom(project.room); return item => Number.isFinite(item?.x) && Number.isFinite(item?.y) ? `${written(round(item.x / 100 * width))} / ${written(round(item.y / 100 * depth))} m` : "–"; };
  const moved = (a, b) => { const from = place(old)(a), to = place(now)(b); return from === to ? null : ["Position", from, to]; };
  const profile = (project, item) => { const ref = item?.profileRef; if (!ref) return "–"; const definition = project.catalogue?.[`${ref.id}:${ref.revision}`]; return definition ? [definition.manufacturer, definition.model, definition.modes?.find(({id}) => id === ref.modeId)?.name].filter(Boolean).join(" · ") : `${ref.id} · ${ref.modeId}`; };
  // Two values make one position: named once.
  const onPlan = {special: {x: moved, y: (a, b) => a.x === b.x ? moved(a, b) : null, profileRef: (a, b) => ["Geräteprofil und Modus", profile(old, a), profile(now, b)]}};
  const objectName = item => item.name || item.text || objectKinds[item.kind]?.label || item.kind;
  const ends = new Map([old, now].flatMap(project => [...(project.fixtures ?? []).map(item => [`f:${item.id}`, item.name]), ...(project.overlays ?? []).filter(item => item?.id).map(item => [`o:${item.id}`, objectName(item)])]));
  const endName = key => (a, b) => [key === "from" ? "Von" : "Nach", ends.get(a?.[key]) ?? "–", ends.get(b?.[key]) ?? "–"];
  const compare = (key, a, b, options) => { if (!same(a, b)) found.push(...compareGroup(key, listOf(a), listOf(b), options)); };
  const named = {title: item => item.name || item.title || String(item.id ?? "ohne Namen")};
  const one = (key, a, b, rename) => { if (same(a, b)) return; const [area, message] = single[key] ?? ["Projekt", `${label(key)} geändert`]; const changes = isObject(a) || isObject(b) || Array.isArray(a) || Array.isArray(b) ? isObject(a ?? {}) && isObject(b ?? {}) ? differences(a ?? {}, b ?? {}, {rename}) : differences({items: a}, {items: b}, {rename}) : [{label: "Wert", from: rename?.get(a) ?? written(a), to: rename?.get(b) ?? written(b)}]; if (changes.length) found.push({area, message, changes}); };

  compare("fixtures", old.fixtures, now.fixtures, {title: item => item.name, options: onPlan});
  compare("overlays", old.overlays, now.overlays, {title: objectName, options: {...onPlan, special: {x: onPlan.special.x, y: onPlan.special.y, kind: (a, b) => ["Art", objectKinds[a.kind]?.label ?? a.kind, objectKinds[b.kind]?.label ?? b.kind]}}});
  compare("aimTargets", old.aimTargets, now.aimTargets, {title: item => item.name || "ohne Namen", options: onPlan});
  if (!same(old.cablePlan, now.cablePlan)) {
    const title = item => `${item.name} (${cableTypes[item.type]?.label ?? item.type}, ${ends.get(item.from) ?? "?"} → ${ends.get(item.to) ?? "?"})`;
    compare("cables", old.cablePlan?.cables ?? [], now.cablePlan?.cables ?? [], {title, options: {rename: cableWords, special: {from: endName("from"), to: endName("to"), asset: (a, b) => ["Inventarkabel", a.asset?.label ?? "–", b.asset?.label ?? "–"], points: () => ["Verlauf", "…", "geändert"]}}});
    const rest = plan => { const {cables: _cables, ...values} = plan ?? {}; return {reserve: defaultReserve, ...values}; }, changes = differences(rest(old.cablePlan), rest(now.cablePlan), {rename: new Map([...ends, ...cableWords])});
    if (changes.length) found.push({area: "Bühne und Kabel", message: "Angaben zu Strom und festen Kabeln geändert", changes});
  }
  compare("universes", old.universes, now.universes, named);
  for (const key of ["cues", "cueLists", "macros", "scenes"]) compare(key, old[key] ?? [], now[key] ?? [], named);
  if (!same(old.presets, now.presets)) compare("presets", old.presets ?? [], now.presets ?? [], named);
  if (!same(old.lightkey, now.lightkey)) {
    const a = old.lightkey ?? {}, b = now.lightkey ?? {}, rename = new Map([a, b].flatMap(desk => [...Object.entries(desk.fixtures ?? {}), ...Object.entries(desk.presets ?? {}), ...Object.entries(desk.sequences ?? {}), ...Object.entries(desk.cues ?? {})].map(([id, item]) => [id, item?.name]).filter(([, name]) => name)));
    for (const key of ["presets", "sequences", "cues", "pages"]) compare(key, a[key] ?? [], b[key] ?? [], {...named, options: {rename}});
    // The patch of the desk follows the devices, and its first drawing of the stage makes itself; only what was set there by hand is told separately.
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (!["presets", "sequences", "cues", "pages", "fixtures", "format", "source", "raw"].includes(key) && !(key === "stage" && !a.stage?.items?.length && !Object.keys(a.stage?.items ?? {}).length)) one(key, a[key], b[key], rename);
  }
  const handled = new Set([...ignored, "fixtures", "overlays", "aimTargets", "cablePlan", "universes", "cues", "cueLists", "macros", "scenes", "presets", "lightkey"]);
  for (const key of new Set([...Object.keys(old), ...Object.keys(now)])) if (!handled.has(key)) one(key, old[key], now[key]);
  return found;
}

/**
 * Watches the open project. read() → {id, name, project}; record({area, message, changes, project}) writes one
 * entry, keep({id, name, json}) stores a version, false when that is not possible yet. Dragging and typing become one entry each.
 */
export function createChangeTracker({read, record, keep, delay = 2500, every = 300000, now = () => Date.now()}) {
  let base = null, timer = 0, waiting = 0, kept = 0, changed = false;
  const take = () => { const {id, name, project} = read(); return {id: id ?? "", name: name ?? "", json: JSON.stringify(project)}; };
  function flush() {
    clearTimeout(timer);
    timer = waiting = 0;
    if (!base) { base = take(); return []; }
    const next = take(), before = base;
    if (next.json === before.json) { base = {...next}; return []; }
    base = next;
    let entries = [];
    try { entries = describeChanges(JSON.parse(before.json), JSON.parse(next.json)); }
    catch { entries = [{area: "Projekt", message: "Projekt geändert", changes: []}]; }
    if (!entries.length) return [];
    for (const entry of entries.slice(0, 60)) record({...entry, project: next.name});
    if (entries.length > 60) record({area: "Projekt", message: `Weitere ${entries.length - 60} Änderungen`, changes: [], project: next.name});
    if (now() - kept >= every) {
      // The state before the first change of a session can be brought back as well.
      if (keep({id: next.id, name: before.name || next.name, json: before.json}) !== false) kept = now();
    }
    changed = true;
    return entries;
  }
  return {
    /** Something was stored; compared a moment later, at the latest after 15 seconds. */
    touch() {
      if (!base) return;
      waiting ||= now();
      clearTimeout(timer);
      timer = setTimeout(flush, Math.max(0, Math.min(delay, waiting + 15000 - now())));
      timer.unref?.();
    },
    flush,
    /** Before another project comes: the last state is kept as well. */
    finish() { flush(); if (changed && base) keep({id: base.id, name: base.name, json: base.json}); changed = false; },
    /** Another project is on the desk: nothing of it is a change. */
    reset() { changed = false; clearTimeout(timer); timer = waiting = 0; base = take(); kept = 0; }
  };
}

/** The online plan as describeChanges understands it; the light of a scene is named by its device. */
const sceneShape = fixtures => ({lights, revision: _revision, ...scene}) => ({...scene, light: Object.fromEntries((lights ?? []).map((light, index) => [fixtures?.[index]?.name ?? String(index + 1), light]))});
const planShape = ({stage, scenes, fixtures} = {}) => ({...(stage ? {room: stage.room, fixtures: stage.fixtures, overlays: stage.overlays, aimTargets: stage.targets, cablePlan: stage.cablePlan} : {}), scenes: (scenes ?? []).map(sceneShape(fixtures))});
const historySize = 400000;
/** Checks the history that travels with the online plan; what is older than 180 days is left out. */
export function cleanPlanHistory(list, now = Date.now()) {
  const text = (value, max) => String(value ?? "").slice(0, max), seen = new Set(), rows = [];
  let size = 0;
  for (const item of Array.isArray(list) ? list : []) {
    if (!/^[A-Za-z0-9-]{8,64}$/.test(item?.id ?? "") || seen.has(item.id) || !Number.isFinite(item.at) || item.at < now - historyTime || item.at > now + 86400000 || !text(item.message, 1)) continue;
    const entry = {id: item.id, at: item.at, who: text(item.who, 120), source: item.source === "web" ? "web" : "app", area: text(item.area, 60), message: text(item.message, 300),
      changes: (Array.isArray(item.changes) ? item.changes : []).slice(0, 60).map(line => ({label: text(line?.label, 200), ...(line?.from !== undefined ? {from: text(line.from, 200), to: text(line.to, 200)} : {})}))};
    size += JSON.stringify(entry).length;
    if (size > historySize) break;
    seen.add(entry.id);
    rows.push(entry);
  }
  return rows.sort((a, b) => b.at - a.at);
}
/** History of the online plan after saving: before and after are its contents, source "web" or "app". */
export function extendPlanHistory(before, after, {who, source, at = Date.now(), id = () => crypto.randomUUID()}) {
  const old = planShape(before), entries = before?.stage || before?.scenes?.length ? describeChanges(after.stage && !before.stage ? {...planShape({stage: after.stage}), scenes: old.scenes} : old, planShape(after)) : [];
  const first = !before?.stage && after?.stage ? [{area: "Bühne und Kabel", message: "Plan ins Web hochgeladen", changes: []}] : [];
  const rows = [...first, ...entries].slice(0, 60).map(entry => ({id: id(), at, who, source, ...entry}));
  return cleanPlanHistory([...rows, ...(before?.history ?? [])], at);
}
