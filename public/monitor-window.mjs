import {startLocalization} from "./i18n.mjs";
startLocalization(document);

const field = value => document.querySelector("[data-" + value + "]");
const channel = new BroadcastChannel("pgb-light-monitor-v1");
const selector = field("universe");
const cells = Array.from({length:512},(_,index)=>{
  const cell = document.createElement("span");
  const name = document.createElement("small");
  const value = document.createElement("b");
  name.textContent = String(index+1).padStart(3,"0");
  cell.append(name,value);
  return {cell,value};
});
let current;
let last = 0;
let lastCues = "";
let lastUniverses = "";

function drawFrame() {
  const match = current?.universes.find(item=>String(item.id)===selector.value);
  const values = match?.active && current.frames[String(match.id)];
  field("port").textContent = match ? match.kind + (match.active ? " · Ausgabe aktiv" : " · Ausgabe aus") : "Kein Universum konfiguriert";
  field("frame").hidden = !Array.isArray(values);
  if (!Array.isArray(values)) return;
  for (const [index,{cell,value}] of cells.entries()) {
    const next = values[index] || 0;
    if (value.textContent !== String(next)) value.textContent = next;
    cell.dataset.active = String(next>0);
  }
}
function draw(snapshot) {
  current = snapshot;
  field("project").textContent = snapshot.project + " · " + snapshot.installation;
  field("connection").textContent = snapshot.status;
  field("mode").textContent = snapshot.mode;
  const universeKey = JSON.stringify(snapshot.universes);
  if (universeKey !== lastUniverses) {
    const previous = selector.value;
    selector.replaceChildren(...snapshot.universes.map(item=>new Option(item.name,item.id)));
    if (snapshot.universes.some(item=>String(item.id)===previous)) selector.value = previous;
    lastUniverses = universeKey;
  }
  const cueKey = JSON.stringify(snapshot.cues);
  if (cueKey !== lastCues) {
    field("cues").replaceChildren(...snapshot.cues.map(cue=>{
      const row = document.createElement("li");
      row.textContent = cue.name + (cue.active?" · Aktiv":"");
      if (cue.active) row.setAttribute("aria-current","true");
      return row;
    }));
    lastCues = cueKey;
  }
  drawFrame();
}
field("frame").replaceChildren(...cells.map(({cell})=>cell));
field("frame").hidden = true;
selector.addEventListener("change",drawFrame);
channel.addEventListener("message",event=>{
  if (event.data?.kind !== "snapshot" || !Array.isArray(event.data.universes) || !Array.isArray(event.data.cues)) return;
  last = Date.now();
  draw(event.data);
});
function request() {
  channel.postMessage({kind:"request"});
  if (last && Date.now()-last > 3000) {
    field("connection").textContent = "Hauptarbeitsfläche nicht erreichbar";
    field("frame").hidden = true;
  }
}
request();
setInterval(request,650);
