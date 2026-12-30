import {uiLocale} from "./i18n.mjs";
import {channelNames, deviceProfiles} from "./show-model.mjs";
import {channelLimit as addressCount, universeLimit} from "./patch-model.mjs";
import {attachActionIcon, attachIcon} from "./icons.mjs";
import {fixtureTypes, functionNames} from "./profile-model.mjs";
import {mountTechnicalTable, printTechnicalSheet} from "./technical-table.mjs";

/** A profile that is dragged from the list of devices. */
import {addBrand} from "./brand-assets.mjs";
const profileType = "application/x-pgb-profile";
const validAddress = value => Number.isInteger(value) && value >= 1 && value <= addressCount;
const fixtureNames = fixture => [fixture.shortName, fixture.name].filter(Boolean).join(" · ");
const fixtureGroups = fixture => Array.isArray(fixture.groups) ? fixture.groups : [];
const universeName = universe => universe.name || `Universum ${universe.id}`;
const outputKinds = {virtual: "Kein DMX-Ausgang", usb: "USB-DMX", artnet: "Art-Net", sacn: "sACN"};
const profileName = fixture => fixture.profileName || deviceProfiles[fixture.profile]?.name || fixture.profile || "";
const locationName = fixture => typeof fixture.location === "string" ? fixture.location : "";
const typeName = type => fixtureTypes.find(item => item.id === type)?.name || "";
const formatRange = (start, end) => start === end ? String(start) : `${start}–${end}`;
const formatUsage = new Intl.NumberFormat(uiLocale, {style: "percent", maximumFractionDigits: 1});
let tooltipSequence = 0;

function outputLabel(universe) {
  const destination = universe.host && universe.address != null ? `${universe.host} · ${universe.address}` : universe.path;
  return [outputKinds[universe.kind] || universe.kind, destination].filter(Boolean).join(" · ");
}

function fixtureAddresses(fixture) {
  if (validAddress(fixture.start) && Number.isInteger(fixture.footprint) && fixture.footprint > 0) {
    const length = Math.min(fixture.footprint, addressCount + 1 - fixture.start);
    return Array.from({length}, (_, index) => fixture.start + index);
  }
  return [...new Set((fixture.channels || []).filter(validAddress))].sort((a, b) => a - b);
}

function fixtureColor(id) {
  let hash = 0;
  for (const character of String(id)) hash = (Math.imul(31, hash) + character.codePointAt(0)) | 0;
  const hue = (Math.imul(hash, 131) >>> 0) % 360;
  return `hsl(${hue} 56% 51%)`;
}

function contiguousRanges(addresses) {
  const ranges = [];
  for (const address of addresses) {
    const last = ranges.at(-1);
    if (last && address === last[1] + 1) last[1] = address;
    else ranges.push([address, address]);
  }
  return ranges;
}

function addressRanges(addresses) {
  return contiguousRanges(addresses).map(([start, end]) => formatRange(start, end)).join(", ");
}

function makePatch(fixtures, universes) {
  const outputs = universes.length ? universes : [{id: 1, name: "Universum 1", kind: "virtual"}];
  const byUniverse = new Map(outputs.map(universe => [universe.id, {
    universe, fixtures: [], occupancy: Array.from({length: addressCount + 1}, () => []),
    occupied: [], conflicts: [], shared: []
  }]));
  const byId = new Map();
  for (const fixture of fixtures) {
    const universe = fixture.universe ?? outputs[0].id;
    const patch = byUniverse.get(universe);
    if (!patch) continue;
    const addresses = fixtureAddresses(fixture);
    const device = {fixture, universe, addresses, start: addresses[0], addressKey: addresses.join(","), color: fixtureColor(fixture.id)};
    patch.fixtures.push(device);
    byId.set(fixture.id, device);
    for (const address of addresses) patch.occupancy[address].push(device);
  }
  for (const patch of byUniverse.values()) {
    patch.fixtures.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || a.fixture.name.localeCompare(b.fixture.name, "de"));
    const free = [];
    for (let address = 1; address <= addressCount; address += 1) {
      const devices = patch.occupancy[address];
      if (!devices.length) {
        free.push(address);
        continue;
      }
      patch.occupied.push(address);
      if (devices.length < 2) continue;
      const [first] = devices;
      const shared = devices.every(device => device.fixture.shared === true && device.addressKey === first.addressKey);
      (shared ? patch.shared : patch.conflicts).push(address);
    }
    patch.sharedAddresses = new Set(patch.shared);
    patch.conflictAddresses = new Set(patch.conflicts);
    patch.freeRanges = contiguousRanges(free);
    patch.freeByAddress = new Map();
    for (const range of patch.freeRanges) {
      for (let address = range[0]; address <= range[1]; address += 1) patch.freeByAddress.set(address, range);
    }
  }
  return {byId, byUniverse};
}

function deviceStatus(device, universe) {
  if (!device.addresses.length) return "Ungepatcht";
  if (device.addresses.some(address => universe.conflictAddresses.has(address))) return "Konflikt";
  if (device.addresses.some(address => universe.sharedAddresses.has(address))) return "Gemeinsam belegt";
  return "Belegt";
}

