import {
  channelNames, cueLimit, deviceProfiles, effectProperties, effects, emptyChannels, fixtureLimit,
  interpolateLights, legacyFixtures, moveCue, newLight, normalizeCues, normalizeFixture,
  profileChannels, restoreProject, supports, validNumber, validatePatch
} from "./show-model.mjs";
import {bindDefinition, cleanText, defaultUniverses, migrateLook, moveFixture, nextAddress, normalizeUniverse,
  occupied, profileKey, profileMode, validateRig} from "./patch-model.mjs";
import {normalizeProfile} from "./profile-model.mjs";
import {assertSafeProfiles, incidentFixturePatch,outputUniverseLevels} from "./universe-output.mjs";
import {mountFixtureLibrary} from "./fixture-library.mjs";
import {mountInventory} from "./inventory.mjs";
import {attachActionIcon, attachFixtureIcon, attachIcon} from "./icons.mjs";
import {mountPatchGrid} from "./patch-grid.mjs";
import {mountProfileControls, profileChannelHazard} from "./profile-controls.mjs";
import {mountWorkspace} from "./workspace.mjs";
import {deviceAddress, inspectedDevices, workspaceCounts, workspaceSearch} from "./workspace-data.mjs";
import {mountPrintCenter} from "./print-center.mjs";
import {mountLocalAssistant} from "./local-assistant.mjs";
import {mountGroupMixer} from "./live-groups.mjs";
import {mountStageTools} from "./stage-tools.mjs";
import {mountEvents,normalizeEventLog} from "./event-log.mjs";
import {mountFirebaseWorkspace} from "./firebase-workspace.mjs";

(() => {

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const cloneLight = light => ({...light, values: {...light.values}, effect: light.effect && {...light.effect},
  pixelEffect: light.pixelEffect && {...light.pixelEffect, steps: light.pixelEffect.steps.map(step => [...step])}});
const cloneLook = lights => lights.map(cloneLight);
function defaults() {
  return {version: 2, master: 100, blackout: false, active: -1, fixtures: [], lights: [], cues: [],
    universes: defaultUniverses(), catalogue: {}, presets: [], overlays: []};
}
function removeCue(state, index) {
  state.cues.splice(index, 1);
  if (state.active > index) state.active -= 1;
  else if (state.active === index) state.active = -1;
}
const root = document.getElementById("lps");
const field = name => root.querySelector("[data-" + name + "]");
const form = root.querySelector("form");
const nameInput = form.elements.cueName;
const fadeInput = form.elements.fade;
const progressBars = root.querySelectorAll("progress");
const storageKey = "lichtregie-project-v2";
const fixtureReservationsKey = "pgb-light-logical-id-reservations-v1";
const backupKey = "lichtregie-project-backup-v1";
const legacyStorageKey = "lichtpult-simulator-v1";
const legacyPatchKey = "lichtpult-dmx-patch-v1";
const appearanceKey = "lichtregie-appearance";
const appearanceModes = new Set(["system", "light", "dark", "contrast", "night"]);
const swatches = [
  ["Warmweiß", "#fff1c8"], ["Amber", "#ff914c"], ["Koralle", "#ff6d74"],
  ["Pink", "#e464b9"], ["Violett", "#704fff"], ["Eisblau", "#59e5ff"]
];
const fadeFormat = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 1});
const restoredState = readLocal();
let state = restoredState || defaults();
let selected = new Set(state.fixtures.length ? [0] : []);
let fixtureButtons = [];
let view = "live";
let layoutMode = false;
let draftLights = cloneLook(state.lights);
let liveClock = performance.now();
let editingCue = null;
let draftDirty = false;
let animationId = 0;
let destination;
let onlineRevision = null;
let session = null;
let transmission = null;
let busy = false;
let tester = null;
let backupAt = 0;
let workspace;
let inventorySnapshot;
let currentInstallation = "active";
let incidentFrames = null;
let incidentMode = "show";
let incidentPlanAvailable = false;
let arrangingCues = false;
let fadePlayback = null;
const notices = [];
const workspaceMonitor = typeof BroadcastChannel === "function" ? new BroadcastChannel("pgb-light-monitor-v1") : null;
const undoPatch = [];
const redoPatch = [];
const mixer = mountGroupMixer(field("group-mix"),()=>Boolean(session) && !busy && !incidentFrames);
const stageTools = mountStageTools(root,{
  isArranging:()=>layoutMode,fixtures:()=>state.fixtures,selection:()=>[...selected],
  onSelect:next=>{finishTest();selected=next;renderSelection();},
  onPositions:indices=>{
    for (const index of indices) placeMarker(fixtureButtons[index].stageButton,state.fixtures[index]);
    persist();
    renderPatchRows();
  }
});

function readLocal() {
  try {
    const stored = restoreProject(JSON.parse(window.localStorage.getItem(storageKey)));
    if (stored) return stored;
    const snapshot = JSON.parse(window.localStorage.getItem(legacyStorageKey));
    let oldPatch = [];
    if (snapshot?.version === 1) {
      try {
        const saved = JSON.parse(window.localStorage.getItem(legacyPatchKey));
        if (Array.isArray(saved)) oldPatch = saved;
      } catch { /* The legacy scenes can still be recovered. */ }
    }
    return restoreProject(snapshot, oldPatch);
  }
  catch { return null; }
}
function reserveFixtureId(proposed) {
  const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const prior=JSON.parse(localStorage.getItem(fixtureReservationsKey) || "[]");
  if (!Array.isArray(prior)) throw Error("Die lokalen Geräte-ID-Reservierungen sind nicht lesbar.");
  const reserved=new Set(prior);
  const inProject=new Set(proposed.map(fixture=>fixture.id));
  for (let attempt=0;attempt<128;attempt++) {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    const id=Array.from(bytes,byte=>alphabet[byte&31]).join("");
    if (!/[A-Z]/.test(id) || !/[2-9]/.test(id) || reserved.has(id) || inProject.has(id)) continue;
    reserved.add(id);
    localStorage.setItem(fixtureReservationsKey,JSON.stringify([...reserved]));
    return id;
  }
  throw Error("Eine eindeutige logische Geräte-ID konnte nicht reserviert werden.");
}
function persist() {
  const snapshot = {...state, lights: destination || state.lights};
  try {
    const serialized = JSON.stringify(snapshot);
    const previous = window.localStorage.getItem(storageKey);
    window.localStorage.setItem(storageKey, serialized);
    field("project-save-state").textContent = "Lokal gespeichert";
    field("project-save-state").dataset.error = "false";
    updateWorkspaceStatus();
    if (previous && previous !== serialized && Date.now() - backupAt > 300000) {
      try {
        window.localStorage.setItem(backupKey, previous);
        backupAt = Date.now();
      } catch { /* Saving the main project takes priority over an automatic backup. */ }
    }
  } catch {
    const message = "Das Projekt konnte nicht auf diesem Rechner gespeichert werden. Sichere es über „Projekt sichern“.";
    field("project-save-state").textContent = "Speichern fehlgeschlagen";
    field("project-save-state").dataset.error = "true";
    field("project-status").textContent = message;
    status(message);
  }
}

function button(label, action) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", action);
  return attachActionIcon(element, label);
}
function showView(next) {
  if (next !== "setup") finishTest();
  view = next;
  if (next !== "setup") setLayoutMode(false);
  for (const page of ["live", "setup", "patch", "outputs", "settings", "overview", "assistant", "notices", "incident", "events","cloud"]) {
    field(page).hidden = page !== next;
  }
  workspace?.selectPage(next);
  if (next === "setup" && !editingCue && !draftDirty) draftLights = cloneLook(state.lights);
  render();
  if (next === "patch") renderPatch();
  if (next === "outputs") {
    renderOutputSettings();
    if (!session && !busy) void refreshInterfaces();
  }
  if (next === "overview") refreshInventory();
  if (next === "assistant") assistant.refresh();
  if (next === "notices") renderNotices();
  if (next === "incident") refreshIncidentStatus();
}
function setAppearance(value) {
  const mode = appearanceModes.has(value) ? value : "system";
  document.documentElement.dataset.appearance = mode;
  field("appearance").value = mode;
  try { window.localStorage.setItem(appearanceKey, mode); }
  catch { /* The selected mode still applies for this session. */ }
  window.lichtregie?.setAppearance(mode === "night" ? "dark" : mode === "contrast" ? "system" : mode);
}
function savedAppearance() {
  try { return window.localStorage.getItem(appearanceKey); }
  catch { return "system"; }
}
async function openOnline() {
  try { await window.lichtregie.signIn(); }
  catch (error) { field("online-status").textContent = error.message; }
}
function showOnlineResult(message, busy = false) {
  field("online-status").textContent = message;
  field("online-import").disabled = busy;
  field("online-save").disabled = busy;
}
function showOnlineError(error) {
  showOnlineResult(error.message.replace(/^Error invoking remote method '[^']+': Error: /, ""));
}
function readSharedPlan(plan) {
  if (!Number.isSafeInteger(plan?.revision)) return null;
  const fixtures = Array.isArray(plan.fixtures)
    ? plan.fixtures.map(fixture => normalizeFixture({...fixture, channels: []})) : legacyFixtures();
  if (fixtures.length > fixtureLimit || fixtures.some(fixture => !fixture) || new Set(fixtures.map(fixture => fixture.id)).size !== fixtures.length) return null;
  const cues = normalizeCues(plan.scenes, fixtures.length);
  return cues && {fixtures, cues};
}
async function importOnline() {
  if (state.fixtures.some(fixture => fixture.profileRef) || state.fixtures.length > 32) {
    showOnlineResult("Dieses Projekt verwendet neue Gerätedaten. Der vorhandene Online-Editor unterstützt derzeit die bisherigen Geräteprofile.");
    return;
  }
  showOnlineResult("Online-Plan wird geladen …", true);
  try {
    const plan = await window.lichtregie.readOnlinePlan();
    const approved = readSharedPlan(plan);
    if (!approved) throw Error("Der Online-Plan ist ungültig.");
    const added = approved.fixtures.filter(fixture => !state.fixtures.some(local => local.id === fixture.id));
    if (state.fixtures.length + added.length > fixtureLimit) throw Error("Der Online-Plan enthält zu viele zusätzliche Geräte.");
    if (!window.confirm(`${approved.cues.length} Online-Szenen übernehmen? Das ersetzt die lokale Szenenliste.`)) {
      showOnlineResult("Übernahme abgebrochen.");
      return;
    }
    invalidatePatchHistory();
    if (added.length) {
      stopFade();
      state.fixtures.push(...added);
      state.lights.push(...added.map(newLight));
      if (!selected.size) selected.add(0);
      renderRig();
    }
    const sourceSlots = new Map(approved.fixtures.map((fixture, index) => [fixture.id, index]));
    state.cues = approved.cues.map(cue => ({...cue, lights: state.fixtures.map(fixture => {
      const source = cue.lights[sourceSlots.get(fixture.id)];
      return source ? {...source} : newLight();
    })}));
    state.active = -1;
    onlineRevision = plan.revision;
    resetProgrammer();
    renderCues();
    renderTransport();
    persist();
    showOnlineResult(added.length ? "Online-Plan übernommen. Neue Geräte kannst du im Patch zuordnen." : "Online-Plan übernommen.");
  } catch (error) {
    showOnlineError(error);
  }
}
async function publishLocalScenes() {
  if (state.fixtures.some(fixture => fixture.profileRef) || state.fixtures.length > 32) {
    showOnlineResult("Dieses Projekt verwendet neue Gerätedaten. Der vorhandene Online-Editor unterstützt derzeit die bisherigen Geräteprofile.");
    return;
  }
  showOnlineResult("Online-Plan wird geprüft …", true);
  try {
    const current = await window.lichtregie.readOnlinePlan();
    if (current.revision !== 0 && current.revision !== onlineRevision) {
      throw Error("Übernimm zuerst den aktuellen Online-Plan, bevor du Änderungen online speicherst.");
    }
    if (!window.confirm("Die lokale Szenenliste als gemeinsamen Online-Plan speichern?")) {
      showOnlineResult("Speichern abgebrochen.");
      return;
    }
    const fixtures = state.fixtures.map(({id, name, profile, x, y}, index) => ({
      id, name, profile, x, y,
      capabilities: ["level", "color", "pan", "tilt", "zoom", "gobo", "shutter"].filter(property => supports(state.fixtures[index], property))
    }));
    const saved = await window.lichtregie.saveOnlinePlan({revision: current.revision, fixtures, scenes: state.cues});
    onlineRevision = saved.revision;
    showOnlineResult("Szenen online gespeichert.");
  } catch (error) {
    showOnlineError(error);
  }
}
function select(index, event) {
  finishTest();
  if (event.shiftKey || event.metaKey || event.ctrlKey) {
    if (!selected.has(index)) selected.add(index);
    else if (selected.size > 1) selected.delete(index);
  } else {
    selected = new Set([index]);
  }
  renderSelection();
}
function fixtureControls(fixture, index) {
  const stageButton = button(fixture.shortName || fixture.name, event => select(index, event));
  attachFixtureIcon(stageButton,fixture.definition?.type || fixture.profile);
  stageButton.addEventListener("contextmenu", event => {
    if (session || busy) return;
    event.preventDefault();
    editDevices([fixture.id]);
  });
  placeMarker(stageButton, fixture);
  let pointer = null;
  let dragged = false;
  stageButton.addEventListener("click",event=>{
    if (dragged) event.stopImmediatePropagation();
    dragged = false;
  },true);
  stageButton.addEventListener("pointerdown", event => {
    if (!layoutMode || event.button !== 0) return;
    dragged = false;
    pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,
      members:(selected.has(index)?[...selected]:[index]).map(slot=>({slot,x:state.fixtures[slot].x,y:state.fixtures[slot].y}))};
    stageButton.setPointerCapture(pointer.id);
  });
  stageButton.addEventListener("pointermove", event => {
    if (pointer?.id !== event.pointerId || !dragged && Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)<3) return;
    dragged = true;
    const area = field("stage-hits").getBoundingClientRect();
    const step = field("stage-snap").checked ? 5 : 1;
    const limit = value=>clamp(8,Math.round(value/step)*step,92);
    for (const {slot,x,y} of pointer.members) {
      const current = state.fixtures[slot];
      current.x = limit(x+100*(event.clientX-pointer.x)/area.width);
      current.y = limit(y+100*(event.clientY-pointer.y)/area.height);
      placeMarker(fixtureButtons[slot].stageButton,current);
    }
  });
  stageButton.addEventListener("lostpointercapture", () => {
    if (pointer === null) return;
    pointer = null;
    if (!dragged) return;
    persist();
    renderPatchRows();
  });
  stageButton.addEventListener("keydown", event => {
    if (!layoutMode || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const step = event.shiftKey || field("stage-snap").checked ? 5 : 1;
    const x = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
    const y = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
    fixture.x = clamp(8, fixture.x + x, 92);
    fixture.y = clamp(8, fixture.y + y, 92);
    placeMarker(stageButton, fixture);
    persist();
    renderPatchRows();
  });
  stageButton.setAttribute("aria-label", fixture.name + " auf der Bühne auswählen");
  field("stage-hits").append(stageButton);
  const patchButton = button(fixture.name, event => select(index, event));
  patchButton.setAttribute("aria-label", fixture.name + " auswählen");
  field("fixtures").append(patchButton);
  return {stageButton, patchButton};
}
function placeMarker(marker, fixture) {
  marker.style.left = fixture.x + "%";
  marker.style.top = fixture.y + "%";
  marker.style.setProperty("--device-rotation", fixture.rotation + "deg");
}
function setLayoutMode(enabled) {
  layoutMode = enabled;
  field("stage-layout").setAttribute("aria-pressed", String(enabled));
  field("stage-hits").classList.toggle("lp-stage-arranging", enabled);
  field("stage-tools").hidden = !enabled;
}
function renderRig() {
  field("stage-hits").replaceChildren();
  field("fixtures").replaceChildren();
  for (const overlay of state.overlays) {
    const item = document.createElement("span");
    item.className = "lp-stage-object";
    item.dataset.kind = overlay.kind;
    item.style.left = overlay.x + "%";
    item.style.top = overlay.y + "%";
    item.style.width = overlay.width + "%";
    item.style.height = overlay.height + "%";
    item.textContent = overlay.name;
    field("stage-hits").append(item);
  }
  fixtureButtons = state.fixtures.map(fixtureControls);
  field("stage-layout").hidden = state.fixtures.length === 0;
  field("stage-hits").hidden = state.fixtures.length === 0 && state.overlays.length === 0;
  field("rig-empty").hidden = state.fixtures.length > 0;
  const groups = [...new Set(state.fixtures.flatMap(fixture => fixture.groups))].sort((a, b) => a.localeCompare(b, "de"));
  mixer.render(groups);
  field("device-groups").replaceChildren(...groups.map(group => {
    const control = button(group, () => {
      finishTest();
      selected = new Set(groupMembers("custom:" + group));
      renderSelection();
    });
    control.dataset.fixtureGroup = "custom:" + group;
    return control;
  }));
  renderStageOutput();
  renderPatchRows();
  renderSelection();
}
const colorButtons = swatches.map(([name, color]) => {
  const swatch = button("", () => editLight({color}));
  swatch.setAttribute("aria-label", name);
  swatch.title = name;
  swatch.style.setProperty("--swatch", color);
  field("swatches").append(swatch);
  return swatch;
});

