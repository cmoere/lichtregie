import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";
import {attachActionIcon} from "./icons.mjs";

const svgNS = "http://www.w3.org/2000/svg";
const limit = 4096;
const nodeWidth = 144;
const nodeHeight = 58;
const signals = new Map([
  ["DMX", "dmx"], ["Strom", "power"], ["Netzwerk", "network"], ["Audio", "audio"],
  ["Video", "video"], ["USB", "usb"], ["Sonstiges", "other"]
]);
const icons = {
  device: "M3 5h18v13H3z M9 22h6 M12 18v4 M7 9h10 M7 13h8",
  light: "M5 8h6l6 3v7l-6 3H5z M16 12l5-3 M16 15h6 M16 18l5 3 M8 8V4h10",
  network: "M8 3h8v6H8z M2 15h8v6H2z M14 15h8v6h-8z M12 9v3 M6 15v-3h12v3",
  power: "M13 2l-8 12h6l-1 8 9-12h-6z",
  location: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  case: "M3 7h18v14H3z M8 7V3h8v4 M3 12h18 M9 12v3h6v-3"
};
const phases = new Map([["", "Offen"], ["single", "Einphasig"], ["three", "Dreiphasig"]]);
const viewState = new WeakMap();
const localeNumber = new Intl.NumberFormat(uiLocale, {maximumFractionDigits: 2});

function node(tag, value = "", className) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function wrap(tag, className, ...children) {
  const element = node(tag, "", className);
  element.append(...children);
  return element;
}

function svg(tag, attributes = {}, value = "") {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, setting] of Object.entries(attributes)) element.setAttribute(name, setting);
  if (value) element.textContent = value;
  return element;
}

function button(label, click) {
  const element = node("button", label);
  element.type = "button";
  element.addEventListener("click", click);
  return attachActionIcon(element,label);
}

function field(label, control) {
  control.setAttribute("aria-label",label);
  return wrap("label", "", node("span", label), control);
}

function input(type, value, options = {}) {
  const control = node("input");
  control.type = type;
  Object.assign(control, options);
  control.value = value ?? "";
  return control;
}

function select(options, selected) {
  const control = node("select");
  for (const [value, label] of options) control.add(new Option(label, value));
  if (selected !== undefined && selected !== null) control.value = selected;
  return control;
}

function textarea(value) {
  const control = node("textarea");
  control.value = value ?? "";
  control.rows = 2;
  control.maxLength = 1000;
  return control;
}

function form(title, fields, submit, close) {
  const save = node("button", "Speichern");
  save.type = "submit";
  const editor = wrap("form", "ivp-editor", node("h3", title),
    wrap("div", "iv-fields", ...fields.map(([, title, control]) => field(title, control))),
    wrap("div", "ivp-actions", save, button("Abbrechen", close)));
  editor.addEventListener("submit", event => {
    event.preventDefault();
    submit(Object.fromEntries(fields.map(([key, , control]) => [key, control.type === "number"
      ? control.value === "" ? null : control.valueAsNumber
      : control.value])));
  });
  return editor;
}

function table(columns, rows) {
  const head = node("tr");
  for (const title of columns) {
    const cell = node("th", title);
    cell.scope = "col";
    head.append(cell);
  }
  const body = node("tbody");
  for (const row of rows) {
    const line = node("tr");
    for (const value of row) line.append(wrap("td", "", value));
    body.append(line);
  }
  return wrap("div", "iv-table ivp-table", wrap("table", "", wrap("thead", "", head), body));
}

const formatNumber = (value, unit) => value == null ? "Offen" : localeNumber.format(value) + " " + unit;
const independent = item => item?.safety?.classification === "independent";
const noShowControl = "Durch Showsteuerung nicht steuerbar";
const assetTitle = asset => asset ? [asset.label, asset.data.name, asset.status === "archived" && "Archiviert",
  independent(asset) && noShowControl].filter(Boolean).join(" · ") : "Unbekanntes Objekt";
const compactText = (value, max) => value.length > max ? value.slice(0, max - 1) + "…" : value;
const forInstallation = (rows, installation) => rows.filter(row => row.installation === installation);

function availablePosition(placed, index) {
  for (let candidate = index; ; candidate += 1) {
    const columns = 4;
    const x = 26 + (candidate % columns) * 157;
    const y = 30 + Math.floor(candidate / columns) * 84;
    if (y > limit) return {x, y: limit};
    if (!placed.some(row => Math.abs(row.x - x) < nodeWidth + 8 && Math.abs(row.y - y) < nodeHeight + 8)) return {x, y};
  }
}

