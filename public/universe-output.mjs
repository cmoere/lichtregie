import {profileChannelHazard} from "./profile-controls.mjs";
import {bindDefinition, normalizeUniverse, profileKey, profileMode, validateRig} from "./patch-model.mjs";
import {normalizeProfile} from "./profile-model.mjs";
import {outputLevels, sampleEffect} from "./show-model.mjs";
import {roomLightFactor} from "./room-light.mjs";

const colorFunctions = new Set(["red", "green", "blue", "white", "warm-white", "cold-white", "cool-white", "amber", "uv", "lime", "cyan", "mint", "indigo"]);
const palette = [[1, .12, .05], [1, .58, .08], [.1, .85, .12], [.12, .7, 1], [.28, .12, 1], [1, .12, .62]];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const hasDarkness = channel => channel.function === "dimmer" || channel.function === "shutter";
const safetyFixtureTypes = new Set(["emergency-light", "exit-light", "safety-light", "exit-sign", "escape-route-light"]);
const prohibitedFunction = /^(?:laser|confetti|streamer|flame|pyro(?:technics)?|co2|compressed-gas|spark|cold-spark|hoist|winch)(?:$|-)/;

export function assertShowFixture(fixture) {
  const type = fixture.definition?.type;
  if (safetyFixtureTypes.has(type)) {
    throw Error(`„${fixture.name}“ ist als Sicherheitsbeleuchtung dokumentiert und darf nicht in der Showausgabe liegen.`);
  }
  if (prohibitedFunction.test(type) || profileMode(fixture)?.channels.some(channel => prohibitedFunction.test(channel.function) ||
      channel.ranges.some(range => prohibitedFunction.test(range.function)))) {
    throw Error(`„${fixture.name}“ enthält einen Spezialeffekt und ist nur für die Dokumentation vorgesehen.`);
  }
}

function dangerousAt(channel, value) {
  return profileChannelHazard(channel, channel.fine ? value * 256 : value) !== null;
}

function safeByte(channel) {
  const isSafe = value => Number.isInteger(value) && !dangerousAt(channel, value);
  for (const value of [channel.default, channel.home]) {
    if (isSafe(value)) return value;
  }
  const ranges = channel.ranges ?? [];
  const idle = ranges.find(range => ["no-function", "none", "idle"].includes(range.function) && isSafe(range.min));
  if (idle) return idle.min;
  const first = channel.min ?? 0;
  if (isSafe(first)) return first;
  return ranges.find(range => isSafe(range.min))?.min ?? null;
}

export function assertSafeProfiles(fixtures) {
  for (const fixture of fixtures) {
    assertShowFixture(fixture);
    if (!fixture.profileRef) continue;
    const mode = profileMode(fixture);
    if (!mode) throw Error("Das gespeicherte Profil von „" + fixture.name + "“ fehlt.");
    for (const channel of mode.channels) {
      if (safeByte(channel) === null) {
        throw Error("„" + fixture.name + "“ benötigt für „" + channel.name + "“ einen dokumentierten sicheren Standardwert.");
      }
      if (channel.blackout !== null && channel.blackout !== undefined && dangerousAt(channel, channel.blackout)) {
        throw Error("Der Blackout-Wert von „" + fixture.name + "“ würde „" + channel.name + "“ auslösen.");
      }
    }
  }
}

function scaleChannel(channel, value, max, gain, low, high) {
  const darkest = channel.blackout == null ? (channel.invert ? high : low) : channel.blackout * (max === 255 ? 1 : 257);
  return Math.round(darkest + (value - darkest) * gain);
}

