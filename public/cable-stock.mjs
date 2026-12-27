// Cables of the inventory in the cable plan: which one fits, which ones are missing. Pure data; the
// inventory keeps its own codes, numbers and QR codes, the plan only remembers id and label.
import {cableLength, shoppingList} from "./cable-plan.mjs";
import {plugFromText, plugLabel} from "./cable-plugs.mjs";

export const stockSignals = Object.freeze({dmx: "DMX", power: "Strom", network: "Netzwerk", audio: "Audio", video: "Video", usb: "USB", other: "Sonstiges"});
/** Name of a new cable in the inventory; written in German like all its data. */
export const stockNames = Object.freeze({dmx: "DMX-Kabel", power: "Stromkabel", network: "Netzwerkkabel", audio: "Audiokabel", video: "Videokabel", usb: "USB-Kabel", other: "Kabel"});
const codeSignals = {DMX: "dmx", DMX3: "dmx", DMX5: "dmx", PC: "power", PCT: "power", SCH: "power", IEC: "power", CEE: "power", SPC: "power", EXT: "power", CAT: "network", EC: "network", FIB: "network",
  XLR: "audio", MIC: "audio", AES: "audio", LS: "audio", JACK: "audio", RCA: "audio", MULTI: "audio", MIDI: "audio", HDMI: "video", DP: "video", SDI: "video", BNC: "video", USB: "usb", USBC: "usb", USBB: "usb"};
const codePlugs = {DMX3: ["xlr3", "xlr3"], DMX5: ["xlr5", "xlr5"]};
/** Usable: everything that is not broken, blocked, lent or archived. */
export const usableStock = Object.freeze(["active", "storage", "reserve"]);

/** A cable of the inventory as the plan sees it: {id, label, type, meters, plugs: [a, b], place, usable}. */
export function stockCables(snapshot) {
  const assets = new Map((snapshot?.assets ?? []).map(item => [item.id, item])), ports = new Map();
  for (const port of snapshot?.ports ?? []) if (assets.get(port.asset)?.kind === "cable") ports.set(port.asset, [...(ports.get(port.asset) ?? []), port]);
  const signals = Object.fromEntries(Object.entries(stockSignals).map(([type, name]) => [name, type]));
  return [...assets.values()].filter(item => item.kind === "cable" && item.status !== "archived").map(item => {
    const own = (ports.get(item.id) ?? []).sort((a, b) => String(a.name).localeCompare(String(b.name))).slice(0, 2).map(port => plugFromText(port.connector));
    const plugs = own.length === 2 ? own : codePlugs[item.code] ?? [null, null], place = assets.get(item.place);
    return {id: item.id, label: item.label, name: item.data?.name ?? "", type: signals[item.data?.signal] ?? codeSignals[item.code] ?? "", meters: Number.isFinite(item.data?.meters) && item.data.meters > 0 ? item.data.meters : null,
      plugs, place: place ? [place.label, place.data?.name].filter(Boolean).join(" · ") : "", status: item.status, usable: usableStock.includes(item.status)};
  }).sort((a, b) => a.label.localeCompare(b.label, "de", {numeric: true}));
}

/** Compares the connectors of a cable in the plan with one of the inventory: "fits", "open" (not recorded) or "wrong". */
function comparePlugs({from, to} = {}, [a, b]) {
  const wanted = [from, to], check = pair => wanted.map((plug, index) => !plug || plug === pair[index] ? "fits" : pair[index] ? "wrong" : "open");
  const worst = list => list.includes("wrong") ? 2 : list.includes("open") ? 1 : 0;
  return ["fits", "open", "wrong"][Math.min(worst(check([a, b])), worst(check([b, a])))];
}

/** All cables of the inventory for one cable of the plan, the best first: [{...stock, state: "ok" | "check" | "no", why}]. plan: the documented plan. */
export function stockFor(cable, plan, ends, room, stock) {
  const {way, needed, fixed = 0} = cableLength(cable, ends, room, plan), rest = Math.max(0, way - fixed), taken = new Map(plan.cables.filter(item => item.asset && item.id !== cable.id).map(item => [item.asset.id, item.name]));
  return stock.filter(item => item.type === cable.type || item.id === cable.asset?.id).map(item => {
    const plugs = comparePlugs(cable.plugs, item.plugs), why = [];
    if (taken.has(item.id)) why.push(`liegt schon als ${taken.get(item.id)}`);
    if (!item.usable) why.push("nicht einsatzbereit");
    if (item.meters !== null && item.meters < rest - 0.001) why.push("zu kurz");
    if (plugs === "wrong") why.push("andere Stecker");
    const bad = why.length > 0;
    if (item.meters === null) why.push("Länge nicht erfasst");
    else if (!bad && item.meters < needed - 0.001) why.push("ohne volle Reserve");
    if (plugs === "open") why.push("Stecker nicht erfasst");
    return {...item, state: bad ? "no" : why.length ? "check" : "ok", why};
  }).sort((a, b) => ["ok", "check", "no"].indexOf(a.state) - ["ok", "check", "no"].indexOf(b.state) || (a.meters ?? 1e6) - (b.meters ?? 1e6) || a.label.localeCompare(b.label, "de", {numeric: true}));
}