export function getPlanGraph(snapshot, installation) {
  const planning = snapshot.planning ?? {};
  const assets = new Map(snapshot.assets.map(asset => [asset.id, asset]));
  const ports = new Map(snapshot.ports.map(port => [port.id, port]));
  const saved = new Map(forInstallation(planning.positions ?? [], installation).map(row => [row.asset, row]));
  const ids = new Set(saved.keys());
  for (const rows of [snapshot.links, planning.loads ?? [], planning.network ?? []]) {
    for (const row of forInstallation(rows, installation)) ids.add(row.asset);
  }
  const edges = [];
  for (const connection of forInstallation(snapshot.connections, installation)) {
    const a = ports.get(connection.end_a);
    const b = ports.get(connection.end_b);
    const cable = assets.get(connection.cable);
    if (!a || !b || !cable || !assets.has(a.asset) || !assets.has(b.asset)) continue;
    ids.add(a.asset);
    ids.add(b.asset);
    edges.push({connection, a, b, cable, cableA: ports.get(connection.cable_a), cableB: ports.get(connection.cable_b), signal: a.signal});
  }
  const nodes = [];
  const occupied = [...saved.values()];
  let autoIndex = 0;
  for (const asset of [...ids].map(id => assets.get(id)).filter(Boolean).sort((a, b) => a.label.localeCompare(b.label, "de", {numeric: true}))) {
    const position = saved.get(asset.id);
    const coordinates = position ?? availablePosition(occupied, autoIndex++);
    if (!position) occupied.push(coordinates);
    nodes.push({asset, x: coordinates.x, y: coordinates.y, saved: Boolean(position)});
  }
  return {nodes, edges};
}

function iconName(asset) {
  if (asset.kind !== "device") return asset.kind;
  if (["NET", "AP", "RT", "SW", "NAS", "SRV"].includes(asset.code)) return "network";
  if (["PD", "USV", "UVT", "SK", "TRF", "NT"].includes(asset.code)) return "power";
  if (["M", "MH", "MW", "P", "F", "L", "ST", "UV", "SP", "PX"].includes(asset.code)) return "light";
  return "device";
}

function connectionText(edge, assets) {
  const cablePort = end => end ? end.name + " (" + end.connector + ")" : "Offen";
  return [
    assetTitle(edge.cable), edge.signal, edge.connection.status === "planned" ? "Geplant" : "Dokumentiert",
    edge.connection.safetyIndependent ? noShowControl : "",
    assetTitle(assets.get(edge.a.asset)) + " / " + edge.a.name,
    assetTitle(assets.get(edge.b.asset)) + " / " + edge.b.name,
    "Kabelende A: " + cablePort(edge.cableA),
    "Kabelende B: " + cablePort(edge.cableB)
  ].filter(Boolean).join(" · ");
}

function edgeGeometry(a, b) {
  const midY = nodeHeight / 2;
  if (a === b) {
    return {
      curve: "M " + (a.x + nodeWidth) + " " + (a.y + midY) + " q 56 -56 4 -78 q -38 -14 -72 48",
      x: a.x + nodeWidth + 28, y: a.y - 20
    };
  }
  const direction = a.x <= b.x ? 1 : -1;
  const separated = Math.abs(b.x - a.x) > nodeWidth;
  const from = a.x + (separated && direction < 0 ? 0 : nodeWidth);
  const to = b.x + (separated && direction > 0 ? 0 : nodeWidth);
  const reach = separated ? Math.max(19, Math.abs(to - from) / 2) * direction : 55;
  const firstY = a.y + midY;
  const lastY = b.y + midY;
  return {
    curve: ["M", from, firstY, "C", from + reach, firstY, to + (separated ? -reach : reach), lastY, to, lastY].join(" "),
    x: (from + to) / 2 + (separated ? 0 : 42), y: (firstY + lastY) / 2 - 7
  };
}

