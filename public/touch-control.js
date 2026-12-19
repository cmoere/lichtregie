"use strict";

const field = name => document.querySelector("[data-"+name+"]");
const pairCode = location.hash.slice(1);
let saved;
try {
  if (pairCode) sessionStorage.setItem("pgb-light-touch",pairCode);
  saved = sessionStorage.getItem("pgb-light-touch");
} catch { saved = pairCode; }
if (pairCode) history.replaceState(null,"",location.pathname);
const authorization = "Bearer "+saved;
const controls = new Map();
let layout = "";
let ready = false;
let polling = false;
let invalidToken = !saved;

async function request(path,data) {
  const headers = {Authorization:authorization};
  if (data) headers["Content-Type"] = "application/json";
  const response = await fetch(path,{headers,method:data ? "POST" : "GET",body:data ? JSON.stringify(data) : undefined,
    signal:AbortSignal.timeout(2200)});
  if (response.status === 401) invalidToken = true;
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

async function send(data) {
  if (!ready) return;
  try { await request("/api/action",data); field("feedback").textContent = ""; }
  catch (error) { field("feedback").textContent = error.message; }
}

function render(state) {
  const next = JSON.stringify([state.cues,state.faders.map(({id,name})=>({id,name}))]);
  if (next !== layout) {
    layout = next;
    controls.clear();
    const scenes = field("scenes");
    const faders = field("faders");
    scenes.hidden = !state.cues.length;
    faders.hidden = !state.faders.length;
    scenes.lastElementChild.replaceChildren(...state.cues.map(({id,name})=>{
      const button = document.createElement("button");
      button.textContent = name;
      button.addEventListener("click",()=>void send({kind:"cue",id}));
      controls.set("cue:"+id,button);
      return button;
    }));
    faders.lastElementChild.replaceChildren(...state.faders.map(({id,name,value})=>{
      const label = document.createElement("label");
      const output = document.createElement("output");
      const level = Object.assign(document.createElement("input"),{type:"range",min:"0",max:"100",value:String(value)});
      label.append(name,output,level);
      level.setAttribute("aria-label",name);
      const sendLevel = () => { void send({kind:"fader",id,value:level.valueAsNumber}); };
      let timer;
      level.addEventListener("input",()=>{
        output.textContent = level.value+" %";
        clearTimeout(timer);
        timer = setTimeout(sendLevel,85);
      });
      level.addEventListener("change",()=>{clearTimeout(timer);sendLevel();});
      controls.set("fader:"+id,level);
      return label;
    }));
  }
  for (const {id} of state.cues) {
    controls.get("cue:"+id).setAttribute("aria-current",String(state.active.includes(id)));
  }
  for (const {id,value} of state.faders) {
    const level = controls.get("fader:"+id);
    if (document.activeElement !== level) {
      level.value = String(value);
      level.previousElementSibling.textContent = value+" %";
    }
  }
}

async function poll() {
  if (polling) return;
  polling = true;
  try {
    if (invalidToken) throw Error("Scanne den aktuellen QR-Code am Lichtrechner.");
    const state = await request("/api/state");
    ready = state.ready;
    render(state);
    field("connection").textContent = ready ? "Mit dem Lichtpult verbunden" : "Die Steuerung ist am Lichtpult pausiert.";
  } catch (error) {
    ready = false;
    field("connection").textContent = error.message || "Lichtrechner nicht erreichbar.";
  } finally {
    for (const control of controls.values()) control.disabled = !ready;
    polling = false;
  }
}
void poll();
setInterval(poll, 750);