function renderSelection() {
  field("selected").textContent = selected.size === 1 ? state.fixtures[[...selected][0]].name
    : selected.size ? `${selected.size} Geräte ausgewählt` : "Kein Gerät ausgewählt";
  fixtureButtons.forEach(({stageButton, patchButton}, index) => {
    const pressed = String(selected.has(index));
    stageButton.setAttribute("aria-pressed", pressed);
    patchButton.setAttribute("aria-pressed", pressed);
  });
  for (const control of root.querySelectorAll("[data-fixture-group]")) {
    const members = groupMembers(control.dataset.fixtureGroup);
    control.hidden = members.length === 0;
    control.setAttribute("aria-pressed", String(members.length === selected.size && members.every(index => selected.has(index))));
  }
  renderLevels();
  renderTest();
  renderPresets();
  stageTools.selection(selected.size);
  workspace?.updateInspector();
}
function groupMembers(group) {
  return state.fixtures.flatMap((fixture, index) => {
    const matches = group === "all" || (group === "spots" && /spot/i.test(fixture.name)) ||
      (group === "washes" && /wash/i.test(fixture.name)) || (group === "position" && supports(fixture, "position")) ||
      (group.startsWith("custom:") && fixture.groups.includes(group.slice(7)));
    return matches ? [index] : [];
  });
}
function selectionSupports(property) {
  return selected.size > 0 && [...selected].every(index => supports(state.fixtures[index], property));
}
function renderLevels() {
  const [light = newLight(), ...others] = [...selected].map(index => draftLights[index]);
  const entries = [...selected].flatMap(index => {
    const fixture = state.fixtures[index];
    const mode = profileMode(fixture);
    return mode ? [{fixture, mode, pixels: fixture.definition.pixels,
      values: (tester?.id === fixture.id ? tester.light : draftLights[index]).values || {}}] : [];
  });
  const profileSelection = entries.length > 0 && entries.length === selected.size;
  field("profile-controls").hidden = !profileSelection;
  if (profileSelection) {
    const pixelEffects = [...selected].flatMap(index => {
      const pixelEffect = draftLights[index].pixelEffect;
      return pixelEffect ? [{id: state.fixtures[index].id, ...pixelEffect}] : [];
    });
    profileControls.render(entries, {test: Boolean(tester), pixelEffects});
  }
  const properties = ["level", "pan", "tilt", "zoom", "gobo", "shutter"];
  for (const property of properties) {
    const control = root.querySelector(`[data-control=${property}]`);
    control.hidden = profileSelection || !selectionSupports(property);
    const value = Math.round(light[property]);
    field(property).value = String(value);
    const suffix = ["gobo", "shutter"].includes(property) ? "" : " %";
    field(property + "-label").textContent = others.some(item => item[property] !== light[property]) ? "Gemischt" : value + suffix;
  }
  const hasColor = !profileSelection && selectionSupports("color");
  root.querySelector("[data-control=color]").hidden = !hasColor;
  field("swatches").hidden = !hasColor;
  field("color").value = light.color;
  colorButtons.forEach((swatch, index) => {
    const color = swatches[index][1];
    swatch.setAttribute("aria-pressed", String([light, ...others].every(item => item.color.toLowerCase() === color)));
  });
  if (tester) field("effects").hidden = true;
  else renderEffects(light, others);
}
function renderEffects(light, others) {
  const available = Object.entries(effects).filter(([id]) => selectionSupports(effectProperties[id]));
  field("effects").hidden = available.length === 0;
  const control = field("effect-kind");
  const optionIds = ["", ...available.map(([id]) => id)];
  if (Array.from(control.options, option => option.value).join(",") !== optionIds.join(",")) {
    control.replaceChildren(new Option("Kein Effekt", ""), ...available.map(([id, name]) => new Option(name, id)));
  }
  const effect = light.effect;
  const shared = effect && others.every(item => item.effect?.kind === effect.kind) && optionIds.includes(effect.kind);
  control.value = shared ? effect.kind : "";
  field("effect-settings").hidden = !shared;
  field("effect-bpm").value = shared ? effect.bpm : 60;
  field("effect-amount").value = shared ? effect.amount : 35;
}
function renderTransport() {
  const active = state.cues[state.active];
  const activeTitle = active ? "Aktiv · " + active.name : "Manuelle Einstellung";
  const label = !session ? "Ausgabe aus" : state.blackout ? "Blackout aktiv" : activeTitle;
  const ready = Boolean(session) && !busy && !incidentFrames;
  field("state").textContent = editingCue ? `Entwurf · ${editingCue.name}` : "Neuer Entwurf";
  if (field("live-state").textContent !== label) field("live-state").textContent = label;
  field("master").value = String(state.master);
  if (document.activeElement!==field("master-number")) field("master-number").value = String(Math.round(state.master));
  field("master-label").textContent = state.master + " %";
  field("black").dataset.active = String(state.blackout);
  field("black").textContent = state.blackout ? "Licht einschalten" : "Licht aus";
  attachIcon(field("black"), state.blackout ? "lamp" : "lampOff");
  field("black").disabled = !ready;
  field("black").title = state.blackout ? "Blackout aufheben" : "Blackout für die Showbeleuchtung";
  field("draft-output").disabled = !ready || Boolean(tester);
  field("draft-output").hidden = state.fixtures.length === 0;
  field("go").disabled = !ready || state.active + 1 >= state.cues.length;
  field("back").disabled = !ready || state.active < 1;
  field("pause").disabled = !ready || !fadePlayback;
  field("pause").textContent = fadePlayback?.paused ? "Fortsetzen" : "Pause";
  attachIcon(field("pause"),fadePlayback?.paused ? "play" : "pause");
  field("stop-fade").disabled = !ready || !fadePlayback;
  field("master").disabled = Boolean(incidentFrames);
  field("master-number").disabled = Boolean(incidentFrames);
  field("incident-toggle").disabled = !session || busy || incidentMode!=="show";
  field("incident-toggle").textContent = incidentFrames ? "Live-Bedienung freigeben" : "DMX-Signal halten";
  attachIcon(field("incident-toggle"),"alert");
  field("additional-incident").disabled = !incidentPlanAvailable || !session || busy || !inventory.getToken();
  field("additional-incident").textContent = incidentMode==="incident" ? "Geprüfte Übergangsszene anfordern" : "Zusätzlichen Notfallmodus aktivieren";
  field("resume-show").hidden = incidentMode!=="neutral";
  field("resume-show").disabled = !session || busy || !inventory.getToken();
  field("incident-state").textContent = incidentMode==="incident" ? "Zusätzlicher Notfallmodus aktiv." : incidentMode==="neutral" ?
    "Übergangsszene aktiv. Die Show muss manuell gestartet werden." : incidentFrames ? "DMX-Signal wird gehalten."
    : session ? "Live-Bedienung ist frei." : "Die DMX-Ausgabe ist aus.";
  field("layout-cues").disabled = Boolean(incidentFrames) || !state.cues.length;
  mixer.setEnabled(ready);
  const editingIndex = state.cues.indexOf(editingCue);
  field("add").disabled = editingIndex === -1 && state.cues.length >= cueLimit;
  field("add").textContent = editingIndex === -1 ? "Szene speichern" : "Änderungen speichern";
  field("cue-up").disabled = editingIndex <= 0;
  field("cue-down").disabled = editingIndex === -1 || editingIndex >= state.cues.length - 1;
  field("add").title = field("add").disabled ? "Maximal " + cueLimit + " Szenen" : "";
  Array.from(field("cues").children).forEach((row, index) => {
    row.firstElementChild.setAttribute("aria-pressed", String(editingIndex === index));
  });
  Array.from(field("scene-grid").children).forEach(tile => {
    tile.disabled = arrangingCues ? Boolean(incidentFrames) : !ready;
    tile.setAttribute("aria-current", String(Boolean(session) && state.active === Number(tile.dataset.sceneIndex)));
  });
  workspace?.patchButtons(!session && !busy && (view==="patch" || view==="setup") && undoPatch.length>0,
    !session && !busy && (view==="patch" || view==="setup") && redoPatch.length>0);
  updateWorkspaceStatus();
}
function render() {
  renderSelection();
  renderTransport();
  if (view === "patch") renderMonitor();
  if (view === "overview") workspace?.updateOverview();
}
function resetProgrammer() {
  draftLights = cloneLook(state.lights);
  editingCue = null;
  draftDirty = false;
  nameInput.value = "";
  fadeInput.value = "1.5";
  nameInput.setCustomValidity("");
}
function discardDraft() {
  return !draftDirty || window.confirm("Ungespeicherte Programmer-Änderungen verwerfen?");
}
function editCue(cue) {
  if (editingCue === cue || !discardDraft()) return;
  editingCue = cue;
  draftLights = cloneLook(cue.lights);
  draftDirty = false;
  nameInput.value = cue.name;
  fadeInput.value = String(cue.fade);
  nameInput.setCustomValidity("");
  render();
}
function renderCues() {
  const positions = state.cues.map((cue,index)=>({cue,index})).sort((a,b)=>(a.cue.tile?.order ?? a.index)-(b.cue.tile?.order ?? b.index));
  field("scene-grid").replaceChildren(...positions.map(({cue,index}) => {
    const tile = button(cue.name, () => arrangingCues ? editTile(cue,index) : playCue(index));
    const brightest = cue.lights.reduce((best, light) => light.level > best.level ? light : best, newLight());
    tile.className = "lp-scene";
    tile.dataset.sceneIndex = index;
    tile.style.setProperty("--scene-color", cue.tile?.color || brightest.color);
    tile.style.setProperty("--tile-span",String(cue.tile?.span || 1));
    tile.style.setProperty("--tile-height",(cue.tile?.height || 92)+"px");
    tile.draggable = arrangingCues;
    tile.dataset.arranging = String(arrangingCues);
    if (arrangingCues) {
      tile.title = "Klicken zum Bearbeiten, ziehen zum Anordnen";
      tile.addEventListener("dragstart",event=>event.dataTransfer.setData("application/x-pgb-scene",String(index)));
      tile.addEventListener("dragover",event=>{
        if (!event.dataTransfer.types.includes("application/x-pgb-scene")) return;
        event.preventDefault();
        tile.dataset.drop = "true";
      });
      tile.addEventListener("dragleave",()=>delete tile.dataset.drop);
      tile.addEventListener("drop",event=>{
        event.preventDefault();
        delete tile.dataset.drop;
        const from = positions.findIndex(item=>String(item.index)===event.dataTransfer.getData("application/x-pgb-scene"));
        const to = positions.findIndex(item=>item.index===index);
        if (from<0 || from===to) return;
        const [item] = positions.splice(from,1);
        positions.splice(to,0,item);
        applyTileOrder(positions.map(entry=>entry.cue));
      });
    }
    if (!arrangingCues && cue.tile?.shortcut) {
      tile.setAttribute("aria-keyshortcuts","Alt+Shift+"+cue.tile.shortcut);
      tile.title = "Alt + Umschalt + " + cue.tile.shortcut;
    }
    return tile;
  }));
  field("empty").hidden = state.cues.length > 0;
  field("cues").replaceChildren(...state.cues.map((cue, index) => {
    const row = document.createElement("li");
    const edit = button("", () => editCue(cue));
    edit.className = "lp-cue";
    edit.setAttribute("aria-label", cue.name + " bearbeiten");
    for (const [part, value] of [String(index + 1), cue.name, fadeFormat.format(cue.fade) + " s"].entries()) {
      const span = document.createElement("span");
      if (part !== 1) span.className = "lp-caption";
      span.textContent = value;
      edit.append(span);
    }
    const remove = button("×", () => {
      if (!window.confirm(`Szene „${cue.name}“ löschen?`)) return;
      if (cue === editingCue) resetProgrammer();
      if (index === state.active) stopFade();
      invalidatePatchHistory();
      removeCue(state, index);
      renderCues();
      render();
      persist();
      const neighbor = field("cues").children[Math.min(index, state.cues.length - 1)];
      if (neighbor) neighbor.firstElementChild.focus();
      else nameInput.focus();
    });
    remove.setAttribute("aria-label", "Szene „" + cue.name + "“ löschen");
    row.append(edit, remove);
    return row;
  }));
}
function applyTileOrder(ordered) {
  ordered.forEach((cue,order)=>{cue.tile={...cue.tile,order};});
  renderCues();
  persist();
}
function editTile(cue,index) {
  showForm("Szenentaste gestalten",[
    ["span","Breite (Spalten)",cue.tile?.span || 1,{type:"number",min:1,max:3,step:1,required:true}],
    ["height","Höhe (Pixel)",cue.tile?.height || 92,{type:"number",min:64,max:180,step:1,required:true}],
    ["color","Tastenfarbe",cue.tile?.color || "#88a6cc",{type:"color"}],
    ["position","Position im Raster",(cue.tile?.order ?? index)+1,{type:"number",min:1,max:state.cues.length,step:1,required:true}],
    ["shortcut","Tastaturkürzel",cue.tile?.shortcut || "",[["","Ohne Kürzel"],...Array.from({length:9},(_,i)=>[String(i+1),"Alt + Umschalt + "+(i+1)])]]
  ],values=>{
    if (values.shortcut && state.cues.some(other=>other!==cue && other.tile?.shortcut===values.shortcut)) {
      throw Error("Dieses Tastaturkürzel gehört bereits zu einer anderen Szene.");
    }
    const ordered = [...state.cues].sort((a,b)=>(a.tile?.order ?? state.cues.indexOf(a))-(b.tile?.order ?? state.cues.indexOf(b)));
    ordered.splice(ordered.indexOf(cue),1);
    ordered.splice(Number(values.position)-1,0,cue);
    cue.tile = {span:Number(values.span),height:Number(values.height),color:values.color,shortcut:values.shortcut};
    applyTileOrder(ordered);
  });
}
function showFade(ratio, visible) {
  for (const progress of progressBars) {
    progress.value = ratio;
    progress.hidden = !visible;
  }
  const tile = field("scene-grid").querySelector(`[data-scene-index="${state.active}"]`);
  if (tile) {
    let progress = tile.querySelector("progress");
    if (visible && !progress) {
      progress = document.createElement("progress");
      progress.className = "lp-progress pgb-tile-fade";
      progress.max = 1;
      progress.setAttribute("aria-label","Überblendung der Szene");
      tile.append(progress);
    }
    if (visible) progress.value = ratio;
    else progress?.remove();
  }
}
function stopFade() {
  if (animationId) cancelAnimationFrame(animationId);
  animationId = 0;
  fadePlayback = null;
  destination = null;
  showFade(0, false);
}
function playCue(index) {
  const cue = state.cues[index];
  if (!cue || !session || busy || incidentFrames) return;
  finishTest();
  invalidatePatchHistory();
  stopFade();
  state.active = index;
  if (cue.fade === 0) {
    state.lights = cloneLook(cue.lights);
    liveClock = performance.now();
    render();
    persist();
    return;
  }
  const from = cloneLook(state.lights);
  const to = cloneLook(cue.lights);
  fadePlayback = {from,to,started:performance.now(),duration:cue.fade*1000,elapsed:0,paused:false};
  destination = to;
  showFade(0, true);
  renderTransport();
  animationId = requestAnimationFrame(fadeFrame);
}
function fadeFrame(now) {
  if (!fadePlayback || fadePlayback.paused) return;
  const {from,to,started,duration} = fadePlayback;
  const ratio = clamp(0,(now-started)/duration,1);
  state.lights = ratio === 1 ? to : interpolateLights(from,to,ratio,state.fixtures);
  showFade(ratio,true);
  if (ratio < 1) animationId = requestAnimationFrame(fadeFrame);
  else {
    stopFade();
    liveClock = now;
    renderTransport();
    persist();
  }
}
function pauseFade() {
  if (!fadePlayback) return;
  if (fadePlayback.paused) {
    fadePlayback.paused = false;
    fadePlayback.started = performance.now() - fadePlayback.elapsed;
    animationId = requestAnimationFrame(fadeFrame);
  } else {
    cancelAnimationFrame(animationId);
    fadePlayback.elapsed = performance.now() - fadePlayback.started;
    fadePlayback.paused = true;
  }
  renderTransport();
}
function editLight(patch) {
  for (const index of selected) {
    const light = draftLights[index];
    Object.assign(light, patch);
    for (const channel of profileMode(state.fixtures[index])?.channels ?? []) {
      if (channel.ranges.length || channel.pixel) continue;
      const property = channel.function === "dimmer" ? "level" : channel.function;
      const colorIndex = ["red", "green", "blue"].indexOf(channel.function);
      const fraction = colorIndex >= 0 && patch.color ? parseInt(patch.color.slice(1 + colorIndex * 2, 3 + colorIndex * 2), 16) / 255
        : Number.isFinite(patch[property]) ? patch[property] / (["gobo", "shutter"].includes(property) ? 255 : 100) : null;
      if (fraction !== null) {
        light.values ||= {};
        const offset = (channel.min ?? 0) * (channel.fine ? 256 : 1);
        const high = (channel.max ?? 255) * (channel.fine ? 256 : 1) + (channel.fine ? 255 : 0);
        light.values[channel.id] = Math.round(offset + (high - offset) * fraction);
      }
    }
  }
  draftDirty = true;
  render();
}