/** Notes the cable of the inventory in the plan; null takes it off again. */
export function setStock(plan, id, item) {
  return {...plan, cables: plan.cables.map(cable => {
    if (cable.id !== id) return item && cable.asset?.id === item.id ? withoutStock(cable) : cable;
    const rest = withoutStock(cable);
    return item ? {...rest, asset: {id: item.id, label: item.label}, ...(item.meters ? {length: item.meters} : {})} : rest;
  })};
}
function withoutStock(cable) {
  if (!cable.asset) return cable;
  const {asset: _asset, length: _length, ...rest} = cable;
  return rest;
}

/** Gives every cable without one the shortest that fits. Unclear connectors are only accepted where nothing can go wrong (not for mains). */
export function assignStock(plan, full, ends, room, stock) {
  let next = plan, seen = full;
  const open = full.cables.filter(cable => !cable.asset && cableLength(cable, ends, room, full).usual > 0).sort((a, b) => cableLength(b, ends, room, full).needed - cableLength(a, ends, room, full).needed);
  let added = 0;
  for (const cable of open) {
    const found = stockFor(cable, seen, ends, room, stock).find(item => item.state === "ok" || item.state === "check" && cable.type !== "power" && item.why.length === 1 && item.why[0] === "Stecker nicht erfasst");
    if (!found) continue;
    next = setStock(next, cable.id, found);
    seen = {...seen, cables: seen.cables.map(item => item.id === cable.id ? {...item, asset: {id: found.id, label: found.label}} : item)};
    added++;
  }
  return {plan: next, added, left: open.length - added};
}

const plugCodes = {xlr3: {dmx: "DMX3", audio: "XLR"}, xlr5: {dmx: "DMX5"}, powerconIn: {power: "PC"}, powerconOut: {power: "PC"}, true1: {power: "PCT"}, iec: {power: "IEC"}, iec14: {power: "IEC"}, ceeBlue: {power: "CEE"}, cee16: {power: "CEE"}, cee32: {power: "CEE"}, cee63: {power: "CEE"},
  socapex: {power: "SPC"}, fiber: {network: "FIB"}, ethercon: {network: "EC"}, speakon: {audio: "LS"}, jack63: {audio: "JACK"}, jack35: {audio: "JACK"}, cinch: {audio: "RCA"}, multicore: {audio: "MULTI"}, hdmi: {video: "HDMI"}, displayport: {video: "DP"}, sdi: {video: "SDI"}, usbC: {usb: "USBC"}, usbB: {usb: "USBB"},
  iec19: {power: "IEC"}, iec20: {power: "IEC"}, iec5: {power: "IEC"}, powercon32: {power: "PC"}, ceeBlue32: {power: "CEE"}, cee125: {power: "CEE"}, sc: {network: "FIB"}, opticalcon: {network: "FIB"}, speakon8: {audio: "LS"}, midi: {audio: "MIDI"}, dsub25: {audio: "MULTI"},
  hdmiMini: {video: "HDMI"}, hdmiMicro: {video: "HDMI"}, miniDp: {video: "DP"}, usbB3: {usb: "USBB"}};
/** The code our inventory uses for such a cable; "" when there is none. */
export function stockCode(type, {from, to} = {}) {
  if (type === "dmx" && (from || to) && from !== to) return "DMX";
  for (const plug of [to, from]) if (plugCodes[plug]?.[type]) return plugCodes[plug][type];
  return {dmx: "DMX", network: "CAT", usb: "USB", power: from === "schuko" || to === "schuko" ? "SCH" : "EXT"}[type] ?? "";
}

/** What is not in the inventory yet or not assigned: rows of the packing list with the cables they stand for. */
export function missingStock(full, ends, room) {
  const open = full.cables.filter(cable => !cable.asset);
  return shoppingList({...full, cables: open}, ends, room).map(row => ({...row, code: stockCode(row.type, row.plugs)}));
}

/** Both ends of a new cable for the inventory: connector and, for XLR, its gender (every XLR cable has one of each). */
export function stockEnds(type, plugs = {}) {
  const xlr = id => ["xlr3", "xlr5"].includes(id);
  return ["from", "to"].map((side, index) => plugs[side] ? {name: `ENDE ${"AB"[index]}`, signal: stockSignals[type], connector: plugLabel(plugs[side]), gender: xlr(plugs[side]) ? index ? "female" : "male" : "none", direction: "both"} : null).filter(Boolean);
}
