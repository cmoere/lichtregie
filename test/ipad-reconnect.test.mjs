import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const source = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const room = source("room-control/site/licht.js");

test("Stromhinweise berücksichtigen Szenen, Bereiche und Aus",()=>{
  const ctx=vm.createContext({});
  vm.runInContext(source("public/power-notices.js"),ctx);
  const notices=ctx.PgbNotices;
  assert.equal(notices.matching(null,["ambient","stage"]).length,2);
  assert.equal(notices.matching(null,[{name:"Bühne"}])[0].subtitle,"STAGE 1 und STAGE 2");
  assert.equal(notices.matching([],["stage"]).length,0);
  assert.equal(notices.matching([{match:"Lesung"}],["Lesung Mitte"]).length,1);
});

test("Lokale Verbindung kommt trotz fehlendem Online-Ereignis zurück, alte Antworten zählen nicht",async()=>{
  const pending=[];
  const ctx=vm.createContext({configured:()=>true,networkOffline:true,polling:false,epoch:1,ready:()=>true,modal:{open:false},
    connection:{panel:"a"},render(){},flushAudit(){},req:()=>new Promise(resolve=>pending.push(resolve))});
  vm.runInContext(room.slice(room.indexOf("function validStatus"),room.indexOf("const saveConnection")),ctx);
  const old=ctx.refreshLive(),current=ctx.refreshLive(true);
  const state={owner:"room",brightness:75,locked:false,scenes:[],zones:[],panel:{id:"a",scenes:[]}};
  pending[1](state);
  assert.equal(await current,true);
  pending[0]({...state,brightness:10});
  assert.equal(await old,false);
  assert.equal(ctx.networkOffline,false);
  assert.equal(ctx.liveData.brightness,75);
});

test("Pult sperrt sofort und liest nach WLAN-Rückkehr nur den Status",async()=>{
  const events={}, calls=[], nodes={};
  const addEventListener=(key,fn)=>events[key]=fn;
  const element=()=>({addEventListener(){},setAttribute(){},lastElementChild:{replaceChildren(){}},replaceChildren(...args){this.children=args}});
  const ctx=vm.createContext({location:{hash:""},sessionStorage:{getItem:()=>"key"},window:{addEventListener},
    document:{addEventListener,createElement:element,querySelector:key=>nodes[key]??=element()},AbortSignal,setInterval(){},
    fetch:async path=>{calls.push(path);return {ok:true,json:async()=>({ready:true,cues:[{id:"a",name:"Bühne"}],faders:[],active:[]})}}});
  vm.runInContext(source("public/power-notices.js"),ctx);
  vm.runInContext(source("public/touch-control.js"),ctx);
  await new Promise(setImmediate);
  assert.equal(vm.runInContext("ready",ctx),true);
  vm.runInContext('render({ready:true,cues:[{id:"a",name:"Bühne"}],faders:[],active:["a"]})',ctx);
  assert.match(nodes["[data-active-summary]"]?.textContent ?? "",/Bühne/);
  events.offline();
  assert.doesNotMatch(nodes["[data-active-summary]"].textContent,/Bühne/);
  assert.equal(vm.runInContext("ready",ctx),false);
  events.online();
  await new Promise(setImmediate);
  assert.equal(vm.runInContext("ready",ctx),true);
  assert.deepEqual(calls,["/api/state","/api/state"]);
});

