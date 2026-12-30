import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import {migrateLook,previewMigration,normalizeUniverse} from "../public/patch-model.mjs";
import {inspectLight,isDiagnosis,lightChanges,compareLooks,comparisonQuery} from "../public/lumi-diagnosis.mjs";
import {showLumiShortcut} from "../public/builtin-ai.mjs";
import {projectFacts} from "../public/ai-project.mjs";
import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {midiFeedback} from "../public/lightkey-control.mjs";
import {sendWled} from "../lib/wled.cjs";
import {createMusicOsc,os2lStream} from "../lib/music-osc.cjs";

test("LUMI-Symbol folgt der Startauswahl, dem Download und dem installierten Modell",()=>{
  const initial={asked:false,auto:true,installed:false};
  const without={...initial,asked:true,auto:false};
  assert.equal(showLumiShortcut(initial),false);
  assert.equal(showLumiShortcut(without),false);
  assert.equal(showLumiShortcut({...without,auto:true}),true);
  assert.equal(showLumiShortcut({...without,installed:true}),true);
  assert.equal(showLumiShortcut({...without,download:{stage:"retry"}}),false);
});

test("LUMI trennt Vorschau, aktives Universum und manuelle Eingriffe",()=>{
  assert.ok(isDiagnosis("Warum leuchtet PAR 1 nicht?"));
  assert.ok(!isDiagnosis("Erstelle eine Szene mit hellem Licht"));
  const facts={universes:[{id:2,kind:"sacn"}],runtime:{output:true,master:0,blackout:true,universeIds:new Set([1]),
    design:{manual:[{id:"f",words:["Dimmer 0 %"]}]},presetIds:new Set(["p"])},
    cues:[{name:"Abend",active:true,fixtures:["f"]},{name:"Test",active:true,fixtures:["g"]}],
    program:{fixtures:{A:{fixture:"f"}},storage:["A"],presets:{p:{name:"Rot",fixtures:{A:{}}}}}};
  const lamp={id:"f",name:"PAR 1",start:3,end:7,universe:2};
  const before=inspectLight(facts,lamp,new Map([["f",{level:0}]]));
  assert.deepEqual(before.reasons,["storage","offline","blackout","master","zero"]);
  assert.deepEqual(before.presets,["Rot"]);
  assert.deepEqual(before.manual,["Dimmer 0 %"]);
  assert.equal(before.active.length,1);
  facts.runtime.universeIds.add(2);
  facts.program.storage=[];
  const after=inspectLight(facts,lamp,new Map());
  assert.equal(after.level,null);
  assert.ok(after.sending);
  assert.deepEqual(lightChanges(before,after).map(c=>c.key),["level","reasons"]);
});

test("LUMI berücksichtigt Cues und Presets mit reinen Effekten und vergleicht DMX-Werte",()=>{
  const program={fixtures:{A:{fixture:"f"}},presets:{p:{name:"Kerze",fixtures:{},effects:[{fixtures:["A"]}]}},
    cues:{c:{name:"Andacht",items:[{kind:"preset",id:"p"}]}}};
  const facts=projectFacts({fixtures:[{id:"f",name:"Front",universe:1,channels:[1,2,3,4]}],universes:[{id:1,kind:"usb"}]},
    {program,runtime:{output:true,active:new Set(["c"]),presetIds:new Set(["p"])}});
  const read=value=>inspectLight(facts,facts.fixtures[0],new Map([["f",{level:.5,channels:[[1,value]]}]]));
  assert.deepEqual(read(0).active.map(cue=>cue.name),["Andacht"]);
  assert.deepEqual(read(0).presets,["Kerze"]);
  assert.deepEqual(lightChanges(read(0),read(25)),[{key:"channels",before:["1=0"],after:["1=25"]}]);
});

