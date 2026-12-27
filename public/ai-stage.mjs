// A stage from a description ("band on the left, pulpit on the right, 40 chairs") or from what the picture AI saw:
// finds the objects of the library, counts and places, and lays them out without overlaps. Only a proposal.
import {localize} from "./i18n.mjs";
import {normalizeRoom, objectFromMeters, objectKinds, objectMeters} from "./room-model.mjs";
import {placeIn, plain, withDigits} from "./ai-words.mjs";

const exists = kind => Object.hasOwn(objectKinds, kind);
/** Words → kind of the plan, usual place and usual number when only a plural is said. */
const words = [
  ["schlagzeug|drums?|drum ?set|drumkit", "drumKit", {row: "back"}], ["cajon", "model_cajon"], ["flugel|konzertflugel|grand piano", "piano"], ["klavier|piano|upright piano", "model_upright"], ["e ?piano|stage ?piano", "model_epiano"], ["keyboard|keys", "model_keyboard"],
  ["keyboarder|keyboardspieler\\w*", "model_keys"], ["gitarrist\\w*|guitarist|guitar player", "model_guitar"], ["bassist\\w*|bass player", "model_bass"], ["sanger\\w*|vocalist|singer", "model_singer"], ["gitarre|guitar", "model_guitarstand"], ["bass|e ?bass", "model_bassstand"], ["orgel|organ", "organ", {row: "back"}],
  ["mikrofon\\w*|mikro|mic|microphone\\w*|mikrofonstander", "model_micstand", {row: "front"}], ["notenstander|notenpult|music stand", "model_notes"], ["verstarker|amp|amplifier|gitarrenverstarker", "model_amp"], ["chor|choir", "model_choir", {row: "back"}], ["chorpodest|choir riser", "riser", {row: "back"}],
  ["kanzel|rednerpult|predigtpult|lesepult|pult|pulpit|lectern", "lectern", {row: "front"}], ["prediger|redner\\w*|sprecher\\w*|preacher|speaker person", "model_preacher", {row: "front"}], ["altar|abendmahlstisch|altar table", "altar", {side: "center", row: "middle"}], ["kreuz|cross", "cross", {side: "center", row: "back"}], ["taufbecken|taufstein|font", "font", {side: "left"}],
  ["taufbecken gross|taufbecken zum untertauchen|baptistery", "model_baptistery"], ["kerzenstander|candle ?stick", "candle"], ["kerze|candle", "model_candles"], ["adventskranz|advent wreath", "model_adventwreath"], ["krippe|nativity|crib", "model_nativity"], ["weihnachtsbaum|christbaum|tannenbaum|christmas tree", "christmastree"],
  ["led ?wand|led ?wall|videowand|video wall", "ledwall", {side: "center", row: "back"}], ["leinwand|beamerleinwand|projection screen|screen", "screen", {side: "center", row: "back"}], ["bildschirm|fernseher|tv|display", "monitor", {row: "back"}], ["beamer|projektor|projector", "model_projector", {row: "hall"}], ["vorhang|curtain", "curtain", {side: "center", row: "back"}], ["hintergrund|ruckwand|backdrop", "backdrop", {side: "center", row: "back"}],
  ["lautsprecher|box|pa|pa ?box|loudspeaker|speaker", "speaker", {row: "front", edges: true, many: 2}], ["subwoofer|sub|bassbox", "sub", {row: "front", edges: true, many: 2}], ["monitorbox|buhnenmonitor|monitor|wedge|stage monitor", "wedge", {row: "front", many: 3}], ["kamera|camera", "camera", {row: "hall"}], ["technikplatz|technik|foh|mischpult|regie|regiepult|lichtpult|mixing desk|control desk", "foh", {side: "center", row: "hall", far: true}],
  ["podest|buhne|buhnenpodest|stage|platform", "stage", {side: "center", row: "middle"}], ["schlagzeugpodest|drum riser", "drums", {row: "back"}], ["treppe|stairs|staircase", "stairs", {row: "front"}], ["stufe|step", "steps", {side: "center", row: "front"}], ["rampe|ramp", "ramp", {side: "left", row: "front"}], ["traverse|truss|lichttraverse", "truss", {side: "center", row: "front", high: true}], ["traversenturm|truss tower", "trusstower", {row: "front", edges: true, many: 2}], ["lichtstativ|stativ|light stand", "stand", {row: "front", edges: true, many: 2}],
  ["stuhl|chair|seat|sitzplatz|platz|bestuhlung|stuhlreihe|seating", "chair", {seats: true}], ["kirchenbank|bank|pew|bench|bankreihe", "model_pew", {row: "hall", pews: true}], ["publikum|zuhorer|besucher|audience", "model_audience", {row: "hall"}], ["tisch|table", "table"], ["stehtisch|standing table|high table", "standingTable", {row: "hall"}], ["runder tisch|round table", "roundtable"], ["theke|bar|counter", "counter", {row: "hall"}],
  ["sofa|couch", "sofa"], ["sessel|armchair", "model_armchair"], ["hocker|barhocker|bar stool|stool", "model_barstool"], ["stehlampe|floor lamp", "model_floorlamp"], ["teppich|carpet|rug", "rug"], ["pflanze|topfpflanze|plant", "plant", {many: 2, edges: true}], ["palme|palm", "model_palm", {many: 2, edges: true}], ["blume|blumen|blumenstrauss|flower", "model_flowers"], ["baum|tree", "model_leaftree"],
  ["person|mensch|leute|people", "person"], ["moderator\\w*|host|presenter", "model_moderator", {row: "front"}], ["tanzer\\w*|dancer", "model_dancer"], ["engel|angel", "model_angel"], ["rollstuhl|wheelchair", "model_wheelchair", {row: "hall"}], ["nebelmaschine|hazer|fogger|fog machine", "hazer", {row: "back"}], ["steckdose|socket|power outlet", "powerSocket", {row: "back"}], ["regal|shelf", "model_shelf"], ["schrank|cabinet", "cabinet"]
].filter(([, kind]) => exists(kind));
/** Groups that stand for several objects: [kind, x, y] in metres around the middle (y to the audience). */
const sets = [["(?:lobpreis|worship|musik)?band|combo", "Band", [["drumKit", 0, -1.3], ["model_bass", -1.9, -.5], ["model_guitar", -1.1, .6], ["model_singer", 0, .9], ["model_keys", 1.9, .1], ["model_amp", -2.4, -1.5]]],
  ["gesprachsrunde|talkrunde|talk ?show|interview\\w*|panel", "Gesprächsrunde", [["model_talktable", 0, 0]]]].map(([word, name, parts]) => [word, name, parts.filter(([kind]) => exists(kind))]);

