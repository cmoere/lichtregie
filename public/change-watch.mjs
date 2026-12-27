// Changes outside the project for the history: settings of this computer, fixture library, and what is
// sent to the inventory, the project list, the lock and the cloud. No passwords and no person data.
import {differences} from "./change-log.mjs";

const settings = {
  "pgb-light-user-name": "Name für Verlauf und Ausdrucke", "lichtregie-appearance": "Darstellung (hell oder dunkel)", "pgb-light-accent": "Akzentfarbe", "pgb-light-language": "Sprache", "pgb-light-nav-mode": "Umfang der Navigation", "pgb-light-start-season": "Animation der Startseite", "pgb-light-menu-bar": "Menüleiste",
  "pgb-streamdeck-v1": "Stream Deck an diesem Computer", "pgb-dmx-input-v1": "Steuerung über DMX-Pult", "pgb-joystick-v1": "Joystick", "pgb-music-midi-v1": "MIDI-Steuerung der Musik", "pgb-music-preferences-v1": "Einstellungen der Musik", "pgb-light-ambient": "Folienfarben",
  "lichtregie-label-templates-v1": "Etikettenvorlagen", "lichtregie-label-logo-v1": "Logo für Etiketten", "pgb-light-brand-assets-v1": "Herstellerlogos"
};
const prefixes = {"pgb-light-keyboard-v1:": "Tastenkürzel"};
const libraryKey = "lichtregie-fixture-library-v1";
const words = {dark: "Dunkel", light: "Hell", system: "Wie das System", contrast: "Hoher Kontrast", night: "Nacht", simple: "Einfach", all: "Alle", de: "Deutsch", en: "Englisch", on: "an", off: "aus"};
const parse = text => { try { return JSON.parse(text); } catch { return text; } };
const isObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const titleOf = ({manufacturer, model} = {}) => [manufacturer, model].filter(Boolean).join(" ") || "ohne Namen";

/** Fixture profiles that were added, revised or deleted. */
export function libraryChanges(before, after) {
  const rows = text => new Map((parse(text)?.entries ?? []).map(({profile}) => [`${profile?.id}:${profile?.revision}`, profile])), old = rows(before), now = rows(after), entry = message => ({area: "Gerätebibliothek", message, changes: []});
  const list = (verb, some) => some.length > 12 ? [entry(`${some.length} Geräteprofile ${verb}`)] : some.map(profile => entry(`Geräteprofil ${verb}: ${titleOf(profile)}${profile.revision > 1 ? ` (Revision ${profile.revision})` : ""}`));
  return [...list("gespeichert", [...now].filter(([key]) => !old.has(key)).map(([, profile]) => profile)), ...list("gelöscht", [...old].filter(([key]) => !now.has(key)).map(([, profile]) => profile))];
}

/** Looks at the stored settings every few seconds. record({area, message, changes}). */
export function watchSettings({record, storage = globalThis.localStorage, every = 8000}) {
  const watched = () => { const map = new Map(); for (let index = 0; index < storage.length; index++) { const key = storage.key(index); if (key === libraryKey || Object.hasOwn(settings, key) || Object.keys(prefixes).some(prefix => key.startsWith(prefix))) map.set(key, storage.getItem(key)); } return map; };
  let base = watched();
  function check() {
    const now = watched();
    for (const key of new Set([...base.keys(), ...now.keys()])) {
      const before = base.get(key) ?? null, after = now.get(key) ?? null;
      // The app writes its own defaults at the first start.
      if (before === after || before === null && after === "simple") continue;
      if (key === libraryKey) { for (const entry of libraryChanges(before, after)) record(entry); continue; }
      const name = settings[key] ?? Object.entries(prefixes).find(([prefix]) => key.startsWith(prefix))[1], a = parse(before), b = parse(after), long = value => typeof value === "string" && value.length > 120;
      const changes = isObject(a ?? {}) && isObject(b ?? {}) && (isObject(a) || isObject(b)) ? differences(a ?? {}, b ?? {}) : long(a) || long(b) || Array.isArray(a) || Array.isArray(b) ? [] : [{label: "Wert", from: words[a] ?? String(a ?? "–"), to: words[b] ?? String(b ?? "–")}];
      record({area: "Einstellungen", message: `Einstellung geändert: ${name}`, changes: changes.filter(({from, to}) => String(from).length < 200 && String(to).length < 200)});
    }
    base = now;
  }
  const timer = setInterval(check, every);
  timer.unref?.();
  return {check, stop: () => clearInterval(timer)};
}

const inventoryNames = {create: "angelegt", edit: "bearbeitet", port: "Anschluss erfasst", connect: "verbunden", disconnect: "getrennt", assign: "Gerät im Patch zugeordnet", category: "Kürzel registriert", plan: "Planungsinstallation angelegt", "protocol-save": "Protokoll gespeichert"};
const cloudNames = {publish: "Projekt in die Cloud hochgeladen", approve: "Projekt für die Veranstaltung freigegeben", "set-role": "Rolle eines Mitglieds geändert", "set-login-name": "Benutzername für die Anmeldung geändert", "dismiss-request": "Zugangsanfrage bearbeitet", "inventory-upload": "Inventar in die Cloud hochgeladen", "inventory-download": "Inventar aus der Cloud übernommen", login: "In der Cloud angemeldet", logout: "In der Cloud abgemeldet"};
const lockNames = {configure: "App-Sperre eingerichtet oder geändert", remove: "App-Sperre entfernt", recover: "App-Sperre zurückgesetzt"};
const projectNames = new Map();

/**
 * What a successful request to the own server means: {area, message, changes} or null.
 * labelOf(id) names an object of the inventory. Loans, purchases and accounts stay in the inventory's own history.
 */
export function describeRequest(path, data, result, {labelOf = () => ""} = {}) {
  const {action, body} = data ?? {}, entry = (area, message, changes = []) => ({area, message, changes});
  if (path === "/project-library") {
    const old = projectNames.get(body?.id), list = Array.isArray(result) ? result : result?.id ? [result] : [];
    for (const item of list) projectNames.set(item.id, item.name);
    if (action === "create") return entry("Projekte", `Projekt angelegt: ${result.name}`);
    if (action === "rename") return entry("Projekte", `Projekt umbenannt: ${body.name}`, [{label: "Name", from: old ?? "–", to: String(body.name)}]);
    if (action === "remove") return entry("Projekte", `Projekt gelöscht: ${old ?? "ohne Namen"}`);
    return null;
  }
  if (path === "/inventory" && Object.hasOwn(inventoryNames, action)) {
    const made = Array.isArray(result) ? result : [];
    const what = made.length ? made.length > 3 ? `${made[0].label} bis ${made.at(-1).label}` : made.map(({label}) => label).join(", ") : labelOf(body?.id ?? body?.asset ?? body?.cable) || (action === "category" ? body?.code : "");
    return entry("Inventar", what ? `Inventar, ${inventoryNames[action]}: ${what}` : `Inventar: ${inventoryNames[action]}`);
  }
  if (path === "/firebase/workspace" && Object.hasOwn(cloudNames, action)) return entry("Online", cloudNames[action]);
  if (path === "/app-lock" && Object.hasOwn(lockNames, action)) return entry("Einstellungen", lockNames[action]);
  return null;
}
