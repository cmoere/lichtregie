// What the AI helper knows about the open project, and the answers it gives from that. Every answer is looked up here
// by fixed rules; nothing is guessed. The built-in AI only helps to understand a sentence that the rules do not know.
import {normalizeRoom, objectKinds, objectMeters} from "./room-model.mjs";
import {channelLimit, nextAddress, occupied, profileMode} from "./patch-model.mjs";
import {circuits, emptyPlan, shoppingList, cableTypes} from "./cable-plan.mjs";
import {findNamed, hasWord, isLamp, lampWords, placeIn, plain, typeName, typesIn, withDigits} from "./ai-words.mjs";

const trailing = text => /^(.*?)[\s._-]*(\d+)$/.exec(String(text ?? "").trim());
const shortType = type => type.startsWith("moving-head") || type === "scanner" ? ["moving head", "movinghead", "mh", "head", "kopf"] : /par|rgb/.test(type) ? ["par", "led par", "scheinwerfer"] : /bar/.test(type) ? ["led bar", "bar", "leiste"] : type === "strobe" ? ["strobe", "strobo"] : [];

/**
 * project: the open project; program: the desk; typeOf(fixture); runtime: {output, interface, master, blackout, active: Set of cue IDs};
 * ends: ends of the cable plan (Map) or null.
 */
export function projectFacts(project, {program = project.lightkey, typeOf = fixture => fixture.definition?.type ?? "led-par", runtime = {}, ends = null} = {}) {
  const room = normalizeRoom(project.room);
  const fixtures = (project.fixtures ?? []).map((fixture, index) => {
    const used = occupied(fixture), mode = profileMode(fixture), type = typeOf(fixture), number = trailing(fixture.name) ?? trailing(fixture.shortName);
    return {id: fixture.id, index, name: fixture.name, short: fixture.shortName || "", number: fixture.number ?? null, type, typeName: typeName(type), universe: fixture.universe ?? null,
      addresses: used, start: used.length ? Math.min(...used) : null, end: used.length ? Math.max(...used) : null, channels: mode?.footprint ?? used.length, mode: (mode?.name ?? "").replace(/^(?:modus|mode)\s+/i, ""), manufacturer: fixture.definition?.manufacturer ?? "", model: fixture.definition?.model ?? "",
      groups: fixture.groups ?? [], location: fixture.location ?? "", x: fixture.x ?? 50, y: fixture.y ?? 50, z: fixture.z, mount: fixture.mount?.type ?? null, shared: fixture.shared === true, lamp: isLamp(type), raw: fixture,
      names: [fixture.name, ...(fixture.shortName ? [fixture.shortName] : [])], aliases: number ? shortType(type).map(word => `${word} ${Number(number[2])}`) : []};
  });
  const owner = new Map(Object.entries(program?.fixtures ?? {}).map(([uuid, info]) => [uuid, info.fixture])), presets = program?.presets ?? {}, sequences = program?.sequences ?? {};
  const lit = preset => [...Object.keys(preset?.fixtures ?? {}),
    ...(preset?.effects ?? []).flatMap(effect=>effect.fixtures ?? [])].map(uuid => owner.get(uuid)).filter(Boolean);
  const pages = (program?.pages ?? []).map(page => ({id: page.id, name: page.name, items: page.items ?? []}));
  const pageOf = new Map(pages.flatMap(page => page.items.flatMap(item => [item.cue, ...(item.cues ?? [])].filter(Boolean).map(id => [id, page]))));
  const cues = Object.entries(program?.cues ?? {}).map(([id, cue]) => {
    const parts = (cue.items ?? []).flatMap(item => item.kind === "sequence" ? sequences[item.id] ? [{kind: "sequence", id: item.id, name: sequences[item.id].name, presets: (sequences[item.id].steps ?? []).map(step => presets[step.preset]).filter(Boolean)}] : [] : presets[item.id] ? [{kind: "preset", id: item.id, name: presets[item.id].name, presets: [presets[item.id]]}] : []);
    return {id, name: cue.name ?? "", page: pageOf.get(id) ?? null, parts, fixtures: [...new Set(parts.flatMap(part => part.presets.flatMap(lit)))], fadeIn: cue.fadeIn ?? 0, fadeOut: cue.fadeOut ?? 0, active: Boolean(runtime.active?.has(id)), effects: parts.some(part => part.presets.some(preset => preset.effects?.length))};
  });
  const overlays = (project.overlays ?? []).map((item, index) => ({index, key: `o:${index}`, kind: item.kind, name: item.name || objectKinds[item.kind]?.label || "", label: objectKinds[item.kind]?.label ?? "", m: objectMeters(item, room), item}));
  return {project, program, room, fixtures, universes: project.universes ?? [], cues, pages, presets: Object.entries(presets).map(([id, preset]) => ({id, name: preset.name})), overlays, groups: [...new Set(fixtures.flatMap(fixture => fixture.groups))],
    plan: project.cablePlan ?? null, ends, runtime: {output: false, interface: false, master: 100, blackout: false, active: new Set(), ...runtime}};
}

