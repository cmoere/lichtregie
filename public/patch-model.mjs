import {normalizeMount} from "./moving-head-geometry.mjs";

export const universeLimit = 64;
export const channelLimit = 512;

const ID = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

export function universeNumber(value) {
  return Number.isInteger(value) && value >= 1 && value <= universeLimit;
}

export function profileKey(id, revision) {
  return id + ":" + revision;
}

export function cleanText(value, length) {
  return typeof value === "string" ? value.trim().slice(0, length) : "";
}

export function cleanChannelValues(value) {
  const values = Object.create(null);
  if (!value || typeof value !== "object" || Array.isArray(value)) return values;
  for (const [id, raw] of Object.entries(value).slice(0, channelLimit)) {
    if (ID.test(id) && Number.isInteger(raw) && raw >= 0 && raw <= 65535) values[id] = raw;
  }
  return values;
}

export function normalizeMovementLimits(value) {
  const valid = ["pan","tilt"].flatMap(axis => {
    const bounds=value?.[axis];
    return Array.isArray(bounds) && bounds.length===2 && bounds.every(Number.isFinite) &&
      bounds[0]>=0 && bounds[1]<=100 && bounds[0]<=bounds[1] ? [[axis,[...bounds]]] : [];
  });
  return valid.length ? Object.fromEntries(valid) : undefined;
}

export function normalizeFixtureDetails(fixture) {
  const text = (name, length) => cleanText(fixture[name], length);
  const number = Number.isInteger(fixture.number) && fixture.number > 0 && fixture.number <= 99999 ? fixture.number : null;
  const rotation = Number.isFinite(fixture.rotation) ? (Math.round(fixture.rotation) % 360 + 360) % 360 : 0;
  const groups = Array.isArray(fixture.groups) ? [...new Set(fixture.groups.map(group => cleanText(group, 36)).filter(Boolean))].slice(0, 24) : [];
  const ref = fixture.profileRef;
  const profileRef = ref && typeof ref.id === "string" && typeof ref.modeId === "string" &&
    ID.test(ref.id) && ID.test(ref.modeId) && Number.isSafeInteger(ref.revision) && ref.revision >= 1
    ? {id: ref.id, revision: ref.revision, modeId: ref.modeId} : null;
  const start = Number.isInteger(fixture.start) && fixture.start >= 1 && fixture.start <= channelLimit ? fixture.start : null;
  const movementLimits = normalizeMovementLimits(fixture.movementLimits);
  const mount = normalizeMount(fixture.mount);
  const installedAsset=typeof fixture.installedAsset==="string" && ID.test(fixture.installedAsset) ? fixture.installedAsset : null;
  return {profileRef, start, universe: universeNumber(fixture.universe) ? fixture.universe : 1,
    shortName: text("shortName", 20), number, groups, location: text("location", 80), notes: text("notes", 240),
    rotation, shared: fixture.shared === true,...(installedAsset?{installedAsset}:{}),...(movementLimits?{movementLimits}:{}),
    // Mounting height in metres and tilt of the beam from straight down (degrees) for the 2D/3D room view.
    ...(Number.isFinite(fixture.z) && fixture.z > 0 && fixture.z <= 60 ? {z: Math.round(fixture.z * 100) / 100} : {}),
    ...(Number.isFinite(fixture.aim) && fixture.aim >= 0 && fixture.aim <= 180 ? {aim: Math.round(fixture.aim)} : {}),
    // Mounting (floor, truss …) and confirmed movement ranges; absent in older projects.
    ...(mount ? {mount} : {})};
}

export function defaultUniverses() {
  return [{id: 1, name: "Universum 1", kind: "virtual"}];
}

