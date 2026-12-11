import {deviceProfiles, moveCue, profileChannels, validatePatch} from "./show-model.mjs";

(() => {

const fixtures = [
  {name: "Spot links", short: "Spot L", x: 0.13, center: 0.33, spread: 0.12},
  {name: "Wash links", short: "Wash L", x: 0.37, center: 0.40, spread: 0.24},
  {name: "Wash rechts", short: "Wash R", x: 0.63, center: 0.60, spread: 0.24},
  {name: "Spot rechts", short: "Spot R", x: 0.87, center: 0.67, spread: 0.12}
];
const cueLimit = 32;
const clamp = (min, value, max) => Math.min(max, Math.max(min, value));
const look = (levels, colors) => levels.map((level, index) => ({level, color: colors[index]}));
const cloneLook = lights => lights.map(light => ({...light}));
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
  return {version: 1, master: 100, blackout: false, active: 0, lights: cloneLook(cues[0].lights), cues};
}
function validNumber(value, max) {
  return Number.isFinite(value) && value >= 0 && value <= max;
}
function validLook(lights) {
  return Array.isArray(lights) && lights.length === fixtures.length && lights.every(light =>
    light && validNumber(light.level, 100) && typeof light.color === "string" && /^#[\da-f]{6}$/i.test(light.color)
  );
}
function restore(value) {
  if (!value || value.version !== 1 || typeof value.blackout !== "boolean" ||
      !validNumber(value.master, 100) || !validLook(value.lights) ||
      !Array.isArray(value.cues) || value.cues.length > cueLimit ||
      !Number.isInteger(value.active) || value.active < -1 || value.active >= value.cues.length ||
      !value.cues.every(cue => cue && typeof cue.name === "string" && cue.name.trim() &&
        cue.name.length <= 32 && validNumber(cue.fade, 30) && validLook(cue.lights))) {
    return null;
  }
  return {
    version: 1, master: value.master, blackout: value.blackout, active: value.active,
    lights: cloneLook(value.lights),
    cues: value.cues.map(({name, fade, lights}) => ({name, fade, lights: cloneLook(lights)}))
  };
}
function removeCue(state, index) {
  state.cues.splice(index, 1);
  if (state.active > index) state.active -= 1;
  else if (state.active === index) state.active = -1;
}
const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
const hexColor = channels => "#" + channels.map(value => Math.round(value).toString(16).padStart(2, "0")).join("");
function interpolateLights(from, to, elapsed) {
  const progress = clamp(0, elapsed, 1);
  return from.map((light, index) => {
    const target = to[index];
    const startColor = rgb(light.color);
    const endColor = rgb(target.color);
    const color = hexColor(startColor.map((value, channel) => value + (endColor[channel] - value) * progress));
    return {level: light.level + (target.level - light.level) * progress, color};
  });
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
const appearanceKey = "lichtregie-appearance";
const appearanceModes = new Set(["system", "light", "dark"]);
const swatches = [
  ["Warmweiß", "#fff1c8"], ["Amber", "#ff914c"], ["Koralle", "#ff6d74"],
  ["Pink", "#e464b9"], ["Violett", "#704fff"], ["Eisblau", "#59e5ff"]
];
const fadeFormat = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 1});
let state = restore(window.openai?.widgetState?.privateContent) || readLocal() || defaults();
const fixtureGroups = {all: [0, 1, 2, 3], spots: [0, 3], washes: [1, 2]};
let selected = new Set([0]);
let view = "live";
let draftLights = cloneLook(state.lights);
let editingCue = null;
let draftDirty = false;
let animationId = 0;
let destination;
let onlineRevision = null;

