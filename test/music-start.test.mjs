import test from "node:test";
import assert from "node:assert/strict";
import {normalizeMusic} from "../public/music-model.mjs";
import {newLight,restoreProject} from "../public/show-model.mjs";

// Minimal page: the workspace only needs elements it can build, label and listen to.
class Element extends EventTarget {
  constructor(tag) {
    super();
    Object.assign(this,{tag,children:[],attributes:{},dataset:{},textContent:"",value:"",hidden:false,disabled:false,
      style:{setProperty() {}},classList:{add() {},remove() {},toggle() {},contains:()=>false}});
  }
  append(...nodes) {this.children.push(...nodes);}
  prepend(...nodes) {this.children.unshift(...nodes);}
  replaceChildren(...nodes) {this.children=nodes;}
  add(node) {this.children.push(node);}
  setAttribute(name,value) {this.attributes[name]=String(value);}
  getAttribute(name) {return this.attributes[name] ?? null;}
  removeAttribute(name) {delete this.attributes[name];}
  querySelector() {return null;}
  querySelectorAll() {return [];}
  remove() {} focus() {} pause() {} load() {}
  get ownerDocument() {return document;}
  get childNodes() {return this.children;}
  get options() {return this.children;}
  get selectedOptions() {return [];}
  getContext() {return new Proxy({},{get:()=>()=>{},set:()=>true});}
}
const stubs={
  document:Object.assign(new EventTarget(),{createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),
    createTextNode:text=>text,documentElement:new Element("html"),body:new Element("body")}),
  Option:class extends Element {constructor(text,value) {super("option");this.textContent=text;this.value=value;}},
  localStorage:{getItem:()=>null,setItem() {},removeItem() {}},
  window:new EventTarget(),
  setInterval:()=>0,
  confirm:()=>{throw Error("Eine blockierende Rückfrage hält die DMX-Ausgabe an.");}
};
for (const [name,value] of Object.entries(stubs)) Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
const {mountMusicWorkspace}=await import("../public/music-workspace.mjs");

function desk() {
  const fixtures=["Links","Rechts"].map((name,i)=>({id:name,name,profile:"dimmerRgb",channels:[1,2,3,4].map(n=>n+i*4),groups:["Saal"],x:20,y:20}));
  const lights=fixtures.map(()=>newLight());
  const state=restoreProject({version:2,fixtures,lights,active:-1,master:100,blackout:false,cues:[],presets:[]});
  const test={ready:true,blocked:new Set(),started:0,dialogs:[]};
  test.music=mountMusicWorkspace(new Element("div"),{getState:()=>state,save() {},canLive:()=>test.ready,beforeLive:()=>{test.started++;},
    approved:fixture=>!test.blocked.has(fixture.id),dialog:(title,fields,submit,extra,label)=>test.dialogs.push({title,fields,submit,label}),
    calcPreview:()=>null,request:async()=>({}),visible:()=>true,hasOutput:()=>true,canBlackout:()=>true,blackout() {},emergency() {}});
  test.music.reload(normalizeMusic({version:1,active:"party",profiles:{party:{targets:["@all"],mode:"bpm",bpm:120}},markers:[]}));
  return test;
}

test("Die Musikshow fragt ohne blockierendes Fenster nach und startet erst nach der Bestätigung",()=>{
  const page=desk();
  assert.equal(page.music.command("start"),true);
  assert.equal(page.started,0);
  const [asked]=page.dialogs;
  assert.equal(asked.title,"Musikshow für 2 freigegebene Geräte vor Ort starten?");
  assert.equal(asked.label,"Starten");
  assert.notEqual(asked.submit({}),false);
  assert.equal(page.started,1);
  asked.submit({});
  assert.equal(page.started,1);
});

test("Endet die DMX-Ausgabe oder ändert sich die Freigabe während der Rückfrage, startet die Musikshow nicht",()=>{
  const page=desk();
  page.music.command("start");
  page.ready=false;
  assert.throws(()=>page.dialogs[0].submit({}),/nicht mehr für die Musikshow bereit/);
  page.ready=true;
  page.blocked.add("Rechts");
  assert.throws(()=>page.dialogs[0].submit({}),/Gerätefreigabe hat sich geändert/);
  assert.equal(page.started,0);
});