export function normalizeUniverse(item) {
  if (!item || !universeNumber(item.id) || !["virtual", "usb", "artnet", "sacn"].includes(item.kind)) return null;
  const name = cleanText(item.name, 50) || "Universum " + item.id;
  const universe = {id: item.id, name, kind: item.kind};
  if (item.kind === "usb") {
    const path = cleanText(item.path, 200);
    const valid = item.profile === "eurolite-direct" ? /^ftdi:[-\w.]{1,100}$/.test(path) : path && ["eurolite-mk2", "usb-dmx-pro"].includes(item.profile);
    if (!valid) return {id: item.id, name, kind: "virtual"};
    universe.path = path;
    universe.profile = item.profile;
    if (typeof item.identity === "string" && item.identity.length <= 256 && item.identity) universe.identity = item.identity;
  }
  if (item.kind === "artnet" || item.kind === "sacn") {
    const min = item.kind === "sacn" ? 1 : 0;
    const max = item.kind === "sacn" ? 63999 : 32767;
    if (item.kind === "sacn" && item.priority !== undefined) {
      if (!Number.isInteger(item.priority) || item.priority < 1 || item.priority > 200) return null;
      universe.priority=item.priority;
    }
    if (item.kind === "sacn" && item.multicast === true) {
      if (!Number.isInteger(item.address) || item.address < min || item.address > max) return null;
      return {...universe, multicast:true, address:item.address, host:"239.255."+(item.address>>8)+"."+(item.address&255)};
    }
    const parts = typeof item.host === "string" ? item.host.split(".") : [];
    if (parts.length !== 4 || parts.some(part => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255) ||
        Number(parts[0]) === 0 || Number(parts[0]) >= 224 ||
        !Number.isInteger(item.address) || item.address < min || item.address > max) return null;
    universe.host = parts.join(".");
    universe.address = item.address;
  }
  return universe;
}

export function profileMode(fixture) {
  const modes = fixture?.definition?.modes, id = fixture?.profileRef?.modeId;
  if (!id || !Array.isArray(modes)) return;
  return modes.find(mode => mode?.id === id && Number.isInteger(mode.footprint) && mode.footprint > 0 && mode.footprint <= 512);
}

export function bindDefinition(fixture, definition) {
  Object.defineProperty(fixture, "definition", {value: definition, configurable: true});
  return fixture;
}

export function occupied(fixture) {
  const mode = profileMode(fixture);
  if (mode && fixture.start !== null) {
    return Array.from({length: mode.footprint}, (_, offset) => fixture.start + offset);
  }
  return fixture.channels.filter(channel => channel !== null).sort((a, b) => a - b);
}

export function validateRig(fixtures, universes) {
  const ids = new Set(universes.map(universe => universe.id));
  const channels = new Map();
  for (const fixture of fixtures) {
    if (!ids.has(fixture.universe)) throw Error("Das Universum von „" + fixture.name + "“ fehlt.");
    const addresses = occupied(fixture);
    if (addresses.some(address => !Number.isInteger(address) || address < 1 || address > channelLimit)) {
      throw Error("„" + fixture.name + "“ überschreitet Kanal 512.");
    }
    if (new Set(addresses).size !== addresses.length) throw Error("„" + fixture.name + "“ belegt einen Kanal mehrfach.");
    const pattern = addresses.join(",");
    for (const address of addresses) {
      const key = fixture.universe + ":" + address;
      const previous = channels.get(key);
      if (previous && !(fixture.shared && previous.fixture.shared && pattern === previous.pattern)) {
        throw Error("Universum " + fixture.universe + ", Kanal " + address + ": „" + previous.fixture.name + "“ überschneidet sich mit „" + fixture.name + "“.");
      }
      channels.set(key, {fixture, pattern});
    }
  }
}

export function nextAddress(fixtures, universe, footprint, from = 1) {
  const busy = new Set(fixtures.filter(device => device.universe === universe).flatMap(occupied));
  for (let first = Math.max(1, from); first + footprint - 1 <= channelLimit; first += 1) {
    let count = 0;
    while (count < footprint && !busy.has(first + count)) count += 1;
    if (count === footprint) return first;
    first += count;
  }
  throw Error("In Universum " + universe + " fehlen " + footprint + " zusammenhängende freie Kanäle.");
}

export function moveFixture(fixture, universe, offset) {
  const result = {...fixture, universe};
  if (fixture.profileRef) {
    result.start = fixture.start + offset;
    bindDefinition(result, fixture.definition);
  } else {
    result.channels = result.channels.map(channel => channel === null ? null : channel + offset);
  }
  return result;
}

function valueDomain(channel, range = channel) {
  const scale = channel.fine == null ? 1 : 256;
  return [range.min * scale, range.max * scale + scale - 1];
}

function matchValue(source, target, value) {
  const oldRanges = source.ranges;
  const newRanges = target.ranges;
  let from = valueDomain(source);
  let to = valueDomain(target);
  if (oldRanges.length || newRanges.length) {
    const active = oldRanges.find(range => {
      const [min, max] = valueDomain(source, range);
      return min <= value && max >= value;
    });
    const matching = active && newRanges.filter(range => range.function === active.function && range.name === active.name);
    if (!matching || matching.length !== 1) return null;
    from = valueDomain(source, active);
    to = valueDomain(target, matching[0]);
  }
  if (value < from[0] || value > from[1]) return null;
  const ratio = from[1] > from[0] ? (value - from[0]) / (from[1] - from[0]) : 0;
  return Math.round(to[0] + (to[1] - to[0]) * ratio);
}

