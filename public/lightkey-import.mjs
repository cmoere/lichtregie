import {readNativeEffects} from "./lightkey-native.mjs";
import {bytesToBase64, parseBinaryPlist, parseGeometry, readLightkeyArchive, unpackLightkeyColor} from "./lightkey-archive.mjs";
import {typeFromName} from "./profile-model.mjs";

/* Converts a Lightkey project into Lichtregie data:
   – Lightkey fixture profiles become Lichtregie profiles (one DMX mode per personality),
   – Lightkey fixtures become patched Lichtregie fixtures (same universe and address),
   – presets, groups, sequences, cues, Live pages, frames, bindings and effects become the
     `lightkey` part of the project, which the Lightkey engine plays back.
   Parts this importer does not understand are kept as JSON in `lightkey.raw` and listed in the report. */

export const lightkeyFormat = 1;
const knownTop = new Set(["universes", "fixtureProfiles", "rootPresetGroup", "stages", "livePanels", "selectedLivePanel",
  "DMXBindingsCategory", "MIDIBindingsCategory", "keyBindingsCategory", "movementPaths", "fadeCurves", "adHocPreset",
  "defaultsPreset", "colorFavorites", "appVersion", "requiredAppVersion", "stageSnapshotData", "effectTemplates",
  "featureIdentifiersDisplayOrder", "hiddenFeatureIdentifiers", "panAnglesIncludeInversion", "expandedNodeUUIDs"]);
const buttonColors = {Red: "#d9534f", Orange: "#f0883e", Yellow: "#e3c341", Green: "#4fa86b", Blue: "#4a86d9", Purple: "#9b6bd6",
  Gray: "#8a949b", Grey: "#8a949b", Brown: "#9a6b4b", Cyan: "#3bb7c7", Magenta: "#c94fae", Pink: "#e07aa6"};

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Uint8Array);
const list = value => Array.isArray(value) ? value : [];
const text = (value, fallback = "") => typeof value === "string" ? value.trim() : fallback;
const number = (value, fallback = 0) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const id = value => typeof value === "string" && /^[0-9A-F-]{36}$/i.test(value) ? value.toUpperCase() : null;
const slug = value => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "geraet";

/** JSON-safe copy of decoded Lightkey data, with byte arrays as base64 and cycles cut. */
export function toJson(value, depth = 8, seen = new WeakSet()) {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return {$bytes: bytesToBase64(value)};
  if (typeof value !== "object") return null;
  if (seen.has(value)) return {$ref: value.UUID ?? value.name ?? value.$class ?? "zyklisch"};
  if (depth <= 0) return {$truncated: value.$class ?? "Objekt"};
  seen.add(value);
  const result = Array.isArray(value) ? value.map(item => toJson(item, depth - 1, seen))
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJson(item, depth - 1, seen)]));
  seen.delete(value);
  return result;
}

function settingRange(setting) {
  const range = setting?.$0;
  const start = number(range?.$0 ?? setting?.start, 0) & 0xff;
  const rawEnd = number(range?.$1 ?? setting?.end, -1);
  const end = rawEnd === -1 ? 255 : rawEnd & 0xff;
  const params = isObject(setting?.params) ? setting.params : {};
  return {min: Math.min(start, end), max: Math.max(start, end), params};
}

const capabilityRoles = [
  [/IntensityFine/, "dimmer", true], [/Intensity|Dimmer/, "dimmer"], [/PanFine/, "pan", true], [/TiltFine/, "tilt", true],
  [/PanTiltSpeed/, "pan-tilt-speed"], [/Pan(?!Tilt)/, "pan"], [/Tilt/, "tilt"], [/ShutterStrobe|Shutter|Strobe/, "shutter"],
  [/ColorComponent/, "color"], [/ColorWheel/, "color-wheel"], [/ColorTemperature|CTO|CTC/, "color-temperature"],
  [/GoboRotation/, "gobo-rotation"], [/Gobo/, "gobo"], [/PrismRotation/, "prism-rotation"], [/Prism/, "prism"],
  [/Zoom/, "zoom"], [/Focus/, "focus"], [/Iris/, "iris"], [/Frost/, "frost"], [/Command|Lamp|Reset/, "control"],
  [/Mode/, "mode-switch"], [/Speed/, "speed"], [/Custom/, "custom"]
];
const colorOrder = ["red", "green", "blue", "white", "amber", "uv", "lime", "cyan", "warm-white", "cold-white", "indigo"];
const colorNames = {red: "Rot", green: "Grün", blue: "Blau", white: "Weiß", amber: "Amber", uv: "UV", lime: "Limette", cyan: "Cyan",
  "warm-white": "Warmweiß", "cold-white": "Kaltweiß", indigo: "Indigo"};
const roleNames = {dimmer: "Dimmer", pan: "Pan", tilt: "Tilt", "pan-tilt-speed": "Pan/Tilt-Geschwindigkeit", shutter: "Shutter",
  "color-wheel": "Farbrad", "color-temperature": "Farbtemperatur", gobo: "Gobo", "gobo-rotation": "Goborotation", prism: "Prisma",
  "prism-rotation": "Prismendrehung", zoom: "Zoom", focus: "Fokus", iris: "Iris", frost: "Frost", control: "Gerätesteuerung",
  "mode-switch": "Modus", speed: "Geschwindigkeit", custom: "Funktion"};

function customFunction(name) {
  const label = String(name || "").toLowerCase();
  if (/haze|dunst/.test(label)) return "haze";
  if (/fan|lüfter|ventil/.test(label)) return "fan";
  if (/fog|nebel|smoke/.test(label)) return "fog";
  if (/speed|geschwind/.test(label)) return "effect-speed";
  if (/macro|makro|program|function|effect|show/.test(label)) return "effect";
  return "custom";
}

function capabilityRole(capability) {
  const name = String(capability.$class || "");
  for (const [pattern, role, fine] of capabilityRoles) if (pattern.test(name)) return {role, fine: fine === true};
  return {role: "custom", fine: false};
}

// Lightkey stores colour channels by name (settings[].params.componentName, e.g. "Red",
// "CoolWhite", "RedFine") and segments as an NSIndexSet in beamIndexes.
const componentFunctions = {Red: "red", Green: "green", Blue: "blue", White: "white", CoolWhite: "white", ColdWhite: "white",
  WarmWhite: "warm-white", Amber: "amber", UV: "uv", Lime: "lime", Cyan: "cyan", Magenta: "magenta", Yellow: "yellow", Indigo: "indigo"};
