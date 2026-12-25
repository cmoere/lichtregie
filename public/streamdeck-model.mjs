/* Stream Deck layout stored with the project: pages of key assignments and dial assignments.
   Pure data and validation so it can be tested without a device. */

export const keyActions = Object.freeze({
  none: {label: "Leer", group: ""},
  scene: {label: "Szene auslösen (frühere Belegung)", group: "Szenen", icon: "play", target: "scene", former: true},
  go: {label: "GO · nächste Szene", group: "Szenen", icon: "play"},
  back: {label: "Zurück · vorige Szene", group: "Szenen", icon: "arrowLeft"},
  blackout: {label: "Licht aus / ein", group: "Ausgabe", icon: "lampOff"},
  "master-up": {short: "Master +", label: "Grand Master +10 %", group: "Ausgabe", icon: "up"},
  "master-down": {short: "Master −", label: "Grand Master −10 %", group: "Ausgabe", icon: "down"},
  dmx: {label: "DMX-Ausgabe ein / aus", group: "Ausgabe", icon: "plug"},
  "lightkey-cue": {label: "Szene schalten", group: "Szenen", icon: "bulb", target: "lightkeyCue"},
  "lightkey-preset": {label: "Baustein schalten", group: "Szenen", icon: "palette", target: "lightkeyPreset"},
  "lightkey-page": {label: "Seite zeigen", group: "Szenen", icon: "columns", target: "lightkeyPage"},
  "lightkey-tap": {short: "Tap", label: "Tap Tempo", group: "Szenen", icon: "activity"},
  "lightkey-off": {short: "Alle aus", label: "Alle Szenen aus", group: "Szenen", icon: "close"},
  emergency: {short: "Notfall", label: "Notfallmodus (2 s halten)", group: "Sicherheit", icon: "siren"},
  "page-next": {short: "Weiter", label: "Stream-Deck-Seite weiter", group: "Stream Deck", icon: "arrowRight"},
  "page-prev": {short: "Zurück", label: "Stream-Deck-Seite zurück", group: "Stream Deck", icon: "arrowLeft"}
});

export const dialActions = Object.freeze({
  none: {label: "Leer"},
  master: {label: "Grand Master", icon: "sun"},
  "lightkey-master": {label: "Helligkeit der Szenen", icon: "bulb"},
  "lightkey-bpm": {label: "Tempo (BPM)", icon: "activity"}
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
 * Suggested layout: transport on the first keys, page change next to the emergency key on every
 * page, the emergency key bottom right, cues in between; more cues follow on the next pages.
 */
export function defaultLayout({columns = 5, rows = 3, cues = []} = {}) {
  const count = columns * rows, waiting = [...cues], pages = [];
  const fixed = [{type: "go"}, {type: "back"}, {type: "blackout"}, {type: "master-down"}, {type: "master-up"}].slice(0, Math.max(0, count - 1));
  do {
    const keys = {[count - 1]: {type: "emergency"}};
    if (!pages.length) fixed.forEach((action, index) => { keys[index] = action; });
    const free = Array.from({length: count}, (_, index) => index).filter(index => !keys[index]);
    // A second page needs keys for turning the page.
    if (count > 6 && pages.length) keys[free.pop()] = {type: "page-prev"};
    if (count > 6 && waiting.length > free.length) keys[free.pop()] = {type: "page-next"};
    for (const slot of free) if (waiting.length) keys[slot] = {type: "lightkey-cue", target: waiting.shift()};
    pages.push({name: pages.length ? `Szenen ${pages.length + 1}` : "Show", keys});
  } while (count > 6 && waiting.length && pages.length < 4);
  return normalizeStreamDeck({pages, dials: [{type: "master"}, {type: "lightkey-master"}, {type: "lightkey-bpm"}, null]});
}
