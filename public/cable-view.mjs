// Operating the cable plan: bar with the cable types, side panel with cable, device, findings and
// packing list. The same code runs in the app and on the web page; the host stores the plan.
import {localize} from "./i18n.mjs";
import {addCable, cableEnds, cableLength, cablePath, cableTypeIds, cableTypes, changeCable, checkPlan, circuits, connectable, connectProblem, dmxDevices, emptyPlan, hasOutlets, isSupply, newId, removeCables,
  roles, setFree, setWatts, shoppingList, suggestDmx} from "./cable-plan.mjs";
import {normalizeRoom, objectKinds} from "./room-model.mjs";

const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});
const named = (tag, text, className = "") => { const node = el(tag, text, className); node.dataset.localized = ""; return node; };
const button = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };
const metres = value => `${(Math.round(value * 10) / 10).toLocaleString(document.documentElement.lang || "de")} m`;
/** Things for power and signals that are offered directly in the bar. */
const offered = ["powerSocket", "floorSocket", "ceeSocket", "fuseBox", "multiSocket", "powerDistro", "dimmerPack", "usbDmxInterface", "dmxNode", "dmxSplitter", "dmxWall", "wirelessDmx", "networkSocket", "networkSwitch", "router", "lightComputer", "equipmentRack", "cableBridge"];

/**
 * getScene() → {room, fixtures (drawing data with universe and watts), overlays, plan}. commit({plan, ids}) stores one undo step; ids: Map of object index → new id.
 * heightOf(fixture) mounting height, addObject(kind), changeObject(index, values), editable(), refresh() redraws, tell(text, level), select(key), onPrint() optional.
 */
