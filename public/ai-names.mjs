// Tidy names: one pattern for all fixtures, groups by kind and place, cue names without typing leftovers. Proposals
// only; the person chooses which ones to take over. The built-in AI may improve the proposals for cues.
import {hasWord, plain, typeName} from "./ai-words.mjs";

const shortNames = {"led-par": "PAR", "halogen-par": "PAR", rgb: "PAR", rgbw: "PAR", rgbww: "PAR", "moving-head": "Moving Head", "moving-head-wash": "Moving Head", "moving-head-spot": "Spot", "moving-head-beam": "Beam", "moving-head-hybrid": "Moving Head", "led-bar": "LED-Bar", "pixel-bar": "LED-Bar", "led-strip": "LED-Streifen",
  "led-tube": "Tube", wash: "Wash", strobe: "Strobe", blinder: "Blinder", "profile-spot": "Profiler", followspot: "Verfolger", fresnel: "Fresnel", halogen: "Halogen", dimmer: "Dimmer", fog: "Nebel", hazer: "Hazer", fazer: "Hazer", uplight: "Uplight", matrix: "Matrix", panel: "Panel", scanner: "Scanner", laser: "Laser"};
const letters = {PAR: "P", "Moving Head": "MH", Spot: "SP", Beam: "BM", "LED-Bar": "B", "LED-Streifen": "LS", Tube: "T", Wash: "W", Strobe: "ST", Blinder: "BL", Profiler: "PR", Verfolger: "V", Fresnel: "FR", Halogen: "H", Dimmer: "D", Nebel: "N", Hazer: "HZ", Uplight: "U", Matrix: "MX", Panel: "PN", Scanner: "SC", Laser: "L"};
export const schemes = Object.freeze([["kind", "Art und Nummer (PAR 1)"], ["place", "Ort, Art und Nummer (Front PAR 1)"], ["short", "Kurz (P1)"]]);
const placeOf = fixture => fixture.y > 62 ? "Front" : fixture.x < 28 ? "Links" : fixture.x > 72 ? "Rechts" : "Bühne";
/** Reading order: from the back to the front in rows, each from left to right. */
const inOrder = (a, b) => { const row = value => Math.round(value / 12); return row(a.y) - row(b.y) || a.x - b.x || a.index - b.index; };

/** New names for fixtures: [{id, old, name, short, why}] with only what changes. */
export function fixtureNames(fixtures, scheme = "kind") {
  const taken = new Map(), rows = [], count = Object.groupBy(fixtures, fixture => shortNames[fixture.type] ?? typeName(fixture.type));
  const twins = new Set(Object.values(Object.groupBy(fixtures, fixture => plain(fixture.name))).filter(list => list.length > 1).flat().map(({id}) => id));
  for (const fixture of [...fixtures].sort(inOrder)) {
    const kind = shortNames[fixture.type] ?? typeName(fixture.type), place = fixture.groups[0] ?? placeOf(fixture), base = scheme === "place" ? `${place} ${kind}` : scheme === "short" ? letters[kind] ?? kind.slice(0, 2).toUpperCase() : kind;
    const number = (taken.get(base) ?? 0) + 1;
    taken.set(base, number);
    const alone = scheme === "kind" && count[kind].length === 1, name = (scheme === "short" ? `${base}${number}` : alone ? base : `${base} ${number}`).slice(0, 40);
    rows.push({id: fixture.id, index: fixture.index, old: fixture.name, name, why: twins.has(fixture.id) ? "doppelter Name" : "", short: `${letters[kind] ?? kind.slice(0, 2).toUpperCase()}`});
  }
  // The number of the short name counts over all fixtures of a kind.
  const next = new Map();
  for (const row of rows) { const number = (next.get(row.short) ?? 0) + 1; next.set(row.short, number); row.short = `${row.short}${number}`; }
  return rows.filter(row => row.name !== row.old).sort((a, b) => a.index - b.index);
}
/** Groups for fixtures without one: [{id, name (of the fixture), group}]. */
export function fixtureGroups(fixtures) {
  return fixtures.filter(fixture => !fixture.groups.length && fixture.lamp).map(fixture => ({id: fixture.id, index: fixture.index, name: fixture.name, group: /^moving-head|scanner/.test(fixture.type) ? "Moving Heads" : /bar|strip|tube/.test(fixture.type) ? "LED-Bars" : ["fog", "hazer", "fazer", "low-fog"].includes(fixture.type) ? "Nebel" : fixture.y > 62 ? "Front" : "Bühne"}));
}

