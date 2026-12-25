import {ask, tell} from "./ask-dialog.mjs";
import {
  changeLight, channelNames, cueLimit, deviceProfiles, effectProperties, effects, emptyChannels, fixtureLimit,
  interpolateLights, legacyFixtures, macroCommands, moveCue, newLight, normalizeCues, normalizeFixture,
  profileChannels, restoreProject, supports, validNumber, validatePatch
} from "./show-model.mjs";
import {assignedUsbPort, resolveUsbRoutes, bindDefinition, cleanText, defaultUniverses, migrateLook, moveFixture, nextAddress, normalizeMovementLimits, normalizeUniverse,
  occupied, profileKey, profileMode, validateRig} from "./patch-model.mjs";
import {normalizeProfile} from "./profile-model.mjs";
import {assertSafeProfiles, identifyDimmer, incidentFixturePatch,outputUniverseLevels,previewUniverseLevels} from "./universe-output.mjs";
import {normalizeRoomLight, roomLightModes} from "./room-light.mjs";
import {mountFixtureLibrary} from "./fixture-library.mjs";
import {attachPhonePhoto,configurePhonePhoto} from "./phone-photo.mjs";
import {createAiDialogs} from "./ai-tools.mjs";
import {checkProject} from "./project-check.mjs";
import {createPlanBrowser} from "./plan-browser.mjs";
import {headCheckProblem} from "./head-check.mjs";
import {openHeadCheck} from "./head-check-dialog.mjs";
import {mountInventory} from "./inventory.mjs";
import {attachActionIcon, attachFixtureIcon, attachIcon} from "./icons.mjs";
import {installEyedroppers} from "./eyedropper.mjs";
import {createAmbient} from "./ambient.mjs";
import {mountTouchPanel} from "./touch-panel.mjs";
import {mountHistory,recordHistory,historyEntries,formatHistoryTime,historyLevelName} from "./history.mjs";
import {setUserName,userName} from "./print-stand.mjs";
import {mountUpdateSettings} from "./update-settings.mjs";
import {mountPatchGrid} from "./patch-grid.mjs";
import {mountProfileControls, profileChannelHazard} from "./profile-controls.mjs";
import {mountWorkspace} from "./workspace.mjs";
import {deviceAddress, inspectedDevices, workspaceCounts, workspaceSearch} from "./workspace-data.mjs";
import {mountPrintCenter} from "./print-center.mjs";
import {mountLocalAssistant} from "./local-assistant.mjs";
import {mountBuiltinAi} from "./builtin-ai.mjs";
import {mountGroupMixer} from "./live-groups.mjs";
import {mountStageTools} from "./stage-tools.mjs";
import {mountEvents,normalizeEventLog} from "./event-log.mjs";
import {mountFirebaseWorkspace} from "./firebase-workspace.mjs";
import {commandDefinitions,createCommands,keyboardShortcut,musicCommands,shortcutLabel} from "./commands.mjs";
import {mountKeyboardSettings} from "./keyboard-settings.mjs";
import {parseProgrammerCommand,programmerExamples,resolveProgrammerSelection} from "./programmer-command.mjs";
import {applyShowProgramming,compareInstallation,ensureShowIds,offlineShow} from "./show-project.mjs";
import {mountRemoteWorkspace} from "./remote-workspace.mjs";
import {mountMusicWorkspace} from "./music-workspace.mjs";
import {mountLightkeyWorkspace} from "./lightkey-workspace.mjs";
import {localize,saveLanguage,startLocalization,uiLanguage,uiLocale} from "./i18n.mjs";
import {deviceSafetyTopicIds,mountSafetyGuide} from "./safety-guide.mjs";
import {mountProtocols} from "./protocol-workspace.mjs";
import {mountStreamDeck} from "./streamdeck.mjs";
import {mountHelp} from "./help.mjs";
import {mountAppLock,liveViews,liveRoutes} from "./app-lock.mjs";
import {mountProjectLibrary} from "./project-library.mjs";
import {demoProject} from "./demo-project.mjs";
import {beamAngles,createStageView,fixtureHeight} from "./stage-view.mjs";
import {alignItems,alignModes,clampMove,distributeItems,gridSteps,layerOf,normalizePlanView,planLayers} from "./room-layout.mjs";
import {isMovingHead,normalizeMount,targetLimit} from "./moving-head-geometry.mjs";
import {aimFixture,headReading,movementAxes,savePositionPreset} from "./moving-head-aim.mjs";
import {groupAimSection,mountField,movingHeadSection,opticsFields,targetSection} from "./moving-head-panel.mjs";
import {groupPoints,lightkeyPosition} from "./group-aim.mjs";
import {fixtureOptics,frameDetails} from "./fixture-optics.mjs";
import {objectKinds,objectKindIds,objectGroups,objectMeters,objectFromMeters,createObject,interfaceRouteObjects,normalizeObject,normalizeRoom,resizeRoom,roomTemplates,buildRoomTemplate,searchRoomObjects} from "./room-model.mjs";
import {stageShareUrl} from "./stage-share.mjs";
import {dailyTestDuration,dailyTestFrames,dailyTestPhase,dailyTestPlan} from "./daily-light-test.mjs";
import {collectTestFrame,dailyPhaseLabels,makeTestReport,testReportTitle} from "./daily-test-report.mjs";
import {scheduleLoginTest} from "./login-light-test.mjs";
import {mountDailyTestHistory} from "./daily-test-history.mjs";

let updateSettings;

(() => {

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const cloneLight = light => ({...light, values: {...light.values}, effect: light.effect && {...light.effect},
  pixelEffect: light.pixelEffect && {...light.pixelEffect, steps: light.pixelEffect.steps.map(step => [...step])}});
const cloneLook = lights => lights.map(cloneLight);
function defaults() {
  return {version: 2, master: 100, blackout: false, active: -1, fixtures: [], lights: [], cues: [],
    universes: defaultUniverses(), catalogue: {}, presets: [], overlays: []};
}
const allCues=project=>[...project.cues,...(project.cueLists || []).flatMap(list=>list.cues)];
function removeCue(state, index) {
  state.cueListRevision++;
  state.cues.splice(index, 1);
  if (state.active > index) state.active -= 1;
  else if (state.active === index) state.active = -1;
}
const root = document.getElementById("lps");
startLocalization(document);
window.lichtregie?.setLanguage?.(uiLanguage);
if (window.lichtregie?.platform) root.dataset.desktop = window.lichtregie.platform;
const isMac = window.lichtregie?.platform === "darwin" || (!window.lichtregie && /Mac/.test(navigator.platform));
const field = name => root.querySelector("[data-" + name + "]");
const liveStage = field("live-stage");
let liveStageMarkers = [];
let liveStagePaintedAt = 0;
const form = root.querySelector(".lp-form");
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
let loginEnabled=false;
const swatches = [
  ["Warmweiß", "#fff1c8"], ["Amber", "#ff914c"], ["Koralle", "#ff6d74"],
  ["Pink", "#e464b9"], ["Violett", "#704fff"], ["Eisblau", "#59e5ff"]
];
const fadeFormat = new Intl.NumberFormat(uiLocale, {maximumFractionDigits: 1});
const restoredState = readLocal();
let state = ensureShowIds(restoredState || defaults());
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
let projectLibrary;
let librarySyncTimer;
let onlineRevision = null;
let session = null;
let transmission = null;
let busy = false;
let tester = null;
let fixtureIdentification = null;
let dailyTestRun = null;
let dailyTestTimer = null;
let backupAt = 0;
let workspace;
let remoteWorkspace;
let musicWorkspace;
let lightkeyWorkspace;
let ambient;
let safetyWorkspace;
let streamDeck;
let help;
let appLock;
let streamDeckPersist=0;
let cloudSignedIn=false;
let workstation;
let previewTimer;
let previewFrames;
let previewSkipped=new Map();
let simulateDraft=false;
let keyboard;
let liveKeyboardArmed = false;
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
  refreshStagePlanLink();
  scheduleStageView();
  ensureShowIds(state);
  if (workstation?.mode==="remote") {
    remoteWorkspace?.schedule();
    return;
  }
  const snapshot = {...state, lights: destination || state.lights};
  try {
    const serialized = JSON.stringify(snapshot);
    const previous = window.localStorage.getItem(storageKey);
    window.localStorage.setItem(storageKey, serialized);
    field("project-save-state").textContent = state.locked ? "Schreibgeschützt" : "Lokal gespeichert";
    field("project-save-state").dataset.error = "false";
    clearTimeout(librarySyncTimer);
    librarySyncTimer = setTimeout(() => projectLibrary?.sync(), 4000);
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
const lockedProjectViews=new Set([...liveViews,"start","settings","outputs","notices","ambient"]);
function showView(next,{route,tab} = {}) {
  // Locked to live operation: only live views stay open.
  if (appLock?.mode==="live" && !liveViews.has(next)) { next="live"; route=undefined; }
  // Write-protected project (e.g. Gottesdienst from Lightkey): play only, no editing views.
  if (state?.locked && !lockedProjectViews.has(next)) { next="live"; route=undefined; }
  if (next !== "setup") finishTest();
  if (view !== next) root.querySelector("main").scrollTop = 0;
  view = next;
  root.dataset.page = next;
  if (next !== "setup") setLayoutMode(false);
  for (const page of ["start", "live", "setup", "patch", "outputs", "settings", "overview", "assistant", "notices", "incident", "events","cloud","projects","music","safety-guide","protocols","lightkey","streamdeck","help","ambient-page"]) {
    field(page).hidden = page !== (next==="ambient" ? "ambient-page" : next);
  }
  workspace?.selectPage(next,route);
  field("live-inspector").hidden = next !== "live";
  field("inspector-content").hidden = next === "live";
  field("inspector-heading").textContent = next === "live" ? "Ablauf" : "Eigenschaften";
  if (next === "setup" && !editingCue && !draftDirty) draftLights = cloneLook(state.lights);
  render();
  if (next === "patch") renderPatch();
  if (next === "outputs") {
    renderOutputSettings();
    if (!session && !busy) void refreshInterfaces();
  }
  if (next === "projects") void remoteWorkspace?.refresh();
  if (next === "music") {musicWorkspace?.refresh();void refreshInventory();}
  if (next === "lightkey") {
    if (tab) lightkeyWorkspace?.showTab(tab);
    else lightkeyWorkspace?.refresh();
    void refreshInventory();
  }
  if (next === "ambient") ambient?.render();
  if (next === "overview") refreshInventory();
  if (next === "assistant") assistant.refresh();
  if (next === "notices") renderNotices();
  if (next === "incident") refreshIncidentStatus();
  if (next === "settings") { void refreshDesktopSettings(); void updateSettings?.refresh(); void loadWindowLayoutSettings(); }
  updateLiveStage();
}
function openSafety(topics=[]) {
  showView("safety-guide");
  safetyWorkspace?.showTopics(topics);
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
const sitePlanUrl="https://cmoere.github.io/lichtregie/szenenplan/";
field("open-licenses")?.addEventListener("click",()=>{
  const url="https://cmoere.github.io/lichtregie/lizenzen/";
  if (window.lichtregie?.openSource) window.lichtregie.openSource(url); else window.open(url,"_blank","noopener");
});
field("open-eula")?.addEventListener("click",()=>{
  const url="https://cmoere.github.io/lichtregie/lizenz/";
  if (window.lichtregie?.openSource) window.lichtregie.openSource(url); else window.open(url,"_blank","noopener");
});
async function openOnline() {
  let organization="";
  try { organization=(await request("/firebase/plan",{action:"status"})).organization ?? ""; } catch {}
  const url=sitePlanUrl+(organization ? "#org="+encodeURIComponent(organization) : "");
  if (window.lichtregie?.openSource) window.lichtregie.openSource(url); else window.open(url,"_blank","noopener");
}
const readOnlinePlan=()=>request("/firebase/plan",{action:"read"});
const saveOnlinePlan=plan=>request("/firebase/plan",{action:"save",plan});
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
  // Fixtures already in the project are used as they are; unknown ones must be valid on their own.
  const candidates = Array.isArray(plan.fixtures)
    ? plan.fixtures.map(fixture => state.fixtures.find(local => local.id === fixture?.id) ?? normalizeFixture({...fixture, channels: []})) : legacyFixtures();
  const keep = candidates.map((fixture, index) => fixture ? index : -1).filter(index => index >= 0);
  const fixtures = keep.map(index => candidates[index]);
  if (fixtures.length > fixtureLimit || new Set(fixtures.map(fixture => fixture.id)).size !== fixtures.length) return null;
  const scenes = Array.isArray(plan.scenes) ? plan.scenes.map(scene => ({...scene, lights: keep.map(index => scene?.lights?.[index] ?? newLight())})) : null;
  const cues = normalizeCues(scenes, fixtures.length);
  return cues && {fixtures, cues};
}
async function importOnline() {
  showOnlineResult("Online-Plan wird geladen …", true);
  try {
    const plan = await readOnlinePlan();
    const approved = readSharedPlan(plan);
    if (!approved) throw Error("Der Online-Plan ist ungültig.");
    const added = approved.fixtures.filter(fixture => !state.fixtures.some(local => local.id === fixture.id));
    if (state.fixtures.length + added.length > fixtureLimit) throw Error("Der Online-Plan enthält zu viele zusätzliche Geräte.");
    if (!await ask(`${approved.cues.length} Online-Szenen übernehmen? Das ersetzt die lokale Szenenliste.`)) {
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
  if (workstation?.mode==="remote") {showOnlineResult("Synchronisiere Remote-Entwürfe im Firebase-Bereich.");return;}
  showOnlineResult("Online-Plan wird geprüft …", true);
  try {
    const current = await readOnlinePlan();
    if (current.revision !== 0 && current.revision !== onlineRevision) {
      throw Error("Übernimm zuerst den aktuellen Online-Plan, bevor du Änderungen online speicherst.");
    }
    if (!await ask("Die lokale Szenenliste als gemeinsamen Online-Plan speichern?")) {
      showOnlineResult("Speichern abgebrochen.");
      return;
    }
    const fixtures = state.fixtures.map(({id, name, profile, profileRef, x, y}, index) => ({
      id, name, profile, ...(profileRef ? {profileRef} : {}), x, y,
      capabilities: ["level", "color", "pan", "tilt", "zoom", "gobo", "shutter"].filter(property => supports(state.fixtures[index], property))
    }));
    const saved = await saveOnlinePlan({revision: current.revision, fixtures, scenes: state.cues});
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
function stageObjects() {
  return state.overlays.map(overlay=>{
    const item = document.createElement("span");
    item.className = "lp-stage-object";
    item.dataset.kind = overlay.kind;
    item.style.left = overlay.x + "%";
    item.style.top = overlay.y + "%";
    item.style.width = overlay.width + "%";
    item.style.height = overlay.height + "%";
    item.textContent = overlay.name;
    return item;
  });
}
function renderRig() {
  field("stage-hits").replaceChildren(...stageObjects());
  field("fixtures").replaceChildren();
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
  liveStageMarkers = state.fixtures.map(fixture=>{
    const marker = document.createElement("span");
    marker.className = "pgb-live-fixture";
    const glyph = document.createElement("span");
    attachFixtureIcon(glyph,fixture.definition?.type || fixture.profile);
    const label = document.createElement("span");
    label.textContent = fixture.shortName || fixture.number || fixture.name;
    marker.title = fixture.name;
    marker.append(glyph,label);
    return marker;
  });
  field("live-stage-plan").replaceChildren(...stageObjects(),...liveStageMarkers);
  updateLiveStage();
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
  scheduleStageView();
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
  const label = !session ? "Ausgabe aus" : state.blackout ? "Blackout aktiv" : "DMX sendet";
  const ready = Boolean(session) && !busy && !incidentFrames;
  if (!ready || view !== "live" || arrangingCues || tester) liveKeyboardArmed = false;
  field("live-keyboard").disabled = !ready || !window.lichtregie?.platform || arrangingCues || Boolean(tester);
  field("live-keyboard").setAttribute("aria-pressed",String(liveKeyboardArmed));
  field("live-keyboard").textContent = liveKeyboardArmed ? "Live-Tasten freigegeben" : "Live-Tasten freigeben";
  field("state").textContent = editingCue ? `Entwurf · ${editingCue.name}` : "Neuer Entwurf";
  if (field("live-state").textContent !== localize(label)) field("live-state").textContent = localize(label);
  field("live-current").textContent = session ? active?.name || "Manuelle Einstellung" : "–";
  field("live-next").textContent = state.cues[state.active + 1]?.name || "–";
  field("master").value = String(state.master);
  if (document.activeElement!==field("master-number")) field("master-number").value = String(Math.round(state.master));
  field("master-label").textContent = state.master + " %";
  for (const control of root.querySelectorAll("[data-room-light-mode]")) {
    control.setAttribute("aria-pressed", String(control.dataset.roomLightMode === (state.roomLight?.active ?? "normal")));
    control.disabled = Boolean(incidentFrames || state.locked || !Object.keys(state.roomLight?.groups ?? {}).length);
  }
  field("room-light-settings").disabled = Boolean(incidentFrames || state.locked);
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
  if (view==="music") musicWorkspace?.updateStatus();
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
  renderDailyTest();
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
const discardQuestion = "Ungespeicherte Programmer-Änderungen verwerfen?";
async function editCue(cue) {
  if (editingCue === cue || (draftDirty && !await ask(discardQuestion)) || !state.cues.includes(cue)) return;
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
    const tile = button("", () => arrangingCues ? editTile(cue,index) : playCue(index));
    const name = document.createElement("span");
    name.className = "pgb-scene-name";
    name.textContent = cue.name;
    const timing = document.createElement("span");
    timing.className = "pgb-scene-time";
    timing.textContent = [cue.fade ? fadeFormat.format(cue.fade) + " s" : "Sofort", cue.startup ? "Start" : "", cue.shutdown ? "Ende" : ""].filter(Boolean).join(" · ");
    tile.append(name,timing);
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
    return tile;
  }));
  field("scene-count").textContent = `${state.cueListName} · ${state.cues.length===1?"1 Szene":state.cues.length+" Szenen"}`;
  renderCueLists();
  renderMacros();
  field("live-add-cue").hidden = !state.cues.length || state.locked === true;
  field("empty").hidden = state.cues.length > 0;
  const hasFixtures = state.fixtures.length > 0;
  field("empty-scene-note").textContent = hasFixtures ? "Geräte auswählen, Licht einstellen und als Szene speichern." :
    "Füge zuerst deine Scheinwerfer im Patch hinzu.";
  field("empty-setup").textContent = hasFixtures ? "Neue Szene" : "Patch öffnen";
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
    const remove = attachIcon(button("", async () => {
      if (!await ask(`Szene „${cue.name}“ löschen?`)) return;
      const index = state.cues.indexOf(cue);
      if (index < 0) return;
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
    }), "close");
    remove.setAttribute("aria-label", "Szene „" + cue.name + "“ löschen");
    row.append(edit, remove);
    return row;
  }));
}
function applyTileOrder(ordered) {
  ordered.forEach((cue,order)=>{
    if (cue.tile?.order!==order) {cue.tile={...cue.tile,order};cue.revision=(cue.revision || 0)+1;}
  });
  state.cueListRevision++;
  renderCues();
  persist();
}
function editTile(cue,index) {
  const slots = Array.from({length:9},(_,i)=>{
    const slot=String(i+1);
    const keys=keyboard?.active().bindings[`live.scene.${slot}`] || [];
    return [slot,`Szenentaste ${slot}${keys.length?` · ${keys.map(key=>shortcutLabel(key,isMac)).join(" / ")}`:""}`];
  });
  showForm("Szenentaste gestalten",[
    ["span","Breite (Spalten)",cue.tile?.span || 1,{type:"number",min:1,max:3,step:1,required:true}],
    ["height","Höhe (Pixel)",cue.tile?.height || 92,{type:"number",min:64,max:180,step:1,required:true}],
    ["color","Tastenfarbe",cue.tile?.color || "#88a6cc",{type:"color"}],
    ["position","Position im Raster",(cue.tile?.order ?? index)+1,{type:"number",min:1,max:state.cues.length,step:1,required:true}],
    ["shortcut","Zuweisung im Tastaturprofil",cue.tile?.shortcut || "",[["","Ohne Zuweisung"],...slots]],
    ["startup","Beim Start der DMX-Ausgabe aktivieren",cue.startup===true,{type:"checkbox"}],
    ["shutdown","Beim Beenden von PGB Light aktivieren",cue.shutdown===true,{type:"checkbox"}]
  ],values=>{
    if (values.shortcut && state.cues.some(other=>other!==cue && other.tile?.shortcut===values.shortcut)) {
      throw Error("Dieses Tastaturkürzel gehört bereits zu einer anderen Szene.");
    }
    const ordered = [...state.cues].sort((a,b)=>(a.tile?.order ?? state.cues.indexOf(a))-(b.tile?.order ?? state.cues.indexOf(b)));
    ordered.splice(ordered.indexOf(cue),1);
    ordered.splice(Number(values.position)-1,0,cue);
    cue.tile = {span:Number(values.span),height:Number(values.height),color:values.color,shortcut:values.shortcut};
    // Only one start scene and one end scene.
    for (const [key,on] of [["startup",values.startup],["shutdown",values.shutdown]]) {
      if (on) for (const other of state.cues) delete other[key];
      if (on) cue[key]=true; else delete cue[key];
    }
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
  musicWorkspace?.stop();lightkeyWorkspace?.stop();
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
    changeLight(draftLights[index], state.fixtures[index], patch);
  }
  draftDirty = true;
  if (workstation?.mode==="remote") remoteWorkspace?.schedule();
  render();
  if (simulateDraft) renderPreview(draftLights);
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
for (const control of root.querySelectorAll("[data-room-light-mode]")) {
  control.addEventListener("click", () => {
    if (control.disabled || state.locked || incidentFrames) return;
    state.roomLight = normalizeRoomLight({...state.roomLight, active:control.dataset.roomLightMode});
    renderTransport();
    persist();
  });
}
field("room-light-settings").addEventListener("click", () => {
  if (state.locked || incidentFrames) return;
  const groups = [...new Set(state.fixtures.flatMap(fixture=>fixture.groups))].sort((a,b)=>a.localeCompare(b,"de"));
  if (!groups.length) return status("Lege im Patch zuerst eine Gerätegruppe an, etwa Uplighting.","warning");
  const saved = normalizeRoomLight(state.roomLight);
  const fields = groups.flatMap((group,index) => {
    const defaults = /uplight|wandflut|ambiente/i.test(group) ? {bright:35,dark:65} : {bright:100,dark:100};
    const values = Object.hasOwn(saved.groups,group) ? saved.groups[group] : defaults;
    return Object.entries(values).map(([mode,value])=>[
      `${mode}-${index}`, `${group} · ${localize(roomLightModes[mode])} (%)`,value,
      {type:"number",min:0,max:100,step:1,required:true}
    ]);
  });
  showForm("Tageslicht einstellen",fields,values=>{
    if (state.locked || incidentFrames) return false;
    state.roomLight = normalizeRoomLight({active:saved.active, groups:Object.fromEntries(groups.map((group,index)=>[
      group,{bright:values["bright-"+index],dark:values["dark-"+index]}
    ]))});
    renderTransport();
    persist();
  });
});
field("stage-layout").addEventListener("click", () => setLayoutMode(!layoutMode));
field("appearance").addEventListener("change", event => setAppearance(event.target.value));
let desktopSettingsPending = false;
async function refreshDesktopSettings(change) {
  if (!window.lichtregie?.desktopSettings || desktopSettingsPending) return;
  desktopSettingsPending = true;
  const wake = field("keep-awake");
  const login = field("start-at-login");
  const notice = field("desktop-settings-error");
  wake.disabled = login.disabled = true;
  try {
    const state = await window.lichtregie.desktopSettings(change);
    if (!state) return;
    wake.checked = state.wakeRequested;
    login.checked = ["on","approval"].includes(state.login);
    field("keep-awake-status").textContent = state.wakeActive ? "Aktiv" : "Aus";
    field("start-at-login-status").textContent = {
      on:"Aktiv",off:"Aus",approval:"In den Systemeinstellungen freigeben",unavailable:"Für diese Installation nicht verfügbar"
    }[state.login];
    notice.textContent = state.error || state.wakeProblem || "";
    wake.disabled = false;
    login.disabled = state.login === "unavailable";
  } catch {
    notice.textContent = "Die Desktop-Einstellungen konnten nicht gelesen werden.";
  } finally { desktopSettingsPending = false; }
}
field("stage-zoom").addEventListener("change",event=>{
  field("stage-hits").style.width = Number(event.target.value)*100 + "%";
});
const windowLayoutApi = window.lichtregie?.windowLayouts;
async function loadWindowLayoutSettings(command) {
  if (!windowLayoutApi) return;
  try {
    const result = await windowLayoutApi(command);
    if (!result) return;
    const select = field("layout-select");
    const previous = select.value;
    select.replaceChildren(new Option(localize("Anordnung auswählen"),""),...result.names.map(name=>new Option(name,name)));
    select.value = result.names.includes(previous) && !command ? previous : result.active ?? "";
    field("layout-apply").disabled = field("layout-remove").disabled = !select.value;
    if (command?.action === "save") field("layout-feedback").textContent=localize("Fensteranordnung gespeichert.");
    if (command?.action === "select") field("layout-feedback").textContent=localize("Fensteranordnung angewendet.");
    if (command?.action === "remove") field("layout-feedback").textContent=localize("Fensteranordnung gelöscht.");
  } catch (error) { field("layout-feedback").textContent=localize(error.message); }
}
function openWindowLayoutSettings() {
  showView("settings");
  field("window-layouts-panel").open=true;
  field("window-layouts-panel").scrollIntoView({block:"start"});
  field("window-layouts-panel").querySelector("summary").focus();
}
if (windowLayoutApi) {
  field("window-layouts-panel").hidden=false;
  field("window-layouts-link").hidden=false;
  attachIcon(field("window-layouts-link"),"monitor");
  field("window-layouts-link").addEventListener("click",openWindowLayoutSettings);
  for (const kind of ["monitor","stage"]) field("layout-open-"+kind).addEventListener("click",()=>loadWindowLayoutSettings({action:"open",kind}));
  field("layout-select").addEventListener("change",event=>{
    field("layout-apply").disabled=field("layout-remove").disabled=!event.target.value;
  });
  field("layout-save").addEventListener("submit",event=>{
    event.preventDefault();
    const name=field("layout-name").value.trim();
    if (!name) return;
    const save = ()=>void loadWindowLayoutSettings({action:"save",name});
    if ([...field("layout-select").options].some(option=>option.value===name)) {
      showForm("Vorhandene Fensteranordnung überschreiben?",[],save);
    } else save();
  });
  field("layout-apply").addEventListener("click",()=>loadWindowLayoutSettings({action:"select",name:field("layout-select").value}));
  field("layout-remove").addEventListener("click",()=>{
    const name=field("layout-select").value;
    if (name) showForm("Gespeicherte Fensteranordnung löschen?",[],()=>void loadWindowLayoutSettings({action:"remove",name}));
  });
}
field("online-import").addEventListener("click", importOnline);
field("online-save").addEventListener("click", publishLocalScenes);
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
  if (window.lichtregie.updates) updateSettings = mountUpdateSettings(field("update-setting"), {...window.lichtregie.updates,
    openWeb: () => window.lichtregie.openSource("https://cmoere.github.io/lichtregie/download/")});
  field("online-signin").addEventListener("click", openOnline);
  window.lichtregie.onAppearance(setAppearance);
  window.lichtregie.onSettings(section => {
    showView("settings");
    if (section === "updates") { field("update-setting").open=true; void updateSettings?.refresh(); updateSettings?.focus(); }
    if (section === "window-layouts" && windowLayoutApi) openWindowLayoutSettings();
  });
  if (window.lichtregie.desktopSettings) {
    field("desktop-settings").hidden = false;
    field("keep-awake").addEventListener("change",event=>refreshDesktopSettings({setting:"keepAwake",enabled:event.target.checked}));
    field("start-at-login").addEventListener("change",event=>refreshDesktopSettings({setting:"login",enabled:event.target.checked}));
    window.addEventListener("focus",()=>{if (view === "settings") void refreshDesktopSettings();});
  }
}
setAppearance(savedAppearance());
field("empty-setup").addEventListener("click", () => {
  if (!state.fixtures.length) return showView("patch");
  showView("setup",{route:"build"});
  field("stage-hits").querySelector("button")?.focus({preventScroll:true});
});
field("live-add-cue").addEventListener("click", () => {
  showView("setup",{route:"build"});
  field("new-cue").click();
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
  musicWorkspace?.stop();lightkeyWorkspace?.stop();
  invalidatePatchHistory();
  stopFade();
  state.active = -1;
  state.lights = cloneLook(draftLights);
  liveClock = performance.now();
  render();
  persist();
});
field("new-cue").addEventListener("click", async () => {
  if (draftDirty && !await ask(discardQuestion)) return;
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
  if (dailyTestRun?.physical) {
    endDailyTest("cancelled");
    return;
  }
  session.dailyReady = false;
  if (!state.blackout) {
    musicWorkspace?.stop();
    lightkeyWorkspace?.stop();
  }
  finishTest();
  state.blackout = !state.blackout;
  render();
  persist();
});
for (const [fieldId,id] of [["go","live.go"],["back","live.back"],["pause","live.pause"],["stop-fade","live.stop"]]) {
  field(fieldId).addEventListener("click",()=>commands.run(id,"toolbar"));
}
nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
form.addEventListener("input", () => { draftDirty = true; });
function saveProgrammerCue(name,fade,lights,target) {
  if ((!target && state.cues.length >= cueLimit) || !validNumber(fade,30)) return false;
  const saved = {name,fade,lights:cloneLook(lights),id:target?.id || crypto.randomUUID(),revision:(target?.revision || 0)+1};
  invalidatePatchHistory();
  if (target) { Object.assign(target,saved); editingCue=target; }
  else {
    state.cues.push(saved);
    editingCue = saved;
  }
  state.cueListRevision++;
  draftDirty = false;
  renderCues();
  renderTransport();
  persist();
  return field("project-save-state").dataset.error !== "true";
}
form.addEventListener("submit", event => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.setCustomValidity("Bitte gib einen Szenennamen ein.");
    nameInput.reportValidity();
    return;
  }
  if (!saveProgrammerCue(name,fadeInput.valueAsNumber,draftLights,editingCue)) return;
  field("cues").scrollTop = field("cues").scrollHeight;
  nameInput.focus();
});


function finishTest() {
  fixtureIdentification = null;
  if (!tester) return;
  clearTimeout(tester.commandTimer);
  tester = null;
}

let cancelLoginTest=null;
function loginAllowed() {
  return loginEnabled && !incidentFrames && incidentMode==="show" &&
    workstation?.authorized && workstation.mode==="local" && !tester && !dailyTestRun;
}
async function loginUnlocked(){
  const lock=await request("/app-lock",{action:"status"});
  return lock?.locked===false && await window.lichtregie.unlocked();
}
async function requestLoginTest(){
  if(!await window.lichtregie?.takeLoginTest?.() || session || busy || dailyTestRun) return;
  const project=state;
  cancelLoginTest?.();
  cancelLoginTest=scheduleLoginTest({
    now:()=>performance.now(),
    valid:()=>state===project && !session && !busy && !dailyTestRun && loginEnabled,
    routes:()=>({routes:state.universes.filter(u=>state.fixtures.some(f=>f.universe===u.id && occupied(f).length)),appUnlocked:appLock?.locked===false && Boolean(loginAllowed())}),
    scan:async()=>{await refreshPorts();return usbPorts;},
    unlocked:loginUnlocked,
    start:()=>startDmx(true),
    display:seconds=>{
      field("login-banner").hidden=seconds===null;
      field("login-countdown").textContent=seconds ? localize("Automatischer DMX-Lichttest frühestens in")+" "+seconds+" s" :
        localize("Lichttest wartet auf Entsperrung und zugeordnetes USB-DMX-Interface");
    }
  });
}
field("login-cancel").addEventListener("click",()=>cancelLoginTest?.());
const loginOption=field("daily-auto");
async function syncLoginOption(value){
  loginOption.disabled=true;
  const actual=await window.lichtregie?.loginTestOption?.(value).catch(()=>null);
  if(typeof actual==="boolean") loginEnabled=actual;
  else if(value!==undefined) field("daily-feedback").textContent=localize("Autostart konnte nicht geändert werden.");
  loginOption.checked=loginEnabled;
  loginOption.disabled=typeof actual!=="boolean" && value===undefined;
  if(!loginEnabled) cancelLoginTest?.();
}
loginOption.addEventListener("change",async()=>{
  if(loginOption.checked && !await ask(localize("Bei jeder Anmeldung echtes Licht und Bewegung starten? Halte die Schwenkbereiche frei."))){
    loginOption.checked=false;
    return;
  }
  void syncLoginOption(loginOption.checked);
});
function canRunDailyTest() {
  return Boolean(session?.dailyReady && state.blackout && !busy && !incidentFrames && !tester &&
    incidentMode==="show" && workstation?.authorized && workstation.mode==="local" && !appLock?.locked && inventorySnapshot);
}

function renderDailyTest() {
  field("daily-banner").hidden = !dailyTestRun;
  field("daily-physical").disabled = !canRunDailyTest() || Boolean(dailyTestRun?.physical);
  if (!dailyTestRun) return;
  const elapsed = performance.now()-dailyTestRun.started;
  const phase = dailyTestPhase(elapsed);
  field("daily-swatch").style.backgroundColor = phase.color;
  field("daily-title").textContent = localize(dailyTestRun.physical?"Anlagentest · DMX aktiv":"Täglicher Lichttest · Vorschau");
  field("daily-state").textContent = localize(dailyPhaseLabels[phase.phase])+" · "+Math.max(0,Math.ceil((dailyTestDuration-elapsed)/1000))+" s";
  field("daily-progress").value = elapsed / 1000;
}
const dailyHistory = mountDailyTestHistory(field, request, report=>printCenter.open({report:"daily-test",dailyTestReport:report}));
function endDailyTest(outcome, options) {
  const run = dailyTestRun;
  if (!run) return;
  clearInterval(dailyTestTimer);
  dailyTestRun = dailyTestTimer = null;
  const report = makeTestReport(run,outcome,performance.now()-run.started,options);
  const feedback = testReportTitle(report);
  field("daily-feedback").textContent = feedback;
  renderDailyTest();
  if (run.automatic && run.physical && session===run.session && !busy && !incidentFrames && incidentMode==="show" &&
      (outcome==="complete" || outcome==="cancelled" || appLock?.locked)) {
    void stopDmx();
  }
  dailyHistory.add(report);
  if (run.physical) status(feedback, outcome === "error" ? "error" : "info");
}
function beginDailyTest(physical, automatic = false) {
  if (dailyTestRun?.physical || (physical && !canRunDailyTest())) return false;

  if (automatic && (!physical || !loginAllowed())) return false;
  const preview = physical ? null : previewUniverseLevels({...state,blackout:true});
  const skipped = new Set(preview?.skipped.map(item=>item.id));
  const plan = dailyTestPlan(state.fixtures,{physical,allowed:physical ?
    fixture=>session.universeIds.has(fixture.universe) && musicOutputApproved(fixture) : fixture=>!skipped.has(fixture.id)});
  if (!plan.length) {
    if (!automatic) field("daily-feedback").textContent = localize("Für diesen Test ist kein geeignetes Gerät gepatcht.");
    return false;
  }
  if (physical) fixtureIdentification = null;
  endDailyTest("interrupted",{reason:"Ein anderer Lichttest wurde gestartet."});
  const baseline = physical ? session.lastFrames : preview.frames;
  const devices = plan.map(({id,universe,colors,axes})=>{
    const fixture = state.fixtures.find(item=>item.id===id);
    const planned = [...new Set([...colors,...axes].map(channel=>channel.role).filter(role=>role!=="dimmer"))];
    return {id,universe,start:fixture.start,name:fixture.name,model:fixture.definition.model,planned,observed:new Set()};
  });
  const run = {id:crypto.randomUUID(),physical,automatic,plan,devices,baseline,session,started:performance.now(),
    startedAt:Date.now(),project:projectTitle(),installation:installationTitle(),acknowledged:0,phases:new Set()};
  dailyTestRun = run;
  field("daily-result-banner").hidden = true;

  if (automatic) {
    const monitor=async()=>{
      if(dailyTestRun!==run) return;
      const open=await window.lichtregie.unlocked().catch(()=>false);
      if(dailyTestRun!==run) return;
      if(!open) {void stopDmx();return;}
      setTimeout(monitor,500);
    };
    void monitor();
  }
  dailyTestTimer = setInterval(()=>{
    const elapsed = performance.now()-run.started;
    if (!physical) {
      if (elapsed>=dailyTestDuration) return endDailyTest("complete");
      collectTestFrame(run,dailyTestFrames(run.baseline,run.plan,elapsed,100),elapsed);
    }
    renderDailyTest();
  },125);
  field("daily-feedback").textContent = "";
  renderDailyTest();
  if (physical) status("DMX aktiv · 60 Sekunden Anlagentest");
  return true;
}
field("daily-preview").addEventListener("click",()=>beginDailyTest(false));
field("daily-physical").addEventListener("click",()=>beginDailyTest(true));
field("daily-stop").addEventListener("click",()=>endDailyTest("cancelled"));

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

async function toggleTest() {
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
    void tell("Gib die Helligkeit über „Licht einschalten“ frei, bevor du dieses Gerät testest.");
    return;
  }
  const current = session;
  if (!await ask("Testausgabe auf „" + fixture.name + "“ starten? Stelle bei beweglichen Geräten sicher, dass der Bewegungsbereich frei ist.", "Starten")) return;
  if (session !== current || busy || tester || incidentFrames || state.blackout || state.fixtures[index] !== fixture) {
    status("Der Gerätetest wurde nicht gestartet, weil sich die Ausgabe geändert hat.", "warning");
    return;
  }
  musicWorkspace?.stop();lightkeyWorkspace?.stop();
  tester = {id: fixture.id, light: cloneLight(state.lights[index]), raw: {}, allowed: new Set(), commandTimer: null};
  tester.light.pixelEffect = null;
  render();
}

