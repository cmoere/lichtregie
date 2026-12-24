// Size, segments and beam angle of a patched fixture for the plan views. Values come from the
// user, then from the device profile; everything else is marked as assumed. Never writes DMX.
import {profileMode} from "./patch-model.mjs";
import {fixturePixels} from "./lightkey-fixtures.mjs";

export const barTypes = Object.freeze(["led-bar", "pixel-bar", "led-strip", "led-tube"]);
export const isBar = type => barTypes.includes(type);
export const assumedLength = 1;
export const opticSources = Object.freeze({manual: "von dir eingetragen", profile: "aus dem Geräteprofil", assumed: "angenommen"});

const decimal = value => Number(String(value).replace(",", "."));
function physicalValue(fixture, mode, label) {
  const list = fixture.definition?.physical ?? [];
  for (const wanted of [`${mode?.name} · ${label}`, label]) {
    const value = list.find(item => item.label === wanted)?.value;
    if (value) return value;
  }
  return "";
}
const degreeUnit = /^(?:°|deg(?:rees?)?)$/i;
const plausible = value => Number.isFinite(value) && value > 0 && value <= 170;

/** Beam angles documented for the profile as [narrowest, widest] or null. */
export function profileBeam(fixture, mode = profileMode(fixture)) {
  const zoom = mode?.channels.find(channel => channel.function === "zoom" && !channel.pixel);
  if (zoom && degreeUnit.test(zoom.unit || "") && plausible(zoom.physicalMin) && plausible(zoom.physicalMax)) {
    return [Math.min(zoom.physicalMin, zoom.physicalMax), Math.max(zoom.physicalMin, zoom.physicalMax)];
  }
  const both = [...physicalValue(fixture, mode, "Abstrahlwinkel").matchAll(/\d+(?:[.,]\d+)?/g)].map(match => decimal(match[0])).filter(plausible);
  if (both.length) return [Math.min(...both), Math.max(...both)];
  const ends = ["Minimaler Abstrahlwinkel", "Maximaler Abstrahlwinkel"].map(label => decimal(physicalValue(fixture, mode, label).replace(/\s*°$/, "") || NaN)).filter(plausible);
  return ends.length ? [Math.min(...ends), Math.max(...ends)] : null;
}

/** Drawing data: {angle, angleSource, zoom, length, lengthSource, segments}. */
export function fixtureOptics(fixture, type) {
  const mode = profileMode(fixture);
  const beam = profileBeam(fixture, mode);
  const own = fixture.mount?.beam;
  const optics = own ? {angle: own, angleSource: "manual"} : beam ? {angle: beam[1], angleSource: "profile"} : {angleSource: "assumed"};
  if (!own && beam && beam[1] > beam[0]) optics.zoom = beam;
  if (!isBar(type)) return optics;
  const size = physicalValue(fixture, mode, "Maße (B × H × T)").match(/\d+(?:[.,]\d+)?/g)?.map(decimal) ?? [decimal(physicalValue(fixture, mode, "Breite").replace(/\s*mm$/, "") || NaN)];
  const profileLength = Math.max(...size) / 1000;
  const length = fixture.mount?.length ?? (profileLength >= 0.1 && profileLength <= 10 ? Math.round(profileLength * 100) / 100 : null);
  return {...optics, length: length ?? assumedLength, lengthSource: fixture.mount?.length ? "manual" : length ? "profile" : "assumed",
    segments: fixturePixels(fixture, mode).length};
}

/** Colours of single segments and the current beam angle read from a DMX frame. */
export function frameDetails(fixture, frame) {
  const mode = profileMode(fixture);
  if (!frame || !mode || !Number.isInteger(fixture.start)) return {};
  const value = channel => frame[fixture.start + channel.number - 2] ?? 0;
  const details = {};
  const zoom = mode.channels.find(channel => channel.function === "zoom" && !channel.pixel && !channel.ranges.length);
  // Only a zoom channel with degrees tells which end is narrow.
  if (zoom && !fixture.mount?.beam && degreeUnit.test(zoom.unit || "") && plausible(zoom.physicalMin) && plausible(zoom.physicalMax)) {
    details.angle = Math.round((zoom.physicalMin + (zoom.physicalMax - zoom.physicalMin) * value(zoom) / 255) * 10) / 10;
  }
  const pixels = fixturePixels(fixture, mode);
  if (pixels.length) {
    const common = mode.channels.filter(channel => channel.function === "dimmer" && !channel.pixel);
    const gain = common.length ? Math.max(...common.map(value)) / 255 : 1;
    details.cells = pixels.map(({channels}) => {
      const read = name => Math.max(0, ...channels.filter(channel => channel.function === name).map(value));
      const dimmer = channels.some(channel => channel.function === "dimmer") ? read("dimmer") / 255 : 1;
      const white = Math.max(read("white"), read("warm-white"), read("cold-white"));
      const colored = channels.some(channel => ["red", "green", "blue", "white", "warm-white", "cold-white"].includes(channel.function));
      return ["red", "green", "blue"].map(name => Math.round((colored ? Math.min(255, read(name) + white) : 255) * dimmer * gain));
    });
  }
  return details;
}

/** Corner points around a set of points (convex hull), counter-clockwise. */
export function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const line = [];
    for (const point of list) {
      while (line.length > 1) {
        const [a, b] = line.slice(-2);
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) break;
        line.pop();
      }
      line.push(point);
    }
    return line.slice(0, -1);
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}

/**
 * Outline of the lit area on the floor for a beam of fixtureBeam(): [[right, front], …] in metres
 * from the room centre. along: unit vector of a bar on the floor plan. null when no light hits the floor.
 */
export function litArea({origin, dir, angle}, {length = 0, along = [1, 0]} = {}) {
  if (origin[1] <= 0.01) return null;
  const helper = Math.abs(dir[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = vector => { const size = Math.hypot(...vector); return vector.map(value => value / size); };
  const u = unit(cross(dir, helper));
  const v = cross(dir, u);
  const half = angle * Math.PI / 360;
  const points = [];
  let open = false;
  for (let step = 0; step < 36; step++) {
    const turn = step / 36 * Math.PI * 2;
    const ray = dir.map((value, axis) => value * Math.cos(half) + (u[axis] * Math.cos(turn) + v[axis] * Math.sin(turn)) * Math.sin(half));
    // Rays above the horizon never land; the area is cut off far outside the room.
    if (ray[1] > -0.02) open = true;
    const reach = Math.min(80, ray[1] < -0.0001 ? origin[1] / -ray[1] : 80);
    if (ray[1] > 0 && dir[1] >= 0) continue;
    for (const offset of length ? [-length / 2, length / 2] : [0]) points.push([origin[0] + ray[0] * reach + along[0] * offset, origin[2] + ray[2] * reach + along[1] * offset]);
  }
  return points.length > 2 ? {points: hull(points), open} : null;
}
