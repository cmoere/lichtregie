// Lighting looks from a description. The built-in AI or simple keyword rules propose a level and a
// colour per device group; this module checks every proposal. It only ever touches brightness and
// colour, never movement, strobe, fog or other functions.
import {localize} from "./i18n.mjs";
import {supports} from "./show-model.mjs";
import {fixtureTypes} from "./profile-model.mjs";

const typeNames = Object.fromEntries(fixtureTypes.map(({id, name}) => [id, name]));

const excluded = new Set(["fog", "hazer", "fazer", "low-fog", "strobe", "laser", "effect", "mirror-ball", "fan", "relay-pack", "switch-pack", "dimmer",
  "dmx-channel", "dmx-interface", "dmx-splitter", "dmx-node", "power-distributor", "truss", "emergency-light", "exit-light", "custom"]);
const plain = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ß", "ss");
const frontWords = /front|vorne|vorder|gesicht|key|kanzel|pult|redner|predig|altar|lesung|sprech/;
const houseWords = /saal|publikum|haus|zuschauer|gemeinde|foyer/;

/** Groups a description can address: [{id, name, role, color, count, indexes, colored}]. colored: fixtures of the group with RGB. */
export function describeRig(fixtures) {
  const groups = new Map();
  fixtures.forEach((fixture, index) => {
    if (excluded.has(fixture.definition?.type) || !supports(fixture, "level")) return;
    // Without groups the device type and the row on the plan have to do.
    const own = fixture.groups?.[0];
    const front = !own && fixture.y >= 60;
    const type = localize(typeNames[fixture.definition?.type] ?? "Scheinwerfer");
    const name = own || (front ? `${type} (${localize("vorne")})` : type);
    if (!groups.has(name)) groups.set(name, {name, own: Boolean(own), front, indexes: [], colored: [], words: ""});
    const group = groups.get(name);
    group.indexes.push(index);
    if (supports(fixture, "color")) group.colored.push(index);
    group.words += ` ${fixture.name}`;
  });
  return [...groups.values()].slice(0, 24).map((group, index) => {
    const own = plain(group.name);
    const role = houseWords.test(own) ? "house" : group.front || frontWords.test(own) ? "front" : group.own ? "stage" : frontWords.test(plain(group.words)) ? "front" : "stage";
    return {id: `g${index + 1}`, name: group.name, role, color: group.colored.length > 0, count: group.indexes.length, indexes: group.indexes, colored: group.colored};
  });
}