function renderMap(context, content) {
  const {snapshot, installation, state, assets, canEdit, save} = context;
  const graph = getPlanGraph(snapshot, installation);
  const points = new Map(graph.nodes.map(row => [row.asset.id, row]));
  const details = node("div", "", "ivp-inspector");
  const canvas = node("div", "", "ivp-canvas");
  const layers = wrap("fieldset", "ivp-layers", node("legend", "Signalebenen"));
  const wide = Math.max(660, ...graph.nodes.map(row => row.x + nodeWidth + 90));
  const high = Math.max(292, ...graph.nodes.map(row => row.y + nodeHeight + 45));
  const drawing = svg("svg", {viewBox: "0 0 " + wide + " " + high, width: wide, height: high,
    role: "group", "aria-label": "Grafischer Anlagenplan", "class": "ivp-drawing"});
  const zoom = select([[0.5, "50 %"], [0.75, "75 %"], [1, "100 %"], [1.25, "125 %"], [1.5, "150 %"]], state.zoom);
  function setZoom() {
    state.zoom = Number(zoom.value);
    drawing.style.width = wide * state.zoom + "px";
    drawing.style.height = high * state.zoom + "px";
  }
  zoom.addEventListener("change", setZoom);
  setZoom();
  const settings = wrap("div", "ivp-map-settings", field("Zoom", zoom));
  const available = [...assets.values()].filter(asset => ["device", "location", "case"].includes(asset.kind)
    && asset.status !== "archived" && !points.has(asset.id));
  if (canEdit && available.length) {
    const picker = select([["", "Inventarobjekt wählen"], ...available.map(asset => [asset.id, assetTitle(asset)])]);
    const add = button("Im Plan platzieren", () => save("plan-set-position", {
      asset: picker.value, ...availablePosition(graph.nodes, 0)
    }));
    add.disabled = true;
    picker.addEventListener("change", () => { add.disabled = !picker.value; });
    settings.append(wrap("div", "ivp-add-position", field("Inventarobjekt", picker), add));
  }

  const edgeGroups = new Map();
  const edgeMarks = [];
  const nodeGroup = svg("g");
  const representation = new Map();
  for (const [signal, key] of signals) {
    const check = input("checkbox", "");
    check.checked = state.layers.has(signal);
    const caption = wrap("span", "ivp-layer-name", node("span", "", "ivp-swatch ivp-signal-" + key), node("span", signal));
    layers.append(wrap("label", "", check, caption));
    const group = svg("g", {"class": "ivp-signal-" + key, "aria-label": signal});
    const applyVisibility = () => {
      group.style.display = check.checked ? "" : "none";
      if (check.checked) state.layers.add(signal);
      else state.layers.delete(signal);
    };
    check.addEventListener("change", applyVisibility);
    applyVisibility();
    edgeGroups.set(signal, group);
    drawing.append(group);
  }
  const labels = input("checkbox", "");
  labels.checked = state.labels;
  function applyLabels() {
    state.labels = labels.checked;
    drawing.classList.toggle("ivp-edge-labels", state.labels);
  }
  labels.addEventListener("change", applyLabels);
  layers.append(wrap("label", "", labels, node("span", "Kabelkennungen")));
  applyLabels();

  function selectNode(id) {
    state.selection.set(installation, {asset: id});
    for (const [key, mark] of representation) mark.classList.toggle("ivp-node-selected", key === id);
    for (const {group} of edgeMarks) group.classList.remove("ivp-edge-selected");
    const row = points.get(id);
    const {asset} = row;
    const related = graph.edges.filter(edge => edge.a.asset === id || edge.b.asset === id);
    details.replaceChildren(node("h3", assetTitle(asset)),
      node("p", row.saved ? "Position gespeichert" : "Automatisch angeordnet", "ivp-muted"));
    if (canEdit && asset.status !== "archived") {
      const coordinateOptions = {required: true, min: 0, max: limit, step: "any"};
      const x = input("number", row.x, coordinateOptions);
      const y = input("number", row.y, coordinateOptions);
      const apply = node("button", "Position speichern");
      apply.type = "submit";
      const editor = wrap("form", "ivp-position", field("X", x), field("Y", y), apply);
      editor.addEventListener("submit", event => {
        event.preventDefault();
        save("plan-set-position", {asset: id, x: x.valueAsNumber, y: y.valueAsNumber});
      });
      details.append(editor);
    }
    if (row.saved && canEdit) {
      details.append(button("Gespeicherte Position entfernen", async () => {
        if (await ask("Diese Position aus dem Anlagenplan entfernen?")) save("plan-remove-position", {asset: id});
      }));
    }
    if (related.length) {
      details.append(node("h4", "Verbindungen"),
        wrap("ul", "ivp-connection-list", ...related.map(edge => wrap("li", "",
          button(edge.cable.label + " · " + edge.signal, () => selectEdge(edge))))));
    }
  }

  function selectEdge(edge) {
    state.selection.set(installation, {cable: edge.cable.id});
    for (const mark of representation.values()) mark.classList.remove("ivp-node-selected");
    for (const mark of edgeMarks) mark.group.classList.toggle("ivp-edge-selected", mark.edge === edge);
    details.replaceChildren(node("h3", assetTitle(edge.cable)), node("p", connectionText(edge, assets)));
    details.append(wrap("div", "ivp-actions",
      button("Geräteanschluss A", () => selectNode(edge.a.asset)),
      button("Geräteanschluss B", () => selectNode(edge.b.asset))));
  }

  for (const edge of graph.edges) {
    const group = svg("g", {"class": "ivp-edge" + (edge.connection.status === "planned" ? " ivp-edge-planned" : ""),
      tabindex: "0", role: "button", "aria-label": connectionText(edge, assets)});
    const route = svg("path", {"class": "ivp-edge-stroke"});
    const target = svg("path", {"class": "ivp-edge-target"});
    const label = svg("text", {"class": "ivp-edge-label", "text-anchor": "middle"},
      edge.cable.label + (edge.connection.safetyIndependent ? " · Gesperrt" : ""));
    group.append(svg("title", {}, connectionText(edge, assets)), route, target, label);
    group.addEventListener("click", () => selectEdge(edge));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectEdge(edge);
      }
    });
    edgeMarks.push({edge, group, route, target, label});
    (edgeGroups.get(edge.signal) ?? edgeGroups.get("Sonstiges")).append(group);
  }

  function refreshEdges(changed) {
    for (const {edge, route, target, label} of edgeMarks) {
      if (changed && edge.a.asset !== changed && edge.b.asset !== changed) continue;
      const geometry = edgeGeometry(points.get(edge.a.asset), points.get(edge.b.asset));
      route.setAttribute("d", geometry.curve);
      target.setAttribute("d", geometry.curve);
      label.setAttribute("x", geometry.x);
      label.setAttribute("y", geometry.y);
    }
  }

  function drag(group, item) {
    const {id} = item.asset;
    let active;
    const localPoint = event => new DOMPoint(event.clientX, event.clientY).matrixTransform(drawing.getScreenCTM().inverse());
    const move = event => {
      if (active?.pointer !== event.pointerId) return;
      const point = localPoint(event);
      const x = point.x - active.start.x;
      const y = point.y - active.start.y;
      if (Math.hypot(x, y) < 4 && !active.moved) return;
      active.moved = true;
      item.x = Math.min(limit, wide - nodeWidth - 8, Math.max(0, Math.round(active.x + x)));
      item.y = Math.min(limit, high - nodeHeight - 8, Math.max(0, Math.round(active.y + y)));
      group.setAttribute("transform", "translate(" + item.x + " " + item.y + ")");
      refreshEdges(id);
    };
    group.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || active) return;
      active = {pointer: event.pointerId, start: localPoint(event), x: item.x, y: item.y, moved: false};
      group.setPointerCapture(event.pointerId);
    });
    group.addEventListener("pointermove", move);
    const finish = async event => {
      if (active?.pointer !== event.pointerId) return;
      const previous = active;
      active = undefined;
      if (!previous.moved) return;
      let saved = false;
      if (event.type === "pointerup") {
        selectNode(id);
        await save("plan-set-position", {asset: id, x: item.x, y: item.y}, () => { saved = true; });
      }
      if (!saved) {
        item.x = previous.x;
        item.y = previous.y;
        group.setAttribute("transform", "translate(" + item.x + " " + item.y + ")");
        refreshEdges(id);
        selectNode(id);
      }
    };
    group.addEventListener("pointerup", finish);
    group.addEventListener("pointercancel", finish);
  }

  for (const item of graph.nodes) {
    const {asset, x, y} = item;
    const group = svg("g", {transform: "translate(" + x + " " + y + ")",
      "class": "ivp-node" + (item.saved ? "" : " ivp-node-auto") + (canEdit && asset.status !== "archived" ? " ivp-node-editable" : ""),
      tabindex: "0", role: "button", "aria-label": assetTitle(asset)});
    group.append(svg("title", {}, assetTitle(asset)), svg("rect", {width: nodeWidth, height: nodeHeight, rx: 7}),
      svg("path", {d: icons[iconName(asset)], transform: "translate(10 17)", "class": "ivp-node-icon"}),
      svg("text", {x: 43, y: 24, "class": "ivp-node-code"}, compactText(asset.label, 14)),
      svg("text", {x: 43, y: 42, "class": "ivp-node-name"}, independent(asset) ? "Show gesperrt" : compactText(asset.data.name, 16)));
    group.addEventListener("click", () => selectNode(asset.id));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectNode(asset.id);
        details.querySelector("input,button")?.focus();
      }
    });
    if (canEdit && asset.status !== "archived") drag(group, item);
    representation.set(asset.id, group);
    nodeGroup.append(group);
  }
  drawing.append(nodeGroup);
  refreshEdges();
  const selected = state.selection.get(installation);
  const selectedEdge = graph.edges.find(edge => edge.cable.id === selected?.cable);
  if (selected?.asset && points.has(selected.asset)) selectNode(selected.asset);
  else if (selectedEdge) selectEdge(selectedEdge);
  else details.append(node("h3", "Plandetails"), node("p", "Wähle ein Objekt oder eine Verbindung.", "ivp-muted"));
  if (graph.nodes.length) canvas.append(drawing);
  else canvas.append(node("p", "Für diese Installation sind keine Objekte im Plan.", "ivp-empty"));
  const hint = canEdit && graph.nodes.length
    ? "Ziehe ein Objekt oder gib seine Koordinaten in den Plandetails ein. Gestrichelte Objekte sind automatisch angeordnet."
    : "Gestrichelte Objekte sind automatisch angeordnet.";
  content.append(settings, layers, wrap("div", "ivp-map-layout", canvas, details));
  if (graph.nodes.length) content.append(node("p", hint, "ivp-muted ivp-map-hint"));
}

