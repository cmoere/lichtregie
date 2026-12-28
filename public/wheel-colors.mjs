// Colours of colour wheels and colour macros. A light with a wheel has no red, green and blue channel: its colour is the
// range the wheel stands on. Only what the fixture profile names is used; DMX values are never changed here.
import {channelTopic, rangeTile} from "./desk-tiles.mjs";

const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
/** Colour wheel of a fixture: {key, slots: [{index, name, hex}]}, or null. map: channels of the desk; mode: DMX mode of the profile. */
export function wheelOf(map, mode) {
  if (!map?.custom || !mode || Object.keys(map.color ?? {}).length) return null;
  for (const [key, target] of Object.entries(map.custom)) {
    const channel = mode.channels.find(item => item.id === target.channel);
    if (channelTopic(channel) !== "color") continue;
    const slots = target.settings.flatMap((range, index) => {
      const entry = channel.ranges?.find(item => item.min === range[0]), tile = entry && rangeTile("color", entry.name, index, entry.description);
      return tile?.open ? [{index, name: entry.name, hex: "#ffffff"}] : tile?.colors?.length === 1 ? [{index, name: entry.name, hex: tile.colors[0]}] : tile?.colors ? [{index, name: entry.name, hex: tile.colors[0], split: true}] : [];
    });
    if (slots.filter(slot => !slot.split).length > 1) return {key, slots};
  }
  return null;
}
/** Colour of the light for the preview: the slot the wheel stands on, or null. */
export function wheelColor(wheel, custom) {
  const slot = wheel && custom?.[wheel.key] && wheel.slots.find(({index}) => index === custom[wheel.key][0]);
  return slot ? rgb(slot.hex) : null;
}
/** Hue, saturation and brightness as a point, so that "a little red" is nearer to red than to white. */
const point = hex => { const [r, g, b] = rgb(hex), most = Math.max(r, g, b), least = Math.min(r, g, b); return [r - (r + g + b) / 3, g - (r + g + b) / 3, b - (r + g + b) / 3, (most - least) * .6]; };
/** Slot whose colour comes closest to a wanted one; null when nothing on the wheel is similar. */
export function nearestSlot(wheel, hex, most = .55) {
  const want = point(hex);
  let best = null;
  for (const slot of wheel?.slots ?? []) if (!slot.split) { const far = Math.hypot(...point(slot.hex).map((value, at) => value - want[at])); if (!best || far < best.far) best = {...slot, far}; }
  return best && best.far <= most ? best : null;
}

/**
 * Profiles that were taken over before 0.41 lost the names of their wheels ("Position 2", "Farbrad"). Takes names and colours
 * from the same profile of today; numbers, ranges and functions stay. Returns how many ranges got a name.
 */
export function nameWheels(profile, fresh) {
  let count = 0;
  for (const mode of profile.modes ?? []) {
    const now = fresh?.modes?.find(item => item.id === mode.id);
    for (const channel of mode.channels) {
      const source = now?.channels.find(item => item.id === channel.id && item.name === channel.name);
      for (const range of channel.ranges ?? []) {
        if (range.description || !lostName(range)) continue;
        const same = source?.ranges.find(item => item.min === range.min && item.max === range.max && item.function === range.function);
        if (same && (same.name !== range.name || same.description)) { range.name = same.name; range.description = same.description; count++; }
      }
    }
  }
  return count;
}
const lostName = range => /^Position \d+$/.test(range.name) || ["Farbrad", "Gobo", "Goborotation", "Farbradrotation", "Prismendrehung", "Prisma", "Effekt", "Rotation", "Benutzerdefiniert"].includes(range.name);
/** Is there anything nameWheels() could put right? */
export const namesLost = profile => /^ofl-/.test(profile?.id ?? "") && (profile.modes ?? []).some(mode => mode.channels.some(channel => (channel.ranges ?? []).some(range => !range.description && /^Position \d+$/.test(range.name))));
