import assert from "node:assert/strict";
import {test} from "node:test";
import {commandDefinitions,createCommands,defaultKeyboardProfile,keyboardProfile,keyboardShortcut} from "../public/commands.mjs";
import {parseProgrammerCommand,resolveProgrammerSelection} from "../public/programmer-command.mjs";
import {createPrintSources} from "../public/print-sources.mjs";
import {normalizeMovementLimits} from "../public/patch-model.mjs";

test("Bedienprofile sind portabel, versioniert und weisen Konflikte oder reservierte Tasten ab",()=>{
  const standard=defaultKeyboardProfile();
  assert.deepEqual(keyboardProfile(JSON.parse(JSON.stringify(standard))),standard);
  const live=defaultKeyboardProfile({id:"live",name:"Live",liveKeys:true});
  assert.deepEqual(keyboardProfile(live).bindings["live.go"],["Space"]);
  assert.deepEqual(keyboardProfile(live).bindings["live.scene.1"],["Alt+Shift+Digit1","F1"]);
  assert.throws(()=>keyboardProfile({...live,bindings:{...live.bindings,"live.back":["Space"]}}),/bereits/);
  assert.throws(()=>keyboardProfile({...live,bindings:{"live.go":["Primary+W"]}}),/reserviert/);
  assert.throws(()=>keyboardProfile({...live,bindings:{"live.reset":["F4"]}}),/Unbekannter Befehl/);
  assert.throws(()=>keyboardProfile({...live,version:2}),/Ungültiges Tastaturprofil/);
  assert.ok(commandDefinitions.every(item=>item.risk!=="live" || !item.inputs.includes("menu")));
});

test("Tastatur nutzt Zeichen, Nummernblock und Plattformmodifikator ohne Autorepeat oder IME",()=>{
  assert.equal(keyboardShortcut({key:"z",code:"KeyY",ctrlKey:true}),"Primary+Z");
  assert.equal(keyboardShortcut({key:"Z",code:"KeyZ",metaKey:true,shiftKey:true},true),"Primary+Shift+Z");
  assert.equal(keyboardShortcut({key:"4",code:"Numpad4"}),"Numpad4");
  assert.equal(keyboardShortcut({key:"°",code:"Digit1",altKey:true,shiftKey:true},true),"Alt+Shift+Digit1");
  assert.equal(keyboardShortcut({key:" ",repeat:true}),null);
  assert.equal(keyboardShortcut({key:" ",isComposing:true}),null);
  assert.equal(keyboardShortcut({key:" ",getModifierState:()=>true}),null);
});

test("GO aus Tastatur erfordert aktive lokale Ausgabe, Fokus, Freigabe und freien Bedienkontext",()=>{
  const allowed={view:"live",armed:true,localWindow:true,focused:true,outputReady:true};
  let state={...allowed};
  let calls=0;
  const commands=createCommands({state:()=>state,handlers:{"live.go":()=>calls++,"project.save":()=>calls++}});
  for (const blocked of [{view:"assistant"},{armed:false},{focused:false},{localWindow:false},{outputReady:false},
    {editing:true},{interactive:true},{modal:true},{learning:true},{incident:true},{testing:true},{arranging:true}]) {
    state={...allowed,...blocked};
    assert.equal(commands.run("live.go","keyboard"),false,JSON.stringify(blocked));
  }
  state=allowed;
  assert.equal(commands.run("live.go","palette"),false);
  assert.equal(commands.run("live.go","menu"),false);
  assert.equal(commands.available("live.go"),false);
  assert.equal(calls,0);
  assert.equal(commands.run("live.go","keyboard"),true);
  assert.equal(commands.run("project.save","menu"),true);
  assert.equal(calls,2);
});

test("Geräte werden eindeutig und in Befehlsreihenfolge aufgelöst",()=>{
  const devices=[{id:"ABC-012",shortName:"L02",number:2,inventoryIds:["INV-1"],groups:["Frontlicht"]},
    {id:"DEF",shortName:"L01",number:1,groups:["Frontlicht"]},{id:"GHI",shortName:"L03",groups:["Seite"]}];
  const select=input=>resolveProgrammerSelection(parseProgrammerCommand(input).terms,devices);
  assert.deepEqual(select("SELECT L01 THRU L03 - L02"),[1,2]);
  assert.deepEqual(select('AUSWAHL GRUPPE "Frontlicht" + GHI'),[0,1,2]);
  assert.deepEqual(select("SELECT 01 + INV-1 + ABC-012"),[1,0]);
  assert.throws(()=>select("SELECT L01 THRU L04"),/Gerät „L04“ fehlt.*Zeichen/);
  assert.throws(()=>resolveProgrammerSelection(parseProgrammerCommand("SELECT L01").terms,[...devices,devices[1]]),/mehrdeutig/);
});

test("Programmer validiert Werte und erkennt ausschließlich definierte Entwurfsbefehle",()=>{
  assert.deepEqual(parseProgrammerCommand("AT 45,5"),{kind:"values",patch:{level:45.5}});
  assert.deepEqual(parseProgrammerCommand("PAN 40 / TILT 60"),{kind:"values",patch:{pan:40,tilt:60}});
  assert.deepEqual(parseProgrammerCommand("COLOR #3366FF"),{kind:"values",patch:{color:"#3366ff"}});
  assert.deepEqual(parseProgrammerCommand('SPEICHERN SZENE "Predigt"'),{kind:"store",name:"Predigt"});
  assert.deepEqual(parseProgrammerCommand("PREVIEW CUE 3"),{kind:"preview",number:3});
  for (const invalid of ["AT 101","AT -1","COLOR #fff","SELECT M01 / M02","SELECT","PAN 1 / PAN 2",
    'STORE SCENE "','AT 1; GO','GO','RESET','node -e help','AT 3\nGO']) assert.throws(()=>parseProgrammerCommand(invalid),Error,invalid);
  assert.deepEqual(normalizeMovementLimits({pan:[10,90],tilt:[-1,70]}),{pan:[10,90]});
});

test("Druckzentrum übernimmt die tatsächlich aktive Tastaturbelegung",()=>{
  const sources=createPrintSources({state:{},keyboard:{profile:defaultKeyboardProfile({liveKeys:true}),mac:true}},null);
  const entries=sources.get("keyboard").sections[0].entries;
  assert.equal(entries.find(row=>row.key==="project.save").values.first,"⌘ + S");
  assert.equal(entries.find(row=>row.key==="live.go").values.first,"Leertaste");
});
