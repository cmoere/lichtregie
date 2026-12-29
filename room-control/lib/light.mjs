// Turns "this area at 60 % in warm white" into DMX values. The calculation itself is that of PGB Light (same profiles, same
// engine, same safety check); this file only says what each fixture of the room should show.
import {adoptPatch, deskMode} from "../../public/desk-convert.mjs";
import {createLightkeyEngine} from "../../public/lightkey-engine.mjs";
import {fadeMap} from "../../public/frame-fade.mjs";
import {bindDefinition} from "../../public/patch-model.mjs";
import {newLight} from "../../public/show-model.mjs";
import {assertSafeProfiles, outputUniverseLevels} from "../../public/universe-output.mjs";

const rgb = value => [1, 3, 5].map(offset => parseInt(value.slice(offset, offset + 2), 16) / 255);
const emptyProgram = () => ({format: 1, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [], bindings: [], settings: {bpm: 120}, stage: {}, raw: {}});

/** fixtures: devices of the patch in the form of PGB Light; universes: [{id}]. */
export function createLight({fixtures, universes}) {
  const usable = [], problems = [];
  for (const fixture of fixtures) {
    try { assertSafeProfiles([fixture]); usable.push(fixture); }
    catch (error) { problems.push({id: fixture.id, message: error.message}); }
  }
  const program = emptyProgram();
  adoptPatch(program, usable);
  const uuids = new Map(Object.entries(program.fixtures).map(([uuid, info]) => [info.fixture, uuid]));
  const cache = new Map();
  /** Channel values of one fixture at full brightness in a colour (null: white light) and with a share of its white LEDs. */
  function plain(fixture, color, white) {
    const key = `${fixture.id}|${color}|${white}`;
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 2000) cache.clear();
    const uuid = uuids.get(fixture.id), engine = createLightkeyEngine(program, {now: () => 0}), map = program.fixtures[uuid]?.map ?? {color: {}};
    engine.override(uuid, "Intensity", {intensity: 1});
    engine.override(uuid, "Color", {color: color ? rgb(color) : [1, 1, 1], white: white ?? (color ? 0 : 1)});
    const index = usable.indexOf(fixture), out = engine.lights(engine.output(), usable, deskMode)[index];
    const values = {...out?.values}, mode = deskMode(fixture);
    // Warm white LEDs are what a hall light is for: without a chosen colour they light up together with the others.
    const share = white ?? (color ? 0 : 1);
    for (const name of ["warm-white", "cold-white"]) {
      for (const channel of mode?.channels ?? []) if (channel.function === name && !values[channel.id]) values[channel.id] = Math.round(share * (channel.fine ? 65535 : 255));
    }
    const light = fixture.profileRef ? {...newLight(), values} : {...newLight(), level: 100, color: color ?? "#ffffff"};
    cache.set(key, light);
    return light;
  }
  return {
    problems,
    fixtures: usable,
    fades: fadeMap(usable),
    /** wanted(fixture) → {level 0–100, color "#rrggbb" | null, white 0–1 | null, look: light of PGB Light | null}. master: 0–100. */
    frames(wanted, master = 100) {
      const list = usable.map(fixture => ({fixture: bindDefinition({...fixture, groups: [fixture.id]}, fixture.definition), wish: wanted(fixture) ?? {level: 0}}));
      const lights = list.map(({fixture, wish}, index) => wish.look && !wish.color && wish.white == null ? {...newLight(), ...wish.look, effect: null, pixelEffect: undefined} : plain(usable[index], wish.color ?? null, wish.white ?? null));
      const levels = new Map(list.map(({fixture, wish}) => [fixture.id, Math.min(100, Math.max(0, wish.level ?? 0))]));
      return outputUniverseLevels({fixtures: list.map(item => item.fixture), lights, universes, master, blackout: false}, 0, null, {levels, flash: new Set(), solo: new Set()});
    }
  };
}