function colorComponent(capability) {
  const raw = list(capability.settings).map(setting => setting?.params?.componentName).find(value => typeof value === "string") ??
    (typeof capability.componentName === "string" ? capability.componentName : "");
  const fine = /fine$/i.test(raw);
  const base = raw.replace(/fine$/i, "");
  return {name: base, fine, functionId: componentFunctions[base] ?? null};
}
function beamIndex(capability) {
  const beams = capability.beamIndexes;
  if (Number.isInteger(beams?.NSLocation)) return beams.NSLocation;
  if (Array.isArray(beams) && Number.isInteger(beams[0])) return beams[0];
  return undefined;
}

/** Builds a Lichtregie DMX mode from a Lightkey personality and the lookup table the engine uses. */
export function personalityMode(personality, index, profileUuid) {
  const capabilities = list(personality?.capabilities).filter(isObject)
    .map((capability, position) => ({capability, position, channel: Math.trunc(number(capability.channel, position))}))
    .sort((a, b) => a.channel - b.channel || a.position - b.position);
  const footprint = Math.max(1, ...capabilities.map(item => item.channel + 1));
  const channels = new Map();
  const map = {intensity: null, color: {}, pan: null, tilt: null, shutter: null, zoom: null, speed: null, custom: {}, other: {}};
  let colorIndex = 0;
  const coarseOf = {};
  const components = new Map(capabilities.map(({capability, position}) => [position, colorComponent(capability)]));
  const whites = new Set([...components.values()].map(item => item.functionId).filter(id => id === "white" || id === "warm-white"));
  if (whites.has("warm-white") && !whites.has("white")) for (const item of components.values()) if (item.functionId === "warm-white") item.functionId = "white";
  // Multi-beam fixtures (LED bars, multi-cell PARs) repeat dimmer and colour capabilities once
  // per segment. Each repetition becomes a PGB Light pixel so segments can be driven one by one.
  const seen = new Map();
  const segmentOf = new Map();
  for (const {capability, position} of capabilities) {
    const {role, fine} = capabilityRole(capability);
    const component = components.get(position);
    if (fine || component.fine || !["dimmer", "color"].includes(role)) continue;
    const explicit = [capability.segment, capability.segmentIndex, capability.beam, beamIndex(capability)].find(value => Number.isInteger(value) && value >= 0);
    const key = role === "color" ? `color-${component.functionId ?? (Number.isInteger(capability.component) ? capability.component : "x")}` : role;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    segmentOf.set(position, {key, segment: explicit ?? count, explicit: explicit !== undefined});
  }
  // Only repeated functions (or explicitly numbered ones) belong to a segment; a single
  // dimmer of an LED bar stays the master dimmer of the whole fixture.
  for (const [position, entry] of segmentOf) {
    if (entry.explicit || (seen.get(entry.key) ?? 0) > 1) segmentOf.set(position, entry.segment);
    else segmentOf.delete(position);
  }
  const colorCount = Math.max(0, ...[...seen].filter(([key]) => key.startsWith("color-")).map(([, count]) => count));
  const segments = Math.max(colorCount, ...[...segmentOf.values()].map(value => value + 1), 1);
  const segmented = segments > 1 && colorCount > 1;
  const colorSlot = new Map();
  const colorCoarse = new Map();
  capabilities.forEach(({capability, channel, position}, sortedIndex) => {
    const number_ = channel + 1;
    if (channels.has(number_)) return;
    const component = components.get(position);
    const {role} = capabilityRole(capability);
    const fine = capabilityRole(capability).fine || (role === "color" && component.fine);
    const settings = list(capability.settings).map(settingRange);
    const channelId = `channel-${number_}`;
    let functionId = role;
    let name = roleNames[role] ?? "Funktion";
    const segment = segmented && segmentOf.has(position) ? Math.min(segments - 1, segmentOf.get(position)) : null;
    if (role === "color" && component.functionId) {
      functionId = component.functionId;
      name = component.name === "CoolWhite" ? "Kaltweiß" : colorNames[functionId] ?? component.name;
      colorIndex += 1;
      if (!component.fine && !map.color[functionId]) map.color[functionId] = channelId;
      if (!component.fine && !colorCoarse.has(`${functionId}:${segment}`)) colorCoarse.set(`${functionId}:${segment}`, number_);
    } else if (role === "color") {
      let component = capability.component;
      if (!Number.isInteger(component)) {
        // Components without an index repeat R, G, B… within each segment.
        const slot = colorSlot.get(segment ?? 0) ?? 0;
        colorSlot.set(segment ?? 0, slot + 1);
        component = segment === null ? colorIndex : slot;
      }
      functionId = colorOrder[component] ?? "custom";
      name = colorNames[functionId] ?? `Farbe ${component + 1}`;
      colorIndex += 1;
      if (!map.color[functionId]) map.color[functionId] = channelId;
    }
    if (segment !== null) name = `${name} ${segment + 1}`;
    if (role === "custom") {
      name = text(capability.customName) || text(capability.name) || `Funktion ${number_}`;
      functionId = customFunction(name);
      map.custom[`custom--${profileUuid}--${index}--${sortedIndex}`] = {channel: channelId, settings: settings.map(({min, max}) => [min, max])};
    }
    if (fine) {
      name += " fein";
      functionId = role === "pan" ? "pan-fine" : role === "tilt" ? "tilt-fine" : "fine";
    }
    const fineKey = role === "color" && component.functionId ? `${component.functionId}:${segment}` : role;
    const ranges = [];
    if (role === "shutter" && settings.length) {
      for (const setting of settings) {
        const mode = number(setting.params.mode, 0);
        ranges.push({min: setting.min, max: setting.max, name: mode === 1 ? "Offen" : mode === 2 ? "Stroboskop" : text(setting.params.name) || `Bereich ${setting.min}–${setting.max}`,
          function: mode === 1 ? "shutter-open" : mode === 2 ? "strobe" : "shutter"});
      }
      map.shutter = {channel: channelId, modes: Object.fromEntries(settings.filter(item => item.params.mode != null)
        .map(item => [String(item.params.mode), [item.min, item.max]]))};
    } else if (settings.length > 1 || (settings[0] && settings[0].params.continuous !== true && text(settings[0].params.name))) {
      for (const setting of settings) {
        const label = text(setting.params.name) || (setting.params.continuous ? name : `Bereich ${setting.min}–${setting.max}`);
        ranges.push({min: setting.min, max: setting.max, name: label,
          function: /^(off|aus|no function|keine funktion)$/i.test(label) ? "no-function" : functionId});
      }
    }
    const cleanRanges = [];
    let end = -1;
    for (const range of ranges.sort((a, b) => a.min - b.min)) {
      if (range.min <= end) continue;
      cleanRanges.push(range);
      end = range.max;
    }
    const entry = {id: channelId, number: number_, name: name.slice(0, 60), function: functionId, min: 0, max: 255, ranges: cleanRanges,
      ...(segment !== null ? {pixel: `pixel-${segment + 1}`} : {})};
    const idle = cleanRanges.find(range => ["no-function", "shutter-open"].includes(range.function));
    if (idle) entry.default = idle.min;
    else if (["dimmer", "red", "green", "blue", "white", "amber", "uv", "haze", "fan", "fog", "zoom", "custom", "effect", "effect-speed"].includes(functionId)) entry.default = 0;
    else if (["pan", "tilt"].includes(functionId)) entry.default = 128;
    else if (functionId === "pan-tilt-speed") entry.default = 0;
    if (!fine) {
      if (role === "dimmer" && segment === null && !map.intensity) map.intensity = channelId;
      if (role === "pan") map.pan = {channel: channelId, fine: null, range: number(capability.range ?? capability.angleRange, 540)};
      if (role === "tilt") map.tilt = {channel: channelId, fine: null, range: number(capability.range ?? capability.angleRange, 270)};
      if (role === "zoom") map.zoom = channelId;
      if (role === "pan-tilt-speed") map.speed = channelId;
      if (!["dimmer", "pan", "tilt", "zoom", "pan-tilt-speed", "shutter", "color", "custom"].includes(role)) map.other[role] = channelId;
      coarseOf[role] = number_;
    }
    channels.set(number_, {...entry, fineOf: fine ? fineKey : null});
  });
  for (let channel = 1; channel <= footprint; channel++) {
    if (!channels.has(channel)) channels.set(channel, {id: `channel-${channel}`, number: channel, name: "Nicht belegt", function: "no-function", min: 0, max: 255, default: 0, ranges: []});
  }
  for (const channel of channels.values()) {
    if (!channel.fineOf) continue;
    const coarse = channels.get(coarseOf[channel.fineOf] ?? colorCoarse.get(channel.fineOf));
    if (coarse && coarse.fine == null) {
      coarse.fine = channel.number;
      if (channel.fineOf === "pan" && map.pan) map.pan.fine = channel.id;
      if (channel.fineOf === "tilt" && map.tilt) map.tilt.fine = channel.id;
    }
  }
  const modeChannels = [...channels.values()].sort((a, b) => a.number - b.number).map(({fineOf, ...channel}) => channel);
  return {mode: {id: `mode-${index + 1}`, name: text(personality?.name) || `Modus ${index + 1}`, footprint, channels: modeChannels}, map,
    cells: segmented ? segments : 1};
}

