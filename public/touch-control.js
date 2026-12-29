"use strict";

const field = name => document.querySelector("[data-"+name+"]");
const english=globalThis.navigator?.language?.toLowerCase().startsWith("en")??false;
const t=(de,en)=>english?en:de;
if(english){
  document.documentElement.lang="en";
  document.title="PGB Light · iPad remote";
  field("scenes").querySelector("h2").textContent="Scenes";
  field("faders").querySelector("h2").textContent="Faders";
  field("connection").textContent="Connecting to the lighting console …";
}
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
let generation = 0;
function disconnect() {
  PgbNotices.cancel();
  generation++;
  polling = ready = false;
  for (const control of controls.values()) control.disabled = true;
  field("connection").textContent = invalidToken ? t("Scannen Sie den aktuellen QR-Code am Lichtrechner.","Scan the latest QR code on the lighting console.") :
    t("Verbindung unterbrochen. Die Steuerung verbindet sich automatisch wieder …","Connection lost. Reconnecting …");
}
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
  catch (error) { if (invalidToken || error.name === "TypeError" || error.name === "TimeoutError") disconnect(); field("feedback").textContent = t("Befehl nicht bestätigt. Bitte prüfen Sie den Lichtstatus.","Command not confirmed. Please check the lights."); }
}

function render(state) {
  const next = JSON.stringify([state.notices,state.cues,state.faders.map(({id,name})=>({id,name}))]);
  if (next !== layout) {
    layout = next;
    controls.clear();
    PgbNotices.cancel();
    const guard=(name,action)=>{
      const session=generation;
      PgbNotices.show(PgbNotices.matching(state.notices,[name]),english,()=>{
        if(ready&&session===generation)action();
      });
    };
    const scenes = field("scenes");
    const faders = field("faders");
    scenes.hidden = !state.cues.length;
    faders.hidden = !state.faders.length;
    scenes.lastElementChild.replaceChildren(...state.cues.map(({id,name})=>{
      const button = document.createElement("button");
      button.textContent = name;
      button.addEventListener("click",()=>guard(name,()=>void send({kind:"cue",id})));
      controls.set("cue:"+id,button);
      return button;
    }));
    faders.lastElementChild.replaceChildren(...state.faders.map(({id,name,value})=>{
      const label = document.createElement("label");
      const output = document.createElement("output");
      const level = Object.assign(document.createElement("input"),{type:"range",min:"0",max:"100",value:String(value)});
      label.append(name,output,level);
      level.setAttribute("aria-label",name);
      const requiresNotice=PgbNotices.matching(state.notices,[name]).length>0;
      const sendLevel = () => {
        const requested=level.valueAsNumber;
        const apply=()=>void send({kind:"fader",id,value:requested});
        if(requested>0 && requiresNotice)guard(name,apply);else apply();
      };
      let timer;
      level.addEventListener("input",()=>{
        output.textContent = level.value+" %";
        clearTimeout(timer);
        if(requiresNotice)return;
        const session = generation;
        timer = setTimeout(()=>{if(session === generation) sendLevel();},85);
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
  const session = generation;
  try {
    if (invalidToken) throw Error(t("Scannen Sie den aktuellen QR-Code am Lichtrechner.","Scan the latest QR code on the lighting console."));
    const state = await request("/api/state");
    if (session !== generation) return;
    ready = state.ready;
    if(!ready)PgbNotices.cancel();
    render(state);
    field("connection").textContent = ready ? t("Mit dem Lichtpult verbunden","Connected to the lighting console") : t("Die Steuerung ist am Lichtpult pausiert.","Remote control is paused at the lighting console.");
  } catch (error) {
    if (session === generation) disconnect();
  } finally {
    if (session !== generation) return;
    for (const control of controls.values()) control.disabled = !ready;
    polling = false;
  }
}
void poll();
setInterval(poll, 750);

function resumeTouch() {
  if (document.hidden || invalidToken) return;
  disconnect();
  void poll();
}
window.addEventListener("offline",disconnect);
window.addEventListener("online",resumeTouch);
window.addEventListener("pageshow",event=>{if(event.persisted) resumeTouch();});
document.addEventListener("visibilitychange",resumeTouch);
