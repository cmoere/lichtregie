import test from "node:test";
import assert from "node:assert/strict";
import {createBeatDetector,createMidiClock,createMidiTimecode,waveform} from "../public/music-audio.mjs";
import {createMusicEngine,prepareMusicRig,timelineLook} from "../public/music-engine.mjs";
import {eventNames,normalizeMusic,selectedMusicProfile} from "../public/music-model.mjs";
import {newLight,restoreProject} from "../public/show-model.mjs";
import {applyShowProgramming,packShow} from "../public/show-project.mjs";
import {outputUniverseLevels} from "../public/universe-output.mjs";

import {bindDefinition,defaultUniverses} from "../public/patch-model.mjs";
import {normalizeProfile} from "../public/profile-model.mjs";

function project() {
  const fixtures=[
    {id:"front",name:"LED Front",profile:"dimmerRgb",channels:[1,2,3,4],groups:["Saal"],x:22,y:42},
    {id:"moving",name:"Bühnenkopf",profile:"moving",channels:[6,7,8,9,10,11,12,13,14],groups:["Saal"],
      movementLimits:{pan:[37,63],tilt:[42,55]},x:70,y:20},
    {id:"special",name:"Nebelmaschine",profile:"dimmer",channels:[15],groups:["Saal"]},
    {id:"shared",name:"Gemeinsam adressiert",profile:"dimmer",channels:[16],shared:true,groups:["Saal"]},
    {id:"manual",name:"Saalrand",profile:"dimmer",channels:[17],groups:["Separat"]},
  ];
  const looks=fixtures.map(()=>({...newLight(),level:55}));
  return restoreProject({version:2,fixtures,lights:looks,active:-1,master:100,blackout:false,cueListId:"regular",
    cues:[{id:"entry",name:"Einlass",fade:2,lights:looks},{id:"song",name:"Musik",fade:1,lights:looks}],
    presets:[{id:"amber",name:"Amber",kind:"color",lights:{front:{...newLight(),color:"#ff9966"}}}]});
}
const setup=source=>normalizeMusic({version:1,active:"party",profiles:{party:{targets:["g:Saal"],mode:"bpm",bpm:120,
  brightness:45,movement:80,fallback:12,...source}},markers:[]});

test("Beat- und MIDI-Clock messen Zeitabstände und verlieren bei unterbrochenem Eingang ihr Tempo",()=>{
  const detector=createBeatDetector();
  let hit;
  for (let i=0;i<600;i++) {
    const strong=i%25===0;
    hit=detector.ingest(i*.02,strong?.22:.012,strong?.15:0);
  }
  assert.ok(Math.abs(hit.bpm-120)<2,JSON.stringify(hit));
  assert.ok(hit.confidence>.8);
  assert.equal(hit.audible,true);
  for (let i=600;i<780;i++) hit=detector.ingest(i*.02,0,0);
  assert.equal(hit.audible,false);
  assert.equal(hit.bpm,null);
  assert.equal(hit.section,"Musikpause");

  const midi=createMidiClock();
  midi.receive(0xfa,0);
  for (let tick=0;tick<96;tick++) midi.receive(0xf8,tick/48);
  assert.ok(Math.abs(midi.tempo(2).bpm-120)<.01);
  assert.equal(midi.tempo(2.5),null);
  midi.receive(0xfc,2.5);
  assert.equal(midi.tempo(2.51),null);
  assert.deepEqual(waveform(new Float32Array([0,.5,-1,.3]),2),[.5,1]);
});

test("Musikshow begrenzt Intensität und Bewegung, lässt Sondergeräte, gemeinsam adressierte und manuelle Geräte unangetastet",()=>{
  const state=project();
  const music=setup({layers:[
    {id:"color",kind:"color",enabled:true,priority:1,amount:80,division:8},
    {id:"move",kind:"move",enabled:true,priority:2,amount:100,division:8},
    {id:"beat",kind:"beat",enabled:true,priority:3,amount:100,division:2}
  ]});
  const profile=selectedMusicProfile(music);
  const rig=prepareMusicRig(state,profile);
  assert.deepEqual(rig.selected.map(item=>item.fixture.id),["front","moving"]);
  assert.deepEqual(rig.skipped.map(item=>item.name),["Nebelmaschine","Gemeinsam adressiert"]);
  const engine=createMusicEngine({random:()=>.39});
  for (let i=0;i<112;i++) {
    const output=engine.tick({now:i*.04,state,music,profile,rig,analysis:{audible:true}});
    assert.ok(output.lights[0].level<=45);
    assert.ok(output.lights[1].pan>=37 && output.lights[1].pan<=63);
    assert.ok(output.lights[1].tilt>=42 && output.lights[1].tilt<=55);
    assert.equal(output.lights[2],state.lights[2]);
    assert.equal(output.lights[3],state.lights[3]);
    assert.equal(output.lights[4],state.lights[4]);
    const dmx=outputUniverseLevels({...state,lights:output.lights,master:30,blackout:true});
    assert.equal(dmx[1][0],0);
    assert.equal(dmx[1][5],0);
  }
});

