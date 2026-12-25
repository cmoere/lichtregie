import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {button, el, field, hex, iconButton, named, read, uid} from "./lightkey-ui.mjs";
import {curveNames, effectChoices, effectColorCount, effectFeature, effectTemplates, fanModes, newEffect, normalizeEffect, pathTemplates} from "./lightkey-effects.mjs";
import {curveEditor, pathEditor} from "./desk-curves.mjs";

/* Preset Palette with editing like Lightkey: presets, groups and sequences can be renamed,
   reordered, moved, duplicated and deleted; sequences get a step editor; presets carry PGB
   effects with an effect editor (templates, fanning, beat sync, movement paths). */

const featureNames = {Intensity: "Dimmer", Color: "Farbe", PanTilt: "Position", White: "Weiß", Shutter: "Shutter", Speed: "Tempo", Zoom: "Zoom"};
const templateName = type => effectTemplates.find(item => item.type === type)?.name ?? "Effekt";

export function createPaletteEditor({getProgram, engine, persist, render, status, getSelection, fixtureName, fixturePosition, cellsOf, openDesign, isLocked, dialog, onSelect = () => {}, contextMenu = () => {}, unused = () => new Set(), capture = () => {}, exportFile = () => {}, importFile = () => {}}) {
  let selected = null; // {kind: "preset"|"sequence"|"group"|"effect", id, index}
  let persistTimer = 0;
  const program = () => getProgram();
  const changed = ({save = true, rerender = true} = {}) => {
    engine.setProgram(program());
    if (save) persist();
    if (rerender) render();
  };
  const saveSoon = () => { clearTimeout(persistTimer); persistTimer = setTimeout(() => persist(), 400); };

  // Tree helpers
  function locate(id, nodes = program().palette, parent = null) {
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index];
      if (node.id === id) return {node, list: nodes, index, parent};
      if (node.kind === "group") {
        const found = locate(id, node.children, node);
        if (found) return found;
      }
    }
    return null;
  }
  const flatten = nodes => nodes.flatMap(node => node.kind === "group" ? [node, ...flatten(node.children)] : [node]);
  const groups = (exclude = null) => {
    const result = [];
    const walk = (nodes, prefix) => nodes.forEach(node => {
      if (node.kind !== "group" || node.id === exclude) return;
      result.push([node.id, prefix + node.name]);
      walk(node.children, prefix + node.name + " › ");
    });
    walk(program().palette, "");
    return result;
  };
  function moveTo(id, groupId) {
    const found = locate(id);
    if (!found) return;
    const target = groupId ? locate(groupId)?.node : null;
    if (groupId && (!target || target.kind !== "group")) return;
    found.list.splice(found.index, 1);
    (target ? target.children : program().palette).push(found.node);
  }
  function shift(id, direction) {
    const found = locate(id);
    if (!found) return;
    const next = found.index + direction;
    if (next < 0 || next >= found.list.length) return;
    [found.list[found.index], found.list[next]] = [found.list[next], found.list[found.index]];
    changed();
  }
  function parentId(id) { return locate(id)?.parent?.id ?? ""; }
  function usage(kind, id) {
    const data = program();
    const cues = Object.values(data.cues).filter(cue => cue.items.some(item => item.kind === kind && item.id === id)).length;
    const sequences = kind === "preset" ? Object.values(data.sequences).filter(sequence => sequence.steps.some(step => step.preset === id)).length : 0;
    return {cues, sequences};
  }
  function forget(kind, id) {
    const data = program();
    for (const cue of Object.values(data.cues)) cue.items = cue.items.filter(item => !(item.kind === kind && item.id === id));
    if (kind === "preset") for (const sequence of Object.values(data.sequences)) sequence.steps = sequence.steps.filter(step => step.preset !== id);
    data.bindings = data.bindings.filter(binding => binding.action?.[kind] !== id);
  }

  // Creating
  function addNode(node) {
    const target = selected?.kind === "group" ? locate(selected.id)?.node : null;
    (target ? target.children : program().palette).push(node);
  }
  function newGroup() {
    const node = {kind: "group", id: uid(), name: localize("Neue Gruppe"), exclusive: false, children: []};
    addNode(node);
    selected = {kind: "group", id: node.id};
    onSelect(selected);
    changed();
  }
  function newSequence() {
    const data = program();
    const steps = flatten(data.palette).filter(node => node.kind === "preset" && engine.presetActive(node.id)).map(node => ({preset: node.id, duration: -1}));
    const id = uid();
    data.sequences[id] = {name: localize("Neue Sequenz"), steps, hold: 1, crossfade: .5, curve: "linear", autoreverse: false, random: false, reversed: false,
      repeat: 0, freeze: false, beatControlled: false, beatMultiplier: 24, beatQuantum: 1, beatOffset: 0, speed: 1};
    addNode({kind: "sequence", id});
    selected = {kind: "sequence", id};
    onSelect(selected);
    changed();
    if (!steps.length) status("Sequenz angelegt. Füge unten Schritte aus der Palette hinzu oder aktiviere vorher die gewünschten Presets.");
  }
  /** New preset holding one effect for the given fixtures; returns the preset id. */
  function createEffect(type, fixtures, {extra = {}, name = templateName(type)} = {}) {
    if (!fixtures.length) { status("Wähle zuerst Geräte in der Design-Ansicht aus.", "warning"); return null; }
    const data = program();
    const id = uid();
    const effect = newEffect(type, fixtures, {pixels: fixtures.some(uuid => cellsOf(uuid) > 1), ...structuredClone(extra)});
    data.presets[id] = {name: localize(name), fixtures: {}, effects: [effect]};
    addNode({kind: "preset", id});
    selected = {kind: "effect", id, index: 0};
    onSelect(selected);
    engine.setProgram(data);
    engine.setPreset(id, true);
    persist();
    return id;
  }
  function chooseEffect() {
    dialog("Neuer Effekt", [["key", "Vorlage", effectChoices[0].key, effectChoices.map(item => [item.key, localize(item.name)])]], ({key}) => {
      const item = effectChoices.find(choice => choice.key === key);
      if (item && createEffect(item.type, getSelection(), item)) render();
    });
  }

  // Panel
  // The palette stays beside the desk; its search text and closed groups survive every redraw.
  const side = el("aside", "", "lk-side");
  side.setAttribute("aria-label", localize("Preset-Palette"));
  const treeColumn = el("div", "", "lk-palette-tree");
  const closed = new Set(), opened = new Set(); // closed groups, opened sequences
  const search = Object.assign(document.createElement("input"), {type: "search", placeholder: localize("Preset suchen …")});
  search.setAttribute("aria-label", localize("Preset suchen …"));
  search.addEventListener("input", () => renderTree());
  const sideHead = el("header", "", "lk-side-head");
  let onlyUnused = false;
  const unusedBar = button("Zeigt nur Presets, die kein Cue verwendet. Alle zeigen", () => { onlyUnused = false; render(); }, "lk-unused", "close");
  const add = el("details", "", "lk-add");
  const addList = el("div", "", "lk-menu");
  const adding = run => () => { add.open = false; run(); };
  addList.append(button("Neue Gruppe", adding(newGroup), "", "group"), button("Neue Sequenz", adding(newSequence), "", "play"), button("Neuer Effekt", adding(chooseEffect), "", "effect"),
    button("Bühne als Preset speichern", adding(capture), "", "copy"), document.createElement("hr"),
    button("Nicht verwendete zeigen", adding(() => { onlyUnused = true; render(); }), "", "eye"),
    button("Presets importieren …", adding(importFile), "", "upload"), button("Alle Presets exportieren", adding(() => exportFile(flatten(program().palette).filter(node => node.kind !== "group").map(node => node.id))), "", "download"));
  const addLabel = el("summary", "", "dk-tool");
  attachIcon(addLabel, "more");
  addLabel.title = localize("Palette bearbeiten");
  addLabel.setAttribute("aria-label", localize("Palette bearbeiten"));
  add.append(addLabel, addList);
  document.addEventListener("pointerdown", event => { if (!add.contains(event.target)) add.open = false; });
  add.addEventListener("keydown", event => { if (event.key === "Escape") { add.open = false; addLabel.focus(); } });
  const allOff = iconButton("Alle Presets aus", "close", () => { only(null); render(); }, "dk-tool");
  sideHead.append(search, allOff, add);
  side.append(sideHead, unusedBar, treeColumn);
  /** Switches everything in the palette off, except this one. */
  function only(id) {
    for (const node of flatten(program().palette)) if (node.id !== id) { if (engine.presetActive(node.id)) engine.setPreset(node.id, false); if (engine.sequenceActive(node.id)) engine.setSequence(node.id, false); }
  }
  let anchor = null; // entry a range (Shift) starts from
  function press(node, event) {
    const active = node.kind === "preset" ? engine.presetActive(node.id) : engine.sequenceActive(node.id), set = (item, on) => item.kind === "preset" ? engine.setPreset(item.id, on) : engine.setSequence(item.id, on);
    const rows = [...treeColumn.querySelectorAll("[data-entry]")].filter(row => row.offsetParent), from = rows.findIndex(row => row.dataset.entry === anchor), to = rows.findIndex(row => row.dataset.entry === node.id);
    if (event.shiftKey && from >= 0 && to >= 0) for (const row of rows.slice(Math.min(from, to), Math.max(from, to) + 1)) set({id: row.dataset.entry, kind: row.dataset.kind}, true);
    else if (event.metaKey || event.ctrlKey || locate(node.id)?.parent?.exclusive) set(node, !active);
    else {
      // A click shows just this one; on the only active one it switches off.
      const others = flatten(program().palette).some(item => item.id !== node.id && (engine.presetActive(item.id) || engine.sequenceActive(item.id)));
      only(node.id);
      set(node, !active || others);
    }
    anchor = node.id;
    render();
  }

  function choose(next) {
    selected = next;
    onSelect(next);
    render();
  }
  function renderTree() {
    const locked = isLocked();
    const words = search.value.trim().toLocaleLowerCase();
    const matches = node => node.kind === "group" ? node.children.some(matches) || node.name.toLocaleLowerCase().includes(words)
      : (((node.kind === "preset" ? program().presets : program().sequences)[node.id])?.name ?? "").toLocaleLowerCase().includes(words);
    const found = nodes => !words ? nodes : nodes.filter(matches).map(node => node.kind === "group" && node.children.some(matches) ? {...node, children: found(node.children)} : node);
    unusedBar.hidden = !onlyUnused;
    const free = onlyUnused ? unused() : null;
    const keep = list => list.flatMap(node => node.kind !== "group" ? free.has(node.id) ? [node] : [] : keep(node.children).length ? [{...node, children: keep(node.children)}] : []);
    const nodes = found(free ? keep(program().palette) : program().palette);
    const scroll = treeColumn.scrollTop;
    treeColumn.replaceChildren(...(nodes.length ? [tree(nodes, locked, Boolean(words))] : [el("p", words || onlyUnused ? "Kein Preset gefunden." : "Noch keine Presets. Stelle Geräte in der Design-Ansicht ein und speichere sie als Preset, oder lege einen Effekt an.", "lk-empty")]));
    treeColumn.scrollTop = scroll;
    allOff.disabled = !flatten(program().palette).some(node => engine.presetActive(node.id) || engine.sequenceActive(node.id));
  }
  /** After an undo the edited entry may be gone. */
  function prune() {
    if (!selected) return;
    const {kind, id, index} = selected, data = program();
    if (!(kind === "group" ? locate(id) : kind === "sequence" ? data.sequences[id] : data.presets[id])) selected = null;
    else if (kind === "effect" && !data.presets[id].effects?.[index]) selected = {kind: "preset", id};
  }
  function sidebar() {
    if (isLocked()) selected = null;
    prune();
    add.hidden = isLocked();
    renderTree();
    return side;
  }

  async function removeEntry(kind, id) {
    const data = program(), item = kind === "preset" ? data.presets[id] : data.sequences[id];
    const {cues, sequences} = usage(kind, id);
    if (!await ask(localize(cues || sequences ? `„${item.name}“ wird in ${cues} Cues und ${sequences} Sequenzen verwendet und dort entfernt. Löschen?` : `„${item.name}“ löschen?`))) return;
    if (kind === "preset") engine.setPreset(id, false); else engine.setSequence(id, false);
    const found = locate(id);
    if (found) found.list.splice(found.index, 1);
    forget(kind, id);
    delete (kind === "preset" ? data.presets : data.sequences)[id];
    if (selected?.id === id) selected = null;
    changed();
  }
  /** Right-click menu of an entry or a group. */
  function entryMenu(event, node) {
    if (isLocked()) return;
    const kind = node.kind;
    if (kind === "group") return contextMenu(event, [["Umbenennen", () => rename(node), {icon: "edit", key: "F2"}], ["Gruppe bearbeiten", () => choose({kind, id: node.id}), {icon: "settings"}],
      [node.exclusive ? "Mehrere gleichzeitig erlauben" : "Nur eines aktiv", () => { locate(node.id).node.exclusive = !node.exclusive; changed(); }, {icon: "check"}],
      ["Exportieren …", () => exportFile(flatten(node.children).filter(item => item.kind !== "group").map(item => item.id)), {icon: "download"}]]);
    contextMenu(event, [["Umbenennen", () => rename(node), {icon: "edit", key: "F2"}], ["Bearbeiten", () => choose({kind, id: node.id}), {icon: "settings"}], ...(kind === "preset" ? [["Werte in Design bearbeiten", () => openDesign(node.id), {icon: "faders"}]] : []),
      ["Duplizieren", () => duplicate(kind, node.id), {icon: "copy"}], ["Exportieren …", () => exportFile([node.id]), {icon: "download"}], null,
      ["Löschen", () => void removeEntry(kind, node.id), {icon: "trash", danger: true}]]);
  }
  /** Sorting by dragging: onto a group goes into it, onto an entry goes before or after it. */
  function dropTarget(target, node) {
    const read = event => { try { return JSON.parse(event.dataTransfer.getData("application/x-pgb-preset")); } catch { return null; } };
    const spot = event => { if (node.kind === "group") return "into"; const box = target.getBoundingClientRect(); return event.clientY < box.top + box.height / 2 ? "before" : "after"; };
    target.addEventListener("dragover", event => {
      if (!event.dataTransfer.types.includes("application/x-pgb-preset")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      target.dataset.drop = spot(event);
    });
    target.addEventListener("dragleave", () => delete target.dataset.drop);
    target.addEventListener("drop", event => {
      delete target.dataset.drop;
      const id = read(event)?.id, where = spot(event), found = id && id !== node.id && locate(id);
      if (!found) return;
      event.preventDefault();
      found.list.splice(found.index, 1);
      const goal = locate(node.id);
      if (where === "into") goal.node.children.push(found.node);
      else goal.list.splice(goal.index + (where === "after" ? 1 : 0), 0, found.node);
      changed();
    });
  }

  /** Colours a preset sets, for the small mark in the list. */
  function look(item) {
    const colors = [], features = new Set();
    for (const fixture of Object.values(item?.fixtures ?? {})) {
      for (const feature of fixture.features ?? []) features.add(feature);
      for (const segment of fixture.segments ?? []) if (segment?.color) { const color = hex(segment.color); if (!colors.includes(color) && colors.length < 4) colors.push(color); }
    }
    return {colors, features};
  }
  function mark(item, kind) {
    const node = el("i", "", "lk-mark");
    const {colors, features} = look(item);
    if (kind === "sequence") attachIcon(node, "refresh");
    else if (colors.length) node.style.background = colors.length === 1 ? colors[0] : `conic-gradient(${colors.map((color, index) => `${color} ${index / colors.length * 100}% ${(index + 1) / colors.length * 100}%`).join(",")})`;
    else attachIcon(node, item?.effects?.length ? "effect" : features.has("PanTilt") ? "move" : features.has("Intensity") ? "sun" : "faders");
    return node;
  }

  /** Steps of a sequence below its row; the running one lights up. A click shows the preset of a step alone. */
  function stepList(id, sequence, locked) {
    const list = el("ol", "", "lk-tree-steps");
    list.dataset.sequence = id;
    sequence.steps.forEach((step, index) => {
      const li = el("li"), preset = program().presets[step.preset], entry = button("", () => { if (!preset) return; const on = engine.presetActive(step.preset); only(null); engine.setPreset(step.preset, !on); render(); }, "lk-preset"), number = el("small");
      number.textContent = String(index + 1);
      entry.append(number, mark(preset, "preset"), preset ? named("span", preset.name) : el("span", "fehlt"));
      entry.setAttribute("aria-pressed", String(engine.presetActive(step.preset)));
      if (!locked && preset) entry.addEventListener("dblclick", () => openDesign(step.preset));
      const time = el("small", "", "lk-time");
      if (step.duration > 0) time.textContent = `${Math.round(step.duration * 10) / 10} s`;
      li.append(entry, time);
      list.append(li);
    });
    if (!sequence.steps.length) list.append(el("li", "Noch keine Schritte.", "lk-hint"));
    return list;
  }
  /** Runs for every picture: marks the current step. */
  function tick() {
    for (const list of treeColumn.querySelectorAll(".lk-tree-steps")) {
      const at = String(engine.sequenceStep(list.dataset.sequence));
      if (list.dataset.at === at) continue;
      list.dataset.at = at;
      [...list.children].forEach((row, index) => { row.dataset.current = String(index === Number(at)); });
    }
  }
  /** New name typed right into the list. */
  function rename(node) {
    const row = treeColumn.querySelector(`[data-entry="${CSS.escape(node.id)}"]`), item = node.kind === "group" ? locate(node.id)?.node : (node.kind === "preset" ? program().presets : program().sequences)[node.id];
    const place = node.kind === "group" ? [...treeColumn.querySelectorAll("summary")].find(entry => entry.dataset.group === node.id) : row;
    if (!place || !item || isLocked()) return;
    const input = Object.assign(document.createElement("input"), {type: "text", value: item.name, maxLength: 60, className: "lk-rename"});
    input.setAttribute("aria-label", localize("Name"));
    let open = true;
    const finish = keep => { if (!open) return; open = false; const text = input.value.trim(); input.replaceWith(place); if (keep && text && text !== item.name) { item.name = text.slice(0, 60); changed(); } else renderTree(); };
    input.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter") { event.preventDefault(); finish(true); } else if (event.key === "Escape") { event.preventDefault(); finish(false); } });
    input.addEventListener("blur", () => finish(true));
    place.replaceWith(input);
    input.focus();
    input.select();
  }

  function tree(nodes, locked, all) {
    const list = el("ul", "", "lk-tree");
    for (const node of nodes) {
      const li = el("li");
      if (node.kind === "group") {
        const details = el("details");
        details.open = all || !closed.has(node.id);
        details.addEventListener("toggle", () => { if (all) return; if (details.open) closed.delete(node.id); else closed.add(node.id); });
        const summary = el("summary"), folder = el("i", "", "lk-mark");
        attachIcon(folder, "group");
        summary.dataset.group = node.id;
        if (!locked) summary.addEventListener("keydown", event => { if (event.key === "F2") { event.preventDefault(); event.stopPropagation(); rename(node); } });
        summary.append(folder, named("span", node.name));
        if (node.exclusive) summary.append(el("small", "nur eines aktiv", "lk-badge"));
        if (!locked) summary.append(iconButton("Gruppe bearbeiten", "edit", event => { event.preventDefault(); choose({kind: "group", id: node.id}); }, "lk-icon lk-edit"));
        if (selected?.id === node.id) summary.dataset.selected = "true";
        if (!locked) { dropTarget(summary, node); summary.addEventListener("contextmenu", event => entryMenu(event, node)); }
        details.append(summary, tree(node.children, locked, all));
        li.append(details);
      } else {
        const item = node.kind === "preset" ? program().presets[node.id] : program().sequences[node.id];
        const active = node.kind === "preset" ? engine.presetActive(node.id) : engine.sequenceActive(node.id);
        const row = el("div", "", "lk-row");
        const entry = button("", event => press(node, event), "lk-preset");
        entry.dataset.entry = node.id;
        entry.dataset.kind = node.kind;
        if (!locked && item) entry.addEventListener("keydown", event => { if (event.key === "F2") { event.preventDefault(); event.stopPropagation(); rename(node); } });
        if (!locked && item) entry.addEventListener("dblclick", () => {
          // The second click of a double click must not leave the preset switched off.
          if (node.kind === "preset" && !item.effects?.length && Object.keys(item.fixtures ?? {}).length) openDesign(node.id); else choose({kind: node.kind, id: node.id});
        });
        const name = item ? named("span", item.name) : el("span", "fehlt");
        entry.append(mark(item, node.kind), name);
        entry.setAttribute("aria-pressed", String(active));
        const count = node.kind === "preset" ? Object.keys(item?.fixtures ?? {}).length : item?.steps.length;
        const features = node.kind === "preset" ? [...new Set(Object.values(item?.fixtures ?? {}).flatMap(value => value.features ?? [])
          .map(feature => feature.startsWith("custom--") ? "Funktion" : featureNames[feature] ?? feature))] : [];
        const effects = (item?.effects ?? []).length;
        entry.title = (node.kind === "preset"
          ? [count ? `${count} ${localize(count === 1 ? "Gerät" : "Geräte")}` : "", ...features, effects ? `${effects} Effekt${effects > 1 ? "e" : ""}` : ""].filter(Boolean).map(text => localize(text)).join(" · ") || localize("leer")
          : localize(`${count} Schritte`));
        // While a live page is being edited, a preset can be dropped there as a new cue button.
        if (!locked) { entry.draggable = true; entry.addEventListener("dragstart", event => { event.dataTransfer.setData("application/x-pgb-preset", JSON.stringify({kind: node.kind, id: node.id})); event.dataTransfer.effectAllowed = "copy"; }); }
        if (node.kind === "sequence" && item) {
          const open = opened.has(node.id), toggle = iconButton(open ? "Schritte verbergen" : "Schritte zeigen", "chevron", () => { if (open) opened.delete(node.id); else opened.add(node.id); renderTree(); treeColumn.querySelector(`[data-sequence="${CSS.escape(node.id)}"]`)?.scrollIntoView({block: "nearest"}); }, "lk-fold");
          toggle.setAttribute("aria-expanded", String(open));
          row.append(toggle);
        }
        row.append(entry);
        if (node.kind === "sequence" && item) {
          const time = el("small", "", "lk-time");
          time.textContent = item.beatControlled ? `${(item.beatMultiplier || 24) / 24} ♩` : `${Math.round((item.hold + item.crossfade) * 10) / 10} s`;
          const play = iconButton(active ? "Sequenz anhalten" : "Sequenz abspielen", active ? "stop" : "play", () => { engine.toggleSequence(node.id); render(); }, "lk-play");
          play.setAttribute("aria-pressed", String(active));
          row.append(time, play);
        }
        if (!locked) row.append(iconButton(node.kind === "preset" ? "Preset bearbeiten" : "Sequenz bearbeiten", "edit", () => choose({kind: node.kind, id: node.id}), "lk-icon lk-edit"));
        if (selected?.id === node.id) row.dataset.selected = "true";
        if (!locked) { dropTarget(row, node); row.addEventListener("contextmenu", event => entryMenu(event, node)); }
        li.append(row);
        if (node.kind === "sequence" && item && opened.has(node.id)) li.append(stepList(node.id, item, locked));
      }
      list.append(li);
    }
    return list;
  }

  // Editors
  function editor() {
    const aside = el("aside", "", "lk-inspector lk-palette-editor");
    if (selected.kind === "group") groupEditor(aside);
    else if (selected.kind === "preset") presetEditor(aside);
    else if (selected.kind === "sequence") sequenceEditor(aside);
    else if (selected.kind === "effect") effectEditor(aside);
    return aside;
  }

  function commonActions(id, kind, remove) {
    const actions = el("div", "", "lk-actions");
    actions.append(iconButton("Nach oben", "up", () => shift(id, -1)), iconButton("Nach unten", "down", () => shift(id, 1)));
    if (kind !== "group") actions.append(button("Duplizieren", () => duplicate(kind, id), "", "copy"));
    actions.append(button("Löschen", remove, "lk-danger", "trash"));
    return actions;
  }

  function duplicate(kind, id) {
    const data = program();
    const copyId = uid();
    if (kind === "preset") {
      data.presets[copyId] = structuredClone(data.presets[id]);
      data.presets[copyId].name = `${data.presets[id].name} ${localize("Kopie")}`.slice(0, 60);
      delete data.presets[copyId].step;
      for (const effect of data.presets[copyId].effects ?? []) if (effect.engine === "pgb") effect.id = uid();
    } else {
      data.sequences[copyId] = structuredClone(data.sequences[id]);
      data.sequences[copyId].name = `${data.sequences[id].name} ${localize("Kopie")}`.slice(0, 60);
    }
    const found = locate(id);
    (found?.list ?? data.palette).splice((found?.index ?? data.palette.length - 1) + 1, 0, {kind, id: copyId});
    selected = {kind, id: copyId};
    changed();
  }

  function nameAndGroup(aside, name, id, excludeGroup = null) {
    const nameField = field("Name", "text", name, {maxLength: 60});
    const groupField = field("Gruppe", "select", parentId(id), {choices: [["", "Oberste Ebene"], ...groups(excludeGroup)]});
    aside.append(nameField.wrap, groupField.wrap);
    return {name: nameField.input, group: groupField.input};
  }

  function groupEditor(aside) {
    const {node} = locate(selected.id);
    aside.append(el("h3", "Gruppe bearbeiten"));
    const inputs = nameAndGroup(aside, node.name, node.id, node.id);
    // A group cannot move into one of its own subgroups.
    const inside = new Set(flatten(node.children).filter(item => item.kind === "group").map(item => item.id));
    for (const option of [...inputs.group.options]) if (inside.has(option.value)) option.remove();
    const exclusive = field("Nur eines aktiv (Presets schließen sich aus)", "checkbox", node.exclusive === true);
    aside.append(exclusive.wrap);
    const actions = commonActions(node.id, "group", () => {
      const found = locate(node.id);
      found.list.splice(found.index, 1, ...node.children);
      selected = null;
      changed();
    });
    actions.prepend(button("Übernehmen", () => {
      node.name = inputs.name.value.trim().slice(0, 60) || node.name;
      node.exclusive = exclusive.input.checked;
      if (inputs.group.value !== parentId(node.id)) moveTo(node.id, inputs.group.value);
      changed();
    }, "lk-primary", "check"));
    aside.append(actions, el("p", "Beim Löschen bleiben die enthaltenen Presets erhalten und rücken eine Ebene nach oben.", "lk-hint"));
  }

  function presetEditor(aside) {
    const data = program();
    const preset = data.presets[selected.id];
    const id = selected.id;
    const inputs = nameAndGroup(aside, preset.name, id);
    const fixtures = Object.keys(preset.fixtures ?? {});
    const features = [...new Set(Object.values(preset.fixtures ?? {}).flatMap(value => value.features ?? []))];
    aside.append(el("p", fixtures.length ? `${fixtures.length} Geräte · ${features.map(feature => feature.startsWith("custom--") ? "Funktion" : featureNames[feature] ?? feature).join(", ")}` : "Keine festen Gerätewerte.", "lk-hint"));
    const effectList = el("div", "", "lk-effect-list");
    effectList.append(el("h4", "Effekte"));
    (preset.effects ?? []).forEach((effect, index) => {
      const row = el("div", "", "lk-effect-row");
      if (effect.engine === "pgb") {
        row.append(el("span", `${localize(templateName(effect.type))} · ${effect.fixtures.length} ${localize("Geräte")}`),
          button("Bearbeiten", () => { selected = {kind: "effect", id, index}; engine.setPreset(id, true); render(); }, "", "edit"));
      } else row.append(el("span", `${localize("Lightkey-Effekt")} (${featureNames[effect.feature] ?? effect.feature}) · ${localize("angenähert")}`));
      row.append(iconButton("Effekt entfernen", "trash", () => { preset.effects.splice(index, 1); changed(); }));
      effectList.append(row);
    });
    const addType = field("Effekt hinzufügen", "select", effectChoices[0].key, {choices: effectChoices.map(item => [item.key, item.name])});
    const add = button("Hinzufügen", () => {
      const targets = getSelection().length ? getSelection() : fixtures;
      if (!targets.length) return status("Wähle zuerst Geräte in der Design-Ansicht aus.", "warning");
      preset.effects ??= [];
      const item = effectChoices.find(choice => choice.key === addType.input.value);
      preset.effects.push(newEffect(item.type, targets, {pixels: targets.some(uuid => cellsOf(uuid) > 1), ...structuredClone(item.extra)}));
      selected = {kind: "effect", id, index: preset.effects.length - 1};
      engine.setProgram(data);
      engine.setPreset(id, true);
      persist();
      render();
    }, "", "plus");
    const addRow = el("div", "", "lk-inline");
    addRow.append(addType.wrap, add);
    effectList.append(addRow);
    const actions = commonActions(id, "preset", () => removeEntry("preset", id));
    actions.prepend(button("Übernehmen", () => {
      preset.name = inputs.name.value.trim().slice(0, 60) || preset.name;
      if (inputs.group.value !== parentId(id)) moveTo(id, inputs.group.value);
      changed();
    }, "lk-primary", "check"), button("Werte in Design bearbeiten", () => openDesign(id), "", "edit"));
    aside.append(effectList, actions);
  }

  function sequenceEditor(aside) {
    const data = program();
    const sequence = data.sequences[selected.id];
    const id = selected.id;
    aside.append(el("h3", "Sequenz bearbeiten"));
    const inputs = nameAndGroup(aside, sequence.name, id);
    const presets = flatten(data.palette).filter(node => node.kind === "preset").map(node => [node.id, data.presets[node.id]?.name ?? "?"]);
    for (const step of sequence.steps) if (!presets.some(([key]) => key === step.preset) && data.presets[step.preset]) presets.push([step.preset, data.presets[step.preset].name]);
    const table = el("ol", "", "lk-steps");
    sequence.steps.forEach((step, index) => {
      const li = el("li");
      const choice = field(`Schritt ${index + 1}`, "select", step.preset, {choices: presets});
      choice.input.addEventListener("change", () => { step.preset = choice.input.value; changed({rerender: false}); });
      const duration = field("Dauer (s)", "number", step.duration > 0 ? step.duration : "", {min: 0, step: .1, placeholder: localize("Standard")});
      duration.input.addEventListener("change", () => { const value = read(duration.input); step.duration = value > 0 ? value : -1; changed({rerender: false}); });
      const move = (direction) => {
        const next = index + direction;
        if (next < 0 || next >= sequence.steps.length) return;
        [sequence.steps[index], sequence.steps[next]] = [sequence.steps[next], sequence.steps[index]];
        changed();
      };
      li.append(choice.wrap, duration.wrap, iconButton("Schritt nach oben", "up", () => move(-1)), iconButton("Schritt nach unten", "down", () => move(1)),
        iconButton("Schritt entfernen", "trash", () => { sequence.steps.splice(index, 1); changed(); }));
      table.append(li);
    });
    const addChoice = field("Preset", "select", presets[0]?.[0] ?? "", {choices: presets});
    const addRow = el("div", "", "lk-inline");
    addRow.append(addChoice.wrap, button("Schritt hinzufügen", () => {
      if (!addChoice.input.value) return status("Lege zuerst Presets an.", "warning");
      sequence.steps.push({preset: addChoice.input.value, duration: -1});
      changed();
    }, "", "plus"));
    const settings = el("div", "", "lk-form");
    const make = (label, kind, value, options) => { const item = field(label, kind, value, options); settings.append(item.wrap); return item.input; };
    const hold = make("Haltezeit je Schritt (s)", "number", sequence.hold, {min: 0, step: .1});
    const crossfade = make("Überblendzeit (s)", "number", sequence.crossfade, {min: 0, step: .1});
    const curve = make("Überblendkurve", "select", sequence.curve ?? "linear", {choices: curveNames});
    const speed = make("Tempo-Faktor", "number", sequence.speed ?? 1, {min: .05, max: 20, step: .05});
    const beat = make("Im Takt (Beat)", "checkbox", sequence.beatControlled === true);
    const beats = make("Schläge je Schritt", "number", (sequence.beatMultiplier || 24) / 24, {min: .25, max: 64, step: .25});
    const repeat = make("Wiederholungen (0 = endlos)", "number", sequence.repeat ?? 0, {min: 0, max: 999, step: 1});
    const reversed = make("Rückwärts", "checkbox", sequence.reversed === true);
    const autoreverse = make("Hin und zurück", "checkbox", sequence.autoreverse === true);
    const random = make("Zufällige Reihenfolge", "checkbox", sequence.random === true);
    const freeze = make("Am Ende stehen bleiben", "checkbox", sequence.freeze === true);
    const actions = commonActions(id, "sequence", async () => {
      const {cues} = usage("sequence", id);
      if (!await ask(localize(cues ? `„${sequence.name}“ wird in ${cues} Cues verwendet und dort entfernt. Löschen?` : `„${sequence.name}“ löschen?`))) return;
      engine.setSequence(id, false);
      const found = locate(id);
      if (found) found.list.splice(found.index, 1);
      forget("sequence", id);
      delete data.sequences[id];
      selected = null;
      changed();
    });
    actions.prepend(button("Übernehmen", () => {
      const positive = (input, fallback, min = 0) => { const value = read(input); return Number.isFinite(value) ? Math.max(min, value) : fallback; };
      sequence.name = inputs.name.value.trim().slice(0, 60) || sequence.name;
      sequence.hold = positive(hold, sequence.hold);
      sequence.crossfade = positive(crossfade, sequence.crossfade);
      sequence.curve = curve.value;
      sequence.speed = Math.min(20, positive(speed, sequence.speed ?? 1, .05));
      sequence.beatControlled = beat.checked;
      sequence.beatMultiplier = Math.round(Math.min(64, positive(beats, (sequence.beatMultiplier || 24) / 24, .25)) * 24);
      sequence.repeat = Math.trunc(Math.min(999, positive(repeat, sequence.repeat ?? 0)));
      sequence.reversed = reversed.checked;
      sequence.autoreverse = autoreverse.checked;
      sequence.random = random.checked;
      sequence.freeze = freeze.checked;
      if (inputs.group.value !== parentId(id)) moveTo(id, inputs.group.value);
      changed();
    }, "lk-primary", "check"));
    aside.append(el("h4", "Schritte"), sequence.steps.length ? table : el("p", "Noch keine Schritte.", "lk-hint"), addRow, el("h4", "Ablauf"), settings, actions);
  }

  function effectEditor(aside) {
    const data = program();
    const preset = data.presets[selected.id];
    const effect = preset?.effects?.[selected.index];
    if (!effect || effect.engine !== "pgb") { selected = {kind: "preset", id: selected.id}; presetEditor(aside); return; }
    const apply = ({save = false} = {}) => {
      preset.effects[selected.index] = normalizeEffect(effect) ?? effect;
      engine.setProgram(data);
      if (save) saveSoon();
    };
    aside.append(el("h3", `${localize("Effekt")} · ${preset.name}`));
    const type = field("Vorlage", "select", effect.type, {choices: effectTemplates.map(item => [item.type, item.name])});
    type.input.addEventListener("change", () => {
      effect.type = type.input.value;
      if (effect.type === "position-path" && !effect.points?.length) effect.points = pathTemplates.square.points.map(point => [...point]);
      delete effect.absolute;
      preset.effects[selected.index] = effect;
      Object.assign(effect, normalizeEffect(effect));
      apply({save: true});
      render();
    });
    aside.append(type.wrap);

    // Fixtures and their order (the order decides how the effect fans out).
    const fixtureBox = el("div", "", "lk-effect-fixtures");
    fixtureBox.append(el("p", `${effect.fixtures.length} ${localize(effect.fixtures.length === 1 ? "Gerät" : "Geräte")}: ${effect.fixtures.map(fixtureName).join(", ") || "–"}`, "lk-hint"));
    const order = el("div", "", "lk-actions");
    const reorder = sorter => { delete effect.ranks; effect.fixtures = [...effect.fixtures].sort(sorter); apply({save: true}); render(); };
    order.append(button("Design-Auswahl übernehmen", () => {
      const chosen = getSelection();
      if (!chosen.length) return status("Wähle zuerst Geräte in der Design-Ansicht aus.", "warning");
      effect.fixtures = chosen;
      delete effect.ranks;
      apply({save: true});
      render();
    }, "", "check"),
    button("Links → rechts", () => reorder((a, b) => fixturePosition(a).x - fixturePosition(b).x || fixturePosition(a).y - fixturePosition(b).y)),
    button("Vorne → hinten", () => reorder((a, b) => fixturePosition(b).y - fixturePosition(a).y || fixturePosition(a).x - fixturePosition(b).x)),
    button("Umkehren", () => { delete effect.ranks; effect.fixtures.reverse(); apply({save: true}); render(); }));
    fixtureBox.append(order);
    aside.append(fixtureBox);

    const form = el("div", "", "lk-form"), columns = el("div", "", "dk-effect-columns"), drawing = el("div", "", "dk-effect-drawing");
    const control = (label, kind, key, options = {}, convert = value => value) => {
      const item = field(label, kind, options.display ?? effect[key], options);
      const update = () => { const value = read(item.input); if (kind === "number" && !Number.isFinite(value)) return; effect[key] = convert(value); apply(); };
      item.input.addEventListener("input", update);
      item.input.addEventListener("change", () => { update(); apply({save: true}); });
      form.append(item.wrap);
      return item.input;
    };
    const rangeControl = (label, key, min, max, step, format) => {
      const item = el("label", "", "lk-field");
      const output = el("output", format(effect[key]));
      const input = Object.assign(document.createElement("input"), {type: "range", min, max, step, value: effect[key]});
      input.setAttribute("aria-label", localize(label));
      input.addEventListener("input", () => { effect[key] = input.valueAsNumber; output.textContent = format(input.valueAsNumber); apply(); });
      input.addEventListener("change", () => apply({save: true}));
      const head = el("span", label);
      head.append(" ", output);
      item.append(head, input);
      form.append(item);
    };
    const pct = value => `${Math.round(value * 100)} %`;
    const feature = effectFeature(effect);
    // Time of one round is easier to grasp than its speed.
    const beats = effect.beatSync, length = field(beats ? "Schläge je Durchlauf" : "Dauer eines Durchlaufs (s)", "number", Math.round(1000 / effect.speed) / 1000, {min: .05, max: 100, step: beats ? 1 : .1});
    const setLength = () => { const value = read(length.input); if (!(value > 0)) return; effect.speed = 1 / Math.min(100, Math.max(.05, value)); apply(); };
    length.input.addEventListener("input", setLength);
    length.input.addEventListener("change", () => { setLength(); apply({save: true}); });
    form.append(length.wrap);
    const sync = control("Im Takt (Beat)", "checkbox", "beatSync");
    sync.addEventListener("change", () => render());
    rangeControl("Größe", "size", 0, 1, .01, pct);
    const spread = field("Versatz", "select", Number.isFinite(effect.offset) ? "each" : "round", {choices: [["round", "Einen Durchlauf verteilen"], ["each", "Fester Schritt je Gerät"]]});
    spread.input.addEventListener("change", () => { if (spread.input.value === "each") effect.offset = Math.round((effect.fan ?? 1) / Math.max(1, effect.fixtures.length) * 100) / 100; else delete effect.offset; apply({save: true}); render(); });
    form.append(spread.wrap);
    if (Number.isFinite(effect.offset)) rangeControl("Schritt je Gerät", "offset", 0, 1, .01, pct);
    else rangeControl("Auffächern", "fan", 0, 2, .05, pct);
    control("Fächer-Verlauf", "select", "fanMode", {choices: fanModes});
    control("Blöcke", "number", "blocks", {min: 1, max: 64, step: 1}, value => Math.max(1, Math.trunc(value)));
    control("Richtung", "select", "direction", {choices: [["1", "Vorwärts"], ["-1", "Rückwärts"], ], display: String(effect.direction)}, value => Number(value));
    if (["dimmer-chase", "dimmer-sparkle", "dimmer-scan", "color-chase", "color-soft-chase", "dimmer-meteor", "color-meteor", "dimmer-snakes", "dimmer-rain", "color-rain"].includes(effect.type)) {
      rangeControl(["dimmer-sparkle", "dimmer-rain", "color-rain"].includes(effect.type) ? "Dichte" : "Breite", "width", .02, 1, .01, pct);
    }
    if (feature === "Intensity") rangeControl("Grundhelligkeit", "base", 0, 1, .01, pct);
    if (feature === "PanTilt") {
      control("Pan spiegeln (zweite Hälfte gegenläufig)", "checkbox", "mirrorPan");
      control("Tilt spiegeln (zweite Hälfte gegenläufig)", "checkbox", "mirrorTilt");
    }
    if (!["PanTilt", "Zoom"].includes(feature) && effect.fixtures.some(uuid => cellsOf(uuid) > 1)) control("Über einzelne Pixel laufen", "checkbox", "pixels");
    if (effectColorCount(effect)) {
      effect.colors.forEach((color, index) => {
        const item = field(`Farbe ${index + 1}`, "color", color);
        item.input.addEventListener("input", () => { effect.colors[index] = item.input.value; apply(); });
        item.input.addEventListener("change", () => apply({save: true}));
        form.append(item.wrap);
      });
    }
    if (effect.type === "color-steps") { rangeControl("Weicher Übergang", "smooth", 0, 1, .01, pct); drawing.append(colorSteps(effect, apply)); }
    columns.append(form, drawing);
    aside.append(columns);
    const drawn = save => apply({save});
    if (effect.type === "position-curve") drawing.append(curveEditor("Kurve für Pan", effect.curve, drawn), curveEditor("Kurve für Tilt", effect.curve2, drawn));
    else if (effect.curve) drawing.append(curveEditor("Kurve", effect.curve, drawn));
    if (effect.type === "position-path") drawing.append(pathEditor(effect, drawn));
    drawing.hidden = !drawing.childNodes.length;
    if (effect.native) aside.append(el("p", "Dieser Effekt stammt aus Lightkey. Farben, Zeiten, Kurven und Bahn sind übernommen.", "lk-hint"));
    const actions = el("div", "", "lk-actions");
    actions.append(button("Fertig", () => { persist(); selected = {kind: "preset", id: selected.id}; render(); }, "lk-primary", "check"),
      button("Effekt entfernen", () => { preset.effects.splice(selected.index, 1); selected = {kind: "preset", id: selected.id}; changed(); }, "lk-danger", "trash"));
    aside.append(actions, el("p", "Änderungen sind sofort in der Vorschau zu sehen. Das Preset bleibt dafür aktiv.", "lk-hint"));
  }

  /** Colours of a colour list: change, add, remove, move by dragging. */
  function colorSteps(effect, apply) {
    const box = el("div", "", "dk-color-steps"), row = el("div", "", "dk-color-row");
    const done = () => { delete effect.whites; apply({save: true}); render(); };
    effect.samples.forEach((color, index) => {
      const item = el("span", "", "dk-color-step"), input = Object.assign(document.createElement("input"), {type: "color", value: color});
      input.setAttribute("aria-label", localize(`Farbe ${index + 1}`));
      input.addEventListener("input", () => { effect.samples[index] = input.value; apply(); });
      input.addEventListener("change", () => apply({save: true}));
      item.append(input);
      if (effect.samples.length > 1) item.append(iconButton("Farbe entfernen", "close", () => { effect.samples.splice(index, 1); done(); }));
      item.draggable = true;
      item.addEventListener("dragstart", event => { event.dataTransfer.setData("application/x-pgb-color", String(index)); event.dataTransfer.effectAllowed = "move"; });
      item.addEventListener("dragover", event => { if (event.dataTransfer.types.includes("application/x-pgb-color")) event.preventDefault(); });
      item.addEventListener("drop", event => { const from = Number(event.dataTransfer.getData("application/x-pgb-color")); event.preventDefault(); if (from === index || !effect.samples[from]) return; effect.samples.splice(index, 0, ...effect.samples.splice(from, 1)); done(); });
      row.append(item);
    });
    if (effect.samples.length < 32) row.append(iconButton("Farbe hinzufügen", "plus", () => { effect.samples.push(effect.samples.at(-1)); done(); }));
    box.append(el("h4", "Farben"), row, el("p", "Ziehe Farben, um die Reihenfolge zu ändern.", "lk-hint"));
    return box;
  }

  return {
    sidebar, tick, newSequence, newGroup,
    /** Puts a new entry into the chosen group, else at the end. */
    place(node) { addNode(node); },
    focusSearch() { search.focus(); search.select(); },
    close() { selected = null; },
    /** Editor of the chosen group, preset, sequence or effect; null when nothing is chosen. */
    editor: () => selected ? editor() : null,
    createEffect,
    select(next) { selected = next; },
    prune,
    reset() { selected = null; }
  };
}
