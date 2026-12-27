import {attachPhonePhoto} from "./phone-photo.mjs";
import {ask} from "./ask-dialog.mjs";
import {assetTypes, constrainElement, createLabelLayout, inventoryLabelRows, labelFields, labelSizes, labelTemplates,
  labelTypes, labelUsesData, normalizeLayout, rasterDataUrl, renderLabel, resizeLayout} from "./label-model.mjs";

const templateKey = "lichtregie-label-templates-v1";
const logoKey = "lichtregie-label-logo-v1";
const maxJob = 100;
const fieldEntries = Object.entries(labelFields);
const rounding = value => Math.round(value * 100) / 100;
const svgUrl = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.toWellFormed());

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, fn, className) {
  const node = element("button", text, className);
  node.type = "button";
  node.addEventListener("click", fn);
  return node;
}
function options(node, values, selected) {
  node.replaceChildren(...values.map(([value, name]) => new Option(name, value)));
  if (selected !== undefined) node.value = selected;
  return node;
}
function input(type, value = "") {
  const node = element("input");
  node.type = type;
  node.value = value;
  return node;
}
function control(label, node, className) {
  const wrapper = element("label", "", className || (node.type === "checkbox" ? "le-check" : "le-control"));
  wrapper.append(element("span", label), node);
  return wrapper;
}
function numeric(value, min, max, step = 0.1) {
  const node = input("number", value);
  node.min = min;
  node.max = max;
  node.step = step;
  return node;
}
function panel(title, ...children) {
  const section = element("section", "", "le-panel");
  section.append(element("h3", title), ...children);
  return section;
}
function toolbar(...children) {
  const node = element("div", "", "le-toolbar");
  node.append(...children);
  return node;
}
function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function saveLocal(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = element("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function blobData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
function canvasFor(w, h) {
  const canvas = element("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}
async function canvasPng(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("PNG konnte nicht erzeugt werden."))));
}
async function portableLogo(file) {
  if (file.size > 10 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Wähle ein PNG-, JPEG- oder WebP-Bild bis 10 MB.");
  }
  const image = new Image();
  image.src = await blobData(file);
  await image.decode();
  const ratio = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = canvasFor(Math.max(1,Math.round(image.naturalWidth * ratio)), Math.max(1,Math.round(image.naturalHeight * ratio)));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL("image/png");
  if (png.length <= 120000) return png;
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.84);
}

function png300(bytes) {
  // Canvas exports normally declare 96 dpi. Replace the physical-resolution chunk with 300 dpi.
  const chunk = new Uint8Array(21);
  const fields = new DataView(chunk.buffer);
  fields.setUint32(0,9);
  chunk.set([112,72,89,115],4); // pHYs
  fields.setUint32(8,11811);
  fields.setUint32(12,11811);
  chunk[16] = 1;
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4,17)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  fields.setUint32(17,crc ^ 0xffffffff);
  const png = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sections = [bytes.subarray(0,8)];
  for (let i = 8; i + 12 <= bytes.length;) {
    const length = png.getUint32(i);
    const type = png.getUint32(i + 4);
    const end = i + length + 12;
    if (type !== 0x70485973) sections.push(bytes.subarray(i,end));
    if (type === 0x49484452) sections.push(chunk);
    i = end;
  }
  return new Blob(sections,{type:"image/png"});
}

async function pngLabel(job) {
  const image = new Image();
  image.src = svgUrl(job.svg);
  await image.decode();
  const density = 300 / 25.4;
  const canvas = canvasFor(Math.round(job.widthMm * density), Math.round(job.heightMm * density));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await canvasPng(canvas);
  return png300(new Uint8Array(await png.arrayBuffer()));
}

