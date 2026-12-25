import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {keyboardShortcut, shortcutLabel} from "./commands.mjs";
import {attachedGroups, createLightkeyEngine} from "./lightkey-engine.mjs";
import {importLightkeyProject} from "./lightkey-import.mjs";
import {createLightkeyControl} from "./lightkey-control.mjs";
import {createPaletteEditor} from "./lightkey-palette.mjs";
import {fixturePixels, mapFromMode} from "./lightkey-fixtures.mjs";
import {adoptPatch, convertScenes, deskLight, mergePrograms, newCue, plainCues, sceneToPreset, simpleLight} from "./desk-convert.mjs";
import {newLight} from "./show-model.mjs";
import {button, el, field, iconButton, named, read, slider, uid} from "./lightkey-ui.mjs";
import {attachIcon} from "./icons.mjs";
import {createPreview} from "./stage-picture.mjs";
import {createSceneEditor} from "./scene-editor.mjs";
import {addElement, copyElements, createHistory, exportPresets, freePlace, importPresets, moveToPage, pasteElements, removeElements, unusedPresets} from "./desk-edit.mjs";
import {addGroup, boardGroups, keepGroups, moveTiles, ownPreset, removeGroup, removeTiles, sceneLook, setGroupSliders, syncFrames} from "./scene-board.mjs";
import {frameSliders, openContextMenu} from "./desk-menu.mjs";

/* The "Szenen" page: large keys in groups, beside them what is on stage right now. Scenes are built in the
   scene editor; building blocks, keys and MIDI, groups and iPad are further views of the same page. */

const emptyProgram = () => ({format: 1, source: null, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [],
  bindings: [], settings: {bpm: 120}, stage: {width: 800, height: 600}, raw: {}});
const mac = window.lichtregie?.platform === "darwin" || (!window.lichtregie && /Mac/.test(navigator.platform));
const lockKey = "pgb-lightkey-lock-v1";
const deskKey = "pgb-light-scenes-v1";
const stateKey = id => `pgb-lightkey-state-v1:${id}`;
const kindIcons = {scene: "layers", color: "palette", effect: "effect", position: "move", level: "sun", empty: "plus"};
const kindNames = {scene: "Szene", color: "Farbe", effect: "Effekt", position: "Position", level: "Helligkeit", empty: "Noch leer"};
const sizes = {small: "Klein", medium: "Mittel", large: "Groß"};

export function normalizeLightkey(value) {
  if (!value || value.format !== 1 || typeof value !== "object") return null;
  const program = {...emptyProgram(), ...value};
  for (const key of ["fixtures", "presets", "sequences", "cues", "raw", "settings", "stage"]) if (!program[key] || typeof program[key] !== "object" || Array.isArray(program[key])) program[key] = emptyProgram()[key];
  for (const key of ["palette", "pages", "bindings"]) if (!Array.isArray(program[key])) program[key] = [];
  // Groups of tiles from another program version or a damaged file never hide a scene.
  for (const page of program.pages) if (page.groups !== undefined && !(Array.isArray(page.groups) && page.groups.every(group => group && typeof group.id === "string" && typeof group.name === "string" && Array.isArray(group.items)))) delete page.groups;
  return program;
}

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {/* Storage full or blocked: state is not remembered. */}
}
const flatten = nodes => nodes.flatMap(node => node.kind === "group" ? flatten(node.children) : [node]);