test("LUMI vergleicht zwei Szenen unabhängig von laufenden Cues, Fader und Lager",()=>{
  const preset=value=>({effects:[],fixtures:{A:{features:["Intensity"],segments:[{intensity:value}],custom:{}}}});
  const cue=(name,id)=>({name,items:[{kind:"preset",id}],fadeIn:10,hold:-1,intensity:1});
  const program={settings:{bpm:120},fixtures:{A:{fixture:"f",map:{}}},presets:{p:preset(.8),q:preset(.3)},sequences:{},
    cues:{c:cue("Predigt","p"),d:cue("Abend","q")},pages:[{id:"page",items:[{id:"fader",kind:"fader",cue:"c",faderMax:.65}]}]};
  const facts={fixtures:[{id:"f"}],program,cues:[{id:"c",name:"Predigt"},{id:"d",name:"Abend"}]};
  const desk=createLightkeyEngine(program);
  desk.setFader("fader",1);
  assert.equal(desk.fader("fader"),.65);
  const state=structuredClone(program);
  assert.deepEqual(comparisonQuery("Vergleiche Abend mit Predigt",facts),["d","c"]);
  assert.equal(comparisonQuery("Vergleiche Geräteprofile",facts),null);
  const [row]=compareLooks(facts,"c","d",2);
  assert.equal(row.before.intensity,.8);
  assert.equal(row.after.intensity,.3);
  assert.deepEqual(program,state);
  assert.equal(desk.cueActive("d"),false);
  assert.equal(desk.cueActive("c"),true);
  program.storage=["A"];
  assert.equal(compareLooks(facts,"c","d").length,0);
});

test("Profilwechsel behält eindeutige Treffer und vermischt keine Dimmer",()=>{
  const channel=(id,number,name)=>({id,number,name,function:"intensity",min:0,max:255,ranges:[]});
  const old={channels:[channel("a",1,"A"),channel("b",2,"B")]};
  const mode={channels:[channel("a",4,"A")]};
  const light={values:{a:23,b:79}};
  assert.deepEqual(migrateLook(light,old,mode).values,{a:23});
  assert.equal(previewMigration(old,mode,[light]).lost,1);
  mode.channels=[channel("x",3,"B"),channel("y",4,"A")];
  assert.deepEqual(migrateLook(light,old,mode).values,{x:79,y:23});
  assert.equal(previewMigration(old,mode,[light]).lost,0);
  assert.deepEqual(migrateLook(light,old,{channels:[channel("d",1,"Main")]}).values,{});
});

test("Cue-Liste und Eigenschaftskurven wirken bei GO und beim Richtungswechsel",()=>{
  const list={kind:"cuelist",id:"l",cues:["c"],controls:["intensity"],controlBounds:{intensity:[.2,.8]}};
  const program={fixtures:{A:{fixture:"f",map:{}}},presets:{p:{effects:[],fixtures:{A:{features:["Intensity","Zoom"],segments:[{intensity:1,zoom:1}],custom:{}}}}},
    cues:{c:{items:[{kind:"preset",id:"p"}],propertyCurves:{Intensity:"slow",Zoom:"early"},fadeIn:4,fadeOut:4,hold:-1,intensity:1}},
    pages:[{id:"page",items:[list]}],settings:{bpm:120}};
  let time=0;
  const engine=createLightkeyEngine(program,{now:()=>time});
  engine.cuelistGo("l");
  time=2;
  const atHalf=engine.preview().values.A;
  assert.ok(Math.abs(atHalf.intensity-.2)<1e-6);
  assert.ok(atHalf.zoom>.7);
  engine.cuelistStop("l");
  assert.deepEqual(engine.preview().values.A,atHalf);
  time=4;
  assert.ok(Math.abs(engine.preview().values.A.intensity-.15)<1e-6);
  engine.setFrameModifier("l","intensity",0);
  assert.equal(engine.frameModifierValues("l").intensity,.2);
  engine.setFrameModifier("l","intensity",5);
  assert.equal(engine.frameModifierValues("l").intensity,.8);
});

test("Automatische Weiterschaltung berücksichtigt den Fade-Regler der Liste",()=>{
  const list={kind:"cuelist",id:"l",cues:["a","b"],controls:["fadeTime"]};
  const program={pages:[{id:"page",items:[list]}],cues:{a:{fadeIn:3,hold:1,items:[]},b:{items:[]}},presets:{},fixtures:{}};
  let time=0;
  const engine=createLightkeyEngine(program,{now:()=>time});
  engine.setFrameModifier("l","fadeTime",2);
  engine.cuelistGo("l");
  time=4.5;
  engine.follow();
  assert.ok(engine.cueActive("a"));
  time=7;
  engine.follow();
  assert.ok(engine.cueActive("b"));
});

