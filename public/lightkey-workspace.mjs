import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {keyboardShortcut, shortcutLabel} from "./commands.mjs";
import {createLightkeyEngine} from "./lightkey-engine.mjs";
import {importLightkeyProject} from "./lightkey-import.mjs";
import {createLightkeyControl} from "./lightkey-control.mjs";
import {createPaletteEditor} from "./lightkey-palette.mjs";
import {curveNames, effectTemplates, fanValues} from "./lightkey-effects.mjs";
import {fixturePixels, mapFromMode} from "./lightkey-fixtures.mjs";
import {adoptPatch, convertScenes, deskLight, mergePrograms, newCue, plainCues, sceneToPreset, simpleLight} from "./desk-convert.mjs";
import {newLight} from "./show-model.mjs";
import {button, el, field, hex, iconButton, named, read, rgb, slider, uid} from "./lightkey-ui.mjs";
import {attachIcon as attachIconTo} from "./icons.mjs";
import {colorWheel, positionPad} from "./lightkey-controls.mjs";
import {createDivider, createPreview, fitLabels, makeMovable} from "./lightkey-desk.mjs";
import {addElement, arrangeElements, capturePreset, copyElements, createHistory, cueColor, exportPresets, importPresets, joinFrame, moveToPage, pasteElements, removeElements, unusedPresets, updateFrames} from "./desk-edit.mjs";
import {createInspector, elementNames, frameSliders, openContextMenu} from "./desk-inspector.mjs";

/* Lighting desk in one window: the preview with virtual beams is always on top, below it the
   Live view or the Design view, and the Preset Palette on the right. Live view (pages, split view, cue buttons, faders, frames with modifiers,
   cuelists, page priority, lock), Preset Palette (presets, groups, sequences, effects, all
   editable), Design view (preview, pixels, fanning, effects), beat, blind mode, freeze,
   master dimmer, restoring the last state on start and a keyboard shortcut overview. */

const emptyProgram = () => ({format: 1, source: null, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [],
  bindings: [], settings: {bpm: 120}, stage: {width: 800, height: 600}, raw: {}});
const mac = window.lichtregie?.platform === "darwin" || (!window.lichtregie && /Mac/.test(navigator.platform));
const lockKey = "pgb-lightkey-lock-v1";
const deskKey = "pgb-light-desk-v1";
const stateKey = id => `pgb-lightkey-state-v1:${id}`;

export function normalizeLightkey(value) {
  if (!value || value.format !== 1 || typeof value !== "object") return null;
  const program = {...emptyProgram(), ...value};
  for (const key of ["fixtures", "presets", "sequences", "cues", "raw", "settings", "stage"]) if (!program[key] || typeof program[key] !== "object" || Array.isArray(program[key])) program[key] = emptyProgram()[key];
  for (const key of ["palette", "pages", "bindings"]) if (!Array.isArray(program[key])) program[key] = [];
  return program;
}

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {/* Storage full or blocked: state is not remembered. */}
}