for (const property of ["level", "pan", "tilt", "zoom", "gobo", "shutter"]) {
  field(property).addEventListener("input", event => editLight({[property]: Number(event.target.value)}));
}
field("color").addEventListener("input", event => editLight({color: event.target.value}));
function updateEffect() {
  const kind = field("effect-kind").value;
  const bpm = clamp(20, field("effect-bpm").valueAsNumber || 60, 180);
  const amount = clamp(0, Number(field("effect-amount").value), 100);
  editLight({effect: kind ? {kind, bpm, amount} : null});
}
for (const key of ["effect-kind", "effect-bpm", "effect-amount"]) field(key).addEventListener("change", updateEffect);
field("master").addEventListener("input", event => {
  state.master = Number(event.target.value);
  render();
});
field("master").addEventListener("change", persist);
field("master-number").addEventListener("change",event=>{
  if (incidentFrames) return;
  const value = event.target.valueAsNumber;
  if (Number.isFinite(value)) state.master = clamp(0,Math.round(value),100);
  event.target.value = String(Math.round(state.master));
  render();
  persist();
});
field("stage-layout").addEventListener("click", () => setLayoutMode(!layoutMode));
field("appearance").addEventListener("change", event => setAppearance(event.target.value));
field("stage-zoom").addEventListener("change",event=>{
  field("stage-hits").style.width = Number(event.target.value)*100 + "%";
});
field("layout-cues").addEventListener("click",()=>{
  arrangingCues = !arrangingCues;
  field("layout-cues").setAttribute("aria-pressed",String(arrangingCues));
  renderCues();
  renderTransport();
});
if (window.lichtregie) {
  field("update-setting").hidden = false;
  field("online-web").hidden = true;
  field("online-signin").hidden = false;
  field("online-import").hidden = false;
  field("online-save").hidden = false;
  field("update").addEventListener("click", () => window.lichtregie.update());
  field("online-signin").addEventListener("click", openOnline);
  field("online-import").addEventListener("click", importOnline);
  field("online-save").addEventListener("click", publishLocalScenes);
  window.lichtregie.onAppearance(setAppearance);
  window.lichtregie.onSettings(() => showView("settings"));
}
setAppearance(savedAppearance());
field("empty-setup").addEventListener("click", () => {
  showView("setup");
  if (state.fixtures.length) nameInput.focus();
  else field("empty-patch").focus();
});
field("empty-patch").addEventListener("click", () => showView("patch"));
for (const control of root.querySelectorAll("[data-fixture-group]")) {
  control.addEventListener("click", () => {
    finishTest();
    selected = new Set(groupMembers(control.dataset.fixtureGroup));
    renderSelection();
  });
}
field("draft-output").addEventListener("click", () => {
  if (!session || busy || tester || incidentFrames) return;
  invalidatePatchHistory();
  stopFade();
  state.active = -1;
  state.lights = cloneLook(draftLights);
  liveClock = performance.now();
  render();
  persist();
});
field("new-cue").addEventListener("click", () => {
  if (!discardDraft()) return;
  resetProgrammer();
  render();
  nameInput.focus();
});
for (const [control, offset] of [["cue-up", -1], ["cue-down", 1]]) {
  field(control).addEventListener("click", () => {
    if (!moveCue(state, editingCue, offset)) return;
    invalidatePatchHistory();
    renderCues();
    renderTransport();
    persist();
  });
}
field("black").addEventListener("click", () => {
  if (!session || busy || incidentFrames) return;
  finishTest();
  state.blackout = !state.blackout;
  render();
  persist();
});
field("go").addEventListener("click", () => playCue(state.active + 1));
field("back").addEventListener("click", () => playCue(state.active - 1));
field("pause").addEventListener("click",pauseFade);
field("stop-fade").addEventListener("click",()=>{
  stopFade();
  renderTransport();
  persist();
});
nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
form.addEventListener("input", () => { draftDirty = true; });
form.addEventListener("submit", event => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.setCustomValidity("Bitte gib einen Szenennamen ein.");
    nameInput.reportValidity();
    return;
  }
  if ((!editingCue && state.cues.length >= cueLimit) || !validNumber(fadeInput.valueAsNumber, 30)) return;
  const saved = {name, fade: fadeInput.valueAsNumber, lights: cloneLook(draftLights)};
  invalidatePatchHistory();
  if (editingCue) Object.assign(editingCue, saved);
  else {
    state.cues.push(saved);
    editingCue = saved;
  }
  draftDirty = false;
  renderCues();
  renderTransport();
  persist();
  field("cues").scrollTop = field("cues").scrollHeight;
  nameInput.focus();
});


function finishTest() {
  if (!tester) return;
  clearTimeout(tester.commandTimer);
  tester = null;
}

function renderTest() {
  const fixture = selected.size === 1 ? state.fixtures[[...selected][0]] : null;
  const mode = fixture && profileMode(fixture);
  const available = Boolean(mode && session?.destinations.some(output => output.universe === fixture.universe) && !busy);
  field("test-tools").hidden = !available;
  field("test-device").textContent = tester ? "Test beenden" : "Gerät testen";
  for (const control of root.querySelectorAll("[data-test-range], [data-test-apply], [data-test-reset], [data-test-sent]")) control.hidden = !tester;
  const select = field("test-channel");
  if (tester && select.dataset.fixture !== fixture?.id) {
    select.dataset.fixture = fixture.id;
    select.replaceChildren(...mode.channels.filter(channel => channel.function !== "no-function").map(channel => new Option(
      (fixture.start + channel.number - 1) + " · " + channel.name, channel.number
    )));
  }
  if (!tester) delete select.dataset.fixture;
}

function toggleTest() {
  if (incidentFrames) return;
  if (tester) {
    finishTest();
    render();
    return;
  }
  const index = [...selected][0];
  const fixture = state.fixtures[index];
  if (!fixture || !profileMode(fixture) || !session?.destinations.some(output => output.universe === fixture.universe)) return;
  if (state.blackout) {
    window.alert("Gib die Helligkeit über „Licht einschalten“ frei, bevor du dieses Gerät testest.");
    return;
  }
  if (!window.confirm("Testausgabe auf „" + fixture.name + "“ starten? Stelle bei beweglichen Geräten sicher, dass der Bewegungsbereich frei ist.")) return;
  tester = {id: fixture.id, light: cloneLight(state.lights[index]), raw: {}, allowed: new Set(), commandTimer: null};
  tester.light.pixelEffect = null;
  render();
}

function setRawTestValue() {
  const fixture = state.fixtures.find(item => item.id === tester?.id);
  if (!fixture) return;
  const mode = profileMode(fixture);
  const slot = mode.channels.find(channel => channel.number === Number(field("test-channel").value));
  const raw = field("test-value").valueAsNumber;
  if (!slot || !Number.isInteger(raw) || raw < 0 || raw > 255) {
    window.alert("Der Testwert muss zwischen 0 und 255 liegen.");
    return;
  }
  const coarse = mode.channels.find(channel => channel.fine === slot.number);
  const channel = coarse || slot;
  const previous = tester.raw[channel.id];
  const existing = previous ?? tester.light.values[channel.id] ?? ((channel.default ?? channel.home ?? 0) * (channel.fine ? 256 : 1));
  const value = coarse ? (existing & 0xff00) + raw : slot.fine ? raw * 256 + (existing & 255) : raw;
  const risk = profileChannelHazard(channel, value);
  if (risk === "undocumented") {
    window.alert("Dieser Wert liegt außerhalb dokumentierter Funktionsbereiche.");
    return;
  }
  if (risk && !window.confirm("„" + channel.name + "“ kann einen Reset, Blitz oder eine automatische Bewegung auslösen. Diesen Wert kurz senden?")) return;
  const test = tester;
  clearTimeout(test.commandTimer);
  test.allowed.clear();
  test.raw[channel.id] = value;
  if (risk) {
    test.allowed.add(channel.id);
    test.commandTimer = setTimeout(() => {
      if (tester !== test) return;
      test.allowed.clear();
      if (previous == null) delete test.raw[channel.id];
      else test.raw[channel.id] = previous;
      renderLevels();
    }, 750);
  }
  renderLevels();
}

function applyPhysicalControls(updates) {
  for (const {id, values} of updates) {
    const index = state.fixtures.findIndex(fixture => fixture.id === id);
    if (index < 0) continue;
    const target = tester?.id === id ? tester.light : draftLights[index];
    target.values ||= {};
    for (const [channel, value] of Object.entries(values)) {
      if (tester?.id === id) delete tester.raw[channel];
      if (value === null) delete target.values[channel];
      else target.values[channel] = value;
    }
  }
  if (!tester) draftDirty = true;
  renderLevels();
}

