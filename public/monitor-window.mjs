import {localize,startLocalization} from "./i18n.mjs";
startLocalization(document);

const field = value => document.querySelector("[data-" + value + "]");
const channel = new BroadcastChannel("pgb-light-monitor-v1");
const stageView = new URLSearchParams(location.search).get("view") === "stage";
const selector = field("universe");
const cells = Array.from({length:stageView ? 0 : 512},(_,index)=>{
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
let stageKey = "";

function drawStage(snapshot) {
  field("project").textContent = snapshot.project + " · " + snapshot.installation;
  field("connection").textContent = localize(snapshot.status);
  const key = JSON.stringify(snapshot.positions);
  if (key === stageKey) return;
  stageKey = key;
  field("stage-empty").hidden = snapshot.positions.length > 0;
  field("stage-plan").hidden = snapshot.positions.length === 0;
  field("stage-plan").replaceChildren(...snapshot.positions.map(fixture=>{
    const marker = document.createElement("div");
    marker.className = "monitor-fixture";
    marker.style.left = fixture.x + "%";
    marker.style.top = fixture.y + "%";
    const icon = document.createElement("i");
    if (fixture.level > 0) icon.style.backgroundColor = `rgb(${fixture.color.join(",")})`;
    if (Number.isFinite(fixture.pan)) {
      icon.dataset.direction = "true";
      icon.style.transform = `rotate(${fixture.pan * 360 / 255}deg)`;
      marker.title = [Number.isFinite(fixture.pan) ? "Pan " + fixture.pan : "",
        Number.isFinite(fixture.tilt) ? "Tilt " + fixture.tilt : ""].filter(Boolean).join(" · ");
    }
    const name = document.createElement("span");
    name.textContent = fixture.name;
    marker.append(icon,name);
    return marker;
  }));
}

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
if (stageView) {
  field("heading").textContent = localize("Bühnenfenster");
  document.title = localize("Bühnenfenster") + " · PGB Light";
  field("monitor-universes").hidden = true;
  field("monitor-cues").hidden = true;
  field("stage-window").hidden = false;
} else field("frame").replaceChildren(...cells.map(({cell})=>cell));
field("frame").hidden = true;
selector.addEventListener("change",drawFrame);
channel.addEventListener("message",event=>{
  if (stageView) {
    if (event.data?.kind === "stage-snapshot" && Array.isArray(event.data.positions)) {
      last = Date.now();
      drawStage(event.data);
    }
    return;
  }
  if (event.data?.kind !== "snapshot" || !Array.isArray(event.data.universes) || !Array.isArray(event.data.cues)) return;
  last = Date.now();
  draw(event.data);
});
function request() {
  channel.postMessage({kind:stageView?"stage-request":"request"});
  if (last && Date.now()-last > 3000) {
    field("connection").textContent = "Hauptarbeitsfläche nicht erreichbar";
    field("frame").hidden = true;
    if (stageView) { field("stage-plan").hidden = true; stageKey = ""; }
  }
}
request();
setInterval(request,650);