/* ---------- choosing fixtures ---------- */
const sideOf = fixture => fixture.x < 38 ? "left" : fixture.x > 62 ? "right" : "center";
const rowOf = fixture => fixture.y < 40 ? "back" : fixture.y > 60 ? "front" : "middle";
const universeIn = text => { const hit = /(?:universum|universen|universe|uni|linie)\s*(\d{1,2})/.exec(text); return hit ? Number(hit[1]) : null; };

/** Fixtures a sentence means: {list, by: name|range|group|type|place|universe|all, words}; an empty list if none. */
export function chooseFixtures(sentence, facts, {places = true} = {}) {
  const text = withDigits(plain(sentence)), {fixtures} = facts;
  // "P1 bis P4", "PAR 1-4"
  const range = /(?<![a-z0-9])([a-z][a-z .-]*?)\s*(\d{1,3})\s*(?:bis|to|-|–)\s*(?:\1\s*)?(\d{1,3})(?!\d)/.exec(text);
  if (range) {
    const [from, to] = [Number(range[2]), Number(range[3])].sort((a, b) => a - b), word = range[1].trim().split(" "), found = [];
    for (let take = word.length; take > 0 && !found.length; take--) for (let number = from; number <= to; number++) {
      const name = `${word.slice(-take).join(" ")} ${number}`, exact = findNamed(name, fixtures, fixture => fixture.names).filter(({score}) => score > 100), hit = exact.length ? exact : findNamed(name, fixtures, fixture => fixture.aliases).filter(({score}) => score > 100);
      found.push(...hit.map(({entry}) => entry));
    }
    if (found.length) return {list: [...new Set(found)], by: "range", words: range[0]};
  }
  const exact = findNamed(sentence, fixtures, fixture => fixture.names).filter(({score}) => score >= 100);
  if (exact.length) return {list: exact.sort((a, b) => a.at - b.at).map(({entry}) => entry), by: "name", words: exact[0].name};
  const alias = findNamed(sentence, fixtures, fixture => fixture.aliases).filter(({score}) => score >= 100);
  if (alias.length) { const best = Math.max(...alias.map(({length}) => length)); return {list: alias.filter(({length, at}) => length === best || !alias.some(other => other.length > length && other.at <= at && other.at + other.length >= at + length)).map(({entry}) => entry), by: "name", words: alias[0].name}; }
  let list = fixtures.filter(fixture => fixture.lamp), by = "", words = "";
  const universe = universeIn(text), group = findNamed(sentence, facts.groups.map(name => ({name}))).filter(({score}) => score >= 60)[0], type = typesIn(sentence), place = places ? placeIn(sentence) : null;
  if (group) { list = fixtures.filter(fixture => fixture.groups.includes(group.entry.name)); by = "group"; words = group.entry.name; }
  if (type) { const kinds = list.filter(fixture => type.types.includes(fixture.type)); if (!group || kinds.length) { list = kinds; by ||= "type"; words ||= type.word; } }
  if (universe !== null) { list = (group || type ? list : fixtures).filter(fixture => fixture.universe === universe); by ||= "universe"; words ||= `${universe}`; }
  if (!group && !type && universe === null) {
    const model = findNamed(sentence, [...new Map(fixtures.filter(({model}) => model.length > 2).map(fixture => [fixture.model, {name: fixture.model}])).values()], entry => [entry.name]).filter(({score}) => score >= 100)[0]
      ?? findNamed(sentence, [...new Set(fixtures.map(({manufacturer}) => manufacturer).filter(name => name.length > 2))].map(name => ({name}))).filter(({score}) => score >= 100)[0];
    if (model) { list = fixtures.filter(fixture => fixture.model === model.entry.name || fixture.manufacturer === model.entry.name); by = "model"; words = model.entry.name; }
    else if (hasWord(text, "alles?|alle[nr]?|samtliche|all|every(?:thing)?") && lampWords.test(text)) { by = "all"; words = "alle"; }
    else if (place && lampWords.test(text)) { by = "place"; }
    else return {list: [], by: "", words: ""};
  }
  if (place && by !== "group" && !place.edges && list.length) {
    const near = list.filter(fixture => (!place.side || sideOf(fixture) === place.side) && (!place.row || place.row === "hall" || rowOf(fixture) === place.row));
    if (near.length) { list = near; if (by !== "place") by += "+place"; }
  }
  return {list, by, words};
}