// Guided check of pan and tilt on the real rig. It runs as a device test: same conditions, same
// confirmation, and the show output returns when the window closes.
async function checkHead(id) {
  const find=()=>state.fixtures.find(item=>item.id===id);
  const fixture=find();
  const problem=!fixture ? "Das Gerät wurde nicht gefunden." : headCheckProblem(fixture) ||
    (!session?.destinations.some(output=>output.universe===fixture.universe) ? "Starte zuerst die DMX-Ausgabe für das Universum dieses Geräts." :
      busy || incidentFrames ? "PGB Light ist gerade beschäftigt oder im Notfallmodus." : state.blackout ? "Gib zuerst die Helligkeit über „Licht einschalten“ frei." :
        tester ? "Beende zuerst den Gerätetest." : "");
  if (problem) return void tell(problem);
  selected=new Set([state.fixtures.indexOf(fixture)]);
  renderSelection();
  await toggleTest();
  const test=tester;
  if (test?.id!==id) return;
  openHeadCheck({getFixture:find,targets:()=>state.aimTargets ?? [],aim:target=>aimResult(find(),target),
    show:light=>{ if (tester!==test) return false; test.raw={}; test.light=light; renderLevels(); return true; },
    apply:values=>applyRoomChange(`f:${id}`,values),stop:()=>{ if (tester===test) { finishTest(); render(); } }});
}

function startFixtureIdentification(ids) {
  const fixture = ids.length === 1 && state.fixtures.find(item => item.id === ids[0]);
  if (!session || busy || incidentFrames || incidentMode !== "show" || state.blackout || tester) {
    throw Error("Der Lichtimpuls ist nur bei freigegebener Showausgabe verfügbar.");
  }
  if (!fixture || !identifyDimmer(fixture) || !musicOutputApproved(fixture)) {
    throw Error("Wähle einen einzelnen freigegebenen Scheinwerfer mit eindeutigem Dimmerkanal.");
  }
  if (fixtureIdentification && performance.now()-fixtureIdentification.started < 2200) return;
  fixtureIdentification = {id:fixture.id, started:performance.now()};
  status("Lichtimpuls · " + fixture.name);
}

async function setRawTestValue() {
  const fixture = state.fixtures.find(item => item.id === tester?.id);
  if (!fixture) return;
  const mode = profileMode(fixture);
  const slot = mode.channels.find(channel => channel.number === Number(field("test-channel").value));
  const raw = field("test-value").valueAsNumber;
  if (!slot || !Number.isInteger(raw) || raw < 0 || raw > 255) {
    void tell("Der Testwert muss zwischen 0 und 255 liegen.");
    return;
  }
  const coarse = mode.channels.find(channel => channel.fine === slot.number);
  const channel = coarse || slot;
  const previous = tester.raw[channel.id];
  const existing = previous ?? tester.light.values[channel.id] ?? ((channel.default ?? channel.home ?? 0) * (channel.fine ? 256 : 1));
  const value = coarse ? (existing & 0xff00) + raw : slot.fine ? raw * 256 + (existing & 255) : raw;
  const risk = profileChannelHazard(channel, value);
  if (risk === "undocumented") {
    void tell("Dieser Wert liegt außerhalb dokumentierter Funktionsbereiche.");
    return;
  }
  const test = tester;
  if (risk && !await ask("„" + channel.name + "“ kann einen Reset, Blitz oder eine automatische Bewegung auslösen. Diesen Wert kurz senden?")) return;
  if (tester !== test) return;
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
  if (!tester && workstation?.mode==="remote") remoteWorkspace?.schedule();
  renderLevels();
  if (simulateDraft) renderPreview(draftLights);
}

function applyPixelEffect(effect) {
  for (const index of selected) {
    const entry = effect?.entries.find(item => item.id === state.fixtures[index].id);
    if (!effect) draftLights[index].pixelEffect = null;
    else if (entry) draftLights[index].pixelEffect = effect.kind === "off" ? null
      : {kind: effect.kind, bpm: effect.bpm, amount: effect.amount, steps: entry.steps};
  }
  draftDirty = true;
  if (workstation?.mode==="remote") remoteWorkspace?.schedule();
  renderLevels();
}

var stageOutputs = new Map();
function updateLiveStage() {
  // Drafts belong to building the show, not to playing it.
  field("lightkey-ai").hidden = !lightkeyWorkspace?.inUse || lightkeyWorkspace.locked || field("lightkey-desk").dataset.tab === "live";
  const slot = view === "live" ? field("classic-stage-slot") :
    view === "lightkey" && field("lightkey-desk").dataset.tab === "live" ? field("imported-stage-slot") : null;
  liveStage.hidden = root.dataset.navMode !== "simple" || !slot || !state.fixtures.length;
  if (liveStage.hidden) return;
  if (liveStage.parentElement !== slot) slot.append(liveStage);
  liveStageMarkers.forEach((marker,index)=>placeMarker(marker,state.fixtures[index]));
  renderStageOutput();
}
function paintLiveStage() {
  if (liveStage.hidden || !liveStage.open) return;
  const note = field("live-stage-status");
  const text = localize(!session ? "DMX aus" : Object.keys(session.lastFrames).length ? "Gesendete DMX-Werte" : "DMX-Werte ausstehend");
  if (note.textContent !== text) note.textContent = text;
  liveStageMarkers.forEach((marker,index)=>{
    const output = session && stageOutputs.get(state.fixtures[index].id);
    const color = output?.color.some(Boolean) ? output.color : [248,224,172];
    marker.style.setProperty("--live-fixture-color",`rgb(${color.join(",")})`);
    marker.style.setProperty("--live-fixture-level",String(output?.level ?? 0));
    marker.dataset.lit = String(Boolean(output?.level));
  });
}
liveStage.addEventListener("toggle",()=>{ if (liveStage.open) paintLiveStage(); });
function renderStageOutput() {
  stageOutputs.clear();
  fixtureButtons.forEach(({stageButton}, index) => {
    const fixture = state.fixtures[index];
    const sending = session?.destinations.some(output => output.universe === fixture.universe);
    const simulated=workstation?.mode==="remote" && !previewSkipped.has(fixture.id) ? previewFrames?.[fixture.universe] : null;
    const frame = simulated ?? (sending ? session.lastFrames[fixture.universe] : null);
    let color = [0, 0, 0];
    let level = 0;
    let details = "";
    if (frame) {
      const mode = profileMode(fixture);
      if (mode) {
        const readings = mode.channels.map(channel => ({...channel, value: frame[fixture.start + channel.number - 2] ?? 0}));
        color = ["red", "green", "blue"].map(key => Math.max(0, ...readings.filter(channel => channel.function === key).map(channel => channel.value)));
        const white = Math.max(0,...readings.filter(channel=>["white","warm-white","cold-white"].includes(channel.function)).map(channel=>channel.value));
        if (white) color = color.map(value=>Math.min(255,value+white));
        const dimmers = readings.filter(channel => channel.function === "dimmer");
        level = dimmers.length ? Math.max(...dimmers.map(channel => channel.value)) : Math.max(...color, 0);
        const info = readings.filter(channel => ["pan","tilt","zoom","focus","gobo","shutter","relay","switch"].includes(channel.function));
        const activePixels = new Set(readings.filter(channel => channel.pixel && channel.value &&
          ["dimmer", "red", "green", "blue", "white"].includes(channel.function)).map(channel => channel.pixel));
        details = [...info.map(channel => channel.name + " " + channel.value), activePixels.size ? activePixels.size + " aktive Pixel" : ""].filter(Boolean).join(" · ");
        const axis = key => { const channel = readings.find(item => item.function === key); return channel ? channel.value / 255 : undefined; };
        stageOutputs.set(fixture.id, {pan: axis("pan"), tilt: axis("tilt")});
      } else {
        const [dimmer, red, green, blue] = fixture.channels;
        color = [red, green, blue].map(address => frame[address - 1] ?? 0);
        level = dimmer ? frame[dimmer - 1] : Math.max(...color);
      }
    }
    const indicator = level ? "rgb(" + (color.some(Boolean) ? color : [248, 224, 172]).join(",") + ")" : "transparent";
    stageOutputs.set(fixture.id, {...stageOutputs.get(fixture.id), color, level: level / 255, live: Boolean(frame)});
    if (stageButton.style.getPropertyValue("--fixture-color") !== indicator) stageButton.style.setProperty("--fixture-color", indicator);
    stageButton.style.setProperty("--fixture-level",String(level/255));
    stageButton.dataset.sending = String(Boolean(frame));
    stageButton.title = [fixture.name, fixture.location, simulated?`Simulation ${level}/255`:frame?`DMX ${level}/255`:"",
      previewSkipped.get(fixture.id),details].filter(Boolean).join(" · ");
  });
  paintLiveStage();
  scheduleStageView();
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
  field("presets").replaceChildren(...state.presets.map(preset => {
    const row = document.createElement("li");
    const apply = button(preset.name, () => applyPreset(preset));
    const remove = attachIcon(button("", async () => {
      if (!await ask("Preset „" + preset.name + "“ löschen?")) return;
      const index = state.presets.indexOf(preset);
      if (index < 0) return;
      invalidatePatchHistory();
      state.presets.splice(index, 1);
      persist();
      renderPresets();
    }), "close");
    remove.setAttribute("aria-label", "Preset " + preset.name + " löschen");
    row.append(apply, remove);
    return row;
  }));
}