export function mountLightkeyWorkspace(host, {getState, save, assertImportAllowed, applyImport, profileMode, visible, dialog, status, liveAllowed, openPatch = () => {}, request, reservedKey = () => false, startOutput = null, stopOutput = () => {}, extras = null, menuNodes = [], onTabChange = () => {}, onConverted = () => {}}) {
  host.classList.add("lk-desk");
  let program = normalizeLightkey(getState().lightkey) ?? emptyProgram();
  const engine = createLightkeyEngine(program);
  let tab = "live";
  let panes = [program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null];
  let activePane = 0;
  let editing = false;
  let chosen = new Set();   // elements of the live page chosen while editing
  let clipboard = null;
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
  let touchRevision = 0;
  let sceneCache = null;
  // How the window is divided: with palette or without, and the height of the preview.
  const desk = {live: {side: false, share: .3}, edit: {side: true, share: .46}};
  const storedDesk = readStore(deskKey);
  for (const key of ["live", "edit"]) {
    if (typeof storedDesk?.[key]?.side === "boolean") desk[key].side = storedDesk[key].side;
    if (storedDesk?.[key]?.share >= .15 && storedDesk[key].share <= .75) desk[key].share = storedDesk[key].share;
  }
  const area = () => desk[tab === "live" && !editing ? "live" : "edit"];

  // sync: the desk only followed the patch, nobody edited anything.
  const persist = (sync = false) => { history.record(program, sync === true); autoColors.clear(); touchRevision++; sceneCache = null; program.settings.bpm = engine.bpm; save(program, sync === true); };
  /** Stores an edit from the settings panel; the field that got the focus meanwhile keeps it. */
  const commit = () => {
    engine.setProgram(program);
    persist();
    requestAnimationFrame(() => {
      const key = document.activeElement?.dataset?.key, inside = side.contains(document.activeElement), scroll = side.firstElementChild?.scrollTop ?? 0;
      render();
      if (inside && side.firstElementChild) side.firstElementChild.scrollTop = scroll;
      if (inside && key) side.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({preventScroll: true});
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
    touchRevision++; sceneCache = null; autoColors.clear();
    save(program);
    palette.prune();
    control.reload();
    render();
    status(direction === "undo" ? "Rückgängig gemacht." : "Wiederhergestellt.");
    return true;
  }
  let historyTimer = 0;
  const isLocked = () => lock.on;
  const cuesLocked = () => lock.on && lock.cues;
  const control = createLightkeyControl({engine, getProgram: () => program, selectPage: id => showPage(id), request, save: () => persist(), isLocked: cuesLocked});

  // Fixtures: names, stage positions and pixel counts
  const lichtregieFixture = uuid => getState().fixtures.find(item => item.id === program.fixtures[uuid]?.fixture);
  const fixtureName = uuid => lichtregieFixture(uuid)?.name ?? program.fixtures[uuid]?.name ?? "?";
  const fixturePosition = uuid => { const fixture = lichtregieFixture(uuid); return {x: fixture?.x ?? 0, y: fixture?.y ?? 0}; };
  const cellsOf = uuid => Math.max(1, Math.trunc(program.fixtures[uuid]?.cells ?? 1));

  /** Every fixture of the patch is in the desk; scenes of the former scene pages become cues. */
  function syncFixtures() {
    let dirty = adoptPatch(program, getState().fixtures) > 0;
    for (const info of Object.values(program.fixtures)) {
      const fixture = getState().fixtures.find(item => item.id === info.fixture);
      const mode = fixture && profileMode(fixture);
      if (!mode) continue;
      const pixels = mode.simple ? 0 : fixturePixels(fixture, mode).length;
      const cells = pixels > 1 ? pixels : 1;
      if ((info.cells ?? 1) !== cells) { info.cells = cells; dirty = true; }
      if (info.native) {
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

  const palette = createPaletteEditor({getProgram: () => program, engine, persist, render: () => render(), status, getSelection: () => [...selection],
    fixtureName, fixturePosition, cellsOf, contextMenu: (event, entries) => openContextMenu(host, event, entries), unused: () => unusedPresets(program),
    capture: () => storeStage(), exportFile: ids => savePresetFile(ids), importFile: () => presetInput.click(), openDesign: presetId => editPresetInDesign(presetId), isLocked, dialog, onSelect: chosen => { tab = chosen ? "palette" : tab === "palette" ? "design" : tab; }});

  // Toolbar
  const toolbar = el("div", "", "lk-toolbar");
  const tabs = el("div", "", "lk-tabs");
  tabs.setAttribute("role", "tablist");
  const tabButtons = Object.fromEntries([
    ["live", "Live", "play", "Cues, Fader und Cuelisten auf Live-Seiten auslösen"],
    ["design", "Design", "stage", "Geräte einstellen, auffächern und als Preset speichern"],
    ["palette", "Preset bearbeiten", "palette", "Presets, Sequenzen und Effekte schalten und bearbeiten"],
    ["control", "Tasten und MIDI", "keyboard", "MIDI, Tasten und OSC zuordnen"],
    ...(extras ? [["extras", "Gruppen und iPad", "faders", "Gruppenmaster, Raumlicht, Live-Tasten und iPad-Steuerung"]] : [])
  ].map(([key, label, icon, hint]) => {
    const node = button(label, () => { tab = key; render(); }, "", icon);
    node.setAttribute("role", "tab");
    node.title = localize(hint);
    return [key, node];
  }));
  tabs.append(...Object.values(tabButtons));
  const fileInput = Object.assign(document.createElement("input"), {type: "file", accept: ".lightkeyproj", hidden: true});
  const presetInput = Object.assign(document.createElement("input"), {type: "file", accept: ".json,.pgbpresets", hidden: true});
  const undoButton = iconButton("Rückgängig", "undo", () => travel("undo"));
  const redoButton = iconButton("Wiederholen", "redo", () => travel("redo"));
  const importButton = button("Lightkey-Projekt importieren", () => { closeMenu(); fileInput.click(); }, "", "upload");
  const reportButton = button("Importbericht", () => { closeMenu(); showReport(); }, "", "file");
  const masterControl = slider("Master", 1, 0, 1, .01, value => engine.setMaster(value));
  const masterInput = masterControl.querySelector("input");
  const bpmLabel = el("strong", "", "lk-bpm");
  const beatDot = el("span", "", "lk-beat-dot");
  const tapButton = button("Tap", () => { engine.tap(); renderBeat(); persist(); });
  const halfButton = button("÷2", () => { engine.halveBeat(); renderBeat(); persist(); });
  const doubleButton = button("×2", () => { engine.doubleBeat(); renderBeat(); persist(); });
  const bpmButton = button("BPM …", () => dialog("Tempo setzen", [["bpm", "BPM", engine.bpm, {type: "number", min: 20, max: 300, step: .1, required: true}]],
    ({bpm}) => { engine.setBpm(bpm); renderBeat(); persist(); }));
  const blindButton = button("Blind", () => { engine.setBlind(engine.blind ? "exit" : "enter"); render(); }, "", "eye");
  blindButton.title = localize("Änderungen nur in der Vorschau, die Bühne bleibt unverändert");
  const cancelBlind = button("Blind abbrechen", () => { engine.setBlind("cancel"); render(); });
  const freezeButton = button("Freeze", () => { engine.setFreeze(!engine.frozen); render(); }, "", "pause");
  freezeButton.title = localize("Hält die Ausgabe an");
  const liveButton = button("Auf DMX ausgeben", () => {
    // One button for one thing: the desk is on stage as long as the DMX output runs.
    if (live && liveAllowed()) stopOutput();
    else if (liveAllowed()) { live = true; render(); }
    else startOutput?.();
  }, "lk-live-toggle", "plug");
  const lockButton = button("Sperren", async () => {
    if (appLocked) return status("PGB Light ist gesperrt. Entsperre zuerst über das Schloss oben rechts.", "warning");
    if (!lock.on) return setLock(true);
    if (await ask(localize("Sperre aufheben? Danach lassen sich Seiten, Presets und Cues wieder bearbeiten.")) && !appLocked) setLock(false);
  }, "lk-lock", "lock");
  const keysButton = button("Tastenkürzel", () => { closeMenu(); showShortcuts(); }, "", "keyboard");
  const settingsButton = button("Einstellungen", () => { closeMenu(); showSettings(); }, "", "settings");
  // Rarely used functions live in a menu so the toolbar stays calm.
  const menu = el("div", "", "lk-menu");
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  for (const node of [importButton, reportButton, keysButton, settingsButton]) { node.setAttribute("role", "menuitem"); menu.append(node); }
  if (extras) {
    // Also reachable while the desk is locked and the tabs are hidden.
    const more = button("Gruppen und iPad", () => { closeMenu(); tab = "extras"; render(); }, "", "faders");
    more.setAttribute("role", "menuitem");
    menu.append(more);
  }
  const moreButton = button("Optionen", () => { menu.hidden ? openMenu() : closeMenu(); }, "lk-more", "more");
  moreButton.setAttribute("aria-haspopup", "menu");
  moreButton.setAttribute("aria-expanded", "false");
  const moreWrap = el("div", "", "lk-more-wrap");
  moreWrap.append(moreButton, menu);
  function openMenu() { menu.hidden = false; moreButton.setAttribute("aria-expanded", "true"); menu.querySelector("button:not([disabled]):not([hidden])")?.focus(); }
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; moreButton.setAttribute("aria-expanded", "false"); }
  document.addEventListener("pointerdown", event => { if (!moreWrap.contains(event.target)) closeMenu(); });
  menu.addEventListener("keydown", event => { if (event.key === "Escape") { closeMenu(); moreButton.focus(); } });
  const group = (label, ...nodes) => {
    const box = el("div", "", "lk-group");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", localize(label));
    box.append(el("span", label, "lk-group-label"), ...nodes);
    return box;
  };
  for (const node of menuNodes) {
    node.setAttribute("role", "menuitem");
    node.addEventListener("click", () => closeMenu());
    menu.prepend(node);
  }
  const tempo = el("span", "", "lk-tempo");
  tempo.append(beatDot, bpmLabel);
  toolbar.append(group("Bearbeiten", undoButton, redoButton), group("Tempo", tempo, tapButton, halfButton, doubleButton, bpmButton), group("Vorschau", blindButton, cancelBlind, freezeButton),
    group("Cue-Master", masterControl), el("span", "", "lk-spacer"), lockButton, liveButton, moreWrap, fileInput, presetInput);
  const chooseFixtures = next => {
    selection = next;
    // Choosing fixtures while a page is played only marks them; the button in the bar opens Design.
    render();
  };
  const preview = createPreview({getProgram: () => program, getFixtures: () => getState().fixtures, getObjects: () => getState().overlays ?? [], cellsOf,
    selection: () => selection, select: chooseFixtures, selectable: () => !isLocked(), onOpen: () => { tab = "design"; render(); }});
  const saveDesk = () => writeStore(deskKey, desk);
  const left = el("div", "", "lk-left");
  const divider = createDivider(left, {share: () => area().share, onChange: value => { area().share = value; saveDesk(); }});
  const bar = el("div", "", "lk-bar");
  const tools = el("div", "", "lk-bar-tools");
  const sideButton = button("Presets", () => { area().side = !area().side; saveDesk(); render(); }, "lk-side-toggle", "palette");
  sideButton.title = localize("Preset-Palette ein- oder ausblenden");
  bar.append(tabs, tools, sideButton);
  const body = el("div", "", "lk-body");
  const pane = el("section", "", "lk-lower");
  pane.append(bar, body);
  if (extras) pane.append(extras);
  left.append(preview.node, divider.node, pane);
  const side = el("div", "", "lk-side-slot");
  const main = el("div", "", "lk-main");
  main.append(left, side);
  const footer = el("p", "", "lk-status");
  footer.setAttribute("role", "status");
  host.append(toolbar, main, footer);

  function setLock(on, {quiet = false} = {}) {
    lock = {...lock, on};
    writeStore(lockKey, lock);
    engine.setLocked(on);
    if (on) { editing = false; chosen = new Set(); if (tab !== "extras") tab = "live"; }
    if (!quiet) status(on ? "Lichtpult gesperrt. Zum Entsperren auf „Gesperrt“ klicken." : "Sperre aufgehoben.");
    render();
  }

  /** Converts and applies a Lightkey project (bytes). ask=false skips the question (templates). */
  function importBytes(bytes, fileName, {ask = true, report = true} = {}) {
    assertImportAllowed(); // Before the native question below: it would interrupt a running DMX output.
    const result = importLightkeyProject(bytes, {fileName, existingUniverses: getState().universes});
    lastReport = result.report;
    const {counts} = result.report;
    if (ask) {
      const question = `${counts.fixtures} Geräte, ${counts.presets} Presets, ${counts.sequences} Sequenzen, ${counts.cues} Cues und ${counts.pages} Live-Seiten aus „${fileName}“ übernehmen?`;
      if (!window.confirm(localize(question) + "\n\n" + localize("Die Geräte werden mit ihren Lightkey-Adressen gepatcht. Vorhandene Geräte, Cues und Seiten bleiben erhalten."))) return false;
    }
    const applied = applyImport(result);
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
      importBytes(new Uint8Array(await file.arrayBuffer()), file.name);
    } catch (error) {
      status(error.message, "error");
    }
  });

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
      masterInput.value = String(engine.master);
      masterControl.querySelector("output").textContent = `${Math.round(engine.master * 100)} %`;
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
    panes[Math.min(pane, panes.length - 1)] = id;
    chosen = new Set();
    saveStateSoon();
    render();
  }
  const pageOf = index => program.pages.find(item => item.id === panes[index]) ?? program.pages[0];

  function livePage() {
    const wrap = el("div", "", "lk-live");
    if (!program.pages.length) {
      wrap.append(onboarding());
      return wrap;
    }
    const bar = tools;
    const locked = isLocked();
    const page = pageOf(activePane);
    const allOff = button("Alle Cues aus", () => engine.deactivateAll(), "", "close");
    if (editing && !locked) {
      const create = el("details", "", "lk-add");
      const list = el("div", "", "lk-menu");
      const make = (label, icon, run) => button(label, () => { create.open = false; run(); }, "", icon);
      list.append(...Object.entries(elementNames).map(([kind, label]) => make(label, {button: "play", fader: "faders", cuelist: "list", frame: "columns", text: "edit"}[kind], () => newElement(page, kind))),
        make("Neue Seite", "plus", newPage));
      create.append(el("summary", "Neu"), list);
      create.addEventListener("keydown", event => { if (event.key === "Escape") { create.open = false; create.firstElementChild.focus(); } });
      bar.append(create, button("Cue aus aktiven Presets", () => cueFromPalette(page), "", "plus"));
    }
    // Up to three pages side by side.
    const split = panes.length > 1 ? button("Eine Seite", () => toggleSplit(false), "", "close") : null;
    const beside = panes.length < 3 && program.pages.length > 1 ? button(panes.length > 1 ? "Dritte Seite" : "Geteilte Ansicht", () => toggleSplit(true), "", "columns") : null;
    if (!cuesLocked()) bar.append(allOff);
    bar.append(...[beside, split].filter(Boolean));
    if (!locked) {
      const edit = button(editing ? "Fertig" : "Bearbeiten", () => { editing = !editing; chosen = new Set(); render(); }, editing ? "lk-primary" : "", editing ? "check" : "edit");
      edit.setAttribute("aria-pressed", String(editing));
      bar.append(edit);
    }
    if (selection.size && !editing && !locked) bar.append(button(`${selection.size} ${selection.size === 1 ? "Gerät" : "Geräte"} einstellen`, () => { tab = "design"; render(); }, "lk-primary", "stage"));
    if (editing && !locked) wrap.append(el("p", "Ziehen verschiebt, an der Ecke änderst du die Größe. Ein Klick öffnet rechts die Einstellungen, mit Umschalttaste oder einem Rahmen wählst du mehrere. Rechtsklick zeigt alle Befehle.", "lk-hint lk-edit-hint"));
    const grid = el("div", "", "lk-panes");
    grid.dataset.split = String(panes.length > 1);
    if (panes.length > 1) grid.style.gridTemplateColumns = `repeat(${panes.length},minmax(0,1fr))`;
    panes.forEach((_, index) => grid.append(livePane(index)));
    // With a single page its menu stands in the bar, so the page gets the whole height.
    if (panes.length === 1) bar.prepend(grid.querySelector(".lk-page-chips"));
    wrap.append(grid);
    return wrap;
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
    step("play", "Live-Seite anlegen", "Lege eine Seite an und mache aus aktiven Presets Cue-Tasten. Mit „DMX starten“ geht das Licht an die Anlage.", false,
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

  function toggleSplit(more = panes.length < 2) {
    if (!more) { panes = [panes[activePane] ?? panes[0]]; activePane = 0; }
    else {
      const other = program.pages.find(page => !panes.includes(page.id)) ?? program.pages[0];
      panes = [...panes, other?.id ?? null].slice(0, 3);
    }
    saveStateSoon();
    render();
  }

  function livePane(index) {
    const page = pageOf(index);
    const pane = el("section", "", "lk-pane");
    pane.dataset.active = String(index === activePane && panes.length > 1);
    pane.addEventListener("pointerdown", () => { if (activePane !== index) { activePane = index; for (const node of body.querySelectorAll(".lk-pane")) node.dataset.active = String(node === pane && panes.length > 1); } }, true);
    const chips = el("div", "", "lk-page-chips");
    // Like Lightkey 6: a menu shows the selected page and lists all pages.
    const menuWrap = el("div", "", "lk-page-menu-wrap");
    const list = el("div", "", "lk-page-list");
    list.hidden = true;
    list.setAttribute("role", "menu");
    const opener = button("", () => {
      list.hidden = !list.hidden;
      opener.setAttribute("aria-expanded", String(!list.hidden));
      if (!list.hidden) list.querySelector("[aria-checked=true]")?.focus();
    }, "lk-page-menu", "chevron");
    opener.prepend(page ? named("span", page.name) : el("span", "Seite"));
    opener.setAttribute("aria-haspopup", "menu");
    opener.setAttribute("aria-expanded", "false");
    opener.setAttribute("aria-label", `${localize("Live-Seite")}: ${page?.name ?? ""}`);
    program.pages.forEach((item, position) => {
      const node = button("", () => { activePane = index; showPage(item.id, index); });
      node.append(named("span", item.name));
      node.setAttribute("role", "menuitemradio");
      node.setAttribute("aria-checked", String(item.id === page?.id));
      if (item.priority) node.append(el("small", `P${item.priority}`, "lk-badge"));
      if (position < 9) node.append(el("kbd", String(position + 1)));
      list.append(node);
    });
    list.addEventListener("keydown", event => { if (event.key === "Escape") { list.hidden = true; opener.focus(); } });
    opener.setAttribute("data-page-opener", "");
    menuWrap.append(opener, list);
    chips.append(menuWrap);
    if (page?.priority) chips.append(el("small", `${localize("Priorität")} ${page.priority}`, "lk-badge"));
    if (editing && page) chips.append(iconButton("Seite einstellen", "settings", () => pageSettings(page)));
    pane.append(chips);
    if (!page) return pane;
    pane.append(canvas(page, index));
    return pane;
  }

  function pageSettings(page) {
    dialog("Live-Seite einstellen", [
      ["name", "Name", page.name, {required: true, maxLength: 60}],
      ["fade", "Standard-Überblendzeit (s)", page.fade ?? .3, {type: "number", min: 0, max: 600, step: .1, required: true}],
      ["priority", "Seitenpriorität (höher gewinnt)", page.priority ?? 0, {type: "number", min: -100, max: 100, step: 1, required: true}]
    ], ({name, fade, priority}) => {
      if (!Number.isFinite(fade) || !Number.isFinite(priority)) throw Error(localize("Prüfe Überblendzeit und Priorität."));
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
      const remove = button("Seite löschen", async () => {
        if (!await ask(localize(`Live-Seite „${page.name}“ mit allen Tasten löschen? Cues, die nur hier liegen, werden ebenfalls entfernt.`))) return;
        program.pages = program.pages.filter(item => item !== page);
        const used = new Set(program.pages.flatMap(item => item.items.map(entry => entry.cue).filter(Boolean)));
        for (const item of page.items) if (item.cue && !used.has(item.cue)) { engine.setCue(item.cue, false, {force: true}); delete program.cues[item.cue]; }
        panes = panes.map(id => id === page.id ? program.pages[0]?.id ?? null : id);
        engine.setProgram(program);
        persist();
        modal.close();
        render();
      }, "lk-danger", "trash");
      actions.prepend(iconButton("Seite nach links", "arrowLeft", () => move(-1)), button("Nach rechts", () => move(1)), remove);
      queueMicrotask(() => modal.querySelector("form label:last-of-type")?.after(el("p", "Cues auf Seiten mit höherer Priorität setzen sich gegen gleichzeitig aktive Cues anderer Seiten durch. Innerhalb gleicher Priorität gewinnt der zuletzt gestartete Cue.", "lk-hint")));
    });
  }

  function newPage() {
    dialog("Neue Live-Seite", [["name", "Name", `Seite ${program.pages.length + 1}`, {required: true, maxLength: 60}]], ({name}) => {
      const created = {id: uid(), name: name.trim(), fade: .3, priority: 0, items: []};
      program.pages.push(created);
      panes[activePane] = created.id;
      chosen = new Set();
      engine.setProgram(program);
      persist();
      render();
    });
  }
  const freeName = (base, taken) => { let name = base; for (let number = 2; taken.has(name); number++) name = `${base} ${number}`; return name; };
  function newElement(page, kind, rect) {
    if (!page) return status("Lege zuerst eine Live-Seite an.", "warning");
    const taken = new Set([...Object.values(program.cues).map(cue => cue.name), ...page.items.map(item => item.name ?? item.text)]);
    const items = kind === "button" || kind === "fader" ? activeItems() : [];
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
  function moveElements(page, items, target) {
    const to = program.pages.find(item => item.id === target);
    if (!to) return;
    change(page, () => moveToPage(program, page, to, items.map(item => item.id)), added => added);
    if (!panes.includes(to.id)) showPage(to.id);
  }
  const paste = page => { if (clipboard && page) change(page, () => pasteElements(program, page, clipboard), added => added); };
  /** Commands for chosen elements, used by the settings panel and the right-click menu. */
  const elementActions = (page, items) => {
    const ids = items.map(item => item.id);
    return [
      ["Duplizieren", () => duplicate(page, ids), {icon: "copy"}],
      ...(items.filter(item => item.kind !== "frame").length > 1 ? [["Nebeneinander anordnen", () => arrange(page, items, "row"), {icon: "columns"}], ["Untereinander anordnen", () => arrange(page, items, "column"), {icon: "list"}]] : []),
      ["Löschen", () => remove(page, ids), {icon: "trash", danger: true}]
    ];
  };
  elementActions.move = moveElements;
  const inspector = createInspector({getProgram: () => program, commit, palette: () => flatten(program.palette).filter(node => (node.kind === "sequence" ? program.sequences : program.presets)[node.id]),
    activeItems: () => activeItems(), openDesign: id => editPresetInDesign(id), actions: elementActions});

  function elementMenu(event, page, item) {
    if (isLocked()) return;
    activePane = Math.max(0, panes.indexOf(page.id));
    const entries = [];
    if (item) {
      if (!chosen.has(item.id)) { chosen = new Set([item.id]); if (editing) render(); }
      const items = chosenOn(page), ids = items.map(entry => entry.id), cue = program.cues[item.cue];
      if (!editing) entries.push(["Einstellungen …", () => { editing = true; tab = "live"; render(); }, {icon: "settings"}]);
      const only = items.length === 1 && cue?.items.length === 1 && cue.items[0].kind === "preset" && program.presets[cue.items[0].id] ? cue.items[0].id : null;
      if (only) entries.push(["Werte in Design bearbeiten", () => editPresetInDesign(only), {icon: "edit"}]);
      entries.push(null, ["Kopieren", () => { clipboard = copyElements(program, page, ids); }, {icon: "copy"}], ...elementActions(page, items).slice(0, -1), null);
      for (const other of program.pages.filter(entry => entry !== page).slice(0, 8)) entries.push([`${localize("Verschieben nach")} „${other.name}“`, () => moveElements(page, items, other.id), {icon: "arrowRight", own: true}]);
      entries.push(null, elementActions(page, items).at(-1));
    } else {
      const spot = place(event);
      for (const [kind, label] of Object.entries(elementNames)) entries.push([`${label} anlegen`, () => { editing = true; newElement(page, kind, spot(kind)); }, {icon: "plus"}]);
      entries.push(null, ["Einfügen", () => { editing = true; paste(page); }, {icon: "copy", disabled: !clipboard}], ["Seite einstellen", () => pageSettings(page), {icon: "settings"}]);
    }
    openContextMenu(host, event, entries);
    if (!editing) chosen = new Set();
  }
  /** Rectangle for a new element under the pointer. */
  const place = event => {
    const node = event.currentTarget.querySelector(".lk-canvas") ?? event.currentTarget, box = node.getBoundingClientRect(), zoom = Number(node.style.zoom) || 1;
    const near = value => Math.max(0, Math.round(value / 5) * 5);
    const [x, y] = [near((event.clientX - box.left) / zoom), near((event.clientY - box.top) / zoom)];
    const size = {button: [120, 40], fader: [60, 180], cuelist: [230, 240], frame: [320, 220], text: [160, 24]};
    return kind => ({x, y, width: size[kind][0], height: size[kind][1]});
  };

  function canvas(page, index) {
    const node_ = el("div", "", "lk-canvas");
    const width = Math.max(600, ...page.items.map(item => (item.rect?.x ?? 0) + (item.rect?.width ?? 0) + 20));
    const height = Math.max(320, ...page.items.map(item => (item.rect?.y ?? 0) + (item.rect?.height ?? 0) + 20));
    // Lightkey positions are in points: keep them 1:1 and zoom the whole page (text included)
    // to the available width, so buttons never overlap; very wide pages scroll instead.
    Object.assign(node_.style, {width: `${width}px`, height: `${height}px`});
    const place = (node, rect) => Object.assign(node.style, {left: `${rect.x}px`, top: `${rect.y}px`,
      width: `${rect.width}px`, height: `${rect.height}px`});
    const blocked = cuesLocked();
    for (const item of [...page.items].sort((a, b) => (a.kind === "frame" ? -1 : 0) - (b.kind === "frame" ? -1 : 0))) {
      if (item.kind === "frame") {
        const frameNode = el("section", "", "lk-frame");
        place(frameNode, item.rect);
        frameNode.dataset.item = item.id;
        const head = el("header");
        head.append(item.name ? named("b", item.name) : el("b", "Frame"));
        if (!blocked) {
          if (item.back) head.append(button("◀", () => engine.frameStep(item.id, -1), "lk-step"));
          if (item.forward) head.append(button("▶", () => engine.frameStep(item.id, 1), "lk-step"));
        }
        const values = engine.frameModifierValues(item.id);
        const mods = frameSliders(item, values, (key, value) => engine.setFrameModifier(item.id, key, value));
        if (blocked) for (const input of mods.querySelectorAll("input")) input.disabled = true;
        else head.append(iconButton("Zurücksetzen", "refresh", () => { engine.resetFrameModifier(item.id); render(); }, "lk-mini"));
        frameNode.append(head, mods);
        node_.append(frameNode);
      } else if (item.kind === "button") {
        const cue = program.cues[item.cue];
        const node = button("", () => {
          // While editing, the page handles clicks itself (see makeMovable); this is for the keyboard.
          if (editing) { chosen = new Set([item.id]); render(); return; }
          if (blocked) return;
          if (item.behavior !== "flash" && !engine.toggleCue(item.cue, {source: item.id}) && cue?.requiresUnlock && isLocked()) status("Dieser Cue ist nur entsperrt auslösbar.", "warning");
        }, "lk-cue");
        if (item.behavior === "flash") {
          node.addEventListener("pointerdown", () => { if (!editing && !blocked) engine.setCue(item.cue, true, {source: item.id}); });
          for (const type of ["pointerup", "pointerleave", "pointercancel"]) node.addEventListener(type, () => { if (!editing && !blocked && engine.cueActive(item.cue)) engine.setCue(item.cue, false, {source: item.id}); });
        }
        node.dataset.cue = item.cue;
        node.dataset.button = item.id;
        if (blocked || (cue?.requiresUnlock && isLocked())) node.setAttribute("aria-disabled", "true");
        if (cue?.requiresUnlock) node.dataset.protected = "true";
        const color = item.color ?? contentColor(item.cue);
        if (color) node.style.setProperty("--cue-color", color);
        const name = cue ? named("span", cue.name, "lk-cue-name") : el("span", "Cue fehlt", "lk-cue-name");
        node.append(name, el("i", "", "lk-cue-level"));
        node.title = cue?.name ?? "";
        node.dataset.item = item.id;
        place(node, item.rect);
        node_.append(node);
      } else if (item.kind === "fader") {
        const cue = program.cues[item.cue];
        const node = el("label", "", "lk-fader");
        node.append(cue ? named("span", cue.name) : el("span", "Fader"));
        const input = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: engine.fader(item.id), disabled: blocked});
        input.addEventListener("input", () => engine.setFader(item.id, input.valueAsNumber));
        if (!item.vertical) node.dataset.horizontal = "true";
        node.append(input);
        node.dataset.item = item.id;
        place(node, item.rect);
        node_.append(node);
      } else if (item.kind === "text") {
        const node = named("div", item.text ?? "", "lk-text");
        node.dataset.item = item.id;
        place(node, item.rect);
        node_.append(node);
      } else if (item.kind === "cuelist") {
        const node = el("section", "", "lk-cuelist");
        node.dataset.item = item.id;
        place(node, item.rect);
        const state = item.scenes ? {index: item.cues.findIndex(id => engine.cueActive(id))} : engine.cuelistState(item.id);
        const head = el("header");
        head.append(named("b", item.name));
        if (!blocked) head.append(button("GO", () => { engine.cuelistGo(item.id); render(); }, "lk-go"), button("Zurück", () => { engine.cuelistBack(item.id); render(); }), button("Stopp", () => { engine.cuelistStop(item.id); render(); }));
        const ol = el("ol");
        item.cues.forEach((cueId, index) => {
          const li = program.cues[cueId] ? named("li", program.cues[cueId].name) : el("li", "Cue fehlt");
          if (index === state.index) li.dataset.current = "true";
          if (!blocked && !editing && program.cues[cueId]) { li.tabIndex = 0; li.setAttribute("role", "button"); li.addEventListener("click", () => { engine.cuelistTo(item.id, index); render(); });
            li.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); engine.cuelistTo(item.id, index); render(); } }); }
          ol.append(li);
        });
        node.append(head, ol);
        node_.append(node);
      } else {
        const node = el("div", `${item.class ?? "Element"} (aus Lightkey, gespeichert)`, "lk-unknown");
        place(node, item.rect ?? {x: 0, y: 0, width: 160, height: 40});
        node_.append(node);
      }
    }
    const fit = el("div", "", "lk-canvas-fit");
    fit.append(node_);
    let zoom = 1, fitted = false;
    const resize = () => {
      // The page fills the width; if only a little height is missing, it shrinks instead of scrolling.
      const available = fit.clientWidth, high = body.clientHeight - (editing ? 40 : 8);
      if (!available) return;
      const wide = available / width;
      zoom = Math.max(0.56, Math.min(1.7, Math.min(wide, Math.max(high / height, wide * 0.68))));
      node_.style.zoom = String(zoom);
      if (!fitted) { fitted = true; fitLabels(node_.querySelectorAll(".lk-cue")); }
    };
    new ResizeObserver(resize).observe(fit);
    if (editing) {
      node_.dataset.editing = "true";
      for (const child of node_.children) if (child.dataset.item) { child.append(el("i", "", "lk-resize")); if (chosen.has(child.dataset.item)) child.dataset.selected = "true"; }
      makeMovable(node_, () => page.items, {zoom: () => zoom, chosen: () => chosen, onSelect: (id, more) => {
        const next = new Set(more ? chosen : []);
        if (id) { if (more && next.has(id)) next.delete(id); else next.add(id); }
        activePane = index;
        chosen = next;
        render();
      }, onArea: (ids, more) => { activePane = index; chosen = new Set([...(more ? chosen : []), ...ids]); render(); }, onDone: (rects, resized) => {
        for (const [id, rect] of rects ?? []) { const item = page.items.find(entry => entry.id === id); if (item) item.rect = rect; }
        if (rects) {
          if (resized) updateFrames(page); else joinFrame(page, [...rects.keys()]);
          engine.setProgram(program);
          persist();
        }
        render();
      }});
      fit.addEventListener("dragover", event => { if (event.dataTransfer.types.includes("application/x-pgb-preset")) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } });
      fit.addEventListener("drop", event => {
        let dropped;
        try { dropped = JSON.parse(event.dataTransfer.getData("application/x-pgb-preset")); } catch { return; }
        const source = dropped?.kind === "sequence" ? program.sequences[dropped.id] : dropped?.kind === "preset" ? program.presets[dropped.id] : null;
        if (!source) return;
        event.preventDefault();
        // On a button the preset joins its cue, on free space it becomes a new button.
        const over = page.items.find(item => item.id === event.target.closest("[data-item]")?.dataset.item);
        if (over && program.cues[over.cue]) {
          const {items} = program.cues[over.cue];
          if (!items.some(item => item.id === dropped.id)) items.push({kind: dropped.kind, id: dropped.id});
          change(page, () => {}, () => [over.id]);
          return;
        }
        const box = node_.getBoundingClientRect(), near = value => Math.max(0, Math.round(value / 5) * 5);
        activePane = index;
        addCue(page, source.name, [{kind: dropped.kind, id: dropped.id}], {x: near((event.clientX - box.left) / zoom - 60), y: near((event.clientY - box.top) / zoom - 20), width: 120, height: 40});
      });
    }
    fit.addEventListener("contextmenu", event => elementMenu(event, page, page.items.find(item => item.id === event.target.closest("[data-item]")?.dataset.item) ?? null));
    return fit;
  }
  /** Buttons without a colour of their own show the colour of their light. */
  function contentColor(cueId) {
    if (!autoColors.has(cueId)) { const color = cueColor(program, cueId); autoColors.set(cueId, color ? hex(color) : null); }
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
    for (const [uuid, entry] of Object.entries(preset.fixtures ?? {})) {
      for (const feature of entry.features ?? []) {
        if (feature.startsWith("custom--")) { engine.override(uuid, feature, {value: entry.custom?.[feature]}); continue; }
        const keys = {Intensity: ["intensity"], Color: ["color", "white"], PanTilt: ["pan", "tilt"], Shutter: ["shutter", "strobe"], Zoom: ["zoom"]}[feature] ?? [];
        (entry.segments ?? [{}]).forEach((segment, index) => {
          const data = Object.fromEntries(keys.filter(key => segment?.[key] !== undefined).map(key => [key, structuredClone(segment[key])]));
          if (Object.keys(data).length) engine.override(uuid, feature, data, index > 0 ? index : null);
        });
      }
    }
    selection = new Set(Object.keys(preset.fixtures ?? {}));
    editingPreset = presetId;
    tab = "design";
    render();
  }

  function designPanel() {
    syncFixtures();
    const wrap = el("div", "", "lk-design");
    if (editingPreset && program.presets[editingPreset]) {
      const banner = el("div", "", "lk-banner");
      banner.append(el("span", `${localize("Preset bearbeiten")}: „${program.presets[editingPreset].name}“`), button("Preset aktualisieren", () => {
        const fixtures = overrideFixtures();
        program.presets[editingPreset].fixtures = fixtures;
        engine.clearOverrides();
        engine.setProgram(program);
        persist();
        status(`Preset „${program.presets[editingPreset].name}“ aktualisiert.`);
        editingPreset = null;
        render();
      }, "lk-primary", "save"), button("Abbrechen", () => { editingPreset = null; engine.clearOverrides(); render(); }));
      wrap.append(banner);
    }
    if (!Object.keys(program.fixtures).length) {
      const empty = el("div", "", "lk-empty");
      const row = el("div", "", "lk-actions");
      row.append(button("Patch öffnen", () => openPatch(), "lk-primary", "patch"), button("Lightkey-Projekt importieren", () => fileInput.click(), "", "upload"));
      empty.append(el("p", "Noch keine Geräte. Trage sie im Patch ein, dann stehen sie hier."), row);
      wrap.append(empty);
      return wrap;
    }
    wrap.append(designInspector());
    return wrap;
  }

  /** Approximate colour of white light at a colour temperature in kelvin. */
  function temperature(kelvin) {
    const t = kelvin / 100, limit = value => Math.min(1, Math.max(0, value / 255));
    return [t <= 66 ? 1 : limit(329.7 * (t - 60) ** -.1332), limit(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755), t >= 66 ? 1 : t <= 19 ? 0 : limit(138.52 * Math.log(t - 10) - 305.04)];
  }
  function designInspector() {
    const inspector = el("div", "", "lk-props");
    if (!selection.size) {
      inspector.append(el("p", "Wähle Geräte in der Vorschau aus. Mit Umschalt-Taste wählst du mehrere; die Reihenfolge der Auswahl bestimmt das Auffächern und den Effektverlauf."));
      return inspector;
    }
    const uuids = [...selection].filter(uuid => program.fixtures[uuid]);
    const maps = uuids.map(uuid => program.fixtures[uuid]?.map ?? {});
    const first = engine.preview().values[uuids[0]] ?? {};
    const maxCells = Math.max(...uuids.map(cellsOf));
    if (cell !== "all" && cell >= maxCells) cell = "all";
    const cellIndex = cell === "all" ? null : cell;
    const shown = cellIndex === null ? first : first.cells?.[cellIndex] ?? first;
    const title = uuids.length === 1 ? named("strong", fixtureName(uuids[0]), "lk-chosen") : el("strong", `Auswahl: ${uuids.length} Geräte`, "lk-chosen");
    tools.append(title);
    if (maxCells > 1) {
      const choice = field("Pixel", "select", String(cell), {choices: [["all", "Alle Pixel gemeinsam"], ...Array.from({length: maxCells}, (_, index) => [String(index), `Pixel ${index + 1}`])]});
      choice.input.addEventListener("change", () => { cell = choice.input.value === "all" ? "all" : Number(choice.input.value); render(); });
      inspector.append(choice.wrap);
    }
    const apply = (feature, data, pixel = cellIndex) => { for (const uuid of uuids) engine.override(uuid, feature, data, ["Intensity", "Color"].includes(feature) ? pixel : null); };
    const hasColor = maps.some(map => map.color?.red) || uuids.some(uuid => cellsOf(uuid) > 1);
    const property = (title, icon) => {
      const box = el("section", "", "lk-prop");
      const head = el("h4", title);
      attachIconTo(head, icon);
      box.append(head);
      inspector.append(box);
      return box;
    };
    if (maps.some(map => map.intensity || Object.keys(map.color ?? {}).length) || maxCells > 1) {
      property("Dimmer", "sun").append(slider("Dimmer", shown.intensity ?? 0, 0, 1, .01, value => apply("Intensity", {intensity: value})));
    }
    if (hasColor) {
      const box = property("Farbe", "palette");
      const picker = Object.assign(document.createElement("input"), {type: "color", value: hex(shown.color ?? [1, 1, 1])});
      const wheel = colorWheel(shown.color ?? [1, 1, 1], color => { picker.value = hex(color); apply("Color", {color}); });
      const choose = color => { picker.value = color; wheel.set(rgb(color)); apply("Color", {color: rgb(color)}); };
      picker.addEventListener("input", () => { wheel.set(rgb(picker.value)); apply("Color", {color: rgb(picker.value)}); });
      // 25 favourite colours like Lightkey: click an empty slot to store the current colour,
      // click a stored colour to use it, right-click (or long-press) to clear it.
      const favorites = el("div", "", "lk-favorites");
      program.settings.colorFavorites ??= [];
      const stored = program.settings.colorFavorites;
      for (let slot = 0; slot < 25; slot++) {
        const color = stored[slot];
        const node = button(color ? "" : "+", () => {
          if (color) return choose(color);
          if (isLocked()) return;
          stored[slot] = picker.value;
          persist();
          render();
        }, "lk-fav");
        if (color) {
          node.dataset.color = color;
          node.style.background = color;
          node.setAttribute("aria-label", `${localize("Lieblingsfarbe")} ${slot + 1}: ${color}`);
          node.title = localize("Klicken: verwenden · Rechtsklick: entfernen");
          node.addEventListener("contextmenu", event => {
            event.preventDefault();
            if (isLocked()) return;
            stored[slot] = null;
            persist();
            render();
          });
        } else {
          node.setAttribute("aria-label", `${localize("Aktuelle Farbe als Lieblingsfarbe speichern")} (${slot + 1})`);
          node.title = localize("Aktuelle Farbe hier speichern");
        }
        favorites.append(node);
      }
      const swatches = el("div", "", "lk-swatches");
      for (const [name, color] of [["Weiß", "#ffffff"], ["Warm", "#ffc890"], ["Rot", "#ff0000"], ["Orange", "#ff7a00"], ["Gelb", "#ffd400"], ["Grün", "#00ff40"], ["Cyan", "#00e5ff"], ["Blau", "#0040ff"], ["Violett", "#8a00ff"], ["Magenta", "#ff00c8"]]) {
        const swatch = button("", () => choose(color), "lk-swatch");
        swatch.style.background = color;
        swatch.setAttribute("aria-label", localize(name));
        swatch.title = localize(name);
        swatches.append(swatch);
      }
      const custom = el("label", "Eigene Farbe", "lk-check");
      custom.prepend(picker);
      const fields = el("div", "", "lk-color-fields");
      fields.append(swatches, el("small", "Lieblingsfarben", "lk-hint"), favorites, custom);
      box.classList.add("lk-prop-color");
      box.append(wheel.node, fields);
    }
    if (hasColor) {
      const box = inspector.lastElementChild;
      // Warm to cold white; a rough scale, the fixture decides how it looks.
      box.querySelector(".lk-color-fields").append(slider("Farbtemperatur", 4500, 2000, 9000, 100, value => { const color = temperature(value); box.querySelector("input[type=color]").value = hex(color); apply("Color", {color}); }, value => `${value} K`));
      if (maps.some(map => map.color?.white)) box.querySelector(".lk-color-fields").append(slider("Weißanteil", shown.white ?? 0, 0, 1, .01, value => apply("Color", {white: value})));
    }
    if (maps.some(map => map.zoom || map.shutter)) {
      const box = property("Strahl", "bulb");
      if (maps.some(map => map.zoom)) box.append(slider("Zoom", first.zoom ?? 0, 0, 1, .01, value => { for (const uuid of uuids) if (program.fixtures[uuid].map?.zoom) engine.override(uuid, "Zoom", {zoom: value}); }));
      const modes = new Set(maps.flatMap(map => Object.keys(map.shutter?.modes ?? {})));
      const names = {"0": "Geschlossen", "1": "Offen", "2": "Strobe"}, offered = ["1", "0", "2"].filter(mode => modes.has(mode));
      if (offered.some(mode => mode !== "1")) {
        const flashing = first.shutter === 2 && first.strobe > 0, current = String(first.shutter === 2 && !flashing ? 1 : first.shutter ?? 1);
        const shutter = field("Shutter", "select", offered.includes(current) ? current : "", {choices: [...(offered.includes("1") ? [] : [["", "Dauerlicht"]]), ...offered.map(mode => [mode, names[mode]])]});
        const set = data => { for (const uuid of uuids) if (program.fixtures[uuid].map?.shutter) engine.override(uuid, "Shutter", data); };
        shutter.input.addEventListener("change", () => { set({shutter: Number(shutter.input.value || 1), ...(shutter.input.value === "2" ? {strobe: first.strobe || 5} : {})}); render(); });
        box.append(shutter.wrap);
        if (flashing) box.append(slider("Strobe-Tempo", first.strobe, 1, 20, .5, value => set({shutter: 2, strobe: value}), value => `${value}`), el("p", "Blitzlicht kann Anfälle auslösen. Kündige es vorher an.", "lk-hint"));
      }
    }
    const movers = maps.some(map => map.pan && map.tilt);
    if (movers) {
      const box = property("Position", "move");
      const now = () => engine.preview().values[uuids[0]] ?? {};
      box.append(positionPad({pan: first.pan ?? 0, tilt: first.tilt ?? Math.PI / 2, onMove: ({pan, tilt}) => apply("PanTilt", {pan, tilt})}));
      const degrees = value => `${Math.round(value * 180 / Math.PI)}°`;
      const fine = el("details", "", "lk-fine");
      fine.append(el("summary", "Fein einstellen"),
        slider("Pan", first.pan ?? 0, -Math.PI * 1.5, Math.PI * 1.5, .01, value => apply("PanTilt", {pan: value, tilt: now().tilt ?? Math.PI / 2}), degrees),
        slider("Tilt", first.tilt ?? Math.PI / 2, -Math.PI, Math.PI, .01, value => apply("PanTilt", {tilt: value, pan: now().pan ?? 0}), degrees));
      const info = program.fixtures[uuids[0]];
      const mounting = field("Montage", "select", info.tiltZero < 0 ? "hanging" : "standing", {choices: [["standing", "stehend"], ["hanging", "hängend"]]});
      mounting.input.addEventListener("change", () => {
        for (const uuid of uuids) program.fixtures[uuid].tiltZero = mounting.input.value === "hanging" ? -Math.PI / 2 : Math.PI / 2;
        engine.setProgram(program);
        persist();
      });
      const invert = field("Pan umkehren", "checkbox", info.invertPan === true);
      invert.input.addEventListener("change", () => { for (const uuid of uuids) program.fixtures[uuid].invertPan = invert.input.checked; engine.setProgram(program); persist(); });
      fine.append(mounting.wrap, invert.wrap);
      box.append(fine);
    }
    const more = el("section", "", "lk-prop");
    const moreHead = el("h4", "Funktionen");
    attachIconTo(moreHead, "settings");
    more.append(moreHead);
    for (const [key, target] of Object.entries(maps[0].custom ?? {})) {
      const mode = profileMode(lichtregieFixture(uuids[0]));
      const channel = mode?.channels.find(item => item.id === target.channel);
      const label = el("label", channel?.name ?? "Funktion", "lk-select");
      const select = document.createElement("select");
      target.settings.forEach((range, index) => select.add(new Option(channel?.ranges?.find(item => item.min === range[0])?.name ?? `${range[0]}–${range[1]}`, String(index))));
      const level = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: first.custom?.[key]?.[1] ?? 0});
      if (first.custom?.[key]) select.value = String(first.custom[key][0]);
      const update = () => { for (const uuid of uuids) engine.override(uuid, key, {value: [Number(select.value), level.valueAsNumber]}); };
      select.addEventListener("change", update);
      level.addEventListener("input", update);
      label.append(select, level);
      more.append(label);
    }
    if (first.custom?.["custom--shutter"]) {
      const shutter = field("Shutter", "select", String(first.custom["custom--shutter"][0]), {choices: [["0", "Offen"], ["1", "Wie in der bisherigen Szene"]]});
      const kept = first.custom["custom--shutter"][1];
      shutter.input.addEventListener("change", () => { for (const uuid of uuids) engine.override(uuid, "custom--shutter", {value: shutter.input.value === "0" ? [0, 0] : [1, kept]}); });
      more.append(shutter.wrap);
    }
    if (more.children.length > 1) inspector.append(more);
    if (uuids.length > 1 || maxCells > 1) inspector.append(fanPanel(uuids, {color: hasColor, movers}));
    const actions = tools;
    if (!isLocked()) {
      actions.append(button("Als Preset speichern", () => {
        dialog("Neues Preset", [["name", "Name", "Neues Preset", {required: true, maxLength: 60}]], ({name}) => {
          const id = storeOverrides(name.trim(), uuids);
          if (!id) return;
          program.palette.push({kind: "preset", id});
          engine.clearOverrides();
          engine.setPreset(id, true);
          persist();
          render();
        });
      }, "", "save"), button("Effekt erstellen", () => {
        dialog("Effekt erstellen", [["type", "Vorlage", effectTemplates[0].type, effectTemplates.map(item => [item.type, localize(item.name)])]], ({type}) => {
          if (palette.createEffect(type, uuids)) render();
        });
      }, "", "effect"));
    }
    if (editingPreset === null && !isLocked()) actions.append(button("Bühne als Preset", () => storeStage(), "", "copy"));
    actions.append(button("Überschreibungen löschen", () => { for (const uuid of uuids) engine.clearOverrides(uuid); render(); }, "", "close"));
    return inspector;
  }

  /** Static fan: spreads dimmer, colour, pan or tilt over the ordered selection or its pixels. */
  function fanPanel(uuids, {color, movers}) {
    const box = el("details", "", "lk-fan");
    box.open = true;
    box.append(el("summary", "Auffächern"));
    const pixelsAvailable = uuids.some(uuid => cellsOf(uuid) > 1);
    const over = field("Über", "select", pixelsAvailable ? "pixels" : "fixtures", {choices: [["fixtures", "Geräte (Auswahlreihenfolge)"], ...(pixelsAvailable ? [["pixels", "Einzelne Pixel"]] : [])]});
    const shape = field("Verlauf", "select", "linear", {choices: [["linear", "Von Rand zu Rand"], ["mirror", "Von der Mitte nach außen"]]});
    box.append(over.wrap, shape.wrap);
    const units = () => over.input.value === "pixels"
      ? uuids.flatMap(uuid => Array.from({length: cellsOf(uuid)}, (_, index) => ({uuid, cell: cellsOf(uuid) > 1 ? index : null})))
      : uuids.map(uuid => ({uuid, cell: null}));
    const row = (label, inputs, run) => {
      const line = el("div", "", "lk-fan-row");
      line.append(el("span", label), ...inputs.map(item => item.wrap), button("Anwenden", run, "lk-mini"));
      box.append(line);
    };
    const from = field("von %", "number", 100, {min: 0, max: 100, step: 1});
    const to = field("bis %", "number", 0, {min: 0, max: 100, step: 1});
    row("Dimmer", [from, to], () => {
      const list = units();
      const values = fanValues(list.length, (read(from.input) || 0) / 100, (read(to.input) || 0) / 100, shape.input.value);
      list.forEach((unit, index) => engine.override(unit.uuid, "Intensity", {intensity: Math.min(1, Math.max(0, values[index]))}, unit.cell));
    });
    if (color) {
      const start = field("von", "color", "#ff0000");
      const end = field("bis", "color", "#0040ff");
      row("Farbverlauf", [start, end], () => {
        const list = units();
        const values = fanValues(list.length, rgb(start.input.value), rgb(end.input.value), shape.input.value);
        list.forEach((unit, index) => engine.override(unit.uuid, "Color", {color: values[index]}, unit.cell));
      });
    }
    if (movers) {
      for (const [key, label, low, high] of [["pan", "Pan", -45, 45], ["tilt", "Tilt", -20, 20]]) {
        const a = field("von °", "number", low, {min: -270, max: 270, step: 1});
        const b = field("bis °", "number", high, {min: -270, max: 270, step: 1});
        row(label, [a, b], () => {
          const movable = uuids.filter(uuid => program.fixtures[uuid]?.map?.pan);
          const values = fanValues(movable.length, read(a.input) || 0, read(b.input) || 0, shape.input.value);
          movable.forEach((uuid, index) => {
            const current = engine.preview().values[uuid] ?? {};
            const zero = key === "tilt" ? program.fixtures[uuid]?.tiltZero ?? Math.PI / 2 : 0;
            const value = zero + values[index] * Math.PI / 180;
            engine.override(uuid, "PanTilt", key === "pan" ? {pan: value, tilt: current.tilt ?? Math.PI / 2} : {tilt: value, pan: current.pan ?? 0});
          });
        });
      }
    }
    box.append(el("p", "Die Werte verteilen sich in der Reihenfolge, in der du die Geräte ausgewählt hast.", "lk-hint"));
    return box;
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

  // Keyboard shortcuts of the Lightkey area
  const firstCuelist = () => pageOf(activePane)?.items.find(item => item.kind === "cuelist");
  const shortcuts = [
    {keys: ["Enter"], label: "GO der ersten Cueliste auf der Seite", run: () => { const list = firstCuelist(); if (list) { engine.cuelistGo(list.id); render(); } }, cue: true},
    {keys: ["Shift+Enter"], label: "Cueliste einen Schritt zurück", run: () => { const list = firstCuelist(); if (list) { engine.cuelistBack(list.id); render(); } }, cue: true},
    {keys: ["Digit1", "Digit9"], label: "Live-Seite 1 bis 9 anzeigen", range: true},
    {keys: ["T"], label: "Tap Tempo", run: () => { engine.tap(); renderBeat(); persist(); }},
    {keys: ["B"], label: "Blind-Modus an/aus", run: () => { engine.setBlind(engine.blind ? "exit" : "enter"); render(); }, edit: true},
    {keys: ["F"], label: "Freeze an/aus", run: () => { engine.setFreeze(!engine.frozen); render(); }, edit: true},
    {keys: ["Primary+Z"], label: "Rückgängig", run: () => travel("undo"), edit: true},
    {keys: ["Primary+Shift+Z"], label: "Wiederholen", run: () => travel("redo"), edit: true},
    {keys: ["G"], label: "Geteilte Ansicht an/aus", run: () => { tab = "live"; toggleSplit(); }},
    {keys: ["E"], label: "Live-Seite bearbeiten an/aus", run: () => { tab = "live"; editing = !editing; chosen = new Set(); render(); }, edit: true},
    {keys: ["Shift+Backspace"], label: "Alle Cues aus", run: () => engine.deactivateAll(), cue: true},
    {keys: ["Primary+Shift+L"], label: "Lichtpult sperren", run: () => { if (!lock.on) setLock(true); }},
    {keys: ["?"], label: "Diese Übersicht öffnen", run: () => showShortcuts()}
  ];
  const keyText = key => key === "?" ? "?" : shortcutLabel(key, mac);

  /** Keys while a live page is edited: copy, paste, duplicate, delete, nudge. */
  function editKey(event) {
    if (!editing || tab !== "live" || isLocked()) return false;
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
    if (event.key === "Enter" && event.target.closest?.("button,a,summary")) return;
    if (editKey(event)) { event.preventDefault(); return; }
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    const key = event.key === "?" ? "?" : plain && ["Enter", "Backspace"].includes(event.key) ? `${event.shiftKey ? "Shift+" : ""}${event.key}` : keyboardShortcut(event, mac);
    // Keys of the active PGB Light keyboard profile (for example GO or blackout) keep working.
    if (!key || reservedKey(key)) return;
    const digit = /^Digit([1-9])$/.exec(key);
    if (digit) {
      const page = program.pages[Number(digit[1]) - 1];
      if (page) { event.preventDefault(); tab = "live"; showPage(page.id); }
      return;
    }
    const shortcut = shortcuts.find(item => !item.range && item.keys.includes(key));
    if (!shortcut) return;
    if ((shortcut.edit && isLocked()) || (shortcut.cue && cuesLocked())) { event.preventDefault(); status("Das Lichtpult ist gesperrt.", "warning"); return; }
    event.preventDefault();
    shortcut.run();
  }
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("pointerdown", event => {
    for (const wrap of host.querySelectorAll(".lk-page-menu-wrap")) {
      if (wrap.contains(event.target)) continue;
      wrap.querySelector(".lk-page-list").hidden = true;
      wrap.querySelector("[data-page-opener]").setAttribute("aria-expanded", "false");
    }
  });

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
    content.append(rows.length ? table(rows.map(row => [row.trigger, row.action]), ["Auslöser", "Aktion"]) : el("p", "Keine Tasten- oder MIDI-Zuordnungen. Lege sie unter „Tasten und MIDI“ an.", "lk-hint"));
    infoDialog("Tastenkürzel", content);
  }

  // Beat and status
  function renderBeat() {
    bpmLabel.textContent = `${engine.bpm.toFixed(engine.bpm % 1 ? 1 : 0)} BPM`;
  }

  function render() {
    const locked = isLocked();
    if (locked && tab !== "extras") tab = "live";
    const editor = locked ? null : palette.editor;
    const chosen = editor?.();
    if (tab === "palette" && !chosen) tab = "design";
    const tabChanged = host.dataset.tab !== tab;
    host.dataset.tab = tab;
    for (const [key, node] of Object.entries(tabButtons)) {
      node.setAttribute("aria-selected", String(key === tab));
      node.disabled = locked && key !== "live";
    }
    tabs.hidden = locked;
    tabButtons.palette.hidden = !chosen;
    preview.node.hidden = divider.node.hidden = !Object.keys(program.fixtures).length || tab === "control" || tab === "extras";
    if (extras) extras.hidden = tab !== "extras";
    body.hidden = tab === "extras";
    blindButton.setAttribute("aria-pressed", String(engine.blind));
    cancelBlind.hidden = !engine.blind;
    freezeButton.setAttribute("aria-pressed", String(engine.frozen));
    undoButton.disabled = locked || !history.canUndo;
    redoButton.disabled = locked || !history.canRedo;
    for (const node of [blindButton, cancelBlind, freezeButton, bpmButton, importButton]) node.disabled = locked;
    masterInput.disabled = cuesLocked();
    liveButton.setAttribute("aria-pressed", String(live));
    liveButton.disabled = cuesLocked();
    liveButton.lastChild.textContent = localize(live ? "DMX-Ausgabe aktiv" : "Auf DMX ausgeben");
    lockButton.setAttribute("aria-pressed", String(locked));
    lockButton.lastChild.textContent = localize(locked ? "Gesperrt" : "Sperren");
    lockButton.title = localize(locked ? "Klicken, um die Sperre aufzuheben" : "Lichtpult gegen Bearbeiten sperren");
    reportButton.hidden = !lastReport && !program.source;
    host.dataset.locked = String(locked);
    renderBeat();
    tools.replaceChildren();
    const scroll = tabChanged ? 0 : body.scrollTop;
    if (tab === "extras") { if (locked) tools.append(button("Zurück zu Live", () => { tab = "live"; render(); }, "", "play")); body.replaceChildren(); }
    else body.replaceChildren(tab === "live" ? livePage() : tab === "palette" ? chosen : tab === "design" ? designPanel() : control.panel());
    body.scrollTop = scroll;
    const withSide = !locked && tab !== "extras" && area().side && Object.keys(program.fixtures).length > 0;
    sideButton.hidden = locked || tab === "extras" || !Object.keys(program.fixtures).length;
    sideButton.setAttribute("aria-pressed", String(withSide));
    // The settings of chosen elements take the place of the palette.
    const page = editing && tab === "live" && !locked ? pageOf(activePane) : null, picked = chosenOn(page);
    const settings = picked.length ? inspector(page, picked) : null;
    host.dataset.side = String(withSide || Boolean(settings));
    if (settings) side.replaceChildren(settings);
    else if (withSide) { const sidebar = palette.sidebar(); if (sidebar.parentElement !== side) side.replaceChildren(sidebar); }
    side.hidden = !withSide && !settings;
    preview.refresh();
    divider.update();
    footer.textContent = localize(engine.blind ? "Blind-Modus: Änderungen erscheinen nur in der Vorschau, die Bühne bleibt unverändert." :
      engine.frozen ? "Ausgabe eingefroren." : locked ? (lock.cues ? "Gesperrt: Bedienung und Bearbeitung sind gesperrt." : "Gesperrt: Cues lassen sich auslösen, Bearbeiten ist gesperrt.")
        : live ? "" : "Vorschau · keine DMX-Ausgabe");
    host.dataset.override = String(engine.blind || engine.frozen || cuesLocked());
    if (tabChanged) onTabChange(tab);
  }

  function animate() {
    frame = requestAnimationFrame(animate);
    if (!visible()) return;
    const result = engine.preview();
    beatDot.dataset.on = String(engine.beatPhase() < .15);
    for (const node of body.querySelectorAll(".lk-cue")) {
      const level = engine.cueLevel(node.dataset.cue);
      node.dataset.active = String(level > 0.001);
      node.style.setProperty("--level", String(level));
    }
    preview.paint(result.values, engine.master);
    preview.label(localize(engine.blind ? "Blind-Vorschau" : engine.frozen ? "Ausgabe eingefroren" : live ? "Auf der Bühne" : "Vorschau, DMX aus"));
    // Adaptive background like Lightkey: the desk takes on the colour that is on stage.
    if (++ambientFrame % 12 === 0) {
      const sum = [0, 0, 0];
      let weight = 0;
      for (const state of Object.values(result.values)) {
        const level = (state.intensity ?? 0) * engine.master;
        if (!(level > 0)) continue;
        const color = state.color ?? [1, 1, 1];
        for (let axis = 0; axis < 3; axis++) sum[axis] += color[axis] * level;
        weight += level;
      }
      const ambient = weight > 0 ? hex(sum.map(value => value / weight * Math.min(1, weight / 2))) : "#000000";
      if (ambient !== lastAmbient) { lastAmbient = ambient; section?.style.setProperty("--lk-ambient", ambient); }
    }
  }

  // Start
  engine.setLocked(lock.on);
  syncFixtures();
  startHistory();
  const restored = restoreState();
  engine.subscribe(saveStateSoon);
  addEventListener("beforeunload", saveState);
  render();
  animate();
  control.reload();
  if (restored) status("Letzter Zustand des Lichtpults wiederhergestellt.");

  return {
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
      if (next === "palette") desk.edit.side = true;
      render();
    },
    /** Switches on the "Beim Beenden aktivieren" cues; returns their longest fade (s), or -1 if there are none. */
    shutdown() { return engine.hasShutdown ? engine.shutdown() : -1; },
    reload(next) {
      touchRevision++;
      program = normalizeLightkey(next) ?? emptyProgram();
      engine.setProgram(program);
      engine.setBpm(program.settings.bpm ?? 120);
      palette.reset();
      editingPreset = null;
      const known = new Set(program.pages.map(page => page.id));
      panes = panes.map(id => known.has(id) ? id : program.pages[0]?.id ?? null);
      chosen = new Set();
      syncFixtures();
      startHistory();
      control.reload();
      render();
    },
    /** Lights for the DMX output while Lightkey output is switched on; null otherwise. */
    liveLights(fixtures) {
      if (!live || !liveAllowed()) return null;
      return this.asLights(engine.output(), fixtures);
    },
    /** What the desk shows right now, for the stage view. */
    previewLights(fixtures) { return this.asLights(engine.preview(), fixtures).map(light => light ?? newLight()); },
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
      if (editing && tab === "live") { chosen = new Set(pageOf(activePane)?.items.map(item => item.id)); render(); return true; }
      return this.selectFixtures(getState().fixtures.map(fixture => fixture.id));
    },
    toggleFreeze() { if (isLocked()) return false; engine.setFreeze(!engine.frozen); render(); return true; },
    allOff() { if (cuesLocked()) return false; engine.deactivateAll(); render(); return true; },
    /** Marks fixtures (PGB fixture IDs) in the desk. */
    selectFixtures(ids) {
      if (isLocked()) return false;
      selection = new Set(ids.flatMap(id => Object.keys(program.fixtures).filter(uuid => program.fixtures[uuid].fixture === id)));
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
      else if (action.type === "lightkey-tap") { engine.tap(); renderBeat(); persist(); }
      else if (action.type === "lightkey-off") engine.deactivateAll();
      if (visible()) render();
      return true;
    },
    dial(type, amount) {
      if (cuesLocked()) return;
      if (type === "lightkey-master") {
        engine.setMaster(Math.min(1, Math.max(0, engine.master + amount * .02)));
        masterInput.value = String(engine.master);
        masterControl.querySelector("output").textContent = `${Math.round(engine.master * 100)} %`;
      } else if (type === "lightkey-bpm") { engine.setBpm(Math.min(300, Math.max(20, Math.round(engine.bpm) + amount))); renderBeat(); persist(); }
    },
    dialFeedback(type) {
      if (type === "lightkey-master") return {text: `${Math.round(engine.master * 100)} %`, level: engine.master};
      if (type === "lightkey-bpm") return {text: `${Math.round(engine.bpm)}`, level: (engine.bpm - 20) / 280};
      return {text: "–", level: 0};
    },
    get live() { return live; },
    engine,
    destroy() {
      cancelAnimationFrame(frame);
      saveState();
      control.destroy();
      document.removeEventListener("keydown", onKeyDown);
      removeEventListener("beforeunload", saveState);
    }
  };
}
