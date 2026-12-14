import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {createLightkeyEngine} from "./lightkey-engine.mjs";
import {importLightkeyProject} from "./lightkey-import.mjs";
import {createLightkeyControl} from "./lightkey-control.mjs";

/* Lightkey area: Live view (pages, cue buttons, faders, frames with modifiers, cuelists),
   Preset Palette (presets, groups, sequences), Design view (preview, selection, properties),
   beat, blind mode, freeze and master dimmer. Imports .lightkeyproj files. */

const emptyProgram = () => ({format: 1, source: null, fixtures: {}, presets: {}, sequences: {}, palette: [], cues: {}, pages: [],
  bindings: [], settings: {bpm: 120}, stage: {width: 800, height: 600}, raw: {}});
const uid = () => crypto.randomUUID().toUpperCase();
const percent = value => `${Math.round(value * 100)} %`;
const hex = color => "#" + color.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("");
const rgb = value => [1, 3, 5].map(offset => parseInt(value.slice(offset, offset + 2), 16) / 255);

export function normalizeLightkey(value) {
  if (!value || value.format !== 1 || typeof value !== "object") return null;
  const program = {...emptyProgram(), ...value};
  for (const key of ["fixtures", "presets", "sequences", "cues", "raw", "settings", "stage"]) if (!program[key] || typeof program[key] !== "object" || Array.isArray(program[key])) program[key] = emptyProgram()[key];
  for (const key of ["palette", "pages", "bindings"]) if (!Array.isArray(program[key])) program[key] = [];
  return program;
}