function applyPixelEffect(effect) {
  for (const index of selected) {
    const entry = effect?.entries.find(item => item.id === state.fixtures[index].id);
    if (!effect) draftLights[index].pixelEffect = null;
    else if (entry) draftLights[index].pixelEffect = effect.kind === "off" ? null
      : {kind: effect.kind, bpm: effect.bpm, amount: effect.amount, steps: entry.steps};
  }
  draftDirty = true;
  renderLevels();
}

function renderStageOutput() {
  fixtureButtons.forEach(({stageButton}, index) => {
    const fixture = state.fixtures[index];
    const sending = session?.destinations.some(output => output.universe === fixture.universe);
    const frame = sending ? session.lastFrames[fixture.universe] : null;
    let color = [0, 0, 0];
    let level = 0;
    let details = "";
    if (frame) {
      const mode = profileMode(fixture);
      if (mode) {
        const readings = mode.channels.map(channel => ({...channel, value: frame[fixture.start + channel.number - 2] ?? 0}));
        color = ["red", "green", "blue"].map(key => Math.max(0, ...readings.filter(channel => channel.function === key).map(channel => channel.value)));
        const dimmers = readings.filter(channel => channel.function === "dimmer");
        level = dimmers.length ? Math.max(...dimmers.map(channel => channel.value)) : Math.max(...color, 0);
        const info = readings.filter(channel => ["pan", "tilt", "zoom", "shutter", "relay", "switch"].includes(channel.function));
        const activePixels = new Set(readings.filter(channel => channel.pixel && channel.value &&
          ["dimmer", "red", "green", "blue", "white"].includes(channel.function)).map(channel => channel.pixel));
        details = [...info.map(channel => channel.name + " " + channel.value), activePixels.size ? activePixels.size + " aktive Pixel" : ""].filter(Boolean).join(" · ");
      } else {
        const [dimmer, red, green, blue] = fixture.channels;
        color = [red, green, blue].map(address => frame[address - 1] ?? 0);
        level = dimmer ? frame[dimmer - 1] : Math.max(...color);
      }
    }
    const indicator = level ? "rgb(" + (color.some(Boolean) ? color : [248, 224, 172]).join(",") + ")" : "transparent";
    if (stageButton.style.getPropertyValue("--fixture-color") !== indicator) stageButton.style.setProperty("--fixture-color", indicator);
    stageButton.dataset.sending = String(Boolean(frame));
    stageButton.title = [fixture.name, fixture.location, frame ? "DMX " + level + "/255" : "", details].filter(Boolean).join(" · ");
  });
  const test = state.fixtures.find(item => item.id === tester?.id);
  if (test) {
    const address = test.start + Number(field("test-channel").value) - 1;
    const value = session?.lastFrames[test.universe]?.[address - 1];
    field("test-sent").textContent = Number.isInteger(value) ? "Gesendet " + value : "Ausgabe aus";
  }
}

function editStageObjects() {
  const existing = [["new", "Neues Objekt"], ...state.overlays.map((item, index) => [String(index), item.name])];
  const form = showForm("Bühnenobjekte", [
    ["item", "Objekt", "new", existing],
    ["name", "Beschriftung", "", {required: true, maxLength: 40}],
    ["kind", "Element", "truss", [["truss", "Traverse"], ["wall", "Wand"], ["stage", "Bühnenfläche"]]],
    ["x", "X (%)", 20, {type: "number", min: 0, max: 100, required: true}],
    ["y", "Y (%)", 24, {type: "number", min: 0, max: 100, required: true}],
    ["width", "Breite (%)", 60, {type: "number", min: 1, max: 100, required: true}],
    ["height", "Höhe (%)", 8, {type: "number", min: 1, max: 100, required: true}]
  ], values => {
    const {item, ...overlay} = values;
    if (overlay.x + overlay.width > 100 || overlay.y + overlay.height > 100) throw Error("Das Bühnenobjekt muss in den Geräteplan passen.");
    if (item === "new") {
      if (state.overlays.length >= 24) throw Error("Auf dem Geräteplan sind bereits 24 Elemente vorhanden.");
      state.overlays.push(overlay);
    } else state.overlays[Number(item)] = overlay;
    patchedDevicesChanged();
  }, ({actions, inputs, dialog}) => actions.append(button("Objekt löschen", () => {
    if (inputs.item.value === "new") return;
    state.overlays.splice(Number(inputs.item.value), 1);
    patchedDevicesChanged();
    dialog.close();
  })));
  form.item.addEventListener("change", () => {
    const overlay = state.overlays[Number(form.item.value)];
    if (!overlay) return;
    for (const [key, value] of Object.entries(overlay)) form[key].value = value;
  });
}

function applyPreset(preset) {
  for (const index of selected) {
    const fixture = state.fixtures[index];
    const look = preset.lights[fixture.id];
    if (!look) continue;
    if (preset.kind === "all") {
      draftLights[index] = cloneLight(look);
      continue;
    }
    const traits = {level: ["level"], color: ["color"], position: ["pan", "tilt"]}[preset.kind];
    for (const property of traits) draftLights[index][property] = look[property];
    const mapped = {level: ["dimmer"], color: ["red", "green", "blue", "white", "warm-white", "cold-white", "color-temperature", "color-wheel"], position: ["pan", "tilt"]}[preset.kind];
    const values = draftLights[index].values ||= {};
    for (const channel of profileMode(fixture)?.channels ?? []) {
      if (!mapped.includes(channel.function)) continue;
      if (Object.hasOwn(look.values || {}, channel.id)) values[channel.id] = look.values[channel.id];
      else delete values[channel.id];
    }
  }
  draftDirty = true;
  render();
}

function renderPresets() {
  field("preset-add").disabled = !selected.size || state.presets.length >= 64;
  field("presets").replaceChildren(...state.presets.map((preset, index) => {
    const row = document.createElement("li");
    const apply = button(preset.name, () => applyPreset(preset));
    const remove = button("×", () => {
      if (!window.confirm("Preset „" + preset.name + "“ löschen?")) return;
      invalidatePatchHistory();
      state.presets.splice(index, 1);
      persist();
      renderPresets();
    });
    remove.setAttribute("aria-label", "Preset " + preset.name + " löschen");
    row.append(apply, remove);
    return row;
  }));
}

function exportProject() {
  const file = new Blob([JSON.stringify({format: "lichtregie-project", ...state}, null, 2)], {type: "application/json"});
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "lichtregie-projekt.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function restoreBackup(text) {
  editingPatch();
  const project = restoreProject(JSON.parse(text));
  if (!project) throw Error("Diese Datei enthält keine gültige Lichtregie-Sicherung.");
  if (!window.confirm("Dieses Projekt durch die Sicherung ersetzen?")) return;
  rememberPatch();
  reloadProject(project);
  field("project-status").textContent = "Projekt aus der Sicherung übernommen.";
}

function editingPatch() {
  if (session || busy) throw Error("Beende zuerst die DMX-Ausgabe, um den Patch zu ändern.");
}

function rememberPatch() {
  undoPatch.push(JSON.stringify(state));
  if (undoPatch.length > 10) undoPatch.shift();
  redoPatch.length = 0;
}

function invalidatePatchHistory() {
  undoPatch.length = 0;
  redoPatch.length = 0;
}

function reloadProject(project) {
  stopFade();
  state = project;
  selected = new Set(state.fixtures.length ? [0] : []);
  resetProgrammer();
  renderRig();
  renderCues();
  renderDmx();
  if (view === "patch") renderPatch();
  persist();
}

function stepPatch(before, after) {
  editingPatch();
  if (!before.length) return;
  const snapshot = restoreProject(JSON.parse(before.at(-1)));
  if (!snapshot) throw Error("Die Patch-Änderung kann nicht wiederhergestellt werden.");
  after.push(JSON.stringify(state));
  before.pop();
  reloadProject(snapshot);
}

function patchedDevicesChanged() {
  persist();
  renderRig();
  renderCues();
  render();
  if (view === "patch") renderPatch();
  if (view === "outputs") renderOutputSettings();
}

function checkFixturePatch(fixtures) {
  validateRig(fixtures, state.universes);
  for (const fixture of fixtures) {
    if (!fixture.profileRef) validatePatch([fixture.channels], true);
  }
}

function addProfileDevices(options) {
  editingPatch();
  const profile = normalizeProfile(options.profile);
  const mode = profile.modes.find(candidate => candidate.id === options.modeId);
  const universe = Number(options.universe);
  const count = Number(options.count);
  if (!mode || !state.universes.some(item => item.id === universe)) throw Error("Wähle einen DMX-Modus und ein Universum.");
  if (!Number.isInteger(count) || count < 1 || state.fixtures.length + count > fixtureLimit) {
    throw Error("Das Projekt unterstützt bis zu " + fixtureLimit + " Geräte.");
  }
  let start = options.automatic ? (Number(options.start) || 1) : Number(options.start);
  const proposed = [...state.fixtures];
  const base = cleanText(options.name, 40) || profile.model;
  const groupList = Array.isArray(options.groups) ? options.groups : String(options.groups || "").split(",");
  for (let index = 0; index < count; index += 1) {
    const override = count > 1 ? options.overrides?.[index] : null;
    if (override?.start != null) start = Number(override.start);
    else if (options.automatic && (!options.shared || index === 0)) start = nextAddress(proposed, universe, mode.footprint, start);
    if (!Number.isInteger(start) || start < 1 || start + mode.footprint - 1 > 512) throw Error("Das Gerät muss vollständig in das Universum passen.");
    const suffix = count > 1 ? " " + (index + 1) : "";
    const slot = proposed.length;
    const name = cleanText(override?.name, 40) || base.slice(0, 40 - suffix.length) + suffix;
    const fixture = normalizeFixture({id: reserveFixtureId(proposed), name, profile: "custom",
      profileRef: {id: profile.id, revision: profile.revision, modeId: mode.id}, start, universe, shared: Boolean(options.shared),
      shortName: cleanText(options.shortName, 20 - suffix.length) + (options.shortName ? suffix : ""),
      number: options.number ? Number(options.number) + index : null, groups: groupList, location: options.location, notes: options.notes,
      x: 14 + (slot % 5) * 18, y: 20 + (Math.floor(slot / 5) % 8) * 9});
    proposed.push(bindDefinition(fixture, profile));
    if (!options.shared) start += mode.footprint;
  }
  checkFixturePatch(proposed);
  rememberPatch();
  state.catalogue[profileKey(profile.id, profile.revision)] = profile;
  selected = new Set(proposed.slice(state.fixtures.length).map((_, index) => state.fixtures.length + index));
  for (let index = 0; index < count; index += 1) {
    state.lights.push(newLight());
    draftLights.push(newLight());
    for (const cue of state.cues) cue.lights.push(newLight());
  }
  state.fixtures = proposed;
  patchedDevicesChanged();
  return true;
}

function moveDevices(ids, universe, start) {
  editingPatch();
  const group = state.fixtures.filter(fixture => ids.includes(fixture.id));
  const addresses = group.flatMap(occupied);
  if (!addresses.length || !Number.isInteger(start) || start < 1 || start > 512) throw Error("Wähle eine Startadresse zwischen 1 und 512.");
  if (new Set(group.map(fixture => fixture.universe)).size !== 1) throw Error("Wähle Geräte aus einem Universum.");
  const offset = start - Math.min(...addresses);
  const proposed = state.fixtures.map(fixture => group.includes(fixture) ? moveFixture(fixture, universe, offset) : fixture);
  checkFixturePatch(proposed);
  rememberPatch();
  state.fixtures = proposed;
  patchedDevicesChanged();
  return true;
}

function duplicateDevices(ids) {
  editingPatch();
  const originals = state.fixtures.flatMap((fixture, index) => ids.includes(fixture.id) ? [{fixture, index}] : []);
  if (!originals.length || state.fixtures.length + originals.length > fixtureLimit) throw Error("Es sind zu viele Geräte ausgewählt.");
  const proposed = [...state.fixtures];
  for (const {fixture} of originals) {
    const addresses = occupied(fixture);
    const first = addresses[0] ?? 1;
    const length = (addresses.at(-1) ?? first) - first + 1;
    const offset = addresses.length ? nextAddress(proposed, fixture.universe, length) - first : 0;
    const copy = moveFixture(fixture, fixture.universe, offset);
    copy.id = reserveFixtureId(proposed);
    copy.name = fixture.name.slice(0, 34) + " Kopie";
    copy.number = null;
    copy.shared = false;
    copy.x = clamp(8, copy.x + 5, 92);
    copy.y = clamp(8, copy.y + 5, 92);
    proposed.push(copy);
  }
  checkFixturePatch(proposed);
  rememberPatch();
  for (const {index} of originals) {
    state.lights.push(cloneLight(state.lights[index]));
    draftLights.push(cloneLight(draftLights[index]));
    for (const cue of state.cues) cue.lights.push(cloneLight(cue.lights[index]));
  }
  selected = new Set(proposed.slice(state.fixtures.length).map((_, index) => state.fixtures.length + index));
  state.fixtures = proposed;
  patchedDevicesChanged();
  return true;
}

function deleteDevices(ids) {
  editingPatch();
  const kept = state.fixtures.flatMap((fixture, index) => ids.includes(fixture.id) ? [] : [index]);
  const count = state.fixtures.length - kept.length;
  if (!count || !window.confirm(count + " Gerät(e) samt ihren Werten aus allen Szenen entfernen?")) return false;
  rememberPatch();
  state.fixtures = kept.map(index => state.fixtures[index]);
  state.lights = kept.map(index => state.lights[index]);
  draftLights = kept.map(index => draftLights[index]);
  for (const cue of state.cues) cue.lights = kept.map(index => cue.lights[index]);
  for (const preset of state.presets) for (const id of ids) delete preset.lights[id];
  const keys = new Set(state.fixtures.flatMap(fixture => fixture.profileRef ? [profileKey(fixture.profileRef.id, fixture.profileRef.revision)] : []));
  state.catalogue = Object.fromEntries(Object.entries(state.catalogue).filter(([key]) => keys.has(key)));
  selected = new Set(state.fixtures.length ? [0] : []);
  patchedDevicesChanged();
  return true;
}

