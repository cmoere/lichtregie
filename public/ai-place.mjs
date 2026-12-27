// "Put six PARs on the front truss": where fixtures or objects go in the plan. Only their place, height and kind of
// mounting change; address, mode and scenes stay as they are.
import {localize} from "./i18n.mjs";
import {objectKinds} from "./room-model.mjs";
import {findNamed, hasWord, placeIn, plain, withDigits} from "./ai-words.mjs";
import {chooseFixtures} from "./ai-project.mjs";
import {stageArea, zoneOf} from "./ai-stage.mjs";

const hangers = item => /truss|pipe|beam/i.test(item.kind) && !/tower|clamp/i.test(item.kind) || item.kind === "model_trussarch";
const round = value => Math.round(value * 100) / 100;
const share = (value, size) => Math.round(Math.min(100, Math.max(0, value / size * 100)) * 1000) / 1000;
const letters = value => plain(value).replace(/[^a-z0-9]/g, "");
const pieces = value => plain(value).split(/[^a-z0-9]+/).filter(part => part.length > 2);

/** Truss a sentence names ("Fronttraverse" is also found as "Traverse vorne"): {truss, others, word}. */
export function trussIn(sentence, facts) {
  const text = plain(sentence).replace(/[-_]/g, ""), said = /[a-z]*(?:traversen?|truss(?:es)?|stange|rohr|zug)(?![a-z])[a-z]*/.exec(text)?.[0];
  if (!said) return null;
  const list = facts.overlays.filter(hangers), exact = findNamed(sentence, list, item => [item.name]).filter(({score}) => score >= 100);
  const place = placeIn(sentence), stage = stageArea(facts.room, facts.project.overlays);
  const front = /front|vorne|vorder/.test(text), back = /ruck|hint|back|rear/.test(text);
  const rate = item => { const own = pieces(item.name), y = (item.m.cy - stage.y0) / (stage.y1 - stage.y0), side = item.m.cx / facts.room.width; return own.filter(part => text.includes(part)).length * 2 - own.filter(part => !text.includes(part)).length * .5 + (front && y > .6 ? 1.5 : 0) + (back && y < .4 ? 1.5 : 0) + (place?.side === "left" && side < .4 || place?.side === "right" && side > .6 || place?.side === "center" && side > .4 && side < .6 ? 1 : 0); };
  const sorted = exact.length ? exact.map(({entry}) => entry) : [...list].sort((a, b) => rate(b) - rate(a));
  return {truss: sorted[0] ?? null, others: sorted.slice(1), word: said, front, back};
}

/**
 * Proposal: {kind: "fixtures"|"objects", items, moves: [{key, name, cx, cy, z, mount}], target, create, notes}; null if it is no such request.
 * create: a truss that does not exist yet, as metres.
 */
