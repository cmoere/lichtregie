import {plugLabel, plugsFor} from "./cable-plugs.mjs";
import {documentedPlugs, plugEntries, withPlugs} from "./device-plugs.mjs";
import {localize,uiLocale} from "./i18n.mjs";
import {
  fixtureTypes, functionNames, botexPack, genericProfiles, importProfiles, importQlc, normalizeProfile, validateProfile
} from "./profile-model.mjs";
import {mountProfileAI,validateAiEvidenceCoverage} from "./profile-ai.mjs";
import {catalogueProfiles} from "./fixture-catalogue.mjs";
import {importGdtf} from "./gdtf-import.mjs";
import {attachActionIcon, attachIcon} from "./icons.mjs";
import {mountTechnicalTable, printTechnicalSheet} from "./technical-table.mjs";
import {brandLogo,editBrandAssets} from "./brand-assets.mjs";
import {fixtureTypeGroups, fixtureTypeIcon} from "./fixture-type-icons.mjs";
import {ensureManufacturerList} from "./manufacturers.mjs";

const storageKey = "lichtregie-fixture-library-v1";
const automaticBackupKey = "lichtregie-fixture-library-auto-v1";
const backupFormat = "lichtregie-fixture-library";
const sourceNames = {generic: "Standardprofil", reference: "Open Fixture Library", own: "Eigenes Profil", ai: "Mit KI erstellt", imported: "Importiert"};
const sourceStatusNames = {
  undocumented: "Ohne Beleg", extracted: "Extrahiert", verified: "Geprüft",
  ambiguous: "Mehrdeutig", conflicting: "Widersprüchlich", imported: "Importiert", manufacturer: "Herstellerunterlage", manual: "Herstellerunterlage",
  detected: "Automatisch erkannt", confirmed: "Manuell bestätigt", uncertain: "Unsichere Angabe"
};
const typeOptions = fixtureTypes.map(({id, name}) => [id, name]);
const functionOptions = Object.entries(functionNames);
const collator = new Intl.Collator("de", {sensitivity: "base", numeric: true});
const timestampFormat = new Intl.DateTimeFormat(uiLocale, {dateStyle: "medium", timeStyle: "short"});
const newId = () => globalThis.crypto.randomUUID();
const title = profile => [profile.manufacturer, profile.model].filter(Boolean).join(" ");
const typeName = type => typeOptions.find(([id]) => id === type)?.[1] || type;
const functionName = id => functionNames[id] || id;
const indexById = (list, id) => list.findIndex(item => item.id === id);
const searchable = string => String(string || "").toLocaleLowerCase("de").normalize("NFD").replace(/\p{Diacritic}/gu, "");
const labelChannels = count => `${count} ${count === 1 ? "Kanal" : "Kanäle"}`;
const labelMode = mode => `${localize(mode.name)} · ${localize(labelChannels(mode.footprint))}`;
const ownKind = kind => ["own", "ai", "imported"].includes(kind) ? kind : "imported";

function el(tag, className = "", content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function action(label, run, className = "") {
  const control = el("button", className, label);
  control.type = "button";
  control.addEventListener("click", run);
  return attachActionIcon(control, label);
}

function group(className, ...children) {
  const node = el("div", className);
  node.append(...children);
  return node;
}

function profileEvidence(profile, kind) {
  const priority = ["conflicting", "ambiguous", "uncertain", "verified", "confirmed", "manufacturer", "manual", "extracted", "detected", "imported", "undocumented"];
  const status = priority.find(value => profile.sources.some(source => source.status === value));
  if (status) return sourceStatusNames[status];
  if (profile.manualUrl) return "Handbuch verlinkt";
  if (profile.websiteUrl) return "Produktseite verlinkt";
  return kind === "generic" ? sourceNames.generic : "Ohne Beleg";
}

function profileSource(profile,kind) {
  if (kind==="reference") {
    if (profile.sources.some(source=>source.status==="manual" || source.status==="manufacturer")) return "Herstellerunterlage";
    if (profile.sources.some(source=>source.id==="qlc")) return "QLC+";
  }
  return sourceNames[kind];
}

function profileVisual(profile) {
  const brand = profile.manufacturer || profile.model;
  const initials = brand.trim().match(/\p{L}[\p{L}\p{N}]*/gu) || [];
  const letters = initials.length > 1 ? initials[0][0] + initials[1][0] : initials[0]?.slice(0, 2) || "?";
  const frame = el("span", "fl-visual");
  frame.append(el("span", "", letters.toLocaleUpperCase("de")));
  frame.setAttribute("aria-hidden", "true");
  const registered = brandLogo(profile.manufacturer);
  if (!profile.imageUrl && !registered) return frame;
  try {
    const url = new URL(registered?.url || profile.imageUrl, document.baseURI);
    if ((!registered && url.protocol !== "https:" && url.origin !== window.location.origin) || url.username || url.password) return frame;
    const picture = el("img");
    picture.alt = "";
    picture.loading = "lazy";
    picture.decoding = "async";
    picture.referrerPolicy = "no-referrer";
    picture.addEventListener("load", () => { frame.classList.add("fl-has-image"); }, {once: true});
    picture.addEventListener("error", () => picture.remove(), {once: true});
    picture.src = url.href;
    frame.append(picture);
  } catch { /* An unusable picture leaves the monogram in place. */ }
  return frame;
}

function options(control, choices, value) {
  const current = String(value ?? "");
  const items = choices.map(([id, name]) => new Option(name, String(id)));
  if (current && !items.some(option => option.value === current)) items.push(new Option(current, current));
  control.replaceChildren(...items);
  control.value = current;
  if (control.selectedIndex < 0 && items.length) control.selectedIndex = 0;
}

function labelled(label, control, className = "") {
  const wrapper = el("label", ["fl-field", className].filter(Boolean).join(" "));
  control.setAttribute("aria-label", label);
  wrapper.append(el("span", "", label), control);
  return wrapper;
}

function input(label, value, update, config = {}) {
  const isSelect = Array.isArray(config.choices);
  const isNumber = config.type === "number";
  const isCheck = config.type === "checkbox";
  const control = el(isSelect ? "select" : config.multiline ? "textarea" : "input");
  if (isSelect) options(control, config.choices, value);
  else {
    if (!config.multiline) control.type = config.type || "text";
    if (isCheck) control.checked = Boolean(value);
    else control.value = value ?? "";
  }
  if (config.placeholder) control.placeholder = config.placeholder;
  if (config.min !== undefined) control.min = config.min;
  if (config.max !== undefined) control.max = config.max;
  if (config.step !== undefined) control.step = config.step;
  if (config.maxLength !== undefined) control.maxLength = config.maxLength;
  control.required = Boolean(config.required);
  control.disabled = Boolean(config.disabled);
  if (config.name) control.name = config.name;
  if (config.list) control.setAttribute("list", config.list);
  control.addEventListener(isSelect || isCheck ? "change" : "input", () => {
    if (isCheck) update(control.checked);
    else if (isNumber) update(control.value === "" ? null : control.valueAsNumber);
    else update(control.value);
  });
  return labelled(label, control, isCheck ? "fl-check" : config.wide ? "fl-wide" : "");
}

// Device type picker: current type with icon; opens a searchable grid of all types grouped by
// category, each with a small icon.
function typePicker(object, {open = false} = {}) {
  const wrapper = el("div", "fl-field fl-wide fl-type-picker");
  const current = el("button", "fl-type-current");
  current.type = "button";
  const panel = el("div", "fl-type-panel");
  panel.hidden = !open;
  const search = el("input");
  search.type = "search";
  search.placeholder = "Gerätetyp suchen, z. B. Moving Head, PAR, Nebel …";
  search.setAttribute("aria-label", "Gerätetyp suchen");
  const groups = el("div", "fl-type-groups");
  panel.append(search, groups);
  function renderCurrent() {
    current.setAttribute("aria-expanded", String(!panel.hidden));
    current.replaceChildren(fixtureTypeIcon(object.type), el("b", "", typeName(object.type) || "Gerätetyp wählen"),
      el("span", "fl-type-change", panel.hidden ? "Ändern" : "Schließen"));
  }
  function renderGroups() {
    const query = search.value.trim().toLocaleLowerCase("de");
    groups.replaceChildren();
    for (const [title, ids] of fixtureTypeGroups) {
      const matches = ids.filter(id => !query || title.toLocaleLowerCase("de").includes(query) ||
        `${typeName(id)} ${id}`.toLocaleLowerCase("de").includes(query));
      if (!matches.length) continue;
      const grid = el("div", "fl-type-grid");
      grid.setAttribute("role", "radiogroup");
      grid.setAttribute("aria-label", title);
      for (const id of matches) {
        const tile = el("button", "fl-type-tile");
        tile.type = "button";
        tile.setAttribute("role", "radio");
        tile.setAttribute("aria-checked", String(object.type === id));
        tile.title = typeName(id);
        tile.append(fixtureTypeIcon(id), el("span", "", typeName(id)));
        tile.addEventListener("click", () => {
          object.type = id;
          panel.hidden = true;
          renderCurrent();
          renderGroups();
          current.focus();
        });
        grid.append(tile);
      }
      groups.append(el("h4", "", title), grid);
    }
    if (!groups.children.length) groups.append(el("p", "fl-muted", "Kein passender Gerätetyp gefunden."));
  }
  current.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    renderCurrent();
    if (!panel.hidden) search.focus();
  });
  search.addEventListener("input", renderGroups);
  search.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      groups.querySelector(".fl-type-tile")?.click();
    } else if (event.key === "Escape") {
      panel.hidden = true;
      renderCurrent();
      current.focus();
    }
  });
  wrapper.append(el("span", "", "Gerätetyp"), current, panel);
  renderCurrent();
  renderGroups();
  return wrapper;
}

