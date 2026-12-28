// "Make the sermon a little warmer": changes to an existing cue as a proposal. Works on a copy; what is shared with
// other cues gets a copy of its own, so only this cue changes. Position, effects, strobe and fog are never touched.
import {colorsIn, hasWord, plain, withDigits} from "./ai-words.mjs";

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
export const toHex = color => `#${color.map(value => Math.round(clamp(value) * 255).toString(16).padStart(2, "0")).join("")}`;
const mix = (a, b, share) => a.map((value, index) => value + (b[index] - value) * share);
const warm = [1, .62, .3], cold = [.78, .88, 1];

/** Change in a sentence: {level, warm, color, strength, less, saturate, fade}; null if it names none. */
export function changeIn(sentence) {
  const text = withDigits(plain(sentence)), change = {}, amount = hasWord(text, "etwas|bisschen|ein wenig|leicht|minimal|slightly|a bit|a little|little") ? .5 : hasWord(text, "viel|deutlich|stark|sehr|much|a lot|very") ? 1.7 : 1;
  const percent = /(?:auf\s*|to\s*)?(\d{1,3})\s*(?:%|prozent|percent)/.exec(text), up = hasWord(text, "heller\\w*|hell|mehr licht|starker|brighter|more light"), down = hasWord(text, "dunkler\\w*|dunkel|gedimmt\\w*|dimm\\w*|weniger licht|schwacher|darker|dimmer|less light");
  if (percent) { const value = clamp(Number(percent[1]) / 100); change.level = /um\s*\d|by\s*\d/.test(text) || /(?:%|prozent|percent)\s*(?:heller|dunkler|mehr|weniger|brighter|darker|more|less)/.test(text) ? {factor: down ? 1 - value : 1 + value} : {set: value}; }
  else if (up) change.level = {factor: 1 + .3 * amount};
  else if (down) change.level = {factor: 1 - .3 * Math.min(1.6, amount)};
  if (hasWord(text, "warmer\\w*|gemutlicher")) change.warm = .3 * amount;
  else if (hasWord(text, "kalter\\w*|kuhler\\w*|neutraler|colder|cooler")) change.warm = -.3 * amount;
  if (hasWord(text, "kraftiger\\w*|satter\\w*|bunter|intensiver\\w*|more saturated|stronger colou?r")) change.saturate = 1 + .35 * amount;
  else if (hasWord(text, "blasser\\w*|weisser|pastell\\w*|heller getont|paler|less saturated")) change.saturate = 1 - .35 * amount;
  const [color] = colorsIn(sentence);
  if (color && !(change.saturate && color.name === "Weiß")) {
    const before = text.slice(Math.max(0, color.at - 22), color.at), less = /weniger|nicht so|less|without|ohne/.test(before), more = /mehr|more/.test(before) || /lauer|roter|gruner|gelber|bluer|redder|greener/.test(color.word);
    change.color = {hex: color.hex, name: color.name, share: less ? 0 : more ? .4 * amount : 1, less: less ? /ohne|without/.test(before) ? 1 : .5 * amount : 0};
  }
  const fade = /(?:uberblend\w*|einblend\w*|blend\w*|fade\w*)\D{0,18}(\d+(?:[.,]\d+)?)\s*(?:s|sek\w*|sec\w*)?/.exec(text) ?? /(\d+(?:[.,]\d+)?)\s*(?:s|sek\w*|sec\w*)\s*(?:uberblend\w*|einblend\w*|fade)/.exec(text);
  if (fade) change.fade = {set: clamp(Number(fade[1].replace(",", ".")), 0, 60)};
  else if (hasWord(text, "langsamer (?:uber|ein)?blend\\w*|weicher\\w*|sanfter\\w*|slower fade|softer")) change.fade = {factor: 1.6};
  else if (hasWord(text, "schneller (?:uber|ein)?blend\\w*|harter\\w*|faster fade")) change.fade = {factor: .6};
  return Object.keys(change).length ? change : null;
}
/** The change in words. */
export function changeWords(change) {
  const list = [];
  if (change.level) list.push(change.level.set !== undefined ? `Helligkeit auf ${Math.round(change.level.set * 100)} %` : change.level.factor > 1 ? "heller" : "dunkler");
  if (change.warm) list.push(change.warm > 0 ? "wärmer" : "kälter");
  if (change.saturate) list.push(change.saturate > 1 ? "kräftigere Farben" : "blassere Farben");
  if (change.color) list.push(change.color.less ? `weniger ${change.color.name}` : change.color.share < 1 ? `mehr ${change.color.name}` : `Farbe ${change.color.name}`);
  if (change.fade) list.push(change.fade.set !== undefined ? `Überblenden in ${String(change.fade.set).replace(".", ",")} s` : change.fade.factor > 1 ? "langsamer überblenden" : "schneller überblenden");
  return list;
}

