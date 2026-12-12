import {
  channelNames, cueLimit, deviceProfiles, effectProperties, effects, emptyChannels, fixtureLimit,
  interpolateLights, legacyFixtures, moveCue, newLight, normalizeCues, normalizeFixture,
  profileChannels, restoreProject, supports, validNumber, validatePatch
} from "./show-model.mjs";
import {bindDefinition, cleanText, defaultUniverses, migrateLook, moveFixture, nextAddress, normalizeUniverse,
  occupied, profileKey, profileMode, validateRig} from "./patch-model.mjs";
import {normalizeProfile} from "./profile-model.mjs";
import {assertSafeProfiles, outputUniverseLevels} from "./universe-output.mjs";
import {mountFixtureLibrary} from "./fixture-library.mjs";
import {mountInventory} from "./inventory.mjs";
import {mountPatchGrid} from "./patch-grid.mjs";
import {mountProfileControls, profileChannelHazard} from "./profile-controls.mjs";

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
const backupKey = "lichtregie-project-backup-v1";
const legacyStorageKey = "lichtpult-simulator-v1";
const legacyPatchKey = "lichtpult-dmx-patch-v1";
const appearanceKey = "lichtregie-appearance";
const appearanceModes = new Set(["system", "light", "dark"]);
const swatches = [
  ["Warmweiß", "#fff1c8"], ["Amber", "#ff914c"], ["Koralle", "#ff6d74"],
  ["Pink", "#e464b9"], ["Violett", "#704fff"], ["Eisblau", "#59e5ff"]
];
const fadeFormat = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 1});
let state = readLocal() || defaults();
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
const undoPatch = [];
const redoPatch = [];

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
function persist() {
  const snapshot = {...state, lights: destination || state.lights};
  try {
    const serialized = JSON.stringify(snapshot);
    const previous = window.localStorage.getItem(storageKey);
    window.localStorage.setItem(storageKey, serialized);
    if (previous && previous !== serialized && Date.now() - backupAt > 300000) {
      try {
        window.localStorage.setItem(backupKey, previous);
        backupAt = Date.now();
      } catch { /* Saving the main project takes priority over an automatic backup. */ }
    }
  } catch {
    const message = "Das Projekt konnte nicht auf diesem Rechner gespeichert werden. Sichere es über „Projekt sichern“.";
    field("project-status").textContent = message;
    status(message);
  }
}