function showForm(title, fields, submit, extra) {
  const dialog = field("local-dialog");
  dialog.replaceChildren();
  const form = document.createElement("form");
  const heading = document.createElement("h2");
  heading.textContent = title;
  heading.id = "pgb-local-dialog-title";
  dialog.setAttribute("aria-labelledby",heading.id);
  form.append(heading);
  const inputs = {};
  for (const [name, labelText, value, options] of fields) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement(Array.isArray(options) ? "select" : "input");
    if (Array.isArray(options)) {
      for (const [option, text] of options) input.add(new Option(text, option));
    } else {
      Object.assign(input, options);
    }
    input.value = value ?? "";
    input.setAttribute("aria-label",labelText);
    if (input.type === "checkbox") input.checked = value === true;
    label.append(input);
    inputs[name] = input;
    form.append(label);
  }
  const problem = document.createElement("p");
  problem.setAttribute("role", "alert");
  const actions = document.createElement("div");
  actions.className = "lp-dialog-actions";
  if (extra) extra({inputs, actions, dialog});
  actions.append(button("Abbrechen", () => dialog.close()));
  const save = document.createElement("button");
  save.textContent = "Übernehmen";
  actions.append(save);
  form.append(problem, actions);
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      const values = Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name,
        input.type === "checkbox" ? input.checked : input.type === "number" ? input.valueAsNumber : input.value]));
      if (submit(values) !== false) dialog.close();
    } catch (error) {
      problem.textContent = error.message;
    }
  });
  dialog.append(form);
  if (!dialog.open) dialog.showModal();
  return inputs;
}

function configureUniverse(universe, create = false, method = "") {
  editingPatch();
  const takingMethod = method && method !== outputMethod(universe);
  const kind = takingMethod ? (method === "eurolite" || method === "serial" ? "usb" : method) : universe.kind;
  const profile = takingMethod ? (method === "serial" ? "usb-dmx-pro" : "") : universe.profile;
  let chosenPath = takingMethod ? "" : universe.path || "";
  let chosenIdentity = takingMethod ? "" : universe.identity || "";
  let testing = false;
  const feedback = document.createElement("p");
  feedback.className = "lp-caption";
  feedback.setAttribute("role", "status");
  const scan = attachIcon(button("Ports neu suchen", () => findPorts()), "refresh");
  const probe = attachIcon(button("Interface prüfen", () => checkPort()), "check");
  const inputs = showForm(create ? "Universum hinzufügen" : universe.name + " konfigurieren", [
    ["name", "Name", universe.name, {required: true, maxLength: 50}],
    ["kind", "Ausgang", kind, [["virtual", "Kein DMX-Ausgang"], ["usb", "USB-DMX"], ["artnet", "Art-Net · Unicast"], ["sacn", "sACN · Unicast"]]],
    ["path", "Erkannter serieller Anschluss", "", [["", "Anschluss wählen"]]],
    ["profile", "Interface-Protokoll", profile, [["", "Protokoll wählen"], ["eurolite-mk2", "EUROLITE MK2 · seriell (VCP)"],
      ["eurolite-direct", "EUROLITE MK2 · direktes USB (macOS)"], ["usb-dmx-pro", "Enttec USB-DMX Pro oder kompatibel"]]],
    ["host", "IPv4-Adresse des Nodes", universe.host, {placeholder: "192.168.1.50", maxLength: 15}],
    ["address", "Universum am Node", universe.address ?? 1, {type: "number", min: 0, max: 63999}]
  ], values => {
    editingPatch();
    if (values.kind === "usb") {
      const port = selectedPort();
      if (!port) throw Error("Wähle einen aktuell erkannten USB-Anschluss.");
      if (!values.profile) throw Error("Wähle das Protokoll deines USB-DMX-Interfaces.");
      if (!compatiblePort(port, values.profile)) throw Error("Der ausgewählte Anschluss passt nicht zum Interface-Protokoll.");
      values.path = port.path;
      if (state.universes.some(item => item.id !== universe.id && item.kind === "usb" && samePort(item.path, port.path))) {
        throw Error("Dieser Anschluss ist bereits einem anderen Universum zugeordnet.");
      }
      values.identity = port.identity;
    }
    const next = normalizeUniverse({id: universe.id, ...values});
    if (!next) throw Error("Prüfe IPv4-Adresse und Universumsnummer des Nodes.");
    rememberPatch();
    state.universes = [...state.universes.filter(item => item.id !== next.id), next].sort((a, b) => a.id - b.id);
    patchedDevicesChanged();
  }, ({actions, dialog}) => {
    actions.append(scan, probe);
    if (create || universe.id === 1) return;
    actions.append(button("Universum löschen", () => {
      if (state.fixtures.some(fixture => fixture.universe === universe.id)) {
        window.alert("Verschiebe zuerst die gepatchten Geräte in ein anderes Universum.");
        return;
      }
      rememberPatch();
      state.universes = state.universes.filter(item => item.id !== universe.id);
      patchedDevicesChanged();
      dialog.close();
    }));
  });
  inputs.profile.parentElement.after(feedback);
  function selectedPort() {
    return usbPorts.find(port => samePort(port.path, chosenPath) && (!chosenIdentity || port.identity === chosenIdentity));
  }
  function visibleFields() {
    const usb = inputs.kind.value === "usb";
    const network = ["artnet", "sacn"].includes(inputs.kind.value);
    for (const key of ["profile", "path"]) inputs[key].parentElement.hidden = !usb;
    for (const key of ["host", "address"]) inputs[key].parentElement.hidden = !network;
    const current = selectedPort();
    const protocol = inputs.profile.value;
    const direct = [...inputs.profile.options].find(option => option.value === "eurolite-direct");
    direct.hidden = !directUsbSupported && protocol !== "eurolite-direct";
    direct.disabled = !directUsbSupported && protocol !== "eurolite-direct";
    const choices = usbPorts.filter(port => !protocol || compatiblePort(port, protocol) || port === current);
    inputs.path.replaceChildren(new Option("Anschluss wählen", ""), ...choices.map(port => new Option(portLabel(port), port.path)));
    if (current) inputs.path.value = current.path;
    else if (chosenPath) {
      const missing = new Option(`${chosenPath} · gespeichertes Gerät nicht verfügbar`, "missing", false, true);
      missing.disabled = true;
      inputs.path.add(missing);
    }
    scan.hidden = probe.hidden = feedback.hidden = !usb;
    scan.disabled = testing;
    probe.disabled = testing || !current || !compatiblePort(current, protocol);
  }
  async function findPorts() {
    feedback.textContent = "USB-Anschlüsse werden gesucht …";
    await refreshPorts();
    if (!inputs.kind.isConnected) return;
    feedback.textContent = field("dmx-ports-status").textContent;
    visibleFields();
  }
  async function checkPort() {
    const port = selectedPort();
    if (!port || probe.disabled) return;
    testing = true;
    visibleFields();
    feedback.textContent = "Interface wird geprüft …";
    feedback.textContent = await probeInterface({path: port.path, profile: inputs.profile.value, identity: port.identity});
    testing = false;
    visibleFields();
  }
  inputs.kind.addEventListener("change", () => {
    visibleFields();
    if (inputs.kind.value === "usb") void findPorts();
  });
  inputs.path.addEventListener("change", () => {
    chosenPath = inputs.path.value;
    chosenIdentity = usbPorts.find(port => port.path === chosenPath)?.identity || "";
    feedback.textContent = "";
    visibleFields();
  });
  inputs.profile.addEventListener("change", () => {
    const port = selectedPort();
    feedback.textContent = inputs.profile.value && port && !compatiblePort(port, inputs.profile.value) ?
      "Wähle einen Anschluss, der zu diesem Interface-Protokoll passt." : "";
    visibleFields();
  });
  visibleFields();
  if (inputs.kind.value === "usb") void findPorts();
}

function editDevices(ids) {
  editingPatch();
  const chosen = state.fixtures.filter(fixture => ids.includes(fixture.id));
  if (!chosen.length) return;
  const device = chosen.length === 1 ? chosen[0] : null;
  const latest = device?.profileRef && library.getProfile(device.profileRef.id);
  const revisions = latest && latest.revision > device.profileRef.revision ? [device.definition, latest] : [device?.definition].filter(Boolean);
  const modeOptions = revisions.flatMap(profile => profile.modes.map(mode => [profile.revision + ":" + mode.id,
    mode.name + " · " + mode.footprint + " Kanäle · Version " + profile.revision]));
  const fields = device ? [
    ["name", "Gerätename", device.name, {maxLength: 40, required: true}],
    ["shortName", "Kurzname", device.shortName, {maxLength: 20}],
    ["number", "Gerätenummer", device.number, {type: "number", min: 1, max: 99999}],
    ["location", "Installationsposition / Bühnenbereich", device.location, {maxLength: 80}],
    ["notes", "Bemerkungen", device.notes, {maxLength: 240}],
    ["rotation", "Drehung auf der Bühne (°)", device.rotation, {type: "number", min: 0, max: 359}],
    ["shared", "Gleiche Adresse bewusst gemeinsam nutzen", device.shared, {type: "checkbox"}]
  ] : [];
  if (modeOptions.length) fields.push(["mode", "DMX-Modus und Profilversion", device.profileRef.revision + ":" + device.profileRef.modeId, modeOptions]);
  fields.push(["groups", "Gruppen, durch Kommas getrennt", device?.groups.join(", ") ?? "", {maxLength: 360}]);
  showForm(device?.name || "Gruppen für ausgewählte Geräte setzen", fields, values => {
    editingPatch();
    const proposed = state.fixtures.map(fixture => {
      if (!ids.includes(fixture.id)) return fixture;
      const clean = normalizeFixture({...fixture, ...values, groups: values.groups.split(",")});
      if (!clean) throw Error("Gib einen gültigen Gerätenamen ein.");
      let definition = fixture.definition;
      if (values.mode) {
        const [revision, modeId] = values.mode.split(":");
        definition = revisions.find(profile => profile.revision === Number(revision));
        clean.profileRef = {id: definition.id, revision: definition.revision, modeId};
      }
      return bindDefinition(clean, definition);
    });
    checkFixturePatch(proposed);
    const modeChanges = device && values.mode && values.mode !== device.profileRef.revision + ":" + device.profileRef.modeId;
    if (modeChanges && !window.confirm("DMX-Modus oder Profilversion wechseln? Passende Kanalwerte werden übernommen. Prüfe anschließend die Szenen und stelle am Gerät den gewählten Modus ein.")) return false;
    rememberPatch();
    if (modeChanges) {
      const index = state.fixtures.indexOf(device);
      const previous = profileMode(device);
      const next = profileMode(proposed[index]);
      state.lights[index] = migrateLook(state.lights[index], previous, next);
      draftLights[index] = migrateLook(draftLights[index], previous, next);
      for (const cue of state.cues) cue.lights[index] = migrateLook(cue.lights[index], previous, next);
      for (const preset of state.presets) {
        if (preset.lights[device.id]) preset.lights[device.id] = migrateLook(preset.lights[device.id], previous, next);
      }
    }
    state.fixtures = proposed;
    for (const fixture of proposed) {
      if (fixture.definition) state.catalogue[profileKey(fixture.definition.id, fixture.definition.revision)] = fixture.definition;
    }
    patchedDevicesChanged();
  });
}

function updatePatchGrid() {
  patchGrid.render({
    fixtures: state.fixtures.map(fixture => ({...fixture, start: fixture.start ?? occupied(fixture)[0],
      footprint: profileMode(fixture)?.footprint, modeId: fixture.profileRef?.modeId,
      profileName: fixture.definition ? [fixture.definition.manufacturer, fixture.definition.model].filter(Boolean).join(" ") : "",
      modeName: profileMode(fixture)?.name, profileManufacturer:fixture.definition?.manufacturer,
      profileType:fixture.definition?.type, modeChannels:profileMode(fixture)?.channels})),
    universes: state.universes, active: view === "patch", locked: busy || Boolean(session),
    canUndo: Boolean(undoPatch.length), canRedo: Boolean(redoPatch.length)
  });
  workspace?.patchButtons(!session && !busy && undoPatch.length>0,!session && !busy && redoPatch.length>0);
}

const dmxKey = document.querySelector('meta[name="lichtregie-session"]').content;
let usbPorts = [];
let portScan;
let deviceScan;
let directUsbSupported = false;
let directUsbCandidates = [];
let portScanComplete = false;
let selectedOutputMethod = "";
let outputProblem = "";
const outputMethods = [
  ["eurolite", "EUROLITE PRO", "plug", "Für das EUROLITE USB-DMX512 PRO MK2. Wähle auf dem Mac direktes USB oder einen erkannten seriellen FTDI-Anschluss."],
  ["serial", "Serielles USB-DMX Pro", "cable", "Für Interfaces mit USB-DMX-Pro-Geräteabfrage, etwa Enttec USB-DMX Pro."],
  ["artnet", "Art-Net", "node", "Unicast an die IPv4-Adresse und Port-Adresse des Art-Net-Nodes."],
  ["sacn", "sACN (E1.31)", "node", "Unicast an die IPv4-Adresse und Universumsnummer des sACN-Empfängers."]
];
let deviceRows = [];
const addDevice = field("add-device");
for (const [id, info] of Object.entries(deviceProfiles)) addDevice.elements.fixtureProfile.add(new Option(info.name, id));
addDevice.elements.fixtureProfile.value = "dimmerRgb";