/** Cue a sentence means: {cue, others with the same name}; null if none is named. */
export function chooseCue(sentence, facts) {
  const hits = findNamed(sentence.replace(/(?:szenen?|cues?|scenes?|lichtstimmung(?:en)?)(?=\s)/gi, " "), facts.cues);
  if (!hits.length) return null;
  const same = hits.filter(hit => hit.score === hits[0].score && plain(hit.entry.name) === plain(hits[0].entry.name)).map(({entry}) => entry);
  // The one on a page counts first, and the one that is on.
  same.sort((a, b) => Number(b.active) - Number(a.active) || Number(Boolean(b.page)) - Number(Boolean(a.page)));
  return {cue: same[0], others: same.slice(1), sure: hits[0].score >= 100};
}

/* ---------- answers ---------- */
export const addressText = fixture => fixture.start === null ? "ohne Adresse" : `Universum ${fixture.universe} · ${fixture.channels > 1 ? `Adresse ${fixture.start}–${fixture.end}` : `Adresse ${fixture.start}`}`;
const metres = value => `${String(Math.round(value * 10) / 10).replace(".", ",")} m`;
const openFixture = fixture => ({kind: "fixture", id: fixture.id});
const fixtureRow = fixture => ({label: fixture.name, detail: `${fixture.typeName} · ${addressText(fixture)}`, open: openFixture(fixture)});
const cueRow = cue => ({label: cue.name || "Ohne Namen", detail: `${cue.page ? `Seite „${cue.page.name}“` : "auf keiner Live-Seite"}${cue.active ? " · gerade an" : ""}`, open: {kind: "cue", id: cue.id}});
const objectRow = item => ({label: item.name, detail: `Objekt im Plan · ${metres(item.m.cx)} von links · ${metres(item.m.cy)} von hinten`, open: {kind: "object", index: item.index}});
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const devices = count => plural(count, "Gerät", "Geräte");
const answer = (text, rows = [], rest = {}) => ({text, rows, ...rest});
const placeWords = fixture => [{left: "links", center: "Mitte", right: "rechts"}[sideOf(fixture)], {back: "hinten", middle: "", front: "vorne"}[rowOf(fixture)]].filter(Boolean).join(", ");

