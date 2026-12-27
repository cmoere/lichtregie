import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {importLightkeyProject} from "../public/lightkey-import.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {mapFits, mapFromMode, mixes} from "../public/lightkey-fixtures.mjs";
import {bindDefinition, profileMode} from "../public/patch-model.mjs";
import {normalizeProfile} from "../public/profile-model.mjs";

const project = importLightkeyProject(readFileSync(new URL("../public/vorlagen/PGB-Gottesdienst.lightkeyproj", import.meta.url)));
const profiles = new Map(project.profiles.map(profile => [profile.id, normalizeProfile(profile)]));
const patched = (name, footprint) => {
  const fixture = project.fixtures.find(item => item.name === name), definition = profiles.get(fixture.profileRef.id);
  const modeId = footprint ? definition.modes.find(mode => mode.footprint === footprint).id : fixture.profileRef.modeId;
  return bindDefinition({...fixture, profileRef: {...fixture.profileRef, modeId}}, definition);
};
const entry = fixture => Object.entries(project.lightkey.fixtures).find(([, info]) => info.fixture === fixture.id);

test("importierte Kanalzuordnungen passen zum Modus, mit dem sie importiert wurden", () => {
  for (const fixture of project.fixtures) {
    const found = entry(fixture), mode = profileMode(bindDefinition({...fixture}, profiles.get(fixture.profileRef?.id)));
    if (found && mode) assert.equal(mapFits(found[1].map, mode), true, `${fixture.name}: ${JSON.stringify(found[1].map)}`);
  }
});

test("nach einem Moduswechsel gilt die Zuordnung des neuen Modus", () => {
  for (const [name, other, footprint] of [["P21", 8, 4], ["B1", 5, 3]]) {
    const map = entry(patched(name))[1].map;
    assert.equal(mapFits(map, profileMode(patched(name, other))), true);
    assert.equal(mapFits(map, profileMode(patched(name, footprint))), false, `${name} mit ${footprint} Kanälen hat keinen Dimmer`);
    // The other way round: a dimmer the map does not know would stay dark.
    assert.equal(mapFits(mapFromMode(profileMode(patched(name, footprint))), profileMode(patched(name, other))), false);
  }
});

test("P21 und B1 folgen ohne Dimmerkanal der Helligkeit und dem Master", () => {
  for (const [name, footprint] of [["P21", 4], ["B1", 3]]) {
    const fixture = patched(name, footprint), [uuid, info] = entry(fixture), mode = profileMode(fixture);
    const program = {...project.lightkey, fixtures: {[uuid]: {...info, map: mapFromMode(mode)}}};
    const red = (intensity, master = 1) => {
      const [out] = createLightkeyEngine(program, {now: () => 0}).lights({values: {[uuid]: {intensity, color: [1, 0, 0]}}}, [fixture], profileMode, master);
      return out.values["channel-1"];
    };
    assert.deepEqual([red(1), red(.5), red(0)], [255, 128, 0], name);
  }
});

test("nur Modi mit Farbe oder Dimmer eignen sich für Szenen", () => {
  const modes = profiles.get(project.fixtures.find(item => item.name === "P21").profileRef.id).modes;
  assert.deepEqual(modes.map(mode => [mode.footprint, mixes(mode)]), [[2, false], [4, true], [6, true], [8, true]]);
});