function bound(object, key, label, config) {
  return input(label, object[key], value => { object[key] = value; }, config);
}

function section(name, ...items) {
  const node = el("section", "fl-section");
  node.append(el("h3", "", name), ...items);
  return node;
}

function definition(pairs) {
  const list = el("dl", "fl-definition");
  for (const [label, value] of pairs) {
    if (value !== "" && value != null) {
      const description = el("dd");
      description.append(value);
      list.append(el("dt", "", label), description);
    }
  }
  return list;
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : timestampFormat.format(date);
}

function externalLink(url, openExternal) {
  if (!url) return "";
  try {
    const linkUrl = new URL(url);
    if (!["http:", "https:"].includes(linkUrl.protocol) || linkUrl.username || linkUrl.password) return url;
    const link = el("a", "fl-link", linkUrl.hostname);
    link.href = linkUrl.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = linkUrl.href;
    if (openExternal) link.addEventListener("click", event => {
      event.preventDefault();
      openExternal(linkUrl.href);
    });
    return link;
  } catch { return url; }
}

function download(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2) + "\n"], {type: "application/json"});
  const url = URL.createObjectURL(blob);
  const link = el("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const emptyLibrary = () => ({entries: [], favorites: [], recent: [], modes: {}});

function loadLibrary() {
  const library = emptyLibrary();
  try {
    const data = JSON.parse(window.localStorage.getItem(storageKey));
    for (const entry of Array.isArray(data?.entries) ? data.entries : []) {
      try {
        const profile = normalizeProfile(entry.profile);
        if (!library.entries.some(existing => existing.profile.id === profile.id && existing.profile.revision === profile.revision)) {
          library.entries.push({profile, kind: ownKind(entry.kind)});
        }
      } catch { /* Recover the remaining profiles if an entry is damaged. */ }
    }
    if (Array.isArray(data?.favorites)) library.favorites = [...new Set(data.favorites.filter(item => typeof item === "string"))];
    if (data?.modes && typeof data.modes === "object") library.modes = Object.fromEntries(Object.entries(data.modes).filter(([, mode]) => typeof mode === "string").slice(-200));
    if (Array.isArray(data?.recent)) library.recent = [...new Set(data.recent.filter(item => typeof item === "string"))];
  } catch { /* The built-in profiles remain available. */ }
  return library;
}

function makeChannel(number) {
  return {
    id: newId(), number, name: `Kanal ${number}`, function: "custom", group: "", min: 0, max: 255,
    default: null, home: null, blackout: null, fine: null, invert: false,
    physicalMin: null, physicalMax: null, unit: "", pixel: "", sourceIds: [], ranges: []
  };
}

function newProfile() {
  return {
    id: newId(), revision: 1, manufacturer: "", model: "", type: typeOptions[0]?.[0] || "other", description: "",
    deviceVersion: "", firmware: "", manualUrl: "", websiteUrl: "", imageUrl: "",
    physical: [], pixels: [], sources: [], modes: [{id: newId(), name: "Standard", footprint: 1, channels: [makeChannel(1)]}]
  };
}

function patchDefaults(profile, universes) {
  return {
    modeId: profile.modes[0].id, universe: universes[0]?.id, start: 1, count: 1,
    name: title(profile), shortName: "", number: null, groups: "", location: "", notes: "",
    automatic: true, shared: false
  };
}

export function mountFixtureLibrary(container, {
  onPatch, request, onChange, openExternal, onPrint, openPrint, getKnowledgeReviewer,
  getUniverses = () => [{id: 1, name: "Universum 1"}]
} = {}) {
  const dialog = el("dialog", "fl-dialog");
  dialog.setAttribute("aria-label", "Geräteprofile und Patch");
  const heading = el("h2");
  const closeButton = action("Schließen", () => dialog.close());
  const content = el("div", "fl-content");
  const status = el("p", "fl-status");
  status.setAttribute("role", "status");
  const errorPanel = el("div", "fl-errors");
  errorPanel.setAttribute("role", "alert");
  errorPanel.tabIndex = -1;
  errorPanel.hidden = true;
  dialog.append(group("fl-header", heading, closeButton), status, errorPanel, content);
  container.append(dialog);

  const builtin = [{profile:botexPack, kind:"generic"}, ...genericProfiles.map(profile => ({profile, kind: "generic"})),
    ...catalogueProfiles.map(profile => ({profile, kind: "reference"}))];
  const library = loadLibrary();
  // Full Open Fixture Library catalogue (MIT License): loaded and converted in the background.
  let catalogue = {state: "idle", info: null};
  let libraryArgs = null;
  // The browser beside the patch shows the same profiles.
  const listeners = new Set(), searchTexts = new Map();
  const textOf = ({profile, kind}) => { const key = `${profile.id}:${profile.revision}`; if (!searchTexts.has(key)) searchTexts.set(key, searchable([title(profile), typeName(profile.type), profileSource(profile, kind)].join(" "))); return searchTexts.get(key); };
  function loadCatalogue() {
    if (catalogue.state !== "idle" || typeof Worker === "undefined") return;
    catalogue.state = "loading";
    let worker;
    try { worker = new Worker(new URL("./fixture-catalogue-worker.mjs", import.meta.url), {type: "module"}); }
    catch { catalogue.state = "error"; return; }
    worker.addEventListener("message", ({data}) => {
      worker.terminate();
      if (data.error) { catalogue.state = "error"; return; }
      const known = new Set(builtin.map(entry => entry.profile.id));
      for (const profile of data.profiles) if (!known.has(profile.id)) builtin.push({profile, kind: "reference"});
      catalogue = {state: "ready", info: data.info};
      searchTexts.clear();
      for (const heard of listeners) heard();
      manufacturerList();
      if (libraryArgs && dialog.open && ["library", "pick"].includes(screen)) {
        const search=content.querySelector(".fl-filters input[type=search]");
        const caret=document.activeElement===search && search ? [search.selectionStart,search.selectionEnd] : null;
        showLibrary(...libraryArgs);
        if (caret) content.querySelector(".fl-filters input[type=search]")?.setSelectionRange(...caret);
      }
    });
    worker.addEventListener("error", () => { catalogue.state = "error"; worker.terminate(); });
    worker.postMessage({url: new URL("./fixture-catalogue-data.json", import.meta.url).href,
      qlcUrl: new URL("./fixture-catalogue-qlc.json.gz", import.meta.url).href,
      extraUrl: new URL("./fixture-catalogue-extra.json", import.meta.url).href});
  }
  loadCatalogue();
  function manufacturerList() {
    return ensureManufacturerList([...builtin, ...library.entries].map(({profile}) => profile.manufacturer));
  }
  const filters = {search: "", type: "", manufacturer: "", list: "all"};
  const tableSettings = {};
  let libraryView = "list";
  let libraryGroup = "";
  let visibleEntries;
  let current;
  let screen = "library";
  let draft;
  let draftKind;
  let draftOrigin;
  let modeId;
  let channelId;
  let editorPanel;
  let cleanupAI;
  let importing = false;
  let patching = false;
  let printing = false;
  let lastBackup = 0;
  let persistenceNotice = "";

  function versions(id) {
    return [...library.entries, ...builtin].filter(entry => entry.profile.id === id)
      .sort((a, b) => b.profile.revision - a.profile.revision);
  }

  function entryFor(id, revision) {
    const entries = versions(id);
    return revision == null ? entries[0] : entries.find(entry => entry.profile.revision === Number(revision));
  }

  function latestEntries() {
    const latest = new Map();
    for (const {profile, kind} of [...builtin, ...library.entries]) {
      if (!latest.has(profile.id) || latest.get(profile.id).profile.revision < profile.revision) latest.set(profile.id, {profile, kind});
    }
    return [...latest.values()];
  }

  function select(profile) {
    current = {id: profile.id, revision: profile.revision};
  }

  function persist() {
    try {
      const previous = window.localStorage.getItem(storageKey);
      const serialized = JSON.stringify(library);
      window.localStorage.setItem(storageKey, serialized);
      persistenceNotice = "";
      if (previous && serialized !== previous && Date.now() - lastBackup > 300000) {
        try {
          window.localStorage.setItem(automaticBackupKey, previous);
          lastBackup = Date.now();
        } catch { /* The active library takes priority over an automatic backup. */ }
      }
    } catch { persistenceNotice = "Der lokale Speicher ist nicht verfügbar. Änderungen gelten für diese Sitzung."; }
    onChange?.();
    for (const heard of listeners) heard();
  }

  function announce(message = "") {
    status.textContent = [message, persistenceNotice].filter(Boolean).join(" ");
    status.hidden = !status.textContent;
  }

  function showErrors(issues) {
    const lines = Array.isArray(issues) ? issues : issues?.issues || [issues?.message || String(issues || "Unbekannter Fehler.")];
    const list = el("ul");
    for (const issue of lines) list.append(el("li", "", issue));
    errorPanel.replaceChildren(list);
    errorPanel.hidden = false;
    errorPanel.focus();
  }

  function clearErrors() {
    errorPanel.hidden = true;
    errorPanel.replaceChildren();
  }

  function hideAI() {
    cleanupAI?.();
    cleanupAI = undefined;
  }

  function begin(next, label, message) {
    if (screen === "ai") hideAI();
    screen = next;
    heading.textContent = label;
    clearErrors();
    announce(message);
    content.replaceChildren();
    content.scrollTop = 0;
  }

  dialog.addEventListener("close", () => { if (!dialog.open) hideAI(); });

  const sourceLink = url => externalLink(url, openExternal && (async href => {
    try { await openExternal(href); }
    catch (error) { showErrors(error); }
  }));

  function toggleFavorite(profile) {
    const index = library.favorites.indexOf(profile.id);
    if (index >= 0) library.favorites.splice(index, 1);
    else library.favorites.push(profile.id);
    persist();
  }

  function showLibrary(message, forPatch = false) {
    libraryArgs = [message, forPatch];
    begin(forPatch ? "pick" : "library", forPatch ? "Geräteprofil auswählen" : "Gerätebibliothek", message);
    const search = input("Profile suchen", filters.search, value => {
      filters.search = value;
      redraw();
    }, {type: "search", placeholder: "Hersteller, Modell oder Gerätetyp"});
    const typeFilter = input("Gerätetyp", filters.type, value => {
      filters.type = value;
      redraw();
    }, {choices: [["", "Alle Gerätetypen"], ...typeOptions]});
    const manufacturers = [...new Set([...builtin, ...library.entries].map(({profile}) => profile.manufacturer).filter(Boolean))]
      .sort(collator.compare);
    const manufacturerFilter = input("Hersteller", filters.manufacturer, value => {
      filters.manufacturer = value;
      redraw();
    }, {choices: [["", "Alle Hersteller"], ...manufacturers.map(name => [name, name])]});
    const categories = group("fl-tabs");
    categories.setAttribute("role", "group");
    categories.setAttribute("aria-label", "Profilauswahl");
    const categoryButtons = [
      ["all", "Alle Profile"], ["favorites", "Favoriten"], ["recent", "Zuletzt verwendet"]
    ].map(([key, name]) => {
      const button = action(name, () => { filters.list = key; redraw(); });
      categories.append(button);
      return [key, button];
    });
    const views = group("fl-tabs fl-view-switch");
    views.setAttribute("role", "group");
    views.setAttribute("aria-label", "Bibliotheksansicht");
    const viewButtons = [["list", "Liste"], ["table", "Tabelle"], ["grid", "Raster"]].map(([key, name]) => {
      const button = action(name, () => { libraryView = key; redraw(); });
      views.append(button);
      return [key, button];
    });
    const grouping = input("Gruppieren nach", libraryGroup, value => {
      libraryGroup = value;
      redraw();
    }, {choices: [["", "Keine Gruppierung"], ["manufacturer", "Hersteller"], ["type", "Gerätetyp"]]});
    const list = group("fl-profile-list");
    list.setAttribute("aria-label", "Geräteprofile");
    const tableHost = group("fl-profile-table");
    const empty = el("p", "fl-empty", "Keine passenden Profile.");
    empty.hidden = true;
    const detail = el("div", "fl-profile-detail");
    const left = group("fl-list-panel", list, tableHost, empty);
    const split = group("fl-split", left, detail);
    let eligibleRows = [];
    const groupName = ({profile}) => {
      if (libraryGroup === "manufacturer") return profile.manufacturer || "Ohne Hersteller";
      if (libraryGroup === "type") return typeName(profile.type);
      return "";
    };
    const table = mountTechnicalTable(tableHost, {
      settings: tableSettings,
      label: "Geräteprofile",
      getGroup: groupName,
      onRowsChange(rows) {
        empty.hidden = rows.length > 0;
        if (libraryView === "table") showCurrent(rows);
      },
      columns: [
        {id: "model", label: "Profil", width: 213, value: ({profile}) => title(profile),
          render: ({profile}) => profileButton(profile)},
        {id: "manufacturer", label: "Hersteller", width: 126, value: ({profile}) => profile.manufacturer},
        {id: "type", label: "Gerätetyp", width: 150, value: ({profile}) => typeName(profile.type), render: ({profile}) => {
          const cell = el("span", "fl-type-cell");
          cell.append(fixtureTypeIcon(profile.type, "fl-type-icon is-small"), typeName(profile.type));
          return cell;
        }},
        {id: "modes", label: "DMX-Modi", width: 90, value: ({profile}) => profile.modes.length},
        {id: "source", label: "Herkunft", width: 130, value: ({profile,kind}) => profileSource(profile,kind)},
        {id: "evidence", label: "Quellenstatus", width: 134, value: ({profile, kind}) => profileEvidence(profile, kind)},
        {id: "favorite", label: "Favorit", width: 78, filter: false, value: ({profile}) => Number(library.favorites.includes(profile.id)),
          render: ({profile}) => favoriteButton(profile)}
      ]
    });
    const printMenu = el("details", "fl-print-menu");
    const printVisible = action("Sichtbare Profile drucken", () => {
      printMenu.open = false;
      printProfiles(libraryView === "table" ? table.getRows() : eligibleRows);
    });
    const printSelected = action("Ausgewähltes Profil drucken", () => {
      printMenu.open = false;
      const selected = current && entryFor(current.id, current.revision);
      if (selected) printProfiles([selected]);
    });
    printMenu.append(el("summary", "", "Drucken / PDF"), group("fl-print-options", printVisible, printSelected));
    const commands = forPatch ? [action("Andere Quelle wählen", showAdd)] : [
      action("Gerät hinzufügen", showAdd, "fl-primary"),
      action("Neues Profil", () => openEditor(newProfile(), "own", "library")),
      action("Mit KI erstellen", () => showAI("library")),
      action("Importieren", () => showImport("library")),
      ...(manufacturers.length ? [action("Herstellerlogos verwalten",()=>editBrandAssets(container,manufacturers,redraw))] : []),
      action("Bibliothek sichern", saveBackup),
      action("Automatische Sicherung einlesen", restoreAutomatic), printMenu
    ];
    const credit = el("p", "fl-muted fl-catalogue-credit");
    const brands = new Set(builtin.filter(entry => entry.kind === "reference").map(entry => entry.profile.manufacturer)).size;
    const devices = builtin.filter(entry => entry.kind === "reference").length;
    credit.textContent = catalogue.state === "loading" ? "Gerätekatalog wird geladen …" :
      `Gerätekatalog: ${devices} Geräte von ${brands} Herstellern · Quellen: Open Fixture Library (MIT-Lizenz), QLC+ Gerätebibliothek (Apache-2.0), Herstellerunterlagen${catalogue.info?.date ? `, Stand ${catalogue.info.date.split("-").reverse().join(".")}` : ""}. Werte vor dem Einsatz mit dem Handbuch prüfen.`;
    content.append(group("fl-actions", ...commands), group("fl-filters", search, typeFilter, manufacturerFilter, grouping),
      group("fl-library-toolbar", categories, views), split, credit);
    redraw();
    search.querySelector("input").focus();

    function redraw() {
      const searchTerms = searchable(filters.search).trim().split(/\s+/).filter(Boolean);
      const eligible = latestEntries().filter(({profile, kind}) => {
        const text = searchable([title(profile), typeName(profile.type), profile.description, profileSource(profile,kind)].join(" "));
        return (!filters.type || profile.type === filters.type)
          && (!filters.manufacturer || profile.manufacturer === filters.manufacturer)
          && (filters.list !== "favorites" || library.favorites.includes(profile.id))
          && (filters.list !== "recent" || library.recent.includes(profile.id))
          && searchTerms.every(term => text.includes(term));
      }).sort((a, b) => collator.compare(groupName(a), groupName(b)) || (filters.list === "recent"
        ? library.recent.indexOf(a.profile.id) - library.recent.indexOf(b.profile.id)
        : collator.compare(title(a.profile), title(b.profile))));
      eligibleRows = eligible;
      for (const [key, button] of categoryButtons) button.setAttribute("aria-pressed", String(filters.list === key));
      for (const [key, button] of viewButtons) button.setAttribute("aria-pressed", String(libraryView === key));
      split.dataset.view = libraryView;
      list.hidden = libraryView === "table";
      tableHost.hidden = libraryView !== "table";
      if (libraryView === "table") {
        list.replaceChildren();
        table.setRows(eligible);
        return;
      }
      table.setRows([]);
      empty.hidden = eligible.length > 0;
      const sections = [];
      let label;
      let rows;
      for (const entry of eligible) {
        const {profile, kind} = entry;
        const nextLabel = groupName(entry);
        if (nextLabel !== label) {
          rows = el("ul", "fl-profile-rows");
          const section = group("fl-profile-group");
          if (nextLabel) section.append(el("h3", "fl-group-heading", nextLabel));
          section.append(rows);
          sections.push(section);
          label = nextLabel;
        }
        const row = el("li", "fl-profile-row");
        row.append(profileButton(profile, kind), favoriteButton(profile));
        rows.append(row);
      }
      list.replaceChildren(...sections);
      showCurrent(eligible);
    }

    function showCurrent(rows) {
      visibleEntries = rows;
      if (!rows.some(({profile}) => profile.id === current?.id)) current = undefined;
      if (!current && rows[0]) select(rows[0].profile);
      printVisible.disabled = !rows.length;
      printSelected.disabled = !current;
      for (const button of left.querySelectorAll(".fl-profile-name")) {
        button.removeAttribute("aria-current");
        if (button.dataset.profileId === current?.id) button.setAttribute("aria-current", "true");
      }
      detail.replaceChildren();
      const selected = current && entryFor(current.id, current.revision);
      if (selected) renderDetail(detail, selected, forPatch, redraw);
    }

    function profileButton(profile, kind) {
      const name = action("", () => {
        select(profile);
        showCurrent(libraryView === "table" ? table.getRows() : eligibleRows);
      }, "fl-profile-name");
      name.dataset.profileId = profile.id;
      const copy = el("span", "fl-profile-copy");
      copy.append(el("strong", "", title(profile)));
      if (kind) {
        const meta = el("small", "fl-profile-meta");
        meta.append(fixtureTypeIcon(profile.type, "fl-type-icon is-small"), `${typeName(profile.type)} · ${profileSource(profile,kind)}`);
        copy.append(meta);
      }
      name.append(profileVisual(profile), copy);
      return name;
    }

    function favoriteButton(profile) {
      const starred = library.favorites.includes(profile.id);
      const favorite = attachIcon(action("", () => {
        toggleFavorite(profile);
        redraw();
        [...left.querySelectorAll(".fl-star")].find(button => button.dataset.profileId === profile.id)?.focus();
        announce(starred ? "Aus den Favoriten entfernt." : "Zu den Favoriten hinzugefügt.");
      }, "fl-star"), "star");
      favorite.dataset.profileId = profile.id;
      favorite.setAttribute("aria-label", `${title(profile)} als Favorit`);
      favorite.setAttribute("aria-pressed", String(starred));
      return favorite;
    }
  }

  async function printProfiles(entries) {
    if (printing || !entries.length) return;
    if (openPrint) {
      const profile = entries.length === 1 ? entries[0].profile : null;
      try {
        await openPrint(profile ? {report:"profile-detail",profileId:profile.id+":"+profile.revision,profile}
          : {report:"profiles",selection:entries.map(({profile})=>profile.id)});
      }
      catch (error) { showErrors(error); }
      return;
    }
    printing = true;
    const sheet = el("main", "tt-print-sheet");
    sheet.append(el("h1", "", "Gerätebibliothek"));
    const table = el("table");
    const header = table.createTHead().insertRow();
    for (const label of ["Hersteller / Modell", "Gerätetyp", "Revision", "DMX-Modi", "Quellenstatus"]) {
      const cell = el("th", "", label);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    for (const {profile, kind} of entries) {
      const row = body.insertRow();
      const modes = profile.modes.map(labelMode).join("\n");
      for (const value of [title(profile), typeName(profile.type), profile.revision, modes, profileEvidence(profile, kind)]) {
        row.insertCell().textContent = value;
      }
    }
    sheet.append(table);
    try { await printTechnicalSheet(sheet, onPrint || window.lichtregie?.printPatch); }
    catch (error) { showErrors(error); }
    finally { printing = false; }
  }

  function renderDetail(target, {profile, kind}, forPatch, refresh) {
    const titleBlock = group("fl-detail-title", el("h3", "", title(profile)),
      el("p", "fl-muted", `${typeName(profile.type)} · ${profileSource(profile,kind)}`),
      el("p", "fl-evidence", profileEvidence(profile, kind)));
    const versionList = versions(profile.id);
    const versionPicker = input("Profilrevision", profile.revision, value => {
      current.revision = Number(value);
      refresh();
      target.querySelector("select")?.focus();
    }, {choices: versionList.map(entry => [entry.profile.revision, `${entry.profile.revision}${entry === versionList[0] ? " · aktuell" : ""}`])});
    target.append(group("fl-detail-heading", group("fl-detail-identity", profileVisual(profile), titleBlock), versionPicker));
    const add = action("Für Patch verwenden", () => showPatch(profile, forPatch ? "pick" : "library"), "fl-primary");
    const commands = [add];
    if (!forPatch) {
      if (kind !== "generic") commands.push(action("Bearbeiten", () => openEditor(profile, kind, "library")));
      commands.push(action("Duplizieren", () => {
        const copy = structuredClone(profile);
        copy.id = newId();
        copy.revision = 1;
        copy.model = `${profile.model} (Kopie)`;
        openEditor(copy, "own", "library");
      }));
      commands.push(action("Profil exportieren", () => download(`${profile.id}-v${profile.revision}.json`, profile)));
      if (profile.manufacturer && profile.sources.length && kind!=="generic") {
        commands.push(action("Geprüftes Profilwissen speichern",()=>showKnowledgeContribution(profile)));
      }
    }
    target.append(group("fl-actions fl-detail-actions", ...commands));
    if (profile.description) target.append(el("p", "fl-preserve", profile.description));
    const brand = brandLogo(profile.manufacturer);
    const info = definition([
      ["Geräteversion", profile.deviceVersion], ["Firmware", profile.firmware],
      ["Handbuch", sourceLink(profile.manualUrl)], ["Website", sourceLink(profile.websiteUrl)],
      ["Gerätebild", sourceLink(profile.imageUrl)],
      ["Logoquelle", sourceLink(brand?.source)],["Nutzungsfreigabe",brand?.license],["Logo zuletzt geändert",brand?.updatedAt ? formatDate(brand.updatedAt) : ""]
    ]);
    if (info.children.length) target.append(info);
    if (profile.imageUrl.startsWith("https://")) target.append(profileImage(profile));
    const modeList = el("ul", "fl-mode-list");
    for (const mode of profile.modes) {
      const item = el("li");
      const details = el("details", "fl-mode-details");
      details.append(el("summary", "", labelMode(mode)));
      details.addEventListener("toggle", () => {
        if (details.open && details.children.length === 1) details.append(modePreview(mode));
      });
      item.append(details);
      modeList.append(item);
    }
    target.append(section("DMX-Modi", modeList));
    if (profile.physical.length) target.append(section("Technische Daten", definition(profile.physical.map(({label, value}) => [label, value]))));
    if (profile.pixels.length) target.append(section("Pixel", definition(profile.pixels.map(({name, id, x, y}) => [
      name || id, x == null || y == null ? "Position nicht angegeben" : `${x} / ${y}`
    ]))));
    if (profile.sources.length) {
      const sources = el("ul", "fl-source-list");
      for (const source of profile.sources) {
        const item = el("li");
        item.append(el("strong", "", source.title || source.id));
        const fields = definition([
          ["Quelle", sourceLink(source.url)], ["Seite", source.page],
          ["Status", sourceStatusNames[source.status] || source.status],
          ["Analysiert am", source.analyzedAt ? formatDate(source.analyzedAt) : ""], ["Auszug", source.excerpt]
        ]);
        if (fields.children.length) item.append(fields);
        sources.append(item);
      }
      target.append(section("Quellen", sources));
    }
  }

  function profileImage(profile) {
    const details = el("details");
    details.append(el("summary", "", "Gerätebild anzeigen"));
    details.addEventListener("toggle", () => {
      if (!details.open || details.children.length > 1) return;
      const image = el("img", "fl-image");
      image.alt = title(profile);
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.replaceWith(el("p", "fl-muted", "Das Gerätebild konnte nicht geladen werden.")));
      image.src = profile.imageUrl;
      details.append(image);
    });
    return details;
  }

  function modePreview(mode) {
    const table = el("table", "fl-channel-table");
    const head = el("thead");
    const header = el("tr");
    for (const label of ["Kanal", "Name", "Funktion", "DMX-Bereiche"]) {
      const cell = el("th", "", label);
      cell.scope = "col";
      header.append(cell);
    }
    head.append(header);
    const body = el("tbody");
    for (const channel of [...mode.channels].sort((a, b) => a.number - b.number)) {
      const row = el("tr");
      const position = el("th", "", channel.number);
      position.scope = "row";
      row.append(position, el("td", "", channel.name), el("td", "", functionName(channel.function)));
      const rangeCell = el("td");
      if (channel.ranges.length) {
        const ranges = el("ul", "fl-range-list");
        for (const range of channel.ranges) ranges.append(el("li", "", `${range.min}–${range.max} · ${localize(range.name)}`));
        rangeCell.append(ranges);
      } else rangeCell.textContent = `${channel.min}–${channel.max}`;
      row.append(rangeCell);
      body.append(row);
    }
    table.append(head, body);
    return group("fl-table-wrap", table);
  }

  function showAdd() {
    begin("add", "Geräte hinzufügen");
    const chooser = el("div", "fl-choices");
    for (const [label, description, next] of [
      ["Aus Bibliothek wählen", "Ein gespeichertes oder mitgeliefertes Profil auswählen.", () => showLibrary("", true)],
      ["Mit KI erstellen", "Ein Handbuch oder eine Kanaltabelle für einen Profilentwurf auswerten.", () => showAI("add")],
      ["Manuell erstellen", "DMX-Modi und Kanäle selbst erfassen.", () => openEditor(newProfile(), "own", "add")],
      ["Datei importieren", "Ein Geräteprofil oder eine Bibliothekssicherung öffnen.", () => showImport("add")]
    ]) {
      const option = action(label, next, "fl-choice");
      option.append(el("small", "", description));
      chooser.append(option);
    }
    content.append(chooser, group("fl-actions", action("Zur Gerätebibliothek", () => showLibrary())));
    chooser.querySelector("button").focus();
  }

  function showAI(origin, start = null) {
    begin("ai", "Profil mit KI erstellen");
    const workspace = el("div", "fl-ai");
    const back = () => origin === "add" ? showAdd() : showLibrary();
    content.append(group("fl-actions", action("Zurück", back)), workspace);
    cleanupAI = mountProfileAI(workspace, {
      request, start,
      findProfiles:({manufacturer,model,firmware})=>{
        const matching=[...builtin,...library.entries].filter(({profile})=>searchable(profile.manufacturer)===searchable(manufacturer)
          && searchable(profile.model)===searchable(model) &&
          (!firmware || searchable(profile.firmware)===searchable(firmware)));
        return matching.sort((a,b)=>b.profile.revision-a.profile.revision).slice(0,8).map(({profile})=>({
          label:`${title(profile)} · Revision ${profile.revision}${profile.firmware ? " · FW "+profile.firmware : ""}`,
          open:()=>open({page:origin==="add"?"patch":"library",profileId:profile.id,revision:profile.revision})
        }));
      },
      onDraft: profile => openEditor(profile, "ai", origin, "Prüfe die extrahierten Modi, Kanäle und Quellen vor dem Speichern."),
      onClose: back
    });
  }

  function showKnowledgeContribution(profile) {
    begin("knowledge","Geprüftes Profilwissen speichern");
    const form=el("form","fl-form");
    const mode=el("select");
    const evidence=el("select");
    const firmware=el("input");
    firmware.value=profile.firmware || "";
    firmware.required=true;
    firmware.maxLength=80;
    firmware.placeholder="Genaue dokumentierte Firmware";
    const reason=el("textarea");
    reason.required=true;
    reason.maxLength=1000;
    const verify=el("input");
    verify.type="checkbox";
    verify.required=true;
    options(mode,profile.modes.map(row=>[row.id,row.name]),profile.modes[0].id);
    options(evidence,profile.sources.map(row=>[row.id,row.title || row.id]),profile.sources[0].id);
    const submit=el("button","fl-primary","Als bestätigtes Wissen speichern");
    const back=action("Zurück",()=>open({profileId:profile.id,revision:profile.revision}));
    form.append(el("p","fl-muted",title(profile)+" · Revision "+profile.revision),
      labelled("DMX-Modus",mode),labelled("Firmware-Version",firmware),labelled("Geprüfte Originalquelle",evidence),
      labelled("Begründung",reason),labelled("Ich habe diesen Modus und die Firmware anhand der gewählten Originalquelle überprüft.",verify),
      group("fl-actions",submit,back));
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      submit.disabled=true;
      try {
        const reviewer=await getKnowledgeReviewer?.();
        if (!reviewer) throw Error("Melde dich zuerst mit einem persönlichen, berechtigten Inventarkonto an.");
        const currentMode=profile.modes.find(row=>row.id===mode.value);
        const source=profile.sources.find(row=>row.id===evidence.value);
        const text=JSON.stringify({name:currentMode.name,footprint:currentMode.footprint,channels:currentMode.channels});
        if (text.length>16000) throw Error("Dieser Modus ist zu umfangreich für einen Wissenseintrag.");
        await request("/local-assistant/knowledge/save",{kind:"profile",name:title(profile)+" · "+currentMode.name,text,
          scope:{manufacturer:profile.manufacturer,model:profile.model,firmware:firmware.value.trim(),mode:currentMode.name},
          source:{name:source.title || source.id,id:source.url || source.id,page:source.page==null?"":String(source.page)},
          author:reviewer.username,reason:reason.value,profileRefs:[{id:profile.id,version:profile.revision}],token:reviewer.token,confirmed:true});
        select(profile);
        showLibrary("Geprüfter DMX-Modus in der lokalen Wissensdatenbank gespeichert.");
      } catch(error) { showErrors(error); }
      finally { submit.disabled=false; }
    });
    content.append(form);
  }

  function saveBackup() {
    download("lichtregie-geraetebibliothek.json", {format: backupFormat, version: 1, ...library});
  }

  function restoreAutomatic() {
    try {
      const text = window.localStorage.getItem(automaticBackupKey);
      if (!text) throw Error("Es liegt noch keine automatische Bibliothekssicherung vor.");
      const backup = JSON.parse(text);
      const items = backup.entries.map(entry => ({profile: normalizeProfile(entry.profile), kind: ownKind(entry.kind)}));
      const result = addImported(items, backup);
      showLibrary(result.added.length ? result.added.length + " Profilrevisionen wiederhergestellt." : "Die gesicherten Profilrevisionen sind in der Bibliothek vorhanden.");
    } catch (error) {
      showErrors(error);
    }
  }

  function addImported(entries, backup) {
    const next = [...library.entries];
    const added = [];
    const selectedProfiles = [];
    for (const {profile: raw, kind} of entries) {
      let profile = raw;
      const peers = [...builtin, ...next].filter(entry => entry.profile.id === profile.id);
      const givesConflict = peers.some(entry => entry.profile.revision === profile.revision);
      if (givesConflict) {
        const equivalent = peers.find(entry => JSON.stringify(entry.profile) === JSON.stringify({...profile, revision: entry.profile.revision}));
        if (equivalent) {
          selectedProfiles.push(equivalent.profile);
          continue;
        }
        const revision = Math.max(...peers.map(entry => entry.profile.revision)) + 1;
        profile = normalizeProfile({...profile, revision});
      }
      next.push({profile, kind: ownKind(kind)});
      added.push(profile);
      selectedProfiles.push(profile);
    }
    library.entries = next;
    if (backup) {
      const known = new Set([...builtin, ...next].map(({profile}) => profile.id));
      const restore = items => Array.isArray(items) ? items.filter(id => known.has(id)) : [];
      library.favorites = [...new Set([...library.favorites, ...restore(backup.favorites)])];
      library.recent = [...new Set([...library.recent, ...restore(backup.recent)])];
    }
    persist();
    return {added, selectedProfiles};
  }

  function showImport(origin) {
    begin("import", "Geräteprofile importieren");
    const form = el("form", "fl-form");
    const file = el("input");
    file.type = "file";
    file.accept = ".json,.qxf,.xml,.gdtf,application/json,application/xml,text/xml";
    file.multiple = true;
    file.required = true;
    const submit = el("button", "fl-primary", "Datei importieren");
    submit.type = "submit";
    form.append(labelled("Profildateien oder Bibliothekssicherungen", file),
      el("p", "fl-muted", "Lichtregie und Open Fixture Library (JSON), QLC+ (QXF) und GDTF mit unterstützten DMX-Modi."),
      group("fl-actions", submit, action("Zurück", () => origin === "add" ? showAdd() : showLibrary())));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const selectedFiles = [...file.files];
      if (!selectedFiles.length || importing) return;
      importing = true;
      submit.disabled = true;
      clearErrors();
      try {
        if (selectedFiles.length > 100) throw Error("Wähle höchstens 100 Dateien gleichzeitig.");
        const merged = [];
        const favorites = [];
        const recent = [];
        let backup = false;
        for (const selectedFile of selectedFiles) {
          if (selectedFile.size > 64 * 1024 * 1024) throw Error("„" + selectedFile.name + "“ überschreitet 64 MB.");
          if (/\.gdtf$/i.test(selectedFile.name)) {
            for (const profile of await importGdtf(await selectedFile.arrayBuffer(), selectedFile.name)) merged.push({profile, kind: "imported"});
            continue;
          }
          const text = (await selectedFile.text()).replace(/^\uFEFF/, "").trim();
          if (text.startsWith("<") || /\.(qxf|xml)$/i.test(selectedFile.name)) {
            for (const profile of importQlc(text)) merged.push({profile, kind: "imported"});
          } else {
            let payload;
            try { payload = JSON.parse(text); }
            catch { throw Error("„" + selectedFile.name + "“ enthält kein gültiges JSON."); }
            if (payload?.format === backupFormat) {
              if (payload.version !== 1 || !Array.isArray(payload.entries)) throw Error("Diese Bibliothekssicherung hat ein unbekanntes Format.");
              backup = true;
              if (Array.isArray(payload.favorites)) favorites.push(...payload.favorites);
              if (Array.isArray(payload.recent)) recent.push(...payload.recent);
              for (const entry of payload.entries) merged.push({profile: normalizeProfile(entry?.profile), kind: ownKind(entry?.kind)});
            } else {
              for (const profile of importProfiles(payload)) merged.push({profile, kind: "imported"});
            }
          }
        }
        const {added, selectedProfiles} = addImported(merged, backup ? {favorites, recent} : null);
        if (selectedProfiles[0]) select(selectedProfiles[0]);
        const message = added.length ? `${added.length} ${added.length === 1 ? "Profilrevision importiert." : "Profilrevisionen importiert."}`
          : backup ? "Bibliothekssicherung eingelesen." : "Die Profile sind bereits in der Bibliothek vorhanden.";
        if (!dialog.open || screen !== "import") return;
        if (origin === "add" && selectedProfiles.length === 1) showPatch(selectedProfiles[0], "pick", message);
        else {
          Object.assign(filters, {search: "", type: "", manufacturer: "", list: "all"});
          showLibrary(message, origin === "add");
        }
      } catch (error) {
        if (dialog.open && screen === "import") showErrors(error);
      } finally {
        importing = false;
        submit.disabled = false;
      }
    });
    content.append(form);
    file.focus();
  }

  function openEditor(profile, kind, origin, message) {
    draft = structuredClone(profile);
    draftKind = kind;
    draftOrigin = origin;
    modeId = draft.modes[0]?.id;
    channelId = draft.modes[0]?.channels[0]?.id;
    editorPanel = "metadata";
    renderEditor(message);
    content.querySelector("input")?.focus();
  }

  function renderEditor(message) {
    begin("editor", entryFor(draft.id) ? "Profil bearbeiten" : "Neues Geräteprofil", message);
    const form = el("form", "fl-form");
    form.noValidate = true;
    const tabs = group("fl-tabs");
    tabs.setAttribute("aria-label", "Profilbereiche");
    const pane = el("div", "fl-editor-pane");
    const areas = [
      ["metadata", "Gerätedaten", profileFields],
      ["modes", "DMX-Modi und Kanäle", modeFields],
      ["physical", "Technik und Pixel", physicalFields],
      ["sources", "Quellen", sourceFields]
    ];
    const tabsById = areas.map(([id, label, render]) => {
      const button = action(label, () => {
        editorPanel = id;
        redrawPane();
      });
      tabs.append(button);
      return {id, button, render};
    });
    const save = el("button", "fl-primary", draftOrigin === "add" ? "Speichern und patchen" : "Profil speichern");
    save.type = "submit";
    const cancel = action("Abbrechen", () => draftOrigin === "add" ? showAdd() : showLibrary());
    const confirmed = el("input");
    confirmed.type = "checkbox";
    form.append(tabs, pane);
    if (draftKind === "ai") form.append(labelled("Ich habe Modellversion, DMX-Modi und die Quellenbelege geprüft.", confirmed));
    form.append(group("fl-actions fl-form-footer", save, cancel));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const latest = entryFor(draft.id);
      const proposed = {...draft, revision: latest ? latest.profile.revision + 1 : 1};
      const issues = [...validateProfile(proposed),...(draftKind==="ai" ? validateAiEvidenceCoverage(proposed) : [])];
      if (issues.length) {
        showErrors(issues);
        return;
      }
      if (draftKind === "ai" && !confirmed.checked) {
        showErrors("Bestätige die Prüfung des KI-Entwurfs vor dem Speichern.");
        return;
      }
      try {
        const profile = normalizeProfile(proposed);
        library.entries.push({profile, kind: draftKind});
        persist();
        select(profile);
        Object.assign(filters, {search: "", type: "", manufacturer: "", list: "all"});
        const notice = `Profilrevision ${profile.revision} gespeichert.`;
        if (draftOrigin === "add") showPatch(profile, "pick", notice);
        else showLibrary(notice);
      } catch (error) { showErrors(error); }
    });
    content.append(form);
    redrawPane();

    function redrawPane() {
      for (const {id, button} of tabsById) button.setAttribute("aria-pressed", String(id === editorPanel));
      pane.replaceChildren(tabsById.find(({id}) => id === editorPanel).render(redrawPane));
    }
  }

  function profileFields() {
    return group("fl-grid",
      bound(draft, "manufacturer", "Hersteller", {list: manufacturerList(), placeholder: "z. B. Robe, Cameo, Eurolite"}),
      bound(draft, "model", "Modell", {required: true}),
      typePicker(draft, {open: !draft.model}),
      bound(draft, "deviceVersion", "Geräteversion"),
      bound(draft, "firmware", "Firmware"),
      bound(draft, "manualUrl", "Handbuch-URL", {type: "url"}),
      bound(draft, "websiteUrl", "Website-URL", {type: "url"}),
      bound(draft, "imageUrl", "Bild-URL", {type: "url"}),
      bound(draft, "description", "Beschreibung", {multiline: true, wide: true})
    );
  }

  function modeFields(refresh) {
    const getMode = id => draft.modes.find(mode => mode.id === id);
    const active = getMode(modeId);
    const modePicker = input("DMX-Modus", modeId, value => {
      modeId = value;
      channelId = getMode(modeId)?.channels[0]?.id;
      refresh();
      content.querySelector("select[name=modePicker]")?.focus();
    }, {choices: draft.modes.map(mode => [mode.id, mode.name || "Unbenannter Modus"]), name: "modePicker"});
    const commands = [action("Modus hinzufügen", () => {
      const next = {id: newId(), name: `Modus ${draft.modes.length + 1}`, footprint: 1, channels: [makeChannel(1)]};
      draft.modes.push(next);
      modeId = next.id;
      channelId = next.channels[0].id;
      refresh();
      content.querySelector("input[name=modeName]")?.focus();
    })];
    if (active) {
      commands.push(action("Modus duplizieren", () => {
        const copy = structuredClone(active);
        copy.id = newId();
        copy.name = `${active.name} (Kopie)`;
        for (const channel of copy.channels) channel.id = newId();
        draft.modes.push(copy);
        modeId = copy.id;
        channelId = copy.channels[0]?.id;
        refresh();
        content.querySelector("input[name=modeName]")?.focus();
      }));
      const remove = action("Modus entfernen", () => {
        const index = indexById(draft.modes, modeId);
        draft.modes.splice(index, 1);
        modeId = draft.modes[Math.max(0, index - 1)]?.id;
        channelId = getMode(modeId)?.channels[0]?.id;
        refresh();
        content.querySelector("select[name=modePicker]")?.focus();
      });
      remove.disabled = draft.modes.length <= 1;
      commands.push(remove);
    }
    const selectedMode = group("fl-mode-editor", group("fl-row", modePicker, group("fl-actions", ...commands)));
    if (!active) return selectedMode;
    const currentOption = modePicker.querySelector("select").selectedOptions[0];
    selectedMode.append(group("fl-grid",
      input("Modusname", active.name, value => {
        active.name = value;
        currentOption.textContent = value || "Unbenannter Modus";
      }, {required: true, name: "modeName"}),
      bound(active, "footprint", "DMX-Kanalanzahl", {type: "number", min: 1, max: 512, required: true})
    ));
    selectedMode.append(channelFields(active, refresh));
    return selectedMode;
  }

  function sourceReferences(record) {
    if (!draft.sources.length) return undefined;
    const fields = el("fieldset", "fl-references");
    fields.append(el("legend", "", "Quellenbelege"));
    for (const source of draft.sources) {
      fields.append(input(source.title || source.id, record.sourceIds?.includes(source.id), checked => {
        record.sourceIds = (record.sourceIds || []).filter(id => id !== source.id);
        if (checked) record.sourceIds.push(source.id);
      }, {type: "checkbox"}));
    }
    return fields;
  }

  function channelFields(mode, refresh) {
    const currentChannel = mode.channels.find(channel => channel.id === channelId);
    const channelPicker = input("DMX-Kanal", channelId, value => {
      channelId = value;
      refresh();
      content.querySelector("select[name=channelPicker]")?.focus();
    }, {choices: [...mode.channels].sort((a, b) => a.number - b.number).map(channel => [
      channel.id, `${channel.number ?? "?"} · ${channel.name || functionName(channel.function)}`
    ]), name: "channelPicker"});
    const add = action("Kanal hinzufügen", () => {
      const numbers = new Set(mode.channels.map(channel => channel.number));
      let number = 1;
      while (numbers.has(number)) number++;
      const next = makeChannel(number);
      mode.channels.push(next);
      mode.footprint = Math.max(mode.footprint, number);
      channelId = next.id;
      refresh();
      content.querySelector("input[name=channelName]")?.focus();
    });
    add.disabled = mode.channels.length >= 512;
    const commands = [add];
    if (currentChannel) commands.push(action("Kanal entfernen", () => {
      const index = indexById(mode.channels, channelId);
      mode.channels.splice(index, 1);
      for (const channel of mode.channels) if (channel.fine === currentChannel.number) channel.fine = null;
      channelId = mode.channels[Math.max(0, index - 1)]?.id;
      refresh();
      content.querySelector("select[name=channelPicker]")?.focus();
    }));
    const wrapper = section("Kanäle", group("fl-row", channelPicker, group("fl-actions", ...commands)));
    if (!currentChannel) return wrapper;
    const selectedOption = channelPicker.querySelector("select").selectedOptions[0];
    const syncLabel = () => { selectedOption.textContent = `${currentChannel.number ?? "?"} · ${currentChannel.name || functionName(currentChannel.function)}`; };
    const num = {type: "number", min: 0, max: 255, step: 1};
    const fineChannels = mode.channels.filter(channel => channel !== currentChannel && Number.isInteger(channel.number))
      .sort((a, b) => a.number - b.number).map(channel => [channel.number, `${channel.number} · ${channel.name}`]);
    wrapper.append(group("fl-grid",
      input("Kanalnummer", currentChannel.number, value => {
        const previous = currentChannel.number;
        currentChannel.number = value;
        for (const channel of mode.channels) if (channel !== currentChannel && previous != null && channel.fine === previous) channel.fine = value;
        syncLabel();
      }, {type: "number", min: 1, max: 512, step: 1, required: true}),
      input("Kanalname", currentChannel.name, value => { currentChannel.name = value; syncLabel(); }, {required: true, name: "channelName"}),
      input("Funktion", currentChannel.function, value => { currentChannel.function = value; syncLabel(); }, {choices: functionOptions}),
      bound(currentChannel, "group", "Funktionsgruppe"),
      bound(currentChannel, "min", "DMX-Minimum", num),
      bound(currentChannel, "max", "DMX-Maximum", num),
      bound(currentChannel, "default", "Standardwert", num),
      bound(currentChannel, "home", "Home-Wert", num),
      bound(currentChannel, "blackout", "Blackout-Wert", num),
      input("Feinkanal (16 Bit)", currentChannel.fine, value => { currentChannel.fine = value === "" ? null : Number(value); },
        {choices: [["", "Kein Feinkanal"], ...fineChannels]}),
      bound(currentChannel, "pixel", "Pixel", {choices: [["", "Kein Pixel"], ...draft.pixels.map(pixel => [pixel.id, pixel.name || pixel.id])]}),
      bound(currentChannel, "invert", "Kanal invertieren", {type: "checkbox"}),
      bound(currentChannel, "physicalMin", "Physikalisches Minimum", {type: "number", step: "any"}),
      bound(currentChannel, "physicalMax", "Physikalisches Maximum", {type: "number", step: "any"}),
      bound(currentChannel, "unit", "Physikalische Einheit")
    ));
    const references = sourceReferences(currentChannel);
    if (references) wrapper.append(references);
    wrapper.append(rangeFields(currentChannel, refresh));
    return wrapper;
  }

  function rangeFields(channel, refresh) {
    const ranges = section("Kanalbereiche");
    const num = {type: "number", min: 0, max: 255, step: 1, required: true};
    for (const [index, range] of channel.ranges.entries()) {
      const form = el("fieldset", "fl-record");
      form.append(el("legend", "", `Bereich ${index + 1}`), group("fl-grid",
        bound(range, "min", "Von (DMX)", num),
        bound(range, "max", "Bis (DMX)", num),
        bound(range, "name", "Bezeichnung", {required: true}),
        bound(range, "function", "Funktion", {choices: [["", "Kanalfunktion verwenden"], ...functionOptions]}),
        bound(range, "description", "Beschreibung", {multiline: true, wide: true})
      ));
      const references = sourceReferences(range);
      if (references) form.append(references);
      form.append(group("fl-actions", action("Bereich entfernen", () => {
        channel.ranges.splice(index, 1);
        refresh();
      })));
      ranges.append(form);
    }
    ranges.append(group("fl-actions", action("Bereich hinzufügen", () => {
      const max = channel.max ?? 255;
      const min = channel.ranges.length ? Math.min(max, Math.max(...channel.ranges.map(range => range.max ?? 0)) + 1) : channel.min ?? 0;
      channel.ranges.push({min, max, name: "", description: "", function: "", sourceIds: []});
      refresh();
    })));
    return ranges;
  }

  function physicalFields(refresh) {
    const jacks = section("Anschlüsse"), plugs = documentedPlugs(draft) ?? {};
    const own = Object.fromEntries(Object.values(plugEntries).map(label => [label, draft.physical.some(item => item.label === label)]));
    const rewrite = changes => {
      const {power, dmx, lead} = documentedPlugs(draft) ?? {};
      draft.physical = withPlugs(draft.physical, {powerIn: power?.in, powerOut: power?.out, dmxIn: dmx?.in, dmxOut: dmx?.out, lead, ...changes});
      refresh();
    };
    const choices = type => [["", "Nicht festgelegt"], ["-", "Nicht vorhanden"], ...plugsFor(type).map(id => [id, plugLabel(id)]), ...(type === "dmx" ? [["xlr3,xlr5", "XLR 3- und 5-polig"]] : [])];
    const jack = (label, id, type, list) => input(label, !list ? "" : list.length ? list.join(",") : "-", value => rewrite({[id]: value === "" ? null : value === "-" ? [] : value.split(",")}), {choices: choices(type)});
    jacks.append(el("p", "fl-muted", "Im Kabelplan werden diese Stecker eingetragen und gesperrt."), group("fl-row", jack("Stromeingang", "powerIn", "power", plugs.power?.in), jack("Stromausgang", "powerOut", "power", plugs.power?.out)),
      group("fl-row", jack("DMX-Eingang", "dmxIn", "dmx", plugs.dmx?.in), jack("DMX-Ausgang", "dmxOut", "dmx", plugs.dmx?.out)));
    const lead = input("Festes Stromkabel (m)", plugs.lead?.length ?? null, () => {}, {type: "number", min: 0, max: 100, step: 0.1}), leadPlug = input("Stecker am festen Kabel", plugs.lead?.plug ?? "", value => plugs.lead && rewrite({lead: {length: plugs.lead.length, ...(value ? {plug: value} : {})}}), {choices: [["", "Nicht festgelegt"], ...plugsFor("power").map(id => [id, plugLabel(id)])], disabled: !plugs.lead});
    lead.querySelector("input").addEventListener("change", event => rewrite({lead: event.target.valueAsNumber > 0 ? {...plugs.lead, length: event.target.valueAsNumber} : null}));
    jacks.append(group("fl-row", lead, leadPlug));
    const physical = section("Technische Daten");
    for (const [index, item] of draft.physical.entries()) {
      if (own[item.label]) continue;
      const record = el("fieldset", "fl-record");
      record.append(el("legend", "", `Angabe ${index + 1}`), group("fl-row",
        bound(item, "label", "Bezeichnung", {required: true}),
        bound(item, "value", "Wert", {required: true}),
        action("Angabe entfernen", () => { draft.physical.splice(index, 1); refresh(); })
      ));
      physical.append(record);
    }
    physical.append(group("fl-actions", action("Angabe hinzufügen", () => {
      draft.physical.push({label: "", value: ""});
      refresh();
    })));
    const pixels = section("Pixelanordnung");
    for (const [index, pixel] of draft.pixels.entries()) {
      const record = el("fieldset", "fl-record");
      record.append(el("legend", "", `Pixel ${index + 1}`), group("fl-row",
        bound(pixel, "name", "Pixelname"),
        bound(pixel, "x", "Position X", {type: "number", step: "any"}),
        bound(pixel, "y", "Position Y", {type: "number", step: "any"}),
        action("Pixel entfernen", () => {
          draft.pixels.splice(index, 1);
          for (const mode of draft.modes) for (const channel of mode.channels) if (channel.pixel === pixel.id) channel.pixel = "";
          refresh();
        })
      ));
      pixels.append(record);
    }
    pixels.append(group("fl-actions", action("Pixel hinzufügen", () => {
      draft.pixels.push({id: newId(), name: `Pixel ${draft.pixels.length + 1}`, x: null, y: null});
      refresh();
    })));
    return group("fl-sections", jacks, physical, pixels);
  }

  function sourceFields(refresh) {
    const list = el("div", "fl-sections");
    for (const [index, source] of draft.sources.entries()) {
      const record = el("fieldset", "fl-record");
      record.append(el("legend", "", `Quelle ${index + 1}`), group("fl-grid",
        bound(source, "title", "Titel"),
        bound(source, "url", "Quellen-URL", {type: "url"}),
        bound(source, "page", "Seite"),
        bound(source, "analyzedAt", "Analysedatum (ISO 8601)", {placeholder: "2026-01-31T12:00:00Z"}),
        bound(source, "status", "Status", {choices: [
          ["undocumented", "Ohne Beleg"], ["extracted", "Extrahiert"], ["verified", "Geprüft"],
          ["ambiguous", "Mehrdeutig"], ["conflicting", "Widersprüchlich"], ["manufacturer", "Herstellerunterlage"],
          ["detected", "Automatisch erkannt"], ["confirmed", "Manuell bestätigt"], ["uncertain", "Unsichere Angabe"]
        ]}),
        bound(source, "excerpt", "Auszug", {multiline: true, wide: true})
      ));
      record.append(group("fl-actions", action("Quelle entfernen", () => {
        draft.sources.splice(index, 1);
        for (const mode of draft.modes) for (const channel of mode.channels) {
          for (const item of [channel, ...channel.ranges]) item.sourceIds = item.sourceIds.filter(id => id !== source.id);
        }
        refresh();
      })));
      list.append(record);
    }
    list.append(group("fl-actions", action("Quelle hinzufügen", () => {
      draft.sources.push({id: newId(), title: "", url: "", page: "", excerpt: "", analyzedAt: "", status: "undocumented"});
      refresh();
    })));
    return list;
  }

  function showPatch(profile, origin, message) {
    begin("patch", "Geräte patchen", message);
    const universes = getUniverses();
    const patch = patchDefaults(profile, universes);
    const form = el("form", "fl-form");
    const hardware = el("p", "fl-patch-profile", title(profile));
    hardware.append(el("span", "fl-muted", ` · Profilrevision ${profile.revision}`));
    const universeOptions = universes.map(({id, name}) => [id, name || `Universum ${id}`]);
    const summary = el("p", "fl-address-summary");
    summary.setAttribute("aria-live", "polite");
    const startField = input("Startadresse", patch.start, value => {
      patch.start = value;
      refresh();
    }, {type: "number", min: 1, max: 512, required: true, disabled: patch.automatic});
    const start = startField.querySelector("input");
    const mode = input("DMX-Modus", patch.modeId, value => {
      patch.modeId = value;
      refresh();
    }, {choices: profile.modes.map(mode => [mode.id, labelMode(mode)])});
    const quantity = input("Anzahl", patch.count, value => {
      patch.count = value;
      refresh();
    }, {type: "number", min: 1, max: 512, required: true});
    const submit = el("button", "fl-primary", "Patch übernehmen");
    submit.type = "submit";
    submit.disabled = !universes.length;
    const individualized = el("details", "fl-patch-individual");
    individualized.append(el("summary", "", "Namen und Startadressen der Einzelgeräte"));
    const entries = el("div", "fl-patch-individual-grid");
    individualized.append(entries);
    const overrides = [];
    individualized.addEventListener("toggle", refreshIndividual);
    form.append(hardware, group("fl-grid", mode,
      input("Universum", patch.universe, value => { patch.universe = universes.find(item => String(item.id) === value)?.id; }, {choices: universeOptions, required: true}),
      quantity, startField,
      input("Freie Startadresse automatisch finden", patch.automatic, value => {
        patch.automatic = value;
        start.disabled = value;
        refresh();
      }, {type: "checkbox"}),
      bound(patch, "shared", "Adressbereich absichtlich gemeinsam nutzen", {type: "checkbox"}),
      bound(patch, "name", "Gerätename", {required: true, maxLength: 40}),
      bound(patch, "shortName", "Kurzname"),
      bound(patch, "number", "Erste Gerätenummer", {type: "number", min: 1, max: 999999, step: 1}),
      bound(patch, "groups", "Gruppen", {placeholder: "Kommagetrennt"}),
      bound(patch, "location", "Position oder Standort"),
      bound(patch, "notes", "Notizen", {multiline: true, wide: true})
    ), summary, individualized, group("fl-actions fl-form-footer", submit, action("Zurück", () => showLibrary("", origin === "pick"))));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (patching || !universes.length) return;
      patching = true;
      submit.disabled = true;
      clearErrors();
      try {
        if (!onPatch) throw Error("Der Patch ist nicht verfügbar.");
        const groups = [...new Set(patch.groups.split(/[,;\n]/).map(value => value.trim()).filter(Boolean))];
        const name = patch.name.trim();
        if (!name) throw Error("Gib einen Gerätenamen ein.");
        await onPatch({...patch, profile: structuredClone(profile), groups, name, shortName: patch.shortName.trim(), overrides,
          location: patch.location.trim(), notes: patch.notes.trim()});
        library.recent = [profile.id, ...library.recent.filter(id => id !== profile.id)];
        persist();
        if (dialog.open && screen === "patch") dialog.close();
      } catch (error) {
        if (dialog.open && screen === "patch") showErrors(error);
      } finally {
        patching = false;
        submit.disabled = false;
      }
    });
    content.append(form);
    refresh();
    mode.querySelector("select").focus();

    function refresh() {
      const modeFootprint = profile.modes.find(mode => mode.id === patch.modeId)?.footprint;
      const length = modeFootprint * (patch.shared ? 1 : patch.count);
      summary.textContent = !universes.length ? "Lege zuerst ein DMX-Universum an."
        : !Number.isSafeInteger(length) || length < 1 ? "Gib eine gültige Anzahl ein."
          : patch.automatic ? `${labelChannels(length)} – Position wird im Patch ermittelt.`
            : patch.start == null ? "Gib eine Startadresse ein."
              : `${labelChannels(length)} · Adresse ${patch.start}–${patch.start + length - 1}`;
      refreshIndividual();
    }

    function refreshIndividual() {
      const count = Number.isInteger(patch.count) ? Math.min(256, Math.max(0, patch.count)) : 0;
      individualized.hidden = count < 2;
      if (!individualized.open) return;
      if (entries.children.length === count) return;
      const list = [];
      for (let index = 0; index < count; index += 1) {
        const row = overrides[index] ||= {};
        list.push(group("fl-row",
          bound(row, "name", "Name für Gerät " + (index + 1), {maxLength: 40, placeholder: "Automatisch"}),
          bound(row, "start", "Adresse für Gerät " + (index + 1), {type: "number", min: 1, max: 512, placeholder: "Automatisch"})
        ));
      }
      entries.replaceChildren(...list);
    }
  }

  function open({page = "library", profileId, revision, search = null, start = null} = {}) {
    const entry = profileId && entryFor(profileId, revision);
    if (entry) {
      select(entry.profile);
      Object.assign(filters, {search: "", type: "", manufacturer: "", list: "all"});
    }
    if (page === "manufacturers") {
      libraryGroup = "manufacturer";
      Object.assign(filters, {search: "", type: "", manufacturer: "", list: "all"});
    }
    if (search !== null) Object.assign(filters, {search, type: "", manufacturer: "", list: "all"});
    if (!dialog.open) dialog.showModal();
    if (page === "ai") showAI("library", start);
    else if (page === "add") showAdd();
    else if (page === "new") openEditor(newProfile(), "own", "library");
    else if (page === "import") showImport("library");
    else if (page === "patch" && entry) showPatch(entry.profile, "library");
    else showLibrary();
  }

  return {
    open,
    /* For the browser beside the patch. The profiles are the stored ones, not copies: only for reading. */
    browse({search = "", favorites = false, recent = false, own = false, types = null} = {}) {
      const terms = searchable(search).trim().split(/\s+/).filter(Boolean);
      return latestEntries().filter(entry => (!favorites || library.favorites.includes(entry.profile.id)) && (!recent || library.recent.includes(entry.profile.id))
        && (!own || ["own", "ai", "imported"].includes(entry.kind)) && (!types || types.includes(entry.profile.type)) && terms.every(term => textOf(entry).includes(term)));
    },
    entry: id => entryFor(id),
    favorite: id => library.favorites.includes(id),
    toggleFavorite(id) { const entry = entryFor(id); if (entry) toggleFavorite(entry.profile); },
    /** Remembers what was patched last, with its mode. */
    used(id, mode) { library.recent = [id, ...library.recent.filter(item => item !== id)]; const {[id]: _before, ...modes} = library.modes; library.modes = {...modes, [id]: mode}; persist(); },
    lastMode(id) { const mode = library.modes[id]; return entryFor(id)?.profile.modes.some(item => item.id === mode) ? mode : undefined; },
    loading: () => catalogue.state === "loading",
    onChange(heard) { listeners.add(heard); },
    /** Stores an own profile that was made elsewhere in the app; returns it checked. */
    addOwn(value) {
      const issues = validateProfile(value);
      if (issues.length) throw Error(issues[0].message ?? String(issues[0]));
      const profile = normalizeProfile(value);
      if (entryFor(profile.id)) throw Error("Dieses Geräteprofil ist schon vorhanden.");
      library.entries.push({profile, kind: "own"});
      persist();
      return structuredClone(profile);
    },
    getProfile(id, revision) {
      const entry = entryFor(id, revision);
      return entry && structuredClone(entry.profile);
    },
    getProfiles({visible = false} = {}) {
      return (visible && visibleEntries ? visibleEntries : latestEntries()).map(({profile}) => structuredClone(profile));
    }
  };
}
