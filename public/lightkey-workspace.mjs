import {auditCues,rehearseList,createDimmerCopy,dimmerTargets} from "./project-check.mjs";
import {darkMoveView} from "./dark-move-view.mjs";
import {ask, askSecret} from "./ask-dialog.mjs";
import {readNativeEffects} from "./lightkey-native.mjs";
import {localize,uiLocale} from "./i18n.mjs";
import {keyboardShortcut, shortcutLabel} from "./commands.mjs";
import {createLightkeyEngine} from "./lightkey-engine.mjs";
import {effectFeature} from "./lightkey-effects.mjs";
import {importLightkeyProject, readStage} from "./lightkey-import.mjs";
import {createLightkeyControl} from "./lightkey-control.mjs";
import {createPaletteEditor} from "./lightkey-palette.mjs";
import {cellMaps, fixturePixels, mapFits, mapFromMode} from "./lightkey-fixtures.mjs";
import {adoptPatch, convertScenes, deskLight, dropDoubles, foreignParts, mergePrograms, newCue, plainCues, removeForeign, sceneToPreset, simpleLight} from "./desk-convert.mjs";
import {newLight} from "./show-model.mjs";
import {button, el, hex, iconButton, named, rgb, uid} from "./lightkey-ui.mjs";
import {attachIcon as attachIconTo} from "./icons.mjs";
import {createDivider} from "./lightkey-desk.mjs";
import {createStage} from "./desk-stage.mjs";
import {cameraViews} from "./desk-space.mjs";
import {screenSignal} from "./screen-signal.mjs";
import {createSignalPanel} from "./signal-panel.mjs";
import {createLiveWindows} from "./live-window.mjs";
import {createListPage} from "./desk-list.mjs";
import {copyModifiers,draggedLines,dropCueButtons,clipLines, copyLines, groupLines, insertCues, isListPage, linesOf, listOf, numberAfter, pasteLines, removeLines, renumber, stripNumbers, treeOf, ungroupLines} from "./cue-list.mjs";
import {createStageTools, objectGroups} from "./desk-stage-tools.mjs";
import {createDesign} from "./desk-design.mjs";
import {normalizeCurve} from "./effect-curves.mjs";
import {openEffectChooser} from "./desk-effects.mjs";
import {createLivePage} from "./desk-live.mjs";
import {levelBar} from "./desk-dials.mjs";
import {nearestSlot, wheelColor, wheelOf} from "./wheel-colors.mjs";
import {normalizeRaster, rasterSteps, stageTint} from "./desk-geometry.mjs";
import {sameSize, addElement, arrangeElements, capturePreset, copyElements, createHistory, cueColor, exportPresets, importPresets, joinFrame, moveToPage, pasteElements, removeElements, unusedPresets, updateFrames} from "./desk-edit.mjs";
import {createInspector, elementNames, openContextMenu} from "./desk-inspector.mjs";
import {figures} from "./desk-figures.mjs";
import {shapeLibrary} from "./desk-objects.mjs";
import {effectKinds} from "./desk-effects.mjs";

/* Lighting desk in one window: the preview with the real light on top, below it Design (properties of the
   chosen fixtures) or Live (pages with buttons, faders, frames and cue lists), on the right the Preset
   Palette and the keys that work right now. The window takes on the colour of the light. All parts stay
   in place; only what changed is drawn again. */

const emptyProgram = () => ({format: 1, source: null, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [],
  bindings: [], settings: {bpm: 120}, stage: {width: 800, height: 600}, raw: {}});
const mac = window.lichtregie?.platform === "darwin" || (!window.lichtregie && /Mac/.test(navigator.platform));
const lockKey = "pgb-lightkey-lock-v1";
const deskKey = "pgb-light-desk-v2";
const stateKey = id => `pgb-lightkey-state-v1:${id}`;

export function normalizeLightkey(value) {
  if (!value || value.format !== 1 || typeof value !== "object") return null;
  const program = {...emptyProgram(), ...value};
  for (const key of ["fixtures", "presets", "sequences", "cues", "raw", "settings", "stage"]) if (!program[key] || typeof program[key] !== "object" || Array.isArray(program[key])) program[key] = emptyProgram()[key];
  for (const key of ["palette", "pages", "bindings"]) if (!Array.isArray(program[key])) program[key] = [];
  // Lightkey's own effects of older imports become real ones; their original data stays inside.
  readNativeEffects(program);
  // Labels of imported pages came without an identifier: they get one, so that they can be chosen and moved.
  for (const page of program.pages) if (Array.isArray(page?.items)) {
    const taken = new Set(page.items.map(item => item?.id).filter(Boolean));
    page.items.forEach((item, index) => { if (!item || item.id) return; let id = `${page.id}-e${index}`; while (taken.has(id)) id += "x"; taken.add(id); item.id = id; });
  }
  // Drawn fade curves: only complete ones; a damaged one becomes a straight line.
  for (const cue of Object.values(program.cues)) for (const key of ["curve", "curveOut"]) if (cue?.[key] && typeof cue[key] === "object") { const curve = normalizeCurve(cue[key]); if (curve) cue[key] = curve; else delete cue[key]; }
  return program;
}

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {/* Storage full or blocked: state is not remembered. */}
}

