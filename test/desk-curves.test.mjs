import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {copyCurve, curveTemplates, curveValue, normalizeCurve, pathAt, pathTemplates, stepAt, stepsCurve} from "../public/effect-curves.mjs";
import {applyPgbEffect, effectChoices, newEffect, normalizeEffect} from "../public/lightkey-effects.mjs";
import {readNativeEffect, readNativeEffects} from "../public/lightkey-native.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {guideLines, sameSize} from "../public/desk-edit.mjs";
import {dmxPressed, stickTurn} from "../public/desk-inputs.mjs";
import {keyName} from "../public/lightkey-control.mjs";
const require = createRequire(import.meta.url), {createDmxInput, parseDmxPacket} = require("../lib/dmx-input.cjs");
const near = (a, b, by = .02) => assert.ok(Math.abs(a - b) <= by, `${a} ≈ ${b}`);

test("Kurven: Sinus, Sprünge, gerade und gebogene Abschnitte", () => {
  near(curveValue(curveTemplates.sine, .5), 1); near(curveValue(curveTemplates.sine, 0), 0); near(curveValue(curveTemplates.sine, .19), (1 - Math.cos(.19 * 2 * Math.PI)) / 2);
  assert.deepEqual([.1, .49, .5, .9, 1.1].map(at => curveValue(curveTemplates.square, at)), [1, 1, 0, 0, 1]);
  near(curveValue(curveTemplates.triangle, .25), .5);
  for (const curve of Object.values(curveTemplates)) for (let step = 0; step < 200; step++) { const value = curveValue(curve, step / 200); assert.ok(value >= 0 && value <= 1); }
  assert.equal(normalizeCurve({points: [[0, 1]]}), null);
  assert.deepEqual(normalizeCurve({points: [[.2, 2], [.1, .5], [.7, 0]], bends: [true]}), {points: [[0, 1], [.2, .5], [1, 0]], bends: [true, false]});
  const steps = stepsCurve([1, 0], .5); near(curveValue(steps, .1), 1); near(curveValue(steps, .375), .5); near(curveValue(steps, .6), 0);
  assert.deepEqual(stepAt(4, .3, 0), {from: 1, to: 2, weight: 0}); near(stepAt(2, .25, 1).weight, .5);
});

test("Bahnen: gleiches Tempo, gerade Linien und Sprünge", () => {
  const long = [[-1, 0], [1, 0], [1, .5]];
  near(pathAt(long, .1, "line")[0], -1 + .1 * (2 + .5 + Math.hypot(2, .5)));
  assert.deepEqual(pathAt(long, .4, "points"), [1, 0]);
  const circle = pathTemplates.circle.points, places = Array.from({length: 40}, (_, step) => pathAt(circle, step / 40, "smooth"));
  for (const [x, y] of places) near(Math.hypot(x, y), 1, .03);
  assert.deepEqual(pathAt([[.2, .3]], .7, "line"), [.2, .3]);
});

test("Alle Vorlagen ergeben gültige Effekte und überstehen Speichern und Laden", () => {
  assert.ok(effectChoices.length > 70 && new Set(effectChoices.map(item => item.key)).size === effectChoices.length);
  for (const item of effectChoices) {
    const effect = newEffect(item.type, ["a", "b", "c"], structuredClone(item.extra)), again = normalizeEffect(JSON.parse(JSON.stringify(effect)));
    assert.deepEqual({mirrorPan: false, mirrorTilt: false, ...again}, effect, item.name);
    for (const time of [0, .3, 1.7]) { const segment = applyPgbEffect(effect, {intensity: 1, color: [1, 1, 1], pan: 0, tilt: 1.5, zoom: .5, white: 0}, {time, unit: 1, units: 3}); assert.ok(Object.values(segment).flat().every(Number.isFinite), item.name); }
  }
  const effect = newEffect("dimmer-curve", ["a"]); effect.curve.points[0][1] = .4;
  assert.equal(curveTemplates.sine.points[0][1], 0, "Vorlagen bleiben unverändert"); assert.notEqual(copyCurve(curveTemplates.sine).points, curveTemplates.sine.points);
});