test("Sequenzschritte setzen eigene Schlagzahl und Überblendkurve",()=>{
  const preset=intensity=>({effects:[],fixtures:{A:{features:["Intensity"],custom:{},segments:[{intensity}]}}});
  const program={settings:{bpm:120},fixtures:{A:{fixture:"f",map:{}}},presets:{p:preset(0),r:preset(1)},cues:{},pages:[],
    sequences:{q:{beatControlled:true,beatMultiplier:24,steps:[{preset:"p",beats:4,curve:"slow",fade:1},{preset:"r"}],crossfade:0,speed:1}}};
  let time=0;
  const engine=createLightkeyEngine(program,{now:()=>time});
  engine.setSequence("q",true);
  time=1.5;
  assert.equal(engine.sequenceStep("q"),0);
  assert.equal(engine.preview().values.A.intensity,.25);
  time=2.1;
  assert.equal(engine.sequenceStep("q"),1);
});

test("MIDI-Rückmeldung bleibt auf Kanal, Port und gültige Note/CC begrenzt",()=>{
  const send=(action,command=159,port="Wing")=>midiFeedback({source:"midi",trigger:{command,note:41,channel:3,port},action},
    {cueActive:id=>id==="c",fader:()=>.5,master:.2},()=>"B","Wing");
  assert.deepEqual(send({cue:"c",type:"ToggleCue"}),[147,41,127]);
  assert.deepEqual(send({cue:"d",type:"ToggleCue"}),[147,41,0]);
  assert.deepEqual(send({cue:"c",type:"CueIntensity"},191),[179,41,64]);
  assert.deepEqual(send({type:"SetMaster"},191),[179,41,25]);
  assert.equal(send({type:"SetMaster"},191,"Other"),undefined);
  assert.equal(send({type:"TapBeat"}),undefined);
});

test("sACN-Multicast ermittelt das Ziel ausschließlich aus dem Universum",()=>{
  const route={id:1,kind:"sacn",address:513,multicast:true,host:"239.1.2.3"};
  assert.equal(normalizeUniverse(route).host,"239.255.2.1");
  for (const address of [0,64000,1.1]) assert.equal(normalizeUniverse({...route,address}),null);
  assert.equal(normalizeUniverse({...route,multicast:false}),null);
  assert.equal(normalizeUniverse({...route,kind:"artnet"}),null);
});

test("WLED prüft Ziel, Daten und Bestätigung ohne Hardware",async()=>{
  const data={host:"192.168.3.22",on:true,color:"#ff9900",brightness:91,segment:2};
  const calls=[];
  const send=async(url,options)=>{calls.push([url,options.redirect,JSON.parse(options.body)]);return Response.json({success:true});};
  await sendWled(data,send);
  assert.deepEqual(calls[0],["http://192.168.3.22/json/state","error",{on:true,bri:91,seg:[{id:2,on:true,fx:0,col:[[255,153,0]]}]}]);
  await sendWled({...data,on:false},send);
  assert.deepEqual(calls[1][2],{on:false});
  for (const host of ["127.0.0.1","example.org","192.168.1.255","172.32.0.2","10.0.0.1:80","8.8.8.8"]) await assert.rejects(sendWled({...data,host},send));
  await assert.rejects(sendWled({...data,brightness:500},send));
  await assert.rejects(sendWled(data,async()=>Response.json({success:false})));
  assert.equal(calls.length,2);
});

test("OS2L liest getrennte und verkettete Frames, ignoriert Befehle und ungültiges Tempo",()=>{
  const beats=[],read=os2lStream(msg=>beats.push(msg.pos));
  assert.ok(read('{"evt":"button","name":"}"}{"evt":"be'));
  assert.ok(read('at","pos":41,"bpm":127.5} {"evt":"beat","pos":42,"bpm":900}'));
  assert.deepEqual(beats,[41]);
  assert.equal(read("{"+" ".repeat(8200)),false);
});

test("Lokaler OS2L-TCP-Eingang aktualisiert den Takt und schließt aktive Verbindungen",async t=>{
  const probe=net.createServer().listen(0,"127.0.0.1");
  await once(probe,"listening");
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  let now=100;
  const input=createMusicOsc({now:()=>now});
  await input.start(port,"os2l");
  t.after(()=>input.stop());
  const client=net.connect(port,"127.0.0.1");
  t.after(()=>client.destroy());
  await once(client,"connect");
  client.write('{"evt":"beat","bpm":125,"pos":42,"change":false}');
  for (let i=0;i<100 && !input.status().bpm;i++) await delay(10);
  assert.equal(input.status().bpm,125);
  assert.equal(input.status().pos,42);
  now+=2400;
  assert.equal(input.status().bpm,null);
  await input.stop();
  assert.equal(input.status().port,null);
});