function aboutFixtures(sentence, facts, chosen) {
  const text = plain(sentence), {list} = chosen;
  if (list.length === 1 || chosen.by === "name" && list.length <= 3) {
    const rows = list.map(fixture => {
      const cues = facts.cues.filter(cue => cue.fixtures.includes(fixture.id)), detail = [fixture.typeName, [fixture.manufacturer, fixture.model].filter(Boolean).join(" "), addressText(fixture), fixture.mode && `Modus ${fixture.mode}`, fixture.groups.length ? `Gruppe ${fixture.groups.join(", ")}` : "", placeWords(fixture), cues.length ? `in ${plural(cues.length, "Cue", "Cues")}` : ""].filter(Boolean).join(" · ");
      return {label: fixture.name, detail, open: openFixture(fixture)};
    });
    // "Where is the altar?" may mean the thing itself, not the light on it.
    if (hasWord(text, "wo|where|steht|stehen|objekte?|objects?")) rows.push(...facts.overlays.filter(item => list.some(fixture => plain(fixture.name) === plain(item.name))).map(objectRow));
    const [fixture] = list;
    if (hasWord(text, "cues?|szenen?|scenes?|benutzt|verwendet|used?")) { const cues = facts.cues.filter(cue => cue.fixtures.includes(fixture.id)); return answer(cues.length ? `${fixture.name} leuchtet in ${plural(cues.length, "Cue", "Cues")}.` : `${fixture.name} kommt in keinem Cue vor.`, cues.map(cueRow), {fixtures: list}); }
    if (list.length === 1 && hasWord(text, "adressen?|kanale?|universum|address|channels?|universe")) return answer(fixture.start === null ? `${fixture.name} hat noch keine DMX-Adresse.` : `${fixture.name}: Universum ${fixture.universe}, Adresse ${fixture.start}${fixture.channels > 1 ? ` bis ${fixture.end}` : ""}${fixture.mode ? `, Modus ${fixture.mode}` : ""}.`, rows, {fixtures: list});
    return answer(list.length === 1 ? `Das weiß ich über ${fixture.name}:` : "Das habe ich gefunden:", rows, {fixtures: list});
  }
  const counting = hasWord(text, "wie ?viele?|anzahl|how many|number of");
  const place = chosen.by.includes("place"), what = chosen.by.startsWith("group") ? `In der Gruppe „${chosen.words}“` : chosen.by === "universe" ? `An Universum ${chosen.words}` : "";
  const line = what ? list.length === 1 ? `${what} hängt ein Gerät.` : `${what} sind ${devices(list.length)}.` : `${counting ? "Es sind" : "Gefunden:"} ${devices(list.length)}${place ? " an dieser Stelle" : ""}.`;
  return answer(line, list.map(fixtureRow), {fixtures: list});
}

function aboutUniverse(id, facts) {
  const universe = facts.universes.find(item => item.id === id), list = facts.fixtures.filter(fixture => fixture.universe === id && fixture.start !== null).sort((a, b) => a.start - b.start);
  if (!universe && !list.length) return answer(`Universum ${id} gibt es in diesem Projekt nicht. Vorhanden: ${facts.universes.map(item => item.id).join(", ") || "keines"}.`);
  const used = new Set(list.flatMap(fixture => occupied(fixture.raw)));
  if (!list.length) return answer(`An Universum ${id} hängt noch kein Gerät.`, [], {universe: id});
  return answer(`An Universum ${id} hängen ${devices(list.length)}. Belegt sind ${used.size} von ${channelLimit} Kanälen.${universe?.kind === "virtual" ? " Es hat noch keinen DMX-Ausgang." : ""}`, list.map(fixtureRow), {fixtures: list, universe: id});
}

function aboutAddress(address, universe, facts) {
  const hits = facts.fixtures.filter(fixture => (universe === null || fixture.universe === universe) && occupied(fixture.raw).includes(address));
  if (!hits.length) return answer(universe === null ? `Adresse ${address} ist in keinem Universum belegt.` : `Adresse ${address} in Universum ${universe} ist frei.`);
  return answer(hits.length === 1 ? `Adresse ${address} gehört zu ${hits[0].name} (Kanal ${occupied(hits[0].raw).indexOf(address) + 1} von ${hits[0].channels}).` : `Adresse ${address} ist mehrfach belegt:`, hits.map(fixtureRow), {fixtures: hits});
}