export function planPlace(sentence, facts) {
  const text = withDigits(plain(sentence)), {room} = facts, aim = trussIn(sentence, facts);
  // Only the part before "auf/an/unter …" names what is moved.
  const cut = /(?<![a-z])(?:auf|an|unter|in|nach|ans?|zur?|zum|onto|on|at|(?<!\d )to|under|into|along)(?![a-z])/.exec(text), head = cut ? text.slice(0, cut.index) : text, tail = cut ? text.slice(cut.index) : text;
  const chosen = chooseFixtures(head || text, facts, {places: false}), place = placeIn(tail) ?? placeIn(text), notes = [];
  const wanted = /(?<![a-z0-9.])(\d{1,3})(?![a-z0-9.])/.exec(head);
  if (chosen.list.length) {
    if (!aim && !place) return null;
    let list = chosen.list;
    if (wanted && chosen.by !== "name" && chosen.by !== "range") { const count = Number(wanted[1]); if (count > list.length) notes.push(`Im Projekt sind nur ${list.length} passende Geräte. Weitere legst du über „Gerät hinzufügen“ an.`); list = list.slice(0, count); }
    list = [...list].sort((a, b) => a.x - b.x || a.index - b.index);
    let spots, target, create = null, z = null, mount = null;
    if (aim) {
      let m = aim.truss?.m, name = aim.truss?.name;
      if (!m) {
        const stage = stageArea(room, facts.project.overlays), w = round(Math.min(room.width - .6, Math.max(4, (stage.x1 - stage.x0) * .9)));
        m = {cx: round((stage.x0 + stage.x1) / 2), cy: round(aim.back ? stage.y0 + .4 : Math.min(room.depth - .5, stage.y1 + (aim.front ? 1.2 : 0))), w, d: objectKinds.truss.d, z: round(Math.min(objectKinds.truss.z, room.height - .4)), h: objectKinds.truss.h, rotation: 0};
        name = localize(aim.front ? "Traverse Front" : aim.back ? "Traverse hinten" : "Traverse");
        create = {kind: "truss", name, ...m};
        notes.push(`Im Plan gibt es noch keine ${aim.back || aim.front ? "solche " : ""}Traverse. Ich lege „${name}“ mit ${String(m.w).replace(".", ",")} m Länge an.`);
      } else if (aim.others.length && !letters(sentence).includes(letters(name))) notes.push(`Ich nehme „${name}“. Du kannst unten eine andere Traverse wählen.`);
      const long = m.w >= m.d, length = long ? m.w : m.d, angle = (m.rotation ?? 0) * Math.PI / 180, ids = new Set(list.map(({id}) => id)), at = offset => long ? [m.cx + Math.cos(angle) * offset, m.cy + Math.sin(angle) * offset] : [m.cx - Math.sin(angle) * offset, m.cy + Math.cos(angle) * offset];
      // Fixtures that hang there already keep their places.
      const there = facts.fixtures.filter(fixture => !ids.has(fixture.id)).map(fixture => { const dx = fixture.x / 100 * room.width - m.cx, dy = fixture.y / 100 * room.depth - m.cy, along = long ? dx * Math.cos(angle) + dy * Math.sin(angle) : -dx * Math.sin(angle) + dy * Math.cos(angle), off = long ? -dx * Math.sin(angle) + dy * Math.cos(angle) : dx * Math.cos(angle) + dy * Math.sin(angle); return {along, off}; }).filter(({along, off}) => Math.abs(off) < .4 && Math.abs(along) <= length / 2 + .1);
      const total = list.length + there.length, step = length / total, slots = Array.from({length: total}, (_, index) => -length / 2 + step * (index + .5));
      for (const {along} of there) { let best = 0; slots.forEach((slot, index) => { if (Math.abs(slot - along) < Math.abs(slots[best] - along)) best = index; }); slots.splice(best, 1); }
      if (there.length) notes.push(there.length === 1 ? "Dort hängt schon ein Gerät, es bleibt an seinem Platz." : `Dort hängen schon ${there.length} Geräte, sie bleiben an ihrem Platz.`);
      if (step < .3) notes.push("Die Geräte hängen dann sehr dicht. Prüfe den Platz und die erlaubte Last der Traverse.");
      spots = slots.map(at);
      z = round(Math.max(.5, m.z)); mount = "truss"; target = {index: aim.truss?.index ?? null, name};
    } else {
      const stage = stageArea(room, facts.project.overlays), zone = zoneOf(place, room, stage), floor = hasWord(text, "boden|floor|podest"), wide = Math.min(zone.reach, Math.max(1, list.length - 1) * 1.2);
      spots = list.map((_, index) => place.edges ? [index % 2 ? zone.area.x1 - .5 - Math.floor(index / 2) * .6 : zone.area.x0 + .5 + Math.floor(index / 2) * .6, zone.y] : [zone.x + (list.length > 1 ? (index / (list.length - 1) - .5) * wide : 0), zone.y]);
      if (floor) { z = round((stage.real && place.row !== "hall" ? stage.top : 0) + .2); mount = "floor"; }
      target = {index: null, name: ""};
    }
    return {kind: "fixtures", items: list, moves: list.map((fixture, index) => ({key: `f:${fixture.id}`, name: fixture.name, cx: round(Math.min(room.width, Math.max(0, spots[index][0]))), cy: round(Math.min(room.depth, Math.max(0, spots[index][1]))), ...(z !== null ? {z} : {}), ...(mount ? {mount: {type: mount}} : {})})), target, trusses: facts.overlays.filter(hangers).map(({index, name}) => ({index, name})), create, notes};
  }
  const objects = findNamed(head, facts.overlays, item => [item.name, item.label]).filter(({score}) => score >= 100).map(({entry}) => entry).filter(item => !item.m.locked);
  if (!objects.length || !place) return null;
  const list = wanted ? objects.slice(0, Number(wanted[1])) : hasWord(head, "alle|all") ? objects : objects.slice(0, 1), stage = stageArea(room, facts.project.overlays), zone = zoneOf(place, room, stage), width = list.reduce((sum, item) => sum + item.m.w + .3, -.3);
  let x = zone.x - width / 2;
  return {kind: "objects", items: list, target: {index: null, name: ""}, trusses: [], create: null, notes, moves: list.map((item, index) => {
    const {w, d} = item.m, cx = place.edges ? index % 2 ? zone.area.x1 - w / 2 : zone.area.x0 + w / 2 : x + w / 2;
    x += w + .3;
    return {key: item.key, name: item.name, cx: round(Math.min(room.width - w / 2, Math.max(w / 2, cx))), cy: round(Math.min(room.depth - d / 2, Math.max(d / 2, zone.y)))};
  })};
}
/** Place of a move in shares of the room, for drawing. */
export const moveShare = (move, room) => ({x: share(move.cx, room.width), y: share(move.cy, room.depth)});
