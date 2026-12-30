import test from "node:test";
import assert from "node:assert/strict";
import {genericProfiles,botexPack,validateProfile} from "../public/profile-model.mjs";
import {profileMode,occupied} from "../public/patch-model.mjs";
import {cellMaps} from "../public/lightkey-fixtures.mjs";
import {incidentFixturePatch} from "../public/universe-output.mjs";
import {understand} from "../public/ai-understand.mjs";
import {readPhotoText} from "../public/ai-tools.mjs";

test("Dimmerpacks: getrennte Ausgänge, Botex auch parallel",()=>{
  for (const profile of [...genericProfiles.filter(p=>p.id.startsWith("generic-dimmer-pack-")),botexPack]) {
    assert.deepEqual(validateProfile(profile),[]);
    const mode=profile.modes[0];
    const cells=cellMaps({definition:profile},mode);
    assert.equal(new Set(cells.map(cell=>cell.intensity)).size,mode.footprint);
    assert.ok(mode.channels.every(c=>c.blackout===0 && c.default===0));
  }
  for(const [modeId,slots] of [["parallel",[10]],["separate",[10,11,12,13]]]){
    assert.deepEqual(occupied({definition:botexPack,start:10,profileRef:{modeId}}),slots);
  }
});
test("Ungültige Moduslisten brechen Patch und Protokoll nicht ab",()=>{
  for(const modes of [undefined,{},[null],[{id:"a",footprint:1e10}]]){
    const fixture={definition:{modes},profileRef:{modeId:"a"}};
    assert.equal(profileMode(fixture),undefined);
    assert.equal(incidentFixturePatch([fixture])[0].footprint,undefined);
  }
});
test("LUMI erkennt Hilfe auf Deutsch und Englisch",()=>{
  for (const [q,intent] of [["Wie hole ich Geräte aus dem Lager zurück?","storage"],["How do I restore fixtures from storage?","storage"],["LUMI, Botex MPX-405","equipment"],["Vollbild beenden","windowHelp"],["Bilderkennung","photoTips"],["Leistungsstufen","tiers"]]) assert.equal(understand(q,{}).intent,intent);
});
test("OCR wiederholt keine Treffer und prüft vor erneutem Lesen die Ausgabe",async()=>{
  let calls=0;
  assert.equal((await readPhotoText({},async()=>({text:"001"}),()=>calls++)).text,"001");
  assert.equal(calls,1);
  await assert.rejects(readPhotoText({},async()=>({text:""}),()=>{if(++calls===3)throw Error("live");}),/live/);
});

import {venueLayout,createObject} from "../public/room-model.mjs";
import {brandLogo} from "../public/brand-assets.mjs";
import {existsSync} from "node:fs";
test("Orte behalten Maße und Objekte ohne Bilder und Kabelverweise",()=>{
  const room={width:12,height:5,depth:20,background:{src:"data:image/png;base64,ABCD"}};
  const item={...createObject("cameraTripod",room),id:"example"};
  const layout=venueLayout({room,overlays:[item,null]});
  assert.equal(layout.room.background,undefined);
  assert.equal(layout.overlays.length,1);
  assert.equal(layout.overlays[0].kind,"cameraTripod");
  assert.equal(layout.overlays[0].id,undefined);
  assert.equal(item.id,"example");
  assert.deepEqual(venueLayout(layout),layout);
  assert.equal(understand("Wie kann ich einen Raum hinzufügen?",{}).intent,"venues");
});
test("Herstellerlogos sind offline und unabhängig von der Schreibweise",()=>{
  for(const name of ["Chauvet DJ","botex","CAMEO","Stairville","MA Lighting"])assert.ok(existsSync(new URL("../public"+brandLogo(name).url,import.meta.url)));
  assert.equal(brandLogo("Unbekannt"),null);
});
