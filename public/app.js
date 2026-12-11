import {
  channelNames, cueLimit, deviceProfiles, effectProperties, effects, emptyChannels, fixtureLimit,
  interpolateLights, legacyFixtures, moveCue, newLight, normalizeCues, normalizeFixture,
  outputLevels, profileChannels, restoreProject, sampleLight, supports, validNumber, validatePatch
} from "./show-model.mjs";

(() => {

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const look = (levels, colors) => levels.map((level, index) => ({...newLight(), level, color: colors[index]}));
const cloneLook = lights => lights.map(light => ({...light, effect: light.effect && {...light.effect}}));
const cloneCue = cue => ({...cue, lights: cloneLook(cue.lights)});
const initialCues = [
  {name: "Einlass", fade: 1.5, lights: look([66, 53, 56, 64], ["#ffd59d", "#e49c56", "#ffc28a", "#ffddb2"])},
  {name: "Lobpreis", fade: 1.8, lights: look([68, 87, 87, 68], ["#fff6dc", "#47b3be", "#496cbd", "#fff6dc"])},
  {name: "Predigt", fade: 1, lights: look([90, 36, 36, 90], ["#fff0d6", "#e6d6ad", "#e6d6ad", "#fff0d6"])},
  {name: "Gebet", fade: 2.5, lights: look([25, 30, 30, 25], ["#e6bb86", "#7868bc", "#6e75b5", "#e6bb86"])},
  {name: "Abendmahl", fade: 2, lights: look([58, 45, 45, 58], ["#ffb970", "#e68155", "#e68155", "#ffb970"])},
  {name: "Ausklang", fade: 2, lights: look([48, 62, 62, 48], ["#fff2dc", "#99bc83", "#94c9ac", "#fff2dc"])}
];
function defaults() {
  const cues = initialCues.map(cloneCue);
  return {version: 2, master: 100, blackout: false, active: 0, fixtures: legacyFixtures(), lights: cloneLook(cues[0].lights), cues};
}
function removeCue(state, index) {
  state.cues.splice(index, 1);
  if (state.active > index) state.active -= 1;
  else if (state.active === index) state.active = -1;
}
function effectiveLevel(state, light) {
  return state.blackout ? 0 : light.level * state.master / 10000;
}


const root = document.getElementById("lps");
const field = name => root.querySelector("[data-" + name + "]");
const stages = {
  live: field("live-stage"),
  setup: field("draft-stage")
};
const form = root.querySelector("form");
const nameInput = form.elements.cueName;
const fadeInput = form.elements.fade;
const progressBars = root.querySelectorAll("progress");
const storageKey = "lichtpult-simulator-v1";
const legacyPatchKey = "lichtpult-dmx-patch-v1";
const appearanceKey = "lichtregie-appearance";
const appearanceModes = new Set(["system", "light", "dark"]);
const swatches = [
  ["Warmweiß", "#fff1c8"], ["Amber", "#ff914c"], ["Koralle", "#ff6d74"],
  ["Pink", "#e464b9"], ["Violett", "#704fff"], ["Eisblau", "#59e5ff"]
];
const fadeFormat = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 1});
let state = restoreProject(window.openai?.widgetState?.privateContent) || readLocal() || defaults();
let selected = new Set(state.fixtures.length ? [0] : []);
let fixtureButtons = [];
let view = "live";
let layoutMode = false;
let draftLights = cloneLook(state.lights);
let liveClock = performance.now();
let draftClock = liveClock;
let editingCue = null;
let draftDirty = false;
let animationId = 0;
let destination;
let onlineRevision = null;