// Small archive writer, only for these tests: the way Lightkey stores effect parameters.
function bplist(root) {
  const objects = [], add = value => { const at = objects.push(null) - 1; objects[at] = Array.isArray(value) ? {list: value.map(add)} : value && typeof value === "object" && !(value instanceof Uint8Array) && !value.uid ? {keys: Object.keys(value).map(add), values: Object.values(value).map(add)} : value; return at; };
  add(root);
  const parts = [Buffer.from("bplist00")], offsets = []; let length = 8;
  const size = (kind, count) => count < 15 ? Buffer.from([kind << 4 | count]) : Buffer.from([kind << 4 | 15, 0x11, count >> 8, count & 255]), refs = list => Buffer.from(list.flatMap(at => [at >> 8, at & 255]));
  for (const item of objects) {
    let bytes;
    if (item instanceof Uint8Array) bytes = Buffer.concat([size(4, item.length), item]);
    else if (item?.uid) bytes = Buffer.from([0x81, item.uid >> 8, item.uid & 255]);
    else if (item?.list) bytes = Buffer.concat([size(0xa, item.list.length), refs(item.list)]);
    else if (item?.keys) bytes = Buffer.concat([size(0xd, item.keys.length), refs(item.keys), refs(item.values)]);
    else if (typeof item === "string") bytes = Buffer.concat([size(5, item.length), Buffer.from(item, "latin1")]);
    else if (typeof item === "boolean") bytes = Buffer.from([item ? 9 : 8]);
    else { bytes = Buffer.alloc(9); bytes[0] = 0x23; bytes.writeDoubleBE(item, 1); }
    offsets.push(length); parts.push(bytes); length += bytes.length;
  }
  const table = Buffer.from(offsets.flatMap(at => [at >> 8, at & 255])), end = Buffer.alloc(32);
  end[6] = 2; end[7] = 2; end.writeUInt32BE(objects.length, 12); end.writeUInt32BE(length, 28);
  return Buffer.concat([...parts, table, end]);
}
function archive(params) {
  const objects = ["$null"], put = item => objects.push(item) - 1, names = new Map(), type = name => ({uid: names.get(name) ?? names.set(name, put({$classname: name, $classes: [name, "NSObject"]})).get(name)});
  const node = value => {
    if (Array.isArray(value)) { const at = put(null); objects[at] = {"NS.objects": value.map(node), $class: type("NSArray")}; return {uid: at}; }
    if (value && typeof value === "object" && !(value instanceof Uint8Array)) {
      const at = put(null), {$class, ...rest} = value;
      objects[at] = $class ? {...Object.fromEntries(Object.entries(rest).map(([key, item]) => [key, item && typeof item === "object" ? node(item) : item])), $class: type($class)}
        : {"NS.keys": Object.keys(rest).map(node), "NS.objects": Object.values(rest).map(node), $class: type("NSDictionary")};
      return {uid: at};
    }
    return {uid: put(value)};
  };
  const root = node(params);
  return bplist({$version: 100000, $archiver: "NSKeyedArchiver", $top: {root}, $objects: objects}).toString("base64");
}
const color = (...rgb) => ({$class: "LXExtendedColor", color: {$class: "LXRGBColor", Cmps: Uint8Array.from(rgb)}, coolWhite: 0});
const curve = (points, curved = false) => ({$class: "LXWrappedCurve", curveData: new Uint8Array(bplist({controlPoints: points.map(([x, y]) => ({x, y})), segmentTypes: points.slice(1).map(() => curved ? {curved: {}} : {straight: {}})}))});

