import {ask, tell} from "./ask-dialog.mjs";
import {cleanProjectName, projectNameField} from "./project-name.mjs";
import {
  channelNames, cueLimit, deviceProfiles, emptyChannels, fixtureLimit, legacyFixtures, newLight, normalizeCues, normalizeFixture,
  profileChannels, restoreProject, supports, validNumber, validatePatch
} from "./show-model.mjs";
import {assignedUsbPort, resolveUsbRoutes, bindDefinition, cleanText, defaultUniverses, previewMigration, migrateLook, moveFixture, nextAddress, normalizeMovementLimits, normalizeUniverse,
  occupied, profileKey, profileMode, validateRig} from "./patch-model.mjs";
import {importProfiles,normalizeProfile} from "./profile-model.mjs";
import {nameWheels,namesLost} from "./wheel-colors.mjs";
import {assertSafeProfiles, assertShowFixture, identifyDimmer, incidentFixturePatch,outputUniverseLevels,previewUniverseLevels} from "./universe-output.mjs";
import {normalizeRoomLight, roomLightModes} from "./room-light.mjs";
import {mountFixtureLibrary} from "./fixture-library.mjs";
import {openWebScan} from "./webscan-dialog.mjs";
import {attachPhonePhoto,configurePhonePhoto} from "./phone-photo.mjs";
import {wledLink} from "./universe-output.mjs";
import {createAiHelper} from "./ai-helper.mjs";
import {normalizeLumiWork} from "./lumi-work.mjs";
import {createLearning,learnKey} from "./ai-learn.mjs";
import {mountLearning} from "./ai-learn-settings.mjs";
import {askAboutAi} from "./ai-notice.mjs";
import {mountVisionAi} from "./vision-ai.mjs";
import {projectFacts} from "./ai-project.mjs";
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
import {changeText,connectHistory,flushHistory,formatHistoryTime,historyEntries,historyLevelName,importHistory,mountHistory,recordHistory} from "./history.mjs";
import {createChangeTracker} from "./change-log.mjs";
import {describeRequest,watchSettings} from "./change-watch.mjs";
import {setUserName,userName} from "./print-stand.mjs";
import {mountUpdateSettings} from "./update-settings.mjs";
import {mountPatchGrid} from "./patch-grid.mjs";
import {mountPatchBrowser} from "./patch-browser.mjs";
import {profileChannelHazard} from "./profile-controls.mjs";
import {mountWorkspace} from "./workspace.mjs";
import {deviceAddress, inspectedDevices, workspaceCounts, workspaceSearch} from "./workspace-data.mjs";
import {mountPrintCenter} from "./print-center.mjs";
import {mountLocalAssistant} from "./local-assistant.mjs";
import {mountBuiltinAi,showLumiShortcut} from "./builtin-ai.mjs";
import {mountGroupMixer} from "./live-groups.mjs";
import {mountEvents,normalizeEventLog} from "./event-log.mjs";
import {mountFirebaseWorkspace} from "./firebase-workspace.mjs";
import {createMenuBar} from "./menu-bar.mjs";
import {commandDefinitions,createCommands,keyboardShortcut,musicCommands,shortcutLabel} from "./commands.mjs";
import {mountKeyboardSettings} from "./keyboard-settings.mjs";
import {applyShowProgramming,compareInstallation,ensureShowIds,offlineShow,showFormat} from "./show-project.mjs";
import {mountRemoteWorkspace} from "./remote-workspace.mjs";
import {mountMusicWorkspace} from "./music-workspace.mjs";
import {mountLightkeyWorkspace} from "./lightkey-workspace.mjs";
import {deskMode} from "./desk-convert.mjs";
import {applyDocumentedShutter,documentedGaps} from "./documented-ranges.mjs";
import {mixes} from "./lightkey-fixtures.mjs";
import {matchingInterface,outputKey,outputRoutes} from "./auto-output.mjs";
import {mountPageWindows} from "./page-windows.mjs";
import {localize,saveLanguage,startLocalization,uiLanguage,uiLocale} from "./i18n.mjs";
import {deviceSafetyTopicIds,mountSafetyGuide} from "./safety-guide.mjs";
import {mountProtocols} from "./protocol-workspace.mjs";
import {mountStreamDeck} from "./streamdeck.mjs";
import {blendLevels,fadeMap} from "./frame-fade.mjs";
import {mountRoomControl} from "./room-control.mjs";
import {mountHelp} from "./help.mjs";
import {mountAppLock,liveViews,liveRoutes} from "./app-lock.mjs";
import {mountProjectLibrary} from "./project-library.mjs";
import {demoList,demoProjectOf} from "./demo-shows.mjs";
import {mountSettings} from "./settings-window.mjs";
import {beamAngles,createStageView,fixtureHeight} from "./stage-view.mjs";
import {cableEnds,documentedWatts,normalizeCablePlan,prunePlan} from "./cable-plan.mjs";
import {createCableDesk, wiringGroups} from "./cable-view.mjs";
import {stockEnds, stockNames, stockSignals} from "./cable-stock.mjs";
import {plugLabel, plugPair, plugsFor} from "./cable-plugs.mjs";
import {planLabelFields} from "./print-sources.mjs";
import {documentedPlugs, withPlugs} from "./device-plugs.mjs";
import {mergedObjects, unpatchedPlanFixture} from "./plan-edit.mjs";
import {planPhotoGallery} from "./protocol-photos.mjs";
import {withPlanPhotos} from "./plan-photos.mjs";
import {createWebPlan} from "./web-plan.mjs";
import {alignItems,alignModes,clampMove,distributeItems,gridSteps,layerOf,normalizePlanView,planLayers} from "./room-layout.mjs";
import {isMovingHead,normalizeMount,targetLimit} from "./moving-head-geometry.mjs";
import {aimFixture,movementAxes} from "./moving-head-aim.mjs";
import {groupAimSection,mountField,movingHeadSection,opticsFields,targetSection} from "./moving-head-panel.mjs";
import {groupPoints,lightkeyPosition} from "./group-aim.mjs";
import {fixtureOptics} from "./fixture-optics.mjs";
import {detailedOutput,frameOutput,repairScenes,scenePlanExport} from "./scene-plan.mjs";
import {versionChoice} from "./object-versions.mjs";
import {objectKinds,mainKindIds,mainKind,kindVersions,otherVersion,objectGroups,objectMeters,objectFromMeters,createObject,interfaceRouteObjects,normalizeObject,normalizeRoom,resizeRoom,venueLayout,roomTemplates,buildRoomTemplate,searchRoomObjects} from "./room-model.mjs";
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
function defaults() {
  return {version: 2, master: 100, blackout: false, active: -1, fixtures: [], lights: [], cues: [],
    universes: defaultUniverses(), catalogue: {}, presets: [], overlays: []};
}
const allCues=project=>[...project.cues,...(project.cueLists || []).flatMap(list=>list.cues)];
const root = document.getElementById("lps");
startLocalization(document);
window.lichtregie?.setLanguage?.(uiLanguage);
if (window.lichtregie?.platform) root.dataset.desktop = window.lichtregie.platform;
const isMac = window.lichtregie?.platform === "darwin" || (!window.lichtregie && /Mac/.test(navigator.platform));
const field = name => root.querySelector("[data-" + name + "]");
const storageKey = "lichtregie-project-v2";
const fixtureReservationsKey = "pgb-light-logical-id-reservations-v1";
const backupKey = "lichtregie-project-backup-v1";
const legacyStorageKey = "lichtpult-simulator-v1";
const legacyPatchKey = "lichtpult-dmx-patch-v1";
const appearanceKey = "lichtregie-appearance";
const appearanceModes = new Set(["system", "light", "dark", "contrast", "night"]);
let loginEnabled=false;
const restoredState = readLocal();
let state = ensureShowIds(restoredState || defaults());
let selected = new Set(state.fixtures.length ? [0] : []);
let view = "live";
const liveClock = performance.now();
let projectLibrary;
let changeTracker;
let librarySyncTimer;
let onlineRevision = null;
let session = null;
const wledFollow=wledLink(data=>request("/wled/state",data),error=>{
  field("wled").textContent=localize("WLED steuern");
  status("WLED · "+error.message+" "+localize("Kopplung beendet. Bitte prüfe die Leuchte."),"warning");
});
function endWledLink(){
  wledFollow.stop();
  field("wled").textContent=localize("WLED steuern");
}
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
let menuBar;
let ambient;
let safetyWorkspace;
let streamDeck;
let help;
let appLock;
let webPlan;
let aiHelper;
let streamDeckPersist=0;
let cloudSignedIn=false;
let cloudUser=null;
let workstation;
let keyboard;
let liveKeyboardArmed = false;
let inventorySnapshot;
let currentInstallation = "active";
let incidentFrames = null;
let incidentMode = "show";
let incidentPlanAvailable = false;
const notices = [];
const workspaceMonitor = typeof BroadcastChannel === "function" ? new BroadcastChannel("pgb-light-monitor-v1") : null;
const undoPatch = [];
const redoPatch = [];
const mixer = mountGroupMixer(field("group-mix"),()=>Boolean(session) && !busy && !incidentFrames);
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
  changeTracker?.touch();
  if (workstation?.mode==="remote") {
    remoteWorkspace?.schedule();
    return;
  }
  const snapshot = state;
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
/** The desk has no line at the bottom: interface state and blackout move to the top while it is open. */
function dockOutput(page) {
  const chip=field("interface-chip"), black=field("black"), slot=lightkeyWorkspace?.blackSlot, desk=page==="live" && Boolean(slot);
  if (desk ? chip.parentElement?.classList.contains("pgb-title-status") : !chip.parentElement?.classList.contains("pgb-title-status")) return;
  if (desk) { root.querySelector(".pgb-title-status").append(chip); slot.append(black); }
  else { root.querySelector(".pgb-output-dock").prepend(chip); root.querySelector(".lp-transport").append(black); }
}
/** Full screen of the window in the desktop app, of the page in a browser. */
function toggleFullScreen() {
  if (window.lichtregie?.fullScreen) void window.lichtregie.fullScreen("toggle");
  else if (document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  else root.requestFullscreen().catch(()=>{});
}
// Without an open project there is only the project browser, and what belongs to the program itself.
const closedProjectViews=new Set(["start","settings","outputs","help","room-control"]);
const lockedProjectViews=new Set([...liveViews,"start","outputs","notices","ambient","help","safety-guide","protocols","events","incident","overview","streamdeck","room-control","cloud","projects","assistant"]);
/** Asks before a template is copied; run() goes on in the copy. */
async function copyTemplate(run) {
  if (!state.locked || appLock?.locked) return;
  if (await ask("Vorlagen lassen sich nicht ändern.\nIch lege eine Kopie an, die dir gehört. Die Vorlage bleibt, wie sie ist.","Kopie anlegen") && await projectLibrary.copyActive()) run?.();
}
// The settings are a window above the current page, not a page of their own.
const settingsWindow=mountSettings(field("settings"),{
  blocked:()=>Boolean(appLock?.locked),
  projectClosed:()=>root.dataset.projectClosed==="true",
  busy:()=>Boolean(keyboard?.learning()),
  onOpen() { void refreshDesktopSettings(); void updateSettings?.refresh(); void loadWindowLayoutSettings(); void visionSettings?.refresh(); }
});
function openSettings(pane) { return settingsWindow.open(pane); }
function showView(next,{route,tab} = {}) {
  settingsWindow.close();
  // Locked to live operation: only live views stay open.
  if (appLock?.mode==="live" && !liveViews.has(next)) { next="live"; route=undefined; tab="live"; }
  // Write-protected project (e.g. Gottesdienst from Lightkey): play only, no editing views.
  if (state?.locked && !lockedProjectViews.has(next)) {
    const wanted=next,options={route,tab};
    if (projectLibrary && !projectLibrary.closed && navigator.userActivation?.isActive) void copyTemplate(()=>showView(wanted,options));
    next="live"; route=undefined; tab="live";
  }
  if (projectLibrary?.closed && !closedProjectViews.has(next)) { next="start"; route=undefined; }
  if (next !== "patch") { finishTest(); if (view === "patch") patchBrowser.cancel(); }
  if (view !== next) root.querySelector("main").scrollTop = 0;
  view = next;
  root.dataset.page = next;
  dockOutput(next);
  for (const page of ["start", "live", "stage", "patch", "outputs", "overview", "assistant", "notices", "incident", "events","cloud","projects","music","safety-guide","protocols","streamdeck","room-control","help","ambient-page"]) {
    field(page).hidden = page !== (next==="ambient" ? "ambient-page" : next);
  }
  workspace?.selectPage(next,route);
  render();
  if (next === "patch") renderPatch();
  if (next === "outputs") {
    renderOutputSettings();
    if (!session && !busy) void refreshInterfaces();
  }
  if (aiHelper?.shown) requestAnimationFrame(placeHelper);
  projectLibrary?.season.show(next === "start");
  if (next === "projects") void remoteWorkspace?.refresh();
  if (next === "music") {musicWorkspace?.refresh();void refreshInventory();}
  if (next === "live") {
    if (tab) lightkeyWorkspace?.showTab(tab);
    else lightkeyWorkspace?.refresh();
    void refreshInventory();
  }
  if (next === "stage") scheduleStageView();
  if (next === "ambient") ambient?.render();
  roomControl?.show(next === "room-control");
  if (next === "overview") refreshInventory();
  if (next === "assistant") assistant.refresh();
  if (next === "notices") renderNotices();
  if (next === "incident") refreshIncidentStatus();
}
function openSafety(topics=[]) {
  showView("safety-guide");
  safetyWorkspace?.showTopics(topics);
}
function setAppearance(value) {
  const mode = appearanceModes.has(value) ? value : "system";
  document.documentElement.dataset.appearance = mode;
  field("appearance").value = mode;
  settingsWindow.sync();
  try { window.localStorage.setItem(appearanceKey, mode); }
  catch { /* The selected mode still applies for this session. */ }
  window.lichtregie?.setAppearance(mode === "night" ? "dark" : mode === "contrast" ? "system" : mode);
}
function savedAppearance() {
  try {
    const mode = window.localStorage.getItem(appearanceKey);
    // Dark is the standard since 0.30, like the lighting desk itself. Whoever had chosen light keeps it.
    if (window.localStorage.getItem("pgb-light-dark-standard")) return mode;
    window.localStorage.setItem("pgb-light-dark-standard", "1");
    return !mode || mode === "system" ? "dark" : mode;
  } catch { return "dark"; }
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
  try {
    const cloud=await request("/firebase/plan",{action:"status"});
    if (cloud.editor) { await webPlan.openWeb("szenenplan"); return; }
    organization=cloud.organization ?? "";
  } catch {}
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
  return cues && {fixtures, cues: repairScenes(cues, fixtures, {scenes: lightkeyWorkspace.scenes(), fixtures: state.fixtures})};
}
async function importOnline() {
  showOnlineResult("Online-Plan wird geladen …", true);
  try {
    const plan = await readOnlinePlan();
    const approved = readSharedPlan(plan);
    if (!approved) throw Error("Der Online-Plan ist ungültig.");
    const added = approved.fixtures.filter(fixture => !state.fixtures.some(local => local.id === fixture.id));
    if (state.fixtures.length + added.length > fixtureLimit) throw Error("Der Online-Plan enthält zu viele zusätzliche Geräte.");
    if (!await ask(`${approved.cues.length} Online-Szenen übernehmen? Geänderte Szenen werden im Pult angepasst, neue kommen auf die Seite „Online“. Es wird nichts gelöscht.`)) {
      showOnlineResult("Übernahme abgebrochen.");
      return;
    }
    invalidatePatchHistory();
    if (added.length) {
      state.fixtures.push(...added);
      state.lights.push(...added.map(newLight));
      if (!selected.size) selected.add(0);
      renderRig();
    }
    const sourceSlots = new Map(approved.fixtures.map((fixture, index) => [fixture.id, index]));
    const taken = lightkeyWorkspace.takeScenes(approved.cues.map(cue => ({...cue, lights: state.fixtures.map(fixture => {
      const source = cue.lights[sourceSlots.get(fixture.id)];
      return source ? {...source} : newLight();
    })})));
    onlineRevision = plan.revision;
    renderTransport();
    persist();
    showOnlineResult(`Online-Plan übernommen: ${taken.changed} Szenen geändert, ${taken.added} neu.${added.length ? " Neue Geräte kannst du im Patch zuordnen." : ""}`);
  } catch (error) {
    showOnlineError(error);
  }
}
async function publishLocalScenes() {
  if (workstation?.mode==="remote") {showOnlineResult("Synchronisiere Remote-Entwürfe im Synchronisationszentrum.");return;}
  showOnlineResult("Online-Plan wird geprüft …", true);
  try {
    const current = await readOnlinePlan();
    if (current.revision !== 0 && current.scenes.length && current.revision !== onlineRevision) {
      throw Error("Übernimm zuerst den aktuellen Online-Plan, bevor du Änderungen online speicherst.");
    }
    const all = lightkeyWorkspace.scenes(), scenes = all.slice(0, cueLimit).map(({cue, ...scene}) => ({...scene, name: scene.name.slice(0, 32)}));
    if (!scenes.length) throw Error("Es gibt noch keine Szene ohne Effekt, die sich online zeigen lässt.");
    if (!await ask(`${scenes.length} Szenen aus dem Pult als gemeinsamen Online-Plan speichern? Cues mit Effekten oder Sequenzen bleiben nur im Pult.${all.length > cueLimit ? ` Es passen höchstens ${cueLimit} Szenen in den Online-Plan.` : ""}`)) {
      showOnlineResult("Speichern abgebrochen.");
      return;
    }
    const plan = scenePlanExport({fixtures: state.fixtures, catalogue: state.catalogue, scenes, projectName: state.projectName, room: state.room,
      overlays: state.overlays, targets: state.aimTargets, cablePlan: state.cablePlan, typeOf: stageType, addressOf: stageAddress});
    const saved = await saveOnlinePlan({...plan, revision: current.revision});
    onlineRevision = saved.revision;
    showOnlineResult("Szenen online gespeichert.");
  } catch (error) {
    showOnlineError(error);
  }
}
function renderRig() {
  mixer.render([...new Set(state.fixtures.flatMap(fixture => fixture.groups))].sort((a, b) => a.localeCompare(b, "de")));
  lightkeyWorkspace?.patchChanged();
  renderStageOutput();
  renderPatchRows();
  renderSelection();
}

function renderSelection() {
  renderTest();
  workspace?.updateInspector();
}
function renderTransport() {
  if(wledFollow.active) {
    if(!session || incidentFrames) endWledLink();
    else wledFollow.update(state);
  }
  const ready = Boolean(session) && !busy && !incidentFrames;
  if (!ready || view !== "live" || tester) liveKeyboardArmed = false;
  field("live-keyboard").disabled = !ready || !window.lichtregie?.platform || Boolean(tester);
  field("live-keyboard").setAttribute("aria-pressed",String(liveKeyboardArmed));
  field("live-keyboard").textContent = liveKeyboardArmed ? "Live-Tasten freigegeben" : "Live-Tasten freigeben";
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
  mixer.setEnabled(ready);
  if (view==="music") musicWorkspace?.updateStatus();
  workspace?.patchButtons(!patchLocked() && view==="patch" && undoPatch.length>0,
    !patchLocked() && view==="patch" && redoPatch.length>0);
  renderDailyTest();
  updateWorkspaceStatus();
}
function render() {
  renderSelection();
  renderTransport();
  if (view === "patch") renderMonitor();
  if (view === "overview") workspace?.updateOverview();
}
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
field("appearance").addEventListener("change", event => setAppearance(event.target.value));
let desktopSettingsPending = false;
async function refreshDesktopSettings(change) {
  if (!window.lichtregie?.desktopSettings || desktopSettingsPending) return;
  desktopSettingsPending = true;
  const wake = field("keep-awake");
  const login = field("start-at-login");
  const full = field("open-full-screen");
  const notice = field("desktop-settings-error");
  const size = field("size");
  wake.disabled = login.disabled = full.disabled = true;
  try {
    const state = await window.lichtregie.desktopSettings(change);
    if (!state) return;
    wake.checked = state.wakeRequested;
    full.checked = state.fullScreen;
    if (state.size) {
      field("size-settings").hidden = false;
      size.value = String(state.size);
      settingsWindow.sync();
    }
    field("open-full-screen-status").textContent = state.fullScreen ? "Aktiv" : "Aus";
    full.disabled = false;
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
/** Size of the whole interface; the desktop app applies and remembers it. */
const setSize = value => refreshDesktopSettings({setting:"size",enabled:Number(value)});
field("size").addEventListener("change",event=>void setSize(event.target.value));
if (window.lichtregie?.desktopSettings) void refreshDesktopSettings();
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
  if (!openSettings("start")) return;
  field("window-layouts-panel").scrollIntoView({block:"start"});
  field("layout-open-stage").focus({preventScroll:true});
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
if (window.lichtregie) {
  field("update-setting").hidden = false;
  field("online-web").hidden = true;
  field("online-signin").hidden = false;
  if (window.lichtregie.updates) updateSettings = mountUpdateSettings(field("update-setting"), {...window.lichtregie.updates,
    openWeb: () => window.lichtregie.openSource("https://cmoere.github.io/lichtregie/download/")});
  field("online-signin").addEventListener("click", openOnline);
  window.lichtregie.onAppearance(setAppearance);
  // Full screen belongs to the window there: the way back stays in sight, and the space for the Mac's window buttons is free.
  const windowActions = root.querySelectorAll("[data-window-action]");
  for (const button of windowActions) button.addEventListener("click",()=>void window.lichtregie.fullScreen(button.dataset.windowAction));
  const showFullScreen=on=>{
    const node=field("fullscreen");
    root.dataset.fullScreen=String(on);
    for (const button of windowActions) button.hidden = !on;
    attachIcon(node,on?"shrink":"expand");
    node.title=localize(on?"Vollbild beenden":"Vollbild");
    node.setAttribute("aria-label",node.title);
  };
  window.lichtregie.onFullScreen?.(showFullScreen);
  void window.lichtregie.fullScreen?.().then(on=>{ if (on!==undefined) queueMicrotask(()=>showFullScreen(on)); });
  window.lichtregie.onSettings(section => {
    if (section === "window-layouts" && windowLayoutApi) openWindowLayoutSettings();
    else openSettings(section === "updates" ? "updates" : undefined);
  });
  if (window.lichtregie.desktopSettings) {
    field("desktop-settings").hidden = false;
    field("keep-awake").addEventListener("change",event=>refreshDesktopSettings({setting:"keepAwake",enabled:event.target.checked}));
    field("open-full-screen").addEventListener("change",event=>refreshDesktopSettings({setting:"fullScreen",enabled:event.target.checked}));
    field("start-at-login").addEventListener("change",event=>refreshDesktopSettings({setting:"login",enabled:event.target.checked}));
    window.addEventListener("focus",()=>{if (settingsWindow.opened) void refreshDesktopSettings();});
  }
}
setAppearance(savedAppearance());
field("black").addEventListener("click", () => {
  if (!session || busy || incidentFrames) return;
  if (dailyTestRun?.physical) {
    endDailyTest("cancelled");
    return;
  }
  session.dailyReady = false;
  if (!state.blackout) musicWorkspace?.stop();
  finishTest();
  state.blackout = !state.blackout;
  status(state.blackout ? "DMX läuft · Blackout" : "DMX läuft · das Licht folgt dem Pult");
  render();
  persist();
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
    start:()=>startDmx({loginTest:true}),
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

const canOfferPhysicalTest=()=>Boolean(session && !busy && !incidentFrames && !tester && !dailyTestRun?.physical && incidentMode==="show" &&
  workstation?.authorized && workstation.mode==="local" && !appLock?.locked && inventorySnapshot);
function renderDailyTest() {
  field("daily-banner").hidden = !dailyTestRun;
  field("daily-physical").disabled = !canOfferPhysicalTest();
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
  if (run.resume !== undefined && session && session===run.session) {
    session.dailyReady = false;
    if (run.resume) state.blackout = false;
    queueMicrotask(renderTransport);
  }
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
field("daily-preview").addEventListener("click",()=>{ settingsWindow.close(); beginDailyTest(false); });
field("daily-physical").addEventListener("click",async()=>{
  const current=session;
  if (!canOfferPhysicalTest() || !await ask("Für 60 Sekunden übernimmt der Test das Licht und bewegt freigegebene Geräte. Halte die Schwenkbereiche frei. Danach läuft das Pult weiter.","Test starten")) return;
  if (session!==current || !canOfferPhysicalTest()) return;
  settingsWindow.close();
  const dark=state.blackout;
  state.blackout=true;
  current.dailyReady=true;
  if (beginDailyTest(true)) dailyTestRun.resume=!dark;
  else { state.blackout=dark;current.dailyReady=false; }
  renderTransport();
});
field("daily-stop").addEventListener("click",()=>endDailyTest("cancelled"));

function renderTest() {
  const list = field("test-fixture");
  const names = state.fixtures.map(fixture => [fixture.id, fixture.name]);
  if (list.dataset.names !== JSON.stringify(names)) {
    list.dataset.names = JSON.stringify(names);
    list.replaceChildren(...names.map(([id, name]) => new Option(name, id)));
  }
  const fixture = selected.size === 1 ? state.fixtures[[...selected][0]] : null;
  list.value = fixture?.id ?? "";
  list.disabled = Boolean(tester);
  const mode = fixture && profileMode(fixture);
  const available = Boolean(mode && session?.destinations.some(output => output.universe === fixture.universe) && !busy);
  field("device-test").hidden = !names.length;
  field("test-device").disabled = !available && !tester;
  field("test-note").textContent = tester || available ? "" : mode || !fixture ? "Starte zuerst die DMX-Ausgabe." : "Für dieses Gerät gibt es kein Geräteprofil mit Kanalliste.";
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
  musicWorkspace?.stop();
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
    show:light=>{ if (tester!==test) return false; test.raw={}; test.light=light; renderTest(); return true; },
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
      renderTest();
    }, 750);
  }
  renderTest();
}

var stageOutputs = new Map();
function renderStageOutput() {
  stageOutputs.clear();
  for (const fixture of state.fixtures) {
    const sending = session?.destinations.some(output => output.universe === fixture.universe);
    const frame = sending ? session.lastFrames[fixture.universe] : null;
    let color = [0, 0, 0];
    let level = 0;
    if (frame) {
      const mode = profileMode(fixture);
      if (mode) {
        const readings = mode.channels.map(channel => ({...channel, value: frame[fixture.start + channel.number - 2] ?? 0}));
        color = ["red", "green", "blue"].map(key => Math.max(0, ...readings.filter(channel => channel.function === key).map(channel => channel.value)));
        const white = Math.max(0,...readings.filter(channel=>["white","warm-white","cold-white"].includes(channel.function)).map(channel=>channel.value));
        if (white) color = color.map(value=>Math.min(255,value+white));
        const dimmers = readings.filter(channel => channel.function === "dimmer");
        level = dimmers.length ? Math.max(...dimmers.map(channel => channel.value)) : Math.max(...color, 0);
        const axis = key => { const channel = readings.find(item => item.function === key); return channel ? channel.value / 255 : undefined; };
        stageOutputs.set(fixture.id, {pan: axis("pan"), tilt: axis("tilt")});
      } else {
        const [dimmer, red, green, blue] = fixture.channels;
        color = [red, green, blue].map(address => frame[address - 1] ?? 0);
        level = dimmer ? frame[dimmer - 1] : Math.max(...color);
      }
    }
    stageOutputs.set(fixture.id, {...stageOutputs.get(fixture.id), color, level: level / 255, live: Boolean(frame)});
  }
  scheduleStageView();
  renderTestValue();
}
function renderTestValue() {
  const test = state.fixtures.find(item => item.id === tester?.id);
  if (!test) return;
  const address = test.start + Number(field("test-channel").value) - 1;
  const value = session?.lastFrames[test.universe]?.[address - 1];
  field("test-sent").textContent = Number.isInteger(value) ? "Gesendet " + value : "Ausgabe aus";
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
  if (!await ask("Dieses Projekt durch die Sicherung ersetzen?","Ersetzen")) return;
  editingPatch();
  rememberPatch();
  reloadProject(project);
  field("project-status").textContent = "Projekt aus der Sicherung übernommen.";
}

// The patch can be changed while the light is on: the outputs follow by themselves (see watchOutput).
const patchLocked=()=>Boolean(busy || tester || incidentFrames || dailyTestRun?.physical);
function editingPatch() {
  if (patchLocked()) throw Error("Beende zuerst den laufenden Test oder das gehaltene Signal, um den Patch zu ändern.");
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
  state = ensureShowIds(project);
  // First of all the desk changes over: everything below looks at the patch, and a desk that still held
  // the project before would write its pages and presets into the new one.
  lightkeyWorkspace?.reload(state.lightkey);
  musicWorkspace?.reload(state.musicShow);
  selected = new Set(state.fixtures.length ? [0] : []);
  renderRig();
  renderDmx();
  if (view === "patch") renderPatch();
  if (save) persist();
  void completeWheels();
}
/** Profiles from before 0.41 get the names and colours of their colour and gobo wheels back; no DMX value changes. */
async function completeWheels() {
  const project=state,lost=Object.values(project.catalogue ?? {}).filter(namesLost);
  if (!lost.length) return;
  try {
    const response=await fetch("/fixture-catalogue-data.json");
    if (!response.ok) return;
    const catalogue=await response.json(),wanted=new Set(lost.map(profile=>profile.id));
    const fresh=new Map(catalogue.fixtures.filter(({wheels})=>wheels).flatMap(entry=>{ try { const [profile]=importProfiles([entry]); return wanted.has(profile.id) ? [[profile.id,profile]] : []; } catch { return []; } }));
    if (state!==project || !lost.reduce((sum,profile)=>sum+nameWheels(profile,fresh.get(profile.id)),0)) return;
    persist();
    lightkeyWorkspace?.profilesChanged();
  } catch { /* Without the catalogue the ranges keep their numbers. */ }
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
      shortName: override?.shortName !== undefined ? cleanText(override.shortName, 20) : cleanText(options.shortName, 20 - suffix.length) + (options.shortName ? suffix : ""),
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
    for (const cue of allCues(state)) cue.lights.push(cloneLight(cue.lights[index]));
  }
  selected = new Set(proposed.slice(state.fixtures.length).map((_, index) => state.fixtures.length + index));
  state.fixtures = proposed;
  patchedDevicesChanged();
  return true;
}

async function deleteDevices(ids) {
  editingPatch();
  const count = state.fixtures.filter(fixture => ids.includes(fixture.id)).length;
  if (!count || !await ask(count + " Gerät(e) samt ihren Werten aus allen Szenen entfernen?","Entfernen")) return false;
  editingPatch();
  const kept = state.fixtures.flatMap((fixture, index) => ids.includes(fixture.id) ? [] : [index]);
  rememberPatch();
  state.fixtures = kept.map(index => state.fixtures[index]);
  state.lights = kept.map(index => state.lights[index]);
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
      const {showCount, ...attributes} = options ?? {};
      Object.assign(input, attributes);
      if (showCount) {
        const counter = document.createElement("small");
        counter.className = "pgb-name-count";
        counter.id = `pgb-local-dialog-count-${name}`;
        input.setAttribute("aria-describedby", counter.id);
        const update = () => { counter.textContent = `${input.value.length}/${input.maxLength}`; };
        input.addEventListener("input", update);
        input.value = value ?? "";
        update();
        label.append(input, counter);
      }
    }
    input.value = value ?? "";
    input.setAttribute("aria-label",labelText);
    if (input.type === "checkbox") input.checked = value === true;
    if (!input.parentNode) label.append(input);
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
  save.className = "lk-primary";
  actions.append(save);
  form.append(problem, actions);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    try {
      const values = Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name,
        input.type === "checkbox" ? input.checked : input.type === "number" ? input.valueAsNumber : input.value]));
      const result = submit(values);
      // Most forms answer at once; some ask another question first.
      if ((result instanceof Promise ? await result : result) !== false) dialog.close();
    } catch (error) {
      problem.textContent = error.message;
    } finally { save.disabled = false; }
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
    ["kind", "Ausgang", kind, [["virtual", "Kein DMX-Ausgang"], ["usb", "USB-DMX"], ["artnet", "Art-Net · Unicast"], ["sacn", "sACN"]]],
    ["path", "Erkannter serieller Anschluss", "", [["", "Anschluss wählen"]]],
    ["profile", "Interface-Protokoll", profile, [["", "Protokoll wählen"], ["eurolite-mk2", "EUROLITE MK2 · seriell (VCP)"],
      ["eurolite-direct", "EUROLITE MK2 · direktes USB (macOS)"], ["usb-dmx-pro", "Enttec USB-DMX Pro oder kompatibel"]]],
    ["priority","sACN-Priorität · Standard 100",universe.priority ?? 100,{type:"number",min:1,max:200}],
    ["multicast","sACN-Multicast · an alle Empfänger dieses Universums senden",universe.multicast,{type:"checkbox"}],
    ["host", "IPv4-Adresse des Nodes", universe.multicast ? "" : universe.host, {placeholder: "192.168.1.50", maxLength: 15}],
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
        void tell("Verschiebe zuerst die gepatchten Geräte in ein anderes Universum.");
        return;
      }
      rememberPatch();
      state.universes = state.universes.filter(item => item.id !== universe.id);
      patchedDevicesChanged();
      dialog.close();
    }));
  });
  inputs.profile.parentElement.after(feedback);
  const discovery=document.createElement("section"), networks=document.createElement("select"), result=document.createElement("p");
  discovery.className="lp-field";
  networks.setAttribute("aria-label",localize("Netzwerk"));
  result.setAttribute("role","status");
  const search=button("Art-Net-Nodes suchen",async()=>{
    search.disabled=true;
    result.textContent=localize("Suche läuft …");
    try {
      const {nodes}=await request("/artnet/discovery",{address:networks.value});
      result.replaceChildren();
      if (!nodes.length) result.textContent=localize("Keine DMX-Ausgänge gefunden.");
      for (const node of nodes) {
        const choose=button("Übernehmen",()=>{
          inputs.host.value=node.host;
          inputs.address.value=String(node.address);
          result.textContent=localize("Bitte prüfe Adresse und Universum vor dem Speichern.");
        });
        choose.textContent=node.name+" · "+node.host+" · U"+node.address;
        result.append(choose);
      }
    } catch (error) {result.textContent=error.message;}
    finally {search.disabled=!networks.value;}
  });
  search.disabled=true;
  discovery.append(networks,search,result);
  inputs.host.parentElement.after(discovery);
  let queried=false;
  async function loadNetworks(){
    queried=true;
    try {
      const data=await request("/artnet/discovery",{});
      for (const net of data.networks) networks.add(new Option(net.name+" · "+net.address,net.address));
      search.disabled=!networks.value;
      if (!networks.value) result.textContent=localize("Kein Netzwerk verfügbar.");
    } catch(error){result.textContent=error.message;queried=false;}
  }
  function selectedPort() {
    return assignedUsbPort({kind:"usb", profile:inputs.profile.value, path:chosenPath, identity:chosenIdentity}, usbPorts);
  }
  inputs.multicast.addEventListener("change",visibleFields);
  function visibleFields() {
    const usb = inputs.kind.value === "usb";
    const network = ["artnet", "sacn"].includes(inputs.kind.value);
    for (const key of ["profile", "path"]) inputs[key].parentElement.hidden = !usb;
    for (const key of ["host", "address"]) inputs[key].parentElement.hidden = !network;
    discovery.hidden=inputs.kind.value!=="artnet";
    if (!discovery.hidden && !queried) void loadNetworks();
    inputs.priority.parentElement.hidden = inputs.kind.value !== "sacn";
    inputs.priority.disabled = inputs.kind.value !== "sacn";
    inputs.multicast.parentElement.hidden = inputs.kind.value !== "sacn";
    inputs.host.parentElement.hidden = !network || inputs.kind.value==="sacn" && inputs.multicast.checked;
    inputs.address.min = inputs.kind.value==="sacn" ? 1 : 0;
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

/** Carries the values of a fixture over to the matching channels of another mode. Call it before the patch changes. */
function modeReport(device,next) {
  const old=profileMode(device), index=state.fixtures.indexOf(device);
  if (!old || !next) return "Kein Vergleich möglich. Vorhandene Kanalwerte können verloren gehen.";
  const looks=[state.lights[index],...Array.from(allCues(state),cue=>cue.lights[index]),...state.presets.map(preset=>preset.lights[device.id])];
  const {changes,added,lost,affected,effects}=previewMigration(old,next,looks);
  const moved=changes.filter(({source,target})=>!target || source.number!==target.number || source.fine!==target.fine);
  const slot=c=>c.number+(c.fine ? "/"+c.fine : "");
  const program=lightkeyWorkspace.program;
  const ids=Object.keys(program.fixtures).filter(uuid=>program.fixtures[uuid]?.fixture===device.id);
  const review=Object.values(program.presets).filter(preset=>ids.some(uuid=>
    preset.fixtures?.[uuid] || preset.effects?.some(effect=>effect.fixtures?.includes(uuid))));
  const titles=review.slice(0,4).map(p=>p.name || "Preset").join(", ");
  return [old.name+" → "+next.name+" · "+old.footprint+" → "+next.footprint+" DMX-Kanäle",
    changes.filter(c=>c.target).length+" zugeordnet · "+added+" neu · "+changes.filter(c=>!c.target).length+" ohne Ziel",
    lost ? "Achtung! "+lost+" Werte in "+affected+" Lichtständen, Szenen oder Presets entfallen." : "Keine Verluste bei den geprüften DMX-Einzelwerten.",
    review.length ? "Prüfe im Pult "+review.length+" verwendete Presets · "+titles+(review.length>4 ? " …" : "") : "",
    effects ? effects+" Pixeleffekte verlieren Kanäle." : "",
    ...moved.sort((a,b)=>Number(!!a.target)-Number(!!b.target)).slice(0,8).map(({source,target})=>
      (source.name||source.function)+" · "+slot(source)+" → "+(target ? slot(target) : "entfällt")),
    moved.length>8 ? "… und "+(moved.length-8)+" weitere Änderungen" : ""].filter(Boolean).join("\n");
}

function migrateMode(device, next) {
  const index = state.fixtures.indexOf(device);
  const previous = profileMode(device);
  state.lights[index] = migrateLook(state.lights[index], previous, next);
  for (const cue of allCues(state)) cue.lights[index] = migrateLook(cue.lights[index], previous, next);
  for (const preset of state.presets) {
    if (preset.lights[device.id]) preset.lights[device.id] = migrateLook(preset.lights[device.id], previous, next);
  }
}

function editDevices(ids) {
  editingPatch();
  const chosen = state.fixtures.filter(fixture => ids.includes(fixture.id));
  if (!chosen.length) return;
  const device = chosen.length === 1 ? chosen[0] : null;
  const latest = device?.profileRef && library.getProfile(device.profileRef.id);
  const revisions = latest && latest.revision > device.profileRef.revision ? [device.definition, latest] : [device?.definition].filter(Boolean);
  const modeOptions = revisions.flatMap(profile => profile.modes.map(mode => [profile.revision + ":" + mode.id,
    mode.footprint + " Kanäle · " + mode.name + " · Version " + profile.revision]));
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
  showForm(device?.name || "Gruppen für ausgewählte Geräte setzen", fields, async values => {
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
        !await ask("Sind diese Bewegungsgrenzen am Gerät in der angegebenen Position und im gewählten Modus geprüft?")) return false;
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
    if (modeChanges) {
      const report=modeReport(device,profileMode(proposed[state.fixtures.indexOf(device)]));
      if (!await ask(report+"\nPrüfe anschließend die Szenen und stelle am Gerät den gewählten Modus ein.","Modus wechseln")) return false;
      editingPatch();
    }
    rememberPatch();
    if (modeChanges) {
      migrateMode(device, profileMode(proposed[state.fixtures.indexOf(device)]));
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
    universes: state.universes, active: view === "patch", locked: patchLocked(),
    canUndo: Boolean(undoPatch.length), canRedo: Boolean(redoPatch.length)
  });
  workspace?.patchButtons(!patchLocked() && undoPatch.length>0,!patchLocked() && redoPatch.length>0);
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
  ["sacn", "sACN (E1.31)", "node", "Unicast an einen Empfänger oder Multicast für ein ganzes Universum."]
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
  if (state.fixtures.length >= fixtureLimit || patchLocked()) return;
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
    state.fixtures.push(fixture);
    state.lights.push(newLight());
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
  if (patchLocked()) return;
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
  field("dmx-configure").disabled = !chosen || patchLocked();
  field("dmx-assignment-probe").disabled = chosen?.kind !== "usb" || Boolean(session || busy);
  renderOutputStatus();
}
async function request(path, data, {signal} = {}) {
  const headers = {"X-Lichtpult-Key": dmxKey};
  const timeout = AbortSignal.timeout(["/profiles/ai/analyze","/local-assistant/chat"].includes(path) ? 900000 :
    ["/hue","/artnet/discovery","/outputs/start","/inventory","/show-workspace","/inspection-portal"].includes(path) ? 15000 : ["/project-library","/change-history"].includes(path) ? 30000 :
    path === "/music/osc" && data ? 7000 : path === "/firebase/workspace" ? (String(data?.action).startsWith("inventory-") ? 300000 : 28000) :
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
  noteRequest(path,data,result);
  return result;
}
/** Everything that changes something outside the project goes through request(): it stands in the history as well. */
function noteRequest(path,data,result) {
  try {
    const entry=describeRequest(path,data,result,{labelOf:id=>{const item=inventorySnapshot?.assets?.find(asset=>asset.id===id); return item ? [item.label,item.data?.name].filter(Boolean).join(" · ") : "";}});
    if (entry) recordHistory(entry.message,{level:"change",area:entry.area,changes:entry.changes});
    if (path==="/firebase/plan" && Array.isArray(result?.history)) importHistory(result.history);
  } catch { /* The request itself went well. */ }
}
const viewAreas={start:"Startseite",live:"Live",setup:"Bühnenansicht",patch:"Geräte",outputs:"DMX-Ausgabe",settings:"Einstellungen",
  overview:"Übersicht",assistant:"LUMI",notices:"Verlauf",incident:"Notfall",events:"Veranstaltungen",cloud:"Online",projects:"Projekte",
  music:"Musik",protocols:"Protokolle",lightkey:"Lightkey",streamdeck:"Stream Deck","room-control":"Room Control",help:"Hilfe"};
function status(label, level = "info") {
  field("dmx-status").textContent = label;
  if (view==="live") lightkeyWorkspace?.say(label,level);
  try { recordHistory(label,{level,area:viewAreas[view] ?? "",project:state?.projectName ?? ""}); } catch {}
  if (notices[0]?.message !== label) {
    notices.unshift({message:label,level,time:Date.now()});
    notices.splice(80);
  }
  if (view === "notices") renderNotices();
  updateWorkspaceStatus();
}
function renderDmx() {
  const toggle = field("dmx-toggle");
  toggle.checked = outputWanted;
  toggle.disabled = busy || Boolean(session && incidentMode==="incident");
  toggle.dataset.live = String(Boolean(session));
  window.lichtregie?.reportOutput?.(Boolean(session));
  const detailElement = field("dmx-problem-detail");
  const detail = outputProblem.split("\n").map(line=>localize(line)).join("\n");
  if (detailElement.textContent !== detail) detailElement.textContent = detail;
  field("dmx-problem-banner").hidden = !outputProblem;
  field("manual-patch").disabled = patchLocked();
  renderInterfaceChip();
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
  // While DMX runs, the direct USB driver belongs to the output; its last result stays valid.
  const running = Boolean(session);
  portScan = Promise.allSettled([request("/ports"),running ? {supported:directUsbSupported,devices:directUsbCandidates} : request("/eurolite-usb")]).then(([serial, direct]) => {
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
  const protocol=usbUniverses.find(item=>assignedUsbPort(item,usbPorts))?.profile;
  const assignedName=protocol==="usb-dmx-pro" ? "USB-DMX Pro" : "EUROLITE MK2";
  if (session) {
    const lost=session.missing.length, name=assigned[0] ? `DMX läuft · ${assignedName}` : network.length ? "DMX läuft · Netzwerk" : "DMX läuft";
    return lost ? {state:"found",text:lost>1 ? `DMX läuft · ${lost} Interfaces fehlen` : "DMX läuft · 1 Interface fehlt",
      detail:"Die übrigen Universen laufen. Das fehlende Interface wird nach dem Anstecken von selbst übernommen."} : {state:"running",text:name,detail:"Das Licht folgt dem Pult. Klicken für die Einstellungen der DMX-Ausgabe."};
  }
  if (!outputWanted) return {state:"off",text:"DMX ausgeschaltet",detail:"Klicken, um die Ausgabe unter DMX-Ausgabe wieder einzuschalten."};
  if (busy) return {state:"checking",text:"DMX wird verbunden …"};
  if (workstation?.mode==="remote") return {state:"none",text:"Vorbereitung ohne Licht",detail:"Im Vorbereitungsmodus wird kein echtes Licht angesteuert."};
  if (!session && !outputProblem && roomWaits()) return {state:"ready",text:"Raumsteuerung hat das Licht",detail:"Übernimm die Steuerung unter „Room Control“, wenn du hier Licht machen willst."};
  if (outputProblem) return {state:"error",text:"DMX wartet · Grund ansehen",detail:outputProblem.split("\n")[0]};
  if (!portScanComplete && portScan) return {state:"checking",text:"Interface wird gesucht …"};
  if (usbUniverses.length > 1) {
    const complete = assigned.length === usbUniverses.length && new Set(assigned).size === assigned.length;
    return {state:complete ? "ready" : "found", text:`USB-Interfaces: ${new Set(assigned).size} von ${usbUniverses.length} bereit`,
      detail:complete ? "Alle zugeordneten USB-Interfaces sind angeschlossen." : "Prüfe fehlende oder doppelte Zuordnungen unter DMX-Ausgabe."};
  }
  if (assigned.length) return {state:"ready",text:`Interface bereit · ${assignedName}`,
    detail:workstation?.authorized ? "Die Ausgabe startet gleich von selbst." : "Dieser Computer darf noch kein echtes Licht steuern. Klicken, um ihn freizugeben."};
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
field("interface-chip").addEventListener("click",()=>{
  if (!session && roomWaits()) return showView("room-control");
  if (!session && interfaceStatus().state==="ready" && !workstation?.authorized && authorizeComputer()) return;
  showView("outputs");
});
setInterval(()=>void watchOutput(),1000);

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
  endWledLink();
  clearInterval(transmission);
  transmission = null;
  session = null;
  if (dailyTestRun?.physical) endDailyTest("interrupted",{reason:"Die DMX-Ausgabe wurde beendet."});
  musicWorkspace?.stop();
  mixer.reset();
  clearIncident();
  finishTest();
  renderStageOutput();
}
/** Lights whose profile only lacks a shutter value that is documented elsewhere: ask once, then they can be used. */
/** Modes in which scenes can colour or dim the fixture, if the one in the patch cannot. */
function betterModes(fixture) {
  const mode=profileMode(fixture);
  return !mode || mixes(mode) ? [] : fixture.definition.modes.filter(item=>mixes(item)).sort((a,b)=>b.footprint-a.footprint);
}
/** Blocked fixtures in a mode that only calls up fixed colours: ask once which mode is set on the fixture. */
async function offerModeChange() {
  const groups=Object.values(Object.groupBy(state.fixtures.filter(fixture=>occupied(fixture).length && outputBlock(fixture) && betterModes(fixture).length),
    fixture=>profileKey(fixture.definition.id,fixture.definition.revision)+":"+fixture.profileRef.modeId));
  for (const group of groups) {
    const project=state,modes=betterModes(group[0]),dialog=field("local-dialog");
    if (dialog.open) return;
    const names=group.map(fixture=>fixture.shortName || fixture.name).join(", ");
    const closed=new Promise(resolve=>dialog.addEventListener("close",resolve,{once:true}));
    showForm(localize("DMX-Modus richtigstellen")+": "+names,[["mode",
      "Welcher Modus ist am Gerät eingestellt?",modes[0].id,
      modes.map(mode=>[mode.id,mode.footprint+" "+localize("Kanäle")+" · "+mode.name])]],values=>{
      if (state!==project) return;
      editingPatch();
      const changed=new Map(group.map(fixture=>[fixture,bindDefinition({...fixture,profileRef:{...fixture.profileRef,modeId:values.mode}},fixture.definition)]));
      const proposed=state.fixtures.map(fixture=>changed.get(fixture) ?? fixture);
      checkFixturePatch(proposed);
      rememberPatch();
      for (const [fixture,next] of changed) migrateMode(fixture,profileMode(next));
      state.fixtures=proposed;
      patchedDevicesChanged();
    },({inputs})=>{
      const hint=document.createElement("p");
      hint.textContent=localize("Im Patch steht ein Modus, der nur feste Farben und Programme abruft. Szenen können das Gerät darin nicht färben oder dimmen. Die Startadresse bleibt gleich.");
      inputs.mode.closest("label").before(hint);
    });
    await closed;
    if (state!==project) return;
  }
}
async function offerDocumentedRanges() {
  const universes=new Set(state.universes.filter(item=>item.kind!=="virtual").map(item=>item.id));
  const gaps=documentedGaps(state.fixtures.filter(fixture=>universes.has(fixture.universe) && occupied(fixture).length));
  if (!gaps.length) return;
  const models=[...new Map(gaps.map(item=>[item.fixture.definition.model,item])).values()];
  const lines=models.map(item=>`${item.fixture.definition.model} (${gaps.filter(other=>other.source===item.source).map(other=>other.fixture.shortName || other.fixture.name).join(", ")}): `+
    localize(`${item.open[0]} bis ${item.open[1]} = offen.`)+" "+localize(item.certain ? "So dokumentiert." : "Die Quelle ist sich hier nicht ganz sicher. Prüfe einmal, ob die Lampe ruhig leuchtet.")+` ${item.source}`);
  const project=state;
  // Agreed once on this computer: the same model is not asked about again.
  const agreedKey="pgb-light-documented-ranges",agreed=(()=>{try{return JSON.parse(localStorage.getItem(agreedKey)) || [];}catch{return [];}})();
  if (!models.every(item=>agreed.includes(item.source)) && !await ask(localize("Für diese Scheinwerfer fehlt im Projekt der Wert für Dauerlicht ohne Blitzen. Dokumentierte Werte übernehmen?")+"\n\n"+lines.join("\n"),"Übernehmen")) return;
  if (state!==project || session || busy) return;
  try{localStorage.setItem(agreedKey,JSON.stringify([...new Set([...agreed,...models.map(item=>item.source)])]));}catch{}
  for (const {fixture,open} of gaps) {
    applyDocumentedShutter(fixture.definition,open);
    lightkeyWorkspace.setShutterRange(fixture.id,open);
  }
  invalidatePatchHistory();
  persist();
}
/* The DMX output runs by itself: as soon as a matching interface is there, the light follows the desk.
   One switch (DMX-Ausgabe → "DMX automatisch ausgeben") turns it off on this computer. */
const outputSwitchKey="pgb-light-dmx-output";
let outputWanted=(()=>{try{return localStorage.getItem(outputSwitchKey)!=="off";}catch{return true;}})();
let autoReady=false,watching=false,retryAt=0,nextScan=0,refusedKey="",authorizationAsked=false,litShow=null;
const declinedRanges=new Set();
async function setOutput(on) {
  outputWanted=on;
  refusedKey="";
  retryAt=nextScan=0;
  authorizationAsked=false;
  if (on) declinedRanges.clear();
  else {
    await stopDmx();
    // A held signal or the emergency mode keeps the output on.
    if (session) outputWanted=true;
    else { outputProblem="";status("DMX-Ausgabe ausgeschaltet"); }
  }
  try{localStorage.setItem(outputSwitchKey,outputWanted?"on":"off");}catch{}
  renderDmx();
  if (on) await watchOutput();
}
/** Asks once whether this computer may control real light (the desktop app shows its own question). */
function authorizeComputer() {
  if (workstation?.authorized || workstation?.remoteOnly || workstation?.mode==="remote" || !window.lichtregie?.authorizeLocalWorkspace) return false;
  authorizationAsked=true;
  remoteWorkspace?.leaveRemote();
  return true;
}
const outputPaused=()=>busy || tester || dailyTestRun || incidentFrames || incidentMode!=="show" || !field("login-banner").hidden ||
  Boolean(document.querySelector("dialog[open]"));
async function watchOutput() {
  if (watching || !autoReady || outputPaused()) return;
  watching=true;
  try {
    const now=performance.now();
    if ((!session || session.missing.length) && now>=nextScan) { nextScan=now+3000;await refreshPorts(); }
    if (outputPaused()) return;
    if (session) {
      const {ready}=openRoutes(state,usbPorts,session.usb);
      if (!ready.length) await stopDmx();
      else if (outputKey(state,ready)!==session.key) await reopenOutput();
      return;
    }
    if (!outputWanted || appLock?.mode==="full" || !workstation || workstation.mode==="remote" || workstation.remoteOnly) return;
    if (!portScanComplete && !openRoutes(state,usbPorts).ready.length) return;
    if (!openRoutes(state,usbPorts).ready.length) {
      if (roomWaits()) {
        if (outputProblem) outputProblem="";
        renderDmx();
        return;
      }
      if (isDemo() || !matchingInterface(state,usbPorts)) {
        // Nothing to connect: an old error message would only confuse.
        if (outputProblem) { outputProblem="";renderDmx(); }
        return;
      }
      if (now<retryAt || (workstation.authorized && !await assignInterface())) return;
    }
    if (now<retryAt) return;
    const {ready}=openRoutes(state,usbPorts);
    if (ready.length && outputKey(state,ready)===refusedKey) return;
    if (!workstation.authorized) { if (!authorizationAsked) authorizeComputer();return; }
    await startDmx({quiet:true});
  } finally { watching=false; }
}
/** The demo show belongs to an invented rig: it never takes over a real interface by itself. */
/** Outputs this computer may open now: those of the room server only while the control is here. */
let roomControl=null,roomPicture=null;
function openRoutes(...rest) {
  const routes=outputRoutes(...rest);
  return roomControl ? {...routes,ready:routes.ready.filter(item=>!roomControl.blocks(item))} : routes;
}
const roomWaits=()=>Boolean(roomControl) && outputRoutes(state,usbPorts).ready.some(item=>roomControl.blocks(item));
const isDemo=()=>state.projectName==="Demo-Projekt" || state.fixtures.some(fixture=>String(fixture.id).startsWith("demo-"));
async function assignInterface() {
  const match=isDemo() ? null : matchingInterface(state,usbPorts);
  if (!match) return false;
  const project=state,{port,universe}=match;
  let profile="eurolite-direct";
  busy=true;renderDmx();
  try {
    if (!port.direct) {
      await request("/probe",{path:port.path,profile:"eurolite-mk2",identity:port.identity});
      // Only a USB-DMX Pro answers this question; everything else with this chip is driven like the EUROLITE MK2.
      profile=await request("/probe",{path:port.path,profile:"usb-dmx-pro",identity:port.identity}).then(()=>"usb-dmx-pro",()=>"eurolite-mk2");
    }
  } catch (error) {
    retryAt=performance.now()+4000;
    outputProblem=error.message;
    return false;
  } finally { busy=false;renderDmx(); }
  if (state!==project) return false;
  const next=normalizeUniverse({...universe,kind:"usb",path:port.path,identity:port.identity,profile});
  if (!next) return false;
  rememberPatch();
  state.universes=state.universes.map(item=>item.id===next.id ? next : item);
  patchedDevicesChanged();
  status(`${interfaceName(port)} · ${localize("automatisch zugeordnet")}: ${next.name}`);
  return true;
}
/** Patch, project or interfaces changed while the light is on: open the outputs again and hold the picture meanwhile. */
async function reopenOutput() {
  const current=session,hold=current.lastFrames;
  busy=true;
  clearInterval(transmission);
  transmission=null;
  try { await request("/outputs/stop",{id:current.id,safeFrames:hold,reopening:true}); } catch { /* The connection was already gone. */ }
  session=null;
  endWledLink();
  busy=false;
  await startDmx({quiet:true,hold});
  if (!session) {
    forgetSession();
    // The outputs did not open again: the room server continues with the last picture.
    if (roomControl?.link.owns) await request("/room-control",{action:"release"}).catch(()=>{});
  }
}
/** Fixtures without a documented safe value stay dark instead of blocking the whole rig. */
let blockedCache=new WeakMap();
function outputBlock(fixture) {
  if (!fixture.definition) return "";
  const modes=blockedCache.get(fixture.definition) ?? new Map(),mode=fixture.profileRef?.modeId;
  // The answer is kept per profile and mode, so it must not carry the name of the first fixture asked.
  if (!modes.has(mode)) {
    let problem="";
    try { assertSafeProfiles([fixture]); }
    catch (error) {
      problem=betterModes(fixture).length ? "„\0“ steht im Patch auf einem Modus, der nur feste Farben und Programme abruft. Wähle im Patch den Modus, der am Gerät eingestellt ist." :
        error.message.replaceAll("„"+fixture.name+"“","„\0“");
    }
    modes.set(mode,problem);
    blockedCache.set(fixture.definition,modes);
  }
  return modes.get(mode).replaceAll("\0",()=>fixture.name);
}
function sendable(show) {
  const allowed=show.fixtures.map(fixture=>!outputBlock(fixture));
  return allowed.every(Boolean) ? show : {...show,fixtures:show.fixtures.filter((_,index)=>allowed[index]),lights:show.lights.filter((_,index)=>allowed[index])};
}
function outputFrames(show,...rest) {
  const universeIds=rest[4],frames=outputUniverseLevels(sendable(show),...rest);
  // A universe that was just removed from the project stays dark until the outputs are opened again.
  for (const id of universeIds ?? []) frames[id] ??= Array(512).fill(0);
  return frames;
}
async function startDmx({loginTest=false,quiet=false,hold=null}={}) {
  cancelLoginTest?.();
  if(loginTest && (!loginAllowed() || appLock?.locked!==false)) return;
  if (busy || session) return;
  if (!workstation?.authorized || workstation.mode==="remote") return;
  if (!loginTest && !declinedRanges.has(state.showId)) {
    declinedRanges.add(state.showId);
    await offerModeChange();
    await offerDocumentedRanges();
  }
  if (busy || session) return;
  const project=state,dark=state.blackout,again=litShow===state.showId;
  busy = true;
  renderDmx();
  let nextView = "patch",connecting=false,key="";
  try {
    checkFixturePatch(state.fixtures);
    let {ready,missing}=openRoutes(state,usbPorts);
    key=outputKey(state,ready);
    nextView = "outputs";
    if (!ready.length) throw Error(missing.length ? "Das zugeordnete DMX-Interface ist nicht angeschlossen." : "Ordne einem gepatchten Universum einen physischen DMX-Ausgang zu.");
    if (loginTest) ready=ready.filter(item=>item.kind==="usb");
    if (!ready.length) throw Error("Ordne einem gepatchten Universum einen physischen DMX-Ausgang zu.");
    let destinations=ready.map(({id, name, ...route}) => ({universe: id, ...route}));
    const universeIds = new Set(destinations.map(output => output.universe));
    const activeFixtures = state.fixtures.filter(fixture => universeIds.has(fixture.universe) && occupied(fixture).length);
    nextView = "patch";
    blockedCache=new WeakMap();
    for (const fixture of activeFixtures) assertShowFixture(fixture);
    const skipped=activeFixtures.filter(outputBlock);
    if (skipped.length===activeFixtures.length) throw Error([...new Set(skipped.map(fixture=>localize(outputBlock(fixture))))].join("\n"));
    connecting=true;
    nextView = "outputs";
    if (!inventorySnapshot) {
      if (!await refreshInventory() && !loginTest) {
        throw Error("Die Anlagenfreigaben konnten nicht gelesen werden. Prüfe den Inventarzugriff und versuche es erneut.");
      }
    }
    if (destinations.some(route => route.kind === "usb" && route.identity)) {
      await refreshPorts();
      destinations = resolveUsbRoutes(destinations,usbPorts);
    }
    if(loginTest && (!inventorySnapshot || !await loginUnlocked() ||
      appLock?.locked!==false || !loginAllowed())) return;
    if (state!==project || (!loginTest && !outputWanted)) return;
    const safeFrames = outputFrames({...state, blackout:true},0,null,null,null,universeIds);
    const first = Object.fromEntries(Object.entries(safeFrames).map(([id,levels])=>[id,hold?.[id] ?? roomPicture?.frames.get(Number(id)) ?? levels]));
    const open=await request("/outputs/start", {outputs:destinations,frames:first,safeFrames,
      fixturePatch:incidentFixturePatch(activeFixtures.filter(fixture=>!outputBlock(fixture)))});
    state.blackout = true;
    session = {id:open.id,showId:state.showId,destinations,universeIds,key,missing,usb:new Map(destinations.filter(route=>route.kind==="usb").map(route=>[route.universe,ready.find(item=>item.id===route.universe).path])),
      lastFrames:open.frames || first,lastSentAt:Date.now(),sending:false,dailyReady:!open.mode};
    refusedKey="";
    outputProblem = skipped.length ? localize("Diese Geräte bleiben dunkel, weil ein sicherer Wert fehlt:")+"\n"+skipped.map(fixture=>`${fixture.shortName || fixture.name}: ${localize(outputBlock(fixture))}`).join("\n") : "";
    if (open.mode) {
      incidentPlanAvailable=true;
      applyApprovedOutput(open);
    }
    transmission = setInterval(transmit, 40);
  } catch (error) {
    if (connecting) retryAt=performance.now()+4000; else refusedKey=key;
    if (outputProblem!==error.message) {
      outputProblem = error.message;
      if (!quiet) showView(nextView);
      status(error.message,"error");
    }
  } finally {
    busy = false;
    if (session) {
      if (!loginTest) lightkeyWorkspace.setLive(true);
      if (incidentMode !== "show" || incidentFrames) {
        status("DMX aktiv · Freigegebener Übergangs- oder Notfallzustand");
      } else if (loginTest) {
        const owner=session;
        const open=await window.lichtregie.unlocked().catch(()=>false);
        if(session===owner && !busy && !incidentFrames && incidentMode==="show") {
          if(!open || !loginAllowed() || !beginDailyTest(true,true)) await stopDmx();
        }
      } else {
        // The light follows the desk at once. After a short interruption a blackout stays a blackout.
        session.dailyReady = false;
        state.blackout = again && dark;
        const scene = !again && lightkeyWorkspace.startScene();
        litShow = state.showId;
        status(scene ? "DMX läuft · Startszene wird ausgegeben" : state.blackout ? "DMX läuft · Blackout" : "DMX läuft · das Licht folgt dem Pult");
      }
    }
    renderDmx();
    if (!session && view === "outputs") void refreshInterfaces();
  }
}
/** After a takeover the light of the room stays until the desk has something to show; then it fades over. */
const roomFade=3000;
function blendRoomPicture(frames,universeIds,now) {
  const {frames:held}=roomPicture;
  if (!roomPicture.since) {
    if (!state.blackout && now-(roomPicture.looked ?? 0)<200) { for (const [id,levels] of held) if (frames[id]) frames[id]=[...levels];return; }
    roomPicture.looked=now;
    const dark=outputFrames({...state,blackout:true},0,null,null,null,universeIds);
    const shows=state.blackout || [...held.keys()].some(id=>frames[id]?.some((value,index)=>value!==dark[id]?.[index]));
    if (!shows) { for (const [id,levels] of held) if (frames[id]) frames[id]=[...levels];return; }
    roomPicture.since=now;roomPicture.maps=fadeMap(state.fixtures);
  }
  const share=Math.min(1,(now-roomPicture.since)/roomFade);
  for (const [id,levels] of held) if (frames[id]) frames[id]=blendLevels(levels,frames[id],share,roomPicture.maps.get(id) ?? null);
  if (share>=1) roomPicture=null;
}
async function transmit() {
  const current = session;
  if (!current || current.sending || busy) return;
  current.sending = true;
  try {
    const now=performance.now();
    const musicLights=!incidentFrames && !state.blackout ? musicWorkspace?.liveLights(now/1000) : null;
    // Also during a blackout: only the brightness goes to zero, moving heads stay where the cue put them.
    const lightkeyLights=!incidentFrames && !musicLights ? lightkeyWorkspace?.liveLights(state.fixtures) : null;
    const lights=musicLights || (lightkeyLights ? state.lights.map((light,index)=>lightkeyLights[index] && musicOutputApproved(state.fixtures[index]) ? lightkeyLights[index] : light) : null);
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
    // Another project was just opened: keep the last picture until its own outputs are ready.
    const frames = incidentFrames || (current.showId!==state.showId ? current.lastFrames : run ? dailyTestFrames(run.baseline,run.plan,elapsed,state.master) :
      outputFrames(shown?{...state,lights:shown}:state,(now-liveClock)/1000,tester,mixer.mix,pulse,current.universeIds));
    if (roomPicture && !incidentFrames && current.showId===state.showId) blendRoomPicture(frames,current.universeIds,now);
    const sent=await request("/outputs/frame", {id: current.id, frames});
    if (session === current) {
      current.lastSentAt = Date.now();
      renderOutputStatus();
      if (sent.mode && sent.mode!==incidentMode) {
        if (dailyTestRun?.physical) endDailyTest("interrupted",{reason:"Der DMX-Dienst hat den Ausgabemodus gewechselt."});
        musicWorkspace?.stop();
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
      if (view === "stage") renderStageOutput();
      else if (tester) renderTestValue();
    }
  } catch (error) {
    if (session === current && !busy) {
      outputProblem = error.message;
      if (dailyTestRun?.physical) endDailyTest("error",{reason:error.message.slice(0,2000)});
      forgetSession();
      // Unplugged? The output comes back by itself as soon as the interface answers again.
      retryAt=performance.now()+1500;
      nextScan=0;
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
      safeFrames:outputFrames({...state,blackout:true},0,null,null,null,session.universeIds)});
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
  musicWorkspace?.stop();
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
  musicWorkspace?.stop();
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
  if (universe && !patchLocked()) configureUniverse(universe, false, selectedOutputMethod);
});
field("dmx-assignment-probe").addEventListener("click", async () => {
  const universe = targetUniverse();
  if (universe?.kind !== "usb" || session || busy) return;
  const result = field("dmx-assignment-test");
  result.textContent = `${universe.name} · Interface wird geprüft …`;
  result.textContent = `${universe.name} · ${await probeInterface(universe)}`;
});
function openWled() {
  if (appLock?.locked) return;
  if (wledFollow.active) {
    endWledLink();
    status("Kopplung beendet. Bitte prüfe die Leuchte.","warning");
    return;
  }
  if (wledFollow.busy) return status("WLED · "+localize("Bitte warten …"));
  let last;
  try {last=JSON.parse(localStorage.getItem("pgb-wled"));} catch {}
  showForm("WLED direkt steuern",[
    ["host","Private IPv4-Adresse",last?.host,{required:true,maxLength:15,placeholder:"192.168.1.50"}],
    ["on","Gerät", "on",[["on","Einschalten und Farbe setzen"],["off","Ganzes Gerät ausschalten"]]],
    ["segment","Segment für die feste Farbe",last?.segment ?? 0,{type:"number",min:0,max:31,required:true}],
    ["color","Farbe",last?.color ?? "#ffbd72",{type:"color"}],
    ["follow","Nur für diese DMX-Sitzung an Master und Blackout koppeln",false,{type:"checkbox"}],
    ["brightness","Gerätehelligkeit (1–255)",last?.brightness ?? 80,{type:"number",min:1,max:255,required:true}]
  ],async values=>{
    const on=values.on==="on";
    if (values.follow) {
      const current=session;
      if (!current || !on || busy || incidentFrames || tester) throw Error(localize("Starte zuerst die DMX-Ausgabe und wähle Einschalten."));
      if (!await ask("WLED "+values.host+" · "+localize("Master und Blackout steuern das gesamte Gerät. Beim Aufheben des Blackouts kann es wieder leuchten. Bei Verbindungsverlust oder Sitzungsende bleibt der letzte Gerätezustand möglich. Nur für Showbeleuchtung verwenden."),localize("Jetzt koppeln"))) return false;
      if (current!==session || appLock?.locked || busy || incidentFrames || tester) return false;
      wledFollow.start({...values,on},state);
      field("wled").textContent=localize("WLED-Kopplung beenden")+" · "+values.host;
      return;
    }
    if (!await ask("WLED "+values.host+(on ? " einschalten und Segment "+values.segment+" auf eine feste Farbe setzen?" : " vollständig ausschalten?")+" Diese direkte Steuerung ist unabhängig von DMX, Master und Blackout.","Jetzt senden")) return false;
    if (appLock?.locked) throw Error("PGB Light ist gesperrt.");
    await request("/wled/state",{...values,on});
    try {localStorage.setItem("pgb-wled",JSON.stringify(values));} catch {}
    status("WLED hat die Änderung bestätigt.");
  },null,"Weiter");
}
field("wled").addEventListener("click",openWled);

function huePair() {
  let reviewed;
  const help = document.createElement("p");
  help.className = "lp-hue-fingerprint";
  help.setAttribute("role", "status");
  const instructions = "Prüfe die IP-Adresse in der Hue-App. Nach der Prüfung drücke die Taste an deiner Bridge und bestätige den Fingerabdruck.";
  help.textContent = localize(instructions);
  showForm("Hue Bridge koppeln", [["host", "Private IPv4-Adresse", "", {required: true, maxLength: 15, placeholder: "192.168.1.50"}]], async ({host}) => {
    host = host.trim();
    if (reviewed?.host !== host || Date.now() >= reviewed.until) {
      const identity = await request("/hue", {action: "inspect", host});
      reviewed = {...identity, until: Date.now() + 110_000};
      help.textContent = [identity.identity, identity.pin, localize("Drücke jetzt die Taste an deiner Bridge und wähle Weiter.")].filter(Boolean).join(" · ");
      return false;
    }
    if (!await ask(help.textContent, "Bridge koppeln")) return false;
    const connection = await request("/hue", {action: "pair", host, pin: reviewed.pin});
    status(connection.persistent ? "Hue Bridge verbunden." : "Hue Bridge für diese Sitzung verbunden.");
  }, ({inputs}) => inputs.host.closest("label").after(help), "Weiter");
}

async function openHue() {
  if (appLock?.locked) return;
  const connection = await request("/hue", {action: "status"});
  if (!connection.paired) return huePair();
  const address = document.createElement("p");
  address.textContent = connection.host + (connection.persistent ? "" : " · " + localize("Nur diese Sitzung"));
  let inputs, actions;
  const resources = await request("/hue", {action: "list"}).catch(error => {
    address.textContent += " · " + error.message;
    return {resources: []};
  });
  const targets = resources.resources;
  const typeNames = {light: "Leuchte", room: "Raum", zone: "Zone", scene: "Hue-Szene"};
  const labels = targets.map((target, index) => {
    const kind = target.type === "grouped_light" ? target.group : target.type;
    const name = [localize(typeNames[kind]), target.name, target.type === "scene" ? target.group : ""].filter(Boolean).join(" · ");
    return [target.id, targets.some((other, i) => i !== index && other.name === target.name && other.type === target.type) ? name + " · " + target.id.slice(0, 8) : name];
  });
  const note = document.createElement("p");
  note.textContent = localize("Hue wird hier unabhängig vom DMX-Master und Blackout gesteuert.");
  const problem = document.createElement("p");
  const update = () => {
    const target = targets.find(entry => entry.id === inputs.id.value);
    const isLight = target && target.type !== "scene";
    inputs.power.closest("label").hidden = !isLight;
    const on = isLight && inputs.power.value === "on";
    inputs.brightness.closest("label").hidden = !on || !target.dimmable;
    inputs.changeColor.closest("label").hidden = !on || !target.color;
    inputs.color.closest("label").hidden = !on || !target.color || !inputs.changeColor.checked;
    problem.textContent = target && isLight ? localize(target.on ? "Beim Laden eingeschaltet" : "Beim Laden ausgeschaltet") : "";
    actions.lastElementChild.disabled = !target;
  };
  showForm("Philips Hue", [
    ["id", "Hue-Ziel", "", [["", "Auswählen …"], ...labels]],
    ["power", "Leuchte", "on", [["on", "Ein"], ["off", "Aus"]]],
    ["brightness", "Helligkeit (%) · leer lassen zum Beibehalten", "", {type: "number", min: 1, max: 100}],
    ["changeColor", "Farbe setzen", false, {type: "checkbox"}],
    ["color", "Farbe", "#ffb36b", {type: "color"}]
  ], async values => {
    const target = targets.find(entry => entry.id === values.id);
    if (!target) return false;
    const on = values.power === "on";
    const params = target.type === "scene" ? {} : {on};
    if (on && target.dimmable && Number.isFinite(values.brightness)) params.brightness = values.brightness;
    if (on && target.color && values.changeColor) params.color = values.color;
    await request("/hue", {action: "set", id: target.id, ...params});
    status("Hue hat die Änderung bestätigt.");
  }, ({inputs: fields, actions: buttons, dialog}) => {
    inputs = fields;
    actions = buttons;
    inputs.id.closest("label").before(address, note, problem);
    actions.append(button("Bridge trennen", async () => {
      if (!await ask("PGB Light entfernt seine lokale Hue-Verbindung.", "Bridge trennen")) return;
      try {
        await request("/hue", {action: "forget"});
        dialog.close();
        status("Hue Bridge getrennt.");
      } catch (error) { problem.textContent = error.message; }
    }));
    inputs.id.addEventListener("change", () => {
      inputs.brightness.value = "";
      inputs.changeColor.checked = false;
      update();
    });
    inputs.changeColor.addEventListener("change", update);
    inputs.power.addEventListener("change", update);
  }, "Anwenden");
  update();
}
field("hue").addEventListener("click", () => { void openHue().catch(error => status(error.message, "warning")); });
field("dmx-refresh").addEventListener("click", () => {
  void refreshInterfaces();
  renderEurolitePath();
});
field("dmx-toggle").addEventListener("change", event => void setOutput(event.target.checked));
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
  // The chosen devices also stand in the properties on the right and in the device test.
  onSelect: ids => {
    if (tester || !ids.length) return;
    selected = new Set(ids.map(id => state.fixtures.findIndex(fixture => fixture.id === id)).filter(index => index >= 0));
    renderSelection();
  },
  onMove: moveDevices, onEdit: editDevices, onIdentify:startFixtureIdentification, onDuplicate: duplicateDevices, onDelete: deleteDevices,
  openPrint: options => printCenter.open(options),
  onAdd: universe => { preferredUniverse = universe; patchBrowser.focus(); },
  onFree: (universe,address) => patchBrowser?.move(universe,address), onProfileOver: (universe,address) => patchBrowser.over(universe,address), onProfileDrop: (universe,address) => patchBrowser.drop(universe,address),
  onUniverse: configureUniverse,
  onUndo: () => stepPatch(undoPatch, redoPatch), onRedo: () => stepPatch(redoPatch, undoPatch)
});
const patchBrowser = mountPatchBrowser(field("patch-browser"), {
  root, library, grid: () => patchGrid, getFixtures: () => state.fixtures, getUniverses: () => state.universes, addDevices: addProfileDevices,
  locked: () => state.locked ? "Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern." : patchLocked() ? "Beende zuerst den laufenden Test oder das gehaltene Signal." : "",
  status: text => status(text)
});
const addDevices=()=>{ showView("patch"); if (view==="patch") patchBrowser.focus(); };
const inventory = mountInventory(field("inventory"), {
  request,
  onContext: context=>{
    setInventoryContext(context.snapshot,context.installation);
    aiHelper?.checkScope();
    workspace?.setAccount(context.access?.account?.id);
    keyboard?.setAccount(context.access?.account?.id);
    if (view === "protocols") void protocolWorkspace.open();
  },
  onPrint: options=>printCenter.open(options),
  openProtocols: id=>openProtocols({kind:"asset",id}),
  openLabelEditor: assetId=>printCenter.open({report:"labels",assetId}),
  getPlanUse: id => planLabelFields(state).get(id) ?? null,
  getFixtures: () => state.fixtures.map(fixture => {
    const ref = fixture.profileRef;
    const address = occupied(fixture)[0];
    return {id: fixture.id, name: fixture.name, profile: ref ? profileKey(ref.id, ref.revision) : "",
      mode: ref?.modeId || "", address: address ? "U" + String(fixture.universe).padStart(2, "0") + ":" + String(address).padStart(3, "0") : "Ungepatcht"};
  })
});
const lumiSwitch=field("lumi-enabled");
try { lumiSwitch.checked=localStorage.getItem("pgb-light-lumi")!=="off"; } catch {}
const lumiEnabled=()=>lumiSwitch.checked;
let lumiStatus={};
function updateLumiTools(){
  const enabled=lumiEnabled();
  field("ai-helper").hidden=!showLumiShortcut({...lumiStatus,enabled});
  root.toggleAttribute("data-lumi-off",!enabled);
  field("ai-online").disabled=!enabled;
  if (!enabled) aiHelper?.close();
}
updateLumiTools();
lumiSwitch.addEventListener("change",()=>{
  try { localStorage.setItem("pgb-light-lumi",lumiEnabled() ? "on" : "off"); } catch {}
  updateLumiTools();
  if (!lumiEnabled() && root.dataset.page==="assistant") showView("start");
  workspace.refreshNavigation();
  menuBar?.changed();
});
const assistant = mountLocalAssistant(field("assistant-content"),{apiKey:dmxKey});
const aiSettings = mountBuiltinAi(field("ai-settings"),{
  request:(path,body)=>request(path,body ?? {}),
  onStatus:state=>{ lumiStatus=state; updateLumiTools(); }
});
const visionSettings = mountVisionAi(field("vision-settings"),{request:(path,body)=>request(path,body ?? {})});
/** First start: what the AI does, before anything is downloaded. Closing it asks again next time. */
async function showAiNotice(again=false) {
  if (!again && !(await request("/ai/builtin/status",{})).notice) return;
  const answer = await askAboutAi(root,{again});
  if (!answer) return;
  await request(`/ai/builtin/auto-${answer==="use" ? "on" : "off"}`,{});
  aiSettings.refresh();
}
field("ai-notice-open").addEventListener("click",()=>void showAiNotice(true));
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
  // A copy of a template that goes elsewhere belongs to the person and may be changed there.
  return {...ensureShowIds(state),locked:false,fixtures:state.fixtures.map(fixture=>{
    const installedAsset=identities.get(fixture.id);
    if (workstation?.mode==="remote" || !installedAsset) return fixture;
    return bindDefinition({...fixture,installedAsset},fixture.definition);
  })};
}
async function applyApprovedRelease(release) {
  if (state.locked) throw Error("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.");
  editingPatch();
  if (workstation?.mode!=="local" || !workstation.authorized) throw Error("Die Übernahme erfordert einen registrierten Veranstaltungsarbeitsplatz.");
  await refreshInventory();
  editingPatch();
  if (workstation?.mode!=="local" || !workstation.authorized) throw Error("Der Arbeitsplatz ist nicht mehr für die Vor-Ort-Übernahme registriert.");
  const incoming=restoreProject(offlineShow(release.project));
  const checked=compareInstallation(localProjectWithInventory(),incoming);
  if (checked.errors.length) throw Error(["Übernahme wegen inkompatibler Geräte blockiert.",...checked.errors].join("\n"));
  const sizes=project=>[Object.keys(project.lightkey?.cues ?? {}).length || project.cues.length,Object.keys(project.lightkey?.presets ?? {}).length || project.presets.length];
  const programmed=applyShowProgramming(localProjectWithInventory(),incoming);
  if (!await ask([`Freigegebene Revision ${release.revision} mit ${sizes(incoming)[0]} Szenen und ${sizes(incoming)[1]} Presets übernehmen?`,
    "Die aktive Projektdatei wird vor der Übernahme gesichert. Bei angeschlossenem Interface folgt das Licht danach der neuen Fassung.",...checked.notices].join("\n"))) return false;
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
  onInventoryReplaced:()=>{void refreshInventory();},
  onUser:user=>{cloudUser=user;aiHelper?.checkScope();}
});