function showEditor(area, title, fields, submit) {
  const editor = form(title, fields, submit, () => area.replaceChildren());
  area.replaceChildren(editor);
  editor.querySelector("input,select")?.focus();
}

function editCircuit(area, save, circuit) {
  showEditor(area, circuit ? "Stromkreis bearbeiten" : "Stromkreis anlegen", [
    ["name", "Name", input("text", circuit?.name, {required: true, maxLength: 80})],
    ["phase", "Phasen", select(phases, circuit?.phase ?? "")],
    ["voltage", "Spannung (V)", input("number", circuit?.voltage, {min: 1, max: 1500, step: "any"})],
    ["amps", "Nennstrom (A)", input("number", circuit?.amps, {min: 0.01, max: 10000, step: "any"})],
    ["notes", "Notiz", textarea(circuit?.notes)]
  ], values => save("plan-save-circuit", {...values, id: circuit?.id}));
}

function editLoad(area, save, circuit, deviceOptions, load) {
  const device = select([["", "Gerät wählen"], ...deviceOptions], load?.asset);
  device.required = true;
  device.disabled = Boolean(load);
  showEditor(area, load ? "Gerätezuordnung bearbeiten" : "Gerät zuordnen", [
    ["asset", "Inventargerät", device],
    ["watts", "Dokumentierte Leistung (W)", input("number", load?.watts, {min: 0, max: 10000000, step: "any"})],
    ["notes", "Notiz", textarea(load?.notes)]
  ], values => save("plan-set-load", {...values, circuit: circuit.id}));
}