function aboutFree(facts, universe, size) {
  const rows = facts.universes.filter(item => universe === null || item.id === universe).map(item => {
    let start = null;
    try { start = nextAddress(facts.project.fixtures ?? [], item.id, size); } catch { /* The universe is full. */ }
    return {id: item.id, name: item.name, start};
  });
  if (!rows.length) return answer("Dieses Universum gibt es nicht.");
  return answer(rows.length === 1 ? rows[0].start ? `In Universum ${rows[0].id} ist ab Adresse ${rows[0].start} Platz für ${plural(size, "Kanal", "Kanäle")}.` : `In Universum ${rows[0].id} ist kein Platz für ${plural(size, "Kanal", "Kanäle")} am Stück.` : `Platz für ${plural(size, "Kanal", "Kanäle")} am Stück:`,
    rows.length === 1 ? [] : rows.map(row => ({label: `Universum ${row.id}`, detail: row.start ? `ab Adresse ${row.start}` : "voll", open: {kind: "universe", id: row.id}})));
}

function aboutCue(cue, facts, others = []) {
  const lamps = cue.fixtures.map(id => facts.fixtures.find(fixture => fixture.id === id)).filter(Boolean);
  const rows = [cueRow(cue), ...cue.parts.map(part => ({label: part.name || "Ohne Namen", detail: part.kind === "sequence" ? "Sequenz" : "Preset"}))];
  return answer(`„${cue.name}“ ${cue.page ? `steht auf der Live-Seite „${cue.page.name}“` : "steht auf keiner Live-Seite"}${cue.active ? " und ist gerade an" : ""}. Der Cue nutzt ${devices(lamps.length)}, Einblenden ${String(cue.fadeIn).replace(".", ",")} s.${others.length ? ` Es gibt noch ${others.length} mit diesem Namen.` : ""}`, [...rows, ...others.map(cueRow)], {cue: cue.id, fixtures: lamps, openFirst: {kind: "cue", id: cue.id}});
}

function aboutCables(sentence, facts, chosen) {
  const {plan, ends} = facts;
  if (!plan?.cables?.length || !ends) return answer("Im Plan sind noch keine Kabel eingezeichnet. Das machst du unter „Bühne und Kabel“.", [], {open: {kind: "view", id: "stage"}});
  const name = ref => ends.get(ref)?.name ?? "?", type = Object.entries(cableTypes).find(([id, info]) => hasWord(plain(sentence), `${id}|${plain(info.label ?? id)}`))?.[0] ?? (hasWord(plain(sentence), "strom\\w*|power") ? "power" : hasWord(plain(sentence), "dmx\\w*") ? "dmx" : null);
  if (chosen?.list.length) {
    const refs = new Set(chosen.list.map(fixture => `f:${fixture.id}`)), cables = plan.cables.filter(cable => (refs.has(cable.from) || refs.has(cable.to)) && (!type || cable.type === type));
    return answer(cables.length ? `An ${chosen.list.length === 1 ? chosen.list[0].name : "diesen Geräten"} hängen ${plural(cables.length, "Kabel", "Kabel")}.` : `An ${chosen.list.length === 1 ? chosen.list[0].name : "diesen Geräten"} ist kein Kabel eingezeichnet.`,
      cables.map(cable => ({label: cable.name, detail: `${cableTypes[cable.type]?.label ?? cable.type}: ${name(cable.from)} → ${name(cable.to)}`, open: {kind: "cable", id: cable.id}})), {fixtures: chosen.list});
  }
  const list = shoppingList(plan, ends, facts.room).filter(row => !type || row.type === type), total = list.reduce((sum, row) => sum + row.count, 0);
  return answer(`Für den Plan brauchst du ${plural(total, "Kabel", "Kabel")}:`, list.map(row => ({label: `${row.count} × ${metres(row.length)}`, detail: cableTypes[row.type]?.label ?? row.type})), {open: {kind: "view", id: "stage"}});
}