test("Lightkey-Effekte: Farben, Zeiten, Versatz, Kurven, Bahnen und Reihenfolge werden gelesen", () => {
  const chase = {effectClass: 1000, feature: "Color", fixtures: ["B", "A"], order: {type: 3}, granularity: 0, parameters: archive({duration: 8, chaseShift: .5, chaseSmoothness: 1, values: [color(0, 0, 255), color(0, 128, 255), color(0, 0, 255), color(255, 255, 255)]})};
  const made = readNativeEffect(chase, {places: {A: {x: 1, y: 0}, B: {x: 5, y: 0}}});
  assert.deepEqual([made.type, made.fixtures, made.samples, made.speed, made.beatSync, made.offset, made.smooth, made.absolute], ["color-steps", ["A", "B"], ["#0000ff", "#0080ff", "#0000ff", "#ffffff"], 1 / 8, false, .125, 1, true]);
  assert.equal(made.native, chase, "Originaldaten bleiben");
  const storm = readNativeEffect({effectClass: 3000, feature: "Intensity", fixtures: ["A", "B", "C", "D"], granularity: 0, order: {type: 1, orderedPixelRefs: [1, [{fixtureID: "A"}], 0, [{fixtureID: "B"}, {fixtureID: "C"}]]},
    parameters: archive({beatControlled: true, beatMultiplier: 144, shift0: .2, wrappedCurve0: curve([[0, 1], [.25, 1], [.25, 0], [1, 0]])})});
  assert.deepEqual([storm.type, storm.fixtures, storm.ranks, storm.speed, storm.beatSync, storm.offset], ["dimmer-curve", ["B", "C", "A", "D"], [0, 0, 1, 2], 1 / 6, true, .2]);
  assert.deepEqual([.1, .3].map(at => curveValue(storm.curve, at)), [1, 0]);
  const path = readNativeEffect({effectClass: 2000, feature: "PanTilt", fixtures: ["A"], order: {}, granularity: 0, parameters: archive({movementPathIdentifier: "user.1", phasing: .5, relative: false, duration: 15})},
    {paths: [{identifier: "user.1", interpolationMethod: 2, keyPositions: [{panAngle: 1.5, tiltAngle: 1}, {panAngle: -1, tiltAngle: 2}]}]});
  const segment = applyPgbEffect(path, {}, {time: 8, unit: 0, units: 1}); near(segment.pan, -1, .001); near(segment.tilt, 2, .001); assert.equal(path.pathKind, "points");
  const chaseDim = readNativeEffect({effectClass: 1000, feature: "Intensity", fixtures: ["A"], order: {}, granularity: 0, parameters: archive({duration: 2, chaseShift: 1, chaseSmoothness: 0, values: [1, 0]})});
  assert.deepEqual([.2, .7].map(at => curveValue(chaseDim.curve, at)), [1, 0]);
  // Unknown or broken: untouched, nothing is invented.
  for (const parameters of [archive({duration: 2, pattern: 1009, values: [color(1, 2, 3)]}), archive({movementPathIdentifier: "user.none", duration: 3}), "AAAA", null]) assert.equal(readNativeEffect({...chase, parameters}), null);
  const program = {raw: {}, stage: {}, presets: {p: {effects: [chase, {...chase, parameters: "AAAA"}]}}};
  assert.deepEqual([readNativeEffects(program), program.presets.p.effects[0].type, readNativeEffects(program)], [{read: 1, open: 1}, "color-steps", {read: 0, open: 1}]);
});

test("Lightkey-Effekte ersetzen den Wert, mehrere liegen übereinander, Unlesbares wird kein Regenbogen, Lager bleibt dunkel", () => {
  const flat = value => ({points: [[0, value], [1, value]], bends: [false]}), dim = (value, fixtures = ["A"]) => newEffect("dimmer-curve", fixtures, {curve: flat(value), absolute: true, beatSync: false});
  const program = {fixtures: {A: {fixture: "a", map: {intensity: "d"}}}, sequences: {q: {steps: [{preset: "p", duration: 1}, {preset: "r", duration: 1}], hold: 1, crossfade: 0, speed: 1}}, palette: [], pages: [], settings: {bpm: 120}, cues: {c: {name: "c", items: [{kind: "preset", id: "p"}], fadeIn: 0, fadeOut: 0, hold: -1, priority: 0, intensity: .5, modifiers: {}}},
    presets: {p: {fixtures: {}, effects: [dim(.3), dim(.4)]}, r: {fixtures: {A: {features: ["Color"], custom: {}, segments: [{color: [0, 0, 1]}]}}, effects: [{effectClass: 1000, feature: "Color", fixtures: ["A"], parameters: "AAAA"}]}}};
  let clock = 5; const engine = createLightkeyEngine(program, {now: () => clock});
  engine.setCue("c", true); near(engine.preview().values.A.intensity, .35, .001);
  engine.setCue("c", false); clock += 1; engine.preview(); engine.setPreset("r", true); assert.deepEqual(engine.preview().values.A.color, [0, 0, 1]);
  assert.equal(engine.sequenceStep("q"), -1); engine.setSequence("q", true); assert.equal(engine.sequenceStep("q"), 0); clock += 1.2; assert.equal(engine.sequenceStep("q"), 1);
  engine.deactivateAll(); engine.setPreset("p", true);
  const out = () => engine.lights(engine.preview(), [{id: "a"}], () => ({channels: [{id: "d"}]}))[0].values.d;
  assert.ok(out() > 100); program.storage = ["A"]; assert.equal(out(), 0);
});

test("Live-Seiten: Hilfslinien und gleiche Größe", () => {
  const a = {x: 10, y: 10, width: 40, height: 20}, b = {x: 10, y: 80, width: 60, height: 20};
  assert.deepEqual(guideLines([a], [b]), [{axis: "x", at: 10, from: 10, to: 100}]);
  assert.deepEqual(guideLines([{...a, x: 20}], [b]).map(line => [line.axis, line.at]), [["x", 40]], "Mitte auf Mitte");
  assert.deepEqual([...sameSize([{id: "1", rect: a}, {id: "2", rect: b}], ["width", "height"])][1], ["2", {x: 10, y: 80, width: 40, height: 20}]);
});

