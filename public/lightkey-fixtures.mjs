/* Channel maps for the Lightkey area: which DMX channel carries dimmer, colour, pan/tilt…
   for a fixture as a whole and for each of its pixels (cells). Works for imported Lightkey
   fixtures and for fixtures patched in PGB Light. */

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
  // Pixel fixtures without a fixture-wide colour: the first pixel stands for the fixture.
  const pixels = channelsByPixel(mode);
  if (!Object.keys(map.color).length && pixels.size) map.color = cellMap([...pixels.values()][0]).color;
  return map;
}

/** True if the Lightkey area can drive anything on this fixture. */
export function controllable(map, cells = []) {
  return Boolean(map.intensity || Object.keys(map.color).length || map.pan || map.tilt || map.zoom || cells.length);
}