function aboutPower(facts) {
  const {plan, ends} = facts;
  if (!ends) return null;
  const {rows} = circuits(plan ?? emptyPlan(), ends);
  if (!rows.length) return answer("Im Plan sind noch keine Steckdosen oder Stromkreise eingetragen.", [], {open: {kind: "view", id: "stage"}});
  return answer(`Im Plan ${rows.length === 1 ? "ist ein Stromkreis" : `sind ${rows.length} Stromkreise`}. Die Werte sind ein Überschlag.`, rows.map(row => ({label: row.name, detail: `${row.watts} W${row.limit ? ` von ${row.limit} W` : ""} · ${devices(row.users.length)}${row.open.length ? ` · ${row.open.length} ohne Leistungsangabe` : ""}`})), {open: {kind: "view", id: "stage"}});
}

/** What stands in Design right now: chosen fixtures and values set by hand. */
function aboutDesign(facts, list) {
  const {design = {}} = facts.runtime, manual = new Map((design.manual ?? []).map(entry => [entry.id, entry.words])), selected = new Set(design.selected ?? []);
  const row = fixture => ({label: fixture.name, detail: [selected.has(fixture.id) ? "gerade ausgewählt" : "nicht ausgewählt", manual.has(fixture.id) ? `von Hand eingestellt · ${manual.get(fixture.id).join(" · ")}` : "nichts von Hand eingestellt"].join(" · "), open: openFixture(fixture)});
  if (list.length) {
    const inside = list.filter(fixture => manual.has(fixture.id) || selected.has(fixture.id)), [first] = list, short = first.short && first.short !== first.name ? ` (${first.short})` : "";
    const text = list.length > 1 ? inside.length ? `${inside.length} von ${list.length} Geräten sind gerade in Design in Arbeit.` : "Keines dieser Geräte ist gerade in Design in Arbeit." : manual.has(first.id) ? `Ja, ${first.name}${short} ist gerade in Design von Hand eingestellt.` : selected.has(first.id) ? `Ja, ${first.name}${short} ist gerade in Design ausgewählt, aber noch nicht verändert.` : `Nein, ${first.name}${short} ist gerade nicht in Design ausgewählt und nicht von Hand eingestellt.`;
    return answer(text, list.map(row), {fixtures: list, design: true});
  }
  const now = facts.fixtures.filter(fixture => manual.has(fixture.id) || selected.has(fixture.id));
  return answer(now.length ? `In Design ${now.length === 1 ? "ist gerade ein Gerät" : `sind gerade ${now.length} Geräte`} in Arbeit.` : "In Design ist gerade nichts ausgewählt und nichts von Hand eingestellt.", now.map(row), {...(now.length ? {fixtures: now} : {}), design: true});
}

function aboutNow(facts) {
  const on = facts.cues.filter(cue => cue.active), {runtime} = facts;
  const state = runtime.output ? runtime.blackout ? "Die DMX-Ausgabe läuft, aber „Licht aus“ ist aktiv." : `Die DMX-Ausgabe läuft, der Grand Master steht auf ${Math.round(runtime.master)} %.` : "Die DMX-Ausgabe ist aus, das Pult zeigt nur die Vorschau.";
  return answer(`${on.length ? `Gerade ${on.length === 1 ? "ist ein Cue" : `sind ${on.length} Cues`} an.` : "Gerade ist kein Cue an."} ${state}`, on.map(cueRow));
}

function summary(facts) {
  const lamps = facts.fixtures, kinds = Object.entries(Object.groupBy(lamps, fixture => fixture.typeName)).sort((a, b) => b[1].length - a[1].length);
  return answer(`Das Projekt hat ${devices(lamps.length)}, ${plural(facts.universes.length, "Universum", "Universen")}, ${plural(facts.cues.length, "Cue", "Cues")} auf ${plural(facts.pages.length, "Live-Seite", "Live-Seiten")} und ${plural(facts.overlays.length, "Objekt", "Objekte")} im Plan.`,
    kinds.map(([name, list]) => ({label: name, general: true, detail: devices(list.length)})));
}

