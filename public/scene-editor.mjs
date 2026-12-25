import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {attachFixtureIcon, attachIcon} from "./icons.mjs";
import {fixtureTypes} from "./profile-model.mjs";
import {button, el, field, hex, iconButton, named, read, rgb, slider, uid} from "./lightkey-ui.mjs";
import {colorWheel, positionPad} from "./lightkey-controls.mjs";
import {curveNames, effectTemplates, fanValues, newEffect} from "./lightkey-effects.mjs";
import {newCue} from "./desk-convert.mjs";
import {capturePreset} from "./desk-edit.mjs";
import {clearValues, needOwnPreset, ownPreset, setValue, usageOf} from "./scene-board.mjs";
import {createPaletteEditor} from "./lightkey-palette.mjs";
import {createPreview} from "./stage-picture.mjs";

/* Editor for one scene or one building block: choose fixtures on the left, set their light on the right.
   It works with a draft of the project. The stage only shows it when "Auf der Bühne zeigen" is switched on. */

const colorNames = [["Weiß", "#ffffff"], ["Warm", "#ffc890"], ["Rot", "#ff0000"], ["Orange", "#ff7a00"], ["Gelb", "#ffd400"], ["Grün", "#00ff40"], ["Cyan", "#00e5ff"], ["Blau", "#0040ff"], ["Violett", "#8a00ff"], ["Magenta", "#ff00c8"]];
const effectName = type => effectTemplates.find(item => item.type === type)?.name ?? "Effekt";
const typeOf = fixture => fixture?.definition?.type || (fixture?.profile === "moving" ? "moving-head" : fixture?.profile === "dimmer" ? "dimmer" : fixture?.profileRef ? "" : "led-par");

/** Approximate colour of white light at a colour temperature in kelvin. */
function temperature(kelvin) {
  const t = kelvin / 100, limit = value => Math.min(1, Math.max(0, value / 255));
  return [t <= 66 ? 1 : limit(329.7 * (t - 60) ** -.1332), limit(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755), t >= 66 ? 1 : t <= 19 ? 0 : limit(138.52 * Math.log(t - 10) - 305.04)];
}

