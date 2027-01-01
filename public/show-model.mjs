import {normalizeObject, normalizeRoom} from "./room-model.mjs";
import {normalizeTargets} from "./moving-head-geometry.mjs";
import {normalizeCablePlan} from "./cable-plan.mjs";
import {normalizeRoomLight} from "./room-light.mjs";
import {normalizeStreamDeck} from "./streamdeck-model.mjs";
import {keyboardProfile} from "./commands.mjs";
import {normalizeMusic} from "./music-model.mjs";
import {parseProgrammerCommand} from "./programmer-command.mjs";
import {normalizeProfile} from "./profile-model.mjs";
import {profileChannelHazard} from "./profile-controls.mjs";
import {bindDefinition, cleanChannelValues, defaultUniverses, normalizeFixtureDetails, normalizeUniverse, profileKey, profileMode} from "./patch-model.mjs";
import {normalizeEventLog} from "./event-log.mjs";
import {normalizeLumiWork} from "./lumi-work.mjs";
import {withPlanPhotos} from "./plan-photos.mjs";
import {cleanProjectName} from "./project-name.mjs";

export const channelNames = ["Dimmer", "Rot", "Grün", "Blau", "Pan", "Tilt", "Zoom", "Gobo", "Shutter"];
export const fixtureLimit = 256;
export const cueLimit = 32;
export const validNumber = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
const clamp = (value, max) => Math.min(max, Math.max(0, value));

export const deviceProfiles = {
  dimmer: {name: "Dimmer · 1 Kanal", offsets: [0, null, null, null]},
  rgb: {name: "RGB · 3 Kanäle", offsets: [null, 0, 1, 2]},
  dimmerRgb: {name: "Dimmer + RGB · 4 Kanäle", offsets: [0, 1, 2, 3]},
  rgbDimmer: {name: "RGB + Dimmer · 4 Kanäle", offsets: [3, 0, 1, 2]},
  moving: {name: "Moving Head · manuell", offsets: null},
  custom: {name: "Benutzerdefiniert", offsets: null}
};

export const effects = {pulse:"Pulsieren", breathe:"Sanftes Atmen", wave:"Doppelwelle", color:"Farbwechsel",
  goldblue:"Gold und Eisblau", circle:"Kreisbewegung", pendulum:"Seitliches Pendel", figureEight:"Achterbewegung"};
export const effectProperties = {pulse:"level", breathe:"level", wave:"level", color:"color", goldblue:"color",
  circle:"position", pendulum:"position", figureEight:"position"};
const numericProperties = {level: 100, pan: 100, tilt: 100, zoom: 100, gobo: 255, shutter: 255};
const discreteProperties = new Set(["gobo", "shutter"]);
const fadeFunctions = new Set(["dimmer", "red", "green", "blue", "white", "warm-white", "cold-white",
  "cool-white", "amber", "uv", "pan", "tilt", "zoom", "focus"]);
const defaults = {level: 0, color: "#ffffff", pan: 50, tilt: 50, zoom: 0, gobo: 0, shutter: 0, effect: null};
const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
const hexColor = channels => "#" + channels.map(value => Math.round(value).toString(16).padStart(2, "0")).join("");
const effectColors = ["#ff6d74", "#ffbd50", "#6ddd6d", "#63e5ff", "#9574ff", "#f169be"].map(color=>rgb(color).map(value=>value/255));
const goldBlueColors = [[1,.66,.23],[.28,.6,1]];
export const validShowId = value => typeof value === "string" && /^[a-z\d][a-z\d_-]{0,79}$/i.test(value);
export function macroCommands(text) {
  const steps=typeof text==="string" ? text.split(";").map(line=>line.trim()).filter(Boolean) : [];
  if (!steps.length || steps.length>24) throw Error("Makros benötigen 1 bis 24 Programmer-Befehle.");
  for (const step of steps) {
    if (!["select","values"].includes(parseProgrammerCommand(step).kind)) {
      throw Error("Makros unterstützen Geräteauswahl, Helligkeit, Farbe und Position.");
    }
  }
  return steps;
}
function identity(value) {
  return validShowId(value.id) ? {id:value.id,revision:Number.isSafeInteger(value.revision) && value.revision>0?value.revision:1} : {};
}

