import {printText} from "./print-stand.mjs";
import {localize,localizeTree,uiLanguage,uiLocale} from "./i18n.mjs";
export const paperSizes = Object.freeze(Object.fromEntries([
  ["A0", 841, 1189], ["A1", 594, 841], ["A2", 420, 594], ["A3", 297, 420],
  ["A4", 210, 297], ["A5", 148, 210], ["A6", 105, 148], ["Letter", 215.9, 279.4]
].map(([name, width, height]) => [name, Object.freeze({width, height})])));

const dateFormat = new Intl.DateTimeFormat(uiLocale, {
  timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric"
});
const weekdayDate = new Intl.DateTimeFormat(uiLocale,{timeZone:"Europe/Berlin",weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"});
const clockTime = new Intl.DateTimeFormat(uiLocale,{timeZone:"Europe/Berlin",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
const svgNamespace = "http://www.w3.org/2000/svg";
const svgTags = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan",
  "title", "desc", "defs", "marker", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "symbol", "use", "image"]);
const svgAttributes = new Set(["viewBox", "preserveAspectRatio", "width", "height", "x", "y", "x1", "x2", "y1", "y2",
  "dx", "dy", "rx", "ry", "r", "cx", "cy", "fx", "fy", "class", "id", "d", "points", "transform", "opacity",
  "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-opacity", "fill", "fill-opacity",
  "fill-rule", "color", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline",
  "clip-path", "clip-rule", "mask", "marker-end", "marker-start", "marker-mid", "markerWidth", "markerHeight", "markerUnits",
  "refX", "refY", "orient", "gradientTransform", "gradientUnits", "patternUnits", "patternTransform", "offset", "stop-color",
  "stop-opacity", "vector-effect", "shape-rendering", "role", "aria-label", "display", "visibility", "href", "overflow",
  "paint-order", "textLength", "lengthAdjust"]);
const svgStyleProperties = ["display", "visibility", "color", "fill", "stroke", "stroke-width", "font-size", "font-weight",
  "font-family", "font-style", "text-anchor", "opacity"];
let graphicCount = 0;

const layoutStyles = `
.pb-print-document, .pb-print-output { box-sizing:border-box; color-scheme:light; }
.pb-print-page, .pb-print-page *, .pb-print-page *::before, .pb-print-page *::after { box-sizing:border-box; }
.pb-print-page {
  --pb-ink:#161c25; --pb-muted:#465465; --pb-accent:#224963; --pb-line:#a9b5bf; --pb-fill:#e9f1f6;
  display:block; position:relative; flex:none; margin:0; width:var(--pb-width); height:var(--pb-height);
  padding:var(--pb-margins); overflow:hidden; background:#fff; color:var(--pb-ink); color-scheme:light;
  font:400 10pt/1.35 Arial,sans-serif; text-align:left; print-color-adjust:exact; -webkit-print-color-adjust:exact;
}
.pb-print-page.pb-print-grayscale { --pb-ink:#111; --pb-muted:#404040; --pb-accent:#252525; --pb-line:#aaa; --pb-fill:#eee; }
.pb-print-grayscale img, .pb-print-grayscale svg { filter:grayscale(1); }
.pb-print-frame { display:flex; flex-direction:column; width:100%; height:100%; zoom:var(--pb-scale); }
.pb-print-content { display:flex; flex:1 1 0; min-height:0; min-width:0; flex-direction:column; gap:3.5mm; }
.pb-print-content > *, .pb-print-section > * { flex:none; min-width:0; }
.pb-print-section { display:flex; flex-direction:column; gap:1.75mm; }
.pb-print-page p, .pb-print-page figure, .pb-print-page dl, .pb-print-page dd, .pb-print-page dt { margin:0; }
.pb-print-page p, .pb-print-page td, .pb-print-page th, .pb-print-page h1, .pb-print-page h2,
.pb-print-page h3, .pb-print-page dd, .pb-print-page figcaption, .pb-print-label {
  overflow-wrap:anywhere; white-space:pre-wrap;
}
.pb-print-page p { color:inherit; }
.pb-print-page .pb-print-title { margin:0 !important; padding:0; font:700 19pt/1.12 Arial,sans-serif !important; color:var(--pb-accent); }
.pb-print-page .pb-print-heading { margin:0 !important; padding:0; font:700 12pt/1.18 Arial,sans-serif !important; color:var(--pb-accent); }
.pb-print-cover { display:flex; align-items:flex-start; gap:4mm; padding-bottom:2.4mm; border-bottom:.35mm solid var(--pb-line); }
.pb-print-cover-copy { display:grid; min-width:0; flex:1; gap:1.6mm; }
.pb-print-page .pb-print-subtitle { font-size:11pt; color:var(--pb-muted); }
.pb-print-logo { display:block; flex:none; object-fit:contain; object-position:top right; width:25%; max-width:32mm; max-height:16mm; }
.pb-print-meta { display:flex; gap:1mm 4mm; flex-wrap:wrap; color:var(--pb-muted); font-size:8pt; }
.pb-print-meta > div { display:flex; gap:1mm; align-items:baseline; min-width:0; max-width:100%; }
.pb-print-meta dt { font-weight:700; }
.pb-print-meta dd { min-width:0; }
.pb-print-header, .pb-print-footer { flex:none; color:var(--pb-muted); font-size:8pt; white-space:pre-wrap; overflow-wrap:anywhere; }
.pb-print-header { margin-bottom:2.5mm; padding-bottom:1.2mm; border-bottom:.22mm solid var(--pb-line); }
.pb-print-footer { display:flex; justify-content:space-between; align-items:flex-end; gap:2mm; margin-top:2.5mm; padding-top:1.2mm; border-top:.22mm solid var(--pb-line); }
.pb-print-stand { flex:none; white-space:nowrap; font-variant-numeric:tabular-nums; }
.pb-print-page-number { flex:none; margin-left:auto; white-space:nowrap; font-variant-numeric:tabular-nums; }
.pb-print-table { width:100%; margin:0; border-collapse:separate; border-spacing:0; table-layout:fixed; font:inherit; }
.pb-print-table th, .pb-print-table td { min-width:0; padding:1.35mm var(--pb-cell-padding,1.65mm); text-align:left; vertical-align:top; border:0; border-right:.2mm solid var(--pb-line); border-bottom:.2mm solid var(--pb-line); color:inherit; }
.pb-print-table th:first-child, .pb-print-table td:first-child { border-left:.2mm solid var(--pb-line); }
.pb-print-table > colgroup + * > tr:first-child > * { border-top:.2mm solid var(--pb-line); }
.pb-print-table th { background:var(--pb-fill); color:var(--pb-accent); font-weight:700; }
.pb-print-table tbody tr:nth-child(even) td { background:var(--pb-fill); }
.pb-print-table .pb-print-table-continuation td { border-top:.2mm dashed var(--pb-line); }
.pb-print-visual { display:grid; justify-items:start; gap:1mm; }
.pb-print-visual > img, .pb-print-visual > svg { display:block; width:auto; height:auto; max-width:100%; object-fit:contain; object-position:left top; }
.pb-print-visual > svg:only-child { max-width:100%; }
.pb-print-photo > img { max-height:105mm; }
.pb-print-visual figcaption { color:var(--pb-muted); font-size:8pt; }
.pb-print-labels { display:flex; flex-wrap:wrap; align-items:flex-start; gap:1mm; }
.pb-print-label { display:flex; flex:none; flex-direction:column; justify-content:center; width:var(--pb-label-width); height:var(--pb-label-height); border:.2mm solid var(--pb-line); padding:1mm; }
.pb-print-label p { font-size:8pt; }
.pb-print-label.pb-print-vector-label { border:0; padding:0; }
.pb-print-vector-label > img, .pb-print-vector-label > svg { display:block; width:100%; height:100%; min-height:0; object-fit:contain; }
.pb-print-signature { align-self:flex-start; min-width:42%; max-width:100%; padding-top:10mm; font-size:8pt; color:var(--pb-muted); }
.pb-print-signature span { display:block; padding-top:1mm; border-top:.2mm solid var(--pb-line); }
.pb-print-page .ivp-node rect { fill:#f1f4f6; stroke:#526171; }
.pb-print-page .ivp-node-auto rect { stroke-dasharray:4 3; }
.pb-print-page .ivp-node-icon { fill:none; stroke:currentColor; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }
.pb-print-page .ivp-node-code { fill:#18212b; font-size:12px; font-weight:700; }
.pb-print-page .ivp-node-name { fill:#374553; font-size:10px; }
.pb-print-page .ivp-signal-dmx { --pb-signal:#6742a3; }
.pb-print-page .ivp-signal-power { --pb-signal:#a7441c; }
.pb-print-page .ivp-signal-network { --pb-signal:#167046; }
.pb-print-page .ivp-signal-audio { --pb-signal:#006a76; }
.pb-print-page .ivp-signal-video { --pb-signal:#1557a0; }
.pb-print-page .ivp-signal-usb { --pb-signal:#9b2861; }
.pb-print-page .ivp-edge-stroke { fill:none; stroke:var(--pb-signal,#596673); stroke-width:2; }
.pb-print-page .ivp-edge-planned .ivp-edge-stroke { stroke-dasharray:5 4; }
.pb-print-page .ivp-edge-target { display:none; }
.pb-print-page .ivp-edge-label { fill:#18212b; stroke:#fff; stroke-width:3px; paint-order:stroke; font-size:10px; }
.pb-print-output { display:none; }
`;

function numberSetting(value, fallback, min, max) {
  const number = value == null || value === "" ? NaN : Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function pairedMargins(a, b, dimension) {
  const available = dimension - Math.min(20, dimension * .4);
  const factor = Math.min(1, available / (a + b || 1));
  return [a * factor, b * factor];
}

export function normalizePrintOptions(input = {}) {
  const suppliedPaper = String(input.paper || "A4");
  const paper = Object.keys(paperSizes).find(key => key.toLowerCase() === suppliedPaper.toLowerCase())
    || (suppliedPaper.toLowerCase() === "custom" ? "custom" : "A4");
  const custom = paper === "custom";
  let width = custom ? numberSetting(input.width, 210, 5, 2000) : paperSizes[paper].width;
  let height = custom ? numberSetting(input.height, 297, 5, 2000) : paperSizes[paper].height;
  const orientation = input.orientation === "landscape" || (custom && !input.orientation && width > height)
    ? "landscape" : "portrait";
  if ((orientation === "landscape" && width < height) || (orientation === "portrait" && width > height)) [width, height] = [height, width];
  const margin = side => numberSetting(input.margins?.[side] ?? input.margin, custom ? 0 : 12, 0, 1000);
  const [top, bottom] = pairedMargins(margin("top"), margin("bottom"), height);
  const [left, right] = pairedMargins(margin("left"), margin("right"), width);
  return {
    paper, width, height, orientation, margins: {top, right, bottom, left},
    scale: numberSetting(input.scale, 100, 25, 250),
    color: input.color === false || input.color === "grayscale" || input.color === "bw" ? "grayscale" : "color",
    repeatHeader: input.repeatHeader !== false, pageNumbers: input.pageNumbers !== false,
    title: input.title, subtitle: input.subtitle, header: input.header, footer: input.footer,
    project: input.project, installation: input.installation, author: input.author, event:input.event,
    revision:input.revision, version:input.version, remarks:input.remarks,
    date: input.date ?? true, logo: input.logo, signature: input.signature,
    stand: printText(input.standDate ?? new Date(), input.printedBy)
  };
}

export function formatPrintDate(value = true) {
  if (value === false || value == null || value === "") return "";
  const date = value === true ? new Date() : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function parsePageRange(value, total) {
  if (!Number.isSafeInteger(total) || total < 1) throw Error("Es sind keine Druckseiten verfügbar.");
  const range = String(value ?? "").trim();
  if (!range) return Array.from({length: total}, (_, index) => index + 1);
  const selected = new Set();
  for (const token of range.split(/[,;]/)) {
    const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/u.exec(token.trim());
    const start = Number(match?.[1]);
    const end = match?.[2] ? Number(match[2]) : start;
    if (!match || start < 1 || end > total || end < start || !Number.isSafeInteger(end)) {
      throw Error(`Seitenbereich „${token.trim()}“ ist ungültig. Verfügbar sind die Seiten 1–${total}.`);
    }
    for (let page = start; page <= end; page += 1) selected.add(page);
  }
  return [...selected].sort((a, b) => a - b);
}

function node(document, tag, className = "", value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value != null) element.textContent = localize(value);
  return element;
}

function mm(value) {
  return `${Number(value.toFixed(5))}mm`;
}

function imageSource(document, value) {
  const source = typeof value === "string" ? value : value?.src;
  if (!source) return "";
  if (/^data:image\/(?:png|jpe?g|gif|webp|svg\+xml|avif|bmp)(?:;[^,]*)?,/i.test(source)) return source;
  try {
    const url = new URL(source, document.baseURI);
    if (["https:", "http:", "blob:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return "";
}

async function loadedImage(document, value, className = "") {
  let src = imageSource(document, value);
  if (!src) return null;
  const image = node(document, "img", className);
  if (src.startsWith("blob:")) {
    try {
      const blob = await document.defaultView.fetch(src).then(response => response.blob());
      src = await new Promise((resolve, reject) => {
        const reader = new document.defaultView.FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch { return null; }
  }
  image.src = src;
  image.alt = typeof value === "object" ? String(value.alt || "") : "";
  try { await image.decode(); }
  catch { return null; }
  return image;
}

function svgAttribute(tag, name, value, prefix) {
  if (name === "id") return /^[\w.-]+$/u.test(value) ? prefix + value : "";
  if (name === "href") {
    if (tag === "image") return /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=]+$/i.test(value) ? value : "";
    return /^#[\w.-]+$/u.test(value) ? `#${prefix}${value.slice(1)}` : "";
  }
  if (/url\s*\(/i.test(value)) {
    const match = /^url\(#([\w.-]+)\)$/u.exec(value);
    return match ? `url(#${prefix}${match[1]})` : "";
  }
  return value;
}

function copySvg(document, source, prefix) {
  if (source?.namespaceURI !== svgNamespace || !svgTags.has(source.localName)) return null;
  const target = document.createElementNS(svgNamespace, source.localName);
  for (const {localName, value} of source.attributes) {
    if (!svgAttributes.has(localName)) continue;
    const setting = svgAttribute(source.localName, localName, value, prefix);
    if (setting) target.setAttribute(localName, setting);
  }
  for (const name of svgStyleProperties) {
    const value = svgAttribute(source.localName, name, source.style.getPropertyValue(name), prefix);
    if (value) target.style.setProperty(name, value);
  }
  for (const child of source.childNodes) {
    if (child.nodeType === 3) target.append(document.createTextNode(child.nodeValue));
    else {
      const copied = copySvg(document, child, prefix);
      if (copied) target.append(copied);
    }
  }
  return target;
}

export function clonePrintGraphic(document, source) {
  if (typeof source === "string" && /^\s*<svg[\s>]/u.test(source)) {
    source = new document.defaultView.DOMParser().parseFromString(source, "image/svg+xml").documentElement;
  }
  return source?.localName === "svg" ? copySvg(document, source, `pb-graphic-${++graphicCount}-`) : null;
}

async function prepareVisual(document, item) {
  const graphic = item.graphic || item.svg;
  return clonePrintGraphic(document, graphic) || await loadedImage(document, item.image || item.src || item.svg);
}

function makeCover(document, options, report, logo) {
  const title = options.title ?? report.title;
  const subtitle = options.subtitle ?? report.subtitle;
  const details = [
    ["Projekt", options.project ?? report.project], ["Installation", options.installation ?? report.installation],
    ["Veranstaltung",options.event],["Bearbeitet von", options.author ?? report.author],
    ["Version / Revision",[options.version,options.revision].filter(Boolean).join(" / ")],
    ["Dokumentdatum",typeof options.date==="string" ? formatPrintDate(options.date) : ""]
  ].filter(([, value]) => value != null && value !== "");
  if (!title && !subtitle && !details.length && !logo) return null;
  const cover = node(document, "div", "pb-print-cover");
  const copy = node(document, "div", "pb-print-cover-copy");
  if (title) copy.append(node(document, "h1", "pb-print-title", title));
  if (subtitle) copy.append(node(document, "p", "pb-print-subtitle", subtitle));
  if (options.remarks) copy.append(node(document,"p","pb-print-subtitle",options.remarks));
  if (details.length) {
    const list = node(document, "dl", "pb-print-meta");
    for (const [label, value] of details) {
      const entry = node(document, "div");
      entry.append(node(document, "dt", "", label), node(document, "dd", "", value));
      list.append(entry);
    }
    copy.append(list);
  }
  if (options.date !== false && options.date !== "") {
    const created = new Date();
    copy.append(node(document,"p","pb-print-subtitle",`Erstellt am ${weekdayDate.format(created)} um ${clockTime.format(created)} Uhr`));
  }
  cover.append(copy);
  if (logo) cover.append(logo);
  return cover;
}

function makePage(document, options, index) {
  const paper = node(document, "article", "pb-print-page");
  paper.dataset.page = index;
  paper.setAttribute("aria-label", `Seite ${index}`);
  if (options.color === "grayscale") paper.classList.add("pb-print-grayscale");
  paper.style.setProperty("--pb-width", mm(options.width));
  paper.style.setProperty("--pb-height", mm(options.height));
  paper.style.setProperty("--pb-margins", ["top", "right", "bottom", "left"].map(side => mm(options.margins[side])).join(" "));
  paper.style.setProperty("--pb-scale", options.scale / 100);
  const frame = node(document, "div", "pb-print-frame");
  if (options.header && (index === 1 || options.repeatHeader)) frame.append(node(document, "header", "pb-print-header", options.header));
  const area = node(document, "div", "pb-print-content");
  frame.append(area);
  let counter;
  // Every printed page carries "Stand: TT.MM.JJJJ HH:MM" (small label pages have no room for it).
  const stand = options.height >= 90 && options.width >= 90;
  if (stand || options.footer || options.pageNumbers) {
    const footer = node(document, "footer", "pb-print-footer");
    if (stand) footer.append(node(document, "span", "pb-print-stand", options.stand));
    if (options.footer) footer.append(node(document, "span", "", options.footer));
    if (options.pageNumbers) {
      counter = node(document, "span", "pb-print-page-number", "Seite 000 / 000");
      footer.append(counter);
    }
    frame.append(footer);
  }
  paper.append(frame);
  return {paper, area, counter, used: false};
}

function columnWidth(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return `${value}%`;
  if (typeof value === "string" && /^\d+(?:\.\d+)?%$/u.test(value.trim())) return value.trim();
  return "";
}

function tableParts(document, columns, header, options) {
  const table = node(document, "table", "pb-print-table");
  const width = (options.width - options.margins.left - options.margins.right) / (options.scale / 100);
  table.style.setProperty("--pb-cell-padding", mm(Math.min(1.65, width / columns.length / 7)));
  const widths = node(document, "colgroup");
  for (const column of columns) {
    const col = node(document, "col");
    const width = columnWidth(column?.width);
    if (width) col.style.width = width;
    widths.append(col);
  }
  table.append(widths);
  if (header) {
    const row = node(document, "tr");
    for (const column of columns) {
      const cell = node(document, "th", "", typeof column === "string" ? column : column?.label);
      cell.scope = "col";
      if (column?.align === "right" || column?.align === "center") cell.style.textAlign = column.align;
      row.append(cell);
    }
    const head = node(document, "thead");
    head.append(row);
    table.append(head);
  }
  const body = node(document, "tbody");
  table.append(body);
  return {table, body};
}

function rowText(value) {
  if (value == null) return "";
  return typeof value === "object" ? String(value.text ?? "") : String(value);
}

function rowParts(document, columns, values, continued, rawValues) {
  const row = node(document, "tr", continued ? "pb-print-table-continuation" : "");
  const cells = columns.map((column, index) => {
    const literal = rawValues[index]?.literal === true;
    const cell = node(document, "td", "", literal ? null : values[index]);
    if (literal) {
      cell.dataset.localized = "";
      cell.textContent = values[index];
    }
    if (column?.align === "right" || column?.align === "center") cell.style.textAlign = column.align;
    return cell;
  });
  row.append(...cells);
  return {row, cells};
}

function biggestSlice(parts, apply, fits) {
  let low = 0;
  let high = parts.length;
  while (low < high) {
    const guess = Math.ceil((low + high) / 2);
    apply(parts.slice(0, guess).join(""));
    if (fits()) low = guess;
    else high = guess - 1;
  }
  if (low < parts.length && low > 8) {
    const wordEnd = parts.slice(0, low).findLastIndex(character => /\s/u.test(character));
    if (wordEnd >= low * .7) low = wordEnd + 1;
  }
  apply(parts.slice(0, low).join(""));
  return low;
}

function makeLabel(document, item, visual, size) {
  const label = node(document, "div", "pb-print-label");
  const width = numberSetting(item.widthMm ?? item.width, size?.width || 50, 5, 2000);
  const height = numberSetting(item.heightMm ?? item.height, size?.height || 30, 5, 2000);
  label.style.setProperty("--pb-label-width", mm(width));
  label.style.setProperty("--pb-label-height", mm(height));
  if (visual && item.showTitle !== true && !(item.lines?.length || item.caption)) {
    label.classList.add("pb-print-vector-label");
    label.setAttribute("aria-label", item.title || "Etikett");
    label.append(visual);
    return label;
  }
  if (item.title && item.showTitle !== false) label.append(node(document, "strong", "", item.title));
  for (const line of item.lines || []) label.append(node(document, "p", "", line));
  if (visual) label.append(visual);
  if (item.caption) label.append(node(document, "p", "", item.caption));
  return label;
}

function styleNode(document, css) {
  const style = node(document, "style", "", css);
  const nonce = document.querySelector('meta[name="print-style-nonce"]')?.content;
  if (nonce) style.nonce = nonce;
  return style;
}

const layoutError = () => Error("Der Inhalt passt nicht in den Druckbereich. Prüfe das Papierformat, die Seitenränder und die Skalierung.");

export async function renderPrintDocument(document, report = {}, input = {}) {
  const options = normalizePrintOptions(input);
  const {signal} = input;
  signal?.throwIfAborted();
  const logoSource = options.logo || report.logo;
  const [logo, sections] = await Promise.all([
    loadedImage(document, logoSource, "pb-print-logo"),
    Promise.all((report.sections || []).map(async section => {
      const [visual, labels] = await Promise.all([
        prepareVisual(document, section),
        Promise.all((section.labels || []).map(async item => ({item, visual: await prepareVisual(document, item)})))
      ]);
      return {section, visual, labels};
    }))
  ]);
  if (logoSource && !logo) throw Error("Das Logo konnte nicht geladen werden.");
  await document.fonts?.ready;
  signal?.throwIfAborted();
  const element = node(document, "div", "pb-print-document");
  element.append(styleNode(document, layoutStyles));
  const host = node(document, "div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {position: "fixed", left: "0", top: "0", visibility: "hidden", pointerEvents: "none"});
  host.append(element);
  document.body.append(host);

  const pages = [];
  let page;
  let sectionBox;
  let table;
  let labelBox;
  let sliceStarted = performance.now();
  function yieldToOutput() {
    signal?.throwIfAborted();
    if (performance.now()-sliceStarted < 10) return null;
    return new Promise(resolve=>setTimeout(resolve,0)).then(()=>{
      signal?.throwIfAborted();
      sliceStarted = performance.now();
    });
  }
  function newPage() {
    page = makePage(document, options, pages.length + 1);
    pages.push(page);
    element.append(page.paper);
    sectionBox = table = labelBox = null;
  }
  function nextPage() {
    if (!page.used) throw layoutError();
    newPage();
  }
  function fits(item) {
    const area = page.area.getBoundingClientRect();
    const placed = item.getBoundingClientRect();
    return placed.bottom <= area.bottom + .075 && placed.right <= area.right + .075;
  }
  function openSection(section) {
    if (!sectionBox) {
      sectionBox = node(document, "section", "pb-print-section");
      if (section.title) sectionBox.append(node(document, "h2", "pb-print-heading", section.title));
      page.area.append(sectionBox);
    }
    return sectionBox;
  }
  function removeEmptySection() {
    if (sectionBox && ![...sectionBox.children].some(child => child.localName !== "h2")) {
      sectionBox.remove();
      sectionBox = null;
    }
  }
  function placeStandalone(item) {
    page.area.append(item);
    if (!fits(item)) {
      item.remove();
      nextPage();
      page.area.append(item);
      if (!fits(item)) throw layoutError();
    }
    page.used = true;
  }
  function placeText(section, value, className = "") {
    let remaining = Array.from(value);
    while (remaining.length) {
      const paragraph = node(document, "p", className, remaining.join(""));
      openSection(section).append(paragraph);
      if (fits(paragraph)) {
        page.used = true;
        return;
      }
      const length = biggestSlice(remaining, text => { paragraph.textContent = text; }, () => fits(paragraph));
      if (length) {
        remaining = remaining.slice(length);
        page.used = true;
      } else {
        paragraph.remove();
        removeEmptySection();
      }
      nextPage();
    }
  }
  async function placeTable(section) {
    const {columns, rows} = section;
    let started = false;
    function openTable() {
      if (!table) {
        table = tableParts(document, columns, !started || options.repeatHeader, options);
        openSection(section).append(table.table);
      }
      return table.body;
    }
    function discardRow(row) {
      row.remove();
      if (!table.body.children.length) {
        table.table.remove();
        table = null;
      }
      removeEmptySection();
    }
    function fitsOnEmptyPage(row) {
      const sectionHeading = sectionBox.firstElementChild?.localName === "h2" ? sectionBox.firstElementChild : null;
      const sectionHeight = sectionHeading
        ? sectionHeading.getBoundingClientRect().height + parseFloat(document.defaultView.getComputedStyle(sectionBox).rowGap) * options.scale / 100
        : 0;
      const headers = (!started || options.repeatHeader) && table.table.tHead;
      const tableHeight = row.getBoundingClientRect().height + (headers ? headers.getBoundingClientRect().height : 0);
      return tableHeight + sectionHeight <= page.area.getBoundingClientRect().height;
    }
    for (const rawRow of rows) {
      const nextSlice = yieldToOutput();
      if (nextSlice) await nextSlice;
      const values = Array.isArray(rawRow) ? rawRow : rawRow?.cells || [];
      let remaining = columns.map((_, index) => Array.from(rowText(values[index])));
      let continuation = false;
      let triedFreshPage = false;
      for (;;) {
        const nextSlice = yieldToOutput();
        if (nextSlice) await nextSlice;
        const {row, cells} = rowParts(document, columns, remaining.map(text => text.join("")), continuation, values);
        openTable().append(row);
        if (fits(row)) {
          page.used = started = true;
          break;
        }
        if (page.used && !triedFreshPage && fitsOnEmptyPage(row)) {
          discardRow(row);
          nextPage();
          triedFreshPage = true;
          continue;
        }
        for (const cell of cells) cell.textContent = "";
        const counts = cells.map((cell, index) => biggestSlice(remaining[index], text => {
          cell.textContent = text;
        }, () => fits(row)));
        if (!counts.some(Boolean)) {
          discardRow(row);
          nextPage();
          triedFreshPage = true;
          continue;
        }
        page.used = started = true;
        remaining = remaining.map((parts, index) => parts.slice(counts[index]));
        if (remaining.every(parts => !parts.length)) break;
        continuation = triedFreshPage = true;
        nextPage();
      }
    }
  }
  function placeVisual(section, visual) {
    const figure = node(document, "figure", section.photo ? "pb-print-visual pb-print-photo" : "pb-print-visual");
    figure.append(visual);
    if (section.caption) {
      const caption = node(document, "figcaption", "", section.photo ? null : section.caption);
      if (section.photo) {
        caption.dataset.localized = "";
        caption.textContent = section.caption;
      }
      figure.append(caption);
    }
    openSection(section).append(figure);
    const roomLeft = () => page.area.getBoundingClientRect().bottom - figure.getBoundingClientRect().top - (figure.getBoundingClientRect().height - visual.getBoundingClientRect().height);
    // A little smaller below the heading is better than a page with nothing but the heading.
    if (!fits(figure) && page.used && !section.photo && roomLeft() > Math.min(visual.getBoundingClientRect().height, page.area.getBoundingClientRect().height) * .65) {
      visual.style.maxHeight = `${roomLeft() / (options.scale / 100) - .2}px`;
      if (!fits(figure)) visual.style.maxHeight = "";
    }
    if (!fits(figure) && page.used) {
      figure.remove();
      removeEmptySection();
      nextPage();
      openSection(section).append(figure);
    }
    if (!fits(figure)) {
      const available = roomLeft();
      if (available < 1) throw layoutError();
      visual.style.maxHeight = `${available / (options.scale / 100) - .2}px`;
      if (!fits(figure)) throw layoutError();
    }
    page.used = true;
  }
  function placeLabel(section, item, visual) {
    const label = makeLabel(document, item, visual, section.labelSize);
    function append() {
      if (!labelBox) {
        labelBox = node(document, "div", "pb-print-labels");
        openSection(section).append(labelBox);
      }
      labelBox.append(label);
    }
    append();
    if (!fits(label)) {
      label.remove();
      if (!labelBox.children.length) {
        labelBox.remove();
        labelBox = null;
      }
      removeEmptySection();
      nextPage();
      append();
      if (!fits(label)) throw layoutError();
    }
    if (label.scrollHeight > label.clientHeight + 1) throw layoutError();
    page.used = true;
  }

  try {
    newPage();
    const cover = makeCover(document, options, report, logo);
    if (cover) placeStandalone(cover);
    for (const {section, visual, labels} of sections) {
      sectionBox = table = labelBox = null;
      for (const paragraph of Array.isArray(section.text) ? section.text : [section.text]) {
        if (paragraph != null && paragraph !== "") placeText(section, String(paragraph));
      }
      if (visual) placeVisual(section, visual);
      else if (section.image || section.graphic || section.svg) throw Error("Die Druckgrafik konnte nicht geladen werden.");
      if (section.columns?.length && section.rows?.length) await placeTable(section);
      for (const {item, visual: labelVisual} of labels) {
        const nextSlice = yieldToOutput();
        if (nextSlice) await nextSlice;
        if (!labelVisual && (item.image || item.graphic || item.svg)) throw Error("Die Etikettengrafik konnte nicht geladen werden.");
        placeLabel(section, item, labelVisual);
      }
    }
    if (options.signature) {
      const signature = node(document, "div", "pb-print-signature");
      signature.append(node(document, "span", "", options.signature === true ? "Datum, Unterschrift" : options.signature));
      placeStandalone(signature);
    }
    for (const [index, item] of pages.entries()) {
      if (item.counter) item.counter.textContent = localize(`Seite ${index + 1} / ${pages.length}`);
    }
    return {element, pages: pages.map(item => item.paper), options};
  } finally {
    host.remove();
  }
}

function outputStyles(options) {
  return `${layoutStyles}
@page pb-output { size:${mm(options.width)} ${mm(options.height)}; margin:0; }
@media print {
  html:has(body.pb-printing), body.pb-printing { display:block !important; color-scheme:light; margin:0 !important; padding:0 !important; width:auto !important; height:auto !important; min-width:0 !important; min-height:0 !important; overflow:visible !important; background:white !important; }
  body.pb-printing > :not(.pb-print-output) { display:none !important; }
  body.pb-printing > .pb-print-output { display:block !important; margin:0; padding:0; background:white; }
  .pb-print-leaf { page:pb-output; break-after:page; break-inside:avoid; width:${mm(options.width)}; height:calc(${mm(options.height)} - .25mm); }
  .pb-print-leaf:last-child { break-after:auto; }
}
`;
}

export function createPrintOutput(document, result, pageNumbers) {
  const output = node(document, "main", "pb-print-output");
  output.append(styleNode(document, outputStyles(result.options)));
  if (Array.isArray(pageNumbers) && !pageNumbers.length) throw Error("Wähle mindestens eine Druckseite aus.");
  const selected = pageNumbers == null ? result.pages.map((_, index) => index + 1)
    : Array.isArray(pageNumbers) ? parsePageRange(pageNumbers.join(","), result.pages.length)
      : parsePageRange(pageNumbers, result.pages.length);
  for (const number of selected) {
    const leaf = node(document, "div", "pb-print-leaf");
    leaf.append(document.importNode(result.pages[number - 1], true));
    output.append(leaf);
  }
  localizeTree(output);
  return output;
}

export function printOutputHtml(result, pageNumbers) {
  const output = createPrintOutput(result.element.ownerDocument, result, pageNumbers);
  return `<!doctype html><html lang="${uiLanguage}"><head><meta charset="utf-8"><title>PGB Light</title></head><body class="pb-printing">${output.outerHTML}</body></html>`;
}
