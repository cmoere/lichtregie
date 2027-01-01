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

function movingDesk(grouped) {
  let now = 0;
  const preset = (pan, intensity, extra) => ({fixtures: {
    head: {features: ["PanTilt", "Intensity"], segments: [{pan, tilt: Math.PI / 2, intensity}]},
    room: {features: ["Intensity"], segments: [{intensity: extra}]}
  }});
  const cue = id => ({name: id, items: [{kind: "preset", id}], fadeIn: 0, fadeOut: 0, hold: -1, intensity: 1});
  const rect = x => ({x, y: 0, width: 100, height: 50});
  const p = {
    settings: {}, sequences: {}, presets: {Lobpreis: preset(-.7, 1, .4), Predigt: preset(.7, .8, .5)},
    fixtures: {head: {name: "Spot", fixture: "mh", minDimmer: .3, map: {intensity: "d", pan: {channel: "p", range: 540}}},
      room: {name: "Saallicht", fixture: "room"}},
    cues: {Lobpreis: cue("Lobpreis"), Predigt: {...cue("Predigt"), darkMove: {head: {before: .2, travel: 1, fade: .4}}}},
    pages: [{id: "live", name: "Sonntag", items: [
      {id: "L", kind: "button", cue: "Lobpreis", rect: rect(0)},
      {id: "P", kind: "button", cue: "Predigt", rect: rect(grouped ? 100 : 130)}
    ]}]
  };
  const desk = createLightkeyEngine(p, {now: () => now});
  return {p, desk, at(value) { now = value; return desk.output(); }};
}

for (const grouped of [true, false]) test("clicking the destination button moves only the selected head in black, group=" + grouped, () => {
  const {p, desk, at} = movingDesk(grouped);
  desk.toggleCue("Lobpreis", {source: "L"});
  at(0);
  desk.toggleCue("Predigt", {source: "P"});
  let frame = at(.1);
  assert.equal(frame.values.head.pan, -.7);
  assert.equal(frame.values.head.intensity, 0);
  assert.equal(frame.values.room.intensity, .5);
  const output = desk.lights(frame, [{id:"mh"}], () => ({channels:[{id:"d"}, {id:"p"}]}))[0];
  assert.equal(output.values.d, 0, "Dunkelfahrt bypasses fixture minimum");
  assert.equal(desk.cueActive("Lobpreis"), !grouped);
  assert.equal(at(.29).values.head.intensity, 0);
  assert.equal(at(.31).values.head.pan, .7);
  assert.equal(at(1.05).values.head.intensity, 0);
  at(1.4);
  assert.ok(Math.abs(at(1.6).values.head.intensity - .4) < 1e-6);
  assert.equal(at(1.85).values.head.intensity, .8);
});

test("cancel stays dark and a second configured button can take over without reopening mid-travel", () => {
  const {p, desk, at} = movingDesk(true);
  p.cues.Lobpreis.darkMove = {head: {before: .2, travel: 1, fade: .4}};
  desk.toggleCue("Lobpreis", {source: "L", fade: 0});
  at(0);
  desk.toggleCue("Predigt", {source: "P"});
  at(.01);
  assert.equal(at(.3).values.head.pan, .7);
  desk.toggleCue("Predigt", {source: "P"});
  assert.equal(at(2).values.head.intensity, 0);
  desk.toggleCue("Lobpreis", {source: "L"});
  assert.equal(at(2).values.head.pan, .7);
  assert.equal(at(2.3).values.head.pan, -.7);
  assert.equal(at(2.5).values.head.intensity, 0);
  at(3.4);
  assert.equal(at(4).values.head.intensity, 1);
});

test("Moving-head focus uses both DMX bytes and reaches the projection without a gobo", async () => {
  const {p,desk,at} = movingDesk(false);
  const {previewOptics} = await import("../public/desk-space.mjs");
  const focus = {id:"focus-coarse", function:"focus", fine:2, ranges:[{min:0,max:255,function:"custom"}]};
  const mode = {channels:[focus]};
  p.fixtures.head.map.custom = {"custom--focus-coarse":{channel:focus.id,settings:[[0,255]]}};
  desk.override("head","custom--focus-coarse",{value:[0,.5]});
  const frame = at(0);
  const [light] = desk.lights(frame,[{id:"mh"}],()=>mode);
  assert.equal(light.values[focus.id],32768);
  assert.equal(previewOptics(p.fixtures.head.map,mode,frame.values.head.custom).focus,.5);
  desk.override("head","custom--focus-coarse",{value:[0,1]});
  assert.equal(desk.lights(at(1),[{id:"mh"}],()=>mode)[0].values[focus.id],65535);
});

