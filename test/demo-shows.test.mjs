import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {demoList, demoProjectOf} from "../public/demo-shows.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {fixtureLimit, restoreProject} from "../public/show-model.mjs";
import {occupied} from "../public/patch-model.mjs";

const {profiles} = JSON.parse(readFileSync(new URL("../public/demo-geraete.json", import.meta.url)));
const made = demoList.filter(({id}) => id !== "template").map(entry => ({entry, project: JSON.parse(JSON.stringify(demoProjectOf(entry.id, profiles)))}));

test("acht Demo-Projekte von klein bis ganz groß", () => {
  assert.equal(demoList.length, 8);
  assert.deepEqual([...new Set(demoList.map(({size}) => size))], ["Klein", "Mittel", "Groß", "Ganz groß"]);
  assert.deepEqual(demoList.map(({fixtures}) => fixtures), demoList.map(({fixtures}) => fixtures).sort((a, b) => a - b));
  assert.throws(() => demoProjectOf("template", profiles));
});

for (const {entry, project} of made) test(`${entry.name}: Adressen, Presets, Cues und Live-Seiten passen zusammen`, () => {
  const restored = restoreProject(project), used = new Set(), {lightkey} = project, known = new Set(Object.keys(lightkey.fixtures));
  assert.equal(restored.fixtures.length, entry.fixtures);
  assert.ok(entry.fixtures <= fixtureLimit && restored.overlays.length === project.overlays.length);
  assert.equal(new Set(project.fixtures.map(({shortName}) => shortName)).size, entry.fixtures, "Kurznamen sind eindeutig");
  for (const fixture of restored.fixtures) {
    assert.ok(fixture.x >= 0 && fixture.x <= 100 && fixture.y >= 0 && fixture.y <= 100, fixture.name);
    const channels = occupied(fixture);
    assert.ok(channels.length, fixture.name);
    for (const channel of channels) { const key = `${fixture.universe}/${channel}`; assert.ok(channel <= 512 && !used.has(key), `${fixture.name}: ${key}`); used.add(key); }
  }
  for (const {name, fixtures, effects} of Object.values(lightkey.presets)) {
    for (const [uuid, item] of Object.entries(fixtures)) { assert.ok(known.has(uuid), name); for (const [key, [slot]] of Object.entries(item.custom)) assert.ok(lightkey.fixtures[uuid].map.custom[key]?.settings[slot], `${name}: ${key}`); }
    for (const effect of effects) assert.ok(effect.fixtures.length && effect.fixtures.every(uuid => known.has(uuid)), name);
  }
  for (const cue of Object.values(lightkey.cues)) { assert.ok(cue.items.length, cue.name); for (const {kind, id} of cue.items) assert.ok(kind === "preset" ? lightkey.presets[id] : lightkey.sequences[id], cue.name); }
  for (const page of lightkey.pages) for (const item of page.items) { if (item.cue) assert.ok(lightkey.cues[item.cue]); for (const id of item.cues ?? []) assert.ok(lightkey.cues[id]); }
  const engine = createLightkeyEngine(lightkey), list = lightkey.pages[0].items.find(item => item.kind === "cuelist");
  for (let step = 0; step < list.cues.length; step++) { assert.ok(engine.cuelistGo(list.id)); assert.ok(engine.cueActive(list.cues[step])); }
});

test("in den Abläufen der Demo-Projekte fehlt kein Preset", () => {
  const source = readFileSync(new URL("../public/demo-shows.mjs", import.meta.url), "utf8");
  for (const {entry, project} of made.filter(({entry}) => entry.id !== "gemeinde")) {
    const part = source.slice(source.indexOf(`\n  ${entry.id}: {`), source.indexOf("\n  ", source.indexOf(`run: [`, source.indexOf(`\n  ${entry.id}: {`)) + 5) === -1 ? undefined : source.indexOf("]]", source.indexOf("run: [", source.indexOf(`\n  ${entry.id}: {`))) + 2);
    const names = new Set(Object.values(project.lightkey.presets).map(({name}) => name));
    for (const [, list] of part.matchAll(/(?:amber|violet|blue|green|pink|grey), \[([^\]]+)\]/g)) for (const [, name] of list.matchAll(/"([^"]+)"/g)) assert.ok(names.has(name), `${entry.name}: ${name}`);
  }
});
