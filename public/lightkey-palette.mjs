import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {button, el, field, hex, iconButton, named, read, uid} from "./lightkey-ui.mjs";
import {curveNames, effectColorCount, effectFeature, effectTemplates, fanModes, newEffect, normalizeEffect, pathTemplates} from "./lightkey-effects.mjs";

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
  function createEffect(type, fixtures) {
    if (!fixtures.length) { status("Wähle zuerst Geräte in der Design-Ansicht aus.", "warning"); return null; }
    const data = program();
    const id = uid();
    const effect = newEffect(type, fixtures, {pixels: fixtures.some(uuid => cellsOf(uuid) > 1)});
    data.presets[id] = {name: localize(templateName(type)), fixtures: {}, effects: [effect]};
    addNode({kind: "preset", id});
    selected = {kind: "effect", id, index: 0};
    onSelect(selected);
    engine.setProgram(data);
    engine.setPreset(id, true);
    persist();
    return id;
  }
  function chooseEffect() {
    dialog("Neuer Effekt", [["type", "Vorlage", effectTemplates[0].type, effectTemplates.map(item => [item.type, localize(item.name)])]], ({type}) => {
      if (createEffect(type, getSelection())) render();
    });
  }

  // Panel
  // The palette stays beside the desk; its search text and closed groups survive every redraw.
  const side = el("aside", "", "lk-side");
  side.setAttribute("aria-label", localize("Preset-Palette"));
  const treeColumn = el("div", "", "lk-palette-tree");
  const closed = new Set();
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
    if (kind === "group") return contextMenu(event, [["Gruppe bearbeiten", () => choose({kind, id: node.id}), {icon: "edit"}],
      [node.exclusive ? "Mehrere gleichzeitig erlauben" : "Nur eines aktiv", () => { locate(node.id).node.exclusive = !node.exclusive; changed(); }, {icon: "check"}],
      ["Exportieren …", () => exportFile(flatten(node.children).filter(item => item.kind !== "group").map(item => item.id)), {icon: "download"}]]);
    contextMenu(event, [["Bearbeiten", () => choose({kind, id: node.id}), {icon: "edit"}], ...(kind === "preset" ? [["Werte in Design bearbeiten", () => openDesign(node.id), {icon: "faders"}]] : []),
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
    const addType = field("Effekt hinzufügen", "select", effectTemplates[0].type, {choices: effectTemplates.map(item => [item.type, item.name])});
    const add = button("Hinzufügen", () => {
      const targets = getSelection().length ? getSelection() : fixtures;
      if (!targets.length) return status("Wähle zuerst Geräte in der Design-Ansicht aus.", "warning");
      preset.effects ??= [];
      preset.effects.push(newEffect(addType.input.value, targets, {pixels: targets.some(uuid => cellsOf(uuid) > 1)}));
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
      apply({save: true});
      render();
    });
    aside.append(type.wrap);

    // Fixtures and their order (the order decides how the effect fans out).
    const fixtureBox = el("div", "", "lk-effect-fixtures");
    fixtureBox.append(el("p", `${effect.fixtures.length} ${localize(effect.fixtures.length === 1 ? "Gerät" : "Geräte")}: ${effect.fixtures.map(fixtureName).join(", ") || "–"}`, "lk-hint"));
    const order = el("div", "", "lk-actions");
    const reorder = sorter => { effect.fixtures = [...effect.fixtures].sort(sorter); apply({save: true}); render(); };
    order.append(button("Design-Auswahl übernehmen", () => {
      const chosen = getSelection();
      if (!chosen.length) return status("Wähle zuerst Geräte in der Design-Ansicht aus.", "warning");
      effect.fixtures = chosen;
      apply({save: true});
      render();
    }, "", "check"),
    button("Links → rechts", () => reorder((a, b) => fixturePosition(a).x - fixturePosition(b).x || fixturePosition(a).y - fixturePosition(b).y)),
    button("Vorne → hinten", () => reorder((a, b) => fixturePosition(b).y - fixturePosition(a).y || fixturePosition(a).x - fixturePosition(b).x)),
    button("Umkehren", () => { effect.fixtures.reverse(); apply({save: true}); render(); }));
    fixtureBox.append(order);
    aside.append(fixtureBox);

    const form = el("div", "", "lk-form");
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
    control(effect.beatSync ? "Durchläufe je Schlag" : "Durchläufe je Sekunde", "number", "speed", {min: .01, max: 20, step: .05});
    const sync = control("Im Takt (Beat)", "checkbox", "beatSync");
    sync.addEventListener("change", () => render());
    rangeControl("Größe", "size", 0, 1, .01, pct);
    rangeControl("Auffächern", "fan", 0, 2, .05, pct);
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
    aside.append(form);
    if (effect.type === "position-path") aside.append(pathEditor(effect, apply));
    const actions = el("div", "", "lk-actions");
    actions.append(button("Fertig", () => { persist(); selected = {kind: "preset", id: selected.id}; render(); }, "lk-primary", "check"),
      button("Effekt entfernen", () => { preset.effects.splice(selected.index, 1); selected = {kind: "preset", id: selected.id}; changed(); }, "lk-danger", "trash"));
    aside.append(actions, el("p", "Änderungen sind sofort in der Vorschau zu sehen. Das Preset bleibt dafür aktiv.", "lk-hint"));
  }

  function pathEditor(effect, apply) {
    const box = el("div", "", "lk-path");
    box.append(el("h4", "Bewegungsbahn"));
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "-1.1 -1.1 2.2 2.2");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", localize("Bewegungsbahn: Klicke, um Punkte hinzuzufügen. Links/rechts ist Pan, oben/unten Tilt."));
    const draw = () => {
      svg.replaceChildren();
      const frame = document.createElementNS(ns, "rect");
      Object.entries({x: -1, y: -1, width: 2, height: 2, class: "lk-path-frame"}).forEach(([key, value]) => frame.setAttribute(key, value));
      svg.append(frame);
      if (effect.points.length > 1) {
        const line = document.createElementNS(ns, "polygon");
        line.setAttribute("points", effect.points.map(([x, y]) => `${x},${y}`).join(" "));
        line.setAttribute("class", "lk-path-line");
        svg.append(line);
      }
      effect.points.forEach(([x, y], index) => {
        const dot = document.createElementNS(ns, "circle");
        Object.entries({cx: x, cy: y, r: .06, class: index === 0 ? "lk-path-dot lk-path-start" : "lk-path-dot"}).forEach(([key, value]) => dot.setAttribute(key, value));
        svg.append(dot);
      });
    };
    svg.addEventListener("click", event => {
      if (effect.points.length >= 64) return;
      const box_ = svg.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, ((event.clientX - box_.left) / box_.width) * 2.2 - 1.1));
      const y = Math.max(-1, Math.min(1, ((event.clientY - box_.top) / box_.height) * 2.2 - 1.1));
      effect.points.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
      draw();
      apply({save: true});
    });
    draw();
    const templates = field("Vorlage", "select", "", {choices: [["", "Vorlage wählen …"], ...Object.entries(pathTemplates).map(([key, item]) => [key, item.name])]});
    templates.input.addEventListener("change", () => {
      const chosen = pathTemplates[templates.input.value];
      if (!chosen) return;
      effect.points = chosen.points.map(point => [...point]);
      draw();
      apply({save: true});
    });
    const actions = el("div", "", "lk-actions");
    actions.append(templates.wrap, button("Letzten Punkt entfernen", () => { effect.points.pop(); draw(); apply({save: true}); }),
      button("Alle Punkte löschen", () => { effect.points = []; draw(); apply({save: true}); }));
    box.append(svg, actions, el("p", "Klicke in die Fläche, um Punkte anzuhängen. Der grüne Punkt ist der Start. Die Bahn wird geschlossen und weich durchlaufen.", "lk-hint"));
    return box;
  }

  return {
    sidebar, newSequence, newGroup,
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