export function mountLightkeyWorkspace(host, {getState, save, assertImportAllowed, applyImport, profileMode, visible, dialog, status, liveAllowed, openPatch = () => {}, openStorageHelp = () => {}, askStorage = () => {}, request, reservedKey = () => false, startOutput = null, stopOutput = () => {}, lockUser = null, template = null, extras = null, menuNodes = [], chrome = null, grand = null, room = () => null, flipPlan = null, onTabChange = () => {}, onRender = () => {}, onConverted = () => {}}) {
  host.classList.add("lk-desk");
  let program = normalizeLightkey(getState().lightkey) ?? emptyProgram();
  const engine = createLightkeyEngine(program);
  let tab = "live";
  let shownPart = "live"; // Live or Design, whichever was open last
  let panes = [program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null];
  let activePane = 0;
  let editing = false;
  let chosen = new Set();   // elements of the live page chosen while editing
  let clipboard = null, modifierClipboard=null;
  const history = createHistory();
  const autoColors = new Map();
  let selection = new Set();
  let cell = "all";
  let editingPreset = null;
  let live = false;
  let lastReport = null;
  let frame = 0;
  let stateTimer = 0;
  let lock = {on: false, cues: false, ...readStore(lockKey)};
  let appLocked = lock.byApp === true;
  const section = host.closest(".pgb-lightkey");
  let ambientFrame = 0;
  let lastAmbient = "";
  let pageKey = "";      // what the shown Live page was built from
  const pageZoom = {};
  let touchRevision = 0;
  let sceneCache = null;
  // How the window is divided, which parts are shown and whether the window follows the light.
  const desk = {share: {live: .46, design: .46}, palette: true, keys: true, tint: true, compact: true, columns: {hidden: [], order: []}, off: false, raster: {stage: normalizeRaster(), live: normalizeRaster()}, space: {on: false, names: true, haze: .7, house: .35, wall: true}, preview: true, master: true, windows: []};
  const storedDesk = readStore(deskKey);
  for (const key of ["hidden", "order"]) if (Array.isArray(storedDesk?.columns?.[key])) desk.columns[key] = storedDesk.columns[key].filter(name => typeof name === "string").slice(0, 60);
  for (const key of ["palette", "keys", "tint", "compact", "off", "preview", "master"]) if (typeof storedDesk?.[key] === "boolean") desk[key] = storedDesk[key];
  // One height for the preview, the same in Live and Design. Older versions kept two.
  if (storedDesk?.share?.live >= .15) storedDesk.share.design = storedDesk.share.live;
  for (const key of ["live", "design"]) if (storedDesk?.share?.[key] >= .15 && storedDesk.share[key] <= .75) desk.share[key] = storedDesk.share[key];
  for (const key of ["stage", "live"]) desk.raster[key] = normalizeRaster(storedDesk?.raster?.[key]);
  for (const key of ["on", "names", "wall"]) if (typeof storedDesk?.space?.[key] === "boolean") desk.space[key] = storedDesk.space[key];
  for (const key of ["haze", "house"]) if (storedDesk?.space?.[key] >= 0 && storedDesk.space[key] <= 1.5) desk.space[key] = storedDesk.space[key];
  if (Array.isArray(storedDesk?.windows)) desk.windows = storedDesk.windows.filter(item => typeof item?.page === "string" && ["x", "y", "width", "height"].every(key => Number.isFinite(item[key]))).slice(0, 4);
  const part = () => tab === "live" ? "live" : "design";
  desk.space.quality=[.75,1,1.5,2].includes(storedDesk?.space?.quality) ? storedDesk.space.quality : 1.5;
  desk.space.cameras=Array.from({length:3},(_,i)=>storedDesk?.space?.cameras?.[i] ?? null);
  const saveDesk = () => writeStore(deskKey, desk);

  // sync: the desk only followed the patch, nobody edited anything.
  const persist = (sync = false) => { history.record(program, sync === true); autoColors.clear(); pageKey = ""; touchRevision++; sceneCache = null; program.settings.bpm = engine.bpm; save(program, sync === true); };
  /** Stores an edit from the settings panel; the field that got the focus meanwhile keeps it. */
  const commit = () => {
    engine.setProgram(program);
    persist();
    requestAnimationFrame(() => {
      const key = document.activeElement?.dataset?.key, inside = corner.contains(document.activeElement), scroll = corner.firstElementChild?.scrollTop ?? 0;
      render();
      if (inside && corner.firstElementChild) corner.firstElementChild.scrollTop = scroll;
      if (inside && key) corner.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({preventScroll: true});
    });
  };
  /** Undo and redo for everything that is built in the desk; running cues go on. */
  function travel(direction) {
    if (isLocked()) return false;
    clearTimeout(historyTimer);
    const next = history[direction](program);
    if (!next) return false;
    program = next;
    engine.setProgram(program);
    editingPreset = null;
    const known = new Set(program.pages.map(page => page.id)), elements = new Set(program.pages.flatMap(page => page.items.map(item => item.id)));
    panes = panes.map(id => known.has(id) ? id : program.pages[0]?.id ?? null);
    chosen = new Set([...chosen].filter(id => elements.has(id)));
    adoptPatch(program, getState().fixtures);
    selection = new Set([...selection].filter(uuid => program.fixtures[uuid]));
    touchRevision++; sceneCache = null; pageKey = ""; autoColors.clear();
    save(program);
    palette.prune();
    control.reload();
    render();
    status(direction === "undo" ? "Rückgängig gemacht." : "Wiederhergestellt.");
    return true;
  }
  let historyTimer = 0;
  const isLocked = () => lock.on;
  /** The open project is a template: everything plays, editing always starts with a copy. */
  const isTemplate = () => template?.active() === true;
  /** Colour wheels of the fixtures; worked out once per state of the project. */
  let wheelCache = {at: -1, program: null, map: new Map()};
  function wheelFor(uuid) {
    if (wheelCache.at !== touchRevision || wheelCache.program !== program) wheelCache = {at: touchRevision, program, map: new Map()};
    if (!wheelCache.map.has(uuid)) { const fixture = lichtregieFixture(uuid); wheelCache.map.set(uuid, wheelOf(program.fixtures[uuid]?.map, fixture && profileMode(fixture))); }
    return wheelCache.map.get(uuid);
  }
  /** The preview shows a light with a colour wheel in the colour the wheel stands on. */
  function withWheels(values) {
    let next = values;
    for (const uuid of Object.keys(values)) {
      // White cells stay white, also when an older version stored a colour for them.
      if (program.fixtures[uuid]?.mono && (values[uuid].color || values[uuid].cells)) { if (next === values) next = {...values}; next[uuid] = {...values[uuid], color: undefined, cells: values[uuid].cells?.map(cell => cell && {...cell, color: undefined}) ?? values[uuid].cells}; }
      if (!values[uuid]?.custom) continue;
      const color = wheelColor(wheelFor(uuid), values[uuid].custom);
      if (color) { if (next === values) next = {...values}; next[uuid] = {...values[uuid], color}; }
    }
    return next;
  }
  /** First colour a cue puts on a wheel. */
  function wheelCueColor(cueId) {
    for (const item of program.cues[cueId]?.items ?? []) for (const [uuid, entry] of Object.entries(program.presets[item.kind === "preset" ? item.id : program.sequences?.[item.id]?.steps?.[0]?.preset]?.fixtures ?? {})) { const color = wheelColor(wheelFor(uuid), entry.custom); if (color && Math.max(...color) - Math.min(...color) > .2) return color; }
    return null;
  }
  // A closed project plays nothing, whatever MIDI, OSC or the Stream Deck send.
  let projectClosed = false;
  const cuesLocked = () => projectClosed || (lock.on && lock.cues);
  const control = createLightkeyControl({engine, getProgram: () => program, selectPage: id => showPage(id), request, save: () => persist(), isLocked: cuesLocked,
    canTurn: () => tab === "design" && !isLocked() && [...selection].some(uuid => program.fixtures[uuid]?.map?.pan && program.fixtures[uuid]?.map?.tilt),
    /** Joystick: every chosen head turns from where it is, within its own range. */
    turnHeads({pan, tilt}) {
      const {values} = engine.preview();
      for (const uuid of selection) {
        const map = program.fixtures[uuid]?.map;
        if (!map?.pan || !map?.tilt) continue;
        const most = [(map.pan.range || 540) / 360 * Math.PI, (map.tilt.range || 270) / 360 * Math.PI], home = program.fixtures[uuid].tiltZero ?? Math.PI / 2, now = values[uuid] ?? {};
        engine.override(uuid, "PanTilt", {pan: Math.min(most[0], Math.max(-most[0], (now.pan ?? 0) + pan)), tilt: Math.min(home + most[1], Math.max(home - most[1], (now.tilt ?? home) + tilt))});
      }
    }});

  // Fixtures: names, stage positions and pixel counts
  const lichtregieFixture = uuid => getState().fixtures.find(item => item.id === program.fixtures[uuid]?.fixture);
  const fixtureName = uuid => lichtregieFixture(uuid)?.name ?? program.fixtures[uuid]?.name ?? "?";
  const fixturePosition = uuid => { const fixture = lichtregieFixture(uuid); return {x: fixture?.x ?? 0, y: fixture?.y ?? 0}; };
  const cellsOf = uuid => Math.max(1, Math.trunc(program.fixtures[uuid]?.cells ?? 1));

  let importing = false;
  /** Every fixture of the patch is in the desk; scenes of the former scene pages become cues. */
  function syncFixtures() {
    if (importing) return;
    let dirty = dropDoubles(program) + adoptPatch(program, getState().fixtures) > 0;
    for (const info of Object.values(program.fixtures)) {
      const fixture = getState().fixtures.find(item => item.id === info.fixture);
      const mode = fixture && profileMode(fixture);
      if (!mode) continue;
      const pixels = mode.simple ? 0 : fixturePixels(fixture, mode).length;
      const cells = pixels > 1 ? pixels : 1;
      if ((info.cells ?? 1) !== cells) { info.cells = cells; dirty = true; }
      const mono = cells > 1 && !cellMaps(fixture, mode).some(cell => Object.keys(cell.color ?? {}).length);
      if (mono !== Boolean(info.mono)) { if (mono) info.mono = true; else delete info.mono; dirty = true; }
      // An imported fixture that was switched to another DMX mode needs the channels of that mode,
      // and its own ones again as soon as it is switched back.
      const own = info.imported ?? info.map, fits = info.native || mapFits(own, mode);
      if (fits && info.imported) { info.map = own; delete info.imported; dirty = true; }
      if (!fits && !info.imported) { info.imported = own; dirty = true; }
      if (info.native || !fits) {
        const map = mapFromMode(mode);
        if (JSON.stringify(map) !== JSON.stringify(info.map)) { info.map = map; dirty = true; }
      }
    }
    if (!program.settings.id) { program.settings.id = uid(); dirty = true; }
    const converted = convertScenes(getState(), program, localize);
    if (converted.scenes || converted.presets) {
      dirty = true;
      if (!panes.some(id => program.pages.some(page => page.id === id))) panes = [program.pages[0]?.id ?? null];
      onConverted(converted);
    }
    if (dirty) { engine.setProgram(program); persist(true); }
  }
  /** Another project was opened: its edits start with an empty history. */
  const startHistory = () => { history.reset(program); };

  const root = host.closest("#lps") ?? host;
  const palette = createPaletteEditor({getProgram: () => program, engine, persist, render: () => render(), status, getSelection: () => [...selection],
    fixtureName, fixturePosition, cellsOf, wheelColorOf: (uuid, custom) => wheelColor(wheelFor(uuid), custom),
    fixtureAddress: uuid => { const fixture = lichtregieFixture(uuid); return fixture ? (Number(getState().universes?.findIndex(item => item.id === fixture.universe)) + 1) * 1000 + (Number(fixture.address) || 0) : 0; },
    chooseTemplate: (anchor, only, choose) => openEffectChooser(root, anchor, {only, replace: true, count: 1, able: () => true, choose}),
    contextMenu: (event, entries) => openContextMenu(root, event, entries), unused: () => unusedPresets(program),
    capture: () => storeStage(), exportFile: ids => savePresetFile(ids), importFile: () => presetInput.click(), openDesign: presetId => editPresetInDesign(presetId), isLocked, dialog, onSelect: chosen => { tab = chosen ? "palette" : tab === "palette" ? shownPart : tab; }});

  /* ---------- toolbar ---------- */
  /** Menu below a button. entries() is asked every time it opens. */
  function dropdown(label, icon, entries, className = "dk-tool dk-drop") {
    const node = iconButton(label, icon, () => {
      const box = node.getBoundingClientRect();
      openContextMenu(root, {clientX: box.left, clientY: box.bottom + 5, preventDefault() {}, stopPropagation() {}}, entries().filter(entry => entry !== false));
    }, className);
    node.setAttribute("aria-haspopup", "menu");
    return node;
  }
  const checked = (on, label, run) => [label, run, {icon: on ? "check" : null, gap: true}];
  const toolbar = el("div", "", "dk-top");
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", localize("Lichtpult"));
  const fileInput = Object.assign(document.createElement("input"), {type: "file", accept: ".lightkeyproj", hidden: true});
  const stageInput = Object.assign(document.createElement("input"), {type: "file", accept: ".lightkeyproj", hidden: true});
  const presetInput = Object.assign(document.createElement("input"), {type: "file", accept: ".json,.pgbpresets", hidden: true});
  const lockButton = iconButton("Sperren", "unlock", async () => {
    if (isTemplate()) return void template.copy("live");
    if (appLocked) return status("PGB Light ist gesperrt. Entsperre zuerst über das Schloss oben rechts.", "warning");
    if (!lock.on) return void closeLock();
    if (lock.by) return void openLock();
    if (await ask(localize("Sperre aufheben? Danach lassen sich Seiten, Presets und Cues wieder bearbeiten.")) && !appLocked) setLock(false);
  }, "dk-tool lk-lock");
  // What is set by hand right now, with the three switches that belong to it.
  const manual = el("div", "", "dk-manual"), manualText = el("span", "Einstellungen von Hand", "dk-manual-text");
  const clearButton = iconButton("Alle Einstellungen von Hand löschen", "brushClear", () => clearManual(), "dk-tool");
  const blindButton = iconButton("Blind: Änderungen nur in der Vorschau, die Bühne bleibt unverändert", "blind", () => { engine.setBlind(engine.blind ? "exit" : "enter"); render(); }, "dk-tool");
  const freezeButton = iconButton("Freeze: hält die Ausgabe an", "hand", () => { engine.setFreeze(!engine.frozen); render(); }, "dk-tool");
  const cancelBlind = button("Verwerfen", () => { engine.setBlind("cancel"); render(); }, "dk-cancel");
  cancelBlind.title = localize("Blind beenden und alles so lassen, wie es auf der Bühne ist");
  blindButton.dataset.kind = "blind";
  manual.append(manualText, cancelBlind, clearButton, blindButton, freezeButton);
  const clearManual = () => { engine.clearOverrides(); editingPreset = null; render(); };
  const needSelection = run => () => { if (!selection.size) return status("Wähle zuerst Geräte in der Vorschau aus.", "warning"); run([...selection]); };
  /* Settings of fixtures can be copied to others, also to other types: every fixture takes what it can do. */
  let settingsClip = [];
  const canDo = (uuid, feature) => { const map = program.fixtures[uuid]?.map ?? {}, colors = Boolean(map.color?.red) || cellsOf(uuid) > 1 && !program.fixtures[uuid]?.mono; return {Intensity: Boolean(map.intensity || map.dimmers?.length || Object.keys(map.color ?? {}).length || cellsOf(uuid) > 1), Color: colors, PanTilt: Boolean(map.pan && map.tilt), Shutter: Boolean(map.shutter), Zoom: Boolean(map.zoom)}[feature] ?? Boolean(map.custom?.[feature]); };
  /** Sets the values of a stored fixture by hand; can: which properties count. */
  function overrideFrom(uuid, entry, can = () => true) {
    for (const feature of entry.features ?? []) {
      if (!can(feature)) continue;
      if (feature.startsWith("custom--")) { if (entry.custom?.[feature] !== undefined) engine.override(uuid, feature, {value: structuredClone(entry.custom[feature])}); continue; }
      const keys = {Intensity: ["intensity"], Color: ["color", "white"], PanTilt: ["pan", "tilt"], Shutter: ["shutter", "strobe"], Zoom: ["zoom"]}[feature] ?? [];
      (entry.segments ?? [{}]).forEach((segment, index) => {
        const data = Object.fromEntries(keys.filter(key => segment?.[key] !== undefined).map(key => [key, structuredClone(segment[key])]));
        if (Object.keys(data).length && index < Math.max(1, cellsOf(uuid))) engine.override(uuid, feature, data, index > 0 ? index : null);
      });
    }
  }
  function copySettings(list) {
    const set = engine.overrides(), byHand = list.filter(uuid => set.has(uuid)), shown = byHand.length ? null : capturePreset(program, engine.preview().values);
    settingsClip = byHand.length ? byHand.map(uuid => structuredClone(set.get(uuid).data)) : list.map(uuid => shown[uuid]).filter(Boolean);
    status(settingsClip.length === 1 ? "Einstellungen von einem Gerät kopiert." : settingsClip.length ? `Einstellungen von ${settingsClip.length} Geräten kopiert.` : "Hier ist nichts eingestellt. Stelle zuerst etwas ein oder schalte einen Cue an.", settingsClip.length ? undefined : "warning");
    return true;
  }
  function pasteSettings(list) {
    if (!settingsClip.length) return false;
    list.forEach((uuid, index) => overrideFrom(uuid, settingsClip[index % settingsClip.length], feature => canDo(uuid, feature)));
    render();
    return true;
  }
  const fixtureMenu = () => [
    ["Alle auswählen", () => chooseFixtures(new Set(stage.items.map(item => item.uuid)))],
    ["Auswahl umkehren", () => chooseFixtures(new Set(stage.items.map(item => item.uuid).filter(uuid => !selection.has(uuid))))],
    ["Gleiche Geräte dazunehmen", needSelection(list => chooseFixtures(new Set([...list, ...list.flatMap(uuid => stage.sameKind(uuid))]))), {disabled: !selection.size}],
    ["Auswahl aufheben", () => chooseFixtures(new Set()), {disabled: !selection.size}], null,
    ["Auf die Auswahl zoomen", () => stage.zoomToSelection(), {disabled: !selection.size}],
    ["Position einstellen", () => stage.openPosition([...selection].find(uuid => stage.items.find(item => item.uuid === uuid)?.moving)), {disabled: ![...selection].some(uuid => stage.items.find(item => item.uuid === uuid)?.moving)}],
    checked(stage.highlight, "In der Vorschau hervorheben", () => stage.setHighlight(!stage.highlight)), null,
    ["Einstellungen kopieren", needSelection(list => copySettings(list)), {icon: "copy", disabled: !selection.size, key: mac ? "⌘C" : "Strg+C"}], ["Einstellungen einfügen", needSelection(list => pasteSettings(list)), {disabled: !selection.size || !settingsClip.length, gap: true, key: mac ? "⌘V" : "Strg+V"}], null,
    ["Ins Lager legen", needSelection(list => toStorage(list)), {icon: "box", disabled: !selection.size}], [program.storage?.length ? `${localize("Lager öffnen")} (${program.storage.length}) …` : "Lager ist leer", () => openStorage(), {disabled: !program.storage?.length, own: Boolean(program.storage?.length)}], null,
    ["Einstellungen der Auswahl löschen", needSelection(list => { for (const uuid of list) engine.clearOverrides(uuid); render(); }), {icon: "broom", disabled: !selection.size}]
  ];
  const fixtureButton = dropdown("Geräte", "movingSpot", fixtureMenu);
  const chooseEffect = only => openEffectChooser(root, effectButton, {only, count: selection.size, able: feature => design.able(feature),
    choose: (type, look) => { const able = design.targets(effectFeature({type})); if (palette.createEffect(type, able.length ? able : [...selection], look)) render(); }});
  const effectButton = iconButton("Effekt für die gewählten Geräte", "effect", () => chooseEffect(null), "dk-tool dk-drop");
  effectButton.setAttribute("aria-haspopup", "dialog");
  const stageButton = button("Bühne bearbeiten", () => { if (isTemplate()) void template.copy("stage"); else stage.setEditing(!stage.editing); }, "dk-tool dk-text");
  stageButton.title = localize("Geräte anordnen, Traversen, Personen, Bilder und Texte auf die Bühne stellen");
  const undoButton = iconButton("Rückgängig", "undo", () => travel("undo"), "dk-tool");
  const redoButton = iconButton("Wiederholen", "redo", () => travel("redo"), "dk-tool");
  const addButton = dropdown("Neu", "plus", () => [
    ["Preset aus den Einstellungen", () => presetFromManual(), {icon: "save", disabled: !engine.overrides().size}], ["Preset vom Bühnenbild", () => storeStage(), {icon: "copy"}],
    ["Neue Sequenz", () => palette.newSequence(), {icon: "play"}], ["Neue Gruppe", () => palette.newGroup(), {icon: "group"}], null,
    ...Object.entries(elementNames).map(([kind, label]) => [label, () => { tab = "live"; editing = true; newElement(pageOf(activePane), kind); }, {icon: elementIcons[kind], disabled: !program.pages.length || isListPage(pageOf(activePane))}]), null, ["Neue Tasten-Seite …", () => newPage("buttons"), {icon: "pageButtons"}], ["Neue Ablauf-Seite …", () => newPage("list"), {icon: "pageList"}]
  ]);
  const searchButton = iconButton("Preset suchen …", "find", () => { desk.palette = true; saveDesk(); render(); palette.focusSearch(); }, "dk-tool");
  const splitTo = count => { if (count < panes.length) { panes = [panes[activePane] ?? panes[0], ...panes.filter((_, index) => index !== activePane)].slice(0, count); activePane = 0; } else while (panes.length < count) panes.push(program.pages.find(page => !panes.includes(page.id))?.id ?? program.pages[0]?.id ?? null); tab = "live"; pageKey = ""; saveStateSoon(); render(); };
  const viewButton = dropdown("Ansicht und Optionen", "view", () => isLocked() ? [["Gruppen und iPad", () => { tab = "extras"; render(); }, {icon: "faders"}], ["Tastenkürzel", () => showShortcuts(), {icon: "keyboard"}]] : [
    checked(desk.palette, "Preset-Palette", () => { desk.palette = !desk.palette; saveDesk(); render(); }), checked(desk.keys, "Tastenkürzel anzeigen", () => { desk.keys = !desk.keys; saveDesk(); render(); }),
    checked(desk.tint, "Fenster in der Farbe des Lichts", () => { desk.tint = !desk.tint; saveDesk(); lastAmbient = ""; render(); }),
    checked(desk.off, "Live: Cues beim Seitenwechsel ausschalten", () => { desk.off = !desk.off; saveDesk(); render(); }),
    checked(desk.compact, "Live: leere Flächen ausblenden", () => { desk.compact = !desk.compact; saveDesk(); pageKey = ""; render(); }), null,
    ...(program.pages.length > 1 ? [1, 2, 3].slice(0, Math.max(program.pages.length, 2)).map(count => checked(panes.length === count, ["Eine Live-Seite", "Zwei Seiten nebeneinander", "Drei Seiten nebeneinander"][count - 1], () => splitTo(count))) : []), null,
    ["Tasten, MIDI, DMX und Joystick", () => { tab = "control"; render(); }, {icon: "keyboard"}], extras ? ["Gruppen und iPad", () => { tab = "extras"; render(); }, {icon: "faders"}] : false,
    ...menuNodes.map(node => node.hidden ? false : [node.textContent.trim(), () => node.click(), {icon: "sparkles", own: true}]), null,
    ["Lightkey-Projekt importieren", () => fileInput.click(), {icon: "upload"}], ["Nur das Bühnenbild aus einem Lightkey-Projekt …", () => stageInput.click(), {icon: "map"}],
    program.stage?.items ? ["Vorschau wieder nach dem Raumplan anordnen", () => forgetStage(), {icon: "refresh"}] : false,
    flipPlan && program.stage?.box && program.source ? ["Raumplan auf den Kopf stellen", () => flipPlan(), {icon: "refresh"}] : false,
    foreign().pages.length ? ["Seiten aus einem anderen Projekt entfernen …", () => cleanForeign(), {icon: "trash"}] : false,
    lastReport || program.source ? ["Importbericht", () => showReport(), {icon: "file"}] : false, null,
    ["Alle Tastenkürzel", () => showShortcuts(), {icon: "keyboard"}], ["Einstellungen", () => showSettings(), {icon: "settings"}]
  ]);
  const elementIcons = {button: "play", fader: "faders", cuelist: "columns", frame: "box", text: "edit"};
  const blackSlot = el("div", "", "dk-black");
  const pill = (...nodes) => { const box = el("div", "", "dk-pill"); box.append(...nodes); return box; };
  const manageButton = iconButton("Geräte verwalten (Patch)", "patchPanel", () => openPatch(), "dk-tool");
  /** Raster of the stage or of the Live pages: on or off, its size, and putting things onto it. */
  function rasterButton(kind) {
    const node = iconButton("Raster", "raster", () => {
      const box = node.getBoundingClientRect(), set = desk.raster[kind];
      const change = values => { Object.assign(set, values); saveDesk(); if (kind === "stage") { stage.rasterChanged(); node.setAttribute("aria-pressed", String(set.snap)); } else { pageKey = ""; render(); } };
      const some = kind === "stage" ? selection.size || stage.chosenObjects.size : chosen.size;
      openContextMenu(root, {clientX: box.left, clientY: box.bottom + 5, preventDefault() {}, stopPropagation() {}}, [
        ["Am Raster einrasten", () => change({snap: !set.snap}), {icon: set.snap ? "check" : null, gap: true}],
        ["Raster zeigen", () => change({show: !set.show}), {icon: set.show ? "check" : null, gap: true}],
        null,
        ...[["fine", "Fein"], ["middle", "Mittel"], ["coarse", "Grob"]].map(([step, name]) => [name, () => change({step, snap: true}), {icon: set.step === step ? "check" : null, gap: true}]),
        null,
        ["Auswahl aufs Raster setzen", () => { if (kind === "stage") stage.toRaster(); else pageToRaster(); }, {disabled: !some}]
      ]);
    }, "dk-tool");
    node.title = localize("Raster und Einrasten · Strg oder Cmd beim Ziehen: ohne Einrasten");
    node.setAttribute("aria-haspopup", "menu");
    node.setAttribute("aria-pressed", String(desk.raster[kind].snap));
    return node;
  }
  function pageToRaster() {
    const step = rasterSteps.live[desk.raster.live.step], at = value => Math.max(0, Math.round(value / step) * step);
    for (const item of pageOf(activePane)?.items ?? []) if (item.rect && chosen.has(item.id)) item.rect = {...item.rect, x: at(item.rect.x), y: at(item.rect.y), width: Math.max(30, at(item.rect.width)), height: Math.max(20, at(item.rect.height))};
    persist();
    render();
  }
  const stageRaster = rasterButton("stage");
  stageRaster.hidden = true;
  toolbar.append(pill(manageButton, lockButton), manual, pill(fixtureButton, effectButton), stageButton, stageRaster, el("span", "", "lk-spacer"), blackSlot, pill(undoButton, redoButton), pill(addButton, searchButton, viewButton), fileInput, stageInput, presetInput);

  /* ---------- preview, controls, palette ---------- */
  const chooseFixtures = next => {
    selection = next;
    // Whoever picks fixtures wants to set them: Design opens, a running Live page stays as it is.
    if (selection.size && !stage.editing && tab === "live" && !editing && !isLocked()) { tab = "design"; }
    render();
  };
  const stage = createStage({host: root, getProgram: () => program, getFixtures: () => getState().fixtures, getObjects: () => getState().overlays ?? [], getRoom: room, cellsOf,
    selection: () => selection, select: chooseFixtures, selectable: () => !isLocked(), marked: uuid => engine.overrides().has(uuid),
    onOpen: () => { tab = "design"; render(); }, onMenu: (event, uuid, object) => openContextMenu(root, event, object ? stageTools.menu() : stageMenu(uuid)),
    onScroll: (kind, delta) => design.scroll(kind, delta),
    onPosition: ({pan, tilt}) => { for (const uuid of selection) if (program.fixtures[uuid]?.map?.pan && program.fixtures[uuid]?.map?.tilt) engine.override(uuid, "PanTilt", {pan, tilt}); },
    onStage: change => placeStage(change), onObjects: () => stageColumn(), onText: () => stageTools.focusText(),
    onDrop: ({key, file, x, y}) => { if (isLocked()) return; if (file) void stageTools.addPicture(file, {x, y}); else stageTools.add(key, {x, y}); },
    onHome: (uuids, home) => { ownStage(); for (const uuid of uuids) program.stage.items[uuid] = {...program.stage.items[uuid], home: Math.round(home * 1000) / 1000}; persist(); render(); },
    raster: () => desk.raster.stage, onTag: (uuids, tag) => { ownStage(); for (const uuid of uuids) program.stage.items[uuid] = {...program.stage.items[uuid], label: tag}; persist(); render(); }, groupOf: uuid => groupsOf().find(group => group.includes(uuid)) ?? null,
    signal: screenSignal(), onSignal: () => toggleSignal(),
    space3d: () => desk.space, onNotice: error => status(error.message, "warning"),
    onSpace: change => { if (change.menu) return openContextMenu(root, change.menu, cameraMenu()); setSpace(change); },
    onDialMenu: (event, entries) => { if (!isLocked()) openContextMenu(root, event, entries); },
    onEditing: on => { stageRaster.hidden = !on; stageButton.setAttribute("aria-pressed", String(on)); stageButton.lastChild.textContent = localize(on ? "Fertig" : "Bühne bearbeiten"); if (on) editing = false; else { keysShown = ""; corner.replaceChildren(); } render(); }});
  /* ---------- picture of the projector or video wall ---------- */
  const signalPanel = createSignalPanel({signal: screenSignal(), hasScreens: () => stage.hasScreens, onShown: open => stage.signalShown(open),
    addScreen: key => { if (!isLocked()) editStage(() => stageTools.add(key))(); },
    pickColor: color => {
      if (isLocked()) return status("Das Lichtpult ist gesperrt.", "warning");
      if (!selection.size) return status("Wähle zuerst Lampen aus. Dann bekommen sie die Farbe aus dem Bild.");
      const count = design.setColor(color);
      status(count ? `Farbe aus dem Bild eingestellt: ${count} von ${selection.size} Geräten.` : "Die ausgewählten Geräte können keine Farben mischen.", count ? "success" : "warning");
    }});
  stage.node.append(signalPanel.node);
  const toggleSignal = () => { if (signalPanel.shown) signalPanel.close(); else { if (!desk.preview) { desk.preview = true; saveDesk(); render(); } signalPanel.open(); } };
  const forgetSignal = screenSignal().onChange(() => stage.signalShown(signalPanel.shown));
  stage.signalShown(false);
  void screenSignal().resume();
  /* ---------- what the menu bar can do ---------- */
  const flip = key => () => { desk[key] = !desk[key]; saveDesk(); pageKey = ""; render(); };
  const editsPage = () => tab === "live" && editing && !onList();
  const pageChoice = () => { const page = pageOf(activePane), items = editsPage() ? chosenOn(page) : []; return {page, items, ids: items.map(item => item.id)}; };
  /** Cut, copy, paste, duplicate, delete: for the stage, for a Live page or for settings of fixtures. */
  function clip(what) {
    if (isLocked()) return;
    if (stage.editing) return void stageTools[{delete: "remove"}[what] ?? what]();
    if (onList()) return listClip(what);
    if (editsPage()) {
      const {page, ids} = pageChoice();
      if (what === "paste") return clipboard ? paste(page) : undefined;
      if (!ids.length) return;
      if (what === "copy" || what === "cut") clipboard = copyElements(program, page, ids);
      if (what === "duplicate") duplicate(page, ids);
      if (what === "cut" || what === "delete") remove(page, ids);
      return;
    }
    if (!selection.size) return;
    if (what === "paste") return void pasteSettings([...selection]);
    if (what === "copy" || what === "cut") copySettings([...selection]);
    if (what === "cut" || what === "delete") { for (const uuid of selection) engine.clearOverrides(uuid); render(); }
  }
  /** Changes how fixtures stand on the stage. */
  function changeLook(run) { if (!selection.size || isLocked()) return; ownStage(); for (const uuid of selection) { const next = {...program.stage.items[uuid], ...run(stage.items.find(item => item.uuid === uuid) ?? {})}; for (const [key, value] of Object.entries(next)) if (value === null) delete next[key]; program.stage.items[uuid] = next; } persist(); render(); }
  const point = angle => changeLook(() => ({home: angle * Math.PI / 180, away: null}));
  const beamColors = [["#ffd9a0", "Warmweiß"], ["#f2f6ff", "Kaltweiß"], ["#ffb347", "Bernstein"], ["#ff2b2b", "Rot"], ["#ff4fa3", "Magenta"], ["#8a4dff", "Lila"], ["#2f6bff", "Blau"], ["#20d0ff", "Cyan"], ["#28d85a", "Grün"]];
  const fixedColor = uuid => { const map = program.fixtures[uuid]?.map; return !Object.keys(map?.color ?? {}).length; };
  function askBeamColor() {
    const list = [...selection].filter(fixedColor);
    if (!list.length) return status("Wähle zuerst Scheinwerfer ohne eigene Farbmischung, zum Beispiel einen PAR mit Farbfolie.", "warning");
    dialog("Strahlfarbe", [["gel", "Farbe der Folie", program.stage?.items?.[list[0]]?.gel ?? "#ffd9a0", {type: "color"}]], ({gel}) => gelTo(gel, list));
  }
  const gelTo = (gel, list = [...selection].filter(fixedColor)) => { if (!list.length) return askBeamColor(); ownStage(); for (const uuid of list) { const next = {...program.stage.items[uuid]}; if (gel) next.gel = gel; else delete next.gel; program.stage.items[uuid] = next; } persist(); render(); };
  /* Fixtures that belong together: a click chooses all of them, a double click a single one. */
  const groupsOf = () => program.stage?.groups ?? [];
  function groupFixtures() {
    const list = [...selection];
    if (!list.length || isLocked()) return;
    ownStage();
    const same = groupsOf().some(group => group.length === list.length && group.every(uuid => selection.has(uuid))), rest = groupsOf().map(group => group.filter(uuid => !selection.has(uuid))).filter(group => group.length > 1);
    if (!same && list.length < 2) return status("Wähle mindestens zwei Geräte für eine Gruppe.", "warning");
    program.stage.groups = same ? rest : [...rest, list];
    if (!program.stage.groups.length) delete program.stage.groups;
    persist(); render();
    say(same ? "Gruppe aufgelöst." : "Gruppiert: Ein Klick wählt jetzt alle, ein Doppelklick ein einzelnes Gerät.");
  }
  const toggleRoom = () => { if (stage.editing) stage.setEditing(false); stage.showRoom(!desk.space.on); };
  const editStage = run => () => { if (!stage.editing) stage.setEditing(true); run(); };
  /** Entries of the desk for the menu bar: {file, edit, layout, control, view, pages}. */
  function menus() {
    const locked = isLocked(), some = selection.size > 0, open = visible(), {items, page} = pageChoice(), objects = stage.editing ? stage.chosenObjects.size : 0, things = objects + (stage.editing ? selection.size : 0);
    const rows = onList() ? lineChoice(page) : null, canClip = !locked && open && (stage.editing ? objects > 0 : rows ? rows.size > 0 : editsPage() ? items.length > 0 : some), able = !locked && open, moving = [...selection].some(uuid => stage.items.find(item => item.uuid === uuid)?.moving);
    const mark = (label, on, run, rest = {}) => [label, run, {checked: Boolean(on), ...rest}];
    const align = [["Links ausrichten", "left"], ["Waagerecht mittig", "center"], ["Rechts ausrichten", "right"], ["Oben ausrichten", "top"], ["Senkrecht mittig", "middle"], ["Unten ausrichten", "bottom"], null, ["Waagerecht gleichmäßig verteilen", "spreadX"], ["Senkrecht gleichmäßig verteilen", "spreadY"]];
    const shelves = objectGroups.map(([group, title]) => [title, Object.entries(figures).filter(([, entry]) => entry.group === group)]);
    const rasterOf = kind => { const set = desk.raster[kind], change = values => { Object.assign(set, values); saveDesk(); stage.rasterChanged(); pageKey = ""; render(); }; return [mark("Am Raster einrasten", set.snap, () => change({snap: !set.snap})), mark("Raster zeigen", set.show, () => change({show: !set.show})), null, ...[["fine", "Fein"], ["middle", "Mittel"], ["coarse", "Grob"]].map(([step, name]) => mark(name, set.step === step, () => change({step, snap: true})))]; };
    return {
      file: [["Lightkey-Projekt importieren …", () => fileInput.click(), {disabled: locked}], ["Nur das Bühnenbild aus einem Lightkey-Projekt …", () => stageInput.click(), {disabled: locked}], ["Presets importieren …", () => presetInput.click(), {disabled: locked}],
        ["Alle Presets exportieren …", () => savePresetFile(flatten(program.palette).map(node => node.id).filter(Boolean)), {disabled: !Object.keys(program.presets).length}], lastReport || program.source ? ["Importbericht", () => showReport()] : false],
      edit: [["Ausschneiden", () => clip("cut"), {combo: "Primary+X", disabled: !canClip, role: "cut"}], ["Kopieren", () => clip("copy"), {combo: "Primary+C", disabled: !canClip, role: "copy"}],
        ["Einfügen", () => clip("paste"), {combo: "Primary+V", disabled: !able || !(stage.editing ? stageTools.canPaste : rows || editsPage() ? clipboard : some && settingsClip.length), role: "paste"}],
        ["Duplizieren", () => clip("duplicate"), {combo: "Primary+Shift+D", disabled: !canClip || !stage.editing && !editsPage() && !rows}], ["Löschen", () => clip("delete"), {disabled: !canClip}], null,
        ["Alles auswählen", () => api.selectAll(), {combo: "Primary+A", disabled: !able}], ["Auswahl aufheben", () => { chosen = new Set(); lines.ids = new Set(); stage.chooseObjects([]); chooseFixtures(new Set()); }, {combo: "Primary+Shift+A", disabled: !able || !some && !items.length && !objects && !rows?.size}],
        ["Gleiche Geräte auswählen", () => chooseFixtures(new Set([...selection].flatMap(uuid => stage.sameKind(uuid)))), {combo: "Primary+Alt+A", disabled: !able || !some}], ["Auswahl umkehren", () => chooseFixtures(new Set(stage.items.map(item => item.uuid).filter(uuid => !selection.has(uuid)))), {disabled: !able}], null,
        ["Preset suchen …", () => { desk.palette = true; saveDesk(); render(); palette.focusSearch(); }, {combo: "Primary+Alt+F", disabled: !able}]],
      layout: [mark("Bühne bearbeiten", stage.editing, () => stage.setEditing(!stage.editing), {combo: "Primary+J", disabled: !able}), mark("Live-Seite bearbeiten", editsPage(), () => { if (stage.editing) stage.setEditing(false); const next = !editsPage(); tab = "live"; editing = next; chosen = new Set(); render(); }, {combo: "Primary+Alt+J", disabled: !able || !program.pages.length || Boolean(rows)}), null,
        ["Auf die Bühne stellen", null, {disabled: !able, sub: () => [...shapeLibrary.map(([key, name]) => [name, editStage(() => stageTools.add(key))]), null, ["Bild vom Computer …", editStage(() => pictureInput.click())], null,
          ...shelves.map(([title, list]) => [title, null, {sub: list.map(([key, entry]) => [entry.name, editStage(() => stageTools.add(key))])}])]}],
        ["Auf die Live-Seite legen", null, {disabled: !able || !program.pages.length || Boolean(rows), sub: () => Object.entries(elementNames).map(([kind, label]) => [label, () => { tab = "live"; editing = true; newElement(pageOf(activePane), kind); }])}], null,
        ["Reihenfolge", null, {disabled: !objects, sub: [["Nach vorn", () => stageTools.order("front")], ["Nach hinten", () => stageTools.order("back")]]}],
        ["Ausrichten und verteilen", null, {disabled: things < 2, sub: align.map(entry => entry && [entry[0], () => stageTools.align(entry[1])])}],
        ["Waagerecht spiegeln", () => stageTools.flip("x"), {disabled: !objects}], ["Senkrecht spiegeln", () => stageTools.flip("y"), {disabled: !objects}], ["Um 90° drehen", () => { if (objects) stageTools.turn(90); if (selection.size) changeLook(item => ({rotation: ((item.rotation ?? 0) + 90) % 360})); }, {disabled: !things}], null,
        ["Geräte gruppieren oder Gruppe auflösen", groupFixtures, {combo: "Primary+Alt+G", disabled: !able || !some}],
        ["Strahlrichtung", null, {disabled: !able || !some, sub: [["Licht nach oben", () => point(-90)], ["Licht nach unten", () => point(90)], ["Licht nach links", () => point(180)], ["Licht nach rechts", () => point(0)], ["Zum Publikum", () => changeLook(() => ({away: true}))], null, ["Licht umkehren", () => changeLook(item => ({home: Math.round((item.home > 0 ? item.home - Math.PI : item.home + Math.PI) * 1000) / 1000}))]]}],
        ["Strahlfarbe", null, {disabled: !able || ![...selection].some(fixedColor), sub: () => [["Automatisch", () => gelTo(null)], null, ...beamColors.map(([value, name]) => mark(name, [...selection].filter(fixedColor).every(uuid => program.stage?.items?.[uuid]?.gel === value), () => gelTo(value))), null, ["Eigene Farbe …", askBeamColor, {combo: "Primary+Shift+Alt+C"}]]}],
        mark("Lichtstrahl ausblenden", some && [...selection].every(uuid => stage.items.find(item => item.uuid === uuid)?.hidden), () => { const hide = ![...selection].every(uuid => stage.items.find(item => item.uuid === uuid)?.hidden); changeLook(() => ({hidden: hide || null})); }, {disabled: !able || !some}), null,
        ["Raster der Bühne", null, {sub: () => rasterOf("stage")}], ["Raster der Live-Seiten", null, {sub: () => rasterOf("live")}]],
      control: [mark("Blind", engine.blind, () => { engine.setBlind(engine.blind ? "exit" : "enter"); render(); }, {combo: "Primary+B", disabled: locked}), mark("Freeze", engine.frozen, () => { engine.setFreeze(!engine.frozen); render(); }, {combo: "Primary+.", disabled: locked}), null,
        ["Einstellungen der Auswahl löschen", () => { for (const uuid of selection) engine.clearOverrides(uuid); render(); }, {combo: "Primary+Backspace", disabled: !able || !some}], ["Alle Einstellungen von Hand löschen", clearManual, {combo: "Primary+Shift+Backspace", disabled: locked || !engine.overrides().size}],
        ["Preset aus den Einstellungen", () => presetFromManual(), {disabled: locked || !engine.overrides().size}], ["Preset vom Bühnenbild", () => storeStage(), {disabled: locked}], null,
        ["Position einstellen", () => stage.openPosition([...selection].find(uuid => stage.items.find(item => item.uuid === uuid)?.moving)), {combo: "Primary+Shift+Alt+P", disabled: !able || !moving || desk.space.on}], mark("In der Vorschau hervorheben", stage.highlight, () => { stage.setHighlight(!stage.highlight); render(); }, {combo: "Primary+Shift+H", disabled: !able}),
        ["Effekt hinzufügen", null, {disabled: !able || !some, sub: () => effectKinds.map(([feature, name]) => [name, () => { tab = "design"; render(); chooseEffect(feature); }, {disabled: !design.able(feature)}])}],
        ["Ins Lager legen", () => toStorage([...selection]), {disabled: !able || !some}], null,
        ["Tap Tempo", () => { engine.tap(); persist(true); }, {combo: "Shift+B"}], ["Tempo setzen …", setTempo], ["Halbes Tempo", () => { engine.halveBeat(); persist(true); }], ["Doppeltes Tempo", () => { engine.doubleBeat(); persist(true); }], null,
        ["Tasten, MIDI, DMX und Joystick …", () => { tab = "control"; render(); }, {combo: "Primary+E", disabled: locked}], ["Gruppen und iPad …", () => { tab = "extras"; render(); }, {disabled: !extras}], mark("Lichtpult sperren", lock.on, () => lockButton.click(), {combo: "Primary+Alt+L"})],
      live: liveMenu(),
      view: [mark("Vorschau zeigen", desk.preview, () => { desk.preview = !desk.preview; if (!desk.preview) tab = "live"; saveDesk(); render(); }, {combo: "Primary+Shift+R", disabled: locked && !desk.preview}), mark("Vorschau in 3D", desk.space.on, toggleRoom, {combo: "Primary+Shift+V", disabled: !open}), ["Kamera und Raum", null, {disabled: !desk.space.on || stage.editing, sub: cameraMenu}], mark("Beamer oder Videowall …", signalPanel.shown, toggleSignal, {disabled: locked && !desk.preview}),
        mark("Preset-Palette zeigen", desk.palette, flip("palette"), {combo: "Primary+Shift+P", disabled: locked}), mark("Tastenkürzel zeigen", desk.keys, flip("keys"), {disabled: locked}), mark("Master und Tempo zeigen", desk.master, flip("master"), {combo: "Primary+Shift+M"}), mark("Fenster in der Farbe des Lichts", desk.tint, () => { lastAmbient = ""; flip("tint")(); }), null,
        ["Vorschau vergrößern", () => stage.step(1.4), {combo: "Primary++", disabled: !open}], ["Vorschau verkleinern", () => stage.step(1 / 1.4), {combo: "Primary+-", disabled: !open}], ["Ganze Bühne zeigen", () => stage.step(0), {combo: "Primary+0", disabled: !open}], ["Auf die Auswahl zoomen", () => stage.zoomToSelection(), {combo: "Primary+Shift+0", disabled: !open || !some || desk.space.on}], null,
        ["Live-Seiten nebeneinander", null, {disabled: program.pages.length < 2, sub: [1, 2, 3].slice(0, Math.max(program.pages.length, 2)).map(count => mark(["Eine Live-Seite", "Zwei Seiten nebeneinander", "Drei Seiten nebeneinander"][count - 1], panes.length === count, () => splitTo(count)))}],
        ["Live-Seite wählen", null, {disabled: !program.pages.length, sub: () => program.pages.map((item, index) => mark(item.name, item.id === page?.id, () => { tab = "live"; showPage(item.id); }, {own: true, key: index < 9 ? String(index + 1) : ""}))}],
        mark("Live: Cues beim Seitenwechsel ausschalten", desk.off, flip("off")), mark("Live: leere Flächen ausblenden", desk.compact, flip("compact"))]
    };
  }
  function setSpace(change) { Object.assign(desk.space, change); saveDesk(); stage.closePosition(); render(); }
  /** Camera places and what is shown in the 3D view. */
  function cameraMenu() {
    const set = desk.space, level = (key, title, steps) => steps.map(([value, name]) => [`${localize(title)}: ${localize(name)}`, () => setSpace({[key]: value}), {icon: set[key] === value ? "check" : null, gap: true, own: true}]);
    return [["Ansicht zurücksetzen", () => stage.look(""), {icon: "refresh", combo: "Primary+0"}], ...Object.entries(cameraViews).map(([key, name]) => [name, () => stage.look(key), {gap: true}]), null,
      ["Eigene Blickwinkel",null,{sub:set.cameras.flatMap((pose,i)=>[
        ["Kamera "+(i+1)+" aufrufen",()=>stage.look(pose),{disabled:!pose}],
        ["Ansicht als Kamera "+(i+1)+" speichern",()=>{const current=stage.cameraPose(); if (current) {set.cameras[i]=current;saveDesk();status("Kamera "+(i+1)+" gespeichert.");}}],
        ["Kamera "+(i+1)+" löschen",()=>{set.cameras[i]=null;saveDesk();},{disabled:!pose}],null]).slice(0,-1)}],
      ["Renderqualität",null,{sub:level("quality","Auflösung",[[.75,"Sparmodus"],[1,"Standard"],[1.5,"Fein"],[2,"Sehr fein"]])}],
      checked(set.names, "Namen zeigen", () => setSpace({names: !set.names})), checked(set.wall, "Rückwand zeigen", () => setSpace({wall: !set.wall})), null,
      ...level("haze", "Nebel", [[0,"aus"],[.3, "wenig"], [.7, "mittel"], [1.2, "viel"]]), null, ...level("house", "Raumlicht", [[.08, "dunkel"], [.35, "gedimmt"], [.9, "hell"]])];
  }
  /** Keeps a changed stage: objects of the drawing (null: unchanged) and fixtures with a new place, size or direction. */
  function placeStage({objects, items}) {
    ownStage();
    const round = value => Math.round(value * 100) / 100;
    for (const item of items) program.stage.items[item.uuid] = {...program.stage.items[item.uuid], x: round(item.x), y: round(item.y), ...(item.sized ? {sized: true, width: round(item.width), height: round(item.height), rotation: round(item.rotation)} : {})};
    if (objects) program.stage.drawings = objects;
    persist();
    render();
  }
  const usualOptions = {minDimmer: 0, maxDimmer: 1, panOffset: 0, tiltOffset: 0};
  /** Options of fixtures that change what is sent to the light. */
  const fixtureOptions = uuids => ({
    get: key => program.fixtures[uuids[0]]?.[key] ?? usualOptions[key] ?? false,
    set(key, value) { for (const uuid of uuids) { const info = program.fixtures[uuid]; if (!info) continue; if (value === usualOptions[key]) delete info[key]; else info[key] = value; } engine.setProgram(program); persist(); render(); }
  });
  const pictureInput = Object.assign(document.createElement("input"), {type: "file", accept: "image/png,image/jpeg,image/webp,image/gif,image/svg+xml", hidden: true});
  pictureInput.addEventListener("change", () => { const [file] = pictureInput.files; pictureInput.value = ""; if (file && !isLocked()) void stageTools.addPicture(file); });
  toolbar.append(pictureInput);
  const stageTools = createStageTools({stage, store: change => placeStage(change), status, selection: () => selection, fixtureName: uuid => fixtureName(uuid), options: fixtureOptions, pickFile: () => pictureInput.click(),
    look: uuid => program.stage.items?.[uuid] ?? {},
    setLook(uuids, values) { ownStage(); for (const uuid of uuids) { const next = {...program.stage.items[uuid], ...values}; for (const [key, value] of Object.entries(next)) if (value === null) delete next[key]; program.stage.items[uuid] = next; } persist(); render(); }});
  /** Right column while the stage is edited: things to add, below them the settings of what is chosen. */
  function stageColumn() {
    if (!stage.editing) return;
    const shelf = stageTools.shelf(), panel = stageTools.inspector();
    if (shelf.parentElement !== side) side.replaceChildren(shelf);
    side.hidden = false;
    if (panel) corner.replaceChildren(panel);
    corner.hidden = !panel;
    corner.dataset.kind = "settings";
    right.hidden = false;
    host.dataset.side = "true";
  }
  /** Storage: fixtures that are not in use. They leave the preview and stay dark; presets, cues and patch keep them. */
  function toStorage(list) {
    if (isLocked() || !list.length) return;
    program.storage = [...new Set([...(program.storage ?? []), ...list])];
    for (const uuid of list) engine.clearOverrides(uuid);
    selection = new Set();
    engine.setProgram(program);
    persist();
    render();
    clearTimeout(storageTimer);
    storageHint.hidden = false;
    storageTimer = setTimeout(dismissStorage, 60000);
  }
  function openStorage() {
    if (isLocked() || !program.storage?.length) return;

    dialog("Lager", [], () => {}, ({dialog: modal, actions}) => {
      const list = el("ul", "", "dk-storage"), back = uuids => {
        if (isLocked() || !program.storage?.length) return;
        dismissStorage();
        program.storage = program.storage.filter(uuid => !uuids.includes(uuid));
        if (!program.storage.length) delete program.storage;
        engine.setProgram(program);
        persist();
        modal.close();
        render();
      };
      for (const uuid of program.storage ?? []) {
        const row = el("li"), fixture = lichtregieFixture(uuid);
        row.append(fixture ? named("span", [fixture.shortName, fixture.name].filter(Boolean).join(" · ")) : el("span", "Gerät fehlt"), button("Zurück auf die Bühne", () => back([uuid]), "", "undo"));
        list.append(row);
      }
      actions.prepend(button("Alle zurück", () => back([...program.storage]), "", "undo"));
      // The form joins the window after this call; there is nothing to confirm, only to close.
      queueMicrotask(() => {
        modal.querySelector("h2")?.after(el("p", "Geräte im Lager bleiben dunkel, auch wenn ein Cue sie verwendet. Ihre Werte und Adressen bleiben erhalten.", "lk-hint"), list);
        modal.querySelector("form > .lp-dialog-actions > .lk-primary")?.remove();
        const close = [...actions.querySelectorAll("button")].at(-1);
        if (close) close.replaceChildren(localize("Schließen"));
      });
    });
  }
  /** From the first move on the preview has its own arrangement; the room plan stays as it is. */
  function ownStage() {
    if (program.stage.items) return;
    program.stage = {...program.stage, items: Object.fromEntries(stage.items.map(item => [item.uuid, {x: Math.round(item.x * 100) / 100, y: Math.round(item.y * 100) / 100}]))};
  }
  async function forgetStage() {
    if (!await ask(localize("Eigene Anordnung der Vorschau verwerfen? Die Geräte stehen danach wieder wie im Raumplan. Szenen und Geräte ändern sich nicht."))) return;
    const {items, drawings, box, ...rest} = program.stage;
    program.stage = rest;
    persist();
    render();
  }
  const foreign = () => foreignParts(program, getState().fixtures.map(fixture => fixture.id));
  /** Pages that an earlier version wrote into this project when projects were changed. */
  async function cleanForeign() {
    const {pages, presets} = foreign(), names = program.pages.filter(page => pages.includes(page.id)).map(page => `„${page.name}“`).join(", ");
    if (!pages.length || isLocked()) return;
    if (!await ask(`${localize("Diese Live-Seiten nutzen nur Geräte, die es in diesem Projekt nicht gibt:")} ${names}\n\n${localize(`Mit ihren Cues und ${presets.length} Presets entfernen? Du kannst es rückgängig machen.`)}`)) return;
    const result = removeForeign(program, getState().fixtures.map(fixture => fixture.id));
    panes = panes.filter(id => program.pages.some(page => page.id === id));
    if (!panes.length) panes = [program.pages[0]?.id ?? null];
    activePane = 0;
    chosen = new Set();
    engine.setProgram(program);
    persist();
    render();
    status(`${result.pages} Live-Seiten und ${result.presets} Presets aus einem anderen Projekt entfernt.`);
  }
  const noteForeign = () => { if (!isLocked() && foreign().pages.length) setTimeout(() => say("In diesem Projekt stehen Live-Seiten aus einem anderen Projekt. Du entfernst sie rechts oben unter „Ansicht und Optionen“.", "warning"), 600); };
  const stageMenu = uuid => {
    const chosen = [...selection], known = Object.fromEntries(chosen.map(id => [id, stage.items.find(item => item.uuid === id)]));
    const change = run => { ownStage(); for (const id of chosen) program.stage.items[id] = {...program.stage.items[id], ...run(known[id])}; persist(); render(); };
    const bar = menus(), from = (part, ...labels) => labels.map(label => label && bar[part].find(entry => entry && entry[0] === label)).filter(entry => entry !== undefined);
    if (!uuid) return [...from("edit", "Alles auswählen", "Auswahl umkehren"), null, ...from("view", "Vorschau in 3D", "Kamera und Raum", "Ganze Bühne zeigen", "Vorschau zeigen"), null, ...from("layout", "Bühne bearbeiten", "Auf die Bühne stellen"), ...(stage.editing ? from("layout", "Raster der Bühne") : []), null,
      ...from("edit", "Einfügen"), program.storage?.length ? [`${localize("Lager öffnen")} (${program.storage.length}) …`, () => openStorage(), {own: true}] : false];
    const grouped = groupsOf().some(group => group.includes(uuid));
    return [["In Design einstellen", () => { tab = "design"; render(); }, {icon: "faders"}], ...from("control", "Position einstellen", "Effekt hinzufügen"), null, ...from("edit", "Gleiche Geräte auswählen", "Auswahl umkehren", "Auswahl aufheben"), ...from("view", "Auf die Auswahl zoomen"), ...from("control", "In der Vorschau hervorheben"), null,
      ...from("edit", "Kopieren", "Einfügen"), ...from("control", "Einstellungen der Auswahl löschen"), null, [grouped ? "Gruppe auflösen" : "Gruppieren", () => { if (grouped) { const group = groupsOf().find(list => list.includes(uuid)); selection = new Set(group); } groupFixtures(); }, {combo: "Primary+Alt+G", disabled: !grouped && chosen.length < 2}],
      ...from("layout", "Strahlrichtung", "Strahlfarbe", "Lichtstrahl ausblenden", "Um 90° drehen", ...(chosen.length > 1 && stage.editing ? ["Ausrichten und verteilen"] : [])), stage.editing && chosen.some(id => program.stage?.items?.[id]?.label) ? ["Kurznamen von selbst anordnen", () => { ownStage(); for (const id of chosen) { const next = {...program.stage.items[id]}; delete next.label; program.stage.items[id] = next; } persist(); render(); }] : false, stage.editing ? false : ["Bühne bearbeiten", () => stage.setEditing(true), {icon: "edit"}], null, ...from("control", "Ins Lager legen")];
  };
  const design = createDesign({engine, getProgram: () => program, selection: () => selection, cellsOf, modeOf: uuid => profileMode(lichtregieFixture(uuid)), stageItem: uuid => stage.items.find(item => item.uuid === uuid), isLocked, persist: () => persist(), onNothing: () => nothingChosen(),
    prefs: desk.columns, savePrefs: () => saveDesk(), menu: (event, entries) => openContextMenu(root, event, entries),
    addEffect: kind => chooseEffect(kind)});
  const livePages = createLivePage({engine, getProgram: () => program, color: id => contentColor(id), isBlocked: () => cuesLocked(), isLocked: () => isLocked(), status, render: () => render(), compact: () => desk.compact,
    saved: () => { engine.setProgram(program); persist(); }, openCue: id => { if (isLocked()) return; const at = program.pages.findIndex(page => page.items.some(item => item.id === id)); if (at < 0) return; editing = true; tab = "live"; activePane = Math.max(0, panes.indexOf(program.pages[at].id)); chosen = new Set([id]); render(); },
    zoomOf: id => pageZoom[id] ?? 1, onZoom: (id, value) => { pageZoom[id] = Math.min(4, Math.max(1, value)); }});

  const listPages = createListPage({engine, listControls:livePages.listControls, getProgram: () => program, color: id => contentColor(id), content: cue => contentWords(cue), isBlocked: () => cuesLocked(), isLocked: () => isLocked(), status,
    chosen: page => lineChoice(page), choose: (page, ids) => { const pane = panes.indexOf(page.id); if (pane >= 0) activePane = pane; Object.assign(lines, {page: page.id, ids: new Set(ids)}); if (ids.length) lines.panel = false; render(); },
    saved: (item, running, quiet) => { if (quiet) { save(program, true); touchRevision++; render(); } else savedList(item, running); }, menu: (event, page, line) => listMenu(event, page, line), newCue: (page, place) => newLine(page, place), copyCue: (page, ids, place) => copyInList(page, ids, place),
    removeCues: (page, ids) => removeFromList(page, ids), drop: (page, entry, place) => dropOnList(page, entry, place), settings: page => listSettings(page)});

  const left = el("div", "", "lk-left");
  const divider = createDivider(left, {share: () => desk.share[part()], onChange: value => { desk.share.live = desk.share.design = value; saveDesk(); }});
  // Head of the lower half: Design | Live in the middle, what belongs to the open part at the sides.
  const bar = el("div", "", "lk-bar"), barLeft = el("div", "", "dk-bar-left"), tools = el("div", "", "lk-bar-tools"), tabs = el("div", "", "lk-tabs");
  tabs.setAttribute("role", "tablist");
  const openPart = next => { if (next === "design" && isTemplate()) { void template.copy("design"); return; } tab = next; render(); };
  const designTab = button("Design", () => openPart("design")), liveTab = button("Live", () => tab === "live" ? pageMenu(liveTab, 0) : openPart("live"), "dk-live-tab");
  const tabButtons = {design: designTab, live: liveTab};
  for (const node of Object.values(tabButtons)) node.setAttribute("role", "tab");
  designTab.title = localize("Geräte einstellen, auffächern und als Preset speichern");
  // Third field of the switch while an effect is open: its kind, with the other effects of the preset in a menu.
  const effectTab = button("", event => {
    const head = palette.effect;
    if (!head) return;
    if (tab !== "palette") return openPart("palette");
    openContextMenu(root, event, [...head.others, null, ["Preset bearbeiten", head.preset, {icon: "settings", gap: true}], ["Effekt entfernen", head.remove, {icon: "trash", danger: true, gap: true}]]);
  }, "dk-effect-tab");
  effectTab.setAttribute("role", "tab");
  tabs.append(designTab, liveTab, effectTab);
  bar.append(barLeft, tabs, tools);
  const body = el("div", "", "lk-body");
  const pane = el("section", "", "lk-lower");
  pane.append(bar, body);
  if (extras) pane.append(extras);
  left.append(stage.node, divider.node, pane);
  const side = el("div", "", "lk-side-slot"), corner = el("div", "", "dk-corner"), right = el("div", "", "dk-right");
  right.append(side, corner);
  const main = el("div", "", "lk-main");
  main.append(left, right);
  const toast = el("p", "", "dk-toast");
  toast.setAttribute("role", "status");
  toast.hidden = true;
  if (chrome) chrome.append(toolbar); else host.append(toolbar);
  let storageTimer;
  const storageHint = el("div", "", "dk-toast dk-storage-hint");
  storageHint.setAttribute("role", "status");
  function dismissStorage() { clearTimeout(storageTimer); storageHint.hidden = true; }
  const dismiss = button("×", dismissStorage);
  dismiss.setAttribute("aria-label",localize("Hinweis schließen"));
  const askLumi = button("LUMI",askStorage);
  askLumi.dataset.lumiTool="";
  storageHint.append(el("span","Im Lager bleiben Geräte dunkel."), button("Lager öffnen",openStorage),
    button("Hilfe",openStorageHelp), askLumi, dismiss);
  dismissStorage();
  host.append(main, toast, storageHint);

  // Blind and Freeze: a coloured frame around the desk and a band that says what is going on and how to leave it.
  const modeBand = el("div", "", "dk-mode"), modeWords = el("span"), modeName = el("b"), modeKeep = button("Auf die Bühne übernehmen", () => { engine.setBlind("exit"); render(); }, "dk-mode-go"), modeDrop = button("Verwerfen", () => { engine.setBlind("cancel"); render(); }), modeOff = button("Freeze beenden", () => { engine.setFreeze(false); render(); }, "dk-mode-go"), modeIcon = el("i");
  modeBand.setAttribute("role", "status");
  modeBand.hidden = true;
  modeBand.append(modeIcon, modeName, modeWords, modeDrop, modeKeep, modeOff);
  main.before(modeBand);
  const templateBand = el("div", "", "dk-template"), templateIcon = el("i");
  attachIconTo(templateIcon, "lock");
  templateBand.append(templateIcon, el("b", "Vorlage"), el("span", "Du kannst alles ausprobieren. Zum Ändern legst du eine Kopie an."), button("Kopie bearbeiten", () => void template.copy("design"), "dk-template-go"));
  templateBand.hidden = true;
  main.before(templateBand);
  function showMode() {
    const mode = engine.blind ? engine.frozen ? "both" : "blind" : engine.frozen ? "freeze" : "none";
    host.dataset.mode = root.dataset.deskMode = mode;
    modeBand.hidden = mode === "none";
    if (mode === "none") return;
    attachIconTo(modeIcon, engine.blind ? "blind" : "hand");
    modeName.textContent = mode === "both" ? "BLIND + FREEZE" : mode === "blind" ? "BLIND" : "FREEZE";
    modeWords.textContent = localize(mode === "freeze" ? "Die Ausgabe ist angehalten. Änderungen wirken erst nach dem Beenden." : "Du änderst nur die Vorschau. Die Bühne bleibt, wie sie ist.");
    modeKeep.hidden = modeDrop.hidden = !engine.blind;
    modeOff.hidden = !engine.frozen;
    for (const node of [modeKeep, modeDrop, modeOff]) node.disabled = isLocked();
  }

  // Master and beat stand left of the Live page.
  const masterColumn = el("div", "", "dk-master"), grandBar = levelBar({label: "Master", onInput: value => { if (grand) grand.set(Math.round(value * 100)); else engine.setMaster(value); }});
  const cueBar = levelBar({label: "Cue-Master", className: "dk-cue-master", format: value => `${Math.round(value * 100)}`, onInput: value => engine.setMaster(value)});
  cueBar.node.title = localize("Cue-Master (vom Stream Deck geändert): wirkt nur auf das Lichtpult");
  const beatButton = button("", () => { engine.tap(); persist(true); }, "dk-beat"), beatDot = el("i"), beatText = el("b"), masterRow = el("div", "", "dk-master-row");
  beatButton.append(beatDot, beatText, el("small", "bpm"));
  beatButton.title = localize("Im Takt klicken setzt das Tempo, Rechtsklick zeigt mehr");
  beatButton.setAttribute("aria-label", localize("Tempo: im Takt klicken"));
  beatButton.addEventListener("contextmenu", event => openContextMenu(root, event, [["Tempo setzen …", () => setTempo(), {icon: "edit"}], ["Halbes Tempo", () => { engine.halveBeat(); persist(true); }], ["Doppeltes Tempo", () => { engine.doubleBeat(); persist(true); }], ["Takt jetzt beginnen", () => engine.syncBeat()]]));
  beatButton.addEventListener("wheel", event => { event.preventDefault(); engine.setBpm(Math.round(engine.bpm) - Math.sign(event.deltaY)); persist(true); }, {passive: false});
  const setTempo = () => dialog("Tempo setzen", [["bpm", "BPM", engine.bpm, {type: "number", min: 20, max: 300, step: .1, required: true}]], ({bpm}) => { engine.setBpm(bpm); persist(); });
  masterRow.append(grandBar.node, cueBar.node);
  masterColumn.append(el("small", "Master"), masterRow, beatButton);

  let toastTimer = 0;
  /** Short message at the lower edge of the desk. */
  function say(text, level = "info") {
    toast.textContent = localize(text);
    toast.dataset.level = level;
    toast.hidden = !text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, level === "info" ? 3200 : 7000);
  }

  stageInput.addEventListener("change", async () => {
    const file = stageInput.files?.[0];
    stageInput.value = "";
    if (!file || isLocked()) return;
    try {
      const count = takeStage(new Uint8Array(await file.arrayBuffer()));
      if (!count) return status("In dieser Datei steht keines der Geräte aus deinem Projekt.", "warning");
      persist();
      render();
      status(`Bühnenbild übernommen: ${count} Geräte stehen jetzt wie in Lightkey.`);
    } catch (error) { status(error.message, "error"); }
  });
  /** Takes places, light directions and the drawing of a Lightkey project; returns how many fixtures are known. */
  const takeStage = bytes => setStage(readStage(bytes));
  function setStage(next) {
    const known = Object.entries(next.items ?? {}).filter(([uuid]) => program.fixtures[uuid]);
    if (known.length) program.stage = {...program.stage, items: {...program.stage.items, ...Object.fromEntries(known)}, drawings: next.drawings, box: next.box};
    return known.length;
  }
  /** Copies of the former Gottesdienst project from before 0.32 have no light directions yet; only its stage is still kept for them. */
  async function completeStage() {
    if (program.stage?.items || program.source?.fileName !== "PGB-Gottesdienst.lightkeyproj" || !Object.keys(program.fixtures).length) return;
    const now = program;
    try {
      const answer = await fetch("/service-stage.json", {cache: "no-store"});
      if (!answer.ok) return;
      const next = await answer.json();
      if (now !== program || program.stage?.items || !setStage(next)) return;
      persist(true);
      render();
    } catch { /* Without it the fixtures stand as in the room plan. */ }
  }

  /** Locks the desk. Is somebody signed in, only their password opens it again. */
  async function closeLock() {
    const by = lockUser?.get() ?? null;
    if (by && !await lockUser.ready(by).catch(() => false)) {
      // Without this step the desk could not be unlocked later when there is no internet.
      if (!await askSecret(`${localize("Lichtpult sperren")}\n${localize("Gib dein Passwort einmal ein. Danach kannst du auch ohne Internet entsperren.")}\n${by.name}`, {yes: "Sperren", check: password => lockUser.check(by, password)})) return;
    }
    if (lock.on || appLocked) return;
    lock.by = by;
    setLock(true);
  }
  async function openLock() {
    const {by} = lock;
    if (await askSecret(`${localize("Lichtpult entsperren")}\n${localize("Gesperrt von")} ${by.name}. ${localize("Gib das Passwort dieses Kontos ein.")}`, {yes: "Entsperren", check: password => lockUser.check(by, password)}) && lock.on && !appLocked) setLock(false);
  }
  function setLock(on, {quiet = false} = {}) {
    lock = {...lock, on};
    if (!on) delete lock.by;
    writeStore(lockKey, lock);
    engine.setLocked(on);
    if (on) { editing = false; chosen = new Set(); if (stage.editing) stage.setEditing(false); stage.closePosition(); if (tab !== "extras") tab = "live"; }
    if (!quiet) status(on ? "Lichtpult gesperrt. Zum Entsperren auf das Schloss klicken." : "Sperre aufgehoben.");
    render();
  }

  /** Converts and applies a Lightkey project (bytes). ask=false skips the question (templates). */
  async function importBytes(bytes, fileName, {ask: question = true, report = true} = {}) {
    assertImportAllowed();
    const result = importLightkeyProject(bytes, {fileName, existingUniverses: getState().universes});
    lastReport = result.report;
    const {counts} = result.report;
    if (question) {
      const text = `${counts.fixtures} Geräte, ${counts.presets} Presets, ${counts.sequences} Sequenzen, ${counts.cues} Cues und ${counts.pages} Live-Seiten aus „${fileName}“ übernehmen?`;
      if (!await ask(localize(text) + "\n\n" + localize("Die Geräte werden mit ihren Lightkey-Adressen gepatcht. Vorhandene Geräte, Cues und Seiten bleiben erhalten."))) return false;
    }
    // The patch announces the new fixtures before the desk knows them from the project: wait until both are there.
    importing = true;
    let applied;
    try { applied = await applyImport(result); } finally { importing = false; }
    program = mergePrograms(program, normalizeLightkey(result.lightkey));
    const {classes, ...summary} = result.report;
    program.source = {...program.source, report: summary};
    program.fixtures = Object.fromEntries(Object.entries(program.fixtures).filter(([, item]) => applied.has(item.fixture)));
    program.settings.id = uid();
    engine.setProgram(program);
    engine.setBpm(program.settings.bpm);
    panes = [program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null];
    selection = new Set();
    editingPreset = null;
    palette.reset();
    syncFixtures();
    persist();
    engine.deactivateAll();
    engine.startup();
    control.reload();
    render();
    if (report) showReport();
    status(`Lightkey-Projekt „${fileName}“ übernommen.`);
    return counts;
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    try {
      await importBytes(new Uint8Array(await file.arrayBuffer()), file.name);
    } catch (error) {
      status(error.message, "error");
    }
  });

  function pageMenu(anchor, index) {
    const box = anchor.getBoundingClientRect();
    openContextMenu(root, {clientX: box.left, clientY: box.bottom + 5, preventDefault() {}, stopPropagation() {}}, [
      ...program.pages.map((page, position) => [page.name, () => { activePane = index; tab = "live"; showPage(page.id, index); }, {icon: isListPage(page) ? "pageList" : "pageButtons", current: page.id === pageOf(index)?.id, own: true, key: position < 9 ? String(position + 1) : ""}]),
      ...(isLocked() ? [] : [null, ["Neue Tasten-Seite …", () => newPage("buttons"), {icon: "plus"}], ["Neue Ablauf-Seite …", () => newPage("list"), {icon: "plus"}], pageOf(index) ? ["Seite einstellen …", () => pageSettings(pageOf(index)), {icon: "settings"}] : false, ["Seiten verwalten …", managePages, {icon: "list"}]])].filter(entry => entry !== false));
  }

  /** Shows content in the app dialog without a submit button. */
  function infoDialog(title, content) {
    dialog(title, [], () => {}, ({dialog: modal}) => {
      queueMicrotask(() => {
        const form = modal.querySelector("form");
        if (form && !form.contains(content)) form.querySelector("h2")?.after(content);
        form?.querySelector("button:not([type=button])")?.remove();
        const close = [...(form?.querySelectorAll("button") ?? [])].find(node => node.textContent.trim() === "Abbrechen");
        if (close) close.lastChild.textContent = localize("Schließen");
      });
    });
  }

  function showTransition(item) {
    const current = program;
    infoDialog("Übergang prüfen", darkMoveView({getProgram: () => program, to: item?.cue, destination: item?.id,
      valid: () => current === program}));
  }

  function cueAudit() {
    const rows=auditCues(program), section=el("section","","dk-audit");
    const groups=[
      ["Prüfen",row=>row.status==="check" || row.missingIntensity.length || row.stored.length],
      ["Leer",row=>row.status==="empty"],
      ["Werte vorhanden",row=>row.status==="values" && !row.missingIntensity.length && !row.stored.length]
    ];
    section.append(el("h3","Cues im aktuellen Projekt"),el("p","Leere Cues können beabsichtigt sein. Prüfe fehlende Werte im Originalprojekt, bevor du sie ergänzt."));
    for (const [title,match] of groups) {
      const entries=rows.filter(match), details=el("details");
      if (!entries.length) continue;
      details.append(el("summary",localize(title)+" · "+entries.length));
      for (const row of entries) {
        const name=named("b",row.name), p=el("p");
        p.append(name);
        if (row.missingIntensity.length) p.append(named("span",localize("Dimmer ohne Wert")+" · "+row.missingIntensity.join(", ")));
        if (row.stored.length) p.append(named("span",localize("Im Lager")+" · "+row.stored.join(", ")));
        if (row.status==="check") p.append(el("span","Keine erkennbaren Gerätewerte"));
        if (row.missingIntensity.length && !isLocked() && dimmerTargets(program,row.id).length) {
          const owner=program;
          p.append(button("Separaten Dimmer anlegen …",async()=>{
            const warning=localize("Ein neuer Fader auf einer eigenen Seite regelt die genannten Geräte bis 100 %. Bei null gibt er die Geräte an andere Cues zurück. Das Original bleibt erhalten. Der neue Fader startet ausgeschaltet.");
            if (!await ask(warning+"\n\n"+row.missingIntensity.join(", "),localize("Anlegen"))) return;
            if (owner!==program || isLocked() || !p.isConnected || !dimmerTargets(program,row.id).length) return;
            try {assertImportAllowed();} catch (error) {status(error.message,"warning");return;}
            p.closest("dialog")?.close();
            addPage(freeName("Dimmer",new Set(program.pages.map(page=>page.name))),"buttons",page=>createDimmerCopy(program,row.id,page));
          }));
        }
        details.append(p);
      }
      section.append(details);
    }
    return section;
  }
  function rehearsal(list) {
    const content=el("div","","lk-report dk-audit");
    content.append(named("h3",list.name),el("p","Ein Durchlauf ohne DMX. Fünf Stichproben je Cue im virtuellen Pult, ohne manuelle Eingriffe. Bei manuellem GO wird mindestens eine Sekunde simuliert."));
    const rows=rehearseList(program,list.id);
    const seconds=new Intl.NumberFormat(uiLocale,{minimumFractionDigits:1,maximumFractionDigits:1});
    for (const [i,row] of rows.entries()) {
      const item=el("p"), issues=[];
      item.append(named("b",(i+1)+" · "+row.name));
      if (row.error) issues.push("Cue fehlt");
      else {
        item.append(named("span",seconds.format(row.start)+" s · "+seconds.format(row.span)+" s "+(row.manual ? "GO" : "Auto")+" · "+
          localize("Dimmer über null")+" "+row.lit+" · Δ "+row.jump+" % · "+row.movement+"°"));
        if (!row.known) issues.push("Keine Dimmerwerte");
        if (row.dark) issues.push("Am Ende dunkel");
        if (row.dip) issues.push("Dunkelphase im Übergang");
        if (row.jump>=75) issues.push("Großer Pegelwechsel");
        if (row.movement>=45) issues.push("Große Bewegung");
      }
      if (issues.length) item.append(named("strong",issues.map(s=>localize(s)).join(" · ")));
      content.append(item);
    }
    if (!rows.length) content.append(el("p","Keine abspielbaren Cues."));
    infoDialog("Virtuelle Generalprobe",content);
  }
  function showReport() {
    const report = lastReport ?? program.source?.report;
    const content = el("div", "", "lk-report");
    if (!report) content.append(el("p", "Noch kein Lightkey-Projekt importiert."));
    else {
      const counts = report.counts ?? {};
      const rows = [["Datei", report.fileName], ["Lightkey-Version", report.appVersion || "unbekannt"], ["Geräteprofile", counts.profiles], ["Geräte", counts.fixtures],
        ["Universen", counts.universes], ["Presets", counts.presets], ["Sequenzen", counts.sequences], ["Cues", counts.cues], ["Live-Seiten", counts.pages],
        ["Zuordnungen (MIDI, Tasten)", counts.bindings], ["Native Effekte", counts.effects], ["Bühnenpositionen", counts.stagePositions], ["Bühnenzeichnung (Texte, Linien, Flächen)", counts.drawings ?? 0]];
      const list = el("dl");
      for (const [label, value] of rows) list.append(el("dt", label), el("dd", String(value ?? "–")));
      content.append(list);
      for (const [title, items] of [["Angenähert", report.approximated], ["Unverändert gespeichert, noch ohne Funktion", report.kept], ["Hinweise", report.warnings]]) {
        if (!items?.length) continue;
        content.append(el("h3", title));
        const ul = el("ul");
        for (const item of items) ul.append(el("li", item));
        content.append(ul);
      }
      content.append(el("p", "Pan und Tilt rechnet PGB Light aus den Lightkey-Winkeln um. Prüfe die Ausrichtung der Moving Heads in der Design-Ansicht unter „Montage“ einmal an der Anlage. Stroboskop- und Makrokanäle bleiben durch die Sicherheitsprüfung von PGB Light gesperrt."));
    }
    content.append(cueAudit());
    infoDialog("Lightkey-Importbericht", content);
  }

  // Settings
  function showSettings() {
    dialog("Lichtpult einstellen", [
      ["restore", "Beim Start den letzten Zustand wiederherstellen (aktive Cues, Presets, Fader, Master, Tempo)", program.settings.restoreState !== false, {type: "checkbox"}],
      ["lockCues", "Beim Sperren auch Cues, Fader und externe Steuerung sperren", lock.cues === true, {type: "checkbox"}]
    ], ({restore, lockCues}) => {
      program.settings.restoreState = restore;
      lock = {...lock, cues: lockCues};
      writeStore(lockKey, lock);
      persist();
      saveState();
      render();
    });
  }

  // Restoring the last state on start
  function saveState() {
    clearTimeout(stateTimer);
    stateTimer = 0;
    if (!program.settings.id) return;
    if (program.settings.restoreState === false) { try { localStorage.removeItem(stateKey(program.settings.id)); } catch {} return; }
    writeStore(stateKey(program.settings.id), {engine: engine.exportState(), panes, savedAt: new Date().toISOString()});
  }
  const saveStateSoon = () => { if (!stateTimer) stateTimer = setTimeout(saveState, 800); };
  function restoreState() {
    const saved = program.settings.restoreState !== false && program.settings.id ? readStore(stateKey(program.settings.id)) : null;
    if (saved?.engine && engine.importState(saved.engine)) {
      const known = new Set(program.pages.map(page => page.id));
      const restored = Array.isArray(saved.panes) ? saved.panes.filter(id => known.has(id)).slice(0, 3) : [];
      if (restored.length) panes = restored;
      return true;
    }
    engine.startup();
    return false;
  }

  // Live view
  function showPage(id, pane = activePane) {
    if (!program.pages.some(page => page.id === id)) return;
    const before = program.pages.find(page => page.id === panes[Math.min(pane, panes.length - 1)]);
    if (desk.off && before && before.id !== id && !isLocked() && !cuesLocked()) for (const item of before.items) if (item.kind === "button" && engine.cueActive(item.cue)) engine.setCue(item.cue, false, {source: item.id});
    panes[Math.min(pane, panes.length - 1)] = id;
    chosen = new Set();
    saveStateSoon();
    render();
  }
  const pageOf = index => program.pages.find(item => item.id === panes[index]) ?? program.pages[0];

  /** Live pages, side by side if wanted. They are only built again when something about them changed. */
  function livePage() {
    if (!program.pages.length) return onboarding();
    const locked = isLocked(), wrap = el("div", "", "lk-live"), grid = el("div", "", "lk-panes");
    grid.dataset.split = String(panes.length > 1);
    grid.style.gridTemplateColumns = `repeat(${panes.length},minmax(0,1fr))`;
    panes.forEach((_, index) => grid.append(livePane(index)));
    wrap.append(masterColumn, grid);
    wrap.dataset.editing = String(editing && !locked);
    return wrap;
  }
  function liveTools() {
    const locked = isLocked(), page = pageOf(activePane);
    if (!program.pages.length) return;
    if (editing && !locked) {
      const add = kind => iconButton(`${elementNames[kind]} anlegen`, elementIcons[kind], () => newElement(page, kind), "dk-tool");
      const box = pill(...Object.keys(elementNames).map(add), rasterButton("live"));
      tools.append(button("Cue aus aktiven Presets", () => cueFromPalette(page), "dk-tool dk-text", "plus"), box);
    } else if (!cuesLocked()) tools.append(button("Alle Cues aus", () => { engine.deactivateAll(); render(); }, "dk-tool dk-text"));
    if (isTemplate()) tools.append(button("Bearbeiten", () => void template.copy("live"), "dk-tool dk-text"));
    if (locked) return;
    if (isListPage(page)) return;
    const edit = button(editing ? "Fertig" : "Bearbeiten", () => { editing = !editing; if (editing && stage.editing) stage.setEditing(false); chosen = new Set(); render(); }, "dk-tool dk-text");
    edit.setAttribute("aria-pressed", String(editing));
    tools.append(edit);
  }

  /** Guided start: three steps from fixtures to a Live page. */
  function onboarding() {
    const box = el("section", "", "lk-start");
    box.append(el("h3", "So legst du los"));
    const steps = el("ol", "", "lk-start-steps");
    const hasFixtures = Object.keys(program.fixtures).length > 0;
    const hasPresets = Object.keys(program.presets).length > 0;
    const step = (icon, title, text, done, ...actions) => {
      const li = el("li", "", "lk-start-step");
      li.dataset.done = String(done);
      const head = el("div", "", "lk-start-head");
      const symbol = el("span", "", "lk-start-icon");
      attachIconTo(symbol, done ? "check" : icon);
      head.append(symbol, el("b", title));
      const row = el("div", "", "lk-actions");
      row.append(...actions);
      li.append(head, el("p", text), row);
      steps.append(li);
    };
    step("bulb", "Geräte bereitstellen", "Trage deine Scheinwerfer im Patch ein, sie stehen dann sofort im Pult. Hast du schon ein Lightkey-Projekt, importiere es mit allen Geräten, Presets und Live-Seiten.", hasFixtures,
      button("Patch öffnen", () => openPatch(), hasFixtures ? "" : "lk-primary", "patch"), button("Lightkey-Projekt importieren", () => fileInput.click(), "", "upload"));
    step("palette", "Looks bauen", "Stelle in der Design-Ansicht Farbe, Dimmer und Position ein und speichere sie als Preset. Für Bewegung gibt es fertige Effekte.", hasPresets,
      button("Design öffnen", () => { tab = "design"; render(); }, hasFixtures && !hasPresets ? "lk-primary" : "", "stage"));
    step("play", "Live-Seite anlegen", "Lege eine Seite an und mache aus aktiven Presets Cue-Tasten. Ist ein DMX-Interface angeschlossen, folgt das Licht sofort.", false,
      button("Neue Seite", () => {
        const created = {id: uid(), name: localize("Seite 1"), fade: .3, priority: 0, items: []};
        program.pages.push(created);
        panes = [created.id];
        editing = true;
        engine.setProgram(program);
        persist();
        render();
      }, hasPresets ? "lk-primary" : "", "plus"));
    box.append(steps);
    return box;
  }

  const toggleSplit = () => splitTo(panes.length > 1 ? 1 : 2);

  function livePane(index) {
    const page = pageOf(index), pane = el("section", "", "lk-pane"), split = panes.length > 1;
    pane.dataset.active = String(index === activePane && split);
    pane.addEventListener("pointerdown", () => { if (activePane !== index) { activePane = index; for (const node of body.querySelectorAll(".lk-pane")) node.dataset.active = String(node === pane && split); } }, true);
    if (split) {
      const opener = button("", () => pageMenu(opener, index), "lk-page-menu");
      opener.prepend(page ? named("span", page.name) : el("span", "Seite"));
      opener.setAttribute("aria-haspopup", "menu");
      opener.setAttribute("aria-label", `${localize("Live-Seite")}: ${page?.name ?? ""}`);
      pane.append(opener);
    }
    if (page && isListPage(page)) pane.append(listPages.page(page)); else if (page) pane.append(livePages.page(page, {onMenu: (event, item, spot) => elementMenu(event, page, item, spot), edit: editing && !isLocked() ? pageEditing(page, index) : null}));
    return pane;
  }
  /* Live pages on another screen. */
  const liveWindows = createLiveWindows({root, pages: () => projectClosed ? [] : program.pages, blocked: () => cuesLocked(), notice: text => status(text, "warning"),
    draw: page => isListPage(page) ? listPages.page(page, {plain: true, onMenu: event => event.preventDefault()}) : livePages.page(page, {onMenu: event => event.preventDefault()}), tick: node => livePages.tick(node), allOff: () => { if (!cuesLocked()) { engine.deactivateAll(); render(); } },
    key: page => [page, desk.compact, page.items.map(item => item.cue && [program.cues[item.cue], contentColor(item.cue)]), page.items.map(item => (item.cues ?? []).map(id => program.cues[id]))],
    remember: list => { desk.windows = list; saveDesk(); }});
  /** Step of the raster on a Live page. A large page is shown small: then the step doubles until it can be felt. */
  function liveStep(zoom = 1) {
    let step = rasterSteps.live[desk.raster.live.step];
    while (step * zoom < {fine: 4, middle: 8, coarse: 14}[desk.raster.live.step]) step *= 2;
    return step;
  }
  /** What the page may do while it is edited. */
  const pageEditing = (page, index) => ({
    chosen,
    raster: zoom => desk.raster.live.snap ? liveStep(zoom) : 0,
    rasterShown: zoom => desk.raster.live.show ? liveStep(zoom) : 0,
    choose(id, more) {
      const next = new Set(more ? chosen : []);
      if (id) { if (more && next.has(id)) next.delete(id); else next.add(id); }
      activePane = index;
      chosen = next;
      render();
    },
    rename(id) { activePane = index; renameElement(page, id); },
    area(ids, more) { activePane = index; chosen = new Set([...(more ? chosen : []), ...ids]); render(); },
    done(rects, resized) {
      for (const [id, rect] of rects ?? []) { const item = page.items.find(entry => entry.id === id); if (item) item.rect = rect; }
      if (rects) { if (resized) updateFrames(page); else joinFrame(page, [...rects.keys()]); engine.setProgram(program); persist(); }
      pageKey = "";
      render();
    },
    dropped(entry, over, [x, y]) {
      if (isLocked()) return;
      if (entry?.kind==="lines") {
        activePane=index;
        return change(page,()=>{
          const added=dropCueButtons(program,page,entry,x,y);
          updateFrames(page);
          return added;
        },ids=>ids);
      }
      const source = entry?.kind === "sequence" ? program.sequences[entry.id] : entry?.kind === "preset" ? program.presets[entry.id] : null, target = page.items.find(item => item.id === over);
      if (!source) return;
      // On a button the preset joins its cue, on free space it becomes a new button.
      if (target && program.cues[target.cue]) {
        const {items} = program.cues[target.cue];
        if (!items.some(item => item.id === entry.id)) items.push({kind: entry.kind, id: entry.id});
        change(page, () => {}, () => [target.id]);
        return;
      }
      activePane = index;
      addCue(page, source.name, [{kind: entry.kind, id: entry.id}], {x: Math.max(0, x - 60), y: Math.max(0, y - 20), width: 120, height: 40});
    }
  });

  /** Name of a button, fader, list or frame, or the words of a text, typed right on the element. */
  function renameElement(page, id) {
    const item = page?.items.find(entry => entry.id === id), cue = program.cues[item?.cue];
    if (!item || isLocked()) return false;
    if (!chosen.has(id) || chosen.size > 1) { chosen = new Set([id]); render(); }
    const owner = cue ?? item, key = item.kind === "text" ? "text" : "name";
    return livePages.rename(body, id, owner[key] ?? "", value => change(page, () => { owner[key] = value.slice(0, item.kind === "text" ? 120 : 60); }, () => [id]));
  }

  function pageSettings(page) {
    dialog("Live-Seite einstellen", [
      ["name", "Name", page.name, {required: true, maxLength: 60}],
      ["fade", "Standard-Überblendzeit (s)", page.fade ?? .3, {type: "number", min: 0, max: 600, step: .1, required: true}],
      ["priority", "Seitenpriorität (höher gewinnt)", page.priority ?? 0, {type: "number", min: -100, max: 100, step: 1, required: true}],
      ["kind", "Art der Seite", isListPage(page) ? "list" : "buttons", [["buttons", "Tasten"], ["list", "Ablauf"]]]
    ], ({name, fade, priority, kind}) => {
      if (!Number.isFinite(fade) || !Number.isFinite(priority)) throw Error(localize("Prüfe Überblendzeit und Priorität."));
      if (kind === "list" && !isListPage(page)) {
        if (page.items.some(item => item.kind !== "cuelist") || page.items.length > 1) throw Error(localize("Auf dieser Seite liegen noch Tasten. Nimm im Menü Live „Ablauf-Seite aus diesen Tasten“."));
        if (!page.items.length) page.items.push(newList(page));
      }
      page.kind = kind;
      page.name = name.trim().slice(0, 60) || page.name;
      page.fade = Math.max(0, fade);
      page.priority = Math.trunc(Math.min(100, Math.max(-100, priority)));
      engine.setProgram(program);
      persist();
      render();
    }, ({actions, dialog: modal}) => {
      const index = program.pages.indexOf(page);
      const move = direction => {
        const next = index + direction;
        if (next < 0 || next >= program.pages.length) return;
        [program.pages[index], program.pages[next]] = [program.pages[next], program.pages[index]];
        persist();
        modal.close();
        render();
      };
      const remove = button("Seite löschen", async () => { if (await deletePage(page)) modal.close();
      }, "lk-danger", "trash");
      actions.prepend(iconButton("Seite nach links", "arrowLeft", () => move(-1)), button("Nach rechts", () => move(1)), remove);
      queueMicrotask(() => modal.querySelector("form label:last-of-type")?.after(el("p", "Cues auf Seiten mit höherer Priorität setzen sich gegen gleichzeitig aktive Cues anderer Seiten durch. Innerhalb gleicher Priorität gewinnt der zuletzt gestartete Cue.", "lk-hint")));
    });
  }

  const newList = page => ({kind: "cuelist", id: `${page.id}-${uid().slice(0, 8)}`, name: localize("Ablauf"), cues: [], loops: false, rect: {x: 10, y: 10, width: 620, height: 460}});
  function addPage(name, kind, fill = () => {}) {
    const created = {id: uid(), kind, name: name.trim().slice(0, 60), fade: .3, priority: 0, items: []};
    if (kind === "list") created.items.push(newList(created));
    fill(created);
    program.pages.splice(program.pages.indexOf(pageOf(activePane)) + 1 || program.pages.length, 0, created);
    panes[Math.min(activePane, panes.length - 1)] = created.id;
    chosen = new Set();
    // An empty button page opens ready for its first buttons.
    tab = "live"; editing = kind !== "list" && !created.items.length;
    engine.setProgram(program);
    persist();
    render();
    return created;
  }
  /** Two kinds of pages: buttons and faders placed freely, or one cuelist over the whole page. */
  function newPage(kind = "buttons") {
    let type = kind;
    const suggested = key => localize(key === "list" ? "Ablauf" : `Seite ${program.pages.length + 1}`);
    dialog("Neue Live-Seite", [["name", "Name", suggested(kind), {required: true, maxLength: 60}]], ({name}) => { addPage(name, type); }, ({dialog: modal}) => queueMicrotask(() => {
      const box = el("div", "", "dk-kinds"), input = modal.querySelector("input"), tiles = [["buttons", "Tasten", "Tasten, Fader und Rahmen frei anordnen und spontan auslösen"], ["list", "Ablauf", "Cues in fester Reihenfolge, weiter mit GO oder der Leertaste"]].map(([key, title, text]) => {
        const tile = button("", () => { type = key; paint(); if (["buttons", "list"].map(suggested).includes(input.value)) input.value = suggested(key); }, "dk-kind"), picture = el("i", "", `dk-kind-${key}`);
        for (let part = 0; part < (key === "list" ? 5 : 12); part++) picture.append(el("i"));
        tile.dataset.kind = key;
        tile.append(picture, el("b", title), el("small", text));
        return tile;
      }), paint = () => { for (const tile of tiles) tile.setAttribute("aria-pressed", String(tile.dataset.kind === type)); };
      paint();
      box.append(...tiles);
      input?.closest("label")?.before(box);
      input?.select();
    }));
  }
  /** Removes a page; cues that are nowhere else go too. */
  async function deletePage(page) {
    if (!await ask(localize(`Live-Seite „${page.name}“ löschen? Cues, die nur hier liegen, werden ebenfalls entfernt.`))) return false;
    for (const cue of removeElements(program, page, page.items.map(item => item.id))) engine.setCue(cue, false, {force: true});
    program.pages = program.pages.filter(item => item !== page);
    panes = panes.map(id => id === page.id ? program.pages[0]?.id ?? null : id);
    engine.setProgram(program);
    persist();
    render();
    return true;
  }
  function duplicatePage(page) {
    const taken = new Set(program.pages.map(item => item.name));
    const created = {id: uid(), ...(page.kind ? {kind: page.kind} : {}), name: freeName(page.name.slice(0, 55), taken), fade: page.fade ?? .3, priority: page.priority ?? 0, items: []};
    pasteElements(program, created, copyElements(program, page, page.items.map(item => item.id)), {offset: 0});
    program.pages.splice(program.pages.indexOf(page) + 1, 0, created);
    engine.setProgram(program);
    persist();
    render();
  }
  /** All pages in one list: order, name, times, copies. */
  function managePages() {
    const content = el("div", "", "dk-pages");
    const done = () => { engine.setProgram(program); persist(); render(); draw(); };
    function draw() {
      const list = el("ol"), add = el("div", "", "lk-actions");
      program.pages.forEach((page, index) => {
        const row = el("li"), name = Object.assign(document.createElement("input"), {type: "text", value: page.name, maxLength: 60}), kind = el("span", "", "dk-pages-kind"), move = by => { program.pages.splice(index, 1); program.pages.splice(index + by, 0, page); done(); };
        attachIconTo(kind, isListPage(page) ? "pageList" : "pageButtons");
        kind.title = localize(isListPage(page) ? "Ablauf" : "Tasten");
        name.setAttribute("aria-label", localize("Name"));
        name.addEventListener("change", () => { const value = name.value.trim(); if (value) page.name = value; done(); });
        const number = (key, label, rest) => { const input = Object.assign(document.createElement("input"), {type: "number", value: page[key] ?? (key === "fade" ? .3 : 0), ...rest}); input.title = localize(label); input.setAttribute("aria-label", `${page.name}: ${localize(label)}`); input.addEventListener("change", () => { if (Number.isFinite(input.valueAsNumber)) page[key] = Math.min(Number(rest.max), Math.max(Number(rest.min), key === "priority" ? Math.trunc(input.valueAsNumber) : input.valueAsNumber)); done(); }); return input; };
        const up = iconButton("Nach oben", "up", () => move(-1), "dk-tool"), down = iconButton("Nach unten", "down", () => move(1), "dk-tool");
        up.disabled = index === 0; down.disabled = index === program.pages.length - 1;
        row.append(kind, name, number("fade", "Überblendzeit in Sekunden", {min: 0, max: 600, step: .1}), number("priority", "Priorität", {min: -100, max: 100, step: 1}), up, down, iconButton("Duplizieren", "copy", () => { duplicatePage(page); draw(); }, "dk-tool"), iconButton("Seite löschen", "trash", async () => { if (await deletePage(page)) draw(); }, "dk-tool lk-danger"));
        list.append(row);
      });
      const titles = el("p", "", "dk-pages-titles");
      titles.append(el("span", "Name"), el("span", "Überblenden (s)"), el("span", "Priorität"));
      const make = kind => button(kind === "list" ? "Ablauf-Seite" : "Tasten-Seite", () => { content.closest("dialog")?.close(); newPage(kind); }, "", "plus");
      add.append(make("buttons"), make("list"));
      content.replaceChildren(...(program.pages.length ? [titles, list] : []), add);
    }
    draw();
    infoDialog("Live-Seiten verwalten", content);
  }

  /* ---------- list pages: one cuelist over the whole page ---------- */
  const lines = {page: null, ids: new Set(), panel: false}; // chosen lines of the page in front
  const onList = () => tab === "live" && isListPage(pageOf(activePane));
  const lineChoice = page => page && lines.page === page.id ? lines.ids : new Set();
  /** What the settings at the right are for: the chosen cues, or the list itself. */
  function pickedLines(page) {
    const item = listOf(page), cues = [...lineChoice(page)].filter(id => item.cues.includes(id) && program.cues[id]);
    return cues.length ? cues.map(id => ({kind: "line", id, cue: id})) : lines.panel ? [{list: item}] : [];
  }
  /** Stores a changed list. running: the cue that was on keeps being the running one at its new place. */
  function savedList(item, running = null) {
    engine.setProgram(program);
    engine.cuelistSeek(item.id, running === null ? engine.cuelistState(item.id).index : item.cues.indexOf(running));
    persist();
    render();
  }
  function changeList(page, run, choose = null) {
    const item = listOf(page), running = item.cues[engine.cuelistState(item.id).index] ?? null, result = run(item);
    const next = choose?.(result);
    if (next) Object.assign(lines, {page: page.id, ids: new Set(next)});
    savedList(item, running);
    return result;
  }
  const contentWords = cue => cue.items.map(item => (item.kind === "sequence" ? program.sequences : program.presets)[item.id]?.name).filter(Boolean);
  /** New cue in a list with everything that is on: presets, sequences and the values set by hand. */
  function newLine(page, place = {}) {
    if (isLocked()) return;
    const items = activeItems(), own = storeOverrides("Design"), id = uid();
    if (own) items.push({kind: "preset", id: own});
    program.cues[id] = {...newCue(freeName(localize("Neuer Cue"), new Set(Object.values(program.cues).map(cue => cue.name)))), items};
    listPages.nameNext(id);
    changeList(page, item => { insertCues(item, [id], place); numberAfter(program, item, [id]); return [id]; }, ids => ids);
  }
  /** Cues that no page uses any more leave the project. */
  function forgetCues(ids) {
    const used = new Set(program.pages.flatMap(page => page.items.flatMap(item => item.kind === "cuelist" ? item.cues : item.cue ? [item.cue] : [])));
    for (const id of ids) if (!used.has(id)) { engine.setCue(id, false, {force: true}); delete program.cues[id]; }
  }
  const removeFromList = (page, ids) => changeList(page, item => { const order = linesOf(item).map(line => line.id), at = order.findIndex(id => ids.includes(id)), gone = removeLines(item, ids); forgetCues(gone); const left = linesOf(item).map(line => line.id); return left.length ? [left[Math.min(at, left.length - 1)]] : []; }, next => next);
  const copyInList = (page, ids, place = null) => changeList(page, item => copyLines(program, item, ids, place), added => added);
  function dropOnList(page, entry, place) {
    if (entry?.kind==="lines" && !isLocked()) {
      const clip=draggedLines(program,entry);
      if (clip) changeList(page,item=>pasteLines(program,item,clip,place),ids=>ids);
      return;
    }
    const source = entry?.kind === "sequence" ? program.sequences[entry.id] : entry?.kind === "preset" ? program.presets[entry.id] : null;
    if (!source || isLocked()) return;
    if (place.side === "on" && program.cues[place.near]) return void changeList(page, () => { const {items} = program.cues[place.near]; if (!items.some(item => item.id === entry.id)) items.push({kind: entry.kind, id: entry.id}); return [place.near]; }, ids => ids);
    const id = uid();
    program.cues[id] = {...newCue(source.name), items: [{kind: entry.kind, id: entry.id}]};
    changeList(page, item => { insertCues(item, [id], place); numberAfter(program, item, [id]); return [id]; }, ids => ids);
  }
  const groupChoice = page => { let made = null; changeList(page, item => { made = groupLines(item, localize("Neue Gruppe"), [...lineChoice(page)].filter(id => item.cues.includes(id))); listPages.nameNext(made); return [made]; }, ids => ids); };
  function listMenu(event, page, line) {
    const ids = [...lineChoice(page)], item = listOf(page), cues = ids.filter(id => item.cues.includes(id)), locked = isLocked(), groups = ids.filter(id => item.groups?.some(group => group.id === id)), one = cues.length === 1 ? program.cues[cues[0]] : null;
    const all = groups.length ? [...cues, ...treeOf(item).filter(node => node.group && groups.includes(node.group.id)).flatMap(node => node.cues)] : cues, preset = one?.items.find(entry => entry.kind === "preset" && program.presets[entry.id]);
    openContextMenu(root, event, [
      ["Virtuelle Generalprobe …",()=>rehearsal(item),{disabled:!item.cues.length}],
      line?.kind === "cue" ? ["Diesen Cue jetzt starten", () => engine.cuelistTo(item.id, line.index), {icon: "play", combo: "Primary+Enter", disabled: cuesLocked()}] : false,
      line && !locked ? ["Umbenennen", () => activeList()?.rename(line.id), {icon: "edit", key: "F2"}] : false, preset && !locked ? ["Werte in Design bearbeiten", () => editPresetInDesign(preset.id)] : false, null,
      ...(locked ? [] : [["Neuer Cue", () => newLine(page, line ? {near: line.id, side: line.kind === "group" ? "inside" : "after"} : {}), {icon: "plus"}], ["Neue Gruppe", () => { let made; changeList(page, entry => { made = groupLines(entry, localize("Neue Gruppe"), [], line ? {near: line.id, side: "after"} : {}); listPages.nameNext(made); return [made]; }, next => next); }, {icon: "group"}],
        ["Gruppe aus der Auswahl", () => groupChoice(page), {disabled: !cues.length}], ["Gruppe auflösen", () => changeList(page, entry => { ungroupLines(entry, groups); return []; }, next => next), {disabled: !groups.length}], null,
        ["Ausschneiden", () => listClip("cut"), {combo: "Primary+X", disabled: !ids.length}], ["Kopieren", () => listClip("copy"), {combo: "Primary+C", icon: "copy", disabled: !ids.length}], ["Einfügen", () => listClip("paste"), {combo: "Primary+V", disabled: !clipboard}], ["Duplizieren", () => listClip("duplicate"), {combo: "Primary+Shift+D", disabled: !ids.length}], null,
        ["Beim GO überspringen", () => changeList(page, entry => { const left = new Set(entry.skip ?? []), skip = !all.every(id => left.has(id)); for (const id of all) if (skip) left.add(id); else left.delete(id); if (left.size) entry.skip = [...left]; else delete entry.skip; }), {disabled: !all.length, checked: all.length > 0 && all.every(id => item.skip?.includes(id))}],
        ["Neu nummerieren", () => changeList(page, entry => renumber(program, entry, all)), {disabled: !all.length}], ["Nummern entfernen", () => changeList(page, entry => stripNumbers(program, entry, all)), {disabled: !all.length}], null,
        ["Löschen", () => removeFromList(page, ids), {icon: "trash", danger: true, disabled: !ids.length}], ["Cueliste einstellen", () => listSettings(page), {icon: "settings"}]])]);
  }
  function listSettings(page) { Object.assign(lines, {page: page.id, ids: new Set(), panel: !lines.panel || lines.ids.size > 0}); render(); }
  /** Cut, copy, paste, duplicate and delete in a list. Cues can go from buttons into a list and back. */
  function listClip(what) {
    const page = pageOf(activePane), ids = [...lineChoice(page)], item = listOf(page);
    if (isLocked()) return false;
    if (what === "paste") {
      const clip = clipboard?.lines ?? (clipboard?.items ? {nodes: clipboard.items.flatMap(entry => entry.cue ? [{cue: entry.cue}] : entry.kind === "cuelist" ? entry.cues.map(cue => ({cue})) : []), cues: clipboard.cues} : null);
      if (!clip?.nodes.length) return false;
      const last = linesOf(item).filter(line => ids.includes(line.id)).at(-1);
      changeList(page, entry => pasteLines(program, entry, clip, last ? {near: last.id, side: "after"} : {}), added => added);
      return true;
    }
    if (!ids.length) return false;
    if (what === "copy" || what === "cut") { const clip = clipLines(program, item, ids); clipboard = {items: [], cues: clip.cues, lines: clip}; }
    if (what === "duplicate") copyInList(page, ids);
    if (what === "cut" || what === "delete") removeFromList(page, ids);
    return true;
  }
  const activeList = () => body.querySelectorAll(".lk-pane")[Math.min(activePane, panes.length - 1)]?.querySelector(".dk-list") ?? body.querySelector(".dk-list");
  function listKey(event) {
    const primary = mac ? event.metaKey : event.ctrlKey, letter = event.key.toLowerCase();
    if (primary && !event.altKey && !event.shiftKey && ["c", "x", "v"].includes(letter)) return listClip({c: "copy", x: "cut", v: "paste"}[letter]);
    return activeList()?.key(event, primary) ?? false;
  }
  /** A list with the cues of a page of buttons (frames become groups), or the other way round. Every cue is a copy. */
  function listFromButtons(page) {
    const sorted = [...page.items].filter(item => item.cue && program.cues[item.cue]).sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x), frames = page.items.filter(item => item.kind === "frame"), used = new Set(), nodes = [];
    for (const item of sorted) {
      if (used.has(item.id)) continue;
      const frame = frames.find(entry => entry.members?.includes(item.id)), inside = frame ? sorted.filter(entry => frame.members.includes(entry.id)) : [item];
      for (const entry of inside) used.add(entry.id);
      nodes.push(...(frame && frame.name ? [{group: {id: uid(), name: frame.name}, cues: inside.map(entry => entry.cue)}] : inside.map(entry => ({cue: entry.cue}))));
    }
    const cues = Object.fromEntries(sorted.map(item => [item.cue, program.cues[item.cue]]));
    addPage(freeName(localize("Ablauf"), new Set(program.pages.map(item => item.name))), "list", created => pasteLines(program, created.items[0], {nodes, cues}, {}));
  }
  function buttonsFromList(page) {
    const item = listOf(page), clip = clipLines(program, item, linesOf(item).map(line => line.id).concat(item.cues));
    if (!clip) return;
    addPage(freeName(`${page.name.slice(0, 50)} – ${localize("Tasten")}`, new Set(program.pages.map(entry => entry.name))), "buttons", created => {
      let top = 10;
      for (const node of clip.nodes) {
        const ids = node.group ? node.cues : [node.cue], from = top, inset = node.group ? 26 : 0;
        const loose = !node.group && created.last ? created.last : null;
        if (loose && loose.count % 6) top = loose.top;
        ids.forEach((id, index) => { const cueId = uid(), copy = structuredClone(clip.cues[id]), place = loose && loose.count % 6 ? loose.count % 6 : index % 6; delete copy.shortcut; delete copy.scene; program.cues[cueId] = copy; created.items.push({kind: "button", id: `${created.id}-${uid().slice(0, 8)}`, cue: cueId, color: null, behavior: "toggle", rect: {x: 20 + place * 130, y: top + inset + Math.floor(index / 6) * 50, width: 130, height: 50}}); });
        if (node.group) { const high = Math.ceil(ids.length / 6) * 50 + 36; created.items.push({kind: "frame", id: `${created.id}-${uid().slice(0, 8)}`, name: node.group.name, members: [], rect: {x: 10, y: from, width: 800, height: high}}); top = from + high + 10; created.last = null; }
        else { created.last = {top, count: loose ? loose.count + 1 : 1}; if (created.last.count % 6 === 0) { top += 60; created.last = null; } else top = created.last.top + 60; }
      }
      delete created.last;
      updateFrames(created);
    });
  }
  /** Menu "Live": pages, the order of the evening and starting it. */
  function liveMenu() {
    const locked = isLocked(), page = pageOf(activePane), listed = onList(), ids = listed ? [...lineChoice(page)] : [], cues = listed ? ids.filter(id => listOf(page).cues.includes(id)) : [], step = by => { const at = program.pages.indexOf(page); tab = "live"; showPage(program.pages[(at + by + program.pages.length) % program.pages.length].id); };
    const list = firstCuelist(), off = cuesLocked() || !list;
    return [["GO · Nächster Cue", nextCue, {key: localize("Leertaste"), disabled: off}], ["Voriger Cue", () => engine.cuelistBack(list.id), {combo: "Shift+Enter", disabled: off}], [list && engine.cuelistState(list.id).paused ? "Fortsetzen" : "Pause",()=>engine.cuelistPause(list.id,!engine.cuelistState(list.id).paused),{disabled:off || !engine.cuelistState(list.id).running}], ["Ablauf stoppen", () => engine.cuelistStop(list.id), {disabled: off}],
      ["Virtuelle Generalprobe …",()=>rehearsal(list),{disabled:!list}],["Cues prüfen …",()=>infoDialog("Cues prüfen",cueAudit())], ["Übergang prüfen …", () => showTransition(), {disabled: Object.keys(program.cues).length < 2}], ["Gewählten Cue starten", () => activeList()?.key({key: "Enter"}, true), {combo: "Primary+Enter", disabled: off || !cues.length}], ["Alle Cues aus", () => { engine.deactivateAll(); render(); }, {combo: "Shift+Backspace", disabled: cuesLocked()}], null,
      ["Neuer Cue", () => listed ? newLine(page, ids.length ? {near: ids.at(-1), side: "after"} : {}) : cueFromPalette(page), {combo: "Primary+Alt+N", disabled: locked || !page}], ["Neue Gruppe", () => cues.length ? groupChoice(page) : activeList() && changeList(page, item => { const made = groupLines(item, localize("Neue Gruppe"), [], ids.length ? {near: ids.at(-1), side: "after"} : {}); listPages.nameNext(made); return [made]; }, next => next), {combo: "Primary+Shift+N", disabled: locked || !listed}],
      ["Neu nummerieren", () => changeList(page, item => renumber(program, item, cues.length > 1 ? cues : item.cues)), {disabled: locked || !listed}], ["Nummern entfernen", () => changeList(page, item => stripNumbers(program, item, cues.length > 1 ? cues : [...item.cues])), {disabled: locked || !listed}], null,
      ["Vorige Seite", () => step(-1), {combo: "Primary+ArrowUp", disabled: program.pages.length < 2}], ["Nächste Seite", () => step(1), {combo: "Primary+ArrowDown", disabled: program.pages.length < 2}], null,
      ["Neue Tasten-Seite …", () => newPage("buttons"), {disabled: locked}], ["Neue Ablauf-Seite …", () => newPage("list"), {disabled: locked}], listed ? ["Tasten-Seite aus diesem Ablauf", () => buttonsFromList(page), {disabled: locked || !listOf(page).cues.length}] : ["Ablauf-Seite aus diesen Tasten", () => listFromButtons(page), {disabled: locked || !page?.items.some(item => item.cue)}],
      ["Seite einstellen …", () => pageSettings(page), {disabled: locked || !page}], ["Seiten verwalten …", managePages, {combo: "Primary+Shift+Alt+L", disabled: locked}]];
  }

  const freeName = (base, taken) => { let name = base; for (let number = 2; taken.has(name); number++) name = `${base} ${number}`; return name; };
  function newElement(page, kind, rect) {
    if (!page) return status("Lege zuerst eine Live-Seite an.", "warning");
    const taken = new Set([...Object.values(program.cues).map(cue => cue.name), ...page.items.map(item => item.name ?? item.text)]);
    const items = kind === "button" || kind === "fader" ? activeItems() : [];
    // A new button takes over what is on: chosen presets and the values set by hand.
    const own = kind === "button" || kind === "fader" ? storeOverrides("Design") : null;
    if (own) { items.push({kind: "preset", id: own}); status("Die Werte von Hand stecken jetzt auch im neuen Cue."); }
    const item = addElement(program, page, kind, {name: freeName(localize({button: "Neuer Cue", fader: "Fader", cuelist: "Ablauf", frame: "Rahmen", text: "Text"}[kind]), taken), items, rect});
    chosen = new Set([item.id]);
    engine.setProgram(program);
    persist();
    render();
  }
  const chosenOn = page => page?.items.filter(item => chosen.has(item.id)) ?? [];
  /** Changes elements of a page in one step. */
  function change(page, run, next) {
    const result = run();
    if (next) chosen = new Set(next(result) ?? []);
    engine.setProgram(program);
    persist();
    render();
  }
  const duplicate = (page, ids) => change(page, () => pasteElements(program, page, copyElements(program, page, ids)), added => added);
  function remove(page, ids) {
    change(page, () => { for (const cue of removeElements(program, page, ids)) engine.setCue(cue, false, {force: true}); }, () => []);
  }
  const arrange = (page, items, direction) => change(page, () => { for (const [id, rect] of arrangeElements(items, direction)) page.items.find(item => item.id === id).rect = rect; joinFrame(page, items.map(item => item.id)); });
  const resizeLike = (page, items) => change(page, () => { for (const [id, rect] of sameSize(items.filter(item => item.kind !== "frame"), ["width", "height"])) page.items.find(item => item.id === id).rect = rect; });
  function moveElements(page, items, target) {
    const to = program.pages.find(item => item.id === target);
    if (!to) return;
    change(page, () => moveToPage(program, page, to, items.map(item => item.id)), added => added);
    if (!panes.includes(to.id)) showPage(to.id);
  }
  const paste = page => {
    if (clipboard?.lines && page) return change(page, () => {
      const added = [];
      for (const node of clipboard.lines.nodes) for (const id of node.group ? node.cues : [node.cue]) { if (!clipboard.cues[id]) continue; const cue = uid(), copy = structuredClone(clipboard.cues[id]), item = {kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue, rect: freeSlot(page), color: null, behavior: "toggle"}; delete copy.shortcut; delete copy.scene; program.cues[cue] = copy; page.items.push(item); added.push(item.id); }
      return added;
    }, added => added);
    if (clipboard && page) change(page, () => pasteElements(program, page, clipboard), added => added);
  };
  /** Commands for chosen elements, used by the settings panel and the right-click menu. */
  const elementActions = (page, items) => {
    const ids = items.map(item => item.id);
    return [
      ["Duplizieren", () => duplicate(page, ids), {icon: "copy"}],
      ...(items.filter(item => item.kind !== "frame").length > 1 ? [["Nebeneinander anordnen", () => arrange(page, items, "row"), {icon: "columns"}], ["Untereinander anordnen", () => arrange(page, items, "column"), {icon: "list"}], ["Gleiche Größe", () => resizeLike(page, items), {icon: "box"}]] : []),
      ["Löschen", () => remove(page, ids), {icon: "trash", danger: true}]
    ];
  };
  elementActions.move = moveElements;
  const inspector = createInspector({getProgram: () => program, commit, persist: () => persist(), palette: () => flatten(program.palette).filter(node => (node.kind === "sequence" ? program.sequences : program.presets)[node.id]),
    activeItems: () => activeItems(), openDesign: id => editPresetInDesign(id), actions: elementActions, showTransition});

  function elementMenu(event, page, item, spot) {
    if (isLocked()) return;
    activePane = Math.max(0, panes.indexOf(page.id));
    const entries = [];
    if (item) {
      if (!chosen.has(item.id)) { chosen = new Set([item.id]); if (editing) render(); }
      const items = chosenOn(page), ids = items.map(entry => entry.id), cue = program.cues[item.cue];
      if (!editing) entries.push(["Einstellungen …", () => { editing = true; tab = "live"; chosen = new Set(ids); render(); }, {icon: "settings"}]);
      const only = items.length === 1 && cue?.items.length === 1 && cue.items[0].kind === "preset" && program.presets[cue.items[0].id] ? cue.items[0].id : null;
      if (items.length === 1) entries.push(["Umbenennen", () => { const id = items[0].id; editing = true; tab = "live"; chosen = new Set([id]); render(); renameElement(page, id); }, {icon: "edit", key: "F2"}]);
      if (only) entries.push(["Werte in Design bearbeiten", () => editPresetInDesign(only), {icon: "edit"}]);
      if (cue && items.length === 1) entries.push(["Übergang prüfen …", () => showTransition(item)]);
      if (items.length > 1 && items.some(entry => entry.kind === "button")) entries.push(["Rahmen um die Auswahl", () => frameAround(page, items), {icon: "box"}]);
      const adjustable=items.filter(entry=>["frame","button","fader","cuelist"].includes(entry.kind));
      if (adjustable.length===1) entries.push(["Reglereinstellungen kopieren",()=>{modifierClipboard=copyModifiers(adjustable[0]);}]);
      if (adjustable.length) entries.push(["Reglereinstellungen einfügen",()=>change(page,()=>{
        for (const entry of adjustable) copyModifiers(modifierClipboard,entry);
      }),{disabled:!modifierClipboard}]);
      entries.push(null, ["Kopieren", () => { clipboard = copyElements(program, page, ids); }, {icon: "copy"}], ...elementActions(page, items).slice(0, -1), null);
      for (const other of program.pages.filter(entry => entry !== page).slice(0, 8)) entries.push([`${localize("Verschieben nach")} „${other.name}“`, () => moveElements(page, items, other.id), {icon: "arrowRight", own: true}]);
      entries.push(null, elementActions(page, items).at(-1));
    } else {
      const sizes = {button: [120, 40], fader: [60, 180], cuelist: [260, 240], frame: [320, 220], text: [160, 24]};
      for (const [kind, label] of Object.entries(elementNames)) entries.push([`${label} anlegen`, () => { editing = true; const large = kind === "cuelist" ? Math.min(2.4, Math.max(1, 1 / (spot[2] || 1))) : 1; newElement(page, kind, {x: spot[0], y: spot[1], width: Math.round(sizes[kind][0] * large / 5) * 5, height: Math.round(sizes[kind][1] * large / 5) * 5}); }, {icon: elementIcons[kind]}]);
      entries.push(null, ["Einfügen", () => { editing = true; paste(page); }, {icon: "copy", disabled: !clipboard}], ["Seite einstellen", () => pageSettings(page), {icon: "settings"}],
        [editing ? "Fertig" : "Live-Seite bearbeiten", () => { editing = !editing; chosen = new Set(); render(); }, {icon: "edit"}]);
    }
    const open = editing;
    openContextMenu(root, event, entries);
    if (!open) chosen = new Set();
  }
  /** New frame that encloses the chosen elements. */
  function frameAround(page, items) {
    const rects = items.map(item => item.rect).filter(Boolean), left = Math.min(...rects.map(rect => rect.x)), top = Math.min(...rects.map(rect => rect.y));
    const rect = {x: Math.max(0, left - 8), y: Math.max(0, top - 26), width: Math.max(...rects.map(item => item.x + item.width)) - left + 16, height: Math.max(...rects.map(item => item.y + item.height)) - top + 34};
    editing = true;
    newElement(page, "frame", rect);
  }

  /** Buttons without a colour of their own show the colour of their light. */
  function contentColor(cueId) {
    if (!autoColors.has(cueId)) { const color = cueColor(program, cueId) ?? wheelCueColor(cueId); autoColors.set(cueId, color ? hex(color) : null); }
    return autoColors.get(cueId);
  }

  function freeSlot(page) {
    const taken = page.items.map(item => item.rect).filter(Boolean);
    for (let row = 0; row < 12; row++) for (let column = 0; column < 6; column++) {
      const rect = {x: 20 + column * 130, y: 20 + row * 70, width: 120, height: 60};
      if (!taken.some(other => rect.x < other.x + other.width && other.x < rect.x + rect.width && rect.y < other.y + other.height && other.y < rect.y + rect.height)) return rect;
    }
    return {x: 20, y: 20 + taken.length * 10, width: 120, height: 60};
  }

  function flatten(nodes) { return nodes.flatMap(node => node.kind === "group" ? flatten(node.children) : [node]); }

  /** Presets and sequences switched on in the palette, as content for a cue. */
  function activeItems() {
    return flatten(program.palette).filter(node => node.kind === "preset" ? engine.presetActive(node.id) : engine.sequenceActive(node.id)).map(({kind, id}) => ({kind, id}));
  }
  function cueFromPalette(page) {
    if (!page) return status("Lege zuerst eine Live-Seite an.", "warning");
    const items = activeItems();
    const designPreset = storeOverrides("Design");
    if (designPreset) items.push({kind: "preset", id: designPreset});
    if (!items.length) return status("Aktiviere zuerst Presets in der Preset-Palette oder stelle Geräte in der Design-Ansicht ein.", "warning");
    dialog("Neuer Cue", [["name", "Name", "Neuer Cue", {required: true, maxLength: 60}]], ({name}) => {
      engine.clearOverrides();
      addCue(page, name.trim(), items, freeSlot(page));
    });
  }
  function addCue(page, name, items, rect) {
    const cueId = uid();
    program.cues[cueId] = {...newCue(name), items};
    page.items.push({kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue: cueId, rect, color: null, behavior: "toggle"});
    engine.setProgram(program);
    persist();
    render();
  }

  /** The light that is on right now as a preset. */
  function storeStage() {
    const fixtures = capturePreset(program, engine.preview().values);
    if (!Object.keys(fixtures).length) return status("Gerade leuchtet kein Gerät.", "warning");
    dialog("Bühne als Preset speichern", [["name", "Name", "Neues Preset", {required: true, maxLength: 60}]], ({name}) => {
      const id = uid();
      program.presets[id] = {name: name.trim().slice(0, 60), fixtures, effects: []};
      program.palette.push({kind: "preset", id});
      engine.setProgram(program);
      persist();
      render();
      status(`Preset „${program.presets[id].name}“ mit ${Object.keys(fixtures).length} Geräten gespeichert. Laufende Effekte sind als Momentaufnahme enthalten.`);
    });
  }
  const describeFixture = uuid => { const fixture = lichtregieFixture(uuid); return {id: fixture?.id ?? null, name: fixture?.name ?? program.fixtures[uuid]?.name ?? "", model: fixture?.definition?.model ?? fixture?.profile ?? ""}; };
  function savePresetFile(ids) {
    const file = exportPresets(program, ids, describeFixture), count = Object.keys(file.presets).length + Object.keys(file.sequences).length;
    if (!count) return status("Es gibt keine Presets zum Exportieren.", "warning");
    const link = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify(file)], {type: "application/json"}));
    link.href = url;
    link.download = "PGB-Light-Presets.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  presetInput.addEventListener("change", async () => {
    const file = presetInput.files?.[0];
    presetInput.value = "";
    if (!file || isLocked()) return;
    let result = null;
    try { result = importPresets(program, JSON.parse(await file.text()), describeFixture, file.name.replace(/\.[^.]+$/, "").slice(0, 60)); } catch { /* No preset file, said below. */ }
    if (!result) return status("Diese Datei enthält keine Presets von PGB Light.", "error");
    engine.setProgram(program);
    persist();
    render();
    status(`${result.presets} Presets und ${result.sequences} Sequenzen importiert.${result.missing ? ` ${result.missing} Geräte daraus gibt es in diesem Projekt nicht.` : ""}`, result.missing ? "warning" : "info");
  });

  // Design view
  function editPresetInDesign(presetId) {
    const preset = program.presets[presetId];
    if (!preset) return;
    engine.clearOverrides();
    for (const [uuid, entry] of Object.entries(preset.fixtures ?? {})) overrideFrom(uuid, entry);
    selection = new Set(Object.keys(preset.fixtures ?? {}).filter(uuid => program.fixtures[uuid]));
    editingPreset = presetId;
    palette.reset();
    tab = "design";
    render();
  }

  /** Design view: columns of the chosen fixtures; the preset that is being changed is named above. */
  function designPanel() {
    design.refresh();
    return design.node;
  }
  function designTools() {
    const count = selection.size, only = count === 1 ? [...selection][0] : null;
    if (editingPreset && program.presets[editingPreset]) {
      barLeft.append(el("small", "Preset bearbeiten", "dk-muted"), named("strong", program.presets[editingPreset].name, "lk-chosen"));
      tools.append(button("Abbrechen", () => { editingPreset = null; engine.clearOverrides(); render(); }, "dk-tool dk-text"), button("Preset aktualisieren", () => updatePreset(), "lk-primary", "check"));
      return;
    }
    if (count) barLeft.append(only ? named("strong", fixtureName(only), "lk-chosen") : el("strong", `${count} Geräte`, "lk-chosen"));
    if (count) tools.append(dropdown("Spalten", "columns", () => [...design.columns().map(item => [`${localize(item.title)}${item.hidden && item.set ? ` (${localize("von Hand eingestellt")})` : ""}`, () => { design.toggle(item.name); refreshDesignBar(); }, {icon: item.hidden ? null : "check", gap: true, own: true}]), null, ["Alle zeigen, übliche Reihenfolge", () => { design.reset(); refreshDesignBar(); }, {disabled: !design.changed, gap: true}]], "dk-tool dk-drop"));
    if (engine.overrides().size) tools.append(button("Verwerfen", () => clearManual(), "dk-tool dk-text"), button("Als Preset speichern", () => presetFromManual(), "lk-primary", "save"));
  }
  function updatePreset() {
    const preset = program.presets[editingPreset];
    preset.fixtures = overrideFixtures();
    engine.clearOverrides();
    engine.setProgram(program);
    persist();
    status(`Preset „${preset.name}“ aktualisiert.`);
    editingPreset = null;
    render();
  }
  function nothingChosen() {
    const box = el("div", "", "dk-nothing");
    if (!Object.keys(program.fixtures).length) {
      const row = el("div", "", "lk-actions");
      row.append(button("Patch öffnen", () => openPatch(), "lk-primary", "patch"), button("Lightkey-Projekt importieren", () => fileInput.click(), "", "upload"));
      box.append(el("p", "Noch keine Geräte. Trage sie im Patch ein, dann stehen sie hier."), row);
    } else box.append(el("p", "Klicke oben ein Gerät an oder ziehe einen Rahmen um mehrere. Hier erscheinen dann Dimmer, Farbe, Position und alles, was die Geräte können."));
    return box;
  }
  /** Name for a preset after what it contains. */
  function presetName(fixtures) {
    const entries = Object.values(fixtures), features = new Set(entries.flatMap(entry => entry.features)), color = entries.find(entry => entry.segments?.[0]?.color)?.segments[0].color, names = [];
    if (features.has("Color") && color) {
      const near = [["Weiß", [1, 1, 1]], ["Warmweiß", [1, .78, .56]], ["Rot", [1, 0, 0]], ["Orange", [1, .48, 0]], ["Gelb", [1, .83, 0]], ["Grün", [0, 1, .25]], ["Cyan", [0, .9, 1]], ["Blau", [0, .25, 1]], ["Violett", [.54, 0, 1]], ["Magenta", [1, 0, .78]]];
      names.push(localize(near.map(([name, value]) => [name, value.reduce((sum, part, axis) => sum + (part - color[axis]) ** 2, 0)]).sort((a, b) => a[1] - b[1])[0][0]));
    }
    if (!names.length) for (const [uuid, entry] of Object.entries(fixtures)) { const wheel = wheelFor(uuid), slot = wheel?.slots.find(({index}) => index === entry.custom?.[wheel.key]?.[0]); if (slot) { names.push(localize(slot.name)); break; } }
    if (features.has("PanTilt")) names.push(localize("Position"));
    if (features.has("Intensity") && !names.length) names.push(`${Math.round((entries.find(entry => entry.segments?.[0]?.intensity !== undefined)?.segments[0].intensity ?? 1) * 100)} %`);
    return names.join(", ") || localize("Neues Preset");
  }
  function presetFromManual() {
    const fixtures = overrideFixtures();
    if (!Object.keys(fixtures).length) return status("Stelle zuerst Geräte ein.", "warning");
    dialog("Neues Preset", [["name", "Name", presetName(fixtures), {required: true, maxLength: 60}]], ({name}) => {
      const id = storeOverrides(name.trim());
      if (!id) return;
      palette.place({kind: "preset", id});
      engine.clearOverrides();
      engine.setPreset(id, true);
      persist();
      render();
    });
  }

  /** Current Design overrides as preset fixture data. */
  function overrideFixtures(only) {
    const fixtures = {};
    for (const [uuid, entry] of engine.overrides()) {
      if (only && !only.includes(uuid)) continue;
      fixtures[uuid] = structuredClone(entry.data);
    }
    return fixtures;
  }

  /** Turns current Design overrides into a preset; returns its id. */
  function storeOverrides(name, only) {
    const fixtures = overrideFixtures(only);
    if (!Object.keys(fixtures).length) return null;
    const id = uid();
    program.presets[id] = {name, fixtures, effects: []};
    engine.setProgram(program);
    return id;
  }

  /* ---------- keys ---------- */
  const firstCuelist = () => pageOf(activePane)?.items.find(item => item.kind === "cuelist");
  const nextCue = () => { const list = firstCuelist(); if (list) engine.cuelistGo(list.id); };
  const inDesign = () => tab === "design";
  // when: where a key works and is listed; no value: everywhere in the desk.
  const shortcuts = [
    {keys: ["Space", "Enter"], label: "GO der ersten Cueliste auf der Seite", run: nextCue, cue: true, when: () => !inDesign()},
    {keys: ["Shift+Enter"], label: "Cueliste einen Schritt zurück", run: () => { const list = firstCuelist(); if (list) engine.cuelistBack(list.id); }, cue: true, when: () => !inDesign()},
    {keys: ["Digit1", "Digit9"], label: "Live-Seite 1 bis 9 anzeigen", range: true, when: () => !inDesign()},
    {keys: ["Primary+D"], label: "Design öffnen", run: () => { tab = "design"; render(); }, edit: true},
    {keys: ["Primary+L"], label: "Live öffnen", run: () => { tab = "live"; render(); }},
    {keys: ["Primary+B"], label: "Blind-Modus an/aus", run: () => { engine.setBlind(engine.blind ? "exit" : "enter"); render(); }, edit: true},
    {keys: ["Primary+."], label: "Freeze an/aus", run: () => { engine.setFreeze(!engine.frozen); render(); }, edit: true},
    {keys: ["Primary+Shift+Backspace"], label: "Alle Einstellungen von Hand löschen", run: () => clearManual(), edit: true},
    {keys: ["Shift+B", "T"], label: "Tap Tempo", run: () => { engine.tap(); persist(true); }},
    {keys: ["Primary+Z"], label: "Rückgängig", run: () => travel("undo"), edit: true},
    {keys: ["Primary+Shift+Z"], label: "Wiederholen", run: () => travel("redo"), edit: true},
    {keys: ["G"], label: "Geteilte Ansicht an/aus", run: () => toggleSplit(), when: () => !inDesign()},
    {keys: ["Primary+Alt+J", "E"], label: "Live-Seite bearbeiten an/aus", run: () => { if (onList()) return; tab = "live"; editing = !editing; chosen = new Set(); render(); }, edit: true, when: () => !inDesign()},
    {keys: ["Primary+J"], label: "Bühne in der Vorschau bearbeiten", run: () => stage.setEditing(!stage.editing), edit: true},
    {keys: ["Shift+Backspace"], label: "Alle Cues aus", run: () => { engine.deactivateAll(); render(); }, cue: true, when: () => !inDesign()},
    {keys: ["Primary+Alt+L"], label: "Lichtpult sperren", run: () => { if (!lock.on) void closeLock(); }},
    {keys: ["?"], label: "Diese Übersicht öffnen", run: () => showShortcuts()}
  ];
  /** Keys that make sense right now, for the pane at the lower right: [title, [[keys, text]]]. */
  function keysNow() {
    const primary = mac ? "⌘" : "Strg", alt = mac ? "⌥" : "Alt", wheel = "Mausrad";
    if (stage.editing) return ["Bühne bearbeiten", [[["Ziehen"], "Geräte verschieben"], [["↑", "↓", "←", "→"], "In kleinen Schritten"], [["⇧", "Pfeil"], "In großen Schritten"], [[primary, "Ziehen"], "Ohne Einrasten"], [[alt, "Ziehen"], "Kopie eines Objekts"], [[alt, "Zeigen"], "Abstand messen"], [["Pfeil am Gerät"], "Richtung des Lichts"], [["Rechtsklick"], "Drehen, Strahl ausblenden"], [["Esc"], "Auswahl aufheben"]]];
    if (tab === "palette") return ["Effekt", [[["Klick"], "Farbe oder Vorlage ändern"], [["Ziehen"], "Punkt oder Farbe verschieben"], [["Doppelklick"], "Punkt hinzufügen, Regler zurücksetzen"], [["Entf"], "Punkt oder Farbe löschen"], [[primary, "D"], "Design öffnen"], [[primary, "L"], "Live öffnen"]]];
    if (tab === "live" && editing) return ["Live-Seite bearbeiten", [[["Klick"], "Einstellungen zeigen"], [["⇧", "Klick"], "Mehrere wählen"], [["↑", "↓", "←", "→"], "Verschieben"], [[primary, "C"], "Kopieren"], [[primary, "V"], "Einfügen"], [[primary, "D"], "Duplizieren"], [["Entf"], "Löschen"], [["E"], "Fertig"]]];
    if (onList()) return ["Ablauf", [[["Leertaste"], "Nächster Cue"], [["⇧", "⏎"], "Voriger Cue"], [["Doppelklick"], "Diesen Cue starten"], [["↑", "↓"], "Cue wählen"], [["⏎"], "Umbenennen"], [["Ziehen"], "Reihenfolge ändern"], [[alt, "Ziehen"], "Kopieren"], [["Entf"], "Löschen"], [["1", "–", "9"], "Live-Seite wählen"]]];
    if (tab === "live") return ["Live", [...(firstCuelist() ? [[["Leertaste"], "Nächster Cue"], [["⇧", "⏎"], "Voriger Cue"]] : []), [["1", "–", "9"], "Live-Seite wählen"], [["⇧", "B"], "Tempo klopfen"], [[primary, "D"], "Design öffnen"], [[primary, "B"], "Blind"], [[primary, "."], "Freeze"], [["⇧", "⌫"], "Alle Cues aus"], [["E"], "Seite bearbeiten"]]];
    if (!selection.size) return ["Vorschau", [[["Klick"], "Gerät wählen"], [["Ziehen"], "Mehrere wählen"], [[primary, "A"], "Alle wählen"], [["P", "1", "2"], "Kurznamen tippen"], [[alt, wheel], "Zoom"], [["Leertaste", "Ziehen"], "Verschieben"], [[primary, "L"], "Live öffnen"]]];
    const change = {dimmer: [[["↑", "↓"], "Heller, dunkler"], [["0", "–", "100"], "Wert tippen"]], zoom: [[["↑", "↓"], "Größer, kleiner"], [["0", "–", "100"], "Wert tippen"]], color: [[["↑", "↓"], "Farbton"], [["←", "→"], "Sättigung"]], position: [[["←", "→"], "Pan"], [["↑", "↓"], "Tilt"], [["⇧", "Pfeil"], "10°-Schritte"], [["Nummernblock"], "Richtung"], [["⇧", "Ziehen"], "Nur Pan"], [[alt, "Ziehen"], "Nur Tilt"]]}[design.active] ?? [];
    return ["Design", [...change, ...design.keys.map(([letter, title]) => [[letter], title]), ...(stage.items.some(item => item.moving && selection.has(item.uuid)) ? [[["Halten"], "Position in der Vorschau"]] : []),
      [[mac ? "⌘" : "⇧", wheel], "Dimmer"], ...(design.active ? [[["Entf"], "Wert zurücknehmen"]] : []), [["Esc"], "Auswahl aufheben"]]];
  }
  let keysShown = "";
  function renderKeys() {
    const [title, rows] = keysNow(), key = JSON.stringify([title, rows]);
    if (key === keysShown && corner.firstElementChild?.classList.contains("dk-keys")) return;
    keysShown = key;
    const box = el("section", "", "dk-keys"), list = el("dl");
    box.append(el("h3", `${localize("Tasten")} – ${localize(title)}`));
    for (const [keys, text] of rows) { const dt = el("dt"); for (const name of keys) dt.append(name === "–" ? "–" : el("kbd", name)); list.append(dt, el("dd", text)); }
    box.append(list);
    corner.replaceChildren(box);
  }
  const keyText = key => key === "?" ? "?" : shortcutLabel(key, mac);

  /** Keys while a live page is edited: copy, paste, duplicate, delete, nudge. */
  function editKey(event) {
    if (!editing || tab !== "live" || isLocked() || onList()) return false;
    const page = pageOf(activePane), items = chosenOn(page), ids = items.map(item => item.id);
    const primary = mac ? event.metaKey : event.ctrlKey, key = event.key.toLowerCase();
    if (primary && !event.altKey && !event.shiftKey) {
      if (key === "v") { if (!clipboard) return false; paste(page); return true; }
      if (!ids.length) return false;
      if (key === "c") { clipboard = copyElements(program, page, ids); return true; }
      if (key === "x") { clipboard = copyElements(program, page, ids); remove(page, ids); return true; }
      if (key === "d") { duplicate(page, ids); return true; }
      return false;
    }
    if (primary || event.altKey) return false;
    if (event.key === "Escape" && chosen.size) { chosen = new Set(); render(); return true; }
    if (event.key === "F2" && ids.length === 1) return renameElement(page, ids[0]);
    if (!ids.length) return false;
    if (event.key === "Delete" || event.key === "Backspace" && !event.shiftKey) { remove(page, ids); return true; }
    const [dx, dy] = {ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5]}[event.key] ?? [0, 0];
    if (!dx && !dy) return false;
    if (items.some(item => item.rect && (item.rect.x + dx < 0 || item.rect.y + dy < 0))) return true;
    change(page, () => { for (const item of items) if (item.rect) item.rect = {...item.rect, x: item.rect.x + dx, y: item.rect.y + dy}; joinFrame(page, ids); });
    return true;
  }

  function onKeyDown(event) {
    if (event.defaultPrevented || event.repeat || !host.offsetParent || !visible()) return;
    if (event.target.closest?.("input,textarea,select,[contenteditable=true],dialog") || document.querySelector("dialog[open]")) return;
    if (["Enter", " "].includes(event.key) && event.target.closest?.("button,a,summary,[role=button]") && !event.target.closest(".lk-cue,.lk-tabs,.lk-fixture")) return;
    if (onList() && listKey(event)) { event.preventDefault(); return; }
    if (editKey(event)) { event.preventDefault(); return; }
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    const key = event.key === "?" ? "?" : ["Enter", "Backspace", ".", " "].includes(event.key) && !event.altKey ? `${event.ctrlKey || event.metaKey ? "Primary+" : ""}${event.shiftKey ? "Shift+" : ""}${event.key === " " ? "Space" : event.key}` : keyboardShortcut(event, mac);
    // Keys of the active PGB Light keyboard profile (for example GO or blackout) keep working.
    if (key && reservedKey(key)) return;
    if (!stage.editing && !editing && !isLocked() && selection.size && (mac ? event.metaKey : event.ctrlKey) && !event.shiftKey && !event.altKey && ["c", "v"].includes(event.key.toLowerCase())) { if (event.key.toLowerCase() === "c" ? copySettings([...selection]) : pasteSettings([...selection])) event.preventDefault(); return; }
    if (inDesign() && !stage.editing && !isLocked() && selection.size && design.key(event)) { event.preventDefault(); return; }
    if (stage.editing && !isLocked() && stageTools.key(event, mac ? event.metaKey : event.ctrlKey)) { event.preventDefault(); return; }
    // On the Live page the space bar always means GO, also after a click into the preview. Elsewhere it moves the picture while it is held.
    if (!(event.key === " " && !inDesign() && !stage.editing) && stage.key(event)) { event.preventDefault(); return; }
    if (inDesign() && !isLocked() && plain && event.key.length === 1 && /[\p{L}\p{N}]/u.test(event.key) && !selection.size) { if (stage.typeName(event.key)) event.preventDefault(); return; }
    if (!key) return;
    const digit = /^Digit([1-9])$/.exec(key);
    if (digit) {
      const page = program.pages[Number(digit[1]) - 1];
      if (page) { event.preventDefault(); tab = "live"; showPage(page.id); }
      return;
    }
    const shortcut = shortcuts.find(item => !item.range && item.keys.includes(key) && (item.when?.() ?? true));
    if (!shortcut) return;
    if (shortcut.edit && isTemplate()) { event.preventDefault(); void template.copy("live"); return; }
    if ((shortcut.edit && isLocked()) || (shortcut.cue && cuesLocked())) { event.preventDefault(); status("Das Lichtpult ist gesperrt.", "warning"); return; }
    event.preventDefault();
    shortcut.run();
  }
  document.addEventListener("keydown", onKeyDown);
  // A button clicked with the mouse does not keep the keyboard, otherwise the space bar would press it again instead of starting the next cue.
  host.addEventListener("click", event => { const pressed = event.detail && event.target.closest?.("button"); if (pressed && !pressed.closest("dialog") && !inDesign() && document.activeElement === pressed) pressed.blur(); });
  function showShortcuts() {
    const content = el("div", "", "lk-shortcuts");
    const table = (rows, head) => {
      const node = el("table", "", "lk-bindings");
      const header = el("tr");
      for (const text of head) header.append(el("th", text));
      node.append(header);
      for (const cells of rows) {
        const row = el("tr");
        cells.forEach((text, index) => {
          const td = el("td");
          if (index === 0) td.append(el("kbd", text)); else td.textContent = localize(text);
          row.append(td);
        });
        node.append(row);
      }
      return node;
    };
    content.append(el("h3", "Lichtpult"), table(shortcuts.map(item => [item.range ? `${keyText(item.keys[0])} … ${keyText(item.keys[1])}` : item.keys.map(keyText).join(" / "), item.label]), ["Taste", "Aktion"]),
      el("p", "Die Kürzel wirken nur, solange das Lichtpult geöffnet ist und kein Eingabefeld den Fokus hat. Zuordnungen aus dem Projekt und Tasten des aktiven PGB-Light-Tastaturprofils haben Vorrang.", "lk-hint"));
    const rows = control.bindingRows();
    content.append(el("h3", "Zuordnungen aus dem Projekt"));
    content.append(rows.length ? table(rows.map(row => [row.trigger, row.action]), ["Auslöser", "Aktion"]) : el("p", "Keine Zuordnungen. Lege sie unter „Tasten, MIDI, DMX und Joystick“ an.", "lk-hint"));
    infoDialog("Tastenkürzel", content);
  }

  /* ---------- drawing ---------- */
  /** Properties that are set by hand, for the field in the toolbar. */
  function manualWords() {
    const names = {Intensity: "Dimmer", Color: "Farbe", PanTilt: "Position", Shutter: "Shutter", Zoom: "Zoom"}, set = new Set();
    const overrides = engine.overrides();
    for (const entry of overrides.values()) for (const feature of entry.data.features) set.add(localize(names[feature] ?? "Funktion"));
    return {count: overrides.size, text: [...set].join(" · ")};
  }
  let manualShown = "";
  let manualTimer = 0;
  /** Something in the engine changed: field and buttons follow a moment later, also in a window that is not drawn. */
  const manualSoon = () => { manualTimer ||= setTimeout(() => { manualTimer = 0; if (visible() && renderManual()) { stage.refresh(); if (tab === "design") refreshDesignBar(); } }, 20); };
  function renderManual() {
    const {count, text} = manualWords(), running = program.cues[engine.runningCue]?.name ?? "", key = `${count}|${text}|${engine.blind}|${engine.frozen}|${running}`;
    if (key === manualShown) return false;
    manualShown = key;
    manual.dataset.set = String(count > 0);
    manualText.textContent = !count && running && !engine.blind && !engine.frozen ? running : count ? `${text} – ${localize(count === 1 ? "1 Gerät" : `${count} Geräte`)}` : localize(engine.blind ? "Blind: nur Vorschau" : engine.frozen ? "Ausgabe eingefroren" : "Einstellungen von Hand");
    clearButton.disabled = !count || isLocked();
    return true;
  }

  function render() {
    const locked = isLocked(), hasFixtures = Object.keys(program.fixtures).length > 0;
    if (locked && tab !== "extras") tab = "live";
    if (locked && stage.editing) return stage.setEditing(false);
    const editor = locked ? null : palette.editor, open = editor?.();
    if (tab === "palette" && !open) tab = "design";
    if (tab === "live" || tab === "design") shownPart = tab;
    const tabChanged = host.dataset.tab !== tab;
    if (tabChanged) stage.closePosition();
    host.dataset.tab = tab;
    host.dataset.locked = String(locked);
    host.dataset.editing = String(editing && tab === "live");
    for (const [key, node] of Object.entries(tabButtons)) node.setAttribute("aria-selected", String(key === tab));
    const openEffect = tab === "palette" ? palette.effect : null;
    effectTab.hidden = !openEffect;
    if (openEffect) { effectTab.replaceChildren(el("span", openEffect.title)); effectTab.setAttribute("aria-selected", "true"); effectTab.setAttribute("aria-haspopup", "menu"); }
    designTab.disabled = locked && !isTemplate();
    templateBand.hidden = !isTemplate();
    liveTab.title = localize(tab === "live" ? "Live-Seite wählen" : "Cues, Fader und Cuelisten auf Live-Seiten auslösen");
    const page = pageOf(activePane), listed = tab === "live" && isListPage(page);
    if (listed && editing) { editing = false; host.dataset.editing = "false"; }
    if (lines.page !== page?.id) Object.assign(lines, {page: page?.id ?? null, ids: new Set(), panel: false});
    host.dataset.listed = String(listed);
    // Without the preview nothing could be chosen in Design, so only Live can hide it.
    stage.node.hidden = divider.node.hidden = !hasFixtures || tab === "control" || tab === "extras" || !desk.preview && tab === "live" && !stage.editing;
    host.dataset.preview = String(!stage.node.hidden);
    masterColumn.hidden = !desk.master;
    if (extras) extras.hidden = tab !== "extras";
    body.hidden = tab === "extras";
    blindButton.setAttribute("aria-pressed", String(engine.blind));
    cancelBlind.hidden = !engine.blind;
    freezeButton.setAttribute("aria-pressed", String(engine.frozen));
    showMode();
    undoButton.disabled = locked || !history.canUndo;
    redoButton.disabled = locked || !history.canRedo;
    for (const node of [manageButton, blindButton, cancelBlind, freezeButton, fixtureButton, effectButton, stageButton, addButton, searchButton]) node.disabled = locked && !(node === stageButton && isTemplate());
    lockButton.setAttribute("aria-pressed", String(locked));
    lockButton.title = localize(locked ? "Gesperrt: klicken, um die Sperre aufzuheben" : "Lichtpult gegen Bearbeiten sperren");
    lockButton.setAttribute("aria-label", localize(locked ? "Gesperrt" : "Sperren"));
    attachIconTo(lockButton, locked ? "lock" : "unlock");
    manualShown = "";
    renderManual();
    // Head of the lower half
    tools.replaceChildren();
    barLeft.replaceChildren();
    if (tab === "live") {
      if (page && panes.length === 1) { barLeft.append(named("strong", page.name, "lk-chosen")); if (page.priority) barLeft.append(el("small", `${localize("Priorität")} ${page.priority}`, "lk-badge")); }
      if (editing && page) barLeft.append(iconButton("Seite einstellen", "settings", () => pageSettings(page), "dk-tool"));
      liveTools();
    } else if (tab === "design") designTools();
    else {
      const head = tab === "palette" ? palette.effect : null;
      if (head) {
        barLeft.append(iconButton("Zurück zum Preset", "arrowLeft", head.preset, "dk-tool"), named("strong", head.name, "lk-chosen"));
        const order = button("Reihenfolge", event => head.order(event), "dk-tool dk-text dk-order");
        order.setAttribute("aria-haspopup", "menu");
        tools.append(order, iconButton("Effekt entfernen", "trash", head.remove, "dk-tool"));
      } else barLeft.append(el("strong", {palette: "Preset bearbeiten", control: "Tasten, MIDI, DMX und Joystick", extras: "Gruppen und iPad"}[tab], "lk-chosen"));
      tools.append(button("Fertig", () => { if (tab === "palette") palette.close(); tab = locked ? "live" : shownPart; render(); }, "lk-primary", "check"));
    }
    // Lower half
    const scroll = tabChanged ? 0 : body.scrollTop;
    if (tab === "live") {
      const key = JSON.stringify([panes, activePane, editing, [...chosen], locked, cuesLocked(), touchRevision, program.pages.length]);
      if (tabChanged || key !== pageKey || !body.firstElementChild) {
        const old = [...body.querySelectorAll(".lk-canvas-fit")].map(node => [node.scrollLeft, node.scrollTop]);
        pageKey = key;
        body.replaceChildren(livePage());
        body.querySelectorAll(".lk-canvas-fit").forEach((node, index) => { node.resize(); if (old[index] && !tabChanged) [node.scrollLeft, node.scrollTop] = old[index]; });
      }
    } else if (tab === "design") { const panel = designPanel(); if (panel.parentElement !== body) body.replaceChildren(panel); }
    else if (tab === "extras") body.replaceChildren();
    else body.replaceChildren(tab === "palette" ? open : control.panel());
    body.scrollTop = scroll;
    // Right column: palette, below it the keys or the settings of the chosen elements.
    const picked = listed && !locked ? pickedLines(page) : editing && tab === "live" && !locked ? chosenOn(page) : [], withPalette = !locked && desk.palette && hasFixtures && tab !== "extras" && tab !== "control";
    if (withPalette) { const sidebar = palette.sidebar(); if (sidebar.parentElement !== side) side.replaceChildren(sidebar); }
    side.hidden = !withPalette;
    if (picked.length) corner.replaceChildren(inspector(page, picked)); else if (desk.keys && !locked && hasFixtures) renderKeys();
    corner.hidden = !picked.length && !(desk.keys && !locked && hasFixtures && tab !== "extras" && tab !== "control");
    corner.dataset.kind = picked.length ? "settings" : "keys";
    right.hidden = side.hidden && corner.hidden;
    host.dataset.side = String(!right.hidden);
    stage.refresh();
    host.dataset.arranging = String(stage.editing);
    stageColumn();
    divider.update();
    host.dataset.override = String(engine.blind || engine.frozen || cuesLocked());
    if (tabChanged) onTabChange(tab);
    liveWindows.refresh();
    if (signalPanel.shown) signalPanel.render();
    onRender();
  }

  function animate() {
    frame = requestAnimationFrame(animate);
    if (!visible()) return;
    if (!live) engine.follow();
    const plain = engine.preview(undefined, {advanceDark: !live || !liveAllowed() || engine.blind}), result = {...plain, values: withWheels(plain.values)}, level = engine.master * (grand ? grand.get() / 100 : 1);
    if (!stage.node.hidden) {
      stage.paint(result.values, level);
      const moves = Object.values(plain.darkMoves);
      const moving = moves.some(move => move.phase !== "cancelled" && move.phase !== "waiting");
      const held = moves.some(move => ["waiting", "cancelled"].includes(move.phase));
      stage.label(localize(engine.blind ? "Blind: nur Vorschau" : engine.frozen ? "Ausgabe eingefroren" : grand?.dark?.() ? "Licht aus" :
        held ? "Dunkelfahrt hält Geräte dunkel" : moving ? "Dunkelfahrt läuft" : live ? "" : "Vorschau"));
    }
    palette.tick();
    if (tab === "design") design.tick(result.values);
    if (tab === "live") {
      livePages.tick(body);
      grandBar.set(grand ? grand.get() / 100 : engine.master);
      cueBar.node.hidden = !grand || engine.master > .999;
      cueBar.set(engine.master);
      const words = engine.bpm.toFixed(engine.bpm % 1 ? 1 : 0);
      if (beatText.textContent !== words) beatText.textContent = words;
      beatDot.dataset.on = String(engine.beatPhase() < .16);
    }
    if (++ambientFrame % 10) return;
    if ((tab === "design" || tab === "palette") && !corner.hidden && corner.dataset.kind === "keys") renderKeys();
    // The window takes on the colour that is on stage.
    const tint = desk.tint ? stageTint(result.values, level) : null, ambient = tint ? hex(tint) : "none";
    if (ambient !== lastAmbient) { lastAmbient = ambient; root.dataset.tinted = String(Boolean(tint)); if (tint) root.style.setProperty("--dk-light", ambient); }
  }
  function refreshDesignBar() { tools.replaceChildren(); barLeft.replaceChildren(); designTools(); }

  // Start
  engine.setLocked(lock.on);
  syncFixtures();
  startHistory();
  const restored = restoreState();
  engine.subscribe(() => { manualSoon(); saveStateSoon(); });
  addEventListener("beforeunload", saveState);
  render();
  animate();
  control.reload();
  void completeStage();
  noteForeign();
  if (restored) status("Letzter Zustand des Lichtpults wiederhergestellt.");

  const api = {
    menus, clip, showShortcuts,
    openWindow: () => liveWindows.open(pageOf(activePane)?.id),
    /** Windows with Live pages that were open the last time. */
    restoreWindows() { const places = desk.windows; if (places.length && !liveWindows.count) liveWindows.restore(places); },
    hasPages: () => program.pages.length > 0,
    get part() { return tab; },
    refresh: render,
    importBytes,
    /** True when there is something to play. */
    get inUse() { return Object.keys(program.cues).length > 0 || program.pages.some(page=>page.items?.length); },
    setLive(on) { live = Boolean(on); render(); },
    /** The patch changed: take over new fixtures and forget removed ones. */
    patchChanged() { syncFixtures(); selection = new Set([...selection].filter(uuid => program.fixtures[uuid])); render(); },
    showTab(next) {
      if (!["live", "palette", "design", "control", "extras"].includes(next) || (isLocked() && !["live", "extras"].includes(next))) return;
      tab = next;
      if (next === "palette") desk.palette = true;
      render();
    },
    /** Switches on the "Beim Beenden aktivieren" cues; returns their longest fade (s), or -1 if there are none. */
    shutdown() { return engine.hasShutdown ? engine.shutdown() : -1; },
    reload(next) {
      touchRevision++;
      const before = program.settings.id;
      program = normalizeLightkey(next) ?? emptyProgram();
      // Another project: nothing of the one before stays switched on.
      if (before !== program.settings.id) { dismissStorage(); engine.deactivateAll(); engine.clearOverrides(); }
      engine.setProgram(program);
      selection = new Set([...selection].filter(uuid => program.fixtures[uuid]));
      engine.setBpm(program.settings.bpm ?? 120);
      palette.reset();
      editingPreset = null;
      const known = new Set(program.pages.map(page => page.id));
      panes = panes.map(id => known.has(id) ? id : program.pages[0]?.id ?? null);
      chosen = new Set();
      syncFixtures();
      startHistory();
      control.reload();
      pageKey = "";
      render();
      void completeStage();
      noteForeign();
    },
    /** Lights for the DMX output while Lightkey output is switched on; null otherwise. */
    liveLights(fixtures) {
      if (!live || !liveAllowed()) return null;
      return this.asLights(engine.output(), fixtures);
    },
    /** What the desk shows right now, for the stage view. */
    previewLights(fixtures) { return this.asLights(engine.preview(undefined, {advanceDark: !live || !liveAllowed() || engine.blind}), fixtures).map(light => light ?? newLight()); },
    asLights(result, fixtures) {
      return engine.lights(result, fixtures, profileMode).map((out, index) => !out ? null : fixtures[index].profileRef ? {...newLight(), values: out.values} : simpleLight(newLight(), out));
    },
    /** GO (1) or back (-1) in the cue list of the shown page, else in the first one; false without a next step. */
    go(direction) {
      const list = this.goList();
      if (cuesLocked() || !list || !this.goTarget(direction)) return false;
      if (direction > 0) engine.cuelistGo(list.id); else engine.cuelistBack(list.id);
      if (visible()) render();
      return true;
    },
    goList() { return firstCuelist() ?? program.pages.flatMap(page => page.items).find(item => item.kind === "cuelist"); },
    /** Name of the cue that GO or back would start; "" if there is none. */
    goTarget(direction) {
      const list = this.goList();
      if (!list?.cues.length) return "";
      const at = list.scenes ? list.cues.findIndex(id => engine.cueActive(id)) : engine.cuelistState(list.id).index;
      if (direction < 0 && at < 1) return "";
      const next = at + direction;
      return program.cues[list.cues[next >= list.cues.length && list.loops ? 0 : next]]?.name ?? "";
    },
    /** Cue made from a former scene, or the cue on a number key. */
    cueOfScene(scene) { return Object.keys(program.cues).find(id => program.cues[id].scene === scene) ?? null; },
    cueOfKey(key) { return Object.keys(program.cues).find(id => program.cues[id].shortcut === key) ?? null; },
    cueInfo(id) { const cue = program.cues[id]; return cue ? {name: cue.name, active: engine.cueActive(id), color: program.pages.flatMap(page => page.items).find(item => item.cue === id)?.color ?? null} : null; },
    /** Number keys and scene keys of the Stream Deck: a scene comes on, other cues switch on and off. */
    playCue(id) {
      const cue = program.cues[id];
      if (cuesLocked() || !cue) return false;
      const source = program.pages.flatMap(page => page.items).find(item => item.kind === "button" && item.cue === id)?.id;
      const done = engine.setCue(id, cue.whole || !engine.cueActive(id), {source});
      if (visible()) render();
      return done;
    },
    /** Shutter range that was missing in an imported profile. */
    setShutterRange(id, open) {
      for (const info of Object.values(program.fixtures)) if (info.fixture === id && info.map?.shutter && !info.map.shutter.modes["1"]) info.map.shutter.modes = {...info.map.shutter.modes, "1": [...open], "2": [open[1] + 1, 255]};
      engine.setProgram(program);
      persist(true);
    },
    undo: () => travel("undo"),
    redo: () => travel("redo"),
    get canUndo() { return !isLocked() && history.canUndo; },
    get canRedo() { return !isLocked() && history.canRedo; },
    /** Everything on the edited page, otherwise every fixture. */
    selectAll() {
      if (isLocked()) return false;
      if (onList()) { lines.ids = new Set(linesOf(listOf(pageOf(activePane))).map(line => line.id)); render(); return true; }
      if (editing && tab === "live") { chosen = new Set(pageOf(activePane)?.items.map(item => item.id)); render(); return true; }
      return this.selectFixtures(getState().fixtures.map(fixture => fixture.id));
    },
    /** Opens the preview for editing the stage. */
    editStage() { if (!isLocked()) { tab = "design"; stage.setEditing(true); } },
    toggleFreeze() { if (isLocked()) return false; engine.setFreeze(!engine.frozen); render(); return true; },
    /** Whether something is switched on in the desk. */
    get lit() { return Object.keys(program.cues).some(id => engine.cueActive(id)) || engine.overrides().size > 0; },
    /** The project was closed (everything off) or opened (the cues "Beim Start aktivieren" come on). */
    setClosed(on, keep = false) {
      if (on === projectClosed) return;
      projectClosed = on;
      // keep: the program was just opened, nobody has closed anything.
      if (keep) { if (on) liveWindows.closeAll(); }
      else if (on) { liveWindows.closeAll(); engine.deactivateAll(); engine.clearOverrides(); editing = false; }
      else engine.startup();
      render();
      if (!on && globalThis.lichtregie?.platform) this.restoreWindows();
    },
    /** Small picture of the stage for the project list; null while it was never drawn or, if only lit ones count, while it is dark. */
    picture(onlyLit) { return stage.picture(onlyLit); },
    allOff() { if (cuesLocked()) return false; engine.deactivateAll(); render(); return true; },
    /** Marks fixtures (PGB fixture IDs) in the desk. */
    selectFixtures(ids) {
      if (isLocked()) return false;
      selection = new Set(ids.flatMap(id => Object.keys(program.fixtures).filter(uuid => program.fixtures[uuid].fixture === id && !program.storage?.includes(uuid))));
      render();
      return true;
    },
    /** Cues of the shown page for the output monitor. */
    monitorCues() { return (pageOf(activePane)?.items ?? []).filter(item => item.kind === "button" && program.cues[item.cue]).map(item => ({name: program.cues[item.cue].name, active: engine.cueActive(item.cue)})); },
    /** Cue lists that were built in the desk, as lists of plain scenes. */
    plainLists() {
      const scenes = new Map(this.scenes().map(scene => [scene.cue, scene]));
      return program.pages.flatMap(page => page.items).filter(item => item.kind === "cuelist" && !item.scenes)
        .map(item => ({id: item.id, name: item.name, cues: item.cues.map(id => scenes.get(id)).filter(Boolean)})).filter(list => list.cues.length);
    },
    get hasEndScene() { return Object.values(program.cues).some(cue => cue.shutdown && cue.scene); },
    openCue(id) {
      const page = program.pages.find(item => item.items.some(entry => entry.cue === id));
      tab = "live";
      if (page) showPage(page.id); else render();
    },
    activeCues() { return Object.entries(program.cues).filter(([id]) => engine.cueActive(id)).map(([, cue]) => cue.name); },
    /** Start scene of the former scene pages: comes on together with the DMX output. */
    startScene() {
      const id = Object.keys(program.cues).find(key => program.cues[key].startup && program.cues[key].scene);
      return id ? (engine.setCue(id, true, {force: true}), render(), true) : false;
    },
    /** Cues without effects as plain scenes, for the online scene plan and the music show. */
    scenes() {
      if (sceneCache) return sceneCache;
      let clock = 0;
      const fixtures = getState().fixtures, copy = createLightkeyEngine(program, {now: () => clock});
      return sceneCache = plainCues(program).map(({id, cue, color}) => {
        copy.deactivateAll();
        clock += 1e6; // All fades of the scene before are over.
        copy.setCue(id, true, {fade: 0, force: true});
        const out = copy.lights(copy.output(), fixtures, profileMode);
        return {id: cue.scene && /^[a-zA-Z0-9-]{1,60}$/.test(cue.scene) ? cue.scene : id, cue: id, name: cue.name, fade: Math.min(30, cue.fadeIn), lights: fixtures.map((fixture, index) => deskLight(out[index], fixture)), ...(color ? {tile: {color}} : {})};
      });
    },
    /** Takes scenes from the online plan: changed ones update their cue, new ones get a button. */
    takeScenes(scenes) {
      if (isLocked()) throw Error(localize("Das Lichtpult ist gesperrt."));
      let changedCount = 0, added = 0, page = null;
      for (const scene of scenes) {
        const known = this.scenes().find(item => item.id === scene.id);
        const lights = getState().fixtures.map((_, index) => scene.lights[index] ?? newLight());
        if (known && known.name === scene.name && known.fade === scene.fade && JSON.stringify(known.lights) === JSON.stringify(lights)) continue;
        const preset = sceneToPreset(scene.name, lights, getState().fixtures, program);
        const id = uid();
        program.presets[id] = preset;
        if (known) {
          Object.assign(program.cues[known.cue], {name: scene.name, fadeIn: scene.fade, fadeOut: scene.fade, items: [{kind: "preset", id}], intensity: 1});
          changedCount += 1;
        } else {
          page ??= program.pages.find(item => item.name === "Online") ?? (program.pages.push({id: uid(), name: "Online", fade: .3, priority: 0, items: []}), program.pages.at(-1));
          const cue = uid();
          program.cues[cue] = newCue(scene.name, id, {fade: scene.fade, whole: true, scene: scene.id});
          page.items.push({kind: "button", id: `${page.id}-${cue.slice(0, 8)}`, cue, rect: freeSlot(page), color: null, behavior: "toggle"});
          added += 1;
        }
        program.palette.push({kind: "preset", id});
      }
      if (changedCount || added) { engine.setProgram(program); persist(); render(); }
      return {changed: changedCount, added};
    },
    stop() { live = false; render(); },
    touchCues() {
      if (!live || engine.blind || engine.frozen || editing || cuesLocked()) return [];
      return program.pages.flatMap(page=>page.items.filter(item=>item.kind==="button" && item.behavior!=="flash")
        .flatMap(item=>{
          const cue = program.cues[item.cue];
          return cue && !(cue.requiresUnlock && isLocked()) ? [{
            id:"lk:"+item.id,name:cue.name,revision:touchRevision,active:engine.cueActive(item.cue),source:item.id,cue:item.cue
          }] : [];
        }));
    },
    playTouchCue(id) {
      const item = this.touchCues().find(cue=>cue.id===id);
      if (!item || !liveAllowed()) return;
      engine.toggleCue(item.cue,{source:item.source});
      if (visible()) render();
    },
    /** PGB Light was locked or unlocked as a whole: lock this area too, restore it afterwards. */
    appLock(on) {
      // Remembered across restarts so unlocking the app also unlocks this area again.
      if (on && !lock.on) { appLocked = true; lock.byApp = true; setLock(true, {quiet: true}); }
      else if (on) appLocked = appLocked || lock.byApp === true;
      else if (appLocked) { appLocked = false; lock.byApp = false; setLock(false, {quiet: true}); }
    },
    /**
     * Saves pan and tilt as a preset. entries: [{fixture (PGB fixture ID), position(info) → {pan, tilt} in radians}].
     * A preset of the same name that only holds positions is updated; nothing is switched on.
     */
    savePositions(name, entries) {
      if (isLocked()) throw Error(localize("Das Lichtpult ist gesperrt."));
      const clean = name.trim().slice(0, 60);
      if (!clean) throw Error("Gib einen Namen für das Preset ein.");
      const fixtures = {};
      for (const [uuid, info] of Object.entries(program.fixtures)) {
        const entry = entries.find(item => item.fixture === info.fixture);
        if (entry && info.map?.pan && info.map?.tilt) fixtures[uuid] = {features: ["PanTilt"], custom: {}, segments: [entry.position(info)]};
      }
      if (!Object.keys(fixtures).length) throw Error(localize("Die gewählten Geräte lassen sich im Lichtpult nicht einstellen."));
      const existing = Object.values(program.presets).find(preset => preset.name === clean && !preset.step && !(preset.effects ?? []).length &&
        Object.values(preset.fixtures).every(item => item.features.length === 1 && item.features[0] === "PanTilt"));
      if (existing) Object.assign(existing.fixtures, fixtures);
      else {
        const id = uid();
        program.presets[id] = {name: clean, fixtures, effects: []};
        program.palette.push({kind: "preset", id});
      }
      engine.setProgram(program);
      persist();
      render();
      return {name: clean, count: Object.keys(fixtures).length};
    },
    /** Existing cues as [{id, name}] for matching a service order. */
    cueNames() { return Object.entries(program.cues).map(([id, cue]) => ({id, name: cue.name})); },
    openStorage,
    storedFixtures: () => (program?.storage ?? []).map(uuid => lichtregieFixture(uuid)?.name || localize("Gerät fehlt")),
    get locked() { return isLocked(); },
    /**
     * Adds a live page with one button per look. looks: [{name, fade, cue (existing cue ID or null),
     * changes: [{fixtures: [fixture IDs], level, color}]}]. Nothing is switched on by this.
     */
    addLooks({page: pageName, looks, list = false}) {
      if (isLocked()) throw Error(localize("Das Lichtpult ist gesperrt."));
      const prepared = looks.map(look => {
        if (look.cue && program.cues[look.cue]) return {...look, preset: null};
        const fixtures = {};
        for (const change of look.changes) for (const [uuid, info] of Object.entries(program.fixtures)) {
          if (!change.fixtures.includes(info.fixture)) continue;
          const colored = change.color && Object.keys(info.map?.color ?? {}).length > 0;
          fixtures[uuid] = {features: colored ? ["Intensity", "Color"] : ["Intensity"], custom: {}, segments: [{intensity: change.level / 100,
            ...(colored ? {color: [1, 3, 5].map(index => parseInt(change.color.slice(index, index + 2), 16) / 255)} : {})}]};
        }
        if (!Object.keys(fixtures).length) throw Error(localize("Die gewählten Geräte lassen sich im Lichtpult nicht einstellen."));
        return {...look, cue: null, preset: {name: look.name, fixtures, effects: []}};
      });
      let page = program.pages.find(item => item.name === pageName);
      if (!page) program.pages.push(page = {id: uid(), name: pageName, fade: .3, priority: 0, items: []});
      const order = [];
      for (const look of prepared) {
        let cueId = look.cue;
        if (!cueId) {
          const presetId = uid();
          cueId = uid();
          program.presets[presetId] = look.preset;
          program.palette.push({kind: "preset", id: presetId});
          program.cues[cueId] = newCue(look.name, presetId, {fade: look.fade, ...(list ? {whole: true} : {})});
        }
        order.push(cueId);
        page.items.push({kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue: cueId, rect: freeSlot(page), color: null, behavior: "toggle"});
      }
      // A service order also gets a list for GO.
      if (list && !page.items.some(item => item.kind === "cuelist")) page.items.push({kind: "cuelist", id: `${page.id}-ablauf`, name: localize("Ablauf"), rect: {x: 820, y: 20, width: 230, height: 300}, cues: order, loops: false, scenes: true});
      engine.setProgram(program);
      persist();
      tab = "live";
      showPage(page.id);
      render();
      return prepared.filter(look => look.preset).length;
    },
    /** For the AI helper: the desk as it stands. Read only; changes go through replaceProgram. */
    get program() { return program; },
    /** For the AI helper: what is chosen in Design and what is set by hand, in words. */
    designState() {
      const fixtureOf = uuid => program.fixtures[uuid]?.fixture, percent = value => `${Math.round(value * 100)} %`, manual = [];
      for (const [uuid, {data}] of engine.overrides()) {
        const segment = data.segments?.[0] ?? {}, wheel = wheelFor(uuid), words = [];
        if (data.features.includes("Intensity")) words.push(Number.isFinite(segment.intensity) ? `Dimmer ${percent(segment.intensity)}` : "Dimmer");
        if (data.features.includes("Color")) words.push(segment.color ? `Farbe ${hex(segment.color)}` : "Farbe");
        if (data.features.includes("PanTilt")) words.push(`Pan ${Math.round((segment.pan ?? 0) * 180 / Math.PI)}°, Tilt ${Math.round((segment.tilt ?? 0) * 180 / Math.PI)}°`);
        if (data.features.includes("Shutter")) words.push(segment.shutter === 2 ? "Strobe" : segment.shutter === 0 ? "Shutter zu" : "Shutter offen");
        if (data.features.includes("Zoom")) words.push(Number.isFinite(segment.zoom) ? `Zoom ${percent(segment.zoom)}` : "Zoom");
        for (const key of Object.keys(data.custom ?? {})) { const slot = wheel?.key === key && wheel.slots.find(({index}) => index === data.custom[key]?.[0]); words.push(slot ? `Farbrad ${slot.name}` : "Funktion"); }
        if (fixtureOf(uuid)) manual.push({id: fixtureOf(uuid), words: [...new Set(words)]});
      }
      return {tab, levels:engine.intensitySources(), blind: engine.blind, frozen: engine.frozen, selected: [...selection].map(fixtureOf).filter(Boolean), manual};
    },
    activePresetIds() { return new Set(Object.keys(program.presets).filter(id=>engine.presetActive(id))); },
    activeIds() { return new Set(Object.keys(program.cues).filter(id => engine.cueActive(id))); },
    /** One edit made elsewhere (AI helper): undo and redo treat it like every other edit, running cues go on. */
    replaceProgram(next) {
      if (isLocked()) throw Error(localize("Das Lichtpult ist gesperrt."));
      program = structuredClone(next);
      const known = new Set(program.pages.map(page => page.id)), elements = new Set(program.pages.flatMap(page => page.items.map(item => item.id)));
      if (editingPreset && !program.presets[editingPreset]) { editingPreset = null; engine.clearOverrides(); }
      panes = panes.map(id => known.has(id) ? id : program.pages[0]?.id ?? null);
      chosen = new Set([...chosen].filter(id => elements.has(id)));
      engine.setProgram(program);
      persist();
      render();
    },
    /** Names in the fixture profiles changed: Design and the preview read them again. */
    profilesChanged() { touchRevision++; autoColors.clear(); pageKey = ""; design.refresh(true); if (visible()) render(); },
    /** Place on the colour wheel that comes closest to a colour: {key, index, name, hex}, or null. */
    wheelSlot(uuid, color) { const wheel = wheelFor(uuid), slot = nearestSlot(wheel, color); return slot && {key: wheel.key, ...slot}; },
    /** What the fixtures of a cue show: [{fixture, uuid, level, color}], from this desk or a proposal for it. Nothing is switched. */
    lookOf(cueId, candidate = program) {
      let clock = 0;
      const copy = createLightkeyEngine(structuredClone(candidate), {now: () => clock}), fixtures = getState().fixtures;
      copy.setCue(cueId, true, {fade: 0, force: true});
      clock = 1e6;
      const out = copy.lights(copy.output(), fixtures, profileMode), used = new Set((candidate.cues[cueId]?.items ?? []).flatMap(part => part.kind === "preset" ? [part.id] : (candidate.sequences?.[part.id]?.steps ?? []).map(step => step.preset)).flatMap(id => Object.keys(candidate.presets[id]?.fixtures ?? {})));
      return fixtures.flatMap((fixture, index) => { const uuid = [...used].find(id => candidate.fixtures[id]?.fixture === fixture.id); return uuid && out[index] ? [{fixture: fixture.id, name: fixture.name, uuid, level: out[index].intensity, color: wheelColor(wheelOf(candidate.fixtures[uuid].map, profileMode(fixture)), copy.output().values[uuid]?.custom) ?? out[index].color}] : []; });
    },
    /** Adds a preset with a cue and a button on a live page. Nothing is switched on. Returns the IDs. */
    addPresetCue({page: pageName, name, preset, fade = 1}) {
      if (isLocked()) throw Error(localize("Das Lichtpult ist gesperrt."));
      const presetId = uid(), cue = uid();
      let page = program.pages.find(item => item.name === pageName);
      if (!page) program.pages.push(page = {id: uid(), name: pageName, fade: .3, priority: 0, items: []});
      program.presets[presetId] = structuredClone(preset);
      program.palette.push({kind: "preset", id: presetId});
      program.cues[cue] = newCue(name, presetId, {fade});
      page.items.push({kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue, rect: freeSlot(page), color: null, behavior: "toggle"});
      engine.setProgram(program);
      persist();
      tab = "live";
      showPage(page.id);
      render();
      return {preset: presetId, cue};
    },
    openPreset(id) { if (!isLocked()) editPresetInDesign(id); },
    /** Stream Deck: what can be put on keys. */
    catalog() {
      const used = new Map();
      for (const pageItem of program.pages) for (const item of pageItem.items) if (item.cue && program.cues[item.cue] && !used.has(item.cue)) used.set(item.cue, item.color);
      for (const id of Object.keys(program.cues)) if (!used.has(id)) used.set(id, null);
      return {
        cues: [...used].map(([id, color]) => [id, program.cues[id].name, color]),
        presets: flatten(program.palette).filter(node => node.kind === "preset" && program.presets[node.id]).map(node => [node.id, program.presets[node.id].name]),
        pages: program.pages.map(item => [item.id, item.name])
      };
    },
    /** Stream Deck key feedback for Lightkey actions. */
    feedback(action) {
      const ready = !cuesLocked();
      if (action.type === "lightkey-cue") {
        const cue = program.cues[action.target];
        if (!cue) return {label: "Cue fehlt", ready: false};
        const color = program.pages.flatMap(item => item.items).find(item => item.cue === action.target)?.color ?? null;
        const level = engine.cueLevel(action.target);
        return {label: cue.name, color, active: level > .999, level, ready: ready && !(cue.requiresUnlock && isLocked()), sub: live ? "" : localize("Vorschau")};
      }
      if (action.type === "lightkey-preset") {
        const preset = program.presets[action.target];
        return preset ? {label: preset.name, active: engine.presetActive(action.target), ready} : {label: "Preset fehlt", ready: false};
      }
      if (action.type === "lightkey-page") {
        const pageItem = program.pages.find(item => item.id === action.target);
        return pageItem ? {label: pageItem.name, active: panes.includes(action.target), ready: true} : {label: "Seite fehlt", ready: false};
      }
      if (action.type === "lightkey-tap") return {label: "Tap", sub: `${Math.round(engine.bpm)} BPM`, active: engine.beatPhase() < .15, ready: true};
      if (action.type === "lightkey-off") return {label: "Alle Cues aus", ready};
      return {};
    },
    /** Runs a Lightkey action from the Stream Deck; returns a message if it was refused. */
    control(action) {
      if (cuesLocked() && action.type !== "lightkey-page") return localize("Das Lichtpult ist gesperrt.");
      if (action.type === "lightkey-cue") {
        if (!program.cues[action.target]) return localize("Dieser Cue existiert nicht mehr.");
        if (!(program.cues[action.target].whole ? engine.setCue(action.target, true) : engine.toggleCue(action.target)) && program.cues[action.target].requiresUnlock && isLocked()) return localize("Dieser Cue ist nur entsperrt auslösbar.");
      } else if (action.type === "lightkey-preset") engine.togglePreset(action.target);
      else if (action.type === "lightkey-page") showPage(action.target);
      else if (action.type === "lightkey-tap") { engine.tap(); persist(); }
      else if (action.type === "lightkey-off") engine.deactivateAll();
      if (visible()) render();
      return true;
    },
    dial(type, amount) {
      if (cuesLocked()) return;
      if (type === "lightkey-master") {
        engine.setMaster(Math.min(1, Math.max(0, engine.master + amount * .02)));
      } else if (type === "lightkey-bpm") { engine.setBpm(Math.min(300, Math.max(20, Math.round(engine.bpm) + amount))); persist(); }
    },
    dialFeedback(type) {
      if (type === "lightkey-master") return {text: `${Math.round(engine.master * 100)} %`, level: engine.master};
      if (type === "lightkey-bpm") return {text: `${Math.round(engine.bpm)}`, level: (engine.bpm - 20) / 280};
      return {text: "–", level: 0};
    },
    get live() { return live; },
    /** Message of the app, shown at the lower edge while the desk is open. */
    say,
    /** Place for the blackout button of the app. */
    blackSlot,
    engine,
    destroy() {
      cancelAnimationFrame(frame);
      liveWindows.closeAll();
      forgetSignal(); signalPanel.destroy();
      toolbar.remove();
      saveState();
      control.destroy();
      document.removeEventListener("keydown", onKeyDown);
      removeEventListener("beforeunload", saveState);
    }
  };
  return api;
}