const stem = word => { const cut = word.replace(/(?:ern|er|en|es|e|n|s)$/, ""); return cut.length >= 3 ? cut : word; };
let labels = null;
const labelKinds = () => labels ??= new Map(Object.entries(objectKinds).filter(([, info]) => info.group !== "notes").flatMap(([kind, info]) => [info.label, localize(info.label)].map(label => [plain(label).split(/[^a-z0-9]+/).filter(Boolean).map(stem).join(" "), kind])).filter(([key]) => key.length > 2).reverse());
const lampWord = /^(?:par|pars|moving|head|heads|scheinwerfer|scheinwerfern|strahler|spot|spots|led|leds|lampe|lampen)$/;

const sizeIn = text => { const both = /(\d+(?:[.,]\d+)?)\s*(?:m|meter)?\s*(?:x|×|mal|by)\s*(\d+(?:[.,]\d+)?)\s*(?:m\b|meter)/.exec(text), wide = /(\d+(?:[.,]\d+)?)\s*(?:m|meter|metres?)\s*(?:breite?\w*|lange?\w*|wide|long)/.exec(text), number = value => Number(value.replace(",", ".")); return both ? {w: number(both[1]), d: number(both[2])} : wide ? {w: number(wide[1])} : null; };

/** Objects in a description: {entries: [{kind, name, count, place, …}], unknown, lamps}. */
export function readStage(description) {
  const text = withDigits(plain(description).replace(/(links|left) (?:und|and) (rechts|right)|(rechts|right) (?:und|and) (links|left)|(?:auf |an |on )?(?:beiden|beide|both) (?:seiten|sides)/g, " beidseits ")).replace(/(\d),(\d)/g, "$1.$2");
  const entries = [], unknown = [];
  let lamps = false, last = null;
  for (const clause of text.split(/[,;\n]|\.(?!\d)|(?<![a-z])(?:und|and|sowie|dazu|plus|mit|with|daneben|davor|dahinter)(?![a-z])/)) {
    if (!clause.trim()) continue;
    const place = /beidseits/.test(clause) ? {side: null, row: placeIn(clause.replace("beidseits", ""))?.row ?? null, edges: true} : placeIn(clause), size = sizeIn(clause), rows = /(\d{1,2})\s*(?:reihen?|rows?)/.exec(clause), aisle = /mittelgang|gang|aisle/.test(clause);
    // What belongs to the count or size is no object any more.
    const tokens = clause.replace(/(\d+(?:\.\d+)?)\s*(?:m|meter)?\s*(?:x|×|mal|by)\s*(\d+(?:\.\d+)?)\s*(?:m\b|meter)|(\d+(?:\.\d+)?)\s*(?:m|meter|metres?)\s*(?:breite?\w*|lange?\w*|wide|long)|(\d{1,2})\s*(?:reihen?|rows?)/g, " ").split(/[^a-z0-9]+/).filter(Boolean), here = [];
    for (let at = 0; at < tokens.length;) {
      let hit = null;
      for (let take = Math.min(4, tokens.length - at); take > 0 && !hit; take--) {
        const part = tokens.slice(at, at + take), phrase = part.join(" "), test = pattern => new RegExp(`^(?:${pattern})$`), stems = part.map(stem).join(" "), found = pattern => test(pattern).test(phrase) || test(pattern).test(phrase.replace(/(?:en|er|es|e|n|s)$/, "")) || test(pattern).test(phrase.replace(/s$/, "")) || test(pattern.split("|").map(word => word.split(" ").map(stem).join(" ")).join("|")).test(stems);
        const set = sets.find(([pattern]) => found(pattern)), word = set ? null : words.find(([pattern]) => found(pattern)), label = set || word ? null : labelKinds().get(stems);
        if (set) hit = {take, set: set[1], parts: set[2], name: set[1]};
        else if (word) hit = {take, kind: word[1], rest: word[2] ?? {}, plural: phrase !== phrase.replace(/(?:en|er|es|e|n|s)$/, "") && !test(word[0]).test(phrase)};
        else if (label) hit = {take, kind: label, rest: {}, plural: false};
        else if (take === 1 && phrase.length > 6) { const end = words.find(([pattern]) => pattern.split("|").some(item => /^[a-z]{5,}$/.test(item) && stem(phrase).endsWith(stem(item)) && stem(phrase) !== stem(item))); if (end) hit = {take, kind: end[1], rest: end[2] ?? {}, plural: false}; }
      }
      if (!hit) { if (lampWord.test(tokens[at])) lamps = true; else if (tokens[at].length > 4 && !/^(?:links|rechts|hinten|vorne|mitte|mittig|davor|dahinter|daneben|neben|hinter|buhnenkante|stell\w*|setz\w*|bitte|sollen?|steht|stehen|kommt|kommen|einen?|einem|einer|links|baue?|beidseits|direkt|aussen|ganz|zentral|center|middle|front|right|place|there|saal|please|unsere?|auf|wand|gross\w*|klein\w*|breit\w*|gleich\w*|reihe\w*|mittelgang|aisle)$/.test(tokens[at])) unknown.push(tokens[at]); at++; continue; }
      const before = tokens[at - 1], number = /^\d{1,3}$/.test(before ?? "") ? Number(before) : null;
      // "next to the altar": the altar is where something goes, not a new object.
      const link = [tokens[at - 1], tokens[at - 2]].find(word => /^(?:neben|vor|hinter|bei|beside|behind|near|next)$/.test(word ?? "")) ?? (tokens[at - 1] === "the" && tokens[at - 2] === "to" && tokens[at - 3] === "next" ? "next" : null);
      if (link && here.length && hit.kind) { here.at(-1).near = {kind: hit.kind, side: /vor/.test(link) ? "front" : /hinter|behind/.test(link) ? "back" : "beside"}; at += hit.take; continue; }
      here.push({...hit, number});
      at += hit.take;
    }
    for (const hit of here) {
      const usual = hit.rest ?? {}, count = Math.min(300, Math.max(1, hit.number ?? (usual.many && (hit.plural || usual.edges) ? usual.many : hit.plural ? 2 : 1)));
      const spot = {side: place?.side ?? (place?.edges ? null : usual.side ?? null), row: place?.row ?? usual.row ?? null, edges: place ? Boolean(place.edges) : Boolean(usual.edges && count > 1), far: Boolean(usual.far && !place)};
      if (hit.kind === "chair" && (count >= 6 || rows || !hit.number && hit.plural)) entries.push({kind: "chairs", name: "Stuhlreihen", count: hit.number ?? 40, seats: true, rows: rows ? Number(rows[1]) : null, aisle, place: {...spot, row: place?.row ?? "hall"}});
      else if (hit.set) entries.push({set: hit.set, parts: hit.parts, name: hit.name, count: 1, place: spot});
      else entries.push({kind: hit.kind, name: objectKinds[hit.kind].label, count, place: spot, ...(size && here.length === 1 ? {size} : {}), ...(usual.high ? {high: true} : {}), ...(hit.near ? {near: hit.near} : {})});
      last = entries.at(-1);
    }
    // "40 chairs, 5 rows, with an aisle": belongs to the chairs before.
    if (!here.length && last?.seats) { if (rows) last.rows = Number(rows[1]); if (aisle) last.aisle = true; if (place) last.place = {...last.place, ...Object.fromEntries(Object.entries(place).filter(([, value]) => value))}; }
    else if (!here.length && place && last && entries.length) { if (place.side) last.place.side = place.side; if (place.row) last.place.row = place.row; }
  }
  return {entries: entries.slice(0, 40), unknown: [...new Set(unknown)].slice(0, 6), lamps};
}
/** Entry for a word the AI gives ("Rednerpult"), or null. */
export const entryFor = word => readStage(word).entries[0] ?? null;

