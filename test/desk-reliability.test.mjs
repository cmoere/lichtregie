import {createLightkeyEngine} from "../public/lightkey-engine.mjs";
import {createLightkeyControl} from "../public/lightkey-control.mjs";
globalThis.document={addEventListener(){},removeEventListener(){}};
globalThis.addEventListener=globalThis.removeEventListener=globalThis.cancelAnimationFrame=()=>{};
import test from "node:test";
import assert from "node:assert/strict";
import {inspectLight} from "../public/lumi-diagnosis.mjs";
import {showLumiShortcut} from "../public/builtin-ai.mjs";
import {importLightkeyProject} from "../public/lightkey-import.mjs";
import {readFileSync} from "node:fs";
import * as controls from "../public/lightkey-control.mjs";

function setup(t){
const line=(id,name)=>({kind:"cuelist",id,name,cues:["a","b","c"]});
const p={pages:[{name:"Sonntag",id:"s",items:[line("L1","Ablauf"),line("L2","Zugabe")]}],settings:{},cues:Object.fromEntries(["a","b","c"].map(k=>[k,{name:k,fadeIn:0,fadeOut:0,hold:3,intensity:1,items:[]}])) ,sequences:{},presets:{},fixtures:{},bindings:[]};
let now=0;
const engine=createLightkeyEngine(p,{now:()=>now});
const ctl=createLightkeyControl({engine,getProgram:()=>p,request:()=>{throw Error("no-network")}});

t.after(()=>ctl.destroy());
return {p,engine,osc:path=>ctl.handleOsc("/live/"+path,[]),tick:seconds=>{now+=seconds;engine.follow();engine.output();}};
}