// Device type from the model name first (PAR, bar, wash …), then from the channel functions.
function deviceType(name, converted, cells) {
  const fromName = typeFromName(name);
  const richest = converted.reduce((best, item) => item.mode.channels.length > best.mode.channels.length ? item : best, converted[0]);
  const map = richest.map;
  if (map.pan && map.tilt) {
    if (fromName?.startsWith("moving-head")) return fromName;
    if (/\b(?:wash|mw)\d*/i.test(name) || (map.zoom && Object.keys(map.color).length && !map.other.gobo)) return "moving-head-wash";
    return map.other.gobo ? "moving-head-spot" : "moving-head";
  }
  if (fromName && !fromName.startsWith("moving-head")) return cells > 1 && fromName === "led-bar" ? "pixel-bar" : fromName;
  if (cells > 1) return "pixel-bar";
  return fixtureType(map);
}

function fixtureType(map) {
  if (map.pan && map.tilt) return "moving-head";
  if (Object.keys(map.color).length >= 3) return "led-par";
  if (Object.values(map.custom).some(item => item)) return "effect";
  if (map.intensity) return "dimmer";
  return "custom";
}

function convertProfile(profile, used) {
  const uuid = id(profile.UUID) ?? crypto.randomUUID().toUpperCase();
  const manufacturer = text(profile.manufacturer);
  const model = text(profile.name) || text(profile.model) || "Lightkey-Gerät";
  let base = `lightkey-${slug(`${manufacturer} ${model}`).slice(0, 80)}-${uuid.slice(0, 8).toLowerCase()}`;
  while (used.has(base)) base += "x";
  used.add(base);
  const personalities = list(profile.personalities).filter(isObject);
  const converted = (personalities.length ? personalities : [{name: "Standard", capabilities: []}])
    .map((personality, index) => personalityMode(personality, index, uuid));
  const cells = Math.max(...converted.map(item => item.cells));
  const profileData = {id: base, revision: 1, manufacturer, model, type: deviceType(`${manufacturer} ${model}`, converted, cells),
    ...(cells > 1 ? {pixels: Array.from({length: cells}, (_, cell) => ({id: `pixel-${cell + 1}`, name: `Segment ${cell + 1}`, x: cell + 1, y: 1}))} : {}),
    description: "Aus einem Lightkey-Projekt übernommen. Kanalbelegung und Wertebereiche mit dem Gerätehandbuch abgleichen.",
    modes: converted.map(item => item.mode), sources: [{id: "lightkey", title: "Lightkey-Projekt", status: "imported"}]};
  return {uuid, profile: profileData, maps: converted.map(item => item.map), cells: converted.map(item => item.cells)};
}

/** One preset store: Lightkey fpStore (older umbrellaContainers and newer containers schema). */
export function decodePresetStore(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return {fixtures: {}, effects: []};
  const store = parseBinaryPlist(bytes);
  const fixtures = {};
  const containers = isObject(store.umbrellaContainers) ? store.umbrellaContainers : isObject(store.containers) ? store.containers : {};
  for (const [fixture, container] of Object.entries(containers)) {
    const key = id(fixture) ?? fixture.toUpperCase();
    const segments = list(container.segmentContainers ?? container.subcontainers).map(segment => decodeSegment(segment?.content ?? segment));
    const fixtureContainer = isObject(container.fixtureContainer) ? container.fixtureContainer : isObject(container.content) ? container.content : {};
    const custom = {};
    const extra = {};
    for (const [name, value] of Object.entries(fixtureContainer)) {
      if (name.startsWith("custom--") && Array.isArray(value)) custom[name.toUpperCase().replace(/^CUSTOM--/, "custom--")] = [Math.trunc(number(value[0])), number(value[1])];
      else extra[name] = toJson(value);
    }
    let features = list(container.definedFeatures).filter(item => typeof item === "string")
      .map(item => item.startsWith("custom--") ? item.toUpperCase().replace(/^CUSTOM--/, "custom--") : item);
    if (!features.length) features = inferFeatures(segments, custom);
    // Lightkey drops a custom value at its default ([0, 0]) on re-save; the feature still applies.
    for (const feature of features) if (feature.startsWith("custom--") && !custom[feature]) custom[feature] = [0, 0];
    fixtures[key] = {features, segments, custom, ...(Object.keys(extra).length ? {container: extra} : {})};
  }
  const effects = list(store.effects).filter(isObject).map(effect => ({
    effectClass: number(effect.effectClass), feature: text(effect.feature),
    fixtures: Object.keys(isObject(effect.extent) ? effect.extent : {}).map(key => id(key) ?? key.toUpperCase()),
    order: toJson(effect.pixelOrder), granularity: number(effect.pixelOrderGranularity),
    parameters: effect.parameters instanceof Uint8Array ? bytesToBase64(effect.parameters) : null,
    raw: toJson(Object.fromEntries(Object.entries(effect).filter(([key]) => !["extent", "parameters", "pixelOrder"].includes(key))))
  }));
  return {fixtures, effects};
}

