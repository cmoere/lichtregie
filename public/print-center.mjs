import {attachPhonePhoto} from "./phone-photo.mjs";
import {recordHistory} from "./history.mjs";
import {attachIcon} from "./icons.mjs";
import {createCalibrationLabel} from "./label-model.mjs";
import {mountLabelEditor} from "./label-editor.mjs";
import {composePrintReport, createPrintSources, matchPrintRow, planLabelFields, selectPrintRows, sourceSelection} from "./print-sources.mjs";
import {createPrintOutput, normalizePrintOptions, paperSizes, parsePageRange, printOutputHtml, renderPrintDocument} from "./print-document.mjs";

const preferencesKey = "lichtregie-print-center-v1";
const labelTitle = "Etiketten";
const calibrationTitle = "Kalibrieretikett";
const pxPerMillimeter = 96 / 25.4;
const marginSides = [["top", "Oben"], ["right", "Rechts"], ["bottom", "Unten"], ["left", "Links"]];
const textFields = [["title", "Titel"], ["subtitle", "Untertitel"], ["project", "Projekt"], ["installation", "Installation"],
  ["event","Veranstaltung"],["author", "Bearbeitet von"],["version","Dokumentversion"],["revision","Revision"],
  ["remarks","Bemerkung"],["header", "Kopfzeile"], ["footer", "Fußzeile"], ["signature", "Unterschriftsfeld"]];
const defaultLayouts = [
  {id:"standard", name:"Standard", settings:{paper:"A4", orientation:"portrait", margin:12, scale:100, color:"color"}},
  {id:"landscape", name:"Breite Tabellen", settings:{paper:"A4", orientation:"landscape", margin:12, scale:100, color:"color"}},
  {id:"compact", name:"Kompakt · Schwarzweiß", settings:{paper:"A4", orientation:"portrait", margin:8, scale:85, color:"grayscale"}},
  {id:"large", name:"Plan · A3", settings:{paper:"A3", orientation:"landscape", margin:10, scale:100, color:"color"}}
];
const reportGroups = [["Projekt", ["patch", "channels", "fixtures", "profiles", "profile-detail", "manufacturers", "universes", "stage", "cableplan"]],
  ["Veranstaltung", ["events","checklist","incidents","protocol","protocol-register","history"]],
  ["Inventar und Infrastruktur", ["inventory", "cables", "plan", "power", "network", "loans", "service", "procurement"]],
  ["Etiketten", ["labels", "calibration"]]];
const selectOptions = {
  orientation:[["portrait", "Hochformat"], ["landscape", "Querformat"]],
  color:[["color", "Farbe"], ["grayscale", "Graustufen"]],
  zoom:[["fit", "Ganze Seite"], ["width", "Seitenbreite"], ["50", "50 %"], ["75", "75 %"], ["100", "100 %"],
    ["125", "125 %"], ["150", "150 %"], ["200", "200 %"]],
  view:[["single", "Einzelseite"], ["continuous", "Fortlaufend"]],
  pageScope:[["all", "Alle Seiten"], ["current", "Aktuelle Seite"], ["range", "Seitenbereich"]],
  labelPaper:[["exact", "Ein Etikett pro Druckseite"], ["sheet", "Etikettenbogen"]]
};

const object = value => value && typeof value === "object" && !Array.isArray(value);
const clean = (value, limit = 180) => typeof value === "string" ? value.trim().slice(0, limit) : "";
const limit = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const validId = value => typeof value === "string" && /^[a-z\d][a-z\d-]{0,80}$/i.test(value);
const dimensionText = (width, height) => `${Number(width.toFixed(2)).toLocaleString("de")} × ${Number(height.toFixed(2)).toLocaleString("de")} mm`;

function fileDownload(document, name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:"application/json"}));
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  document.defaultView.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readImage(file, window) {
  if (!file || !/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type) || file.size > 400000) {
    throw Error("Wähle ein PNG-, JPEG-, WebP- oder GIF-Logo mit höchstens 400 kB.");
  }
  return new Promise((resolve, reject) => {
    const reader = new window.FileReader();
    reader.addEventListener("load", () => resolve(reader.result), {once:true});
    reader.addEventListener("error", () => reject(Error("Das Logo konnte nicht gelesen werden.")), {once:true});
    reader.readAsDataURL(file);
  });
}

function templateSettings(value) {
  const normalized = normalizePrintOptions(value);
  const settings = {paper:normalized.paper, width:normalized.width, height:normalized.height, orientation:normalized.orientation,
    margins:normalized.margins, color:normalized.color, scale:normalized.scale, repeatHeader:normalized.repeatHeader, pageNumbers:normalized.pageNumbers};
  for (const [key] of textFields) settings[key] = clean(normalized[key], 240);
  settings.date = normalized.date === true || typeof normalized.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(normalized.date) && normalized.date || false;
  if (typeof normalized.logo === "string" && normalized.logo.length < 540000 && /^data:image\/(?:png|jpeg|webp|gif);base64,[\w+/=]+$/i.test(normalized.logo)) {
    settings.logo = normalized.logo;
  }
  return settings;
}

function parsePreferences(value) {
  if (!object(value) || value.schema !== 1 || !Array.isArray(value.templates) || !Array.isArray(value.formats)) {
    throw Error("Die Datei enthält keine Druckvorlagen und Papierformate von PGB Light.");
  }
  const templates = new Map();
  const formats = new Map();
  for (const item of value.templates.slice(0, 40)) {
    if (!object(item) || !validId(item.id) || !clean(item.name, 60) || !object(item.settings) || defaultLayouts.some(layout => layout.id === item.id)) continue;
    const columns = object(item.columns) ? Object.fromEntries(Object.entries(item.columns).slice(0, 24)
      .filter(([key, keys]) => validId(key) && Array.isArray(keys))
      .map(([key, keys]) => [key, keys.filter(validId).slice(0, 40)])) : {};
    templates.set(item.id, {id:item.id, name:clean(item.name, 60), settings:templateSettings(item.settings),
      report:validId(item.report) ? item.report : "", columns});
  }
  for (const item of value.formats.slice(0, 40)) {
    if (!object(item) || !validId(item.id) || !clean(item.name, 60) || !Number.isFinite(item.width) || !Number.isFinite(item.height) ||
        item.width < 5 || item.height < 5 || item.width > 2000 || item.height > 2000) continue;
    formats.set(item.id, {id:item.id, name:clean(item.name, 60), width:item.width, height:item.height});
  }
  return {templates, formats};
}