function exportProject() {
  if (workstation?.mode==="remote") {remoteWorkspace.exportCurrent();return;}
  const file = new Blob([JSON.stringify({format: "lichtregie-project", ...state}, null, 2)], {type: "application/json"});
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "lichtregie-projekt.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restoreBackup(text) {
  editingPatch();
  const raw=JSON.parse(text);
  if (raw?.format==="pgb-light-project" || workstation?.mode==="remote") {
    await remoteWorkspace.openProject(raw);
    field("project-status").textContent="Projekt als Offline-Entwurf geöffnet.";
    return;
  }
  const project = restoreProject(raw);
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

function reloadProject(project,save=true) {
  queueMicrotask(resetPlanEditor);
  liveKeyboardArmed = false;
  stopSimulation();
  stopFade();
  state = ensureShowIds(project);
  musicWorkspace?.reload(state.musicShow);
  selected = new Set(state.fixtures.length ? [0] : []);
  resetProgrammer();
  renderRig();
  renderCues();
  renderDmx();
  if (view === "patch") renderPatch();
  if (save) persist();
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

function checkFixturePatch(fixtures, universes = state.universes) {
  validateRig(fixtures, universes);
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
    for (const cue of allCues(state)) cue.lights.push(newLight());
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
    delete copy.movementLimits;
    copy.x = clamp(8, copy.x + 5, 92);
    copy.y = clamp(8, copy.y + 5, 92);
    proposed.push(copy);
  }
  checkFixturePatch(proposed);
  rememberPatch();
  for (const {index} of originals) {
    state.lights.push(cloneLight(state.lights[index]));
    draftLights.push(cloneLight(draftLights[index]));
    for (const cue of allCues(state)) cue.lights.push(cloneLight(cue.lights[index]));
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
  for (const cue of allCues(state)) cue.lights = kept.map(index => cue.lights[index]);
  for (const preset of state.presets) for (const id of ids) delete preset.lights[id];
  const keys = new Set(state.fixtures.flatMap(fixture => fixture.profileRef ? [profileKey(fixture.profileRef.id, fixture.profileRef.revision)] : []));
  state.catalogue = Object.fromEntries(Object.entries(state.catalogue).filter(([key]) => keys.has(key)));
  selected = new Set(state.fixtures.length ? [0] : []);
  patchedDevicesChanged();
  return true;
}

function showForm(title, fields, submit, extra, submitLabel = "") {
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
  save.textContent = submitLabel || "Übernehmen";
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
  if (submitLabel) save.focus();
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
      if (state.universes.some(item => item.id !== universe.id && item.kind === "usb" && samePort(assignedUsbPort(item,usbPorts)?.path ?? item.path, port.path))) {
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
    return assignedUsbPort({kind:"usb", profile:inputs.profile.value, path:chosenPath, identity:chosenIdentity}, usbPorts);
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
  const axes = device ? ["pan","tilt"].filter(axis=>supports(device,axis)) : [];
  for (const axis of axes) {
    for (const [index,limit] of ["Minimum","Maximum"].entries()) {
      fields.push([axis+index,`${axis === "pan" ? "Pan" : "Tilt"} · geprüftes ${limit} (%)`,
        device.movementLimits?.[axis]?.[index],{type:"number",min:0,max:100,step:"any"}]);
    }
  }
  if (modeOptions.length) fields.push(["mode", "DMX-Modus und Profilversion", device.profileRef.revision + ":" + device.profileRef.modeId, modeOptions]);
  fields.push(["groups", "Gruppen, durch Kommas getrennt", device?.groups.join(", ") ?? "", {maxLength: 360}]);
  showForm(device?.name || "Gruppen für ausgewählte Geräte setzen", fields, values => {
    editingPatch();
    const modeChanges = device && values.mode && values.mode !== device.profileRef.revision + ":" + device.profileRef.modeId;
    const given = Object.fromEntries(axes.flatMap(axis => {
      const bounds = [values[`${axis}0`],values[`${axis}1`]];
      if (bounds.every(Number.isNaN)) return [];
      if (!normalizeMovementLimits({[axis]:bounds})) throw Error("Gib für jede Achse ein geprüftes Minimum und Maximum an.");
      return [[axis,bounds]];
    }));
    const movementLimits = normalizeMovementLimits(given);
    const moved = device && values.location.trim() !== device.location;
    if (device && movementLimits && (modeChanges || moved || JSON.stringify(movementLimits) !== JSON.stringify(device.movementLimits)) &&
        !window.confirm("Sind diese Bewegungsgrenzen am Gerät in der angegebenen Position und im gewählten Modus geprüft?")) return false;
    const proposed = state.fixtures.map(fixture => {
      if (!ids.includes(fixture.id)) return fixture;
      const clean = normalizeFixture({...fixture, ...values, ...(device?{movementLimits}:{}), groups: values.groups.split(",")});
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
    if (modeChanges && !window.confirm("DMX-Modus oder Profilversion wechseln? Passende Kanalwerte werden übernommen. Prüfe anschließend die Szenen und stelle am Gerät den gewählten Modus ein.")) return false;
    rememberPatch();
    if (modeChanges) {
      const index = state.fixtures.indexOf(device);
      const previous = profileMode(device);
      const next = profileMode(proposed[index]);
      state.lights[index] = migrateLook(state.lights[index], previous, next);
      draftLights[index] = migrateLook(draftLights[index], previous, next);
      for (const cue of allCues(state)) cue.lights[index] = migrateLook(cue.lights[index], previous, next);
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
let portScanComplete = null;
let selectedOutputMethod = "";
let outputProblem = "";
const outputMethods = [
  ["eurolite", "EUROLITE PRO", "plug", "Für das EUROLITE USB-DMX512 PRO Interface MK2 (Art.-Nr. 51860121). Wähle auf dem Mac direktes USB oder einen erkannten seriellen FTDI-Anschluss. Unter Windows wählst du den FTDI-COM-Anschluss."],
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
    for (const cue of allCues(state)) cue.lights.push(newLight());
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
  if (port.direct) return `FTDI ${port.serialNumber} · ${port.location} · ${localize("direktes USB")}`;
  const ids = port.vendorId && port.productId ? `${port.vendorId}:${port.productId}` : "";
  return [port.path, port.name, ids, port.serialNumber, port.mk2Candidate ? localize("FTDI · MK2 möglich") : ""].filter(Boolean).join(" · ");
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
  if (note.textContent !== localize(outputState)) note.textContent = localize(outputState);
  const frame = field("dmx-last-frame");
  frame.hidden = !active.length || !last;
  if (!frame.hidden) {
    const when = `Letzter Frame lokal bestätigt um ${new Date(last).toLocaleTimeString(uiLocale)}`;
    if (frame.textContent !== when) frame.textContent = when;
  }
}
function renderEurolitePath() {
  const panel = field("dmx-eurolite-path");
  panel.hidden = selectedOutputMethod !== "eurolite";
  if (panel.hidden) return;
  const ports = usbPorts.filter(port => port.direct || port.mk2Candidate);
  const status = portScan ? "USB-Anschlüsse werden gesucht …" :
    portScanComplete === null ? "USB-Suche noch nicht gestartet." :
    !portScanComplete ? "USB-Suche unvollständig. Details stehen unter „USB-Geräte und serielle Anschlüsse“." :
    ports.length ? "Erkannte FTDI-Anschlüsse (mögliche MK2-Anschlüsse)" : "Kein passender FTDI-Anschluss erkannt.";
  const note = field("dmx-eurolite-scan");
  if (note.textContent !== localize(status)) note.textContent = localize(status);
  hardwareList("dmx-eurolite-ports", ports.map(portLabel));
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
  const detail = [method?.[3] || "Wähle eine Ausgabemethode, um Hardware, Universen und den Ausgabestatus zu prüfen."];
  if (selectedOutputMethod === "eurolite" && portScanComplete && !portScan) {
    const problem = directUsbCandidates.find(item => item.problem);
    if (problem) detail.push(problem.problem);
  }
  field("dmx-method-info").textContent = detail.map(part => localize(part)).join(" ");
  renderEurolitePath();
  hardwareList("dmx-assignments", state.universes.filter(item => outputMethod(item) && (!method || outputMethod(item) === method[0])).map(item => {
    const port = assignedUsbPort(item,usbPorts);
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
  const timeout = AbortSignal.timeout(["/profiles/ai/analyze","/local-assistant/chat"].includes(path) ? 900000 :
    ["/outputs/start","/inventory","/show-workspace","/inspection-portal"].includes(path) ? 15000 :
    path === "/firebase/workspace" ? (String(data?.action).startsWith("inventory-") ? 300000 : 28000) :
    ["/usb-devices", "/eurolite-usb", "/probe"].includes(path) ? 13500 : path === "/ports" ? 5000 : 2500);
  const options = {headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout};
  if (data !== undefined) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw Object.assign(Error(result.error || "Die lokale Verbindung ist fehlgeschlagen."),{status:response.status,paused:result.paused===true,canRequest:result.canRequest===true});
  return result;
}
const viewAreas={start:"Startseite",live:"Live",setup:"Bühnenansicht",patch:"Geräte",outputs:"DMX-Ausgabe",settings:"Einstellungen",
  overview:"Übersicht",assistant:"KI",notices:"Verlauf",incident:"Notfall",events:"Veranstaltungen",cloud:"Online",projects:"Projekte",
  music:"Musik",protocols:"Protokolle",lightkey:"Lightkey",streamdeck:"Stream Deck",help:"Hilfe"};
function status(label, level = "info") {
  field("dmx-status").textContent = label;
  try { recordHistory(label,{level,area:viewAreas[view] ?? "",project:state?.name ?? ""}); } catch {}
  if (notices[0]?.message !== label) {
    notices.unshift({message:label,level,time:Date.now()});
    notices.splice(80);
  }
  if (view === "notices") renderNotices();
  updateWorkspaceStatus();
}
function renderDmx() {
  const toggle = field("dmx-toggle");
  const canAuthorizeHere = Boolean(window.lichtregie?.authorizeLocalWorkspace && !workstation?.remoteOnly);
  toggle.disabled = busy || Boolean(session && incidentMode==="incident") ||
    (!session && (!workstation || (!canAuthorizeHere && (workstation.mode!=="local" || !workstation.authorized))));
  toggle.textContent = busy ? (session ? "DMX wird gestoppt …" : "DMX wird gestartet …") : session ? "DMX stoppen" : "DMX starten";
  toggle.dataset.live = String(Boolean(session));
  window.lichtregie?.reportOutput?.(Boolean(session));
  toggle.title = workstation?.mode==="remote" ? (canAuthorizeHere ? "Zum normalen Betrieb wechseln" : "Im Remote-Modus gesperrt") :
    workstation?.authorized ? "" : canAuthorizeHere ? "Diesen Lichtrechner einmalig freigeben" : "Veranstaltungsarbeitsplatz unter Projekte registrieren";
  attachIcon(toggle, session ? "stop" : "plug");
  const detailElement = field("dmx-problem-detail");
  const detail = outputProblem.split("\n").map(line=>localize(line)).join("\n");
  if (detailElement.textContent !== detail) detailElement.textContent = detail;
  field("dmx-problem-banner").hidden = !outputProblem;
  field("manual-patch").disabled = Boolean(session || busy);
  const mode = field("dmx-mode");
  mode.textContent = session ? "DMX aktiv" : "DMX aus";
  mode.dataset.active = String(Boolean(session));
  renderInterfaceChip();
  renderTransport();
  renderMonitor();
  renderTest();
  if (view === "patch") updatePatchGrid();
  if (view === "outputs") renderOutputSettings();
}
const documentedDmxModeHints = {
  "Stairville:LED Bar 240/8 RGB": {
    footprints: [5],
    text: "Stairville LED Bar 240/8 RGB · Für Dauerlicht am Gerät und im Patch den 3-Kanal-Modus wählen."
  },
  "Fun Generation:SePAR Quad LED RGBW": {
    footprints: [6, 8],
    text: "Fun Generation SePAR Quad LED RGBW · Für Dauerlicht am Gerät und im Patch den 4-Kanal-Modus wählen."
  }
};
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
    renderInterfaceChip();
    if (view === "outputs") renderOutputSettings();
  });
  return portScan;
}
// Always visible in the bottom bar: is a DMX interface connected and ready?
function interfaceName(port) {
  if (port.direct) return localize("FTDI-Anschluss (USB direkt, MK2-Kandidat)");
  if (port.mk2Candidate) return localize("USB-DMX-Interface (FTDI, MK2-Kandidat)");
  if (String(port.vendorId).toLowerCase()==="0403") return "USB-DMX-Interface (FTDI)";
  return port.name ? `${port.name} (${port.path})` : port.path;
}
function interfaceStatus() {
  const usbUniverses=state.universes.filter(item=>item.kind==="usb" && item.path);
  const network=state.universes.filter(item=>item.kind==="artnet" || item.kind==="sacn");
  const candidates=usbPorts.filter(port=>port.direct || port.vendorId);
  const assigned=usbUniverses.map(item=>assignedUsbPort(item,usbPorts)).filter(Boolean);
  if (session) return {state:"running",text:assigned[0] ? `DMX läuft · ${interfaceName(assigned[0])}` : network.length ? "DMX läuft · Netzwerk" : "DMX läuft"};
  if (!portScanComplete && portScan) return {state:"checking",text:"Interface wird gesucht …"};
  if (usbUniverses.length > 1) {
    const complete = assigned.length === usbUniverses.length && new Set(assigned).size === assigned.length;
    return {state:complete ? "ready" : "found", text:`USB-Interfaces: ${new Set(assigned).size} von ${usbUniverses.length} bereit`,
      detail:complete ? "Alle zugeordneten USB-Interfaces sind angeschlossen." : "Prüfe fehlende oder doppelte Zuordnungen unter DMX-Ausgabe."};
  }
  if (assigned.length) return {state:"ready",text:`Interface bereit · ${interfaceName(assigned[0])}`,
    detail:"Das zugeordnete DMX-Interface ist angeschlossen. Die Ausgabe startet im Blackout. Gib das Licht danach über „Licht einschalten“ frei."};
  if (usbUniverses.length && candidates.length) return {state:"found",text:`Interface erkannt · ${interfaceName(candidates[0])} · anderer Anschluss zugeordnet`,
    detail:"Das zugeordnete Interface fehlt, aber ein anderes ist angeschlossen. Unter DMX-Ausgabe neu zuordnen."};
  if (candidates.length) return {state:"found",text:`Interface erkannt · ${interfaceName(candidates[0])} · noch nicht zugeordnet`,
    detail:"Klicken, um das Interface unter DMX-Ausgabe einem Universum zuzuordnen."};
  if (network.length && !usbUniverses.length) return {state:"ready",text:`Netzwerk-Ausgabe (${network.map(item=>item.kind==="artnet"?"Art-Net":"sACN").join(", ")})`,
    detail:"Ausgabe über das Netzwerk, kein USB-Interface nötig."};
  return {state:"none",text:usbUniverses.length ? "Interface nicht angeschlossen" : "Kein DMX-Interface erkannt",
    detail:"USB-Kabel des DMX-Interfaces prüfen. Klicken für die Einrichtung unter DMX-Ausgabe."};
}
function renderInterfaceChip() {
  const chip=field("interface-chip");
  if (!chip) return;
  const {state:mode,text,detail}=interfaceStatus();
  chip.dataset.state=mode;
  if (field("interface-text").textContent!==localize(text)) field("interface-text").textContent=text;
  chip.title=detail ? localize(detail) : "";
}
field("interface-chip").addEventListener("click",()=>showView("outputs"));
setInterval(()=>{
  if (!session && !busy && document.visibilityState==="visible") void refreshPorts();
},10000);
setTimeout(()=>{ if (!session && !busy) void refreshPorts(); },1500);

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
  if (dailyTestRun?.physical) endDailyTest("interrupted",{reason:"Die DMX-Ausgabe wurde beendet."});
  musicWorkspace?.stop();lightkeyWorkspace?.stop();
  mixer.reset();
  clearIncident();
  finishTest();
  renderStageOutput();
  const target = destination;
  stopFade();
  if (target) state.lights = target;
}
async function startDmx(loginTest=false) {
  cancelLoginTest?.();
  if(loginTest && (!loginAllowed() || appLock?.locked!==false)) return;
  if (busy || session) return;
  if (!workstation?.authorized || workstation.mode==="remote") {
    // Instead of sending people to a settings area: ask right here (the desktop app shows its own confirmation).
    if (workstation?.remoteOnly || !window.lichtregie?.authorizeLocalWorkspace) {
      status(workstation?.mode==="remote" ? "Im Vorbereitungsmodus wird kein echtes Licht angesteuert." : "Die DMX-Ausgabe ist nur in der Desktop-App möglich.","warning");
      return;
    }
    remoteWorkspace?.leaveRemote();
    status(workstation?.mode==="remote" ? "Bestätige den Wechsel zum normalen Betrieb, dann „DMX starten“ erneut drücken." :
      "Bestätige einmalig, dass dieser Computer das Licht steuern darf, dann „DMX starten“ erneut drücken.","warning");
    return;
  }
  outputProblem = "";
  busy = true;
  renderDmx();
  let nextView = "patch";
  try {
    checkFixturePatch(state.fixtures);
    const used = new Set(state.fixtures.filter(fixture => occupied(fixture).length).map(fixture => fixture.universe));
    if (!used.size) throw Error("Füge zuerst ein Gerät mit gültiger DMX-Adresse hinzu.");
    let destinations = state.universes.filter(item => used.has(item.id) && item.kind !== "virtual")
      .map(({id, name, ...route}) => ({universe: id, ...route}));
    nextView = "outputs";
    if (loginTest) {
      destinations=destinations.filter(route=>assignedUsbPort(route,usbPorts));
    }
    if (!destinations.length) throw Error("Ordne einem gepatchten Universum einen physischen DMX-Ausgang zu.");
    const universeIds = new Set(destinations.map(output => output.universe));
    const activeFixtures = state.fixtures.filter(fixture => universeIds.has(fixture.universe) && occupied(fixture).length);
    nextView = "patch";
    const modeHints = new Set();
    const profileProblems = activeFixtures.flatMap(fixture => {
      try { assertSafeProfiles([fixture]); return []; }
      catch (error) {
        const address = occupied(fixture)[0];
        const model = fixture.definition?.model;
        const hint = documentedDmxModeHints[`${fixture.definition?.manufacturer}:${model}`];
        if (hint?.footprints.includes(profileMode(fixture)?.footprint)) modeHints.add(localize(hint.text));
        const location = `U${String(fixture.universe).padStart(2,"0")}:${String(address).padStart(3,"0")}`;
        return [`${location}${model ? " · " + model : ""} · ${localize(error.message)}`];
      }
    });
    if (profileProblems.length) {
      if (modeHints.size) profileProblems.push("", ...modeHints);
      throw Error(profileProblems.join("\n"));
    }
    if (!inventorySnapshot && (usesLightkey() || loginTest)) {
      if (!await refreshInventory() && usesLightkey()) {
        nextView = "outputs";
        throw Error("Die Anlagenfreigaben für Lightkey konnten nicht gelesen werden. Prüfe den Inventarzugriff und versuche es erneut.");
      }
    }
    nextView = "outputs";
    if (destinations.some(route => route.kind === "usb" && route.identity)) {
      await refreshPorts();
      destinations = resolveUsbRoutes(destinations,usbPorts);
    }
    if(loginTest && (!inventorySnapshot || !await loginUnlocked() ||
      appLock?.locked!==false || !loginAllowed())) return;
    status("DMX-Ausgänge werden geöffnet …");
    const lastFrames = outputUniverseLevels({...state, blackout:true},0,null,null,null,universeIds);
    const ready=await request("/outputs/start", {outputs:destinations,frames:lastFrames,safeFrames:lastFrames,fixturePatch:incidentFixturePatch(activeFixtures)});
    state.blackout = true;
    session = {id:ready.id,destinations,universeIds,lastFrames:ready.frames || lastFrames,lastSentAt:Date.now(),sending:false,dailyReady:!ready.mode};
    if (ready.mode) {
      incidentPlanAvailable=true;
      applyApprovedOutput(ready);
    }
    transmission = setInterval(transmit, 40);
  } catch (error) {
    outputProblem = error.message;
    showView(nextView);
    status(error.message,"error");
  } finally {
    busy = false;
    if (session) {
      const startScene = state.cues.findIndex(cue => cue.startup);
      if (incidentMode !== "show" || incidentFrames) {
        status("DMX aktiv · Freigegebener Übergangs- oder Notfallzustand");
      } else if (loginTest) {
        const owner=session;
        const open=await window.lichtregie.unlocked().catch(()=>false);
        if(session===owner && !busy && !incidentFrames && incidentMode==="show") {
          if(!open || !loginAllowed() || !beginDailyTest(true,true)) await stopDmx();
        }
      } else if (startScene >= 0) {
        session.dailyReady = false;
        state.blackout = false;
        playCue(startScene);
        status("DMX aktiv · Startszene wird ausgegeben");
      } else {
        if (usesLightkey()) lightkeyWorkspace.setLive(true);
        status("DMX aktiv · Blackout · Klicke auf „Licht einschalten“ und wähle eine Szene.");
      }
    }
    renderDmx();
    if (!session && view === "outputs") void refreshInterfaces();
  }
}
async function transmit() {
  const current = session;
  if (!current || current.sending || busy) return;
  current.sending = true;
  try {
    const now=performance.now();
    const musicLights=!incidentFrames && !state.blackout ? musicWorkspace?.liveLights(now/1000) : null;
    const lightkeyLights=!incidentFrames && !state.blackout && !musicLights ? lightkeyWorkspace?.liveLights(state.fixtures) : null;
    const lights=musicLights || (lightkeyLights ? state.lights.map((light,index)=>lightkeyLights[index] && musicOutputApproved(state.fixtures[index])
      ? {...light,effect:null,pixelEffect:undefined,values:lightkeyLights[index].values} : light) : null);
    // Ambient light from the slide colours of GottesdienstRegie (only on the chosen fixtures).
    const ambientLights=!incidentFrames && !state.blackout ? ambient?.apply(lights ?? state.lights,state.fixtures,now) : null;
    const shown=ambientLights ?? lights;
    const age = fixtureIdentification ? now-fixtureIdentification.started : Infinity;
    const pulse = age < 1400 ? {id:fixtureIdentification.id, strength:Math.min(1,age/300,(1400-age)/400)} : null;
    if (dailyTestRun?.physical && (!canRunDailyTest() || dailyTestRun.session !== current)) {
      endDailyTest("interrupted",{reason:"Die Voraussetzungen für den Anlagentest sind nicht mehr erfüllt."});
      if(busy || current!==session) return;
    }
    const run = dailyTestRun?.physical ? dailyTestRun : null;
    const elapsed = run && now-run.started;
    const frames = incidentFrames || (run ? dailyTestFrames(run.baseline,run.plan,elapsed,state.master) :
      outputUniverseLevels(shown?{...state,lights:shown}:state,(now-liveClock)/1000,tester,mixer.mix,pulse,current.universeIds));
    const sent=await request("/outputs/frame", {id: current.id, frames});
    if (session === current) {
      current.lastSentAt = Date.now();
      renderOutputStatus();
      if (sent.mode && sent.mode!==incidentMode) {
        if (dailyTestRun?.physical) endDailyTest("interrupted",{reason:"Der DMX-Dienst hat den Ausgabemodus gewechselt."});
        musicWorkspace?.stop();lightkeyWorkspace?.stop();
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
      if (run && dailyTestRun===run) {
        if (elapsed < dailyTestDuration) collectTestFrame(run,frames,elapsed);
        else if (run.acknowledged) endDailyTest("complete",{baseline:true});
        else endDailyTest("interrupted",{baseline:true,reason:"Der DMX-Dienst hat innerhalb der Testzeit keine Testframes bestätigt."});
      }
      renderMonitor();
      if (view === "setup" || (!liveStage.hidden && liveStage.open && now-liveStagePaintedAt>=120)) {
        liveStagePaintedAt = now;
        renderStageOutput();
      }
    }
  } catch (error) {
    if (session === current && !busy) {
      outputProblem = error.message;
      if (dailyTestRun?.physical) endDailyTest("error",{reason:error.message.slice(0,2000)});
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
  if (incidentMode==="show" && incidentFrames) {
    const current=session;
    if (!await ask("DMX beenden und das gehaltene Signal durch die Abschaltwerte der Showbeleuchtung ersetzen?")) return;
    if (session!==current || busy || incidentMode!=="show") return;
  }
  busy = true;
  outputProblem = "";
  renderDmx();
  try {
    await request("/outputs/stop", {id:session.id,
      safeFrames:outputUniverseLevels({...state,blackout:true},0,null,null,null,session.universeIds)});
    if (dailyTestRun?.physical) endDailyTest("interrupted",{baseline:true,reason:"Die DMX-Ausgabe wurde beendet."});
    status("DMX-Ausgabe aus");
  } catch (error) {
    outputProblem = error.message;
    if (dailyTestRun?.physical) endDailyTest("error",{reason:error.message.slice(0,2000)});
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
  musicWorkspace?.stop();lightkeyWorkspace?.stop();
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
  const active=session,mode=incidentMode;
  if (action==="release" && !await ask("Zusätzlichen Notfallmodus beenden und die geprüfte Übergangsszene ausgeben?")) return;
  if (action==="resume" && !await ask("Übergangsszene beenden und die Showbedienung im Blackout freigeben?")) return;
  if (session!==active || busy || incidentMode!==mode) return;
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
field("incident-toggle").addEventListener("click",async()=>{
  if (!session || busy) return;
  if (incidentFrames) {
    const held=incidentFrames;
    if (!await ask("Notfallmodus beenden und die Bedienung der Showbeleuchtung wieder freigeben?")) return;
    if (!session || busy || incidentFrames!==held) return;
    clearIncident();
    status("Live-Bedienung wieder freigegeben");
  } else {
    if (tester) {
      status("Beende zuerst den Gerätetest und prüfe die laufende Showausgabe.","warning");
      field("incident-state").textContent = "Beende zuerst den Gerätetest.";
      return;
    }
    if (!await confirmHold()) return;
    holdSignal();
  }
  render();
});
async function confirmHold() {
  const current=session;
  return await ask("Das zuletzt bestätigte DMX-Signal halten und Live-Befehle sperren?") &&
    session===current && !busy && !incidentFrames;
}
function holdSignal() {
  musicWorkspace?.stop();lightkeyWorkspace?.stop();
  stopFade();
  incidentFrames = structuredClone(dailyTestRun?.physical ? dailyTestRun.baseline : session.lastFrames);
  if (dailyTestRun?.physical) endDailyTest("interrupted",{reason:"Die DMX-Ausgabe wurde gehalten."});
  root.dataset.incident = "true";
  status("DMX-Signal manuell gehalten","warning");
}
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
field("dmx-refresh").addEventListener("click", () => {
  void refreshInterfaces();
  renderEurolitePath();
});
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
  onMove: moveDevices, onEdit: editDevices, onIdentify:startFixtureIdentification, onDuplicate: duplicateDevices, onDelete: deleteDevices,
  openPrint: options => printCenter.open(options),
  onAdd: universe => { preferredUniverse = universe; library.open({page: "add"}); },
  onUniverse: configureUniverse,
  onUndo: () => stepPatch(undoPatch, redoPatch), onRedo: () => stepPatch(redoPatch, undoPatch)
});
const profileControls = mountProfileControls(field("profile-controls"), {
  onChange: applyPhysicalControls, onPixelEffect: applyPixelEffect,
  onDangerous: () => {
    void tell("Verwende „Gerät testen“ und sende den dokumentierten Wert dort gezielt.");
    return false;
  }
});
const inventory = mountInventory(field("inventory"), {
  request,
  onContext: context=>{
    setInventoryContext(context.snapshot,context.installation);
    workspace?.setAccount(context.access?.account?.id);
    keyboard?.setAccount(context.access?.account?.id);
    if (view === "protocols") void protocolWorkspace.open();
  },
  onPrint: options=>printCenter.open(options),
  openProtocols: id=>openProtocols({kind:"asset",id}),
  openLabelEditor: assetId=>printCenter.open({report:"labels",assetId}),
  getFixtures: () => state.fixtures.map(fixture => {
    const ref = fixture.profileRef;
    const address = occupied(fixture)[0];
    return {id: fixture.id, name: fixture.name, profile: ref ? profileKey(ref.id, ref.revision) : "",
      mode: ref?.modeId || "", address: address ? "U" + String(fixture.universe).padStart(2, "0") + ":" + String(address).padStart(3, "0") : "Ungepatcht"};
  })
});
const assistant = mountLocalAssistant(field("assistant-content"),{apiKey:dmxKey});
const aiSettings = mountBuiltinAi(field("ai-settings"),{request:(path,body)=>request(path,body ?? {})});
const printCenter = mountPrintCenter(field("print-center"), {
  getData: ()=>({state,stagePlanLink,history:historyForPrint(),selection:[...selected].map(index=>state.fixtures[index]?.id).filter(Boolean),
    project:projectTitle(),profiles:library.getProfiles(),installation:currentInstallation,installationTitle:installationTitle(),
    keyboard:keyboard && {profile:keyboard.active(),mac:isMac}}),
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
const protocolWorkspace = mountProtocols(field("protocols-content"),{
  inventory:inventory.protocolRequest,
  portal:inventory.inspectionPortalRequest,
  openExternal:window.lichtregie?.openSource,
  openPrint:options=>printCenter.open(options),
  signIn:()=>inventory.open({page:"accounts"}),
  getContext(snapshot) {
    const project = {id:ensureShowIds(state).showId,name:projectTitle()};
    const assets = new Map(snapshot.assets.map(asset=>[asset.id,asset]));
    const assigned = new Map(snapshot.links.filter(link=>link.installation===currentInstallation).map(link=>[link.logical,assets.get(link.asset)]));
    const byFixture = new Map(state.fixtures.map(fixture=>{
      const asset = assigned.get(fixture.id);
      if (asset) return [fixture.id,{kind:"asset",id:asset.id,label:asset.label,inventory:asset.inventory,name:asset.data.name || asset.data.model}];
      const address = occupied(fixture)[0];
      return [fixture.id,{kind:"fixture",id:fixture.id,project:project.id,installation:currentInstallation,name:fixture.name,
        label:fixture.shortName,maker:fixture.definition?.manufacturer,model:fixture.definition?.model,
        topics:deviceSafetyTopicIds(fixture),
        mode:profileMode(fixture)?.name,place:fixture.location,dmx:address ? `U${String(fixture.universe).padStart(2,"0")}:${String(address).padStart(3,"0")}` : ""}];
    }));
    return {project,byFixture,fixtures:[...byFixture.values()].filter(item=>item.kind==="fixture"),
      event:state.eventLog?.events.find(item=>item.id===state.eventLog.active)?.title};
  }
});
function openProtocols(target) {
  showView("protocols");
  return protocolWorkspace.open(target);
}
function localProjectWithInventory() {
  const identities=new Map((inventorySnapshot?.links || []).filter(item=>item.installation===currentInstallation)
    .map(item=>[item.logical,item.asset]));
  return {...ensureShowIds(state),fixtures:state.fixtures.map(fixture=>{
    const installedAsset=identities.get(fixture.id);
    if (workstation?.mode==="remote" || !installedAsset) return fixture;
    return bindDefinition({...fixture,installedAsset},fixture.definition);
  })};
}
async function applyApprovedRelease(release) {
  editingPatch();
  if (workstation?.mode!=="local" || !workstation.authorized) throw Error("Die Übernahme erfordert einen registrierten Veranstaltungsarbeitsplatz.");
  await refreshInventory();
  editingPatch();
  if (workstation?.mode!=="local" || !workstation.authorized) throw Error("Der Arbeitsplatz ist nicht mehr für die Vor-Ort-Übernahme registriert.");
  const incoming=restoreProject(offlineShow(release.project));
  const checked=compareInstallation(localProjectWithInventory(),incoming);
  if (checked.errors.length) throw Error(["Übernahme wegen inkompatibler Geräte blockiert.",...checked.errors].join("\n"));
  const programmed=applyShowProgramming(localProjectWithInventory(),incoming);
  if (!confirm([`Freigegebene Revision ${release.revision} mit ${incoming.cues.length} Szenen und ${incoming.presets.length} Presets übernehmen?`,
    "Die aktive Projektdatei wird vor der Übernahme gesichert. Die DMX-Ausgabe startet erst auf Anforderung.",...checked.notices].join("\n"))) return false;
  const previous=JSON.stringify(state);
  localStorage.setItem(backupKey,previous);
  localStorage.setItem(storageKey,JSON.stringify(programmed));
  backupAt=Date.now();
  invalidatePatchHistory();
  reloadProject(programmed,false);
  field("project-save-state").textContent=`Freigegebene Revision ${release.revision} lokal übernommen`;
  return true;
}
mountFirebaseWorkspace(field("cloud-content"),{
  request,
  getProject:async()=>{await remoteWorkspace.flush();return localProjectWithInventory();},
  openDraft:project=>remoteWorkspace.openProject(project),
  onStatus:text=>{field("cloud-status").textContent=text;},
  onReleases:()=>{void remoteWorkspace?.refresh();},
  getInventoryToken:()=>inventory.getToken(),
  onInventoryReplaced:()=>{void refreshInventory();}
});

function projectTitle() { return state.projectName || "Unbenanntes Projekt"; }
function renderCueLists() {
  const control=field("show-cue-list");
  control.replaceChildren(new Option(state.cueListName,state.cueListId),
    ...state.cueLists.map(list=>new Option(list.name,list.id)));
}
function selectCueList(list) {
  editingPatch();
  // The DMX output is off here, so a native question cannot interrupt it.
  if (draftDirty && !window.confirm(discardQuestion)) return false;
  const previous={id:state.cueListId,revision:state.cueListRevision,name:state.cueListName,cues:state.cues};
  state.cueLists=[...state.cueLists.filter(item=>item.id!==list.id),previous];
  state.cueListId=list.id;
  state.cueListName=list.name;
  state.cueListRevision=list.revision;
  state.cues=list.cues;
  state.active=-1;
  stopSimulation();
  resetProgrammer();
  invalidatePatchHistory();
  renderCues();
  render();
  persist();
  return true;
}
field("show-cue-list").addEventListener("change",event=>{
  try {
    const list=state.cueLists.find(item=>item.id===event.target.value);
    if (list) selectCueList(list);
  } catch(error) {field("programmer-result").textContent=error.message;}
  finally {renderCueLists();}
});
field("new-cue-list").addEventListener("click",()=>{
  showForm("Cue-Liste erstellen",[["name","Name","",{required:true,maxLength:60}]],({name})=>{
    if (state.cueLists.length>=31) throw Error("Dieses Projekt enthält bereits 32 Cue-Listen.");
    if (!name.trim()) throw Error("Gib der Cue-Liste einen Namen.");
    return selectCueList({id:crypto.randomUUID(),revision:1,name:name.trim(),cues:[]});
  });
});
field("rename-cue-list").addEventListener("click",()=>{
  showForm("Cue-Liste umbenennen",[["name","Name",state.cueListName,{required:true,maxLength:60}]],({name})=>{
    editingPatch();
    if (!name.trim()) throw Error("Gib der Cue-Liste einen Namen.");
    state.cueListName=name.trim();
    state.cueListRevision++;
    renderCues();
    persist();
  });
});
function renderPreview(lights,elapsed=0) {
  if (workstation?.mode!=="remote") return;
  try {
    const {frames,skipped}=previewUniverseLevels({...state,lights,master:100,blackout:false},elapsed);
    previewFrames=frames;
    previewSkipped=new Map(skipped.map(item=>[item.id,item.message]));
    const note=skipped.length ? `${skipped.length} Geräte ohne Vorschau. Details im Geräteplan.` : "";
    if (field("preview-note").textContent!==note) field("preview-note").textContent=note;
  }
  catch(error) {
    previewFrames=null;
    field("preview-status").textContent=error.message;
  }
  renderStageOutput();
}
function stopSimulation() {
  clearInterval(previewTimer);
  previewTimer=null;
  previewFrames=null;
  previewSkipped.clear();
  field("preview-note").textContent="";
  simulateDraft=false;
  field("preview-status").textContent="";
}
function playSimulation() {
  if (workstation?.mode!=="remote" || !state.cues.length) return;
  stopSimulation();
  const cues=state.cues.map(cue=>({...cue,lights:cloneLook(cue.lights)}));
  let from=state.fixtures.map(newLight);
  let index=0;
  let started=performance.now();
  const tick=()=>{
    if (workstation?.mode!=="remote") {stopSimulation();return;}
    const cue=cues[index];
    if (!cue) {clearInterval(previewTimer);previewTimer=null;field("preview-status").textContent="Cue-Vorschau abgeschlossen.";return;}
    const now=performance.now();
    const elapsed=(now-started)/1000;
    const ratio=cue.fade ? Math.min(1,elapsed/cue.fade) : 1;
    field("preview-status").textContent=`${index+1}/${cues.length} · ${cue.name}`;
    renderPreview(ratio<1?interpolateLights(from,cue.lights,ratio,state.fixtures):cue.lights,elapsed);
    if (elapsed>=cue.fade+1) {from=cue.lights;index++;started=now;}
  };
  previewTimer=setInterval(tick,50);tick();
}
function installationTitle() {
  return inventorySnapshot?.installations?.find(item=>item.key===currentInstallation)?.title || "Aktive Installation";
}
function setInventoryContext(snapshot,installation = currentInstallation) {
  inventorySnapshot = snapshot;
  currentInstallation = installation;
  renderDailyTest();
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
function sendStageSnapshot() {
  const preview = dailyTestRun && !dailyTestRun.physical;
  const frames = preview ? dailyTestFrames(dailyTestRun.baseline,dailyTestRun.plan,performance.now()-dailyTestRun.started,100) :
    session?.lastFrames ?? {};
  const positions = state.fixtures.map(fixture=>{
    const frame = frames[fixture.universe];
    const mode = profileMode(fixture);
    const readings = key => mode && frame && Number.isInteger(fixture.start) ? mode.channels.filter(channel=>channel.function===key)
      .map(channel=>frame?.[fixture.start+channel.number-2] ?? 0) : [];
    const white = Math.max(0,...readings("white"),...readings("warm-white"),...readings("cold-white"));
    const color = mode ? ["red","green","blue"].map(key=>Math.min(255,white+Math.max(0,...readings(key)))) :
      fixture.channels.slice(1,4).map(address=>frame?.[address-1] ?? 0);
    const dimmer = mode ? readings("dimmer") : fixture.channels[0] ? [frame?.[fixture.channels[0]-1] ?? 0] : [];
    const level = Number.isInteger(fixture.start) || !mode ? (dimmer.length ? Math.max(...dimmer) : Math.max(0,...color)) : 0;
    const result = Math.max(...color,0) ? color : [220,220,220];
    return {name:fixture.shortName || fixture.name,x:clamp(0,fixture.x,100),y:clamp(0,fixture.y,100),
      level,color:result.map(value=>Math.round(value*Math.max(.12,level/255))),
      pan:readings("pan")[0],tilt:readings("tilt")[0]};
  });
  workspaceMonitor?.postMessage({kind:"stage-snapshot",project:projectTitle(),installation:installationTitle(),positions,
    status:preview?"Täglicher Lichttest · Vorschau":session?"Letzte bestätigte DMX-Werte":"DMX-Ausgabe aus"});
}
workspaceMonitor?.addEventListener("message",event=>{
  if (event.data?.kind === "request") updateWorkspaceStatus();
  if (event.data?.kind === "stage-request") sendStageSnapshot();
});
let historyView=null;
let historyPrintList=null;
function historyForPrint() {
  return (historyPrintList ?? historyEntries()).map(entry=>({id:entry.id,time:formatHistoryTime(entry.at),who:entry.who,area:entry.area,
    type:historyLevelName(entry.level),message:entry.message+(entry.count>1?` (${entry.count}×)`:"")}));
}
function renderNotices() {
  historyView ??= mountHistory(field("history"),{onNotice:message=>status(message),onPrint:list=>{
    historyPrintList=list;
    try { printCenter.open({report:"history"}); } finally { setTimeout(()=>{historyPrintList=null;},0); }
  }});
  historyView.refresh();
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
    time.textContent = new Intl.DateTimeFormat(uiLocale,{timeStyle:"medium"}).format(item.time);
    row.append(time,`${{info:"Information",warning:"Warnung",error:"Fehler"}[item.level]} · ${item.message}`);
    host.append(row);
  }
}
function openWorkspacePrint() {
  if (view === "protocols") return protocolWorkspace.print();
  if (view === "patch") return printCenter.open({report:"patch"});
  if (view === "setup") return printCenter.open({report:"stage"});
  return printCenter.open();
}
function disarmLiveKeyboard() {
  if (!liveKeyboardArmed) return;
  liveKeyboardArmed=false;
  renderTransport();
}
function focusProgrammerCommand() {
  field("programmer-console").open=true;
  field("programmer-entry").focus();
}
function editableProgrammerDevices(selection=selected) {
  if (!selection.size) throw Error("Wähle zuerst Geräte aus.");
  const fixtures=[...selection].map(index=>state.fixtures[index]);
  assertSafeProfiles(fixtures);
  for (const fixture of fixtures) {
    const link=inventorySnapshot?.links?.find(item=>item.installation===currentInstallation && item.logical===fixture.id);
    const asset=inventorySnapshot?.assets?.find(item=>item.id===link?.asset);
    const record=inventorySnapshot?.safety?.records?.find(item=>item.kind==="logical" && item.target===fixture.id);
    if ([link?.safety,asset?.safety,record?.effective].some(mark=>mark?.blocked || mark?.classification==="independent") ||
        ["blocked","defective","maintenance","repair","archived"].includes(asset?.status)) {
      throw Error(`„${fixture.name}“ ist für die Bearbeitung per Befehl gesperrt.`);
    }
  }
  return fixtures;
}
function validateProgrammerValues(fixtures,patch) {
  for (const fixture of fixtures) {
    const mode=profileMode(fixture);
    for (const [property,value] of Object.entries(patch)) {
      if (!supports(fixture,property)) throw Error(`„${fixture.name}“ unterstützt ${property === "level"?"Helligkeit":property.toUpperCase()} nicht.`);
      if (["pan","tilt"].includes(property) && workstation?.mode!=="remote") {
        const bounds=fixture.movementLimits?.[property];
        if (!bounds || value<bounds[0] || value>bounds[1]) throw Error(`„${fixture.name}“ hat für ${property.toUpperCase()} ${value} % keine bestätigte Bewegungsfreigabe.`);
      }
      if (!mode) continue;
      const functions=property==="color"?["red","green","blue"]:property==="level"?["dimmer"]:[property];
      for (const name of functions) {
        const channels=mode.channels.filter(channel=>channel.function===name && !channel.pixel);
        if (!channels.length || channels.some(channel=>channel.ranges.length || profileChannelHazard(channel)!==null)) {
          throw Error(`„${fixture.name}“ benötigt die dokumentierte Detailsteuerung für ${name}.`);
        }
      }
    }
  }
}
function programmerSelection(terms) {
  const assets=new Map((inventorySnapshot?.assets || []).map(item=>[item.id,item]));
  const links=new Map((inventorySnapshot?.links || []).filter(item=>item.installation===currentInstallation).map(item=>[item.logical,item.asset]));
  const devices=state.fixtures.map(fixture=>{
    const asset=assets.get(links.get(fixture.id));
    return {...fixture,inventoryIds:asset?[asset.id,asset.inventory,asset.label]:[]};
  });
  return new Set(resolveProgrammerSelection(terms,devices));
}
function editMacro(previous) {
  showForm(previous?"Makro bearbeiten":"Makro erstellen",[
    ["name","Name",previous?.name || "",{required:true,maxLength:60}],
    ["steps","Programmer-Befehle, durch Semikolon getrennt",previous?.steps.join("; ") || "",
      {required:true,maxLength:7200,placeholder:'SELECT GROUP "Frontlicht"; AT 50'}]
  ],({name,steps})=>{
    if (!name.trim()) throw Error("Gib dem Makro einen Namen.");
    if (!previous && state.macros.length>=64) throw Error("Dieses Projekt enthält bereits 64 Makros.");
    const macro={name:name.trim(),id:previous?.id || crypto.randomUUID(),revision:(previous?.revision || 0)+1,steps:macroCommands(steps)};
    if (previous) state.macros=state.macros.map(item=>item.id===previous.id?macro:item);
    else state.macros.push(macro);
    invalidatePatchHistory();
    persist();
    renderMacros();
  });
}
function runMacro(macro) {
  if (view!=="setup" || session || incidentFrames || busy || tester) throw Error("Makros sind nur im Programmer bei ausgeschalteter Ausgabe verfügbar.");
  let selection=selected;
  const changes=[];
  for (const step of macro.steps) {
    const command=parseProgrammerCommand(step);
    if (command.kind==="select") selection=programmerSelection(command.terms);
    else if (command.kind==="values") {
      validateProgrammerValues(editableProgrammerDevices(selection),command.patch);
      changes.push({selection,patch:command.patch});
    }
  }
  for (const change of changes) {selected=change.selection;editLight(change.patch);}
  selected=selection;
  renderSelection();
  renderStageOutput();
  return "Makro im Programmer angewendet.";
}
function renderMacros() {
  const host=field("programmer-macros");
  field("load-show-shortcuts").hidden=!state.shortcutProfile;
  host.replaceChildren(...state.macros.map(macro=>{
    const row=document.createElement("div");
    row.className="pgb-overview-actions";
    row.append(button(macro.name,()=>{
      const feedback=field("macro-status");
      try {feedback.textContent=runMacro(macro);}
      catch(error) {feedback.textContent=error.message;}
    }),button("Bearbeiten",()=>editMacro(macro)),button("Löschen",async()=>{
      if (!await ask("Makro „"+macro.name+"“ löschen?")) return;
      state.macros=state.macros.filter(item=>item.id!==macro.id);
      persist();
      renderMacros();
    }));
    return row;
  }));
}
field("new-programmer-macro").addEventListener("click",()=>editMacro());
field("copy-show-shortcuts").addEventListener("click",()=>{
  state.shortcutProfile=keyboard.active();
  persist();
  renderMacros();
  field("macro-status").textContent="Tastenprofil ins Projekt kopiert.";
});
field("load-show-shortcuts").addEventListener("click",async()=>{
  if (!state.shortcutProfile || !await ask("Tastenprofil aus dem Projekt lokal importieren?")) return;
  try {keyboard.importProfile(state.shortcutProfile);field("macro-status").textContent="Lokales Tastenprofil importiert.";}
  catch(error) {field("macro-status").textContent=error.message;}
});
function programmerReady() {
  if (view!=="setup" || incidentFrames || busy || tester) throw Error("Die Befehlszeile ist im aktuellen Zustand gesperrt.");
}
/** Runs at once without a question, otherwise after the confirmation. */
function onceConfirmed(question,declined,run) {
  if (!question) return run();
  return ask(question).then(yes=>{
    if (!yes) return declined;
    programmerReady();
    return run();
  });
}
/** Returns the result text, or a promise for it if the command needs a confirmation. */
function runProgrammerCommand(input) {
  programmerReady();
  const command=parseProgrammerCommand(input);
  const preview=field("programmer-preview");
  preview.hidden=true;
  switch (command.kind) {
    case "select": {
      selected=programmerSelection(command.terms);
      renderSelection();
      renderStageOutput();
      return `${selected.size} ${selected.size===1?"Gerät ausgewählt":"Geräte ausgewählt"}.`;
    }
    case "values": {
      const fixtures=editableProgrammerDevices();
      validateProgrammerValues(fixtures,command.patch);
      editLight(command.patch);
      return `Entwurf für ${fixtures.length} ${fixtures.length===1?"Gerät geändert":"Geräte geändert"}.`;
    }
    case "clear":
      return onceConfirmed(draftDirty && discardQuestion,"Entwurf beibehalten.",()=>{
        resetProgrammer();
        render();
        return "Programmer-Entwurf zurückgesetzt.";
      });
    case "release": {
      const fixtures=editableProgrammerDevices();
      return onceConfirmed(`Entwurfsänderungen für ${fixtures.length} ausgewählte Geräte verwerfen?`,"Entwurf beibehalten.",()=>{
        for (const index of selected) draftLights[index]=cloneLight((editingCue?.lights || state.lights)[index]);
        draftDirty=true;
        render();
        return "Entwurfswerte der Auswahl zurückgesetzt.";
      });
    }
    case "store": {
      editableProgrammerDevices();
      if (command.name.length>32) throw Error("Szenennamen dürfen höchstens 32 Zeichen haben.");
      const matches=state.cues.filter(cue=>cue.name.localeCompare(command.name,"de",{sensitivity:"accent"})===0);
      if (matches.length>1) throw Error("Der Szenenname ist mehrdeutig. Wähle einen eindeutigen Namen.");
      const target=matches[0];
      return onceConfirmed(target && `Entwurfswerte der Auswahl in „${target.name}“ übernehmen?`,"Speichern abgebrochen.",()=>{
        const base=target?.lights || state.lights;
        const values=base.map((value,index)=>selected.has(index)?draftLights[index]:value);
        if (!saveProgrammerCue(command.name,fadeInput.valueAsNumber,values,target)) throw Error("Die Szene konnte nicht gespeichert werden.");
        nameInput.value=editingCue.name;
        draftLights=cloneLook(editingCue.lights);
        render();
        return `Szene „${command.name}“ gespeichert.`;
      });
    }
    case "preview": {
      const cue=state.cues[command.number-1];
      if (!cue) throw Error(`Szene ${command.number} fehlt.`);
      preview.replaceChildren(...cue.lights.map((light,index)=>{
        const fixture=state.fixtures[index];
        const values=Object.entries(light.values||{}).map(([id,value])=>`${profileMode(fixture)?.channels.find(channel=>channel.id===id)?.name || id} ${value}`);
        const item=document.createElement("li");
        item.textContent=[fixture.name,supports(fixture,"level")?`${light.level} %`:"",supports(fixture,"color")?light.color:"",...values].filter(Boolean).join(" · ");
        return item;
      }));
      preview.hidden=false;
      return `Vorschau „${cue.name}“ · ${fadeFormat.format(cue.fade)} s Überblendung.`;
    }
  }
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
    item("start","Startseite","home",()=>{showView("start");projectLibrary?.refresh();}),
    item("overview","Übersicht","dashboard",()=>showView("overview")),
    mainItem("live","Live","play"),
    item("music","Musikshow","music",()=>showView("music")),
    item("lightkey","Lightkey","bulb",()=>showView("lightkey")),
    item("ambient","Folienfarben","slides",()=>showView("ambient")),
    subItem("stage","Bühnenansicht","stage","setup","stage-hits"),
    mainItem("setup","Programmer","faders"),
    subItem("cues","Szenen und Cue-Liste","list","setup","cues"),
    subItem("presets","Presets","palette","setup","preset-add"),
    subItem("effects","Effekte","effect","setup","effects")
  ]],
  ["Geräte und DMX",[
    mainItem("patch","Patch","patch"),
    modal("library","Gerätebibliothek","library",()=>library.open(),"library-open"),
    modal("add-fixture","Gerät hinzufügen","plus",()=>library.open({page:"add"})),
    modal("manufacturers","Hersteller","factory",()=>library.open({page:"manufacturers"})),
    item("interfaces", "DMX-Ausgabe", "plug", () => showView("outputs"), {view:"outputs"}),
    subItem("dmx-monitor","DMX-Monitor","activity","patch","monitor-universe")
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
    item("events","Veranstaltungen","calendar",()=>{showView("events");eventWorkspace.render("");},{view:"events"}),
    item("protocols","Protokolle","file",()=>openProtocols(),{view:"protocols"}),
    item("checks","Lichttechnik-Check","clipboard",()=>{showView("events");eventWorkspace.render("check");},{view:"events"}),
    item("handover","Dienstübergabe","handshake",()=>{showView("events");eventWorkspace.render("handover");},{view:"events"}),
    item("fault","Störungen","alert",()=>{showView("events");eventWorkspace.render("fault");},{view:"events"}),
    item("diagnostics","Verlauf und Meldungen","listChecks",()=>showView("notices"))
  ]],
  ["Sicherheit",[
    item("safety-guide","Sicherheitsleitfaden","shield",()=>openSafety()),
    item("incident","Notfallmodus","siren",()=>showView("incident")),
    modal("safety","Sicherheitsbeleuchtung","emergencyLamp",goToInv("safety"))
  ]],
  ["Werkzeuge",[
    item("help","Hilfe","book",()=>{showView("help");help?.refresh();}),
    item("assistant","KI-Assistent","bot",()=>showView("assistant")),
    modal("labels","Etiketteneditor","qr",()=>printCenter.open({report:"labels"})),
    modal("print","Druckzentrum","print",()=>printCenter.open()),
    item("streamdeck","Stream Deck","streamdeck",()=>{showView("streamdeck");streamDeck?.refresh();}),
    ...(window.lichtregie?.openMonitor?[item("secondary","Ausgabemonitor öffnen","monitor",()=>window.lichtregie.openMonitor())]:[])
  ]],
  ["Verwaltung",[
    item("projects","Projekte und Arbeitsplätze","projects",()=>showView("projects")),
    item("cloud","Synchronisationszentrum","cloud",()=>showView("cloud")),
    modal("accounts","Benutzer und Rechte","team",goToInv("accounts")),
    modal("history","Änderungshistorie","history",goToInv("audit")),
    mainItem("settings","Einstellungen","settings")
  ]]
];
const usesLightkey=()=>Boolean(lightkeyWorkspace?.inUse);
const openPlay=()=>usesLightkey() ? showView("lightkey",{route:"live",tab:"live"}) : showView("live",{route:"live"});
const openBuild=()=>{
  if (state.locked || appLock?.mode==="live") return openPlay();
  if (usesLightkey()) showView("lightkey",{route:"build",tab:"design"});
  else showView("setup",{route:"build"});
};
const simpleNav = [
  ["Mehr",[
    item("start","Projekte","projects",()=>{showView("start");projectLibrary?.refresh();}),
    item("live","Live","play",openPlay),
    item("build","Programmieren","faders",openBuild,{view:"setup"}),
    mainItem("patch","Patch","patch"),
    modal("add-fixture","Gerät hinzufügen","plus",()=>library.open({page:"add"})),
    subItem("stage","Bühne und Raum","stage","setup","stage-hits"),
    item("interfaces","DMX-Anschluss","plug",()=>showView("outputs"),{view:"outputs"}),
    item("help","Hilfe","book",()=>{showView("help");help?.refresh();}),
    item("incident","Notfall","siren",()=>showView("incident")),
    mainItem("settings","Einstellungen","settings")
  ]]
];
const textEntry = "input,textarea,select,[contenteditable=true],[role=textbox]";
const commands = createCommands({
  state:()=>({view, modal:Boolean(root.querySelector("dialog[open]")), learning:keyboard?.learning(),
    editing:Boolean(document.activeElement?.closest(textEntry)), interactive:Boolean(document.activeElement?.closest(`button,a,summary,${textEntry}`)),
    armed:liveKeyboardArmed, localWindow:Boolean(window.lichtregie?.platform),focused:document.hasFocus(),
    outputReady:Boolean(session && !busy),arranging:arrangingCues,incident:Boolean(incidentFrames),testing:Boolean(tester)}),
  handlers:{
    "project.save":persist,"project.copy":exportProject,
    "search.area":()=>workspace.openSearch("area"),"search.global":()=>workspace.openSearch(),
    "print.preview":openWorkspacePrint,"print.keyboard":()=>printCenter.open({report:"keyboard"}),
    "edit.new":()=>view==="setup" ? field("new-cue").click() : workspace.navigate("add-fixture"),
    "edit.undo":()=>!session && !busy && undoPatch.length ? stepPatch(undoPatch,redoPatch) : false,
    "edit.redo":()=>!session && !busy && redoPatch.length ? stepPatch(redoPatch,undoPatch) : false,
    "edit.duplicate":()=>!session && !busy && selected.size ? duplicateDevices([...selected].map(index=>state.fixtures[index].id)) : false,
    "edit.select-all":()=>{finishTest();selected=new Set(state.fixtures.map((_,index)=>index));renderSelection();},
    "workspace.live":openPlay,"workspace.setup":openBuild,"workspace.patch":()=>showView("patch"),
    "workspace.outputs":()=>showView("outputs"),"workspace.keyboard":()=>jump("settings","keyboard-settings"),
    "workspace.music":()=>showView("music"),
    "workspace.lightkey":()=>showView("lightkey"),
    "app.lock":()=>appLock?.lock(),
    "programmer.prompt":focusProgrammerCommand,
    "live.go":()=>state.cues[state.active+1] ? playCue(state.active+1) : false,
    "live.back":()=>state.active>0 ? playCue(state.active-1) : false,
    "live.pause":()=>fadePlayback ? pauseFade() : false,
    "live.stop":()=>{if (!fadePlayback) return false;stopFade();renderTransport();persist();},
    ...Object.fromEntries(Object.keys(musicCommands).map(id=>[`music.${id}`,()=>musicWorkspace.command(id)])),
    ...Object.fromEntries(Array.from({length:9},(_,i)=>[`live.scene.${i+1}`,()=>{
      const index=state.cues.findIndex(cue=>cue.tile?.shortcut===String(i+1));
      return index>=0 ? playCue(index) : false;
    }]))
  }
});

const searchAreas = {
  live:["Szenen"],setup:["Geräte","Szenen","Presets"],patch:["Geräte","Universen","Geräteprofile"],outputs:["Universen"],
  overview:["Geräte","Szenen","Inventar"],events:["Wartung"],notices:["Wartung"],settings:["Befehle"]
};
workspace = mountWorkspace(root,{navigation:nav,simpleNavigation:simpleNav,simpleShortcuts:["start","live","build","patch"],
  allow:id=>(appLock?.mode!=="live" || liveRoutes.has(id)) &&
    (!state.locked || !["build","setup","stage","patch","add-fixture","cues","presets","effects"].includes(id)),
  actions:{
    undo:()=>commands.run("edit.undo","toolbar"),redo:()=>commands.run("edit.redo","toolbar"),
    print:()=>commands.run("print.preview","toolbar"),search:()=>commands.run("search.global","toolbar"),
    add:()=>workspace.navigate("add-fixture"),
    safety:openSafety,
    protocols:id=>openProtocols({kind:"fixture",id}),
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
  getCommands:()=>commandDefinitions.filter(item=>commands.available(item.id)).map(item=>({label:item.label,detail:item.description,
    search:keyboard?.active().bindings[item.id].map(key=>shortcutLabel(key,isMac)).join(" "),
    open:()=>commands.run(item.id,"palette")})),
  find:async (_query,area)=>workspaceSearch(state,await inventory.getSnapshot().catch(()=>null),library.getProfiles(),{
    fixture:index=>{showView("setup"); select(index,{}); field("stage-hits").scrollIntoView();},
    cue:index=>{showView("setup"); editCue(state.cues[index]);},
    preset:()=>jump("setup","preset-add"),
    universe:id=>{showView("patch"); patchGrid.selectUniverse?.(id); field("monitor-universe").value = id; renderMonitor();},
    profile: profile=>library.open({profileId:profile.id,revision:profile.revision}),
    asset: assetId=>inventory.open({page:"assets",assetId}),
    maintenance: goToInv("operations","maintenance")
  }).filter(([category])=>!area || (searchAreas[area] || []).includes(category))
});
keyboard=mountKeyboardSettings(field("keyboard-settings"),{mac:isMac,onChange:disarmLiveKeyboard,onPrint:()=>commands.run("print.keyboard","toolbar"),
  editName:(name,save)=>showForm("Tastaturprofil umbenennen",[["name","Profilname",name,{required:true,maxLength:60}]],values=>save(values.name))});
function musicOutputApproved(fixture) {
  if (!inventorySnapshot || !session?.destinations.some(output=>output.universe===fixture.universe)) return false;
  const link=inventorySnapshot.links?.find(item=>item.installation===currentInstallation && item.logical===fixture.id);
  const asset=inventorySnapshot.assets?.find(item=>item.id===link?.asset);
  const record=inventorySnapshot.safety?.records?.find(item=>item.kind==="logical" && item.target===fixture.id);
  return ![link?.safety,asset?.safety,record?.effective].some(mark=>mark?.blocked || mark?.classification==="independent") &&
    !["blocked","defective","maintenance","repair","archived"].includes(asset?.status);
}
musicWorkspace=mountMusicWorkspace(field("music-desk"),{
  getState:()=>state,save:musicShow=>{state.musicShow=musicShow;invalidatePatchHistory();persist();},
  visible:()=>view==="music",platform:window.lichtregie?.platform,systemAudioCapture:window.lichtregie?.systemAudioCapture,dialog:showForm,request,
  canLive:()=>Boolean(session && !busy && !state.blackout && !tester && !incidentFrames && incidentMode==="show" &&
    workstation?.authorized && workstation.mode==="local" && inventorySnapshot),
  hasOutput:()=>Boolean(session || busy),canBlackout:()=>Boolean(session && !busy && !incidentFrames),
  blackout:()=>field("black").click(),
  emergency:()=>{musicWorkspace.stop();showView("incident");},
  approved:musicOutputApproved,beforeLive:()=>{stopFade();finishTest();liveKeyboardArmed=false;},
  calcPreview:(lights,live)=>live?{frames:session?.lastFrames}:previewUniverseLevels({...state,lights,master:100,blackout:false})
});
musicWorkspace.reload(state.musicShow);
function assertImportAllowed() {
  if (session || busy) throw Error("Beende zuerst die DMX-Ausgabe.");
}
function applyLightkeyImport(result) {
  assertImportAllowed();
  const profiles = result.profiles.map(normalizeProfile);
  const known = new Set(state.fixtures.map(fixture => fixture.id));
  const incoming = result.fixtures.filter(fixture => !known.has(fixture.id));
  if (state.fixtures.length + incoming.length > fixtureLimit) throw Error(`PGB Light verwaltet höchstens ${fixtureLimit} Geräte.`);
  const catalogue = Object.fromEntries(profiles.map(profile => [profileKey(profile.id, profile.revision), profile]));
  const universes = [...state.universes];
  for (const universe of result.universes) if (!universes.some(item => item.id === universe.id)) universes.push(normalizeUniverse(universe));
  const added = incoming.map(fixture => bindDefinition(normalizeFixture(fixture), catalogue[profileKey(fixture.profileRef.id, 1)]));
  checkFixturePatch(added, universes);
  try {
    checkFixturePatch([...state.fixtures, ...added], universes);
  } catch (error) {
    if (!window.confirm(localize("Die Lightkey-Adressen überschneiden sich mit vorhandenen Geräten:") + "\n" + error.message + "\n\n" +
        localize("Die Lightkey-Geräte stattdessen in freie virtuelle Universen legen? Du kannst sie danach im Patch zuordnen."))) throw Error("Import abgebrochen.");
    const used = new Set(universes.map(item => item.id));
    const remap = new Map();
    for (const fixture of added) {
      if (!remap.has(fixture.universe)) {
        let next = 1;
        while (used.has(next)) next += 1;
        if (next > 64) throw Error("Es sind keine freien Universen mehr vorhanden.");
        used.add(next);
        remap.set(fixture.universe, next);
        universes.push({id: next, name: `Lightkey ${fixture.universe}`, kind: "virtual"});
      }
      fixture.universe = remap.get(fixture.universe);
    }
    checkFixturePatch([...state.fixtures, ...added], universes);
  }
  invalidatePatchHistory();
  stopFade();
  Object.assign(state.catalogue, catalogue);
  state.universes = universes;
  state.fixtures.push(...added);
  // Lightkey stage drawing (texts, lines, arcs, areas, pictures) becomes part of the room plan.
  if (Array.isArray(result.overlays) && result.overlays.length) {
    const room=normalizeRoom(state.room);
    const drawn=result.overlays.map(({textScale,a,b,...item})=>{
      if (a && b) {
        // Straight line between two points: length and angle in metres, so it stays straight in any room shape.
        const ax=a.x/100*room.width, ay=a.y/100*room.depth, bx=b.x/100*room.width, by=b.y/100*room.depth;
        return objectFromMeters({kind:"line",name:item.name,color:item.color,cx:(ax+bx)/2,cy:(ay+by)/2,w:Math.max(0.05,Math.hypot(bx-ax,by-ay)),d:0.1,
          rotation:Math.round(Math.atan2(by-ay,bx-ax)*180/Math.PI)},room);
      }
      // Text size: as high as in Lightkey, but never wider than the original text box (avoids overlapping labels).
      const fitWidth=item.text ? item.width/100*room.width/(Math.max(1,item.text.length)*0.55) : Infinity;
      return normalizeObject({...item,...(textScale?{size:Math.min(5,Math.max(0.12,Math.min(textScale/100*room.depth,fitWidth)))}:{})});
    }).filter(Boolean);
    state.overlays=[...(state.overlays ?? []),...drawn].slice(0,300);
  }
  for (const _ of added) {
    state.lights.push(newLight());
    draftLights.push(newLight());
    for (const cue of allCues(state)) cue.lights.push(newLight());
  }
  patchedDevicesChanged();
  return new Set([...known, ...added.map(fixture => fixture.id)].filter(fixtureId => result.fixtures.some(fixture => fixture.id === fixtureId)));
}
lightkeyWorkspace=mountLightkeyWorkspace(field("lightkey-desk"),{
  startOutput:()=>startDmx(),
  onTabChange:updateLiveStage,
  openTouch:()=>{showView("live"); if (field("touch-panel").hidden) field("show-touch").click();},
  getState:()=>state,
  save:lightkey=>{state.lightkey=lightkey;persist();},
  assertImportAllowed,applyImport:applyLightkeyImport,
  profileMode,
  visible:()=>view==="lightkey",
  dialog:showForm,
  status,
  request,
  liveAllowed:()=>Boolean(session && !busy && !tester && !incidentFrames && incidentMode==="show" &&
    workstation?.authorized && workstation.mode==="local" && inventorySnapshot),
  reservedKey:key=>Object.values(keyboard?.active().bindings ?? {}).some(keys=>keys.includes(key))
});
const navLookup=new Map(nav.flatMap(([,items])=>items).map(entry=>[entry.id,entry]));
safetyWorkspace=mountSafetyGuide(field("safety-guide-content"),{language:uiLanguage,openLink:window.lichtregie?.openSource,
  navigate:id=>workspace.navigate(id),describe:id=>navLookup.get(id)});
// Elgato Stream Deck directly over USB: scenes, transport, master, blackout, Lightkey and emergency.
const sceneIndex=target=>state.cues.findIndex((cue,index)=>(cue.id ?? `index-${index}`)===target);
const liveRefusal=()=>!session ? "DMX-Ausgabe ist nicht gestartet." : busy ? "PGB Light ist gerade beschäftigt." :
  incidentFrames ? "Notfallmodus aktiv – Live-Bedienung gesperrt." : tester ? "Beende zuerst den Gerätetest." :
  arrangingCues ? "Beende zuerst das Anordnen der Szenen." : "";
const openHelp=topic=>{showView("help");help?.open(topic);};
streamDeck=mountStreamDeck(field("streamdeck-content"),{
  loadDriver:()=>import("./streamdeck-hid.mjs"),
  openHelp,
  getLayout:()=>state.streamDeck,
  saveLayout:layout=>{state.streamDeck=layout;persist();},
  status,
  catalog:()=>{
    const lightkey=lightkeyWorkspace?.catalog() ?? {cues:[],presets:[],pages:[]};
    return {scenes:state.cues.map((cue,index)=>[cue.id ?? `index-${index}`,cue.name,cue.tile?.color ?? null]),
      lightkeyCues:lightkey.cues,lightkeyPresets:lightkey.presets,lightkeyPages:lightkey.pages};
  },
  feedback:action=>{
    const ready=!liveRefusal();
    switch (action.type) {
      case "scene": {
        const index=sceneIndex(action.target);
        const cue=state.cues[index];
        return cue ? {label:cue.name,color:cue.tile?.color ?? null,active:Boolean(session) && state.active===index,ready} : {label:localize("Szene fehlt"),ready:false};
      }
      case "go": return {label:"GO",sub:state.cues[state.active+1]?.name ?? localize("Ende"),color:"#2f8f5b",ready:ready && Boolean(state.cues[state.active+1])};
      case "back": return {label:localize("Zurück"),sub:state.cues[state.active-1]?.name ?? "",ready:ready && state.active>0};
      case "blackout": return {label:localize(state.blackout?"Licht ein":"Licht aus"),active:state.blackout,color:"#3a3a40",ready};
      case "master-up": case "master-down": return {label:"Master",sub:`${Math.round(state.master)} %`,level:state.master/100,ready:Boolean(session) && !incidentFrames};
      case "dmx": return {label:localize(session?"DMX stoppen":"DMX starten"),active:Boolean(session),color:"#973b3d",ready:!busy};
      case "emergency": return {label:localize("Notfall"),sub:localize(incidentFrames?"AKTIV":"2 s halten"),active:Boolean(incidentFrames),ready:Boolean(session)};
      default: return lightkeyWorkspace?.feedback(action) ?? {};
    }
  },
  run:action=>{
    if (appLock?.mode==="full" && action.type!=="emergency") return localize("PGB Light ist gesperrt.");
    if (action.type.startsWith("lightkey-")) return lightkeyWorkspace?.control(action) ?? true;
    if (action.type==="dmx") { session ? stopDmx() : startDmx(); return true; }
    if (action.type==="emergency") {
      if (!session) return localize("Ohne laufende DMX-Ausgabe gibt es kein Signal zum Halten.");
      if (incidentFrames) return true;
      if (incidentPlanAvailable && inventory.getToken()) void changeApprovedOutput("activate");
      else { holdSignal(); render(); }
      showView("incident");
      return true;
    }
    if (action.type==="master-up" || action.type==="master-down") {
      if (!session || incidentFrames) return localize(liveRefusal() || "Master ist gesperrt.");
      state.master=clamp(0,Math.round(state.master+(action.type==="master-up"?10:-10)),100);
      render();persist();
      return true;
    }
    const refusal=liveRefusal();
    if (refusal) return localize(refusal);
    if (action.type==="scene") {
      const index=sceneIndex(action.target);
      if (index<0) return localize("Diese Szene existiert nicht mehr.");
      playCue(index);
      return true;
    }
    if (action.type==="go") return commands.run("live.go","streamdeck") || localize("Keine nächste Szene.");
    if (action.type==="back") return commands.run("live.back","streamdeck") || localize("Keine vorige Szene.");
    if (action.type==="blackout") { field("black").click(); return true; }
    return true;
  },
  dial:(type,amount)=>{
    if (type==="master") {
      if (!session || incidentFrames) return;
      state.master=clamp(0,Math.round(state.master+amount*2),100);
      render();
      clearTimeout(streamDeckPersist);streamDeckPersist=setTimeout(persist,600);
    } else lightkeyWorkspace?.dial(type,amount);
  },
  dialFeedback:type=>type==="master" ? {text:`${Math.round(state.master)} %`,level:state.master/100} : lightkeyWorkspace?.dialFeedback(type) ?? {text:"–",level:0}
});
help=mountHelp(field("help-content"),{navigate:id=>workspace.navigate(id),
  checks:()=>({connected:Boolean(streamDeck?.connected),armed:Boolean(streamDeck?.armed),output:Boolean(session),
    lockConfigured:Boolean(appLock?.configured),cloud:Boolean(cloudSignedIn),
    assigned:(state.streamDeck?.pages ?? []).some(page=>Object.keys(page.keys ?? {}).length>0)})});
setInterval(()=>{
  if (view!=="help") return;
  help.updateChecks();
  request("/firebase/plan",{action:"status"}).then(value=>{cloudSignedIn=value.editor;}).catch(()=>{});
},1000);
appLock=mountAppLock({root,request,status,toolbar:root.querySelector(".pgb-toolbar"),settingsHost:field("settings"),
  onEmergency:async()=>{
    if (!session) {status("Ohne laufende DMX-Ausgabe gibt es kein Signal zum Halten.","warning");return;}
    if (incidentFrames) return;
    if (!await confirmHold()) return;
    holdSignal();render();
  },
  onChange:lock=>{
    if (lock.openSettings) {showView("settings");field("settings").querySelector(".pgb-lock-settings")?.scrollIntoView({block:"start"});return;}
    const mode=lock.locked ? lock.mode : "off";
    lightkeyWorkspace?.appLock(mode!=="off" || state.locked===true);
    workspace.refreshNavigation();
    if (mode==="live" && !liveViews.has(view)) showView("live");
    for (const dialog of root.querySelectorAll("dialog[open]")) if (mode!=="off") dialog.close();
    render();
  }});
installEyedroppers(document);
ambient=createAmbient({host:field("ambient"),request,getState:()=>state,status,
  onTiming:timing=>{
    const note = field("regie-timing");
    note.hidden = !timing;
    note.dataset.state = timing?.tone ?? "";
    const value = timing ? "GottesdienstRegie · "+localize(timing.text) : "";
    if (note.textContent !== value) note.textContent = value;
    note.title = value;
  },
  record:message=>recordHistory(message,{level:"change",area:"Folienfarben"})});
mountTouchPanel(field("show-touch"),field("touch-panel"),{
  request,
  snapshot:()=>{
    const groups = [...new Set(state.fixtures.flatMap(fixture=>fixture.groups))].sort();
    const lightkeyLive = lightkeyWorkspace.live;
    const cues = lightkeyLive ? lightkeyWorkspace.touchCues() : state.cues.map(({id,name,revision},index)=>({id,name,revision,active:state.active===index}));
    return {
      session:session ? `${session.id}:${state.showId}:${lightkeyLive ? "lightkey" : state.cueListId}` : null,
      ready:Boolean(session && !busy && !state.blackout && !tester && !incidentFrames && incidentMode==="show" &&
        workstation?.mode==="local" && workstation.authorized && !appLock?.locked && !arrangingCues),
      cues,
      faders:[{id:"master",name:"Grand Master",value:Math.round(state.master)}, ...groups.slice(0,63).map(group=>({
        id:"group:"+group,name:group,value:mixer.mix.levels.get(group) ?? 100
      }))],
      active:cues.filter(cue=>cue.active).map(cue=>cue.id)
    };
  },
  apply:command=>{
    if (command.kind==="cue") {
      if (command.id.startsWith("lk:")) lightkeyWorkspace.playTouchCue(command.id);
      else playCue(state.cues.findIndex(cue=>cue.id===command.id));
    }
    if (command.kind==="fader" && command.id==="master") {
      state.master = command.value;
      renderTransport();
      persist();
    } else if (command.kind==="fader") mixer.setLevel(command.id.slice(6),command.value);
  },
  onError:message=>status(message,"error")
});
field("user-name").value=userName();
field("user-name").addEventListener("change",event=>{
  setUserName(event.currentTarget.value);
  status(userName()?`Name gespeichert: ${userName()}`:"Name entfernt.");
});
if (!userName() && window.lichtregie?.systemUserName) window.lichtregie.systemUserName().then(name=>{
  if (name && !userName()) { setUserName(name); field("user-name").value=name; }
}).catch(()=>{});
field("language").value=uiLanguage;
// The language is changed only here in the settings; it takes effect after a restart.
field("language").addEventListener("change",async event=>{
  const control=event.currentTarget;
  if (control.value===uiLanguage) return;
  if (session || busy) {
    control.value=uiLanguage;
    field("language-status").textContent=localize("Beende die DMX-Ausgabe vor dem Sprachwechsel.");
    return;
  }
  const next=control.value;
  const english=next==="en";
  const ok=window.confirm(english?"PGB Light restarts to change the language. Your project is saved first. Restart now?":
    "PGB Light wird für den Sprachwechsel neu gestartet. Dein Projekt wird vorher gespeichert. Jetzt neu starten?");
  if (!ok) { control.value=uiLanguage; return; }
  try {
    await remoteWorkspace.flush();
    saveLanguage(next);
    if (window.lichtregie?.relaunch) {
      await window.pgbFlushShow?.();
      if (await window.lichtregie.relaunch()) return;
    }
    location.reload();
  } catch(error) {
    control.value=uiLanguage;
    field("language-status").textContent=localize(error.message);
  }
});
remoteWorkspace=mountRemoteWorkspace(field("remote-workspace"),{
  request, localAuthorization:window.lichtregie?.authorizeLocalWorkspace,
  emptyProject:()=>ensureShowIds(defaults()),applyRelease:applyApprovedRelease,
  getProject:localProjectWithInventory,getWorking:()=>draftDirty?{lights:draftLights,dirty:true,
    name:nameInput.value,fade:fadeInput.valueAsNumber,cue:editingCue?.id}:null,
  activate:(project,working)=>{
    invalidatePatchHistory();
    const record=project ? restoreProject(project) : defaults();
    reloadProject(record,false);
    if (working?.dirty && Array.isArray(working.lights) && working.lights.length===state.fixtures.length) {
      draftLights=cloneLook(working.lights);
      draftDirty=true;
      editingCue=state.cues.find(cue=>cue.id===working.cue) || null;
      nameInput.value=working.name || "";
      fadeInput.value=String(working.fade ?? 1.5);
      renderSelection();
    }
  },
  onStatus:({workstation:next,current,saving,problem,description})=>{
    const changed=workstation?.mode!==next?.mode || workstation?.authorized!==next?.authorized;
    workstation=next;
    field("mode-banner").hidden=next?.mode!=="remote";
    field("mode-banner-leave").hidden=Boolean(next?.remoteOnly);
    field("workstation-status").textContent=description;
    field("simulation-controls").hidden=next?.mode!=="remote";
    if (next?.mode==="remote") {
      field("project-save-state").textContent=problem?"Speicherung fehlgeschlagen":saving?"Speicherung ausstehend":current?"Lokal gespeichert":"Kein Offline-Projekt";
      field("project-save-state").dataset.error=String(Boolean(problem));
    } else if (changed) {
      const local=readLocal();
      if (local) reloadProject(ensureShowIds(local),false);
    }
    if (changed) renderDmx();
  }
});
// When PGB Light quits: switch on the end scene / the Lightkey cues marked "Beim Beenden aktivieren"
// and keep sending for the fade (at most 1.5 s), then save.
async function shutdownLight() {
  if (dailyTestRun) endDailyTest("interrupted",{reason:"PGB Light wurde geschlossen."});
  if (!session || incidentFrames) return;
  let fade = -1;
  try { fade = lightkeyWorkspace?.shutdown() ?? -1; } catch {}
  const endScene = state.cues.findIndex(cue => cue.shutdown);
  if (endScene >= 0) {
    state.blackout = false;
    playCue(endScene);
    fade = Math.max(fade, state.cues[endScene].fade);
  }
  if (fade < 0) return;
  await new Promise(resolve => setTimeout(resolve, Math.min(1500, Math.max(250, fade * 1000 + 150))));
  await transmit().catch(() => {});
}
Object.defineProperty(window,"pgbFlushShow",{value:async()=>{
  await shutdownLight().catch(()=>{});
  await Promise.all([dailyHistory.flush(),remoteWorkspace.flush()]);
}});
void remoteWorkspace.initialize().catch(error=>status(error.message,"error"));
field("preview-draft").addEventListener("click",()=>{stopSimulation();simulateDraft=true;renderPreview(draftLights);});
field("preview-play").addEventListener("click",playSimulation);
field("preview-stop").addEventListener("click",()=>{stopSimulation();renderStageOutput();});
form.addEventListener("input",()=>{if (workstation?.mode==="remote") remoteWorkspace.schedule();});
window.lichtregie?.onCommand?.(id=>{
  const nativeEdit=new Map([["edit.undo","undo"],["edit.redo","redo"],["edit.select-all","selectAll"]]).get(id);
  if (nativeEdit && document.activeElement?.closest(textEntry)) document.execCommand(nativeEdit);
  else commands.run(id,"menu");
});
field("live-keyboard").addEventListener("click",event=>{
  if (!event.isTrusted || !session || busy || incidentFrames || view!=="live" || arrangingCues || tester || !window.lichtregie?.platform) return;
  liveKeyboardArmed=!liveKeyboardArmed;
  renderTransport();
  if (liveKeyboardArmed) root.querySelector("main").focus({preventScroll:true});
});
window.addEventListener("blur",disarmLiveKeyboard);
document.addEventListener("visibilitychange",()=>{ if (document.hidden) disarmLiveKeyboard(); });
const programmerEntry=field("programmer-entry");
programmerEntry.title="Alt + Pfeiltaste ruft zuvor ausgeführte Befehle ab.";
const commandHistory=[];
let commandCursor=0;
field("programmer-examples").replaceChildren(...programmerExamples.map(example=>new Option(example)));
field("programmer-input").addEventListener("submit",async event=>{
  event.preventDefault();
  if (!programmerEntry.value.trim()) return;
  try {
    const result=runProgrammerCommand(programmerEntry.value.trim());
    field("programmer-result").textContent=result instanceof Promise ? await result : result;
    if (commandHistory.at(-1)!==programmerEntry.value) commandHistory.push(programmerEntry.value);
    if (commandHistory.length>32) commandHistory.shift();
    commandCursor=commandHistory.length;
    programmerEntry.value="";
  } catch(error) { field("programmer-result").textContent=error.message; }
});
programmerEntry.addEventListener("keydown",event=>{
  if (event.isComposing || !commandHistory.length || !event.altKey || !["ArrowUp","ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  commandCursor=clamp(0,commandCursor+(event.key==="ArrowUp"?-1:1),commandHistory.length);
  programmerEntry.value=commandHistory[commandCursor] || "";
});
const accent = field("accent");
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
  "hardware-usb":"plug", "hardware-print":"print", "stop-fade":"stop",
  "layout-cues":"patch", "empty-icon":"play", "empty-setup":"faders", "live-add-cue":"plus", "live-output-settings":"plug"
})) attachIcon(field(control), icon);
for (const label of root.querySelectorAll("[data-dmx-path-icon]")) attachIcon(label, label.dataset.dmxPathIcon);
field("hardware-usb").addEventListener("click", () => showView("outputs"));
field("live-output-settings").addEventListener("click", () => showView("outputs"));
field("hardware-print").addEventListener("click", () => printCenter.open({report:"calibration"}));
field("stage-edit").addEventListener("click", () => { setStageMode("2d"); setPlanEditing(true); status("Raum und Bühnenobjekte bearbeitest du jetzt direkt in der 2D- oder 3D-Ansicht."); });
field("test-device").addEventListener("click", toggleTest);
field("test-apply").addEventListener("click", setRawTestValue);
field("test-reset").addEventListener("click", async () => {
  const test = tester;
  if (!test || !await ask("Die dokumentierten Standardwerte können Position und Lichtfarbe ändern. Werte senden?") || tester !== test) return;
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
  try { await restoreBackup(await file.text()); } catch (error) { field("project-status").textContent = error.message; }
  finally { event.target.value = ""; }
});
field("project-restore").addEventListener("click", async () => {
  try {
    const saved = window.localStorage.getItem(backupKey);
    if (!saved) throw Error("Es liegt noch keine automatische Projektsicherung vor.");
    await restoreBackup(saved);
  } catch (error) {
    field("project-status").textContent = error.message;
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && tester) {
    finishTest();
    render();
  }
  if (event.repeat && ["Enter"," "].includes(event.key) && event.target.closest?.("[data-go],[data-back],[data-black],[data-scene-index],[data-additional-incident]")) {
    event.preventDefault();return;
  }
  if (event.repeat || event.defaultPrevented || !event.isTrusted) return;
  const shortcut=keyboardShortcut(event,isMac);
  if (!shortcut) return;
  const target=Object.entries(keyboard.active().bindings).find(([,keys])=>keys.includes(shortcut));
  if (shortcut === "F1" && !target && !keyboard.learning() && !appLock?.locked && view !== "help" && !root.querySelector("dialog[open]")) {
    const helpChapter = {start:"start",overview:"arbeitsplatz",live:"live",setup:"programmer",patch:"patch",outputs:"ausgabe",
      lightkey:"lightkey",ambient:"ambient",music:"musik",protocols:"protokolle",events:"veranstaltungen",settings:"desktop",
      projects:"projekte",cloud:"cloud",streamdeck:"streamdeck-connect",assistant:"assistent",notices:"stoerungen",
      incident:"sicherheit","safety-guide":"sicherheit",stage:"raum",cues:"szenen",presets:"szenen",effects:"szenen"};
    const activeRoute = field("workspace-nav").querySelector('[aria-current="page"]')?.dataset.route;
    event.preventDefault();
    openHelp(helpChapter[activeRoute] ?? helpChapter[view] ?? "start");
    return;
  }
  try { if (target && commands.run(target[0],"keyboard")) event.preventDefault(); }
  catch(error) {status(error.message,"error");}
});
function setNavMode(mode) {
  root.dataset.navMode=mode;
  workspace.setSimple(mode!=="all");
  const cueFormSlot = field(mode==="all" ? "scene-form-slot" : "quick-scene-form");
  if (form.parentElement!==cueFormSlot) cueFormSlot.append(form);
  updateLiveStage();
  if (field("pro-view")) field("pro-view").checked=mode==="all";
  try { localStorage.setItem("pgb-light-nav-mode",mode); } catch {}
}
field("mode-banner-leave").addEventListener("click",()=>remoteWorkspace?.leaveRemote());
field("pro-view")?.addEventListener("change",event=>{
  setNavMode(event.currentTarget.checked?"all":"simple");
  status(event.currentTarget.checked?"Profi-Ansicht eingeschaltet: alle Bereiche sichtbar.":"Einfache Ansicht eingeschaltet.");
});
try { setNavMode(localStorage.getItem("pgb-light-nav-mode")==="all" ? "all" : "simple"); } catch { setNavMode("simple"); }

// Geräteplan views: flat plan (editable), 2D top view and 3D view with beams.
const legacyTypes={dimmer:"halogen",dimmerRgb:"led-par",rgb:"led-par",rgbw:"led-par",movingHead:"moving-head"};
var planEditing=false;
var stageView=createStageView(field("stage-view"),{editable:()=>planEditing,
  onSelect:(key,keys)=>{roomSelection=key;roomKeys=keys;scheduleStageView();renderRoomInspector();},
  onChange:(key,values)=>applyRoomChange(key,values),
  onMove:moves=>applyRoomMoves(moves),
  onKey:(event,key)=>roomKey(event,key)});
var roomSelection=null;
// All selected plan items; only used while it contains the primary selection above.
var roomKeys=[];
const selectedKeys=()=>roomKeys.length>1 && roomKeys.includes(roomSelection) ? roomKeys : roomSelection ? [roomSelection] : [];
var stageMode="plan";
var stageViewFrame=0;
var stageViewSignature="";
function stageViewFixtures() {
  return state.fixtures.map(fixture=>({id:fixture.id,name:fixture.name,short:fixture.shortName || fixture.number || "",x:fixture.x,y:fixture.y,
    rotation:fixture.rotation || 0,z:fixture.z,aim:fixture.aim,mount:fixture.mount,type:stageType(fixture),address:stageAddress(fixture),
    ...(({angle,length,segments})=>({angle,length,segments}))(fixtureOptics(fixture,stageType(fixture)))}));
}
// The built-in profile key is "moving"; "movingHead" stays for older projects.
function stageType(fixture) {
  return fixture.definition?.type || (fixture.profile==="moving" && !fixture.profileRef ? "moving-head" : legacyTypes[fixture.profile]) || "led-par";
}
function stageAddress(fixture) {
  const start=fixture.start ?? fixture.channels?.find(Number.isInteger);
  return Number.isInteger(start) ? `U${fixture.universe}.${start}` : "";
}
// Adds the head position in degrees (16 bit) for every moving head to the output of the plan views.
function withHeads(outputs,frameFor) {
  return new Map(state.fixtures.map(fixture=>{
    const output=outputs.get(fixture.id);
    if (!output) return [fixture.id,output];
    const frame=frameFor(fixture);
    const head=headReading(fixture,frame);
    return [fixture.id,{...output,...frameDetails(fixture,frame),...(head ? {head} : {})}];
  }).filter(([,output])=>output));
}
// Aiming points: planning only. Values reach the lights through a position preset in the programmer.
var aimChoice={target:null,fixtures:new Set()};
function aimPosition(fixture) {
  const room=normalizeRoom(state.room);
  return [fixture.x/100*room.width,fixtureHeight({...fixture,type:stageType(fixture)},room,state.overlays),fixture.y/100*room.depth];
}
function aimResult(fixture,target) {
  const room=normalizeRoom(state.room);
  return aimFixture(fixture,aimPosition(fixture),[target.x/100*room.width,target.z,target.y/100*room.depth]);
}
function aimRows(target) {
  return state.fixtures.filter(fixture=>{
    const axes=movementAxes(fixture);
    return isMovingHead(stageType(fixture)) || (axes.pan && axes.tilt);
  }).map(fixture=>({fixture,result:aimResult(fixture,target)}));
}
// Several selected heads: every head gets its own point (one point, mirrored or as a fan).
var groupAim={mode:"point",target:null,side:"left",spread:4,crossed:false};
const canMove=fixture=>{const axes=movementAxes(fixture);return isMovingHead(stageType(fixture)) || Boolean(axes.pan && axes.tilt);};
function groupAimRows() {
  const heads=selectedKeys().length<2 ? [] : selectedKeys().map(key=>state.fixtures.find(fixture=>`f:${fixture.id}`===key)).filter(fixture=>fixture && canMove(fixture));
  if (heads.length<2) return null;
  const targets=state.aimTargets ?? [];
  const target=targets.find(item=>item.id===groupAim.target) ?? targets[0];
  if (!target) return {heads,target:null,rows:[]};
  groupAim.target=target.id;
  const room=normalizeRoom(state.room);
  const points=groupPoints(heads.map(fixture=>({id:fixture.id,position:aimPosition(fixture)})),{...groupAim,target:[target.x/100*room.width,target.z,target.y/100*room.depth]});
  return {heads,target,rows:heads.map(fixture=>({fixture,point:points.get(fixture.id),result:aimFixture(fixture,aimPosition(fixture),points.get(fixture.id))}))};
}
const selectedTarget=()=>state.aimTargets?.find(item=>`t:${item.id}`===roomSelection) ?? null;
function stageViewOutputs() {
  const live=[...stageOutputs.values()].some(item=>item.live);
  if (live) return {outputs:withHeads(stageOutputs,fixture=>workstation?.mode==="remote" && !previewSkipped.has(fixture.id) ?
    previewFrames?.[fixture.universe] : session?.destinations.some(output=>output.universe===fixture.universe) ? session.lastFrames[fixture.universe] : null),
  note:"Zeigt die laufende DMX-Ausgabe."};
  // Without DMX output: show what the programmer / current scene would send.
  try {
    const {frames}=previewUniverseLevels({...state,lights:draftLights,master:state.master,blackout:false},0);
    const outputs=new Map();
    state.fixtures.forEach(fixture=>{
      const frame=frames[fixture.universe];
      if (!frame) return;
      const mode=profileMode(fixture);
      let color=[0,0,0];let level=0;let pan;let tilt;
      if (mode) {
        const readings=mode.channels.map(channel=>({...channel,value:frame[fixture.start+channel.number-2] ?? 0}));
        color=["red","green","blue"].map(key=>Math.max(0,...readings.filter(channel=>channel.function===key).map(channel=>channel.value)));
        const white=Math.max(0,...readings.filter(channel=>channel.function==="white").map(channel=>channel.value));
        if (white) color=color.map(value=>Math.min(255,value+white));
        const dimmers=readings.filter(channel=>channel.function==="dimmer");
        level=dimmers.length ? Math.max(...dimmers.map(channel=>channel.value)) : Math.max(...color,0);
        const axis=key=>{const channel=readings.find(item=>item.function===key);return channel?channel.value/255:undefined;};
        pan=axis("pan");tilt=axis("tilt");
      } else {
        const [dimmer,red,green,blue]=fixture.channels;
        color=[red,green,blue].map(address=>address ? frame[address-1] ?? 0 : 0);
        level=dimmer ? frame[dimmer-1] ?? 0 : Math.max(...color);
      }
      outputs.set(fixture.id,{color,level:level/255,pan,tilt});
    });
    return {outputs:withHeads(outputs,fixture=>frames[fixture.universe]),note:"Vorschau aus dem Programmer – DMX-Ausgabe ist aus."};
  } catch {
    return {outputs:new Map(),note:"Keine Vorschau möglich. Starte die DMX-Ausgabe, um die Lichtstimmung zu sehen."};
  }
}
function scheduleStageView() {
  if (!stageView || stageMode==="plan" || stageViewFrame) return;
  stageViewFrame=requestAnimationFrame(()=>{
    stageViewFrame=0;
    if (stageMode==="plan" || field("setup").hidden) return;
    const fixtures=stageViewFixtures();
    const {outputs,note}=stageViewOutputs();
    const targets=state.aimTargets ?? [];
    const target=selectedTarget();
    const group=planEditing ? groupAimRows() : null;
    const aims=target ? aimRows(target).map(({fixture,result})=>({fixture:fixture.id,target:target.id,ok:result.ok})) :
      (group?.rows ?? []).map(({fixture,point,result})=>({fixture:fixture.id,target:group.target.id,ok:result.ok,...(result.ok ? {head:{pan:result.pan,tilt:result.tilt}} : {}),
        to:{x:point[0]/normalizeRoom(state.room).width*100,y:point[2]/normalizeRoom(state.room).depth*100}}));
    const options={addresses:field("aim-addresses").checked,grid:planView.grid,snap:planView.snap,layers:planView.layers,frame:planFrame,edit:planEditing};
    const selection=selectedKeys();
    const signature=JSON.stringify([fixtures,state.overlays,state.room,roomSelection,selection,[...outputs],targets,aims,options]);
    if (field("stage-view-note").textContent!==note) field("stage-view-note").textContent=note;
    if (signature===stageViewSignature) return;
    stageViewSignature=signature;
    stageView.update({room:state.room,fixtures,overlays:state.overlays,outputs,targets,aims,options,selected:roomSelection,selection:selection.length>1 ? selection : []});
    renderRoomInspector();
  });
}
function setStageMode(mode) {
  stageMode=mode;
  for (const control of document.querySelectorAll("[data-stage-mode]")) control.setAttribute("aria-pressed",String(control.dataset.stageMode===mode));
  const plan=mode==="plan";
  if (!plan && layoutMode) setLayoutMode(false);
  document.querySelector(".pgb-stage-scroll").hidden=!plan;
  field("stage-view-wrap").hidden=plan;
  field("stage-layout").disabled=!plan;
  field("stage-zoom").disabled=!plan;
  stageViewSignature="";
  if (field("room-cameras")) field("room-cameras").hidden=mode!=="3d";
  for (const node of document.querySelectorAll("[data-plan-2d]")) node.hidden=mode!=="2d";
  void stageView.setMode(plan ? null : mode).then(scheduleStageView);
  try { localStorage.setItem("pgb-light-stage-mode",mode); } catch {}
}
for (const control of document.querySelectorAll("[data-stage-mode]")) control.addEventListener("click",()=>setStageMode(control.dataset.stageMode));
try { const saved=localStorage.getItem("pgb-light-stage-mode"); if (["2d","front","3d"].includes(saved)) setStageMode(saved); } catch {}

// Plan editor: view settings of this computer (grid, snapping, layers) and the editing mode.
const planViewKey="pgb-light-plan-view";
var planView=normalizePlanView((()=>{try{return JSON.parse(localStorage.getItem(planViewKey));}catch{return null;}})());
var planFrame=false;
function savePlanView() {
  try { localStorage.setItem(planViewKey,JSON.stringify(planView)); } catch {}
  scheduleStageView();
}
function setPlanEditing(editing) {
  if (editing && state.locked) return status("Dieses Projekt ist schreibgeschützt.","warning");
  planEditing=editing;
  if (!editing) { roomSelection=null; setPlanFrame(false); }
  field("plan-edit").setAttribute("aria-pressed",String(editing));
  field("plan-edit").textContent=editing ? "Bearbeiten beenden" : "Plan bearbeiten";
  field("plan-tools").hidden=!editing;
  field("stage-view-wrap").classList.toggle("is-viewing",!editing);
  field("stage-view").classList.toggle("is-viewing",!editing);
  stageViewSignature="";
  scheduleStageView();
  renderRoomInspector();
}
function setPlanFrame(active) {
  planFrame=active;
  field("plan-frame").setAttribute("aria-pressed",String(active));
  field("stage-view").classList.toggle("is-framing",active);
  scheduleStageView();
}
function renderPlanLayers() {
  field("plan-layer-list").replaceChildren(...planLayers.map(({id,label})=>{
    const row=document.createElement("div");
    row.className="pgb-plan-layer";
    row.append(Object.assign(document.createElement("strong"),{textContent:label}));
    for (const [key,text,invert] of [["hidden","Sichtbar",true],["locked","Gesperrt",false]]) {
      const wrap=document.createElement("label");
      const box=Object.assign(document.createElement("input"),{type:"checkbox",checked:Boolean(planView.layers[id]?.[key])!==invert});
      box.setAttribute("aria-label",`${localize(label)}: ${localize(text)}`);
      box.addEventListener("change",()=>{
        planView=normalizePlanView({...planView,layers:{...planView.layers,[id]:{...planView.layers[id],[key]:box.checked!==invert}}});
        // Hidden and locked items cannot stay selected.
        const keys=selectedKeys().filter(item=>{const layer=planView.layers[layerOf(item,state.overlays)];return !layer?.hidden && !layer?.locked;});
        roomSelection=keys.at(-1) ?? null;
        roomKeys=keys;
        savePlanView();
        renderRoomInspector();
      });
      wrap.append(box,document.createTextNode(text));
      row.append(wrap);
    }
    return row;
  }));
}
renderPlanLayers();
field("plan-grid").value=String(planView.grid);
field("plan-snap").checked=planView.snap;
field("plan-grid").addEventListener("change",event=>{planView=normalizePlanView({...planView,grid:gridSteps.find(step=>String(step)===event.currentTarget.value)});savePlanView();});
field("plan-snap").addEventListener("change",event=>{planView=normalizePlanView({...planView,snap:event.currentTarget.checked});savePlanView();});
field("plan-frame").addEventListener("click",()=>setPlanFrame(!planFrame));
field("plan-edit").addEventListener("click",()=>setPlanEditing(!planEditing));
// Room editor: realistic room in metres (size, walls, platforms, trusses, pews …) edited in 2D and 3D.
const roomEditable=()=>!state.locked && workstation?.mode!=="remote" ? true : workstation?.mode==="remote";
const fmt=value=>Math.round(value*100)/100;
// Undo/redo for the room editor (room size, objects, fixture positions).
var roomUndo=[];
var roomRedo=[];
/** A different project is open: selection and undo steps of the previous plan no longer apply. */
function resetPlanEditor() {
  if (!roomUndo) return;
  roomUndo.length=0;
  roomRedo.length=0;
  roomKeys=[];
  setPlanEditing(false);
  updateRoomUndo();
}
function roomSnapshot() {
  return JSON.stringify({room:state.room,overlays:state.overlays,aimTargets:state.aimTargets,fixtures:state.fixtures.map(item=>({id:item.id,x:item.x,y:item.y,z:item.z,aim:item.aim,rotation:item.rotation,mount:item.mount}))});
}
function rememberRoom() {
  const snapshot=roomSnapshot();
  if (roomUndo.at(-1)!==snapshot) roomUndo.push(snapshot);
  if (roomUndo.length>100) roomUndo.shift();
  roomRedo.length=0;
  updateRoomUndo();
}
function restoreRoom(snapshot) {
  const data=JSON.parse(snapshot);
  // Object keys are positions in the list; after adding or deleting they would point elsewhere.
  if (data.overlays.length!==state.overlays.length) { roomKeys=[]; if (roomSelection?.startsWith("o:")) roomSelection=null; }
  state.room=data.room;
  state.overlays=data.overlays;
  if (data.aimTargets?.length) state.aimTargets=data.aimTargets; else delete state.aimTargets;
  for (const saved of data.fixtures) {
    const fixture=state.fixtures.find(item=>item.id===saved.id);
    if (!fixture) continue;
    fixture.x=saved.x; fixture.y=saved.y;
    for (const key of ["z","aim","rotation","mount"]) if (saved[key]===undefined) delete fixture[key]; else fixture[key]=saved[key];
  }
  if (roomSelection?.startsWith("o:") && !state.overlays[Number(roomSelection.slice(2))]) roomSelection=null;
  if (roomSelection?.startsWith("t:") && !selectedTarget()) roomSelection=null;
  stageViewSignature="";
  patchedDevicesChanged();
  scheduleStageView();
  updateRoomUndo();
}
function undoRoom(redo=false) {
  if (state.locked) return;
  const from=redo?roomRedo:roomUndo;
  const to=redo?roomUndo:roomRedo;
  const snapshot=from.pop();
  if (!snapshot) return;
  to.push(roomSnapshot());
  restoreRoom(snapshot);
  status(redo?"Raumänderung wiederholt.":"Raumänderung rückgängig gemacht.");
}
function updateRoomUndo() {
  if (field("room-undo")) field("room-undo").disabled=!roomUndo.length || Boolean(state.locked);
  if (field("room-redo")) field("room-redo").disabled=!roomRedo.length || Boolean(state.locked);
}
function roomChanged() {
  stageViewSignature="";
  patchedDevicesChanged();
  scheduleStageView();
}
function applyRoomChange(key,values) {
  if (state.locked) { status("Dieses Projekt ist schreibgeschützt.","warning"); stageViewSignature=""; scheduleStageView(); return; }
  rememberRoom();
  changeRoomItem(key,values);
  roomChanged();
}
/** Moves several items as one undo step. moves: [{key, cx, cy}] in metres. */
function applyRoomMoves(moves) {
  if (!moves.length) return;
  if (state.locked) { status("Dieses Projekt ist schreibgeschützt.","warning"); stageViewSignature=""; scheduleStageView(); return; }
  rememberRoom();
  for (const {key,...values} of moves) changeRoomItem(key,values);
  roomChanged();
}
/** Position data of the selected items that may be moved. */
function movableItems() {
  return selectedKeys().map(key=>({...stageView.itemMeters(key),key})).filter(item=>!item.locked);
}
function changeRoomItem(key,values) {
  const room=normalizeRoom(state.room);
  if (key.startsWith("o:")) {
    const index=Number(key.slice(2));
    const item=state.overlays[index];
    if (!item) return;
    const changed=objectFromMeters({...objectMeters(item,room),...values},room);
    if (changed) state.overlays[index]={...changed,...(item.z!==undefined?{z:item.z}:{}),...(item.h!==undefined?{h:item.h}:{}),...(values.z!==undefined?{z:values.z}:{}),...(values.h!==undefined?{h:values.h}:{})};
    if (values.z===null) delete state.overlays[index].z;
    if (values.h===null) delete state.overlays[index].h;
  } else if (key.startsWith("t:")) {
    const target=state.aimTargets?.find(item=>`t:${item.id}`===key);
    if (!target) return;
    const percent=(value,size)=>Math.round(Math.min(100,Math.max(0,value/size*100))*1000)/1000;
    if (Number.isFinite(values.cx)) target.x=percent(values.cx,room.width);
    if (Number.isFinite(values.cy)) target.y=percent(values.cy,room.depth);
    if (Number.isFinite(values.z)) target.z=Math.round(Math.min(60,Math.max(0,values.z))*100)/100;
    if (values.name) target.name=values.name;
  } else {
    const fixture=state.fixtures.find(item=>`f:${item.id}`===key);
    if (!fixture) return;
    if (values.mount) {
      const mount=normalizeMount({...fixture.mount,...values.mount});
      if (mount) fixture.mount=mount; else delete fixture.mount;
    }
    if (values.cx!==undefined) fixture.x=Math.round(Math.min(100,Math.max(0,values.cx/room.width*100))*1000)/1000;
    if (values.cy!==undefined) fixture.y=Math.round(Math.min(100,Math.max(0,values.cy/room.depth*100))*1000)/1000;
    for (const field of ["z","aim","rotation"]) if (values[field]!==undefined) {
      if (values[field]===null || !Number.isFinite(values[field])) delete fixture[field]; else fixture[field]=values[field];
    }
  }
}
function roomKey(event,key) {
  if (state.locked || !planEditing || event.target.closest("input,select,textarea")) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="a") { event.preventDefault(); stageView.selectAll(); return; }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="z") { event.preventDefault(); undoRoom(event.shiftKey); return; }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="y") { event.preventDefault(); undoRoom(true); return; }
  if (!key) return;
  const keys=selectedKeys();
  if (keys.length>1 && ["Delete","Backspace"].includes(event.key)) { event.preventDefault(); removeSelection(); return; }
  if (event.key==="Escape") { roomSelection=null; stageView.select(null); renderRoomInspector(); return; }
  if ((event.key==="Delete" || event.key==="Backspace") && key.startsWith("t:")) { event.preventDefault(); removeAimTarget(key.slice(2)); return; }
  if ((event.key==="Delete" || event.key==="Backspace") && key.startsWith("o:")) { event.preventDefault(); removeRoomObject(Number(key.slice(2))); return; }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="d" && key.startsWith("o:")) { event.preventDefault(); duplicateRoomObject(Number(key.slice(2))); return; }
  const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  if (!moves[event.key]) return;
  event.preventDefault();
  const step=event.shiftKey ? 1 : 0.1;
  if (keys.length>1 && stageMode!=="front") {
    const items=movableItems();
    const [dx,dy]=clampMove(items,moves[event.key][0]*step,moves[event.key][1]*step,normalizeRoom(state.room));
    applyRoomMoves(items.map(item=>({key:item.key,cx:item.cx+dx,cy:item.cy+dy})));
    return;
  }
  const room=normalizeRoom(state.room);
  const current=key.startsWith("o:") ? objectMeters(state.overlays[Number(key.slice(2))],room)
    : (fixture=>({cx:fixture.x/100*room.width,cy:fixture.y/100*room.depth}))(state.aimTargets?.find(item=>`t:${item.id}`===key) ?? state.fixtures.find(item=>`f:${item.id}`===key));
  if (stageMode==="front" && moves[event.key][1]) {
    if (key.startsWith("o:")) return;
    const height=key.startsWith("t:") ? selectedTarget().z : aimPosition(state.fixtures.find(item=>`f:${item.id}`===key))[1];
    applyRoomChange(key,{z:Math.max(.05,fmt(height-moves[event.key][1]*step))});
    return;
  }
  applyRoomChange(key,{cx:fmt(current.cx+moves[event.key][0]*step),cy:fmt(current.cy+moves[event.key][1]*step)});
}
function addRoomObject(kind) {
  if (state.locked) return status("Dieses Projekt ist schreibgeschützt.","warning");
  if (state.overlays.length>=300) return status("Es sind bereits 300 Raumobjekte vorhanden.","warning");
  if (!planEditing) setPlanEditing(true);
  const room=normalizeRoom(state.room);
  // New objects are placed slightly apart so they do not hide each other.
  const step=state.overlays.length%6;
  const item=createObject(kind,room,[room.width/2+(step-2.5)*Math.min(1,room.width/12),room.depth/2+(step%3-1)*Math.min(1,room.depth/12)]);
  if (!item) return;
  if (item.name) item.name=localize(item.name);
  rememberRoom();
  state.overlays.push(item);
  recordHistory(`Raumobjekt hinzugefügt: ${objectKinds[kind].label}`,{level:"change",area:"Raum"});
  roomSelection=`o:${state.overlays.length-1}`;
  roomChanged();
}
function drawInterfaceRoute() {
  if (state.locked) return status("Lege zuerst eine bearbeitbare Kopie des Projekts an.","warning");
  const route = interfaceRouteObjects(normalizeRoom(state.room));
  if (state.overlays.length + route.length > 300) return status("Für den Signalweg ist kein Platz für weitere Raumobjekte verfügbar.","warning");
  rememberRoom();
  roomSelection = `o:${state.overlays.length}`;
  state.overlays.push(...route);
  showView("setup");
  setStageMode("2d");
  setPlanEditing(true);
  roomSelection = `o:${state.overlays.length - route.length}`;
  roomKeys = route.map((_,index)=>`o:${state.overlays.length - route.length + index}`);
  roomChanged();
  status("EUROLITE-Signalweg eingezeichnet. Positionen und Kabel kannst du im Plan bearbeiten.");
}
field("dmx-draw-route").addEventListener("click",drawInterfaceRoute);
field("dmx-route-to-plan").addEventListener("click",drawInterfaceRoute);
function duplicateRoomObject(index) {
  const room=normalizeRoom(state.room);
  const item=state.overlays[index];
  const m=objectMeters(item,room);
  const copy=objectFromMeters({...m,cx:m.cx+0.5,cy:m.cy+0.5,locked:false},room);
  if (!copy) return;
  rememberRoom();
  state.overlays.push({...copy,...(item.z!==undefined?{z:item.z}:{}),...(item.h!==undefined?{h:item.h}:{})});
  roomSelection=`o:${state.overlays.length-1}`;
  roomChanged();
}
function removeSelection() {
  const keys=selectedKeys();
  const items=keys.filter(key=>key.startsWith("o:") && !state.overlays[Number(key.slice(2))]?.locked).map(key=>Number(key.slice(2)));
  const targets=keys.filter(key=>key.startsWith("t:")).map(key=>key.slice(2));
  if (!items.length && !targets.length) return status("Scheinwerfer und gesperrte Objekte werden hier nicht gelöscht. Geräte entfernst du im Patch.","warning");
  rememberRoom();
  state.overlays=state.overlays.filter((_,index)=>!items.includes(index));
  if (targets.length) state.aimTargets=state.aimTargets.filter(item=>!targets.includes(item.id));
  if (!state.aimTargets?.length) delete state.aimTargets;
  roomSelection=null;
  roomKeys=[];
  recordHistory(`Raumobjekte gelöscht: ${items.length+targets.length}`,{level:"change",area:"Raum"});
  roomChanged();
  status(`${items.length+targets.length} Elemente gelöscht. Scheinwerfer bleiben im Patch erhalten.`);
}
function renderGroupInspector(host,title) {
  const keys=selectedKeys();
  const items=movableItems();
  title.textContent=`${keys.length} Elemente ausgewählt`;
  const caption=text=>Object.assign(document.createElement("p"),{className:"lp-caption",textContent:text});
  const heading=text=>Object.assign(document.createElement("h4"),{textContent:text});
  const grid=(...buttons)=>{const wrap=document.createElement("div");wrap.className="pgb-align-grid";wrap.append(...buttons);return wrap;};
  const action=(label,run,enabled)=>{const control=button(label,run);control.disabled=!enabled || Boolean(state.locked);return control;};
  const nodes=[title];
  if (items.length<keys.length) nodes.push(caption("Gesperrte Objekte bleiben beim Verschieben und Ausrichten stehen."));
  nodes.push(heading("Ausrichten"),grid(...Object.entries(alignModes).map(([mode,label])=>action(label,()=>applyRoomMoves(alignItems(items,mode)),items.length>1))),
    heading("Gleichmäßig verteilen"),grid(action("Links/rechts",()=>applyRoomMoves(distributeItems(items,"x")),items.length>2),
      action("Vorne/hinten",()=>applyRoomMoves(distributeItems(items,"y")),items.length>2)));
  if (items.length<3) nodes.push(caption("Zum Verteilen brauchst du mindestens drei Elemente."));
  const group=groupAimRows();
  if (group) nodes.push(...groupAimSection({rows:group.rows,targets:state.aimTargets ?? [],choice:groupAim,locked:Boolean(state.locked),numberField,
    onChange:patch=>{groupAim={...groupAim,...patch};scheduleStageView();renderRoomInspector();},onAddTarget:addAimTarget,
    onSave:()=>savePositions(group.target.name,()=>groupAimRows()?.rows.filter(({result})=>result.ok) ?? [])}));
  if (keys.some(key=>!key.startsWith("f:"))) nodes.push(action("Objekte löschen",removeSelection,true));
  host.replaceChildren(...nodes);
}
function removeRoomObject(index) {
  if (state.overlays[index]?.locked) return status("Das Objekt ist gesperrt. Entsperre es zuerst im Bereich rechts.","warning");
  rememberRoom();
  const removed=state.overlays.splice(index,1)[0];
  recordHistory(`Raumobjekt gelöscht: ${removed?.name || removed?.text || objectKinds[removed?.kind]?.label || ""}`,{level:"change",area:"Raum"});
  roomSelection=null;
  roomChanged();
}
function addAimTarget() {
  if (state.locked) return status("Dieses Projekt ist schreibgeschützt.","warning");
  if ((state.aimTargets?.length ?? 0)>=targetLimit) return status("Es sind bereits 32 Zielpunkte vorhanden.","warning");
  const room=normalizeRoom(state.room);
  const chosen=roomSelection?.startsWith("o:") ? state.overlays[Number(roomSelection.slice(2))] : null;
  const stage=state.overlays.find(item=>item.kind==="stage");
  const names=new Set((state.aimTargets ?? []).map(item=>item.name));
  const base=chosen || stage ? objectMeters(chosen || stage,room) : null;
  // A lectern or altar stands on the platform: aim at a person standing there, 1.6 m above its base.
  const ground=!base ? 0 : base.kind==="stage" ? base.z+base.h : base.z;
  const suggestion=chosen ? chosen.name || localize(objectKinds[chosen.kind].label) : localize("Bühnenmitte");
  showForm("Zielpunkt hinzufügen",[
    ["name","Name",names.has(suggestion) ? "" : suggestion,{required:true,maxLength:40,placeholder:localize("z. B. Rednerpult")}],
    ["z","Höhe über Boden (m)",fmt(Math.min(room.height,ground+1.6)),{type:"number",min:0,max:60,step:.05,required:true}]
  ],({name,z})=>{
    const clean=cleanText(name,40);
    if (!clean) throw Error("Gib einen Namen für den Zielpunkt ein.");
    if (names.has(clean)) throw Error("Einen Zielpunkt mit diesem Namen gibt es schon.");
    rememberRoom();
    const target={id:crypto.randomUUID(),name:clean,x:fmt((base?.cx ?? room.width/2)/room.width*100),y:fmt((base?.cy ?? room.depth/2)/room.depth*100),z};
    state.aimTargets=[...(state.aimTargets ?? []),target];
    roomSelection=`t:${target.id}`;
    roomChanged();
  });
}
function removeAimTarget(id) {
  if (state.locked) return;
  rememberRoom();
  state.aimTargets=state.aimTargets.filter(item=>item.id!==id);
  if (!state.aimTargets.length) delete state.aimTargets;
  roomSelection=null;
  roomChanged();
  status("Zielpunkt gelöscht. Gespeicherte Presets bleiben erhalten.");
}
function saveAimPreset(target) {
  savePositions(target.name,()=>aimRows(target).filter(({fixture,result})=>result.ok && aimChoice.fixtures.has(fixture.id)));
}
function savePositions(suggestion,ready) {
  showForm("Positionspreset speichern",[["name","Presetname",suggestion,{required:true,maxLength:40}]],({name})=>{
    const rows=ready();
    if (state.locked) throw Error("Dieses Projekt ist schreibgeschützt.");
    if (usesLightkey()) {
      // Shows from Lightkey play their own presets, so the position is stored there.
      const saved=lightkeyWorkspace.savePositions(name,rows.map(({fixture,result})=>({fixture:fixture.id,position:info=>lightkeyPosition(result,info)})));
      status(`Positionspreset „${saved.name}“ mit ${saved.count} Gerät(en) unter „Looks (Presets)“ gespeichert. Die DMX-Ausgabe bleibt unverändert.`);
      return;
    }
    invalidatePatchHistory();
    const preset=savePositionPreset(state.presets,name,rows.map(({fixture,result})=>[fixture.id,result]));
    persist();
    renderPresets();
    status(`Positionspreset „${preset.name}“ mit ${rows.length} Gerät(en) gespeichert. Die DMX-Ausgabe bleibt unverändert.`);
  },({dialog})=>{
    const note=document.createElement("p");
    note.className="lp-caption";
    note.textContent=`Geräte: ${ready().map(({fixture})=>fixture.name).join(", ")}. Ein Positionspreset mit gleichem Namen wird aktualisiert, andere Geräte darin bleiben erhalten.`;
    queueMicrotask(()=>dialog.querySelector("form label")?.after(note));
  });
}
field("aim-add").addEventListener("click",addAimTarget);
field("aim-addresses").checked=(()=>{try{return localStorage.getItem("pgb-light-plan-addresses")==="1";}catch{return false;}})();
field("aim-addresses").addEventListener("change",event=>{
  try { localStorage.setItem("pgb-light-plan-addresses",event.currentTarget.checked ? "1" : "0"); } catch {}
  scheduleStageView();
});
function numberField(label,value,{min=-1000,max=1000,step=0.1,unit="m",placeholder=""}={},onChange) {
  const wrap=document.createElement("label");
  wrap.className="pgb-room-field";
  const caption=document.createElement("span");
  caption.textContent=label;
  const input=document.createElement("input");
  Object.assign(input,{type:"number",min:String(min),max:String(max),step:String(step),value:value===null||value===undefined?"":String(fmt(value)),placeholder});
  input.disabled=Boolean(state.locked);
  const suffix=document.createElement("small");
  suffix.textContent=unit;
  input.addEventListener("change",()=>onChange(input.value==="" ? null : input.valueAsNumber));
  wrap.append(caption,input,suffix);
  return wrap;
}
function renderRoomInspector() {
  const host=field("room-inspector");
  if (!host) return;
  const room=normalizeRoom(state.room);
  field("room-size").textContent=`${fmt(room.width)} × ${fmt(room.depth)} m · Höhe ${fmt(room.height)} m · ${state.overlays.length} Objekte`;
  const key=roomSelection;
  const title=document.createElement("h3");
  if (!key) {
    title.textContent="Nichts ausgewählt";
    const hint=document.createElement("p");
    hint.className="lp-caption";
    hint.textContent="Klicke auf ein Objekt oder einen Scheinwerfer, um Lage, Größe und Höhe in Metern einzustellen. Mit „Raum einrichten …“ erzeugst du Kirche oder Saal aus einer Vorlage, statt alles einzeln zu zeichnen.";
    host.replaceChildren(title,hint);
    return;
  }
  if (selectedKeys().length>1) return renderGroupInspector(host,title);
  const fields=[];
  if (key.startsWith("o:")) {
    const index=Number(key.slice(2));
    const item=state.overlays[index];
    if (!item) { roomSelection=null; return renderRoomInspector(); }
    const m=objectMeters(item,room);
    title.textContent=item.name || objectKinds[item.kind].label;
    const kind=document.createElement("select");
    kind.disabled=Boolean(state.locked);
    for (const [group,label] of Object.entries(objectGroups)) {
      const optgroup=document.createElement("optgroup");
      optgroup.label=localize(label);
      optgroup.append(...objectKindIds.filter(id=>objectKinds[id].group===group).map(id=>new Option(localize(objectKinds[id].label),id,false,id===item.kind)));
      kind.append(optgroup);
    }
    kind.addEventListener("change",()=>{rememberRoom();state.overlays[index]={...item,kind:kind.value};delete state.overlays[index].z;delete state.overlays[index].h;roomChanged();});
    const name=document.createElement("input");
    Object.assign(name,{type:"text",maxLength:40,value:item.name});
    name.disabled=Boolean(state.locked);
    name.addEventListener("change",()=>{rememberRoom();state.overlays[index]={...item,name:name.value.trim()};roomChanged();});
    const labelled=(text,control)=>{const wrap=document.createElement("label");wrap.className="pgb-room-field wide";const span=document.createElement("span");span.textContent=text;wrap.append(span,control);return wrap;};
    fields.push(labelled("Art",kind),labelled("Bezeichnung",name),
      numberField("Mitte von links",m.cx,{min:0,max:room.width},value=>value!==null&&applyRoomChange(key,{cx:value})),
      numberField("Mitte von hinten",m.cy,{min:0,max:room.depth},value=>value!==null&&applyRoomChange(key,{cy:value})),
      numberField("Breite",m.w,{min:0.05,max:room.width},value=>value!==null&&applyRoomChange(key,{w:value})),
      numberField("Tiefe",m.d,{min:0.05,max:room.depth},value=>value!==null&&applyRoomChange(key,{d:value})),
      numberField("Höhe über Boden",m.z,{min:0,max:60},value=>applyRoomChange(key,{z:value})),
      numberField("Eigene Höhe",m.h,{min:0.01,max:60},value=>applyRoomChange(key,{h:value})),
      numberField("Drehung",m.rotation,{min:-360,max:360,step:5,unit:"°"},value=>applyRoomChange(key,{rotation:value ?? 0})));
    const shape=objectKinds[item.kind]?.shape;
    const update=patch=>{ rememberRoom(); const next=normalizeObject({...state.overlays[index],...patch}); if (next) state.overlays[index]=next; roomChanged(); };
    if (shape==="text" || shape==="dimension") {
      const text=document.createElement("input");
      Object.assign(text,{type:"text",maxLength:200,value:item.text ?? "",placeholder:shape==="dimension"?"Optional: Beschriftung":"Text"});
      text.disabled=Boolean(state.locked);
      text.addEventListener("change",()=>update({text:text.value}));
      fields.unshift(labelled(shape==="dimension"?"Beschriftung":"Text",text));
      if (shape==="text") fields.push(numberField("Schriftgröße",m.size,{min:0.05,max:5,step:0.05},value=>value!==null&&update({size:value})));
    }
    const color=document.createElement("input");
    Object.assign(color,{type:"color",value:item.color ?? "#808890"});
    color.disabled=Boolean(state.locked);
    color.addEventListener("change",()=>update({color:color.value}));
    const colorWrap=labelled("Farbe",color);
    if (item.color && !state.locked) colorWrap.append(button("Standard",()=>update({color:null})));
    const check=(label,checked,onChange)=>{const wrap=document.createElement("label");wrap.className="pgb-room-field wide pgb-room-check";const box=document.createElement("input");
      box.type="checkbox";box.checked=checked;box.disabled=Boolean(state.locked);box.addEventListener("change",()=>onChange(box.checked));const span=document.createElement("span");span.textContent=label;wrap.append(box,span);return wrap;};
    fields.push(colorWrap,check("Gesperrt (nicht verschiebbar)",item.locked===true,value=>update({locked:value})),
      check("In 3D ausblenden",item.hidden3d===true,value=>update({hidden3d:value})));
    const align=document.createElement("div");
    align.className="pgb-overview-actions pgb-room-align";
    const move=(values)=>applyRoomChange(key,values);
    if (!state.locked && !item.locked) align.append(
      button("Mittig",()=>move({cx:room.width/2})),
      button("An Wand links",()=>move({cx:m.w/2})),button("An Wand rechts",()=>move({cx:room.width-m.w/2})),
      button("An Wand hinten",()=>move({cy:m.d/2})),button("An Wand vorne",()=>move({cy:room.depth-m.d/2})),
      button("Nach vorne holen",()=>{rememberRoom();state.overlays.push(state.overlays.splice(index,1)[0]);roomSelection=`o:${state.overlays.length-1}`;roomChanged();}),
      button("Nach hinten legen",()=>{rememberRoom();state.overlays.unshift(state.overlays.splice(index,1)[0]);roomSelection="o:0";roomChanged();}));
    const actions=document.createElement("div");
    actions.className="pgb-overview-actions";
    if (!state.locked) actions.append(button("Duplizieren",()=>duplicateRoomObject(index)),button("Löschen",()=>removeRoomObject(index)));
    host.replaceChildren(title,...fields,align,actions);
    return;
  }
  if (key.startsWith("t:")) {
    const target=selectedTarget();
    if (!target) { roomSelection=null; return renderRoomInspector(); }
    title.textContent=target.name;
    title.dataset.localized="";
    const name=document.createElement("input");
    Object.assign(name,{type:"text",maxLength:40,value:target.name,disabled:Boolean(state.locked)});
    name.addEventListener("change",()=>applyRoomChange(key,{name:cleanText(name.value,40)}));
    const nameField=document.createElement("label");
    nameField.className="pgb-room-field wide";
    nameField.append(Object.assign(document.createElement("span"),{textContent:"Name"}),name);
    const rows=aimRows(target);
    if (aimChoice.target!==target.id) aimChoice={target:target.id,fixtures:new Set(rows.map(({fixture})=>fixture.id))};
    host.replaceChildren(title,nameField,
      numberField("Von links",target.x/100*room.width,{min:0,max:room.width},value=>applyRoomChange(key,{cx:value})),
      numberField("Von hinten",target.y/100*room.depth,{min:0,max:room.depth},value=>applyRoomChange(key,{cy:value})),
      numberField("Höhe über Boden",target.z,{min:0,max:60},value=>applyRoomChange(key,{z:value})),
      ...targetSection({rows,chosen:aimChoice.fixtures,locked:Boolean(state.locked),onSave:()=>saveAimPreset(target),
        onChoose:(id,on)=>{ if (on) aimChoice.fixtures.add(id); else aimChoice.fixtures.delete(id); }}),
      ...(state.locked ? [] : [button("Zielpunkt löschen",()=>removeAimTarget(target.id))]));
    return;
  }
  const fixture=state.fixtures.find(item=>`f:${item.id}`===key);
  if (!fixture) { roomSelection=null; return renderRoomInspector(); }
  title.textContent=fixture.name;
  title.dataset.localized="";
  const info=stageViewFixtures().find(item=>item.id===fixture.id);
  const auto=fixtureHeight({...info,z:undefined},room,state.overlays);
  const mover=isMovingHead(info.type);
  fields.push(
    numberField("Von links",fixture.x/100*room.width,{min:0,max:room.width},value=>value!==null&&applyRoomChange(key,{cx:value})),
    numberField("Von hinten",fixture.y/100*room.depth,{min:0,max:room.depth},value=>value!==null&&applyRoomChange(key,{cy:value})),
    numberField("Montagehöhe",fixture.z,{min:0,max:60,placeholder:`automatisch ${fmt(auto)}`},value=>applyRoomChange(key,{z:value})),
    mountField(fixture,{locked:Boolean(state.locked),onMount:mount=>applyRoomChange(key,{mount})}),
    numberField(mover ? "Grundausrichtung" : "Ausrichtung",fixture.rotation || 0,{min:0,max:359,step:5,unit:"°"},value=>applyRoomChange(key,{rotation:value===null?0:((Math.round(value)%360)+360)%360})));
  if (!mover) fields.push(numberField("Neigung",fixture.aim,{min:0,max:180,step:5,unit:"°",placeholder:"automatisch"},value=>applyRoomChange(key,{aim:value})));
  const hint=document.createElement("p");
  hint.className="lp-caption";
  hint.textContent=mover ? "Grundausrichtung: 0° = zum Publikum, 90° = nach rechts im Plan. Montagehöhe = Drehpunkt des Kopfs über dem Boden." :
    "Neigung: 0° = senkrecht nach unten, 90° = waagrecht, 180° = nach oben. Moving Heads folgen im Betrieb Pan und Tilt.";
  fields.push(...opticsFields(fixture,fixtureOptics(fixture,info.type),{drawnAngle:beamAngles[info.type] ?? 24,numberField,onMount:mount=>applyRoomChange(key,{mount})}));
  host.replaceChildren(title,...fields,hint,...movingHeadSection(fixture,{type:info.type,locked:Boolean(state.locked),head:stageViewOutputs().outputs.get(fixture.id)?.head,
    targets:(state.aimTargets ?? []).map(target=>({target,result:aimResult(fixture,target)})),numberField,
    onMount:mount=>applyRoomChange(key,{mount}),onCheck:()=>void checkHead(fixture.id),onSelect:next=>{roomSelection=next;stageView.select(next);scheduleStageView();renderRoomInspector();}}));
}
{
  const select=field("room-add");
  const search=field("room-object-search");
  function showRoomOptions() {
    const matches=searchRoomObjects(search.value,localize);
    select.replaceChildren(new Option(localize(matches.length ? "Objekt wählen …" : "Keine Objekte gefunden"),""));
    select.disabled=!matches.length;
    for (const [group,label] of Object.entries(objectGroups)) {
      const items=matches.filter(id=>objectKinds[id].group===group);
      if (!items.length) continue;
      const optgroup=document.createElement("optgroup");
      optgroup.label=localize(label);
      optgroup.append(...items.map(id=>new Option(localize(objectKinds[id].label),id)));
      select.append(optgroup);
    }
  }
  showRoomOptions();
  search.addEventListener("input",showRoomOptions);
  select.addEventListener("change",()=>{ if (select.value) addRoomObject(select.value); select.value=""; });
}
async function compressPlanImage(file) {
  if (file.size>25e6) throw Error("Das Bild ist zu groß (höchstens 25 MB).");
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(bitmap.width*scale);
  canvas.height=Math.round(bitmap.height*scale);
  canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
  for (const quality of [0.82,0.7,0.55,0.4]) {
    const url=canvas.toDataURL("image/jpeg",quality);
    if (url.length<1_500_000) return {src:url,ratio:bitmap.width/bitmap.height};
  }
  throw Error("Das Bild lässt sich nicht klein genug speichern.");
}
function openRoomSettings() {
  if (state.locked) return status("Dieses Projekt ist schreibgeschützt.","warning");
  const room=normalizeRoom(state.room);
  let planImage=room.background ?? null;
  const file=document.createElement("input");
  Object.assign(file,{type:"file",accept:"image/png,image/jpeg,image/webp",hidden:true});
  const note=document.createElement("p");
  note.className="lp-caption";
  note.textContent=planImage ? "Grundriss vorhanden – er liegt unter dem Raum in 2D und auf dem Boden in 3D." :
    "Tipp: Foto oder Scan des Grundrisses hinzufügen. Er wird auf die Raumgröße gelegt; dann nur noch nachzeichnen.";
  file.addEventListener("change",async()=>{
    const chosen=file.files?.[0];
    if (!chosen) return;
    try {
      const image=await compressPlanImage(chosen);
      planImage={src:image.src,opacity:0.5};
      note.textContent=`Grundriss geladen (Seitenverhältnis ${fmt(image.ratio)}). Breite und Länge so einstellen, dass das Verhältnis passt, dann „Übernehmen“.`;
    } catch (error) { note.textContent=error.message; }
  });
  const form=showForm("Raum einrichten",[
    ["template","Vorlage","keep",[["keep","Nur Raumgröße ändern"],...Object.entries(roomTemplates)]],
    ["width","Breite (m)",room.width,{type:"number",min:2,max:200,step:0.1,required:true}],
    ["depth","Länge (m, von Altar/Bühne bis Eingang)",room.depth,{type:"number",min:2,max:200,step:0.1,required:true}],
    ["height","Raumhöhe (m)",room.height,{type:"number",min:2,max:60,step:0.1,required:true}],
    ["chancel","Tiefe Altarraum / Bühne (m)",Math.min(6,room.depth*0.25),{type:"number",min:1,max:100,step:0.1}],
    ["chancelHeight","Höhe Altarraum / Bühne (m)",0.45,{type:"number",min:0,max:3,step:0.05}],
    ["aisle","Mittelgang (m, 0 = keiner)",1.8,{type:"number",min:0,max:10,step:0.1}],
    ["balcony","Empore hinten (Tiefe in m, 0 = keine)",0,{type:"number",min:0,max:30,step:0.1}],
    ["pillars","Säulen je Seite",0,{type:"number",min:0,max:10,step:1}],
    ["replace","Vorhandene Raumobjekte ersetzen",true,{type:"checkbox"}]
  ],values=>{
    rememberRoom();
    const size={width:values.width,depth:values.depth,height:values.height};
    resizeRoom(state,size);
    if (values.template!=="keep") {
      const built=buildRoomTemplate(values.template,{...size,chancel:values.chancel,chancelHeight:values.chancelHeight,aisle:values.aisle,
        balcony:values.balcony,pillars:values.pillars});
      state.overlays=values.replace ? built.objects : [...state.overlays,...built.objects].slice(0,300);
    }
    state.room={...normalizeRoom(state.room),...(planImage?{background:planImage}:{})};
    if (!planImage) delete state.room.background;
    roomSelection=null;
    roomChanged();
    status(values.template==="keep" ? "Raumgröße geändert – alle Positionen bleiben in Metern erhalten." : `Raum aus der Vorlage „${roomTemplates[values.template]}“ erstellt. Jetzt Objekte verschieben und Scheinwerfer platzieren.`);
  },({actions})=>{
    const pick=button("Grundriss-Bild …",()=>file.click());
    queueMicrotask(()=>attachPhonePhoto(file,{kind:"plan",after:pick}));
    actions.prepend(pick,button("Grundriss entfernen",()=>{planImage=null;note.textContent="Grundriss wird beim Übernehmen entfernt.";}));
  });
  form.template.form.insertBefore(note,form.template.form.querySelector("[role=alert]"));
  form.template.form.append(file);
  const sync=()=>{
    const church=form.template.value==="church";
    for (const key of ["aisle","balcony","pillars"]) form[key].closest("label").hidden=!church && !(key==="aisle" && form.template.value==="hall");
    for (const key of ["chancel","chancelHeight","replace"]) form[key].closest("label").hidden=form.template.value==="keep" || (form.template.value==="empty" && key!=="replace");
  };
  form.template.addEventListener("change",()=>{
    if (form.template.value==="church") { form.chancelHeight.value="0.45"; if (Number(form.depth.value)<15) { form.width.value="14"; form.depth.value="26"; form.height.value="10"; } }
    if (form.template.value==="hall") { form.chancelHeight.value="0.8"; form.aisle.value="1.4"; }
    sync();
  });
  sync();
}
field("room-settings").addEventListener("click",openRoomSettings);
attachIcon(field("room-undo"),"undo");
attachIcon(field("room-redo"),"redo");
field("room-undo").addEventListener("click",()=>undoRoom(false));
field("room-redo").addEventListener("click",()=>undoRoom(true));
for (const control of document.querySelectorAll("[data-room-view]")) {
  const icons={in:"zoomIn",out:"zoomOut",fit:"expand"};
  if (icons[control.dataset.roomView]) attachIcon(control,icons[control.dataset.roomView]);
  control.addEventListener("click",()=>stageView.view(control.dataset.roomView));
}
attachIcon(field("room-image"),"camera");
field("room-image").addEventListener("click",async()=>{
  try {
    let url=stageView.snapshot();
    if (!url) {
      const svg=document.querySelector("[data-stage-view] svg");
      if (!svg) throw Error("Öffne zuerst die 2D- oder 3D-Ansicht.");
      const copy=svg.cloneNode(true);
      copy.setAttribute("xmlns","http://www.w3.org/2000/svg");
      const styles=[...document.styleSheets].flatMap(sheet=>{try{return [...sheet.cssRules].map(rule=>rule.cssText).filter(text=>text.includes("pgb-stage-top"));}catch{return [];}}).join("\n");
      const style=document.createElementNS("http://www.w3.org/2000/svg","style");
      style.textContent=styles.replaceAll("#lps ","");
      copy.prepend(style);
      copy.classList.add("pgb-stage-top");
      url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml"}));
    }
    const link=Object.assign(document.createElement("a"),{href:url,download:`${projectTitle() || "Raum"}-${stageMode}-${new Date().toISOString().slice(0,10)}.${url.startsWith("data:image/png")?"png":"svg"}`});
    link.click();
    if (url.startsWith("blob:")) setTimeout(()=>URL.revokeObjectURL(url),1000);
    status("Ansicht als Bild gespeichert.");
  } catch (error) { status(error.message,"warning"); }
});

// Photos from the phone and drafts from photos and descriptions. All of it prepares suggestions;
// scenes and the DMX output change only through the existing programmer and cue functions.
async function localPost(path,data,timeout) {
  const response=await fetch(path,{method:"POST",headers:{"X-Lichtpult-Key":dmxKey,"Content-Type":"application/json"},body:JSON.stringify(data),signal:AbortSignal.timeout(timeout)})
    .catch(error=>{throw Error(error.name==="TimeoutError" ? "Die Auswertung hat zu lange gedauert. Versuche es mit weniger Text oder einem kleineren Bild." : "Die Verbindung zur lokalen App wurde unterbrochen.");});
  const result=await response.json();
  if (!response.ok) throw Object.assign(Error(result.error || "Die lokale Anfrage ist fehlgeschlagen."),{signIn:result.signIn===true,missingModel:result.missingModel===true});
  return result;
}
configurePhonePhoto({request:(action,body)=>localPost("/phone-photo",{action,body},45000),openCloud:()=>{
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  showView("cloud");
}});
const aiDialogs=createAiDialogs({
  request:(name,body)=>localPost(name==="document" ? "/local-assistant/document" : "/ai-tools/"+name,body,name==="ocr" || name==="document" ? 150000 : 600000),
  // The page sends the DMX frames itself, so nothing here may keep it busy while the output is running.
  assertIdle:()=>{ if (session || busy) throw Error("Während der DMX-Ausgabe werden keine Bilder ausgewertet. Beende zuerst die Ausgabe."); },
  aiReady:()=>localPost("/ai/builtin/status",{},5000).then(answer=>answer.installed===true,()=>false)
});
function draftAllowed() {
  if (state.locked) throw Error("Dieses Projekt ist schreibgeschützt.");
  if (incidentFrames || tester || busy) throw Error("Beende zuerst den Gerätetest oder den laufenden Vorgang.");
}
function applySceneDraft({name,fade,changes}) {
  draftAllowed();
  const keep=selected;
  for (const {indexes,patch} of changes) { selected=new Set(indexes); editLight(patch); }
  selected=keep;
  renderSelection();
  nameInput.value=name;
  fadeInput.value=String(fade);
  status(`Vorschlag „${name}“ steht im Programmer. Prüfe ihn und speichere ihn als Szene.`);
}
function applyOrderDraft({name,scenes}) {
  draftAllowed();
  if (state.cueLists.length>=31) throw Error("Dieses Projekt enthält bereits 32 Cue-Listen.");
  const cues=scenes.slice(0,cueLimit).map(scene=>{
    const existing=scene.cue===null ? null : state.cues[scene.cue];
    if (existing) return {name:scene.name,fade:existing.fade,lights:cloneLook(existing.lights)};
    const lights=state.fixtures.map(()=>newLight());
    for (const {indexes,patch} of scene.changes) for (const index of indexes) changeLight(lights[index],state.fixtures[index],patch);
    return {name:scene.name,fade:scene.fade,lights};
  });
  if (!selectCueList({id:crypto.randomUUID(),revision:1,name,cues})) throw Error("Die Liste wurde nicht angelegt, weil der Programmer noch ungespeicherte Werte enthält.");
  status(`Cue-Liste „${name}“ mit ${cues.length} Szenen angelegt. Prüfe jede Szene vor dem Einsatz.`);
}
const lightkeyChanges=changes=>changes.map(({indexes,patch})=>({fixtures:indexes.map(index=>state.fixtures[index].id),...patch}));
function openSceneDraft(lightkey=false) {
  void aiDialogs.openScene({fixtures:state.fixtures,target:lightkey ? "Als Cue-Taste anlegen" : "In den Programmer übernehmen",onApply:draft=>{
    if (!lightkey) return applySceneDraft(draft);
    draftAllowed();
    const page=localize("Entwürfe");
    lightkeyWorkspace.addLooks({page,looks:[{name:draft.name,fade:draft.fade,cue:null,changes:lightkeyChanges(draft.changes)}]});
    status(`Cue „${draft.name}“ auf der Seite „${page}“ angelegt. Er ist noch nicht eingeschaltet.`);
  }});
}
function openOrderDraft(lightkey=false) {
  const cues=lightkey ? lightkeyWorkspace.cueNames() : state.cues;
  void aiDialogs.openOrder({fixtures:state.fixtures,cues,limit:cueLimit,onApply:({name,scenes})=>{
    if (!lightkey) return applyOrderDraft({name,scenes});
    draftAllowed();
    const created=lightkeyWorkspace.addLooks({page:name,looks:scenes.map(scene=>({name:scene.name,fade:scene.fade,
      cue:scene.cue===null ? null : cues[scene.cue].id,changes:lightkeyChanges(scene.changes)}))});
    status(`Seite „${name}“ mit ${scenes.length} Tasten angelegt, davon ${created} neue Cues. Nichts davon ist eingeschaltet.`);
  }});
}
function openCheckResult(action) {
  if (action==="stage") { showView("setup"); setStageMode("2d"); return; }
  showView({patch:"patch",outputs:"outputs"}[action] ?? "setup");
}
function applyFloorPlan({size,background,outerWalls,objects}) {
  if (state.locked) throw Error("Dieses Projekt ist schreibgeschützt.");
  const outer=outerWalls ? buildRoomTemplate("empty",{...normalizeRoom(state.room),...size}).objects : [];
  if (state.overlays.length+outer.length+objects.length>300) throw Error("Im Raumplan ist kein Platz für so viele Objekte. Wähle weniger Treffer aus.");
  rememberRoom();
  resizeRoom(state,size);
  const room=normalizeRoom(state.room);
  const added=objects.map(item=>objectFromMeters(item,room)).filter(Boolean);
  state.overlays.push(...outer,...added);
  if (background.length<=2_000_000) state.room={...room,background:{src:background,opacity:0.35}};
  roomSelection=null;
  roomKeys=[];
  setStageMode("2d");
  roomChanged();
  status(`Grundriss übernommen: ${outer.length+added.length} Objekte ergänzt. Mit „Rückgängig“ nimmst du alles zurück.`);
}
field("ai-scene").addEventListener("click",()=>openSceneDraft());
field("ai-order").addEventListener("click",()=>openOrderDraft());
field("ai-scene-lightkey").addEventListener("click",()=>openSceneDraft(true));
field("ai-order-lightkey").addEventListener("click",()=>openOrderDraft(true));
field("ai-check").addEventListener("click",()=>void aiDialogs.openCheck({findings:checkProject(state),open:openCheckResult}));
field("ai-device").addEventListener("click",()=>aiDialogs.openDevicePhoto({fixtures:state.fixtures,selected:state.fixtures[[...selected][0]]?.id,
  profiles:()=>library.getProfiles(),openProfile:profile=>library.open({page:"patch",profileId:profile.id,revision:profile.revision})}));
field("ai-floorplan").addEventListener("click",()=>aiDialogs.openFloorPlan({room:normalizeRoom(state.room),hasWalls:state.overlays.some(item=>item.kind==="wall"),onApply:applyFloorPlan}));

// Editing a copy of the plan on a tablet or another computer; only confirmed geometry comes back.
const planBrowser=createPlanBrowser({request:(action,body)=>localPost("/phone-photo",{action,body},45000),notify:status,openCloud:()=>showView("cloud"),
  getProject:()=>({projectName:projectTitle(),room:normalizeRoom(state.room),fixtures:stageViewFixtures(),overlays:state.overlays,targets:state.aimTargets ?? [],project:state}),
  onWaiting:waiting=>{field("plan-browser").textContent=waiting ? "Browser-Bearbeitung läuft …" : "Im Browser bearbeiten …";},
  apply:({fixtures,overlays,targets,count})=>{
    if (state.locked) throw Error("Dieses Projekt ist schreibgeschützt.");
    const next=new Map((state.aimTargets ?? []).map(target=>[target.id,target]));
    for (const {id,to} of targets) next.set(id,to);
    if (next.size>targetLimit) throw Error("Es sind bereits 32 Zielpunkte vorhanden.");
    rememberRoom();
    for (const {id,to} of fixtures) {
      const fixture=state.fixtures.find(item=>item.id===id);
      fixture.x=to.x;
      fixture.y=to.y;
      for (const key of ["z","aim","mount"]) if (to[key]===undefined) delete fixture[key]; else fixture[key]=to[key];
      if (to.rotation) fixture.rotation=to.rotation; else delete fixture.rotation;
    }
    for (const {index,to} of overlays) state.overlays[index]=to;
    if (next.size) state.aimTargets=[...next.values()];
    roomChanged();
    status(`${count} Änderungen aus dem Browser übernommen. Mit „Rückgängig“ nimmst du alles zurück.`);
  }});
field("plan-browser").addEventListener("click",()=>void planBrowser.open());

// Link with the plan for the QR code on the printed stage plan (kept up to date in the background).
var stagePlanLink=null;
var stagePlanTimer;
function refreshStagePlanLink() {
  clearTimeout(stagePlanTimer);
  stagePlanTimer=setTimeout(async()=>{
    try { stagePlanLink=await stageShareUrl({projectName:projectTitle(),fixtures:stageViewFixtures().map((item,index)=>({...item,
      universe:state.fixtures[index].universe,start:state.fixtures[index].start ?? state.fixtures[index].channels?.find(Number.isInteger)})),
      overlays:state.overlays,targets:state.aimTargets ?? [],room:normalizeRoom(state.room)}); }
    catch { stagePlanLink=null; }
  },400);
}
refreshStagePlanLink();

// Start page: project list, demo project and the write-protected Gottesdienst project.
function syncProjectLock() {
  const locked=state.locked===true;
  root.dataset.projectLocked=String(locked);
  lightkeyWorkspace?.appLock((appLock?.locked && appLock.mode!=="off") || locked);
  workspace?.refreshNavigation();
  if (locked && !lockedProjectViews.has(view)) showView("live");
}
function projectSnapshot() {
  ensureShowIds(state);
  return JSON.parse(JSON.stringify({...state, lights: destination || state.lights}));
}
function openLibraryProject(project,{keepView=false}={}) {
  const restored=restoreProject(project);
  if (!restored) throw Error("Das Projekt ist beschädigt und kann nicht geöffnet werden.");
  invalidatePatchHistory();
  reloadProject(ensureShowIds(restored));
  lightkeyWorkspace?.reload(state.lightkey);
  syncProjectLock();
  updateWorkspaceStatus();
  render();
  if (!keepView && view!=="start") showView("start");
}
projectLibrary=mountProjectLibrary(field("start-content"),{
  request,
  getProject:projectSnapshot,
  applyProject:openLibraryProject,
  emptyProject:()=>ensureShowIds(defaults()),
  demoProject,
  async buildService() {
    const response=await fetch("/vorlagen/gottesdienst.lightkeyproj",{cache:"no-store"});
    if (!response.ok) throw Error("Die Lightkey-Vorlage für den Gottesdienst fehlt in dieser Installation.");
    const counts=lightkeyWorkspace.importBytes(new Uint8Array(await response.arrayBuffer()),"PGB-Gottesdienst.lightkeyproj",{ask:false,report:false});
    if (!counts) throw Error("Die Lightkey-Vorlage konnte nicht übernommen werden.");
  },
  blocked:()=>session || busy ? localize("Beende zuerst die DMX-Ausgabe, dann kannst du das Projekt wechseln.") :
    workstation?.mode==="remote" ? localize("Du bist im Vorbereitungsmodus. Klicke oben auf „Zurück zum normalen Betrieb“, dann kannst du hier Projekte wechseln.") :
    appLock?.locked ? localize("PGB Light ist gesperrt.") : "",
  openLive:openPlay,
  openPatch:()=>showView("patch"),
  status
});
syncProjectLock();
void projectLibrary.initialize().then(()=>{
  syncProjectLock();
  if (view==="live" && appLock?.mode!=="live" && !session) {
    if (state.cues.length || usesLightkey()) openPlay();
    else showView("start");
  }
  void syncLoginOption().then(()=>{
    window.lichtregie?.onLoginTest?.(requestLoginTest);
    void requestLoginTest();
  });
});
renderRig();
renderAddAddress();
renderCues();
renderDmx();
refreshInventory();

})();
