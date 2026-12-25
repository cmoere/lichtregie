// Pan and tilt for aiming points, computed from the mounting data and the patched device profile.
// Only calculates and builds position presets; nothing here writes scenes or DMX values.
import {profileChannelHazard} from "./profile-controls.mjs";
import {profileMode} from "./patch-model.mjs";
import {uiLocale} from "./i18n.mjs";
import {newLight} from "./show-model.mjs";
import {aimAngles, headDirection, isUpright} from "./moving-head-geometry.mjs";

// Ranges from the manufacturer's manual for devices whose imported profile has none. The stored
// profile stays untouched. Sources: user manuals linked in profile-model.mjs (technical data).
const manufacturerRanges = [
  {manufacturer: "Algam Lighting", model: "MW19x15Z", pan: 540, tilt: 270},
  {manufacturer: "Algam Lighting", model: "MW19x15ZX", pan: 540, tilt: 270}
];
export const drawnRange = Object.freeze({pan: 540, tilt: 270});
const axisNames = {pan: "Pan", tilt: "Tilt"};
const legacySlots = {pan: 4, tilt: 5};
export const rangeSources = Object.freeze({
  manual: "von dir eingetragen", profile: "aus dem Geräteprofil", manufacturer: "aus der Herstelleranleitung"
});

function documentedRange(fixture, mode, channel, key) {
  const own = fixture.mount?.[key + "Range"];
  if (own) return {range: own, source: "manual"};
  if (Number.isFinite(channel?.physicalMin) && Number.isFinite(channel?.physicalMax) && channel.physicalMin !== channel.physicalMax &&
    /^(?:°|deg(?:rees?)?)$/i.test(channel.unit || "")) {
    const span = channel.physicalMax - channel.physicalMin;
    return {range: Math.abs(span), source: "profile", ...(span < 0 ? {reversed: true} : {})};
  }
  const label = `Maximaler ${axisNames[key]}-Winkel`;
  const physical = fixture.definition?.physical ?? [];
  for (const wanted of [`${mode?.name} · ${label}`, label]) {
    const match = /^(\d+(?:[.,]\d+)?)\s*°$/.exec(physical.find(item => item.label === wanted)?.value ?? "");
    const range = match ? Number(match[1].replace(",", ".")) : 0;
    if (range > 0) return {range, source: "profile"};
  }
  const known = manufacturerRanges.find(item => item.manufacturer === fixture.definition?.manufacturer && item.model === fixture.definition?.model);
  return known ? {range: known[key], source: "manufacturer"} : {range: null, source: null};
}

function movementAxis(fixture, mode, key) {
  const limits = fixture.movementLimits?.[key] ?? null;
  const base = {key, limits, invert: fixture.mount?.[key === "pan" ? "invertPan" : "invertTilt"] === true};
  if (!mode) {
    const address = fixture.profileRef ? null : fixture.channels?.[legacySlots[key]];
    return address ? {...base, address, channelId: null, min: 0, max: 100, fine: null, outputInvert: false,
      ...documentedRange(fixture, null, null, key)} : null;
  }
  const channel = mode.channels.find(item => item.function === key && !item.pixel);
  if (!channel) return null;
  const parts = channel.ranges.length ? channel.ranges.filter(range => range.function === key) : [channel];
  const fine = channel.fine == null ? null : mode.channels.find(item => item.number === channel.fine) ?? null;
  // Several pan ranges on one channel (e.g. macros) have no single angle scale.
  if (parts.length !== 1 || (channel.fine != null && !fine)) return {...base, channelId: channel.id, unclear: true};
  const scale = fine ? 256 : 1;
  const {reversed, ...range} = documentedRange(fixture, mode, channel, key);
  return {...base, channel, channelId: channel.id, number: channel.number, fine, min: parts[0].min * scale,
    max: parts[0].max * scale + (fine ? 255 : 0), ...range, invert: base.invert !== (reversed === true),
    // The output reverses stored values of inverted channels (universe-output.mjs).
    outputInvert: channel.invert === true && !channel.ranges.length,
    outputMin: (channel.min ?? 0) * scale, outputMax: (channel.max ?? 255) * scale + (fine ? 255 : 0)};
}

/** Pan and tilt of the patched mode; an axis is null when the mode does not have it. */
export function movementAxes(fixture) {
  const mode = profileMode(fixture);
  return {pan: movementAxis(fixture, mode, "pan"), tilt: movementAxis(fixture, mode, "tilt")};
}

const angleOf = (axis, share, range) => (share - 0.5) * range * (axis.invert ? -1 : 1);
const shareOf = (axis, angle) => 0.5 + angle / axis.range * (axis.invert ? -1 : 1);

/** Head position in degrees read from a DMX frame. assumed: the drawing uses a common range. */
export function headReading(fixture, frame) {
  const {pan, tilt} = movementAxes(fixture);
  if (!frame || !pan || !tilt || pan.unclear || tilt.unclear) return null;
  const angle = axis => {
    let value;
    if (axis.address) value = (frame[axis.address - 1] ?? 0) * 100 / 255;
    else {
      const byte = number => frame[fixture.start + number - 2] ?? 0;
      value = axis.fine ? byte(axis.number) * 256 + byte(axis.fine.number) : byte(axis.number);
      if (axis.outputInvert) value = axis.outputMax - (value - axis.outputMin);
    }
    const share = Math.min(1, Math.max(0, (value - axis.min) / (axis.max - axis.min || 1)));
    return Math.round(angleOf(axis, share, axis.range ?? drawnRange[axis.key]) * 100) / 100;
  };
  if (fixture.profileRef && !Number.isInteger(fixture.start)) return null;
  return {pan: angle(pan), tilt: angle(tilt), ...(pan.range && tilt.range ? {} : {assumed: true})};
}