function renderPower({snapshot, installation, assets, devices, canEdit, save}, content) {
  const {circuits = [], loads = []} = snapshot.planning ?? {};
  const currentCircuits = forInstallation(circuits, installation);
  const currentLoads = forInstallation(loads, installation);
  const editor = node("div", "", "ivp-form-area");
  if (canEdit) content.append(wrap("div", "ivp-actions", button("Stromkreis anlegen", () => editCircuit(editor, save))));
  content.append(editor);
  if (!currentCircuits.length) {
    content.append(node("p", "Für diese Installation sind keine Stromkreise erfasst.", "ivp-empty"));
    return;
  }
  content.append(node("p", "Die Schätzung für einphasige Stromkreise verwendet die dokumentierte Leistung und setzt einen Leistungsfaktor von 1 voraus. Die Lastreserve wird bei offenen Leistungsangaben ausgeblendet.", "ivp-muted"));
  for (const circuit of currentCircuits) {
    const assigned = currentLoads.filter(load => load.circuit === circuit.id);
    const options = devices.filter(([id]) => !assigned.some(load => load.asset === id));
    const reserve = formatNumber(circuit.estimatedReserveVA, "VA");
    const metrics = [
      ["Phasen", phases.get(circuit.phase ?? "")],
      ["Spannung", formatNumber(circuit.voltage, "V")],
      ["Nennstrom", formatNumber(circuit.amps, "A")],
      ["Nennscheinleistung", formatNumber(circuit.nominalVA, "VA")],
      ["Dokumentierte Last", formatNumber(circuit.documentedWatts, "W")],
      ["Geräte mit offener Leistung", localeNumber.format(circuit.unknownLoads)],
      ["Geschätzter Laststrom", formatNumber(circuit.estimatedAmps, "A")],
      ["Geschätzte Lastreserve", reserve]
    ];
    const header = wrap("div", "ivp-card-header", node("h3", circuit.name));
    if (independent(circuit)) header.append(node("p", noShowControl));
    const card = wrap("article", "ivp-card", header, wrap("dl", "ivp-metrics", ...metrics.map(([label, value]) =>
      wrap("div", "", node("dt", label), node("dd", value, label === "Geschätzte Lastreserve" && circuit.estimatedReserveVA < 0 ? "ivp-overload" : "")))));
    const circuitEditor = node("div", "", "ivp-form-area");
    if (canEdit) {
      const actions = wrap("div", "ivp-actions", button("Bearbeiten", () => editCircuit(circuitEditor, save, circuit)));
      if (options.length) actions.append(button("Gerät zuordnen", () => editLoad(circuitEditor, save, circuit, options)));
      if (!assigned.length) actions.append(button("Entfernen", async () => {
        if (await ask("Stromkreis „" + circuit.name + "“ entfernen?")) save("plan-remove-circuit", {id: circuit.id});
      }));
      header.append(actions);
    }
    if (circuit.notes) card.append(node("p", circuit.notes, "ivp-notes"));
    card.append(circuitEditor);
    if (assigned.length) {
      const columns = ["Inventargerät", "Leistung", "Notiz"];
      if (canEdit) columns.push("Aktionen");
      const rows = assigned.map(load => {
        const asset = assets.get(load.asset);
        const title = assetTitle(asset);
        const row = [title, formatNumber(load.watts, "W"), node("span", load.notes, "ivp-notes")];
        if (canEdit) {
          const actions = wrap("div", "ivp-actions");
          if (asset && asset.status !== "archived") actions.append(button("Bearbeiten", () => editLoad(circuitEditor, save, circuit, [[load.asset, title]], load)));
          actions.append(button("Lösen", async () => {
            if (await ask("Gerätezuordnung für „" + title + "“ lösen?")) save("plan-remove-load", {circuit: circuit.id, asset: load.asset});
          }));
          row.push(actions);
        }
        return row;
      });
      card.append(table(columns, rows));
    } else card.append(node("p", "Keine Geräte zugeordnet.", "ivp-muted"));
    content.append(card);
  }
}