test("OSC pause keeps the cue active and resumes only the remaining hold",t=>{
  const {engine,osc,tick}=setup(t);
  osc("start"); tick(1); osc("pause"); tick(4);
  assert.equal(engine.cuelistState("L1").index,0);
  assert.equal(engine.cueActive("a"),true);
  assert.equal(engine.cuelistTiming("L1").elapsed,1);
  osc("resume"); osc("resume"); tick(1.9);
  assert.equal(engine.cuelistState("L1").index,0);
  tick(.2);
  assert.equal(engine.cuelistState("L1").index,1);
});
test("OSC names one list, preserves pause on restore and never wakes a stopped list",t=>{
  const {engine,osc,tick}=setup(t);
  const send=cmd=>osc("Sonntag/cuelist/Zugabe/"+cmd);
  send("start");tick(1);send("togglePaused");
  assert.equal(engine.cuelistState("L2").paused,true);
  engine.importState(engine.exportState());tick(10);
  assert.equal(engine.cuelistState("L2").index,0);
  assert.equal(engine.cuelistState("L1").index,-1);
  send("togglePaused");tick(2);assert.equal(engine.cuelistState("L2").index,1);
  send("stop");send("resume");assert.equal(engine.cuelistState("L2").index,-1);
});
test("LUMI shows the actual list dimmer, ignoring other lists with the same cue",t=>{
  const {engine,osc,p}=setup(t);
  p.fixtures.u={fixture:"f",map:{intensity:"d"}};
  p.presets.front={fixtures:{u:{features:["Intensity"],segments:[{intensity:1}]}}};
  p.cues.a.items=[{kind:"preset",id:"front"}];
  osc("start");engine.setFrameModifier("L1","intensity",0);
  assert.equal(engine.output().values.u.intensity,0);
  const facts={program:p,cues:[{id:"a",active:true,fixtures:["f"]}],runtime:{design:{levels:engine.intensitySources?.()}},universes:[]};
  const info=inspectLight(facts,{id:"f"},new Map([["f",{level:0}]]));
  assert.deepEqual(info.dimmers,[{cue:"a",name:"Ablauf",kind:"cuelist",percent:0}]);
});
test("Explicit LUMI off beats installed and auto",()=>{
  assert.equal(showLumiShortcut({enabled:false,installed:true,auto:true,asked:true}),false);
});
test("Imported bindings without an action are reported with address",()=>{
  const {report}=importLightkeyProject(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj",import.meta.url)));
  assert.ok(report.warnings.some(s=>/DMX.*1.*1/.test(s)));
});
test("MIDI learn distinguishes two controllers with the same channel and CC",()=>{
  const trigger=controls.learnMidiTrigger?.("Keys",0xb2,4);
  assert.equal(trigger?.port,"Keys");
  assert.equal(trigger.channel,2);
  assert.equal(trigger.note,4);
});

import * as checks from "../public/project-check.mjs";
function service(t){
  const desk=setup(t),{p}=desk;
  const entry={features:["Intensity"],segments:[{intensity:1}]};
  p.fixtures={u:{fixture:"f",name:"Front"},v:{fixture:"g",name:"Side"}};
  p.presets={light:{fixtures:{u:entry,v:entry}},zero:{fixtures:{u:{features:["Intensity"],segments:[{intensity:0}]}}}};
  Object.assign(p.cues.a,{items:[{kind:"preset",id:"light"}],fadeIn:4,fadeOut:4});
  p.cues.b.items=[{kind:"preset",id:"zero"}];
  p.pages[0].items[0].skip=["c"];
  return desk;
}
test("per-fixture fades override property curves without a jump on reversal",t=>{
  const {p,engine,tick}=service(t);
  p.cues.a.fixtureCurves={u:{Intensity:"slow"}};
  p.cues.a.propertyCurves={Intensity:"fast"};
  engine.setCue("a",true);tick(2);
  assert.equal(engine.preview().values.u.intensity,.25);
  assert.equal(engine.preview().values.v.intensity,.75);
  engine.setCue("a",false);assert.equal(engine.preview().values.u.intensity,.25);
  tick(2);assert.equal(engine.preview().values.u.intensity,.1875);
});
test("virtual rehearsal follows skip flags, sees a dark transition and leaves live state alone",t=>{
  const {p,engine}=service(t);
  engine.setMaster(.75);
  const before=JSON.stringify([engine.exportState(),p]);
  const rows=checks.rehearseList?.(p,"L1");
  assert.deepEqual(rows?.map(row=>row.id),["a","b"]);
  assert.equal(rows[0].lit,2);
  // Three seconds of hold leave the side light fading out for another second.
  assert.equal(rows[1].lit,1);
  assert.equal(JSON.stringify([engine.exportState(),p]),before);
});
test("audit differentiates missing intensity, explicit zero, storage and empty cues",t=>{
  const {p}=service(t);
  p.storage=["v"];
  p.presets.light.fixtures.u={features:["Intensity"],segments:[{}]};
  const rows=checks.auditCues?.(p);
  assert.deepEqual(rows?.[0].stored,["Side"]);
  assert.deepEqual(rows[0].missingIntensity,["Front"]);
  assert.equal(rows[1].status,"values");
  assert.equal(rows[2].status,"empty");
});

test("rehearsal flags total dimmer loss once the outgoing fade has ended",t=>{
  const {p}=service(t);
  p.cues.b.hold=5;
  assert.equal(checks.rehearseList(p,"L1")[1].dark,true);
});

import {normalizeUniverse} from "../public/patch-model.mjs";
import * as store from "../public/lumi-store.mjs";
test("sACN priority survives normalization with strict bounds",()=>{
  const route={id:1,kind:"sacn",address:12,multicast:true,priority:72};
  assert.equal(normalizeUniverse(route).priority,72);
  assert.equal(normalizeUniverse({...route,priority:201}),null);
});
test("OSC observes lock and names list modifiers with normalized values",t=>{
  const {p,engine,osc}=setup(t);
  const locked=createLightkeyControl({engine,getProgram:()=>p,isLocked:()=>true});
  try {locked.handleOsc("/live/start",[]);assert.equal(engine.cueActive("a"),false);}
  finally {locked.destroy();}
  const ctrl=createLightkeyControl({engine,getProgram:()=>p});
  try {
    ctrl.handleOsc("/live/Sonntag/cuelist/Zugabe/modifier/intensity",[.4]);
    assert.equal(engine.frameModifierValues("L2").intensity,.4);
    assert.equal(engine.frameModifierValues("L1").intensity,1);
  } finally {ctrl.destroy();}
});
test("14-bit CC pairs do not mix inputs and relative encoders stop at zero",()=>{
  const pair=controls.controllerValue, state=new Map(), trigger={channel:0,note:3,mode:"14bit"};
  assert.equal(pair?.(state,trigger,"A",3,64),8192/16383);
  assert.equal(pair(state,trigger,"B",35,1),undefined);
  assert.equal(pair(state,trigger,"A",35,1),8193/16383);
  assert.equal(pair(state,{...trigger,mode:"relative"},"A",3,127,.005),0);
});
test("old project snapshots are excluded from LUMI answers until reviewed",()=>{
  const old={kind:"note",title:"Beleuchtung",text:"Frontscheinwerfer",snapshot:"Geräte"};
  assert.deepEqual(store.memories("Frontscheinwerfer",[old],[["Geräte","Andere Geräte"]]),[]);
  assert.deepEqual(store.memories("Frontscheinwerfer",[old],[["Geräte","Frontscheinwerfer"]]),[old]);
});

test("feedback sends fine CC to the mapped controller only, never relative encoders",()=>{
  const binding={source:"midi",action:{type:"SetMaster"},trigger:{channel:0,note:3,port:"Keys",command:191,mode:"14bit"}};
  const get=port=>controls.feedbackMessages?.([binding],{master:.5},()=>null,port);
  assert.deepEqual(get("Keys"),[[176,3,64],[176,35,0]]);
  assert.deepEqual(get("Other"),[]);
  binding.trigger.mode="relative";
  assert.deepEqual(get("Keys"),[]);
});

import * as listTools from "../public/cue-list.mjs";
test("dragging list cues makes independent buttons without duplicating shortcuts",t=>{
  const {p}=service(t), page={id:"target",items:[]};
  p.cues.a.shortcut="x";
  const added=listTools.dropCueButtons?.(p,page,{list:"L1",ids:["b","a","foreign"]},100,20);
  assert.equal(added?.length,2);
  assert.equal(p.cues[page.items[0].cue].name,"a");
  assert.notEqual(page.items[0].cue,"a");
  assert.equal(p.cues[page.items[0].cue].shortcut,undefined);
  assert.notEqual(page.items[1].rect.x,page.items[0].rect.x);
  assert.deepEqual(p.pages[0].items[0].cues,["a","b","c"]);
});
test("copy modifier setup transfers limits without changing cue references",()=>{
  const config={controls:["speed"],controlBounds:{speed:[1,3]},modifiers:{speed:2},cue:"a"};
  const target={cue:"b",controls:["intensity"]};
  listTools.copyModifiers?.(config,target);
  assert.deepEqual(target.controls,["speed"]);
  target.controlBounds.speed[1]=4;
  assert.equal(config.controlBounds.speed[1],3);
  assert.equal(target.cue,"b");
});

test("the imported empty dimmer can be rebuilt separately without changing the original cue",()=>{
  const {lightkey:p}=importLightkeyProject(readFileSync(new URL("./fixtures/PGB-Gottesdienst.lightkeyproj",import.meta.url)));
  const source="D45A8D88-7B6D-47BF-944B-5D27F5289625", original=structuredClone(p.cues[source]);
  const page={id:"new",kind:"buttons",items:[]};
  const item=checks.createDimmerCopy?.(p,source,page);
  assert.equal(item?.kind,"fader");
  p.pages.push(page);
  assert.deepEqual(p.cues[source],original);
  const engine=createLightkeyEngine(p,{now:()=>1});
  assert.equal(engine.cueActive(item.cue),false);
  engine.setFader(item.id,.5);
  const levels=Object.values(engine.preview().values).filter(i=>i.intensity===.5);
  assert.equal(levels.length,13);
  engine.setFader(item.id,0);
  assert.equal(engine.cueActive(item.cue),false);
  assert.equal(checks.createDimmerCopy(p,item.cue,page),null);
});

test("All cues off cancels future GO steps including paused lists",t=>{
  const {engine,osc,tick}=service(t);
  osc("start");
  engine.deactivateAll();
  tick(8);
  assert.equal(engine.cueActive("b"),false);
  assert.equal(engine.cuelistState("L1").running,false);
});
test("blind edits cannot stop the actual running list and cancel restores its current step",t=>{
  const {engine,osc,tick}=service(t);
  osc("start");tick(4);
  engine.setBlind("enter");
  engine.cuelistStop("L1");tick(3.1);
  assert.equal(engine.cuelistState("L1").running,false);
  engine.setBlind("cancel");
  assert.equal(engine.cuelistState("L1").index,1);
  assert.equal(engine.cueActive("b"),true);
});

test("property fade and fixture delay inherit independently, including an explicit instant transition", t => {
  const {p, engine, tick} = service(t);
  p.cues.a.propertyTiming = {Intensity: {fadeIn: 2, delayIn: 1}};
  p.cues.a.fixtureTiming = {u: {Intensity: {fadeIn: 0, delayIn: 2}}};
  engine.setCue("a", true);
  tick(1.5);
  assert.equal(engine.preview().values.u.intensity, 0);
  assert.equal(engine.preview().values.v.intensity, .25);
  tick(.5);
  assert.equal(engine.preview().values.u.intensity, 1);
  assert.equal(engine.preview().values.v.intensity, .5);
});
test("cuelist clock and rehearsal include the longest timed fade, scaled by the list", t => {
  const {p, engine, tick} = service(t);
  p.cues.a.propertyTiming = {Intensity: {fadeIn: 4, delayIn: 2}};
  p.pages[0].items[0].modifiers = {fadeTime: .5};
  engine.cuelistGo("L1");
  assert.equal(engine.cuelistTiming("L1").fade, 3);
  assert.equal(checks.rehearseList(p,"L1")[0].span, 6);
  tick(5.5);
  assert.equal(engine.cuelistState("L1").index, 0);
  tick(.5);
  assert.equal(engine.cuelistState("L1").index, 1);
});
test("delayed release outlives the base fade and can reverse with no jump", t => {
  const {p, engine, tick} = service(t);
  Object.assign(p.cues.a, {fadeIn: 0, fadeOut: 0, hold: -1,
    propertyTiming: {Intensity: {fadeIn: 1, fadeOut: 2, delayOut: 1}}});
  engine.setCue("a", true, {fade: 0});
  assert.equal(engine.preview().values.u.intensity, 1);
  engine.setCue("a", false);
  tick(2);
  assert.equal(engine.preview().values.u.intensity, .5);
  engine.setCue("a", true);
  assert.equal(engine.preview().values.u.intensity, .5);
  tick(1);
  assert.equal(engine.preview().values.u.intensity, 1);
  engine.setCue("a", false, {fade: 0});
  assert.equal(engine.preview().values.u.intensity ?? 0, 0);
});