test("Joystick, Schaltschwelle und Mac-Tasten", () => {
  assert.deepEqual(stickTurn(.1, .05), {pan: 0, tilt: 0});
  const slow = stickTurn(.4, 0), fast = stickTurn(1, 0); assert.ok(slow.pan > 0 && slow.pan < fast.pan / 4); assert.ok(stickTurn(0, -1).tilt > 0 && stickTurn(0, -1, {invertTilt: true}).tilt < 0);
  assert.deepEqual([[127, false], [128, false], [110, true], [99, true]].map(item => dmxPressed(...item)), [false, true, true, false]);
  assert.deepEqual([String.fromCharCode(0xf708), String.fromCharCode(0xf700), "A"].map(keyName), ["f5", "arrowup", "a"]);
});

test("DMX-Eingang liest Art-Net und sACN, ignoriert eigene und kaputte Pakete", async () => {
  const art = (universe, levels) => { const packet = Buffer.alloc(18 + levels.length); packet.write("Art-Net\0", 0, "latin1"); packet.writeUInt16LE(0x5000, 8); packet.writeUInt16LE(universe, 14); packet.writeUInt16BE(levels.length, 16); packet.set(levels, 18); return packet; };
  const acn = (universe, levels, {priority = 100, options = 0, cid = 1} = {}) => { const packet = Buffer.alloc(126 + levels.length); packet.writeUInt16BE(16, 0); packet.write("ASC-E1.17", 4, "latin1"); packet.writeUInt32BE(4, 18); packet.fill(cid, 22, 38); packet.writeUInt32BE(2, 40); packet[108] = priority; packet[112] = options; packet.writeUInt16BE(universe, 113); packet[117] = 2; packet.writeUInt16BE(levels.length + 1, 123); packet.set(levels, 126); return packet; };
  assert.equal(parseDmxPacket("artnet", art(3, [1, 2])).universe, 3); assert.deepEqual([...parseDmxPacket("sacn", acn(7, [9, 8])).levels], [9, 8]);
  for (const bad of [Buffer.alloc(10), art(1, [1, 2]).subarray(0, 19), Buffer.from("Art-Net\0 kaputt und zu kurz")]) assert.equal(parseDmxPacket("artnet", bad), null);
  assert.equal(parseDmxPacket("sacn", acn(1, [1], {options: 0x40})), null); assert.equal(parseDmxPacket("sacn", acn(1, [1]).subarray(0, 126)), null);
  const listeners = {}, joined = []; let clock = 1000;
  const createSocket = () => { const own = {}, socket = {on: (name, run) => { own[name] = run; }, once() {}, off() {}, bind(port, _, done) { listeners[port] = own; done(); }, addMembership: group => joined.push(group), close: done => done?.()}; return socket; };
  const input = createDmxInput({createSocket, now: () => clock, interfaces: () => ({en0: [{family: "IPv4", internal: false, address: "10.0.0.5"}]})});
  await assert.rejects(input.start({protocols: []})); await assert.rejects(input.start({protocols: ["sacn"], sacn: [0]}));
  await input.start({protocols: ["artnet", "sacn"], sacn: [1, 300]}); assert.deepEqual(joined, ["239.255.0.1", "239.255.1.44"]);
  const send = (port, packet, address = "10.0.0.9") => listeners[port].message(packet, {address});
  send(6454, art(0, [5, 0, 200])); const first = input.poll(0); assert.deepEqual(first.changes, [["artnet", 0, 1, 5], ["artnet", 0, 3, 200]]);
  send(6454, art(0, [5, 0, 201])); assert.deepEqual(input.poll(first.revision).changes, [["artnet", 0, 3, 201]]);
  send(6454, art(0, [99, 99]), "10.0.0.5"); assert.deepEqual(input.poll(input.poll(0).revision).changes, [], "eigene Ausgabe");
  send(5568, acn(1, [10])); send(5568, acn(1, [20], {cid: 2})); assert.equal(input.poll(0).changes.find(item => item[0] === "sacn")[3], 10, "erste Quelle bleibt");
  send(5568, acn(1, [30], {cid: 2, priority: 150})); assert.equal(input.poll(0).changes.find(item => item[0] === "sacn")[3], 30, "höhere Priorität gewinnt");
  clock += 5000; assert.ok(input.status().universes.every(item => !item.active)); assert.equal((await input.stop()).on, false);
});