function fixtureValues(frame, fixture, light, master, blackout, elapsed, test) {
  const mode = profileMode(fixture);
  if (!mode) throw Error(`Das gespeicherte Profil von „${fixture.name}“ fehlt.`);
  if (fixture.start === null) return;
  const coarse = new Map(mode.channels.filter(channel => channel.fine != null).map(channel => [channel.fine, channel]));
  const dimmers = new Set(mode.channels.filter(channel => channel.function === "dimmer" ||
    channel.ranges.some(range => range.function === "dimmer")).map(channel => channel.pixel || ""));
  const chase = light.pixelEffect;
  const chaseIndex = chase ? Math.floor(elapsed * chase.bpm / 60) % chase.steps.length : -1;
  const inactivePixels = new Set(chase?.steps.flatMap((step, index) => index === chaseIndex ? [] : step) ?? []);
  const effect = blackout || test ? null : light.effect;
  const cycle = effect ? elapsed * effect.bpm / 60 : 0;
  const {gain:effectGain,color,movement,amount} = sampleEffect(effect,cycle,palette);
  for (const channel of mode.channels) {
    if (coarse.has(channel.number)) continue;
    const fine = channel.fine == null ? null : mode.channels.find(candidate => candidate.number === channel.fine);
    const max = fine ? 65535 : 255;
    const from = (channel.min ?? 0) * (fine ? 256 : 1);
    const to = (channel.max ?? 255) * (fine ? 256 : 1) + (fine ? 255 : 0);
    const direct = test?.raw[channel.id];
    const raw = direct ?? light.values?.[channel.id];
    const coarseBaseline = safeByte(channel);
    const fineBaseline = fine ? safeByte(fine) : 0;
    if (coarseBaseline === null || fineBaseline === null) {
      throw Error(`„${fixture.name}“ benötigt für „${channel.name}“ einen dokumentierten sicheren Standardwert.`);
    }
    const baseline = coarseBaseline * (fine ? 256 : 1) + fineBaseline;
    const permitsTestCommand = Number.isInteger(direct) && test.allowed?.has(channel.id) &&
      profileChannelHazard(channel, direct) !== "undocumented";
    let value = Number.isInteger(raw) ? clamp(raw, from, to) : baseline;
    if (profileChannelHazard(channel, value) && !permitsTestCommand) value = baseline;
    if (blackout && channel.blackout != null && hasDarkness(channel)) {
      value = channel.blackout * (fine ? 257 : 1);
    } else if (direct == null) {
      if (Number.isInteger(raw) && channel.invert && !(channel.ranges?.length)) value = to - (value - from);
      const activeByte = fine ? value >> 8 : value;
      const segment = channel.ranges.find(range => range.min <= activeByte && range.max >= activeByte);
      const role = segment?.function || channel.function;
      const low = segment ? segment.min * (fine ? 256 : 1) : from;
      const high = segment ? segment.max * (fine ? 256 : 1) + (fine ? 255 : 0) : to;
      if (movement && ["pan", "tilt"].includes(role)) {
        const offset = movement[role==="pan" ? 0 : 1];
        value = clamp(value + offset * amount * (high - low), low, high);
      }
      const primary = ["red", "green", "blue"].indexOf(role);
      if (color && primary >= 0) {
        const target = low + (high - low) * color[primary];
        value += (target - value) * amount;
      }
      const chaseGain = inactivePixels.has(channel.id) ? 1 - chase.amount / 100 : 1;
      if (role === "dimmer") {
        const gain = blackout ? 0 : master / 100 * effectGain * chaseGain;
        value = scaleChannel(channel, value, max, gain, low, high);
      }
      if (colorFunctions.has(role)) {
        const gain = dimmers.has(channel.pixel || "") || dimmers.has("") ? 1 : master / 100 * effectGain;
        value = scaleChannel(channel, value, max, blackout ? 0 : gain * chaseGain, low, high);
      }
    }
    value = Math.round(clamp(value, 0, max));
    if (profileChannelHazard(channel, value) && !permitsTestCommand) value = baseline;
    if (fine && profileChannelHazard(fine, value & 255)) value = baseline;
    frame[fixture.start + channel.number - 2] = fine ? value >> 8 : value;
    if (fine) frame[fixture.start + fine.number - 2] = value & 255;
  }
}

function groupMasters(fixtures, master, mix, roomLight) {
  const solo = mix?.solo;
  const shared = new Map();
  const values = fixtures.map(fixture=>{
    const groups = fixture.groups || [];
    const groupGain = groups.reduce((gain,group)=>Math.min(gain,mix?.flash.has(group)?100:mix?.levels.get(group) ?? 100),100);
    const gain = solo?.size && !groups.some(group=>solo.has(group)) ? 0 : master*groupGain/100*roomLightFactor(groups, roomLight);
    if (fixture.shared) {
      const key = fixture.universe+":"+fixture.channels.join(",");
      shared.set(key,Math.min(shared.get(key) ?? 100,gain));
    }
    return gain;
  });
  return values.map((gain,index)=>{
    const fixture = fixtures[index];
    return fixture.shared ? shared.get(fixture.universe+":"+fixture.channels.join(",")) : gain;
  });
}

