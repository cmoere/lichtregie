import {passagesOf,passagesFor} from "./ai-document.mjs";

let opening;
function database(){
  if(!opening) opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open("pgb-light-lumi",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("items",{keyPath:["scope","id"]}).createIndex("category",["scope","kind"]);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
  return opening;
}
export async function records(scope,action="list",item){
  if(!scope) throw Error("Projekt fehlt");
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("items",action==="list"?"readonly":"readwrite"),store=tx.objectStore("items");
    const result=action==="list"?store.index("category").getAll([scope,item]):action==="remove"?store.delete([scope,item.id]):store.put({...item,scope,updated:Date.now()});
    tx.oncomplete=()=>resolve(action==="list"?result.result.sort((a,b)=>b.updated-a.updated):item);
    tx.onabort=()=>reject(tx.error);
  });
}
export const clean=value=>String(value??"").toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/ß/g,"ss");
const words=text=>[...new Set(clean(text).match(/[a-z0-9]{3,}/g)??[])].filter(w=>!"der die das den dem des ein eine einen einer und von zur fur ist auf bei bitte wie was ich wir mir mit the and for from you can how".split(" ").includes(w));
export function memories(question,items){
  const wanted=words(question);
  return items.filter(i=>i.kind==="note").map(note=>{
    const tokens=words(note.title+" "+note.text);
    const matches=wanted.filter(w=>tokens.some(t=>t===w || (Math.min(w.length,t.length)>=6 && (t.startsWith(w)||w.startsWith(t)))));
    return {note,score:matches.reduce((n,w)=>n+Math.min(w.length,12),0)};
  }).filter(m=>m.score>=4).sort((a,b)=>b.score-a.score).slice(0,4).map(m=>m.note);
}
export function sources(question,items){
  const docs=items.filter(i=>i.kind==="doc");
  const passages=docs.flatMap((d,i)=>passagesOf(d.pages,{doc:i,name:d.title}));
  return passagesFor(question,passages,"",6).filter(p=>words(question).some(w=>clean(p.text+" "+p.name).includes(w)));
}
export function projectNotes(facts){
  const {room,fixtures,project,cues,presets}=facts;
  const pos=o=>[o.x*room.width/100,o.y*room.depth/100,o.z].map(n=>Number.isFinite(n)?Number(n.toFixed(2)):"–").join(" / ");
  return [
    ["Raum", [project.projectName,[room.width,room.depth,room.height].join(" × ")+" m"].filter(Boolean).join(" · ")],
    ["Geräte",fixtures.map(f=>[f.name,f.manufacturer,f.model,f.location,"XYZ "+pos(f)+" m",f.start?"DMX "+f.universe+"."+f.start:""].filter(Boolean).join(" · ")).join("\n")],
    ["Strom",(project.overlays??[]).filter(o=>o.circuit||o.outlets||/socket|distro|fuse/i.test(o.kind)).map(o=>[o.name,o.circuit,o.amps?o.amps+" A":"",pos(o)+" m"].filter(Boolean).join(" · ")).join("\n")],
    ["Szenen",[...(cues??[]),...(presets??[]),...Object.values(project.lights??{})].map(c=>c.name).filter(Boolean).join(", ")]
  ].filter(([,body])=>body);
}
export function transcript(messages){
  return messages.map(m=>[m.question&&"## "+m.question,m.answer].filter(Boolean).join("\n\n")).join("\n\n---\n\n");
}
export function chatTitle(messages){
  return (messages.find(m=>m.question)?.question||messages[0]?.answer||"LUMI").replace(/\s+/g," ").trim().slice(0,72);
}
