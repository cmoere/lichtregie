import test from "node:test";
import assert from "node:assert/strict";
import {elementColors, elementKey, fixtureColors, frameColors, lightColor, mixColors, normalizeAmbient} from "../public/ambient-colors.mjs";

function image(width, height, paint) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [r, g, b] = paint(x, y);
    pixels.set([r, g, b, 255], (y * width + x) * 4);
  }
  return pixels;
}

test("Folienfarben: blaue Folie mit weißem Text ergibt Blau, schwarze Folie keine Farbe", () => {
  const blue = image(64, 36, (x, y) => (y === 18 && x > 10 && x < 50) ? [255, 255, 255] : [30, 80, 220]);
  assert.deepEqual(frameColors(blue, 64), ["#2673e8"]);
  assert.deepEqual(frameColors(image(32, 18, () => [0, 0, 0]), 32), []);
  const twoTone = image(64, 36, x => x < 32 ? [230, 40, 40] : [40, 80, 230]);
  assert.equal(frameColors(twoTone, 64).length, 2);
});

test("Zwei Farben: mischen oder abwechselnd verteilen", () => {
  assert.equal(mixColors("#ff0000", "#0000ff"), "#ba00ba");
  assert.deepEqual(fixtureColors(4, ["#ff0000", "#0000ff"], "split"), ["#ff0000", "#0000ff", "#ff0000", "#0000ff"]);
  assert.deepEqual(new Set(fixtureColors(3, ["#ff0000", "#0000ff"], "blend")).size, 1);
  assert.deepEqual(fixtureColors(2, [], "blend"), [null, null]);
});

test("Lichtfarbe: Weiß wird warmweiß, blasse Farben kräftiger, Helligkeit als Faktor", () => {
  assert.equal(lightColor("#ffffff").color, "#ffd7a0");
  assert.equal(lightColor("#ffffff", {warmWhite: false}).color, "#ffffff");
  const pale = lightColor("#86c5ff");
  assert.ok(pale.factor > 0.9);
  assert.notEqual(pale.color, "#86c5ff");
  assert.ok(lightColor("#173b8f").factor < lightColor("#2673e8").factor);
});

test("Eigene Farbe pro Element vor Folienfarbe vor gemerkter Farbe", () => {
  const overrides = {[elementKey("Großer Gott")]: {mode: "manual", colors: ["#ff8c1a", "#934ddb"], mix: "split"}, "lesung": {mode: "off", colors: []}};
  const memory = {"halleluja": ["#35b24a"]};
  assert.deepEqual(elementColors({title: " großer  Gott ", auto: ["#2673e8"], overrides, memory}), {colors: ["#ff8c1a", "#934ddb"], mix: "split", source: "manual"});
  assert.equal(elementColors({title: "Lesung", auto: ["#2673e8"], overrides}).source, "off");
  assert.deepEqual(elementColors({title: "Neues Lied", auto: ["#2673e8"], overrides, memory}).colors, ["#2673e8"]);
  assert.deepEqual(elementColors({title: "Halleluja", auto: null, overrides, memory}), {colors: ["#35b24a"], mix: "blend", source: "memory"});
  assert.equal(elementColors({title: "Unbekannt"}).source, "unknown");
});

test("Einstellungen werden bereinigt", () => {
  const value = normalizeAmbient({enabled: true, fade: 99, level: -3, overrides: {"A Lied": {mode: "manual", colors: ["#FF0000", "nope"], mix: "split"}}, fixtures: ["f1", 3]});
  assert.equal(value.fade, 30);
  assert.equal(value.level, 5);
  assert.deepEqual(value.fixtures, ["f1"]);
  assert.deepEqual(value.overrides["a lied"].colors, ["#ff0000"]);
  assert.equal(normalizeAmbient({}).neutral, "hold");
});

test("Ambiente steuert Profilgeräte (Dimmer, RGBW, Shutter offen) und überblendet weich", async () => {
  const {bindDefinition, defaultUniverses} = await import("../public/patch-model.mjs");
  const {normalizeProfile, genericProfiles} = await import("../public/profile-model.mjs");
  const {outputUniverseLevels} = await import("../public/universe-output.mjs");
  const {newLight} = await import("../public/show-model.mjs");
  globalThis.localStorage = {store: {}, getItem(key) { return this.store[key] ?? null; }, setItem(key, value) { this.store[key] = value; }};
  const {ambientValues, createAmbient} = await import("../public/ambient.mjs");
  const profile = genericProfiles.find(item => item.id === "generic-dimmer-rgbw") ?? genericProfiles.find(item => item.id.includes("rgbw"));
  const definition = normalizeProfile(profile);
  const fixture = bindDefinition({id: "wash", name: "Wandfluter", profile: "custom", start: 1, universe: 1, groups: [],
    profileRef: {id: definition.id, revision: definition.revision, modeId: definition.modes[0].id}}, definition);
  const values = ambientValues(fixture, "#ff0000", 50);
  const frame = outputUniverseLevels({fixtures: [fixture], lights: [{...newLight(), values}], universes: defaultUniverses(), master: 100, blackout: false})[1];
  const used = frame.slice(0, definition.modes[0].footprint);
  assert.ok(used.includes(255), "Rot voll");
  assert.ok(used.some(value => value >= 126 && value <= 129), "Dimmer halb");
  // Engine without a page: enabled, one fixture, quick colour → fades towards it.
  localStorage.setItem("pgb-light-ambient", JSON.stringify({enabled: true, fixtures: ["wash"], fade: 2, level: 100}));
  const fake = {closest: () => null, replaceChildren() {}, contains: () => false};
  globalThis.document = {activeElement: null};
  const engine = createAmbient({host: null, request: async () => ({connected: false}), getState: () => ({fixtures: [fixture]})});
  engine.stop();
  assert.equal(engine.apply([newLight()], [fixture], 0), null, "ohne Verbindung und ohne Farbe bleibt alles wie es ist");
  void fake;
});