/** store(change) applies a finished edit to the project; groups() lists the groups of the shown page as [id, name]. */
export function createSceneEditor({engine, getProgram, getFixtures, getObjects, fixtureOf, cellsOf, profileMode, status, isLive, isLocked, groups, groupOf, store, saveSettings, saveFixtures, render, onOpen, dialog}) {
  let open = null; // {kind, id, item, group, isNew, draft, first, selection, cell, view, tab}
  const draft = () => open.draft;
  const scene = () => draft().cues[open.id];
  const nameOf = uuid => fixtureOf(uuid)?.name ?? draft().fixtures[uuid]?.name ?? "?";
  /** The preset the controls write to; made when the first value is set. */
  const target = () => draft().presets[open.kind === "block" ? open.id : needOwnPreset(draft(), open.id)];
  const present = () => draft().presets[open.kind === "block" ? open.id : ownPreset(draft(), open.id)] ?? null;
  const content = () => JSON.stringify(open.kind === "block" ? draft().presets[open.id] : [scene(), present(), open.item, open.group]);
  const dirty = () => open && content() !== open.first;
  const chosen = () => [...open.selection].filter(uuid => draft().fixtures[uuid]);

  const node = el("div", "", "sz-editor");
  const left = el("section", "", "sz-devices"), right = el("aside", "", "sz-panel");
  left.setAttribute("aria-label", localize("Geräte"));
  right.setAttribute("aria-label", localize("Licht einstellen"));
  node.append(left, right);
  let cards = [];
  const preview = createPreview({getProgram: () => open?.draft ?? getProgram(), getFixtures, getObjects, cellsOf, selection: () => open?.selection ?? new Set(), select: next => choose(next), selectable: () => true, onOpen: () => {}});
  // The effect form of the building blocks, working on the draft.
  const effects = createPaletteEditor({getProgram: () => open.draft, engine, persist() {}, render: () => drawPanel(), status, getSelection: chosen, fixtureName: nameOf,
    fixturePosition: uuid => { const fixture = fixtureOf(uuid); return {x: fixture?.x ?? 0, y: fixture?.y ?? 0}; }, cellsOf, isLocked, dialog});

  function choose(next) {
    open.selection = next;
    open.cell = "all";
    if (next.size) open.tab = "light";
    effects.reset();
    markCards();
    drawPanel();
  }

  /* ---------- opening and closing ---------- */

  function begin(state) {
    if (open || isLocked()) return false;
    const copy = structuredClone(getProgram());
    open = {draft: copy, selection: new Set(), cell: "all", view: "list", tab: "light", isNew: false, item: null, group: "", ...state(copy)};
    engine.openDraft(copy);
    if (open.kind === "block") engine.setPreset(open.id, true); else engine.setCue(open.id, true, {fade: 0, force: true});
    open.first = content();
    effects.reset();
    drawDevices();
    drawPanel();
    onOpen();
    return true;
  }
  const openScene = item => begin(() => ({kind: "scene", id: item.cue, item: {id: item.id, kind: item.kind, color: item.color ?? null, behavior: item.behavior ?? "toggle"}, group: groupOf(item)}));
  const newScene = ({name = localize("Neue Szene"), group = "", fixtures = []} = {}) => begin(copy => {
    const id = uid();
    copy.cues[id] = newCue(name, null, {fade: 1});
    return {kind: "scene", id, isNew: true, item: {id: null, kind: "button", color: null, behavior: "toggle"}, group, selection: new Set(fixtures)};
  });
  const openBlock = id => begin(copy => {
    if (id) return {kind: "block", id};
    const created = uid();
    copy.presets[created] = {name: localize("Neuer Baustein"), fixtures: {}, effects: []};
    return {kind: "block", id: created, isNew: true};
  });

  function end(result) {
    const done = open;
    open = null;
    engine.closeDraft(getProgram());
    if (result) store(done);
    render();
  }
  /** Saves; quiet: without a hint, used when the program is locked meanwhile. */
  function save(quiet = false) {
    if (!open) return true;
    const item = open.kind === "block" ? draft().presets[open.id] : scene();
    item.name = item.name.trim().slice(0, 60) || localize(open.kind === "block" ? "Neuer Baustein" : "Neue Szene");
    const empty = open.kind === "block" ? !Object.keys(item.fixtures).length && !item.effects?.length : !item.items.length;
    if (open.isNew && empty) {
      if (!quiet) { status("Stelle zuerst mindestens ein Gerät ein.", "warning"); return false; }
      end(false);
      return true;
    }
    const own = open.kind === "scene" && ownPreset(draft(), open.id);
    // Values of its own carry the name of the scene, so they are easy to recognise among the building blocks.
    if (own && usageOf(getProgram(), own) < 2) draft().presets[own].name = item.name;
    const {name} = item, kind = open.kind;
    end(true);
    if (!quiet) status(kind === "block" ? `Baustein „${name}“ gespeichert.` : `Szene „${name}“ gespeichert.`);
    return true;
  }
  async function cancel() {
    if (!open) return true;
    if (dirty() && !await ask(localize("Die Änderungen verwerfen?"))) return false;
    if (open) end(false);
    return true;
  }

  /** Name and buttons for the bar at the top. */
  function bar() {
    const item = open.kind === "block" ? draft().presets[open.id] : scene();
    const name = Object.assign(document.createElement("input"), {type: "text", value: item.name, maxLength: 60});
    name.className = "sz-name";
    name.setAttribute("aria-label", localize(open.kind === "block" ? "Name des Bausteins" : "Name der Szene"));
    name.addEventListener("input", () => { item.name = name.value; });
    name.addEventListener("keydown", event => { if (event.key === "Enter") name.blur(); });
    const show = field("Auf der Bühne zeigen", "checkbox", open.onStage === true);
    show.input.setAttribute("role", "switch");
    show.input.disabled = !isLive();
    show.wrap.classList.add("sz-switch");
    show.wrap.title = localize(isLive() ? "Aus: Du arbeitest nur in der Vorschau, die Bühne bleibt unverändert." : "Geht, sobald die DMX-Ausgabe läuft.");
    show.input.addEventListener("change", () => { open.onStage = show.input.checked; engine.draftOnStage(open.onStage); render(); });
    if (open.isNew && !open.named) { open.named = true; queueMicrotask(() => { name.focus(); name.select(); }); }
    return [name, el("span", "", "sz-space"), show.wrap, button("Abbrechen", () => void cancel()), button("Speichern", () => save(), "lk-primary", "check")];
  }

  /* ---------- fixtures ---------- */

  function drawDevices() {
    const list = Object.keys(draft().fixtures).map(uuid => ({uuid, fixture: fixtureOf(uuid)})).filter(item => item.fixture);
    const head = el("div", "", "sz-devices-head");
    const views = el("div", "", "pgb-segmented");
    views.setAttribute("role", "group");
    views.setAttribute("aria-label", localize("Ansicht der Geräte"));
    for (const [key, label] of [["list", "Nach Art"], ["stage", "Auf dem Plan"]]) {
      const option = button(label, () => { open.view = key; drawDevices(); });
      option.setAttribute("aria-pressed", String(open.view === key));
      views.append(option);
    }
    head.append(views, button("Alle wählen", () => choose(new Set(list.map(item => item.uuid)))), button("Auswahl aufheben", () => choose(new Set())), el("span", "", "sz-space"),
      button("Licht der Bühne übernehmen", () => takeStage(), "", "copy"));
    cards = [];
    if (!list.length) return left.replaceChildren(head, el("p", "Noch keine Geräte. Trage sie zuerst im Patch ein.", "lk-hint"));
    if (open.view === "stage") {
      left.replaceChildren(head, preview.node);
      preview.refresh();
      preview.layout();
      return;
    }
    const sets = new Map();
    for (const item of list) { const type = typeOf(item.fixture); if (!sets.has(type)) sets.set(type, []); sets.get(type).push(item); }
    const scroll = el("div", "", "sz-device-scroll");
    // Groups from the patch choose their fixtures with one click.
    const patchGroups = new Map();
    for (const {uuid, fixture} of list) for (const name of fixture.groups ?? []) { if (!patchGroups.has(name)) patchGroups.set(name, []); patchGroups.get(name).push(uuid); }
    if (patchGroups.size) {
      const row = el("div", "", "sz-chips");
      for (const [name, uuids] of patchGroups) { const chip = button("", () => choose(new Set(uuids)), "sz-chip"); chip.append(named("span", name), el("small", String(uuids.length))); row.append(chip); }
      scroll.append(row);
    }
    for (const [type, items] of sets) {
      const box = el("section", "", "sz-device-type"), title = el("header"), uuids = items.map(item => item.uuid);
      title.append(el("h3", fixtureTypes.find(entry => entry.id === type)?.name ?? "Weitere Geräte"), button(items.length === 1 ? "Wählen" : `Alle ${items.length} wählen`, event => {
        choose(new Set([...(event.shiftKey || event.metaKey || event.ctrlKey ? open.selection : []), ...uuids]));
      }, "sz-link"));
      const grid = el("div", "", "sz-device-grid");
      for (const {uuid, fixture} of items) {
        const card = button("", event => {
          // Clicking adds and removes; there is no need for a second key.
          const next = new Set(open.selection);
          if (event.shiftKey && cards.length) {
            const order = cards.map(item => item.uuid), last = order.indexOf([...open.selection].at(-1)), here = order.indexOf(uuid);
            for (const id of order.slice(Math.min(last < 0 ? here : last, here), Math.max(last, here) + 1)) next.add(id);
          } else if (next.has(uuid)) next.delete(uuid); else next.add(uuid);
          choose(next);
        }, "sz-device");
        const light = el("i", "", "sz-device-light"), number = el("b", "", "sz-device-number"), level = el("small");
        attachFixtureIcon(light, type);
        const text = el("span");
        text.append(named("strong", fixture.shortName || fixture.name), level);
        card.append(light, text, number);
        card.title = fixture.name;
        card.setAttribute("aria-label", fixture.name);
        card.dataset.uuid = uuid;
        cards.push({uuid, node: card, light, level, number});
        grid.append(card);
      }
      box.append(title, grid);
      scroll.append(box);
    }
    left.replaceChildren(head, scroll);
    markCards();
  }
  function markCards() {
    const order = [...open.selection];
    for (const item of cards) {
      const at = order.indexOf(item.uuid);
      item.node.setAttribute("aria-pressed", String(at >= 0));
      item.number.textContent = at >= 0 && order.length > 1 ? String(at + 1) : "";
    }
    if (open.view === "stage") preview.refresh();
  }
  function takeStage() {
    const fixtures = capturePreset(draft(), engine.onStage(() => engine.preview().values));
    if (!Object.keys(fixtures).length) return status("Auf der Bühne leuchtet gerade kein Gerät.", "warning");
    Object.assign(target().fixtures, fixtures);
    status(`Licht von ${Object.keys(fixtures).length} Geräten übernommen. Laufende Effekte sind als Momentaufnahme enthalten.`);
    drawPanel();
  }

  /* ---------- light and settings ---------- */

  function drawPanel() {
    const scroll = right.lastElementChild?.scrollTop ?? 0;
    const tabs = el("div", "", "pgb-segmented");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", localize("Bereich"));
    const options = open.kind === "block" ? [["light", "Licht"]] : [["light", "Licht"], ["scene", "Szene"]];
    for (const [key, label] of options) {
      const option = button(label, () => { open.tab = key; drawPanel(); });
      option.setAttribute("aria-pressed", String(open.tab === key));
      tabs.append(option);
    }
    const body = el("div", "", "sz-panel-body");
    if (effects.selected?.kind === "effect") body.append(effects.editor());
    else if (open.tab === "scene") body.append(sceneForm(), blockList());
    else lightForm(body);
    right.replaceChildren(...(options.length > 1 ? [tabs] : []), body);
    body.scrollTop = scroll;
  }

  function section(title, icon) {
    const box = el("section", "", "sz-section"), head = el("h3", title);
    attachIcon(head, icon);
    box.append(head);
    return box;
  }

  function lightForm(body) {
    const uuids = chosen();
    if (!uuids.length) {
      body.append(el("p", "Wähle links die Geräte, die leuchten sollen. Danach stellst du hier Helligkeit, Farbe, Position und Effekte ein.", "sz-empty"));
      if (present()?.effects?.length) body.append(effectList());
      return;
    }
    const info = uuid => draft().fixtures[uuid] ?? {}, maps = uuids.map(uuid => info(uuid).map ?? {});
    const values = engine.preview().values, first = values[uuids[0]] ?? {}, maxCells = Math.max(...uuids.map(cellsOf));
    if (open.cell !== "all" && open.cell >= maxCells) open.cell = "all";
    const pixel = open.cell === "all" ? null : open.cell, stored = present()?.fixtures[uuids[0]]?.segments ?? [];
    // Values of the scene itself count; an effect would make the sliders show a passing moment.
    const shown = {...(pixel === null ? first : first.cells?.[pixel] ?? first), ...stored[0], ...(pixel === null ? null : stored[pixel])};
    const write = (feature, data, only = uuids, cell = ["Intensity", "Color"].includes(feature) ? pixel : null) => { const preset = target(); for (const uuid of only) setValue(preset, uuid, feature, data, cell); };
    const head = el("header", "", "sz-chosen"), uses = uuids.some(uuid => present()?.fixtures[uuid]);
    head.append(uuids.length === 1 ? named("b", nameOf(uuids[0])) : el("b", `${uuids.length} Geräte`));
    if (uses) head.append(button("Aus der Szene nehmen", () => { clearValues(target(), uuids); drawPanel(); }, "sz-link"));
    body.append(head);
    if (maxCells > 1) {
      const choice = field("Pixel", "select", String(open.cell), {choices: [["all", "Alle Pixel gemeinsam"], ...Array.from({length: maxCells}, (_, index) => [String(index), `Pixel ${index + 1}`])]});
      choice.input.addEventListener("change", () => { open.cell = choice.input.value === "all" ? "all" : Number(choice.input.value); drawPanel(); });
      body.append(choice.wrap);
    }
    const hasColor = maps.some(map => map.color?.red) || uuids.some(uuid => cellsOf(uuid) > 1);
    if (maps.some(map => map.intensity || Object.keys(map.color ?? {}).length) || maxCells > 1) {
      const box = section("Helligkeit", "sun"), control = slider("Helligkeit", shown.intensity ?? 0, 0, 1, .01, value => write("Intensity", {intensity: value}));
      control.classList.add("sz-wide");
      const steps = el("div", "", "sz-steps");
      for (const value of [0, .25, .5, .75, 1]) steps.append(button(`${value * 100} %`, () => { const input = control.querySelector("input"); input.value = String(value); input.dispatchEvent(new Event("input")); }));
      box.append(control, steps);
      body.append(box);
    }
    if (hasColor) body.append(colorForm(shown, first, maps, write));
    if (maps.some(map => map.pan && map.tilt)) body.append(positionForm(uuids, first, write));
    if (maps.some(map => map.zoom || map.shutter)) body.append(beamForm(uuids, first, maps, write));
    const functions = functionForm(uuids, first, maps, write);
    if (functions) body.append(functions);
    body.append(effectList(uuids));
    if (uuids.length > 1 || maxCells > 1) body.append(fanForm(uuids, {color: hasColor, movers: maps.some(map => map.pan && map.tilt), write}));
  }

  function colorForm(shown, first, maps, write) {
    const box = section("Farbe", "palette"), start = shown.color ?? [1, 1, 1];
    // A colour on a dark lamp would not be visible, so it comes on with the first colour.
    const pick = color => { if (!((engine.preview().values[chosen()[0]]?.intensity ?? 0) > 0)) { write("Intensity", {intensity: 1}); queueMicrotask(drawPanel); } write("Color", {color}); };
    const picker = Object.assign(document.createElement("input"), {type: "color", value: hex(start)});
    const wheel = colorWheel(start, color => { picker.value = hex(color); pick(color); });
    const choose = color => { picker.value = color; wheel.set(rgb(color)); pick(rgb(color)); };
    picker.addEventListener("input", () => { wheel.set(rgb(picker.value)); pick(rgb(picker.value)); });
    const swatches = el("div", "", "sz-swatches");
    for (const [name, color] of colorNames) {
      const swatch = button("", () => choose(color), "lk-swatch");
      swatch.style.background = color;
      swatch.setAttribute("aria-label", localize(name));
      swatch.title = localize(name);
      swatches.append(swatch);
    }
    box.append(swatches);
    const more = el("details", "", "sz-more");
    more.open = open.colorOpen === true;
    more.addEventListener("toggle", () => { if (open) open.colorOpen = more.open; });
    const custom = el("label", "Farbwert", "lk-check");
    custom.prepend(picker);
    more.append(el("summary", "Eigene Farbe mischen"), wheel.node, custom);
    // Own colours are kept in the project, not in the scene.
    const favorites = el("div", "", "sz-swatches"), stored = getProgram().settings.colorFavorites ?? [];
    stored.forEach((color, index) => {
      if (!color) return;
      const swatch = button("", () => choose(color), "lk-swatch");
      swatch.style.background = color;
      swatch.setAttribute("aria-label", `${localize("Gemerkte Farbe")} ${color}`);
      swatch.title = localize("Klicken: verwenden · Rechtsklick: entfernen");
      swatch.addEventListener("contextmenu", event => { event.preventDefault(); keep(stored.filter((_, at) => at !== index)); });
      favorites.append(swatch);
    });
    const keep = list => { saveSettings({colorFavorites: list.filter(Boolean).slice(-40)}); drawPanel(); };
    favorites.append(button("Farbe merken", () => keep([...stored.filter(color => color !== picker.value), picker.value]), "sz-link"));
    more.append(favorites, slider("Farbtemperatur", 4500, 2000, 9000, 100, value => { const color = temperature(value); picker.value = hex(color); pick(color); }, value => `${value} K`));
    if (maps.some(map => map.color?.white)) more.append(slider("Weißanteil", first.white ?? 0, 0, 1, .01, value => write("Color", {white: value})));
    box.append(more);
    return box;
  }

  function positionForm(uuids, first, write) {
    const box = section("Position", "move"), now = () => engine.preview().values[uuids[0]] ?? {}, half = Math.PI / 2;
    const movers = uuids.filter(uuid => draft().fixtures[uuid].map?.pan && draft().fixtures[uuid].map?.tilt);
    const move = data => write("PanTilt", {pan: now().pan ?? 0, tilt: now().tilt ?? half, ...data}, movers);
    box.append(positionPad({pan: first.pan ?? 0, tilt: first.tilt ?? half, onMove: ({pan, tilt}) => move({pan, tilt})}));
    const degrees = value => `${Math.round(value * 180 / Math.PI)}°`, fine = el("details", "", "sz-more");
    fine.append(el("summary", "Fein einstellen"), slider("Pan", first.pan ?? 0, -Math.PI * 1.5, Math.PI * 1.5, .01, pan => move({pan}), degrees), slider("Tilt", first.tilt ?? half, -Math.PI, Math.PI, .01, tilt => move({tilt}), degrees));
    // How a head hangs belongs to the fixture and applies to every scene.
    const info = draft().fixtures[movers[0]], mounting = field("Montage", "select", info.tiltZero < 0 ? "hanging" : "standing", {choices: [["standing", "stehend"], ["hanging", "hängend"]]});
    mounting.input.addEventListener("change", () => saveFixtures(movers, {tiltZero: mounting.input.value === "hanging" ? -half : half}, draft()));
    const invert = field("Pan umkehren", "checkbox", info.invertPan === true);
    invert.input.addEventListener("change", () => saveFixtures(movers, {invertPan: invert.input.checked}, draft()));
    fine.append(mounting.wrap, invert.wrap, el("p", "Montage und Umkehren gelten für das Gerät in allen Szenen.", "lk-hint"));
    box.append(fine);
    return box;
  }

  function beamForm(uuids, first, maps, write) {
    const box = section("Strahl", "bulb");
    const zoomed = uuids.filter(uuid => draft().fixtures[uuid].map?.zoom), shutters = uuids.filter(uuid => draft().fixtures[uuid].map?.shutter);
    if (zoomed.length) box.append(slider("Zoom", first.zoom ?? 0, 0, 1, .01, zoom => write("Zoom", {zoom}, zoomed)));
    const modes = new Set(maps.flatMap(map => Object.keys(map.shutter?.modes ?? {})));
    const names = {"0": "Geschlossen", "1": "Offen", "2": "Strobe"}, offered = ["1", "0", "2"].filter(mode => modes.has(mode));
    if (offered.some(mode => mode !== "1")) {
      const flashing = first.shutter === 2 && first.strobe > 0, current = String(first.shutter === 2 && !flashing ? 1 : first.shutter ?? 1);
      const shutter = field("Shutter", "select", offered.includes(current) ? current : "", {choices: [...(offered.includes("1") ? [] : [["", "Dauerlicht"]]), ...offered.map(mode => [mode, names[mode]])]});
      shutter.input.addEventListener("change", () => { write("Shutter", {shutter: Number(shutter.input.value || 1), ...(shutter.input.value === "2" ? {strobe: first.strobe || 5} : {})}, shutters); drawPanel(); });
      box.append(shutter.wrap);
      if (flashing) box.append(slider("Strobe-Tempo", first.strobe, 1, 20, .5, strobe => write("Shutter", {shutter: 2, strobe}, shutters), value => `${value}`), el("p", "Blitzlicht kann Anfälle auslösen. Kündige es vorher an.", "lk-hint"));
    }
    return box.children.length > 1 ? box : el("span");
  }

  /** Functions from the fixture profile, for example gobos or macros of the chosen fixture. */
  function functionForm(uuids, first, maps, write) {
    const box = section("Funktionen", "settings");
    const mode = profileMode(fixtureOf(uuids[0]));
    for (const [key, info] of Object.entries(maps[0].custom ?? {})) {
      const channel = mode?.channels.find(item => item.id === info.channel), able = uuids.filter(uuid => draft().fixtures[uuid].map?.custom?.[key]);
      const label = el("label", channel?.name ?? "Funktion", "lk-field"), select = document.createElement("select");
      info.settings.forEach((range, index) => select.add(new Option(channel?.ranges?.find(item => item.min === range[0])?.name ?? `${range[0]}–${range[1]}`, String(index))));
      const level = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 1, step: .01, value: first.custom?.[key]?.[1] ?? 0});
      if (first.custom?.[key]) select.value = String(first.custom[key][0]);
      const update = () => write(key, {value: [Number(select.value), level.valueAsNumber]}, able);
      select.addEventListener("change", update);
      level.addEventListener("input", update);
      label.append(select, level);
      box.append(label);
    }
    if (first.custom?.["custom--shutter"]) {
      const kept = first.custom["custom--shutter"][1], shutter = field("Shutter", "select", String(first.custom["custom--shutter"][0]), {choices: [["0", "Offen"], ["1", "Wie in der bisherigen Szene"]]});
      shutter.input.addEventListener("change", () => write("custom--shutter", {value: shutter.input.value === "0" ? [0, 0] : [1, kept]}));
      box.append(shutter.wrap);
    }
    return box.children.length > 1 ? box : null;
  }

  function effectList(uuids = []) {
    const box = section("Effekte", "effect"), preset = present();
    (preset?.effects ?? []).forEach((effect, index) => {
      const row = el("div", "", "sz-row"), own = effect.engine === "pgb";
      row.append(el("span", `${localize(own ? effectName(effect.type) : "Übernommener Effekt")} · ${effect.fixtures.length} ${localize(effect.fixtures.length === 1 ? "Gerät" : "Geräte")}`));
      if (own) row.append(button("Einstellen", () => { effects.select({kind: "effect", id: open.kind === "block" ? open.id : ownPreset(draft(), open.id), index}); drawPanel(); }));
      row.append(iconButton("Effekt entfernen", "trash", () => { preset.effects.splice(index, 1); drawPanel(); }));
      box.append(row);
    });
    if (uuids.length) {
      const type = field("Neuer Effekt", "select", "", {choices: [["", "Effekt wählen …"], ...effectTemplates.map(item => [item.type, item.name])]});
      type.input.addEventListener("change", () => {
        if (!type.input.value) return;
        const own = target(), now = engine.preview().values, dark = uuids.filter(uuid => !((now[uuid]?.intensity ?? 0) > 0));
        own.effects ??= [];
        own.effects.push(newEffect(type.input.value, uuids, {pixels: uuids.some(uuid => cellsOf(uuid) > 1)}));
        // An effect needs light to be seen.
        for (const uuid of dark) setValue(own, uuid, "Intensity", {intensity: 1});
        effects.select({kind: "effect", id: open.kind === "block" ? open.id : ownPreset(draft(), open.id), index: own.effects.length - 1});
        drawPanel();
      });
      box.append(type.wrap);
    }
    return box;
  }

  /** Spreads dimmer, colour, pan or tilt over the ordered selection or its pixels. */
  function fanForm(uuids, {color, movers, write}) {
    const box = el("details", "", "sz-section sz-more");
    box.open = open.fanOpen === true;
    box.addEventListener("toggle", () => { if (open) open.fanOpen = box.open; });
    box.append(el("summary", "Verlauf über mehrere Geräte"));
    const pixels = uuids.some(uuid => cellsOf(uuid) > 1);
    const over = field("Über", "select", pixels ? "pixels" : "fixtures", {choices: [["fixtures", "Geräte (Auswahlreihenfolge)"], ...(pixels ? [["pixels", "Einzelne Pixel"]] : [])]});
    const shape = field("Verlauf", "select", "linear", {choices: [["linear", "Von Rand zu Rand"], ["mirror", "Von der Mitte nach außen"]]});
    box.append(over.wrap, shape.wrap);
    const units = () => over.input.value === "pixels" ? uuids.flatMap(uuid => Array.from({length: cellsOf(uuid)}, (_, index) => ({uuid, cell: cellsOf(uuid) > 1 ? index : null}))) : uuids.map(uuid => ({uuid, cell: null}));
    const row = (label, inputs, run) => { const line = el("div", "", "lk-fan-row"); line.append(el("span", label), ...inputs.map(item => item.wrap), button("Anwenden", run)); box.append(line); };
    const from = field("von %", "number", 100, {min: 0, max: 100, step: 1}), to = field("bis %", "number", 0, {min: 0, max: 100, step: 1});
    row("Helligkeit", [from, to], () => {
      const list = units(), values = fanValues(list.length, (read(from.input) || 0) / 100, (read(to.input) || 0) / 100, shape.input.value);
      list.forEach((unit, index) => write("Intensity", {intensity: Math.min(1, Math.max(0, values[index]))}, [unit.uuid], unit.cell));
    });
    if (color) {
      const start = field("von", "color", "#ff0000"), finish = field("bis", "color", "#0040ff");
      row("Farbe", [start, finish], () => {
        const list = units(), values = fanValues(list.length, rgb(start.input.value), rgb(finish.input.value), shape.input.value);
        list.forEach((unit, index) => write("Color", {color: values[index]}, [unit.uuid], unit.cell));
      });
    }
    if (movers) for (const [key, label, low, high] of [["pan", "Pan", -45, 45], ["tilt", "Tilt", -20, 20]]) {
      const a = field("von °", "number", low, {min: -270, max: 270, step: 1}), b = field("bis °", "number", high, {min: -270, max: 270, step: 1});
      row(label, [a, b], () => {
        const movable = uuids.filter(uuid => draft().fixtures[uuid]?.map?.pan), values = fanValues(movable.length, read(a.input) || 0, read(b.input) || 0, shape.input.value);
        movable.forEach((uuid, index) => {
          const current = engine.preview().values[uuid] ?? {}, zero = key === "tilt" ? draft().fixtures[uuid]?.tiltZero ?? Math.PI / 2 : 0, value = zero + values[index] * Math.PI / 180;
          write("PanTilt", key === "pan" ? {pan: value, tilt: current.tilt ?? Math.PI / 2} : {tilt: value, pan: current.pan ?? 0}, [uuid]);
        });
      });
    }
    box.append(el("p", "Die Zahlen auf den Geräten zeigen die Reihenfolge deiner Auswahl.", "lk-hint"));
    return box;
  }

  function sceneForm() {
    const box = el("section", "", "sz-section sz-form"), cue = scene(), item = open.item;
    const control = (label, kind, value, options, change, parent = box) => {
      const entry = field(label, kind, value, options);
      entry.input.addEventListener("change", () => { const next = read(entry.input); if (kind === "number" && !Number.isFinite(next) && !options.empty) { entry.input.value = value; return; } change(next); });
      parent.append(entry.wrap);
      return entry;
    };
    const place = control("Gruppe", "select", "", {choices: []}, value => { open.group = value; });
    place.input.add(new Option(localize("Automatisch"), ""));
    for (const [id, name] of groups()) { const option = new Option(name, id); option.dataset.localized = ""; place.input.add(option); }
    place.input.value = open.group;
    control("Bedienen mit", "select", item.kind === "fader" ? "fader" : item.behavior, {choices: [["toggle", "Taste: an und aus"], ["flash", "Taste: nur solange gedrückt"], ["fader", "Schieberegler"]]}, value => {
      item.kind = value === "fader" ? "fader" : "button";
      item.behavior = value === "flash" ? "flash" : "toggle";
    });
    control("Einblenden (s)", "number", cue.fadeIn, {min: 0, step: .1}, value => { cue.fadeIn = Math.max(0, value); });
    control("Ausblenden (s)", "number", cue.fadeOut, {min: 0, step: .1}, value => { cue.fadeOut = Math.max(0, value); });
    control("Geht aus nach (s, leer = nie)", "number", cue.hold > 0 ? cue.hold : "", {min: 0, step: .1, empty: true}, value => { cue.hold = value > 0 ? value : -1; });
    control("Helligkeit der Szene (%)", "number", Math.round(cue.intensity * 100), {min: 0, max: 100, step: 1}, value => { cue.intensity = Math.min(1, Math.max(0, value / 100)); });
    const keys = [["", "Keine"], ...Array.from({length: 9}, (_, index) => [String(index + 1), `Szenentaste ${index + 1}`])];
    control("Tastaturtaste", "select", cue.shortcut ?? "", {choices: keys}, value => { if (value) cue.shortcut = value; else delete cue.shortcut; });
    const tint = control("Farbe der Taste", "color", item.color ?? "#5a6670", {}, value => { item.color = value; auto.input.checked = false; });
    const auto = control("Farbe vom Licht übernehmen", "checkbox", !item.color, {}, value => { item.color = value ? null : tint.input.value; });
    control("Schaltet andere Szenen dieser Art aus", "checkbox", cue.whole === true, {}, value => { if (value) cue.whole = true; else delete cue.whole; });
    control("Beim Start einschalten", "checkbox", cue.startup === true, {}, value => { cue.startup = value; });
    control("Beim Beenden einschalten", "checkbox", cue.shutdown === true, {}, value => { cue.shutdown = value; });
    control("Bei Sperre nicht auslösbar", "checkbox", cue.requiresUnlock === true, {}, value => { cue.requiresUnlock = value; });
    const more = el("details", "", "sz-more");
    more.append(el("summary", "Für Fortgeschrittene"));
    control("Überblendkurve", "select", cue.curve ?? "linear", {choices: curveNames}, value => { cue.curve = value; }, more);
    control("Vorrang (höher gewinnt)", "number", cue.priority ?? 0, {step: 1}, value => { cue.priority = Math.trunc(value); }, more);
    box.append(more);
    return box;
  }

  /** Building blocks the scene shares with others; its own values always lie on top. */
  function blockList() {
    const box = section("Bausteine", "library"), cue = scene(), data = draft(), own = ownPreset(data, open.id);
    const find = item => (item.kind === "sequence" ? data.sequences : data.presets)[item.id];
    const shared = cue.items.filter(item => item.id !== own);
    if (!shared.length) box.append(el("p", "Bausteine sind Farben, Positionen oder Effekte, die mehrere Szenen gemeinsam nutzen. Änderst du einen Baustein, ändern sich alle Szenen damit.", "lk-hint"));
    for (const item of shared) {
      const row = el("div", "", "sz-row"), entry = find(item), others = usageOf(data, item.id) - 1;
      const text = entry ? named("span", entry.name) : el("span", "Baustein fehlt");
      row.append(text);
      if (others > 0) row.append(el("small", others === 1 ? "auch in 1 anderen" : `auch in ${others} anderen`));
      row.append(iconButton("Aus der Szene nehmen", "close", () => { cue.items.splice(cue.items.indexOf(item), 1); drawPanel(); }));
      box.append(row);
    }
    const walk = nodes => nodes.flatMap(entry => entry.kind === "group" ? walk(entry.children) : [entry]);
    const add = field("Baustein hinzufügen", "select", "", {choices: [["", "Auswählen …"]]});
    for (const entry of walk(data.palette)) {
      if (cue.items.some(item => item.id === entry.id) || !find(entry)) continue;
      const option = new Option(find(entry).name, `${entry.kind}:${entry.id}`);
      option.dataset.localized = "";
      add.input.add(option);
    }
    add.input.addEventListener("change", () => {
      const [kind, id] = add.input.value.split(":");
      if (!id) return;
      cue.items.splice(own ? cue.items.length - 1 : cue.items.length, 0, {kind, id});
      drawPanel();
    });
    box.append(add.wrap);
    return box;
  }

  return {
    node, bar, openScene, newScene, openBlock, save, cancel,
    get active() { return open; },
    get dirty() { return dirty(); },
    /** Without a question, when another project is opened. */
    abort() { if (open) { open = null; engine.closeDraft(getProgram()); } },
    paint(values, master) {
      if (!open) return;
      if (open.view === "stage") return preview.paint(values, master);
      for (const item of cards) {
        const value = values[item.uuid] ?? {}, level = Math.max(value.intensity ?? 0, ...(value.cells ?? []).map(part => part?.intensity ?? 0)), color = hex(value.color ?? value.cells?.[0]?.color ?? [1, 1, 1]);
        const mark = `${color}${level.toFixed(2)}`;
        if (item.mark === mark) continue;
        item.mark = mark;
        item.light.style.setProperty("--beam", color);
        item.light.style.setProperty("--beam-level", String(level));
        item.level.textContent = level > 0 ? `${Math.round(level * 100)} %` : localize("Aus");
      }
    }
  };
}