function inferFeatures(segments, custom) {
  const features = new Set(Object.keys(custom));
  for (const segment of segments) {
    if (segment.intensity != null) features.add("Intensity");
    if (segment.color) features.add("Color");
    if (segment.pan != null || segment.tilt != null) features.add("PanTilt");
    if (segment.shutter != null) features.add("Shutter");
  }
  return [...features];
}

function decodeSegment(segment) {
  if (!isObject(segment)) return {};
  const clean = {};
  if (segment.intensity != null) clean.intensity = Math.min(1, Math.max(0, number(segment.intensity)));
  const packed = Array.isArray(segment.color) ? segment.color[0] : segment.color;
  if (packed != null && (typeof packed === "number" || typeof packed === "bigint")) {
    const {r, g, b} = unpackLightkeyColor(packed);
    clean.color = [r, g, b];
  }
  if (segment.coolWhite != null) clean.white = Math.min(1, Math.max(0, number(segment.coolWhite)));
  if (segment.panAngle != null) clean.pan = number(segment.panAngle);
  if (segment.tiltAngle != null) clean.tilt = number(segment.tiltAngle);
  if (segment.shutterState != null) clean.shutter = Math.trunc(number(segment.shutterState, 1));
  if (segment.strobeSpeed != null) clean.strobe = number(segment.strobeSpeed);
  if (segment.zoom != null) clean.zoom = number(segment.zoom);
  const known = new Set(["intensity", "color", "xfadeToColor", "coolWhite", "panAngle", "tiltAngle", "shutterState", "strobeSpeed", "zoom"]);
  const extra = Object.fromEntries(Object.entries(segment).filter(([key]) => !known.has(key)).map(([key, value]) => [key, toJson(value)]));
  if (Object.keys(extra).length) clean.extra = extra;
  return clean;
}

function presetData(preset, report) {
  try {
    const store = decodePresetStore(preset.fpStore);
    return {name: text(preset.name) || "Preset", ...store, ...(typeof preset.duration === "number" ? {duration: preset.duration} : {})};
  } catch (error) {
    report.warnings.push(`Preset „${text(preset.name) || "ohne Namen"}“ konnte nicht gelesen werden: ${error.message}`);
    return {name: text(preset.name) || "Preset", fixtures: {}, effects: [], unreadable: true};
  }
}

function sequenceData(sequence, presets, report) {
  const steps = list(sequence.childNodes).filter(item => isObject(item) && item.$class === "LXPreset").map(step => {
    const stepId = id(step.UUID) ?? crypto.randomUUID().toUpperCase();
    if (!presets[stepId]) presets[stepId] = {...presetData(step, report), step: true};
    return {preset: stepId, duration: number(step.duration, -1)};
  });
  return {
    name: text(sequence.name) || "Sequenz", steps, hold: number(sequence.holdDuration, 1), crossfade: number(sequence.crossfadeDuration, 0),
    autoreverse: sequence.autoreverses === true, random: sequence.random === true, reversed: sequence.reversed === true,
    repeat: Math.max(0, Math.trunc(number(sequence.repeatCount, 0))), freeze: sequence.freezesAtEnd === true,
    beatControlled: sequence.beatControlled === true, beatMultiplier: number(sequence.beatMultiplier, 24),
    beatQuantum: number(sequence.beatQuantum, 1), beatOffset: number(sequence.beatOffset, 0), speed: number(sequence.speed, 1),
    smooth: sequence.smoothesFixtureMovements === true, constantPace: sequence.usesConstantFixtureMovementVelocity === true,
    variableFades: sequence.hasVariableFadeTimes === true
  };
}

function modifiers(value) {
  const result = {};
  for (const [key, item] of Object.entries(isObject(value) ? value : {})) if (typeof item === "number" && Number.isFinite(item)) result[key] = item;
  return result;
}

/** Only the stage of a project, to take it over into a desk that already knows the fixtures. */
export function readStage(bytes) {
  const {top} = readLightkeyArchive(bytes);
  return stageLayout(list(top.stages).find(isObject), list(top.fixtureProfiles));
}