function labelDocument(labels) {
  return {title:"", sections:[{labelSize:{width:labels[0].widthMm, height:labels[0].heightMm}, labels}]};
}

export function mountPrintCenter(container, {getData, getInventory, loadQr, getLogo, print, savePdf} = {}) {
  const document = container.ownerDocument;
  const window = document.defaultView;
  const node = (tag, text = "", className = "") => {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  };
  const wrap = (tag, className, ...children) => {
    const element = node(tag, "", className);
    element.append(...children);
    return element;
  };
  const button = (text, action, icon, className = "") => {
    const element = node("button", text, className);
    element.type = "button";
    if (icon) attachIcon(element, icon);
    element.addEventListener("click", action);
    return element;
  };
  const choice = (choices, handler) => {
    const element = node("select");
    fillOptions(element, choices);
    if (handler) element.addEventListener("change", () => handler(element.value));
    return element;
  };
  const input = (type, options = {}) => {
    const element = node("input");
    element.type = type;
    Object.assign(element, options);
    return element;
  };
  const field = (label, element) => wrap("label", "pc-field", node("span", label), element);
  const toggle = (label, element) => wrap("label", "pc-toggle", element, node("span", label));
  const details = (label, ...children) => wrap("details", "pc-details", node("summary", label), wrap("div", "pc-details-body", ...children));
  function fillOptions(element, values, active) {
    element.replaceChildren(...values.map(([id, title]) => {
      const option = node("option", title);
      option.value = id;
      return option;
    }));
    if (active != null) element.value = active;
  }

  let preferences;
  try { preferences = parsePreferences(JSON.parse(window.localStorage.getItem(preferencesKey))); }
  catch { preferences = {templates:new Map(), formats:new Map()}; }
  const drafts = new Map();
  let data;
  let protocolData;
  let dailyTestReport;
  let inventory;
  let inventoryLoading;
  let reports = new Map();
  let sourceId = "patch";
  let profileId;
  let installation = "active";
  let context = new Set();
  let explicitContext = false;
  let draft;
  let result;
  let page = 1;
  let revision = 0;
  let request = 0;
  let timer;
  let thumbObserver;
  let layoutFrame;
  let scrollFrame;
  let isPrinting = false;
  let labelItems = [];
  let activeEditor = false;

  const dialog = node("dialog", "", "pc-dialog");
  dialog.setAttribute("aria-labelledby", "pgb-print-title");
  const title = node("h2", "Druckzentrum");
  title.id = "pgb-print-title";
  const sourceChoice = choice([], id => showSource(id));
  const sourceField = field("Dokument", sourceChoice);
  const closeButton = button("Schließen", () => dialog.close(), "close", "pc-close");
  const header = wrap("header", "pc-heading", wrap("div", "pc-heading-name", title), sourceField, closeButton);
  const editorPane = node("section", "", "pc-label-editor");
  const sourcePanel = node("div", "", "pc-source-options");
  const labelPaper = choice(selectOptions.labelPaper, value => {
    draft.labelPaper = value;
    syncSettings();
    queuePreview();
  });
  const labelControls = wrap("div", "pc-label-options", field("Ausgabe", labelPaper),
    button("Etiketten bearbeiten", () => showEditor({preserve:true}), "edit"));
  const status = node("p", "", "pc-status");
  status.setAttribute("role", "status");
  const titleControls = Object.fromEntries(textFields.map(([key, label]) => {
    const control = key === "header" || key === "footer" ? node("textarea") : input("text");
    control.maxLength = 240;
    if (key === "header" || key === "footer") control.rows = 2;
    control.addEventListener("input", () => setSetting(key, control.value));
    return [key, {control, field:field(label, control)}];
  }));
  const dateChoice = choice([["today", "Aktuelles Datum"], ["custom", "Eigenes Datum"], ["none", "Ohne Datum"]], value => {
    dateInput.hidden = value !== "custom";
    setSetting("date", value === "today" ? true : value === "custom" ? dateInput.value : false);
  });
  const dateInput = input("date", {hidden:true});
  dateInput.setAttribute("aria-label", "Eigenes Datum");
  dateInput.addEventListener("change", () => setSetting("date", dateInput.value));
  const logoInput = input("file", {accept:"image/png,image/jpeg,image/webp,image/gif", hidden:true});
  const logoPick = button("Logo auswählen", () => logoInput.click(), "upload");
  queueMicrotask(() => attachPhonePhoto(logoInput, {kind: "logo", after: logoPick}));
  logoInput.addEventListener("change", async () => {
    const targetDraft = draft;
    const file = logoInput.files[0];
    logoInput.value = "";
    try {
      const logo = await readImage(file, window);
      if (targetDraft === draft && dialog.open) {
        setSetting("logo", logo);
        syncSettings();
      }
    } catch (error) { notify(error.message); }
  });
  const logoClear = button("Logo entfernen", () => { setSetting("logo", ""); syncSettings(); });
  const projectLogo = button("PGB-Logo verwenden",()=>{
    const known = typeof getLogo === "function" ? getLogo() : null;
    if (known) setSetting("logo",known);
  },"lamp");
  const branding = details("Titel und Seitenkopf", ...Object.values(titleControls).map(control => control.field), field("Datum", dateChoice), dateInput,
    wrap("div", "pc-actions", logoPick, ...(getLogo?[projectLogo]:[]), logoClear, logoInput));

  const paperChoice = choice([], value => updatePaper(value));
  const orientationChoice = choice(selectOptions.orientation, value => setSetting("orientation", value));
  const sizeWidth = input("number", {min:"5", max:"2000", step:"0.1"});
  const sizeHeight = input("number", {min:"5", max:"2000", step:"0.1"});
  const sizes = wrap("div", "pc-two", field("Breite (mm)", sizeWidth), field("Höhe (mm)", sizeHeight));
  for (const [key, control] of [["width", sizeWidth], ["height", sizeHeight]]) {
    control.addEventListener("change", () => {
      const value = Number(control.value);
      if (control.value && Number.isFinite(value)) {
        draft.settings[key] = limit(value, 5, 2000);
        draft.settings.orientation = draft.settings.width > draft.settings.height ? "landscape" : "portrait";
        markChanged();
        syncSettings();
        queuePreview();
      }
    });
  }
  const marginControls = Object.fromEntries(marginSides.map(([key, label]) => {
    const control = input("number", {min:"0", max:"1000", step:"0.5"});
    control.addEventListener("change", () => {
      if (!control.value) return;
      draft.settings.margins[key] = limit(Number(control.value), 0, 1000);
      markChanged();
      queuePreview();
    });
    return [key, {control, field:field(label, control)}];
  }));
  const marginInputs = wrap("fieldset", "pc-margin-fields", node("legend", "Seitenränder (mm)"), ...Object.values(marginControls).map(item => item.field));
  const scaleInput = input("number", {min:"25", max:"250", step:"5"});
  scaleInput.addEventListener("change", () => {
    if (scaleInput.value) setSetting("scale", limit(Number(scaleInput.value), 25, 250));
  });
  const colorChoice = choice(selectOptions.color, value => setSetting("color", value));
  const repeatHeader = input("checkbox");
  repeatHeader.addEventListener("change", () => setSetting("repeatHeader", repeatHeader.checked));
  const pageNumbers = input("checkbox");
  pageNumbers.addEventListener("change", () => setSetting("pageNumbers", pageNumbers.checked));
  const scaleField = field("Druckmaßstab (%)", scaleInput);
  const numbering = wrap("div", "pc-numbering", toggle("Tabellenkopf wiederholen", repeatHeader), toggle("Seitenzahlen", pageNumbers));
  const layout = details("Papier und Layout", field("Papierformat", paperChoice), sizes, field("Ausrichtung", orientationChoice), marginInputs,
    wrap("div", "pc-two", scaleField, field("Farbmodus", colorChoice)), numbering);
  layout.open = true;

  const templateChoice = choice([], value => applyTemplate(value));
  const templateName = input("text", {maxLength:60});
  templateName.addEventListener("input", () => { draft.templateName = templateName.value; });
  const templateCopy = button("Als Kopie speichern", () => saveTemplate(false), "plus");
  const templateSave = button("Änderungen speichern", () => saveTemplate(true), "save");
  const templateRemove = button("Vorlage löschen", () => deleteSaved("templates"));
  const formatName = input("text", {maxLength:60});
  formatName.addEventListener("input", () => { draft.formatName = formatName.value; });
  const formatCopy = button("Papierformat speichern", () => saveFormat(false), "save");
  const formatSave = button("Papierformat aktualisieren", () => saveFormat(true), "save");
  const formatRemove = button("Papierformat löschen", () => deleteSaved("formats"));
  const importInput = input("file", {accept:"application/json,.json", hidden:true});
  importInput.addEventListener("change", importPreferences);
  const templatePanel = details("Druckvorlagen und Formate", field("Vorlage anwenden", templateChoice), field("Vorlagenname", templateName),
    wrap("div", "pc-actions", templateCopy, templateSave, templateRemove),
    wrap("div", "pc-format-form", field("Eigenes Papierformat", formatName), wrap("div", "pc-actions", formatCopy, formatSave, formatRemove)),
    wrap("div", "pc-actions pc-file-actions", button("Importieren", () => importInput.click(), "upload"),
      button("Exportieren", () => fileDownload(document, "pgb-light-druckvorlagen.json", preferencesData()), "download"), importInput));
  const sidebar = wrap("aside", "pc-sidebar", sourcePanel, labelControls, layout, branding, templatePanel);
  sidebar.setAttribute("aria-label", "Druckeinstellungen");

  const previews = node("nav", "", "pc-thumbs");
  previews.setAttribute("aria-label", "Seitenminiaturen");
  const previous = button("‹", () => goToPage(page - 1));
  previous.setAttribute("aria-label", "Vorherige Seite");
  const next = button("›", () => goToPage(page + 1));
  next.setAttribute("aria-label", "Nächste Seite");
  const pageIndicator = node("span", "—", "pc-page-indicator");
  pageIndicator.setAttribute("aria-live", "polite");
  const zoomChoice = choice(selectOptions.zoom, () => resizePages());
  const viewChoice = choice(selectOptions.view, () => renderSheets());
  const viewportMode = button("Vollbild", toggleViewport, null, "pc-fullscreen-button");
  const viewportBar = wrap("div", "pc-viewport-bar", wrap("div", "pc-page-navigation", previous, pageIndicator, next),
    field("Zoom", zoomChoice), field("Ansicht", viewChoice), viewportMode);
  const canvas = node("section", "", "pc-canvas");
  canvas.setAttribute("aria-label", "Druckvorschau");
  canvas.tabIndex = 0;
  const pages = node("div", "", "pc-sheets");
  const placeholder = node("p", "Vorschau wird erstellt …", "pc-placeholder");
  canvas.append(pages, placeholder);
  const previewArea = wrap("section", "pc-preview", viewportBar, wrap("div", "pc-preview-body", previews, canvas));
  const workspace = wrap("div", "pc-workspace", sidebar, previewArea);
  const pageScope = choice(selectOptions.pageScope, () => {
    rangeField.hidden = pageScope.value !== "range";
    validateRange();
  });
  const range = input("text", {placeholder:"1, 3–5", maxLength:200});
  range.addEventListener("input", validateRange);
  const rangeField = field("Seitenbereich", range);
  rangeField.hidden = true;
  const printButton = button(typeof savePdf === "function" ? "Drucken" : "Drucken / PDF", () => output(print), "print", "pc-print-button");
  const pdfButton = button("Als PDF speichern", () => output(savePdf), "download");
  pdfButton.hidden = typeof savePdf !== "function";
  const footer = wrap("footer", "pc-footer", status, wrap("div", "pc-actions pc-output-actions", field("Druckumfang", pageScope), rangeField, pdfButton, printButton));
  dialog.append(header, workspace, editorPane, footer);
  container.append(dialog);

  const editor = mountLabelEditor(editorPane, {
    loadAssets: () => inventoryLoading ?? getInventory?.(), loadQr, getLogo,
    getFixtures: () => (data?.state ?? data)?.fixtures ?? [],
    getPlanCables: () => planLabelFields(data?.state ?? data),
    onPrint: ({labels}) => {
      if (!dialog.open || sourceId !== "labels" || !activeEditor || !Array.isArray(labels) || !labels.length) return;
      labelItems = labels;
      activeEditor = false;
      updateVisibility();
      queuePreview(true);
    }
  });

  function updateVisibility() {
    const inLabelJob = sourceId === "labels" || sourceId === "calibration";
    const exactLabel = inLabelJob && (sourceId === "calibration" || draft.labelPaper === "exact");
    workspace.hidden = activeEditor;
    editorPane.hidden = !activeEditor;
    footer.hidden = activeEditor;
    sourcePanel.hidden = inLabelJob;
    labelControls.hidden = sourceId !== "labels";
    layout.hidden = exactLabel;
    branding.hidden = inLabelJob;
    scaleField.hidden = inLabelJob;
    numbering.hidden = inLabelJob;
    templatePanel.hidden = exactLabel;
    sidebar.hidden = sourceId === "calibration";
    workspace.classList.toggle("pc-workspace-wide", sourceId === "calibration");
  }

  function defaultDraft(id) {
    const source = reports.get(id);
    return {
      settings:templateSettings({orientation:source?.landscape ? "landscape" : "portrait",
        project:data?.project ?? (data?.state ?? data)?.name, installation:source?.installation ? installationName() : "",
        ...source?.printDefaults}),
      query:"", mode:"all", selection:new Set(), columns:new Map(), templateId:"", formatId:"", labelPaper:"exact"
    };
  }

  function installationName() {
    return inventory?.installations?.find(item => item.key === installation)?.title ?? data?.installationTitle ?? "";
  }

  function showSource(id, options = {}) {
    if (!reports.has(id) && id !== "labels" && id !== "calibration") return;
    sourceId = id;
    sourceChoice.value = id;
    dialog.classList.remove("pc-expanded");
    viewportMode.textContent = "Vollbild";
    if (!drafts.has(id)) drafts.set(id, defaultDraft(id));
    draft = drafts.get(id);
    if (options.selection != null) {
      draft.mode = "context";
      draft.contextApplied = true;
    } else if (draft.contextApplied) {
      if (draft.mode === "context") draft.mode = "all";
      draft.contextApplied = false;
    }
    if (reports.get(id)?.installation && !draft.settings.installation) draft.settings.installation = installationName();
    if (options.labelItems?.length) {
      labelItems = options.labelItems;
      syncSourceChoice();
    }
    activeEditor = id === "labels" && !options.labelItems?.length;
    if (id === "calibration") labelItems = [];
    page = 1;
    pageScope.value = "all";
    range.value = "";
    rangeField.hidden = true;
    notify("");
    if (reports.has(id)) renderSourcePanel();
    syncSettings();
    if (activeEditor) showEditor(options);
    else queuePreview(true);
  }

  function showEditor(options = {}) {
    activeEditor = true;
    updateVisibility();
    cancelPreview();
    const opening = editor.open({assetId:options.assetId, assetIds:options.labelIds, template:options.labelTemplate, assets:options.assets, preserve:options.preserve});
    Promise.resolve(opening).catch(error => notify(error.message));
  }

  function syncSourceChoice() {
    sourceChoice.replaceChildren();
    for (const [label, ids] of reportGroups) {
      const group = node("optgroup");
      group.label = label;
      for (const id of ids) {
        const source = reports.get(id);
        const itemTitle = source?.title ?? (id === "labels" && (loadQr || labelItems.length) ? labelTitle : id === "calibration" ? calibrationTitle : "");
        if (!itemTitle) continue;
        const option = node("option", itemTitle);
        option.value = id;
        group.append(option);
      }
      if (group.children.length) sourceChoice.append(group);
    }
    sourceChoice.value = sourceId;
  }

  function renderSourcePanel() {
    const source = reports.get(sourceId);
    const query = input("search", {value:draft.query, placeholder:"Suchbegriff"});
    const scope = [["all", "Alle Datensätze"], ["filtered", "Suchergebnisse"], ["selected", "Manuelle Auswahl"]];
    if (explicitContext || context.size && source.sections.some(part => part.entries.some(id => id.sources.some(key => context.has(key))))) {
      scope.push(["context", explicitContext ? "Übernommene Auswahl" : "Auswahl aus dem Projekt"]);
    }
    if (!scope.some(([value]) => value === draft.mode)) draft.mode = "all";
    const rowScope = choice(scope, value => {
      draft.mode = value;
      rowPanel.hidden = value !== "selected";
      queryField.hidden = value === "all" || value === "context";
      repaintRows();
      queuePreview();
    });
    rowScope.value = draft.mode;
    const queryField = field("Datensätze suchen", query);
    queryField.hidden = draft.mode !== "selected" && draft.mode !== "filtered";
    const rowList = node("div", "", "pc-row-list");
    const rowSummary = node("p", "", "pc-selection-count");
    const rowPanel = details("Datensätze auswählen", rowSummary, rowList);
    rowPanel.open = true;
    rowPanel.hidden = draft.mode !== "selected";
    query.addEventListener("input", () => {
      draft.query = query.value;
      if (draft.mode === "selected") repaintRows();
      else queuePreview();
    });

    function repaintRows() {
      if (draft.mode !== "selected") return;
      const needle = draft.query.trim().toLocaleLowerCase("de");
      const matches = source.sections.flatMap(part => part.entries.filter(row => matchPrintRow(row, needle)).map(row => [part, row]));
      const controls = [];
      for (const [part, row] of matches.slice(0, 160)) {
        const key = `${part.id}/${row.key}`;
        const control = input("checkbox", {checked:draft.selection.has(key)});
        const values = part.columns.filter(col => !col.optional).map(col=>row.values[col.key])
          .map(value=>value?.literal ? value.text : value).filter(value=>value != null && value !== "");
        control.addEventListener("change", () => {
          if (control.checked) draft.selection.add(key);
          else draft.selection.delete(key);
          rowSummary.textContent = `${draft.selection.size} ausgewählt`;
          queuePreview();
        });
        controls.push(toggle(values.slice(0, 4).join(" · ") || row.key, control));
      }
      if (!controls.length) controls.push(node("p", "Keine passenden Datensätze."));
      if (matches.length > 160) controls.push(node("p", "Die ersten 160 Treffer werden angezeigt. Präzisiere die Suche für weitere Einträge."));
      rowSummary.textContent = `${draft.selection.size} ausgewählt`;
      rowList.replaceChildren(...controls);
    }

    const dataControls = [field("Datenumfang", rowScope), queryField, rowPanel];
    if (source.installation && inventory?.installations?.length) {
      const control = choice(inventory.installations.map(item => [item.key, item.title]), value => {
        installation = value;
        syncReports();
        draft.settings.installation = installationName();
        renderSourcePanel();
        syncSettings();
        queuePreview(true);
      });
      control.value = installation;
      dataControls.unshift(field("Daten der Installation", control));
    }
    const dataPanel = details("Inhalt", ...dataControls);
    dataPanel.open = true;
    const columnFields = source.sections.filter(part => part.columns.length).map(part => {
      if (!draft.columns.has(part.id)) draft.columns.set(part.id, new Set(part.columns.filter(col => !col.optional).map(col => col.key)));
      const enabled = draft.columns.get(part.id);
      const legend = part.optionsTitle ?? part.title;
      const fieldset = wrap("fieldset", "pc-columns", ...(legend ? [node("legend", legend)] : []));
      const controls = [];
      for (const col of part.columns) {
        const control = input("checkbox", {checked:enabled.has(col.key)});
        controls.push(control);
        control.addEventListener("change", () => {
          if (control.checked) enabled.add(col.key);
          else enabled.delete(col.key);
          lockLastColumn();
          markChanged();
          queuePreview();
        });
        fieldset.append(toggle(col.label, control));
      }
      function lockLastColumn() {
        if (part.options) return;
        for (const item of controls) item.disabled = enabled.size === 1 && item.checked;
      }
      lockLastColumn();
      return fieldset;
    });
    const optionFields = columnFields.filter((_, index) => source.sections.filter(part => part.columns.length)[index].options);
    const tableFields = columnFields.filter(item => !optionFields.includes(item));
    const optionsPanel = optionFields.length ? details("Optionen", ...optionFields) : null;
    if (optionsPanel) optionsPanel.open = true;
    sourcePanel.replaceChildren(dataPanel, ...(optionsPanel ? [optionsPanel] : []),
      ...(tableFields.length ? [details("Tabellenspalten", ...tableFields)] : []));
    repaintRows();
  }

  function setSetting(key, value) {
    draft.settings[key] = value;
    markChanged();
    queuePreview();
  }

  function markChanged() {
    if (!preferences.templates.has(draft.templateId)) {
      draft.templateId = "";
      templateChoice.value = "";
    }
  }

  function updatePaper(value) {
    const own = value.startsWith("saved-") && preferences.formats.get(value.slice(6));
    const size = own || paperSizes[value];
    if (size) {
      draft.settings.width = size.width;
      draft.settings.height = size.height;
    }
    draft.settings.paper = own ? "custom" : value;
    draft.formatId = own?.id ?? "";
    draft.formatName = undefined;
    if (own) draft.settings.orientation = own.width > own.height ? "landscape" : "portrait";
    markChanged();
    syncSettings();
    queuePreview();
  }

  function syncSettings() {
    const {settings, labelPaper:mode} = draft;
    const savedFormat = preferences.formats.get(draft.formatId);
    const savedTemplate = preferences.templates.get(draft.templateId);
    const builtin = defaultLayouts.find(item => item.id === draft.templateId);
    fillOptions(paperChoice, [...Object.keys(paperSizes).map(key => [key, key]), ["custom", "Benutzerdefiniert"],
      ...[...preferences.formats.values()].map(item => [`saved-${item.id}`, item.name])], savedFormat ? `saved-${savedFormat.id}` : settings.paper);
    fillOptions(templateChoice, [["", "Individuell"], ...defaultLayouts.map(item => [item.id, item.name]),
      ...[...preferences.templates.values()].map(item => [item.id, item.name])], draft.templateId);
    templateName.value = draft.templateName ?? savedTemplate?.name ?? (builtin ? `${builtin.name} (Kopie)` : "");
    templateSave.hidden = !savedTemplate;
    templateRemove.hidden = !savedTemplate;
    formatSave.hidden = !savedFormat;
    formatRemove.hidden = !savedFormat;
    formatName.value = draft.formatName ?? savedFormat?.name ?? "";
    labelPaper.value = mode;
    orientationChoice.value = settings.orientation;
    sizes.hidden = settings.paper !== "custom";
    sizeWidth.value = settings.width;
    sizeHeight.value = settings.height;
    scaleInput.value = settings.scale;
    colorChoice.value = settings.color;
    for (const [side, item] of Object.entries(marginControls)) item.control.value = settings.margins[side];
    for (const [key, item] of Object.entries(titleControls)) item.control.value = settings[key] ?? "";
    titleControls.title.control.placeholder = reports.get(sourceId)?.title ?? "";
    dateChoice.value = settings.date === true ? "today" : typeof settings.date === "string" ? "custom" : "none";
    dateInput.hidden = dateChoice.value !== "custom";
    dateInput.value = typeof settings.date === "string" ? settings.date : "";
    logoClear.disabled = !settings.logo;
    repeatHeader.checked = settings.repeatHeader;
    pageNumbers.checked = settings.pageNumbers;
    updateVisibility();
  }

  function applyTemplate(id) {
    if (!id) { draft.templateId = ""; draft.templateName = undefined; syncSettings(); return; }
    const item = preferences.templates.get(id) ?? defaultLayouts.find(layout => layout.id === id);
    if (!item) return;
    if (item.report && reports.has(item.report) && sourceId !== "labels" && sourceId !== "calibration") showSource(item.report);
    draft.templateId = id;
    draft.templateName = undefined;
    draft.settings = templateSettings(item.columns ? item.settings : {...draft.settings, ...item.settings, margins:undefined});
    draft.formatId = "";
    draft.formatName = undefined;
    for (const [key, selected] of Object.entries(item.columns ?? {})) {
      const part = reports.get(sourceId)?.sections.find(section => section.id === key);
      const keys = selected.filter(key => part?.columns.some(col => col.key === key));
      if (keys.length) draft.columns.set(key, new Set(keys));
    }
    if (reports.has(sourceId)) renderSourcePanel();
    syncSettings();
    queuePreview(true);
  }

  function preferencesData() {
    return {schema:1, templates:[...preferences.templates.values()], formats:[...preferences.formats.values()]};
  }

  function savePreferences() {
    try { window.localStorage.setItem(preferencesKey, JSON.stringify(preferencesData())); }
    catch { notify("Die Änderungen sind für diese Sitzung verfügbar. Exportiere die Datei für eine dauerhafte Kopie."); return false; }
    return true;
  }

  function saveTemplate(replace) {
    const name = clean(templateName.value, 60);
    if (!name) { templateName.focus(); return notify("Gib einen Vorlagennamen ein."); }
    if (!replace && preferences.templates.size >= 40) return notify("Lösche eine vorhandene Vorlage, um eine weitere anzulegen.");
    const id = replace ? draft.templateId : window.crypto.randomUUID();
    const columns = Object.fromEntries([...draft.columns].map(([key, values]) => [key, [...values]]));
    preferences.templates.set(id, {id, name, settings:templateSettings(draft.settings), report:sourceId, columns});
    draft.templateId = id;
    draft.templateName = undefined;
    if (savePreferences()) notify(`Vorlage „${name}“ gespeichert.`);
    syncSettings();
  }

  function saveFormat(replace) {
    const name = clean(formatName.value, 60);
    if (!name) { formatName.focus(); return notify("Gib einen Namen für das Papierformat ein."); }
    if (!replace && preferences.formats.size >= 40) return notify("Lösche ein vorhandenes Papierformat, um ein weiteres anzulegen.");
    const {width, height} = normalizePrintOptions(draft.settings);
    const id = replace ? draft.formatId : window.crypto.randomUUID();
    preferences.formats.set(id, {id, name, width, height});
    if (savePreferences()) notify(`Papierformat „${name}“ gespeichert.`);
    updatePaper(`saved-${id}`);
  }

  function deleteSaved(kind) {
    const key = kind === "templates" ? "templateId" : "formatId";
    preferences[kind].delete(draft[key]);
    draft[key] = "";
    if (kind === "templates") draft.templateName = undefined;
    else draft.formatName = undefined;
    if (savePreferences()) notify(kind === "templates" ? "Vorlage gelöscht." : "Papierformat gelöscht.");
    syncSettings();
  }

  async function importPreferences() {
    const file = importInput.files[0];
    importInput.value = "";
    if (!file) return;
    try {
      if (file.size > 8000000) throw Error("Die Datei darf höchstens 8 MB groß sein.");
      const incoming = parsePreferences(JSON.parse(await file.text()));
      let added = 0;
      for (const type of ["templates", "formats"]) {
        for (const [id, item] of incoming[type]) {
          if (preferences[type].has(id) || preferences[type].size >= 40) continue;
          preferences[type].set(id, item);
          added += 1;
        }
      }
      if (savePreferences()) notify(added ? `${added} Vorlagen und Formate importiert.` : "Keine neuen Vorlagen oder Formate in dieser Datei.");
      syncSettings();
    } catch (error) { notify(error.message); }
  }

  function syncReports() {
    reports = createPrintSources(data, inventory, installation, profileId);
    syncSourceChoice();
  }

  let previewCancellation;
  function cancelPreview() {
    window.clearTimeout(timer);
    previewCancellation?.abort();
    revision += 1;
    result = null;
    validateRange();
  }

  function queuePreview(immediate = false) {
    cancelPreview();
    if (activeEditor) return;
    const version = revision;
    placeholder.textContent = "Vorschau wird erstellt …";
    if (immediate) {
      placeholder.hidden = false;
      pages.hidden = true;
    }
    canvas.setAttribute("aria-busy", "true");
    timer = window.setTimeout(() => buildPreview(version), immediate ? 0 : 155);
  }

  async function buildPreview(version) {
    const cancellation = new AbortController();
    previewCancellation = cancellation;
    try {
      let settings = draft.settings;
      let report;
      let warnings = [];
      if (sourceId === "labels" || sourceId === "calibration") {
        const items = sourceId === "calibration" ? [createCalibrationLabel()] : labelItems;
        if (!items.length) throw Error("Wähle Etiketten zur Ausgabe aus.");
        report = labelDocument(items);
        warnings = sourceId === "calibration" ? ["Druckmaßstab 100 %. Die Referenzlinie soll 30 mm messen."]
          : [...new Set(items.flatMap(item => item.warnings ?? []))];
        const exact = sourceId === "calibration" || draft.labelPaper === "exact";
        settings = {...settings, title:"", subtitle:"", author:"", project:"", installation:"", event:"",version:"",revision:"",remarks:"",
          logo:"", signature:"", header:"", footer:"",
          scale:100, date:false, pageNumbers:false, repeatHeader:false,
          ...(exact ? {paper:"custom", width:items[0].widthMm, height:items[0].heightMm,
            orientation:items[0].widthMm > items[0].heightMm ? "landscape" : "portrait", margins:{top:0, right:0, bottom:0, left:0}} : {})};
      } else {
        const source = reports.get(sourceId);
        const selected = selectPrintRows(source, {mode:draft.mode, query:draft.query, selected:draft.selection, context});
        report = composePrintReport(document, source, selected, draft.columns);
        settings = {...settings, title:settings.title || report.title};
      }
      const rendered = await renderPrintDocument(document, report, {...settings,signal:cancellation.signal});
      if (version !== revision || !dialog.open) return;
      result = rendered;
      page = limit(page, 1, rendered.pages.length);
      buildThumbnails();
      renderSheets();
      placeholder.hidden = true;
      pages.hidden = false;
      notify([`${rendered.pages.length} ${rendered.pages.length === 1 ? "Seite" : "Seiten"} · ${dimensionText(rendered.options.width, rendered.options.height)}`,
        ...warnings].join(" · "));
      validateRange();
    } catch (error) {
      if (version !== revision || !dialog.open) return;
      placeholder.textContent = error.message;
      placeholder.hidden = false;
      pages.hidden = true;
      previews.replaceChildren();
      notify(error.message);
    } finally {
      if (version === revision) canvas.removeAttribute("aria-busy");
    }
  }

  function pageShell(rendered, thumbnail = false) {
    const sheet = wrap("div", "pc-sheet-position", rendered.cloneNode(true));
    const frame = wrap("div", thumbnail ? "pc-sheet-clip pc-thumbnail-sheet" : "pc-sheet-clip", sheet);
    frame.dataset.page = rendered.dataset.page;
    return frame;
  }

  function buildThumbnails() {
    thumbObserver?.disconnect();
    const targets = [];
    const width = result.options.width * pxPerMillimeter;
    const height = result.options.height * pxPerMillimeter;
    const scale = Math.min(75 / width, 87 / height);
    for (const [index, sheet] of result.pages.entries()) {
      const thumb = button("", () => goToPage(index + 1, true), null, "pc-thumbnail");
      thumb.setAttribute("aria-label", `Seite ${index + 1} anzeigen`);
      thumb.dataset.page = index + 1;
      const drawing = node("span", "", "pc-thumbnail-drawing");
      drawing.setAttribute("aria-hidden", "true");
      drawing.style.width = `${width * scale}px`;
      drawing.style.height = `${height * scale}px`;
      thumb.append(drawing, node("span", String(index + 1)));
      targets.push(thumb);
      if ("IntersectionObserver" in window) {
        thumbObserver ??= new window.IntersectionObserver(entries => {
          for (const entry of entries) if (entry.isIntersecting) {
            entry.target.drawPage?.();
            thumbObserver.unobserve(entry.target);
          }
        }, {root:previews, rootMargin:"150px"});
      }
      thumb.drawPage = () => {
        drawing.replaceChildren(pageShell(sheet, true));
        drawing.style.setProperty("--pc-zoom", scale);
        delete thumb.drawPage;
      };
      if (!thumbObserver) thumb.drawPage();
    }
    previews.replaceChildren(...targets);
    for (const thumb of targets) thumbObserver?.observe(thumb);
  }

  function renderSheets() {
    if (!result) return;
    const continuous = viewChoice.value === "continuous";
    const sheets = (continuous ? result.pages : [result.pages[page - 1]]).map(sheet => pageShell(sheet));
    const style = result.element.querySelector("style");
    if (style) {
      const previewStyle = style.cloneNode(true);
      previewStyle.nonce = style.nonce;
      pages.replaceChildren(previewStyle, ...sheets);
    }
    else pages.replaceChildren(...sheets);
    pages.hidden = false;
    resizePages();
    if (continuous && page > 1) goToPage(page, true);
    else canvas.scrollTo(0, 0);
    paintPageNav();
  }

  function resizePages() {
    if (!result || canvas.hidden) return;
    const width = result.options.width * pxPerMillimeter;
    const height = result.options.height * pxPerMillimeter;
    const value = zoomChoice.value;
    const availableWidth = Math.max(50, canvas.clientWidth - 40);
    const availableHeight = Math.max(60, canvas.clientHeight - 40);
    const scale = value === "fit" ? Math.min(availableWidth / width, availableHeight / height, 4)
      : value === "width" ? Math.min(availableWidth / width, 4) : Number(value) / 100;
    pages.style.setProperty("--pc-zoom", scale);
    pages.style.setProperty("--pc-sheet-width", `${width * scale}px`);
    pages.style.setProperty("--pc-sheet-height", `${height * scale}px`);
  }

  function paintPageNav() {
    pageIndicator.textContent = result ? `${page} / ${result.pages.length}` : "—";
    previous.disabled = !result || page <= 1;
    next.disabled = !result || page >= result.pages.length;
    for (const item of previews.children) {
      if (Number(item.dataset.page) === page) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
  }

  function goToPage(destination, fromThumb = false) {
    if (!result) return;
    page = limit(destination, 1, result.pages.length);
    if (viewChoice.value === "single") renderSheets();
    else {
      const sheet = pages.querySelector(`[data-page="${page}"]`);
      if (sheet) canvas.scrollTop += sheet.getBoundingClientRect().top - canvas.getBoundingClientRect().top - 16;
    }
    const thumb = previews.children[page - 1];
    if (thumb && !fromThumb) {
      const item = thumb.getBoundingClientRect();
      const rail = previews.getBoundingClientRect();
      if (item.top < rail.top || item.bottom > rail.bottom) previews.scrollTop += item.top - rail.top - 10;
    }
    paintPageNav();
    validateRange();
  }

  function toggleViewport() {
    const expanded = dialog.classList.toggle("pc-expanded");
    viewportMode.textContent = expanded ? "Vollbild beenden" : "Vollbild";
    viewportMode.setAttribute("aria-pressed", String(expanded));
    window.requestAnimationFrame(resizePages);
  }

  dialog.addEventListener("cancel", event => {
    if (!dialog.classList.contains("pc-expanded")) return;
    event.preventDefault();
    toggleViewport();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    cancelPreview();
    request += 1;
    inventory = null;
    inventoryLoading = undefined;
    labelItems = [];
    pages.replaceChildren();
    previews.replaceChildren();
    thumbObserver?.disconnect();
    activeEditor = false;
  });
  canvas.addEventListener("scroll", () => {
    if (viewChoice.value !== "continuous" || !result) return;
    window.cancelAnimationFrame(scrollFrame);
    scrollFrame = window.requestAnimationFrame(() => {
      const top = canvas.getBoundingClientRect().top + 20;
      const candidate = [...pages.children].find(sheet => sheet.classList.contains("pc-sheet-clip") && sheet.getBoundingClientRect().bottom > top);
      if (candidate && Number(candidate.dataset.page) !== page) {
        page = Number(candidate.dataset.page);
        paintPageNav();
        validateRange();
      }
    });
  });
  const observer = new window.ResizeObserver(() => {
    window.cancelAnimationFrame(layoutFrame);
    layoutFrame = window.requestAnimationFrame(resizePages);
  });
  observer.observe(canvas);

  function selectionForOutput() {
    if (pageScope.value === "range" && !range.value.trim()) throw Error("Gib einen Seitenbereich ein, zum Beispiel 1, 3–5.");
    return parsePageRange(pageScope.value === "range" ? range.value : pageScope.value === "current" ? page : "", result.pages.length);
  }

  function validateRange() {
    let error = "";
    if (result) {
      try { selectionForOutput(); }
      catch (problem) { error = problem.message; }
    }
    range.setCustomValidity(error);
    range.setAttribute("aria-invalid", String(Boolean(error)));
    if (error) notify(error);
    else if (status.dataset.invalid === "true" && result) notify(`${result.pages.length} ${result.pages.length === 1 ? "Seite" : "Seiten"}`);
    status.dataset.invalid = String(Boolean(error));
    printButton.disabled = pdfButton.disabled = !result || isPrinting || Boolean(error);
  }

  function notify(message) { status.textContent = message; }

  async function output(callback) {
    if (!result || isPrinting) return;
    const selected = selectionForOutput();
    const {options} = result;
    const source = reports.get(sourceId);
    const displayTitle = draft.settings.title || source?.fileName || options.title || source?.title ||
      (sourceId === "labels" ? labelTitle : calibrationTitle);
    isPrinting = true;
    validateRange();
    recordHistory(`${callback === savePdf && savePdf ? "Als PDF gespeichert" : "Gedruckt"}: ${displayTitle} (${selected.length} ${selected.length === 1 ? "Seite" : "Seiten"})`,
      {level: "print", area: "Drucken"});
    try {
      if (callback) {
        const response = await callback({html:printOutputHtml(result, selected), title:displayTitle, pageCount:selected.length,
          paper:options.paper, width:options.width, height:options.height});
        if (response?.path) notify(`PDF gespeichert · ${selected.length} ${selected.length === 1 ? "Seite" : "Seiten"}`);
        else if (response?.ok === true && !response.canceled) notify(`Ausgabe für ${selected.length} ${selected.length === 1 ? "Seite" : "Seiten"} geöffnet.`);
      } else {
        browserPrint(selected);
      }
    } catch (error) { notify(error.message.replace(/^Error invoking remote method '[^']+': Error: /, "")); }
    finally { isPrinting = false; validateRange(); }
  }

  function browserPrint(selected) {
    const output = createPrintOutput(document, result, selected);
    document.body.append(output);
    document.body.classList.add("pb-printing");
    const previousTitle = document.title;
    document.title = result.options.title || reports.get(sourceId)?.title || (sourceId === "labels" ? labelTitle : calibrationTitle);
    const cleanup = () => {
      output.remove();
      document.body.classList.remove("pb-printing");
      document.title = previousTitle;
    };
    window.addEventListener("afterprint", cleanup, {once:true});
    try { window.print(); }
    catch (error) { window.removeEventListener("afterprint", cleanup); cleanup(); throw error; }
  }

  async function refresh(options = {}) {
    const token = ++request;
    const explicit = typeof options.report === "string";
    const id = explicit ? options.report : sourceId;
    data = getData?.() ?? {};
    if (options.protocolData) {
      protocolData = options.protocolData;
      drafts.delete(id);
    }
    if (protocolData) data = {...data,protocolData};
    if (options.dailyTestReport) {
      dailyTestReport = options.dailyTestReport;
      drafts.delete(id);
    }
    if (dailyTestReport) data = {...data,dailyTestReport};
    if (options.profile) {
      data = {...data,profiles:[...Object.values(data.profiles ?? {}),options.profile]};
    }
    profileId = options.profileId ?? (explicit ? null : profileId);
    context = sourceSelection(data, options.selection);
    explicitContext = options.selection != null;
    installation = options.installation ?? data.installationKey ?? data.installation ?? installation;
    syncReports();
    const pending = getInventory && Promise.resolve().then(() => getInventory());
    inventoryLoading = pending;
    const inventoryRequested = !reports.has(id) && id !== "labels" && id !== "calibration";
    if (!inventoryRequested) showSource(id, options);
    if (!getInventory) {
      if (inventoryRequested) showSource("patch");
      return;
    }
    try {
      const snapshot = await pending;
      if (token !== request || !dialog.open) return;
      inventory = snapshot ?? null;
      const installationByTitle = inventory?.installations?.find(item => item.title === installation);
      if (installationByTitle) installation = installationByTitle.key;
      syncReports();
      if (inventoryRequested) {
        if (reports.has(id)) showSource(id, options);
        else {
          showSource("patch");
          notify("Für diesen Bericht fehlt der Inventarzugang.");
        }
      } else if (reports.has(sourceId)) {
        renderSourcePanel();
        queuePreview();
      }
    } catch (error) {
      if (token !== request || !dialog.open) return;
      if (inventoryRequested) {
        showSource("patch");
        notify(error.message);
      }
    } finally {
      if (inventoryLoading === pending) inventoryLoading = undefined;
    }
  }

  return {
    open(options = {}) {
      if (!dialog.open) {
        inventory = null;
        labelItems = [];
        protocolData = null;
        dailyTestReport = null;
        if (["protocol","protocol-register","daily-test"].includes(sourceId)) sourceId = "patch";
        dialog.showModal();
      }
      return refresh(options);
    },
    refresh() { if (dialog.open) return refresh(); },
    close() { if (dialog.open) dialog.close(); }
  };
}