function readLocal() {
  try { return restore(JSON.parse(window.localStorage.getItem(storageKey))); }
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
  const restored = restore(event.detail?.globals?.widgetState?.privateContent);
  if (!restored) return;
  const snapshot = {...state, lights: destination || state.lights};
  if (JSON.stringify(restored) === JSON.stringify(snapshot)) return;
  stopFade();
  state = restored;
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
async function importOnline() {
  showOnlineResult("Online-Plan wird geladen …", true);
  try {
    const plan = await window.lichtregie.readOnlinePlan();
    const approved = restore({...state, active: -1, cues: plan?.scenes});
    if (!approved || !Number.isSafeInteger(plan.revision)) throw Error("Der Online-Plan ist ungültig.");
    if (!window.confirm(`${approved.cues.length} Online-Szenen übernehmen? Das ersetzt die lokale Szenenliste.`)) {
      showOnlineResult("Übernahme abgebrochen.");
      return;
    }
    state.cues = approved.cues;
    state.active = -1;
    onlineRevision = plan.revision;
    resetProgrammer();
    renderCues();
    renderTransport();
    persist();
    showOnlineResult("Online-Plan übernommen.");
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
    const saved = await window.lichtregie.saveOnlinePlan({revision: current.revision, scenes: state.cues});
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
const fixtureButtons = fixtures.map((fixture, index) => {
  const stageButton = button(fixture.short, event => select(index, event));
  stageButton.style.left = (fixture.x * 100) + "%";
  stageButton.setAttribute("aria-label", fixture.name + " auf der Bühne auswählen");
  field("stage-hits").append(stageButton);
  const patchButton = button(fixture.short, event => select(index, event));
  patchButton.setAttribute("aria-label", fixture.name + " auswählen");
  const marker = document.createElement("i");
  marker.setAttribute("aria-hidden", "true");
  patchButton.append(marker);
  field("fixtures").append(patchButton);
  return {stageButton, patchButton, marker};
});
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
  fixtures.forEach((fixture, index) => {
    const light = show.lights[index];
    const level = effectiveLevel(show, light);
    if (!level) return;
    const x = fixture.x * width;
    const target = fixture.center * width;
    const radius = fixture.spread * width * 0.5;
    const channels = rgb(light.color).join(",");
    const rgba = amount => "rgba(" + channels + "," + (amount * level) + ")";
    const beam = ctx.createLinearGradient(x, truss, target, floor);
    beam.addColorStop(0, rgba(0.79));
    beam.addColorStop(0.55, rgba(0.36));
    beam.addColorStop(1, rgba(0.10));
    ctx.beginPath();
    ctx.moveTo(x - 5, truss + 3);
    ctx.lineTo(target - radius, floor);
    ctx.quadraticCurveTo(target, floor + 11, target + radius, floor);
    ctx.lineTo(x + 5, truss + 3);
    ctx.closePath();
    ctx.fillStyle = beam;
    ctx.fill();

    ctx.save();
    ctx.translate(target, floor + 2);
    ctx.scale(1, 0.19);
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.24);
    pool.addColorStop(0, rgba(0.95));
    pool.addColorStop(1, rgba(0));
    ctx.fillStyle = pool;
    ctx.fillRect(-radius * 1.24, -radius * 1.24, radius * 2.48, radius * 2.48);
    ctx.restore();
  });
  ctx.restore();

  fixtures.forEach((fixture, index) => {
    const light = show.lights[index];
    const x = fixture.x * width;
    ctx.fillStyle = "#333648";
    ctx.fillRect(x - 10, truss - 2, 20, 10);
    ctx.fillStyle = effectiveLevel(show, light) > 0 ? light.color : "#55596a";
    ctx.fillRect(x - 6, truss + 4, 12, 4);
  });
}

function renderSelection() {
  field("selected").textContent = selected.size === 1 ? fixtures[[...selected][0]].name : `${selected.size} Geräte ausgewählt`;
  fixtureButtons.forEach(({stageButton, patchButton}, index) => {
    const pressed = String(selected.has(index));
    stageButton.setAttribute("aria-pressed", pressed);
    patchButton.setAttribute("aria-pressed", pressed);
  });
  for (const control of root.querySelectorAll("[data-fixture-group]")) {
    const members = fixtureGroups[control.dataset.fixtureGroup];
    control.setAttribute("aria-pressed", String(members.length === selected.size && members.every(index => selected.has(index))));
  }
  renderLevels();
}
function renderLevels() {
  const [light, ...others] = [...selected].map(index => draftLights[index]);
  field("level").value = String(Math.round(light.level));
  field("level-label").textContent = others.some(item => item.level !== light.level) ? "Gemischt" : Math.round(light.level) + " %";
  field("color").value = light.color;
  colorButtons.forEach((swatch, index) => {
    const color = swatches[index][1];
    swatch.setAttribute("aria-pressed", String([light, ...others].every(item => item.color.toLowerCase() === color)));
  });
  fixtureButtons.forEach(({marker}, index) => {
    const item = draftLights[index];
    marker.style.backgroundColor = item.color;
    marker.style.opacity = String(0.18 + item.level / 100 * 0.82);
  });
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
function missingTemplates() {
  const names = new Set(state.cues.map(cue => cue.name));
  return initialCues.filter(cue => !names.has(cue.name)).slice(0, cueLimit - state.cues.length);
}
function renderCues() {
  field("add-templates").hidden = missingTemplates().length === 0;
  field("scene-grid").replaceChildren(...state.cues.map((cue, index) => {
    const tile = button(cue.name, () => playCue(index));
    const brightest = cue.lights.reduce((best, light) => light.level > best.level ? light : best);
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

field("level").addEventListener("input", event => editLight({level: Number(event.target.value)}));
field("color").addEventListener("input", event => editLight({color: event.target.value}));
field("master").addEventListener("input", event => {
  state.master = Number(event.target.value);
  render();
});
field("master").addEventListener("change", persist);
field("live-tab").addEventListener("click", () => showView("live"));
field("setup-tab").addEventListener("click", () => showView("setup"));
field("patch-tab").addEventListener("click", () => showView("patch"));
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
    selected = new Set(fixtureGroups[control.dataset.fixtureGroup]);
    renderSelection();
  });
}
field("preview-output").addEventListener("click", () => {
  stopFade();
  state.active = -1;
  state.lights = cloneLook(draftLights);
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
const patchKey = "lichtpult-dmx-patch-v1";
const portKey = "lichtregie-dmx-port";
const attributes = ["Dimmer", "Rot", "Grün", "Blau"];
const deviceRows = fixtures.map((fixture, index) => {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = fixture.name;
  row.append(name);
  const profileCell = document.createElement("td");
  const profileFields = document.createElement("div");
  profileFields.className = "lp-profile";
  const profile = document.createElement("select");
  profile.setAttribute("aria-label", fixture.name + " Profil");
  profile.add(new Option("Manuell", ""));
  for (const [id, info] of Object.entries(deviceProfiles)) profile.add(new Option(info.name, id));
  const start = document.createElement("input");
  Object.assign(start, {type: "number", min: "1", max: "512", step: "1", placeholder: "Start"});
  start.setAttribute("aria-label", fixture.name + " Startadresse");
  const apply = button("Setzen", () => applyProfile(index));
  apply.setAttribute("aria-label", fixture.name + " Geräteprofil setzen");
  profileFields.append(profile, start, apply);
  profileCell.append(profileFields);
  row.append(profileCell);
  const fields = attributes.map(attribute => {
    const cell = document.createElement("td");
    const input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.max = "512";
    input.step = "1";
    input.dataset.dmxChannel = String(index);
    input.setAttribute("aria-label", fixture.name + " " + attribute + " DMX-Kanal");
    cell.append(input);
    row.append(cell);
    return input;
  });
  field("dmx-addresses").append(row);
  return {fields, profile, start};
});
let session = null;
let transmission = null;
let busy = false;

function outputLevels(addresses, state) {
  const frame = Array(512).fill(0);
  addresses.forEach(([dimmer, red, green, blue], index) => {
    const level = effectiveLevel(state, state.lights[index]);
    if (dimmer !== null) frame[dimmer - 1] = Math.round(level * 255);
    if (red === null) return;
    const gain = (state.blackout || state.master === 0) ? 0 : (dimmer === null ? level : 1);
    const channels = rgb(state.lights[index].color);
    [red, green, blue].forEach((channel, component) => {
      frame[channel - 1] = Math.round(channels[component] * gain);
    });
  });
  return frame;
}

function readPatch() {
  return deviceRows.map(({fields}) => fields.map(input => (
    input.validity.badInput ? NaN : (input.value === "" ? null : Number(input.value))
  )));
}
function showProfile(index) {
  const {profile, start} = deviceRows[index];
  const assigned = readPatch()[index];
  const first = Math.min(...assigned.filter(address => address !== null));
  if (!Number.isFinite(first)) {
    profile.value = "";
    start.value = "";
    return;
  }
  const match = Object.entries(deviceProfiles).find(([, candidate]) => candidate.offsets.every((offset, index) =>
    assigned[index] === (offset === null ? null : first + offset)));
  profile.value = match ? match[0] : "";
  start.value = String(first);
}
function applyProfile(index) {
  const {profile, start, fields} = deviceRows[index];
  try {
    const mapped = profileChannels(profile.value, start.valueAsNumber);
    const next = readPatch();
    next[index] = mapped;
    validatePatch(next, true);
    fields.forEach((input, slot) => { input.value = mapped[slot] ?? ""; });
    storePatch();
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
    field("patch-status").textContent = patched ? `${patched} von ${fixtures.length} Geräten gepatcht.` : "Noch sind keine Geräte gepatcht.";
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
  const values = outputLevels(channels, state);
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
function storePatch() {
  try { window.localStorage.setItem(patchKey, JSON.stringify(readPatch())); }
  catch { /* Storage is optional. */ }
}
function rememberPort() {
  try { window.localStorage.setItem(portKey, field("dmx-port").value); }
  catch { /* The port can still be selected for this session. */ }
}
function savedPort() {
  try { return window.localStorage.getItem(portKey) || ""; }
  catch { return ""; }
}
function restorePatch() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(patchKey));
    if (!Array.isArray(saved)) return;
    deviceRows.forEach(({fields}, fixture) => {
      fields.forEach((input, attribute) => {
        const address = saved[fixture]?.[attribute];
        if (Number.isInteger(address) && address >= 1 && address <= 512) input.value = String(address);
      });
    });
  } catch { /* A missing or unreadable patch can be entered manually. */ }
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
    await request("/frame", {id: current.id, levels: outputLevels(current.patch, state)});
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
  storePatch();
  showProfile(Number(event.target.dataset.dmxChannel));
  renderPatch();
});
range.addEventListener("change", renderMonitor);
field("dmx-port").addEventListener("change", rememberPort);
field("dmx-refresh").addEventListener("click", refreshPorts);
field("dmx-probe").addEventListener("click", probeInterface);
field("dmx-toggle").addEventListener("click", () => session ? stopDmx() : startDmx());
restorePatch();
deviceRows.forEach((_, index) => showProfile(index));
refreshPorts();

})();