/** Reads the archive and builds {lightkey, profiles, fixtures, universes, report}. */
export function importLightkeyProject(bytes, {fileName = "", existingUniverses = []} = {}) {
  const archive = readLightkeyArchive(bytes);
  const top = archive.top;
  const report = {fileName, appVersion: text(top.appVersion), classes: archive.classes, objects: archive.objectCount,
    counts: {}, warnings: [], approximated: [], kept: []};

  // Profiles
  const usedIds = new Set();
  const profiles = new Map();
  for (const profile of list(top.fixtureProfiles).filter(isObject)) {
    try {
      const converted = convertProfile(profile, usedIds);
      profiles.set(converted.uuid, converted);
    } catch (error) {
      report.warnings.push(`Geräteprofil „${text(profile.name)}“: ${error.message}`);
    }
  }

  // Universes and fixtures
  const lightkeyUniverses = list(top.universes).filter(isObject);
  const universeIds = new Map();
  const taken = new Set(existingUniverses.map(item => item.id));
  const universes = [];
  lightkeyUniverses.forEach((universe, index) => {
    let number_ = Math.trunc(number(universe.number ?? universe.universeNumber ?? universe.index, index + 1));
    if (number_ < 1 || number_ > 64) number_ = index + 1;
    universeIds.set(universe, number_);
    if (id(universe.UUID)) universeIds.set(id(universe.UUID), number_);
    if (!taken.has(number_)) {
      taken.add(number_);
      universes.push({id: number_, name: (text(universe.name) || `Universum ${number_}`).slice(0, 50), kind: "virtual"});
    }
  });
  const fixtureObjects = [];
  const seenFixtures = new Set();
  const collectFixture = fixture => {
    if (isObject(fixture) && /Fixture$/.test(fixture.$class || "") && id(fixture.UUID) && !seenFixtures.has(fixture.UUID)) {
      seenFixtures.add(fixture.UUID);
      fixtureObjects.push(fixture);
    }
  };
  for (const universe of lightkeyUniverses) list(universe.fixtures ?? universe.patchedFixtures).forEach(collectFixture);
  for (const key of ["fixtures", "patchedFixtures"]) list(top[key]).forEach(collectFixture);

  const stage = {width: 800, height: 600, positions: {}, name: ""};
  const stageObject = list(top.stages).find(isObject);
  if (stageObject) {
    const size = parseGeometry(stageObject.size ?? stageObject.canvasSize);
    if (size?.x > 0 && size?.y > 0) { stage.width = size.x; stage.height = size.y; }
    stage.name = text(stageObject.name);
    const visit = (value, depth = 0, seen = new Set()) => {
      if (!value || typeof value !== "object" || depth > 5 || seen.has(value)) return;
      seen.add(value);
      if (Array.isArray(value)) return value.forEach(item => visit(item, depth + 1, seen));
      const fixture = isObject(value.fixture) ? value.fixture : null;
      const point = parseGeometry(value.center) ?? parseGeometry(value.position) ?? parseGeometry(value.rect);
      if (fixture && point) {
        collectFixture(fixture);
        stage.positions[fixture.UUID] = {x: point.width != null ? point.x + point.width / 2 : point.x, y: stage.height - (point.width != null ? point.y + point.height / 2 : point.y)};
      }
      for (const [key, item] of Object.entries(value)) if (key !== "fixture" && key !== "universe") visit(item, depth + 1, seen);
    };
    visit(stageObject);
  }
  const drawings = stageObject ? stageDrawings(stageObject, stage) : [];

  const fixtures = [];
  const lightkeyFixtures = {};
  fixtureObjects.forEach((fixture, index) => {
    const uuid = fixture.UUID;
    const profile = profiles.get(id(fixture.fixtureProfileUUID)) ?? profiles.get(id(fixture.fixtureProfile?.UUID));
    if (!profile) {
      report.warnings.push(`Gerät „${text(fixture.shortName) || uuid}“: Geräteprofil fehlt im Projekt.`);
      return;
    }
    const personality = Math.min(Math.max(0, Math.trunc(number(fixture.personalityIndex))), profile.profile.modes.length - 1);
    const universe = universeIds.get(fixture.universe) ?? universeIds.get(id(fixture.universeUUID)) ?? 1;
    const fixtureId = `lk-${uuid.toLowerCase()}`;
    const position = stage.positions[uuid];
    const name = (text(fixture.shortName) || `${profile.profile.model} ${index + 1}`).slice(0, 40);
    const address = Math.trunc(number(fixture.address, 0));
    fixtures.push({id: fixtureId, name, profile: "custom", shortName: name.slice(0, 20), notes: text(fixture.comments).slice(0, 240),
      profileRef: {id: profile.profile.id, revision: 1, modeId: profile.profile.modes[personality].id},
      start: address >= 1 && address <= 512 ? address : null, universe,
      channels: Array(9).fill(null),
      x: position ? position.x / stage.width * 100 : 10 + (index % 10) * 9,
      y: position ? position.y / stage.height * 100 : 30 + Math.floor(index / 10) * 12});
    lightkeyFixtures[uuid] = {fixture: fixtureId, name, map: profile.maps[personality], profile: profile.uuid, personality, cells: profile.cells[personality] ?? 1,
      ignoresMaster: fixture.ignoresMasterIntensity === true,
      limits: Object.fromEntries(["panLowerLimit", "panUpperLimit", "tiltLowerLimit", "tiltUpperLimit"]
        .filter(key => Number.isFinite(fixture[key])).map(key => [key, fixture[key]]))};
    if ((fixture.instanceCount ?? 1) > 1) report.approximated.push(`„${name}“ hat ${fixture.instanceCount} Instanzen; übernommen wird eine Adresse.`);
  });

  // Presets, groups and sequences
  const presets = {};
  const sequences = {};
  const visitNode = (node, report_) => {
    if (!isObject(node)) return null;
    const nodeId = id(node.UUID) ?? crypto.randomUUID().toUpperCase();
    if (node.$class === "LXPreset" || node.$class === "LXDefaultsPreset") {
      if (!presets[nodeId]) presets[nodeId] = presetData(node, report_);
      return {kind: "preset", id: nodeId};
    }
    if (node.$class === "LXSequence") {
      if (!sequences[nodeId]) sequences[nodeId] = sequenceData(node, presets, report_);
      return {kind: "sequence", id: nodeId};
    }
    if (/PresetGroup$/.test(node.$class || "")) {
      return {kind: "group", id: nodeId, name: text(node.name) || "Gruppe", exclusive: node.presetsAreMutuallyExclusive === true,
        children: list(node.childNodes).map(child => visitNode(child, report_)).filter(Boolean)};
    }
    report.kept.push(`Unbekannter Palettenbaustein ${node.$class}`);
    return null;
  };
  const palette = visitNode(top.rootPresetGroup, report)?.children ?? [];

  // Cues are found through Live pages and bindings; every LXCue is decoded once.
  const cues = {};
  const cueData = cue => {
    const cueId = id(cue?.UUID);
    if (!cueId) return null;
    if (cues[cueId]) return cueId;
    cues[cueId] = {name: text(cue.name) || "Cue", items: [], fadeIn: Math.max(0, number(cue.fadeInDuration, number(cue.fadeDuration, 0.5))),
      fadeOut: Math.max(0, number(cue.fadeOutDuration, number(cue.fadeDuration, 0.5))), hold: number(cue.holdDuration, -1),
      priority: Math.trunc(number(cue.priority, 0)), intensity: Math.min(1, Math.max(0, number(cue.intensity, 1))),
      startup: cue.activateAtStartup === true, shutdown: cue.activateAtShutdown === true, requiresUnlock: cue.requiresUnlockedApp === true,
      modifiers: modifiers(cue.metaModifiers), modifierDefaults: modifiers(cue.metaModifierDefaults)};
    cues[cueId].items = list(cue.presets).map(item => visitNode(item, report)).filter(Boolean);
    return cueId;
  };

  const pages = [];
  for (const panel of list(top.livePanels).filter(isObject)) {
    const pageId = id(panel.UUID) ?? crypto.randomUUID().toUpperCase();
    const buttonIds = new Map();
    const items = [];
    for (const item of list(panel.items).filter(isObject)) {
      const rect = parseGeometry(item.rect);
      if (/Button$/.test(item.$class || "") && isObject(item.cue)) {
        const cue = cueData(item.cue);
        const buttonId = `${pageId}-${items.length}`;
        buttonIds.set(item, buttonId);
        items.push({kind: Number(item.type) === 1 ? "fader" : "button", id: buttonId, cue, rect: rect ?? {x: 0, y: 0, width: 100, height: 50},
          color: buttonColors[text(item.colorName)] ?? null, colorName: text(item.colorName) || null,
          behavior: Number(item.behavior) === 1 ? "flash" : "toggle", vertical: item.vertical === true,
          ...(Number.isFinite(item.priority) ? {priority: item.priority} : {})});
      } else if (/Frame$/.test(item.$class || "")) {
        items.push({kind: "frame", id: id(item.UUID) ?? `${pageId}-${items.length}`, name: text(item.name), rect: rect ?? {x: 0, y: 0, width: 200, height: 100},
          members: list(item.members), priority: Math.trunc(number(item.priority, 0)), back: item.showsBackButton === true,
          forward: item.showsForwardButton === true, modifiers: modifiers(item.metaModifiers),
          modifierDefaults: modifiers(item.metaModifierDefaults)});
      } else if (/TextCanvasItem$/.test(item.$class || "")) {
        const center = parseGeometry(item.center);
        const size = parseGeometry(item.unrotatedSize);
        const content = typeof item.contents === "string" ? item.contents : text(item.contents?.NSString);
        items.push({kind: "text", text: content, rect: center && size ? {x: center.x - size.x / 2, y: center.y - size.y / 2, width: size.x, height: size.y}
          : rect ?? {x: 0, y: 0, width: 160, height: 30},
          // 0 left, 1 right, 2 centre; centred is the rule and is not stored.
          ...({0: {align: "left"}, 1: {align: "right"}}[item.contents?.NSAttributes?.NSParagraphStyle?.NSAlignment] ?? {})});
      } else if (/Cuelist|CueList/.test(item.$class || "")) {
        const cueList = list(item.cues ?? item.childNodes ?? item.items).filter(isObject);
        items.push({kind: "cuelist", id: id(item.UUID) ?? `${pageId}-${items.length}`, name: text(item.name) || "Cueliste", rect: rect ?? {x: 0, y: 0, width: 300, height: 300},
          loops: item.loops === true, priority: Math.trunc(number(item.priority, 0)),
          cues: cueList.map(entry => cueData(entry.cue ?? entry)).filter(Boolean)});
        report.approximated.push(`Cueliste „${text(item.name) || "ohne Namen"}“: Format nicht dokumentiert, Reihenfolge und Zeiten bitte prüfen.`);
      } else {
        items.push({kind: "unknown", class: item.$class, rect, raw: toJson(item, 4)});
        report.kept.push(`Live-Element ${item.$class} auf Seite „${text(panel.name)}“`);
      }
    }
    for (const item of items) if (item.kind === "frame") item.members = item.members.map(member => buttonIds.get(member)).filter(Boolean);
    pages.push({id: pageId, name: text(panel.name) || `Seite ${pages.length + 1}`, fade: Math.max(0, number(panel.fadeDuration, 0.3)),
      priority: Math.trunc(number(panel.priority, 0)), items, selected: panel === top.selectedLivePanel});
  }

  // Bindings
  const bindings = [];
  for (const [key, source] of [["MIDIBindingsCategory", "midi"], ["keyBindingsCategory", "key"], ["DMXBindingsCategory", "dmx"]]) {
    const category = top[key];
    const configurations = list(category?.configurations).filter(isObject);
    const current = category?.currentConfiguration ?? configurations[0];
    for (const binding of list(current?.bindings).filter(isObject)) {
      const trigger = binding.trigger ?? {};
      const params = isObject(binding.action?.params) ? binding.action.params : {};
      const action = {type: text(params.type) || "Unbekannt", behavior: ["toggle", "flash", "activate", "deactivate"][Number(params.activationBehavior) || 0] ?? "toggle"};
      for (const [field, value] of Object.entries(params)) {
        if (/UUID$/.test(field) && id(value)) action[field.replace(/UUID$/, "")] = id(value);
        else if (!["type", "activationBehavior"].includes(field)) action[field] = toJson(value);
      }
      const entry = {source, action, trigger: source === "midi" ? {
        port: text(trigger.endpointName) || null, channel: Math.trunc(number(trigger.channel)), note: Math.trunc(number(trigger.note)),
        command: Math.trunc(number(trigger.commandType)), onOff: trigger.onOff === true, shift: Number(trigger.shift) > 0, kind: Math.trunc(number(trigger.triggerType))
      } : source === "key" ? {
        key: text(trigger.shortcut?.charactersIgnoringModifiers) || text(trigger.shortcut?.characters), code: Math.trunc(number(trigger.shortcut?.keyCode, -1)),
        modifiers: Math.trunc(number(trigger.shortcut?.modifierFlags))
      } : {universe: Math.max(1, Math.trunc(number(trigger.universeIndex))), channel: Math.trunc(number(trigger.channel)) + 1, raw: toJson(trigger, 4)}};
      bindings.push(entry);
    }
    if (configurations.length > 1) report.approximated.push(`${configurations.length} Konfigurationen für ${source.toUpperCase()}; aktiv übernommen wird „${text(current?.name) || "Standard"}“, die übrigen bleiben gespeichert.`);
  }

  for (const {action,source,trigger} of bindings) if (action.type === "Unbekannt") {
    const address = source === "dmx" ? ` U${trigger.universe} · Kanal ${trigger.channel}` : "";
    report.warnings.push(`${source.toUpperCase()}${address} · Aktion unbekannt. Bitte in den Zuordnungen neu anlernen.`);
  }
  if (bindings.some(binding => binding.source === "dmx" && binding.action.type !== "Unbekannt")) report.approximated.push("DMX-Zuordnungen: Universum und Kanal sind übernommen. Prüfe sie unter „Ansicht und Optionen → Tasten, MIDI, DMX und Joystick“, sobald das Pult angeschlossen ist.");
  // Effects and anything else
  const effectCount = Object.values(presets).reduce((sum, preset) => sum + preset.effects.length, 0);
  const raw = {};
  for (const [key, value] of Object.entries(top)) {
    if (!knownTop.has(key)) { raw[key] = toJson(value, 6); report.kept.push(`Projektbereich ${key}`); }
  }
  for (const key of ["movementPaths", "fadeCurves", "colorFavorites", "effectTemplates", "stageSnapshotData", "defaultsPreset", "adHocPreset"]) {
    if (top[key] && (!Array.isArray(top[key]) || top[key].length)) raw[key] = toJson(top[key], 6);
  }
  const allCues = [];
  const collectCues = (value, depth = 0, seen = new Set()) => {
    if (!value || typeof value !== "object" || depth > 7 || seen.has(value)) return;
    seen.add(value);
    if (isObject(value) && value.$class === "LXCue") allCues.push(value);
    for (const item of Array.isArray(value) ? value : Object.values(value)) collectCues(item, depth + 1, seen);
  };
  collectCues(top.livePanels);
  allCues.forEach(cueData);
  for (const binding of bindings) if (binding.action.cue && !cues[binding.action.cue]) report.warnings.push(`Eine ${binding.source.toUpperCase()}-Zuordnung verweist auf einen Cue, der nicht mehr existiert.`);

  report.counts = {profiles: profiles.size, fixtures: fixtures.length, universes: lightkeyUniverses.length, presets: Object.values(presets).filter(item => !item.step).length,
    sequences: Object.keys(sequences).length, cues: Object.keys(cues).length, pages: pages.length, bindings: bindings.length, effects: effectCount,
    stagePositions: Object.keys(stage.positions).length, drawings: drawings.length};
  if (!report.counts.stagePositions && fixtures.length) report.approximated.push("Die Bühnenpositionen wurden nicht gefunden; die Geräte stehen in einem Raster.");

  // Default values (Lightkey "Defaults") and the favourite colours.
  let defaults = null;
  if (isObject(top.defaultsPreset) && top.defaultsPreset.fpStore) {
    defaults = id(top.defaultsPreset.UUID) || "lightkey-defaults";
    presets[defaults] = {...presetData(top.defaultsPreset, report), name: "Standardwerte", step: true, defaults: true};
  }
  const colorFavorites = list(top.colorFavorites).map(item => {
    const packed = list(item?.componentColor)[0];
    if (!Number.isFinite(packed)) return null;
    const {r, g, b} = unpackLightkeyColor(packed);
    return "#" + [r, g, b].map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("");
  }).slice(0, 25);
  const lightkey = {format: lightkeyFormat, source: {fileName, appVersion: report.appVersion, importedAt: new Date().toISOString()},
    fixtures: lightkeyFixtures, presets, sequences, palette, cues, pages, bindings, ...(defaults ? {defaults} : {}),
    settings: {panInversion: top.panAnglesIncludeInversion === true, bpm: 120, ...(colorFavorites.some(Boolean) ? {colorFavorites} : {})}, stage: {name: stage.name, width: stage.width, height: stage.height, ...stageLayout(stageObject, list(top.fixtureProfiles))}, raw};
  fitStagePositions(fixtures, new Set(Object.keys(stage.positions).map(uuid => `lk-${uuid.toLowerCase()}`)),
    [...drawings, ...drawings.flatMap(item => item.a ? [item.a, item.b] : [])]);
  for (const fixture of fixtures) { fixture.x = Math.min(100, Math.max(0, fixture.x)); fixture.y = Math.min(100, Math.max(0, fixture.y)); }
  // Drawings: centre → top-left corner, kept inside the plan.
  const overlays = drawings.map(({x, y, width, height, textHeight, ...rest}) => {
    if (rest.a) return {...rest, x, y, width, height}; // straight lines: converted with the room size (metres) on import
    const w = Math.min(100, width);
    const d = Math.min(100, height);
    return {...rest, width: Math.round(w * 1000) / 1000, height: Math.round(d * 1000) / 1000,
      x: Math.round(Math.min(100 - w, Math.max(0, x - w / 2)) * 1000) / 1000, y: Math.round(Math.min(100 - d, Math.max(0, y - d / 2)) * 1000) / 1000,
      ...(textHeight ? {textScale: d} : {})};
  });
  // Fixtures from Lightkey's storage area wait here, too.
  const kept = JSON.stringify(raw.fixtureStorageStage ?? null).toUpperCase(), storage = Object.keys(lightkeyFixtures).filter(uuid => kept.includes(uuid));
  if (storage.length) lightkey.storage = storage;
  const {read, open} = readNativeEffects(lightkey);
  report.effectsRead = read;
  if (open) report.approximated.push(`${open} von ${read + open} Lightkey-Effekten verwenden etwas, das PGB Light noch nicht kennt. Sie laufen als einfache Grundform; ihre Originaldaten bleiben erhalten.`);
  return {lightkey, profiles: [...profiles.values()].map(item => item.profile), fixtures, universes, overlays, report};
}

