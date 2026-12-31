// Operating the cable plan: bar with the cable types, side panel with cable, device, findings and
// packing list. The same code runs in the app and on the web page; the host stores the plan.
import {localize} from "./i18n.mjs";
import {addCable, bendCable, cableEnds, cableLength, cableRun, cableTypeIds, cableTypes, changeCable, checkPlan, circuits, connectable, connectProblem, dmxDevices, documentPlan, emptyPlan, fixedLeads, hasOutlets, isSupply,
  layOverRoutes, newId, removeCables, roles, setFree, setLeads, setWatts, setWay, shoppingList, suggestDmx, usualLengths} from "./cable-plan.mjs";
import {isRarePlug, plugIcon, plugLabel, plugPair, plugsFor} from "./cable-plugs.mjs";
import {cableRoutes, cableWayIds, cableWays, routeKinds, snapToRoute} from "./cable-ways.mjs";
import {assignStock, missingStock, setStock, stockCables, stockFor} from "./cable-stock.mjs";
import {normalizeRoom, objectKinds} from "./room-model.mjs";

const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});
const named = (tag, text, className = "") => { const node = el(tag, text, className); node.dataset.localized = ""; return node; };
const button = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };
const metres = value => `${(Math.round(value * 10) / 10).toLocaleString(document.documentElement.lang || "de")} m`;
/** Usual lengths of cables that are fixed to a device. */
const leadLengths = [0.2, 0.3, 0.5, 0.8, 1, 1.2, 1.5, 1.8, 2, 2.5, 3, 5, 10];
/** What belongs to the wiring comes first in the lists of objects. */
export const wiringGroups = Object.freeze({
  "Steckdosen und Verteiler": ["powerSocket", "floorSocket", "ceeSocket", "fuseBox", "multiSocket", "powerDistro", "dimmerPack"],
  "DMX und Netzwerk": ["usbDmxInterface", "dmxNode", "dmxSplitter", "dmxWall", "wirelessDmx", "networkSocket", "networkSwitch", "router", "lightComputer", "equipmentRack"],
  "Kabelwege": ["cableDuct", "floorDuct", "cableTray", "cableBridge", "cablePass", "truss"]
});

/**
 * getScene() → {room, fixtures (drawing data with universe and watts), overlays, plan}. commit({plan, ids}) stores one undo step; ids: Map of object index → new id.
 * heightOf(fixture) mounting height, addObject(kind), changeObject(index, values), editable(), refresh() redraws, tell(text, level), select(key), onPrint() optional.
 * duplicateDevice(fixture id) optional: opens the own copy of a device with other connectors.
 * stock optional, the inventory: {snapshot(), canCreate(), load(), create(rows, done), show(id), labels(ids)}.
 */
