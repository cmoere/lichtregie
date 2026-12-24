/* Browser editor for the stage plan: https://cmoere.github.io/lichtregie/planen/#<secret>. The
   desktop app hands out an encrypted copy of the geometry; "An den PC senden" returns it. */
import {doc, getDoc} from "firebase/firestore/lite";
import {localize} from "../../public/i18n.mjs";
import {createStageView} from "../../public/stage-view.mjs";
import {mountTypes, targetLimit} from "../../public/moving-head-geometry.mjs";
import {openText, photoToken, sealText} from "../../public/photo-envelope.mjs";
import {editPlan, packPlan, planChanges, readPlan, unpackPlan} from "../../public/plan-edit.mjs";
import {alignItems, alignModes, distributeItems, gridSteps, defaultGrid} from "../../public/room-layout.mjs";
import {objectKinds} from "../../public/room-model.mjs";
import {db, sha256} from "./firebase-web.mjs";
import {button, el, planTools} from "./plan-tools.mjs";
import {offline, sendText} from "./relay-send.mjs";

const token = location.hash.slice(1);
const at = id => document.getElementById(id);
const say = text => { at("status").textContent = localize(text); };
const named = (tag, text) => { const node = el(tag, text); node.dataset.localized = ""; return node; };

async function load() {
  if (!photoToken.test(token)) return say("Dieser Link ist unvollständig. Scanne den QR-Code am PC noch einmal.");
  const id = await sha256(token);
  let head;
  try { head = (await getDoc(doc(db, "pgbLightRelay", id))).data(); }
  catch { return say(offline); }
  if (!head || head.receipt || head.expiresAt?.toMillis() < Date.now()) return say("Der Link ist abgelaufen oder wurde schon verwendet. Erzeuge am PC einen neuen.");
  try { edit(id, await unpackPlan(await openText(token, JSON.parse(head.open).plan))); }
  catch (error) { say(error.message); }
}