/** Lightkey stages are often much larger than the rig: spread the positions over the plan
    (each axis that uses less than 70 % of the plan is stretched, at most fivefold). Positions outside
    the plan (Lightkey allows negative coordinates) are pulled in. extras: stage drawings (x, y = centre,
    width/height in percent) that move and scale together with the fixtures. */
export function fitStagePositions(fixtures, placed, extras = []) {
  const items = [...fixtures.filter(item => placed.has(item.id)), ...extras];
  if (items.length < 2) {
    for (const item of items) for (const axis of ["x", "y"]) item[axis] = Math.min(100, Math.max(0, item[axis]));
    return;
  }
  for (const [axis, size] of [["x", "width"], ["y", "height"]]) {
    const values = items.map(item => item[axis]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const inside = min >= 0 && max <= 100;
    if (span >= 70 && inside) continue;
    const scale = span >= 70 ? Math.min(1, 92 / span) : span > 0 ? Math.min(5, 84 / span) : 1;
    const offset = 50 - (min + max) / 2 * scale;
    for (const item of items) {
      item[axis] = Math.round(Math.min(96, Math.max(4, item[axis] * scale + offset)) * 10) / 10;
      if (Number.isFinite(item[size])) item[size] = Math.min(100, item[size] * scale);
    }
  }
}

// Lightkey stage drawings (rectangles, lines, arcs, pictures, texts) → PGB Light room objects.
const artworkKinds = [[/speaker|monitor/i, "speaker", "Lautsprecher"], [/drum/i, "drums", "Schlagzeug"], [/guitar|bass/i, "person", "Gitarre"],
  [/keyboard|piano/i, "piano", "Keyboard"], [/singer|vocal|micro/i, "person", "Gesang"], [/musician|person|people/i, "person", "Musiker"],
  [/truss/i, "truss", "Traverse"], [/screen|projector/i, "screen", "Leinwand"], [/tree|plant/i, "plant", "Pflanze"]];
const hex = color => color && [color.r, color.g, color.b].every(Number.isFinite) &&
  !(color.r > 0.92 && color.g > 0.92 && color.b > 0.92) ? "#" + [color.r, color.g, color.b].map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("") : null;

const profileBodies = {1: "spot", 2: "head", 5: "lamp", 9: "panel", 15: "bar"};
/**
 * The stage exactly as it is drawn in the project, for the preview of the desk: fixtures with place, size
 * and direction of their light, trusses, areas, figures and texts. y grows downwards.
 */
export function stageLayout(stageObject, profileList = []) {
  const profiles = new Map(profileList.filter(isObject).map(item => [id(item.UUID), item]));
  const items = {}, drawings = [], round = value => Math.round(value * 1000) / 1000;
  const corners = [];
  for (const item of list(stageObject?.items).filter(isObject)) {
    const kind = String(item.$class ?? ""), center = parseGeometry(item.center), size = parseGeometry(item.unrotatedSize);
    if (!center) continue;
    const base = {x: round(center.x), y: round(-center.y), width: round(size?.x ?? 9), height: round(size?.y ?? 9)};
    corners.push([base.x, base.y]);
    if (kind === "LXFixtureStageItem") {
      const fixture = isObject(item.fixture) ? item.fixture : null, profile = profiles.get(id(fixture?.fixtureProfileUUID));
      if (!fixture?.UUID) continue;
      items[fixture.UUID] = {...base, ...(item.angle ? {rotation: round(-item.angle % 360)} : {}),
        // Direction of the light: Lightkey counts anticlockwise from the right, the preview clockwise.
        home: round(-(Number.isFinite(item.panHomeAngle) ? item.panHomeAngle : -Math.PI / 2)),
        ...(item.panInverted ? {flip: true} : {}), ...(item.previewPerspective === 2 ? {away: true} : {}), ...(item.virtualBeamsHidden === true ? {hidden: true} : {}),
        ...(profile?.beamSpread > 0 ? {spread: profile.beamSpread} : {}), ...(profileBodies[profile?.type] ? {body: profileBodies[profile.type]} : {})};
      continue;
    }
    const turned = Number(item.angleCCW) ? {rotation: round(-item.angleCCW % 360)} : {};
    const stroke = hex(item.strokeColor), fill = hex(item.fillColor);
    if (kind.endsWith("TextCanvasItem")) {
      const words = text(item.contents?.NSString ?? item.contents?.string ?? item.string ?? "").trim();
      if (words) drawings.push({...base, ...turned, kind: "text", text: words.slice(0, 200)});
    } else if (kind.endsWith("SplineCanvasItem")) {
      const points = list(item.splineKnots).map(knot => parseGeometry(knot?.["NS.pointval"] ?? knot)).filter(Boolean).map(point => [round(point.x), round(-point.y)]);
      if (points.length > 1) drawings.push({...base, kind: item.strokeType === 1 ? "truss" : "line", points, thick: Number(item.strokeWidth) || 1, ...(stroke ? {color: stroke} : {})});
    } else if (kind.endsWith("ArcCanvasItem")) {
      drawings.push({...base, ...turned, kind: item.strokeType === 1 ? "truss" : "line", arc: [round(-(Number(item.endAngle) || 90)), round(-(Number(item.startAngle) || 0))], thick: Number(item.strokeWidth) || 1, ...(stroke ? {color: stroke} : {})});
    } else if (/Rect|Oval|Triangle/.test(kind)) {
      drawings.push({...base, ...turned, kind: "area", ...(/Oval/.test(kind) ? {round: true} : {}), filled: Number(item.fillOpacity) > 0, ...(fill ? {color: fill} : {})});
    } else if (kind.endsWith("ImageCanvasItem")) {
      const artwork = String(item.artworkIdentifier ?? ""), figure = figures.find(([pattern]) => pattern.test(artwork))?.[1];
      if (figure) drawings.push({...base, ...turned, kind: "figure", figure, ...(item.isFlippedHorizontally ? {mirror: true} : {})});
    }
  }
  if (!Object.keys(items).length) return {};
  const xs = corners.map(point => point[0]), ys = corners.map(point => point[1]);
  return {items, drawings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].map(round)};
}
const figures = [[/sub(?:woofer)?\b/i, "subwoofer"], [/line.?array/i, "linearray"], [/wedge|floor.?monitor/i, "monitor"], [/speaker|monitor/i, "speaker"], [/drum/i, "drums"], [/acoustic/i, "acoustic"], [/bass/i, "bass"], [/guitar/i, "guitar"],
  [/piano|grand/i, "piano"], [/keyboard|synth/i, "keys"], [/\bdj\b|turntable/i, "dj"], [/desk|lectern/i, "desk"], [/violin/i, "violin"], [/dancer/i, "dancer"], [/singer|vocal/i, "singer"], [/micro/i, "micstand"], [/amp(?:lifier)?\b/i, "amp"],
  [/screen|projector/i, "screen"], [/christmas/i, "tree"], [/tree|plant/i, "plant"], [/musician|person|people/i, "person"]];