function createDeviceRow(fixture, index) {
  if (fixture.profileRef) return {fields: []};
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  const deviceName = document.createElement("input");
  Object.assign(deviceName, {type: "text", maxLength: 40, value: fixture.name});
  deviceName.setAttribute("aria-label", fixture.name + " Gerätename");
  deviceName.addEventListener("change", () => {
    rememberPatch();
    fixture.name = deviceName.value.trim() || fixture.name;
    persist();
    renderRig();
    render();
    renderPatch();
  });
  const remove = button("Entfernen", () => removeFixture(index));
  remove.setAttribute("aria-label", fixture.name + " entfernen");
  name.append(deviceName, remove);
  row.append(name);
  const profileCell = document.createElement("td");
  const profileFields = document.createElement("div");
  profileFields.className = "lp-profile";
  const profile = document.createElement("select");
  profile.setAttribute("aria-label", fixture.name + " Profil");
  for (const [id, info] of Object.entries(deviceProfiles)) profile.add(new Option(info.name, id));
  profile.value = fixture.profile;
  const start = document.createElement("input");
  Object.assign(start, {type: "number", min: "1", max: "512", step: "1", placeholder: "Start"});
  start.value = String(fixture.channels.find(Boolean) ? Math.min(...fixture.channels.filter(Boolean)) : "");
  start.disabled = !deviceProfiles[profile.value].offsets;
  profile.addEventListener("change", () => { start.disabled = !deviceProfiles[profile.value].offsets; });
  start.setAttribute("aria-label", fixture.name + " Startadresse");
  const apply = button("Setzen", () => applyProfile(index));
  apply.setAttribute("aria-label", fixture.name + " Geräteprofil setzen");
  profileFields.append(profile, start, apply);
  profileCell.append(profileFields);
  row.append(profileCell);
  const channelCell = document.createElement("td");
  const channelGrid = document.createElement("div");
  channelGrid.className = "lp-channel-fields";
  const fields = channelNames.map((attribute, slot) => {
    const label = document.createElement("label");
    label.textContent = attribute;
    const input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.max = "512";
    input.step = "1";
    input.dataset.dmxChannel = String(index);
    input.value = fixture.channels[slot] ?? "";
    label.hidden = slot >= 4 ? !["moving", "custom"].includes(fixture.profile) && !fixture.channels[slot]
      : (slot === 0 ? !supports(fixture, "level") && !["moving", "custom"].includes(fixture.profile)
        : !supports(fixture, "color") && !["moving", "custom"].includes(fixture.profile) && fixture.profile === "dimmer");
    input.setAttribute("aria-label", fixture.name + " " + attribute + " DMX-Kanal");
    label.append(input);
    channelGrid.append(label);
    return input;
  });
  channelCell.append(channelGrid);
  row.append(channelCell);
  const placement = document.createElement("td");
  for (const axis of ["x", "y"]) {
    const label = document.createElement("label");
    label.textContent = axis.toUpperCase() + " (%)";
    const input = document.createElement("input");
    Object.assign(input, {type: "number", min: "8", max: "92", step: "1", value: String(fixture[axis])});
    input.setAttribute("aria-label", fixture.name + " Bühnenposition " + axis.toUpperCase());
    input.addEventListener("change", () => {
      fixture[axis] = clamp(8, input.valueAsNumber || 50, 92);
      input.value = String(fixture[axis]);
      placeMarker(fixtureButtons[index].stageButton, fixture);
      persist();
    });
    label.append(input);
    placement.append(label);
  }
  row.append(placement);
  field("dmx-addresses").append(row);
  return {fields, profile, start};
}
function renderPatchRows() {
  field("dmx-addresses").replaceChildren();
  deviceRows = state.fixtures.map(createDeviceRow);
  field("add-device").querySelector("button").disabled = state.fixtures.length >= fixtureLimit;
}
function renderAddAddress() {
  addDevice.elements.fixtureStart.disabled = !deviceProfiles[addDevice.elements.fixtureProfile.value].offsets;
}
function addFixture() {
  if (state.fixtures.length >= fixtureLimit || session || busy) return;
  const {fixtureName, fixtureProfile, fixtureStart} = addDevice.elements;
  const name = fixtureName.value.trim();
  if (!name) {
    field("patch-status").textContent = "Gib einen Gerätenamen ein.";
    return;
  }
  try {
    const profile = fixtureProfile.value;
    const channels = !fixtureStart.disabled && fixtureStart.value !== ""
      ? profileChannels(profile, fixtureStart.valueAsNumber) : emptyChannels();
    const slot = state.fixtures.length;
    const fixture = normalizeFixture({id: reserveFixtureId(state.fixtures), name, profile, channels,
      x: 14 + (slot % 4) * 24, y: Math.min(68, 36 + Math.floor(slot / 4) * 7)});
    checkFixturePatch([...state.fixtures, fixture]);
    rememberPatch();
    stopFade();
    state.fixtures.push(fixture);
    state.lights.push(newLight());
    draftLights.push(newLight());
    for (const cue of state.cues) cue.lights.push(newLight());
    selected = new Set([slot]);
    fixtureName.value = "";
    fixtureStart.value = "";
    persist();
    renderRig();
    render();
    renderPatch();
    fixtureName.focus();
  } catch (error) {
    field("patch-status").textContent = error.message;
  }
}
function removeFixture(index) {
  if (session || busy) return;
  const fixture = state.fixtures[index];
  if (fixture) deleteDevices([fixture.id]);
}
function readPatch() {
  return deviceRows.map(({fields}) => fields.map(input => (
    input.validity.badInput ? NaN : (input.value === "" ? null : Number(input.value))
  )));
}
function applyProfile(index) {
  const {profile, start} = deviceRows[index];
  try {
    const old = state.fixtures[index];
    const preset = deviceProfiles[profile.value].offsets;
    const channels = preset && start.value !== "" ? profileChannels(profile.value, start.valueAsNumber)
      : preset && profile.value !== old.profile ? emptyChannels() : old.channels;
    const fixture = normalizeFixture({...old, profile: profile.value, channels});
    checkFixturePatch(state.fixtures.map((candidate, slot) => slot === index ? fixture : candidate));
    rememberPatch();
    state.fixtures[index] = fixture;
    persist();
    renderRig();
    renderPatch();
  } catch (error) {
    field("patch-status").textContent = error.message;
  }
}
function renderPatch() {
  updatePatchGrid();
  try {
    checkFixturePatch(state.fixtures);
    const patched = state.fixtures.filter(fixture => occupied(fixture).length).length;
    field("patch-status").textContent = patched ? `${patched} von ${state.fixtures.length} Geräten gepatcht.` : "Noch sind keine Geräte gepatcht.";
  } catch (error) {
    field("patch-status").textContent = error.message;
  }
  renderMonitor();
}
const range = field("monitor-range");
const monitorUniverse = field("monitor-universe");
for (let start = 1; start <= 512; start += 64) range.add(new Option(`${start}–${start + 63}`, start));
const monitorCells = Array.from({length: 64}, () => {
  const cell = document.createElement("div");
  const address = document.createElement("span");
  const value = document.createElement("strong");
  cell.append(address, value);
  field("monitor").append(cell);
  return {cell, address, value};
});
function renderMonitor() {
  if (view !== "patch") return;
  const ids = state.universes.map(item => String(item.id));
  if ([...monitorUniverse.options].map(option => option.value).join(",") !== ids.join(",")) {
    const previous = monitorUniverse.value;
    monitorUniverse.replaceChildren(...state.universes.map(item => new Option(item.name, item.id)));
    if (ids.includes(previous)) monitorUniverse.value = previous;
  }
  const universe = Number(monitorUniverse.value);
  const values = session?.destinations.some(output => output.universe === universe) ? session.lastFrames[universe] : null;
  field("monitor-offline").hidden = Boolean(values);
  field("monitor").hidden = !values;
  range.disabled = !values;
  if (!values) return;
  const assigned = new Set(state.fixtures.filter(fixture => fixture.universe === universe).flatMap(occupied));
  const first = Number(range.value);
  monitorCells.forEach(({cell, address, value}, offset) => {
    const channel = first + offset;
    const byte = values[channel - 1];
    if (address.textContent !== String(channel)) address.textContent = channel;
    if (value.textContent !== String(byte)) value.textContent = byte;
    cell.classList.toggle("lp-channel-assigned", assigned.has(channel));
  });
}
function samePort(left, right) {
  return /^com[1-9]\d*$/i.test(left) ? left.toUpperCase() === right.toUpperCase() : left === right;
}
function compatiblePort(port, profile) {
  if (profile === "eurolite-direct") return port.direct === true;
  if (port.direct) return false;
  return profile === "usb-dmx-pro" || (profile === "eurolite-mk2" && port.mk2Candidate);
}
function portLabel(port) {
  if (port.direct) return `FTDI ${port.serialNumber} · ${port.location} · direktes USB`;
  const ids = port.vendorId && port.productId ? `${port.vendorId}:${port.productId}` : "";
  return [port.path, port.name, ids, port.serialNumber, port.mk2Candidate ? "FTDI · MK2 möglich" : ""].filter(Boolean).join(" · ");
}
function hardwareList(name, labels) {
  field(name).replaceChildren(...labels.map(label => {
    const row = document.createElement("li");
    row.textContent = label;
    return row;
  }));
}
function outputMethod(output) {
  if (output.kind === "usb") return output.profile === "usb-dmx-pro" ? "serial" : "eurolite";
  return output.kind === "virtual" ? "" : output.kind;
}
function targetUniverse() {
  return state.universes.find(item => item.id === Number(field("dmx-universe-target").value));
}
function renderOutputStatus() {
  if (view !== "outputs") return;
  const active = session?.destinations.filter(output => !selectedOutputMethod || outputMethod(output) === selectedOutputMethod) ?? [];
  const note = field("dmx-method-status");
  const assigned = state.universes.filter(item => outputMethod(item) && (!selectedOutputMethod || outputMethod(item) === selectedOutputMethod));
  const last = session?.lastSentAt;
  const outputState = active.length && last ? "Ausgabe läuft" :
    assigned.length ? "Ausgang zugeordnet · Ausgabe aus" : "Kein Universum zugeordnet · Ausgabe aus";
  if (note.textContent !== outputState) note.textContent = outputState;
  const frame = field("dmx-last-frame");
  frame.hidden = !active.length || !last;
  if (!frame.hidden) {
    const when = `Letzter Frame lokal bestätigt um ${new Date(last).toLocaleTimeString("de-DE")}`;
    if (frame.textContent !== when) frame.textContent = when;
  }
  const problem = field("dmx-output-problem");
  problem.hidden = !outputProblem;
  problem.textContent = outputProblem;
}
function renderOutputSettings() {
  const methods = field("dmx-methods");
  methods.replaceChildren(...outputMethods.map(([id,label,icon]) => {
    const control = attachIcon(button(label, () => {
      selectedOutputMethod = id;
      field("dmx-assignment-test").textContent = "";
      renderOutputSettings();
      methods.querySelector(`[data-method="${id}"]`).focus();
    }), icon);
    control.dataset.method = id;
    control.setAttribute("aria-pressed", String(id === selectedOutputMethod));
    return control;
  }));
  const method = outputMethods.find(([id]) => id === selectedOutputMethod);
  field("dmx-method-title").textContent = method?.[1] || "Ausgabemethoden";
  let detail = method?.[3] || "Wähle eine Ausgabemethode, um Hardware, Universen und den Ausgabestatus zu prüfen.";
  if (selectedOutputMethod === "eurolite" && portScanComplete && !portScan) {
    const serial = usbPorts.filter(port => !port.direct && port.mk2Candidate).length;
    const direct = usbPorts.filter(port => port.direct).length;
    detail += ` Erkannte Anschlüsse: ${serial} seriell${directUsbSupported ? `, ${direct} USB direkt` : ""}.`;
    const problem = directUsbCandidates.find(item => item.problem);
    if (problem) detail += ` ${problem.problem}`;
  }
  field("dmx-method-info").textContent = detail;
  hardwareList("dmx-assignments", state.universes.filter(item => outputMethod(item) && (!method || outputMethod(item) === method[0])).map(item => {
    const port = usbPorts.find(candidate => samePort(candidate.path,item.path ?? "") && (!item.identity || item.identity === candidate.identity));
    const online = session?.destinations.some(output => output.universe === item.id);
    const target = item.kind === "usb" ? port ? portLabel(port) : item.path : `${item.host} · ${item.address}`;
    const status = online ? "Ausgabe läuft" : item.kind === "usb" && !port && !portScan && portScanComplete ? "Anschluss aktuell nicht erkannt" : "Zugeordnet";
    return `${item.name} · ${target} · ${status}`;
  }));
  const targets = field("dmx-universe-target");
  const before = targets.value;
  targets.replaceChildren(new Option("Universum wählen", ""), ...state.universes.map(item =>
    new Option(`${item.name} · ${outputMethods.find(([id]) => id === outputMethod(item))?.[1] || "Kein DMX-Ausgang"}`, item.id)));
  if ([...targets.options].some(option => option.value === before)) targets.value = before;
  field("dmx-refresh").disabled = Boolean(session || busy || portScan);
  const chosen = targetUniverse();
  field("dmx-configure").disabled = !chosen || Boolean(session || busy);
  field("dmx-assignment-probe").disabled = chosen?.kind !== "usb" || Boolean(session || busy);
  renderOutputStatus();
}
async function request(path, data, {signal} = {}) {
  const headers = {"X-Lichtpult-Key": dmxKey};
  const timeout = AbortSignal.timeout(path === "/profiles/ai/analyze" ? 180000 :
    path === "/outputs/start" || path === "/inventory" ? 15000 : path === "/firebase/workspace" ? 28000 :
    ["/usb-devices", "/eurolite-usb", "/probe"].includes(path) ? 13500 : path === "/ports" ? 5000 : 2500);
  const options = {headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout};
  if (data !== undefined) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw Object.assign(Error(result.error || "Die lokale Verbindung ist fehlgeschlagen."),{status:response.status});
  return result;
}
function status(label, level = "info") {
  field("dmx-status").textContent = label;
  if (notices[0]?.message !== label) {
    notices.unshift({message:label,level,time:Date.now()});
    notices.splice(80);
  }
  if (view === "notices") renderNotices();
  updateWorkspaceStatus();
}
function renderDmx() {
  field("dmx-toggle").disabled = busy || Boolean(session && incidentMode==="incident");
  field("dmx-toggle").textContent = session ? "DMX stoppen" : "DMX starten";
  attachIcon(field("dmx-toggle"), session ? "stop" : "plug");
  field("manual-patch").disabled = Boolean(session || busy);
  const mode = field("dmx-mode");
  mode.textContent = session ? "DMX aktiv" : "DMX aus";
  mode.dataset.active = String(Boolean(session));
  renderTransport();
  renderMonitor();
  renderTest();
  if (view === "patch") updatePatchGrid();
  if (view === "outputs") renderOutputSettings();
}
function refreshPorts() {
  if (portScan) return portScan;
  const note = field("dmx-ports-status");
  note.textContent = "USB-Anschlüsse werden gesucht …";
  usbPorts = [];
  portScan = Promise.allSettled([request("/ports"),request("/eurolite-usb")]).then(([serial, direct]) => {
    if (direct.status === "fulfilled") directUsbSupported = direct.value.supported;
    directUsbCandidates = direct.value?.devices ?? [];
    usbPorts = [...(serial.value ?? []), ...directUsbCandidates.filter(item => item.path).map(item => ({...item,direct:true}))];
    hardwareList("dmx-ports", [...usbPorts.map(portLabel), ...directUsbCandidates.filter(item => !item.path).map(item => `${item.location} · ${item.problem}`)]);
    const errors = [serial,direct].filter(result => result.status === "rejected").map(result => result.reason.message);
    portScanComplete = errors.length === 0;
    note.textContent = [`${usbPorts.length} auswählbare USB-Anschlüsse erkannt.`, ...errors].join(" ");
  }).finally(() => {
    portScan = null;
    if (view === "outputs") renderOutputSettings();
  });
  return portScan;
}
function refreshInterfaces() {
  void refreshPorts();
  if (deviceScan) return deviceScan;
  const note = field("usb-devices-status");
  note.textContent = "USB-Geräte werden beim Betriebssystem abgefragt …";
  deviceScan = request("/usb-devices").then(devices => {
    hardwareList("usb-devices", devices.map(device => [device.name, device.manufacturer, `${device.vendorId}:${device.productId}`].filter(Boolean).join(" · ")));
    note.textContent = devices.length ? `Angeschlossene USB-Geräte (${devices.length}). Für die USB-DMX-Ausgabe ist ein unterstützter serieller Anschluss erforderlich.` :
      "Das Betriebssystem meldet keine USB-Geräte.";
  }).catch(error => {
    hardwareList("usb-devices", []);
    note.textContent = error.message;
  }).finally(() => { deviceScan = null; });
  return deviceScan;
}
async function probeInterface({path, profile, identity}) {
  busy = true;
  renderDmx();
  try {
    await request("/probe", {path, profile, identity});
    if (profile === "eurolite-direct") return "USB-Gerät direkt geöffnet und Schnittstelle initialisiert · Ausgabe aus";
    return profile === "eurolite-mk2" ? "FTDI-Port mit 250.000 Baud geöffnet · Ausgabe aus"
      : "USB-DMX-Pro-Antwort erkannt · Ausgabe aus";
  } catch (error) {
    return error.message;
  } finally {
    busy = false;
    renderDmx();
  }
}
function forgetSession() {
  clearInterval(transmission);
  transmission = null;
  session = null;
  mixer.reset();
  clearIncident();
  finishTest();
  renderStageOutput();
  const target = destination;
  stopFade();
  if (target) state.lights = target;
}
async function startDmx() {
  if (busy || session) return;
  outputProblem = "";
  busy = true;
  renderDmx();
  let nextView = "patch";
  try {
    checkFixturePatch(state.fixtures);
    assertSafeProfiles(state.fixtures);
    const used = new Set(state.fixtures.filter(fixture => occupied(fixture).length).map(fixture => fixture.universe));
    if (!used.size) throw Error("Füge zuerst ein Gerät mit gültiger DMX-Adresse hinzu.");
    const destinations = state.universes.filter(item => used.has(item.id) && item.kind !== "virtual")
      .map(({id, name, ...route}) => ({universe: id, ...route}));
    nextView = "outputs";
    if (!destinations.length) throw Error("Ordne einem gepatchten Universum einen physischen DMX-Ausgang zu.");
    status("DMX-Ausgänge werden geöffnet …");
    const lastFrames = outputUniverseLevels({...state, blackout: true});
    const activeFixtures=state.fixtures.filter(fixture=>occupied(fixture).length &&
      destinations.some(output=>output.universe===fixture.universe));
    const ready=await request("/outputs/start", {outputs:destinations,frames:lastFrames,safeFrames:lastFrames,fixturePatch:incidentFixturePatch(activeFixtures)});
    state.blackout = true;
    session = {id:ready.id,destinations,lastFrames:ready.frames || lastFrames,lastSentAt:Date.now(),sending:false};
    if (ready.mode) {
      incidentPlanAvailable=true;
      applyApprovedOutput(ready);
    }
    status("DMX-Ausgabe aktiv · " + destinations.length + (destinations.length === 1 ? " Universum" : " Universen"));
    transmission = setInterval(transmit, 40);
  } catch (error) {
    outputProblem = error.message;
    showView(nextView);
    status(error.message,"error");
  } finally {
    busy = false;
    renderDmx();
    if (!session && view === "outputs") void refreshInterfaces();
  }
}
async function transmit() {
  const current = session;
  if (!current || current.sending || busy) return;
  current.sending = true;
  try {
    const frames = incidentFrames || outputUniverseLevels(state, (performance.now() - liveClock) / 1000, tester,mixer.mix);
    const sent=await request("/outputs/frame", {id: current.id, frames});
    if (session === current) {
      current.lastSentAt = Date.now();
      renderOutputStatus();
      if (sent.mode && sent.mode!==incidentMode) {
        stopFade();
        finishTest();
        incidentMode=sent.mode;
        incidentFrames={};
        root.dataset.incident="true";
        status("Der DMX-Dienst hält einen freigegebenen Zustand. Die Ausgabewerte stehen in dieser Ansicht noch nicht fest.","warning");
        renderDmx();
        current.lastFrames={};
        return;
      }
      current.lastFrames = frames;
      renderMonitor();
      if (view === "setup") renderStageOutput();
    }
  } catch (error) {
    if (session === current && !busy) {
      outputProblem = error.message;
      forgetSession();
      renderDmx();
      status(error.message,"error");
    }
  } finally {
    current.sending = false;
  }
}
async function stopDmx() {
  if (!session || busy) return;
  if (incidentMode==="incident") return;
  if (incidentMode==="show" && incidentFrames && !window.confirm("DMX beenden und das gehaltene Signal durch die Abschaltwerte der Showbeleuchtung ersetzen?")) return;
  busy = true;
  outputProblem = "";
  renderDmx();
  try {
    await request("/outputs/stop", {id: session.id, safeFrames: outputUniverseLevels({...state, blackout: true})});
    status("DMX-Ausgabe aus");
  } catch (error) {
    outputProblem = error.message;
    status(error.message,"error");
  } finally {
    forgetSession();
    busy = false;
    renderDmx();
  }
}
function clearIncident() {
  incidentMode="show";
  incidentFrames = null;
  root.dataset.incident = "false";
}
async function refreshIncidentStatus() {
  try {
    const configuration=await request("/outputs/incident",{action:"status"});
    incidentPlanAvailable=configuration.available;
    field("incident-config").textContent=configuration.available
      ? "Lokale Notfallplandatei vorhanden. Die Freigabe und der aktive Patch werden vor der Ausgabe geprüft."
      : "Kein freigegebener zusätzlicher Notfallplan hinterlegt.";
    if (configuration.mode!=="show" && !session) {
      field("incident-config").textContent+=" Gespeicherter Wiederanlaufzustand: "+configuration.mode+".";
    }
  } catch(error) {
    incidentPlanAvailable=false;
    field("incident-config").textContent=error.message;
  }
  renderTransport();
}
function applyApprovedOutput(reply) {
  stopFade();
  finishTest();
  incidentMode=reply.mode;
  incidentFrames=reply.frames || null;
  root.dataset.incident=String(incidentMode!=="show");
  if (incidentFrames && session) session.lastFrames=incidentFrames;
  if (reply.mode==="show") {
    state.active=-1;
    state.lights=state.fixtures.map(()=>newLight());
    state.blackout=true;
    persist();
  }
}
async function changeApprovedOutput(action) {
  if (!session || busy) return;
  const token=inventory.getToken();
  if (!token) return;
  if (action==="release" && !window.confirm("Zusätzlichen Notfallmodus beenden und die geprüfte Übergangsszene ausgeben?")) return;
  if (action==="resume" && !window.confirm("Übergangsszene beenden und die Showbedienung im Blackout freigeben?")) return;
  const active=session;
  busy=true;
  renderDmx();
  try {
    const result=await request("/outputs/incident",{action,id:active.id,token});
    if (session!==active) return;
    applyApprovedOutput(result);
    status(result.warning || (result.mode==="incident" ? "Zusätzlicher Notfallmodus aktiv" :
      result.mode==="neutral" ? "Geprüfte Übergangsszene aktiv" : "Showbedienung im Blackout freigegeben"),result.warning?"error":"warning");
  } catch(error) {
    status(error.message,"error");
  } finally {
    busy=false;
    renderDmx();
  }
}
field("additional-incident").addEventListener("click",()=>changeApprovedOutput(incidentMode==="incident"?"release":"activate"));
field("resume-show").addEventListener("click",()=>changeApprovedOutput("resume"));
field("incident-toggle").addEventListener("click",()=>{
  if (!session || busy) return;
  if (incidentFrames) {
    if (!window.confirm("Notfallmodus beenden und die Bedienung der Showbeleuchtung wieder freigeben?")) return;
    clearIncident();
    status("Live-Bedienung wieder freigegeben");
  } else {
    if (tester) {
      status("Beende zuerst den Gerätetest und prüfe die laufende Showausgabe.","warning");
      field("incident-state").textContent = "Beende zuerst den Gerätetest.";
      return;
    }
    if (!window.confirm("Das zuletzt bestätigte DMX-Signal halten und Live-Befehle sperren?")) return;
    stopFade();
    incidentFrames = structuredClone(session.lastFrames);
    root.dataset.incident = "true";
    status("DMX-Signal manuell gehalten","warning");
  }
  render();
});
field("dmx-addresses").addEventListener("change", event => {
  if (!Object.hasOwn(event.target.dataset, "dmxChannel")) return;
  const index = Number(event.target.dataset.dmxChannel);
  const channels = readPatch()[index];
  try {
    const fixture = {...state.fixtures[index], channels};
    validateRig(state.fixtures.map((candidate, slot) => slot === index ? fixture : candidate), state.universes);
    rememberPatch();
    state.fixtures[index].channels = channels;
    persist();
    renderPatch();
  } catch (error) {
    renderPatchRows();
    field("patch-status").textContent = error.message;
  }
});
addDevice.addEventListener("submit", event => { event.preventDefault(); addFixture(); });
addDevice.elements.fixtureProfile.addEventListener("change", renderAddAddress);
range.addEventListener("change", renderMonitor);
monitorUniverse.addEventListener("change", renderMonitor);
window.addEventListener("focus", () => {
  if (view === "outputs" && !session && !busy) void refreshInterfaces();
});
field("dmx-universe-target").addEventListener("change", () => {
  field("dmx-assignment-test").textContent = "";
  renderOutputSettings();
});
field("dmx-configure").addEventListener("click", () => {
  const universe = targetUniverse();
  if (universe && !session && !busy) configureUniverse(universe, false, selectedOutputMethod);
});
field("dmx-assignment-probe").addEventListener("click", async () => {
  const universe = targetUniverse();
  if (universe?.kind !== "usb" || session || busy) return;
  const result = field("dmx-assignment-test");
  result.textContent = `${universe.name} · Interface wird geprüft …`;
  result.textContent = `${universe.name} · ${await probeInterface(universe)}`;
});
field("dmx-refresh").addEventListener("click", refreshInterfaces);
field("dmx-toggle").addEventListener("click", () => session ? stopDmx() : startDmx());
let preferredUniverse = 1;
const library = mountFixtureLibrary(field("fixture-library"), {
  onPatch: addProfileDevices, request,
  async getKnowledgeReviewer() {
    const token=inventory.getToken();
    if (!token) return null;
    const access=await request("/inventory",{action:"auth-status",token});
    return access.account && ["admin","editor"].includes(access.role) ? {...access.account,token} : null;
  },
  openPrint: options => printCenter.open(options),
  getUniverses: () => [...state.universes].sort((a, b) => Number(b.id === preferredUniverse) - Number(a.id === preferredUniverse)),
  openExternal: window.lichtregie?.openSource
});
const patchGrid = mountPatchGrid(field("patch-grid"), {
  onMove: moveDevices, onEdit: editDevices, onDuplicate: duplicateDevices, onDelete: deleteDevices,
  openPrint: options => printCenter.open(options),
  onAdd: universe => { preferredUniverse = universe; library.open({page: "add"}); },
  onUniverse: configureUniverse,
  onUndo: () => stepPatch(undoPatch, redoPatch), onRedo: () => stepPatch(redoPatch, undoPatch)
});
const profileControls = mountProfileControls(field("profile-controls"), {
  onChange: applyPhysicalControls, onPixelEffect: applyPixelEffect,
  onDangerous: () => {
    window.alert("Verwende „Gerät testen“ und sende den dokumentierten Wert dort gezielt.");
    return false;
  }
});
const inventory = mountInventory(field("inventory"), {
  request,
  onContext: context=>{
    setInventoryContext(context.snapshot,context.installation);
    workspace?.setAccount(context.access?.account?.id);
  },
  onPrint: options=>printCenter.open(options),
  openLabelEditor: assetId=>printCenter.open({report:"labels",assetId}),
  getFixtures: () => state.fixtures.map(fixture => {
    const ref = fixture.profileRef;
    const address = occupied(fixture)[0];
    return {id: fixture.id, name: fixture.name, profile: ref ? profileKey(ref.id, ref.revision) : "",
      mode: ref?.modeId || "", address: address ? "U" + String(fixture.universe).padStart(2, "0") + ":" + String(address).padStart(3, "0") : "Ungepatcht"};
  })
});
const assistant = mountLocalAssistant(field("assistant-content"),{apiKey:dmxKey});
const printCenter = mountPrintCenter(field("print-center"), {
  getData: ()=>({state,selection:[...selected].map(index=>state.fixtures[index]?.id).filter(Boolean),
    project:projectTitle(),profiles:library.getProfiles(),installation:currentInstallation,installationTitle:installationTitle()}),
  getInventory: ()=>inventory.getSnapshot().catch(error=>{
    if (error.message.includes("Inventarzugriff")) return null;
    throw error;
  }),
  loadQr: id=>inventory.getLabel(id),
  getLogo: ()=>"/gemeinde.png",
  print: window.lichtregie?.printDocument,
  savePdf: window.lichtregie?.saveDocumentPdf
});
const eventWorkspace = mountEvents(field("events-content"),{
  data:()=>state.eventLog,change:log=>{state.eventLog=normalizeEventLog(log);persist();},
  form:showForm,openPrint:options=>printCenter.open(options)
});
mountFirebaseWorkspace(field("cloud-content"),{
  request,
  getProject:()=>({
    version:2,projectName:state.projectName, fixtures:state.fixtures,cues:state.cues,presets:state.presets,
    overlays:state.overlays,catalogue:state.catalogue,master:100,blackout:true,active:-1,lights:state.fixtures.map(()=>newLight()),
    universes:state.universes.map(({id,name})=>({id,name,kind:"virtual"}))
  }),
  acceptProject:project=>{
    editingPatch();
    const restored=restoreProject(project);
    if (!restored) throw Error("Der Cloud-Entwurf enthält kein gültiges Lichtprojekt.");
    const localRoutes=new Map(state.universes.map(item=>[item.id,item]));
    const fingerprint=(fixtures,universe)=>JSON.stringify(fixtures.filter(device=>device.universe===universe).map(device=>
      [device.id,device.profile,device.profileRef,device.definition,device.channels,device.start,device.shared]).sort((a,b)=>a[0].localeCompare(b[0])));
    restored.universes=restored.universes.map(({id,name})=>{
      const local=localRoutes.get(id);
      if (local && fingerprint(restored.fixtures,id)===fingerprint(state.fixtures,id)) return {...local,name};
      return {id,name,kind:"virtual"};
    });
    restored.active=-1;
    restored.blackout=true;
    restored.master=100;
    restored.lights=restored.fixtures.map(()=>newLight());
    restored.eventLog=state.eventLog;
    validateRig(restored.fixtures,restored.universes);
    if (!window.confirm("Diese validierte Cloud-Fassung lokal übernehmen? Aktuelle Daten werden als Projektsicherung abgelegt.")) return false;
    localStorage.setItem(backupKey,JSON.stringify(state));
    backupAt=Date.now();
    invalidatePatchHistory();
    reloadProject(restored);
    return true;
  }
});