export function changeColor(color, change) {
  let next = color;
  if (change.warm) next = mix(next, change.warm > 0 ? warm : cold, clamp(Math.abs(change.warm), 0, .8));
  if (change.color) {
    const tone = rgb(change.color.hex);
    if (change.color.less) { const peak = Math.max(...tone); next = next.map((value, index) => value * (1 - (tone[index] > peak * .6 ? 1 : 0) * clamp(change.color.less, 0, .95))); const top = Math.max(...next); if (top > .02) next = next.map(value => value / top * Math.max(...color)); }
    else next = mix(next, tone, clamp(change.color.share));
  }
  if (change.saturate) { const grey = Math.max(...next); next = next.map(value => clamp(grey - (grey - value) * change.saturate)); }
  return next.map(value => Math.round(clamp(value) * 1000) / 1000);
}
const tinted = change => Boolean(change.warm || change.color || change.saturate);

/**
 * Proposal for a cue: {program (copy with the change), changed: number of fixtures, noColor: fixtures that cannot, full: already at full level,
 * shared: presets that got a copy, sequences}. only: UUIDs of the fixtures, or null for all.
 */
export function planLook(program, cueId, change, {only = null, newId = () => crypto.randomUUID().toUpperCase()} = {}) {
  const next = structuredClone(program), cue = next.cues[cueId];
  if (!cue) throw Error("Diesen Cue gibt es nicht mehr.");
  const uses = new Map(), count = id => uses.set(id, (uses.get(id) ?? 0) + 1);
  for (const [id, item] of Object.entries(next.cues)) if (id !== cueId) for (const part of item.items ?? []) if (part.kind === "preset") count(part.id);
  for (const sequence of Object.values(next.sequences ?? {})) for (const step of sequence.steps ?? []) count(step.preset);
  const result = {changed: new Set(), noColor: new Set(), full: 0, shared: 0, sequences: 0}, old = cue.intensity ?? 1;
  // Brightness of the whole cue first by its own level, so the balance between the fixtures stays.
  let factor = change.level?.factor ?? null, set = change.level?.set ?? null;
  if (!only && change.level) { const wanted = set ?? old * factor; cue.intensity = Math.round(clamp(wanted) * 1000) / 1000; factor = wanted > 1 ? wanted : null; set = null; }
  for (const part of cue.items ?? []) {
    if (part.kind === "sequence") { result.sequences++; continue; }
    let preset = next.presets[part.id];
    if (!preset) continue;
    const list = Object.entries(preset.fixtures ?? {}).filter(([uuid]) => !only || only.has(uuid));
    if (!list.length) continue;
    const edits = [];
    for (const [uuid, entry] of list) {
      const able = Object.keys(next.fixtures[uuid]?.map?.color ?? {}).length > 0 || entry.segments.some(segment => segment.color);
      const segments = entry.segments.map(segment => {
        const copy = {...segment};
        if (factor !== null && Number.isFinite(segment.intensity)) { copy.intensity = Math.round(clamp(segment.intensity * factor) * 1000) / 1000; if (segment.intensity >= 1 && factor > 1) result.full++; }
        if (set !== null && Number.isFinite(segment.intensity) && segment.intensity > 0) copy.intensity = set;
        if (tinted(change) && segment.color) copy.color = changeColor(segment.color, change);
        return copy;
      });
      if (tinted(change) && !entry.segments.some(segment => segment.color)) { if (!able) result.noColor.add(uuid); }
      if (JSON.stringify(segments) !== JSON.stringify(entry.segments)) edits.push([uuid, segments]);
    }
    if (!edits.length) continue;
    if (uses.get(part.id)) {
      const id = newId();
      preset = structuredClone(preset);
      preset.name = `${preset.name} (${cue.name})`.slice(0, 60);
      next.presets[id] = preset;
      next.palette.push({kind: "preset", id});
      part.id = id;
      result.shared++;
    }
    for (const [uuid, segments] of edits) { preset.fixtures[uuid] = {...preset.fixtures[uuid], segments}; result.changed.add(uuid); }
  }
  if (change.fade) for (const key of ["fadeIn", "fadeOut"]) cue[key] = Math.round(clamp(change.fade.set ?? Math.max(.3, cue[key] ?? 0) * change.fade.factor, 0, 60) * 10) / 10;
  if (!only && change.level && cue.intensity !== old) for (const part of cue.items ?? []) if (part.kind === "preset") for (const uuid of Object.keys(next.presets[part.id]?.fixtures ?? {})) result.changed.add(uuid);
  return {program: next, cue, changed: result.changed.size, noColor: [...result.noColor].filter(uuid => !result.changed.has(uuid)), full: result.full, shared: result.shared, sequences: result.sequences,
    any: JSON.stringify(next.cues[cueId]) !== JSON.stringify(program.cues[cueId]) || result.changed.size > 0};
}