export function stageDrawings(stageObject, stage) {
  const items = list(stageObject?.items).filter(isObject);
  const drawings = [];
  for (const item of items) {
    const kind = String(item.$class ?? "");
    if (kind === "LXFixtureStageItem") continue;
    const center = parseGeometry(item.center);
    const size = parseGeometry(item.unrotatedSize);
    if (!center) continue;
    const w = Math.max(0.5, (size?.x ?? 10) / stage.width * 100);
    const h = Math.max(0.5, (size?.y ?? 10) / stage.height * 100);
    // Lightkey counts upwards from the bottom of the stage, the plan downwards from the top.
    const base = {x: center.x / stage.width * 100, y: 100 - center.y / stage.height * 100, width: w, height: h,
      rotation: Math.round(-(Number(item.angleCCW) || 0)) % 360};
    if (kind.endsWith("TextCanvasItem")) {
      const words = text(item.contents?.NSString ?? item.contents?.string ?? item.string ?? "").trim();
      if (!words) continue;
      drawings.push({...base, kind: "text", name: "", text: words.slice(0, 200), color: hex(item.fillColor) ?? hex(item.contents?.NSAttributes?.NSColor), textHeight: size?.y ?? 7});
    } else if (kind.endsWith("SplineCanvasItem")) {
      const knots = list(item.splineKnots).map(knot => parseGeometry(knot?.["NS.pointval"] ?? knot)).filter(Boolean);
      if (knots.length >= 2) {
        const [a, b] = [knots[0], knots.at(-1)];
        drawings.push({...base, kind: "line", name: "Linie", rotation: 0, color: hex(item.strokeColor),
          a: {x: a.x / stage.width * 100, y: 100 - a.y / stage.height * 100}, b: {x: b.x / stage.width * 100, y: 100 - b.y / stage.height * 100}});
      }
    } else if (kind.endsWith("ArcCanvasItem")) {
      drawings.push({...base, kind: "arc", name: "Bogen", start: -(Number(item.endAngle) || 90), end: -(Number(item.startAngle) || 0), color: hex(item.strokeColor)});
    } else if (kind.endsWith("RectCanvasItem")) {
      drawings.push({...base, kind: "area", name: "Fläche", color: hex(Number(item.fillOpacity) > 0 ? item.fillColor : item.strokeColor)});
    } else if (kind.endsWith("ImageCanvasItem")) {
      const artwork = text(item.artworkIdentifier);
      const match = artworkKinds.find(([pattern]) => pattern.test(artwork));
      drawings.push({...base, kind: match?.[1] ?? "box", name: match?.[2] ?? artwork.replace(/^Artwork-/, "").replace(/Template$/, "").replace(/-/g, " ").slice(0, 40)});
    }
  }
  return drawings;
}