/** Keeps only known groups and valid values; duplicates and unknown IDs are dropped. */
export function normalizeDraft(value, rig, fallbackName = "Neue Szene") {
  const known = new Map(rig.map(group => [group.id, group]));
  const groups = [];
  for (const item of Array.isArray(value?.groups) ? value.groups : []) {
    const group = known.get(item?.id);
    if (!group || !Number.isFinite(item.level)) continue;
    known.delete(item.id);
    groups.push({id: group.id, level: Math.round(Math.min(100, Math.max(0, item.level))),
      ...(group.color && /^#[\da-f]{6}$/i.test(item.color) ? {color: item.color.toLowerCase()} : {})});
  }
  const name = typeof value?.name === "string" && value.name.trim() ? value.name.trim().slice(0, 32) : fallbackName.slice(0, 32);
  return {name, fade: Number.isFinite(value?.fade) ? Math.min(30, Math.max(0, Math.round(value.fade))) : 3, groups};
}

const colors = [[/himmelblau|hellblau|light blue/, "#4fa8ff"], [/dunkelblau|nachtblau|tiefblau|(?:dark|deep) blue/, "#0a2aff"], [/turkis|cyan/, "#19d3c5"], [/blau|\bblue/, "#2a5bff"],
  [/violett|lila|purpur|violet|purple/, "#7a3cff"], [/rosa|pink|magenta/, "#ff4fa3"], [/orange|amber|bernstein|kerzen/, "#ff8a2a"], [/gold|gelb|yellow/, "#ffb52e"],
  [/dunkelrot|\brot(?:e[rsnm]?)?\b|\bred\b/, "#ff2a2a"], [/grun|\bgreen/, "#25c24a"], [/kalt|kuhl|tageslicht|\bcold|\bcool/, "#dfeaff"], [/warm|gemutlich|festlich/, "#ffb87a"], [/weiss|neutral|\bwhite/, "#fff1dd"]];
// Levels per role: front light, stage, house light.
const moods = {
  einlass: [30, 45, 70], begruessung: [80, 40, 35], lied: [55, 70, 20], gebet: [40, 30, 15], lesung: [85, 25, 20], predigt: [90, 30, 25],
  abendmahl: [60, 50, 30], video: [5, 5, 5], ansage: [80, 35, 35], segen: [85, 55, 30], auszug: [40, 55, 80], sonstiges: [60, 45, 25]
};
const moodColors = {einlass: "#ffb87a", lied: "#4f6bff", gebet: "#5a4bd8", abendmahl: "#ff9a4a", auszug: "#ffb87a"};
const moodWords = [["einlass", /einlass|doors open|ankommen|vor dem gottesdienst|ankunft/], ["auszug", /auszug|closing|ausklang|nachspiel|verabschied/], ["predigt", /predigt|sermon|speech|vortrag|rede\b|redner|andacht/],
  ["abendmahl", /abendmahl|communion|eucharist|kommunion/], ["lesung", /lesung|\breading|bibeltext|psalm|evangelium/], ["gebet", /gebet|prayer|beten|stille|furbitt|vaterunser/],
  ["lied", /\blied|\blieder|lobpreis|worship|song|musik|chor|band\b|singen/], ["begruessung", /begruss|welcome|willkommen/], ["ansage", /ansage|announce|abkundig|moderation|informationen|bekanntmach/],
  ["video", /video|film|einspieler|beamer|clip/], ["segen", /segen|blessing|sendung/]];

/** Kind of a scene or schedule item from its words. */
export function moodOf(text) {
  const find = part => moodWords.find(([, words]) => words.test(plain(part).replace(/ue/g, "u")))?.[0] ?? null;
  // "Lied: Stille Nacht" is a song although the title sounds like a prayer.
  const [head, rest] = String(text ?? "").split(/:(.+)/s);
  return (rest && find(head)) || find(text);
}

/** Scene name from a description: the first phrase, cut at a word. */
function shortName(text) {
  const phrase = String(text ?? "").trim().split(/[,.;:!?\n]/)[0].trim();
  return phrase.length <= 32 ? phrase : phrase.slice(0, 33).replace(/\s+\S*$/, "").slice(0, 32);
}

/** Proposal without a language model. kind overrides the recognised occasion. */
export function keywordDraft(text, rig, {name = "", kind = null} = {}) {
  const words = plain(text);
  const occasion = kind ?? moodOf(text) ?? "sonstiges";
  const [front, stage, house] = moods[occasion] ?? moods.sonstiges;
  const named = colors.find(([pattern]) => pattern.test(words))?.[1];
  let factor = 1;
  if (/\bsehr hell|\bstrahlend|volle? helligkeit/.test(words)) factor = 1.4;
  else if (/\bhell|\bbright/.test(words)) factor = 1.2;
  if (/sehr dunkel|fast dunkel/.test(words)) factor = 0.3;
  else if (/dunkel|gedimmt|schwach|\bdark\b|\bdim/.test(words) && !/dunkel(?:blau|rot)|(?:dark|deep) (?:blue|red)/.test(words)) factor = 0.55;
  else if (/ruhig|calm|quiet|sanft|leise|besinnlich|stimmungsvoll/.test(words)) factor *= 0.8;
  const percent = /(\d{1,3})\s*(?:%|prozent)/.exec(words);
  const off = /\b(?:alles|licht) aus\b|blackout/.test(words);
  const groups = rig.map(group => {
    const level = off ? 0 : percent ? Number(percent[1]) : {front, stage, house}[group.role] * factor;
    // People speaking are lit in white; a named colour belongs to the stage.
    const white = /kalt|kuhl/.test(words) ? "#dfeaff" : /warm|gemutlich/.test(words) ? "#ffc58f" : "#ffe2bf";
    const color = group.role === "front" ? white : named ?? moodColors[occasion] ?? "#ffb87a";
    return {id: group.id, level: Math.min(100, level), color};
  });
  return normalizeDraft({name: name || shortName(text), fade: /schnell|sofort/.test(words) ? 1 : /langsam|sanft/.test(words) ? 6 : 3, groups}, rig);
}

/** Changes for the programmer: [{indexes, patch: {level, color?}}]. */
export function draftChanges(draft, rig) {
  return draft.groups.flatMap(({id, level, color}) => {
    const {indexes, colored} = rig.find(group => group.id === id);
    if (!color) return [{indexes, patch: {level}}];
    const white = indexes.filter(index => !colored.includes(index));
    return [{indexes: colored, patch: {level, color}}, ...(white.length ? [{indexes: white, patch: {level}}] : [])];
  });
}
