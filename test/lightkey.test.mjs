import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {test} from "node:test";
import {parseBinaryPlist, readLightkeyArchive, unpackLightkeyColor, parseGeometry} from "../public/lightkey-archive.mjs";
import {importLightkeyProject} from "../public/lightkey-import.mjs";
import {attachedGroups, createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {oscPattern} from "../public/lightkey-control.mjs";
import {normalizeProfile} from "../public/profile-model.mjs";
import {bindDefinition, profileMode, validateRig} from "../public/patch-model.mjs";
import {assertSafeProfiles, outputUniverseLevels} from "../public/universe-output.mjs";
import {newLight, restoreProject} from "../public/show-model.mjs";

const require = createRequire(import.meta.url);
const {parsePacket} = require("../lib/lightkey-osc.cjs");
const demo = readFileSync(new URL("./fixtures/demo.lightkeyproj", import.meta.url));
const ids = {red: "90000000-0000-4000-8000-000000000001", blue: "90000000-0000-4000-8000-000000000002",
  mover: "90000000-0000-4000-8000-000000000003", chase: "90000000-0000-4000-8000-000000000004"};
const par1 = "A0000000-0000-4000-8000-000000000001";

function load() {
  const result = importLightkeyProject(demo, {fileName: "demo.lightkeyproj"});
  const profiles = Object.fromEntries(result.profiles.map(profile => [profile.id, normalizeProfile(profile)]));
  for (const fixture of result.fixtures) bindDefinition(fixture, profiles[fixture.profileRef.id]);
  return result;
}

test("liest binäre Property-Lists und NSKeyedArchiver", () => {
  const archive = readLightkeyArchive(demo);
  assert.equal(archive.top.appVersion, "5.9.1");
  assert.equal(archive.classes.LXCue, 4);
  const fixture = archive.top.universes[0].fixtures[0];
  assert.equal(fixture.universe, archive.top.universes[0], "Zyklen bleiben als Verweise erhalten");
  assert.throws(() => parseBinaryPlist(new TextEncoder().encode("kein plist")), /binäre Property-List/);
  assert.deepEqual(unpackLightkeyColor(0xffffn << 32n), {r: 1, g: 0, b: 0}, "Rot liegt in Bit 32–47");
  assert.deepEqual(parseGeometry("{{10, 20}, {100, 36}}"), {x: 10, y: 20, width: 100, height: 36});
});

test("übernimmt Geräte, Profile und Programmierung vollständig", () => {
  const result = load();
  assert.deepEqual(result.report.counts, {profiles: 3, fixtures: 4, universes: 1, presets: 7, sequences: 1, cues: 4, pages: 1,
    bindings: 2, effects: 1, stagePositions: 4, drawings: 0});
  assert.deepEqual(result.fixtures.map(fixture => [fixture.name, fixture.start, fixture.universe]), [["PAR L", 1, 1], ["PAR R", 6, 1], ["MH 1", 20, 1], ["Hazer", 40, 1]]);
  assert.doesNotThrow(() => assertSafeProfiles(result.fixtures), "Lichtregie-Sicherheitsprüfung akzeptiert die Profile");
  const mover = profileMode(result.fixtures[2]);
  assert.deepEqual(mover.channels.map(channel => channel.function), ["pan", "pan-fine", "tilt", "tilt-fine", "pan-tilt-speed", "dimmer", "shutter", "red", "green", "blue", "zoom"]);
  assert.equal(mover.channels[0].fine, 2);
  const hazer = result.lightkey.fixtures["C0000000-0000-4000-8000-000000000001"].map.custom;
  assert.equal(hazer["custom--33333333-3333-4333-8333-333333333333--0--0"].channel, "channel-1", "Lightkey zählt eigene Kanäle sortiert nach Kanal");
  const cue = result.lightkey.cues[ids.mover];
  assert.deepEqual({fadeIn: cue.fadeIn, fadeOut: cue.fadeOut, hold: cue.hold, priority: cue.priority}, {fadeIn: 1, fadeOut: 2, hold: 4, priority: 3});
  const group = result.lightkey.palette[0];
  assert.equal(group.exclusive, true);
  const page = result.lightkey.pages[0];
  const frame = page.items.find(item => item.kind === "frame");
  assert.deepEqual(frame.members.length, 2);
  assert.deepEqual(frame.modifiers, {fadeTime: 1, intensity: 1, speed: 1});
  assert.equal(page.items.find(item => item.cue === ids.blue).behavior, "flash");
  assert.equal(result.lightkey.bindings[0].trigger.note, 36);
  assert.equal(result.lightkey.presets["E0000000-0000-4000-8000-000000000007"].effects[0].parameters, "AQJvcGFxdWU=", "Effektdaten bleiben erhalten");
});

test("spielt Cues mit Priorität, Überblendung, Haltezeit und LTP", () => {
  const result = load();
  let now = 0;
  const engine = createLightkeyEngine(result.lightkey, {now: () => now});
  const level = () => engine.lights(engine.output(), result.fixtures, profileMode)[0].values;
  engine.startup();
  assert.equal(engine.cueActive(ids.red), true, "Startcue läuft");
  assert.deepEqual(level(), {"channel-1": 255, "channel-2": 255, "channel-3": 0, "channel-4": 0, "channel-5": 0});
  const button = result.lightkey.pages[0].items.find(item => item.cue === ids.blue).id;
  engine.setCue(ids.blue, true, {source: button});
  assert.equal(level()["channel-1"], 128, "höhere Priorität setzt sich durch");
  engine.setCue(ids.blue, false, {source: button});
  assert.equal(level()["channel-1"], 255, "ohne Ausblendzeit sofort zurück");
  engine.setCue(ids.mover, true);
  now = .5;
  const half = engine.lights(engine.output(), result.fixtures, profileMode)[2].values["channel-6"];
  assert.ok(half > 100 && half < 155, `Einblendung bei halber Zeit: ${half}`);
  now = 6.1;
  engine.output();
  now = 9;
  engine.output();
  assert.equal(engine.cueActive(ids.mover), false, "Haltezeit beendet den Cue");
});

test("Preset-Gruppen schließen sich gegenseitig aus, Sequenzen laufen weiter", () => {
  const result = load();
  let now = 0;
  const engine = createLightkeyEngine(result.lightkey, {now: () => now});
  engine.setPreset("E0000000-0000-4000-8000-000000000003", true);
  engine.setPreset("E0000000-0000-4000-8000-000000000001", true);
  engine.setPreset("E0000000-0000-4000-8000-000000000002", true);
  assert.equal(engine.presetActive("E0000000-0000-4000-8000-000000000001"), false);
  assert.deepEqual(engine.output().values[par1].color, [0, 0, 1]);
  engine.setPreset("E0000000-0000-4000-8000-000000000002", false);
  engine.setSequence("F0000000-0000-4000-8000-000000000002", true);
  assert.deepEqual(engine.output().values[par1].color, [1, 0, 0]);
  now = 1.25;
  const fading = engine.output().values[par1].color;
  assert.ok(fading[0] < 1 && fading[2] > 0, "Überblendung zwischen den Schritten");
  now = 2;
  assert.deepEqual(engine.output().values[par1].color.map(Math.round), [0, 0, 1]);
});

test("Frames schalten vor und zurück, Modifier skalieren Dimmer und Fade", () => {
  const result = load();
  const engine = createLightkeyEngine(result.lightkey, {now: () => 0});
  const frame = result.lightkey.pages[0].items.find(item => item.kind === "frame");
  engine.frameStep(frame.id, 1);
  assert.equal(engine.cueActive(ids.red), true);
  engine.frameStep(frame.id, 1);
  assert.equal(engine.cueActive(ids.red), false);
  assert.equal(engine.cueActive(ids.blue), true);
  engine.setFrameModifier(frame.id, "intensity", .5);
  assert.equal(engine.output().values[par1].intensity, .25);
  assert.deepEqual(attachedGroups({items: [{kind: "button", id: "a", rect: {x: 0, y: 0, width: 10, height: 10}},
    {kind: "button", id: "b", rect: {x: 10, y: 0, width: 10, height: 10}}, {kind: "button", id: "c", rect: {x: 40, y: 0, width: 10, height: 10}}]}), [["a", "b"]]);
});

test("Blind-Modus hält die Bühne, Freeze friert ein", () => {
  const result = load();
  let now = 0;
  const engine = createLightkeyEngine(result.lightkey, {now: () => now});
  engine.setPreset("E0000000-0000-4000-8000-000000000003", true);
  engine.setBlind("enter");
  engine.setPreset("E0000000-0000-4000-8000-000000000004", true);
  assert.equal(engine.output().values[par1].intensity, 1, "Bühne unverändert");
  assert.equal(engine.preview().values[par1].intensity, .5, "Vorschau zeigt die Änderung");
  engine.setBlind("cancel");
  assert.equal(engine.preview().values[par1].intensity, 1);
  engine.setFreeze(true);
  engine.setPreset("E0000000-0000-4000-8000-000000000004", true);
  assert.equal(engine.output().values[par1].intensity, 1);
});

test("Ausgabe läuft durch die sichere Lichtregie-DMX-Pipeline", () => {
  const result = load();
  const engine = createLightkeyEngine(result.lightkey, {now: () => 0});
  engine.setCue(ids.red, true, {fade: 0});
  engine.setPreset("E0000000-0000-4000-8000-000000000006", true);
  const lights = engine.lights(engine.output(), result.fixtures, profileMode).map(light => ({...newLight(), values: light.values}));
  const frames = outputUniverseLevels({fixtures: result.fixtures, lights, universes: [{id: 1, name: "U1", kind: "virtual"}], master: 100, blackout: false});
  assert.deepEqual(frames[1].slice(0, 5), [255, 255, 0, 0, 0]);
  assert.deepEqual(frames[1].slice(39, 41), [128, 191], "Haze hoch, Lüfter 75 %");
});

test("Lightkey-Daten bleiben im Projekt gespeichert", () => {
  const result = load();
  const project = restoreProject({version: 2, fixtures: [], lights: [], cues: [], active: -1, master: 100, blackout: false, lightkey: result.lightkey});
  assert.equal(project.lightkey.cues[ids.red].name, "Rot voll");
});

test("Physische Ausgabe bleibt auf den zugeordneten Universen und überspringt ungepatchte Profile", () => {
  const {fixtures} = load();
  const unsafeDefinition = normalizeProfile({id: "test-strobe", manufacturer: "Test", model: "Strobe", type: "strobe",
    modes: [{id: "one", name: "1 Kanal", footprint: 1, channels: [{id: "strobe", number: 1, name: "Strobe", function: "strobe"}]}]});
  const hazard = bindDefinition({id: "unassigned-output", name: "Strobe", universe: 2, start: 100,
    channels: [], profileRef: {id: unsafeDefinition.id, revision: 1, modeId: "one"}}, unsafeDefinition);
  const unpatched = bindDefinition({...hazard, id: "unpatched", universe: 1, start: null}, unsafeDefinition);
  const all = [...fixtures, hazard, unpatched];
  const state = {fixtures: all, lights: all.map(() => newLight()), master: 100, blackout: true,
    universes: [{id: 1, kind: "artnet"}, {id: 2, kind: "virtual"}]};
  assert.deepEqual(Object.keys(outputUniverseLevels(state, 0, null, null, null, new Set([1]))), ["1"]);
  assert.throws(() => outputUniverseLevels(state), /sicheren Standardwert/);
});

test("OSC-Adressen wie Lightkey", () => {
  assert.ok(oscPattern("Rot_*").test("Rot_voll"));
  assert.ok(oscPattern("{Rot,Blau}_voll").test("Blau_voll"));
  assert.ok(!oscPattern("[!R]ot").test("Rot"));
  const encode = (address, tags, ...values) => {
    const pad = text => { const buffer = Buffer.from(text + "\0"); return Buffer.concat([buffer, Buffer.alloc((4 - buffer.length % 4) % 4)]); };
    const args = values.map(value => { const buffer = Buffer.alloc(4); buffer.writeFloatBE(value); return buffer; });
    return Buffer.concat([pad(address), pad(tags), ...args]);
  };
  assert.deepEqual(parsePacket(encode("/output/master", ",f", .5)), [{address: "/output/master", args: [.5]}]);
  assert.deepEqual(parsePacket(encode("/system/shutdown", ",")), [], "nur Lightkey-Adressbereiche");
});

test("Lightkey-Bühnenzeichnung wird zu Raumobjekten (Texte, Linien, Bögen, Flächen, Bilder)", async () => {
  const {readFileSync} = await import("node:fs");
  const bytes = new Uint8Array(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
  const result = importLightkeyProject(bytes, {fileName: "PGB-Gottesdienst.lightkeyproj"});
  assert.equal(result.report.counts.drawings, 23);
  assert.ok(result.overlays.some(item => item.kind === "text" && item.text === "Ambienten Leuchten"));
  assert.equal(result.overlays.filter(item => item.kind === "line").length, 12);
  assert.ok(result.overlays.every(item => item.a || (item.x >= 0 && item.x + item.width <= 100.001)));
  assert.ok(result.fixtures.every(item => item.x >= 0 && item.x <= 100 && item.y >= 0 && item.y <= 100));
});

test("Gespeicherte LED Pots erhalten nur die belegten sicheren Bereiche aus dem Handbuch", () => {
  const bytes = readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url));
  const imported = importLightkeyProject(bytes);
  const original = imported.profiles.find(profile => profile.id === "lightkey-fun-generation-led-pot-12x1w-rgbw-259322fe");
  const fixtures = imported.fixtures.filter(fixture => fixture.profileRef.id === original.id && fixture.start !== null);
  assert.ok(fixtures.some(fixture => fixture.name === "P6" && fixture.start === 8));
  const lights = fixtures.map(() => ({...newLight(), values: {
    "channel-1": 255, "channel-2": 127, "channel-6": 20, "channel-7": 255, "channel-8": 255
  }}));
  const show = restoreProject({version: 2, master: 100, blackout: false, active: -1, cues: [], fixtures, lights,
    catalogue: {[original.id + ":1"]: original}, universes: imported.universes});
  const first = show.fixtures.find(fixture => fixture.name === "P6");
  const {channels} = profileMode(first);
  assert.equal(first.profileRef.modeId, "mode-3");
  assert.equal(channels[5].ranges.find(range => range.min === 0).function, "no-function");
  assert.equal(channels[5].ranges.find(range => range.min === 17).function, "mode-switch");
  assert.equal(channels[6].ranges.find(range => range.min === 16).function, "effect");
  assert.ok(first.definition.sources.some(source => source.id === "thomann-led-pot-v6" && source.page === "34–36"));
  assert.deepEqual(normalizeProfile(first.definition), first.definition);
  assert.doesNotThrow(() => assertSafeProfiles(show.fixtures));
  assert.deepEqual(outputUniverseLevels(show)[1].slice(7, 15), [255, 127, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(outputUniverseLevels({...show, blackout: true})[1].slice(7, 15), Array(8).fill(0));
  const other = normalizeProfile({...original, id: "other-led-pot"});
  assert.throws(() => assertSafeProfiles([bindDefinition({...first}, other)]), /sicheren Standardwert/);
});

test("MH2 verwendet in beiden ZX-Modi den dokumentierten Reset-Ruhezustand", () => {
  const project = importLightkeyProject(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
  const original = project.profiles.find(profile => profile.model === "MW19x15ZX");
  const profile = normalizeProfile(original);
  const fixture = project.fixtures.find(item => item.name === "MH2");
  for (const mode of profile.modes) {
    const patched = bindDefinition({...fixture, profileRef: {...fixture.profileRef, modeId: mode.id}}, profile);
    assert.doesNotThrow(() => assertSafeProfiles([patched]));
    const speed = mode.footprint - 2;
    const auto = mode.footprint - 3;
    const look = {...newLight(), values: {
      [`channel-${mode.footprint}`]: 255, [`channel-${auto}`]: 255, [`channel-${speed}`]: 80, "channel-6": 50, "channel-7": 99
    }};
    const frames = outputUniverseLevels({fixtures: [patched], lights: [look], universes: project.universes, master: 100, blackout: false});
    const frame = frames[patched.universe].slice(patched.start - 1, patched.start - 1 + mode.footprint);
    assert.deepEqual(frame.slice(-4), [0, 80, 0, 0]);
    assert.deepEqual(frame.slice(5, 7), [0, 0]);
  }
  assert.deepEqual(normalizeProfile(profile), profile);
  assert.ok(profile.sources.some(source => source.id === "algam-mw19x15zx-2026"));
});

test("MH1 verwendet in beiden Modi den dokumentierten Reset-Ruhezustand", () => {
  const project = importLightkeyProject(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
  const original = project.profiles.find(profile => profile.model === "MW19x15Z");
  const profile = normalizeProfile(original);
  const fixture = project.fixtures.find(item => item.name === "MH1");
  assert.deepEqual(profile.modes.map(mode => mode.footprint), [23, 15]);
  for (const mode of profile.modes) {
    const patched = bindDefinition({...fixture, profileRef: {...fixture.profileRef, modeId: mode.id}}, profile);
    assert.doesNotThrow(() => assertSafeProfiles([patched]));
    const last = mode.footprint;
    for (const macro of [35, 150, 245]) {
      const look = {...newLight(), values: {"channel-7": 200, "channel-8": 100,
        [`channel-${last - 2}`]: macro, [`channel-${last - 1}`]: 80, [`channel-${last}`]: 255}};
      const frame = outputUniverseLevels({fixtures: [patched], lights: [look], universes: project.universes, master: 100, blackout: false})[1]
        .slice(patched.start - 1, patched.start - 1 + last);
      assert.deepEqual(frame.slice(6, 8), [200, 0]);
      assert.deepEqual(frame.slice(-3), [0, 80, 0]);
    }
  }
  // A project saved with the old import is corrected when it is opened.
  const show = restoreProject({version: 2, master: 100, blackout: false, active: -1, cues: [], fixtures: [fixture],
    lights: [newLight()], catalogue: {[original.id + ":1"]: original}, universes: project.universes});
  assert.doesNotThrow(() => assertSafeProfiles(show.fixtures));
  assert.deepEqual(normalizeProfile(profile), profile);
  assert.ok(profile.sources.some(source => source.id === "algam-mw19x15z"));
  const other = normalizeProfile({...original, id: "other-mw19x15z"});
  assert.throws(() => assertSafeProfiles([bindDefinition({...fixture}, other)]), /sicheren Standardwert/);
});

test("Die Geräteprüfung im kompletten Universum lässt unbestätigte Kanäle weiterhin gesperrt", () => {
  const project = importLightkeyProject(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
  const profiles = new Map(project.profiles.map(profile => [profile.id, normalizeProfile(profile)]));
  const active = project.fixtures.filter(fixture => fixture.universe === 1 && fixture.start !== null).map(fixture =>
    bindDefinition(fixture, profiles.get(fixture.profileRef.id)));
  const blocked = active.filter(fixture => {
    try { assertSafeProfiles([fixture]); return false; }
    catch { return true; }
  });
  assert.deepEqual(blocked.map(fixture => fixture.name).sort(), ["B1", "B2", "B3", "P21", "P24"]);
  const updated = active.map(fixture => {
    if (!blocked.includes(fixture)) return fixture;
    const footprint = fixture.name.startsWith("B") ? 3 : 4;
    const mode = fixture.definition.modes.find(candidate => candidate.footprint === footprint);
    const alternate = bindDefinition({...fixture, profileRef: {...fixture.profileRef, modeId: mode.id}}, fixture.definition);
    assert.equal(alternate.start, fixture.start);
    return alternate;
  });
  assert.doesNotThrow(() => validateRig(updated, project.universes));
  assert.doesNotThrow(() => assertSafeProfiles(updated));
});

test("das Bühnenbild für alte Kopien des Gottesdienst-Projekts entspricht der Lightkey-Datei", async () => {
  const {readStage} = await import("../public/lightkey-import.mjs"), {items, drawings, box} = readStage(new Uint8Array(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj", import.meta.url))));
  assert.deepEqual(JSON.parse(readFileSync(new URL("../public/service-stage.json", import.meta.url), "utf8")), JSON.parse(JSON.stringify({items, drawings, box})));
});