function node(document, tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function csvField(value) {
  const text = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function exportCsv(patch) {
  const rows = [["Universum", "Ausgabe", "Gerät", "Kurzname", "Profil", "Modus", "Startadresse", "DMX-Adressen", "Gruppen", "Position", "Gemeinsam gepatcht"]];
  for (const {universe, fixtures} of patch.byUniverse.values()) {
    for (const {fixture, start, addresses} of fixtures) {
      rows.push([universeName(universe), outputKinds[universe.kind] || universe.kind, fixture.name, fixture.shortName,
        profileName(fixture), fixture.modeName || fixture.modeId, start, addressRanges(addresses), fixtureGroups(fixture).join(", "),
        locationName(fixture), fixture.shared ? "Ja" : "Nein"]);
    }
  }
  return `\uFEFF${rows.map(row => row.map(csvField).join(";")).join("\r\n")}\r\n`;
}

function download(document, name, content, type) {
  const {URL, Blob} = document.defaultView;
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = node(document, "a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  document.defaultView.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printSheet(document, universes, heading = "Lichtregie · DMX-Patch") {
  const sheet = node(document, "main", "pg-print-sheet");
  sheet.append(node(document, "h1", "", heading));
  for (const {universe, fixtures, occupied, shared, conflicts} of universes) {
    const section = node(document, "section");
    section.append(node(document, "h2", "", universeName(universe)));
    section.append(node(document, "p", "", [outputLabel(universe), `${occupied.length} von ${addressCount} Adressen belegt`].filter(Boolean).join(" · ")));
    if (conflicts.length) section.append(node(document, "p", "", `Konflikte · ${addressRanges(conflicts)}`));
    if (shared.length) section.append(node(document, "p", "", `Gemeinsam belegt · ${addressRanges(shared)}`));
    if (!fixtures.length) {
      section.append(node(document, "p", "", "Keine Geräte in diesem Universum."));
      sheet.append(section);
      continue;
    }
    const table = node(document, "table");
    const head = table.createTHead().insertRow();
    for (const label of ["DMX-Adressen", "Gerät", "Profil / Modus", "Gruppen", "Position"]) {
      const cell = node(document, "th", "", label);
      cell.scope = "col";
      head.append(cell);
    }
    const rows = table.createTBody();
    for (const {fixture, addresses} of fixtures) {
      const row = rows.insertRow();
      for (const value of [addressRanges(addresses) || "Ungepatcht", fixtureNames(fixture),
        [profileName(fixture), fixture.modeName || fixture.modeId].filter(Boolean).join(" · "), fixtureGroups(fixture).join(", "), locationName(fixture)]) {
        row.insertCell().textContent = value;
      }
    }
    section.append(table);
    sheet.append(section);
  }
  return sheet;
}

export function mountPatchGrid(container, callbacks = {}) {
  const document = container.ownerDocument;
  const window = document.defaultView;
  container.classList.add("pg-root");
  container.innerHTML = `
    <div class="pg-top">
      <nav class="pg-universes" aria-label="DMX-Universen"></nav>
      <div class="pg-actions">
        <div class="pg-view-switch" role="group" aria-label="Patch-Ansicht">
          <button type="button" data-pg="matrix" aria-pressed="true">Raster</button>
          <button type="button" data-pg="table" aria-pressed="false">Tabelle</button>
        </div>
        <button type="button" class="pg-add" data-pg="add">Gerät hinzufügen</button>
        <button type="button" data-pg="universe">Ausgabe bearbeiten</button>
        <button type="button" data-pg="undo">Rückgängig</button>
        <button type="button" data-pg="redo">Wiederholen</button>
        <details class="pg-exports">
          <summary>Exportieren</summary>
          <div class="pg-popover">
            <button type="button" data-pg="csv">CSV herunterladen</button>
            <button type="button" data-pg="json">JSON herunterladen</button>
            <button type="button" data-pg="print">Drucken / PDF</button>
            <button type="button" data-pg="print-visible">Sichtbare Geräte drucken</button>
            <button type="button" data-pg="print-selected">Ausgewählte Geräte drucken</button>
          </div>
        </details>
      </div>
    </div>
    <div class="pg-map">
      <div class="pg-sheet">
        <div class="pg-grid" role="group" aria-label="DMX-Adressen 1 bis 512"></div>
        <div class="pg-bars" aria-hidden="true"></div>
      </div>
    </div>
    <div class="pg-stats" data-pg="stats" aria-label="Adressbelegung"></div>
    <p class="pg-total" data-pg="total" hidden></p>
    <details class="pg-free-ranges" data-pg="free-ranges">
      <summary>Freie Bereiche</summary>
      <div class="pg-free-items"></div>
    </details>
    <div class="pg-inventory">
      <div class="pg-inventory-heading">
        <h3>Geräte im Universum</h3>
        <div class="pg-filters">
          <label>Geräte suchen <input type="search" placeholder="Name, Profil, Adresse" data-pg="search"></label>
          <label>Gruppe <select data-pg="group"></select></label>
        </div>
      </div>
      <div class="pg-selection-bar">
        <span data-pg="selection" aria-live="polite">Keine Geräte ausgewählt</span>
        <div class="pg-actions">
          <button type="button" data-pg="select-all">Gefilterte Geräte auswählen</button>
          <button type="button" data-pg="edit">Bearbeiten</button>
          <button type="button" data-pg="duplicate">Duplizieren</button>
          <button type="button" data-pg="identify" title="Einen Scheinwerfer kurz gedimmt aufleuchten lassen">Lichtimpuls</button>
          <button type="button" data-pg="delete">Löschen</button>
        </div>
        <form class="pg-move">
          <label>Zieluniversum <select data-pg="target-universe"></select></label>
          <label>Startadresse <input type="number" min="1" max="512" required data-pg="target-address"></label>
          <button data-pg="move">Verschieben</button>
        </form>
      </div>
      <ul class="pg-fixtures" aria-label="Geräte"></ul>
      <div class="pg-table" hidden></div>
      <p class="pg-empty" data-pg="empty"></p>
      <p class="pg-status" role="status" data-pg="status"></p>
    </div>
    <div class="pg-context pg-popover" hidden></div>
    <div class="pg-tooltip" role="tooltip" hidden></div>`;

  const field = name => container.querySelector(`[data-pg="${name}"]`);
  const universeNav = container.querySelector(".pg-universes");
  const grid = container.querySelector(".pg-grid");
  const sheet = container.querySelector(".pg-sheet");
  const bars = container.querySelector(".pg-bars");
  const fixtureList = container.querySelector(".pg-fixtures");
  const tableHost = container.querySelector(".pg-table");
  const moveForm = container.querySelector(".pg-move");
  const context = container.querySelector(".pg-context");
  const exportMenu = container.querySelector(".pg-exports");
  const freeRanges = field("free-ranges");
  const freeItems = freeRanges.querySelector(".pg-free-items");
  const tooltip = container.querySelector(".pg-tooltip");
  tooltip.id = `pg-tooltip-${++tooltipSequence}`;
  const search = field("search");
  const group = field("group");
  const targetUniverse = field("target-universe");
  const targetAddress = field("target-address");
  const cells = Array.from({length: addressCount}, (_, index) => {
    const address = index + 1;
    const cell = node(document, "button", "pg-cell");
    cell.type = "button";
    cell.dataset.address = address;
    cell.tabIndex = address === 1 ? 0 : -1;
    cell.append(node(document, "span", "pg-address", String(address).padStart(3, "0")), node(document, "span", "pg-mark"));
    return cell;
  });
  grid.append(...cells);

  let state = {fixtures: [], universes: [], canUndo: false, canRedo: false};
  let patch = makePatch([], []);
  let snapshot;
  let view = "matrix";
  let universeId = 1;
  let displayed;
  let visibleDevices = [];
  let selected = new Set();
  let reported = "";
  let rangeAnchor;
  let currentAddress = 1;
  let drag;
  let previewCells = [];
  let contextTrigger;
  let tooltipTrigger;
  let printPending = false;
  let planned = null;
  let columnCount = 0;
  /** As many addresses in a row as fit: 24, on narrow windows 16, 12 or 8. */
  function countColumns() {
    const width = sheet.clientWidth, next = width >= 24 * 29 ? 24 : width >= 16 * 29 ? 16 : width >= 12 * 29 ? 12 : 8;
    if (!width || next === columnCount) return;
    columnCount = next;
    sheet.style.setProperty("--pg-columns", String(next));
    drawBars();
  }
  const columns = () => columnCount || 24;
  /** One bar per row for addresses start … end. */
  function barsOf(start, end, make) {
    const count = columns(), list = [];
    for (let row = Math.floor((start - 1) / count); row <= Math.floor((end - 1) / count); row += 1) {
      const from = Math.max(start, row * count + 1), to = Math.min(end, (row + 1) * count), bar = make(from === start);
      bar.style.gridArea = `${row + 1} / ${(from - 1) % count + 1} / auto / span ${to - from + 1}`;
      bar.toggleAttribute("data-first", from === start);
      bar.toggleAttribute("data-last", to === end);
      list.push(bar);
    }
    return list;
  }
  /** Devices as bars under their addresses, with short name and profile; new ones dashed. */
  function drawBars() {
    if (!displayed) return;
    const list = [];
    const words = (bar, short, name) => { if (short) { const label = node(document, "b", "", short); label.dataset.localized = ""; bar.append(label); } const text = node(document, "span", "", name); text.dataset.localized = ""; bar.append(text); };
    for (const device of displayed.fixtures) {
      const {fixture, addresses, color} = device, conflict = addresses.some(address => displayed.conflictAddresses.has(address));
      for (const [start, end] of contiguousRanges(addresses)) list.push(...barsOf(start, end, first => {
        const bar = node(document, "div", "pg-bar");
        bar.dataset.device = fixture.id;
        bar.dataset.selected = String(selected.has(fixture.id));
        bar.dataset.conflict = String(conflict);
        bar.style.setProperty("--pg-color", color);
        if (first && addresses.length < 2 && fixture.shortName) words(bar, fixture.shortName, "");
        else if (first) words(bar, fixture.shortName, fixture.shortName ? profileName(fixture) || fixture.name : fixture.name);
        return bar;
      }));
    }
    if (planned && planned.universe === universeId) for (const {start, footprint, short, name} of planned.list) list.push(...barsOf(start, Math.min(addressCount, start + footprint - 1), first => { const bar = node(document, "div", "pg-bar is-new"); if (first) words(bar, short, name); return bar; }));
    bars.replaceChildren(...list);
  }
  const table = mountTechnicalTable(tableHost, {
    label: "DMX-Patch des aktiven Universums",
    onRowsChange(rows) {
      if (view !== "table") return;
      visibleDevices = rows;
      refreshVisibleDevices();
    },
    columns: [
      {id: "address", label: "DMX-Adressen", width: 120, value: device => addressRanges(device.addresses),
        sortValue: device => device.start},
      {id: "name", label: "Gerät", width: 185, value: ({fixture}) => fixtureNames(fixture), render: renderTableName},
      {id: "number", label: "Gerätenummer", width: 120, value: ({fixture}) => fixture.number},
      {id: "profile", label: "Profil", width: 154, value: ({fixture}) => profileName(fixture)},
      {id: "mode", label: "DMX-Modus", width: 132, value: ({fixture}) => fixture.modeName || fixture.modeId},
      {id: "channels", label: "Kanäle", width: 80, value: device => device.addresses.length},
      {id: "status", label: "Status", width: 116, value: device => deviceStatus(device, displayed),
        render(device) {
          const label = deviceStatus(device, displayed);
          const badge = node(document, "span", "pg-table-status", label);
          badge.dataset.kind = {Ungepatcht: "free", Konflikt: "conflict", "Gemeinsam belegt": "shared", Belegt: "occupied"}[label];
          return badge;
        }},
      {id: "groups", label: "Gruppen", width: 135, value: ({fixture}) => fixtureGroups(fixture).join(", ")},
      {id: "position", label: "Position", width: 148, value: ({fixture}) => locationName(fixture)}
    ]
  });

  function renderTableName(device) {
    const {fixture, color, start} = device;
    const control = node(document, "button", "pg-table-device", fixture.name);
    control.type = "button";
    control.dataset.fixture = fixture.id;
    control.draggable = Boolean(start) && !state.locked;
    control.style.setProperty("--pg-color", color);
    if (fixture.shortName) control.append(node(document, "small", "", fixture.shortName));
    return control;
  }

  function button(label, action, className) {
    const element = node(document, "button", className, label);
    element.type = "button";
    element.addEventListener("click", action);
    return attachActionIcon(element, label);
  }

  function showStatus(message = "", error = false) {
    const status = field("status");
    status.textContent = message;
    status.dataset.error = String(error);
  }

  function run(action, ...args) {
    showStatus();
    if (state.locked) {
      showStatus("Beende zuerst den laufenden Test oder das gehaltene Signal.", true);
      return false;
    }
    try {
      const result = callbacks[action]?.(...args);
      return result instanceof Promise ? result.catch(error => showStatus(error.message, true)) : result;
    } catch (error) {
      showStatus(error.message, true);
      return false;
    }
  }

  function selectedDevices() {
    return displayed?.fixtures.filter(device => selected.has(device.fixture.id)) || [];
  }

  function movableSelection() {
    const devices = selectedDevices();
    return devices.length > 0 && devices.every(device => device.start) ? devices : [];
  }

  function selectUniverse(next, preserveSelection = false) {
    if (next === universeId || !patch.byUniverse.has(next)) return;
    universeId = next;
    if (!preserveSelection) selected.clear();
    rangeAnchor = undefined;
    showStatus();
    refreshView();
  }

  function refreshView() {
    displayed = patch.byUniverse.get(universeId);
    selected = new Set([...selected].filter(id => patch.byId.get(id)?.universe === universeId));
    if (patch.byId.get(rangeAnchor)?.universe !== universeId) rangeAnchor = undefined;
    const focusedUniverse = document.activeElement?.dataset.universe;
    const tabs = [];
    const targetOptions = [];
    for (const {universe, fixtures} of patch.byUniverse.values()) {
      const label = universeName(universe);
      const tab = button("", () => selectUniverse(universe.id), "pg-universe");
      tab.append(node(document, "b", "", label), node(document, "small", "", outputLabel(universe)));
      tab.dataset.universe = universe.id;
      tab.setAttribute("aria-pressed", String(universe.id === universeId));
      tab.title = `${label} · ${outputKinds[universe.kind] || universe.kind || "Ausgabe"} · ${fixtures.length} Geräte`;
      tabs.push(tab);
      targetOptions.push(new window.Option(label, universe.id));
    }
    let nextId = 1;
    while (patch.byUniverse.has(nextId)) nextId += 1;
    const addUniverse = button("", () => run("onUniverse", {id: nextId, name: `Universum ${nextId}`, kind: "virtual"}, true), "pg-new-universe");
    addUniverse.title = "Universum hinzufügen";
    addUniverse.setAttribute("aria-label", "Universum hinzufügen");
    attachIcon(addUniverse, "plus");
    addUniverse.disabled = nextId > universeLimit || Boolean(state.locked);
    tabs.push(addUniverse);
    universeNav.replaceChildren(...tabs);
    if (focusedUniverse) tabs.find(tab => tab.dataset.universe === focusedUniverse)?.focus();
    targetUniverse.replaceChildren(...targetOptions);
    const stats = field("stats");
    const values = [
      [`${displayed.occupied.length} belegt`, "occupied"],
      [`${addressCount - displayed.occupied.length} frei`, "free"],
      [`${displayed.conflicts.length} Konflikte`, "conflict"],
      [`${displayed.shared.length} gemeinsam`, "shared"],
      [`in ${universeName(displayed.universe)}`, "where"],
      [`${displayed.fixtures.length} ${displayed.fixtures.length === 1 ? "Gerät" : "Geräte"} · ${formatUsage.format(displayed.occupied.length / addressCount)} belegt`, "usage"]
    ];
    const statsItems = values.map(([label, kind]) => {
      const item = node(document, "span", "pg-stat", label);
      item.dataset.kind = kind;
      return item;
    });
    stats.replaceChildren(...statsItems);
    const total = field("total");
    const universes = [...patch.byUniverse.values()];
    total.hidden = universes.length < 2;
    if (!total.hidden) {
      const used = universes.reduce((count, item) => count + item.occupied.length, 0);
      const capacity = addressCount * universes.length;
      total.textContent = `Gesamt · ${universes.length} Universen · ${patch.byId.size} Geräte · ${used} von ${capacity} Adressen belegt (${formatUsage.format(used / capacity)})`;
    }
    refreshFreeRanges();
    const groups = [...new Set(displayed.fixtures.flatMap(({fixture}) => fixtureGroups(fixture)))].sort((a, b) => a.localeCompare(b, "de"));
    const previousGroup = group.value;
    group.replaceChildren(new window.Option("Alle Gruppen", ""), ...groups.map(name => new window.Option(name, name)));
    group.value = groups.includes(previousGroup) ? previousGroup : "";
    refreshFilter();
    updateSelection(true);
  }

  function refreshFreeRanges() {
    const ranges = displayed.freeRanges;
    const summary = freeRanges.querySelector("summary");
    summary.textContent = `Freie Bereiche (${ranges.length})`;
    const items = ranges.map(([start, end]) => {
      const label = `${formatRange(start, end)} · ${end - start + 1} Kan.`;
      const control = button(label, () => {
        freeRanges.open = false;
        setView("matrix");
        focusAddress(start);
      }, "pg-free-range");
      control.title = `Zur freien Startadresse ${start} wechseln`;
      return control;
    });
    freeItems.replaceChildren(...(items.length ? items : [node(document, "span", "", "Dieses Universum ist vollständig belegt.")]));
  }

  function setView(next) {
    if (view === next) return;
    view = next;
    hideTooltip();
    closeContext();
    sheet.hidden = next !== "matrix";
    fixtureList.hidden = next !== "matrix";
    tableHost.hidden = next !== "table";
    field("matrix").setAttribute("aria-pressed", String(next === "matrix"));
    field("table").setAttribute("aria-pressed", String(next === "table"));
    refreshFilter();
  }

  function refreshFilter() {
    hideTooltip();
    const terms = search.value.toLocaleLowerCase("de").trim().split(/\s+/).filter(Boolean);
    const devices = displayed.fixtures.filter(({fixture, addresses}) => {
      const fields = [fixture.name, fixture.shortName, fixture.number, profileName(fixture), fixture.profileManufacturer,
        typeName(fixture.profileType), fixture.modeName, fixture.modeId,
        locationName(fixture), ...fixtureGroups(fixture)].filter(Boolean).join(" ").toLocaleLowerCase("de");
      return (!group.value || fixtureGroups(fixture).includes(group.value)) && terms.every(term =>
        /^\d+$/.test(term) ? addresses.includes(Number(term)) || fields.includes(term) : fields.includes(term));
    });
    if (view === "table") {
      fixtureList.replaceChildren();
      const focusedFixture = document.activeElement?.dataset.fixture;
      table.setRows(devices);
      if (focusedFixture) focusFixture(tableHost, focusedFixture);
      return;
    }
    table.setRows([]);
    visibleDevices = devices;
    const focusedFixture = document.activeElement?.dataset.fixture;
    fixtureList.replaceChildren(...visibleDevices.map(device => {
      const {fixture, addresses, color} = device;
      const row = node(document, "li");
      const trigger = node(document, "button", "pg-fixture");
      trigger.type = "button";
      trigger.dataset.fixture = fixture.id;
      trigger.draggable = Boolean(device.start) && !state.locked;
      trigger.style.setProperty("--pg-color", color);
      const names = node(document, "span", "pg-fixture-names");
      names.append(addBrand(node(document, "strong", "", fixture.name),fixture.profileManufacturer));
      const details = [fixture.shortName, profileName(fixture), fixture.modeName || fixture.modeId, locationName(fixture), ...fixtureGroups(fixture)].filter(Boolean);
      if (details.length) names.append(node(document, "small", "", details.join(" · ")));
      const range = addressRanges(addresses) || "Ungepatcht";
      const conflict = addresses.some(address => displayed.conflictAddresses.has(address));
      const shared = addresses.some(address => displayed.sharedAddresses.has(address));
      const rangeLabel = node(document, "span", "pg-fixture-addresses", range);
      if (conflict || shared) {
        rangeLabel.dataset.kind = conflict ? "conflict" : "shared";
        rangeLabel.append(node(document, "small", "", conflict ? "Konflikt" : "Gemeinsam belegt"));
      }
      trigger.append(names, rangeLabel);
      row.append(trigger);
      return row;
    }));
    if (focusedFixture) focusFixture(fixtureList, focusedFixture);
    refreshVisibleDevices();
  }

  function focusFixture(parent, id) {
    [...parent.querySelectorAll("[data-fixture]")].find(trigger => trigger.dataset.fixture === id)?.focus();
  }

  function refreshVisibleDevices() {
    const visibleIds = new Set(visibleDevices.map(device => device.fixture.id));
    const empty = field("empty");
    empty.hidden = visibleDevices.length > 0;
    empty.textContent = displayed.fixtures.length ? "Keine passenden Geräte." : "Keine Geräte in diesem Universum.";
    for (const cell of cells) {
      const address = Number(cell.dataset.address);
      const devices = displayed.occupancy[address];
      const [first] = devices;
      const conflict = displayed.conflictAddresses.has(address);
      const shared = displayed.sharedAddresses.has(address);
      const kind = conflict ? "conflict" : shared ? "shared" : first ? "occupied" : "free";
      const names = devices.map(({fixture}) => fixtureNames(fixture));
      const label = conflict ? `Konflikt · ${names.join(", ")}` : shared ? `Gemeinsam belegt · ${names.join(", ")}` : names[0] || "Frei";
      cell.dataset.kind = kind;
      cell.dataset.dimmed = String(Boolean(first) && devices.every(device => !visibleIds.has(device.fixture.id)));
      cell.draggable = Boolean(first);
      cell.setAttribute("aria-label", `Adresse ${address}, ${label}`);
      if (first) cell.style.setProperty("--pg-color", first.color);
      else cell.style.removeProperty("--pg-color");
      const mark = cell.lastElementChild;
      mark.textContent = conflict ? "!" : shared ? "↔" : "";
      cell.toggleAttribute("data-fixture-start", Boolean(first && first.start === address));
    }
    drawBars();
    updateSelection();
  }

  function updateSelection(resetTarget = false) {
    const devices = selectedDevices();
    for (const row of container.querySelectorAll("button[data-fixture]")) {
      row.setAttribute("aria-pressed", String(selected.has(row.dataset.fixture)));
    }
    for (const cell of cells) {
      const devices = displayed.occupancy[Number(cell.dataset.address)];
      const pressed = devices.some(device => selected.has(device.fixture.id));
      if (devices.length) cell.setAttribute("aria-pressed", String(pressed));
      else cell.removeAttribute("aria-pressed");
    }
    for (const bar of bars.children) if (bar.dataset.device) bar.dataset.selected = String(selected.has(bar.dataset.device));
    field("selection").textContent = devices.length ? `${devices.length} ${devices.length === 1 ? "Gerät" : "Geräte"} ausgewählt` : "Keine Geräte ausgewählt";
    field("select-all").disabled = !visibleDevices.length;
    field("print-visible").disabled = !visibleDevices.length;
    field("print-selected").disabled = !devices.length;
    const ids = devices.map(device => device.fixture.id).join(" ");
    if (ids !== reported) { reported = ids; callbacks.onSelect?.(ids ? ids.split(" ") : []); }
    field("identify").disabled = devices.length !== 1;
    for (const action of ["edit", "duplicate", "delete"]) field(action).disabled = !devices.length || Boolean(state.locked);
    const canMove = !state.locked && movableSelection().length > 0;
    for (const element of moveForm.elements) element.disabled = !canMove;
    if (resetTarget || !canMove) {
      targetUniverse.value = universeId;
      targetAddress.value = canMove ? devices[0].start : "";
    }
  }

  function choose(id, event = {}) {
    if (!id) {
      selected.clear();
      rangeAnchor = undefined;
    } else if (event.shiftKey && rangeAnchor && rangeAnchor !== id) {
      const list = visibleDevices.some(device => device.fixture.id === rangeAnchor) && visibleDevices.some(device => device.fixture.id === id)
        ? visibleDevices : displayed.fixtures;
      const from = list.findIndex(device => device.fixture.id === rangeAnchor);
      const to = list.findIndex(device => device.fixture.id === id);
      if (!(event.metaKey || event.ctrlKey)) selected.clear();
      for (const device of list.slice(Math.min(from, to), Math.max(from, to) + 1)) selected.add(device.fixture.id);
    } else {
      if (event.metaKey || event.ctrlKey) {
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
      } else selected = new Set([id]);
      rangeAnchor = id;
    }
    showStatus();
    updateSelection(true);
  }

  function addressFixture(address) {
    const devices = displayed.occupancy[address] || [];
    return devices.find(device => selected.has(device.fixture.id)) || devices[0];
  }

  function focusAddress(address, focus = true) {
    cells[currentAddress - 1].tabIndex = -1;
    currentAddress = Math.max(1, Math.min(addressCount, address));
    const cell = cells[currentAddress - 1];
    cell.tabIndex = 0;
    if (focus) cell.focus();
  }

  function hideTooltip() {
    tooltip.hidden = true;
    tooltipTrigger?.removeAttribute("aria-describedby");
    tooltipTrigger = undefined;
  }

  function showTooltip(cell) {
    if (!cell || drag || planned || !context.hidden || cell === tooltipTrigger) return;
    hideTooltip();
    const address = Number(cell.dataset.address);
    const kind = {free: "Frei", occupied: "Belegt", conflict: "Konflikt", shared: "Gemeinsam belegt"}[cell.dataset.kind];
    tooltip.replaceChildren(node(document, "strong", "pg-tooltip-heading", `${universeName(displayed.universe)} · ${address} · ${kind}`));
    const free = displayed.freeByAddress.get(address);
    if (free) {
      const [start, end] = free;
      tooltip.append(node(document, "div", "", `Freier Bereich ${formatRange(start, end)} · ${end - start + 1} Kan.`));
    }
    const occupants = displayed.occupancy[address];
    for (const device of occupants.slice(0, 4)) {
      const {fixture} = device;
      const info = node(document, "div", "pg-tooltip-device");
      info.append(node(document, "strong", "", fixtureNames(fixture)));
      const channel = fixture.modeChannels?.find(item => item.number === address - device.start + 1);
      const legacyChannel = fixture.channels?.indexOf(address);
      const channelName = channel
        ? [`Kanal ${channel.number}`, channel.name,
          functionNames[channel.function] !== channel.name && functionNames[channel.function]].filter(Boolean).join(" · ")
        : legacyChannel >= 0 ? channelNames[legacyChannel] : "";
      const range = channel && Number.isInteger(channel.min) && Number.isInteger(channel.max)
        ? `Wertebereich ${formatRange(channel.min, channel.max)}` : "";
      const fixtureInfo = [
        [profileName(fixture), fixture.modeName, typeName(fixture.profileType)].filter(Boolean).join(" · "),
        `DMX ${addressRanges(device.addresses)} · ${device.addresses.length} Kan.`,
        [channelName, range].filter(Boolean).join(" · "),
        [Number.isInteger(fixture.number) && `Nr. ${fixture.number}`, locationName(fixture), ...fixtureGroups(fixture)].filter(Boolean).join(" · "),
        fixture.notes
      ];
      for (const text of fixtureInfo.filter(Boolean)) info.append(node(document, "div", "", text));
      tooltip.append(info);
    }
    if (occupants.length > 4) tooltip.append(node(document, "div", "", `${occupants.length - 4} weitere Geräte an dieser Adresse`));
    tooltip.hidden = false;
    tooltipTrigger = cell;
    cell.setAttribute("aria-describedby", tooltip.id);
    const anchor = cell.getBoundingClientRect();
    tooltip.style.left = `${Math.max(4, Math.min(anchor.left, window.innerWidth - tooltip.offsetWidth - 4))}px`;
    const below = anchor.bottom + 5;
    tooltip.style.top = `${below + tooltip.offsetHeight < window.innerHeight ? below : Math.max(4, anchor.top - tooltip.offsetHeight - 5)}px`;
  }

  function moveSelection(devices, targetId, address) {
    const [anchor] = devices;
    if (!anchor || !patch.byUniverse.has(targetId)) return;
    const offset = address - anchor.start;
    if (!devices.every(device => device.addresses.every(value => validAddress(value + offset)))) {
      showStatus("Die Geräte passen an dieser Adresse nicht vollständig ins Universum.", true);
      return;
    }
    if (anchor.universe === targetId && offset === 0) return;
    const ids = devices.map(device => device.fixture.id);
    const result = run("onMove", ids, targetId, address);
    const followMove = () => {
      if (targetId !== universeId && ids.every(id => patch.byId.get(id)?.universe === targetId)) {
        selected = new Set(ids);
        selectUniverse(targetId, true);
      }
    };
    if (result instanceof Promise) result.then(followMove);
    else if (result !== false) followMove();
  }

  function closeContext(restoreFocus = false) {
    if (context.hidden) return;
    context.hidden = true;
    if (restoreFocus) contextTrigger?.focus();
    contextTrigger = undefined;
  }

  function openContext(event, device, trigger, occupants = []) {
    event.preventDefault();
    hideTooltip();
    if (!selected.has(device.fixture.id)) choose(device.fixture.id);
    contextTrigger = trigger;
    const actions = [
      button("Bearbeiten", () => { closeContext(true); run("onEdit", [...selected]); }),
      button("Duplizieren", () => { closeContext(true); run("onDuplicate", [...selected]); }),
      button("Verschieben", () => { closeContext(); targetAddress.focus(); }, "pg-context-move"),
      button("Löschen", () => { closeContext(true); run("onDelete", [...selected]); })
    ];
    if (state.locked) for (const action of actions) action.disabled = true;
    else actions[2].disabled = !movableSelection().length;
    if (occupants.length > 1) {
      for (const item of occupants) {
        actions.unshift(button(`${item.fixture.name} auswählen`, () => { choose(item.fixture.id); closeContext(true); }));
      }
    }
    context.replaceChildren(...actions);
    context.hidden = false;
    const bounds = trigger.getBoundingClientRect();
    const x = event.clientX || bounds.left;
    const y = event.clientY || bounds.bottom;
    context.style.left = `${Math.max(4, Math.min(x, window.innerWidth - context.offsetWidth - 4))}px`;
    context.style.top = `${Math.max(4, Math.min(y, window.innerHeight - context.offsetHeight - 4))}px`;
    actions[0].focus();
  }

  function clearPreview() {
    for (const cell of previewCells) delete cell.dataset.preview;
    previewCells = [];
  }

  function startDrag(event, device, grabbedAddress) {
    if (state.locked || !device?.start || !event.dataTransfer) return;
    hideTooltip();
    if (!selected.has(device.fixture.id)) choose(device.fixture.id);
    const devices = movableSelection();
    if (!devices.length) {
      event.preventDefault();
      return;
    }
    drag = {devices, offset: grabbedAddress - devices[0].start};
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", device.fixture.name);
  }

  function previewMove(address) {
    clearPreview();
    const offset = address - drag.offset - drag.devices[0].start;
    const addresses = new Set(drag.devices.flatMap(device => device.addresses.map(value => value + offset)));
    const ids = new Set(drag.devices.map(device => device.fixture.id));
    const outOfBounds = [...addresses].some(value => !validAddress(value));
    for (const next of addresses) {
      if (!validAddress(next)) continue;
      const cell = cells[next - 1];
      const occupied = displayed.occupancy[next].some(device => !ids.has(device.fixture.id));
      cell.dataset.preview = outOfBounds ? "invalid" : occupied ? "occupied" : "move";
      previewCells.push(cell);
    }
  }

  function endDrag() {
    clearPreview();
    for (const tab of universeNav.querySelectorAll("[data-preview]")) delete tab.dataset.preview;
    drag = undefined;
  }

  grid.addEventListener("pointerover", event => showTooltip(event.target.closest(".pg-cell")));
  grid.addEventListener("pointerleave", hideTooltip);
  grid.addEventListener("focusin", event => showTooltip(event.target.closest(".pg-cell")));
  grid.addEventListener("focusout", hideTooltip);
  document.addEventListener("scroll", hideTooltip, {capture: true, passive: true});
  grid.addEventListener("click", event => {
    const cell = event.target.closest(".pg-cell");
    if (!cell) return;
    const address = Number(cell.dataset.address);
    focusAddress(address, false);
    if (!addressFixture(address) && callbacks.onFree?.(universeId, address)) return;
    choose(addressFixture(address)?.fixture.id, event);
  });
  grid.addEventListener("dblclick", event => {
    const device = addressFixture(Number(event.target.closest(".pg-cell")?.dataset.address));
    if (device) run("onEdit", [device.fixture.id]);
  });
  grid.addEventListener("contextmenu", event => {
    const cell = event.target.closest(".pg-cell");
    const address = Number(cell?.dataset.address);
    const device = addressFixture(address);
    if (device) openContext(event, device, cell, displayed.occupancy[address]);
  });
  grid.addEventListener("keydown", event => {
    const cell = event.target.closest(".pg-cell");
    if (!cell) return;
    const address = Number(cell.dataset.address);
    const rowLength = columns();
    const offset = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -rowLength, ArrowDown: rowLength}[event.key];
    let next = address;
    if (offset) next += offset;
    else if (event.key === "Home") next = event.ctrlKey ? 1 : address - (address - 1) % rowLength;
    else if (event.key === "End") next = event.ctrlKey ? addressCount : address + rowLength - 1 - (address - 1) % rowLength;
    else return;
    event.preventDefault();
    focusAddress(next);
  });
  grid.addEventListener("dragstart", event => {
    const address = Number(event.target.closest(".pg-cell")?.dataset.address);
    startDrag(event, addressFixture(address), address);
  });
  grid.addEventListener("dragover", event => {
    const cell = event.target.closest(".pg-cell");
    if (cell && event.dataTransfer.types.includes(profileType)) {
      if (!callbacks.onProfileOver?.(universeId, Number(cell.dataset.address))) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      return;
    }
    if (!drag || !cell) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    previewMove(Number(cell.dataset.address));
  });
  grid.addEventListener("dragleave", event => {
    if (grid.contains(event.relatedTarget)) return;
    clearPreview();
    if (event.dataTransfer.types.includes(profileType)) preview(null);
  });
  grid.addEventListener("drop", event => {
    const cell = event.target.closest(".pg-cell");
    if (cell && event.dataTransfer.types.includes(profileType)) {
      event.preventDefault();
      callbacks.onProfileDrop?.(universeId, Number(cell.dataset.address));
      return;
    }
    if (!drag || !cell) return;
    event.preventDefault();
    const address = Number(cell.dataset.address) - drag.offset;
    const {devices} = drag;
    endDrag();
    moveSelection(devices, universeId, address);
  });

  universeNav.addEventListener("dragover", event => {
    const tab = event.target.closest("[data-universe]");
    // A device from the list that is held over another universe opens it.
    if (tab && event.dataTransfer.types.includes(profileType)) { selectUniverse(Number(tab.dataset.universe)); return; }
    if (!drag || !tab || Number(tab.dataset.universe) === universeId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    tab.dataset.preview = "move";
  });
  universeNav.addEventListener("dragleave", event => {
    const tab = event.target.closest("[data-universe]");
    if (tab && !tab.contains(event.relatedTarget)) delete tab.dataset.preview;
  });
  universeNav.addEventListener("drop", event => {
    const tab = event.target.closest("[data-universe]");
    if (!drag || !tab) return;
    event.preventDefault();
    const {devices} = drag;
    delete tab.dataset.preview;
    endDrag();
    moveSelection(devices, Number(tab.dataset.universe), devices[0].start);
  });

  function rowDevice(event) {
    const trigger = event.target.closest("[data-fixture]") || event.target.closest("tbody tr")?.querySelector("[data-fixture]");
    return trigger && {device: patch.byId.get(trigger.dataset.fixture), trigger};
  }
  for (const list of [fixtureList, tableHost]) {
    list.addEventListener("click", event => {
      const match = rowDevice(event);
      if (match) choose(match.device.fixture.id, event);
    });
    list.addEventListener("dblclick", event => {
      const match = rowDevice(event);
      if (match) run("onEdit", [match.device.fixture.id]);
    });
    list.addEventListener("contextmenu", event => {
      const match = rowDevice(event);
      if (match) openContext(event, match.device, match.trigger);
    });
    list.addEventListener("dragstart", event => {
      const device = rowDevice(event)?.device;
      startDrag(event, device, device?.start);
    });
  }
  container.addEventListener("dragend", endDrag);
  container.addEventListener("keydown", event => {
    if (event.key === "Escape" && !context.hidden) {
      closeContext(true);
      return;
    }
    if (event.key === "Escape" && !tooltip.hidden) hideTooltip();
    if (event.target.closest("input, select, textarea, [contenteditable=true]")) return;
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    let action;
    if (command && key === "z") action = event.shiftKey ? "redo" : "undo";
    else if (command && key === "y") action = "redo";
    else if (command && key === "d") action = "duplicate";
    else if (key === "delete") action = "delete";
    if (action && !field(action).disabled) {
      event.preventDefault();
      field(action).click();
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!context.contains(event.target)) closeContext();
    if (!exportMenu.contains(event.target)) exportMenu.open = false;
  });
  search.addEventListener("input", refreshFilter);
  group.addEventListener("change", refreshFilter);
  field("matrix").addEventListener("click", () => setView("matrix"));
  field("table").addEventListener("click", () => setView("table"));
  field("select-all").addEventListener("click", () => {
    selected = new Set(visibleDevices.map(device => device.fixture.id));
    rangeAnchor = visibleDevices[0]?.fixture.id;
    updateSelection(true);
  });
  field("add").addEventListener("click", () => run("onAdd", universeId));
  field("universe").addEventListener("click", () => run("onUniverse", displayed.universe));
  field("undo").addEventListener("click", () => run("onUndo"));
  field("redo").addEventListener("click", () => run("onRedo"));
  field("edit").addEventListener("click", () => run("onEdit", [...selected]));
  field("identify").addEventListener("click", () => run("onIdentify", [...selected]));
  field("duplicate").addEventListener("click", () => run("onDuplicate", [...selected]));
  field("delete").addEventListener("click", () => run("onDelete", [...selected]));
  moveForm.addEventListener("submit", event => {
    event.preventDefault();
    moveSelection(movableSelection(), Number(targetUniverse.value), targetAddress.valueAsNumber);
  });
  field("csv").addEventListener("click", () => {
    exportMenu.open = false;
    download(document, "lichtregie-patch.csv", exportCsv(patch), "text/csv;charset=utf-8");
  });
  field("json").addEventListener("click", () => {
    exportMenu.open = false;
    const value = {version: 1, universes: [...patch.byUniverse.values()].map(item => item.universe), fixtures: state.fixtures};
    download(document, "lichtregie-patch.json", `${JSON.stringify(value, null, 2)}\n`, "application/json");
  });
  async function print(scope = "all") {
    exportMenu.open = false;
    if (printPending) return;
    const devices = scope === "selected" ? selectedDevices() : visibleDevices;
    if (scope !== "all" && !devices.length) return;
    if (callbacks.openPrint) {
      const selection = scope === "all" ? undefined : devices.map(device => device.fixture.id);
      try { await callbacks.openPrint({report: "patch", selection}); }
      catch (error) { showStatus(error.message, true); }
      return;
    }
    printPending = true;
    const universes = scope === "all" ? patch.byUniverse.values() : [{...displayed, fixtures: devices}];
    const label = scope === "selected" ? " · Ausgewählte Geräte" : scope === "visible" ? " · Sichtbare Geräte" : "";
    const sheet = printSheet(document, universes, `Lichtregie · DMX-Patch${label}`);
    try {
      await printTechnicalSheet(sheet, callbacks.onPrint || window.lichtregie?.printPatch, "pg-printing");
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      printPending = false;
    }
  }
  field("print").addEventListener("click", () => print());
  field("print-visible").addEventListener("click", () => print("visible"));
  field("print-selected").addEventListener("click", () => print("selected"));

  function render(next) {
    state = next;
    field("undo").disabled = state.locked || !state.canUndo;
    field("redo").disabled = state.locked || !state.canRedo;
    field("add").disabled = Boolean(state.locked);
    field("universe").disabled = Boolean(state.locked);
    if (state.active === false && displayed) {
      closeContext();
      hideTooltip();
      exportMenu.open = false;
      return;
    }
    const nextSnapshot = JSON.stringify([state.fixtures, state.universes, state.locked]);
    if (nextSnapshot === snapshot) return;
    snapshot = nextSnapshot;
    patch = makePatch(state.fixtures, state.universes);
    if (!patch.byUniverse.has(universeId)) universeId = patch.byUniverse.keys().next().value;
    refreshView();
  }

  new window.ResizeObserver(countColumns).observe(sheet);

  /** Places of new devices, dashed; null takes them away. */
  function preview(list, universe = universeId) {
    planned = list?.length ? {list, universe} : null;
    if (planned) hideTooltip();
    if (planned && universe !== universeId) selectUniverse(universe);
    else drawBars();
    if (planned) setView("matrix");
  }

  render(state);
  return {
    render,
    preview,
    /** Marks devices, for example those that were just patched. */
    select(ids) { selected = new Set(ids.filter(id => patch.byId.get(id)?.universe === universeId)); rangeAnchor = ids[0]; updateSelection(true); },
    /** Where the first new device is on the screen. */
    anchor() {
      const first = bars.querySelector(".is-new") ?? cells[(planned?.list[0]?.start ?? 1) - 1];
      const box = first.getBoundingClientRect();
      if (box.top < 90 || box.bottom > window.innerHeight - 40) first.scrollIntoView({block: "center"});
      return first.getBoundingClientRect();
    },
    print,
    selectUniverse,
    getView: () => ({
      mode: view, universeId, visibleFixtureIds: visibleDevices.map(device => device.fixture.id), selectedFixtureIds: [...selected]
    })
  };
}