function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = localize(text);
  if (className) node.className = className;
  return node;
}
function button(text, action, className = "", icon = null) {
  const node = el("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  if (icon) attachIcon(node, icon);
  return node;
}
function slider(label, value, min, max, step, onInput, format = percent) {
  const wrap = el("label", "", "lk-slider");
  const name = el("span", label);
  const input = Object.assign(document.createElement("input"), {type: "range", min, max, step, value});
  const output = el("output", format(Number(value)));
  input.addEventListener("input", () => { output.textContent = format(input.valueAsNumber); onInput(input.valueAsNumber); });
  input.setAttribute("aria-label", localize(label));
  wrap.append(name, input, output);
  return wrap;
}

export function mountLightkeyWorkspace(host, {getState, save, applyImport, profileMode, visible, dialog, status, liveAllowed, request}) {
  host.classList.add("lk-desk");
  let program = normalizeLightkey(getState().lightkey) ?? emptyProgram();
  const engine = createLightkeyEngine(program);
  let tab = "live";
  let pageId = program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null;
  let editing = false;
  let selectedButton = null;
  let selection = new Set();
  let live = false;
  let lastReport = null;
  let frame = 0;

  const persist = () => { program.settings.bpm = engine.bpm; save(program); };
  const control = createLightkeyControl({engine, getProgram: () => program, selectPage: id => { pageId = id; render(); }, request, save: () => persist()});

  // Toolbar
  const toolbar = el("div", "", "lk-toolbar");
  const tabs = el("div", "", "lk-tabs");
  tabs.setAttribute("role", "tablist");
  const tabButtons = Object.fromEntries([["live", "Live"], ["palette", "Preset-Palette"], ["design", "Design"], ["control", "Externe Steuerung"]].map(([key, label]) => {
    const node = button(label, () => { tab = key; render(); });
    node.setAttribute("role", "tab");
    return [key, node];
  }));
  tabs.append(...Object.values(tabButtons));
  const fileInput = Object.assign(document.createElement("input"), {type: "file", accept: ".lightkeyproj", hidden: true});
  const importButton = button("Lightkey-Projekt importieren", () => fileInput.click(), "", "upload");
  const reportButton = button("Importbericht", () => showReport(), "", "find");
  const masterControl = slider("Master", 1, 0, 1, .01, value => engine.setMaster(value));
  const bpmLabel = el("strong", "", "lk-bpm");
  const beatDot = el("span", "", "lk-beat-dot");
  const tapButton = button("Tap", () => { engine.tap(); renderBeat(); persist(); });
  const halfButton = button("÷2", () => { engine.halveBeat(); renderBeat(); persist(); });
  const doubleButton = button("×2", () => { engine.doubleBeat(); renderBeat(); persist(); });
  const bpmButton = button("BPM", () => dialog("Tempo setzen", [["bpm", "BPM", engine.bpm, {type: "number", min: 20, max: 300, step: .1, required: true}]],
    ({bpm}) => { engine.setBpm(bpm); renderBeat(); persist(); }));
  const blindButton = button("Blind", () => { engine.setBlind(engine.blind ? "exit" : "enter"); render(); });
  const cancelBlind = button("Blind abbrechen", () => { engine.setBlind("cancel"); render(); });
  const freezeButton = button("Freeze", () => { engine.setFreeze(!engine.frozen); render(); });
  const liveButton = button("Auf DMX ausgeben", () => {
    if (!live && !liveAllowed()) { status("Starte zuerst die DMX-Ausgabe. Lightkey-Cues werden dann über die geprüfte Lichtregie-Ausgabe gesendet.", "warning"); return; }
    live = !live;
    render();
  }, "lk-live-toggle");
  toolbar.append(tabs, el("span", "", "lk-spacer"), bpmLabel, beatDot, tapButton, halfButton, doubleButton, bpmButton, blindButton, cancelBlind, freezeButton, masterControl, liveButton, importButton, reportButton, fileInput);
  const body = el("div", "", "lk-body");
  const footer = el("p", "", "lk-status");
  footer.setAttribute("role", "status");
  host.append(toolbar, body, footer);

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    try {
      const result = importLightkeyProject(new Uint8Array(await file.arrayBuffer()), {fileName: file.name, existingUniverses: getState().universes});
      lastReport = result.report;
      const {counts} = result.report;
      const question = `${counts.fixtures} Geräte, ${counts.presets} Presets, ${counts.sequences} Sequenzen, ${counts.cues} Cues und ${counts.pages} Live-Seiten aus „${file.name}“ übernehmen?`;
      if (!window.confirm(localize(question) + "\n\n" + localize("Die Geräte werden mit ihren Lightkey-Adressen gepatcht. Bestehende Lichtregie-Geräte und -Szenen bleiben erhalten."))) return;
      const applied = applyImport(result);
      program = normalizeLightkey(result.lightkey);
      const {classes, ...summary} = result.report;
      program.source = {...program.source, report: summary};
      program.fixtures = Object.fromEntries(Object.entries(program.fixtures).filter(([, item]) => applied.has(item.fixture)));
      engine.setProgram(program);
      engine.setBpm(program.settings.bpm);
      pageId = program.pages.find(page => page.selected)?.id ?? program.pages[0]?.id ?? null;
      persist();
      engine.deactivateAll();
      engine.startup();
      control.reload();
      render();
      showReport();
      status(`Lightkey-Projekt „${file.name}“ übernommen.`);
    } catch (error) {
      status(error.message, "error");
    }
  });

  function showReport() {
    const report = lastReport ?? program.source?.report;
    dialog("Lightkey-Importbericht", [], () => {}, ({actions, dialog: modal}) => {
      const content = el("div", "", "lk-report");
      if (!report) content.append(el("p", "Noch kein Lightkey-Projekt importiert."));
      else {
        const counts = report.counts ?? {};
        const rows = [["Datei", report.fileName], ["Lightkey-Version", report.appVersion || "unbekannt"], ["Geräteprofile", counts.profiles], ["Geräte", counts.fixtures],
          ["Universen", counts.universes], ["Presets", counts.presets], ["Sequenzen", counts.sequences], ["Cues", counts.cues], ["Live-Seiten", counts.pages],
          ["Zuordnungen (MIDI, Tasten)", counts.bindings], ["Native Effekte", counts.effects], ["Bühnenpositionen", counts.stagePositions]];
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
      actions.before?.(content);
      queueMicrotask(() => {
        const form = modal.querySelector("form");
        if (form && !form.contains(content)) form.querySelector("h2")?.after(content);
        form?.querySelector("button:not([type=button])")?.remove();
      });
    });
  }

  // Live view
  function livePage() {
    const page = program.pages.find(item => item.id === pageId) ?? program.pages[0];
    const wrap = el("div", "", "lk-live");
    const pageBar = el("div", "", "lk-pages");
    for (const item of program.pages) {
      const node = button(item.name, () => { pageId = item.id; selectedButton = null; render(); });
      node.setAttribute("aria-pressed", String(item.id === page?.id));
      pageBar.append(node);
    }
    pageBar.append(button("Neue Seite", () => {
      dialog("Neue Live-Seite", [["name", "Name", `Seite ${program.pages.length + 1}`, {required: true, maxLength: 60}]], ({name}) => {
        const created = {id: uid(), name: name.trim(), fade: .3, priority: 0, items: []};
        program.pages.push(created);
        pageId = created.id;
        engine.setProgram(program);
        persist();
        render();
      });
    }, "", "plus"));
    const editToggle = button(editing ? "Bearbeiten beenden" : "Bearbeiten", () => { editing = !editing; selectedButton = null; render(); }, "", "edit");
    pageBar.append(el("span", "", "lk-spacer"), button("Cue aus aktiven Presets", () => cueFromPalette(page), "", "plus"),
      button("Alle Cues aus", () => engine.deactivateAll(), "", "close"), editToggle);
    wrap.append(pageBar);
    if (!page) {
      wrap.append(el("p", "Noch keine Live-Seite. Importiere ein Lightkey-Projekt oder lege eine Seite an.", "lk-empty"));
      return wrap;
    }
    const canvas = el("div", "", "lk-canvas");
    const width = Math.max(600, ...page.items.map(item => (item.rect?.x ?? 0) + (item.rect?.width ?? 0) + 20));
    const height = Math.max(320, ...page.items.map(item => (item.rect?.y ?? 0) + (item.rect?.height ?? 0) + 20));
    canvas.style.aspectRatio = `${width} / ${height}`;
    const place = (node, rect) => Object.assign(node.style, {left: `${rect.x / width * 100}%`, top: `${rect.y / height * 100}%`,
      width: `${rect.width / width * 100}%`, height: `${rect.height / height * 100}%`});
    for (const item of [...page.items].sort((a, b) => (a.kind === "frame" ? -1 : 0) - (b.kind === "frame" ? -1 : 0))) {
      if (item.kind === "frame") {
        const frameNode = el("section", "", "lk-frame");
        place(frameNode, item.rect);
        const head = el("header");
        head.append(el("b", item.name || "Frame"));
        if (item.back) head.append(button("◀", () => engine.frameStep(item.id, -1), "lk-step"));
        if (item.forward) head.append(button("▶", () => engine.frameStep(item.id, 1), "lk-step"));
        const values = engine.frameModifierValues(item.id);
        const mods = el("div", "", "lk-modifiers");
        mods.append(slider("Tempo", values.speed, 0, 4, .05, value => engine.setFrameModifier(item.id, "speed", value)),
          slider("Fade", values.fadeTime, 0, 2, .05, value => engine.setFrameModifier(item.id, "fadeTime", value)),
          slider("Dimmer", values.intensity, 0, 1, .01, value => engine.setFrameModifier(item.id, "intensity", value)));
        head.append(button("Zurücksetzen", () => { engine.resetFrameModifier(item.id); render(); }, "lk-mini"));
        frameNode.append(head, mods);
        canvas.append(frameNode);
      } else if (item.kind === "button") {
        const cue = program.cues[item.cue];
        const node = button(cue?.name ?? "Cue fehlt", () => {
          if (editing) { selectedButton = item.id; render(); return; }
          if (item.behavior !== "flash") engine.toggleCue(item.cue, {source: item.id});
        }, "lk-cue");
        if (item.behavior === "flash") {
          node.addEventListener("pointerdown", () => { if (!editing) engine.setCue(item.cue, true, {source: item.id}); });
          for (const type of ["pointerup", "pointerleave", "pointercancel"]) node.addEventListener(type, () => { if (!editing && engine.cueActive(item.cue)) engine.setCue(item.cue, false, {source: item.id}); });
        }
        node.dataset.cue = item.cue;
        node.dataset.button = item.id;
        if (item.color) node.style.setProperty("--cue-color", item.color);
        if (selectedButton === item.id) node.dataset.selected = "true";
        node.append(el("i", "", "lk-cue-level"));
        place(node, item.rect);
        canvas.append(node);
      } else if (item.kind === "fader") {
        const cue = program.cues[item.cue];
        const node = el("label", "", "lk-fader");
        node.append(el("span", cue?.name ?? "Fader"));
        const input = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: engine.fader(item.id)});
        input.addEventListener("input", () => engine.setFader(item.id, input.valueAsNumber));
        if (!item.vertical) node.dataset.horizontal = "true";
        node.append(input);
        place(node, item.rect);
        canvas.append(node);
      } else if (item.kind === "text") {
        const node = el("div", item.text, "lk-text");
        place(node, item.rect);
        canvas.append(node);
      } else if (item.kind === "cuelist") {
        const node = el("section", "", "lk-cuelist");
        place(node, item.rect);
        const state = engine.cuelistState(item.id);
        const head = el("header");
        head.append(el("b", item.name), button("GO", () => engine.cuelistGo(item.id), "lk-go"), button("Zurück", () => engine.cuelistBack(item.id)), button("Stopp", () => engine.cuelistStop(item.id)));
        const ol = el("ol");
        item.cues.forEach((cueId, index) => {
          const li = el("li", program.cues[cueId]?.name ?? "Cue fehlt");
          if (index === state.index) li.dataset.current = "true";
          ol.append(li);
        });
        node.append(head, ol);
        canvas.append(node);
      } else {
        const node = el("div", `${item.class ?? "Element"} (aus Lightkey, gespeichert)`, "lk-unknown");
        place(node, item.rect ?? {x: 0, y: 0, width: 160, height: 40});
        canvas.append(node);
      }
    }
    wrap.append(canvas);
    if (editing && selectedButton) wrap.append(cueInspector(page, page.items.find(item => item.id === selectedButton)));
    return wrap;
  }

  function freeSlot(page) {
    const taken = page.items.map(item => item.rect).filter(Boolean);
    for (let row = 0; row < 12; row++) for (let column = 0; column < 6; column++) {
      const rect = {x: 20 + column * 130, y: 20 + row * 70, width: 120, height: 60};
      if (!taken.some(other => rect.x < other.x + other.width && other.x < rect.x + rect.width && rect.y < other.y + other.height && other.y < rect.y + rect.height)) return rect;
    }
    return {x: 20, y: 20 + taken.length * 10, width: 120, height: 60};
  }

  function cueFromPalette(page) {
    if (!page) return status("Lege zuerst eine Live-Seite an.", "warning");
    const items = [];
    const walk = nodes => nodes.forEach(node => {
      if (node.kind === "group") walk(node.children);
      else if (node.kind === "preset" && engine.presetActive(node.id)) items.push({kind: "preset", id: node.id});
      else if (node.kind === "sequence" && engine.sequenceActive(node.id)) items.push({kind: "sequence", id: node.id});
    });
    walk(program.palette);
    const designPreset = storeOverrides("Design");
    if (designPreset) items.push({kind: "preset", id: designPreset});
    if (!items.length) return status("Aktiviere zuerst Presets in der Preset-Palette oder stelle Geräte in der Design-Ansicht ein.", "warning");
    dialog("Neuer Cue", [["name", "Name", "Neuer Cue", {required: true, maxLength: 60}]], ({name}) => {
      const cueId = uid();
      program.cues[cueId] = {name: name.trim(), items, fadeIn: 1, fadeOut: 1, hold: -1, priority: 0, intensity: 1, startup: false, shutdown: false, modifiers: {}};
      page.items.push({kind: "button", id: `${page.id}-${uid().slice(0, 8)}`, cue: cueId, rect: freeSlot(page), color: null, behavior: "toggle"});
      engine.setProgram(program);
      engine.clearOverrides();
      persist();
      render();
    });
  }

  function cueInspector(page, item) {
    const cue = item && program.cues[item.cue];
    const panel = el("aside", "", "lk-inspector");
    if (!cue) return panel;
    panel.append(el("h3", "Cue bearbeiten"));
    const fields = [["name", "Name", cue.name, "text"], ["fadeIn", "Einblendzeit (s)", cue.fadeIn, "number"], ["fadeOut", "Ausblendzeit (s)", cue.fadeOut, "number"],
      ["hold", "Haltezeit (s, leer = bis zum Ausschalten)", cue.hold > 0 ? cue.hold : "", "number"], ["priority", "Priorität", cue.priority, "number"],
      ["intensity", "Intensität (%)", Math.round(cue.intensity * 100), "number"]];
    const form = el("form", "", "lk-form");
    for (const [key, label, value, type] of fields) {
      const wrap = el("label", label);
      const input = Object.assign(document.createElement("input"), {type, value, name: key, step: "any"});
      wrap.append(input);
      form.append(wrap);
    }
    const behavior = el("label", "Verhalten");
    const select = document.createElement("select");
    select.name = "behavior";
    for (const [value, label] of [["toggle", "Umschalten"], ["flash", "Flash (solange gedrückt)"]]) select.add(new Option(localize(label), value, false, item.behavior === value));
    behavior.append(select);
    const color = el("label", "Farbe");
    const colorInput = Object.assign(document.createElement("input"), {type: "color", name: "color", value: item.color ?? "#5a6670"});
    color.append(colorInput);
    const startup = el("label", "Beim Start aktivieren", "lk-check");
    const startupInput = Object.assign(document.createElement("input"), {type: "checkbox", name: "startup", checked: cue.startup});
    startup.prepend(startupInput);
    form.append(behavior, color, startup);
    const actions = el("div", "", "lk-actions");
    actions.append(button("Übernehmen", () => {
      const data = new FormData(form);
      cue.name = String(data.get("name") || cue.name).slice(0, 60);
      for (const key of ["fadeIn", "fadeOut", "priority"]) { const value = Number(data.get(key)); if (Number.isFinite(value)) cue[key] = key === "priority" ? Math.trunc(value) : Math.max(0, value); }
      const hold = Number(data.get("hold"));
      cue.hold = data.get("hold") === "" || !(hold > 0) ? -1 : hold;
      const intensity = Number(data.get("intensity"));
      if (Number.isFinite(intensity)) cue.intensity = Math.min(1, Math.max(0, intensity / 100));
      cue.startup = startupInput.checked;
      item.behavior = select.value;
      item.color = colorInput.value;
      engine.setProgram(program);
      persist();
      render();
    }), button("Taste entfernen", () => {
      page.items = page.items.filter(entry => entry !== item);
      for (const frameItem of page.items) if (frameItem.kind === "frame") frameItem.members = frameItem.members.filter(member => member !== item.id);
      if (!program.pages.some(other => other.items.some(entry => entry.cue === item.cue))) delete program.cues[item.cue];
      selectedButton = null;
      engine.setProgram(program);
      persist();
      render();
    }));
    panel.append(form, actions);
    return panel;
  }

  // Preset Palette
  function palettePanel() {
    const wrap = el("div", "", "lk-palette");
    const head = el("div", "", "lk-pages");
    head.append(el("b", "Preset-Palette"), el("span", "", "lk-spacer"), button("Alle Presets aus", () => {
      for (const node of flatten(program.palette)) { engine.setPreset(node.id, false); engine.setSequence(node.id, false); }
      render();
    }, "", "close"));
    wrap.append(head);
    if (!program.palette.length) wrap.append(el("p", "Noch keine Presets. Stelle Geräte in der Design-Ansicht ein und speichere sie als Preset.", "lk-empty"));
    wrap.append(tree(program.palette));
    return wrap;
  }
  function flatten(nodes) { return nodes.flatMap(node => node.kind === "group" ? flatten(node.children) : [node]); }
  function tree(nodes) {
    const list = el("ul", "", "lk-tree");
    for (const node of nodes) {
      const li = el("li");
      if (node.kind === "group") {
        const details = el("details");
        details.open = true;
        const summary = el("summary", node.name);
        if (node.exclusive) summary.append(el("small", "nur eines aktiv", "lk-badge"));
        details.append(summary, tree(node.children));
        li.append(details);
      } else {
        const item = node.kind === "preset" ? program.presets[node.id] : program.sequences[node.id];
        const active = node.kind === "preset" ? engine.presetActive(node.id) : engine.sequenceActive(node.id);
        const entry = button(item?.name ?? "fehlt", () => {
          if (node.kind === "preset") engine.togglePreset(node.id); else engine.toggleSequence(node.id);
          render();
        }, "lk-preset", node.kind === "sequence" ? "play" : "faders");
        entry.setAttribute("aria-pressed", String(active));
        const fixtures = node.kind === "preset" ? Object.keys(item?.fixtures ?? {}).length : item?.steps.length;
        const features = node.kind === "preset" ? [...new Set(Object.values(item?.fixtures ?? {}).flatMap(entry_ => entry_.features))]
          .map(feature => feature.startsWith("custom--") ? "Funktion" : {Intensity: "Dimmer", Color: "Farbe", PanTilt: "Position", Shutter: "Shutter", Speed: "Tempo"}[feature] ?? feature) : [];
        entry.append(el("small", node.kind === "preset" ? `${fixtures} Geräte · ${[...new Set(features)].join(", ")}${item?.effects?.length ? " · Effekt" : ""}` : `${fixtures} Schritte`));
        li.append(entry);
      }
      list.append(li);
    }
    return list;
  }

  // Design view
  function designPanel() {
    const wrap = el("div", "", "lk-design");
    const preview = el("div", "", "lk-preview");
    preview.style.aspectRatio = `${program.stage.width || 800} / ${program.stage.height || 600}`;
    const fixtures = getState().fixtures;
    for (const [uuid, info] of Object.entries(program.fixtures)) {
      const fixture = fixtures.find(item => item.id === info.fixture);
      if (!fixture) continue;
      const node = button("", event => {
        if (!event.shiftKey && !event.metaKey && !event.ctrlKey) selection = new Set();
        if (selection.has(uuid)) selection.delete(uuid); else selection.add(uuid);
        render();
      }, "lk-fixture");
      node.dataset.uuid = uuid;
      node.append(el("i", "", "lk-beam"), el("span", fixture.shortName || fixture.name));
      node.setAttribute("aria-label", fixture.name);
      node.setAttribute("aria-pressed", String(selection.has(uuid)));
      Object.assign(node.style, {left: `${fixture.x}%`, top: `${fixture.y}%`});
      preview.append(node);
    }
    const inspector = el("aside", "", "lk-inspector");
    if (!selection.size) inspector.append(el("p", "Wähle Geräte in der Vorschau aus. Mit Umschalt-Taste wählst du mehrere."));
    else {
      const uuids = [...selection];
      const maps = uuids.map(uuid => program.fixtures[uuid]?.map ?? {});
      const first = engine.preview().values[uuids[0]] ?? {};
      inspector.append(el("h3", `${uuids.length} ${uuids.length === 1 ? "Gerät" : "Geräte"}`));
      const apply = (feature, data) => { for (const uuid of uuids) engine.override(uuid, feature, data); };
      if (maps.some(map => map.intensity || Object.keys(map.color ?? {}).length)) {
        inspector.append(slider("Dimmer", first.intensity ?? 0, 0, 1, .01, value => apply("Intensity", {intensity: value})));
      }
      if (maps.some(map => map.color?.red)) {
        const label = el("label", "Farbe", "lk-color");
        const picker = Object.assign(document.createElement("input"), {type: "color", value: hex(first.color ?? [1, 1, 1])});
        picker.addEventListener("input", () => apply("Color", {color: rgb(picker.value)}));
        label.append(picker);
        const swatches = el("div", "", "lk-swatches");
        for (const [name, color] of [["Weiß", "#ffffff"], ["Warm", "#ffc890"], ["Rot", "#ff0000"], ["Orange", "#ff7a00"], ["Gelb", "#ffd400"], ["Grün", "#00ff40"], ["Cyan", "#00e5ff"], ["Blau", "#0040ff"], ["Violett", "#8a00ff"], ["Magenta", "#ff00c8"]]) {
          const swatch = button("", () => { picker.value = color; apply("Color", {color: rgb(color)}); }, "lk-swatch");
          swatch.style.background = color;
          swatch.setAttribute("aria-label", localize(name));
          swatch.title = localize(name);
          swatches.append(swatch);
        }
        inspector.append(label, swatches);
      }
      if (maps.some(map => map.pan && map.tilt)) {
        const degrees = value => `${Math.round(value * 180 / Math.PI)}°`;
        inspector.append(slider("Pan", first.pan ?? 0, -Math.PI * 1.5, Math.PI * 1.5, .01, value => apply("PanTilt", {pan: value, tilt: engine.preview().values[uuids[0]]?.tilt ?? Math.PI / 2}), degrees),
          slider("Tilt", first.tilt ?? Math.PI / 2, -Math.PI, Math.PI, .01, value => apply("PanTilt", {tilt: value, pan: engine.preview().values[uuids[0]]?.pan ?? 0}), degrees));
        const mounting = el("label", "Montage", "lk-select");
        const select = document.createElement("select");
        for (const [value, label] of [["standing", "stehend"], ["hanging", "hängend"]]) select.add(new Option(localize(label), value));
        const info = program.fixtures[uuids[0]];
        select.value = info.tiltZero < 0 ? "hanging" : "standing";
        select.addEventListener("change", () => {
          for (const uuid of uuids) program.fixtures[uuid].tiltZero = select.value === "hanging" ? -Math.PI / 2 : Math.PI / 2;
          engine.setProgram(program);
          persist();
        });
        const invert = el("label", "Pan umkehren", "lk-check");
        const invertInput = Object.assign(document.createElement("input"), {type: "checkbox", checked: info.invertPan === true});
        invertInput.addEventListener("change", () => { for (const uuid of uuids) program.fixtures[uuid].invertPan = invertInput.checked; engine.setProgram(program); persist(); });
        invert.prepend(invertInput);
        mounting.append(select);
        inspector.append(mounting, invert);
      }
      const custom = Object.entries(maps[0].custom ?? {});
      for (const [key, target] of custom) {
        const mode = profileMode(getState().fixtures.find(item => item.id === program.fixtures[uuids[0]].fixture));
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
        inspector.append(label);
      }
      const actions = el("div", "", "lk-actions");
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
      }, "", "save"), button("Überschreibungen löschen", () => { for (const uuid of uuids) engine.clearOverrides(uuid); render(); }, "", "close"));
      inspector.append(actions);
    }
    wrap.append(preview, inspector);
    return wrap;
  }

  /** Turns current Design overrides into a preset; returns its id. */
  function storeOverrides(name, only) {
    const overrides = engine.overrides();
    const fixtures = {};
    for (const [uuid, entry] of overrides) {
      if (only && !only.includes(uuid)) continue;
      fixtures[uuid] = structuredClone(entry.data);
    }
    if (!Object.keys(fixtures).length) return null;
    const id = uid();
    program.presets[id] = {name, fixtures, effects: []};
    engine.setProgram(program);
    return id;
  }

  // Beat and status
  function renderBeat() {
    bpmLabel.textContent = `${engine.bpm.toFixed(engine.bpm % 1 ? 1 : 0)} BPM`;
  }

  function render() {
    for (const [key, node] of Object.entries(tabButtons)) node.setAttribute("aria-selected", String(key === tab));
    blindButton.setAttribute("aria-pressed", String(engine.blind));
    cancelBlind.hidden = !engine.blind;
    freezeButton.setAttribute("aria-pressed", String(engine.frozen));
    liveButton.setAttribute("aria-pressed", String(live));
    liveButton.textContent = localize(live ? "DMX-Ausgabe aktiv" : "Auf DMX ausgeben");
    reportButton.hidden = !lastReport && !program.source;
    renderBeat();
    body.replaceChildren(tab === "live" ? livePage() : tab === "palette" ? palettePanel() : tab === "design" ? designPanel() : control.panel());
    footer.textContent = localize(engine.blind ? "Blind-Modus: Änderungen erscheinen nur in der Vorschau, die Bühne bleibt unverändert." :
      engine.frozen ? "Ausgabe eingefroren." : live ? "Lightkey steuert die Geräte über die DMX-Ausgabe." : "Vorschau – die Lightkey-Cues werden erst mit „Auf DMX ausgeben“ gesendet.");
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
    for (const node of body.querySelectorAll(".lk-fixture")) {
      const state = result.values[node.dataset.uuid] ?? {};
      const color = state.color ?? [1, 1, 1];
      const beam = node.querySelector(".lk-beam");
      beam.style.background = hex(color);
      beam.style.opacity = String(.08 + .92 * (state.intensity ?? 0) * engine.master);
    }
    for (const node of body.querySelectorAll(".lk-cuelist li")) node.removeAttribute("data-live");
  }

  render();
  animate();
  engine.startup();
  control.reload();

  return {
    refresh: render,
    reload(next) {
      program = normalizeLightkey(next) ?? emptyProgram();
      engine.setProgram(program);
      engine.setBpm(program.settings.bpm ?? 120);
      control.reload();
      render();
    },
    /** Lights for the DMX output while Lightkey output is switched on; null otherwise. */
    liveLights(fixtures) {
      if (!live) return null;
      if (!liveAllowed()) { live = false; render(); return null; }
      return engine.lights(engine.output(), fixtures, profileMode);
    },
    stop() { live = false; render(); },
    get live() { return live; },
    engine,
    destroy() { cancelAnimationFrame(frame); control.destroy(); }
  };
}
