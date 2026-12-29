import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {adoptPatch, deskMode} from "../public/desk-convert.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {mixes} from "../public/lightkey-fixtures.mjs";
import {bindDefinition} from "../public/patch-model.mjs";
import {normalizeProfile} from "../public/profile-model.mjs";
import {newLight} from "../public/show-model.mjs";
import {assertSafeProfiles, previewUniverseLevels} from "../public/universe-output.mjs";

const empty = () => ({format: 1, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {bpm: 120}, stage: {}, raw: {}});
const read = async name => new Response(await readFile(new URL(`../public/${name}`, import.meta.url)));
/** All catalogues, as the program loads them. */
async function catalogue() {
  let load, result;
  const before = globalThis.fetch;
  globalThis.self = {addEventListener(_type, listener) { load = listener; }, postMessage(data) { result = data; }};
  try {
    globalThis.fetch = path => read(path);
    await import("../public/fixture-catalogue-worker.mjs");
    await load({data: {url: "fixture-catalogue-data.json", qlcUrl: "fixture-catalogue-qlc.json.gz", extraUrl: "fixture-catalogue-extra.json"}});
  } finally { delete globalThis.self; globalThis.fetch = before; }
  return result;
}
const bind = (definition, mode) => bindDefinition({id: "a", name: definition.model, profile: "custom", profileRef: {id: definition.id, revision: definition.revision, modeId: mode.id}, universe: 1, start: 1, channels: [], groups: [], x: 50, y: 50}, definition);
/** What leaves the computer when one fixture is set on the desk. */
function desk(fixture, data) {
  const program = empty();
  adoptPatch(program, [fixture]);
  const engine = createLightkeyEngine(program, {now: () => 0}), [uuid] = Object.keys(program.fixtures);
  for (const [feature, value] of Object.entries(data)) engine.override(uuid, feature, value);
  const [out] = engine.lights(engine.output(), [fixture], deskMode);
  return previewUniverseLevels({fixtures: [fixture], lights: [{...newLight(), values: out.values}], universes: [{id: 1}], master: 100, blackout: false}).frames[1];
}

test("Algam Lighting, Light4Me und Ape Labs: im Pult nutzbar, ohne dass Stroboskop, Reset oder Programme laufen", async () => {
  const {profiles, info} = await catalogue(), extra = JSON.parse(await (await read("fixture-catalogue-extra.json")).text());
  assert.equal(info.sources.at(-1).count, extra.count, "alle Profile sind gültig");
  const brand = name => profiles.filter(profile => profile.manufacturer.toLowerCase() === name);
  assert.equal(brand("algam lighting").length, 21); assert.equal(brand("light4me").length, 12); assert.equal(brand("ape labs").length, 18);
  assert.equal(brand("ape labs").filter(profile => profile.model === "LightCan").length, 1, "kein Gerät steht doppelt da");
  let modes = 0;
  for (const profile of [...brand("algam lighting"), ...brand("light4me"), ...brand("ape labs")]) for (const mode of profile.modes) {
    const fixture = bind(profile, mode), label = `${profile.model} ${mode.name}`;
    assertSafeProfiles([fixture]);
    for (const channel of mode.channels) {
      let last = -1;
      for (const range of channel.ranges) { assert.ok(range.min > last && range.max >= range.min, `${label}: ${channel.name} ${range.min}`); last = range.max; }
    }
    const dark = desk(fixture, {Intensity: {intensity: 0}}), full = desk(fixture, {Intensity: {intensity: 1}, Color: {color: [1, .5, 0]}});
    const at = role => mode.channels.filter(channel => channel.function === role).map(channel => full[channel.number - 1]);
    modes++;
    // Dangerous channels rest, whatever is set with dimmer and colour.
    for (const channel of mode.channels.filter(item => ["reset", "strobe", "mode-switch"].includes(item.function))) {
      const value = full[channel.number - 1], range = channel.ranges.find(item => value >= item.min && value <= item.max);
      assert.ok(range?.function === "no-function", `${label}: ${channel.name} = ${value}`);
    }
    for (const channel of mode.channels.filter(item => item.function === "shutter")) assert.equal(channel.ranges.find(item => full[channel.number - 1] >= item.min && full[channel.number - 1] <= item.max).function, "shutter-open", label);
    if (!mixes(mode)) continue;
    const lit = mode.channels.filter(channel => ["dimmer", "red", "green", "blue", "white", "warm-white", "cold-white", "uv"].includes(channel.function));
    assert.ok(lit.some(channel => full[channel.number - 1] > 0), `${label}: bleibt dunkel`);
    assert.ok(lit.every(channel => channel.function === "dimmer" || dark[channel.number - 1] === 0 || mode.channels.some(item => item.function === "dimmer")), `${label}: geht nicht aus`);
    if (at("red").length) { assert.ok(at("red").every(value => value === 255), `${label}: Rot ${at("red")}`); assert.ok(at("green").every(value => Math.abs(value - 128) < 2), `${label}: Grün`); assert.ok(at("blue").every(value => value === 0), `${label}: Blau`); }
    if (at("dimmer").length) assert.ok(at("dimmer").every(value => value === 255), `${label}: Dimmer`);
  }
  assert.ok(modes > 110, String(modes));
  const beam = brand("algam lighting").find(profile => profile.model === "MB200"), [mode] = beam.modes;
  assert.deepEqual(mode.channels.slice(0, 4).map(channel => [channel.function, channel.fine]), [["pan", 2], ["pan-fine", null], ["tilt", 4], ["tilt-fine", null]]);
  assert.equal(mode.channels[7].ranges.find(range => range.name === "Gobo 11").min, 55);
});

test("Lampen, die nur Weiß oder UV haben, leuchten mit dem Dimmer", () => {
  const profile = channels => normalizeProfile({id: "test", revision: 1, manufacturer: "Test", model: "Weiß", type: "led-par", modes: [{id: "m", name: "M", footprint: channels.length,
    channels: channels.map((role, index) => ({id: `channel-${index + 1}`, number: index + 1, name: role, function: role}))}]});
  const level = (roles, value) => { const definition = profile(roles); return [...desk(bind(definition, definition.modes[0]), {Intensity: {intensity: value}})].slice(0, roles.length); };
  assert.deepEqual(level(["warm-white", "cold-white"], .5), [128, 128]);
  assert.deepEqual(level(["dimmer", "warm-white"], .5), [128, 255]);
  assert.deepEqual(level(["uv"], 1), [255]);
  assert.deepEqual(level(["uv"], 0), [0]);
  assert.deepEqual(level(["red", "green", "blue", "uv", "warm-white"], 1), [255, 255, 255, 0, 0], "UV und Warmweiß mischen sich nicht von selbst dazu");
});