const question = /\?\s*$|^\s*(?:wo|was|wer|wie|welche\w*|wann|warum|wieso|zeig\w*|liste|nenne mir|gibt es|hab(?:e|en) (?:ich|wir)|kannst du mir sagen|where|what|which|who|how|show|list|is there|are there|do (?:i|we) have)(?![a-z])/;
export const isQuestion = sentence => question.test(plain(sentence));

/** Answer from the project, or null if the question is about something else. before: the last answer, for "und Universum 2?". */
export function answerQuestion(sentence, facts, before = null) {
  const text = withDigits(plain(sentence)), universe = universeIn(text), again = /^(?:und|and)(?![a-z])/.test(text);
  const address = /(?:adresse|kanal|address|channel|dmx)\s*(\d{1,3})(?!\d)/.exec(text);
  if (hasWord(text, "platz fur|room for|space for|nachste freie|freie adresse|freier platz|freie kanale|noch frei|next free|free address(?:es)?|free channels")) { const size = /(\d{1,3})\s*(?:kanale?|channels?)/.exec(text); return aboutFree(facts, universe, size ? Math.max(1, Math.min(channelLimit, Number(size[1]))) : 1); }
  if (address && !hasWord(text, "welche adresse|which address")) return aboutAddress(Number(address[1]), universe, facts);
  if (hasWord(text, "ohne (?:dmx ?-?)?adresse|keine (?:dmx ?-?)?adresse|(?:have|has) no (?:dmx )?address|no address|nicht gepatcht|ungepatcht|without (?:an )?address|unpatched")) { const list = facts.fixtures.filter(fixture => fixture.start === null); return answer(list.length ? `${devices(list.length)} ohne DMX-Adresse:` : "Alle Geräte haben eine DMX-Adresse.", list.map(fixtureRow), {fixtures: list}); }
  if (hasWord(text, "design\\w*|ausgewahlt\\w*|von hand|handwerte|handeinstellung\\w*|eingestellt|in arbeit|bearbeite\\w*|selected|by hand|set manually") && !hasWord(text, "raum|patch|gruppen?|kabel\\w*")) { const chosen = chooseFixtures(sentence, facts); return aboutDesign(facts, chosen.by === "all" ? [] : chosen.list.slice(0, 24)); }
  if (hasWord(text, "gerade an|aktuell an|jetzt an|was ist an|was leuchtet|lauft gerade|aktive?n? (?:cues?|szenen?)|what is on|currently on|active cues?")) return aboutNow(facts);
  const chosen = chooseFixtures(sentence, facts);
  if (hasWord(text, "kabel\\w*|leitung(?:en)?|cables?|wires?|packliste|packing list")) return aboutCables(sentence, facts, chosen.by.startsWith("name") || chosen.by === "range" ? chosen : null);
  if (hasWord(text, "stromkreise?n?|leistung|watt|ampere|sicherung(?:en)?|steckdosen?|sockets?|outlets?|circuits?|power")) return aboutPower(facts);
  if (hasWord(text, "szenen?|cues?|scenes?|lichtstimmung(?:en)?") && !chosen.by.startsWith("name")) {
    const cue = chooseCue(sentence, facts);
    if (cue) return aboutCue(cue.cue, facts, cue.others);
    if (hasWord(text, "wie ?viele?|how many|welche|which|liste|list|alle|all")) return answer(`Im Lichtpult sind ${plural(facts.cues.length, "Cue", "Cues")}.`, facts.cues.map(cueRow));
    if (hasWord(text, "wo|where")) return answer("Einen Cue mit diesem Namen finde ich nicht. Diese gibt es:", facts.cues.map(cueRow));
  }
  if (hasWord(text, "seiten?|pages?") && hasWord(text, "live\\W*seiten?|seiten|pages?") && !chosen.list.length) return answer(`Es gibt ${plural(facts.pages.length, "Live-Seite", "Live-Seiten")}.`, facts.pages.map(page => ({label: page.name, detail: plural(page.items.filter(item => item.cue).length, "Taste", "Tasten"), open: {kind: "page", id: page.id}})));
  if (hasWord(text, "raum|saal|buhnenraum|room") && hasWord(text, "gross|grosse|breit|tief|hoch|hohe|masse|big|large|size|wide|deep|high")) return answer(roomText(facts), [], {open: {kind: "view", id: "stage"}});
  if (hasWord(text, "gruppen|groups")) return answer(facts.groups.length ? `Es gibt ${plural(facts.groups.length, "Gruppe", "Gruppen")}.` : "Es gibt noch keine Gruppen.", facts.groups.map(name => ({label: name, detail: devices(facts.fixtures.filter(fixture => fixture.groups.includes(name)).length)})));
  if (chosen.by === "universe" || universe !== null && (!chosen.list.length || again && before?.universe)) return aboutUniverse(universe, facts);
  if (chosen.list.length) return aboutFixtures(sentence, facts, chosen);
  if (typesIn(sentence)) return answer("Solche Geräte gibt es in diesem Projekt nicht.");
  if (text.split(" ").length < 4) { const cue = chooseCue(sentence, facts); if (cue?.sure) return aboutCue(cue.cue, facts, cue.others); }
  const object = findNamed(sentence, facts.overlays, entry => [entry.name, entry.label]).filter(({score}) => score >= 100);
  if (object.length) return answer(object.length === 1 ? "Das steht im Plan:" : `Das steht ${object.length}-mal im Plan:`, object.map(({entry}) => objectRow(entry)));
  const cue = chooseCue(sentence, facts);
  if (cue?.sure && (hasWord(text, "wo|where|was|what|zeig\\w*|show") || text.split(" ").length < 5)) return aboutCue(cue.cue, facts, cue.others);
  if (hasWord(text, "projekt|ubersicht|zusammenfassung|wie ?viele?|project|overview|summary|how many")) return summary(facts);
  return null;
}