export function createCableDesk({getScene, commit, heightOf, addObject, changeObject, editable, refresh, tell, select, onPrint = null}) {
  let tool = null, chosen = null, labels = true;
  const hidden = new Set();
  const bar = el("div", "", "pgb-room-toolbar pgb-cable-bar");
  const scene = () => { const data = getScene(); return {...data, room: normalizeRoom(data.room), plan: data.plan ?? emptyPlan()}; };
  const endsOf = data => cableEnds({...data, heightOf});
  const refOf = (data, key) => key.startsWith("o:") ? data.overlays[Number(key.slice(2))]?.id ? `o:${data.overlays[Number(key.slice(2))].id}` : null : key;
  const canEnd = key => { const data = scene(); return key.startsWith("f:") || key.startsWith("o:") && connectable(data.overlays[Number(key.slice(2))]); };
  const save = (plan, ids = new Map()) => { commit({plan, ids}); refresh(); };

  /** A device gets a name of its own (id) with its first cable. */
  function withIds(data, keys) {
    const ids = new Map();
    const overlays = data.overlays.map((item, index) => { if (!keys.includes(`o:${index}`) || !item || item.id) return item; const id = newId(); ids.set(index, id); return {...item, id}; });
    return {data: {...data, overlays}, ids};
  }
  function connect(from, to, bends) {
    if (!editable() || !tool) return;
    const {data, ids} = withIds(scene(), [from, to]), ends = endsOf(data), a = refOf(data, from), b = refOf(data, to);
    const problem = connectProblem(data.plan, ends, tool, a, b);
    if (problem) return tell(problem, "warning");
    const id = newId();
    const plan = addCable(data.plan, {id, type: tool, from: a, to: b, points: bends.map(([x, y]) => ({x: x / data.room.width * 100, y: y / data.room.depth * 100}))});
    chosen = id;
    select(null);
    save(plan, ids);
    const cable = plan.cables.at(-1);
    tell(`${localize(cableTypes[tool].label)}-Kabel ${cable.name}: ${metres(cableLength(cable, ends, data.room, plan.reserve).needed)} mit Reserve.`);
  }
  function bend(id, points) {
    const data = scene();
    save(changeCable(data.plan, id, {points: points.map(([x, y]) => ({x: x / data.room.width * 100, y: y / data.room.depth * 100}))}));
  }
  function choose(id) { if (chosen === id) return; chosen = id; if (id) select(null); refresh(); }
  function setTool(type) {
    tool = editable() && type !== tool ? type : null;
    if (tool) { hidden.delete(tool); chosen = null; }
    refresh();
    if (tool) tell(`${localize(cableTypes[tool].label)}: Gerät anklicken, dann das nächste. Klicks auf den Boden setzen Knicke, Esc bricht ab.`);
  }
  function remove(ids) { chosen = null; save(removeCables(scene().plan, ids)); }

  /** Drawing data for the plan views. */
  function drawing() {
    const data = scene(), ends = endsOf(data);
    if (chosen && !data.plan.cables.some(({id}) => id === chosen)) chosen = null;
    return {tool, color: tool ? cableTypes[tool].color : "", selected: chosen, items: data.plan.cables.filter(cable => !hidden.has(cable.type)).flatMap(cable => {
      const path = cablePath(cable, ends, data.room);
      if (!path) return [];
      const {needed} = cableLength(cable, ends, data.room, data.plan.reserve);
      return [{id: cable.id, type: cable.type, color: cableTypes[cable.type].color, path, bends: cable.points.map(({x, y}) => [x / 100 * data.room.width, y / 100 * data.room.depth]),
        from: ends.get(cable.from).key, to: ends.get(cable.to).key, label: labels || cable.id === chosen ? cable.name : "", title: `${cable.name} · ${localize(cableTypes[cable.type].label)} · ${metres(cable.length ?? needed)}`}];
    })};
  }

  /* ---------- bar ---------- */
  function renderBar() {
    const types = el("div", "", "pgb-cable-types");
    types.setAttribute("role", "group");
    types.setAttribute("aria-label", localize("Kabel ziehen"));
    for (const type of cableTypeIds) {
      const node = button(cableTypes[type].label, () => setTool(type), "pgb-cable-type");
      node.style.setProperty("--cable", cableTypes[type].color);
      node.setAttribute("aria-pressed", String(tool === type));
      types.append(node);
    }
    const add = document.createElement("select");
    add.setAttribute("aria-label", localize("Steckdose, Verteiler oder Gerät hinzufügen"));
    add.append(new Option(localize("+ Steckdose, Verteiler …"), ""), ...offered.filter(kind => objectKinds[kind]).map(kind => new Option(localize(objectKinds[kind].label), kind)));
    add.addEventListener("change", () => { const kind = add.value; add.value = ""; if (kind) { tool = null; chosen = null; addObject(kind); } });
    const shown = el("details", "", "pgb-plan-layers"), list = el("div");
    shown.open = bar.querySelector("details")?.open ?? false;
    const check = (text, on, run) => { const wrap = el("label", "", "pgb-room-check"), box = Object.assign(el("input"), {type: "checkbox", checked: on}); box.addEventListener("change", () => { run(box.checked); refresh(); }); wrap.append(box, document.createTextNode(localize(text))); return wrap; };
    list.append(...cableTypeIds.map(type => check(cableTypes[type].label, !hidden.has(type), on => { if (on) hidden.delete(type); else { hidden.add(type); if (tool === type) tool = null; } })), check("Kabelnamen", labels, on => { labels = on; }));
    shown.append(el("summary", "Anzeigen"), list);
    bar.replaceChildren(...(editable() ? [el("strong", "Kabel ziehen"), types, add] : []), shown);
  }

  /* ---------- side panel ---------- */
  const row = (label, control) => { const wrap = el("label", "", "pgb-room-field wide"); wrap.append(el("span", label), control); return wrap; };
  function input(label, value, {type = "text", placeholder = "", min, max, step, maxLength = 200} = {}, apply) {
    const control = Object.assign(el("input"), {type, value: value ?? "", placeholder: localize(placeholder), disabled: !editable(), ...(type === "number" ? {min, max, step, inputMode: "decimal"} : {maxLength})});
    control.addEventListener("change", () => apply(type === "number" ? control.value === "" ? null : Math.min(max, Math.max(min, control.valueAsNumber)) : control.value.trim() || null));
    return row(label, control);
  }
  function check(label, on, apply) {
    const wrap = el("label", "", "pgb-room-field wide pgb-room-check"), box = Object.assign(el("input"), {type: "checkbox", checked: on, disabled: !editable()});
    box.addEventListener("change", () => apply(box.checked));
    wrap.append(box, el("span", label));
    return wrap;
  }
  const table = (rows, className = "") => { const list = el("dl", "", `pgb-cable-facts ${className}`); for (const [label, value] of rows) list.append(el("dt", label), named("dd", value)); return list; };
  const jump = key => { chosen = null; select(key); refresh(); };

  function cableNodes(data, ends, cable) {
    const {way, needed, usual} = cableLength(cable, ends, data.room, data.plan.reserve), a = ends.get(cable.from), b = ends.get(cable.to);
    const change = values => save(changeCable(data.plan, cable.id, values));
    const title = named("h3", `${localize(cableTypes[cable.type].label)} · ${cable.name}`);
    const route = el("p", "", "pgb-cable-route");
    route.append(button("", () => jump(a.key), "pgb-link"), document.createTextNode(" → "), button("", () => jump(b.key), "pgb-link"));
    [a, b].forEach((end, index) => { const node = route.querySelectorAll("button")[index]; node.textContent = end.name; node.dataset.localized = ""; });
    const actions = el("div", "", "pgb-overview-actions");
    if (editable()) actions.append(...(cable.points.length ? [button("Knicke entfernen", () => change({points: []}))] : []), button("Kabel löschen", () => remove([cable.id])));
    return [title, route, table([["Weg im Plan", metres(way)], [`${localize("Mit Reserve")} (${data.plan.reserve} %)`, metres(needed)], ["Passende Länge", metres(usual)]]),
      input("Bezeichnung", cable.name, {maxLength: 30}, value => value && change({name: value})),
      input("Vorhandenes Kabel (m)", cable.length, {type: "number", min: 0.1, max: 1000, step: 0.5, placeholder: "noch offen"}, value => change({length: value})),
      input("Verlegehöhe (m)", cable.z, {type: "number", min: 0, max: 60, step: 0.1, placeholder: "automatisch"}, value => change({z: value})),
      input("Stecker", cable.plug, {maxLength: 40, placeholder: "z. B. XLR 3-polig, powerCON"}, value => change({plug: value})),
      input("Notiz", cable.note, {maxLength: 200}, value => change({note: value})),
      el("p", "Ziehe einen Punkt des Kabels, um es an Wand oder Traverse entlangzuführen. 0 m Verlegehöhe bedeutet am Boden.", "lp-caption"), actions];
  }

  /** What the cable plan knows about a selected device; added to its usual settings. */
  function deviceNodes(key) {
    const data = scene(), ends = endsOf(data);
    if (!canEnd(key)) return [];
    const item = key.startsWith("o:") ? data.overlays[Number(key.slice(2))] : null, index = item ? Number(key.slice(2)) : -1;
    const ref = refOf(data, key), mine = ref ? data.plan.cables.filter(cable => cable.from === ref || cable.to === ref) : [], end = ref ? ends.get(ref) : null;
    const nodes = [el("h4", "Anschlüsse")];
    if (item && isSupply(item.kind)) nodes.push(input("Stromkreis", item.circuit, {maxLength: 40, placeholder: "z. B. Bühne links, F12"}, value => changeObject(index, {circuit: value ?? ""})),
      input("Absicherung (A)", item.amps, {type: "number", min: 1, max: 400, step: 1, placeholder: "z. B. 16"}, value => changeObject(index, {amps: value})));
    if (item && hasOutlets(item.kind)) nodes.push(input("Anzahl Steckplätze", item.outlets, {type: "number", min: 1, max: 64, step: 1, placeholder: "noch offen"}, value => changeObject(index, {outlets: value})));
    const own = values => { const {data: next, ids} = withIds(data, [key]); save(values(next.plan, refOf(next, key)), ids); };
    if (!item || !roles[item.kind]?.power && !roles[item.kind]?.only) {
      const profile = end?.watts ?? data.fixtures.find(fixture => `f:${fixture.id}` === key)?.watts ?? null;
      nodes.push(input("Leistung (W)", ref ? data.plan.watts?.[ref] : null, {type: "number", min: 1, max: 100000, step: 1, placeholder: profile ? `${profile} (laut Geräteprofil)` : "vom Typenschild"}, value => own((plan, target) => setWatts(plan, target, value))));
    }
    if (!item) nodes.push(check("Braucht kein DMX-Kabel (Funk)", data.plan.free?.dmx?.includes(ref) ?? false, on => own((plan, target) => setFree(plan, target, "dmx", on))),
      check("Braucht kein Stromkabel (Akku)", data.plan.free?.power?.includes(ref) ?? false, on => own((plan, target) => setFree(plan, target, "power", on))));
    if (mine.length) nodes.push(cableList(data, ends, mine, ref));
    else nodes.push(el("p", "Noch kein Kabel. Wähle oben eine Kabelart und klicke dann auf zwei Geräte.", "lp-caption"));
    if (editable() && item && roles[item.kind]?.dmx) nodes.push(button("DMX-Verkabelung von hier vorschlagen", () => propose(key)));
    return nodes;
  }
  function cableList(data, ends, cables, from = null) {
    const list = el("ul", "", "pgb-cable-list");
    for (const cable of cables) {
      const line = el("li"), node = button("", () => choose(cable.id));
      node.style.setProperty("--cable", cableTypes[cable.type].color);
      const [a, b] = [ends.get(cable.from), ends.get(cable.to)];
      node.append(named("b", cable.name), named("span", from ? (cable.from === from ? b : a).name : `${a.short || a.name} → ${b.short || b.name}`), named("small", metres(cable.length ?? cableLength(cable, ends, data.room, data.plan.reserve).needed)));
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

  function overviewNodes() {
    const data = scene(), ends = endsOf(data), {plan} = data, nodes = [el("h3", "Kabelplan")];
    if (!plan.cables.length) nodes.push(el("p", "So geht es: Stelle Steckdosen, Verteiler und DMX-Interface in den Plan. Wähle oben eine Kabelart und klicke dann nacheinander auf zwei Geräte.", "lp-caption"));
    else {
      const total = plan.cables.reduce((sum, cable) => sum + (cable.length ?? cableLength(cable, ends, data.room, plan.reserve).needed), 0);
      nodes.push(el("p", `${plan.cables.length} Kabel · ${metres(total)}`, "pgb-cable-total"));
    }
    const findings = checkPlan(plan, ends, data.room);
    if (findings.length) {
      const list = el("ul", "", "pgb-cable-findings");
      for (const item of findings) {
        const line = el("li", "", `is-${item.level}`), first = item.refs[0] ? ends.get(item.refs[0])?.key : null;
        const node = button(item.text, () => item.cables[0] ? choose(item.cables[0]) : first && jump(first));
        line.append(node);
        list.append(line);
      }
      nodes.push(el("h4", "Hinweise"), list);
    } else if (plan.cables.length) nodes.push(el("p", "Keine Auffälligkeiten gefunden.", "pgb-cable-fine"));
    const {rows} = circuits(plan, ends), power = rows.filter(entry => entry.users.length || entry.named);
    if (power.length) nodes.push(el("h4", "Stromkreise"), table(power.map(entry => [entry.name, `${entry.watts.toLocaleString(document.documentElement.lang || "de")} W${entry.limit ? ` / ${entry.limit.toLocaleString(document.documentElement.lang || "de")} W` : ""}${entry.open.length ? ` + ${entry.open.length} ${localize("ohne Angabe")}` : ""}`]), "is-named"),
      el("p", "Überschlag aus den eingetragenen Leistungen mit 230 V. Die elektrische Anlage prüft eine Elektrofachkraft.", "lp-caption"));
    if (plan.cables.length) {
      const box = el("details", "", "pgb-cable-all");
      box.append(el("summary", "Alle Kabel"), cableList(data, ends, plan.cables));
      nodes.push(el("h4", "Packliste"), table(shoppingList(plan, ends, data.room).map(({type, length, count}) => [cableTypes[type].label, `${count} × ${metres(length)}`])), box);
    }
    nodes.push(input("Reserve (%)", plan.reserve, {type: "number", min: 0, max: 100, step: 5}, value => value !== null && save({...plan, reserve: value})));
    const actions = el("div", "", "pgb-overview-actions");
    if (editable()) actions.append(button("DMX-Verkabelung vorschlagen", () => propose()));
    if (onPrint && plan.cables.length) actions.append(button("Kabelplan drucken …", onPrint));
    nodes.push(actions);
    return nodes;
  }

  return {
    bar, renderBar, drawing, deviceNodes, overviewNodes,
    /** Nodes for the side panel when a cable is chosen, otherwise null. */
    cableNodes() { const data = scene(), cable = data.plan.cables.find(({id}) => id === chosen); return cable ? cableNodes(data, endsOf(data), cable) : null; },
    get tool() { return tool; }, get chosen() { return chosen; },
    clear() { tool = null; chosen = null; },
    /** A device was chosen in the plan: the cable is no longer. */
    dropChoice() { chosen = null; },
    removeChosen() { if (!chosen || !editable()) return false; remove([chosen]); return true; },
    escape() { if (!tool && !chosen) return false; tool = null; chosen = null; refresh(); return true; },
    hooks: {can: canEnd, connect, bend, choose}
  };
}