export function identifyDimmer(fixture) {
  if (!fixture || fixture.shared) return null;
  if (!fixture.profileRef) {
    const address = fixture.channels[0];
    return address && ["dimmer", "dimmerRgb"].includes(fixture.profile) ? {address, low:0, high:255} : null;
  }
  if (fixture.start === null) return null;
  const mode = profileMode(fixture);
  const channel = mode?.channels.find(item => item.function === "dimmer" && !item.pixel && !item.ranges.length && !profileChannelHazard(item));
  if (!channel || /^(?:fog|hazer|fazer|low-fog|effect|strobe|relay-pack|switch-pack|laser|emergency-light|exit-light)$/.test(fixture.definition.type)) return null;
  const fine = channel.fine && mode.channels.find(item => item.number === channel.fine && !item.ranges.length && !profileChannelHazard(item));
  if (channel.fine && !fine) return null;
  const address = fixture.start + channel.number - 1;
  const top = fine ? 256 : 1;
  return {address, ...(fine ? {fineAddress:fixture.start + fine.number - 1} : {}),
    low:(channel.min ?? 0)*top, high:(channel.max ?? 255)*top + (fine ? 255 : 0), invert:channel.invert};
}

function identifyFrame(frame, fixture, master, strength) {
  const channel = identifyDimmer(fixture);
  if (!channel || strength <= 0 || master <= 0) return;
  const {address, fineAddress, low, high, invert} = channel;
  const scale = fineAddress ? 256 : 1;
  const previous = frame[address-1]*scale + (fineAddress ? frame[fineAddress-1] : 0);
  const target = invert ? high-(high-low)*master/500 : low+(high-low)*master/500;
  const value = Math.round(previous + (target-previous)*clamp(strength,0,1));
  frame[address-1] = Math.floor(value/scale);
  if (fineAddress) frame[fineAddress-1] = value % scale;
}

export function outputUniverseLevels(state, elapsed = 0, test = null, mix = null, identify = null, universeIds = null) {
  const frames = Object.fromEntries(state.universes.filter(universe => !universeIds || universeIds.has(universe.id))
    .map(universe => [universe.id, Array(512).fill(0)]));
  const affected = state.blackout ? null : test;
  const masters = (mix || state.roomLight?.active !== undefined) && groupMasters(state.fixtures,state.master,mix,state.roomLight);
  for (let index = 0; index < state.fixtures.length; index += 1) {
    const fixture = state.fixtures[index];
    const frame = frames[fixture.universe];
    if (!frame || (fixture.profileRef ? !Number.isInteger(fixture.start) : !fixture.channels.some(Number.isInteger))) continue;
    assertShowFixture(fixture);
    const inTest = affected?.id === fixture.id;
    const light = inTest ? affected.light : state.lights[index];
    const master = !inTest && masters ? masters[index] : state.master;
    if (fixture.profileRef) {
      fixtureValues(frame, fixture, light, master, state.blackout, elapsed, inTest ? affected : null);
    } else {
      outputLevels([fixture.channels], {...state, master, fixtures: [fixture], lights: [light]}, elapsed, [index], frame);
    }
    if (!state.blackout && !affected && identify?.id === fixture.id) identifyFrame(frame, fixture, master, identify.strength);
  }
  return frames;
}

export function previewUniverseLevels(state,elapsed=0) {
  const fixtures=[];
  const lights=[];
  const skipped=[];
  for (const [index,fixture] of state.fixtures.entries()) {
    try {assertSafeProfiles([fixture]);}
    catch(error) {skipped.push({id:fixture.id,message:error.message});continue;}
    fixtures.push(fixture);
    lights.push(state.lights[index]);
  }
  return {frames:outputUniverseLevels({...state,fixtures,lights},elapsed),skipped};
}

const incidentOffFunctions = /^(?:effect|fog|haze|fan|strobe|color-macro|gobo-shake|rotation)(?:$|-)/;

