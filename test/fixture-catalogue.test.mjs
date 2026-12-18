import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {isDangerousFunction} from "../public/profile-model.mjs";
import {bindDefinition, defaultUniverses} from "../public/patch-model.mjs";
import {newLight} from "../public/show-model.mjs";
import {assertSafeProfiles, outputUniverseLevels} from "../public/universe-output.mjs";
import {mapFromMode} from "../public/lightkey-fixtures.mjs";

test("Der Katalog lädt Herstellerprofile mit Quellen, Pixelzuordnung und sicheren DMX-Standardwerten",async()=>{
  const files = {
    "/catalogue.json": JSON.stringify({fixtures:[]}),
    "/extra.json": await readFile(new URL("../public/fixture-catalogue-extra.json",import.meta.url))
  };
  let loadCatalogues;
  let result;
  globalThis.self = {
    addEventListener(_type,listener) { loadCatalogues=listener; },
    postMessage(data) { result=data; }
  };
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async path=>new Response(files[path]);
    await import("../public/fixture-catalogue-worker.mjs");
    await loadCatalogues({data:{url:"/catalogue.json",extraUrl:"/extra.json"}});
  } finally {
    delete globalThis.self;
    globalThis.fetch = originalFetch;
  }
  assert.equal(result.error,undefined);
  const profiles = new Map(result.profiles.map(profile=>[profile.model,profile]));
  for (const [model,footprints] of Object.entries({
    ApeCoin:[4,8,7], "Flood 15":[4,8,7], "Neon Tube":[4,8,7], Stripe:[4,8,7],
    "Neon Tube PIX":[4,7,32,64,128], "Stripe PIX":[4,7,32,64], Marvel:[6,12,7,36,54], Vegas:[4,7,8,100]
  })) {
    assert.deepEqual(profiles.get(model).modes.map(({footprint})=>footprint),footprints,model);
  }
  const channels = profiles.get("Neon Tube PIX").modes.at(-1).channels;
  assert.equal(channels.at(-1).pixel,"pixel-32");
  assert.equal(channels.at(-1).function,"warm-white");
  const [,effects,symbols] = profiles.get("Vegas").modes;
  assert.ok(effects.channels.slice(5).every(channel=>isDangerousFunction(channel.function)));
  assert.deepEqual(effects.channels[5].ranges[0].sourceIds,["apelabs"]);
  assert.equal(symbols.channels[7].ranges[63].name,"Schachbrett");
  const chauvet = [...profiles.values()].filter(profile=>profile.manufacturer==="Chauvet DJ");
  assert.equal(chauvet.length,9);
  assert.equal(chauvet.flatMap(profile=>profile.modes).length,29);
  for (const definition of chauvet) {
    assert.match(definition.sources[0].url,/^https:\/\/www\.chauvetdj\.com\//);
    for (const mode of definition.modes) {
      const fixture=bindDefinition({id:"test",name:definition.model,profile:"custom",start:1,universe:1,
        profileRef:{id:definition.id,revision:1,modeId:mode.id}},definition);
      assertSafeProfiles([fixture]);
      const state={fixtures:[fixture],lights:[newLight()],universes:defaultUniverses(),master:100,blackout:false};
      const frame=outputUniverseLevels(state)[1];
      assert.deepEqual(frame.slice(0,mode.footprint),Array(mode.footprint).fill(0),mode.name);
    }
  }
  const spot=profiles.get("Intimidator Spot 160 ILS");
  assert.equal(mapFromMode(spot.modes[1]).tilt.range,229);
  const mover=bindDefinition({id:"moving",name:spot.model,profile:"custom",start:1,universe:1,
    profileRef:{id:spot.id,revision:1,modeId:"11ch"}},spot);
  const lights=[{...newLight(),values:{"channel-9":34,"channel-10":152,"channel-11":217}}];
  const guarded=outputUniverseLevels({fixtures:[mover],lights,universes:defaultUniverses(),master:100,blackout:false})[1];
  assert.deepEqual(guarded.slice(8,11),[0,0,0],"Stroboskop, Reset und Bewegungsvorlage bleiben aus");
  assert.equal(profiles.get("COLORband PiX ILS").modes.at(-1).channels[35].pixel,"zone-12");

  const manufacturerModes = {
    "Q-SPOT 40 TW":[1,2,3,3,8], "ROOT PAR TW":[1,2,3,3,7,2,3,4,4,8], "F1 T":[1,2,2,3,4,5],
    "INSTANT HAZE 1400 G2":[2], "INSTANT FOG 1700 T PRO":[1,3],
    "KL Fresnel 4 CW":[1,2,3,4,5], "KL Fresnel 6 CW":[1,2,3,4,5],
    "Element H IP":[6,8,9,12,14,15,17], "H2O DMX IR":[3], "LED KLS-60 WW":[1,3,4,5,7,8], "AKKU KLS-180":[3,4,8,21]
  };
  for (const [model,footprints] of Object.entries(manufacturerModes)) {
    const definition = profiles.get(model);
    assert.ok(definition, "Herstellerprofil fehlt: " + model);
    assert.deepEqual(definition.modes.map(({footprint})=>footprint),footprints,model);
    assert.equal(new Set(definition.modes.map(mode=>mode.id)).size,footprints.length,model);
    assert.equal(definition.sources[0].url,definition.manualUrl);
    assert.ok(definition.sources[0].page);
    for (const mode of definition.modes) {
      const fixture=bindDefinition({id:"test",name:model,profile:"custom",start:1,universe:1,
        profileRef:{id:definition.id,revision:1,modeId:mode.id}},definition);
      assertSafeProfiles([fixture]);
    }
  }
  assert.equal(profiles.get("F1 T").modes[1].channels[0].fine,2);
  assert.equal(profiles.get("F1 T").modes[2].channels[1].function,"shutter");
  assert.equal(profiles.get("ROOT PAR TW").modes.at(-1).channels[7].function,"timing");
  assert.equal(profiles.get("AKKU KLS-180").modes.at(-1).channels[19].pixel,"spot-4");
  assert.equal(profiles.get("LED KLS-60 WW").modes.at(-1).channels[6].function,"dimmer");
  assert.equal(profiles.get("H2O DMX IR").modes[0].channels[0].blackout,1);
  const program=profiles.get("Element H IP").modes.at(-1).channels[12];
  assert.ok(program.ranges.some(range=>range.min===26 && range.max===26 && /Widersprüchlich/.test(range.name)));
  const fresnel=profiles.get("F1 T");
  const fresnelFixture=bindDefinition({id:"fresnel",name:fresnel.model,profile:"custom",start:9,universe:1,
    profileRef:{id:fresnel.id,revision:1,modeId:"5ch"}},fresnel);
  const fresnelFrame=outputUniverseLevels({fixtures:[fresnelFixture],universes:defaultUniverses(),master:100,blackout:false,
    lights:[{...newLight(),values:{"channel-1":32769,"channel-3":128,"channel-4":127,"channel-5":244}}]})[1];
  assert.deepEqual(fresnelFrame.slice(8,13),[128,1,0,0,0],"16-Bit-Dimmung bleibt nutzbar, Stroboskop und Einstellungen bleiben inaktiv");
});
