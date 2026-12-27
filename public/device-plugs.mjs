// Which connectors a device has, as far as its data say so: from the technical data of its profile
// (Open Fixture Library, QLC+, own entries) and for some devices from the maker's or seller's data
// sheet below. Nothing is guessed: what is not documented stays open and can be chosen in the plan.
import {cablePlugs, plugFromText, plugLabel} from "./cable-plugs.mjs";

/** Labels of the entries in the technical data of a profile. */
export const plugEntries = Object.freeze({powerIn: "Stromeingang", powerOut: "Stromausgang", dmxIn: "DMX-Eingang", dmxOut: "DMX-Ausgang", lead: "Festes Stromkabel"});
const none = "nicht vorhanden", free = "frei wählbar";

const sheet = (names, values, source) => names.map(name => [name, Object.freeze({...values, source})]);
const xlr3 = {in: ["xlr3"], out: ["xlr3"]}, xlr35 = {in: ["xlr3", "xlr5"], out: ["xlr3", "xlr5"]};
const powercon = {in: ["powerconIn"], out: ["powerconOut"]}, iec = {in: ["iec"], out: ["iec14"]};
/** Data sheets looked up by hand on 27 December 2026; the address is where it is written. */
const sheets = new Map([
  ...sheet(["algam|par410quad", "algamlighting|par410quad", "algamligting|par410quad"], {dmx: xlr3, power: {in: ["iec"]}, watts: 30}, "https://musicgooddeal.com/gb/led-technics/106921-algam-lighting-par-410-quad.html"),
  ...sheet(["algam|mw19x15zx", "algamlighting|mw19x15zx"], {dmx: xlr35, power: {in: ["true1"]}, watts: 300}, "https://www.kirstein.de/en/Live-Studio/Light/Moving-Heads/Algam-Lighting-MW19X15ZX.html"),
  ...sheet(["algam|mw19x15z", "algamlighting|mw19x15z"], {dmx: xlr3, power: powercon}, "https://www.bekafun.com/en/a/63973904/algam-lighting-mw19x15z-algam-lighting-mw19x15z-led-movinghead-wash-19x-15w"),
  ...sheet(["stairville|ledbar2408rgb", "stairville|ledbar2408rgbdmx30", "stairville|ledbar2408rgbdmx"], {dmx: xlr3, power: iec, watts: 25}, "https://thomannmusic.com/stairville_led_bar_2408_rgb_dmx_30.htm"),
  ...sheet(["stairville|sonicpulseledbar10", "stairville|sonicpulseledbar05"], {dmx: xlr3, power: powercon}, "https://www.thomann.de/be/stairville_sonicpulse_led_bar_10.htm"),
  ...sheet(["fungeneration|ledpot12x1wrgbw"], {dmx: xlr3, lead: {length: 1.3}, watts: 15}, "https://norge.thomann.de/fun_generation_led_pot_12x1w_rgbw.htm"),
  ...sheet(["fungeneration|separquadledrgbw", "fungeneration|separquadledrgbwir"], {dmx: xlr3, power: iec}, "https://norge.thomann.de/fun_generation_separ_quad_led_rgbw_ir.htm"),
  ...sheet(["eurolite|ledpartyspot", "eurolite|ledpartyrgbwspot"], {dmx: xlr3, lead: {length: 0.9, plug: "euro"}, watts: 15}, "https://www.steinigke.de/data/mpn42110192-eurolite-led-party-spot.pdf"),
  ...sheet(["eurolite|ledml56cob3200k100w60grad", "eurolite|ledml56cob3200k100w60"], {dmx: xlr3, watts: 120}, "https://www.steinigke.de/en/data/mpn41604046-eurolite-led-ml-56-cob-3200k-100w-60-sil.pdf"),
  ...sheet(["showlite|sps121ledspot", "showlite|sps121", "showlite|sps121ledsmartpartyspot"], {lead: {length: 1.1}, watts: 12}, "https://www.kirstein.de/Licht-Sparsets/Showlite-SPS-121-LED-Smart-Party-Spot-12x-1W-RGBW-2er-Set.html"),
  ...sheet(["beamz|bs384"], {dmx: xlr3}, "https://www.notice-facile.com/en/manual/699275/beamz+bs384")
]);
const plain = text => String(text ?? "").toLowerCase().replace(/ü/g, "u").replace(/[^a-z0-9]/g, "");
const sheetOf = definition => definition ? sheets.get(`${plain(definition.manufacturer)}|${plain(definition.model)}`) ?? null : null;