export function createCableDesk({getScene, commit, heightOf, addObject, changeObject, editable, refresh, tell, select, onPrint = null, duplicateDevice = null, stock = null, photos = false, onPhotoBusy}) {
  let tool = null, chosen = null, labels = true, picking = "", typing = "";
  // Which parts of the side panel are folded open; kept while the page is open.
  const opened = {Hinweise: true, Verlegung: true, Stecker: true, "Anschlüsse und Kabel": true, "Kabel darin": true, Packliste: true, "Länge und Inventar": true, Inventar: true};
  const hidden = new Set();
  const bar = el("div", "", "pgb-room-toolbar pgb-cable-bar");
  const scene = () => { const data = getScene(); return {...data, room: normalizeRoom(data.room), plan: data.plan ?? emptyPlan()}; };
  /** Also prepares data.full: the plan with the documented connectors and cables of the devices. */
  const endsOf = data => { const ends = cableEnds({...data, heightOf}); data.full = documentPlan(data.plan, ends); return ends; };
  const stockList = () => stock?.snapshot() ? stockCables(stock.snapshot()) : null;
  const refOf = (data, key) => key.startsWith("o:") ? data.overlays[Number(key.slice(2))]?.id ? `o:${data.overlays[Number(key.slice(2))].id}` : null : key;
  const canEnd = key => { const data = scene(); return key.startsWith("f:") || key.startsWith("o:") && connectable(data.overlays[Number(key.slice(2))]); };
  const save = (plan, ids = new Map()) => { commit({plan, ids}); refresh(); };

  const routesOf = data => cableRoutes(data.overlays, data.room);
  const percent = (data, points) => { const routes = routesOf(data); return points.map(point => snapToRoute(point, routes)).map(([x, y]) => ({x: x / data.room.width * 100, y: y / data.room.depth * 100})); };

  /** A device gets a name of its own (id) with its first cable. */
  function withIds(data, keys) {
    const ids = new Map();
    const overlays = data.overlays.map((item, index) => { if (!keys.includes(`o:${index}`) || !item || item.id) return item; const id = newId(); ids.set(index, id); return {...item, id}; });
    return {data: {...data, overlays}, ids};
  }
  function connect(from, to, bends, type = tool) {
    if (!editable() || !Object.hasOwn(cableTypes,type ?? "")) return false;
    const {data, ids} = withIds(scene(), [from, to]), ends = endsOf(data), a = refOf(data, from), b = refOf(data, to);
    const problem = connectProblem(data.plan, ends, type, a, b);
    if (problem) { tell(problem, "warning"); return false; }
    const id = newId();
    const plan = addCable(data.plan, {id, type, from: a, to: b, points: percent(data, bends)});
    chosen = id;
    select(null);
    save(plan, ids);
    const cable = plan.cables.at(-1);
    tell(`${localize(cableTypes[type].label)}-Kabel ${cable.name}: ${metres(cableLength(cable, ends, data.room, documentPlan(plan, ends)).needed)} mit Reserve.`);
    return true;
  }
  function bend(id, points) {
    const data = scene();
    save(bendCable(data.plan, id, percent(data, points)));
  }
  function choose(id) { if (chosen === id) return; picking = ""; typing = ""; chosen = id; if (id) select(null); refresh(); }
  function setTool(type) {
    tool = editable() && type !== tool ? type : null;
    if (tool) { hidden.delete(tool); chosen = null; }
    refresh();
    if (tool) tell(`${localize(cableTypes[tool].label)}: Gerät anklicken, dann das nächste. Klicks auf den Boden setzen Knicke, Esc bricht ab.`);
  }
  function remove(ids) { chosen = null; save(removeCables(scene().plan, ids)); }

  /** Drawing data for the plan views. */
  function drawing() {
    const data = scene(), ends = endsOf(data), leads = fixedLeads(data.full), lanes = new Map();
    if (chosen && !data.plan.cables.some(({id}) => id === chosen)) chosen = null;
    const items = data.plan.cables.filter(cable => !hidden.has(cable.type)).flatMap(cable => {
      const run = cableRun(cable, ends, data.room);
      if (!run) return [];
      const {needed} = cableLength(cable, ends, data.room, data.full), fixed = leads.get(cable.id) ?? [];
      // Cables in the same duct lie side by side.
      const way = run.legs.find(({route}) => route)?.route.key, lane = way ? lanes.get(way) ?? 0 : 0;
      if (way) lanes.set(way, lane + 1);
      return [{id: cable.id, type: cable.type, color: cableTypes[cable.type].color, path: run.path, ways: run.legs.map(leg => leg.way), lane: Math.min(lane, 5), bends: cable.points.map(({x, y}) => [x / 100 * data.room.width, y / 100 * data.room.depth]),
        fixed: {from: fixed.filter(({ref}) => ref === cable.from).reduce((sum, {length}) => sum + length, 0), to: fixed.filter(({ref}) => ref === cable.to).reduce((sum, {length}) => sum + length, 0)},
        from: ends.get(cable.from).key, to: ends.get(cable.to).key, label: labels || cable.id === chosen ? cable.name : "", title: `${cable.name} · ${localize(cableTypes[cable.type].label)} · ${cable.length || needed ? metres(cable.length ?? needed) : localize("festes Kabel am Gerät")}`}];
    });
    // Fixed cables that are not plugged in yet hang on their device as a short end.
    const loose = Object.entries(data.full.leads ?? {}).flatMap(([ref, list]) => {
      const used = [...leads.values()].flat().filter(lead => lead.ref === ref).length, all = list.flatMap(lead => Array(lead.count ?? 1).fill(lead));
      return ends.has(ref) ? all.slice(Math.min(used, all.length)).filter(lead => !hidden.has(lead.type)).map((lead, index) => ({key: ends.get(ref).key, color: cableTypes[lead.type].color, index, title: `${localize("Festes Kabel am Gerät")}: ${localize(cableTypes[lead.type].label)} · ${metres(lead.length)}${lead.plug ? ` · ${localize(plugLabel(lead.plug))}` : ""}`})) : [];
    });
    return {tool, color: tool ? cableTypes[tool].color : "", selected: chosen, items, loose};
  }

  /* ---------- bar ---------- */
  function renderBar() {
    bar.hidden = !editable();
    const types = el("div", "", "pgb-cable-types");
    types.setAttribute("role", "group");
    types.setAttribute("aria-label", localize("Kabel ziehen"));
    for (const type of cableTypeIds) {
      const node = button(cableTypes[type].label, () => setTool(type), "pgb-cable-type");
      node.style.setProperty("--cable", cableTypes[type].color);
      node.setAttribute("aria-pressed", String(tool === type));
      types.append(node);
    }
    const pick = button("Auswählen", () => setTool(null), "pgb-cable-pick");
    pick.setAttribute("aria-pressed", String(!tool));
    bar.replaceChildren(pick, el("strong", "Kabel ziehen"), types);
  }
  /** Which cables are shown; the host puts this next to its other layers. */
  function displayNodes() {
    const line = (text, on, run) => { const wrap = el("label", "", "pgb-room-check"), box = Object.assign(el("input"), {type: "checkbox", checked: on}); box.addEventListener("change", () => { run(box.checked); refresh(); }); wrap.append(box, document.createTextNode(localize(text))); return wrap; };
    const list = el("div", "", "pgb-cable-shown");
    list.append(...cableTypeIds.map(type => line(cableTypes[type].label, !hidden.has(type), on => { if (on) hidden.delete(type); else { hidden.add(type); if (tool === type) tool = null; } })), line("Kabelnamen", labels, on => { labels = on; }));
    return [el("strong", "Kabelarten"), list];
  }

  /* ---------- side panel ---------- */
  const row = (label, control) => { const wrap = el("label", "", "pgb-room-field wide"); wrap.append(el("span", label), control); return wrap; };
  function input(label, value, {type = "text", placeholder = "", min, max, step, maxLength = 200} = {}, apply) {
    const control = Object.assign(el("input"), {type, value: value ?? "", placeholder: localize(placeholder), disabled: !editable(), ...(type === "number" ? {min, max, step, inputMode: "decimal"} : {maxLength})});
    control.addEventListener("change", () => apply(type === "number" ? control.value === "" ? null : Math.min(max, Math.max(min, control.valueAsNumber)) : control.value.trim() || null));
    return row(label, control);
  }
  /**
   * Length in steps: list of the usual lengths, − and + go to the next one, "Andere Länge" opens a
   * number field. automatic: text for "no length given", without it a length is always set.
   */
  function lengthField(id, label, value, {lengths = usualLengths, automatic = "", start = null, max = 1000}, apply) {
    const wrap = el("div", "", "pgb-room-field wide pgb-length-field"), line = el("div", "", "pgb-length-steps"), list = el("select");
    const all = [...new Set([...lengths, ...(value ? [value] : [])])].sort((a, b) => a - b), from = value ?? start;
    list.setAttribute("aria-label", localize(label));
    if (automatic) list.append(new Option(automatic, "", false, !value));
    list.append(...all.map(length => new Option(metres(length), String(length), false, length === value)), new Option(localize("Andere Länge …"), "own"));
    const step = (text, name, next) => { const node = button(text, () => { typing = ""; apply(next); }); node.setAttribute("aria-label", localize(name)); node.disabled = !editable() || next === undefined; return node; };
    const smaller = lengths.filter(length => from !== null && length < from - 0.001).at(-1), bigger = from === null ? lengths[0] : lengths.find(length => length > from + 0.001);
    list.disabled = !editable();
    list.addEventListener("change", () => { if (list.value === "own") { typing = id; refresh(); } else { typing = ""; apply(list.value ? Number(list.value) : null); } });
    line.append(step("−", "Kürzer", smaller), list, step("+", "Länger", bigger));
    wrap.append(el("span", label), line);
    if (typing === id) {
      list.value = "own";
      const own = Object.assign(el("input"), {type: "number", min: 0.05, max, step: 0.05, value: value ?? "", inputMode: "decimal", placeholder: "m"});
      own.setAttribute("aria-label", localize("Eigene Länge (m)"));
      own.addEventListener("change", () => { typing = ""; if (own.valueAsNumber > 0) apply(Math.min(max, Math.max(0.05, own.valueAsNumber))); else refresh(); });
      wrap.append(own);
      queueMicrotask(() => own.isConnected && own.focus());
    }
    return wrap;
  }
  function check(label, on, apply) {
    const wrap = el("label", "", "pgb-room-field wide pgb-room-check"), box = Object.assign(el("input"), {type: "checkbox", checked: on, disabled: !editable()});
    box.addEventListener("change", () => apply(box.checked));
    wrap.append(box, el("span", label));
    return wrap;
  }
  const table = (rows, className = "") => { const list = el("dl", "", `pgb-cable-facts ${className}`); for (const [label, value] of rows) list.append(el("dt", label), named("dd", value)); return list; };
  /** A part of the side panel that can be folded; its state stays while the page is open. */
  function part(title, nodes, className = "") {
    const box = el("details", "", `pgb-panel-part ${className}`);
    box.open = opened[title] ?? false;
    box.addEventListener("toggle", () => { opened[title] = box.open; });
    const inside = el("div", "", "pgb-panel-body");
    inside.append(...nodes);
    box.append(el("summary", title), inside);
    return box;
  }
  /** Choice of a connector: shows its picture, a click opens all that fit the kind of cable. */
  function plugField(id, label, type, value, apply, {options = null, locked = false, note = ""} = {}) {
    const wrap = el("div", "", "pgb-plug-field"), open = picking === id;
    const face = (plug, run) => { const node = button("", run, "pgb-plug"); node.append(plugIcon(document, plug), el("span", plug ? plugLabel(plug) : "Noch nicht gewählt")); return node; };
    const current = face(value, () => { picking = open ? "" : id; refresh(); });
    current.classList.add("is-current");
    current.disabled = !editable() || locked;
    if (locked) { current.classList.add("is-locked"); current.append(lockIcon()); current.title = localize("Aus den Gerätedaten, nicht änderbar"); }
    else current.setAttribute("aria-expanded", String(open));
    const caption = el("span", label, "pgb-plug-label");
    if (label !== localize(label)) caption.textContent = localize(label);
    wrap.append(caption, current);
    if (note) wrap.append(el("small", note, "pgb-plug-note"));
    if (open && !locked) {
      const all = el("div", "", "pgb-plug-choice");
      all.setAttribute("role", "group");
      all.setAttribute("aria-label", localize("Stecker wählen"));
      const list = ["", ...(options ?? plugsFor(type))], rare = list.findIndex(isRarePlug);
      for (const [index, plug] of list.entries()) { if (index === rare) all.append(el("p", "Weitere Stecker", "pgb-plug-more")); const node = face(plug, () => { picking = ""; apply(plug || null); }); node.setAttribute("aria-pressed", String(plug === (value ?? ""))); all.append(node); }
      wrap.append(all);
    }
    return wrap;
  }
  function lockIcon() {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("class", "pgb-lock-icon");
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", localize("Gesperrt"));
    path.setAttribute("d", "M5 7V5a3 3 0 0 1 6 0v2M3.6 7h8.8v6.6H3.6z");
    icon.append(path);
    return icon;
  }
  /** Way out of a locked connector: an own copy of the device. */
  function copyNode(fixtureId) {
    if (!editable() || !fixtureId) return [];
    if (!duplicateDevice) return [el("p", "Stecker aus den Gerätedaten lassen sich nur in der PGB Light Software ändern: Gerät dort duplizieren.", "lp-caption")];
    return [button("Gerät duplizieren und Stecker ändern …", () => duplicateDevice(fixtureId))];
  }
  const choice = (label, value, options, apply) => { const control = el("select"); control.append(...options.map(([id, text]) => new Option(localize(text), id, false, id === value))); control.disabled = !editable(); control.addEventListener("change", () => apply(control.value)); return row(label, control); };

  const jump = key => { chosen = null; select(key); refresh(); };

  function cableNodes(data, ends, cable) {
    const {plan, full} = data, {way, needed, usual, fixed} = cableLength(cable, ends, data.room, full), shown = full.cables.find(({id}) => id === cable.id), known = full.documented.get(cable.id) ?? {}, a = ends.get(cable.from), b = ends.get(cable.to), {legs} = cableRun(cable, ends, data.room);
    const change = values => save(changeCable(plan, cable.id, values)), same = plan.cables.filter(item => item.type === cable.type && item.id !== cable.id);
    const title = named("h3", `${localize(cableTypes[cable.type].label)} · ${cable.name}`);
    const route = el("p", "", "pgb-cable-route");
    route.append(button("", () => jump(a.key), "pgb-link"), document.createTextNode(" → "), button("", () => jump(b.key), "pgb-link"));
    [a, b].forEach((end, index) => { const node = route.querySelectorAll("button")[index]; node.textContent = end.name; node.dataset.localized = ""; });
    const plugs = [["from", a], ["to", b]].map(([side, end]) => {
      const facts = known[side], note = !facts ? "" : facts.none ? "Laut Gerätedaten gibt es diesen Anschluss nicht." : facts.lead ? `Passend zum festen Kabel des Geräts mit ${localize(plugLabel(facts.lead))}` : facts.locked ? "Aus den Gerätedaten" : "Laut Gerätedaten sind diese Anschlüsse vorhanden.";
      return plugField(side, `Stecker an ${end.name}`, cable.type, shown.plugs?.[side], value => change({plugs: {...cable.plugs, [side]: value ?? undefined}}), {options: facts?.options.length ? facts.options : null, locked: Boolean(facts?.locked), note});
    });
    const fixedEnd = [["from", a], ["to", b]].find(([side, end]) => known[side]?.locked && end.fixture)?.[1];
    if (fixedEnd) plugs.push(...copyNode(fixedEnd.ref.slice(2)));
    if (editable() && cable.plugs && same.length) plugs.push(button("Für alle Kabel dieser Art übernehmen", () => { save({...plan, cables: plan.cables.map(item => item.type === cable.type ? {...item, plugs: cable.plugs} : item)}); tell(`Stecker für ${same.length + 1} Kabel übernommen.`); }));
    // How it is laid: once for the whole cable, or for every stretch between two bends.
    const ways = [["", "Automatisch"], ...cableWayIds.map(id => [id, cableWays[id].label])], laid = [];
    const spots = [a.short || a.name, ...cable.points.map((_, index) => `${localize("Knick")} ${index + 1}`), b.short || b.name];
    laid.push(choice(legs.length > 1 ? "Ganzes Kabel" : "Verlegt", legs.every(leg => leg.way === legs[0].way && leg.set) ? legs[0].way : "", ways, value => save(setWay(plan, cable.id, value ? {way: value} : {}))));
    if (legs.length === 1) laid.push(input("Verlegehöhe (m)", cable.ways?.[0]?.z ?? cable.z, {type: "number", min: 0, max: 60, step: 0.1, placeholder: legs[0].z === null ? "automatisch" : String(Math.round(legs[0].z * 100) / 100)}, value => save(setWay(plan, cable.id, {way: legs[0].set ? legs[0].way : undefined, z: value ?? undefined}))));
    else {
      const list = el("ol", "", "pgb-cable-legs");
      legs.forEach((leg, index) => {
        const line = el("li"), select = el("select"), high = Object.assign(el("input"), {type: "number", min: 0, max: 60, step: 0.1, value: leg.set && (cable.ways?.[index]?.z ?? cable.z) !== undefined ? cable.ways?.[index]?.z ?? cable.z : "", placeholder: leg.z === null ? localize("Höhe") : String(Math.round(leg.z * 100) / 100)});
        select.append(...ways.map(([id, text]) => new Option(id || !leg.way || leg.set ? localize(text) : `${localize(text)}: ${localize(cableWays[leg.way].label)}`, id, false, id === (leg.set ? leg.way : ""))));
        select.setAttribute("aria-label", `${localize("Verlegt")}: ${spots[index]} → ${spots[index + 1]}`);
        high.setAttribute("aria-label", `${localize("Verlegehöhe (m)")}: ${spots[index]} → ${spots[index + 1]}`);
        for (const control of [select, high]) control.disabled = !editable();
        select.addEventListener("change", () => save(setWay(plan, cable.id, select.value ? {way: select.value} : null, index)));
        high.addEventListener("change", () => save(setWay(plan, cable.id, {way: leg.set || leg.route ? leg.way : undefined, z: high.value === "" ? undefined : high.valueAsNumber}, index)));
        line.append(named("span", `${spots[index]} → ${spots[index + 1]}`), select, high);
        list.append(line);
      });
      laid.push(list);
    }
    const lead = el("div", "", "pgb-overview-actions");
    if (editable()) {
      if (ends.routes.length) lead.append(button("Über Kabelwege führen", () => { const next = layOverRoutes(cable, ends, data.room); if (!next.points.length) return tell("Der direkte Weg ist hier am kürzesten."); save({...plan, cables: plan.cables.map(item => item.id === cable.id ? next : item)}); }));
      if (cable.points.length) lead.append(button("Knicke entfernen", () => save(bendCable(plan, cable.id, []))));
    }
    const through = [...new Map(legs.filter(({route}) => route).map(({route}) => [route.key, route.name]))];
    if (through.length) { const line = el("p", "", "pgb-cable-route"); line.append(el("span", "Läuft durch:"), ...through.map(([key, name]) => { const node = button("", () => jump(key), "pgb-link"); node.textContent = name; node.dataset.localized = ""; return node; })); laid.push(line); }
    laid.push(lead, el("p", ends.routes.length ? "Ziehe einen Punkt des Kabels auf einen Kabelkanal oder eine Traverse, dann läuft es darin entlang." : "Tipp: Stelle unter „Hinzufügen“ einen Kabelkanal, eine Kabelrinne oder Traverse in den Plan. Kabel rasten darauf ein.", "lp-caption"));
    const actions = el("div", "", "pgb-overview-actions");
    if (editable()) actions.append(button("Kabel löschen", () => remove([cable.id])));
    return [title, route, table([["Weg im Plan", metres(way)], ...(fixed ? [["Festes Kabel am Gerät", metres(fixed)]] : []),
      ...(fixed && !needed ? [["Zusatzkabel", localize("nicht nötig")]] : [[`${localize(fixed ? "Zusatzkabel mit Reserve" : "Mit Reserve")} (${plan.reserve} %)`, metres(needed)], ["Passende Länge", metres(usual)]])]),
      part("Stecker", plugs), part("Länge und Inventar", lengthNodes(data, ends, cable, shown, {needed, usual, change})), part("Verlegung", laid),
      part("Name und Notiz", [input("Bezeichnung", cable.name, {maxLength: 30}, value => value && change({name: value})), input("Notiz", cable.note, {maxLength: 200}, value => change({note: value}))]),
      ...(photos ? [planPhotoGallery({photos: cable.photos, editable: editable(), onBusy: onPhotoBusy, save: images => {
        if (editable()) save(changeCable(scene().plan, cable.id, {photos: images}));
      }})] : []), actions];
  }

  /** Length in steps and the real cable from the inventory. */
  function lengthNodes(data, ends, cable, shown, {needed, usual, change}) {
    const nodes = [], list = stockList();
    if (cable.asset && cable.length) nodes.push(table([["Vorhandenes Kabel", `${cable.asset.label} · ${metres(cable.length)}`]]));
    else {
      if (cable.asset) nodes.push(table([["Vorhandenes Kabel", cable.asset.label]]));
      nodes.push(lengthField("cable", "Vorhandenes Kabel", cable.length, {automatic: needed ? `${localize("Offen")} (${metres(usual)})` : localize("Nicht nötig"), start: usual || null}, value => change({length: value})));
    }
    if (!stock) return nodes;
    if (!list) { nodes.push(button("Inventar laden", () => stock.load())); return nodes; }
    const options = stockFor(shown, data.full, ends, data.room, list), pick = el("select");
    const text = item => [item.label, item.meters ? metres(item.meters) : "", item.name, item.place, item.why.map(why => localize(why)).join(", ")].filter(Boolean).join(" · ");
    pick.append(new Option(localize("Nicht zugeordnet"), "", false, !cable.asset));
    for (const [state, title] of [["ok", "Passt"], ["check", "Bitte prüfen"], ["no", "Passt nicht"]]) {
      const rows = options.filter(item => item.state === state);
      if (!rows.length) continue;
      const group = el("optgroup");
      group.label = localize(title);
      group.append(...rows.slice(0, 200).map(item => { const option = new Option(text(item), item.id, false, item.id === cable.asset?.id); option.disabled = state === "no" && item.id !== cable.asset?.id; return option; }));
      pick.append(group);
    }
    if (cable.asset && !options.some(({id}) => id === cable.asset.id)) pick.append(new Option(`${cable.asset.label} · ${localize("nicht mehr im Inventar")}`, cable.asset.id, false, true));
    pick.disabled = !editable();
    pick.addEventListener("change", () => save(setStock(data.plan, cable.id, list.find(({id}) => id === pick.value) ?? null)));
    nodes.push(row("Kabel aus dem Inventar", pick));
    const mine = options.find(({id}) => id === cable.asset?.id);
    if (mine?.why.length) nodes.push(named("p", `${mine.label}: ${mine.why.map(why => localize(why)).join(", ")}.`, "lp-caption"));
    if (!options.length) nodes.push(el("p", "Im Inventar ist noch kein Kabel dieser Art erfasst.", "lp-caption"));
    if (cable.asset) { const line = el("div", "", "pgb-overview-actions"); line.append(button("Etikett …", () => stock.labels([cable.asset.id])), button("Im Inventar öffnen", () => stock.show(cable.asset.id))); nodes.push(line); }
    return nodes;
  }

  /** Cables that are fixed to the device: kind, length and connector of each one. */
  function leadNodes(data, key, ref) {
    const known = ref ? data.full.leads?.[ref]?.find(lead => lead.documented) : null, stored = ref ? data.plan.leads?.[ref] ?? [] : [], leads = known ? stored.filter(({type}) => type !== "power") : stored, nodes = [], fixture = data.fixtures.find(item => `f:${item.id}` === key);
    const store = next => { const {data: fresh, ids} = withIds(data, [key]); save(setLeads(fresh.plan, refOf(fresh, key), next), ids); };
    if (known) {
      const box = el("div", "", "pgb-lead is-documented");
      box.style.setProperty("--cable", cableTypes.power.color);
      box.append(named("strong", `${localize("Festes Kabel")}: ${localize(cableTypes.power.label)}`), table([["Länge", metres(known.length)]]),
        plugField("lead-known", "Stecker am Ende", "power", known.plug, value => store([...leads, ...(value ? [{type: "power", length: known.length, plug: value}] : [])]), {locked: !known.open, note: known.open ? "Der Stecker steht nicht in den Gerätedaten, bitte einmal wählen." : "Aus den Gerätedaten"}));
      nodes.push(box, ...copyNode(fixture?.id));
      const twins = known.open && known.plug && fixture?.profile ? data.fixtures.filter(item => item.profile === fixture.profile && item.id !== fixture.id) : [];
      if (twins.length && editable()) nodes.push(button(`Für ${twins.length} gleiche Geräte übernehmen`, () => { save(twins.reduce((next, item) => setLeads(next, `f:${item.id}`, [...(next.leads?.[`f:${item.id}`] ?? []).filter(({type}) => type !== "power"), {type: "power", length: known.length, plug: known.plug}]), data.plan)); tell(`Feste Kabel für ${twins.length + 1} Geräte eingetragen.`); }));
    }
    leads.forEach((lead, index) => {
      const put = values => store(stored.map(item => item === lead ? {...item, ...values} : item)), box = el("div", "", "pgb-lead");
      box.style.setProperty("--cable", cableTypes[lead.type].color);
      box.append(named("strong", `${localize("Festes Kabel")}: ${localize(cableTypes[lead.type].label)}`), lengthField(`lead-${index}`, "Länge", lead.length, {lengths: leadLengths, max: 100}, value => value && put({length: value})),
        plugField(`lead-${index}`, "Stecker am Ende", lead.type, lead.plug, value => put({plug: value ?? undefined})), check(lead.type === "dmx" ? "Zwei davon: Eingang und Ausgang" : "Zwei davon: Zuleitung und Weiterleitung", lead.count === 2, on => put({count: on ? 2 : undefined})));
      if (editable()) box.append(button("Festes Kabel entfernen", () => store(stored.filter(item => item !== lead))));
      nodes.push(box);
    });
    if (!editable()) return nodes;
    const add = el("select");
    add.setAttribute("aria-label", localize("Festes Kabel hinzufügen"));
    add.append(new Option(localize("+ Festes Kabel am Gerät …"), ""), ...cableTypeIds.filter(type => !known || type !== "power").map(type => new Option(localize(cableTypes[type].label), type)));
    add.addEventListener("change", () => { if (add.value) store([...stored, {type: add.value, length: add.value === "power" ? 1.5 : 0.5}]); });
    nodes.push(add);
    const twins = fixture?.profile && leads.length ? data.fixtures.filter(item => item.profile === fixture.profile && item.id !== fixture.id) : [];
    if (twins.length) nodes.push(button(`Für ${twins.length} gleiche Geräte übernehmen`, () => { save(twins.reduce((next, item) => setLeads(next, `f:${item.id}`, leads), data.plan)); tell(`Feste Kabel für ${twins.length + 1} Geräte eingetragen.`); }));
    return nodes;
  }

  /** The documented connectors of a device, with their pictures. */
  function jackNodes(fixture) {
    const {power, dmx} = fixture?.plugs ?? {}, rows = [["Stromeingang", power?.in], ["Stromausgang", power?.out], ["DMX-Eingang", dmx?.in], ["DMX-Ausgang", dmx?.out]].filter(([, list]) => list);
    if (!rows.length) return [];
    const box = el("div", "", "pgb-jacks"), list = el("dl");
    box.append(el("strong", "Anschlüsse laut Gerätedaten"));
    for (const [label, plugs] of rows) {
      const cell = el("dd");
      if (!plugs.length) cell.append(el("span", "nicht vorhanden"));
      for (const id of plugs) { const one = el("span", "", "pgb-jack"); one.append(plugIcon(document, id, 22), el("span", plugLabel(id))); cell.append(one); }
      list.append(el("dt", label), cell);
    }
    box.append(list);
    return [box, ...(fixture.plugs.lead ? [] : copyNode(fixture.id))];
  }

  /** What the wiring knows about a selected device; the host adds it to its usual settings. */
  function deviceNodes(key) {
    const data = scene(), ends = endsOf(data), index = key.startsWith("o:") ? Number(key.slice(2)) : -1, item = index < 0 ? null : data.overlays[index];
    if (item && routeKinds[item.kind]) {
      const inside = data.plan.cables.filter(cable => cableRun(cable, ends, data.room)?.legs.some(({route}) => route?.key === key)), actions = [];
      if (editable() && data.plan.cables.length) actions.push(button("Alle Kabel über Kabelwege führen", () => layAll()));
      return [part("Kabel darin", [...(inside.length ? [el("p", `Kabel auf diesem Weg: ${inside.length}`, "pgb-cable-total"), cableList(data, ends, inside)] : [el("p", "Noch keins. Zieh ein Kabel mit einem Klick auf diesen Kabelweg, oder ziehe einen Knick darauf.", "lp-caption")]), ...actions])];
    }
    if (!canEnd(key)) return [];
    const ref = refOf(data, key), mine = ref ? data.plan.cables.filter(cable => cable.from === ref || cable.to === ref) : [], end = ref ? ends.get(ref) : null, nodes = [];
    if (item && isSupply(item.kind)) nodes.push(input("Stromkreis", item.circuit, {maxLength: 40, placeholder: "z. B. Bühne links, F12"}, value => changeObject(index, {circuit: value ?? ""})),
      input("Absicherung (A)", item.amps, {type: "number", min: 1, max: 400, step: 1, placeholder: "z. B. 16"}, value => changeObject(index, {amps: value})));
    if (item && hasOutlets(item.kind)) nodes.push(input("Anzahl Steckplätze", item.outlets, {type: "number", min: 1, max: 64, step: 1, placeholder: "noch offen"}, value => changeObject(index, {outlets: value})));
    if (mine.length) nodes.push(cableList(data, ends, mine, ref));
    else nodes.push(el("p", "Noch kein Kabel. Wähle oben eine Kabelart und klicke dann auf zwei Geräte.", "lp-caption"));
    const own = values => { const {data: next, ids} = withIds(data, [key]); save(values(next.plan, refOf(next, key)), ids); };
    if (!item || !roles[item.kind]?.power && !roles[item.kind]?.only) {
      const profile = end?.watts ?? data.fixtures.find(fixture => `f:${fixture.id}` === key)?.watts ?? null;
      nodes.push(input("Leistung (W)", ref ? data.plan.watts?.[ref] : null, {type: "number", min: 1, max: 100000, step: 1, placeholder: profile ? `${profile} (laut Geräteprofil)` : "vom Typenschild"}, value => own((plan, target) => setWatts(plan, target, value))));
    }
    if (!item) nodes.push(...jackNodes(data.fixtures.find(fixture => `f:${fixture.id}` === key)));
    if (!item || !isSupply(item.kind)) nodes.push(...leadNodes(data, key, ref));
    if (!item) nodes.push(check("Braucht kein DMX-Kabel (Funk)", data.plan.free?.dmx?.includes(ref) ?? false, on => own((plan, target) => setFree(plan, target, "dmx", on))),
      check("Braucht kein Stromkabel (Akku)", data.plan.free?.power?.includes(ref) ?? false, on => own((plan, target) => setFree(plan, target, "power", on))));
    if (editable() && item && roles[item.kind]?.dmx) nodes.push(button("DMX-Verkabelung von hier vorschlagen", () => propose(key)));
    return [part("Anschlüsse und Kabel", nodes)];
  }
  function layAll() {
    const data = scene(), ends = endsOf(data);
    let moved = 0;
    // Cables with settings of their own stay as they are.
    const cables = data.plan.cables.map(cable => { if (cable.way || cable.ways || cable.z !== undefined) return cable; const next = layOverRoutes(cable, ends, data.room); if (JSON.stringify(next.points) !== JSON.stringify(cable.points)) moved++; return next; });
    if (!moved) return tell("Alle Kabel liegen schon auf dem besten Weg.");
    save({...data.plan, cables});
    tell(`${moved} Kabel neu verlegt. Mit „Rückgängig“ nimmst du alles zurück.`);
  }
  function cableList(data, ends, cables, from = null) {
    const list = el("ul", "", "pgb-cable-list");
    for (const cable of cables) {
      const line = el("li"), node = button("", () => choose(cable.id));
      node.style.setProperty("--cable", cableTypes[cable.type].color);
      const [a, b] = [ends.get(cable.from), ends.get(cable.to)];
      node.append(named("b", cable.name), named("span", from ? (cable.from === from ? b : a).name : `${a.short || a.name} → ${b.short || b.name}`), named("small", cable.length || cableLength(cable, ends, data.room, data.full).needed ? metres(cable.length ?? cableLength(cable, ends, data.room, data.full).needed) : localize("fest")));
      line.append(node);
      list.append(line);
    }
    return list;
  }
  function propose(key = null) {
    const {data, ids} = withIds(scene(), [...(key ? [key] : []), ...scene().overlays.flatMap((item, index) => roles[item?.kind]?.dmx && `o:${index}` !== key ? [`o:${index}`] : [])]), ends = endsOf(data);
    const all = [...ends.values()], source = key ? ends.get(refOf(data, key)) : all.find(end => roles[end.kind]?.dmx === "split") ?? all.find(end => roles[end.kind]?.dmx === "source");
    if (!source) return tell("Stelle zuerst ein DMX-Interface oder einen DMX-Splitter in den Plan.", "warning");
    let plan = data.plan, added = 0;
    const left = [], split = roles[source.kind].dmx === "split";
    const wired = new Set(plan.cables.filter(({type}) => type === "dmx").flatMap(({from, to}) => [from, to]));
    const crowded = split ? null : [...new Set(all.filter(end => end.fixture).map(end => end.universe))].map(universe => [universe, all.filter(end => end.fixture && end.universe === universe && !wired.has(end.ref) && !plan.free?.dmx?.includes(end.ref)).length]).find(([, count]) => count > dmxDevices);
    if (crowded) return tell(`Universum ${crowded[0]} hat ${crowded[1]} Geräte, an eine DMX-Linie passen 32. Stelle einen DMX-Splitter in den Plan und schlage die Kabel noch einmal vor.`, "warning");
    const feed = split && !wired.has(source.ref) && all.find(end => roles[end.kind]?.dmx === "source" && !wired.has(end.ref));
    if (feed) { plan = addCable(plan, {type: "dmx", from: feed.ref, to: source.ref}); added++; }
    for (const universe of [...new Set(all.filter(end => end.fixture).map(end => end.universe))].sort((a, b) => a - b)) {
      // An interface has one output; several universes need a splitter or node for each.
      if (added && roles[source.kind].dmx === "source" && source.kind !== "dmxNode") { left.push(universe); continue; }
      const result = suggestDmx(plan, ends, {source: source.ref, universe});
      plan = result.plan; added += result.added;
    }
    if (!added) return tell("Alle Scheinwerfer haben schon ein DMX-Kabel.");
    chosen = null;
    save(plan, ids);
    tell(`${added} DMX-Kabel vorgeschlagen, ausgehend von „${source.name}“.${left.length ? ` Universum ${left.join(", ")} braucht ein eigenes Interface.` : ""} Mit „Rückgängig“ nimmst du alles zurück.`);
  }

  const packRows = rows => rows.map(({type, length, count, plugs}) => {
    const line = el("li");
    line.style.setProperty("--cable", cableTypes[type].color);
    line.append(named("b", `${count} ×`), named("span", `${localize(cableTypes[type].label)} ${metres(length)}`));
    if (plugs) { const pair = el("span", "", "pgb-pack-plugs"); pair.append(...[plugs.from, plugs.to].map(id => plugIcon(document, id, 20)), named("small", plugPair(plugs, localize))); line.append(pair); }
    return line;
  });
  /** Which cables of the plan exist in the inventory and which are missing. */
  function stockNodes(data, ends) {
    const {plan, full} = data, list = stockList(), given = plan.cables.filter(({asset}) => asset), missing = missingStock(full, ends, data.room), open = missing.reduce((sum, item) => sum + item.count, 0), nodes = [], actions = el("div", "", "pgb-overview-actions");
    nodes.push(el("p", `Aus dem Inventar zugeordnet: ${given.length} von ${given.length + open} Kabeln`, "pgb-cable-total"));
    if (!list) actions.append(button("Inventar laden", () => stock.load()));
    else if (editable() && open) actions.append(button("Passende Kabel zuordnen", () => {
      const result = assignStock(plan, full, ends, data.room, list);
      if (!result.added) return tell("Im Inventar ist kein weiteres freies Kabel, das passt.");
      save(result.plan);
      tell(`${result.added} Kabel aus dem Inventar zugeordnet, ${result.left} fehlen noch. Mit „Rückgängig“ nimmst du alles zurück.`);
    }));
    if (given.length) actions.append(button("Kabeletiketten …", () => stock.labels(given.map(({asset}) => asset.id))));
    nodes.push(actions);
    const lost = list ? given.filter(({asset}) => !list.find(item => item.id === asset.id)?.usable) : [];
    if (lost.length) { const rows = el("div", "", "pgb-cable-findings"); rows.append(el("p", `Nicht mehr einsatzbereit oder nicht mehr im Inventar: ${lost.map(({name, asset}) => `${name} (${asset.label})`).join(", ")}.`, "pgb-stock-lost")); nodes.push(rows); }
    if (open) {
      const rows = el("ul", "", "pgb-pack-list");
      rows.append(...packRows(missing));
      nodes.push(el("strong", "Fehlt noch"), rows);
      if (list && editable() && stock.canCreate()) nodes.push(button("Diese Kabel im Inventar anlegen …", () => stock.create(missing, made => {
        const now = scene();
        save(made.reduce((next, {cable, asset}) => setStock(next, cable, asset), now.plan));
      })), el("p", "Neue Kabel bekommen Kennung und QR-Code wie im Inventar. Danach kannst du ihre Etiketten drucken.", "lp-caption"));
    } else if (!lost.length) nodes.push(el("p", "Alle Kabel sind im Inventar vorhanden.", "pgb-cable-fine"));
    return nodes;
  }

  /** Nothing is selected: state of the whole wiring. */
  function overviewNodes() {
    const data = scene(), ends = endsOf(data), {plan, full} = data, nodes = [el("h3", "Kabel und Strom")];
    if (!plan.cables.length) nodes.push(el("p", "So geht es: Stelle unter „Hinzufügen“ Steckdosen, Verteiler, DMX-Interface und Kabelwege in den Plan. Wähle dann eine Kabelart und klicke nacheinander auf zwei Geräte.", "lp-caption"));
    else {
      const total = plan.cables.reduce((sum, cable) => sum + (cable.length ?? cableLength(cable, ends, data.room, full).needed), 0);
      nodes.push(el("p", `${plan.cables.length} Kabel · ${metres(total)}`, "pgb-cable-total"));
    }
    const actions = el("div", "", "pgb-overview-actions");
    if (editable()) actions.append(button("DMX-Verkabelung vorschlagen", () => propose()));
    if (editable() && ends.routes.length && plan.cables.length) actions.append(button("Alle Kabel über Kabelwege führen", () => layAll()));
    if (onPrint && plan.cables.length) actions.append(button("Kabelplan drucken …", onPrint));
    nodes.push(actions);
    const findings = checkPlan(full, ends, data.room);
    if (findings.length) {
      const list = el("ul", "", "pgb-cable-findings");
      for (const item of findings) {
        const line = el("li", "", `is-${item.level}`), first = item.refs[0] ? ends.get(item.refs[0])?.key : null;
        const node = button(item.text, () => item.cables[0] ? choose(item.cables[0]) : first && jump(first));
        line.append(node);
        list.append(line);
      }
      nodes.push(part("Hinweise", [list]));
    } else if (plan.cables.length) nodes.push(el("p", "Keine Auffälligkeiten gefunden.", "pgb-cable-fine"));
    const local = value => value.toLocaleString(document.documentElement.lang || "de");
    if (plan.cables.length) {
      const list = el("ul", "", "pgb-pack-list");
      list.append(...packRows(shoppingList(full, ends, data.room)));
      nodes.push(part("Packliste", [list, input("Reserve (%)", plan.reserve, {type: "number", min: 0, max: 100, step: 5}, value => value !== null && save({...plan, reserve: value}))]));
    }
    if (stock && plan.cables.length) nodes.push(part("Inventar", stockNodes(data, ends)));
    const {rows} = circuits(plan, ends), power = rows.filter(entry => entry.users.length || entry.named);
    if (power.length) nodes.push(part("Stromkreise", [table(power.map(entry => [entry.name, `${local(entry.watts)} W${entry.limit ? ` / ${local(entry.limit)} W` : ""}${entry.open.length ? ` + ${entry.open.length} ${localize("ohne Angabe")}` : ""}`]), "is-named"),
      el("p", "Überschlag aus den eingetragenen Leistungen mit 230 V. Die elektrische Anlage prüft eine Elektrofachkraft.", "lp-caption")]));
    if (plan.cables.length) {
      const used = new Set(plan.cables.flatMap(cable => cableRun(cable, ends, data.room)?.legs.map(({way}) => way) ?? [])), look = el("ul", "", "pgb-way-legend");
      for (const way of ["", ...cableWayIds].filter(id => used.has(id))) { const line = el("li"), sample = document.createElementNS("http://www.w3.org/2000/svg", "svg"); sample.setAttribute("viewBox", "0 0 46 14"); sample.setAttribute("class", "pgb-way-sample"); for (const [className, extra] of [...(cableWays[way]?.cover ? [["cable-casing", {}]] : []), ["cable-line", cableWays[way]?.dash ? {"stroke-dasharray": cableWays[way].dash} : {}]]) { const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", "M4 7H42"); path.setAttribute("class", className); for (const [name, value] of Object.entries(extra)) path.setAttribute(name, value); sample.append(path); } line.append(sample, el("span", way ? cableWays[way].label : "Ohne Angabe")); look.append(line); }
      nodes.push(part("So liegen die Kabel", [look]), part("Alle Kabel", [cableList(data, ends, plan.cables)]));
    }
    return nodes;
  }

  return {
    bar, renderBar, displayNodes, drawing, deviceNodes, overviewNodes,
    connectBySelection(type, from, to) { return connect(from, to, [], type); },
    /** Nodes for the side panel when a cable is chosen, otherwise null. */
    cableNodes() { const data = scene(), cable = data.plan.cables.find(({id}) => id === chosen); return cable ? cableNodes(data, endsOf(data), cable) : null; },
    get tool() { return tool; }, get chosen() { return chosen; },
    clear() { tool = null; chosen = null; },
    /** Marks a cable in the plan and shows its details. */
    show(id) { tool = null; choose(id); },
    /** A device was chosen in the plan: the cable is no longer. */
    dropChoice() { chosen = null; picking = ""; typing = ""; },
    removeChosen() { if (!chosen || !editable()) return false; remove([chosen]); return true; },
    escape() { if (!tool && !chosen) return false; tool = null; chosen = null; refresh(); return true; },
    hooks: {can: canEnd, connect, bend, choose}
  };
}
import {planPhotoGallery} from "./protocol-photos.mjs";