const failure = (reason, message, extra = {}) => ({ok: false, reason, message, ...extra});
const number = value => (Math.round(value * 10) / 10).toLocaleString(uiLocale);

/**
 * Pan/tilt values that point a fixture at a target. origin and target: [right, up, front] in metres.
 * Returns {ok, pan, tilt (degrees), values {channelId: raw}, shares} or a reason in plain words.
 */
export function aimFixture(fixture, origin, target) {
  const axes = movementAxes(fixture);
  const mode = profileMode(fixture);
  if (fixture.profileRef && !mode) return failure("profile", "Das Geräteprofil oder der DMX-Modus fehlt.");
  const missing = ["pan", "tilt"].filter(key => !axes[key]);
  if (missing.length) {
    const names = missing.map(key => axisNames[key]).join(" und ");
    return failure("axis", mode ? `Der DMX-Modus „${mode.name}“ hat kein ${names}.` : `Für dieses Gerät ist kein ${names} gepatcht.`);
  }
  const unclear = ["pan", "tilt"].find(key => axes[key].unclear);
  if (unclear) return failure("unclear", `Der ${axisNames[unclear]}-Kanal ist im Profil nicht eindeutig beschrieben.`);
  const unknown = ["pan", "tilt"].filter(key => !axes[key].range).map(key => axisNames[key]);
  if (unknown.length) {
    return failure("range", `Der ${unknown.join("- und ")}-Bereich fehlt im Geräteprofil. Trage ihn beim Gerät aus der Anleitung ein.`);
  }
  const {pan: panAxis, tilt: tiltAxis} = axes;
  const {distance, neededTilt, solutions} = aimAngles({origin, target, rotation: fixture.rotation || 0, upright: isUpright(fixture.mount),
    panRange: panAxis.range, tiltRange: tiltAxis.range});
  if (distance < 0.05) return failure("same", "Der Zielpunkt liegt direkt am Gerät.");
  if (neededTilt > tiltAxis.range / 2 + 1e-6) {
    return failure("tilt", `Nicht erreichbar: Tilt müsste ${number(neededTilt)}° betragen, möglich sind ${number(tiltAxis.range / 2)}°.`, {distance});
  }
  if (!solutions.length) return failure("pan", `Nicht erreichbar: Der Pan-Bereich von ${number(panAxis.range)}° deckt diese Richtung nicht ab.`, {distance});
  const allowed = (axis, share) => !axis.limits || (share * 100 >= axis.limits[0] - 1e-6 && share * 100 <= axis.limits[1] + 1e-6);
  const found = solutions.map(item => ({...item, panShare: shareOf(panAxis, item.pan), tiltShare: shareOf(tiltAxis, item.tilt)}))
    .find(item => allowed(panAxis, item.panShare) && allowed(tiltAxis, item.tiltShare));
  if (!found) return failure("limits", "Außerhalb der eingetragenen Bewegungsgrenzen dieses Geräts.", {distance});
  const values = {};
  for (const [axis, share] of [[panAxis, found.panShare], [tiltAxis, found.tiltShare]]) {
    if (axis.channelId === null) continue;
    const raw = Math.min(axis.max, Math.max(axis.min, Math.round(axis.min + share * (axis.max - axis.min))));
    if (profileChannelHazard(axis.channel, raw)) return failure("hazard", `Der berechnete ${axisNames[axis.key]}-Wert ist im Geräteprofil gesperrt.`, {distance});
    values[axis.channelId] = raw;
  }
  return {ok: true, distance, pan: found.pan, tilt: found.tilt, shares: {pan: found.panShare, tilt: found.tiltShare}, values,
    direction: headDirection({pan: found.pan, tilt: found.tilt, rotation: fixture.rotation || 0, upright: isUpright(fixture.mount)})};
}

/** Position look for one fixture: only pan and tilt, stored under the profile's channel IDs. */
export function positionLook(result) {
  const percent = share => Math.min(100, Math.max(0, share * 100));
  return {...newLight(), pan: percent(result.shares.pan), tilt: percent(result.shares.tilt),
    ...(Object.keys(result.values).length ? {values: {...result.values}} : {})};
}

/**
 * Adds or updates a position preset. entries: [[fixture id, reachable result]]. An existing position
 * preset of the same name keeps its ID and the positions of all other devices.
 */
export function savePositionPreset(presets, name, entries) {
  const lights = Object.fromEntries(entries.filter(([, result]) => result.ok).map(([id, result]) => [id, positionLook(result)]));
  if (!Object.keys(lights).length) throw Error("Wähle mindestens ein Gerät, das den Zielpunkt erreicht.");
  const clean = name.trim().slice(0, 40);
  if (!clean) throw Error("Gib einen Namen für die Position ein.");
  const existing = presets.find(preset => preset.kind === "position" && preset.name === clean);
  if (existing) {
    Object.assign(existing, {lights: {...existing.lights, ...lights}, revision: (existing.revision ?? 1) + 1});
    return existing;
  }
  if (presets.length >= 64) throw Error("Es sind bereits 64 Positionen gespeichert.");
  const preset = {name: clean, kind: "position", lights};
  presets.push(preset);
  return preset;
}