const roomText = ({room}) => `Raum: ${metres(room.width)} breit, ${metres(room.depth)} tief, ${metres(room.height)} hoch.`;
/** Short text about the project for the built-in AI, with what the question is about first. */
export function factsText(sentence, facts, limit = 6000) {
  const chosen = chooseFixtures(sentence, facts).list, cue = chooseCue(sentence, facts)?.cue, first = new Set([...chosen, ...facts.fixtures.filter(fixture => cue?.fixtures.includes(fixture.id))]);
  const design = aboutDesign(facts, []), lines = [summary(facts).text, aboutNow(facts).text, `${design.text} ${design.rows.map(({label, detail}) => `${label}: ${detail}`).slice(0, 12).join("; ")}`, roomText(facts), `Gruppen: ${facts.groups.join(", ") || "keine"}.`,
    ...facts.universes.map(item => `Universum ${item.id}: ${item.name}, ${item.kind === "virtual" ? "ohne DMX-Ausgang" : `Ausgang ${item.kind}`}.`),
    ...[...first, ...facts.fixtures.filter(fixture => !first.has(fixture))].map(fixture => `Gerät ${fixture.name}: ${fixture.typeName}, ${addressText(fixture)}${fixture.mode ? `, Modus ${fixture.mode}` : ""}${fixture.groups.length ? `, Gruppe ${fixture.groups.join("/")}` : ""}, ${placeWords(fixture)}.`),
    ...[...(cue ? [cue] : []), ...facts.cues.filter(item => item !== cue)].map(item => `Cue ${item.name}: Seite ${item.page?.name ?? "keine"}, ${devices(item.fixtures.length)}, Einblenden ${item.fadeIn} s.`)];
  let text = "";
  for (const line of lines) { if (text.length + line.length > limit) break; text += `${line}\n`; }
  return text;
}
