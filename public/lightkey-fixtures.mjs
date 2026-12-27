/* Channel maps for the Lightkey area: which DMX channel carries dimmer, colour, pan/tilt…
   for a fixture as a whole and for each of its pixels (cells). Works for imported Lightkey
   fixtures and for fixtures patched in PGB Light. */

import {profileChannelHazard} from "./profile-controls.mjs";

const colorKeys = ["red", "green", "blue", "white", "warm-white", "cold-white", "amber", "uv", "lime", "cyan", "indigo"];

function channelsByPixel(mode) {
  const groups = new Map();
  for (const channel of mode?.channels ?? []) {
    if (!channel.pixel) continue;
    if (!groups.has(channel.pixel)) groups.set(channel.pixel, []);
    groups.get(channel.pixel).push(channel);
  }
  return groups;
}

/** Pixels of a fixture in profile order that have channels in this mode. */
export function fixturePixels(fixture, mode) {
  const groups = channelsByPixel(mode);
  if (!groups.size) return [];
  const order = (fixture?.definition?.pixels ?? []).map(pixel => pixel.id).filter(id => groups.has(id));
  for (const id of groups.keys()) if (!order.includes(id)) order.push(id);
  return order.map(id => ({id, channels: groups.get(id)}));
}

function cellMap(channels) {
  const map = {intensity: null, color: {}};
  for (const channel of channels) {
    if (channel.function === "dimmer" && !map.intensity) map.intensity = channel.id;
    if (colorKeys.includes(channel.function) && !map.color[channel.function]) map.color[channel.function] = channel.id;
  }
  return map;
}

/** Per-pixel maps (dimmer and colour channels) in pixel order. */
export function cellMaps(fixture, mode) {
  return fixturePixels(fixture, mode).map(pixel => cellMap(pixel.channels));
}

/** Map like the Lightkey importer builds, derived from a PGB Light profile mode. */
export function mapFromMode(mode) {
  const map = {intensity: null, color: {}, pan: null, tilt: null, shutter: null, zoom: null, speed: null, custom: {}, other: {}};
  const axis = (channel, fallback) => {
    const degrees=Number.isFinite(channel.physicalMax) && Number.isFinite(channel.physicalMin) &&
      /^(?:°|deg(?:rees?)?)$/i.test(channel.unit) ? Math.abs(channel.physicalMax-channel.physicalMin) : 0;
    return {channel:channel.id,fine:null,range:degrees || Number(channel.range) || fallback};
  };
  for (const channel of mode?.channels ?? []) {
    if (channel.pixel) continue;
    const role = channel.function;
    if (role === "dimmer" && !map.intensity) map.intensity = channel.id;
    else if (colorKeys.includes(role) && !map.color[role]) map.color[role] = channel.id;
    else if (role === "pan" && !map.pan) map.pan = axis(channel,540);
    else if (role === "tilt" && !map.tilt) map.tilt = axis(channel,270);
    else if (role === "zoom" && !map.zoom) map.zoom = channel.id;
    else if (role === "pan-tilt-speed" && !map.speed) map.speed = channel.id;
    else if (role === "shutter" && !map.shutter) {
      const open = (channel.ranges ?? []).find(range => range.function === "shutter-open");
      if (open) map.shutter = {channel: channel.id, modes: {"1": [open.min, open.max]}};
    }
  }
  // Everything else the profile documents (gobo, prism, macros, further whites …) can be set in Design.
  // Ranges the safety check locks are left out.
  const taken = new Set([map.intensity, map.color.red, map.color.green, map.color.blue, map.color.white, map.pan?.channel, map.tilt?.channel, map.zoom, map.shutter?.channel]);
  const fine = new Set((mode?.channels ?? []).map(channel => channel.fine).filter(number => number != null));
  for (const channel of mode?.channels ?? []) {
    if (channel.pixel || taken.has(channel.id) || fine.has(channel.number)) continue;
    if (channel.function === "dimmer") { (map.dimmers ??= []).push(channel.id); continue; }
    const scale = channel.fine ? 256 : 1;
    const settings = (channel.ranges?.length ? channel.ranges.map(range => [range.min, range.max]) : [[channel.min ?? 0, channel.max ?? 255]])
      .filter(([low, high]) => profileChannelHazard(channel, low * scale) === null && profileChannelHazard(channel, high * scale) === null);
    if (settings.length) map.custom[`custom--${channel.id}`] = {channel: channel.id, settings, ...(colorKeys.includes(channel.function) && !map.intensity ? {gain: true} : {})};
  }
  // Pixel fixtures without a fixture-wide colour: the first pixel stands for the fixture.
  const pixels = channelsByPixel(mode);
  if (!Object.keys(map.color).length && pixels.size) map.color = cellMap([...pixels.values()][0]).color;
  return map;
}

/** False if an imported map names channels that do something else, or nothing, in the mode now set in the patch. */
export function mapFits(map, mode) {
  const roles = new Map((mode?.channels ?? []).map(channel => [channel.id, channel.function]));
  const same = (id, role) => !id || roles.get(id) === role;
  // A dimmer the map does not know would stay at zero.
  if (!map?.intensity && !map?.dimmers?.length && mode?.channels.some(channel => channel.function === "dimmer" && !channel.pixel)) return false;
  return same(map?.intensity, "dimmer") && Object.entries(map?.color ?? {}).every(([role, id]) => {
    const now = id && roles.get(id);
    return !id || (role === "white" ? /white$/.test(now ?? "") : now === role);
  }) && same(map?.pan?.channel, "pan") && same(map?.tilt?.channel, "tilt") && same(map?.zoom, "zoom") && same(map?.shutter?.channel, "shutter");
}

/** True if colour or brightness can be set in this mode; false if it only calls up fixed colours and programs. */
export const mixes = mode => Boolean(mode?.channels.some(channel => channel.function === "dimmer" || colorKeys.includes(channel.function)));

/** True if the Lightkey area can drive anything on this fixture. */
export function controllable(map, cells = []) {
  return Boolean(map.intensity || Object.keys(map.color).length || map.pan || map.tilt || map.zoom || cells.length);
}