const flat = new Set(["stage", "truss", "pipe", "beam", "area", "text", "dimension", "line", "arc", "wall", "rug", "curtain", "backdrop", "balcony", "window", "door", "exit"]);
/** The stage of the plan in metres: the biggest platform, otherwise the back part of the room. */
export function stageArea(roomValue, overlays = []) {
  const room = normalizeRoom(roomValue), list = overlays.filter(item => item.kind === "stage").map(item => objectMeters(item, room)).sort((a, b) => b.w * b.d - a.w * a.d), [m] = list;
  return m ? {x0: m.cx - m.w / 2, x1: m.cx + m.w / 2, y0: m.cy - m.d / 2, y1: m.cy + m.d / 2, top: m.z + m.h, real: true} : {x0: room.width * .06, x1: room.width * .94, y0: Math.min(.4, room.depth * .05), y1: Math.max(2.5, room.depth * .42), top: 0, real: false};
}
/** Middle of a place in metres and how far it reaches. */
export function zoneOf(place, room, stage) {
  const hall = place?.row === "hall", area = hall ? {x0: .4, x1: room.width - .4, y0: Math.min(stage.y1 + 1.2, room.depth - 1), y1: room.depth - .5} : stage, w = area.x1 - area.x0, d = area.y1 - area.y0;
  const x = {left: .2, center: .5, right: .8}[place?.side] ?? .5, y = hall ? place?.far ? .93 : .42 : {back: .2, middle: .5, front: .86}[place?.row] ?? .52;
  return {x: area.x0 + w * x, y: area.y0 + d * y, area, reach: place?.side ? w * .3 : w * .9};
}