function editNetwork(area, save, devices, ports, entry) {
  const device = select([["", "Gerät wählen"], ...devices], entry?.asset);
  const port = select([]);
  device.required = true;
  function showPorts(selectedPort) {
    const options = ports.filter(port => port.asset === device.value && port.signal === "Netzwerk");
    port.replaceChildren(new Option("Offen", ""), ...options.map(port => new Option(port.name + " · " + port.connector, port.id)));
    port.disabled = !options.length;
    port.value = options.some(port => port.id === selectedPort) ? selectedPort : "";
  }
  showPorts(entry?.port);
  device.addEventListener("change", () => showPorts());
  showEditor(area, entry ? "Netzwerkeintrag bearbeiten" : "Netzwerkeintrag anlegen", [
    ["asset", "Inventargerät", device],
    ["port", "Netzwerkanschluss", port],
    ["address", "IPv4-Adresse", input("text", entry?.address, {maxLength: 15, placeholder: "192.168.10.23", spellcheck: false})],
    ["prefix", "CIDR-Präfixlänge", input("number", entry?.prefix, {min: 0, max: 32, step: 1, placeholder: "24"})],
    ["vlan", "VLAN-ID", input("number", entry?.vlan, {min: 1, max: 4094, step: 1})],
    ["hostname", "Hostname", input("text", entry?.hostname, {maxLength: 254, spellcheck: false})],
    ["notes", "Notiz", textarea(entry?.notes)]
  ], values => save("plan-save-network", {...values, id: entry?.id}));
}

