import assert from "node:assert/strict";
import {test} from "node:test";
import {regieStartTiming} from "../public/ambient.mjs";
import {interfaceRouteObjects, normalizeRoom, objectMeters} from "../public/room-model.mjs";
import {normalizeRoomLight} from "../public/room-light.mjs";
import {defaultUniverses} from "../public/patch-model.mjs";
import {newLight,profileChannels,restoreProject} from "../public/show-model.mjs";
import {outputUniverseLevels} from "../public/universe-output.mjs";

test("Tageslicht-Szenen ändern nur die vorgesehenen Gerätegruppen und bleiben im Projekt erhalten",()=>{
  const fixtures = [1,2].map(address=>({id:"test-"+address,name:"Dimmer "+address,profile:"dimmer",
    channels:profileChannels("dimmer",address),groups:address===1?["Uplights"]:[]}));
  const roomLight = normalizeRoomLight({active:"bright",groups:{Uplights:{bright:30,dark:60}}});
  const show = restoreProject({version:2, fixtures, lights:fixtures.map(()=>({...newLight(),level:100})),
    cues:[],active:-1,universes:defaultUniverses(),master:100,blackout:false,roomLight});
  assert.deepEqual(outputUniverseLevels(show)[1].slice(0,2),[77,255]);
  show.roomLight.active = "dark";
  assert.deepEqual(outputUniverseLevels(show)[1].slice(0,2),[153,255]);
  show.roomLight.active = "normal";
  assert.deepEqual(outputUniverseLevels(show)[1].slice(0,2),[255,255]);
});

test("Lichtimpuls adressiert nur den gewählten Dimmer und bleibt im Blackout aus",()=>{
  const fixtures = [1,2].map(address=>({id:"test-"+address,name:"Dimmer "+address,profile:"dimmer",
    channels:profileChannels("dimmer",address),universe:1}));
  const show = {fixtures,lights:[newLight(),{...newLight(),level:40}],universes:defaultUniverses(),master:50,blackout:false};
  const identify = {id:"test-1",strength:1};
  assert.deepEqual(outputUniverseLevels(show,0,null,null,identify)[1].slice(0,2),[26,51]);
  assert.deepEqual(outputUniverseLevels(show)[1].slice(0,2),[0,51]);
  assert.deepEqual(outputUniverseLevels({...show,blackout:true},0,null,null,identify)[1].slice(0,2),[0,0]);
});

test("Zeitstatus orientiert sich am geplanten Start und der bestätigten Startzeit",()=>{
  const state = {onAir:true,serverNowMs:1_000_000,serviceTiming:{plannedAtMs:900_000}};
  assert.equal(regieStartTiming(state).text,"Start überfällig · 1:40");
  assert.equal(regieStartTiming({...state,serviceTiming:{...state.serviceTiming,startedAtMs:960_000}}).text,"Pünktlich gestartet");
  assert.equal(regieStartTiming({...state,serviceTiming:{...state.serviceTiming,startedAtMs:961_000}}).text,"Verspätet gestartet · 1:01");
  assert.equal(regieStartTiming({...state,onAir:false}),null);
  assert.equal(regieStartTiming({onAir:true}),null);
});

test("Der EUROLITE-Signalweg besteht aus benannten, editierbaren Raumobjekten",()=>{
  const room = normalizeRoom({});
  const objects = interfaceRouteObjects(room);
  assert.equal(objects.filter(object=>object.kind==="line").length,4);
  assert.ok(objects.some(object=>object.name==="EUROLITE MK2"));
  assert.ok(objects.every(object=>!object.locked && objectMeters(object,room).w>0));
});