const empty = /^(?:neuer? (?:cue|szene|preset|taste)|cue|szene|preset|unbenannt|ohne namen|taste|kopie|test|new (?:cue|scene)|untitled|\W*)\W*\d*$/;
const small = new Set(["und", "oder", "mit", "ohne", "von", "vom", "zu", "zum", "zur", "in", "im", "auf", "an", "am", "für", "bei", "der", "die", "das", "nach", "and", "or", "with", "of", "the", "to", "for", "on", "at"]);
/** New names for cues: [{id, old, name, why}]. */
export function cueNames(cues) {
  const rows = [], used = new Map();
  for (const cue of cues) {
    const old = cue.name ?? "";
    let name = old.replace(/_/g, " ").replace(/\s{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/[\s,;:._-]+$/, "").trim(), why = "";
    if (empty.test(plain(name))) { const inside = [...new Set(cue.parts.map(part => part.name?.trim()).filter(part => part && !empty.test(plain(part))))].slice(0, 2).join(" + "); if (inside) { name = inside.slice(0, 40); why = "nach dem Inhalt"; } }
    const copies = /\s*(?:\(?\s*(?:kopie|copy)\s*\d*\s*\)?)$/i;
    if (copies.test(name) && name.replace(copies, "").length > 2) { name = name.replace(copies, ""); why ||= "„Kopie“ entfernt"; }
    if (name === name.toLowerCase() && /[a-zäöü]{3}/.test(name)) { name = name.split(" ").map((word, index) => index && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)).join(" "); why ||= "Großschreibung"; }
    else if (/^[A-ZÄÖÜ]{5,}(?:\s|$)/.test(name) && name === name.toUpperCase()) { name = name.split(" ").map(word => word.length > 4 ? word.charAt(0) + word.slice(1).toLowerCase() : word).join(" "); why ||= "Großschreibung"; }
    rows.push({id: cue.id, old, name: name || old, why: why || (name !== old ? "Leerzeichen und Zeichen" : ""), page: cue.page?.id ?? ""});
  }
  // Two cues of the same name on a page cannot be told apart; a mere value ("50 %") says what it is.
  for (const row of rows) { if (!/\p{L}{2}/u.test(row.name)) continue; const key = `${row.page}|${plain(row.name)}`; if (used.has(key)) { let number = 2; while (used.has(`${row.page}|${plain(`${row.name} ${number}`)}`)) number++; row.name = `${row.name} ${number}`; row.why = "doppelter Name"; } used.set(`${row.page}|${plain(row.name)}`, true); }
  return rows.filter(row => row.name !== row.old).map(({page: _page, ...row}) => row);
}
/** Takes names of the AI only for known cues, short and not twice. */
export function mergeAiNames(rows, cues, answers) {
  const known = new Map(cues.map(cue => [cue.id, cue])), result = new Map(rows.map(row => [row.id, row])), names = new Set(cues.map(cue => plain(cue.name)));
  for (const {id, name} of answers ?? []) {
    const cue = known.get(id), clean = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!cue || !clean || clean === cue.name || names.has(plain(clean)) && plain(clean) !== plain(cue.name) || hasWord(plain(clean), "unbekannt|unknown")) continue;
    names.add(plain(clean));
    result.set(id, {id, old: cue.name, name: clean, why: "Vorschlag der KI"});
  }
  return cues.map(cue => result.get(cue.id)).filter(Boolean);
}
