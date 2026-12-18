import assert from "node:assert/strict";
import {test} from "node:test";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {applyCurve, applyPgbEffect, fanPhase, fanValues, newEffect, normalizeEffect, pathPoint} from "../public/lightkey-effects.mjs";
import {cellMaps, mapFromMode} from "../public/lightkey-fixtures.mjs";

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} ≠ ${expected}`);

function program(extra = {}) {
  return {format: 1, fixtures: {A: {fixture: "fa", map: {intensity: "d", color: {red: "r", green: "g", blue: "b"}}},
    B: {fixture: "fb", map: {intensity: "d", color: {red: "r", green: "g", blue: "b"}}},
    BAR: {fixture: "bar", cells: 4, map: {intensity: "dim", color: {}}}},
  presets: {}, sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {bpm: 120}, ...extra};
}

test("Überblendkurven und Auffächern", () => {
  near(applyCurve("linear", .25), .25, "linear");
  near(applyCurve("s", .5), .5, "S-Kurve symmetrisch");
  assert.ok(applyCurve("fast", .25) > .25 && applyCurve("slow", .25) < .25);
  near(fanPhase({fan: 1, fanMode: "linear"}, 2, 4), .5, "gleichmäßig");
  near(fanPhase({fan: 1, fanMode: "mirror"}, 0, 4), fanPhase({fan: 1, fanMode: "mirror"}, 3, 4), "von der Mitte symmetrisch");
  near(fanPhase({fan: 1, fanMode: "linear", blocks: 2}, 2, 4), 0, "Blöcke laufen gemeinsam");
  assert.deepEqual(fanValues(3, 0, 1), [0, .5, 1]);
  assert.deepEqual(fanValues(3, 1, 0, "mirror"), [0, 1, 0]);
  assert.deepEqual(pathPoint([[-1, -1], [1, -1], [1, 1], [-1, 1]], 0), [-1, -1], "Bahn läuft durch die Punkte");
  assert.equal(normalizeEffect({engine: "pgb", type: "unbekannt"}), null);
  assert.equal(normalizeEffect({...newEffect("dimmer-wave", ["A"]), speed: 999}).speed, 20, "Grenzen werden eingehalten");
});

test("Dimmer-Welle fächert über Geräte und läuft im Takt", () => {
  let now = 0;
  const effect = newEffect("dimmer-wave", ["A", "B"], {speed: 1, fan: 1});
  const engine = createLightkeyEngine(program({presets: {P: {name: "Welle", fixtures: {}, effects: [effect]}}}), {now: () => now});
  engine.setPreset("P", true);
  const at = t => engine.preview(t).values;
  near(at(0).A.intensity, 0, "Gerät A startet im Tal");
  near(at(0).B.intensity, 1, "Gerät B liegt eine halbe Periode versetzt");
  near(at(.25).A.intensity, 1, "bei 120 BPM ist eine Periode eine halbe Sekunde");
  engine.setBpm(60);
  near(at(.5).A.intensity, 1, "Tempo folgt dem Beat");
});

test("Pixel-Lauflicht steuert jede Zelle einzeln und erzeugt DMX je Pixel", () => {
  const effect = newEffect("dimmer-chase", ["BAR"], {speed: 1, beatSync: false, width: .25, fan: 1});
  const engine = createLightkeyEngine(program({presets: {P: {name: "Chase", fixtures: {BAR: {features: ["Color"], segments: [{color: [1, 0, 0]}]}}, effects: [effect]}}}), {now: () => 0});
  engine.setPreset("P", true);
  const state = engine.preview(.125).values.BAR;
  assert.equal(state.cells.length, 4);
  near(state.cells[0].intensity, 1, "Zelle 1 im Puls");
  near(state.cells[2].intensity, 0, "Zelle 3 dunkel");
  assert.deepEqual(state.cells[3].color, [1, 0, 0], "Farbe gilt für alle Zellen");
  const pixels = Array.from({length: 4}, (_, i) => ({id: `p${i}`}));
  const mode = {channels: [{id: "dim", function: "dimmer"}, ...pixels.flatMap((pixel, i) => ["red", "green", "blue"].map(color => ({id: `${color}${i}`, function: color, pixel: pixel.id})))]};
  const fixture = {id: "bar", definition: {pixels}};
  assert.equal(cellMaps(fixture, mode).length, 4);
  assert.equal(mapFromMode(mode).intensity, "dim");
  const [light] = engine.lights(engine.preview(.125), [fixture], () => mode);
  assert.equal(light.values.dim, 255, "Gerätedimmer auf dem hellsten Pixel");
  assert.equal(light.values.red0, 255);
  assert.equal(light.values.red2, 0, "dunkle Zelle bleibt dunkel");
  assert.equal(light.values.green0, 0);
});

test("Design-Werte je Zelle und Kreis-Effekt um die aktuelle Position", () => {
  const engine = createLightkeyEngine(program(), {now: () => 0});
  engine.override("BAR", "Color", {color: [0, 0, 1]});
  engine.override("BAR", "Color", {color: [0, 1, 0]}, 2);
  engine.override("BAR", "Intensity", {intensity: 1});
  const bar = engine.preview(0).values.BAR;
  assert.deepEqual(bar.cells[0].color, [0, 0, 1]);
  assert.deepEqual(bar.cells[2].color, [0, 1, 0]);
  engine.override("BAR", "Color", {color: [1, 1, 1]});
  assert.deepEqual(engine.preview(0).values.BAR.cells[2].color, [1, 1, 1], "Wert fürs ganze Gerät ersetzt Zellenwerte");

  const mover = {format: 1, fixtures: {M: {fixture: "m", map: {}}}, presets: {
    Pos: {name: "Position", fixtures: {M: {features: ["PanTilt"], segments: [{pan: .5, tilt: 1}]}}, effects: []},
    Kreis: {name: "Kreis", fixtures: {}, effects: [newEffect("position-circle", ["M"], {beatSync: false, speed: 1, size: 1})]}},
  sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {}};
  const moving = createLightkeyEngine(mover, {now: () => 0});
  moving.setPreset("Pos", true);
  moving.setPreset("Kreis", true);
  near(moving.preview(0).values.M.pan, .5 + Math.PI / 2, "Kreis startet rechts der gespeicherten Position");
  near(moving.preview(.25).values.M.tilt, 1 + Math.PI / 4, "und läuft um sie herum");
});

test("Cue-Kurve, Sperre und gespeicherter Zustand", () => {
  let now = 0;
  const base = program({presets: {P: {name: "Hell", fixtures: {A: {features: ["Intensity"], segments: [{intensity: 1}]}}, effects: []}},
    cues: {C: {name: "Hell", items: [{kind: "preset", id: "P"}], fadeIn: 1, fadeOut: 1, hold: -1, priority: 0, intensity: 1, curve: "slow"},
      L: {name: "Geschützt", items: [{kind: "preset", id: "P"}], fadeIn: 0, fadeOut: 0, hold: -1, priority: 0, intensity: 1, requiresUnlock: true}}});
  const engine = createLightkeyEngine(base, {now: () => now});
  engine.setCue("C", true);
  now = .5;
  near(engine.cueLevel("C"), .25, "Langsam starten: halbe Zeit, Viertel Helligkeit");
  engine.setLocked(true);
  assert.equal(engine.setCue("L", true), false, "nur entsperrt auslösbar");
  engine.setLocked(false);
  assert.equal(engine.setCue("L", true), true);
  engine.setMaster(.4);
  const saved = JSON.parse(JSON.stringify(engine.exportState()));
  const fresh = createLightkeyEngine(base, {now: () => 10});
  assert.equal(fresh.importState(saved), true);
  assert.equal(fresh.cueActive("C"), true);
  near(fresh.cueLevel("C"), 1, "ohne Überblendung wiederhergestellt");
  near(fresh.master, .4, "Master wiederhergestellt");
  assert.equal(fresh.importState({version: 2}), false);
});

test("Lightkey-Geräte mit mehreren Segmenten werden in Pixel aufgeteilt", async () => {
  const {personalityMode} = await import("../public/lightkey-import.mjs");
  const {normalizeProfile} = await import("../public/profile-model.mjs");
  const cap = (kind, channel, extra = {}) => ({$class: kind, channel, settings: [], ...extra});
  const bar = {name: "4 x RGB", capabilities: [cap("LXIntensityCapability", 0),
    ...[0, 1, 2, 3].flatMap(segment => [0, 1, 2].map(component => cap("LXColorComponentCapability", 1 + segment * 3 + component, {component})))]};
  const {mode, map, cells} = personalityMode(bar, 0, "BAR");
  assert.equal(cells, 4);
  assert.equal(map.intensity, "channel-1", "Gerätedimmer bleibt fürs ganze Gerät");
  assert.equal(map.color.red, "channel-2", "Segment 1 steht fürs ganze Gerät");
  assert.deepEqual(mode.channels.filter(channel => channel.pixel === "pixel-3").map(channel => channel.function), ["red", "green", "blue"]);
  assert.equal(mode.channels.find(channel => channel.number === 11).name, "Rot 4");
  const single = personalityMode({name: "RGB", capabilities: [0, 1, 2].map(component => cap("LXColorComponentCapability", component, {component}))}, 0, "PAR");
  assert.equal(single.cells, 1);
  assert.ok(single.mode.channels.every(channel => !channel.pixel), "einfache Geräte bekommen keine Pixel");
  const profile = normalizeProfile({id: "lightkey-bar", revision: 1, manufacturer: "Test", model: "Bar", type: "pixel-bar",
    pixels: [1, 2, 3, 4].map(number => ({id: `pixel-${number}`, name: `Segment ${number}`, x: number, y: 1})), modes: [mode]});
  assert.equal(profile.modes[0].channels.filter(channel => channel.pixel).length, 12, "Profil mit Pixeln ist gültig");
});

test("Lightkey-Farbkanäle mit componentName (Red, CoolWhite, RedFine) und beamIndexes", async () => {
  const {personalityMode} = await import("../public/lightkey-import.mjs");
  const color = (channel, componentName, beam) => ({$class: "LXColorComponentCapability", channel, settings: [{params: {componentName}}],
    ...(beam !== undefined ? {beamIndexes: {$class: "NSIndexSet", NSLocation: beam, NSLength: 1}} : {})});
  const rgbw = personalityMode({name: "6ch", capabilities: [color(0, "Red"), {$class: "LXIntensityCapability", channel: 4, settings: []},
    color(3, "CoolWhite"), color(1, "Green"), color(2, "Blue"), color(5, "RedFine")]}, 0, "X");
  assert.deepEqual(rgbw.mode.channels.map(channel => channel.function), ["red", "green", "blue", "white", "dimmer", "fine"]);
  assert.equal(rgbw.mode.channels[0].fine, 6);
  assert.equal(rgbw.cells, 1);
  const bar = personalityMode({name: "bar", capabilities: [color(0, "Red", 0), color(1, "Green", 0), color(2, "Blue", 0),
    color(3, "Red", 1), color(4, "Green", 1), color(5, "Blue", 1)]}, 0, "Y");
  assert.equal(bar.cells, 2);
  assert.deepEqual(bar.mode.channels.map(channel => [channel.function, channel.pixel]),
    [["red", "pixel-1"], ["green", "pixel-1"], ["blue", "pixel-1"], ["red", "pixel-2"], ["green", "pixel-2"], ["blue", "pixel-2"]]);
});

test("Dreifarbverlauf und Pendellauflicht bleiben als Effekt-Presets nutzbar",()=>{
  const gradient=normalizeEffect(newEffect("color-gradient",["A"],{beatSync:false,speed:1,colors:["#ff0000","#00ff00","#0000ff"]}));
  const scanner=normalizeEffect(newEffect("dimmer-scan",["BAR"],{beatSync:false,speed:1,width:.22}));
  const engine=createLightkeyEngine(program({presets:{
    G:{name:"Verlauf",fixtures:{},effects:[gradient]},P:{name:"Pendel",fixtures:{},effects:[scanner]}
  }}),{now:()=>0});
  engine.setPreset("G",true);
  engine.setPreset("P",true);
  assert.deepEqual(engine.preview(2/3).values.A.color,[0,0,1]);
  near(engine.preview(0).values.BAR.cells[0].intensity,1,"Lauflicht startet am ersten Pixel");
  near(engine.preview(.5).values.BAR.cells[3].intensity,1,"Wendepunkt am letzten Pixel");
  near(engine.preview(.5).values.BAR.cells[0].intensity,0,"Startpixel am Wendepunkt dunkel");
  assert.deepEqual(engine.preview(0).values.BAR.cells,engine.preview(1).values.BAR.cells);
  const soft=newEffect("color-soft-chase",["A"],{beatSync:false,speed:1,width:.2,colors:["#ff0000","#0000ff"]});
  assert.deepEqual(applyPgbEffect(soft,{}, {time:.5}).color,[0,0,1]);
  assert.deepEqual(applyPgbEffect(soft,{}, {time:.25}).color,[1,0,0]);
  assert.ok(applyPgbEffect({...soft,width:.8},{},{time:.25}).color[2]>0);
});
