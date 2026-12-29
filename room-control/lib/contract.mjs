// The form in which scenes, areas, iPads and settings leave the server. The pages /licht and /admin-licht on the parish website
// were built before this server; their field names are part of version 1 of the API and are answered here next to the own ones.
import {sceneDefaults} from "./room.mjs";

const pageIcons = ["sun", "sparkles", "people", "music", "moon", "book", "spot", "bulb", "color"];
const nearest = {light: "bulb", ceiling: "bulb", ambient: "sparkles", clean: "sparkles", church: "people", party: "people", child: "people", stage: "spot", mic: "spot", film: "spot", screen: "spot", present: "spot", candle: "moon", pray: "moon", snow: "moon", off: "moon", cross: "book", coffee: "sun", meal: "sun", work: "bulb", door: "bulb"};
export const pageIcon = symbol => pageIcons.includes(symbol) ? symbol : nearest[symbol] ?? "bulb";
const own = {bulb: "light", sparkles: "ambient", color: "ambient"};
/** The old symbol stays if a page only sends back what it was shown. */
const symbolFrom = (icon, before) => before && pageIcon(before) === icon ? before : own[icon] ?? icon;

export function sceneOut(scene, zones, fixturesOf) {
  const looks = new Set(Object.keys(scene.looks ?? {}));
  return {...scene, icon: pageIcon(scene.symbol), visible: !scene.hidden, zones: zones.filter(zone => scene.levels?.[zone.id]?.level > 0 || [...fixturesOf(zone)].some(id => looks.has(id))).map(zone => zone.id)};
}
export function sceneIn({icon, visible, zones, id, ...body}, before = sceneDefaults) {
  const next = {...body};
  if (icon !== undefined && next.symbol === undefined) next.symbol = symbolFrom(icon, before.symbol);
  if (visible !== undefined && next.hidden === undefined) next.hidden = !visible;
  if (zones && !next.levels) {
    const shown = new Set(zones);
    // Areas that stay in the scene keep their own level and colour; new ones start fully on.
    next.levels = {...Object.fromEntries(zones.map(key => [key, before.levels?.[key]?.level > 0 ? before.levels[key] : {level: 100, color: null, white: null}])), ...(Object.keys(before.looks ?? {}).length ? Object.fromEntries(Object.keys(before.levels ?? {}).filter(key => !shown.has(key)).map(key => [key, {level: 0, color: null, white: null}])) : {})};
  }
  return next;
}
export const zoneOut = (zone, light, rooms, universe) => ({...zone, icon: pageIcon(zone.symbol), room: rooms.find(item => item.id === zone.roomId)?.name ?? "", universe, on: light.level > 0, brightness: light.level, color: light.color ?? "#ffffff", light});
export function zoneIn({icon, room, id, universe, on, brightness, level, color, white, fade, ...body}, before) { return {...body, ...(icon !== undefined && body.symbol === undefined ? {symbol: symbolFrom(icon, before?.symbol)} : {})}; }
export const zoneSetup = ["name", "roomId", "room", "symbol", "icon", "visible", "fixtures", "groups", "colorable", "duringFoh", "maxLevel"];

export function panelOut({token, ...panel}) { return {...panel, paired: Boolean(token), enabled: !panel.locked, brightness: panel.functions?.brightness ?? false, zoneControl: panel.functions?.zones ?? false, theme: panel.appearance}; }
export function panelIn({id, enabled, brightness, zoneControl, theme, functions, ...body}, before) {
  const wanted = {...functions, ...(brightness === undefined ? {} : {brightness}), ...(zoneControl === undefined ? {} : {zones: zoneControl, color: zoneControl && (before?.functions.color ?? true)})};
  return {...body, ...(enabled === undefined || body.locked !== undefined ? {} : {locked: !enabled}), ...(theme === undefined || body.appearance !== undefined ? {} : {appearance: theme}), ...(Object.keys(wanted).length ? {functions: {...before?.functions, ...wanted}} : {})};
}

const startNames = {restore: "last", scene: "default", off: "off"};
/** Flat settings of the page next to the grouped ones of the server. */
export function settingsOut(settings, universe) {
  return {...settings, settings: {room: settings.general.name, defaultScene: settings.start.scene ?? "", startup: startNames[settings.start.mode], fade: settings.fades.scene, autoOff: settings.autoOff.minutes || 120, autoOffEnabled: settings.autoOff.minutes > 0,
    protocol: universe?.protocol === "artnet" ? "Art-Net" : "sACN", universe: universe?.address ?? 1, host: universe?.host ?? "", priority: universe?.priority ?? 100, fohPriority: settings.control.fohPriority, theme: "auto"}};
}
export const isFlat = body => ["room", "defaultScene", "startup", "fade", "autoOffEnabled", "protocol", "universe", "priority", "fohPriority", "host"].some(name => name in body) || typeof body.autoOff === "number";
export function settingsIn(body) {
  const mode = Object.entries(startNames).find(([, name]) => name === body.startup)?.[0], next = {};
  if (body.room !== undefined) next.general = {name: body.room};
  if (body.startup !== undefined || body.defaultScene !== undefined) next.start = {...(mode ? {mode: mode === "scene" && !body.defaultScene ? "restore" : mode} : {}), ...(body.defaultScene === undefined ? {} : {scene: body.defaultScene || null})};
  if (body.fade !== undefined) next.fades = {scene: body.fade};
  if (body.autoOffEnabled !== undefined || body.autoOff !== undefined) next.autoOff = {minutes: body.autoOffEnabled === false ? 0 : body.autoOff ?? 120};
  if (body.fohPriority !== undefined) next.control = {fohPriority: body.fohPriority};
  const output = {...(body.protocol === undefined ? {} : {protocol: body.protocol === "Art-Net" ? "artnet" : "sacn"}), ...(body.universe === undefined ? {} : {address: body.universe}), ...(body.host === undefined ? {} : {host: body.host}), ...(body.priority === undefined ? {} : {priority: body.priority})};
  return {settings: next, output};
}
/** History of the taps on an iPad as the page expects it. */
export const eventOut = entry => ({id: entry.details?.eventId ?? String(entry.id), eventId: entry.details?.eventId ?? String(entry.id), text: entry.message, textEn: entry.details?.textEn ?? "", detail: entry.actor, source: entry.area === "panel" ? "ipad" : "server", kind: entry.area === "panel" ? "ui_click" : "system", action: entry.details?.action ?? "", targetId: entry.details?.targetId, panelId: entry.details?.panelId, time: new Date(entry.time).toISOString(), level: entry.level, icon: "activity"});
