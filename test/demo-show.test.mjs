import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {demoShow} from "../public/demo-show.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {restoreProject} from "../public/show-model.mjs";
import {validateProfile} from "../public/profile-model.mjs";

const {profiles} = JSON.parse(readFileSync(new URL("../public/demo-geraete.json", import.meta.url)));
const project = JSON.parse(JSON.stringify(demoShow(profiles))), {lightkey} = project;

test("das Demo-Projekt nutzt echte Geräteprofile und überschneidet keine Adressen", () => {
  for (const profile of Object.values(profiles)) assert.deepEqual(validateProfile(profile)?.errors ?? [], []);
  const restored = restoreProject(project), used = new Set();
  assert.equal(restored.fixtures.length, 25);
  for (const fixture of restored.fixtures) {
    const mode = fixture.definition?.modes.find(item => item.id === fixture.profileRef.modeId);
    assert.ok(mode || fixture.profile === "dimmer", fixture.name);
    for (let at = fixture.start ?? fixture.channels[0]; at < (fixture.start ?? fixture.channels[0]) + (mode?.footprint ?? 1); at++) { assert.ok(at <= 512 && !used.has(at), `${fixture.name}: ${at}`); used.add(at); }
  }
});

test("alle Presets, Cues und Live-Seiten des Demo-Projekts passen zusammen", () => {
  const known = new Set(Object.keys(lightkey.fixtures));
  assert.equal(known.size, 25);
  for (const {name, fixtures, effects} of Object.values(lightkey.presets)) {
    for (const [uuid, entry] of Object.entries(fixtures)) {
      assert.ok(known.has(uuid), name);
      for (const [key, [slot]] of Object.entries(entry.custom)) assert.ok(lightkey.fixtures[uuid].map.custom[key]?.settings[slot], `${name}: ${key}`);
    }
    for (const effect of effects) assert.ok(effect.fixtures.length && effect.fixtures.every(uuid => known.has(uuid)), name);
  }
  for (const {name, items} of Object.values(lightkey.cues)) for (const {kind, id} of items) assert.ok(kind === "preset" ? lightkey.presets[id] : lightkey.sequences[id], name);
  for (const {steps} of Object.values(lightkey.sequences)) for (const {preset} of steps) assert.ok(lightkey.presets[preset]);
  for (const page of lightkey.pages) for (const item of page.items) { if (item.cue) assert.ok(lightkey.cues[item.cue]); for (const id of item.cues ?? []) assert.ok(lightkey.cues[id]); }
  const engine = createLightkeyEngine(lightkey), list = lightkey.pages[0].items.find(item => item.kind === "cuelist");
  for (let step = 0; step < list.cues.length; step++) { assert.ok(engine.cuelistGo(list.id)); assert.ok(engine.cueActive(list.cues[step])); }
});