function renderNetwork({snapshot, installation, assets, devices, canEdit, save}, content) {
  const entries = forInstallation(snapshot.planning?.network ?? [], installation);
  const ports = new Map(snapshot.ports.map(port => [port.id, port]));
  const editor = node("div", "", "ivp-form-area");
  if (canEdit && devices.length) content.append(wrap("div", "ivp-actions", button("Netzwerkeintrag anlegen",
    () => editNetwork(editor, save, devices, snapshot.ports))));
  content.append(editor);
  if (!entries.length) {
    content.append(node("p", "Für diese Installation sind keine Netzwerkeinträge erfasst.", "ivp-empty"));
    return;
  }
  const columns = ["Inventargerät", "Anschluss", "IPv4 / CIDR", "VLAN", "Hostname", "Notiz"];
  if (canEdit) columns.push("Aktionen");
  const rows = entries.map(entry => {
    const asset = assets.get(entry.asset);
    const name = assetTitle(asset);
    const port = ports.get(entry.port);
    const address = entry.address ? entry.address + (entry.prefix == null ? "" : "/" + entry.prefix) : "Offen";
    const row = [name, port ? port.name + " · " + port.connector : "Offen", address, entry.vlan ?? "Offen", entry.hostname ?? "Offen",
      node("span", entry.notes, "ivp-notes")];
    if (canEdit) {
      const actions = wrap("div", "ivp-actions");
      if (asset && asset.status !== "archived") actions.append(button("Bearbeiten", () => editNetwork(editor, save, devices, snapshot.ports, entry)));
      actions.append(button("Entfernen", async () => {
        if (await ask("Netzwerkeintrag für „" + name + "“ entfernen?")) save("plan-remove-network", {id: entry.id});
      }));
      row.push(actions);
    }
    return row;
  });
  content.append(table(columns, rows));
}

export function renderInventoryPlanning(container, {snapshot, write, can, installation = "active", onInstallation, view, onPrint}) {
  const views = {map: ["Grafik", renderMap], power: ["Strom", renderPower], network: ["Netzwerk", renderNetwork]};
  if (!viewState.has(container)) viewState.set(container, {view: "map", zoom: 1, layers: new Set(signals.keys()), labels: true, selection: new Map()});
  const state = viewState.get(container);
  if (Object.hasOwn(views,view)) state.view = view;
  const canPerform = action => can ? can(action, {installation}) : !snapshot.readOnly && (snapshot.capabilities ?? []).some(rule =>
    rule === action || rule.endsWith("*") && action.startsWith(rule.slice(0, -1)));
  const assets = new Map(snapshot.assets.map(asset => [asset.id, asset]));
  const devices = snapshot.assets.filter(asset => asset.kind === "device" && asset.status !== "archived")
    .map(asset => [asset.id, assetTitle(asset)]);
  const settings = wrap("div", "ivp-toolbar");
  const installations = snapshot.installations.map(item => [item.key, item.title]);
  const selector = select(installations, installation);
  if (onInstallation) {
    selector.addEventListener("change", () => onInstallation(selector.value));
    settings.append(field("Installation", selector));
  }
  const editor = node("div", "", "ivp-form-area");
  if (onInstallation && canPerform("plan")) {
    settings.append(button("Neue Planungsinstallation", () => showEditor(editor, "Planungsinstallation anlegen", [
      ["title", "Name", input("text", "", {required: true, maxLength: 100})]
    ], values => write("plan", values, result => onInstallation(result.key)))));
  }
  if (onPrint) settings.append(button("Druckvorschau",()=>onPrint(state.view==="map" ? "plan" : state.view)));
  const context = {snapshot, installation, state, assets, devices, canEdit: canPerform("plan-set-position"),
    save: (action, values, after) => write(action, {...values, installation}, after)};
  const tabs = wrap("nav", "ivp-tabs");
  tabs.setAttribute("aria-label", "Anlagenplan-Ansichten");
  const content = node("div", "", "ivp-content");
  function showView() {
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.view === state.view));
    content.replaceChildren();
    views[state.view][1](context, content);
  }
  for (const [view, [label]] of Object.entries(views)) {
    const tab = button(label, () => {
      state.view = view;
      showView();
    });
    tab.dataset.view = view;
    tabs.append(tab);
  }
  container.replaceChildren(wrap("div", "ivp", settings, editor, tabs, content));
  showView();
}