test("rehearsal and LUMI use the same Lobpreis to Predigt transition without touching live state", async () => {
  const {transitionQuery} = await import("../public/lumi-diagnosis.mjs");
  const {p, desk, at} = movingDesk(false);
  const names = Object.entries(p.cues).map(([id, cue]) => ({id, name: cue.name}));
  assert.deepEqual(transitionQuery("Prüfe den Übergang Lobpreis → Predigt", {cues:names}), ["Lobpreis", "Predigt"]);
  desk.toggleCue("Lobpreis", {source:"L"});
  const before = JSON.stringify([p, desk.exportState(), at(0).values]);
  const result = checks.rehearseTransition(p, "Lobpreis", "Predigt");
  assert.ok(result.started);
  const [head] = result.rows;
  assert.equal(head.name, "Spot");
  assert.deepEqual(head.phases.map(step => step.phase), ["close", "travel", "fade", "normal"]);
  assert.ok(head.samples.filter(sample => sample.phase === "travel").every(sample => sample.level === 0));
  assert.equal(head.litMove, false);
  assert.equal(JSON.stringify([p, desk.exportState(), at(0).values]), before);
  delete p.cues.Predigt.darkMove;
  assert.equal(checks.rehearseTransition(p, "Lobpreis", "Predigt").rows[0].litMove, true);
});

test("rejected target and temporary override cannot expose a moving beam", () => {
  const {p, desk, at} = movingDesk(false);
  const segment = p.presets.Predigt.fixtures.head.segments[0];
  const tilt = segment.tilt;
  p.fixtures.head.map.tilt = {channel: "t", range: 270};
  delete segment.tilt;
  desk.toggleCue("Lobpreis", {source:"L"});
  at(0);
  assert.equal(desk.toggleCue("Predigt", {source:"P"}), false);
  assert.equal(desk.darkMoveProblem.reason, "position");
  assert.equal(at(0).values.head.intensity, 1);
  segment.tilt = tilt;
  desk.override("head", "PanTilt", {pan: .3, tilt});
  desk.toggleCue("Predigt", {source:"P"});
  at(.01);
  at(.3);
  assert.equal(at(1.5).darkMoves.head.phase, "waiting");
  assert.equal(at(2).values.head.intensity, 0);
  desk.clearOverrides("head");
  at(2.1);
  assert.equal(at(2.55).values.head.intensity, .8);
});

test("preview refresh cannot consume the live blackout before an output frame", () => {
  const {desk, at} = movingDesk(false);
  desk.toggleCue("Lobpreis", {source:"L"});
  at(0);
  desk.toggleCue("Predigt", {source:"P"});
  assert.equal(desk.preview(60, {advanceDark:false}).darkMoves.head.phase, "close");
  assert.equal(at(60).darkMoves.head.phase, "close");
  assert.equal(at(60.05).values.head.pan, -.7);
  assert.equal(at(60.25).darkMoves.head.phase, "travel");
  assert.equal(at(100).darkMoves.head.phase, "fade");
  assert.equal(at(100.01).values.head.pan, .7);
});

test("shutter closes for a fixture without a dimmer and a custom shutter value cannot reopen it", () => {
  const {p, desk, at} = movingDesk(false);
  p.fixtures.head.map = {pan:{channel:"p",range:540}, shutter:{channel:"s",modes:{0:[9,17],1:[200,255]}}};
  p.presets.Predigt.fixtures.head.features.push("custom--shutter");
  p.presets.Predigt.fixtures.head.custom = {"custom--shutter":[0,1]};
  desk.toggleCue("Lobpreis", {source:"L"});
  at(0);
  desk.toggleCue("Predigt", {source:"P"});
  const raw = time => desk.lights(at(time), [{id:"mh"}], () => ({channels:[{id:"s"}, {id:"p"}]}))[0].values.s;
  assert.equal(raw(.1), 9);
  assert.equal(raw(.35), 9);
  assert.equal(raw(1.41), 9);
  assert.equal(raw(1.71), 9);
  assert.equal(raw(1.9), 255);
});

test("clicking the other independent button recalls its active cue for the return move", () => {
  const {p, desk, at} = movingDesk(false);
  p.cues.Lobpreis.darkMove = {head: {before: .2, travel: 1, fade: .4}};
  desk.toggleCue("Lobpreis", {source: "L", fade: 0});
  at(0);
  desk.toggleCue("Predigt", {source: "P"});
  at(.01);
  at(.3);
  at(1.4);
  assert.equal(at(2).values.head.intensity, .8);
  assert.equal(desk.cueActive("Lobpreis"), true);

  desk.toggleCue("Lobpreis", {source: "L"});
  const closed = at(2.1).values.head;
  assert.equal(closed.pan, .7);
  assert.equal(closed.intensity, 0);
  assert.equal(at(2.4).values.head.pan, -.7);
  at(3.5);
  assert.equal(at(4).values.head.intensity, 1);
});
