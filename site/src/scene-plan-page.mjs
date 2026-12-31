/* Editor of the online scene plan: scenes on the left, preview in the stage plan, and one control
   for a group, several fixtures or a single one. The data comes from a transport (szenenplan.mjs),
   so the page can be tested without an account. */
import {localize} from "../../public/i18n.mjs";
import {applyLook, can, comparePlans, planFixtures, planIsComplete, readLook, sceneDifferences, sceneOutputs} from "../../public/scene-plan.mjs";
import {cueLimit, newLight} from "../../public/show-model.mjs";
import {createStageView} from "../../public/stage-view.mjs";
import {button, el} from "./plan-tools.mjs";

const named = (tag, text, className = "") => { const node = el(tag, text, className); node.dataset.localized = ""; return node; };
const input = values => Object.assign(document.createElement("input"), values);
const swatches = [["Warmweiß", "#ffd2a1"], ["Weiß", "#ffffff"], ["Bernstein", "#ff9440"], ["Rot", "#ff0000"], ["Magenta", "#ff2fa0"], ["Violett", "#8a4dff"], ["Blau", "#2440ff"], ["Türkis", "#00c8d7"], ["Grün", "#00c850"]];

/** transport: {label, editable, plan, revision, read() → {plan, revision}, save(plan, revision), signOut()}. */
export function openScenePlan(host, message, transport) {
  const editable = transport.editable;
  let {revision} = transport;
  let base = transport.plan, plan = base, fixtures = planFixtures(plan);
  let selected = 0, chosen = {group: "all", ids: null}, several = false, mode = "2d", busy = false;
  const undo = [], redo = [];
  let gesture = null;
  const dirty = () => plan.scenes !== base.scenes && JSON.stringify(plan.scenes) !== JSON.stringify(base.scenes);
  const say = (text, error = false) => { message.textContent = localize(text); message.dataset.error = String(error); };

  /* One step per movement of a slider: while the same control keeps changing, the first state counts. */
  function change(scenes, key = null) {
    if (!editable) return;
    say("");
    if (!key || gesture !== key) { undo.push({scenes: plan.scenes, selected}); if (undo.length > 100) undo.shift(); }
    gesture = key;
    redo.length = 0;
    plan = {...plan, scenes};
  }
  const step = (from, to) => {
    const state = from.pop();
    if (!state) return;
    to.push({scenes: plan.scenes, selected});
    plan = {...plan, scenes: state.scenes};
    selected = Math.min(state.selected, Math.max(0, plan.scenes.length - 1));
    gesture = null;
    render();
  };
  const scene = () => plan.scenes[selected];
  const editScene = (values, key) => change(plan.scenes.map((item, index) => index === selected ? {...item, ...values} : item), key);
  const lightOf = index => scene().lights[index] ?? newLight();

  const groups = () => {
    const names = [...new Set(fixtures.flatMap(fixture => fixture.groups))].sort((a, b) => a.localeCompare(b, "de"));
    const rest = names.length && fixtures.some(fixture => !fixture.groups.length);
    return [{id: "all", label: "Alle Geräte"}, ...names.map(name => ({id: `g:${name}`, name})), ...(rest ? [{id: "none", label: "Ohne Gruppe"}] : [])];
  };
  const members = () => fixtures.map((fixture, index) => ({fixture, index})).filter(({fixture}) => chosen.ids ? chosen.ids.has(fixture.id)
    : chosen.group === "all" || (chosen.group === "none" ? !fixture.groups.length : fixture.groups.includes(chosen.group.slice(2))));
  function applyTo(list, patch, key) {
    const indexes = new Set(list.map(item => item.index));
    editScene({lights: fixtures.map((fixture, index) => indexes.has(index) ? applyLook(lightOf(index), fixture, patch) : lightOf(index))}, key);
  }

  /* ---------- fixed parts ---------- */
  const undoButton = button("Rückgängig", () => step(undo, redo)), redoButton = button("Wiederholen", () => step(redo, undo));
  const saveButton = button("Speichern", () => save(), "primary");
  const head = el("header", "", "bar");
  head.append(named("strong", transport.label), el("span", editable ? "Bearbeiten" : "Nur lesen", "badge"), el("span", "", "spacer"),
    ...(editable ? [undoButton, redoButton] : []), button("Neu laden", reload), button("Strom und Kabel", () => { if (leave()) location.href="../kabelplan/"; }), ...(editable ? [saveButton] : []), button("Abmelden", () => { if (leave()) transport.signOut(); }));
  const notice = el("div");
  const list = el("nav", "", "card scenes");
  const stage = el("div", "", "pgb-stage-view");
  stage.dataset.fill = "";
  const modes = [["2d", "2D"], ["front", "Vorne"], ["3d", "3D"]].map(([id, label]) => { const node = button(label, () => setMode(id)); node.dataset.mode = id; return node; });
  const modeGroup = el("div", "", "plan-group");
  modeGroup.setAttribute("role", "group");
  modeGroup.setAttribute("aria-label", localize("Ansicht"));
  modeGroup.append(...modes);
  const severalButton = button("Mehrere auswählen", () => { several = !several; severalButton.setAttribute("aria-pressed", String(several)); });
  severalButton.setAttribute("aria-pressed", "false");
  const title = named("h2", "");
  const previewBar = el("div", "", "preview-bar");
  previewBar.append(title, el("span", "", "spacer"), modeGroup, severalButton);
  const preview = el("section", "", "card preview");
  const hint = el("p", "", "hint");
  preview.append(previewBar, stage, hint);
  const chips = el("div", "", "chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", localize("Gerätegruppen"));
  const control = el("section", "", "card control");
  const details = el("section", "", "card details");
  const right = el("div", "", "work");
  right.append(preview, control, details);
  const layout = el("div", "", "layout");
  layout.append(list, right);
  host.replaceChildren(head, notice, layout);

  const view = createStageView(stage);
  async function setMode(id) {
    mode = id;
    for (const node of modes) node.setAttribute("aria-pressed", String(node.dataset.mode === id));
    await view.setMode(id);
    drawPreview();
  }
  // The plan itself is not editable here: a tap picks a fixture, dragging moves the view.
  let tap = null;
  stage.addEventListener("pointerdown", event => { tap = event.isPrimary ? {x: event.clientX, y: event.clientY, key: event.target.closest?.("[data-key^='f:']")?.dataset.key} : null; }, true);
  stage.addEventListener("pointerup", event => {
    if (!tap?.key || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6) return;
    pick(tap.key.slice(2), several || event.shiftKey);
  }, true);
  function pick(id, add) {
    const ids = new Set(add && chosen.ids ? chosen.ids : []);
    if (add && ids.has(id)) ids.delete(id); else ids.add(id);
    chosen = ids.size ? {group: null, ids} : {group: "all", ids: null};
    gesture = null;
    renderChoice();
  }

  /* ---------- drawing ---------- */
  let frame = 0;
  function drawPreview() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!view.mode) return;
      const keys = chosen.group === "all" ? [] : members().map(({fixture}) => `f:${fixture.id}`);
      view.update({room: plan.stage?.room, fixtures, overlays: (plan.stage?.overlays ?? []).filter(Boolean), targets: [], outputs: scene() ? sceneOutputs(fixtures, scene().lights) : new Map(),
        selected: keys[0] ?? null, selection: keys.length > 1 ? keys : []});
    });
  }
  function renderBar() {
    const changed = dirty();
    saveButton.textContent = localize(changed ? "Speichern *" : "Speichern");
    saveButton.disabled = busy || !changed;
    undoButton.disabled = busy || !undo.length;
    redoButton.disabled = busy || !redo.length;
  }
  function renderList() {
    const strip = item => {
      const node = el("span", "", "strip");
      const outputs = [...sceneOutputs(fixtures, item.lights).values()].filter(output => output.level > 0.02);
      for (const output of outputs.slice(0, 12)) {
        const mark = document.createElement("i");
        const bright = Math.max(...output.color) || 0;
        mark.style.background = bright ? `rgb(${output.color.map(value => Math.round(value / bright * 255)).join(",")})` : "#ffd9a8";
        mark.style.opacity = String(0.35 + output.level * 0.65);
        node.append(mark);
      }
      return node;
    };
    const rows = plan.scenes.map((item, index) => {
      const node = button("", () => { selected = index; gesture = null; render(); });
      node.append(named("span", `${index + 1}. ${item.name}`), strip(item));
      node.setAttribute("aria-current", String(index === selected));
      return node;
    });
    const add = button("Szene hinzufügen", () => {
      let number = plan.scenes.length + 1;
      const names = new Set(plan.scenes.map(item => item.name));
      while (names.has(`${localize("Szene")} ${number}`)) number++;
      const at = plan.scenes.length;
      change([...plan.scenes, {name: `${localize("Szene")} ${number}`, fade: 2, lights: fixtures.map(newLight)}]);
      selected = at;
      render();
    }, "add");
    add.disabled = plan.scenes.length >= cueLimit;
    list.replaceChildren(el("h2", `Szenen (${plan.scenes.length})`), ...rows, ...(editable ? [add] : []));
  }

  /** Slider, colour and white for a list of fixtures; values that differ are shown as mixed. */
  function controls(items, id) {
    const box = el("div", "", "values");
    const looks = () => items.map(({fixture, index}) => ({fixture, look: readLook(lightOf(index), fixture)}));
    const row = (label, property) => {
      const possible = items.filter(({fixture}) => can(fixture, property));
      if (!possible.length) return;
      const values = looks().filter(({fixture}) => can(fixture, property)).map(({look}) => look[property]);
      const equal = values.every(value => value === values[0]);
      const wrap = el("label", "", "value");
      const slider = input({type: "range", min: 0, max: 100, value: equal ? values[0] : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length), disabled: !editable});
      const shown = named("output", equal ? `${values[0]} %` : `${Math.min(...values)}–${Math.max(...values)} %`);
      slider.addEventListener("input", () => {
        applyTo(possible, {[property]: slider.valueAsNumber}, `${id}:${property}:${selected}`);
        shown.textContent = `${slider.value} %`;
        drawPreview();
        renderBar();
      });
      slider.addEventListener("change", () => { gesture = null; renderList(); renderValues(id); });
      wrap.append(el("span", label), slider, shown);
      box.append(wrap);
    };
    row("Helligkeit", "level");
    const colored = items.filter(({fixture}) => can(fixture, "color"));
    if (colored.length) {
      const known = looks().filter(({fixture}) => can(fixture, "color")).map(({look}) => look);
      const equal = known.every(look => look.color === known[0].color && !look.mixed);
      const wrap = el("div", "", "value colors");
      const picker = input({type: "color", value: known[0].color, disabled: !editable});
      picker.setAttribute("aria-label", localize("Eigene Farbe"));
      picker.addEventListener("input", () => { applyTo(colored, {color: picker.value}, `${id}:color:${selected}`); drawPreview(); renderBar(); });
      picker.addEventListener("change", () => { gesture = null; renderList(); renderValues(id); });
      wrap.append(el("span", "Farbe"), picker);
      if (editable && id === "all") for (const [name, color] of swatches) {
        const node = button("", () => { applyTo(colored, {color}); render(); }, "swatch");
        node.style.background = color;
        node.setAttribute("aria-label", localize(name));
        node.title = localize(name);
        wrap.append(node);
      }
      if (!equal) wrap.append(el("small", "Verschiedene Farben"));
      box.append(wrap);
    }
    row("Weiß", "white");
    if (!box.children.length) box.append(el("p", "Diese Geräte stellst du in PGB Light ein.", "hint"));
    return box;
  }
  /** Redraws the other values after a change without touching the control in use. */
  function renderValues(id) { if (id === "all") renderDetails(); else renderControl(); renderBar(); }

  function renderControl() {
    const items = members();
    const label = chosen.ids ? items.length === 1 ? named("h2", items[0].fixture.name) : el("h2", `${items.length} Geräte ausgewählt`)
      : chosen.group.startsWith("g:") ? named("h2", chosen.group.slice(2)) : el("h2", groups().find(group => group.id === chosen.group)?.label ?? "Alle Geräte");
    const selected = items.length === 1 && items[0].fixture;
    const profile = selected?.definition;
    if (profile) {
      const mode = profile.modes.find(item => item.id === selected.profileRef.modeId);
      label.append(el("small", " · " + [profile.manufacturer, profile.model || profile.id, "Rev. " + profile.revision, mode.name || mode.id].filter(Boolean).join(" · ")));
    }
    control.replaceChildren(label, controls(items, "all"));
    const missing = items.filter(({fixture}) => fixture.profileRef && !fixture.definition);
    if (missing.length) control.append(el("p", "Profil oder DMX-Modus fehlt. Bearbeitung gesperrt für " + missing.map(item => item.fixture.name).join(", ")));
  }
  function renderDetails() {
    const items = members();
    details.hidden = items.length < 2;
    details.replaceChildren(el("h2", "Einzelne Geräte"), ...items.map(item => {
      const row = el("div", "", "fixture");
      const name = button("", () => pick(item.fixture.id, several), "name");
      name.dataset.localized = "";
      name.textContent = item.fixture.name;
      row.append(name, controls([item], item.fixture.id));
      return row;
    }));
  }
  function renderChoice() {
    chips.replaceChildren(...groups().map(group => {
      const node = button(group.label ?? "", () => { chosen = {group: group.id, ids: null}; gesture = null; renderChoice(); });
      if (group.name) { node.dataset.localized = ""; node.textContent = group.name; }
      node.setAttribute("aria-pressed", String(chosen.group === group.id));
      return node;
    }));
    renderControl();
    renderDetails();
    drawPreview();
  }

  const settings = el("div", "", "scene-settings");
  function renderSettings() {
    const item = scene();
    const field = (label, node) => { const wrap = el("label", "", "field"); wrap.append(el("span", label), node); return wrap; };
    const name = input({value: item.name, maxLength: 32, disabled: !editable});
    name.addEventListener("change", () => { const value = name.value.trim(); if (value && value !== item.name) editScene({name: value}); render(); });
    const fade = input({type: "number", min: 0, max: 30, step: 0.1, value: item.fade, disabled: !editable});
    fade.addEventListener("change", () => { editScene({fade: Math.min(30, Math.max(0, fade.valueAsNumber || 0))}); render(); });
    const move = by => {
      const scenes = [...plan.scenes], to = selected + by;
      [scenes[selected], scenes[to]] = [scenes[to], scenes[selected]];
      // The app arranges its scene buttons by this number.
      change(scenes.map((entry, order) => entry.tile ? {...entry, tile: {...entry.tile, order}} : entry));
      selected = to;
      render();
    };
    const up = button("Nach oben", () => move(-1)), down = button("Nach unten", () => move(1));
    up.disabled = selected === 0;
    down.disabled = selected === plan.scenes.length - 1;
    const copy = button("Duplizieren", () => {
      const {id: _id, revision: _revision, startup: _startup, shutdown: _shutdown, tile, ...rest} = structuredClone(item);
      const twin = {...rest, name: `${item.name.slice(0, 32 - localize("Kopie").length - 1)} ${localize("Kopie")}`, ...(tile?.color ? {tile: {color: tile.color}} : {})};
      change([...plan.scenes.slice(0, selected + 1), twin, ...plan.scenes.slice(selected + 1)]);
      selected += 1;
      render();
    });
    copy.disabled = plan.scenes.length >= cueLimit;
    const remove = button("Löschen", () => { change(plan.scenes.filter((_, index) => index !== selected)); selected = Math.max(0, selected - 1); render(); say("Szene gelöscht. „Rückgängig“ holt sie zurück."); }, "danger");
    const actions = el("div", "", "actions");
    actions.append(up, down, copy, remove);
    settings.replaceChildren(field("Name", name), field("Überblendzeit (s)", fade), ...(editable ? [actions] : []));
  }

  function render() {
    renderBar();
    renderList();
    const item = scene();
    right.hidden = !item;
    if (!item) return;
    title.textContent = item.name;
    renderSettings();
    if (!settings.isConnected) { preview.before(settings); preview.after(chips); }
    hint.textContent = !fixtures.length ? "Noch keine Geräte. Speichere die Szenen einmal aus PGB Light („Lokale Szenen online speichern“), dann erscheinen hier die Geräte."
      : planIsComplete(plan) ? "Vorschau ohne laufende Effekte. Tippe auf ein Gerät, um es einzustellen. Pan/Tilt, Effekte und Gobos bleiben erhalten und werden in PGB Light bearbeitet."
      : "Vereinfachte Vorschau: Raum und Geräteprofile fehlen. Speichere die Szenen einmal aus PGB Light 0.29 oder neuer online, dann stimmen Raum, Farben und Segmente.";
    renderChoice();
  }

  /* ---------- load, save, conflicts ---------- */
  const leave = () => !dirty() || confirm(localize("Ungespeicherte Änderungen verwerfen?"));
  function start(next, number, keep = false) {
    // After saving, the own steps can still be undone as long as the fixtures are the same.
    if (JSON.stringify(next.fixtures) !== JSON.stringify(plan.fixtures) || !keep) undo.length = redo.length = 0;
    base = plan = next;
    revision = number;
    fixtures = planFixtures(plan);
    selected = Math.min(selected, Math.max(0, plan.scenes.length - 1));
    if (chosen.ids) chosen = {group: "all", ids: null};
    gesture = null;
    notice.replaceChildren();
  }
  async function reload() {
    if (!leave()) return;
    try { const latest = await transport.read(); start(latest.plan, latest.revision); say("Aktueller Stand geladen."); }
    catch (error) { say(error.message, true); }
    render();
  }
  async function save(next = plan, number = revision) {
    busy = true;
    renderBar();
    say("Wird gespeichert …");
    try {
      const before = new Map(base.scenes.filter(item => item.id).map(item => [item.id, item]));
      const scenes = next.scenes.map(item => {
        const old = item.id && before.get(item.id);
        return old && old.revision === item.revision && JSON.stringify(old) !== JSON.stringify(item) ? {...item, revision: (item.revision ?? 0) + 1} : item;
      });
      const saved = {...next, scenes};
      const result = await transport.save(saved, number);
      start(saved, result.revision, next === plan);
      say("Gespeichert. In PGB Light mit „Online-Plan übernehmen“ abrufen.");
    } catch (error) {
      if (error.conflict) {
        try { const latest = await transport.read(); say(""); askMerge(latest); } catch (problem) { say(problem.message, true); }
      } else say(error.message, true);
    }
    busy = false;
    render();
  }
  function askMerge(latest) {
    const {rows, merge} = comparePlans(base, plan, latest.plan);
    const box = el("section", "", "card conflict");
    const drawn = planFixtures(latest.plan);
    const choices = {};
    const open = rows.filter(row => row.by === "both");
    const finish = button("Zusammenführen und speichern", () => { const merged = merge(choices); void save(merged, latest.revision); }, "primary");
    finish.disabled = open.length > 0;
    const status = row => row.by === "mine" ? row.mine ? row.theirs ? "Von dir geändert" : "Von dir hinzugefügt" : "Von dir gelöscht"
      : row.theirs ? row.mine ? "Inzwischen geändert" : "Inzwischen hinzugefügt" : "Inzwischen gelöscht";
    const entry = (row, other) => {
      const item = el("li");
      item.append(named("b", row.name), document.createTextNode(" · "), el("span", other));
      return item;
    };
    const sides = el("ul");
    sides.append(...rows.filter(row => row.by !== "both").map(row => entry(row, status(row))));
    const conflicts = open.map(row => {
      const set = el("fieldset");
      set.append(named("legend", row.name));
      const differences = sceneDifferences(row.theirs, row.mine, drawn);
      if (differences.length) {
        const table = el("table");
        const header = table.createTHead().insertRow();
        for (const text of ["", "Andere Fassung", "Deine Fassung"]) header.append(el("th", text));
        const body = table.createTBody();
        for (const {name, what, from, to} of differences.slice(0, 8)) {
          const line = body.insertRow();
          const cell = document.createElement("td");
          if (name) cell.append(named("span", name), document.createTextNode(": "));
          cell.append(el("span", what));
          const value = text => { const node = named("td", ""); if (/^#[0-9a-f]{6}$/i.test(text)) { const mark = el("i", "", "dot"); mark.style.background = text; node.append(mark); } node.append(document.createTextNode(text)); return node; };
          line.append(cell, value(from), value(to));
        }
        set.append(table);
        if (differences.length > 8) set.append(el("p", `und ${differences.length - 8} weitere Unterschiede`, "hint"));
      }
      for (const [side, label] of [["mine", row.mine ? "Deine Fassung behalten" : "Szene löschen, wie von dir gewählt"], ["theirs", row.theirs ? "Andere Fassung übernehmen" : "Szene bleibt gelöscht"]]) {
        const wrap = el("label", "", "choice");
        const radio = input({type: "radio", name: row.key});
        radio.addEventListener("change", () => { choices[row.key] = side; finish.disabled = open.some(item => !choices[item.key]); });
        wrap.append(radio, el("span", label));
        set.append(wrap);
      }
      return set;
    });
    const actions = el("div", "", "actions");
    actions.append(finish, button("Weiter bearbeiten", () => notice.replaceChildren()));
    box.append(el("h2", "Der Plan wurde inzwischen geändert"),
      el("p", open.length ? "Diese Szenen wurden auf beiden Seiten geändert. Wähle, was gelten soll." : "Es gibt keine Überschneidungen. Beide Änderungen bleiben erhalten."),
      ...conflicts, ...(sides.children.length ? [el("h3", "Wird ohne Rückfrage übernommen"), sides] : []), actions);
    box.tabIndex = -1;
    notice.replaceChildren(box);
    box.focus();
    box.scrollIntoView({block: "start"});
  }

  const keys = event => {
    if (!host.contains(head) || !(event.ctrlKey || event.metaKey) || event.altKey || !editable) return;
    const key = event.key.toLowerCase();
    if (key === "s") { event.preventDefault(); if (!saveButton.disabled) void save(); return; }
    // Text fields keep their own undo.
    if (event.target.matches?.("input:not([type=range]):not([type=color]):not([type=radio])")) return;
    if (key === "z") { event.preventDefault(); if (event.shiftKey) step(redo, undo); else step(undo, redo); }
    else if (key === "y") { event.preventDefault(); step(redo, undo); }
  };
  document.addEventListener("keydown", keys);
  const guard = event => { if (host.contains(head) && dirty()) event.preventDefault(); };
  addEventListener("beforeunload", guard);
  render();
  void setMode(mode);
  return {destroy() { document.removeEventListener("keydown", keys); removeEventListener("beforeunload", guard); view.destroy(); }};
}