export function mountLabelEditor(container, {loadAssets, loadQr, onPrint, getLogo, getFixtures, getPlanCables} = {}) {
  let layout = createLabelLayout();
  let selection = "";
  let selectedIds = new Set();
  let previewId = "";
  let rows = [];
  let inventoryRevision = 0;
  let resourceRevision = 0;
  let busy = false;
  let drag = null;
  const undo = [];
  const redo = [];
  const measurement = canvasFor(1,1).getContext("2d");
  const measure = (value,bold) => {
    measurement.font = (bold ? "700 " : "400 ") + "100px Arial, sans-serif";
    return measurement.measureText(value).width / 100;
  };
  const qrCache = new Map();
  let previewQr;
  let customLogo = readLocal(logoKey, "");
  if (!rasterDataUrl(customLogo)) customLogo = "";
  let logo = customLogo;
  let bundledLogo;
  let userTemplates = readLocal(templateKey, []);
  if (!Array.isArray(userTemplates)) userTemplates = [];
  userTemplates = userTemplates.filter(entry => typeof entry?.name === "string" && typeof entry?.id === "string").slice(0,25);

  const root = element("section", "", "le-editor");
  root.setAttribute("aria-label", "Etiketteneditor");
  const master = options(element("select"), []);
  const masterLabel = control("Vorlage", master);
  const name = input("text");
  name.maxLength = 48;
  name.placeholder = "Vorlagenname";
  const save = button("Vorlage speichern", saveTemplate);
  const removeSaved = button("Vorlage löschen", deleteTemplate);
  const dimensions = options(element("select"), [...labelSizes.map(([x, y]) => [`${x}×${y}`,`${x} × ${y} mm`]), ["custom","Benutzerdefiniert"]]);
  const width = numeric(layout.width, 5, 300);
  const height = numeric(layout.height, 5, 300);
  const fill = input("color", layout.background);
  const grid = input("checkbox");
  grid.checked = true;
  const snap = input("checkbox");
  snap.checked = true;
  const undoButton = button("Rückgängig", () => step(undo,redo));
  const redoButton = button("Wiederholen", () => step(redo,undo));
  const setup = element("div", "", "le-setup");
  setup.append(toolbar(masterLabel, control("Eigene Vorlage",name), save, removeSaved, undoButton, redoButton),
    toolbar(control("Format", dimensions), control("Breite (mm)", width), control("Höhe (mm)", height),
      control("Hintergrund",fill), control("Raster", grid), control("Einrasten", snap)));

  const search = input("search");
  search.placeholder = "Kennung, Name, Inventarnummer";
  const kind = options(element("select"), [["", "Alle Objekttypen"], ...Object.entries(assetTypes)]);
  const batch = input("checkbox");
  const copies = numeric(1, 1, 4, 1);
  const record = element("select");
  const singleView = control("Inventarobjekt",record);
  const all = button("Treffer auswählen", selectMatches);
  const clear = button("Auswahl leeren", () => { selectedIds.clear(); previewId = ""; refreshSource(); });
  const refreshAssets = button("Inventar laden", () => open({assetId: previewId, preserve: true}));
  const selectionStatus = element("p", "", "le-note");
  selectionStatus.setAttribute("role", "status");
  const recordList = element("div", "", "le-records");
  recordList.tabIndex = 0;
  recordList.setAttribute("aria-label", "Suchtreffer im Inventar");
  const previewRecord = element("select");
  const multiView = element("div", "", "le-multi");
  multiView.append(toolbar(all, clear), recordList, control("Vorschauobjekt", previewRecord));
  const sourcePanel = panel("Datenquelle", refreshAssets, control("Inventar durchsuchen",search), control("Objekttyp",kind),
    control("Mehrere Etiketten",batch), control("Etiketten je Objekt",copies), singleView, multiView, selectionStatus);

  const ruler = element("span", "", "le-dimensions");
  const canvas = element("div", "", "le-workarea");
  const paper = element("div", "", "le-paper");
  const art = element("img", "", "le-art");
  art.alt = "Etikettenvorschau";
  art.draggable = false;
  const gridOverlay = element("div", "", "le-grid");
  const hits = element("div", "", "le-hits");
  paper.append(art, gridOverlay, hits);
  canvas.append(paper);
  const warnings = element("p", "", "le-note le-preview-status");
  warnings.setAttribute("role","status");
  const stage = panel("Vorschau", ruler, canvas, warnings);
  stage.classList.add("le-stage");

  const layerType = options(element("select"), Object.entries(labelTypes), "text");
  const add = button("Element hinzufügen", addElement);
  const layers = element("div", "", "le-layers");
  layers.setAttribute("role", "group");
  layers.setAttribute("aria-label", "Etikettenelemente");
  const props = element("div", "", "le-props");
  const logoFile = input("file");
  logoFile.accept = "image/png,image/jpeg,image/webp";
  logoFile.className = "le-visually-hidden";
  logoFile.tabIndex = -1;
  const upload = button("Logo laden", () => logoFile.click());
  const restore = button("Standardlogo", restoreLogo);
  const logoStatus = element("p", "", "le-note");
  const logoTools = element("details", "", "le-logo-tools");
  logoTools.append(element("summary", "Organisationslogo"), logoFile, toolbar(upload,restore), logoStatus);
  attachPhonePhoto(logoFile, {kind: "logo", after: upload});
  const objectPanel = panel("Elemente", toolbar(control("Elementtyp",layerType),add), layers, props, logoTools);
  const workspace = element("div", "", "le-workspace");
  workspace.append(sourcePanel,stage,objectPanel);
  const output = element("p", "", "le-note");
  output.setAttribute("role", "status");
  const svgDownload = button("SVG exportieren", () => exportLabel("svg"));
  const pngDownload = button("PNG exportieren (300 dpi)", () => exportLabel("png"));
  const print = button("Zum Druck", printLabels, "le-primary");
  const footer = toolbar(svgDownload,pngDownload,print,output);
  footer.classList.add("le-footer");
  root.append(setup,workspace,footer);
  container.append(root);

  const message = (node, text, error = false) => {
    node.textContent = text;
    node.classList.toggle("le-error", error);
  };
  function updateTemplates(selected) {
    options(master, [...Object.entries(labelTemplates), ...userTemplates.map(entry => [entry.id, entry.name])], selected);
    removeSaved.disabled = !userTemplates.some(entry => entry.id === selected);
  }
  function saveTemplate() {
    const title = name.value.trim();
    if (!title) { name.focus(); message(output,"Gib einen Namen für die Vorlage ein.",true); return; }
    let id = userTemplates.find(entry => entry.name === title)?.id;
    if (!id && userTemplates.length >= 25) { message(output,"Lösche eine eigene Vorlage, um eine weitere zu speichern.",true); return; }
    id ||= `local-${crypto.randomUUID()}`;
    const next = [...userTemplates.filter(entry => entry.id !== id), {id, name: title, layout}];
    try { saveLocal(templateKey,next); }
    catch { message(output,"Die Vorlage konnte lokal nicht gespeichert werden.",true); return; }
    userTemplates = next;
    updateTemplates(id);
    message(output,"Vorlage auf diesem Gerät gespeichert.");
  }
  async function deleteTemplate() {
    const selected = userTemplates.find(entry => entry.id === master.value);
    if (!selected || !await ask(`Vorlage „${selected.name}“ löschen?`)) return;
    const next = userTemplates.filter(entry => entry.id !== selected.id);
    try { saveLocal(templateKey,next); }
    catch { message(output,"Die Vorlage konnte lokal nicht gelöscht werden.",true); return; }
    userTemplates = next;
    name.value = "";
    updateTemplates("");
    message(output,"Vorlage gelöscht.");
  }
  function chosenRows() { return rows.filter(row => selectedIds.has(row.id)); }
  function visibleRows() {
    const term = search.value.trim().toLocaleLowerCase("de");
    return rows.filter(row => (!kind.value || row.kind === kind.value) &&
      (!term || [row.title,row.fields.inventory,row.fields.id,row.fields.model].some(text => text?.toLocaleLowerCase("de").includes(term))));
  }
  function selectMatches() {
    const next = new Set([...selectedIds, ...visibleRows().map(row => row.id)]);
    if (next.size > maxJob) { message(selectionStatus,`Wähle bis zu ${maxJob} Objekte pro Druckauftrag.`,true); return; }
    selectedIds = next;
    previewId ||= [...selectedIds][0] ?? "";
    refreshSource();
  }
  function refreshSource() {
    const results = visibleRows();
    const chosen = chosenRows();
    singleView.hidden = batch.checked;
    multiView.hidden = !batch.checked;
    const names = items => items.map(row => [row.id, row.title + (row.status === "archived" ? " (archiviert)" : "")]);
    const current = chosen.find(row => row.id === previewId);
    const displayed = results.slice(0,160);
    const shown = current && !displayed.some(row => row.id === current.id) ? [current,...displayed] : displayed;
    options(record, [["","Kein Objekt ausgewählt"], ...names(shown)], previewId);
    options(previewRecord, chosen.length ? names(chosen) : [["","Kein Objekt ausgewählt"]], previewId);
    record.disabled = !rows.length;
    previewRecord.disabled = !chosen.length;
    all.disabled = !results.length;
    clear.disabled = !chosen.length;
    if (batch.checked) {
      recordList.replaceChildren(...displayed.map(row => {
        const check = input("checkbox");
        check.checked = selectedIds.has(row.id);
        check.addEventListener("change", () => {
          if (check.checked && selectedIds.size >= maxJob) {
            check.checked = false;
            message(selectionStatus,`Wähle bis zu ${maxJob} Objekte pro Druckauftrag.`,true);
            return;
          }
          if (check.checked) selectedIds.add(row.id);
          else selectedIds.delete(row.id);
          if (!selectedIds.has(previewId)) previewId = [...selectedIds][0] ?? "";
          options(previewRecord, selectedIds.size ? names(chosenRows()) : [["","Kein Objekt ausgewählt"]], previewId);
          previewRecord.disabled = clear.disabled = !selectedIds.size;
          updateSourceCount(results.length);
          updateResources();
        });
        return control(row.title + (row.status === "archived" ? " (archiviert)" : ""),check);
      }));
    }
    updateSourceCount(results.length);
    updateResources();
  }
  function updateSourceCount(results) {
    let note = `${results} Treffer`;
    if (batch.checked) note += ` · ${selectedIds.size} ausgewählt`;
    if (results > 160) note += " · Erste 160 angezeigt. Präzisiere die Suche für weitere Treffer.";
    if (!rows.length) note = "Für freie Etiketten ist kein Inventarobjekt nötig.";
    selectionStatus.textContent = note;
    selectionStatus.classList.remove("le-error");
  }
  async function open({assetId, assetIds = [], template, assets, preserve = false} = {}) {
    const revision = ++inventoryRevision;
    refreshAssets.disabled = true;
    qrCache.clear();
    const requested = preserve ? new Set(selectedIds) : new Set(assetId ? [assetId] : assetIds.slice(0, maxJob));
    if (!preserve) {
      // A label on every end of the cable is the usual case for the plan.
      copies.value = template ? 2 : 1;
      if (template && Object.hasOwn(labelTemplates, template)) {
        updateTemplates(template);
        commit(createLabelLayout(template, layout.width, layout.height));
      }
      rows = [];
      selectedIds = new Set();
      previewId = "";
      search.value = "";
      kind.value = "";
      batch.checked = assetIds.length > 1;
      refreshSource();
    }
    try {
      if (assets === undefined && !loadAssets) return;
      const snapshot = assets ?? await loadAssets();
      if (revision !== inventoryRevision) return;
      rows = inventoryLabelRows(snapshot, getFixtures?.(), getPlanCables?.());
      selectedIds = new Set(rows.filter(row => requested.has(row.id)).map(row => row.id));
      previewId = selectedIds.has(assetId) ? assetId : [...selectedIds][0] ?? "";
      refreshSource();
      if (assetIds.length > maxJob) message(selectionStatus,`Wähle bis zu ${maxJob} Objekte pro Druckauftrag.`,true);
    } catch (error) {
      if (revision !== inventoryRevision) return;
      rows = [];
      selectedIds.clear();
      previewId = "";
      refreshSource();
      message(selectionStatus,error.message || "Inventar konnte nicht geladen werden.",true);
    } finally {
      if (revision === inventoryRevision) refreshAssets.disabled = !loadAssets;
    }
  }
  function qrFor(row) {
    if (!row || !loadQr) return Promise.reject(Error("Wähle ein Inventarobjekt mit Inventarzugang für den QR-Code."));
    if (!qrCache.has(row.id)) {
      const promise = Promise.resolve().then(() => loadQr(row.id));
      qrCache.set(row.id,promise);
      promise.catch(() => { if (qrCache.get(row.id) === promise) qrCache.delete(row.id); });
    }
    return qrCache.get(row.id);
  }
  async function resolveLogo() {
    if (customLogo) return customLogo;
    bundledLogo ||= Promise.resolve().then(async () => {
      const configured = await getLogo?.();
      if (rasterDataUrl(configured)) return configured;
      const response = await fetch("/gemeinde.png");
      if (!response.ok) throw new Error("Das Organisationslogo konnte nicht geladen werden.");
      return blobData(await response.blob());
    }).catch(error => { bundledLogo = undefined; throw error; });
    return bundledLogo;
  }
  const previewRow = () => rows.find(row => row.id === previewId);
  async function updateResources() {
    const revision = ++resourceRevision;
    const row = previewRow();
    const wantsQr = row && layout.objects.some(object => object.type === "qr");
    const wantsLogo = layout.objects.some(object => object.type === "logo");
    previewQr = undefined;
    draw();
    try {
      const [qr, image] = await Promise.all([wantsQr ? qrFor(row) : undefined, wantsLogo ? resolveLogo() : undefined]);
      if (revision !== resourceRevision) return;
      previewQr = qr;
      if (image) logo = image;
      draw();
    } catch (error) {
      if (revision === resourceRevision) message(warnings,error.message || "Die Grafik konnte nicht geladen werden.",true);
    }
  }
  async function restoreLogo() {
    customLogo = "";
    logo = "";
    try { saveLocal(logoKey, ""); }
    catch { message(logoStatus,"Die Logo-Einstellung konnte lokal nicht gespeichert werden.",true); }
    await updateResources();
    if (logoStatus.classList.contains("le-error")) return;
    message(logoStatus,"Standardlogo ausgewählt.");
  }
  const currentObject = () => layout.objects.find(object => object.id === selection);
  function remember(previous) {
    undo.push(previous);
    if (undo.length > 30) undo.shift();
    redo.length = 0;
  }
  function commit(value) {
    const next = normalizeLayout(value);
    if (JSON.stringify(next) === JSON.stringify(layout)) return;
    remember(layout);
    layout = next;
    renderLayout();
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(layout);
    layout = from.pop();
    renderLayout();
  }
  function patchObject(id, changes) {
    commit({...layout, objects:layout.objects.map(object => object.id === id ? {...object,...changes} : object)});
  }
  function choose(id) {
    selection = id;
    drawHits();
    updateLayers();
    updateProps();
  }
  function addElement() {
    const type = layerType.value;
    const id = crypto.randomUUID();
    const offset = (layout.objects.length * 1.5) % 8;
    const shapes = {text:[22,8], field:[22,6], logo:[15,9], qr:[14,14], barcode:[46,11], line:[26,0.5], frame:[20,12]};
    const [w,h] = shapes[type];
    selection = id;
    commit({...layout, objects:[...layout.objects, {id,type,x:2+offset,y:3+offset,w,h,
      text: type === "text" ? "Eigener Text" : "", field: type === "barcode" ? "id" : "label"}]});
  }
  function duplicateObject(object) {
    const id = crypto.randomUUID();
    selection = id;
    commit({...layout,objects:[...layout.objects,{...object,id,x:object.x + 1,y:object.y + 1}]});
  }
  function deleteObject(object) {
    selection = "";
    commit({...layout,objects:layout.objects.filter(item => item.id !== object.id)});
  }
  function moveLayer(object, direction) {
    const objects = [...layout.objects];
    const index = objects.indexOf(object);
    [objects[index],objects[index+direction]] = [objects[index+direction],objects[index]];
    commit({...layout, objects});
  }
  function renderLayout() {
    if (!currentObject()) selection = "";
    const preset = `${layout.width}×${layout.height}`;
    dimensions.value = labelSizes.some(([w,h]) => preset === `${w}×${h}`) ? preset : "custom";
    width.value = layout.width;
    height.value = layout.height;
    fill.value = layout.background;
    undoButton.disabled = !undo.length;
    redoButton.disabled = !redo.length;
    add.disabled = layout.objects.length >= 40;
    paper.style.setProperty("--le-ratio", String(layout.width / layout.height));
    paper.style.setProperty("--le-width-max", `${Math.min(620,320 * layout.width / layout.height)}px`);
    paper.style.setProperty("--le-grid-x", `${100 / layout.width}%`);
    paper.style.setProperty("--le-grid-y", `${100 / layout.height}%`);
    ruler.textContent = `${String(layout.width).replace(".",",")} × ${String(layout.height).replace(".",",")} mm`;
    updateLayers();
    updateProps();
    updateResources();
  }
  function updateLayers() {
    if (!layout.objects.length) { layers.replaceChildren(element("p","Füge ein Element hinzu.","le-note")); return; }
    const focused = document.activeElement?.dataset.layerId;
    layers.replaceChildren(...[...layout.objects].reverse().map(object => {
      const title = object.type === "field" ? labelFields[object.field] : object.type === "text" && object.text ? object.text : labelTypes[object.type];
      const node = button(title, () => choose(object.id));
      node.dataset.layerId = object.id;
      node.setAttribute("aria-pressed", String(object.id === selection));
      return node;
    }));
    if (focused) [...layers.children].find(node => node.dataset.layerId === focused)?.focus();
  }
  function updateProps() {
    props.replaceChildren();
    const object = currentObject();
    if (!object) return;
    const {type,id} = object;
    const coordinates = element("div","","le-coordinates");
    const coordinateNames = {x:"X (mm)",y:"Y (mm)",w:type === "qr" ? "Kantenlänge (mm)" : "Breite (mm)",h:"Höhe (mm)"};
    const controlUpdate = (label,node,property,value = () => node.value) => {
      node.addEventListener("change", () => patchObject(id,{[property]:value()}));
      return control(label,node);
    };
    for (const [property,label] of Object.entries(coordinateNames)) {
      if (type === "qr" && property === "h") continue;
      const node = numeric(object[property], property === "x" || property === "y" ? 0 : 0.5,
        property === "x" || property === "w" ? layout.width : layout.height,0.01);
      node.dataset.coordinate = property;
      coordinates.append(controlUpdate(label,node,property,() => Number.isFinite(node.valueAsNumber) ? node.valueAsNumber : object[property]));
    }
    const align = options(element("select"), [["","Ausrichten"],["left","Linker Rand"],["centerX","Horizontal mittig"],
      ["right","Rechter Rand"],["top","Oberer Rand"],["centerY","Vertikal mittig"],["bottom","Unterer Rand"]],"");
    align.addEventListener("change", () => {
      const positions = {left:{x:0},centerX:{x:(layout.width - object.w) / 2},right:{x:layout.width - object.w},
        top:{y:0},centerY:{y:(layout.height - object.h) / 2},bottom:{y:layout.height - object.h}};
      if (positions[align.value]) patchObject(id,positions[align.value]);
    });
    props.append(coordinates,control("Position auf dem Etikett",align));
    if (type === "text" || type === "barcode" && object.customData) {
      const text = type === "text" ? element("textarea") : input("text");
      text.value = object.text;
      text.maxLength = type === "text" ? 320 : 80;
      if (type === "text") text.rows = 2;
      props.append(controlUpdate(type === "text" ? "Text" : "Barcode-Inhalt",text,"text"));
    }
    if (type === "field" || type === "barcode" && !object.customData) {
      props.append(controlUpdate("Variable",options(element("select"),fieldEntries,object.field),"field"));
      if (type === "field") {
        const prefix = input("text",object.prefix);
        prefix.maxLength = 60;
        props.append(controlUpdate("Text vor dem Datenfeld",prefix,"prefix"));
      }
    }
    if (type === "text" || type === "field") {
      const size = numeric(object.fontSize,0.75,100,0.05);
      const bold = input("checkbox");
      bold.checked = object.bold;
      props.append(toolbar(controlUpdate("Schrift (mm)",size,"fontSize",() => size.valueAsNumber),
        controlUpdate("Farbe",input("color",object.color),"color"), controlUpdate("Fett",bold,"bold",() => bold.checked)),
        controlUpdate("Textausrichtung",options(element("select"),[["left","Links"],["center","Mittig"],["right","Rechts"]],object.align),"align"));
    }
    if (type === "line" || type === "frame") {
      const stroke = numeric(object.stroke,0.08,12,0.01);
      props.append(toolbar(controlUpdate("Linienstärke (mm)",stroke,"stroke",() => stroke.valueAsNumber),
        controlUpdate("Farbe",input("color",object.color),"color")));
      if (type === "line") props.append(controlUpdate("Linienrichtung",options(element("select"),[["horizontal","Horizontal"],
        ["vertical","Vertikal"],["descending","Von links oben"],["ascending","Von links unten"]],object.diagonal),"diagonal"));
    }
    if (type === "barcode") {
      const custom = input("checkbox");
      custom.checked = object.customData;
      const human = input("checkbox");
      human.checked = object.humanReadable;
      props.append(controlUpdate("Freier Barcode-Inhalt",custom,"customData",() => custom.checked),
        controlUpdate("Wert unter Barcode",human,"humanReadable",() => human.checked));
    }
    const forward = button("Nach vorn", () => moveLayer(object,1));
    const backward = button("Nach hinten", () => moveLayer(object,-1));
    const duplicate = button("Duplizieren", () => duplicateObject(object));
    duplicate.disabled = layout.objects.length >= 40;
    forward.disabled = layout.objects.at(-1) === object;
    backward.disabled = layout.objects[0] === object;
    props.append(toolbar(forward,backward,duplicate,button("Entfernen", () => deleteObject(object))));
  }
  function draw() {
    const row = previewRow();
    try {
      const {svg,warnings: issues} = renderLabel(layout,{row,qr:previewQr,logo,measure,preview:true});
      const url = svgUrl(svg);
      if (art.getAttribute("src") !== url) art.src = url;
      let note = issues.join(" ");
      if (labelUsesData(layout) && !row) note = "Wähle ein Inventarobjekt für variable Felder und Codes.";
      message(warnings,note);
    } catch (error) { message(warnings,error.message,true); }
    gridOverlay.hidden = !grid.checked;
    drawHits();
    updateOutputButtons();
  }
  function updateOutputButtons() {
    const disabled = busy || !layout.objects.length || labelUsesData(layout) && !previewRow();
    svgDownload.disabled = pngDownload.disabled = disabled;
    print.disabled = disabled || !onPrint;
  }
  function positionHit(node, object) {
    node.style.left = `${100 * object.x / layout.width}%`;
    node.style.top = `${100 * object.y / layout.height}%`;
    node.style.width = `${100 * object.w / layout.width}%`;
    node.style.height = `${100 * object.h / layout.height}%`;
  }
  function drawHits() {
    const focused = document.activeElement?.dataset.hit;
    hits.replaceChildren(...layout.objects.map(object => {
      const node = button("", () => choose(object.id), "le-hit");
      node.setAttribute("aria-label", object.type === "field" ? labelFields[object.field] : labelTypes[object.type]);
      node.setAttribute("aria-pressed", String(object.id === selection));
      node.dataset.hit = object.id;
      positionHit(node,object);
      if (object.id === selection) {
        const handle = element("span","","le-handle");
        handle.dataset.resize = "true";
        node.append(handle);
      }
      return node;
    }));
    if (focused && !drag) [...hits.children].find(node => node.dataset.hit === focused)?.focus({preventScroll:true});
  }
  function startDrag(event) {
    if (event.button !== 0 || drag) return;
    const hit = event.target.closest("[data-hit]");
    if (!hit) { choose(""); return; }
    const object = layout.objects.find(item => item.id === hit.dataset.hit);
    drag = {pointer:event.pointerId, originX:event.clientX, originY:event.clientY,
      bounds:paper.getBoundingClientRect(), previous:layout, object, sizing: event.target.dataset.resize === "true"};
    paper.setPointerCapture(event.pointerId);
    choose(object.id);
  }
  function moveDrag(event) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const {bounds,object,originX,originY,sizing} = drag;
    const x = (event.clientX - originX) * layout.width / bounds.width;
    const y = (event.clientY - originY) * layout.height / bounds.height;
    const step = value => snap.checked && !event.altKey ? Math.round(value) : rounding(value);
    const changes = sizing ? {w:Math.min(layout.width - object.x,Math.max(0.5,step(object.w + x))),
      h:Math.min(layout.height - object.y,Math.max(0.5,step(object.h + y)))} : {x:step(object.x + x),y:step(object.y + y)};
    if (sizing && object.type === "qr") changes.w = Math.min(changes.w,layout.height - object.y);
    const next = constrainElement({...object,...changes},layout);
    layout = {...layout,objects:layout.objects.map(item => item.id === next.id ? next : item)};
    for (const node of props.querySelectorAll("[data-coordinate]")) node.value = next[node.dataset.coordinate];
    draw();
  }
  function endDrag(event) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const {previous,object} = drag;
    drag = null;
    if (event.type === "pointercancel") layout = previous;
    else if (JSON.stringify(object) !== JSON.stringify(currentObject())) remember(previous);
    renderLayout();
    hits.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  function keyLayout(event) {
    if (!event.target.closest("[data-hit]")) return;
    const focusedId = event.target.closest("[data-hit]").dataset.hit;
    const object = layout.objects.find(item => item.id === focusedId);
    const deltas = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      deleteObject(object);
      layers.querySelector("button")?.focus();
    } else if (Object.hasOwn(deltas,event.key)) {
      event.preventDefault();
      const factor = event.shiftKey ? 1 : 0.1;
      const [x,y] = deltas[event.key];
      selection = focusedId;
      patchObject(focusedId,{x:object.x + factor * x,y:object.y + factor * y});
    }
  }
  async function prepare(row, design, preparedLogo) {
    const needsQr = design.objects.some(object => object.type === "qr");
    const qr = needsQr ? await qrFor(row) : undefined;
    return renderLabel(design,{row,qr,logo:preparedLogo,measure});
  }
  async function withOutput(task) {
    if (busy) return;
    busy = true;
    updateOutputButtons();
    message(output,"Etiketten werden vorbereitet …");
    const design = layout;
    try {
      const preparedLogo = design.objects.some(object => object.type === "logo") ? await resolveLogo() : "";
      await task(design, preparedLogo);
    } catch (error) { message(output,error.message || "Die Etiketten konnten nicht erzeugt werden.",true); }
    finally { busy = false; updateOutputButtons(); }
  }
  function exportLabel(type) {
    const row = previewRow();
    return withOutput(async (design, image) => {
      const job = await prepare(row,design,image);
      const filename = `${job.title.replace(/[^\p{L}\p{N}_-]+/gu,"-")}.${type}`;
      const blob = type === "svg" ? new Blob([job.svg.toWellFormed()],{type:"image/svg+xml;charset=utf-8"}) : await pngLabel(job);
      download(filename,blob);
      message(output, `${type.toUpperCase()} exportiert. ${job.warnings.join(" ")}`.trim());
    });
  }
  function printLabels() {
    const rows = batch.checked ? chosenRows() : [previewRow()];
    if (!rows.length) rows.push(undefined);
    return withOutput(async (design, image) => {
      const labels = [];
      for (let index = 0; index < rows.length; index += 8) {
        const group = await Promise.all(rows.slice(index,index + 8).map(async row => {
          try { return await prepare(row,design,image); }
          catch (error) { throw new Error(row ? `${row.title} – ${error.message}` : error.message); }
        }));
        const each = Math.min(4, Math.max(1, Math.round(copies.valueAsNumber) || 1));
        labels.push(...group.flatMap(label => Array(each).fill(label)));
      }
      await onPrint({title:labels.length === 1 ? labels[0].title : "Inventaretiketten",labels});
      const notes = [...new Set(labels.flatMap(label => label.warnings))];
      message(output, `${labels.length} ${labels.length === 1 ? "Etikett" : "Etiketten"} für den Druck vorbereitet. ${notes.join(" ")}`.trim());
    });
  }

  master.addEventListener("change", () => {
    const saved = userTemplates.find(entry => entry.id === master.value);
    name.value = saved?.name ?? "";
    removeSaved.disabled = !saved;
    selection = "";
    commit(saved?.layout ?? createLabelLayout(master.value,layout.width,layout.height));
  });
  dimensions.addEventListener("change", () => {
    if (dimensions.value === "custom") { width.focus(); return; }
    const [w,h] = dimensions.value.split("×").map(Number);
    commit(resizeLayout(layout,w,h));
  });
  for (const node of [width,height]) node.addEventListener("change", () => {
    commit(resizeLayout(layout,width.valueAsNumber,height.valueAsNumber));
    width.value = layout.width;
    height.value = layout.height;
  });
  fill.addEventListener("change", () => commit({...layout,background:fill.value}));
  grid.addEventListener("change", () => { gridOverlay.hidden = !grid.checked; });
  search.addEventListener("input", refreshSource);
  kind.addEventListener("change", refreshSource);
  batch.addEventListener("change", () => {
    if (!batch.checked) selectedIds = previewId ? new Set([previewId]) : new Set();
    refreshSource();
  });
  record.addEventListener("change", () => {
    previewId = record.value;
    selectedIds = previewId ? new Set([previewId]) : new Set();
    updateResources();
  });
  previewRecord.addEventListener("change", () => { previewId = previewRecord.value; updateResources(); });
  paper.addEventListener("pointerdown",startDrag);
  paper.addEventListener("pointermove",moveDrag);
  paper.addEventListener("pointerup",endDrag);
  paper.addEventListener("pointercancel",endDrag);
  paper.addEventListener("keydown",keyLayout);
  logoFile.addEventListener("change", async () => {
    const file = logoFile.files[0];
    if (!file) return;
    let next;
    try { next = await portableLogo(file); }
    catch (error) { message(logoStatus,error.message || "Das Bild konnte nicht geöffnet werden.",true); return; }
    finally { logoFile.value = ""; }
    customLogo = logo = next;
    await updateResources();
    try { saveLocal(logoKey, next); message(logoStatus,"Logo auf diesem Gerät gespeichert."); }
    catch { message(logoStatus,"Logo für diese Sitzung geladen."); }
  });
  root.addEventListener("keydown", event => {
    const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z";
    if (!shortcut || event.target.matches("input,select,textarea")) return;
    event.preventDefault();
    if (event.shiftKey) step(redo,undo);
    else step(undo,redo);
  });

  updateTemplates("inventory");
  refreshSource();
  renderLayout();
  return {open};
}