function projectTitle() { return state.projectName || "Unbenanntes Projekt"; }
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
  for (const title of root.querySelectorAll("[data-project-title]")) title.title = projectTitle();
  field("installation-title").textContent = installationTitle();
  field("status-config").textContent = `${state.universes.length} konfiguriert · ${session?.destinations.length || 0} aktiv`;
  field("status-operations").textContent = incidentMode==="incident" ? "Zusätzlicher Notfallmodus aktiv" : incidentMode==="neutral" ?
    "Übergangsszene aktiv" : incidentFrames ? "DMX-Signal manuell gehalten" :
    state.blackout && session ? "Blackout" : view === "live" ? "Live-Steuerung" : "Bearbeitung";
  const title = projectTitle() + " · PGB Light";
  if (document.title !== title) document.title = title;
  workspaceMonitor?.postMessage({kind:"snapshot",project:projectTitle(),installation:installationTitle(),
    status:field("dmx-status").textContent,mode:field("status-operations").textContent,active:Boolean(session),
    universes:state.universes.map(item=>({name:item.name,id:item.id,kind:item.kind,active:session?.destinations.some(output=>output.universe===item.id) || false})),
    cues:(lightkeyWorkspace?.monitorCues() ?? []).map(cue=>({...cue,active:Boolean(session) && cue.active})),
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
    type:historyLevelName(entry.level),message:[entry.message+(entry.count>1?` (${entry.count}×)`:""),...(entry.changes ?? []).slice(0,12).map(changeText),...(entry.changes?.length>12 ? [`+ ${entry.changes.length-12}`] : [])].join("\n")}));
}
/** An earlier state becomes a project of its own; the open one stays as it is. */
async function openProjectVersion({name,at,project}) {
  const day=new Intl.DateTimeFormat(uiLocale,{dateStyle:"short",timeStyle:"short"}).format(at);
  await projectLibrary.openCopy(project,`${name.slice(0,50)} (${localize("Stand")} ${day})`);
}
function renderNotices() {
  historyView ??= mountHistory(field("history"),{onNotice:message=>status(message),openVersion:openProjectVersion,onPrint:list=>{
    historyPrintList=list;
    try { printCenter.open({report:"history"}); } finally { setTimeout(()=>{historyPrintList=null;},0); }
  }});
  historyView.refresh();
  // What was changed on the web since then belongs in the list as well.
  if (cloudSignedIn) void localPost("/firebase/plan",{action:"stage"},20000).catch(()=>{});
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
  if (view === "stage") return printCenter.open({report:"stage"});
  return printCenter.open();
}
function disarmLiveKeyboard() {
  if (!liveKeyboardArmed) return;
  liveKeyboardArmed=false;
  renderTransport();
}
/** Runs at once without a question, otherwise after the confirmation. */
/** Returns the result text, or a promise for it if the command needs a confirmation. */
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
    item("start","Projekte","folderOpen",()=>{showView("start");projectLibrary?.refresh();}),
    item("overview","Übersicht","dashboard",()=>showView("overview")),
    item("live","Live","play",()=>openPlay(),{view:"live",field:"live-tab"}),
    item("build","Design","palette",()=>openBuild(),{view:"live",field:"design-tab"}),
    item("music","Musikshow","music",()=>showView("music")),
    item("ambient","Folienfarben","slides",()=>showView("ambient")),
    item("stage","Bühne und Kabel","stage",()=>showView("stage"))
  ]],
  ["Geräte und DMX",[
    mainItem("patch","Patch","patch"),
    modal("library","Gerätebibliothek","library",()=>library.open(),"library-open"),
    modal("add-fixture","Gerät hinzufügen","plus",()=>addDevices()),
    modal("manufacturers","Hersteller","factory",()=>library.open({page:"manufacturers"})),
    item("interfaces", "DMX-Ausgabe", "plug", () => showView("outputs"), {view:"outputs"}),
    item("room-control","Room Control","manage",()=>showView("room-control")),
    subItem("dmx-monitor","DMX-Monitor","activity","patch","monitor-universe")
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
    item("diagnostics","Änderungshistorie","listChecks",()=>showView("notices"))
  ]],
  ["Sicherheit",[
    item("safety-guide","Sicherheitsleitfaden","shield",()=>openSafety()),
    item("incident","Notfallmodus","siren",()=>showView("incident")),
    modal("safety","Sicherheitsbeleuchtung","emergencyLamp",goToInv("safety"))
  ]],
  ["Werkzeuge",[
    item("help","Hilfe","book",()=>{showView("help");help?.refresh();}),
    modal("ai-helper","LUMI","bot",()=>openHelper()),
    item("assistant","LUMI für Dokumente","sparkles",()=>showView("assistant")),
    modal("labels","Etiketteneditor","qr",()=>printCenter.open({report:"labels"})),
    modal("print","Druckzentrum","print",()=>printCenter.open()),
    item("streamdeck","Stream Deck","streamdeck",()=>{showView("streamdeck");streamDeck?.refresh();}),
    ...(window.lichtregie?.openMonitor?[item("secondary","Ausgabemonitor öffnen","monitor",()=>window.lichtregie.openMonitor())]:[])
  ]],
  ["Verwaltung",[
    modal("close-project","Projekt schließen","close",()=>void projectLibrary.close()),
    item("projects","Projekte und Arbeitsplätze","projects",()=>showView("projects")),
    item("cloud","Synchronisationszentrum","cloud",()=>showView("cloud")),
    modal("accounts","Benutzer und Rechte","team",goToInv("accounts")),
    modal("history","Historie des Inventars","history",goToInv("audit")),
    modal("settings","Einstellungen","settings",()=>openSettings(),"settings-tab")
  ]]
];
const openPlay=()=>showView("live",{route:"live",tab:"live"});
attachIcon(field("patch-done"), "check").addEventListener("click", openPlay);
const openBuild=()=>appLock?.mode==="live" ? openPlay() : state.locked ? void copyTemplate(()=>openBuild()) : showView("live",{route:"build",tab:"design"});
const simpleNav = [
  ["Mehr",[
    item("start","Projekte","folderOpen",()=>{showView("start");projectLibrary?.refresh();}),
    item("live","Live","play",openPlay,{view:"live",field:"live-tab"}),
    item("build","Design","palette",openBuild,{view:"live",field:"design-tab"}),
    mainItem("patch","Patch","patch"),
    modal("add-fixture","Gerät hinzufügen","plus",()=>addDevices()),
    item("stage","Bühne und Kabel","stage",()=>showView("stage")),
    item("interfaces","DMX-Anschluss","plug",()=>showView("outputs"),{view:"outputs"}),
    item("room-control","Room Control","manage",()=>showView("room-control")),
    modal("ai-helper","LUMI","bot",()=>openHelper()),
    item("help","Hilfe","book",()=>{showView("help");help?.refresh();}),
    item("incident","Notfall","siren",()=>showView("incident")),
    item("diagnostics","Änderungshistorie","listChecks",()=>showView("notices")),
    modal("settings","Einstellungen","settings",()=>openSettings(),"settings-tab"),
    modal("close-project","Projekt schließen","close",()=>void projectLibrary.close())
  ]]
];
const textEntry = "input,textarea,select,[contenteditable=true],[role=textbox]";
const commands = createCommands({
  state:()=>({view, modal:Boolean(root.querySelector("dialog[open]")), learning:keyboard?.learning(),
    editing:Boolean(document.activeElement?.closest(textEntry)), interactive:Boolean(document.activeElement?.closest(`button,a,summary,${textEntry}`)),
    armed:liveKeyboardArmed, localWindow:Boolean(window.lichtregie?.platform),focused:document.hasFocus(),
    outputReady:Boolean(session && !busy),incident:Boolean(incidentFrames),testing:Boolean(tester)}),
  handlers:{
    "project.new":()=>{showView("start");projectLibrary.create();},
    "project.open":()=>{showView("start");projectLibrary.refresh();},
    "project.close":()=>void projectLibrary.close(),
    "window.full-screen":toggleFullScreen,
    "project.save":persist,"project.copy":exportProject,
    "search.area":()=>workspace.openSearch("area"),"search.global":()=>workspace.openSearch(),
    "print.preview":openWorkspacePrint,"print.keyboard":()=>printCenter.open({report:"keyboard"}),
    "edit.new":()=>workspace.navigate("add-fixture"),
    "edit.undo":()=>view==="live" ? lightkeyWorkspace.undo() : !patchLocked() && undoPatch.length ? stepPatch(undoPatch,redoPatch) : false,
    "edit.redo":()=>view==="live" ? lightkeyWorkspace.redo() : !patchLocked() && redoPatch.length ? stepPatch(redoPatch,undoPatch) : false,
    "edit.duplicate":()=>!patchLocked() && selected.size ? duplicateDevices([...selected].map(index=>state.fixtures[index].id)) : false,
    "edit.select-all":()=>lightkeyWorkspace.selectAll(),
    "workspace.live":openPlay,"workspace.setup":openBuild,"workspace.patch":()=>showView("patch"),
    "workspace.outputs":()=>showView("outputs"),"workspace.keyboard":()=>openSettings("keyboard"),
    "workspace.music":()=>showView("music"),
    "app.lock":()=>appLock?.lock(),
    "live.go":()=>lightkeyWorkspace.go(1),
    "live.back":()=>lightkeyWorkspace.go(-1),
    "live.pause":()=>lightkeyWorkspace.toggleFreeze(),
    "live.stop":()=>lightkeyWorkspace.allOff(),
    ...Object.fromEntries(Object.keys(musicCommands).map(id=>[`music.${id}`,()=>musicWorkspace.command(id)])),
    ...Object.fromEntries(Array.from({length:9},(_,i)=>[`live.scene.${i+1}`,()=>{
      const id=lightkeyWorkspace.cueOfKey(String(i+1));
      return id ? lightkeyWorkspace.playCue(id) : false;
    }]))
  }
});