test("Okay erst nach sechs sichtbaren Sekunden pro Hinweis, Abbrechen ohne Schaltbefehl",()=>{
  let now=0,tick,dialog,applied=0;
  const element=()=>({children:[],setAttribute(){},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},showModal(){dialog=this},close(){},remove(){}});
  const document={body:element(),createElement:element,addEventListener(){},removeEventListener(){},hidden:false};
  const ctx=vm.createContext({document,performance:{now:()=>now},setInterval:fn=>{tick=fn},clearInterval(){}});
  vm.runInContext(source("public/power-notices.js"),ctx);
  const api=ctx.PgbNotices,advance=n=>{for(let i=0;i<n;i++){now+=100;tick()}};
  api.show(api.defaults,true,()=>applied++);
  const [cancel,okay]=dialog.children[1].children;
  assert.equal(dialog.children[0].children[1].textContent,"Ambient lighting");
  advance(59);okay.onclick();assert.ok(okay.disabled);
  document.hidden=true;advance(60);assert.ok(okay.disabled);
  document.hidden=false;advance(1);assert.equal(okay.disabled,false);
  okay.onclick();assert.ok(okay.disabled);assert.equal(applied,0);
  assert.equal(dialog.children[0].children[1].textContent,"Stage lighting");
  advance(60);okay.onclick();assert.equal(applied,1);
  api.show(api.defaults,false,()=>applied++);
  dialog.children[1].children[0].onclick();assert.equal(applied,1);assert.equal(api.open,false);
});

test("iPad favorites reorder approved scenes locally without sending lighting commands",async()=>{
  const calls=[],nodes={},saved=new Map([["pgb-light-touch","key"]]);
  const element=()=>({setAttribute(){},addEventListener(key,fn){this[key]=fn;},replaceChildren(...args){this.children=args}});
  const ctx=vm.createContext({location:{hash:""},sessionStorage:saved,localStorage:{getItem:key=>saved.get(key),setItem:(k,v)=>saved.set(k,v)},
    window:{addEventListener(){}},document:{addEventListener(){},createElement:element,querySelector:key=>nodes[key]??={...element(),lastElementChild:element()}},
    AbortSignal,setInterval(){},fetch:async path=>{calls.push(path);return {ok:true,json:async()=>({ready:true,cues:[{id:"a",name:"Einlass"},{id:"b",name:"Predigt"}],active:[],faders:[]})}}});
  ctx.sessionStorage.getItem=k=>saved.get(k);
  vm.runInContext(source("public/power-notices.js"),ctx);
  vm.runInContext(source("public/touch-control.js"),ctx);
  await new Promise(setImmediate);
  const edit=nodes["[data-favorites]"];
  assert.equal(edit?.children?.length,2);
  edit.children[1].click();
  assert.match(nodes["[data-scenes]"].lastElementChild.children[0].textContent,/Predigt/);
  assert.deepEqual(calls,["/api/state"]);
});

test("iPad viewer displays current state with locked controls and keeps large buttons local",async()=>{
  const calls=[],nodes={},prefs=new Map();
  const element=()=>({addEventListener(key,fn){this[key]=fn},setAttribute(){},replaceChildren(...args){this.children=args}});
  const ctx=vm.createContext({location:{hash:""},sessionStorage:{getItem:()=>"view"},localStorage:{getItem:key=>prefs.get(key),setItem:(k,v)=>prefs.set(k,v)},window:{addEventListener(){}},
    document:{addEventListener(){},createElement:element,querySelector:key=>nodes[key]??={...element(),lastElementChild:element()}},AbortSignal,setInterval(){},
    fetch:async path=>{calls.push(path);return {ok:true,json:async()=>({ready:true,readOnly:true,cues:[{id:"a",name:"Einlass"}],faders:[],active:["a"]})}}});
  vm.runInContext(source("public/power-notices.js"),ctx);
  vm.runInContext(source("public/touch-control.js"),ctx);
  await new Promise(setImmediate);
  assert.match(nodes["[data-connection]"].textContent,/Nur Ansicht/);
  assert.match(nodes["[data-active-summary]"].textContent,/Einlass/);
  assert.equal(nodes["[data-scenes]"].lastElementChild.children[0].disabled,true);
  const large=nodes["[data-large-buttons]"];
  large.checked=true; large.change();
  assert.equal(prefs.get("pgb-touch-large"),"1");
  await vm.runInContext('send({kind:"cue",id:"a"})',ctx);
  assert.deepEqual(calls,["/api/state"]);
});
