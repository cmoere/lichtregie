/* Browser editor for the stage plan. The desktop app hands out a copy of the geometry; "An den PC
   senden" returns it. The page is the same for the internet and the local network. */
import {localize} from "../../public/i18n.mjs";
import {createStageView, fixtureHeight} from "../../public/stage-view.mjs";
import {createCableDesk, wiringGroups} from "../../public/cable-view.mjs";
import {cableTypes} from "../../public/cable-plan.mjs";
import {routeKinds} from "../../public/cable-ways.mjs";
import {mountTypes, targetLimit} from "../../public/moving-head-geometry.mjs";
import {addPlanFixture, addPlanObject, editPlan, packPlan, planChanges, readPlan, removePlanFixture, removePlanObject, unpackPlan, withCables} from "../../public/plan-edit.mjs";
import {deviceProfiles, fixtureLimit} from "../../public/show-model.mjs";
import {planPhotoGallery} from "../../public/protocol-photos.mjs";
import {withPlanPhotos} from "../../public/plan-photos.mjs";
import {alignItems, alignModes, distributeItems, gridSteps, defaultGrid} from "../../public/room-layout.mjs";
import {versionChoice} from "../../public/object-versions.mjs";
import {besideOthers, createObject, kindVersions, mainKindIds, objectGroups, objectKinds, otherVersion} from "../../public/room-model.mjs";
import {button, el, planTools} from "./plan-tools.mjs";

const at = id => document.getElementById(id);
const say = text => { at("status").textContent = localize(text); };
const named = (tag, text) => { const node = el(tag, text); node.dataset.localized = ""; return node; };

/** transport: load() → {id, plan (packed)}; send(packed, {onSent}). Errors carry a message for the person. */
export async function startPlanPage({load, send}) {
  try {
    const {id, plan} = await load();
    editPlanPage({id, sent: await unpackPlan(plan), handOver: async (plan, options) => send(await packPlan(plan), options)});
  } catch (error) { say(error.message); }
}

/** Object without content: it was deleted here, the others keep their number. */
const ghost = {kind: "box", name: "", x: 0, y: 0, width: 0.2, height: 0.2, locked: true, ghost: true};
/**
 * Editor on the page. online: the plan is stored again and again (page with sign-in) instead of being handed over once;
 * then handOver(base, plan) returns {plan, merged, skipped}. readonly: only look. Returns {changes(), destroy()}.
 */