/** Lays the entries out: items for the plan in metres, each with the number of its entry. Avoids what already stands there. */
export function layStage(entries, {room: roomValue, overlays = []}) {
  const room = normalizeRoom(roomValue), stageEntry = entries.find(entry => entry.kind === "stage"), items = [], solid = overlays.filter(item => !flat.has(item.kind) && objectKinds[item.kind]).map(item => objectMeters(item, room)).filter(m => m.z < 1.8).map(m => ({cx: m.cx, cy: m.cy, w: m.w, d: m.d}));
  let stage = stageArea(room, overlays);
  const clash = box => solid.some(other => Math.abs(other.cx - box.cx) < (other.w + box.w) / 2 - .04 && Math.abs(other.cy - box.cy) < (other.d + box.d) / 2 - .04);
  const within = (box, area) => ({...box, cx: Math.min(Math.max(box.cx, area.x0 + box.w / 2), Math.max(area.x0 + box.w / 2, area.x1 - box.w / 2)), cy: Math.min(Math.max(box.cy, area.y0 + box.d / 2), Math.max(area.y0 + box.d / 2, area.y1 - box.d / 2))});
  const put = (entry, kind, cx, cy, {w, d, name, h, area = {x0: 0, x1: room.width, y0: 0, y1: room.depth}, z = null} = {}) => {
    const info = objectKinds[kind], size = {w: Math.min(w ?? info.w, room.width), d: Math.min(d ?? info.d, room.depth)};
    let box = within({cx, cy, ...size}, area);
    if (!flat.has(kind) && clash(box)) search: for (let ring = 1; ring <= 16; ring++) for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const next = within({...box, cx: cx + sx * ring * .3, cy: cy + sy * ring * .3}, area); if (!clash(next)) { box = next; break search; } }
    if (!flat.has(kind)) solid.push(box);
    const onStage = stage.top > 0 && box.cx > stage.x0 && box.cx < stage.x1 && box.cy > stage.y0 && box.cy < stage.y1 && kind !== "stage" && !flat.has(kind) && !(info.z > 0);
    const item = objectFromMeters({kind, name: name ?? localize(info.label), cx: box.cx, cy: box.cy, ...size, ...(z !== null ? {z} : onStage ? {z: Math.round(stage.top * 100) / 100} : {}), ...(h ? {h} : {}), rotation: 0}, room);
    if (item) items.push({entry, item});
  };
  const one = (entry, index) => {
    const place = entry.place ?? {}, info = entry.kind ? objectKinds[entry.kind] : null, zone = zoneOf(place, room, stage), area = place.row === "hall" ? zone.area : {x0: Math.max(0, stage.x0), x1: Math.min(room.width, stage.x1), y0: Math.max(0, stage.y0), y1: Math.min(room.depth, stage.y1)};
    const beside = entry.near && overlays.find(item => item.kind === entry.near.kind || objectKinds[item.kind]?.label === objectKinds[entry.near.kind].label);
    if (beside && !entry.set && !entry.seats) {
      const m = objectMeters(beside, room), w = entry.size?.w ?? info.w, d = entry.size?.d ?? info.d;
      for (let at = 0; at < Math.min(entry.count, 60); at++) put(index, entry.kind, entry.near.side === "beside" ? m.cx + (at % 2 ? -1 : 1) * (m.w / 2 + w / 2 + .3 + Math.floor(at / 2) * (w + .3)) : m.cx + (at - (entry.count - 1) / 2) * (w + .3), entry.near.side === "beside" ? m.cy : m.cy + (entry.near.side === "front" ? 1 : -1) * (m.d / 2 + d / 2 + .3), {w: entry.size?.w, d: entry.size?.d});
      return;
    }
    if (entry.at) { put(index, entry.kind, entry.at.x, entry.at.y, {w: entry.size?.w, d: entry.size?.d}); return; }
    if (entry.set) {
      const xs = entry.parts.map(([kind, x]) => [x - objectKinds[kind].w / 2, x + objectKinds[kind].w / 2]).flat(), wide = Math.max(...xs) - Math.min(...xs), room_ = area.x1 - area.x0, squeeze = Math.min(1, room_ / wide), half = wide * squeeze / 2, cx = Math.min(Math.max(zone.x, area.x0 + half), area.x1 - half);
      for (const [kind, x, y] of entry.parts) put(index, kind, cx + x * squeeze, zone.y + y * Math.min(1, (area.y1 - area.y0) / 3.6), {area});
      return;
    }
    if (entry.seats) {
      const total = Math.max(1, entry.count), widest = Math.max(1, Math.floor((zone.reach - (entry.aisle ? 1.4 : 0)) / .55)), most = Math.max(1, Math.floor((area.y1 - area.y0) / .9)), even = !entry.aisle;
      let rows = entry.rows ?? [...Array(most).keys()].map(at => at + 1).filter(count => Math.ceil(total / count) <= widest).sort((a, b) => (total % (even ? a : a * 2) ? 10 : 0) - (total % (even ? b : b * 2) ? 10 : 0) + Math.abs(Math.log(total / a / a / 1.9)) - Math.abs(Math.log(total / b / b / 1.9)))[0] ?? most;
      rows = Math.max(1, Math.min(rows, 40));
      const blocks = entry.aisle ? 2 : 1, cols = Math.max(1, Math.ceil(total / rows / blocks)), w = Math.min(cols * .55, zone.reach), d = rows * .9, top = Math.min(place.row === "hall" ? area.y0 : zone.y - d / 2, room.depth - d - .1);
      for (let block = 0; block < blocks; block++) put(index, "chairs", zone.x + (blocks === 2 ? (block ? 1 : -1) * (w / 2 + .7) : 0), Math.max(0, top) + d / 2, {w, d, name: `${localize("Stuhlreihen")} ${rows} × ${cols}`});
      entry.note = rows * cols * blocks !== total ? `${rows * cols * blocks}` : "";
      return;
    }
    const w = Math.min(entry.size?.w ?? info.w, room.width), d = Math.min(entry.size?.d ?? info.d, room.depth), high = entry.high ? {z: Math.max(2.5, Math.min(info.z, room.height - .5))} : {}, count = Math.min(entry.count, 60);
    if (entry.kind === "stage") { put(index, "stage", zone.x, d / 2 + Math.min(.4, Math.max(0, room.depth - d) / 4), {w, d}); return; }
    if (place.edges) { for (let at = 0; at < count; at++) { const left = at % 2 === 0, step = Math.floor(at / 2) * (w + .3); put(index, entry.kind, left ? area.x0 + w / 2 + .1 + step : area.x1 - w / 2 - .1 - step, zone.y, {w, d, area, ...high}); } return; }
    if (flat.has(entry.kind) || w >= zone.reach) { for (let at = 0; at < count; at++) put(index, entry.kind, zone.x, (place.row === "back" ? area.y0 + d / 2 + .05 : zone.y) + at * (d + .5), {w: entry.kind === "truss" && !entry.size ? Math.min(area.x1 - area.x0, room.width - .6) : w, d, ...high}); return; }
    const gap = Math.max(.25, Math.min(1.2, w * .5)), per = Math.max(1, Math.min(count, Math.floor((zone.reach + gap) / (w + gap)))), lines = Math.ceil(count / per);
    for (let at = 0; at < count; at++) { const line = Math.floor(at / per), inLine = Math.min(per, count - line * per), x = zone.x + (at % per - (inLine - 1) / 2) * (w + gap); put(index, entry.kind, x, (place.row === "back" ? area.y0 + d / 2 + .1 : zone.y) + (line - (place.row === "back" ? 0 : (lines - 1) / 2)) * (d + .5), {w, d, area, ...high}); }
  };
  if (stageEntry && !stage.real) { one(stageEntry, entries.indexOf(stageEntry)); const made = objectMeters(items.at(-1).item, room); stage = {x0: made.cx - made.w / 2, x1: made.cx + made.w / 2, y0: made.cy - made.d / 2, y1: made.cy + made.d / 2, top: made.z + made.h, real: true}; }
  // Big things first, so the small ones move aside.
  const order = entries.map((entry, index) => [entry, index]).filter(([entry]) => entry !== stageEntry || items.every(item => item.entry !== entries.indexOf(entry))).sort(([a], [b]) => Number(Boolean(b.at)) - Number(Boolean(a.at)) || Number(Boolean(b.set || b.seats)) - Number(Boolean(a.set || a.seats)));
  for (const [entry, index] of order) one(entry, index);
  return items;
}

/** Objects the picture AI found → entries with their place. things: [{what, x, y, w, h}] in shares of the picture, seen from the audience. */
export function fromPicture(things, {room: roomValue, overlays = []}) {
  const room = normalizeRoom(roomValue), stage = stageArea(room, overlays), entries = [], unknown = [];
  for (const thing of things) {
    const entry = entryFor(thing.what);
    if (!entry || entry.set && !entry.parts.length) { unknown.push(thing.what); continue; }
    const share = value => Math.min(1, Math.max(0, value)), foot = share(thing.y + thing.h), kind = entry.kind ?? entry.parts[0][0];
    // The lower something stands in the picture, the nearer it is to the audience.
    entries.push({kind: kind === "chairs" ? "chair" : kind, name: objectKinds[kind].label, count: 1, place: {}, ...(entry.high ? {high: true} : {}), at: {x: stage.x0 + share(thing.x + thing.w / 2) * (stage.x1 - stage.x0), y: stage.y0 + Math.min(1, Math.max(0, (foot - .35) / .6)) * (stage.y1 - stage.y0)}});
  }
  return {entries: entries.slice(0, 40), unknown: [...new Set(unknown)].slice(0, 6)};
}