function edit(relayId, sent) {
  // Phones reload pages in the background; the draft belongs to this one link.
  const draftKey = `pgb-light-plan-${relayId.slice(0, 16)}`;
  let plan = sent;
  try { const draft = sessionStorage.getItem(draftKey); if (draft) plan = readPlan(JSON.parse(draft)); } catch { plan = sent; }
  const undo = [], redo = [];
  let selected = null, keys = [], done = false;
  const options = {grid: defaultGrid, snap: true, frame: false};
  const chosen = () => keys.length > 1 && keys.includes(selected) ? keys : selected ? [selected] : [];
  const changes = () => planChanges(sent, plan).count;

  function change(next) {
    if (done || next === plan) return;
    undo.push(plan);
    if (undo.length > 100) undo.shift();
    redo.length = 0;
    set(next);
  }
  function set(next) {
    plan = next;
    try { sessionStorage.setItem(draftKey, JSON.stringify(plan)); } catch { /* Private mode: the draft lives only in this tab. */ }
    draw();
    inspect();
  }
  const step = (from, to) => { if (done || !from.length) return; to.push(plan); set(from.pop()); };
  const move = moves => { if (moves.length) change(moves.reduce((next, {key, ...values}) => editPlan(next, key, values), plan)); };

  const view = createStageView(at("view"), {editable: () => !done,
    onSelect: (key, all) => { selected = key; keys = all; draw(); inspect(); },
    onChange: (key, values) => change(editPlan(plan, key, values)), onMove: move,
    onKey: (event, key) => {
      const command = event.ctrlKey || event.metaKey;
      if (command && event.key.toLowerCase() === "z") { event.preventDefault(); step(event.shiftKey ? redo : undo, event.shiftKey ? undo : redo); return; }
      if (command && event.key.toLowerCase() === "a") { event.preventDefault(); view.selectAll(); return; }
      const arrow = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
      if (!key || !arrow) return;
      event.preventDefault();
      const size = event.shiftKey ? 0.5 : 0.1;
      move(items().map(item => ({key: item.key, cx: item.cx + arrow[0] * size, cy: item.cy + arrow[1] * size})));
    }});
  const items = () => chosen().map(key => ({...view.itemMeters(key), key})).filter(item => !item.locked);
  const tools = planTools(at("tools"), {view, editing: true, onChange: draw});
  function draw() {
    view.update({room: plan.room, fixtures: plan.fixtures, overlays: plan.overlays.map(item => item ?? {kind: "box", name: "", x: 0, y: 0, width: 0.2, height: 0.2, locked: true}),
      outputs: new Map(), targets: plan.targets, options: {...options, addresses: tools?.settings.addresses, layers: tools?.settings.layers ?? {}, edit: true},
      selected, selection: chosen().length > 1 ? chosen() : []});
    back.disabled = done || !undo.length;
    again.disabled = done || !redo.length;
    const count = changes();
    send.disabled = done || !count;
    send.textContent = localize(count ? `An den PC senden (${count})` : "An den PC senden");
  }

  const back = button("Rückgängig", () => step(undo, redo));
  const again = button("Wiederholen", () => step(redo, undo));
  const frame = button("Mehrere auswählen", () => { options.frame = !options.frame; frame.setAttribute("aria-pressed", String(options.frame)); draw(); });
  frame.setAttribute("aria-pressed", "false");
  const grid = document.createElement("select");
  grid.setAttribute("aria-label", localize("Rasterweite"));
  grid.append(...gridSteps.map(value => new Option(value < 1 ? `${value * 100} cm` : `${value} m`, String(value), false, value === options.grid)));
  grid.addEventListener("change", () => { options.grid = Number(grid.value); draw(); });
  const snap = el("label", "", "plan-check");
  const box = Object.assign(document.createElement("input"), {type: "checkbox", checked: true});
  box.addEventListener("change", () => { options.snap = box.checked; draw(); });
  snap.append(box, el("span", "Am Raster ausrichten"), grid);
  const target = button("Zielpunkt hinzufügen", () => {
    if (plan.targets.length >= targetLimit) return say("Es sind bereits 32 Zielpunkte vorhanden.");
    const names = new Set(plan.targets.map(item => item.name));
    let number = plan.targets.length + 1;
    while (names.has(`${localize("Zielpunkt")} ${number}`)) number++;
    const id = crypto.randomUUID();
    selected = `t:${id}`;
    keys = [];
    change({...plan, targets: [...plan.targets, {id, name: `${localize("Zielpunkt")} ${number}`, x: 50, y: 50, z: 1.6}]});
  });
  const send = button("An den PC senden", async () => {
    send.disabled = true;
    say("Wird gesendet …");
    try {
      await sendText(relayId, await sealText(token, await packPlan(plan)), {onSent: () => say("Gesendet. Warte auf den PC …")});
      done = true;
      try { sessionStorage.removeItem(draftKey); } catch { /* Nothing stored. */ }
      say("Fertig. Der Plan ist am PC angekommen. Übernimm die Änderungen dort. Du kannst diese Seite schließen.");
    } catch (error) { say(error.code ? offline : error.message); }
    draw();
    inspect();
  }, "primary");
  at("edit").append(back, again, frame, snap, target, send);

  function field(label, value, {min = 0, max, stepSize = 0.1, unit = "m", hint = ""} = {}, apply) {
    const wrap = document.createElement("label");
    const input = Object.assign(document.createElement("input"), {type: "number", min, max, step: stepSize, inputMode: "decimal", value: value === undefined ? "" : String(Math.round(value * 100) / 100), placeholder: localize(hint), disabled: done});
    input.addEventListener("change", () => apply(input.value === "" ? null : Math.min(max, Math.max(min, input.valueAsNumber))));
    wrap.append(el("span", `${localize(label)} (${unit})`), input);
    return wrap;
  }
  function inspect() {
    const host = at("inspector");
    const all = chosen();
    if (!all.length) return host.replaceChildren(el("h2", "Nichts ausgewählt"), el("p", "Tippe auf ein Gerät, ein Objekt oder einen Zielpunkt. Ziehen verschiebt es.", "hint"));
    if (all.length > 1) {
      const list = items();
      const grid = el("div", "", "plan-buttons");
      grid.append(...Object.entries(alignModes).map(([mode, label]) => button(label, () => move(alignItems(list, mode)))));
      const spread = el("div", "", "plan-buttons");
      spread.append(...[["Links/rechts", "x"], ["Vorne/hinten", "y"]].map(([label, axis]) => { const node = button(label, () => move(distributeItems(list, axis))); node.disabled = list.length < 3; return node; }));
      for (const node of [...grid.children, ...spread.children]) node.disabled ||= done;
      return host.replaceChildren(el("h2", `${all.length} Elemente ausgewählt`), el("h3", "Ausrichten"), grid, el("h3", "Gleichmäßig verteilen"), spread);
    }
    const key = all[0], {width, depth} = plan.room;
    const update = values => change(editPlan(plan, key, values));
    const m = view.itemMeters(key);
    const nodes = [field("Von links", m.cx, {max: width}, value => value !== null && update({cx: value})), field("Von hinten", m.cy, {max: depth}, value => value !== null && update({cy: value}))];
    let title;
    if (key.startsWith("f:")) {
      const fixture = plan.fixtures.find(item => `f:${item.id}` === key);
      title = fixture.name;
      const mount = document.createElement("select");
      mount.setAttribute("aria-label", localize("Montageart"));
      mount.disabled = done;
      mount.append(new Option(localize("Montageart nicht angegeben"), "", false, !fixture.mount?.type), ...Object.entries(mountTypes).map(([id, {label}]) => new Option(localize(label), id, false, fixture.mount?.type === id)));
      mount.addEventListener("change", () => update({mount: {type: mount.value || undefined}}));
      nodes.push(field("Montagehöhe", fixture.z, {max: 60, hint: "automatisch"}, value => update({z: value})), mount,
        field("Ausrichtung", fixture.rotation, {max: 359, stepSize: 5, unit: "°"}, value => update({rotation: value ?? 0})));
      if (!/^moving-head/.test(fixture.type)) nodes.push(field("Neigung", fixture.aim, {max: 180, stepSize: 5, unit: "°", hint: "automatisch"}, value => update({aim: value})));
    } else if (key.startsWith("t:")) {
      const point = plan.targets.find(item => `t:${item.id}` === key);
      title = point.name;
      const wrap = document.createElement("label");
      const input = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, value: point.name, disabled: done});
      input.addEventListener("change", () => { const name = input.value.trim(); if (name) update({name}); });
      wrap.append(el("span", "Name"), input);
      nodes.unshift(wrap);
      nodes.push(field("Höhe über Boden", point.z, {max: 60}, value => value !== null && update({z: value})));
    } else {
      const item = plan.overlays[Number(key.slice(2))];
      title = item.name || localize(objectKinds[item.kind].label);
      nodes.push(field("Breite", m.w, {min: 0.05, max: width}, value => value !== null && update({w: value})), field("Tiefe", m.d, {min: 0.05, max: depth}, value => value !== null && update({d: value})),
        field("Drehung", m.rotation, {min: -360, max: 360, stepSize: 5, unit: "°"}, value => update({rotation: value ?? 0})));
      if (item.locked) nodes.unshift(el("p", "Dieses Objekt ist am PC gesperrt und bleibt stehen.", "hint"));
      if (item.locked) for (const node of nodes.slice(1)) node.querySelector("input").disabled = true;
    }
    host.replaceChildren(named("h2", title), ...nodes);
  }

  for (const id of ["tools", "edit", "work", "help"]) at(id).hidden = false;
  say(undo.length || plan !== sent ? "Dein Entwurf von vorhin ist wieder da." : "Der Plan ist bereit.");
  if (sent.name) at("status").after(named("p", sent.name));
  inspect();
  void tools.select("2d");
}
void load();
