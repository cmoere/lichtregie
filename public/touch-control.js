"use strict";

const field = name => document.querySelector("[data-"+name+"]");
const english=globalThis.navigator?.language?.toLowerCase().startsWith("en")??false;
const t=(de,en)=>english?en:de;
if(english){
  document.documentElement.lang="en";
  document.title="PGB Light · iPad remote";
  field("power-check").querySelector("summary").textContent="Technical check";
  field("scenes").querySelector("h2").textContent="Scenes";
  field("edit-favorites").querySelector("summary").textContent="Choose favourites";
  field("edit-favorites").querySelector("p").textContent="Mark your frequently used scenes. They will appear first on this device.";
  field("faders").querySelector("h2").textContent="Faders";
  field("connection").textContent="Connecting to the lighting console …";
}
const largeButtons=field("large-buttons");
field("large-label").textContent=t("Große Szenentasten","Large scene buttons");
try {largeButtons.checked=localStorage.getItem("pgb-touch-large")==="1";} catch {}
largeButtons.addEventListener("change",()=>{
  try {localStorage.setItem("pgb-touch-large",largeButtons.checked?"1":"0");} catch {}
});
const pairCode = location.hash.slice(1);
let saved;
try {
  if (pairCode) sessionStorage.setItem("pgb-light-touch",pairCode);
  saved = sessionStorage.getItem("pgb-light-touch");
} catch { saved = pairCode; }
if (pairCode) history.replaceState(null,"",location.pathname);
const authorization = "Bearer "+saved;
const controls = new Map();
const favoriteKey="pgb-touch-favorites-v1";
let favorites=new Set();
try {
  const stored=JSON.parse(localStorage.getItem(favoriteKey));
  if(Array.isArray(stored))favorites=new Set(stored.filter(id=>typeof id==="string").slice(-500));
} catch {}
let layout = "";
let ready = false;
let readOnly = true;
let polling = false;
let generation = 0;
const confirmed=new Set();
function statusSummary(state) {
  const active=state.cues.filter(c=>state.active.includes(c.id));
  const names=[...active.map(item=>item.name),...state.faders.filter(f=>f.value>0).map(f=>f.name+" "+f.value+" %")];
  const text=ready ? (names.length ? t("Aktiv am Pult · ","Active on console · ")+names.join(", ") : t("Keine freigegebene Szene aktiv","No shared scene active")) : "";
  if (field("active-summary").textContent!==text) field("active-summary").textContent=text;
  const checks=PgbNotices.matching(state.notices,[...state.cues,...state.faders]);
  field("power-check").hidden=!ready || !checks.length;
  const status=checks.map(note=>[(english && note.subtitleEn) || note.subtitle || note.title,
    confirmed.has(JSON.stringify(note)) ? t("Hinweis bestätigt","Acknowledged") : t("Offen","Pending")].join(" · ")).join("\n");
  const hint=t("Bitte prüfen Sie die Stromversorgung vor Ort. Eine Bestätigung ist keine Messung.","Please check the power supply on site. Acknowledgement does not verify power.");
  const content=status+"\n"+hint;
  if (field("power-state").textContent!==content) field("power-state").textContent=content;
}
function disconnect() {
  PgbNotices.cancel();
  confirmed.clear();
  field("active-summary").textContent="";
  field("power-check").hidden=true;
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
  if (!ready || readOnly) return;
  const session=generation;
  try { await request("/api/action",data); if (session!==generation) return; field("feedback").textContent = ""; }
  catch (error) { if (session!==generation) return; if (invalidToken || error.name === "TypeError" || error.name === "TimeoutError") disconnect(); field("feedback").textContent = t("Befehl nicht bestätigt. Bitte prüfen Sie den Lichtstatus.","Command not confirmed. Please check the lights."); }
}

function render(state) {
  const next = JSON.stringify([state.notices,state.cues,state.faders.map(({id,name})=>({id,name}))]);
  if (next !== layout) {
    layout = next;
    confirmed.clear();
    controls.clear();
    PgbNotices.cancel();
    const guard=(name,action)=>{
      const session=generation;
      const notes=PgbNotices.matching(state.notices,[name]);
      PgbNotices.show(notes,english,()=>{
        if(ready&&session===generation && layout===next) {
          for(const note of notes) confirmed.add(JSON.stringify(note));
          action();
        }
      });
    };
    const scenes = field("scenes");
    const faders = field("faders");
    scenes.hidden = !state.cues.length;
    faders.hidden = !state.faders.length;
    const starred=({id})=>favorites.has(String(id));
    const arrange=()=>{
      const sorted=[...state.cues].sort((a,b)=>Number(starred(b))-Number(starred(a)));
      scenes.lastElementChild.replaceChildren(...sorted.map(cue=>{
        const button=controls.get("cue:"+cue.id);
        button.textContent=(starred(cue)?"★ ":"")+cue.name;
        return button;
      }));
    };
    for(const {id,name} of state.cues){
      const button = document.createElement("button");
      button.textContent = name;
      button.addEventListener("click",()=>guard(name,()=>void send({kind:"cue",id})));
      controls.set("cue:"+id,button);
    }
    arrange();
    field("favorites").replaceChildren(...state.cues.map(cue=>{
      const button=document.createElement("button"), id=String(cue.id);
      const mark=()=>{
        button.textContent=(starred(cue)?"★ ":"☆ ")+cue.name;
        button.setAttribute("aria-pressed",String(starred(cue)));
      };
      mark();
      button.addEventListener("click",()=>{
        if (starred(cue)) favorites.delete(id); else favorites.add(id);
        mark();
        arrange();
        try {localStorage.setItem(favoriteKey,JSON.stringify([...favorites].slice(-500)));} catch {}
      });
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
        timer = setTimeout(()=>{if(session === generation && layout === next && ready) sendLevel();},85);
      });
      level.addEventListener("change",()=>{clearTimeout(timer);sendLevel();});
      controls.set("fader:"+id,level);
      return label;
    }));
  }
  statusSummary(state);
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
    readOnly = state.readOnly===true;
    if(!ready){confirmed.clear();PgbNotices.cancel();}
    render(state);
    field("connection").textContent = !ready ? t("Die Steuerung ist am Lichtpult pausiert.","Remote control is paused at the lighting console.")
      : readOnly ? t("Nur Ansicht · Mit dem Lichtpult verbunden","View only · Connected to the lighting console")
      : t("Mit dem Lichtpult verbunden","Connected to the lighting console");
  } catch (error) {
    if (session === generation) disconnect();
  } finally {
    if (session !== generation) return;
    for (const control of controls.values()) control.disabled = !ready || readOnly;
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