export function editPlanPage({id: relayId, sent, handOver, online = false, readonly = false}) {
  // Phones reload pages in the background; the draft belongs to this one link.
  const draftKey = `pgb-light-plan-${online ? relayId : relayId.slice(0, 16)}`;
  let plan = sent;
  try { const draft = sessionStorage.getItem(draftKey); if (draft && !readonly) plan = readPlan(JSON.parse(draft)); } catch { plan = sent; }
  const undo = [], redo = [];
  let selected = null, keys = [], done = readonly, pendingPhotos = 0;
  for (const host of ["tools", "edit", "view", "inspector"]) at(host).replaceChildren();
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
    if (selected?.startsWith("f:") && !plan.fixtures.some(item => `f:${item.id}` === selected)) { selected = null; keys = []; }
    draw();
    inspect();
  }
  const step = (from, to) => { if (done || !from.length) return; to.push(plan); set(from.pop()); };
  const move = moves => { if (moves.length) change(moves.reduce((next, {key, ...values}) => editPlan(next, key, values), plan)); };

  const objects = () => plan.overlays.map(item => item ?? ghost);
  const heightOf = fixture => fixtureHeight(fixture, plan.room, objects());
  const photoBusy = busy => { pendingPhotos += busy ? 1 : -1; draw(); };
  const cables = createCableDesk({getScene: () => ({room: plan.room, fixtures: plan.fixtures, overlays: plan.overlays, plan: plan.cablePlan}), heightOf,
    commit: ({plan: next, ids}) => change(withCables({...plan, overlays: plan.overlays.map((item, index) => ids.has(index) ? {...item, id: ids.get(index)} : item)}, next)),
    addObject, changeObject: (index, values) => change({...plan, overlays: plan.overlays.map((item, position) => position === index ? clean({...item, ...values}) : item)}),
    editable: () => !done, tell: say, refresh: () => { cables.renderBar(); draw(); inspect(); }, select: key => { selected = key; keys = []; view.select(key); },
    photos: online, onPhotoBusy: photoBusy});
  const clean = item => Object.fromEntries(Object.entries(item).filter(([, value]) => value !== null && value !== ""));
  function addObject(kind) {
    if (done) return;
    if (plan.overlays.filter(Boolean).length >= 300) return say("Es sind bereits 300 Raumobjekte vorhanden.");
    const item = createObject(kind, plan.room), used = new Set(plan.overlays.filter(Boolean).map(({name}) => name)), name = localize(item.name);
    let free = name;
    for (let number = 2; free && used.has(free); number++) free = `${name} ${number}`;
    selected = `o:${plan.overlays.length}`;
    keys = [];
    change(addPlanObject(plan, besideOthers({...item, name: free}, plan.overlays)));
  }
  const removeObjects = () => {
    const list = chosen().filter(key => key.startsWith("o:") && plan.overlays[Number(key.slice(2))] && !plan.overlays[Number(key.slice(2))].locked);
    if (!list.length) return;
    selected = null;
    keys = [];
    change(list.reduce((next, key) => removePlanObject(next, Number(key.slice(2))), plan));
  };

  const view = createStageView(at("view"), {editable: () => !done, cables: cables.hooks,
    onSelect: (key, all) => { cables.dropChoice(); selected = key; keys = all; draw(); inspect(); },
    onChange: (key, values) => change(editPlan(plan, key, values)), onMove: move,
    onKey: (event, key) => {
      const command = event.ctrlKey || event.metaKey;
      if (command && event.key.toLowerCase() === "z") { event.preventDefault(); step(event.shiftKey ? redo : undo, event.shiftKey ? undo : redo); return; }
      if (command && event.key.toLowerCase() === "a") { event.preventDefault(); view.selectAll(); return; }
      if (event.key === "Escape" && cables.escape()) return event.preventDefault();
      if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); if (!cables.removeChosen()) removeObjects(); return; }
      const arrow = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
      if (!key || !arrow) return;
      event.preventDefault();
      const size = event.shiftKey ? 0.5 : 0.1;
      move(items().map(item => ({key: item.key, cx: item.cx + arrow[0] * size, cy: item.cy + arrow[1] * size})));
    }});
  const items = () => chosen().map(key => ({...view.itemMeters(key), key})).filter(item => !item.locked);
  const tools = planTools(at("tools"), {view, editing: true, onChange: draw});
  function draw() {
    const wires = tools?.settings.layers.cables?.hidden ? null : cables.drawing();
    view.update({room: plan.room, fixtures: plan.fixtures, overlays: objects(), cables: wires,
      outputs: new Map(), targets: plan.targets, options: {...options, addresses: tools?.settings.addresses, layers: tools?.settings.layers ?? {}, edit: true},
      selected, selection: chosen().length > 1 ? chosen() : []});
    back.disabled = done || !undo.length;
    again.disabled = done || !redo.length;
    refreshWiring();
    const count = changes();
    send.disabled = done || pendingPhotos > 0 || !count;
    const label = online ? "Speichern" : "An den PC senden";
    send.textContent = localize(count ? `${label} (${count})` : label);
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
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    selected = `t:${id}`;
    keys = [];
    change({...plan, targets: [...plan.targets, {id, name: `${localize("Zielpunkt")} ${number}`, x: 50, y: 50, z: 1.6}]});
  });
  const send = button(online ? "Speichern" : "An den PC senden", async () => {
    if (done || pendingPhotos) return;
    send.disabled = true;
    if (online) {
      // Nothing can be changed while the plan is on its way; it may come back with the changes of others.
      done = true;
      cables.clear();
      say("Wird gespeichert …");
      draw();
      try {
        const {plan: saved, merged, skipped} = await handOver(sent, plan);
        if (merged) { undo.length = redo.length = 0; selected = null; keys = []; cables.clear(); }
        plan = sent = saved;
        try { sessionStorage.removeItem(draftKey); } catch { /* Nothing stored. */ }
        say(skipped.length ? `Gespeichert. Nicht übernommen, weil inzwischen von jemand anderem geändert: ${skipped.join(", ")}.`
          : merged ? "Gespeichert, zusammen mit Änderungen, die inzwischen dazugekommen sind." : "Gespeichert. In PGB Light holst du die Änderungen unter „Bühne und Kabel“ mit „Online-Plan …“.");
      } catch (error) { say(error.message); }
      done = false;
      draw();
      return inspect();
    }
    say("Wird gesendet …");
    try {
      await handOver(plan, {onSent: () => say("Gesendet. Warte auf den PC …")});
      done = true;
      try { sessionStorage.removeItem(draftKey); } catch { /* Nothing stored. */ }
      say("Fertig. Der Plan ist am PC angekommen. Übernimm die Änderungen dort. Du kannst diese Seite schließen.");
    } catch (error) { say(error.message); }
    draw();
    inspect();
  }, "primary");
  const add = document.createElement("select");
  add.setAttribute("aria-label", localize("Objekt hinzufügen"));
  const wired = new Set(Object.values(wiringGroups).flat());
  add.append(new Option(localize("+ Hinzufügen …"), ""), ...[...Object.entries(wiringGroups), ...Object.entries(objectGroups).map(([group, label]) => [label, mainKindIds.filter(kind => objectKinds[kind].group === group && !wired.has(kind))])].filter(([, kinds]) => kinds.length).map(([label, kinds]) => {
    const box = document.createElement("optgroup");
    box.label = localize(label);
    box.append(...kinds.map(kind => new Option(localize(objectKinds[kind].label), kind)));
    return box;
  }));
  add.addEventListener("change", () => { const kind = add.value; add.value = ""; if (kind) addObject(kind); });
  const wiringMenu = el("details", "", "plan-layers");
  const jump = document.createElement("select"), from = document.createElement("select"), to = document.createElement("select"), type = document.createElement("select");
  for (const [key, info] of Object.entries(cableTypes)) type.add(new Option(localize(info.label),key));
  const connect = button("Kabel anlegen", () => { if (!done && from.value && to.value) cables.connectBySelection(type.value,from.value,to.value); });
  const control = (name, input) => {const node=el("label","","plan-layer");node.append(el("span",name),input);input.setAttribute("aria-label",localize(name));return node;};
  const deviceMenu = el("details", "", "plan-layers");
  const deviceForm = el("form");
  const deviceName = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, required: true});
  const deviceProfile = document.createElement("select");
  deviceProfile.append(...Object.entries(deviceProfiles).map(([id, profile]) => new Option(localize(profile.name), id, false, id === "custom")));
  const addDevice = el("button", "In den Plan setzen", "primary");
  addDevice.type = "submit";
  deviceForm.append(control("Gerätename", deviceName), control("Grundprofil", deviceProfile),
    el("p", "Die DMX-Adresse richtest du nach der Übernahme in PGB Light ein.", "hint"), addDevice);
  deviceMenu.append(el("summary", "Gerät hinzufügen"), deviceForm);
  deviceForm.addEventListener("submit", event => {
    event.preventDefault();
    if (done || !deviceName.value.trim()) return;
    if (plan.fixtures.length >= fixtureLimit) return say("Im Projekt ist kein Platz für weitere Geräte.");
    const id = crypto.randomUUID();
    const slot = plan.fixtures.length;
    const next = addPlanFixture(plan, {id, name: deviceName.value, profile: deviceProfile.value,
      x: 14 + (slot % 5) * 18, y: 20 + (Math.floor(slot / 5) % 8) * 9});
    if (next === plan) return;
    cables.dropChoice();
    selected = `f:${id}`;
    keys = [];
    change(next);
    deviceName.value = "";
    deviceMenu.open = false;
    say("Gerät zum Plan hinzugefügt.");
  });
  jump.onchange=()=>{
    if (!jump.value) return;
    cables.dropChoice();selected=jump.value;keys=[];view.select(selected);draw();inspect();
  };
  from.onchange=to.onchange=()=>{connect.disabled=done || !from.value || !to.value || from.value===to.value;};
  function refreshWiring() {
    if (!online) return;
    const entries = [
      ...plan.fixtures.map(item=>["f:"+item.id,item.name]),
      ...plan.overlays.flatMap((item,index)=>item?[["o:"+index,item.name||localize(objectKinds[item.kind]?.label ?? item.kind)]]:[]),
      ...plan.targets.map(item=>["t:"+item.id,item.name])
    ];
    const ends = entries.filter(([key])=>cables.hooks.can(key));
    for (const [select, options] of [[jump,entries],[from,ends],[to,ends]]) {
      const current = select===jump ? selected : select.value;
      select.replaceChildren(new Option(localize("Auswählen …"),""),...options.map(([key,name])=>new Option(name,key)));
      select.value = options.some(([key])=>key===current) ? current : "";
      select.disabled = select!==jump && done;
    }
    type.disabled=done;
    connect.disabled=done || !from.value || !to.value || from.value===to.value;
  }
  wiringMenu.append(el("summary","Strom und Kabel bearbeiten"),control("Gerät oder Objekt auswählen",jump),
    ...(readonly?[]:[control("Kabelart",type),control("Kabelanfang",from),control("Kabelende",to),connect]));
  const more = el("details", "", "plan-layers");
  more.append(el("summary", "Mehr"), ...[frame, target, snap].map(node => { const line = el("div", "", "plan-layer"); line.append(node); return line; }));
  at("edit").append(...(online ? [...(readonly ? [] : [deviceMenu]), wiringMenu] : []), ...(readonly ? [] : [add, back, again, more, send]));
  at("edit").after(cables.bar);
  cables.renderBar();
  const kinds = el("div", "", "plan-layer");
  kinds.append(...cables.displayNodes());
  at("tools").querySelector(".plan-layers").append(kinds);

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
    if (!all.length) return host.replaceChildren(...(cables.cableNodes() ?? [el("h2", "Nichts ausgewählt"), el("p", "Tippe auf ein Gerät, ein Objekt oder einen Zielpunkt. Ziehen verschiebt es.", "hint"), ...cables.overviewNodes()]));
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
      if (!fixture) return host.replaceChildren();
      title = fixture.name;
      if (online) {
        const name = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, value: fixture.name, disabled: done});
        name.addEventListener("change", () => { if (name.value.trim()) update({name: name.value}); });
        nodes.unshift(control("Gerätename", name));
        nodes.push(planPhotoGallery({photos: fixture.photos, editable: !done, onBusy: photoBusy, save: photos => update({photos})}));
        if (!done && !sent.fixtures.some(item => item.id === fixture.id)) nodes.push(button("Neues Gerät entfernen", () => {
          selected = null;
          keys = [];
          change(removePlanFixture(plan, fixture.id));
        }));
      }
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
      const wrap = document.createElement("label"), input = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, value: item.name, disabled: done || Boolean(item.locked)});
      input.addEventListener("change", () => change({...plan, overlays: plan.overlays.map((entry, index) => index === Number(key.slice(2)) ? {...entry, name: input.value.trim()} : entry)}));
      wrap.append(el("span", "Name"), input);
      nodes.push(field("Breite", m.w, {min: 0.05, max: width}, value => value !== null && update({w: value})), field("Tiefe", m.d, {min: 0.05, max: depth}, value => value !== null && update({d: value})),
        field("Drehung", m.rotation, {min: -360, max: 360, stepSize: 5, unit: "°"}, value => update({rotation: value ?? 0})));
      nodes.unshift(wrap);
      const versions = kindVersions(item.kind);
      if (versions.length && !item.locked) nodes.push(versionChoice(versions.map(({kind, body}) => ({id: kind, body, name: objectKinds[kind].label})), item.kind, next => { change({...plan, overlays: plan.overlays.map((entry, index) => index === Number(key.slice(2)) ? otherVersion(entry, next, plan.room) : entry)}); inspect(); }, {disabled: done}));
      if (item.locked) nodes.unshift(el("p", "Dieses Objekt ist am PC gesperrt und bleibt stehen.", "hint"));
      if (item.locked) for (const node of nodes.slice(1)) node.querySelector("input").disabled = true;
      if (online) nodes.push(planPhotoGallery({photos: item.photos, editable: !done && !item.locked, onBusy: photoBusy,
        save: photos => change({...plan, overlays: plan.overlays.map((entry, index) => index === Number(key.slice(2)) ? withPlanPhotos(entry, photos) : entry)})}));
    }
    if (key.startsWith("o:") && !plan.overlays[Number(key.slice(2))].locked && !done) nodes.push(button("Objekt löschen", removeObjects));
    const wiring = cables.deviceNodes(key), kind = key.startsWith("o:") ? plan.overlays[Number(key.slice(2))].kind : "";
    host.replaceChildren(named("h2", title), ...(wired.has(kind) || routeKinds[kind] ? [...wiring, ...nodes] : [...nodes, ...wiring]));
  }

  for (const id of ["tools", "edit", "work", "help"]) at(id).hidden = false;
  say(readonly ? "Du kannst den Plan ansehen, aber nicht ändern." : plan !== sent ? "Dein Entwurf von vorhin ist wieder da." : "Der Plan ist bereit.");
  if (sent.name && !online) at("status").after(named("p", sent.name));
  inspect();
  void tools.select("2d");
  const leave = event => { if (online && (changes() || pendingPhotos)) event.preventDefault(); };
  addEventListener("beforeunload", leave);
  return {changes, destroy() { removeEventListener("beforeunload", leave); view.setMode(null); cables.bar.remove(); for (const id of ["tools", "edit", "work", "help"]) at(id).hidden = true; for (const host of ["tools", "edit", "view", "inspector"]) at(host).replaceChildren(); }};
}