function button(label, action) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", action);
  return element;
}
function showView(next) {
  if (next !== "setup") finishTest();
  view = next;
  if (next !== "setup") setLayoutMode(false);
  for (const page of ["live", "setup", "patch", "settings"]) {
    field(page).hidden = page !== next;
    field(page + "-tab").setAttribute("aria-pressed", String(page === next));
  }
  if (next === "setup" && !editingCue && !draftDirty) draftLights = cloneLook(state.lights);
  render();
  if (next === "patch") renderPatch();
}
function setAppearance(value) {
  const mode = appearanceModes.has(value) ? value : "system";
  document.documentElement.dataset.appearance = mode;
  field("appearance").value = mode;
  try { window.localStorage.setItem(appearanceKey, mode); }
  catch { /* The selected mode still applies for this session. */ }
  window.lichtregie?.setAppearance(mode);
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
  stageButton.addEventListener("contextmenu", event => {
    if (session || busy) return;
    event.preventDefault();
    editDevices([fixture.id]);
  });
  placeMarker(stageButton, fixture);
  let pointer = null;
  stageButton.addEventListener("pointerdown", event => {
    if (!layoutMode || event.button !== 0) return;
    pointer = event.pointerId;
    stageButton.setPointerCapture(pointer);
  });
  stageButton.addEventListener("pointermove", event => {
    if (pointer !== event.pointerId) return;
    const area = field("stage-hits").getBoundingClientRect();
    fixture.x = clamp(8, Math.round((event.clientX - area.left) / area.width * 100), 92);
    fixture.y = clamp(8, Math.round((event.clientY - area.top) / area.height * 100), 92);
    placeMarker(stageButton, fixture);
  });
  stageButton.addEventListener("lostpointercapture", () => {
    if (pointer === null) return;
    pointer = null;
    persist();
    renderPatchRows();
  });
  stageButton.addEventListener("keydown", event => {
    if (!layoutMode || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const step = event.shiftKey ? 5 : 1;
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
  const ready = Boolean(session) && !busy;
  field("state").textContent = editingCue ? `Entwurf · ${editingCue.name}` : "Neuer Entwurf";
  if (field("live-state").textContent !== label) field("live-state").textContent = label;
  field("master").value = String(state.master);
  field("master-label").textContent = state.master + " %";
  field("black").dataset.active = String(state.blackout);
  field("black").textContent = state.blackout ? "Licht einschalten" : "Licht aus";
  field("black").disabled = !ready;
  field("draft-output").disabled = !ready || Boolean(tester);
  field("draft-output").hidden = state.fixtures.length === 0;
  field("go").disabled = !ready || state.active + 1 >= state.cues.length;
  field("back").disabled = !ready || state.active < 1;
  const editingIndex = state.cues.indexOf(editingCue);
  field("add").disabled = editingIndex === -1 && state.cues.length >= cueLimit;
  field("add").textContent = editingIndex === -1 ? "Szene speichern" : "Änderungen speichern";
  field("cue-up").disabled = editingIndex <= 0;
  field("cue-down").disabled = editingIndex === -1 || editingIndex >= state.cues.length - 1;
  field("add").title = field("add").disabled ? "Maximal " + cueLimit + " Szenen" : "";
  Array.from(field("cues").children).forEach((row, index) => {
    row.firstElementChild.setAttribute("aria-pressed", String(editingIndex === index));
  });
  Array.from(field("scene-grid").children).forEach((tile, index) => {
    tile.disabled = !ready;
    tile.setAttribute("aria-current", String(Boolean(session) && state.active === index));
  });
}
function render() {
  renderSelection();
  renderTransport();
  if (view === "patch") renderMonitor();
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
  field("scene-grid").replaceChildren(...state.cues.map((cue, index) => {
    const tile = button(cue.name, () => playCue(index));
    const brightest = cue.lights.reduce((best, light) => light.level > best.level ? light : best, newLight());
    tile.className = "lp-scene";
    tile.style.setProperty("--scene-color", brightest.color);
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
function showFade(ratio, visible) {
  for (const progress of progressBars) {
    progress.value = ratio;
    progress.hidden = !visible;
  }
}
function stopFade() {
  if (animationId) cancelAnimationFrame(animationId);
  animationId = 0;
  destination = null;
  showFade(0, false);
}
function playCue(index) {
  const cue = state.cues[index];
  if (!cue || !session || busy) return;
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
  const started = performance.now();
  destination = to;
  showFade(0, true);
  renderTransport();
  function frame(now) {
    const ratio = clamp(0, (now - started) / (cue.fade * 1000), 1);
    state.lights = ratio === 1 ? to : interpolateLights(from, to, ratio, state.fixtures);
    showFade(ratio, true);
    if (ratio < 1) {
      animationId = requestAnimationFrame(frame);
    } else {
      stopFade();
      liveClock = now;
      persist();
    }
  }
  animationId = requestAnimationFrame(frame);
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
field("live-tab").addEventListener("click", () => showView("live"));
field("setup-tab").addEventListener("click", () => showView("setup"));
field("patch-tab").addEventListener("click", () => showView("patch"));
field("stage-layout").addEventListener("click", () => setLayoutMode(!layoutMode));
field("settings-tab").addEventListener("click", () => showView("settings"));
field("appearance").addEventListener("change", event => setAppearance(event.target.value));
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
  if (!session || busy || tester) return;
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
  if (!session || busy) return;
  finishTest();
  state.blackout = !state.blackout;
  render();
  persist();
});
field("go").addEventListener("click", () => playCue(state.active + 1));
field("back").addEventListener("click", () => playCue(state.active - 1));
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
    const fixture = normalizeFixture({id: crypto.randomUUID(), name, profile: "custom",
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
    copy.id = crypto.randomUUID();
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

function configureUniverse(universe, create = false) {
  editingPatch();
  const inputs = showForm(create ? "Universum hinzufügen" : universe.name + " konfigurieren", [
    ["name", "Name", universe.name, {required: true, maxLength: 50}],
    ["kind", "Ausgang", universe.kind, [["virtual", "Patch ohne physischen Ausgang"], ["usb", universe.id === 1 ? "USB-DMX · Port im Patch" : "USB-DMX"], ["artnet", "Art-Net · Unicast"], ["sacn", "sACN · Unicast"]]],
    ["profile", "USB-Interface", universe.profile || "eurolite-mk2", [["eurolite-mk2", "EUROLITE USB-DMX512 PRO MK2"], ["usb-dmx-pro", "Enttec USB-DMX Pro oder kompatibel"]]],
    ["path", "USB-Port", universe.path, [["", "USB-Port wählen"]]],
    ["host", "IPv4-Adresse des Nodes", universe.host, {placeholder: "192.168.1.50", maxLength: 15}],
    ["address", "Universum am Node", universe.address ?? 1, {type: "number", min: 0, max: 63999}]
  ], values => {
    editingPatch();
    const next = normalizeUniverse({id: universe.id, ...values});
    if (!next) throw Error("Prüfe IPv4-Adresse und Universumsnummer des Nodes.");
    if (next.kind === "usb" && next.id !== 1 && !next.path) throw Error("Wähle den USB-Port für dieses Universum.");
    rememberPatch();
    state.universes = [...state.universes.filter(item => item.id !== next.id), next].sort((a, b) => a.id - b.id);
    patchedDevicesChanged();
  }, ({actions, dialog}) => {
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
  let ports = [];
  function visibleFields() {
    const usb = inputs.kind.value === "usb" && universe.id !== 1;
    const network = ["artnet", "sacn"].includes(inputs.kind.value);
    for (const key of ["profile", "path"]) inputs[key].parentElement.hidden = !usb;
    for (const key of ["host", "address"]) inputs[key].parentElement.hidden = !network;
    const previous = inputs.path.value || universe.path;
    inputs.path.replaceChildren(new Option("USB-Port wählen", ""));
    for (const port of ports.filter(port => inputs.profile.value === "usb-dmx-pro" || port.mk2Candidate)) {
      inputs.path.add(new Option([port.path, port.name, port.serialNumber].filter(Boolean).join(" · "), port.path));
    }
    if ([...inputs.path.options].some(option => option.value === previous)) inputs.path.value = previous;
  }
  inputs.kind.addEventListener("change", visibleFields);
  inputs.profile.addEventListener("change", visibleFields);
  visibleFields();
  request("/ports").then(current => { ports = current; visibleFields(); }).catch(error => status(error.message));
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
      modeName: profileMode(fixture)?.name})),
    universes: state.universes, active: view === "patch", locked: busy || Boolean(session),
    canUndo: Boolean(undoPatch.length), canRedo: Boolean(redoPatch.length)
  });
}

const dmxKey = document.querySelector('meta[name="lichtregie-session"]').content;
const portKey = "lichtregie-dmx-port";
const interfaceProfileKey = "lichtregie-dmx-profile";
const interfaceProfile = field("dmx-profile");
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
    const fixture = normalizeFixture({id: crypto.randomUUID(), name, profile, channels,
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
function rememberPort() {
  try { window.localStorage.setItem(portKey + "-" + interfaceProfile.value, field("dmx-port").value); }
  catch { /* The port can still be selected for this session. */ }
}
function savedPort() {
  try {
    const saved = window.localStorage.getItem(portKey + "-" + interfaceProfile.value);
    return saved ?? (interfaceProfile.value === "usb-dmx-pro" ? window.localStorage.getItem(portKey) || "" : "");
  }
  catch { return ""; }
}
async function request(path, data, {signal} = {}) {
  const headers = {"X-Lichtpult-Key": dmxKey};
  const timeout = AbortSignal.timeout(path === "/profiles/ai/analyze" ? 180000 : path === "/outputs/start" || path === "/inventory" ? 15000 : 2500);
  const options = {headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout};
  if (data !== undefined) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Die lokale Verbindung ist fehlgeschlagen.");
  return result;
}
function status(label) {
  field("dmx-status").textContent = label;
}
function renderDmx() {
  field("dmx-toggle").disabled = busy;
  field("dmx-toggle").textContent = session ? "DMX stoppen" : "DMX starten";
  field("dmx-config").disabled = !!session || busy;
  const mode = field("dmx-mode");
  mode.textContent = session ? "DMX aktiv" : "DMX aus";
  mode.dataset.active = String(Boolean(session));
  renderTransport();
  renderMonitor();
  renderTest();
  if (view === "patch") updatePatchGrid();
}
async function refreshPorts() {
  try {
    const ports = await request("/ports");
    const select = field("dmx-port");
    const mk2 = interfaceProfile.value === "eurolite-mk2";
    const compatible = mk2 ? ports.filter(port => port.mk2Candidate) : ports;
    const previous = select.value || savedPort();
    select.replaceChildren(new Option("USB-Port wählen", ""));
    for (const port of compatible) {
      select.add(new Option([port.path, port.name, port.serialNumber].filter(Boolean).join(" · "), port.path));
    }
    if (compatible.some(port => port.path === previous)) select.value = previous;
    if (!session && !busy) {
      const missing = mk2 ? "Kein FTDI-Port für das MK2 gefunden. Prüfe den USB-Anschluss und den FTDI-Treiber."
        : "Kein serieller Port gefunden. Schließe das USB-DMX-Interface an.";
      status(compatible.length ? "DMX-Ausgabe aus" : missing);
    }
  } catch (error) {
    status(error.message);
  }
}
async function probeInterface() {
  const path = field("dmx-port").value;
  const profile = interfaceProfile.value;
  if (!path) {
    status("Wähle zuerst den seriellen Port deines Interfaces.");
    return;
  }
  busy = true;
  renderDmx();
  status("Interface wird geprüft …");
  try {
    await request("/probe", {path, profile});
    status(profile === "eurolite-mk2" ? "FTDI-Port mit 250.000 Baud geöffnet · Ausgabe aus"
      : "USB-DMX-Pro-Antwort erkannt · Ausgabe aus");
  } catch (error) {
    status(error.message);
  } finally {
    busy = false;
    renderDmx();
  }
}
function forgetSession() {
  clearInterval(transmission);
  transmission = null;
  session = null;
  finishTest();
  renderStageOutput();
  const target = destination;
  stopFade();
  if (target) state.lights = target;
}
async function startDmx() {
  if (busy || session) return;
  busy = true;
  renderDmx();
  let configured = false;
  try {
    checkFixturePatch(state.fixtures);
    assertSafeProfiles(state.fixtures);
    const used = new Set(state.fixtures.filter(fixture => occupied(fixture).length).map(fixture => fixture.universe));
    if (!used.size) throw Error("Füge zuerst ein Gerät mit gültiger DMX-Adresse hinzu.");
    const destinations = state.universes.filter(item => used.has(item.id) && item.kind !== "virtual").map(item => {
      const options = {universe: item.id, kind: item.kind, host: item.host, address: item.address, path: item.path, profile: item.profile};
      if (item.kind === "usb" && item.id === 1) {
        options.path = field("dmx-port").value;
        options.profile = interfaceProfile.value;
      }
      if (item.kind === "usb" && !options.path) {
        if (item.id === 1) field("dmx-config").querySelector("details").open = true;
        throw Error("Wähle den USB-Port für „" + item.name + "“.");
      }
      return options;
    });
    if (!destinations.length) throw Error("Ordne einem gepatchten Universum einen physischen DMX-Ausgang zu.");
    configured = true;
    rememberPort();
    status("DMX-Ausgänge werden geöffnet …");
    const lastFrames = outputUniverseLevels({...state, blackout: true});
    const {id} = await request("/outputs/start", {outputs: destinations, frames: lastFrames, safeFrames: lastFrames});
    state.blackout = true;
    session = {id, destinations, lastFrames, sending: false};
    status("DMX-Ausgabe aktiv · " + destinations.length + (destinations.length === 1 ? " Universum" : " Universen"));
    transmission = setInterval(transmit, 40);
  } catch (error) {
    if (!configured) showView("patch");
    status(error.message);
  } finally {
    busy = false;
    renderDmx();
  }
}
async function transmit() {
  const current = session;
  if (!current || current.sending || busy) return;
  current.sending = true;
  try {
    const frames = outputUniverseLevels(state, (performance.now() - liveClock) / 1000, tester);
    await request("/outputs/frame", {id: current.id, frames});
    if (session === current) {
      current.lastFrames = frames;
      renderMonitor();
      if (view === "setup") renderStageOutput();
    }
  } catch (error) {
    if (session === current && !busy) {
      forgetSession();
      renderDmx();
      status(error.message);
    }
  } finally {
    current.sending = false;
  }
}
async function stopDmx() {
  if (!session || busy) return;
  busy = true;
  renderDmx();
  try {
    await request("/outputs/stop", {id: session.id, safeFrames: outputUniverseLevels({...state, blackout: true})});
    status("DMX-Ausgabe aus");
  } catch (error) {
    status(error.message);
  } finally {
    forgetSession();
    busy = false;
    renderDmx();
  }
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
try {
  const saved = window.localStorage.getItem(interfaceProfileKey);
  if ([...interfaceProfile.options].some(option => option.value === saved)) interfaceProfile.value = saved;
} catch { /* Use the default interface for this session. */ }
field("mk2-hint").hidden = interfaceProfile.value !== "eurolite-mk2";
interfaceProfile.addEventListener("change", () => {
  try { window.localStorage.setItem(interfaceProfileKey, interfaceProfile.value); }
  catch { /* The interface can still be selected for this session. */ }
  field("mk2-hint").hidden = interfaceProfile.value !== "eurolite-mk2";
  field("dmx-port").value = "";
  refreshPorts();
});
field("dmx-port").addEventListener("change", rememberPort);
field("dmx-refresh").addEventListener("click", refreshPorts);
field("dmx-probe").addEventListener("click", probeInterface);
field("dmx-toggle").addEventListener("click", () => session ? stopDmx() : startDmx());
let preferredUniverse = 1;
const library = mountFixtureLibrary(field("fixture-library"), {
  onPatch: addProfileDevices, request,
  getUniverses: () => [...state.universes].sort((a, b) => Number(b.id === preferredUniverse) - Number(a.id === preferredUniverse)),
  openExternal: window.lichtregie?.openSource
});
const patchGrid = mountPatchGrid(field("patch-grid"), {
  onMove: moveDevices, onEdit: editDevices, onDuplicate: duplicateDevices, onDelete: deleteDevices,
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
field("library-open").addEventListener("click", () => library.open());
const inventory = mountInventory(field("inventory"), {
  request,
  getFixtures: () => state.fixtures.map(fixture => {
    const ref = fixture.profileRef;
    const address = occupied(fixture)[0];
    return {id: fixture.id, name: fixture.name, profile: ref ? profileKey(ref.id, ref.revision) : "",
      mode: ref?.modeId || "", address: address ? "U" + String(fixture.universe).padStart(2, "0") + ":" + String(address).padStart(3, "0") : "Ungepatcht"};
  })
});
field("inventory-open").addEventListener("click", () => inventory.open());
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
});
renderRig();
renderAddAddress();
renderCues();
renderDmx();
refreshPorts();

})();