function readLocal() {
  try {
    const snapshot = JSON.parse(window.localStorage.getItem(storageKey));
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
  if (typeof window.openai?.setWidgetState === "function") {
    const payload = JSON.parse(JSON.stringify(snapshot));
    Promise.resolve(window.openai.setWidgetState({privateContent: payload})).catch(() => storeLocal(payload));
  } else {
    storeLocal(snapshot);
  }
}
function storeLocal(snapshot) {
  try { window.localStorage.setItem(storageKey, JSON.stringify(snapshot)); }
  catch { /* Storage can be unavailable in the viewer. */ }
}
window.addEventListener("openai:set_globals", event => {
  const restored = restoreProject(event.detail?.globals?.widgetState?.privateContent);
  if (!restored) return;
  const snapshot = {...state, lights: destination || state.lights};
  if (JSON.stringify(restored) === JSON.stringify(snapshot)) return;
  stopFade();
  state = restored;
  selected = new Set(state.fixtures.length ? [0] : []);
  renderRig();
  resetProgrammer();
  renderCues();
  render();
});

function button(label, action) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", action);
  return element;
}
function showView(next) {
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
  if (event.shiftKey || event.metaKey || event.ctrlKey) {
    if (!selected.has(index)) selected.add(index);
    else if (selected.size > 1) selected.delete(index);
  } else {
    selected = new Set([index]);
  }
  renderSelection();
}
function fixtureControls(fixture, index) {
  const stageButton = button(fixture.name, event => select(index, event));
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
    fixture.y = clamp(18, Math.round((event.clientY - area.top) / area.height * 100 + 12), 76);
    placeMarker(stageButton, fixture);
    drawStage();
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
    fixture.y = clamp(18, fixture.y + y, 76);
    placeMarker(stageButton, fixture);
    drawStage();
    persist();
    renderPatchRows();
  });
  stageButton.setAttribute("aria-label", fixture.name + " auf der Bühne auswählen");
  field("stage-hits").append(stageButton);
  const patchButton = button(fixture.name, event => select(index, event));
  patchButton.setAttribute("aria-label", fixture.name + " auswählen");
  const marker = document.createElement("i");
  marker.setAttribute("aria-hidden", "true");
  patchButton.append(marker);
  field("fixtures").append(patchButton);
  return {stageButton, patchButton, marker};
}
function placeMarker(marker, fixture) {
  marker.style.left = fixture.x + "%";
  marker.style.top = Math.max(2, fixture.y - 12) + "%";
}
function setLayoutMode(enabled) {
  layoutMode = enabled;
  field("stage-layout").setAttribute("aria-pressed", String(enabled));
  field("stage-hits").classList.toggle("lp-stage-arranging", enabled);
}
function renderRig() {
  field("stage-hits").replaceChildren();
  field("fixtures").replaceChildren();
  fixtureButtons = state.fixtures.map(fixtureControls);
  field("stage-layout").hidden = state.fixtures.length === 0;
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

function drawStage() {
  const canvas = stages[view];
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(rect.width * density);
  const pixelHeight = Math.round(rect.height * density);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  ctx.setTransform(canvas.width / rect.width, 0, 0, canvas.height / rect.height, 0, 0);
  const show = view === "setup" ? {lights: draftLights, master: 100, blackout: false} : state;
  const elapsed = (performance.now() - (view === "setup" ? draftClock : liveClock)) / 1000;
  const width = rect.width;
  const height = rect.height;
  const floor = height * 0.79;
  const truss = height * 0.36;
  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "#111421");
  background.addColorStop(0.78, "#10111a");
  background.addColorStop(0.8, "#1a1c29");
  background.addColorStop(1, "#10121b");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#2c3041";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, truss - 9);
  ctx.lineTo(width, truss - 9);
  ctx.moveTo(0, truss - 1);
  ctx.lineTo(width, truss - 1);
  for (let x = 0; x < width; x += 16) {
    ctx.moveTo(x, truss - 9);
    ctx.lineTo(x + 8, truss - 1);
    ctx.lineTo(x + 16, truss - 9);
  }
  ctx.moveTo(0, floor);
  ctx.lineTo(width, floor);
  for (let x = 0; x <= width; x += width / 8) {
    ctx.moveTo(width / 2 + (x - width / 2) * 0.48, floor);
    ctx.lineTo(x, height);
  }
  ctx.stroke();

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const shownLights = state.fixtures.map((fixture, index) => sampleLight(show.lights[index], fixture, elapsed, index));
  state.fixtures.forEach((fixture, index) => {
    const light = shownLights[index];
    const level = effectiveLevel(show, light);
    if (!level) return;
    const x = fixture.x / 100 * width;
    const y = Math.min(floor - 15, fixture.y / 100 * height);
    const target = width * clamp(0.04, 0.5 + (fixture.x / 100 - 0.5) * 0.47 + (supports(fixture, "pan") ? (light.pan - 50) / 115 : 0), 0.96);
    const targetY = clamp(y + 10, floor + (supports(fixture, "tilt") ? (light.tilt - 50) * height / 200 : 0), height - 4);
    const radius = width * (supports(fixture, "zoom") ? 0.046 + light.zoom / 650 : /wash/i.test(fixture.name) ? 0.12 : 0.062);
    const color = supports(fixture, "color") ? light.color : "#fff0d6";
    const channels = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16)).join(",");
    const rgba = amount => "rgba(" + channels + "," + (amount * level) + ")";
    const beam = ctx.createLinearGradient(x, y, target, targetY);
    beam.addColorStop(0, rgba(0.79));
    beam.addColorStop(0.55, rgba(0.36));
    beam.addColorStop(1, rgba(0.10));
    ctx.beginPath();
    ctx.moveTo(x - 5, y + 3);
    ctx.lineTo(target - radius, targetY);
    ctx.quadraticCurveTo(target, targetY + 11, target + radius, targetY);
    ctx.lineTo(x + 5, y + 3);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();

    ctx.save();
    ctx.translate(target, targetY + 2);
    ctx.scale(1, 0.19);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.24);
    pool.addColorStop(0, rgba(0.95));
    pool.addColorStop(1, rgba(0));
    ctx.fillStyle = pool;
    ctx.fillRect(-radius * 1.24, -radius * 1.24, radius * 2.48, radius * 2.48);
    ctx.restore();
  });
  ctx.restore();

  state.fixtures.forEach((fixture, index) => {
    const light = shownLights[index];
    const x = fixture.x / 100 * width;
    const y = Math.min(floor - 15, fixture.y / 100 * height);
    ctx.fillStyle = "#333648";
    ctx.fillRect(x - 10, y - 2, 20, 10);
    ctx.fillStyle = effectiveLevel(show, light) > 0 ? light.color : "#55596a";
    ctx.fillRect(x - 6, y + 4, 12, 4);
  });
}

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
}
function groupMembers(group) {
  return state.fixtures.flatMap((fixture, index) => {
    const matches = group === "all" || (group === "spots" && /spot/i.test(fixture.name)) ||
      (group === "washes" && /wash/i.test(fixture.name)) || (group === "position" && supports(fixture, "position"));
    return matches ? [index] : [];
  });
}
function selectionSupports(property) {
  return selected.size > 0 && [...selected].every(index => supports(state.fixtures[index], property));
}
function renderLevels() {
  const [light = newLight(), ...others] = [...selected].map(index => draftLights[index]);
  const properties = ["level", "pan", "tilt", "zoom", "gobo", "shutter"];
  for (const property of properties) {
    const control = root.querySelector(`[data-control=${property}]`);
    control.hidden = !selectionSupports(property);
    const value = Math.round(light[property]);
    field(property).value = String(value);
    const suffix = ["gobo", "shutter"].includes(property) ? "" : " %";
    field(property + "-label").textContent = others.some(item => item[property] !== light[property]) ? "Gemischt" : value + suffix;
  }
  const hasColor = selectionSupports("color");
  root.querySelector("[data-control=color]").hidden = !hasColor;
  field("swatches").hidden = !hasColor;
  field("color").value = light.color;
  field("preview-output").hidden = !state.fixtures.length;
  colorButtons.forEach((swatch, index) => {
    const color = swatches[index][1];
    swatch.setAttribute("aria-pressed", String([light, ...others].every(item => item.color.toLowerCase() === color)));
  });
  fixtureButtons.forEach(({marker}, index) => {
    const item = draftLights[index];
    marker.style.backgroundColor = item.color;
    marker.style.opacity = String(0.18 + item.level / 100 * 0.82);
  });
  renderEffects(light, others);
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
  const label = state.blackout ? "Licht ist aus" : activeTitle;
  field("state").textContent = editingCue ? `Entwurf · ${editingCue.name}` : "Neuer Entwurf";
  if (field("live-state").textContent !== label) field("live-state").textContent = label;
  field("master").value = String(state.master);
  field("master-label").textContent = state.master + " %";
  field("black").dataset.active = String(state.blackout);
  field("black").textContent = state.blackout ? "Licht einschalten" : "Licht aus";
  field("go").disabled = state.active + 1 >= state.cues.length;
  field("back").disabled = state.active < 1;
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
    tile.setAttribute("aria-current", String(state.active === index));
  });
}
function render() {
  renderSelection();
  renderTransport();
  drawStage();
  if (view === "patch") renderMonitor();
}
function resetProgrammer() {
  draftLights = cloneLook(state.lights);
  editingCue = null;
  draftDirty = false;
  draftClock = performance.now();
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
  draftClock = performance.now();
  nameInput.value = cue.name;
  fadeInput.value = String(cue.fade);
  nameInput.setCustomValidity("");
  render();
}
function missingTemplates() {
  const names = new Set(state.cues.map(cue => cue.name));
  return initialCues.filter(cue => !names.has(cue.name)).slice(0, cueLimit - state.cues.length).map(cue => ({
    ...cue, lights: state.fixtures.map(fixture => ({...(cue.lights[Number(fixture.id.match(/^legacy-([1-4])$/)?.[1]) - 1] || newLight())}))
  }));
}
function renderCues() {
  field("add-templates").hidden = missingTemplates().length === 0;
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
  if (!cue) return;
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
    state.lights = ratio === 1 ? to : interpolateLights(from, to, ratio);
    showFade(ratio, true);
    drawStage();
    if (view === "patch") renderMonitor();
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
  for (const index of selected) Object.assign(draftLights[index], patch);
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
  draftClock = performance.now();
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
  nameInput.focus();
});
for (const control of root.querySelectorAll("[data-fixture-group]")) {
  control.addEventListener("click", () => {
    selected = new Set(groupMembers(control.dataset.fixtureGroup));
    renderSelection();
  });
}
field("preview-output").addEventListener("click", () => {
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
    renderCues();
    renderTransport();
    persist();
  });
}
field("add-templates").addEventListener("click", () => {
  state.cues.push(...missingTemplates().map(cloneCue));
  renderCues();
  renderTransport();
  persist();
  nameInput.focus();
});
field("black").addEventListener("click", () => {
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
renderCues();
render();
if (typeof ResizeObserver === "function") {
  const resizeObserver = new ResizeObserver(drawStage);
  for (const canvas of Object.values(stages)) resizeObserver.observe(canvas);
}


const dmxKey = document.querySelector('meta[name="lichtregie-session"]').content;
const portKey = "lichtregie-dmx-port";
let deviceRows = [];
const addDevice = field("add-device");
for (const [id, info] of Object.entries(deviceProfiles)) addDevice.elements.fixtureProfile.add(new Option(info.name, id));
addDevice.elements.fixtureProfile.value = "dimmerRgb";

function createDeviceRow(fixture, index) {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  const deviceName = document.createElement("input");
  Object.assign(deviceName, {type: "text", maxLength: 40, value: fixture.name});
  deviceName.setAttribute("aria-label", fixture.name + " Gerätename");
  deviceName.addEventListener("change", () => {
    fixture.name = deviceName.value.trim() || fixture.name;
    persist();
    renderRig();
    render();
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
      drawStage();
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
    if (channels.some(Boolean)) validatePatch([...readPatch(), channels], true);
    const slot = state.fixtures.length;
    const fixture = normalizeFixture({id: crypto.randomUUID(), name, profile, channels,
      x: 14 + (slot % 4) * 24, y: Math.min(68, 36 + Math.floor(slot / 4) * 7)});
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
  if (!window.confirm(`Gerät „${fixture.name}“ samt seinen Werten aus allen Szenen entfernen?`)) return;
  stopFade();
  state.fixtures.splice(index, 1);
  state.lights.splice(index, 1);
  draftLights.splice(index, 1);
  for (const cue of state.cues) cue.lights.splice(index, 1);
  selected = new Set(state.fixtures.length ? [Math.min(index, state.fixtures.length - 1)] : []);
  persist();
  renderRig();
  renderCues();
  render();
  renderPatch();
}
let session = null;
let transmission = null;
let busy = false;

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
    if (channels !== old.channels) {
      const next = readPatch();
      next[index] = fixture.channels;
      validatePatch(next, true);
    }
    state.fixtures[index] = fixture;
    persist();
    renderRig();
    renderPatch();
  } catch (error) {
    field("patch-status").textContent = error.message;
  }
}
function renderPatch() {
  const addresses = readPatch();
  try {
    validatePatch(addresses, true);
    const patched = addresses.filter(row => row.some(channel => channel !== null)).length;
    field("patch-status").textContent = patched ? `${patched} von ${state.fixtures.length} Geräten gepatcht.` : "Noch sind keine Geräte gepatcht.";
  } catch (error) {
    field("patch-status").textContent = error.message;
  }
  renderMonitor();
}
const range = field("monitor-range");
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
  let channels;
  try { channels = session?.patch || validatePatch(readPatch(), true); }
  catch { channels = []; }
  const values = outputLevels(channels, state, (performance.now() - liveClock) / 1000);
  const occupied = new Set(channels.flat());
  const first = Number(range.value);
  monitorCells.forEach(({cell, address, value}, offset) => {
    const channel = first + offset;
    const byte = values[channel - 1];
    if (address.textContent !== String(channel)) address.textContent = channel;
    if (value.textContent !== String(byte)) value.textContent = byte;
    cell.classList.toggle("lp-channel-assigned", occupied.has(channel));
  });
}
function rememberPort() {
  try { window.localStorage.setItem(portKey, field("dmx-port").value); }
  catch { /* The port can still be selected for this session. */ }
}
function savedPort() {
  try { return window.localStorage.getItem(portKey) || ""; }
  catch { return ""; }
}
async function request(path, data) {
  const headers = {"X-Lichtpult-Key": dmxKey};
  const options = {headers, signal: AbortSignal.timeout(2500)};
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
  root.querySelector(".lp-mode").textContent = session ? "USB-DMX aktiv" : "Simulation";
}
async function refreshPorts() {
  try {
    const ports = await request("/ports");
    const select = field("dmx-port");
    const previous = select.value || savedPort();
    select.replaceChildren(new Option("USB-Port wählen", ""));
    for (const port of ports) {
      select.add(new Option(port.name ? port.name + " · " + port.path : port.path, port.path));
    }
    if (ports.some(port => port.path === previous)) select.value = previous;
    status(ports.length ? "Ausgabe aus" : "Kein serieller Port gefunden.");
  } catch (error) {
    status(error.message);
  }
}
async function probeInterface() {
  const path = field("dmx-port").value;
  if (!path) {
    status("Wähle zuerst den seriellen Port deines Interfaces.");
    return;
  }
  busy = true;
  renderDmx();
  status("Interface wird geprüft …");
  try {
    await request("/probe", {path});
    status("USB-DMX-Pro-Antwort erkannt · Ausgabe aus");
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
}
async function startDmx() {
  if (busy || session) return;
  busy = true;
  renderDmx();
  let configured = false;
  try {
    const patch = validatePatch(readPatch());
    const path = field("dmx-port").value;
    if (!path) throw Error("Wähle zuerst den seriellen Port deines Interfaces.");
    configured = true;
    rememberPort();
    status("Interface wird geprüft …");
    const {id} = await request("/start", {path});
    session = {id, patch, sending: false};
    status("Ausgabe aktiv");
    transmission = setInterval(transmit, 40);
    transmit();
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
    await request("/frame", {id: current.id, levels: outputLevels(current.patch, state, (performance.now() - liveClock) / 1000)});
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
    await request("/stop", {id: session.id});
    status("Ausgabe aus");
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
  if (channels.every(value => value === null || (Number.isInteger(value) && value >= 1 && value <= 512))) {
    state.fixtures[index].channels = channels;
    persist();
  }
  renderPatch();
});
addDevice.addEventListener("submit", event => { event.preventDefault(); addFixture(); });
addDevice.elements.fixtureProfile.addEventListener("change", renderAddAddress);
range.addEventListener("change", renderMonitor);
field("dmx-port").addEventListener("change", rememberPort);
field("dmx-refresh").addEventListener("click", refreshPorts);
field("dmx-probe").addEventListener("click", probeInterface);
field("dmx-toggle").addEventListener("click", () => session ? stopDmx() : startDmx());
renderRig();
renderAddAddress();
refreshPorts();

setInterval(() => {
  if (view === "setup" && draftLights.some(light => light.effect)) drawStage();
  if (view === "live" && state.lights.some(light => light.effect)) drawStage();
  if (view === "patch" && state.lights.some(light => light.effect)) renderMonitor();
}, 40);

})();