function incidentLevels(fixture, mode, values, field) {
  const known = new Set(mode.channels.map(channel => channel.fine).filter(number => number != null));
  const entries = mode.channels.filter(channel => !known.has(channel.number));
  if (!values || typeof values !== "object" || Array.isArray(values) || Object.keys(values).length !== entries.length) {
    throw Error(`„${fixture.name}“ benötigt vollständige, bestätigte Kanalwerte für ${field}.`);
  }
  const slots = new Array(mode.footprint);
  for (const channel of entries) {
    const raw = values[channel.id];
    const fine = channel.fine == null ? null : mode.channels.find(candidate => candidate.number === channel.fine);
    if (!Object.hasOwn(values, channel.id) || !Number.isInteger(raw) || profileChannelHazard(channel, raw) ||
        (fine && profileChannelHazard(fine, raw & 255))) {
      throw Error(`„${fixture.name}“ verwendet für ${field} einen unbekannten oder gesperrten Wert auf „${channel.name}“.`);
    }
    const coarse = fine ? raw >> 8 : raw;
    const range = channel.ranges.find(item => coarse >= item.min && coarse <= item.max);
    if (incidentOffFunctions.test(channel.function) || incidentOffFunctions.test(range?.function || "")) {
      if (range?.function !== "no-function") {
        throw Error(`„${fixture.name}“ benötigt für „${channel.name}“ einen dokumentierten Aus-Bereich.`);
      }
    }
    slots[channel.number - 1] = coarse;
    if (fine) slots[fine.number - 1] = raw & 255;
  }
  return slots;
}

export function incidentFixturePatch(fixtures) {
  return fixtures.map(({id, universe, start, profileRef, definition}) => ({
    id, universe, start,
    profile: profileRef && profileKey(profileRef.id, profileRef.revision),
    mode: profileRef?.modeId,
    footprint: profileMode({definition,profileRef})?.footprint
  }));
}

export function parseIncidentPlan(data, {logicals = []} = {}) {
  const version = data?.version;
  const approvedBy = typeof data?.approvedBy === "string" ? data.approvedBy.trim() : "";
  const approvedAt = typeof data?.approvedAt === "string" ? Date.parse(data.approvedAt) : Number.NaN;
  if (!Number.isSafeInteger(version) || version < 1 || !approvedBy || !Number.isFinite(approvedAt)) {
    throw Error("Der zusätzliche Notfallplan benötigt Version, verantwortliche Freigabe und Freigabezeitpunkt.");
  }
  if (!Array.isArray(data.outputs) || !data.outputs.length || !Array.isArray(data.fixtures) ||
      !data.fixtures.length || data.fixtures.length > 256) {
    throw Error("Der Notfallplan benötigt physische Ausgänge und freigegebene Veranstaltungsgeräte.");
  }
  const outputs = data.outputs.map(output => {
    const universe = normalizeUniverse({...output, id: output?.universe});
    if (!universe || universe.kind === "virtual") {
      throw Error("Der Notfallplan enthält einen ungültigen physischen Ausgang.");
    }
    const {id, name, ...destination} = universe;
    return {...destination, universe: id};
  });
  if (new Set(outputs.map(output => output.universe)).size !== outputs.length ||
      new Set(outputs.map(incidentDestination)).size !== outputs.length) {
    throw Error("Der Notfallplan enthält mehrfach belegte DMX-Ausgänge.");
  }
  const incidentFrames = Object.fromEntries(outputs.map(output => [output.universe, Array(512).fill(0)]));
  const neutralFrames = Object.fromEntries(outputs.map(output => [output.universe, Array(512).fill(0)]));
  const approvals = new Map(logicals.map(logical => [logical.id, logical]));
  const fixtures = [];
  for (const item of data.fixtures) {
    const id = item?.id;
    const logical = approvals.get(id);
    if (typeof id !== "string" || !id || logical?.classification !== "supplemental" || logical.approved !== true) {
      throw Error(`Für „${id || "Gerät ohne Kennung"}“ fehlt die Freigabe als zusätzliche Veranstaltungsbeleuchtung.`);
    }
    const definition = normalizeProfile(item.profile);
    const fixture = bindDefinition({id, name: definition.model, universe: item.universe, start: item.start,
      profileRef: {id: definition.id, revision: definition.revision, modeId: item.modeId}, channels: []}, definition);
    assertSafeProfiles([fixture]);
    const mode = profileMode(fixture);
    const {patch, verifiedValues} = logical;
    if (!Number.isInteger(fixture.start) || fixture.start < 1 || fixture.start + mode.footprint > 513 ||
        !Object.hasOwn(incidentFrames, fixture.universe) || patch?.start !== fixture.start || patch.universe !== fixture.universe ||
        patch.profile !== profileKey(definition.id, definition.revision) || patch.mode !== mode.id || patch.footprint !== mode.footprint) {
      throw Error(`„${fixture.name}“ hat keine passende freigegebene DMX-Zuordnung.`);
    }
    const incident = incidentLevels(fixture, mode, item.incident, "den Notfallzustand");
    const neutral = incidentLevels(fixture, mode, item.neutral, "die neutrale Übergangsszene");
    if (incident.some((value, index) => verifiedValues?.[index + 1] !== value)) {
      throw Error(`Die Notfallwerte für „${fixture.name}“ weichen von der dokumentierten Freigabe ab.`);
    }
    incident.forEach((value, index) => { incidentFrames[fixture.universe][fixture.start - 1 + index] = value; });
    neutral.forEach((value, index) => { neutralFrames[fixture.universe][fixture.start - 1 + index] = value; });
    fixtures.push(fixture);
  }
  const fixtureIds = fixtures.map(fixture => fixture.id);
  if (new Set(fixtureIds).size !== fixtures.length ||
      outputs.some(output => !fixtures.some(fixture => fixture.universe === output.universe))) {
    throw Error("Der Notfallplan benötigt eine eindeutige Gerätezuteilung für jeden Ausgang.");
  }
  validateRig(fixtures, outputs.map(output => ({id: output.universe})));
  return {version, approvedBy, approvedAt: new Date(approvedAt).toISOString(), outputs, fixtureIds,
    fixturePatch: incidentFixturePatch(fixtures), incidentFrames, neutralFrames};
}