function projectTitle() { return state.projectName || "Unbenanntes Projekt"; }
function installationTitle() {
  return inventorySnapshot?.installations?.find(item=>item.key===currentInstallation)?.title || "Aktive Installation";
}
function setInventoryContext(snapshot,installation = currentInstallation) {
  inventorySnapshot = snapshot;
  currentInstallation = installation;
  workspace?.updateInspector();
  if (view === "overview") workspace?.updateOverview();
  updateWorkspaceStatus();
}
async function refreshInventory() {
  const snapshot = await inventory.getSnapshot().catch(()=>undefined);
  setInventoryContext(snapshot);
  return snapshot;
}
function updateWorkspaceStatus() {
  field("project-title").textContent = projectTitle();
  field("installation-title").textContent = installationTitle();
  field("status-config").textContent = `${state.universes.length} konfiguriert · ${session?.destinations.length || 0} aktiv`;
  field("status-operations").textContent = incidentMode==="incident" ? "Zusätzlicher Notfallmodus aktiv" : incidentMode==="neutral" ?
    "Übergangsszene aktiv" : incidentFrames ? "DMX-Signal manuell gehalten" :
    state.blackout && session ? "Blackout" : draftDirty ? "Entwurf in Bearbeitung" : view === "live" ? "Live-Steuerung" : "Bearbeitung";
  const title = projectTitle() + " · PGB Light";
  if (document.title !== title) document.title = title;
  workspaceMonitor?.postMessage({kind:"snapshot",project:projectTitle(),installation:installationTitle(),
    status:field("dmx-status").textContent,mode:field("status-operations").textContent,active:Boolean(session),
    universes:state.universes.map(item=>({name:item.name,id:item.id,kind:item.kind,active:session?.destinations.some(output=>output.universe===item.id) || false})),
    cues:state.cues.map((cue,index)=>({name:cue.name,active:Boolean(session) && state.active===index})),
    frames:session?.lastFrames ?? {}});
}
workspaceMonitor?.addEventListener("message",event=>{if (event.data?.kind === "request") updateWorkspaceStatus();});
function renderNotices() {
  const host = field("notices-list");
  host.replaceChildren(button("DMX-Interfaces öffnen",()=>field("hardware-usb").click()),
    ...(window.lichtregie?.openMonitor?[button("Ausgabemonitor öffnen",()=>window.lichtregie.openMonitor())]:[]));
  if (!notices.length) {
    const message = document.createElement("p");
    message.textContent = "Seit dem Start sind keine Meldungen eingegangen.";
    host.append(message);
  }
  for (const item of notices) {
    const row = document.createElement("p");
    row.className = "pgb-notice";
    row.dataset.level = item.level;
    const time = document.createElement("time");
    time.dateTime = new Date(item.time).toISOString();
    time.textContent = new Intl.DateTimeFormat("de-DE",{timeStyle:"medium"}).format(item.time);
    row.append(time,`${{info:"Information",warning:"Warnung",error:"Fehler"}[item.level]} · ${item.message}`);
    host.append(row);
  }
}
function openWorkspacePrint() {
  if (view === "patch") return printCenter.open({report:"patch"});
  if (view === "setup") return printCenter.open({report:"stage"});
  return printCenter.open();
}
function jump(next,target,openDetails = false) {
  showView(next);
  const node = field(target);
  if (openDetails) node.querySelector("details").open = true;
  node.scrollIntoView({block:"start"});
  (node.matches("button,select,input") ? node : node.querySelector("button,select,input"))?.focus({preventScroll:true});
}
const goToInv = (page,view)=>()=>inventory.open({page,view});
const item = (id,label,icon,open,options = {})=>({id,label,icon,open,...options});
const mainItem = (id,label,icon,tab=id)=>item(id,label,icon,()=>showView(id),{view:id,field:tab+"-tab",control:"lp-"+id});
const subItem = (id,label,icon,page,target,details)=>item(id,label,icon,()=>jump(page,target,details),{view:page});
const modal = (id,label,icon,open,field)=>item(id,label,icon,open,{modal:true,field});
const nav = [
  ["Lichtsteuerung",[
    item("overview","Übersicht","patch",()=>showView("overview")),
    mainItem("live","Live","play"),
    subItem("stage","Bühnenansicht","map","setup","stage-hits"),
    mainItem("setup","Programmer","faders"),
    subItem("cues","Szenen und Cue-Liste","play","setup","cues"),
    subItem("presets","Presets","faders","setup","preset-add"),
    subItem("effects","Effekte","effect","setup","effects")
  ]],
  ["Geräte und DMX",[
    mainItem("patch","Patch","patch"),
    modal("library","Gerätebibliothek","library",()=>library.open(),"library-open"),
    modal("add-fixture","Gerät hinzufügen","plus",()=>library.open({page:"add"})),
    modal("manufacturers","Hersteller","library",()=>library.open({page:"manufacturers"})),
    item("interfaces", "DMX-Ausgabe", "plug", () => showView("outputs"), {view:"outputs"}),
    subItem("dmx-monitor","DMX-Monitor","monitor","patch","monitor-universe")
  ]],
  ["Infrastruktur",[
    modal("cables","Verkabelung","cable",goToInv("cables")),
    modal("planning","Anlagenplan","map",goToInv("planning","map")),
    modal("power","Stromversorgung","power",goToInv("planning","power")),
    modal("network","Lichttechnik-Netzwerk","node",goToInv("planning","network"))
  ]],
  ["Inventar und Betrieb",[
    modal("inventory","Inventar","box",goToInv("assets"),"inventory-open"),
    modal("maintenance","Wartung und Prüfungen","wrench",goToInv("operations","maintenance")),
    modal("loan","Ausleihe","loan",goToInv("operations","loan")),
    modal("purchases","Beschaffung","purchase",goToInv("operations","procurement")),
    item("events","Veranstaltungen","history",()=>{showView("events");eventWorkspace.render("");},{view:"events"}),
    item("checks","Lichttechnik-Check","check",()=>{showView("events");eventWorkspace.render("check");},{view:"events"}),
    item("handover","Dienstübergabe","loan",()=>{showView("events");eventWorkspace.render("handover");},{view:"events"}),
    item("fault","Störungen","alert",()=>{showView("events");eventWorkspace.render("fault");},{view:"events"}),
    item("diagnostics","Meldungen und Diagnose","bug",()=>showView("notices"))
  ]],
  ["Sicherheit",[
    item("incident","Notfallmodus","alert",()=>showView("incident")),
    modal("safety","Sicherheitsbeleuchtung","emergencyLamp",goToInv("safety"))
  ]],
  ["Werkzeuge",[
    item("assistant","KI-Assistent","spark",()=>showView("assistant")),
    modal("labels","Etiketteneditor","qr",()=>printCenter.open({report:"labels"})),
    modal("print","Druckzentrum","print",()=>printCenter.open()),
    ...(window.lichtregie?.openMonitor?[item("secondary","Ausgabemonitor öffnen","monitor",()=>window.lichtregie.openMonitor())]:[])
  ]],
  ["Verwaltung",[
    item("cloud","Firebase-Projektentwürfe","node",()=>showView("cloud")),
    modal("accounts","Benutzer und Rechte","team",goToInv("accounts")),
    modal("history","Änderungshistorie","history",goToInv("audit")),
    mainItem("settings","Einstellungen","settings")
  ]]
];
workspace = mountWorkspace(root,{navigation:nav,
  actions:{
    undo:()=>{if (!session && !busy && (view==="patch" || view==="setup")) stepPatch(undoPatch,redoPatch);},
    redo:()=>{if (!session && !busy && (view==="patch" || view==="setup")) stepPatch(redoPatch,undoPatch);},
    duplicate:()=>{if (view==="setup" && selected.size && !session && !busy) duplicateDevices([...selected].map(index=>state.fixtures[index].id));},
    selectAll:()=>{if (view==="setup") { finishTest(); selected=new Set(state.fixtures.map((_,index)=>index)); renderSelection(); }},
    print:openWorkspacePrint,save:persist,
    fullscreen:()=>{if (document.fullscreenElement) document.exitFullscreen().catch(()=>{}); else root.requestFullscreen().catch(()=>{});},
    rename:()=>showForm("Projekt benennen",[["name","Projektname",state.projectName || "",{maxLength:80}]],({name})=>{
      state.projectName = cleanText(name,80);
      persist();
    })
  },
  inspect:()=>inspectedDevices([...selected].map(index=>state.fixtures[index]).filter(Boolean),inventorySnapshot,currentInstallation,
    selected.size && !session && !busy ? ()=>editDevices([...selected].map(index=>state.fixtures[index].id)) : null),
  overview:()=>({
    metrics:workspaceCounts(state,inventorySnapshot,library.getProfiles(),session?.destinations || [],notices),
    lists:[
      ["Aktiver Zustand",[{label:field("dmx-status").textContent},
        ...(state.eventLog?.active?[{label:"Veranstaltung · "+state.eventLog.events.find(item=>item.id===state.eventLog.active)?.title}]:[]),
        ...(state.cues[state.active] && session?[{label:"Aktive Szene · "+state.cues[state.active].name}]:[])]],
      ["Letzte Meldungen",notices.slice(0,5).map(entry=>({label:entry.message}))]
    ]
  }),
  find:async ()=>workspaceSearch(state,await inventory.getSnapshot().catch(()=>null),library.getProfiles(),{
    fixture:index=>{showView("setup"); select(index,{}); field("stage-hits").scrollIntoView();},
    cue:index=>{showView("setup"); editCue(state.cues[index]);},
    preset:()=>jump("setup","preset-add"),
    universe:id=>{showView("patch"); patchGrid.selectUniverse?.(id); field("monitor-universe").value = id; renderMonitor();},
    profile: profile=>library.open({profileId:profile.id,revision:profile.revision}),
    asset: assetId=>inventory.open({page:"assets",assetId}),
    maintenance: goToInv("operations","maintenance")
  })
});
const accent = field("accent");
window.lichtregie?.onPrintPreview?.(openWorkspacePrint);
try {
  const stored = localStorage.getItem("pgb-light-accent");
  if ([...accent.options].some(option=>option.value===stored)) accent.value = stored;
} catch { /* Default accent remains available. */ }
document.documentElement.dataset.accent = accent.value;
accent.addEventListener("change",()=>{
  document.documentElement.dataset.accent = accent.value;
  try { localStorage.setItem("pgb-light-accent",accent.value); } catch { /* Keep current accent. */ }
});
field("project-save-state").textContent = restoredState ? "Lokal gespeichert" : "Neues Projekt";
for (const [control, icon] of Object.entries({
  "live-tab":"play", "setup-tab":"faders", "patch-tab":"patch", "library-open":"library",
  "inventory-open":"box", "settings-tab":"settings", go:"play", back:"arrowLeft", "new-cue":"plus",
  "stage-layout":"map", "dmx-refresh":"refresh", "dmx-configure":"settings", "dmx-assignment-probe":"check", update:"refresh",
  "project-export":"download", "project-import":"upload", "project-restore":"history",
  "hardware-usb":"plug", "hardware-print":"print", "stop-fade":"stop"
})) attachIcon(field(control), icon);
field("hardware-usb").addEventListener("click", () => showView("outputs"));
field("hardware-print").addEventListener("click", () => printCenter.open({report:"calibration"}));
field("stage-edit").addEventListener("click", editStageObjects);
field("test-device").addEventListener("click", toggleTest);
field("test-apply").addEventListener("click", setRawTestValue);
field("test-reset").addEventListener("click", () => {
  if (!tester || !window.confirm("Die dokumentierten Standardwerte können Position und Lichtfarbe ändern. Werte senden?")) return;
  clearTimeout(tester.commandTimer);
  tester.allowed.clear();
  tester.raw = {};
  tester.light = newLight();
  renderLevels();
});
field("test-channel").addEventListener("change", renderStageOutput);
field("preset-add").addEventListener("click", () => showForm("Preset speichern", [
  ["name", "Presetname", "", {required: true, maxLength: 40}],
  ["kind", "Speichern", "all", [["all", "Alle Gerätewerte"], ["level", "Helligkeit"], ["color", "Farbe"], ["position", "Position"]]]
], ({name, kind}) => {
  const clean = cleanText(name, 40);
  if (!clean) throw Error("Gib einen Namen für das Preset ein.");
  invalidatePatchHistory();
  const lights = Object.fromEntries([...selected].map(index => [state.fixtures[index].id, cloneLight(draftLights[index])]));
  state.presets.push({name: clean, kind, lights});
  persist();
  renderPresets();
}));
field("project-export").addEventListener("click", exportProject);
field("project-import").addEventListener("click", () => field("project-file").click());
field("project-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try { restoreBackup(await file.text()); } catch (error) { field("project-status").textContent = error.message; }
  finally { event.target.value = ""; }
});
field("project-restore").addEventListener("click", () => {
  try {
    const saved = window.localStorage.getItem(backupKey);
    if (!saved) throw Error("Es liegt noch keine automatische Projektsicherung vor.");
    restoreBackup(saved);
  } catch (error) {
    field("project-status").textContent = error.message;
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && tester) {
    finishTest();
    render();
  }
  if (view!=="live" || arrangingCues || !session || busy || incidentFrames || event.repeat || !event.altKey || !event.shiftKey ||
      event.metaKey || event.ctrlKey || !/^Digit[1-9]$/.test(event.code) || event.target.closest?.("input,textarea,select,[contenteditable=true]") ||
      root.querySelector("dialog[open]")) return;
  const index = state.cues.findIndex(cue=>cue.tile?.shortcut===event.code.at(-1));
  if (index!==-1) {
    event.preventDefault();
    playCue(index);
  }
});
renderRig();
renderAddAddress();
renderCues();
renderDmx();
refreshInventory();

})();