/** "3-pin and 5-pin" → ["xlr3", "xlr5"]; undefined when a text is not understood, [] for "none". */
function readPlugs(value, direction) {
  const text = String(value ?? "").trim();
  if (text === none) return [];
  const found = [...new Set(text.split(/\s+(?:and|und|oder|or)\s+|\s*[/,]\s+/).map(part => plugFromText(part, direction)))];
  return found.length && found.every(Boolean) ? found : undefined;
}
function readLead(value) {
  const match = /^(\d+(?:[.,]\d+)?)\s*m(?:\s*·\s*(.+))?$/.exec(String(value ?? "").trim()), length = match ? Number(match[1].replace(",", ".")) : 0;
  if (!(length >= 0.05 && length <= 100)) return undefined;
  const plug = match[2] ? plugFromText(match[2]) : null;
  return {length, ...(plug ? {plug} : {})};
}

/**
 * What is known about the connectors of a device:
 * {power?: {in?, out?}, dmx?: {in?, out?}, lead?: {length, plug?}, source?} or null. Every side is a
 * list of connectors; an empty list means "has none", a missing one "not documented".
 */
export function documentedPlugs(definition) {
  if (!definition) return null;
  const rows = new Map((definition.physical ?? []).map(({label, value}) => [String(label).trim(), value]));
  const own = Object.values(plugEntries).some(label => rows.has(label)), known = own ? null : sheetOf(definition);
  const both = readPlugs(rows.get("DMX-Anschluss"));
  const side = (label, direction, fallback) => rows.has(label) ? readPlugs(rows.get(label), direction) : fallback;
  const power = {in: side(plugEntries.powerIn, "in", known?.power?.in), out: side(plugEntries.powerOut, "out", known?.power?.out)};
  // "3-pin" in the libraries is the connector of input and output; an own entry goes first.
  const dmx = {in: side(plugEntries.dmxIn, "in", known?.dmx?.in ?? (both?.length ? both : undefined)), out: side(plugEntries.dmxOut, "out", known?.dmx?.out ?? (both?.length ? both : undefined))};
  const lead = rows.has(plugEntries.lead) ? readLead(rows.get(plugEntries.lead)) : known?.lead;
  const clean = pair => Object.fromEntries(Object.entries(pair).filter(([, list]) => list));
  const result = {...(power.in || power.out ? {power: clean(power)} : {}), ...(dmx.in || dmx.out ? {dmx: clean(dmx)} : {}), ...(lead ? {lead} : {}), ...(known?.source ? {source: known.source} : {})};
  return result.power || result.dmx || result.lead ? result : null;
}
/** Checks connector data that come from outside (web plan). */
export function normalizePlugs(value) {
  const list = items => Array.isArray(items) ? items.filter(id => Object.hasOwn(cablePlugs, id)).slice(0, 4) : undefined;
  const pair = item => item && (list(item.in) || list(item.out)) ? Object.fromEntries(["in", "out"].flatMap(side => list(item[side]) ? [[side, list(item[side])]] : [])) : null;
  const power = pair(value?.power), dmx = pair(value?.dmx), length = value?.lead?.length;
  const lead = Number.isFinite(length) && length >= 0.05 && length <= 100 ? {length, ...(Object.hasOwn(cablePlugs, value.lead.plug ?? "") ? {plug: value.lead.plug} : {})} : null;
  return power || dmx || lead ? {...(power ? {power} : {}), ...(dmx ? {dmx} : {}), ...(lead ? {lead} : {})} : null;
}

/** Power figure of the data sheet above, for profiles without one; null when not documented. */
export const sheetWatts = definition => sheetOf(definition)?.watts ?? null;

/**
 * Technical data with other connectors, for an own copy of a profile. plugs: {powerIn, powerOut, dmxIn,
 * dmxOut} as list, [] (none) or null (free choice), lead: {length, plug} or null. All five entries are
 * written, so that nothing from the libraries comes back in between.
 */
export function withPlugs(physical, plugs) {
  const write = list => list === null || list === undefined ? free : list.length ? list.map(plugLabel).join(" / ") : none;
  const labels = new Set([...Object.values(plugEntries), "DMX-Anschluss"]);
  return [...physical.filter(({label}) => !labels.has(String(label).trim())), ...["powerIn", "powerOut", "dmxIn", "dmxOut"].map(id => ({label: plugEntries[id], value: write(plugs[id])})),
    {label: plugEntries.lead, value: plugs.lead ? `${String(plugs.lead.length).replace(".", ",")} m${plugs.lead.plug ? ` · ${plugLabel(plugs.lead.plug)}` : ""}` : none}];
}