function incidentDestination(output) {
  if (output.kind === "usb") {
    const path = /^com[1-9]\d*$/i.test(output.path) ? output.path.toUpperCase() : output.path;
    return `usb:${path}`;
  }
  return `${output.kind}:${output.host}:${output.address}`;
}

export function assertIncidentSession(plan, {outputs, fixturePatch}) {
  if (outputs.length !== plan.outputs.length || plan.outputs.some(expected => !outputs.some(actual =>
    actual.universe === expected.universe && incidentDestination(actual) === incidentDestination(expected) &&
    (expected.kind !== "usb" || (actual.profile === expected.profile && (!expected.identity || actual.identity === expected.identity)))))) {
    throw Error("Die aktiven physischen Ausgänge entsprechen dem freigegebenen Notfallplan nicht.");
  }
  if (!Array.isArray(fixturePatch) || fixturePatch.length !== plan.fixturePatch.length ||
      plan.fixturePatch.some(expected => !fixturePatch.some(actual => actual &&
        Object.keys(expected).every(key => actual[key] === expected[key])))) {
    throw Error("Der aktive Gerätepatch entspricht dem freigegebenen Notfallplan nicht.");
  }
}

// Session-only, explicitly armed. WLED brightness and power apply to the entire device.
export function followWled(config,{master,blackout}){
  const level=Number.isFinite(master) ? Math.round(config.brightness*clamp(master,0,100)/100) : 0;
  return {...config,on:Boolean(config.on && !blackout && level>0),brightness:Math.max(1,level)};
}

export function wledLink(send,failed) {
  let target=null, pending=null, sending=false, previous=null;
  function stop(){target=null;pending=null;previous=null;}
  async function flush(){
    if (sending || !pending) return;
    sending=true;
    const owner=target, command=pending;
    pending=null;
    try{await send(command);}
    catch(error){if(target===owner){stop();failed(error);}}
    finally{sending=false;if(pending)void flush();}
  }
  function update(state){
    if (!target)return;
    const command=followWled(target,state);
    if (previous?.on===command.on && (!command.on || previous.brightness===command.brightness)) return;
    previous=command;
    pending=command;
    void flush();
  }
  return {
    get active(){return Boolean(target);},get busy(){return sending;},
    start(config,state){stop();target={...config};update(state);},
    update,stop
  };
}
