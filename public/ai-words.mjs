// Words of a request: numbers, names of the project and places, in German and English. Fixed rules, no AI:
// what is found here is certain, so the AI may only rephrase a sentence, never choose fixtures or cues.
import {fixtureTypes} from "./profile-model.mjs";

export const plain = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ß", "ss").replace(/[„“”"'’»«]/g, " ").replace(/\s+/g, " ").trim();
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const hasWord = (text, words) => new RegExp(`(?<![a-z0-9])(?:${words})(?![a-z0-9])`).test(text);

const numbers = {ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eines: 1, a: 1, an: 1, one: 1, zwei: 2, zwo: 2, beide: 2, beiden: 2, two: 2, both: 2, drei: 3, three: 3, vier: 4, four: 4, funf: 5, fuenf: 5, five: 5, sechs: 6, six: 6,
  sieben: 7, seven: 7, acht: 8, eight: 8, neun: 9, nine: 9, zehn: 10, ten: 10, elf: 11, eleven: 11, zwolf: 12, zwoelf: 12, twelve: 12, dutzend: 12, dozen: 12, funfzehn: 15, fifteen: 15, sechzehn: 16, sixteen: 16,
  zwanzig: 20, twenty: 20, dreissig: 30, thirty: 30, vierzig: 40, forty: 40, funfzig: 50, fifty: 50, sechzig: 60, sixty: 60, achtzig: 80, eighty: 80, hundert: 100, hundred: 100};
/** "sechs" → 6, "12" → 12; null for anything else. */
export const numberOf = word => /^\d{1,3}$/.test(word ?? "") ? Number(word) : Object.hasOwn(numbers, word ?? "") ? numbers[word] : null;
const numberWords = Object.keys(numbers).filter(word => numbers[word] > 1).join("|");
/** Every word for a number becomes digits, "ein" and "a" stay. */
export const withDigits = text => text.replace(new RegExp(`(?<![a-z0-9])(${numberWords})(?![a-z0-9])`, "g"), word => String(numbers[word]));

/** Steps to turn one word into another; stops when more than `most` are needed. */
export function distance(a, b, most = 3) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({length: b.length + 1}, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    if (Math.min(...next) > most) return most + 1;
    row = next;
  }
  return row[b.length];
}
const squash = text => text.replace(/(?<=[a-z])[\s._-]+(?=\d)/g, "");

/**
 * Entries whose name stands in the sentence, the best first: [{entry, score, at, length, name}].
 * names(entry) → its names. A typing mistake is forgiven in longer names.
 */
export function findNamed(sentence, entries, names = entry => [entry.name]) {
  const loose = plain(sentence), text = squash(loose), words = text.split(/[^a-z0-9]+/).filter(Boolean), found = [];
  for (const entry of entries) {
    let best = null;
    for (const raw of names(entry)) {
      const name = squash(plain(raw));
      if (!name || name.length < 2 && !/\d/.test(name)) continue;
      // "Mach 002 Countdown heller": a name that begins with a number stands apart from the word before.
      const numbered = /^\d+[^a-z0-9]+[a-z]{2}/.test(name), there = new RegExp(`${numbered ? "(?<!\\d)" : "(?<![a-z0-9])"}${escape(name)}(?:s|n|en|es)?(?![a-z0-9])`), hit = there.exec(text) ?? there.exec(loose);
      if (hit) { if (!best || name.length + 100 > best.score) best = {entry, score: 100 + name.length, at: hit.index, length: hit[0].length, name}; continue; }
      const parts = name.split(/[^a-z0-9]+/).filter(Boolean), allow = name.length >= 9 ? 2 : name.length >= 5 ? 1 : 0;
      if (!allow || !parts.length) continue;
      for (let start = 0; start + parts.length <= words.length; start++) {
        const window = words.slice(start, start + parts.length).join(" "), other = parts.join(" ");
        // Numbers must be right: "PAR 5" is never a mistyped "PAR 6".
        if (window.replace(/\D/g, "") !== other.replace(/\D/g, "")) continue;
        const wrong = distance(window, other, allow);
        if (wrong <= allow && (!best || 60 - wrong * 10 > best.score)) best = {entry, score: 60 - wrong * 10 + parts.length, at: text.indexOf(words[start]), length: window.length, name};
      }
    }
    if (best) found.push(best);
  }
  // "Predigt Bühne" hides the shorter "Predigt" at the same place.
  return found.filter(item => !found.some(other => other !== item && other.score >= 100 && other.length > item.length && item.at >= other.at && item.at + item.length <= other.at + other.length))
    .sort((a, b) => b.score - a.score || a.at - b.at);
}