function migrationMap(oldMode,newMode) {
  const previous = oldMode.channels.filter(channel => !oldMode.channels.some(coarse => coarse.fine === channel.number));
  const next = newMode.channels.filter(channel => !newMode.channels.some(coarse => coarse.fine === channel.number));
  const channelMap = new Map();
  const used=new Set();
  // Reserve exact matches before migrating renamed channels. Never collapse
  // two independent dimmers into the same DMX channel.
  for (const by of ["id","name",null]) {
    const same=(a,b)=>a.function===b.function && a.pixel===b.pixel && (!by || (a[by] && a[by]===b[by]));
    for (const source of previous) {
      if (channelMap.has(source.id)) continue;
      const candidates=next.filter(target=>!used.has(target.id) && same(source,target));
      if (candidates.length!==1 || previous.some(other=>other!==source && !channelMap.has(other.id) && same(other,candidates[0]))) continue;
      const match=candidates[0];
      channelMap.set(source.id,{source,match});
      used.add(match.id);
    }
  }
  return {previous,next,channelMap};
}

export function previewMigration(oldMode,newMode,looks=[]) {
  const {previous,next,channelMap}=migrationMap(oldMode,newMode);
  const changes=previous.map(source=>({source,target:channelMap.get(source.id)?.match}));
  let lost=0,affected=0,effects=0;
  for (const light of looks.filter(Boolean)) {
    const before=lost;
    for (const [id,value] of Object.entries(light.values ?? {})) {
      const pair=channelMap.get(id);
      if (!pair || matchValue(pair.source,pair.match,value)===null) lost++;
    }
    if (before!==lost) affected++;
    if (light.pixelEffect?.steps.some(step=>step.some(id=>!channelMap.has(id)))) effects++;
  }
  return {changes,added:next.length-channelMap.size,lost,affected,effects};
}

export function migrateLook(light, oldMode, newMode) {
  if (!oldMode || !newMode) return {...light, values: {}};
  const {channelMap}=migrationMap(oldMode,newMode);
  const values = {};
  for (const [id, raw] of Object.entries(light.values ?? {})) {
    const pair = channelMap.get(id);
    if (!pair) continue;
    const updated = matchValue(pair.source, pair.match, raw);
    if (updated !== null) values[pair.match.id] = updated;
  }
  const migrated = {...light, values};
  if (light.pixelEffect) {
    const steps = light.pixelEffect.steps.map(step => step.map(id => channelMap.get(id)?.match.id).filter(Boolean))
      .filter(step => step.length);
    migrated.pixelEffect = steps.length >= 2 ? {...light.pixelEffect, steps} : null;
  }
  return migrated;
}

// Resolve only for this scan. Keep saved paths intact for portable/read-only projects.
export function assignedUsbPort(route, ports) {
  if (route.kind !== "usb" || !route.path) return;
  if (route.profile === "eurolite-direct") {
    return ports.find(port => port.direct && port.path === route.path);
  }
  const serial = ports.filter(port => !port.direct);
  if (!route.identity) {
    return serial.find(port => /^com\d+$/i.test(route.path)
      ? port.path.toUpperCase() === route.path.toUpperCase() : port.path === route.path);
  }
  const matches = serial.filter(port => port.identity === route.identity);
  if (matches.length !== 1) return;
  const port = matches[0];
  if (route.profile === "eurolite-mk2" && !port.mk2Candidate) return;
  if (port.path !== route.path && (route.identity.length >= 256 || !port.serialNumber ||
      !port.vendorId || !port.productId)) return;
  return port;
}

export function resolveUsbRoutes(routes, ports) {
  const claimed = new Set();
  return routes.map(route => {
    if (route.kind !== "usb") return route;
    const port = assignedUsbPort(route, ports);
    if (!port) throw Error(`Universum ${route.universe}: USB-Interface fehlt oder ist nicht eindeutig. Prüfe die DMX-Ausgabe.`);
    const key = /^com\d+$/i.test(port.path) ? port.path.toUpperCase() : port.path;
    if (claimed.has(key)) throw Error(`USB-Anschluss ${port.path} ist mehrfach zugeordnet.`);
    claimed.add(key);
    return {...route, path:port.path};
  });
}