export function newLight() {
  return {...defaults};
}

/** Applies basic values (level, colour, pan …) to a look, including the profile channels of the fixture. */
export function changeLight(light, fixture, patch) {
  Object.assign(light, patch);
  for (const channel of profileMode(fixture)?.channels ?? []) {
    if (channel.ranges.length || channel.pixel) continue;
    const property = channel.function === "dimmer" ? "level" : channel.function;
    const colorIndex = ["red", "green", "blue"].indexOf(channel.function);
    const fraction = colorIndex >= 0 && patch.color ? parseInt(patch.color.slice(1 + colorIndex * 2, 3 + colorIndex * 2), 16) / 255
      : Number.isFinite(patch[property]) ? patch[property] / (["gobo", "shutter"].includes(property) ? 255 : 100) : null;
    if (fraction !== null) {
      light.values ||= {};
      const offset = (channel.min ?? 0) * (channel.fine ? 256 : 1);
      const high = (channel.max ?? 255) * (channel.fine ? 256 : 1) + (channel.fine ? 255 : 0);
      light.values[channel.id] = Math.round(offset + (high - offset) * fraction);
    }
  }
  return light;
}

export function normalizeLight(light) {
  if (!light || !validNumber(light.level, 100) || typeof light.color !== "string" || !/^#[\da-f]{6}$/i.test(light.color)) return null;
  const clean = newLight();
  const values = cleanChannelValues(light.values);
  if (Object.keys(values).length) clean.values = values;
  clean.color = light.color;
  for (const [property, max] of Object.entries(numericProperties)) {
    if (validNumber(light[property], max)) clean[property] = light[property];
  }
  const effect = light.effect;
  if (effect && Object.hasOwn(effects, effect.kind) && validNumber(effect.amount, 100) && validNumber(effect.bpm, 180) && effect.bpm >= 20) {
    clean.effect = {kind: effect.kind, amount: effect.amount, bpm: effect.bpm};
  }
  const pixels = light.pixelEffect;
  if (pixels?.kind === "chase" && validNumber(pixels.bpm, 180) && pixels.bpm >= 20 && validNumber(pixels.amount, 100)) {
    const observed = new Set();
    const drafts = Array.isArray(pixels.steps) ? pixels.steps : Array.isArray(pixels.channelIds) ? pixels.channelIds.map(id => [id]) : [];
    const steps = drafts.slice(0, 512).flatMap(draft => {
      if (!Array.isArray(draft)) return [];
      const step = draft.slice(0, 8).filter(id => typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(id) && !observed.has(id));
      for (const id of step) observed.add(id);
      return step.length ? [[...new Set(step)]] : [];
    });
    if (steps.length >= 2) clean.pixelEffect = {kind: "chase", bpm: pixels.bpm, amount: pixels.amount, steps};
  }
  return clean;
}

export function normalizeCues(cues, fixtureCount) {
  if (!Array.isArray(cues) || cues.length > cueLimit) return null;
  const clean = [];
  for (const cue of cues) {
    if (!cue || typeof cue.name !== "string" || !cue.name.trim() || cue.name.length > 32 || !validNumber(cue.fade, 30) ||
      !Array.isArray(cue.lights) || cue.lights.length !== fixtureCount) return null;
    const lights = cue.lights.map(normalizeLight);
    if (lights.some(light => !light)) return null;
    const tile = cue.tile;
    const appearance = tile && typeof tile === "object" ? {
      ...(Number.isInteger(tile.order) && tile.order >= 0 && tile.order < cueLimit ? {order:tile.order} : {}),
      ...(Number.isInteger(tile.span) && tile.span >= 1 && tile.span <= 3 ? {span:tile.span} : {}),
      ...(Number.isInteger(tile.height) && tile.height >= 64 && tile.height <= 180 ? {height:tile.height} : {}),
      ...(typeof tile.color === "string" && /^#[\da-f]{6}$/i.test(tile.color) ? {color:tile.color} : {}),
      ...(typeof tile.shortcut === "string" && /^[1-9]$/.test(tile.shortcut) ? {shortcut:tile.shortcut} : {})
    } : null;
    clean.push({name: cue.name, fade: cue.fade, lights,...identity(cue),...(appearance && Object.keys(appearance).length ? {tile:appearance} : {}),
      ...(cue.startup === true ? {startup:true} : {}),...(cue.shutdown === true ? {shutdown:true} : {})});
  }
  return clean;
}

export function normalizeChannels(channels) {
  return channelNames.map((_, index) => {
    const value = channels?.[index];
    return Number.isInteger(value) && value >= 1 && value <= 512 ? value : null;
  });
}

export function emptyChannels() {
  return normalizeChannels();
}

export function normalizeFixture(fixture) {
  if (!fixture || typeof fixture.id !== "string" || !/^[a-z0-9-]{1,48}$/i.test(fixture.id) ||
    typeof fixture.name !== "string" || !fixture.name.trim() || fixture.name.length > 40 ||
    !Object.hasOwn(deviceProfiles, fixture.profile)) return null;
  return withPlanPhotos({id: fixture.id, name: fixture.name, profile: fixture.profile, ...normalizeFixtureDetails(fixture),
    channels: normalizeChannels(fixture.channels), x: validNumber(fixture.x, 100) ? fixture.x : 50,
    y: validNumber(fixture.y, 100) ? fixture.y : 36}, fixture.photos);
}

export function legacyFixtures(patch = []) {
  return ["Spot links", "Wash links", "Wash rechts", "Spot rechts"].map((name, index) => {
    const channels = normalizeChannels(patch[index]);
    const hasColor = channels.slice(1, 4).some(Boolean);
    const profile = channels.some(Boolean) ? (hasColor ? (channels[0] ? "dimmerRgb" : "rgb") : "dimmer") : "dimmerRgb";
    return normalizeFixture({id: `legacy-${index + 1}`, name, profile, channels, x: [13, 37, 63, 87][index], y: 36});
  });
}

export function restoreProject(value, oldPatch) {
  if (!value || ![1, 2].includes(value.version) || typeof value.blackout !== "boolean" || !validNumber(value.master, 100)) return null;
  const fixtures = value.version === 1 ? legacyFixtures(oldPatch) : Array.isArray(value.fixtures) && value.fixtures.map(normalizeFixture);
  if (!fixtures || fixtures.length > fixtureLimit || fixtures.some(fixture => !fixture) || new Set(fixtures.map(fixture => fixture.id)).size !== fixtures.length) return null;
  const cues = normalizeCues(value.cues, fixtures.length);
  const lights = Array.isArray(value.lights) && value.lights.map(normalizeLight);
  if (!cues || !lights || lights.length !== fixtures.length || lights.some(light => !light) ||
    !Number.isInteger(value.active) || value.active < -1 || value.active >= cues.length) return null;
  const universes = Array.isArray(value.universes) ? value.universes.map(normalizeUniverse).filter(Boolean) : defaultUniverses();
  if (!universes.some(item => item.id === 1)) universes.unshift(...defaultUniverses());
  const catalogue = Object.create(null);
  for (const profile of Object.values(value.catalogue ?? {}).slice(0, fixtureLimit)) {
    try {
      const clean = normalizeProfile(profile);
      catalogue[profileKey(clean.id, clean.revision)] = clean;
    } catch { /* The other devices and scenes remain editable. */ }
  }
  for (const fixture of fixtures) {
    const ref = fixture.profileRef;
    if (ref) bindDefinition(fixture, catalogue[profileKey(ref.id, ref.revision)]);
  }
  const presets = (Array.isArray(value.presets) ? value.presets : []).slice(0, 64).flatMap(preset => {
    if (typeof preset?.name !== "string" || !preset.name.trim() || !["all", "level", "color", "position"].includes(preset.kind) || !preset.lights) return [];
    const looks = Object.fromEntries(fixtures.flatMap(fixture => {
      const light = normalizeLight(preset.lights[fixture.id]);
      return light ? [[fixture.id, light]] : [];
    }));
    return [{name: preset.name.trim().slice(0, 40), kind: preset.kind, lights: looks,...identity(preset)}];
  });
  const overlays = (Array.isArray(value.overlays) ? value.overlays : []).slice(0, 300)
    // Symbols of a newer version stay in the plan as a plain object with their name, place and size.
    .map(item => normalizeObject(item) ?? normalizeObject({...item, kind: "box"})).filter(Boolean);
  const aimTargets = normalizeTargets(value.aimTargets);
  const cablePlan = normalizeCablePlan(value.cablePlan);
  const projectName = cleanProjectName(value.projectName);
  // Who made the project; absent in projects from before 0.43.
  const createdBy = typeof value.createdBy === "string" ? value.createdBy.replace(/\s+/g," ").trim().slice(0,60) : "";
  const activeList=validShowId(value.cueListId) ? {cueListId:value.cueListId,
    cueListName:typeof value.cueListName==="string" && value.cueListName.trim().slice(0,60) || "Hauptliste",
    cueListRevision:Number.isSafeInteger(value.cueListRevision) && value.cueListRevision>0?value.cueListRevision:1} : {};
  const listIds=new Set([activeList.cueListId]);
  const cueLists=[];
  if (value.cueLists!==undefined && (!Array.isArray(value.cueLists) || value.cueLists.length>31)) return null;
  for (const list of value.cueLists || []) {
    if (!validShowId(list?.id) || listIds.has(list.id) || typeof list.name!=="string" || !list.name.trim()) return null;
    const listCues=normalizeCues(list.cues,fixtures.length);
    if (!listCues) return null;
    listIds.add(list.id);
    cueLists.push({...identity(list),name:list.name.trim().slice(0,60),cues:listCues});
  }
  const macros=[];
  if (value.macros!==undefined && (!Array.isArray(value.macros) || value.macros.length>64)) return null;
  for (const macro of value.macros || []) {
    if (!validShowId(macro?.id) || macros.some(item=>item.id===macro.id) || typeof macro.name!=="string" ||
        !macro.name.trim() || !Array.isArray(macro.steps) || macro.steps.some(step=>typeof step!=="string" || step.includes(";"))) return null;
    try {macros.push({...identity(macro),name:macro.name.trim().slice(0,60),steps:macroCommands(macro.steps.join(";"))});}
    catch {return null;}
  }
  let shortcutProfile;
  if (value.shortcutProfile) {
    try {
      shortcutProfile=keyboardProfile(value.shortcutProfile);
      shortcutProfile.bindings=Object.fromEntries(Object.keys(value.shortcutProfile.bindings).map(command=>[command,shortcutProfile.bindings[command]]));
    }
    catch {return null;}
  }
  return {version: 2, fixtures, lights, cues, active: value.active, master: value.master, blackout: value.blackout,
    ...(validShowId(value.showId) ? {showId:value.showId} : {}),...activeList,cueLists,macros,
    ...(shortcutProfile ? {shortcutProfile} : {}),
    ...(value.musicShow!==undefined ? {musicShow:normalizeMusic(value.musicShow)} : {}),
    ...(projectName ? {projectName} : {}),...(createdBy ? {createdBy} : {}),...(value.locked===true ? {locked:true} : {}),...(value.eventLog ? {eventLog:normalizeEventLog(value.eventLog)} : {}),
    ...(value.lumiWork ? {lumiWork:normalizeLumiWork(value.lumiWork)} : {}),
    ...(value.lightkey?.format===1 && typeof value.lightkey==="object" && !Array.isArray(value.lightkey) ? {lightkey:value.lightkey} : {}),
    ...(value.streamDeck?.version===1 ? {streamDeck:normalizeStreamDeck(value.streamDeck)} : {}),
    ...(value.room ? {room: normalizeRoom(value.room)} : {}),
    ...(aimTargets.length ? {aimTargets} : {}),
    ...(cablePlan ? {cablePlan} : {}),
    ...(value.roomLight ? {roomLight: normalizeRoomLight(value.roomLight)} : {}),
    universes: [...new Map(universes.map(item => [item.id, item])).values()], catalogue, presets, overlays};
}

export function supports(fixture, property) {
  const mode = profileMode(fixture);
  if (mode) {
    const names = new Set(mode.channels.flatMap(channel => [channel.function, ...channel.ranges.map(range => range.function)]));
    if (property === "position") return names.has("pan") && names.has("tilt");
    if (property === "level") return names.has("dimmer") || ["red", "green", "blue"].every(key => names.has(key));
    if (property === "color") return ["red", "green", "blue"].every(key => names.has(key));
    return names.has(property);
  }
  if (["pan", "tilt", "position", "zoom", "gobo", "shutter"].includes(property) &&
    !["moving", "custom"].includes(fixture.profile)) return false;
  if (property === "color" && fixture.profile === "dimmer") return false;
  const hasPatch = fixture.channels.some(channel => channel !== null);
  const rgb = fixture.channels.slice(1, 4).every(Boolean);
  const shown = {
    level: Boolean(fixture.channels[0]) || rgb,
    color: rgb, pan: Boolean(fixture.channels[4]), tilt: Boolean(fixture.channels[5]),
    zoom: Boolean(fixture.channels[6]), gobo: Boolean(fixture.channels[7]), shutter: Boolean(fixture.channels[8])
  };
  if (!hasPatch) {
    shown.level = true;
    shown.color = ["rgb", "dimmerRgb", "rgbDimmer", "moving"].includes(fixture.profile);
    shown.pan = fixture.profile === "moving";
    shown.tilt = fixture.profile === "moving";
  }
  if (property === "position") return shown.pan && shown.tilt;
  return Boolean(shown[property]);
}

export function sampleEffect(effect,cycle,colors = effectColors) {
  const angle=cycle*2*Math.PI;
  const amount=(effect?.amount ?? 0)/100;
  let gain=1, color=null, movement=null;
  switch (effect?.kind) {
    case "pulse": gain=1-amount*(1-Math.sin(angle))/2; break;
    case "breathe": gain=1-amount*(.2+.65*((1-Math.cos(angle/4))/2)**2); break;
    case "wave": gain=1-amount*(.18*(1-Math.cos(angle))+.12*(1-Math.cos(2*angle))); break;
    case "color": {
      const step=(cycle-Math.floor(cycle))*colors.length;
      const before=Math.floor(step);
      color=colors[before].map((value,index)=>value+(colors[(before+1)%colors.length][index]-value)*(step-before));
      break;
    }
    case "goldblue": {
      const position=(1-Math.cos(angle/4))/2;
      color=goldBlueColors[0].map((value,index)=>value+(goldBlueColors[1][index]-value)*position);
      break;
    }
    case "circle": movement=[Math.cos(angle)*.35,Math.sin(angle)*.25]; break;
    case "pendulum": movement=[Math.sin(angle/2)*.24,0]; break;
    case "figureEight": movement=[Math.sin(angle/2)*.27,Math.sin(angle)*.14]; break;
  }
  return {gain,color,movement,amount};
}

export function sampleLight(light, fixture, elapsed, index = 0) {
  const effect=light.effect;
  if (!effect || !supports(fixture,effectProperties[effect.kind])) return light;
  const {gain,color,movement,amount}=sampleEffect(effect,elapsed*effect.bpm/60+index*.13);
  if (color) return {...light,color:hexColor(rgb(light.color).map((value,index)=>value*(1-amount)+color[index]*255*amount))};
  if (movement) return {...light,pan:clamp(light.pan+movement[0]*amount*100,100),tilt:clamp(light.tilt+movement[1]*amount*100,100)};
  return {...light,level:light.level*gain};
}

export function interpolateLights(from, to, elapsed, fixtures = []) {
  const progress = clamp(elapsed, 1);
  return from.map((light, index) => {
    const target = to[index];
    const startColor = rgb(light.color);
    const endColor = rgb(target.color);
    const color = hexColor(startColor.map((value, channel) => value + (endColor[channel] - value) * progress));
    const traits = Object.keys(numericProperties).map(key => [key, discreteProperties.has(key)
      ? (progress === 1 ? target[key] : light[key])
      : light[key] + (target[key] - light[key]) * progress]);
    const mode = profileMode(fixtures[index] ?? {});
    const values = cleanChannelValues(progress === 1 ? target.values : light.values);
    for (const channel of mode?.channels ?? []) {
      if (!fadeFunctions.has(channel.function) || channel.ranges.length || profileChannelHazard(channel)) continue;
      const fine = channel.fine == null ? null : mode.channels.find(candidate => candidate.number === channel.fine);
      if (fine && (fine.ranges.length || profileChannelHazard(fine))) continue;
      const first = light.values?.[channel.id];
      const last = target.values?.[channel.id];
      if (!Number.isInteger(first) || !Number.isInteger(last) ||
          profileChannelHazard(channel, first) || profileChannelHazard(channel, last)) continue;
      values[channel.id] = Math.round(first + (last - first) * progress);
    }
    return {...Object.fromEntries(traits), color, effect: null, values};
  });
}

export function outputLevels(addresses, state, elapsed = 0, originalIndexes = [], frame = Array(512).fill(0)) {
  addresses.forEach(([dimmer, red, green, blue, pan, tilt, zoom, gobo, shutter], index) => {
    const fixture = state.fixtures[index];
    const light = sampleLight(state.lights[index], fixture, elapsed, originalIndexes[index] ?? index);
    const level = state.blackout ? 0 : light.level * state.master / 10000;
    if (dimmer) frame[dimmer - 1] = Math.round(level * 255);
    if (red && green && blue && supports(fixture, "color")) {
      const gain = state.blackout || state.master === 0 ? 0 : (dimmer ? 1 : level);
      const colors = rgb(light.color);
      [red, green, blue].forEach((channel, component) => { frame[channel - 1] = Math.round(colors[component] * gain); });
    }
    for (const [property, channel, value] of [["pan", pan, light.pan * 255 / 100], ["tilt", tilt, light.tilt * 255 / 100],
      ["zoom", zoom, light.zoom * 255 / 100], ["gobo", gobo, light.gobo], ["shutter", shutter, light.shutter]]) {
      if (channel && supports(fixture, property)) frame[channel - 1] = Math.round(value);
    }
  });
  return frame;
}

export function profileChannels(profile, start) {
  if (!Object.hasOwn(deviceProfiles, profile)) throw Error("Wähle ein Geräteprofil.");
  const {offsets} = deviceProfiles[profile];
  if (!offsets) throw Error("Trage die Kanäle für dieses Profil manuell ein.");
  if (!Number.isInteger(start) || start < 1 || start + Math.max(...offsets) > 512) {
    throw Error("Das Profil muss vollständig in das DMX-Universum passen.");
  }
  return offsets.map(offset => offset === null ? null : start + offset);
}

export function validatePatch(addresses, allowEmpty = false) {
  const occupied = new Set();
  for (const [dimmer, red, green, blue, ...extras] of addresses) {
    const colors = [red, green, blue].filter(value => value !== null);
    if (colors.length !== 0 && colors.length !== 3) throw Error("Trage für RGB-Geräte alle drei Farbkanäle ein.");
    for (const address of [dimmer, ...colors, ...extras]) {
      if (address === null) continue;
      if (!Number.isInteger(address) || address < 1 || address > 512) throw Error("DMX-Kanäle müssen zwischen 1 und 512 liegen.");
      if (occupied.has(address)) throw Error("DMX-Kanal " + address + " ist doppelt belegt.");
      occupied.add(address);
    }
  }
  if (!allowEmpty && occupied.size === 0) throw Error("Trage mindestens einen DMX-Kanal ein.");
  return addresses;
}

export function moveCue(state, cue, offset) {
  const from = state.cues.indexOf(cue);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= state.cues.length) return false;
  const active = state.cues[state.active];
  state.cues.splice(from, 1);
  state.cues.splice(to, 0, cue);
  state.active = state.cues.indexOf(active);
  return true;
}