/* ---------- kinds of fixtures ---------- */
const typeNames = new Map(fixtureTypes.map(({id, name}) => [id, name]));
export const typeName = type => typeNames.get(type) ?? "Gerät";
const heads = ["moving-head", "moving-head-wash", "moving-head-spot", "moving-head-beam", "moving-head-hybrid", "scanner"];
const kinds = [
  [/moving ?heads? (?:wash|washes)|washheads?/, ["moving-head-wash"]], [/moving ?heads? (?:spot|spots)/, ["moving-head-spot"]], [/moving ?heads? (?:beam|beams)/, ["moving-head-beam"]],
  [/moving ?-?(?:head|light)s?|movinghead|kopfbewegt\w*|movers?/, heads], [/scanner|scannern/, ["scanner"]],
  [/led ?-?(?:bar|bars|leiste|leisten|balken)|pixel ?-?bars?|bars?/, ["led-bar", "pixel-bar"]], [/led ?-?(?:streifen|stripes?|strips?)|stripes?/, ["led-strip"]], [/led ?-?tubes?|tubes?/, ["led-tube"]],
  [/(?:led|halogen)? ?-?pars?|par ?-?(?:kannen|scheinwerfer\w*|dosen|lampen)/, ["led-par", "halogen-par", "rgb", "rgbw", "rgbww"]],
  [/strobos?k?o?p?e?|strobes?|blitzer/, ["strobe"]], [/blinder/, ["blinder"]], [/fresnels?|stufenlinsen?/, ["fresnel"]], [/profil(?:er|scheinwerfer\w*)|profile spots?/, ["profile-spot"]], [/verfolger|followspots?/, ["followspot"]],
  [/nebel(?:maschinen?|gerate?)?|fog(?:ger|gers| machines?)?|hazers?|fazer/, ["fog", "hazer", "fazer", "low-fog"]], [/laser/, ["laser"]], [/uplights?/, ["uplight"]], [/dimmer(?:packs?)?/, ["dimmer"]], [/matri(?:x|zen|ces)/, ["matrix", "panel"]], [/washlights?|wash/, ["wash", "moving-head-wash"]]
];
export const lampWords = /(?<![a-z0-9])(?:gerate?n?|scheinwerfern?|lampen?|strahlern?|lichter|leuchten|fixtures?|lights?|devices?|spots?)(?![a-z0-9])/;
/** Fixture types named in the sentence: {types, name of the first}, or null. */
export function typesIn(sentence) {
  const text = plain(sentence);
  for (const [words, types] of kinds) { const hit = new RegExp(`(?<![a-z0-9])(?:${words.source})(?![a-z0-9])`).exec(text); if (hit) return {types, word: hit[0].trim(), at: hit.index}; }
  return null;
}
export const isLamp = type => !["dmx-interface", "dmx-splitter", "dmx-node", "truss", "power-distributor", "emergency-light", "exit-light"].includes(type);
export const canPan = type => heads.includes(type);

/* ---------- places ---------- */
/** Place on the stage in words: {side: left|center|right|null, row: back|middle|front|hall|null, wide: "all over"}. */
export function placeIn(sentence) {
  const text = plain(sentence);
  const side = hasWord(text, "links|linke[nrs]?|left") ? "left" : hasWord(text, "rechts|rechte[nrs]?|right") ? "right" : hasWord(text, "mitte|mittig|mittlere?n?r?|zentral|center|centre|middle") ? "center" : null;
  const row = hasWord(text, "saal|publikum|publikumsbereich|zuschauerraum|zuschauer|gemeinde|hall|audience|auditorium|house") ? "hall" : hasWord(text, "hinten|hintere?n?r?|ruckwand|hintergrund|back|rear|upstage") ? "back" : hasWord(text, "vorne?|vordere?n?r?|buhnenkante|front|downstage") ? "front" : null;
  const edges = hasWord(text, "aussen|beide(?:n|r)? seiten|an den seiten|links und rechts|rechts und links|both sides|left and right") && /beide|seiten|links und rechts|rechts und links|both|left and right/.test(text);
  return side || row || edges ? {side: edges ? null : side, row, edges} : null;
}
/** Colours in words, as #rrggbb with the word. */
const tones = [["himmelblau|hellblau|light blue|sky blue", "#4fa8ff", "Hellblau"], ["dunkelblau\\w*|nachtblau\\w*|tiefblau\\w*|dark blue|deep blue", "#0a2aff", "Dunkelblau"], ["turkis\\w*|cyan|turquoise|teal", "#19d3c5", "Türkis"], ["blau\\w*|blue|bluer", "#1f4dff", "Blau"],
  ["violett\\w*|lila|purpur\\w*|violet|purple", "#7a3cff", "Violett"], ["rosa|pink\\w*|magenta", "#ff2fa0", "Pink"], ["orange\\w*", "#ff7a1a", "Orange"], ["bernstein\\w*|amber", "#ff9a2e", "Bernstein"], ["gold\\w*|gelb\\w*|yellow", "#ffc21f", "Gelb"],
  ["dunkelrot\\w*|dark red", "#c40018", "Dunkelrot"], ["rot(?:e|es|er|en|em)?|red", "#ff1f1f", "Rot"], ["hellgrun\\w*|light green", "#7dff5a", "Hellgrün"], ["grun\\w*|green", "#1fd048", "Grün"], ["kaltweiss\\w*|tageslicht\\w*|cold white|cool white", "#dfeaff", "Kaltweiß"],
  ["warmweiss\\w*|warm white", "#ffc58f", "Warmweiß"], ["weiss\\w*|white", "#ffffff", "Weiß"]];
export function colorsIn(sentence) {
  let text = plain(sentence);
  const found = [];
  for (const [words, hex, name] of tones) text = text.replace(new RegExp(`(?<![a-z0-9])(?:${words})(?![a-z0-9])`, "g"), (hit, at) => { found.push({hex, name, at, word: hit}); return "#".repeat(hit.length); });
  for (const hit of plain(sentence).matchAll(/#[0-9a-f]{6}/g)) found.push({hex: hit[0], name: hit[0], at: hit.index, word: hit[0]});
  return found.sort((a, b) => a.at - b.at).filter((item, index, list) => list.findIndex(other => other.hex === item.hex) === index);
}
