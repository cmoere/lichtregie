import test from "node:test";
import assert from "node:assert/strict";
import {adoptPatch, convertScenes, deskLight, deskMode, dropDoubles, mergePrograms, plainCues, sceneToPreset, simpleLight} from "../public/desk-convert.mjs";
import {applyShowProgramming, ensureShowIds} from "../public/show-project.mjs";
import {demoProject} from "../public/demo-project.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {bindDefinition} from "../public/patch-model.mjs";
import {genericProfiles, normalizeProfile} from "../public/profile-model.mjs";
import {changeLight, newLight, restoreProject} from "../public/show-model.mjs";
import {previewUniverseLevels} from "../public/universe-output.mjs";
import {profileChannelHazard} from "../public/profile-controls.mjs";

const empty = () => ({format: 1, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {bpm: 120}, stage: {}, raw: {}});
const make = (profileId, id = "a") => {
  const definition = normalizeProfile({...genericProfiles.find(item => item.id === profileId)});
  return definition.modes.map(mode => bindDefinition({id, name: id, profile: "custom", profileRef: {id: definition.id, revision: definition.revision, modeId: mode.id}, universe: 1, start: 1, channels: [], groups: [], x: 50, y: 50}, definition));
};
const frames = (fixtures, lights) => previewUniverseLevels({fixtures, lights, universes: [{id: 1}], master: 100, blackout: false}).frames[1];
const merge = (fixture, out) => !out ? newLight() : fixture.profileRef ? {...newLight(), values: out.values} : simpleLight(newLight(), out);
/** DMX values of a cue that is fully switched on. */
function deskFrames(program, fixtures, cueId) {
  let time = 0;
  const engine = createLightkeyEngine(program, {now: () => time});
  engine.setCue(cueId, true, {fade: 0});
  time = 1;
  const out = engine.lights(engine.output(), fixtures, deskMode);
  return frames(fixtures, fixtures.map((fixture, index) => merge(fixture, out[index])));
}
const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("Szenen aller Standardprofile ergeben im Pult dieselben DMX-Werte", () => {
  const next = random(7);
  let compared = 0;
  for (const profile of genericProfiles) for (const fixture of make(profile.id)) {
    try { frames([fixture], [newLight()]); } catch { continue; }
    for (let round = 0; round < 6; round++) {
      const light = changeLight(newLight(), fixture, {level: Math.round(next() * 100), color: "#" + [0, 1, 2].map(() => Math.floor(next() * 256).toString(16).padStart(2, "0")).join(""), pan: Math.round(next() * 100), tilt: Math.round(next() * 100), zoom: Math.round(next() * 100)});
      light.values ??= {};
      if (round % 2) for (const channel of deskMode(fixture).channels) {
        const range = channel.ranges?.length ? channel.ranges[Math.floor(next() * channel.ranges.length)] : {min: channel.min ?? 0, max: channel.max ?? 255};
        const raw = Math.round(range.min + (range.max - range.min) * next()) * (channel.fine ? 256 : 1);
        if (!profileChannelHazard(channel, raw)) light.values[channel.id] = raw;
      }
      const program = empty();
      adoptPatch(program, [fixture]);
      const preset = sceneToPreset("S", [light], [fixture], program);
      program.presets.p = preset;
      program.cues.c = {name: "S", items: [{kind: "preset", id: "p"}], fadeIn: 0, fadeOut: 0, intensity: 1, priority: 0, hold: -1};
      const [before, after] = [frames([fixture], [light]), deskFrames(program, [fixture], "c")];
      // In a dark scene the shutter of the desk is open; the former pages left it at its default.
      const shutter = new Set(light.level > 0 ? [] : deskMode(fixture).channels.filter(channel => channel.function === "shutter").map(channel => channel.number));
      const cells = deskMode(fixture).channels.some(channel => channel.pixel);
      const off = before.slice(0, 512).map((value, index) => [index + 1, value, after[index]]).filter(([number, a, b]) => Math.abs(a - b) > (cells ? 2 : 1) && !shutter.has(number));
      assert.deepEqual(off, [], `${profile.id} ${JSON.stringify(light)}`);
      compared++;
    }
  }
  assert.ok(compared > 150, String(compared));
});

test("Demo-Projekt: jede Szene, die Reihenfolge und GO kommen im Pult an", () => {
  const project = restoreProject(demoProject()), original = JSON.stringify(project.cues), program = empty();
  assert.equal(adoptPatch(program, project.fixtures), 8);
  assert.deepEqual(convertScenes(project, program), {scenes: 9, presets: 0});
  assert.equal(JSON.stringify(project.cues), original, "das Original bleibt");
  const page = program.pages[0], buttons = page.items.filter(item => item.kind === "button");
  assert.deepEqual(buttons.map(item => program.cues[item.cue].name), project.cues.map(cue => cue.name));
  buttons.forEach((item, index) => assert.deepEqual(deskFrames(program, project.fixtures, item.cue), frames(project.fixtures, project.cues[index].lights), project.cues[index].name));
  // Scenes replace each other, and GO walks through the list.
  let time = 0;
  const engine = createLightkeyEngine(program, {now: () => time});
  engine.toggleCue(buttons[1].cue, {source: buttons[1].id});
  engine.toggleCue(buttons[2].cue, {source: buttons[2].id});
  assert.deepEqual(buttons.map(item => engine.cueActive(item.cue)).slice(0, 4), [false, false, true, false]);
  const list = page.items.find(item => item.kind === "cuelist");
  assert.deepEqual(list.cues, buttons.map(item => item.cue));
  assert.deepEqual(convertScenes(project, program), {scenes: 0, presets: 0}, "nur einmal");
});