const searchAreas = {
  live:["Szenen","Presets","Geräte"],patch:["Geräte","Universen","Geräteprofile"],outputs:["Universen"],
  overview:["Geräte","Szenen","Inventar"],events:["Wartung"],notices:["Wartung"],settings:["Befehle"]
};
/** The project as the overview and the search see it: with the cues and presets of the desk. */
function deskNames() {
  const {cues,presets}=lightkeyWorkspace.catalog();
  return {...state,cues:cues.map(([id,name])=>({id,name})),presets:presets.map(([id,name])=>({id,name}))};
}
workspace = mountWorkspace(root,{navigation:nav,simpleNavigation:simpleNav,simpleShortcuts:["start","live","build","patch"],
  visible:id=>lumiEnabled() || !["ai-helper","assistant"].includes(id),
  allow:id=>(appLock?.mode!=="live" || liveRoutes.has(id)) &&
    (!projectLibrary?.closed || closedProjectViews.has(id)),
  actions:{
    undo:()=>commands.run("edit.undo","toolbar"),redo:()=>commands.run("edit.redo","toolbar"),
    print:()=>commands.run("print.preview","toolbar"),search:()=>commands.run("search.global","toolbar"),
    add:()=>workspace.navigate("add-fixture"),
    safety:openSafety,
    protocols:id=>openProtocols({kind:"fixture",id}),
    fullscreen:toggleFullScreen,
    rename:()=>showForm("Projekt benennen",[["name","Projektname",state.projectName || "",projectNameField]],({name})=>{
      state.projectName = cleanProjectName(name);
      persist();
    })
  },
  inspect:()=>inspectedDevices([...selected].map(index=>state.fixtures[index]).filter(Boolean),inventorySnapshot,currentInstallation,
    selected.size && !patchLocked() ? ()=>editDevices([...selected].map(index=>state.fixtures[index].id)) : null),
  overview:()=>({
    metrics:workspaceCounts(deskNames(),inventorySnapshot,library.getProfiles(),session?.destinations || [],notices),
    lists:[
      ["Aktiver Zustand",[{label:field("dmx-status").textContent},
        ...(state.eventLog?.active?[{label:"Veranstaltung · "+state.eventLog.events.find(item=>item.id===state.eventLog.active)?.title}]:[]),
        ...(session?lightkeyWorkspace.activeCues().slice(0,8).map(name=>({label:"Aktive Szene · "+name})):[])]],
      ["Letzte Meldungen",notices.slice(0,5).map(entry=>({label:entry.message}))]
    ]
  }),
  getCommands:()=>commandDefinitions.filter(item=>commands.available(item.id)).map(item=>({label:item.label,detail:item.description,
    search:keyboard?.active().bindings[item.id].map(key=>shortcutLabel(key,isMac)).join(" "),
    open:()=>commands.run(item.id,"palette")})),
  find:async (_query,area)=>workspaceSearch(deskNames(),await inventory.getSnapshot().catch(()=>null),library.getProfiles(),{
    fixture:index=>{ selected=new Set([index]); if (state.locked) return openPlay(); openBuild(); lightkeyWorkspace.selectFixtures([state.fixtures[index].id]); renderSelection(); },
    cue:index=>{ const {id}=deskNames().cues[index]; openPlay(); lightkeyWorkspace.openCue(id); },
    preset:()=>openBuild(),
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
/** Scenes for the music show: earlier scenes keep their ID but show what the desk plays now; cues and lists of the desk come along. */
let musicScenes={};
function musicState() {
  const scenes=lightkeyWorkspace?.scenes() ?? [];
  if (musicScenes.scenes!==scenes || musicScenes.source!==state.cues || musicScenes.lists!==state.cueLists) {
    const known=new Map(scenes.map(scene=>[scene.id,scene]));
    const now=cues=>cues.map(cue=>known.get(cue.id) ?? cue);
    const cues=now(state.cues),cueLists=(state.cueLists ?? []).map(list=>({...list,cues:now(list.cues)}));
    const old=new Set([...cues,...cueLists.flatMap(list=>list.cues)].map(cue=>cue.id));
    const more=scenes.filter(scene=>!old.has(scene.id));
    musicScenes={scenes,source:state.cues,lists:state.cueLists,cues,
      cueLists:[...cueLists,...(lightkeyWorkspace?.plainLists() ?? []),...(more.length ? [{id:"lichtpult",name:"Lichtpult",cues:more}] : [])]};
  }
  return {...state,cues:musicScenes.cues,cueLists:musicScenes.cueLists};
}
musicWorkspace=mountMusicWorkspace(field("music-desk"),{
  getState:musicState,save:musicShow=>{state.musicShow=musicShow;invalidatePatchHistory();persist();},
  visible:()=>view==="music",platform:window.lichtregie?.platform,systemAudioCapture:window.lichtregie?.systemAudioCapture,dialog:showForm,request,
  canLive:()=>Boolean(session && !busy && !state.blackout && !tester && !incidentFrames && incidentMode==="show" &&
    workstation?.authorized && workstation.mode==="local" && inventorySnapshot),
  hasOutput:()=>Boolean(session || busy),canBlackout:()=>Boolean(session && !busy && !incidentFrames),
  blackout:()=>field("black").click(),
  emergency:()=>{musicWorkspace.stop();showView("incident");},
  approved:musicOutputApproved,beforeLive:()=>{finishTest();liveKeyboardArmed=false;},
  calcPreview:(lights,live)=>live?{frames:session?.lastFrames}:previewUniverseLevels({...state,lights,master:100,blackout:false})
});
musicWorkspace.reload(state.musicShow);
function assertImportAllowed() {
  editingPatch();
}
async function applyLightkeyImport(result) {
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
    if (!await ask(localize("Die Lightkey-Adressen überschneiden sich mit vorhandenen Geräten:") + "\n" + error.message + "\n\n" +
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
    for (const cue of allCues(state)) cue.lights.push(newLight());
  }
  patchedDevicesChanged();
  return new Set([...known, ...added.map(fixture => fixture.id)].filter(fixtureId => result.fixtures.some(fixture => fixture.id === fixtureId)));
}
let masterTimer=0;
/** Projects imported before 0.32 have the room plan upside down: turns fixtures and drawings over. */
async function flipPlan() {
  if (!await ask(localize("Raumplan auf den Kopf stellen? Geräte und Zeichnung auf der Seite „Bühne“ werden oben und unten vertauscht. Szenen, Presets und DMX-Werte ändern sich nicht."))) return;
  for (const fixture of state.fixtures) fixture.y=Math.round((100-fixture.y)*1000)/1000;
  state.overlays=(state.overlays ?? []).map(item=>({...item,y:Math.max(0,Math.round((100-item.y-item.height)*1000)/1000),
    ...(item.rotation && item.kind!=="text" ? {rotation:-item.rotation} : {}),...(item.kind==="arc" ? {start:-(item.end ?? 90),end:-(item.start ?? 0)} : {})}));
  invalidatePatchHistory();
  persist();
  lightkeyWorkspace.refresh();
  status("Raumplan umgedreht.");
}
lightkeyWorkspace=mountLightkeyWorkspace(field("lightkey-desk"),{
  startOutput:()=>{ if (session) lightkeyWorkspace.setLive(true); else void setOutput(true); },
  stopOutput:()=>void setOutput(false),
  extras:field("desk-extras"),
  chrome:field("desk-toolbar"),
  room:()=>state.room,
  grand:{get:()=>state.master,set:value=>{ if (incidentFrames) return; state.master=clamp(0,value,100); render(); clearTimeout(masterTimer); masterTimer=setTimeout(persist,400); },dark:()=>state.blackout},
  flipPlan,
  menuNodes:[field("ai-order"),field("ai-scene")],
  openPatch:()=>workspace.navigate("patch"),
  openStorageHelp:()=>openHelp("lager"),
  askStorage:()=>lumiEnabled() && aiHelper.open(localize("Wie hole ich Geräte aus dem Lager zurück?")),
  onTabChange:tab=>{ if (view==="live") workspace?.selectPage("live",tab==="live" || tab==="extras" ? "live" : "build"); },
  onConverted:({scenes,presets})=>{
    // The desk starts dark; the scenes themselves stay in the project as they were.
    state.lights=state.fixtures.map(newLight);
    state.active=-1;
    queueMicrotask(()=>status(`${scenes} Szenen und ${presets} Presets stehen jetzt im Lichtpult. Die bisherigen Szenen bleiben zusätzlich im Projekt gespeichert.`));
  },
  getState:()=>state,
  save:(lightkey,sync)=>{
    state.lightkey=lightkey;
    if (!sync) invalidatePatchHistory();
    persist();
  },
  // The desk is locked with the password of who is signed in: in the cloud, or else in the inventory.
  lockUser:{
    get() { const name=inventory.userName(); return cloudUser ? {kind:"cloud",...cloudUser} : name ? {kind:"inventory",name} : null; },
    ready:async by=>by.kind==="inventory" || (await request("/firebase/workspace",{action:"secret-known",body:by})).known===true,
    async check(by,password) {
      if (by.kind==="cloud") return request("/firebase/workspace",{action:"check-password",body:{...by,password}});
      const {token}=await request("/inventory",{action:"auth-login",body:{username:by.name,password}});
      await request("/inventory",{action:"auth-check-done",token}).catch(()=>{});
    }
  },
  template:{active:()=>state.locked===true && !projectLibrary?.closed,copy:part=>copyTemplate(()=>{ if (part==="design") openBuild(); else if (part==="stage") lightkeyWorkspace.editStage(); else openPlay(); })},
  assertImportAllowed,applyImport:applyLightkeyImport,
  profileMode:deskMode,
  onRender:()=>menuBar?.changed(),
  visible:()=>view==="live",
  dialog:showForm,
  status,
  request,
  liveAllowed:()=>Boolean(session && !busy && !incidentFrames && incidentMode==="show" &&
    workstation?.authorized && workstation.mode==="local" && inventorySnapshot),
  reservedKey:key=>Object.values(keyboard?.active().bindings ?? {}).some(keys=>keys.includes(key))
});
const navLookup=new Map(nav.flatMap(([,items])=>items).map(entry=>[entry.id,entry]));
safetyWorkspace=mountSafetyGuide(field("safety-guide-content"),{language:uiLanguage,openLink:window.lichtregie?.openSource,
  navigate:id=>workspace.navigate(id),describe:id=>navLookup.get(id)});
// Elgato Stream Deck directly over USB: scenes, transport, master, blackout, Lightkey and emergency.
const liveRefusal=()=>!session ? "DMX-Ausgabe ist nicht gestartet." : busy ? "PGB Light ist gerade beschäftigt." :
  incidentFrames ? "Notfallmodus aktiv – Live-Bedienung gesperrt." : tester ? "Beende zuerst den Gerätetest." : "";
const openHelp=topic=>{showView("help");help?.open(topic);};
roomControl=mountRoomControl(field("room-control-content"),{
  request,
  outputs:()=>state ? outputRoutes(state,usbPorts).ready.filter(item=>["artnet","sacn"].includes(item.kind)) : [],
  scenes:()=>lightkeyWorkspace?.scenes() ?? [],
  project:()=>({name:state.projectName,fixtures:JSON.parse(JSON.stringify(state.fixtures)),
    profiles:[...new Map(state.fixtures.filter(fixture=>fixture.definition).map(fixture=>[profileKey(fixture.definition.id,fixture.definition.revision),fixture.definition])).values()]}),
  busy:()=>busy,
  status,
  openLink:url=>window.lichtregie?.openSource ? window.lichtregie.openSource(url) : window.open(url,"_blank","noopener"),
  openHelp:()=>openHelp("room-control"),
  async take(frames) {
    if (!workstation?.authorized) { authorizeComputer();throw Error(localize("Gib zuerst diesen Computer für die Lichtausgabe frei.")); }
    roomPicture={frames};
    outputWanted=true;
    if (session) await reopenOutput(); else await startDmx({hold:Object.fromEntries(frames)});
    if (![...frames.keys()].some(id=>session?.universeIds.has(id))) { roomPicture=null;throw Error(outputProblem ? localize(outputProblem) : localize("Die DMX-Ausgabe konnte nicht gestartet werden.")); }
    status("Dieses Lichtpult steuert das Licht. Das Bild der Raumsteuerung bleibt, bis du etwas einschaltest.");
  },
  async giveBack() {
    roomPicture=null;
    if (!session) return;
    const id=session.id,last=session.lastFrames;
    busy=true;
    clearInterval(transmission);transmission=null;
    try { await request("/outputs/stop",{id,safeFrames:last}); } finally { busy=false;forgetSession(); }
  },
  changed(before,now) {
    if (before.owns && !now.owns) {
      roomPicture=null;
      if (now.lost) { status(now.lost,"error");if (session && !busy) void stopDmx(); }
    }
    outputProblem="";
    renderDmx();
  }
});
streamDeck=mountStreamDeck(field("streamdeck-content"),{
  loadDriver:()=>import("./streamdeck-hid.mjs"),
  openHelp,
  getLayout:()=>state.streamDeck,
  saveLayout:layout=>{state.streamDeck=layout;persist();},
  status,
  catalog:()=>{
    const lightkey=lightkeyWorkspace?.catalog() ?? {cues:[],presets:[],pages:[]};
    return {lightkeyCues:lightkey.cues,lightkeyPresets:lightkey.presets,lightkeyPages:lightkey.pages};
  },
  feedback:action=>{
    const ready=!liveRefusal();
    switch (action.type) {
      case "scene": {
        // Keys that were assigned to a scene of the former scene page.
        const cue=lightkeyWorkspace?.cueInfo(lightkeyWorkspace.cueOfScene(action.target));
        return cue ? {label:cue.name,color:cue.color,active:Boolean(session) && cue.active,ready} : {label:localize("Szene fehlt"),ready:false};
      }
      case "go": return {label:"GO",sub:lightkeyWorkspace?.goTarget(1) || localize("Ende"),color:"#2f8f5b",ready:ready && Boolean(lightkeyWorkspace?.goTarget(1))};
      case "back": return {label:localize("Zurück"),sub:lightkeyWorkspace?.goTarget(-1) ?? "",ready:ready && Boolean(lightkeyWorkspace?.goTarget(-1))};
      case "blackout": return {label:localize(state.blackout?"Licht ein":"Licht aus"),active:state.blackout,color:"#3a3a40",ready};
      case "master-up": case "master-down": return {label:"Master",sub:`${Math.round(state.master)} %`,level:state.master/100,ready:Boolean(session) && !incidentFrames};
      case "dmx": return {label:localize(outputWanted?"DMX ausschalten":"DMX einschalten"),active:Boolean(session),color:"#973b3d",ready:!busy};
      case "emergency": return {label:localize("Notfall"),sub:localize(incidentFrames?"AKTIV":"2 s halten"),active:Boolean(incidentFrames),ready:Boolean(session)};
      default: return lightkeyWorkspace?.feedback(action) ?? {};
    }
  },
  run:action=>{
    if (appLock?.mode==="full" && action.type!=="emergency") return localize("PGB Light ist gesperrt.");
    if (action.type.startsWith("lightkey-")) return lightkeyWorkspace?.control(action) ?? true;
    if (action.type==="dmx") { void setOutput(!outputWanted); return true; }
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
      const id=lightkeyWorkspace.cueOfScene(action.target);
      if (!id) return localize("Diese Szene existiert nicht mehr.");
      return lightkeyWorkspace.playCue(id) || localize("Das Lichtpult ist gesperrt.");
    }
    if (action.type==="go") return lightkeyWorkspace.go(1) || localize("Keine nächste Szene.");
    if (action.type==="back") return lightkeyWorkspace.go(-1) || localize("Keine vorige Szene.");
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
appLock=mountAppLock({root,request,status,toolbar:root.querySelector(".pgb-toolbar"),settingsHost:field("lock-settings"),
  onEmergency:async()=>{
    if (!session) {status("Ohne laufende DMX-Ausgabe gibt es kein Signal zum Halten.","warning");return;}
    if (incidentFrames) return;
    if (!await confirmHold()) return;
    holdSignal();render();
  },
  onChange:lock=>{
    if (lock.openSettings) {openSettings("lock");return;}
    const mode=lock.locked ? lock.mode : "off";
    if (mode!=="off") aiHelper?.close();
    field("ai-helper").disabled=mode!=="off";
    lightkeyWorkspace?.appLock(mode!=="off" || state.locked===true);
    workspace.refreshNavigation();
    if (mode==="live" && !liveViews.has(view)) showView("live");
    for (const dialog of root.querySelectorAll("dialog[open]")) if (mode!=="off") dialog.close();
    if (mode==="off") webPlan?.unlocked();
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
    const cues = lightkeyWorkspace.touchCues();
    return {
      session:session ? `${session.id}:${state.showId}:lightkey` : null,
      ready:Boolean(session && !busy && !state.blackout && !tester && !incidentFrames && incidentMode==="show" &&
        workstation?.mode==="local" && workstation.authorized && !appLock?.locked),
      cues,
      faders:[{id:"master",name:"Grand Master",value:Math.round(state.master)}, ...groups.slice(0,63).map(group=>({
        id:"group:"+group,name:group,value:mixer.mix.levels.get(group) ?? 100
      }))],
      active:cues.filter(cue=>cue.active).map(cue=>cue.id)
    };
  },
  apply:command=>{
    if (command.kind==="cue") lightkeyWorkspace.playTouchCue(command.id);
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
  projectLibrary?.greet();
  status(userName()?`Name gespeichert: ${userName()}`:"Name entfernt.");
});
// Versions up to 0.33 stored the Windows name with broken umlauts ("M\ufffdrchen"): ask the system again.
if ((!userName() || userName().includes("\ufffd")) && window.lichtregie?.systemUserName) window.lichtregie.systemUserName().then(name=>{
  if (name && (!userName() || userName().includes("\ufffd"))) { setUserName(name); field("user-name").value=name; projectLibrary?.greet(); }
}).catch(()=>{});
field("language").value=uiLanguage;
// The language is changed only here in the settings; it takes effect after a restart.
field("language").addEventListener("change",async event=>{
  const control=event.currentTarget;
  if (control.value===uiLanguage) return;
  const next=control.value;
  const english=next==="en";
  const ok=await ask(english?"PGB Light restarts to change the language. Your project is saved first. Restart now?":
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
changeTracker=createChangeTracker({
  // Projects that are not in the list (offline drafts) are told apart by their own number.
  read:()=>({id:(workstation?.mode!=="remote" && projectLibrary?.activeId) || state.showId || "",name:projectTitle(),project:state}),
  record:({area,message,changes,project})=>recordHistory(message,{level:"change",area,changes,project}),
  keep({id,name,json}) {
    // The list of projects is not loaded yet: the state is kept with the next change.
    if (!projectLibrary?.activeId && workstation?.mode!=="remote") return false;
    void request("/change-history",{action:"keep",body:{project:id,name,json,who:userName()}}).catch(()=>{});
    return true;
  }
});
changeTracker.reset();
void connectHistory((action,body)=>request("/change-history",{action,body}));
const settingsWatch=watchSettings({record:({area,message,changes})=>recordHistory(message,{level:"change",area,changes})});
window.addEventListener("pagehide",()=>{ settingsWatch.check(); changeTracker.finish(); void flushHistory(); });
remoteWorkspace=mountRemoteWorkspace(field("remote-workspace"),{
  request, localAuthorization:window.lichtregie?.authorizeLocalWorkspace,
  emptyProject:()=>ensureShowIds(defaults()),applyRelease:applyApprovedRelease,
  getProject:localProjectWithInventory,getWorking:()=>null,
  activate:project=>{
    changeTracker.finish();
    invalidatePatchHistory();
    reloadProject(project ? restoreProject(project) : defaults(),false);
    changeTracker.reset();
  },
  onStatus:({workstation:next,current,saving,problem,description})=>{
    const changed=workstation?.mode!==next?.mode || workstation?.authorized!==next?.authorized;
    workstation=next;
    field("mode-banner").hidden=next?.mode!=="remote";
    field("mode-banner-leave").hidden=Boolean(next?.remoteOnly);
    field("workstation-status").textContent=description;
    if (next?.mode==="remote") {
      field("project-save-state").textContent=problem?"Speicherung fehlgeschlagen":saving?"Speicherung ausstehend":current?"Lokal gespeichert":"Kein Offline-Projekt";
      field("project-save-state").dataset.error=String(Boolean(problem));
    } else if (changed) {
      const local=readLocal();
      if (local) { changeTracker.finish(); reloadProject(ensureShowIds(local),false); changeTracker.reset(); }
    }
    if (changed) { renderDmx(); projectLibrary?.workspaceChanged(); }
  }
});
// When PGB Light quits: switch on the cues marked "Beim Beenden aktivieren"
// and keep sending for the fade (at most 1.5 s), then save.
async function shutdownLight() {
  if (dailyTestRun) endDailyTest("interrupted",{reason:"PGB Light wurde geschlossen."});
  if (!session || incidentFrames) return;
  let fade = -1;
  try {
    // An end scene from the former scene page also ends a blackout and the music show, as before.
    if (lightkeyWorkspace.hasEndScene) { musicWorkspace?.stop(); state.blackout = false; lightkeyWorkspace.setLive(true); }
    fade = lightkeyWorkspace.shutdown();
  } catch {}
  if (fade < 0) return;
  await new Promise(resolve => setTimeout(resolve, Math.min(1500, Math.max(250, fade * 1000 + 150))));
  await transmit().catch(() => {});
}
Object.defineProperty(window,"pgbFlushShow",{value:async()=>{
  await shutdownLight().catch(()=>{});
  await Promise.all([dailyHistory.flush(),remoteWorkspace.flush()]);
}});
void remoteWorkspace.initialize().catch(error=>status(error.message,"error"));
/* ---------- menu bar: in the window on Windows and in the browser, at the top of the screen on a Mac ---------- */
const nativeMenus=Boolean(window.lichtregie?.setMenus) && isMac, menuBarKey="pgb-light-menu-bar";
const menuBarWanted=()=>{ try { return localStorage.getItem(menuBarKey)!=="off"; } catch { return true; } };
function editText(what) {
  const entry=document.activeElement?.closest?.(textEntry);
  if (entry) document.execCommand(what);
  return Boolean(entry);
}
function appMenus() {
  const closed=Boolean(projectLibrary?.closed), locked=Boolean(appLock?.locked), on=(id,label,rest={})=>[label,()=>commands.run(id,"menu"),rest];
  const go=(id,label,rest={})=>[label,()=>workspace.navigate(id),{disabled:closed && !closedProjectViews.has(id),...rest}];
  const desk=closed ? {file:[],edit:[],layout:[],live:[],control:[],view:[]} : lightkeyWorkspace.menus(), undo=view==="live" ? lightkeyWorkspace.canUndo : !patchLocked() && undoPatch.length>0, redo=view==="live" ? lightkeyWorkspace.canRedo : !patchLocked() && redoPatch.length>0;
  const native=Boolean(window.lichtregie?.platform);
  return [
    ["Datei",[on("project.new","Neues Projekt …"),on("project.open","Projekt öffnen …",{combo:"Primary+O"}),on("project.close","Projekt schließen",{disabled:closed,...(native?{combo:"Primary+W"}:{})}),null,
      on("project.save","Projekt speichern",{combo:"Primary+S",disabled:closed}),on("project.copy","Projektkopie speichern …",{combo:"Primary+Shift+S",disabled:closed}),null,...desk.file,null,
      on("print.preview","Druckvorschau …",{combo:"Primary+P",disabled:closed}),null,["Einstellungen …",()=>openSettings(),{combo:"Primary+,",disabled:locked}],["PGB Light sperren",()=>commands.run("app.lock","menu"),{disabled:locked || !appLock?.lock}],
      ...(native && !isMac ? [null,["PGB Light beenden",()=>window.close()]] : [])]],
    ["Bearbeiten",[["Rückgängig",()=>editText("undo") || commands.run("edit.undo","menu"),{combo:"Primary+Z",disabled:!undo && !document.activeElement?.closest?.(textEntry)}],["Wiederholen",()=>editText("redo") || commands.run("edit.redo","menu"),{combo:"Primary+Shift+Z",disabled:!redo && !document.activeElement?.closest?.(textEntry)}],null,
      ...desk.edit.map(entry=>entry && entry[2]?.role ? [entry[0],()=>editText(entry[2].role) || entry[1](),{...entry[2],disabled:entry[2].disabled && !document.activeElement?.closest?.(textEntry)}] : entry),null,on("search.global","Befehlssuche …",{combo:"Primary+K"})]],
    ...(closed ? [] : [["Layout",desk.layout]]),
    ...(closed ? [] : [["Live",desk.live]]),
    ...(closed ? [] : [["Steuerung",[go("patch","Geräte verwalten …",{combo:"Primary+Shift+ArrowDown"}),["DMX-Anschluss …",()=>showView("outputs")],...(window.lichtregie?.openMonitor ? [["DMX-Monitor",()=>window.lichtregie.openMonitor(),{combo:"Primary+Shift+Alt+O"}]] : []),null,...desk.control]]]),
    ["Ansicht",[["Live",openPlay,{combo:"Primary+L",disabled:closed,checked:view==="live" && lightkeyWorkspace.part==="live"}],["Design",openBuild,{combo:"Primary+D",disabled:closed,checked:view==="live" && lightkeyWorkspace.part==="design"}],go("stage","Bühne und Kabel",{checked:view==="stage"}),go("music","Musikshow",{checked:view==="music"}),null,
      ...desk.view,null,
      ["Darstellung",null,{sub:()=>[["system","Automatisch"],["light","Hell"],["dark","Dunkel"]].map(([value,label])=>[label,()=>setAppearance(value),{checked:field("appearance").value===value}])}],
      ...(window.lichtregie?.desktopSettings ? [["Größe",null,{sub:()=>[...field("size").options].map(option=>[option.textContent,()=>void setSize(option.value),{checked:field("size").value===option.value}])}]] : []),
      ...(nativeMenus ? [] : [["Menüleiste zeigen",()=>{ try { localStorage.setItem(menuBarKey,menuBarWanted()?"off":"on"); } catch {} showMenuBar(); },{checked:menuBarWanted()}]]),
      ["Vollbild",toggleFullScreen,{combo:isMac ? "Primary+Ctrl+F" : "F11",checked:Boolean(document.fullscreenElement) || root.dataset.fullScreen==="true"}]]],
    ["Fenster",[["Neues Live-Fenster",()=>lightkeyWorkspace.openWindow(),{combo:"Primary+Shift+L",disabled:closed || !lightkeyWorkspace.hasPages()}],null,...(isMac && native ? [["Im Dock ablegen",()=>{},{role:"minimize",combo:"Primary+M"}],["Zoomen",()=>{},{role:"zoom"}],null] : []),
      ...(window.lichtregie?.openMonitor ? [["Ausgabemonitor öffnen",()=>window.lichtregie.openMonitor()]] : []),...(window.lichtregie?.windowLayouts ? [["Bühnenfenster öffnen",()=>window.lichtregie.openMonitor("stage")],["Fensteranordnungen …",()=>openWindowLayoutSettings()]] : [])]],
    ["Hilfe",[...(lumiEnabled() ? [["LUMI …",()=>openHelper(),{combo:"Primary+Shift+K",disabled:closed || locked}]] : []),["Handbuch",()=>openHelp("start"),{key:"F1"}],["Tastenkürzel",()=>{ openPlay(); lightkeyWorkspace.showShortcuts(); },{key:"?",disabled:closed}],["Sicherheitsleitfaden",()=>showView("safety-guide")],null,
      ...(window.lichtregie?.updates ? [["Nach Updates suchen …",()=>window.lichtregie.update()]] : []),["Version und Updates",()=>openSettings("updates")]]]
  ].filter(([,entries])=>entries.some(Boolean));
}
menuBar=createMenuBar({host:field("menu-bar"),root,menus:appMenus,mac:isMac,native:nativeMenus ? menus=>window.lichtregie.setMenus(menus) : null,
  blocked:()=>Boolean(appLock?.mode==="full" && appLock.locked || root.querySelector("dialog[open]")),onError:error=>status(error.message,"error")});
function showMenuBar() {
  const on=!nativeMenus && menuBarWanted();
  field("menu-bar").hidden=!on;
  root.dataset.menus=String(on);
  if (on) menuBar.draw();
}
showMenuBar();
menuBar.changed();
addEventListener("focus",()=>menuBar.changed());
// Copy, cut and paste chosen with the mouse in the menu bar of macOS arrive as events of the page.
for (const what of ["copy","cut","paste"]) document.addEventListener(what,event=>{
  if (view!=="live" || event.target?.closest?.(textEntry) || String(getSelection() ?? "")) return;
  lightkeyWorkspace.clip(what);
  event.preventDefault();
});
window.lichtregie?.onCommand?.(id=>{
  if (id.startsWith("[")) return menuBar.run(id);
  const nativeEdit=new Map([["edit.undo","undo"],["edit.redo","redo"],["edit.select-all","selectAll"]]).get(id);
  if (nativeEdit && document.activeElement?.closest(textEntry)) document.execCommand(nativeEdit);
  else commands.run(id,"menu");
});
field("live-keyboard").addEventListener("click",event=>{
  if (!event.isTrusted || !session || busy || incidentFrames || view!=="live" || tester || !window.lichtregie?.platform) return;
  liveKeyboardArmed=!liveKeyboardArmed;
  renderTransport();
  if (liveKeyboardArmed) root.querySelector("main").focus({preventScroll:true});
});
window.addEventListener("blur",disarmLiveKeyboard);
document.addEventListener("visibilitychange",()=>{ if (document.hidden) disarmLiveKeyboard(); });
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
  "live-tab":"play", "design-tab":"palette", "patch-tab":"patch", "library-open":"library",
  "inventory-open":"box", "settings-tab":"settings",
  "dmx-refresh":"refresh", "dmx-configure":"settings", "dmx-assignment-probe":"check", update:"refresh",
  "project-export":"download", "project-import":"upload", "project-restore":"history",
  "hardware-usb":"plug", "hardware-print":"print"
})) attachIcon(field(control), icon);
for (const label of root.querySelectorAll("[data-dmx-path-icon]")) attachIcon(label, label.dataset.dmxPathIcon);
field("hardware-usb").addEventListener("click", () => showView("outputs"));
field("hardware-print").addEventListener("click", () => { settingsWindow.close(); printCenter.open({report:"calibration"}); });
field("test-device").addEventListener("click", toggleTest);
field("test-fixture").addEventListener("change", event => { selected = new Set([state.fixtures.findIndex(fixture => fixture.id === event.target.value)]); renderSelection(); });
field("test-apply").addEventListener("click", setRawTestValue);
field("test-reset").addEventListener("click", async () => {
  const test = tester;
  if (!test || !await ask("Die dokumentierten Standardwerte können Position und Lichtfarbe ändern. Werte senden?") || tester !== test) return;
  clearTimeout(tester.commandTimer);
  tester.allowed.clear();
  tester.raw = {};
  tester.light = newLight();
  renderTest();
});
field("test-channel").addEventListener("change", renderStageOutput);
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
  if (event.repeat && ["Enter"," "].includes(event.key) && event.target.closest?.("[data-black],[data-additional-incident]")) {
    event.preventDefault();return;
  }
  if (event.repeat || event.defaultPrevented || !event.isTrusted) return;
  const shortcut=keyboardShortcut(event,isMac);
  if (!shortcut) return;
  const target=Object.entries(keyboard.active().bindings).find(([,keys])=>keys.includes(shortcut));
  if (shortcut === "F1" && !target && !keyboard.learning() && !appLock?.locked && view !== "help" && !root.querySelector("dialog[open]")) {
    const helpChapter = {start:"start",overview:"arbeitsplatz",live:"live",build:"programmer",patch:"patch",outputs:"ausgabe",
      ambient:"ambient",music:"musik",protocols:"protokolle",events:"veranstaltungen",
      projects:"projekte",cloud:"cloud",streamdeck:"streamdeck-connect",assistant:"assistent",notices:"stoerungen",
      incident:"sicherheit","safety-guide":"sicherheit",stage:"raum"};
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
const wiredKinds=new Set(Object.values(wiringGroups).flat());
const cableDesk=createCableDesk({
  getScene:()=>({room:state.room,fixtures:stageViewFixtures(),overlays:state.overlays ?? [],plan:state.cablePlan}),
  heightOf:fixture=>fixtureHeight(fixture,normalizeRoom(state.room),state.overlays ?? []),
  commit:({plan,ids})=>{
    if (state.locked) return;
    rememberRoom();
    for (const [index,id] of ids) state.overlays[index]={...state.overlays[index],id};
    const next=normalizeCablePlan(plan);
    if (next) state.cablePlan=next; else delete state.cablePlan;
    roomChanged();
  },
  addObject:kind=>addRoomObject(kind),
  changeObject:(index,values)=>{
    rememberRoom();
    const next=normalizeObject({...state.overlays[index],...values});
    if (next) state.overlays[index]=next;
    roomChanged();
  },
  editable:()=>!state.locked,tell:(text,level)=>status(text,level),
  refresh:()=>{cableDesk.renderBar();stageViewSignature="";scheduleStageView();renderRoomInspector();},
  select:key=>{roomSelection=key;roomKeys=[];stageView.select(key);},
  onPrint:()=>printCenter.open({report:"cableplan"}),
  photos:true,
  duplicateDevice:copyDeviceWithPlugs,
  stock:{
    snapshot:()=>inventorySnapshot,
    canCreate:()=>["admin","editor"].includes(inventorySnapshot?.access?.role) || !inventorySnapshot?.access,
    load:async()=>{ if (await refreshInventory()) {stageViewSignature="";renderRoomInspector();} else {status("Melde dich zuerst im Inventar an.","warning");inventory.open();} },
    show:id=>inventory.open({page:"assets",assetId:id}),
    labels:ids=>printCenter.open({report:"labels",labelIds:ids,labelTemplate:"cablePlan"}),
    create:createPlanCables
  }
});
/** Cables that the plan needs, as new objects of the inventory: its own codes, numbers and QR codes. */
function createPlanCables(rows,done) {
  const usable=rows.filter(row=>row.code), left=rows.filter(row=>!row.code).reduce((sum,row)=>sum+row.count,0), total=usable.reduce((sum,row)=>sum+row.count,0);
  if (!total) return status("Für diese Kabel gibt es im Inventar noch kein Kürzel. Lege sie dort von Hand an.","warning");
  const places=(inventorySnapshot?.assets ?? []).filter(item=>["location","case"].includes(item.kind) && item.status!=="archived").map(item=>[item.id,[item.label,item.data?.name].filter(Boolean).join(" · ")]);
  const metres=value=>`${value.toLocaleString("de-DE")} m`;
  showForm("Kabel im Inventar anlegen",[["status","Inventarstatus","storage",[["storage","Lager"],["active","Im Einsatz"],["reserve","Reserve"]]],["place","Standort oder Behälter","",[["","Ohne Zuordnung"],...places]]],async({status:state_,place})=>{
    const made=[];
    try {
      for (const {type,length,count,plugs,ids,code} of usable) {
        const created=await inventory.protocolRequest("create",{request:crypto.randomUUID(),kind:"cable",code,name:`${stockNames[type]} ${metres(length)}`,signal:stockSignals[type],meters:length,count,status:state_,place:place || undefined});
        for (const [index,asset] of created.entries()) {
          made.push({cable:ids[index],asset:{id:asset.id,label:asset.label,meters:length}});
          for (const end of stockEnds(type,plugs)) await inventory.protocolRequest("port",{request:crypto.randomUUID(),asset:asset.id,...end});
        }
      }
    } finally {
      if (made.length) { await refreshInventory(); done(made); }
    }
    status(`${made.length} Kabel im Inventar angelegt und im Plan zugeordnet.${left ? ` ${left} weitere haben noch kein Kürzel und fehlen.` : ""}`);
  },({dialog})=>queueMicrotask(()=>{
    const note=document.createElement("p"),list=document.createElement("ul");
    note.className="lp-caption";
    note.textContent="Lege nur Kabel an, die es wirklich gibt oder die du gerade kaufst.";
    list.className="pgb-form-list";
    for (const {type,length,count,code,plugs} of usable) { const line=document.createElement("li"); line.dataset.localized=""; line.textContent=`${count} × ${code} · ${localize(stockSignals[type])} ${metres(length)}${plugs ? ` · ${plugPair(plugs,localize)}` : ""}`; list.append(line); }
    dialog.querySelector("h2").after(note,list);
  }),"Im Inventar anlegen");
}
/** Connectors from the device data are fixed. Whoever has another version gets an own copy of the device. */
function copyDeviceWithPlugs(id) {
  editingPatch();
  const device=state.fixtures.find(fixture=>fixture.id===id), profile=device?.definition;
  if (!profile) return status("Zu diesem Gerät gehört kein Geräteprofil. Seine Stecker sind frei wählbar.");
  const twins=state.fixtures.filter(fixture=>fixture.profileRef?.id===device.profileRef.id && fixture.profileRef.revision===device.profileRef.revision), known=documentedPlugs(profile) ?? {};
  const choices=type=>[["free","Frei wählbar"],["none","Nicht vorhanden"],...plugsFor(type).map(plug=>[plug,plugLabel(plug)]),...(type==="dmx" ? [["xlr3,xlr5","XLR 3- und 5-polig"]] : [])];
  const now=list=>!list ? "free" : list.length ? list.join(",") : "none", read=value=>value==="free" ? null : value==="none" ? [] : value.split(",");
  const known4=[["powerIn","Stromeingang","power",known.power?.in],["powerOut","Stromausgang","power",known.power?.out],["dmxIn","DMX-Eingang","dmx",known.dmx?.in],["dmxOut","DMX-Ausgang","dmx",known.dmx?.out]];
  const listed=(options,value)=>options.some(([key])=>key===value) ? options : [...options,[value,value.split(",").map(plugLabel).join(" / ")]];
  showForm("Gerät duplizieren und Stecker ändern",[["model","Name der Kopie",`${profile.model} (Kopie)`,{maxLength:120,required:true}],
    ...known4.map(([key,label,type,list])=>[key,label,now(list),listed(choices(type),now(list))]),
    ["lead","Festes Stromkabel (m), leer = keins",known.lead?.length,{type:"number",min:0.05,max:100,step:"any"}],["leadPlug","Stecker am festen Kabel",known.lead?.plug ?? "",[["","Noch offen"],...plugsFor("power").map(plug=>[plug,plugLabel(plug)])]],
    ...(twins.length>1 ? [["all",`Für alle ${twins.length} gleichen Geräte verwenden`,true,{type:"checkbox"}]] : [])],values=>{
    editingPatch();
    const chosen=values.all ? twins : [device], linked=chosen.filter(fixture=>inventorySnapshot?.links?.some(link=>link.logical===fixture.id));
    if (linked.length) throw Error(`${linked.map(({name})=>name).slice(0,4).join(", ")}: Löse zuerst die Patch-Zuordnung im Inventar, dann lässt sich das Geräteprofil wechseln.`);
    const copy=structuredClone(profile);
    copy.id=`own-${crypto.randomUUID()}`;
    copy.revision=1;
    copy.model=values.model.trim();
    copy.physical=withPlugs(copy.physical ?? [],{...Object.fromEntries(known4.map(([key])=>[key,read(values[key])])),lead:values.lead>0 ? {length:values.lead,...(values.leadPlug ? {plug:values.leadPlug} : {})} : null});
    const own=library.addOwn(copy);
    rememberPatch();
    // Same modes and channels: address, values, scenes and effects stay as they are.
    state.fixtures=state.fixtures.map(fixture=>chosen.includes(fixture) ? bindDefinition({...fixture,profileRef:{...fixture.profileRef,id:own.id,revision:own.revision}},own) : fixture);
    state.catalogue[profileKey(own.id,own.revision)]=own;
    patchedDevicesChanged();
    stageViewSignature="";scheduleStageView();renderRoomInspector();
    status(`„${own.model}“ angelegt und bei ${chosen.length} ${chosen.length===1 ? "Gerät" : "Geräten"} eingesetzt. DMX-Adresse und Szenen sind gleich geblieben.`);
  },null,"Duplizieren");
}
field("cable-bar").replaceWith(cableDesk.bar);
cableDesk.bar.dataset.cableBar="";
field("cable-shown").replaceChildren(...cableDesk.displayNodes());
var stageView=createStageView(field("stage-view"),{editable:()=>planEditing,cables:cableDesk.hooks,
  onSelect:(key,keys)=>{cableDesk.dropChoice();roomSelection=key;roomKeys=keys;scheduleStageView();renderRoomInspector();},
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
var inspectorSignature="";
function stageViewFixtures() {
  return state.fixtures.map(fixture=>({id:fixture.id,name:fixture.name,short:fixture.shortName || fixture.number || "",x:fixture.x,y:fixture.y,
    rotation:fixture.rotation || 0,z:fixture.z,aim:fixture.aim,mount:fixture.mount,type:stageType(fixture),address:stageAddress(fixture),universe:fixture.universe,profile:String(fixture.profileRef?.id ?? fixture.profile ?? "").slice(0,80),...(documentedWatts(fixture) ? {watts:documentedWatts(fixture)} : {}),...(fixture.definition ? {plugs:documentedPlugs(fixture.definition)} : {}),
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
    return [fixture.id,detailedOutput(fixture,output,frameFor(fixture))];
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
  if (live) return {outputs:withHeads(stageOutputs,fixture=>session?.destinations.some(output=>output.universe===fixture.universe) ? session.lastFrames[fixture.universe] : null),
    note:"Zeigt die laufende DMX-Ausgabe."};
  // Without DMX output: show what the desk shows in its preview.
  try {
    const {frames}=previewUniverseLevels({...state,lights:lightkeyWorkspace.previewLights(state.fixtures),master:state.master,blackout:false},0);
    const outputs=new Map();
    state.fixtures.forEach(fixture=>{
      const frame=frames[fixture.universe];
      if (!frame) return;
      outputs.set(fixture.id,frameOutput(fixture,frame));
    });
    return {outputs:withHeads(outputs,fixture=>frames[fixture.universe]),note:"Vorschau aus dem Lichtpult – DMX-Ausgabe ist aus."};
  } catch {
    return {outputs:new Map(),note:"Keine Vorschau möglich. Starte die DMX-Ausgabe, um die Lichtstimmung zu sehen."};
  }
}
// Cues with fades and effects move on while the stage page is open without DMX output.
setInterval(()=>{ if (view==="stage" && !session) scheduleStageView(); },100);
function scheduleStageView() {
  if (!stageView || stageViewFrame) return;
  stageViewFrame=requestAnimationFrame(()=>{
    stageViewFrame=0;
    if (field("stage").hidden) return;
    const fixtures=stageViewFixtures();
    // While a cable is laid or looked at, the light beams would only be in the way.
    const cabling=planEditing && Boolean(cableDesk.tool || cableDesk.chosen);
    const {outputs,note}=cabling ? {outputs:new Map(),note:"Kabel: nur Planung, die DMX-Ausgabe bleibt unverändert."} : stageViewOutputs();
    const cables=(planEditing || state.cablePlan) && !planView.layers.cables?.hidden ? cableDesk.drawing() : null;
    const targets=state.aimTargets ?? [];
    const target=selectedTarget();
    const group=planEditing ? groupAimRows() : null;
    const aims=target ? aimRows(target).map(({fixture,result})=>({fixture:fixture.id,target:target.id,ok:result.ok})) :
      (group?.rows ?? []).map(({fixture,point,result})=>({fixture:fixture.id,target:group.target.id,ok:result.ok,...(result.ok ? {head:{pan:result.pan,tilt:result.tilt}} : {}),
        to:{x:point[0]/normalizeRoom(state.room).width*100,y:point[2]/normalizeRoom(state.room).depth*100}}));
    const options={addresses:field("aim-addresses").checked,grid:planView.grid,snap:planView.snap,layers:planView.layers,frame:planFrame,edit:planEditing};
    const selection=selectedKeys();
    const plan=JSON.stringify([fixtures,state.overlays,state.room,roomSelection,selection,targets,aims,options,cables,planEditing && state.cablePlan]),signature=plan+JSON.stringify([...outputs]);
    if (field("stage-view-note").textContent!==note) field("stage-view-note").textContent=note;
    if (signature===stageViewSignature) return;
    stageViewSignature=signature;
    stageView.update({room:state.room,fixtures,overlays:state.overlays,outputs,targets,aims,options,cables:planEditing ? cables : cables && {...cables,tool:null,selected:null,color:"",loose:[]},selected:roomSelection,selection:selection.length>1 ? selection : []});
    // Running effects change the light all the time; that must not take a field away while it is used.
    const inspector=field("room-inspector");
    if (plan!==inspectorSignature || roomSelection?.startsWith("f:") &&
        !inspector.contains(document.activeElement) && !inspector.querySelector('.pgb-plan-photos[aria-busy="true"], .pgb-plan-photos[open]')) renderRoomInspector();
    inspectorSignature=plan;
  });
}
function setStageMode(mode) {
  stageMode=mode;
  for (const control of document.querySelectorAll("[data-stage-mode]")) control.setAttribute("aria-pressed",String(control.dataset.stageMode===mode));
  stageViewSignature="";
  if (field("room-cameras")) field("room-cameras").hidden=mode!=="3d";
  for (const node of document.querySelectorAll("[data-plan-2d]")) node.hidden=mode!=="2d";
  void stageView.setMode(mode).then(scheduleStageView);
  try { localStorage.setItem("pgb-light-stage-mode",mode); } catch {}
}
for (const control of document.querySelectorAll("[data-stage-mode]")) control.addEventListener("click",()=>setStageMode(control.dataset.stageMode));
setStageMode((()=>{ try { const saved=localStorage.getItem("pgb-light-stage-mode"); return ["2d","front","3d"].includes(saved) ? saved : "2d"; } catch { return "2d"; } })());

// Plan editor: view settings of this computer (grid, snapping, layers) and the editing mode.
const planViewKey="pgb-light-plan-view";
var planView=normalizePlanView((()=>{try{return JSON.parse(localStorage.getItem(planViewKey));}catch{return null;}})());
var planFrame=false;
function savePlanView() {
  try { localStorage.setItem(planViewKey,JSON.stringify(planView)); } catch {}
  scheduleStageView();
}
function setPlanEditing(editing) {
  if (editing && state.locked) return status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning");
  planEditing=editing;
  if (!editing) { roomSelection=null; setPlanFrame(false); }
  cableDesk.clear();
  cableDesk.renderBar();
  field("plan-edit").setAttribute("aria-pressed",String(editing));
  field("plan-edit").textContent=editing ? "Bearbeiten beenden" : "Bearbeiten";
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
    for (const [key,text,invert] of [["hidden","Sichtbar",true],["locked","Gesperrt",false]].slice(0,id==="cables" ? 1 : 2)) {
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
  return JSON.stringify({room:state.room,overlays:state.overlays,aimTargets:state.aimTargets,cablePlan:state.cablePlan,fixtures:state.fixtures.map(item=>({id:item.id,name:item.name,photos:item.photos,x:item.x,y:item.y,z:item.z,aim:item.aim,rotation:item.rotation,mount:item.mount}))});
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
  if (data.cablePlan) state.cablePlan=data.cablePlan; else delete state.cablePlan;
  for (const saved of data.fixtures) {
    const fixture=state.fixtures.find(item=>item.id===saved.id);
    if (!fixture) continue;
    fixture.x=saved.x; fixture.y=saved.y;
    if (saved.name) fixture.name=saved.name;
    for (const key of ["z","aim","rotation","mount","photos"]) if (saved[key]===undefined) delete fixture[key]; else fixture[key]=saved[key];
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
  // Cables of deleted objects go with them; undo brings both back.
  if (state.cablePlan) { const plan=prunePlan(state.cablePlan,state); if (plan) state.cablePlan=plan; else delete state.cablePlan; }
  stageViewSignature="";
  patchedDevicesChanged();
  scheduleStageView();
}
function applyRoomChange(key,values) {
  if (state.locked) { status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning"); stageViewSignature=""; scheduleStageView(); return; }
  rememberRoom();
  changeRoomItem(key,values);
  roomChanged();
}
/** Moves several items as one undo step. moves: [{key, cx, cy}] in metres. */
function applyRoomMoves(moves) {
  if (!moves.length) return;
  if (state.locked) { status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning"); stageViewSignature=""; scheduleStageView(); return; }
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
  if (planEditing && !event.metaKey && !event.ctrlKey) {
    if (event.key==="Escape" && cableDesk.escape()) { event.preventDefault(); return; }
    if (["Delete","Backspace"].includes(event.key) && cableDesk.removeChosen()) { event.preventDefault(); return; }
  }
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
  if (state.locked) return status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning");
  if (state.overlays.length>=300) return status("Es sind bereits 300 Raumobjekte vorhanden.","warning");
  if (!planEditing) setPlanEditing(true);
  const room=normalizeRoom(state.room);
  // New objects are placed slightly apart so they do not hide each other.
  const step=state.overlays.length%6;
  const item=createObject(kind,room,[room.width/2+(step-2.5)*Math.min(1,room.width/12),room.depth/2+(step%3-1)*Math.min(1,room.depth/12)]);
  if (!item) return;
  if (item.name) item.name=localize(item.name);
  if (wiredKinds.has(kind)) item.name=freeName(item.name);
  rememberRoom();
  state.overlays.push(item);
  roomSelection=`o:${state.overlays.length-1}`;
  roomChanged();
}
/** "Steckdose 2" instead of a second "Steckdose": in lists the devices are told apart by name. */
function freeName(name) {
  const used=new Set(state.overlays.map(item=>item.name));
  if (!used.has(name)) return name;
  for (let number=2;;number++) if (!used.has(`${name} ${number}`)) return `${name} ${number}`;
}
function drawInterfaceRoute() {
  if (state.locked) return status("Lege zuerst eine bearbeitbare Kopie des Projekts an.","warning");
  const route = interfaceRouteObjects(normalizeRoom(state.room));
  if (state.overlays.length + route.length > 300) return status("Für den Signalweg ist kein Platz für weitere Raumobjekte verfügbar.","warning");
  rememberRoom();
  roomSelection = `o:${state.overlays.length}`;
  state.overlays.push(...route);
  showView("stage");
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
  const copy=objectFromMeters({...m,cx:m.cx+0.5,cy:m.cy+0.5,locked:false,id:undefined},room);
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
  roomSelection=null;
  roomChanged();
}
function addAimTarget() {
  if (state.locked) return status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning");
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
    if (state.locked) throw Error("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.");
    const saved=lightkeyWorkspace.savePositions(name,rows.map(({fixture,result})=>({fixture:fixture.id,position:info=>lightkeyPosition(result,info)})));
    status(`Positionspreset „${saved.name}“ mit ${saved.count} Gerät(en) unter „Presets“ gespeichert. Die DMX-Ausgabe bleibt unverändert.`);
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
  const cable=selectedKeys().length ? null : cableDesk.cableNodes();
  if (cable) { host.replaceChildren(...cable); return; }
  const title=document.createElement("h3");
  if (!key) {
    title.textContent="Nichts ausgewählt";
    const hint=document.createElement("p");
    hint.className="lp-caption";
    hint.textContent="Klicke auf ein Objekt oder einen Scheinwerfer, um Lage, Größe und Höhe in Metern einzustellen. Mit „Raum einrichten …“ erzeugst du Kirche oder Saal aus einer Vorlage, statt alles einzeln zu zeichnen.";
    const stock=button("Kabelbestand im Inventar",goToInv("cables"));
    host.replaceChildren(title,hint,...cableDesk.overviewNodes(),stock);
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
      optgroup.append(...mainKindIds.filter(id=>objectKinds[id].group===group).map(id=>new Option(localize(objectKinds[id].label),id,false,id===mainKind(item.kind))));
      kind.append(optgroup);
    }
    const changeKind=next=>{rememberRoom();state.overlays[index]={...item,kind:next};delete state.overlays[index].z;delete state.overlays[index].h;roomChanged();};
    kind.addEventListener("change",()=>changeKind(kind.value));
    const versions=kindVersions(item.kind);
    const name=document.createElement("input");
    Object.assign(name,{type:"text",maxLength:40,value:item.name});
    name.disabled=Boolean(state.locked);
    name.addEventListener("change",()=>{rememberRoom();state.overlays[index]={...item,name:name.value.trim()};roomChanged();});
    const labelled=(text,control)=>{const wrap=document.createElement("label");wrap.className="pgb-room-field wide";const span=document.createElement("span");span.textContent=text;wrap.append(span,control);return wrap;};
    fields.push(labelled("Art",kind),
      ...(versions.length ? [versionChoice(versions.map(({kind:id,body})=>({id,body,name:objectKinds[id].label})),item.kind,next=>{rememberRoom();state.overlays[index]=otherVersion(item,next,room);roomChanged();},{disabled:Boolean(state.locked)})] : []),
      labelled("Bezeichnung",name),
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
    const wiring=cableDesk.deviceNodes(key);
    host.replaceChildren(title,...(wiredKinds.has(item.kind) ? [...wiring,...fields] : [...fields,...wiring]),
      planPhotoGallery({photos:item.photos,editable:!state.locked && !item.locked,save:photos=>update({photos})}),align,actions);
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
  const photos=planPhotoGallery({photos:fixture.photos,editable:!state.locked,save:images=>{
    if (state.locked || !state.fixtures.includes(fixture)) return;
    rememberRoom();
    const updated=withPlanPhotos({},images);
    if (updated.photos) fixture.photos=updated.photos; else delete fixture.photos;
    roomChanged();
  }});
  host.replaceChildren(title,...fields,hint,...cableDesk.deviceNodes(key),photos,...movingHeadSection(fixture,{type:info.type,locked:Boolean(state.locked),head:stageViewOutputs().outputs.get(fixture.id)?.head,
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
    // The wiring comes first: that is what is added most often once the room stands.
    for (const [label,items] of [...Object.entries(wiringGroups).map(([label,kinds])=>[label,kinds.filter(id=>matches.includes(id))]),
      ...Object.entries(objectGroups).map(([group,label])=>[label,matches.filter(id=>objectKinds[id].group===group && !wiredKinds.has(id))])]) {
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
function startWebScan(){
  if(state.locked)return status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning");
  const project=state;
  openWebScan({hasWalls:state.overlays.some(item=>item.kind==="wall"),apply:({size,objects,outerWalls,background})=>{
    if(state!==project) throw Error(localize("Das Projekt wurde gewechselt."));
    if(outerWalls){
      for(const cy of [0,size.depth]) objects.push({kind:"wall",w:size.width,d:.12,cx:size.width/2,cy});
      for(const cx of [0,size.width]) objects.push({kind:"wall",w:.12,d:size.depth,cx,cy:size.depth/2});
    }
    applyFloorPlan({size,background,outerWalls:false,objects:objects.map(o=>({...o,name:localize(objectKinds[o.kind].label)}))});
  }});
}
function openVenues() {
  const key="pgb-light-venues-v1";
  let venues;
  try {
    venues=JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(venues) || venues.some(v=>!v?.room || !Array.isArray(v.overlays) || typeof v.name!=="string")) throw Error();
  } catch { return status("Gespeicherte Orte konnten nicht gelesen werden.","warning"); }
  const options=venues.map((v,i)=>[String(i),v.name+" · "+v.room.width+" × "+v.room.depth+" m"]);
  const fields=showForm("Orte & Fotos",[
    ["mode","Aktion","new",[["new","Aktuellen Ort speichern"],...(venues.length?[["load","Ort übernehmen"],["remove","Gespeicherten Ort löschen"]]:[])]],
    ["venueName","Name des Ortes","",{maxLength:64}],
    ["venue","Gespeicherte Orte",options[0]?.[0] ?? "",options]
  ],async values=>{
    const index=Number(values.venue), name=values.venueName.trim();
    if (values.mode==="load") {
      if (state.locked) throw Error(localize("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern."));
      if (!await ask("Raumobjekte und Grundriss ersetzen? Kabel zu entfernten Objekten entfallen. Geräte und DMX-Adressen bleiben erhalten.","Ort übernehmen")) return false;
      const layout=venueLayout(venues[index]);
      rememberRoom();
      resizeRoom(state,layout.room);
      state.room=layout.room;
      state.overlays=layout.overlays;
      roomKeys=[]; roomSelection=null;
      roomChanged();
      return;
    }
    if (values.mode==="remove") {
      if (!await ask("Diesen gespeicherten Ort löschen? Das Projekt bleibt erhalten.","Löschen")) return false;
      venues.splice(index,1);
    } else {
      if (!name || venues.some(v=>v.name.toLowerCase()===name.toLowerCase())) throw Error(localize("Wähle einen freien Namen für den Ort."));
      venues.push({name,...venueLayout(state)});
    }
    try { localStorage.setItem(key,JSON.stringify(venues)); }
    catch { throw Error(localize("Ort konnte nicht gespeichert werden.")); }
    status(values.mode==="remove"?"Ort gelöscht.":"Ort gespeichert.");
  },({dialog,actions})=>{
    const start=action=>()=>{dialog.close();action();};
    const tools=document.createElement("div");
    tools.className="pgb-venue-actions";
    tools.append(button("LUMI WebScan",start(startWebScan)),button("Maße & Vorlagen",start(openRoomSettings)));
    if(lumiEnabled()) tools.append(
      button("Grundriss fotografieren",start(()=>field("ai-floorplan").click())),
      button("Bühnenfoto mit LUMI",start(()=>void aiHelper.stagePhoto())));
    queueMicrotask(()=>dialog.querySelector("h2")?.after(tools));
  });
  const hint=document.createElement("p");
  hint.textContent=localize("Orte speichern Maße und Raumobjekte auf diesem Computer. Fotos bleiben im Projekt. Prüfe die Maße vor Ort.");
  fields.mode.closest("label").before(hint);
  const sync=()=>{
    fields.venueName.closest("label").hidden=fields.mode.value!=="new";
    fields.venue.closest("label").hidden=fields.mode.value==="new";
  };
  fields.mode.addEventListener("change",sync);
  sync();
}
field("venues").addEventListener("click",openVenues);

function openRoomSettings() {
  if (state.locked) return status("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.","warning");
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
  const quick=document.createElement("div");
  quick.className="pgb-venue-actions";
  for (const [label,template,width,depth,height,chancel] of [
    ["Kapelle","church",8,15,5,3],["Gemeindesaal","hall",12,18,4,4],
    ["Konzertsaal","hall",20,32,8,7],["Kleine Bühne","stage",8,6,4,4]
  ]) quick.append(button(label+" · "+width+" × "+depth+" m",()=>{
    form.template.value=template;
    form.template.dispatchEvent(new Event("change"));
    for (const [key,value] of Object.entries({width,depth,height,chancel,aisle:1.4,balcony:0,pillars:0,chancelHeight:template==="church" ? 0.45 : 0.6})) form[key].value=value;
    form.replace.checked=!state.overlays.length;
  }));
  form.template.closest("label").before(quick);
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
  noteRequest(path,data,result);
  return result;
}
configurePhonePhoto({request:(action,body)=>localPost("/phone-photo",{action,body},45000),openCloud:()=>{
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  showView("cloud");
}});
const aiDialogs=createAiDialogs({
  request:(name,body)=>localPost(name==="document" ? "/local-assistant/document" : "/ai-tools/"+name,body,name==="ocr" || name==="document" ? 150000 : 600000),
  // The page sends the DMX frames itself, so nothing here may keep it busy while the output is running.
  assertIdle:()=>{ if (session || busy) throw Error("Während der DMX-Ausgabe werden keine Bilder ausgewertet. Schalte dafür unter DMX-Ausgabe die Ausgabe kurz aus."); },
  aiReady:()=>localPost("/ai/builtin/status",{},5000).then(answer=>answer.installed===true,()=>false)
});
function draftAllowed() {
  if (state.locked) throw Error("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.");
  if (incidentFrames || tester || busy) throw Error("Beende zuerst den Gerätetest oder den laufenden Vorgang.");
}
const lightkeyChanges=changes=>changes.map(({indexes,patch})=>({fixtures:indexes.map(index=>state.fixtures[index].id),...patch}));
function openSceneDraft(description="") {
  void aiDialogs.openScene({description,fixtures:state.fixtures,target:"Als Cue-Taste anlegen",onApply:draft=>{
    draftAllowed();
    const page=localize("Entwürfe");
    lightkeyWorkspace.addLooks({page,looks:[{name:draft.name,fade:draft.fade,cue:null,changes:lightkeyChanges(draft.changes)}]});
    status(`Cue „${draft.name}“ auf der Seite „${page}“ angelegt. Er ist noch nicht eingeschaltet.`);
  }});
}
function openOrderDraft(initial="") {
  const cues=lightkeyWorkspace.cueNames();
  void aiDialogs.openOrder({initial,fixtures:state.fixtures,cues,limit:cueLimit,onApply:({name,scenes})=>{
    draftAllowed();
    const created=lightkeyWorkspace.addLooks({page:name,list:true,looks:scenes.map(scene=>({name:scene.name,fade:scene.fade,
      cue:scene.cue===null ? null : cues[scene.cue].id,changes:lightkeyChanges(scene.changes)}))});
    status(`Seite „${name}“ mit ${scenes.length} Tasten und einem Ablauf für GO angelegt, davon ${created} neue Cues. Nichts davon ist eingeschaltet.`);
  }});
}
function openCheckResult(action) {
  if (action==="stage") { showView("stage"); setStageMode("2d"); return; }
  if (action==="cues" || action==="live") return openPlay();
  if (action==="presets") return openBuild();
  showView({patch:"patch",outputs:"outputs"}[action] ?? "stage");
}
function applyFloorPlan({size,background,outerWalls,objects}) {
  if (state.locked) throw Error("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.");
  const outer=outerWalls ? buildRoomTemplate("empty",{...normalizeRoom(state.room),...size}).objects : [];
  if (state.overlays.length+outer.length+objects.length>300) throw Error("Im Raumplan ist kein Platz für so viele Objekte. Wähle weniger Treffer aus.");
  rememberRoom();
  resizeRoom(state,size);
  const room=normalizeRoom(state.room);
  const added=objects.map(item=>objectFromMeters(item,room)).filter(Boolean);
  state.overlays.push(...outer,...added);
  if (background && background.length<=2_000_000) state.room={...room,background:{src:background,opacity:0.35}};
  roomSelection=null;
  roomKeys=[];
  setStageMode("2d");
  roomChanged();
  status(`Grundriss übernommen: ${outer.length+added.length} Objekte ergänzt. Mit „Rückgängig“ nimmst du alles zurück.`);
}
field("ai-scene").addEventListener("click",()=>openSceneDraft());
field("ai-order").addEventListener("click",()=>openOrderDraft());
field("ai-check").addEventListener("click",()=>void aiDialogs.openCheck({findings:checkProject(state),open:openCheckResult}));
field("ai-device").addEventListener("click",()=>aiDialogs.openDevicePhoto({fixtures:state.fixtures,selected:state.fixtures[[...selected][0]]?.id,
  profiles:()=>library.getProfiles(),openProfile:profile=>library.open({page:"patch",profileId:profile.id,revision:profile.revision})}));
field("ai-floorplan").addEventListener("click",()=>aiDialogs.openFloorPlan({room:normalizeRoom(state.room),hasWalls:state.overlays.some(item=>item.kind==="wall"),onApply:applyFloorPlan}));

// LUMI: answers from the project, help with faults, commands in plain language. It only proposes; what is taken
// over goes through the same functions as work by hand, and none of it switches light.
const helperRoom=()=>normalizeRoom(state.room);
const setNames=rows=>{ for (const {id,...values} of rows) { const fixture=state.fixtures.find(item=>item.id===id); if (fixture) Object.assign(fixture,values); } };
const helperParts={
  work:{read:()=>JSON.stringify(normalizeLumiWork(state.lumiWork)),keep:()=>normalizeLumiWork(state.lumiWork),
    back:work=>{state.lumiWork=normalizeLumiWork(work);persist();}},
  desk:{read:()=>JSON.stringify({...lightkeyWorkspace.program,settings:null}),keep:()=>structuredClone(lightkeyWorkspace.program),back:program=>lightkeyWorkspace.replaceProgram(program)},
  room:{read:roomSnapshot,keep:roomSnapshot,back:snapshot=>{ rememberRoom(); restoreRoom(snapshot); }},
  names:{read:()=>JSON.stringify([state.fixtures.map(({id,name,shortName,groups})=>[id,name,shortName,groups]),Object.entries(lightkeyWorkspace.program.cues).map(([id,{name}])=>[id,name])]),
    keep:()=>({fixtures:state.fixtures.map(({id,name,shortName,groups})=>({id,name,shortName,groups:[...groups ?? []]})),cues:Object.entries(lightkeyWorkspace.program.cues).map(([id,{name}])=>({id,name}))}),
    back:({fixtures,cues})=>{ editingPatch(); rememberPatch(); setNames(fixtures); patchedDevicesChanged(); renameCues(cues); }},
  patch:{read:()=>JSON.stringify(state),keep:()=>JSON.stringify(state),back:snapshot=>{ editingPatch(); rememberPatch(); reloadProject(restoreProject(JSON.parse(snapshot))); }}
};
function renameCues(rows) {
  const next=structuredClone(lightkeyWorkspace.program),known=rows.filter(({id,name})=>next.cues[id] && next.cues[id].name!==name);
  if (!known.length) return;
  for (const {id,name} of known) next.cues[id].name=name.slice(0,60);
  lightkeyWorkspace.replaceProgram(next);
}
/** Kabel, Kreise und Geräte des Plans für Fragen und Fehlerhilfe. */
function helperFacts() {
  ensureShowIds(state);
  const fixtures=stageViewFixtures(),room=helperRoom();
  return projectFacts(state,{program:lightkeyWorkspace.program,typeOf:stageType,runtime:{output:Boolean(session),universeIds:session?.universeIds,presetIds:lightkeyWorkspace.activePresetIds(),interface:Boolean(session) || usbPorts.length>0,master:state.master,blackout:state.blackout,active:lightkeyWorkspace.activeIds(),design:lightkeyWorkspace.designState()},
    ends:cableEnds({room:state.room,fixtures,overlays:state.overlays ?? [],heightOf:fixture=>fixtureHeight(fixture,room,state.overlays ?? [])})});
}
const deviceOf=id=>{ const fixture=state.fixtures.find(item=>item.id===id),ref=fixture?.profileRef,profile=ref && state.catalogue[profileKey(ref.id,ref.revision)]; return profile ? {profile,modeId:ref.modeId,name:fixture.name.replace(/\s*\d+$/,"") || profile.model} : null; };
const showStageItem=key=>{ showView("stage"); setStageMode("2d"); if (!state.locked && !planEditing) setPlanEditing(true); roomSelection=key; roomKeys=[]; stageView.select(key); scheduleStageView(); renderRoomInspector(); };
function openFromHelper({kind,id,ids,index}) {
  if (kind==="cue") { showView("live",{route:"live",tab:"live"}); lightkeyWorkspace.openCue(id); }
  else if (kind==="preset") { openBuild(); lightkeyWorkspace.openPreset(id); }
  else if (kind==="design") { openBuild(); lightkeyWorkspace.selectFixtures(ids ?? [id]); }
  else if (kind==="universe") { showView("patch"); patchGrid.selectUniverse(id); }
  else if (kind==="fixture" || kind==="test") {
    const at=state.fixtures.findIndex(fixture=>fixture.id===id);
    showView("patch");
    if (at<0) return;
    if (state.fixtures[at].universe) patchGrid.selectUniverse(state.fixtures[at].universe);
    selected=new Set([at]);
    renderSelection();
    renderPatch();
    if (kind==="test") { field("test-device").scrollIntoView({block:"center"}); field("test-device").focus(); }
  } else if (kind==="object") showStageItem(`o:${index}`);
  else if (kind==="cable") { showStageItem(null); cableDesk.show(id); }
  else if (["fault"].includes(id)) workspace.navigate(id);
  else if (id==="live") openPlay();
  else { showView(id); if (id==="stage") setStageMode("2d"); }
}
const manualText=uiLanguage==="en" ? "/handbuch/help-content-en.mjs" : "/handbuch/help-content-de.mjs";
const learning=createLearning({read:()=>localStorage.getItem(learnKey),write:value=>localStorage.setItem(learnKey,value)});
const learnedCloud={organization:"",stored:false,at:0,error:""},learnedShown=mountLearning(field("learning-settings"),learning,{cloud:()=>learnedCloud,signIn:()=>showView("cloud"),sync:()=>syncLearned()});
let learnedWork=null,learnedTimer=0,learnedSent="";
/** Joins what LUMI learned with the list of the organisation. Without a sign-in nothing leaves this computer. */
function syncLearned() {
  if (!learning.cloud) { Object.assign(learnedCloud,{organization:"",stored:false,error:""}); learnedShown.refresh(); return Promise.resolve(); }
  return learnedWork ??= (async()=>{
    try {
      const answer=await localPost("/firebase/plan",{action:"learned",plan:learning.shared()},45000);
      Object.assign(learnedCloud,{organization:answer.signedIn ? answer.organization : "",stored:answer.stored===true,at:Date.now(),error:""});
      if (answer.signedIn && learning.cloud) { learning.join(answer); if (answer.stored) learnedSent=JSON.stringify(learning.shared()); }
    } catch(error) { learnedCloud.error=error.message; }
    learnedWork=null;
    learnedShown.refresh();
  })();
}
learning.onChange(()=>{ if (JSON.stringify(learning.shared())===learnedSent) return; clearTimeout(learnedTimer); learnedTimer=setTimeout(()=>void syncLearned(),2500); });
setTimeout(()=>void syncLearned(),12000);
setInterval(()=>void syncLearned(),5*60000);
/** Requests of LUMI: they can be stopped, and answers arrive while they are written (onText). */
async function helperRequest(name,body,{signal,onText}={}) {
  const response=await fetch("/ai-tools/"+name,{method:"POST",headers:{"X-Lichtpult-Key":dmxKey,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(900000)])})
    .catch(error=>{ if (signal?.aborted) throw error; throw Error(error.name==="TimeoutError" ? "Die Auswertung hat zu lange gedauert. Versuche es mit weniger Text oder einem kleineren Bild." : "Die Verbindung zur lokalen App wurde unterbrochen."); });
  if (!response.headers.get("Content-Type")?.includes("ndjson")) {
    const result=await response.json();
    if (!response.ok) throw Error(result.error || "Die lokale Anfrage ist fehlgeschlagen.");
    return result;
  }
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest="";
  for (;;) {
    const {value,done}=await reader.read();
    rest+=value ?? "";
    const lines=rest.split("\n");
    rest=lines.pop();
    for (const line of lines.filter(Boolean)) {
      const data=JSON.parse(line);
      if (data.error) throw Error(data.error);
      if (data.done) return data.done;
      if (data.part) onText?.(data.part);
    }
    if (done) throw Error("Die Verbindung zur lokalen App wurde unterbrochen.");
  }
}
const openHelper=()=>{ if (lumiEnabled() && !appLock?.locked && !projectLibrary?.closed) aiHelper.open(); };
/** Whether LUMI may ask for the internet at all; it asks before every single search. */
const helperOnline=()=>{ try { return localStorage.getItem("pgb-light-ai-online")!=="off"; } catch { return true; } };
field("ai-online").checked=helperOnline();
field("ai-online").addEventListener("change",event=>{ try { localStorage.setItem("pgb-light-ai-online",event.target.checked ? "on" : "off"); } catch {} });
aiHelper=createAiHelper(root,{
  facts:helperFacts,allowed() { if (appLock?.locked) throw Error("PGB Light ist gesperrt."); draftAllowed(); },desk:lightkeyWorkspace,open:openFromHelper,
  version:kind=>helperParts[kind].read(),
  work:()=>normalizeLumiWork(state.lumiWork),
  workFindings:()=>checkProject(state),
  writeWork(work) {
    if (appLock?.locked) throw Error("PGB Light ist gesperrt.");
    draftAllowed();
    state.lumiWork=normalizeLumiWork(work);
    persist();
  },
  workContext() {
    const patch = view==="patch" && selected.size===1 ? state.fixtures[[...selected][0]] : null;
    const stage = view==="stage" && /^f:/.test(roomSelection ?? "") ? state.fixtures[Number(roomSelection.slice(2))] : null;
    const fixture = patch || stage;
    return fixture ? {kind:"fixture",id:fixture.id,label:fixture.name} : {kind:"view",id:view,label:localize({patch:"Patch",stage:"Bühne",events:"Veranstaltungen",live:"Live",outputs:"DMX-Ausgabe",protocols:"Protokolle"}[view] ?? "Projekt")};
  },
  venueScope:()=>currentInstallation ? JSON.stringify(["lumi-venue-local",cloudUser?.uid || inventory.userName() || "local",currentInstallation]) : "",
  openWorkTarget(target) {
    if (target.kind==="view" && target.id==="inventory") return inventory.open({page:"assets"});
    if (target.kind==="view" && target.id==="storage") return lightkeyWorkspace.openStorage();
    if (target.kind==="view" && target.id==="order") return openOrderDraft("");
    if (target.kind==="view" && target.id==="events") return workspace.navigate("events");
    openFromHelper(target);
  },
  openInventoryDraft(draft) {
    inventory.open({page:"assets",assetDraft:{name:cleanText(draft.name??"",100),maker:cleanText(draft.maker??"",70),model:cleanText(draft.model??"",70)}});
  },
  openHandover(description, type = "handover") {
    eventWorkspace.draftFromTeam(description,type);
    showView("events");
    eventWorkspace.render(type);
  },
  apply(kind,run) {
    const part=helperParts[kind],before=part.keep(), project=state.showId;
    run();
    const after=part.read();
    return {same:()=>state.showId===project && part.read()===after,undo:()=>{if (state.showId===project) part.back(before);}};
  },
  objectOf:item=>objectFromMeters(item,helperRoom()),
  moved:({key,...values})=>{ const item=state.overlays[Number(key.slice(2))],room=helperRoom(); return objectFromMeters({...objectMeters(item,room),...values},room); },
  placeItems({create,moves}) {
    if (create && state.overlays.length>=300) throw Error("Es sind bereits 300 Raumobjekte vorhanden.");
    rememberRoom();
    if (create) state.overlays.push(objectFromMeters(create,helperRoom()));
    for (const {key,name:_name,...values} of moves) changeRoomItem(key,values);
    roomChanged();
  },
  addObjects(items) {
    if (state.overlays.length+items.length>300) throw Error("Es sind bereits 300 Raumobjekte vorhanden.");
    rememberRoom();
    state.overlays.push(...items);
    roomChanged();
  },
  rename(rows) { editingPatch(); rememberPatch(); setNames(rows.map(({id,name})=>({id,name:cleanText(name,40)})).filter(({name})=>name)); patchedDevicesChanged(); },
  group(rows) {
    editingPatch(); rememberPatch();
    for (const {id,group} of rows) { const fixture=state.fixtures.find(item=>item.id===id); if (fixture) fixture.groups=[...new Set([...fixture.groups ?? [],cleanText(group,40)])].filter(Boolean); }
    patchedDevicesChanged();
  },
  renameCues,reference:deviceOf,
  planDevices({profile,modeId,count,universe}) {
    const length=profile.modes.find(mode=>mode.id===modeId)?.footprint,taken=[...state.fixtures],starts=[];
    try {
      if (!length || taken.length+count>fixtureLimit) return {starts:null};
      for (let index=0;index<count;index++) { const start=nextAddress(taken,universe,length,1); if (start+length-1>512) return {starts:null}; starts.push(start); taken.push({id:`x${index}`,universe,start,channels:Array.from({length},(_,at)=>start+at)}); }
    } catch { return {starts:null}; }
    return {starts};
  },
  addDevices:options=>addProfileDevices({...options,automatic:true,start:1}),
  fixtureOutputs:()=>{
    if (!session) return stageViewOutputs().outputs;
    const values=new Map();
    for (const fixture of state.fixtures) {
      const frame=session.lastFrames?.[fixture.universe];
      if (!frame || !session.universeIds.has(fixture.universe)) continue;
      const channels=occupied(fixture).map(n=>[n,frame[n-1]]);
      values.set(fixture.id,{...frameOutput(fixture,frame),channels});
    }
    return values;
  },openWled,
  now:id=>{ const output=stageViewOutputs().outputs.get(id); return output ? {level:output.level,color:output.color} : null; },
  openOrder:openOrderDraft,openScene:text=>openSceneDraft(text),openCheck:()=>void aiDialogs.openCheck({findings:checkProject(state),open:openCheckResult}),openHelp,
  webScan:()=>{ showView("stage"); startWebScan(); },
  openVenues:()=>{ showView("stage"); openVenues(); },
  storedFixtures:()=>lightkeyWorkspace.storedFixtures(),
  openStorage:()=>lightkeyWorkspace.openStorage(),
  openSettings:()=>openSettings("ai"),openDevicePhoto:()=>field("ai-device").click(),openLibrary:search=>library.open(search ? {page:"library",search} : {page:"add"}),
  openProfile:start=>library.open({page:"ai",start}),profiles:()=>library.getProfiles(),
  allProfiles:()=>library.browse({}).map(entry=>entry.profile),
  searchProfiles:search=>library.browse({search}).slice(0,8).map(entry=>entry.profile),
  model:()=>localPost("/ai/builtin/status",{},5000),
  memoryScope:()=>JSON.stringify([cloudUser?.uid||cloudUser?.email||inventory.userName()||"local",projectLibrary?.activeId||state.showId]),
  openUrl:url=>openPage(url),webAllowed:()=>helperOnline(),request:helperRequest,learning,cloud:()=>learnedCloud.stored ? learnedCloud.organization : "",userName,projectId:()=>state.showId ?? "",live:()=>Boolean(session || busy),vision:()=>localPost("/ai/vision/status",{},5000),
  aiReady:()=>session || busy ? Promise.resolve(false) : localPost("/ai/builtin/status",{},5000).then(answer=>answer.installed===true,()=>false),
  assertIdle:(text="Während der DMX-Ausgabe werden keine Bilder ausgewertet. Schalte dafür unter DMX-Ausgabe die Ausgabe kurz aus.")=>{ if (session || busy) throw Error(text); },
  manual:()=>import(manualText).then(module=>module.default,()=>null)
});
attachIcon(field("ai-helper"),"bot");
const placeHelper=()=>{
  if (!aiHelper.shown) return;
  const bars=[...root.querySelectorAll(".lp-output")].map(node=>node.getBoundingClientRect()).filter(box=>box.height && box.top>innerHeight/2 && box.bottom>innerHeight-4);
  root.style.setProperty("--helper-top",`${Math.max(0,root.querySelector(".pgb-top").getBoundingClientRect().bottom)}px`);
  root.style.setProperty("--helper-bottom",`${bars.length ? innerHeight-Math.min(...bars.map(box=>box.top)) : 0}px`);
};
addEventListener("resize",placeHelper);
aiHelper.onToggle=shown=>{ requestAnimationFrame(placeHelper); field("ai-helper").setAttribute("aria-expanded",String(shown)); dispatchEvent(new Event("resize")); };
field("ai-helper").addEventListener("click",()=>aiHelper.toggle());

// Editing a copy of the plan on a tablet or another computer; only confirmed geometry comes back.
const planProject=()=>({projectName:projectTitle(),room:normalizeRoom(state.room),
  fixtures:stageViewFixtures().map((fixture,index)=>({...fixture,photos:state.fixtures[index].photos})),
  overlays:state.overlays,targets:state.aimTargets ?? [],cablePlan:state.cablePlan,project:state});
const planBrowser=createPlanBrowser({request:(action,body)=>localPost("/phone-photo",{action,body},45000),notify:status,openCloud:()=>showView("cloud"),
  getProject:planProject,
  onWaiting:waiting=>{field("plan-browser").textContent=waiting ? "Browser-Bearbeitung läuft …" : "Im Browser bearbeiten …";},
  apply:({count,...merged})=>{
    applyBrowserPlan(merged);
    status(merged.addedFixtures.length ? `${count} Änderungen übernommen. Neue Geräte findest du im Patch. Dort kannst du die Übernahme rückgängig machen.`
      : `${count} Änderungen aus dem Browser übernommen. Mit „Rückgängig“ nimmst du alles zurück.`);
  }});
/** Takes over confirmed plan changes as one undo step. */
function applyBrowserPlan(merged) {
    const {fixtures,targets,addedFixtures}=merged;
    if (state.locked) throw Error("Das ist eine Vorlage. Lege zuerst eine Kopie an, dann kannst du sie ändern.");
    const next=new Map((state.aimTargets ?? []).map(target=>[target.id,target]));
    for (const {id,to} of targets) next.set(id,to);
    if (next.size>targetLimit) throw Error("Es sind bereits 32 Zielpunkte vorhanden.");
    const added=addedFixtures.map(unpatchedPlanFixture);
    const rig=[...state.fixtures,...added];
    if (added.some(item=>!item) || rig.length>fixtureLimit || new Set(rig.map(item=>item.id)).size!==rig.length) throw Error("Die neuen Geräte passen nicht mehr in den aktuellen Patch. Lade die Änderungen neu.");
    if (added.length) { editingPatch(); checkFixturePatch(rig); }
    const objects=mergedObjects({...state,fixtures:rig},merged);
    if (objects.overlays.length>300) throw Error("Es sind bereits 300 Raumobjekte vorhanden.");
    if (added.length) {
      rememberPatch();
      roomUndo.length=roomRedo.length=0;
      state.fixtures=rig;
      state.lights.push(...added.map(newLight));
      for (const cue of allCues(state)) cue.lights.push(...added.map(newLight));
    } else rememberRoom();
    for (const {id,to} of fixtures) {
      const fixture=state.fixtures.find(item=>item.id===id);
      fixture.x=to.x;
      fixture.y=to.y;
      fixture.name=to.name;
      for (const key of ["z","aim","mount","photos"]) if (to[key]===undefined) delete fixture[key]; else fixture[key]=to[key];
      if (to.rotation) fixture.rotation=to.rotation; else delete fixture.rotation;
    }
    if (objects.overlays.length!==state.overlays.length) { roomSelection=null; roomKeys=[]; }
    state.overlays=objects.overlays;
    if (objects.cablePlan) state.cablePlan=objects.cablePlan; else delete state.cablePlan;
    if (next.size) state.aimTargets=[...next.values()];
    if (added.length) patchedDevicesChanged();
    updateRoomUndo();
    roomChanged();
}
field("plan-browser").addEventListener("click",()=>void planBrowser.open());
// The same plan on the web for everybody of the organisation, and the sign-in there with this computer's account.
const openPage=url=>{ if (window.lichtregie?.openSource) window.lichtregie.openSource(url); else window.open(url,"_blank","noopener"); };
webPlan=createWebPlan({request:(action,body={})=>localPost("/firebase/plan",{action,...body},45000),getProject:planProject,review:planBrowser.review,
  openPage,openCloud:()=>showView("cloud"),locked:()=>appLock?.locked!==false,tell:status,
  revised:(before,after)=>{ if (!before || onlineRevision===before) onlineRevision=after; }});
field("web-plan").addEventListener("click",()=>void webPlan.open());
const answerWebLogin=async()=>{ const page=await window.lichtregie?.takeWebLogin?.(); if (page) await webPlan.askSignIn(page); };
window.lichtregie?.onWebLogin?.(()=>void answerWebLogin().catch(()=>{}));
void completeWheels();
void appLock.ready.then(answerWebLogin).catch(()=>{});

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
  return JSON.parse(JSON.stringify(state));
}
function openLibraryProject(project,{keepView=false}={}) {
  const restored=restoreProject(project);
  if (!restored) throw Error("Das Projekt ist beschädigt und kann nicht geöffnet werden.");
  changeTracker.finish();
  invalidatePatchHistory();
  reloadProject(ensureShowIds(restored));
  aiHelper?.reset();
  changeTracker.reset();
  syncProjectLock();
  updateWorkspaceStatus();
  render();
  if (!keepView && view!=="start") showView("start");
}
attachIcon(field("closed-back"),"arrowLeft").addEventListener("click",()=>showView("start"));
projectLibrary=mountProjectLibrary(field("start-content"),{
  request,
  getProject:projectSnapshot,
  applyProject:openLibraryProject,
  emptyProject:()=>ensureShowIds(defaults()),
  demos:demoList,
  async demoProject(id) {
    const response=await fetch("/demo-geraete.json");
    if (!response.ok) throw Error("Die Geräte des Demo-Projekts fehlen in dieser Installation.");
    return JSON.parse(JSON.stringify(demoProjectOf(id,(await response.json()).profiles)));
  },
  blocked:()=>patchLocked() ? localize("Beende zuerst den laufenden Test oder das gehaltene Signal, dann kannst du das Projekt wechseln.") :
    workstation?.mode==="remote" ? localize("Du bist im Vorbereitungsmodus. Klicke oben auf „Zurück zum normalen Betrieb“, dann kannst du hier Projekte wechseln.") :
    appLock?.locked ? localize("PGB Light ist gesperrt.") : "",
  async importLightkey(bytes,name) {
    if (!await lightkeyWorkspace.importBytes(bytes,name,{ask:false,report:false})) throw Error("Die Lightkey-Datei konnte nicht übernommen werden.");
  },
  readProject:value=>value?.format===showFormat ? offlineShow(value) : value?.format==="lichtregie-project" || value?.fixtures ? restoreProject(value) : null,
  picture:onlyLit=>lightkeyWorkspace.picture(onlyLit),
  lightsOn:()=>lightkeyWorkspace.lit || Boolean(musicWorkspace?.running),
  // As when the program quits: the cues "Beim Beenden aktivieren" run first, then everything goes dark.
  async lightsOff() {
    await shutdownLight();
    musicWorkspace?.stop();
  },
  onClosed(closed,keep) {
    lightkeyWorkspace.setClosed(closed,keep);
    root.dataset.projectClosed=String(closed);
    if (closed) aiHelper?.close();
    if (closed) showView("start");
    workspace?.refreshNavigation();
  },
  form(title,fields,submit,label) {
    showForm(title,fields,submit,undefined,label);
    field("local-dialog").querySelector("input")?.select();
  },
  away:()=>workstation?.mode==="remote",
  userName,
  openLive:openPlay,
  openSettings:()=>openSettings(),
  openHelp:()=>workspace.navigate("help"),
  version:fetch("/releases.json").then(answer=>answer.json()).then(history=>history.versions[0].builds[0].version).catch(()=>""),
  status
});
syncProjectLock();
projectLibrary.season.show(view==="start");
void projectLibrary.initialize().finally(()=>window.pgbBoot?.done()).then(()=>{
  // Not above the login or a locked desk: then it comes after the next start.
  if (!appLock?.locked) void showAiNotice().catch(()=>{});
  syncProjectLock();
  if (view==="live" && appLock?.mode!=="live" && !session && !projectLibrary.closed) {
    if (lightkeyWorkspace.inUse) openPlay();
    else showView("start");
  }
  void syncLoginOption().then(()=>{
    window.lichtregie?.onLoginTest?.(requestLoginTest);
    void requestLoginTest().catch(()=>{}).then(()=>{ autoReady=true; });
  });
});
mountPageWindows(root);
renderRig();
renderAddAddress();
renderDmx();
refreshInventory();

})();