export function mountSceneDesk(host, {getState, save, assertImportAllowed, applyImport, profileMode, visible, dialog, status, liveAllowed, openPatch = () => {}, request, reservedKey = () => false, extras = null, menuNodes = [], onTabChange = () => {}, onConverted = () => {}}) {
  host.classList.add("sz-desk");
  let program = normalizeLightkey(getState().lightkey) ?? emptyProgram();
  const engine = createLightkeyEngine(program);
  let tab = "live";                 // "live" (scenes), "blocks", "control" or "extras"; the scene editor lies on top
  let pageId = program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null;
  let arranging = false;
  let chosen = new Set();           // tiles chosen while arranging
  let filter = "";                  // group shown alone
  let query = "";
  const history = createHistory();
  const looks = new Map();
  let live = false;
  let lastReport = null;
  let frame = 0;
  let stateTimer = 0;
  let lock = {on: false, cues: false, ...readStore(lockKey)};
  let appLocked = lock.byApp === true;
  let touchRevision = 0;
  let sceneCache = null;
  const view = {size: "medium", stage: true, ...readStore(deskKey)};
  if (!sizes[view.size]) view.size = "medium";
  const saveView = () => writeStore(deskKey, view);

  // sync: the desk only followed the patch, nobody edited anything.
  const persist = (sync = false) => { history.record(program, sync === true); looks.clear(); touchRevision++; sceneCache = null; program.settings.bpm = engine.bpm; save(program, sync === true); };
  /** After an edit: the engine, the project file and the page follow. */
  const commit = () => { suggested = null; engine.setProgram(program); persist(); render(); };
  let suggested = null; // page whose groups are only the suggestion so far
  /** Starts or ends arranging. Looking at it without changing anything keeps the suggested groups. */
  function arrange(on) {
    if (suggested) { delete suggested.groups; suggested = null; }
    arranging = on;
    chosen = new Set();
    filter = "";
    const page = currentPage();
    if (on && page && !Array.isArray(page.groups)) { keepGroups(program, page, localize); suggested = page; }
    render();
  }
  /** Undo and redo for everything that is built here; running scenes go on. */
  function travel(direction) {
    if (isLocked() || editor.active) return false;
    const next = history[direction](program);
    if (!next) return false;
    program = next;
    engine.setProgram(program);
    if (!program.pages.some(page => page.id === pageId)) pageId = program.pages[0]?.id ?? null;
    const known = new Set(program.pages.flatMap(page => page.items.map(item => item.id)));
    chosen = new Set([...chosen].filter(id => known.has(id)));
    adoptPatch(program, getState().fixtures);
    touchRevision++; sceneCache = null; looks.clear();
    save(program);
    palette.prune();
    control.reload();
    render();
    status(direction === "undo" ? "Rückgängig gemacht." : "Wiederhergestellt.");
    return true;
  }
  const isLocked = () => lock.on;
  const cuesLocked = () => lock.on && lock.cues;
  const control = createLightkeyControl({engine, getProgram: () => program, selectPage: id => showPage(id), request, save: () => persist(), isLocked: cuesLocked});

  // Fixtures: names, stage positions and pixel counts
  const lichtregieFixture = uuid => getState().fixtures.find(item => item.id === program.fixtures[uuid]?.fixture);
  const fixtureName = uuid => lichtregieFixture(uuid)?.name ?? program.fixtures[uuid]?.name ?? "?";
  const cellsOf = uuid => Math.max(1, Math.trunc(program.fixtures[uuid]?.cells ?? 1));

  /** Every fixture of the patch is in the desk; scenes of the former scene pages become scenes here. */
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
      onConverted(converted);
    }
    if (!program.pages.some(page => page.id === pageId)) pageId = program.pages[0]?.id ?? null;
    if (dirty) { engine.setProgram(program); persist(true); }
  }

  const palette = createPaletteEditor({getProgram: () => program, engine, persist, render: () => render(), status, fixtureName, fixturePosition: uuid => ({x: lichtregieFixture(uuid)?.x ?? 0, y: lichtregieFixture(uuid)?.y ?? 0}), cellsOf,
    contextMenu: (event, entries) => openContextMenu(host, event, entries), unused: () => unusedPresets(program), exportFile: ids => savePresetFile(ids), importFile: () => presetInput.click(), openDesign: id => editor.openBlock(id), isLocked, dialog});

  /* ---------- scene editor ---------- */

  const currentPage = () => program.pages.find(page => page.id === pageId) ?? null;
  /** The page scenes are put on; made when there is none yet. */
  function needPage() {
    if (!currentPage()) {
      const page = {id: uid(), name: localize("Szenen"), fade: .3, priority: 0, items: []};
      program.pages.push(page);
      pageId = page.id;
    }
    return currentPage();
  }
  /** The arrangement becomes changeable as soon as somebody changes it. */
  const editableGroups = page => Array.isArray(page.groups) ? page.groups : keepGroups(program, page, localize);
  const editor = createSceneEditor({engine, getProgram: () => program, getFixtures: () => getState().fixtures, getObjects: () => getState().overlays ?? [], fixtureOf: lichtregieFixture, cellsOf, profileMode, status, dialog,
    isLive: () => live && liveAllowed(), isLocked,
    groups: () => boardGroups(program, currentPage()).filter(group => !group.auto).map(group => [group.id, group.name]),
    groupOf: item => boardGroups(program, currentPage()).find(group => !group.auto && group.items.some(entry => entry.id === item.id))?.id ?? "",
    saveSettings: change => { Object.assign(program.settings, change); persist(); },
    saveFixtures: (uuids, change, draft) => { for (const uuid of uuids) { Object.assign(program.fixtures[uuid], change); Object.assign(draft.fixtures[uuid], change); } persist(); },
    onOpen: () => arrange(false),
    render: () => render(),
    store: storeEdit});

  /** Takes the finished draft of the editor into the project. */
  function storeEdit({kind, id, item, group, draft}) {
    const known = new Set(flatten(program.palette).map(node => node.id));
    const adopt = preset => { program.presets[preset] = structuredClone(draft.presets[preset]); if (!known.has(preset)) program.palette.push({kind: "preset", id: preset}); };
    if (kind === "block") adopt(id);
    else {
      const own = ownPreset(draft, id), page = program.pages.find(entry => entry.items.some(tile => tile.id === item.id)) ?? needPage();
      if (own) adopt(own);
      const cue = structuredClone(draft.cues[id]);
      // A key belongs to one scene.
      if (cue.shortcut) for (const other of Object.values(program.cues)) if (other.shortcut === cue.shortcut) delete other.shortcut;
      program.cues[id] = cue;
      let tile = page.items.find(entry => entry.id === item.id);
      if (!tile) {
        tile = {kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue: id, rect: freePlace(page.items, 120, 40)};
        page.items.push(tile);
      }
      tile.kind = item.kind;
      tile.color = item.color;
      tile.behavior = item.behavior;
      if (item.kind === "fader") tile.vertical ??= true;
      const before = boardGroups(program, page).find(entry => !entry.auto && entry.items.some(other => other.id === tile.id))?.id ?? "";
      if (group && group !== before) { if (!Array.isArray(page.groups)) keepGroups(program, page, localize); if (page.groups.some(entry => entry.id === group)) moveTiles(page, [tile.id], group); }
      filter = "";
    }
    engine.setProgram(program);
    persist();
  }
  const newScene = (options = {}) => {
    if (isLocked() || editor.active) return;
    if (!Object.keys(program.fixtures).length) return status("Trage zuerst Geräte im Patch ein.", "warning");
    const groups = currentPage()?.groups;
    editor.newScene({group: groups?.some(item => item.id === filter) ? filter : "", ...options});
  };
  const stage = run => engine.onStage(run);
  const uuidsOf = ids => ids.flatMap(id => Object.keys(program.fixtures).filter(uuid => program.fixtures[uuid].fixture === id));
  const editScene = item => { if (!isLocked() && program.cues[item.cue]) editor.openScene(item); };

  /* ---------- bar at the top ---------- */

  const bar = el("header", "", "sz-bar");
  const fileInput = Object.assign(document.createElement("input"), {type: "file", accept: ".lightkeyproj", hidden: true});
  const presetInput = Object.assign(document.createElement("input"), {type: "file", accept: ".json,.pgbpresets", hidden: true});
  const importButton = button("Lightkey-Projekt importieren", () => fileInput.click(), "", "upload");
  const reportButton = button("Importbericht", () => showReport(), "", "file");
  const tabButton = (key, label, icon) => button(label, () => { tab = key; render(); }, "", icon);
  const lockButton = button("Sperren", () => void toggleLock(), "", "lock");
  const menu = el("div", "", "lk-menu");
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  const editOnly = [tabButton("blocks", "Bausteine", "palette"), tabButton("control", "Tasten und MIDI", "keyboard")];
  menu.append(...editOnly, ...(extras ? [tabButton("extras", "Gruppen und iPad", "faders")] : []), document.createElement("hr"), ...menuNodes, importButton, reportButton, document.createElement("hr"),
    button("Tastenkürzel", () => showShortcuts(), "", "keyboard"), button("Ansicht und Start", () => showSettings(), "", "settings"), lockButton);
  for (const node of menu.querySelectorAll("button")) { node.setAttribute("role", "menuitem"); node.addEventListener("click", () => closeMenu()); }
  const moreButton = button("Mehr", () => { menu.hidden ? openMenu() : closeMenu(); }, "", "more");
  moreButton.setAttribute("aria-haspopup", "menu");
  moreButton.setAttribute("aria-expanded", "false");
  const moreWrap = el("div", "", "lk-more-wrap");
  moreWrap.append(moreButton, menu);
  function openMenu() { menu.hidden = false; moreButton.setAttribute("aria-expanded", "true"); menu.querySelector("button:not([disabled],[hidden])")?.focus(); }
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; moreButton.setAttribute("aria-expanded", "false"); }
  document.addEventListener("pointerdown", event => { if (!moreWrap.contains(event.target)) closeMenu(); });
  menu.addEventListener("keydown", event => { if (event.key === "Escape") { closeMenu(); moreButton.focus(); } });
  const search = Object.assign(document.createElement("input"), {type: "search", placeholder: localize("Szene suchen …")});
  search.setAttribute("aria-label", localize("Szene suchen …"));
  search.addEventListener("input", () => { query = search.value.trim().toLocaleLowerCase(); drawBoard(); });
  search.addEventListener("keydown", event => { if (event.key === "Escape" && search.value) { search.value = query = ""; drawBoard(); event.stopPropagation(); } });
  const sideButton = button("Bühne", () => { view.stage = !view.stage; saveView(); render(); }, "sz-quiet", "eye");
  sideButton.title = localize("Bühne und laufende Szenen ein- oder ausblenden");

  function pageSelect() {
    const select = document.createElement("select");
    select.className = "sz-page";
    select.setAttribute("aria-label", localize("Seite"));
    for (const page of program.pages) { const option = new Option(page.name, page.id); option.dataset.localized = ""; select.add(option); }
    if (arranging) select.add(new Option(localize("Neue Seite …"), "new"));
    select.value = pageId ?? "";
    select.addEventListener("change", () => { if (select.value === "new") { select.value = pageId ?? ""; newPage(); } else showPage(select.value); });
    return select;
  }
  function drawBar() {
    const locked = isLocked(), nodes = [];
    if (editor.active) nodes.push(el("h2", editor.active.kind === "block" ? "Baustein" : editor.active.isNew ? "Neue Szene" : "Szene bearbeiten"), ...editor.bar());
    else if (tab !== "live") nodes.push(button("Szenen", () => { tab = "live"; render(); }, "", "arrowLeft"), el("h2", {blocks: "Bausteine", control: "Tasten und MIDI", extras: "Gruppen und iPad"}[tab]), el("span", "", "sz-space"),
      ...(tab === "blocks" ? [button("Neuer Baustein", () => editor.openBlock(null), "lk-primary", "plus")] : []), moreWrap);
    else {
      nodes.push(el("h2", "Szenen"));
      if (program.pages.length > 1 || arranging && program.pages.length) nodes.push(pageSelect());
      if (arranging && currentPage()) nodes.push(iconButton("Seite einstellen", "settings", () => pageSettings(currentPage())));
      nodes.push(search, el("span", "", "sz-space"));
      if (locked) nodes.push(button("Gesperrt", () => void toggleLock(), "sz-locked", "lock"));
      else if (arranging) nodes.push(button("Neue Gruppe", () => newGroup(), "", "plus"), button("Neuer Ablauf", () => newList(), "", "list"), button("Fertig", () => arrange(false), "lk-primary", "check"));
      else {
        nodes.push(button("Neue Szene", () => newScene(), "lk-primary", "plus"));
        if (currentPage()?.items.length) nodes.push(button("Anordnen", () => arrange(true), "", "layers"));
      }
      nodes.push(sideButton, moreWrap);
    }
    bar.replaceChildren(...nodes);
    for (const node of [...editOnly, importButton, ...menuNodes]) node.hidden = locked;
    reportButton.hidden = !lastReport && !program.source;
    lockButton.lastChild.textContent = localize(locked ? "Sperre aufheben" : "Gegen Bearbeiten sperren");
    sideButton.setAttribute("aria-pressed", String(view.stage));
  }

  /* ---------- keys ---------- */

  const board = el("div", "", "sz-board");
  const content = el("div", "", "sz-content");
  let tiles = [];
  let cards = []; // running orders on the page and the step they show
  const look = cueId => { if (!looks.has(cueId)) looks.set(cueId, sceneLook(program, cueId)); return looks.get(cueId); };

  function drawBoard() {
    const page = currentPage(), scroll = board.scrollTop;
    tiles = [];
    cards = [];
    board.dataset.size = view.size;
    board.dataset.arranging = String(arranging);
    const lists = page?.items.filter(item => item.kind === "cuelist") ?? [];
    const groups = boardGroups(program, page).filter(group => arranging || group.items.length);
    if (!groups.length && !lists.length) return board.replaceChildren(onboarding());
    if (!groups.some(group => group.id === filter)) filter = "";
    const nodes = [];
    if (groups.length > 1 && !arranging && !query) {
      const chips = el("nav", "", "sz-chips");
      chips.setAttribute("aria-label", localize("Gruppen"));
      const chip = (id, label, count) => {
        const node = button("", () => { filter = id; drawBoard(); board.scrollTop = 0; }, "sz-chip");
        node.append(label, el("small", String(count)));
        node.setAttribute("aria-pressed", String(filter === id));
        chips.append(node);
      };
      chip("", el("span", "Alle"), groups.reduce((sum, group) => sum + group.items.length, 0));
      for (const group of groups) chip(group.id, group.auto ? el("span", group.name) : named("span", group.name), group.items.length);
      nodes.push(chips);
    }
    if (arranging) nodes.push(arrangeBar(page));
    if (!query && !filter) nodes.push(...lists.map(item => listCard(page, item)));
    let found = 0;
    for (const group of groups) {
      if (filter && group.id !== filter && !query) continue;
      const items = query ? group.items.filter(item => program.cues[item.cue]?.name.toLocaleLowerCase().includes(query)) : group.items;
      if (query && !items.length) continue;
      found += items.length;
      nodes.push(groupSection(page, group, items, groups));
    }
    if (query && !found) nodes.push(el("p", "Keine Szene gefunden.", "sz-empty"));
    board.replaceChildren(...nodes);
    board.scrollTop = scroll;
    paintTiles();
  }

  function groupSection(page, group, items, groups) {
    const section = el("section", "", "sz-group"), head = el("header");
    if (arranging) {
      const name = Object.assign(document.createElement("input"), {type: "text", value: group.name, maxLength: 60});
      name.setAttribute("aria-label", localize("Name der Gruppe"));
      name.addEventListener("change", () => { group = page.groups.find(item => item.id === group.id); group.name = name.value.trim() || group.name; commit(); });
      const at = page.groups.findIndex(item => item.id === group.id), shift = to => { const [moved] = page.groups.splice(at, 1); page.groups.splice(to, 0, moved); commit(); };
      const up = iconButton("Gruppe nach oben", "up", () => shift(at - 1)), down = iconButton("Gruppe nach unten", "down", () => shift(at + 1));
      up.disabled = at < 1; down.disabled = at < 0 || at >= page.groups.length - 1;
      const single = field("Nur eine Szene gleichzeitig", "checkbox", group.exclusive === true), sliders = field("Gemeinsame Regler", "checkbox", Boolean(group.frame));
      // As long as nobody decided, neighbouring keys of the former page layout switch each other off.
      single.input.indeterminate = group.exclusive === undefined && attachedGroups(page).some(ids => ids.some(id => items.some(item => item.id === id)));
      single.input.addEventListener("change", () => { page.groups[at].exclusive = single.input.checked; commit(); });
      sliders.input.addEventListener("change", () => { setGroupSliders(page, group.id, sliders.input.checked); commit(); });
      head.append(name, up, down, single.wrap, sliders.wrap, el("span", "", "sz-space"), iconButton("Gruppe auflösen", "trash", () => { if (!removeGroup(page, group.id)) return status("Die letzte Gruppe bleibt bestehen.", "warning"); commit(); }));
      section.dataset.group = group.id;
      dropZone(section, page, group.id);
    } else {
      if (groups.length > 1) head.append(group.auto ? el("h3", group.name) : named("h3", group.name));
      const frame = group.frame && page.items.find(item => item.id === group.frame);
      if (frame && !cuesLocked()) {
        const box = el("details", "", "sz-sliders"), values = engine.frameModifierValues(frame.id), body = el("div", "", "lk-menu");
        body.append(frameSliders(frame, values, (key, value) => engine.setFrameModifier(frame.id, key, value)), button("Zurücksetzen", () => { engine.resetFrameModifier(frame.id); drawBoard(); }, "", "refresh"));
        box.append(el("summary", "Gruppenregler"), body);
        head.append(iconButton("Vorige Szene der Gruppe", "arrowLeft", () => engine.frameStep(frame.id, -1)), iconButton("Nächste Szene der Gruppe", "arrowRight", () => engine.frameStep(frame.id, 1)), box);
      }
    }
    if (head.children.length) section.append(head);
    const grid = el("div", "", "sz-grid");
    grid.append(...items.map(item => tile(page, item)));
    if (arranging && !items.length) grid.append(el("p", "Ziehe Szenen hierher.", "lk-hint"));
    section.append(grid);
    return section;
  }

  function tile(page, item) {
    const cue = program.cues[item.cue], shown = look(item.cue), fader = item.kind === "fader" && !arranging, blocked = cuesLocked() || cue?.requiresUnlock && isLocked();
    const light = el("i", "", "sz-light"), label = cue ? named("span", cue.name, "sz-tile-name") : el("span", "Szene fehlt", "sz-tile-name");
    const colors = item.color ? [item.color] : shown.colors;
    if (colors.length) light.style.background = colors.length === 1 ? colors[0] : `linear-gradient(100deg,${colors.map((color, index) => `${color} ${Math.round(index / colors.length * 100)}% ${Math.round((index + 1) / colors.length * 100)}%`).join(",")})`;
    light.dataset.plain = String(!colors.length);
    attachIcon(light, item.kind === "fader" ? "faders" : kindIcons[shown.kind]);
    const note = el("small", shown.kind === "level" ? `${Math.round(shown.level * 100)} %` : kindNames[shown.kind]);
    let node, input = null;
    if (fader) {
      node = el("label", "", "sz-tile sz-fader");
      input = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: engine.fader(item.id), disabled: blocked});
      input.setAttribute("aria-label", cue?.name ?? "");
      input.addEventListener("input", () => engine.setFader(item.id, input.valueAsNumber));
      node.append(light, label, input, note);
    } else {
      node = button("", event => {
        if (arranging) return pickTile(item.id, event);
        if (blocked) return status("Diese Szene ist gesperrt.", "warning");
        if (item.behavior !== "flash") engine.toggleCue(item.cue, {source: item.id});
      }, "sz-tile");
      node.append(light, label, note);
      if (item.behavior === "flash" && !arranging) {
        node.addEventListener("pointerdown", event => { if (!blocked && event.button === 0) engine.setCue(item.cue, true, {source: item.id}); });
        for (const type of ["pointerup", "pointerleave", "pointercancel"]) node.addEventListener(type, () => { if (!blocked && engine.cueActive(item.cue)) engine.setCue(item.cue, false, {source: item.id}); });
      }
    }
    node.title = cue?.name ?? "";
    node.dataset.cue = item.cue;
    node.dataset.item = item.id;
    node.dataset.kind = shown.kind;
    if (blocked) node.setAttribute("aria-disabled", "true");
    if (arranging) {
      node.setAttribute("aria-pressed", String(chosen.has(item.id)));
      node.draggable = true;
      node.addEventListener("dragstart", event => { if (!chosen.has(item.id)) chosen = new Set([item.id]); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("application/x-pgb-tiles", JSON.stringify([...chosen])); });
      node.addEventListener("dblclick", () => editScene(item));
    }
    node.addEventListener("contextmenu", event => tileMenu(event, page, item));
    tiles.push({item, node, note, input, text: note.textContent, shown: null});
    return node;
  }
  function pickTile(id, event) {
    const more = new Set(chosen);
    if (event.shiftKey && chosen.size) {
      const order = tiles.map(entry => entry.item.id), last = order.indexOf([...chosen].at(-1)), here = order.indexOf(id);
      for (const other of order.slice(Math.min(last, here), Math.max(last, here) + 1)) more.add(other);
    } else if (more.has(id)) more.delete(id); else more.add(id);
    chosen = more;
    drawBoard();
  }
  /** Tiles dropped on a tile go before it, on the free part of a group to its end. */
  function dropZone(section, page, groupId) {
    const wanted = event => event.dataTransfer.types.includes("application/x-pgb-tiles");
    const mark = event => section.querySelectorAll("[data-drop]").forEach(node => { if (!event || node !== event.target.closest(".sz-tile")) delete node.dataset.drop; });
    section.addEventListener("dragover", event => {
      if (!wanted(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      section.dataset.over = "true";
      mark(event);
      const over = event.target.closest(".sz-tile");
      if (over) over.dataset.drop = "true";
    });
    section.addEventListener("dragleave", event => { if (!section.contains(event.relatedTarget)) { delete section.dataset.over; mark(); } });
    section.addEventListener("drop", event => {
      if (!wanted(event)) return;
      event.preventDefault();
      let ids;
      try { ids = JSON.parse(event.dataTransfer.getData("application/x-pgb-tiles")); } catch { return; }
      const before = event.target.closest(".sz-tile")?.dataset.item ?? null;
      if (Array.isArray(ids) && !ids.includes(before) && moveTiles(page, ids, groupId, before)) commit(); else drawBoard();
    });
  }
  function duplicateTiles(page, ids) {
    const added = pasteElements(program, page, copyElements(program, page, ids));
    // The copy gets values of its own, so that editing it leaves the original alone.
    for (const id of added) {
      const cue = program.cues[page.items.find(item => item.id === id)?.cue];
      if (!cue) continue;
      cue.name = `${cue.name} ${localize("Kopie")}`.slice(0, 60);
      cue.items = cue.items.map((item, index) => {
        if (item.kind !== "preset" || index < cue.items.length - 1 || !program.presets[item.id]) return item;
        const copy = uid();
        program.presets[copy] = {...structuredClone(program.presets[item.id]), name: cue.name};
        delete program.presets[copy].step;
        program.palette.push({kind: "preset", id: copy});
        return {kind: "preset", id: copy};
      });
    }
    // Copies stand apart, so that they do not switch the original off.
    for (const id of added) { const item = page.items.find(entry => entry.id === id); if (item.rect) item.rect = freePlace(page.items.filter(entry => entry !== item), item.rect.width, item.rect.height); }
    if (page.groups) ids.forEach((id, index) => { const home = page.groups.find(group => group.items.includes(id)); if (home && added[index]) home.items.splice(home.items.indexOf(id) + 1, 0, added[index]); });
    syncFrames(page);
    chosen = arranging ? new Set(added) : chosen;
    commit();
  }
  async function deleteTiles(page, ids) {
    const names = ids.map(id => program.cues[page.items.find(item => item.id === id)?.cue]?.name).filter(Boolean);
    if (!await ask(localize(ids.length === 1 ? `Szene „${names[0] ?? "?"}“ löschen?` : `${ids.length} Szenen löschen?`))) return;
    for (const id of ids) { const cue = page.items.find(item => item.id === id)?.cue; if (cue && engine.cueActive(cue)) engine.setCue(cue, false, {force: true}); }
    removeTiles(program, page, ids);
    chosen = new Set();
    commit();
  }
  function tileMenu(event, page, item) {
    if (isLocked()) return;
    const ids = arranging && chosen.has(item.id) ? [...chosen] : [item.id], groups = boardGroups(program, page);
    const home = groups.find(group => group.items.some(entry => entry.id === item.id));
    openContextMenu(host, event, [...(ids.length === 1 ? [["Bearbeiten", () => editScene(item), {icon: "edit"}]] : []), ["Duplizieren", () => duplicateTiles(page, ids), {icon: "copy"}], null,
      ...groups.filter(group => group !== home).slice(0, 10).map(group => [`${localize("In Gruppe")} „${group.auto ? localize(group.name) : group.name}“`, () => {
        const at = groups.indexOf(group), stored = editableGroups(page);
        moveTiles(page, ids, stored[at].id);
        commit();
      }, {icon: "arrowRight", own: true}]), null, ["Löschen", () => void deleteTiles(page, ids), {icon: "trash", danger: true}]]);
  }
  function arrangeBar(page) {
    const row = el("div", "", "sz-arrange");
    if (!chosen.size) { row.append(el("span", "Ziehe Szenen an die gewünschte Stelle. Klicken wählt mehrere aus, Doppelklick öffnet eine Szene.")); return row; }
    const ids = [...chosen];
    const target = document.createElement("select");
    target.setAttribute("aria-label", localize("In Gruppe verschieben"));
    target.add(new Option(localize("In Gruppe verschieben …"), ""));
    for (const group of page.groups ?? []) { const option = new Option(group.name, group.id); option.dataset.localized = ""; target.add(option); }
    target.addEventListener("change", () => { if (moveTiles(page, ids, target.value)) commit(); });
    row.append(el("b", ids.length === 1 ? "1 Szene gewählt" : `${ids.length} Szenen gewählt`), target);
    if (ids.length === 1) row.append(button("Bearbeiten", () => editScene(page.items.find(item => item.id === ids[0])), "", "edit"));
    const other = program.pages.filter(item => item !== page);
    if (other.length) {
      const pages = document.createElement("select");
      pages.setAttribute("aria-label", localize("Auf andere Seite verschieben"));
      pages.add(new Option(localize("Auf andere Seite …"), ""));
      for (const item of other) { const option = new Option(item.name, item.id); option.dataset.localized = ""; pages.add(option); }
      pages.addEventListener("change", () => {
        const to = program.pages.find(item => item.id === pages.value);
        if (!to) return;
        for (const id of moveToPage(program, page, to, ids)) { const item = to.items.find(entry => entry.id === id); if (item.rect) item.rect = freePlace(to.items.filter(entry => entry !== item), item.rect.width, item.rect.height); }
        for (const group of page.groups ?? []) group.items = group.items.filter(id => !ids.includes(id));
        syncFrames(page);
        chosen = new Set();
        commit();
        status(`Auf „${to.name}“ verschoben.`);
      });
      row.append(pages);
    }
    row.append(button("Duplizieren", () => duplicateTiles(page, ids), "", "copy"), button("Löschen", () => void deleteTiles(page, ids), "lk-danger", "trash"), button("Auswahl aufheben", () => { chosen = new Set(); drawBoard(); }));
    return row;
  }
  function newGroup() {
    dialog("Neue Gruppe", [["name", "Name", localize("Neue Gruppe"), {required: true, maxLength: 60}]], ({name}) => {
      const page = needPage();
      editableGroups(page);
      const group = addGroup(page, name);
      if (chosen.size) moveTiles(page, [...chosen], group.id);
      chosen = new Set();
      commit();
    });
  }

  /* ---------- sequences of scenes with GO ---------- */

  const listState = item => item.scenes ? {index: item.cues.findIndex(id => engine.cueActive(id))} : engine.cuelistState(item.id);
  function listCard(page, item) {
    const card = el("section", "", "sz-list"), blocked = cuesLocked(), {index} = listState(item), nameAt = at => program.cues[item.cues[at]]?.name ?? "";
    const head = el("header"), next = index + 1 < item.cues.length ? index + 1 : item.loops ? 0 : -1;
    const title = el("div", "", "sz-list-title");
    title.append(named("h3", item.name || localize("Ablauf")), named("small", index >= 0 ? `${localize("Jetzt")}: ${nameAt(index)}` : localize("Noch nicht gestartet")));
    const go = button("", () => { engine.cuelistGo(item.id); }, "lk-primary sz-go");
    go.append(el("b", "GO"), next >= 0 && item.cues.length ? named("span", nameAt(next)) : el("span", "Ende"));
    const back = button("Zurück", () => { engine.cuelistBack(item.id); }, "", "arrowLeft"), stop = button("Stopp", () => { engine.cuelistStop(item.id); }, "", "stop");
    go.disabled = blocked || !item.cues.length; back.disabled = blocked || index < 1; stop.disabled = blocked || index < 0;
    head.append(title, el("span", "", "sz-space"));
    if (!isLocked()) head.append(iconButton("Ablauf bearbeiten", "edit", () => editList(page, item)));
    if (arranging) head.append(iconButton("Ablauf löschen", "trash", async () => {
      if (!await ask(localize(`Ablauf „${item.name}“ löschen? Die Szenen selbst bleiben erhalten, wenn sie auch als Taste vorhanden sind.`))) return;
      removeElements(program, page, [item.id]);
      commit();
    }));
    head.append(stop, back, go);
    const steps = el("ol", "", "sz-steps-list");
    item.cues.forEach((id, at) => {
      const li = el("li"), step = button("", () => { if (!blocked) { engine.cuelistTo(item.id, at); } });
      step.append(el("small", String(at + 1)), program.cues[id] ? named("span", program.cues[id].name) : el("span", "Szene fehlt"));
      if (at === index) step.setAttribute("aria-current", "step");
      step.disabled = blocked || !program.cues[id];
      li.append(step);
      steps.append(li);
    });
    card.append(head, steps);
    card.dataset.list = item.id;
    cards = [...cards.filter(entry => entry.item !== item), {page, item, node: card, index}];
    return card;
  }
  function newList() {
    const page = needPage(), item = addElement(program, page, "cuelist", {name: localize("Neuer Ablauf")});
    item.scenes = true;
    commit();
    editList(page, item);
  }
  /** Order of a sequence. Changes apply when the form is confirmed. */
  function editList(page, item) {
    const order = [...item.cues], box = el("div", "", "sz-order");
    const draw = () => {
      const ol = el("ol");
      order.forEach((id, at) => {
        const li = el("li"), shift = to => { [order[at], order[to]] = [order[to], order[at]]; draw(); };
        const up = iconButton("Nach oben", "up", () => shift(at - 1)), down = iconButton("Nach unten", "down", () => shift(at + 1));
        up.disabled = !at; down.disabled = at === order.length - 1;
        li.append(program.cues[id] ? named("span", program.cues[id].name) : el("span", "Szene fehlt"), up, down, iconButton("Entfernen", "close", () => { order.splice(at, 1); draw(); }));
        ol.append(li);
      });
      const add = field("Szene hinzufügen", "select", "", {choices: [["", "Auswählen …"]]}), seen = new Set();
      for (const other of [page, ...program.pages.filter(entry => entry !== page)]) for (const entry of other.items) {
        if (!entry.cue || seen.has(entry.cue) || !program.cues[entry.cue]) continue;
        seen.add(entry.cue);
        const option = new Option(other === page ? program.cues[entry.cue].name : `${program.cues[entry.cue].name} (${other.name})`, entry.cue);
        option.dataset.localized = "";
        add.input.add(option);
      }
      add.input.addEventListener("change", () => { if (add.input.value) { order.push(add.input.value); draw(); } });
      box.replaceChildren(order.length ? ol : el("p", "Noch keine Szenen. GO spielt sie später in dieser Reihenfolge ab.", "lk-hint"), add.wrap);
    };
    draw();
    dialog("Ablauf bearbeiten", [["name", "Name", item.name, {required: true, maxLength: 60}], ["loops", "Nach der letzten Szene von vorn beginnen", item.loops === true, {type: "checkbox"}]],
      ({name, loops}) => { Object.assign(item, {name: name.trim(), loops, cues: order}); commit(); }, ({dialog: modal}) => queueMicrotask(() => modal.querySelector("form label")?.after(box)));
  }

  /* ---------- pages ---------- */

  function showPage(id) {
    if (!program.pages.some(page => page.id === id)) return;
    const still = arranging;
    if (still) arrange(false);
    pageId = id;
    filter = "";
    saveStateSoon();
    arrange(still);
  }
  function newPage() {
    dialog("Neue Seite", [["name", "Name", `${localize("Seite")} ${program.pages.length + 1}`, {required: true, maxLength: 60}]], ({name}) => {
      const page = {id: uid(), name: name.trim(), fade: .3, priority: 0, items: [], groups: []};
      program.pages.push(page);
      pageId = page.id;
      commit();
    });
  }
  function pageSettings(page) {
    dialog("Seite einstellen", [
      ["name", "Name", page.name, {required: true, maxLength: 60}],
      ["fade", "Überblendzeit für Szenen ohne eigene Zeit (s)", page.fade ?? .3, {type: "number", min: 0, max: 600, step: .1, required: true}],
      ["priority", "Vorrang vor anderen Seiten (höher gewinnt)", page.priority ?? 0, {type: "number", min: -100, max: 100, step: 1, required: true}]
    ], ({name, fade, priority}) => {
      if (!Number.isFinite(fade) || !Number.isFinite(priority)) throw Error(localize("Prüfe Überblendzeit und Vorrang."));
      page.name = name.trim().slice(0, 60) || page.name;
      page.fade = Math.max(0, fade);
      page.priority = Math.trunc(Math.min(100, Math.max(-100, priority)));
      commit();
    }, ({actions, dialog: modal}) => {
      const at = program.pages.indexOf(page);
      const move = to => { if (to < 0 || to >= program.pages.length) return; [program.pages[at], program.pages[to]] = [program.pages[to], program.pages[at]]; modal.close(); commit(); };
      actions.prepend(button("Seite löschen", async () => {
        if (!await ask(localize(`Seite „${page.name}“ mit allen Szenen löschen? Szenen, die auch auf anderen Seiten liegen, bleiben erhalten.`))) return;
        for (const item of page.items) if (item.cue && engine.cueActive(item.cue)) engine.setCue(item.cue, false, {force: true});
        removeTiles(program, page, page.items.map(item => item.id));
        program.pages = program.pages.filter(item => item !== page);
        pageId = program.pages[0]?.id ?? null;
        modal.close();
        commit();
      }, "lk-danger", "trash"), iconButton("Früher in der Liste", "up", () => move(at - 1)), iconButton("Später in der Liste", "down", () => move(at + 1)));
    });
  }

  /** Guided start: fixtures, then the first scene. */
  function onboarding() {
    const box = el("section", "", "sz-start"), ready = Object.keys(program.fixtures).length > 0, row = el("div", "", "lk-actions");
    box.append(el("h3", ready ? "Baue deine erste Szene" : "Zuerst brauchst du Geräte"),
      el("p", ready ? "Wähle Geräte, stelle Helligkeit und Farbe ein und speichere. Die Szene steht danach hier als große Taste." : "Trage deine Scheinwerfer im Patch ein. Hast du schon ein Projekt aus Lightkey, kannst du es mit allen Geräten und Szenen übernehmen."));
    if (!isLocked()) row.append(ready ? button("Neue Szene", () => newScene(), "lk-primary", "plus") : button("Patch öffnen", () => openPatch(), "lk-primary", "patch"), button("Lightkey-Projekt importieren", () => fileInput.click(), "", "upload"));
    box.append(row);
    return box;
  }

  /* ---------- what is on stage ---------- */

  const aside = el("aside", "", "sz-now");
  aside.setAttribute("aria-label", localize("Auf der Bühne"));
  const preview = createPreview({getProgram: () => program, getFixtures: () => getState().fixtures, getObjects: () => getState().overlays ?? [], cellsOf, selection: () => new Set(), select: () => {}, selectable: () => false, onOpen: () => {}});
  const activeBox = el("div", "", "sz-active");
  const offButton = button("Alles aus", () => { if (!cuesLocked()) engine.deactivateAll(); }, "", "close");
  const masterControl = slider("Helligkeit", 1, 0, 1, .01, value => engine.setMaster(value));
  masterControl.classList.add("sz-wide");
  const masterInput = masterControl.querySelector("input");
  const showMaster = () => { masterInput.value = String(engine.master); masterControl.querySelector("output").textContent = `${Math.round(engine.master * 100)} %`; };
  const beatDot = el("span", "", "lk-beat-dot"), bpmLabel = el("strong", "", "lk-bpm");
  const tapButton = button("Tap", () => { engine.tap(); renderBeat(); persist(); });
  tapButton.title = localize("Mehrmals im Takt drücken");
  const bpmButton = button("Einstellen …", () => dialog("Tempo", [["bpm", "Schläge pro Minute", engine.bpm, {type: "number", min: 20, max: 300, step: .1, required: true}]], ({bpm}) => { engine.setBpm(bpm); renderBeat(); persist(); }));
  const tempo = el("div", "", "sz-tempo"), tempoText = el("span", "", "lk-tempo");
  tempoText.append(beatDot, bpmLabel);
  tempo.append(tempoText, tapButton, button("÷2", () => { engine.halveBeat(); renderBeat(); persist(); }), button("×2", () => { engine.doubleBeat(); renderBeat(); persist(); }), bpmButton);
  const freezeBox = field("Licht einfrieren", "checkbox", false), blindBox = field("Erst in der Vorschau ändern", "checkbox", false);
  for (const box of [freezeBox, blindBox]) { box.input.setAttribute("role", "switch"); box.wrap.classList.add("sz-switch"); }
  freezeBox.wrap.title = localize("Hält das Licht genau so, wie es gerade ist.");
  blindBox.wrap.title = localize("Szenen erscheinen nur im Bild, bis du sie auf die Bühne übernimmst.");
  freezeBox.input.addEventListener("change", () => { engine.setFreeze(freezeBox.input.checked); render(); });
  blindBox.input.addEventListener("change", () => { engine.setBlind(blindBox.input.checked ? "enter" : "cancel"); render(); });
  const takeButton = button("Auf die Bühne übernehmen", () => { engine.setBlind("exit"); render(); }, "lk-primary", "check");
  const activeHead = el("header"), more = el("details", "", "sz-more");
  activeHead.append(el("h3", "Eingeschaltet"), offButton);
  more.append(el("summary", "Weitere Bedienung"), el("h3", "Tempo der Effekte"), tempo, freezeBox.wrap, blindBox.wrap);
  aside.append(preview.node, masterControl, activeHead, activeBox, takeButton, more);
  let activeMark = "";
  function drawActive() {
    const seen = new Set(), rows = [];
    for (const page of program.pages) for (const item of page.items) if (item.cue && !seen.has(item.cue) && program.cues[item.cue] && engine.cueActive(item.cue)) { seen.add(item.cue); rows.push([item.cue, program.cues[item.cue].name]); }
    for (const node of flatten(program.palette)) if (node.kind === "preset" ? engine.presetActive(node.id) : engine.sequenceActive(node.id)) rows.push([node, (node.kind === "preset" ? program.presets : program.sequences)[node.id]?.name ?? "?"]);
    const mark = JSON.stringify([rows, cuesLocked()]);
    if (mark === activeMark) return;
    activeMark = mark;
    offButton.disabled = !rows.length || cuesLocked();
    activeBox.replaceChildren(...(rows.length ? rows.map(([id, name]) => {
      const row = el("div", "", "sz-row"), off = iconButton("Ausschalten", "close", () => { if (typeof id === "string") engine.setCue(id, false); else if (id.kind === "preset") engine.setPreset(id.id, false); else engine.setSequence(id.id, false); });
      off.disabled = cuesLocked();
      const color = typeof id === "string" ? look(id).colors[0] : null, dot = el("i");
      if (color) dot.style.background = color;
      row.append(dot, named("span", name), off);
      return row;
    }) : [el("p", "Keine Szene eingeschaltet.", "lk-hint")]));
  }

  const footer = el("p", "", "sz-status");
  footer.setAttribute("role", "status");
  const main = el("div", "", "sz-main");
  const other = el("div", "", "sz-other");
  content.append(board, other, editor.node);
  if (extras) content.append(extras);
  main.append(content, aside);
  host.append(bar, main, footer, fileInput, presetInput);

  async function toggleLock() {
    if (appLocked) return status("PGB Light ist gesperrt. Entsperre zuerst über das Schloss oben rechts.", "warning");
    if (!lock.on) return setLock(true);
    if (await ask(localize("Sperre aufheben? Danach lassen sich Szenen wieder bearbeiten.")) && !appLocked) setLock(false);
  }
  function setLock(on, {quiet = false} = {}) {
    // Work in the editor is kept when the program locks itself.
    if (on) editor.save(true);
    lock = {...lock, on};
    writeStore(lockKey, lock);
    engine.setLocked(on);
    if (on) { arrange(false); if (tab !== "extras") tab = "live"; }
    if (!quiet) status(on ? "Szenen gegen Bearbeiten gesperrt." : "Sperre aufgehoben.");
    render();
  }

  /** Converts and applies a Lightkey project (bytes). ask=false skips the question (templates). */
  async function importBytes(bytes, fileName, {ask: question = true, report = true} = {}) {
    assertImportAllowed();
    if (editor.active && !await editor.cancel()) return false;
    const result = importLightkeyProject(bytes, {fileName, existingUniverses: getState().universes});
    lastReport = result.report;
    const {counts} = result.report;
    if (question) {
      const text = `${counts.fixtures} Geräte, ${counts.cues} Szenen und ${counts.presets + counts.sequences} Bausteine auf ${counts.pages} Seiten aus „${fileName}“ übernehmen?`;
      if (!await ask(localize(text) + "\n\n" + localize("Die Geräte bekommen im Patch die Adressen aus der Datei. Vorhandene Geräte, Szenen und Seiten bleiben erhalten."))) return false;
    }
    const applied = await applyImport(result);
    program = mergePrograms(program, normalizeLightkey(result.lightkey));
    const {classes, ...summary} = result.report;
    program.source = {...program.source, report: summary};
    program.fixtures = Object.fromEntries(Object.entries(program.fixtures).filter(([, item]) => applied.has(item.fixture)));
    program.settings.id = uid();
    engine.setProgram(program);
    engine.setBpm(program.settings.bpm);
    pageId = program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null;
    palette.reset();
    syncFixtures();
    persist();
    engine.deactivateAll();
    engine.startup();
    control.reload();
    render();
    if (report) showReport();
    status(`Projekt „${fileName}“ übernommen.`);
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
    if (!report) content.append(el("p", "Noch kein Projekt importiert."));
    else {
      const counts = report.counts ?? {};
      const rows = [["Datei", report.fileName], ["Lightkey-Version", report.appVersion || "unbekannt"], ["Geräteprofile", counts.profiles], ["Geräte", counts.fixtures],
        ["Universen", counts.universes], ["Szenen", counts.cues], ["Bausteine", counts.presets], ["Sequenzen", counts.sequences], ["Seiten", counts.pages],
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
      content.append(el("p", "Pan und Tilt rechnet PGB Light aus den Winkeln der Datei um. Prüfe die Ausrichtung der Moving Heads beim Bearbeiten einer Szene unter „Position → Fein einstellen“ einmal an der Anlage. Stroboskop- und Makrokanäle bleiben durch die Sicherheitsprüfung von PGB Light gesperrt."));
    }
    infoDialog("Importbericht", content);
  }

  function showSettings() {
    dialog("Ansicht und Start", [
      ["size", "Größe der Tasten", view.size, Object.entries(sizes).map(([key, label]) => [key, localize(label)])],
      ["restore", "Beim Start den letzten Zustand wiederherstellen (laufende Szenen, Regler, Helligkeit, Tempo)", program.settings.restoreState !== false, {type: "checkbox"}],
      ["lockCues", "Beim Sperren auch Szenen, Regler und externe Steuerung sperren", lock.cues === true, {type: "checkbox"}]
    ], ({size, restore, lockCues}) => {
      view.size = sizes[size] ? size : "medium";
      saveView();
      lock = {...lock, cues: lockCues};
      writeStore(lockKey, lock);
      if ((program.settings.restoreState !== false) !== restore) { program.settings.restoreState = restore; persist(); }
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
    // What is on stage counts, not the draft in the editor.
    writeStore(stateKey(program.settings.id), {engine: engine.onStage(() => engine.exportState()), panes: [pageId], savedAt: new Date().toISOString()});
  }
  const saveStateSoon = () => { if (!stateTimer) stateTimer = setTimeout(saveState, 800); };
  function restoreState() {
    const saved = program.settings.restoreState !== false && program.settings.id ? readStore(stateKey(program.settings.id)) : null;
    if (saved?.engine && engine.importState(saved.engine)) {
      const restored = Array.isArray(saved.panes) ? saved.panes.find(id => program.pages.some(page => page.id === id)) : null;
      if (restored) pageId = restored;
      return true;
    }
    engine.startup();
    return false;
  }

  const describeFixture = uuid => { const fixture = lichtregieFixture(uuid); return {id: fixture?.id ?? null, name: fixture?.name ?? program.fixtures[uuid]?.name ?? "", model: fixture?.definition?.model ?? fixture?.profile ?? ""}; };
  function savePresetFile(ids) {
    const file = exportPresets(program, ids, describeFixture), count = Object.keys(file.presets).length + Object.keys(file.sequences).length;
    if (!count) return status("Es gibt keine Bausteine zum Exportieren.", "warning");
    const link = document.createElement("a"), url = URL.createObjectURL(new Blob([JSON.stringify(file)], {type: "application/json"}));
    link.href = url;
    link.download = "PGB-Light-Bausteine.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  presetInput.addEventListener("change", async () => {
    const file = presetInput.files?.[0];
    presetInput.value = "";
    if (!file || isLocked()) return;
    let result = null;
    try { result = importPresets(program, JSON.parse(await file.text()), describeFixture, file.name.replace(/\.[^.]+$/, "").slice(0, 60)); } catch { /* No such file, said below. */ }
    if (!result) return status("Diese Datei enthält keine Bausteine von PGB Light.", "error");
    commit();
    status(`${result.presets} Bausteine und ${result.sequences} Sequenzen importiert.${result.missing ? ` ${result.missing} Geräte daraus gibt es in diesem Projekt nicht.` : ""}`, result.missing ? "warning" : "info");
  });

  /* ---------- keys ---------- */

  const firstCuelist = () => currentPage()?.items.find(item => item.kind === "cuelist");
  const shortcuts = [
    {keys: ["Enter"], label: "GO im ersten Ablauf der Seite", run: () => { const list = firstCuelist(); if (list) { engine.cuelistGo(list.id); render(); } }, cue: true},
    {keys: ["Shift+Enter"], label: "Im Ablauf einen Schritt zurück", run: () => { const list = firstCuelist(); if (list) { engine.cuelistBack(list.id); render(); } }, cue: true},
    {keys: ["Digit1", "Digit9"], label: "Seite 1 bis 9 anzeigen", range: true},
    {keys: ["N"], label: "Neue Szene", run: () => newScene(), edit: true},
    {keys: ["Shift+Backspace"], label: "Alle Szenen aus", run: () => engine.deactivateAll(), cue: true},
    {keys: ["T"], label: "Tempo tippen", run: () => { engine.tap(); renderBeat(); persist(); }},
    {keys: ["F"], label: "Licht einfrieren an/aus", run: () => { engine.setFreeze(!engine.frozen); render(); }, edit: true},
    {keys: ["B"], label: "Erst in der Vorschau ändern an/aus", run: () => { engine.setBlind(engine.blind ? "cancel" : "enter"); render(); }, edit: true},
    {keys: ["Primary+Z"], label: "Rückgängig", run: () => travel("undo"), edit: true},
    {keys: ["Primary+Shift+Z"], label: "Wiederholen", run: () => travel("redo"), edit: true},
    {keys: ["Primary+Shift+L"], label: "Szenen gegen Bearbeiten sperren", run: () => { if (!lock.on) setLock(true); }},
    {keys: ["?"], label: "Diese Übersicht öffnen", run: () => showShortcuts()}
  ];
  const keyText = key => key === "?" ? "?" : shortcutLabel(key, mac);

  function onKeyDown(event) {
    if (event.defaultPrevented || event.repeat || !host.offsetParent || !visible()) return;
    if (event.target.closest?.("input,textarea,select,[contenteditable=true],dialog") || document.querySelector("dialog[open]")) return;
    if (editor.active) { if (event.key === "Escape") { event.preventDefault(); void editor.cancel(); } return; }
    if (arranging && chosen.size && !isLocked()) {
      if (event.key === "Escape") { event.preventDefault(); chosen = new Set(); drawBoard(); return; }
      if (event.key === "Delete" || event.key === "Backspace" && !event.shiftKey) { event.preventDefault(); void deleteTiles(currentPage(), [...chosen]); return; }
    }
    if (event.key === "Enter" && event.target.closest?.("button,a,summary")) return;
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
    event.preventDefault();
    if ((shortcut.edit && isLocked()) || (shortcut.cue && cuesLocked())) return status("Die Szenen sind gesperrt.", "warning");
    shortcut.run();
  }
  document.addEventListener("keydown", onKeyDown);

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
    content.append(el("h3", "Szenen"), table(shortcuts.map(item => [item.range ? `${keyText(item.keys[0])} … ${keyText(item.keys[1])}` : item.keys.map(keyText).join(" / "), item.label]), ["Taste", "Aktion"]),
      el("p", "Die Kürzel wirken nur, solange die Szenen geöffnet sind und kein Eingabefeld den Fokus hat. Zuordnungen aus dem Projekt und Tasten des aktiven PGB-Light-Tastaturprofils haben Vorrang.", "lk-hint"));
    const rows = control.bindingRows();
    content.append(el("h3", "Zuordnungen aus dem Projekt"));
    content.append(rows.length ? table(rows.map(row => [row.trigger, row.action]), ["Auslöser", "Aktion"]) : el("p", "Keine Tasten- oder MIDI-Zuordnungen. Lege sie unter „Tasten und MIDI“ an.", "lk-hint"));
    infoDialog("Tastenkürzel", content);
  }

  function renderBeat() {
    bpmLabel.textContent = `${engine.bpm.toFixed(engine.bpm % 1 ? 1 : 0)} BPM`;
  }

  function render() {
    const locked = isLocked(), editing = Boolean(editor.active);
    if (locked && tab !== "extras") tab = "live";
    if (tab !== "live" && arranging) arrange(false);
    const shown = editing ? "edit" : tab, changed = host.dataset.view !== shown;
    host.dataset.view = shown;
    host.dataset.locked = String(locked);
    drawBar();
    board.hidden = shown !== "live";
    editor.node.hidden = !editing;
    other.hidden = shown !== "blocks" && shown !== "control";
    if (extras) extras.hidden = shown !== "extras";
    if (shown === "live") drawBoard();
    else if (shown === "blocks") {
      const side = palette.sidebar(), form = palette.editor() ?? el("p", "Bausteine sind Farben, Positionen, Effekte und Sequenzen, die mehrere Szenen gemeinsam nutzen. Klicke links auf einen Baustein, um ihn zu ändern.", "sz-empty");
      const panel = el("div", "", "sz-block-form"), scroll = other.querySelector(".sz-block-form")?.scrollTop ?? 0;
      panel.append(form);
      if (side.parentElement !== other) other.replaceChildren(side, panel); else other.lastElementChild === side ? other.append(panel) : other.lastElementChild.replaceWith(panel);
      panel.scrollTop = scroll;
    } else if (shown === "control") { const scroll = changed ? 0 : other.scrollTop; other.replaceChildren(control.panel()); other.scrollTop = scroll; }
    aside.hidden = shown !== "live" || !view.stage || !Object.keys(program.fixtures).length;
    main.dataset.aside = String(!aside.hidden);
    showMaster();
    masterInput.disabled = cuesLocked();
    freezeBox.input.checked = engine.frozen;
    blindBox.input.checked = engine.blind;
    for (const box of [freezeBox, blindBox]) box.input.disabled = locked;
    bpmButton.disabled = locked;
    takeButton.hidden = !engine.blind || locked;
    renderBeat();
    if (!aside.hidden) preview.refresh();
    activeMark = "";
    footer.textContent = localize(editing ? (editor.active.onStage ? "Die Bühne zeigt gerade, was du einstellst." : live ? "Du arbeitest in der Vorschau. Die Bühne bleibt unverändert." : "") :
      engine.blind ? "Szenen erscheinen gerade nur in der Vorschau. Die Bühne bleibt unverändert." :
      engine.frozen ? "Das Licht ist eingefroren." : locked ? (lock.cues ? "Gesperrt: Bedienung und Bearbeitung sind gesperrt." : "Gesperrt: Szenen lassen sich schalten, Bearbeiten ist gesperrt.") : "");
    host.dataset.override = String(engine.blind || engine.frozen || cuesLocked());
    if (changed) onTabChange(shown === "edit" ? "live" : shown);
  }

  /** Marks running scenes; only touches what changed since the last picture. */
  function paintTiles() {
    for (const entry of tiles) {
      const level = engine.cueLevel(entry.item.cue), on = engine.cueActive(entry.item.cue), mark = `${on}${level.toFixed(2)}`;
      if (entry.shown === mark) continue;
      entry.shown = mark;
      entry.node.dataset.active = String(on || level > .001);
      entry.node.style.setProperty("--level", String(level));
      if (!arranging && !entry.input) entry.node.setAttribute("aria-pressed", String(on));
      entry.note.textContent = on || level > .001 ? level > .99 ? localize("An") : `${Math.round(level * 100)} %` : entry.text;
      if (entry.input && document.activeElement !== entry.input) entry.input.value = String(engine.fader(entry.item.id));
    }
  }
  /** A running order also moves on when its scenes are switched somewhere else. */
  function followLists() {
    for (const {page, item, node, index} of cards) {
      if (listState(item).index === index) continue;
      const focus = node.contains(document.activeElement) ? [...node.querySelectorAll("button")].indexOf(document.activeElement) : -1, next = listCard(page, item);
      node.replaceWith(next);
      if (focus >= 0) next.querySelectorAll("button")[focus]?.focus({preventScroll: true});
    }
  }
  function animate() {
    frame = requestAnimationFrame(animate);
    if (!visible()) return;
    if (editor.active) return editor.paint(engine.preview().values, engine.master);
    if (!board.hidden) { paintTiles(); followLists(); }
    if (aside.hidden) return;
    beatDot.dataset.on = String(engine.beatPhase() < .15);
    preview.paint(engine.preview().values, engine.master);
    preview.label(localize(engine.blind ? "Nur Vorschau" : engine.frozen ? "Eingefroren" : live ? "Auf der Bühne" : "Vorschau, DMX aus"));
    drawActive();
  }

  // Start
  engine.setLocked(lock.on);
  syncFixtures();
  history.reset(program);
  const restored = restoreState();
  engine.subscribe(saveStateSoon);
  addEventListener("beforeunload", saveState);
  render();
  animate();
  control.reload();
  if (restored) status("Letzter Zustand der Szenen wiederhergestellt.");

  return {
    refresh: render,
    importBytes,
    /** True when there is something to play. */
    get inUse() { return Object.keys(program.cues).length > 0 || program.pages.some(page=>page.items?.length); },
    setLive(on) { live = Boolean(on); render(); },
    /** The patch changed: take over new fixtures and forget removed ones. */
    patchChanged() { syncFixtures(); if (editor.active) status("Der Patch wurde geändert. Speichere die Szene und öffne sie neu, um neue Geräte zu sehen."); render(); },
    showTab(next) {
      if (!["live", "blocks", "control", "extras"].includes(next) || (isLocked() && !["live", "extras"].includes(next))) return;
      tab = next;
      render();
    },
    /** Opens the scene editor for a new scene with these fixtures (PGB fixture IDs). */
    newScene(ids = []) {
      if (isLocked()) return false;
      tab = "live";
      newScene({fixtures: uuidsOf(ids)});
      return true;
    },
    /** Switches on the "Beim Beenden aktivieren" cues; returns their longest fade (s), or -1 if there are none. */
    shutdown() { return engine.hasShutdown ? engine.onStage(() => engine.shutdown()) : -1; },
    reload(next) {
      editor.abort();
      arrange(false);
      touchRevision++;
      program = normalizeLightkey(next) ?? emptyProgram();
      engine.setProgram(program);
      engine.setBpm(program.settings.bpm ?? 120);
      palette.reset();
      if (!program.pages.some(page => page.id === pageId)) pageId = program.pages[0]?.id ?? null;
      search.value = query = filter = "";
      looks.clear();
      syncFixtures();
      history.reset(program);
      control.reload();
      render();
    },
    /** Lights for the DMX output while it runs; null otherwise. */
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
      stage(() => direction > 0 ? engine.cuelistGo(list.id) : engine.cuelistBack(list.id));
      if (visible()) render();
      return true;
    },
    goList() { return firstCuelist() ?? program.pages.flatMap(page => page.items).find(item => item.kind === "cuelist"); },
    /** Name of the cue that GO or back would start; "" if there is none. */
    goTarget(direction) {
      const list = this.goList();
      if (!list?.cues.length) return "";
      const at = stage(() => listState(list).index);
      if (direction < 0 && at < 1) return "";
      const next = at + direction;
      return program.cues[list.cues[next >= list.cues.length && list.loops ? 0 : next]]?.name ?? "";
    },
    /** Cue made from a former scene, or the cue on a number key. */
    cueOfScene(scene) { return Object.keys(program.cues).find(id => program.cues[id].scene === scene) ?? null; },
    cueOfKey(key) { return Object.keys(program.cues).find(id => program.cues[id].shortcut === key) ?? null; },
    cueInfo(id) { const cue = program.cues[id]; return cue ? {name: cue.name, active: stage(() => engine.cueActive(id)), color: program.pages.flatMap(page => page.items).find(item => item.cue === id)?.color ?? null} : null; },
    /** Number keys and scene keys of the Stream Deck: a scene comes on, other cues switch on and off. */
    playCue(id) {
      const cue = program.cues[id];
      if (cuesLocked() || !cue) return false;
      const source = program.pages.flatMap(page => page.items).find(item => item.kind === "button" && item.cue === id)?.id;
      const done = stage(() => engine.setCue(id, cue.whole || !engine.cueActive(id), {source}));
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
    get canUndo() { return !isLocked() && !editor.active && history.canUndo; },
    get canRedo() { return !isLocked() && !editor.active && history.canRedo; },
    /** Every scene of the page while arranging. */
    selectAll() {
      if (isLocked() || !arranging) return false;
      chosen = new Set(tiles.map(entry => entry.item.id));
      drawBoard();
      return true;
    },
    toggleFreeze() { if (isLocked() || editor.active) return false; engine.setFreeze(!engine.frozen); render(); return true; },
    allOff() { if (cuesLocked()) return false; stage(() => engine.deactivateAll()); render(); return true; },
    /** Cues of the shown page for the output monitor. */
    monitorCues() { return (currentPage()?.items ?? []).filter(item => item.kind === "button" && program.cues[item.cue]).map(item => ({name: program.cues[item.cue].name, active: stage(() => engine.cueActive(item.cue))})); },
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
      board.querySelector(`[data-cue="${CSS.escape(id)}"]`)?.scrollIntoView({block: "center"});
    },
    activeCues() { return stage(() => Object.entries(program.cues).filter(([id]) => engine.cueActive(id))).map(([, cue]) => cue.name); },
    /** Start scene of the former scene pages: comes on together with the DMX output. */
    startScene() {
      const id = Object.keys(program.cues).find(key => program.cues[key].startup && program.cues[key].scene);
      return id ? (stage(() => engine.setCue(id, true, {force: true})), render(), true) : false;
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
      if (isLocked()) throw Error(localize("Die Szenen sind gesperrt."));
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
          page.items.push({kind: "button", id: `${page.id}-${cue.slice(0, 8)}`, cue, rect: freePlace(page.items, 120, 40), color: null, behavior: "toggle"});
          added += 1;
        }
        program.palette.push({kind: "preset", id});
      }
      if (changedCount || added) { engine.setProgram(program); persist(); render(); }
      return {changed: changedCount, added};
    },
    stop() { live = false; render(); },
    touchCues() {
      if (!live || engine.blind || engine.frozen || editor.active || cuesLocked()) return [];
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
      if (isLocked()) throw Error(localize("Die Szenen sind gesperrt."));
      const clean = name.trim().slice(0, 60);
      if (!clean) throw Error("Gib einen Namen für den Baustein ein.");
      const fixtures = {};
      for (const [uuid, info] of Object.entries(program.fixtures)) {
        const entry = entries.find(item => item.fixture === info.fixture);
        if (entry && info.map?.pan && info.map?.tilt) fixtures[uuid] = {features: ["PanTilt"], custom: {}, segments: [entry.position(info)]};
      }
      if (!Object.keys(fixtures).length) throw Error(localize("Die gewählten Geräte lassen sich nicht einstellen."));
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
      if (isLocked()) throw Error(localize("Die Szenen sind gesperrt."));
      const prepared = looks.map(look => {
        if (look.cue && program.cues[look.cue]) return {...look, preset: null};
        const fixtures = {};
        for (const change of look.changes) for (const [uuid, info] of Object.entries(program.fixtures)) {
          if (!change.fixtures.includes(info.fixture)) continue;
          const colored = change.color && Object.keys(info.map?.color ?? {}).length > 0;
          fixtures[uuid] = {features: colored ? ["Intensity", "Color"] : ["Intensity"], custom: {}, segments: [{intensity: change.level / 100,
            ...(colored ? {color: [1, 3, 5].map(index => parseInt(change.color.slice(index, index + 2), 16) / 255)} : {})}]};
        }
        if (!Object.keys(fixtures).length) throw Error(localize("Die gewählten Geräte lassen sich nicht einstellen."));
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
        page.items.push({kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue: cueId, rect: freePlace(page.items, 120, 40), color: null, behavior: "toggle"});
      }
      // A service order also gets a list for GO.
      if (list && !page.items.some(item => item.kind === "cuelist")) page.items.push({kind: "cuelist", id: `${page.id}-ablauf`, name: localize("Ablauf"), rect: {x: 820, y: 20, width: 230, height: 300}, cues: order, loops: false, scenes: true});
      engine.setProgram(program);
      persist();
      tab = "live";
      showPage(page.id);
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
    /** Stream Deck key feedback. */
    feedback(action) {
      const ready = !cuesLocked();
      if (action.type === "lightkey-cue") {
        const cue = program.cues[action.target];
        if (!cue) return {label: "Szene fehlt", ready: false};
        const color = program.pages.flatMap(item => item.items).find(item => item.cue === action.target)?.color ?? null;
        const level = stage(() => engine.cueLevel(action.target));
        return {label: cue.name, color, active: level > .999, level, ready: ready && !(cue.requiresUnlock && isLocked()), sub: live ? "" : localize("Vorschau")};
      }
      if (action.type === "lightkey-preset") {
        const preset = program.presets[action.target];
        return preset ? {label: preset.name, active: stage(() => engine.presetActive(action.target)), ready} : {label: "Baustein fehlt", ready: false};
      }
      if (action.type === "lightkey-page") {
        const pageItem = program.pages.find(item => item.id === action.target);
        return pageItem ? {label: pageItem.name, active: pageId === action.target, ready: true} : {label: "Seite fehlt", ready: false};
      }
      if (action.type === "lightkey-tap") return {label: "Tap", sub: `${Math.round(engine.bpm)} BPM`, active: engine.beatPhase() < .15, ready: true};
      if (action.type === "lightkey-off") return {label: "Alle Szenen aus", ready};
      return {};
    },
    /** Runs an action from the Stream Deck; returns a message if it was refused. */
    control(action) {
      if (cuesLocked() && action.type !== "lightkey-page") return localize("Die Szenen sind gesperrt.");
      if (action.type === "lightkey-cue") {
        if (!program.cues[action.target]) return localize("Diese Szene existiert nicht mehr.");
        if (!stage(() => program.cues[action.target].whole ? engine.setCue(action.target, true) : engine.toggleCue(action.target)) && program.cues[action.target].requiresUnlock && isLocked()) return localize("Diese Szene ist gesperrt.");
      } else if (action.type === "lightkey-preset") stage(() => engine.togglePreset(action.target));
      else if (action.type === "lightkey-page") showPage(action.target);
      else if (action.type === "lightkey-tap") { engine.tap(); renderBeat(); persist(); }
      else if (action.type === "lightkey-off") stage(() => engine.deactivateAll());
      if (visible()) render();
      return true;
    },
    dial(type, amount) {
      if (cuesLocked()) return;
      if (type === "lightkey-master") {
        stage(() => engine.setMaster(Math.min(1, Math.max(0, engine.master + amount * .02))));
        showMaster();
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
