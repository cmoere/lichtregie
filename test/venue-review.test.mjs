import test from "node:test";
import assert from "node:assert/strict";
import * as scan from "../public/webscan.mjs";
import * as space from "../public/desk-space.mjs";
import {createObject,searchRoomObjects} from "../public/room-model.mjs";
import {inspectViews} from "../public/lumi-photo.mjs";

test("repeat measurements flag differences per axis and swapped floor dimensions",()=>{
  const base={width:10,depth:20,height:4};
  const result=scan.compareScans?.(base,{width:10.01,depth:21,height:4});
  assert.deepEqual(result?.issues,["depth"]);
  assert.equal(scan.compareScans(base,{width:20,depth:10,height:4}).swapped,true);
  assert.throws(()=>scan.compareScans(base,{...base,height:0}));
});
test("new church and event props are searchable and instantiable",()=>{
  for (const [query,id] of [["Adventskranz","adventWreath"],["Bühnenflügel","playbackWing"],["Opferstock","offeringBox"],["Taufkerze","baptismCandle"]]) {
    assert.ok(searchRoomObjects(query).includes(id));
    assert.equal(createObject(id,{width:12,depth:16,height:5}).kind,id);
  }
});
test("audience seats follow stage width and keep seated eye height",()=>{
  const near=space.seatPose?.("rowFront"), far=space.seatPose?.("rowBack");
  assert.equal(near?.eye,1.2);
  assert.ok(far.distance>near.distance);
  assert.ok(space.seatPose("rowLeft").offset<0);
});
test("LUMI keeps conflicting address evidence with its source, including multiple readings per photo",()=>{
  const result=inspectViews([{name:"a.jpg",text:"DMX 001 · DMX 022"},{name:"b.jpg",text:"DMX 022"}],[]);
  assert.equal(result.different,true);
  assert.deepEqual(result.evidence.addresses,[{value:1,images:["a.jpg"]},{value:22,images:["a.jpg","b.jpg"]}]);
});

import * as orders from "../public/service-order.mjs";
test("requesting a draft in LUMI reuses attached service order text without treating ordinary questions as commands",()=>{
  const docs=[{pages:["Einlass","Lesung\nSegen"]}];
  assert.equal(orders.orderDraftText?.("Erstelle einen Ablauf aus dem Dokument",docs),"Einlass\nLesung\nSegen");
  assert.equal(orders.orderDraftText("Wann beginnt der Ablauf?",docs),null);
  assert.equal(orders.orderDraftText("Plane den Gottesdienst",[]),"");
});

import * as store from "../public/lumi-store.mjs";
test("local memory backup strips identity and does not overwrite existing notes or import chats",()=>{
  const existing={kind:"note",id:"old",scope:"Kirche",title:"Abend",text:"Gold",group:3};
  const data=store.exportNotes?.([existing,{...existing,id:"new",text:"Blau"},{kind:"chat",messages:["private"]}]);
  assert.ok(data && !data.includes("Kirche") && !data.includes("private"));
  const additions=store.importNotes(data,[existing]);
  assert.equal(additions.length,1);
  assert.equal(additions[0].text,"Blau");
  assert.notEqual(additions[0].id,"new");
  assert.throws(()=>store.importNotes('{"notes":[{"kind":"chat"}]}',[]));
});
test("knowledge results find more than the first page with spelling variations",()=>{
  const matches=store.matchingPages?.(["Einleitung","Bühne links","Bühne rechts"],"bühne");
  assert.deepEqual(matches?.map(m=>m.page),[2,3]);
});

import * as events from "../public/event-log.mjs";
test("calendar export stays on the given local day, escapes text and folds Unicode lines",()=>{
  const entry={id:"71cc2fc3-626a-42f3-9169-5b94935b78e4",title:"Gottesdienst, Advent",place:"Köln;"+ "Ä".repeat(90),day:"2026-12-31",responsible:"private"};
  const calendar=events.calendarFile?.(entry,new Date("2026-11-15T17:00:00Z"));
  assert.ok(calendar?.includes("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101"));
  assert.ok(calendar.includes("SUMMARY:Gottesdienst\\, Advent"));
  assert.ok(!calendar.includes("private"));
  assert.ok(calendar.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
  assert.equal(events.calendarFile({...entry,day:""}),null);
});
test("LUMI retrieves relevant resolved faults only, omitting people's names",()=>{
  const log={events:[{id:"s",title:"Sonntag"}],records:[
    {type:"fault",event:"s",description:"Dimmer tauschen",person:"Küster",outcome:"open"},
    {type:"fault",event:"s",description:"Dimmer neu adressiert",person:"Küster",outcome:"done"},
    {type:"fault",event:"s",description:"Kabel ersetzt",outcome:"done"}]};
  const hits=store.solvedFaults?.("Wie haben wir den Dimmer repariert?",log);
  assert.deepEqual(hits,[{title:"Sonntag",text:"Dimmer neu adressiert"}]);
});

import * as output from "../public/universe-output.mjs";
test("WLED follows the opted-in session master, blackout turns the device off, zero never becomes brightness one",()=>{
  const config={host:"192.168.10.5",on:true,segment:1,color:"#ff9900",brightness:150};
  const command=output.followWled;
  assert.equal(command?.(config,{master:50,blackout:false})?.brightness,75);
  assert.equal(command(config,{master:0,blackout:false}).on,false);
  assert.equal(command(config,{master:100,blackout:true}).on,false);
  assert.equal(command(config,{master:NaN,blackout:false}).on,false);
  assert.equal(config.brightness,150);
});
test("WLED coalesces pending slider changes and drops stale levels after stop",async()=>{
  const sent=[],waiting=[];
  const link=output.wledLink?.(data=>new Promise(resolve=>{sent.push(data);waiting.push(resolve);}),()=>{});
  assert.ok(link);
  const target={host:"192.168.10.5",on:true,segment:1,color:"#ff9900",brightness:150};
  link.start(target,{master:100});
  link.update({master:50});link.update({master:25});link.update({blackout:true,master:25});
  assert.equal(sent.length,1);
  waiting.shift()();await new Promise(setImmediate);
  assert.equal(sent.length,2);
  assert.equal(sent[1].on,false);
  link.update({master:25});link.stop();waiting.shift()();await new Promise(setImmediate);
  assert.equal(sent.length,2);
  assert.equal(link.active,false);
});

test("preview uses the actual profile range for gobo shapes and never guesses unnamed slots",()=>{
  const mode={channels:[{id:"g",function:"gobo",ranges:[{min:0,name:"Open"},{min:16,name:"Stern"},{min:32,name:"Gobo 3"}]},
    {id:"f",function:"frost"},{id:"i",function:"iris"}]};
  const map={custom:{wheel:{channel:"g",settings:[[16,31],[32,47]]},frost:{channel:"f",settings:[[0,255]]},iris:{channel:"i",settings:[[0,255]]}}};
  const optical=space.previewOptics?.(map,mode,{wheel:[0,0],frost:[0,.5],iris:[0,.6]});
  assert.equal(optical?.shape,"star");
  assert.equal(optical.frost,.5);
  assert.equal(optical.iris,.6);
  assert.equal(space.previewOptics(map,mode,{wheel:[1,0]}).shape,null);
  assert.equal(space.previewOptics(map,mode,{wheel:[4,0]}).shape,null);
});
