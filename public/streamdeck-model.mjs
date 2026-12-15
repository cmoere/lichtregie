/* Stream Deck layout stored with the project: pages of key assignments and dial assignments.
   Pure data and validation so it can be tested without a device. */

export const keyActions = Object.freeze({
  none: {label: "Leer", group: ""},
  scene: {label: "Szene auslösen", group: "Szenen", icon: "play", target: "scene"},
  go: {label: "GO · nächste Szene", group: "Szenen", icon: "play"},
  back: {label: "Zurück · vorige Szene", group: "Szenen", icon: "arrowLeft"},
  blackout: {label: "Licht aus / ein", group: "Ausgabe", icon: "lampOff"},
  "master-up": {short: "Master +", label: "Grand Master +10 %", group: "Ausgabe", icon: "up"},
  "master-down": {short: "Master −", label: "Grand Master −10 %", group: "Ausgabe", icon: "down"},
  dmx: {label: "DMX starten / stoppen", group: "Ausgabe", icon: "plug"},
  "lightkey-cue": {label: "Lightkey-Cue", group: "Lightkey", icon: "bulb", target: "lightkeyCue"},
  "lightkey-preset": {label: "Lightkey-Preset", group: "Lightkey", icon: "palette", target: "lightkeyPreset"},
  "lightkey-page": {label: "Lightkey-Seite zeigen", group: "Lightkey", icon: "columns", target: "lightkeyPage"},
  "lightkey-tap": {short: "Tap", label: "Lightkey Tap Tempo", group: "Lightkey", icon: "activity"},
  "lightkey-off": {short: "Alle aus", label: "Lightkey: alle Cues aus", group: "Lightkey", icon: "close"},
  emergency: {short: "Notfall", label: "Notfallmodus (2 s halten)", group: "Sicherheit", icon: "siren"},
  "page-next": {short: "Weiter", label: "Stream-Deck-Seite weiter", group: "Stream Deck", icon: "arrowRight"},
  "page-prev": {short: "Zurück", label: "Stream-Deck-Seite zurück", group: "Stream Deck", icon: "arrowLeft"}
});

export const dialActions = Object.freeze({
  none: {label: "Leer"},
  master: {label: "Grand Master", icon: "sun"},
  "lightkey-master": {label: "Lightkey-Master", icon: "bulb"},
  "lightkey-bpm": {label: "Lightkey-Tempo (BPM)", icon: "activity"}
});

/** Holding time for the emergency key in milliseconds. */
export const emergencyHold = 2000;
export const pageLimit = 20;
export const keyLimit = 64;

const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const color = value => typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null;

export function normalizeKeyAction(value) {
  const type = Object.hasOwn(keyActions, value?.type) ? value.type : "none";
  if (type === "none") return null;
  const action = {type};
  if (keyActions[type].target) {
    const target = text(value.target, 80);
    if (!target) return null;
    action.target = target;
  }
  const label = text(value.label, 24);
  if (label) action.label = label;
  const tint = color(value.color);
  if (tint) action.color = tint;
  return action;
}

export function normalizeStreamDeck(value) {
  const pages = (Array.isArray(value?.pages) ? value.pages : []).slice(0, pageLimit).map((page, index) => {
    const keys = {};
    for (const [key, action] of Object.entries(page?.keys ?? {})) {
      const slot = Number(key);
      if (!Number.isInteger(slot) || slot < 0 || slot >= keyLimit) continue;
      const clean = normalizeKeyAction(action);
      if (clean) keys[slot] = clean;
    }
    return {name: text(page?.name, 30) || `Seite ${index + 1}`, keys};
  });
  if (!pages.length) pages.push({name: "Seite 1", keys: {}});
  const dials = Array.from({length: 4}, (_, index) => {
    const type = value?.dials?.[index]?.type;
    return Object.hasOwn(dialActions, type) && type !== "none" ? {type} : null;
  });
  return {version: 1, pages, dials};
}

/**
 * Suggested layout for a deck with `columns` × `rows` keys: transport and master on the first
 * page, the emergency key bottom right, scenes in between; Lightkey cues on page 2.
 */
export function defaultLayout({columns = 5, rows = 3, scenes = [], lightkeyCues = []} = {}) {
  const count = columns * rows;
  const keys = {};
  const fixed = [{type: "go"}, {type: "back"}, {type: "blackout"}, {type: "master-down"}, {type: "master-up"}];
  fixed.slice(0, Math.max(0, count - 2)).forEach((action, index) => { keys[index] = action; });
  const emergency = count - 1;
  const next = count - 2;
  keys[emergency] = {type: "emergency"};
  if (lightkeyCues.length && count > 6) keys[next] = {type: "page-next"};
  let slot = fixed.length;
  for (const scene of scenes) {
    while (keys[slot] && slot < count) slot++;
    if (slot >= count) break;
    keys[slot] = {type: "scene", target: scene};
  }
  const pages = [{name: "Show", keys}];
  if (lightkeyCues.length && count > 6) {
    const second = {};
    let position = 0;
    for (const cue of lightkeyCues) {
      if (position >= count - 2) break;
      second[position++] = {type: "lightkey-cue", target: cue};
    }
    second[count - 2] = {type: "page-prev"};
    second[count - 1] = {type: "emergency"};
    pages.push({name: "Lightkey", keys: second});
  }
  return normalizeStreamDeck({pages, dials: [{type: "master"}, {type: "lightkey-master"}, {type: "lightkey-bpm"}, null]});
}