test("ein freigegebener Kopf ohne Bewegungskalibrierung erhält vor Ort keine neue Position",()=>{
  const state=project();
  delete state.fixtures[1].movementLimits;
  const music=setup({layers:[{id:"move",kind:"move",enabled:true,amount:100,division:8}],movement:100});
  const profile=selectedMusicProfile(music);
  const engine=createMusicEngine();
  const local=engine.tick({now:4,state,music,profile,rig:prepareMusicRig(state,profile)});
  assert.equal(local.lights[1].pan,50);
  engine.reset();
  const preview=engine.tick({now:4,state,music,profile,rig:prepareMusicRig(state,profile,{virtual:true})});
  assert.notEqual(preview.lights[1].pan,50);
});

test("Audioausfall blendet auf die Grundstimmung zurück, auch bei Freeze",()=>{
  const state=project();
  const music=setup({mode:"beat"});
  const profile=selectedMusicProfile(music);
  const rig=prepareMusicRig(state,profile);
  const engine=createMusicEngine();
  const running=engine.tick({now:0,state,music,profile,rig,analysis:{audible:true,bpm:120}});
  assert.equal(running.fallback,false);
  for (let i=1;i<=360;i++) {
    const result=engine.tick({now:i*.04,state,music,profile,rig,analysis:{audible:false},freeze:true});
    assert.equal(result.fallback,true);
    if (i===360) {
      assert.ok(Math.abs(result.lights[0].level-12)<.02);
      assert.equal(result.lights[0].color,"#fd2eb3");
    }
  }
});

test("Zeitachse referenziert Szenen, Listen und Paletten und reist ohne Tondatei im Projektpaket",()=>{
  const state=project();
  const music=normalizeMusic({version:1,active:"wedding",profiles:{wedding:{brightness:40,targets:["f:front"]}},palettes:{local:{name:"Meine Farben",colors:["#ff1234","#9821aa"]}},
    audioFile:"audio.wav",markers:[{id:"a",at:0,kind:"list",ref:"regular",fade:1},{id:"b",at:3,kind:"palette",ref:"local",fade:2},
      {id:"c",at:12,kind:"preset",ref:"amber",fade:3}]});
  const packed=packShow({...state,musicShow:music});
  assert.equal(Object.keys(eventNames).length,32);
  assert.equal(packed.project.musicShow.audioFile,undefined);
  assert.equal(timelineLook(state,music,5).target,"a:song");
  assert.equal(timelineLook(state,music,5).palette,"local");
  assert.equal(timelineLook(state,music,12).kind,"color");
  const applied=applyShowProgramming(state,restoreProject(packed.project));
  assert.deepEqual(applied.musicShow,music);
  assert.equal(applied.blackout,true);
});

test("MIDI Timecode übernimmt vollständige Quarter-Frame-Positionen und hält alte Zeitwerte nicht fest",()=>{
  const mtc=createMidiTimecode();
  const values=[12,0,9,0,1,0,0,2];
  values.forEach((value,i)=>mtc.receive(0xf1,(i<<4)|value,1+i*.01));
  assert.ok(Math.abs(mtc.time(1.07)-69.56)<.000001);
  assert.equal(mtc.time(2),null);
  mtc.reset();
  mtc.receive(0xf1,0x71,2);
  assert.equal(mtc.time(2.1),null);
});