test("Weitere Cue-Listen, Presets, Start- und Endszene und Tasten werden übernommen", () => {
  const project = restoreProject(demoProject());
  Object.assign(project.cues[0], {startup: true}); Object.assign(project.cues[8], {shutdown: true});
  project.cueLists = [{id: "l2", name: "Konzert", cues: [project.cues[2]]}];
  project.presets = [{name: "Blau", kind: "color", lights: {"demo-5": {...newLight(), level: 80, color: "#0000ff"}}}];
  const program = empty();
  adoptPatch(program, project.fixtures);
  assert.deepEqual(convertScenes(project, program), {scenes: 10, presets: 1});
  assert.deepEqual(program.pages.map(page => page.name), ["Szenen", "Konzert"]);
  const cues = Object.values(program.cues);
  assert.deepEqual([cues.filter(cue => cue.startup).map(cue => cue.name), cues.filter(cue => cue.shutdown).map(cue => cue.name), cues[2].shortcut], [["Einlass"], ["Aus"], "3"]);
  const blue = Object.values(program.presets).find(preset => preset.name === "Blau");
  assert.deepEqual(Object.values(blue.fixtures).map(entry => entry.features), [["Color"]]);
});

test("Online-Szenenplan: Cues werden zu Szenen und ergeben zurückgewandelt dasselbe Licht", () => {
  const project = restoreProject(demoProject()), program = empty();
  adoptPatch(program, project.fixtures);
  convertScenes(project, program);
  for (const {id} of plainCues(program)) {
    let time = 0;
    const engine = createLightkeyEngine(program, {now: () => time});
    engine.setCue(id, true, {fade: 0});
    time = 1;
    const out = engine.lights(engine.output(), project.fixtures, deskMode);
    const lights = project.fixtures.map((fixture, index) => deskLight(out[index], fixture));
    const again = structuredClone(program);
    again.presets.neu = sceneToPreset("x", lights, project.fixtures, again);
    again.cues.neu = {...program.cues[id], items: [{kind: "preset", id: "neu"}]};
    assert.deepEqual(deskFrames(again, project.fixtures, "neu"), deskFrames(program, project.fixtures, id));
  }
  assert.equal(plainCues(program).length, 9);
});

test("Komplette Szenen lösen sich seitenübergreifend ab, GO läuft von der aktiven Szene weiter", () => {
  const project = restoreProject(demoProject()), program = empty();
  project.cueLists = [{id: "l2", name: "Konzert", cues: [structuredClone(project.cues[5])]}];
  adoptPatch(program, project.fixtures);
  convertScenes(project, program);
  let time = 0;
  const engine = createLightkeyEngine(program, {now: () => time});
  const names = () => Object.entries(program.cues).filter(([id]) => engine.cueActive(id)).map(([, cue]) => cue.name);
  const [first, second] = program.pages, button = (page, index) => page.items[index];
  engine.toggleCue(button(first, 2).cue, {source: button(first, 2).id});
  engine.toggleCue(button(second, 0).cue, {source: button(second, 0).id});
  assert.deepEqual(names(), ["Abendmahl"]);
  engine.setCue(button(first, 3).cue, true);
  engine.cuelistGo(first.items.at(-1).id);
  assert.deepEqual(names(), ["Predigt"], "nach Lesung kommt Predigt");
  time = 60;
  assert.deepEqual(deskFrames(program, project.fixtures, button(first, 4).cue), frames(project.fixtures, project.cues[4].lights));
});

test("Ein Import ergänzt das Pult und ersetzt nur gleiche Teile", () => {
  const old = {...empty(), presets: {a: {name: "Alt"}, x: {name: "Vorher"}}, pages: [{id: "p1", items: []}, {id: "p2", items: []}], settings: {bpm: 90, scenesConverted: true}};
  const merged = mergePrograms(old, {...empty(), presets: {x: {name: "Neu"}}, pages: [{id: "p2", items: [1]}]});
  assert.deepEqual([merged.presets.a.name, merged.presets.x.name], ["Alt", "Neu"]);
  assert.deepEqual(merged.pages.map(page => [page.id, page.items.length]), [["p2", 1], ["p1", 0]]);
  assert.equal(merged.settings.scenesConverted, true);
});

test("Freigabe von zu Hause bringt das Pult mit und zeigt auf die Geräte vor Ort", () => {
  const installed = ensureShowIds(restoreProject(demoProject())), incoming = structuredClone(installed);
  const program = empty();
  adoptPatch(program, incoming.fixtures);
  convertScenes(incoming, program);
  incoming.lightkey = program;
  const result = applyShowProgramming(installed, incoming);
  assert.deepEqual(Object.values(result.lightkey.fixtures).map(info => info.fixture).sort(), installed.fixtures.map(fixture => fixture.id).sort());
  assert.equal(Object.keys(result.lightkey.cues).length, 9);
});

test("Ein Gerät steht nur einmal im Pult; was Presets benutzen, bleibt", () => {
  const program = {fixtures: {LK: {fixture: "a"}, leer: {fixture: "a", native: true}, benutzt: {fixture: "a", native: true}, einzeln: {fixture: "b", native: true}}, presets: {p: {fixtures: {benutzt: {}}}}};
  assert.equal(dropDoubles(program), 1);
  assert.deepEqual(Object.keys(program.fixtures), ["LK", "benutzt", "einzeln"]);
  assert.equal(dropDoubles(program), 0);
});

test("Projektwechsel: das Pult wechselt zuerst, sonst schreibt es alte Seiten in das neue Projekt", async () => {
  const {readFile} = await import("node:fs/promises");
  const source = await readFile(new URL("../public/app.js", import.meta.url), "utf8"), body = source.slice(source.indexOf("function reloadProject("));
  assert.ok(body.indexOf("lightkeyWorkspace?.reload(state.lightkey)") < body.indexOf("renderRig()"));
});