test("Pixel und Gobos verwenden dokumentierte DMX-Funktionen, Reset und Strobe bleiben aus",()=>{
  const definition=normalizeProfile({id:"pixel-head",manufacturer:"Test",model:"Pixelkopf",type:"moving-head",
    pixels:[{id:"left",name:"Links",x:0,y:0},{id:"right",name:"Rechts",x:100,y:100}],
    modes:[{id:"main",name:"Standard",footprint:6,channels:[
      {id:"r1",number:1,name:"Rot links",function:"red",pixel:"left",default:0},
      {id:"b1",number:2,name:"Blau links",function:"blue",pixel:"left",default:0},
      {id:"r2",number:3,name:"Rot rechts",function:"red",pixel:"right",default:0},
      {id:"b2",number:4,name:"Blau rechts",function:"blue",pixel:"right",default:0},
      {id:"gobo",number:5,name:"Gobo",function:"gobo",default:3,ranges:[
        {min:0,max:30,name:"Offen",function:"no-function"},{min:31,max:100,name:"Gobo 1",function:"gobo"},
        {min:101,max:255,name:"Reset",function:"reset"}]},
      {id:"shutter",number:6,name:"Shutter",function:"shutter",default:15,ranges:[
        {min:0,max:40,name:"Offen",function:"shutter-open"},{min:41,max:255,name:"Stroboskop",function:"strobe"}]}
    ]}]});
  const fixture=bindDefinition({id:"pixel",name:"Testkopf",profile:"custom",start:1,universe:1,groups:["Saal"],
    profileRef:{id:"pixel-head",revision:1,modeId:"main"}},definition);
  const state={fixtures:[fixture],lights:[{...newLight(),values:{gobo:140,shutter:200}}],universes:defaultUniverses(),master:100,blackout:false};
  const music=setup({palette:"redblue",pixelPattern:"map",layers:[
    {id:"pix",kind:"pixel",enabled:true,priority:3,amount:100,division:8},
    {id:"beam",kind:"beam",enabled:true,priority:4,amount:100,division:8}
  ]});
  const profile=selectedMusicProfile(music);
  const engine=createMusicEngine();
  const rig=prepareMusicRig(state,profile);
  assert.equal(rig.selected.length,1);
  const result=engine.tick({now:2,state,music,profile,rig});
  const frame=outputUniverseLevels({...state,lights:result.lights})[1];
  assert.notDeepEqual(frame.slice(0,2),frame.slice(2,4));
  assert.ok(frame[4]>=31 && frame[4]<=100,frame[4]);
  assert.equal(frame[5],15);
});

test("Neue Pixelmuster laufen symmetrisch oder hin und zurück und beachten die Helligkeitsgrenze",()=>{
  const pixels=[{id:"l",name:"Links"},{id:"m",name:"Mitte"},{id:"r",name:"Rechts"}];
  const definition=normalizeProfile({id:"three-dimmers",model:"Drei Dimmer",type:"led-bar",pixels,modes:[{
    id:"main",name:"Drei Zonen",footprint:3,channels:pixels.map((pixel,index)=>({
      id:"dim-"+pixel.id,number:index+1,name:pixel.name,function:"dimmer",pixel:pixel.id
    }))
  }]});
  const fixture=bindDefinition({id:"fixture",name:"Drei Zonen",profile:"custom",start:1,universe:1,groups:["Saal"],
    profileRef:{id:definition.id,revision:1,modeId:"main"}},definition);
  const state={fixtures:[fixture],lights:[newLight()],universes:defaultUniverses(),master:100,blackout:false};
  for (const pattern of ["bounce","center"]) {
    const music=setup({palette:"aurora",pixelPattern:pattern,layers:[{id:"pixels",kind:"pixel",enabled:true,amount:100,division:8}]});
    const profile=selectedMusicProfile(music);
    const rig=prepareMusicRig(state,profile);
    const engine=createMusicEngine();
    const at=now=>engine.tick({now,state,music,profile,rig}).lights[0].values;
    const first=at(0);
    for(let i=1;i<8;i++) at(i/4);
    const turnaround=at(2);
    if (pattern==="center") {
      assert.equal(first["dim-l"],first["dim-r"]);
      assert.ok(first["dim-m"]>first["dim-l"]);
      assert.ok(turnaround["dim-m"]<turnaround["dim-r"]);
    } else {
      assert.ok(first["dim-l"]>first["dim-r"]);
      assert.ok(turnaround["dim-l"]<turnaround["dim-r"]);
    }
    assert.ok(Object.values(turnaround).every(value=>value<=Math.round(255*profile.brightness/100)));
  }
});
