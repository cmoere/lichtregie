import {uiLocale} from "./i18n.mjs";
export const labelSizes = [[25,15], [30,20], [40,25], [50,30], [62,29]];
export const labelTypes = {
  text: "Text", field: "Datenfeld", logo: "Organisationslogo", qr: "QR-Code", barcode: "Code 128", line: "Linie", frame: "Rahmen"
};
export const labelFields = {
  label: "Sichtbare Kennung", inventory: "Inventarnummer", id: "Interne ID", name: "Bezeichnung", model: "Hersteller und Modell",
  maker: "Hersteller", product: "Modell", serial: "Seriennummer", department: "Fachbereich", location: "Standort / Behälter",
  logical: "Logisches Gerät", dmx: "DMX-Adresse", mode: "DMX-Modus", signal: "Signalart", length: "Kabellänge",
  endA: "Kabelende A", endB: "Kabelende B", lastCheck: "Letzte Wartung / Prüfung", nextCheck: "Nächster Termin",
  planCable: "Kabel im Plan", start: "Start im Plan", target: "Ziel im Plan", laid: "Verlegung im Plan"
};
export const assetTypes = {device: "Geräte", cable: "Kabel", location: "Standorte", case: "Behälter", consumable: "Verbrauchsmaterial"};
export const labelTemplates = {
  inventory: "Inventar", fixture: "Gerätekennung / DMX", cable: "Kabel", cableA: "Kabelende A", cableB: "Kabelende B", cablePlan: "Kabel im Plan (Start und Ziel)",
  accessory: "Zubehör / Akku / Netzteil", infrastructure: "Infrastruktur / Anschluss", location: "Standort / Lager / Case",
  maintenance: "Wartung / Prüfung", blank: "Leer"
};

const dimension = (value, fallback) => bounded(value, fallback, 5, 300);
const round = value => Math.round(value * 1000) / 1000;
const hex = value => /^#[0-9a-f]{6}$/i.test(value ?? "") ? value : "#101010";
const string = (value, limit = 100) => typeof value === "string" ? value.slice(0, limit) : "";
function bounded(value, fallback, minimum, maximum) {
  return round(Math.max(minimum, Math.min(maximum, typeof value === "number" && Number.isFinite(value) ? value : fallback)));
}

export function constrainElement(object, {width, height}) {
  const w = bounded(object.w, 10, 0.5, width);
  const h = object.type === "qr" ? Math.min(w, height) : bounded(object.h, 5, 0.5, height);
  const adjustedWidth = object.type === "qr" ? h : w;
  return {...object, w: adjustedWidth, h,
    x: bounded(object.x, 0, 0, width - adjustedWidth), y: bounded(object.y, 0, 0, height - h)};
}

export function normalizeLayout(value) {
  const layout = {width: dimension(value?.width, 50), height: dimension(value?.height, 30),
    objects: [], background: /^#[0-9a-f]{6}$/i.test(value?.background ?? "") ? value.background : "#ffffff"};
  if (!Array.isArray(value?.objects)) return layout;
  const ids = new Set();
  for (const object of value.objects.slice(0, 40)) {
    if (!object || !Object.hasOwn(labelTypes, object.type) || !/^[\w-]{1,60}$/.test(object.id ?? "") || ids.has(object.id)) continue;
    ids.add(object.id);
    layout.objects.push(constrainElement({id: object.id, type: object.type, x: object.x, y: object.y, w: object.w, h: object.h,
      text: string(object.text, 320), prefix: string(object.prefix, 60), field: Object.hasOwn(labelFields, object.field) ? object.field : "label",
      color: hex(object.color), fontSize: bounded(object.fontSize, 3.2, 0.75, 100), bold: object.bold === true,
      align: ["left", "center", "right"].includes(object.align) ? object.align : "left", stroke: bounded(object.stroke, 0.3, 0.08, 12),
      diagonal: ["horizontal", "vertical", "descending", "ascending"].includes(object.diagonal) ? object.diagonal : "horizontal",
      humanReadable: object.humanReadable !== false, customData: object.customData === true}, layout));
  }
  return layout;
}

export function resizeLayout(layout, width, height) {
  width = dimension(width, layout.width);
  height = dimension(height, layout.height);
  const x = width / layout.width;
  const y = height / layout.height;
  const factor = Math.min(x, y);
  return normalizeLayout({width, height, background: layout.background, objects: layout.objects.map(object => ({...object,
    x: object.x * x, y: object.y * y, w: object.w * (object.type === "qr" ? factor : x), h: object.h * y,
    fontSize: object.fontSize * factor, stroke: object.stroke * factor}))});
}

export function createLabelLayout(template = "inventory", width = 50, height = 30) {
  const items = [];
  const add = (type, x, y, w, h, options = {}) => items.push({id: `default-${items.length + 1}`, type, x, y, w, h, ...options});
  const data = (field, x, y, w, h, fontSize, options) => add("field", x, y, w, h, {field, fontSize, ...options});
  const name = () => data("label", 2, 3, 46, 9.5, 8, {bold: true});
  const line = y => add("line", 2, y, 46, 0.5, {stroke: 0.36});
  switch (template) {
    case "fixture":
      data("label", 2, 3, 28, 12, 10, {bold: true});
      data("dmx", 30, 7, 18, 5, 3.7, {align: "right", bold: true});
      line(15);
      data("name", 2, 17, 46, 4.5, 3.6);
      data("location", 2, 23, 46, 4.5, 3.4);
      break;
    case "cable":
    case "cableA":
    case "cableB":
      data("label", 2, 3, 29, 8, 6, {bold: true});
      add("qr", 34, 3, 14, 14);
      data("signal", 2, 12, 29, 4.3, 3.4);
      line(18);
      data(template === "cable" ? "length" : template === "cableA" ? "endA" : "endB", 2, 20, 46, 6, 4,
        {prefix: template === "cable" ? "" : template === "cableA" ? "A · " : "B · "});
      break;
    case "cablePlan":
      data("label", 2, 2.5, 30, 7.5, 6, {bold: true});
      data("planCable", 2, 11, 14, 5, 4.2, {bold: true});
      data("length", 17, 11, 15, 5, 3.8);
      add("qr", 34, 2, 14, 14);
      line(17.4);
      data("start", 2, 19, 46, 4.8, 3.8, {prefix: "Von: "});
      data("target", 2, 24.2, 46, 4.8, 3.8, {prefix: "Nach: ", bold: true});
      break;
    case "accessory":
    case "infrastructure":
    case "location":
      name();
      line(14);
      data("name", 2, 16, 46, 5, 4, {bold: true});
      data(template === "accessory" ? "inventory" : "location", 2, 23, 46, 4.5, 3.5);
      break;
    case "maintenance":
      data("label", 2, 3, 46, 7, 6, {bold: true});
      line(12);
      data("lastCheck", 2, 15, 46, 5, 3.5, {prefix: "Zuletzt: "});
      data("nextCheck", 2, 22, 46, 5, 3.5, {prefix: "Fällig: "});
      break;
    case "blank":
      break;
    default:
      data("label", 2, 3, 28, 8, 6.7, {bold: true});
      data("inventory", 2, 12, 28, 5, 4);
      add("qr", 34, 3, 14, 14);
      line(19);
      data("name", 2, 21, 46, 5.5, 4);
  }
  return resizeLayout(normalizeLayout({width: 50, height: 30, objects: items}), width, height);
}

const formatDecimal = new Intl.NumberFormat(uiLocale, {maximumFractionDigits: 3});
const deDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? value.split("-").reverse().join(".") : "";
const labelLookup = rows => new Map(rows?.map(row => [row.id, row]));
export function inventoryLabelRows(input, fixtures = [], planCables = new Map()) {
  const snapshot = Array.isArray(input) ? {assets: input} : input;
  const assets = labelLookup(snapshot?.assets);
  const byFixtureId = labelLookup(fixtures);
  const activeLinks = new Map(snapshot?.links?.filter(link => link.installation === "active").map(link => [link.asset, link]));
  const cableEnds = new Map();
  const ports = labelLookup(snapshot?.ports);
  const gender = {male:"männlich", female:"weiblich"};
  const endTitle = port => [port?.name, port?.connector, gender[port?.gender]].filter(Boolean).join(" · ");
  for (const connection of snapshot?.connections ?? []) {
    if (connection.installation !== "active") continue;
    cableEnds.set(connection.cable,{A:endTitle(ports.get(connection.cable_a)), B:endTitle(ports.get(connection.cable_b))});
  }
  for (const port of snapshot?.ports ?? []) {
    const name = port.name?.toUpperCase().replace(/^ENDE[\s-]*/, "");
    if (["A", "B"].includes(name)) {
      const ends = cableEnds.get(port.asset) ?? {};
      ends[name] ||= endTitle(port);
      cableEnds.set(port.asset, ends);
    }
  }
  const lastChecks = new Map();
  const dueChecks = new Map();
  for (const entry of snapshot?.operations?.maintenance ?? []) {
    if (!lastChecks.has(entry.asset) || lastChecks.get(entry.asset) < entry.performed) lastChecks.set(entry.asset, entry.performed);
  }
  for (const entry of snapshot?.operations?.due ?? []) {
    if (!dueChecks.has(entry.asset) || dueChecks.get(entry.asset) > entry.next_due) dueChecks.set(entry.asset, entry.next_due);
  }
  return [...assets.values()].map(item => {
    const {name, maker, model, serial, department, signal, meters} = item.data ?? {};
    const link = activeLinks.get(item.id);
    const fixture = byFixtureId.get(link?.logical);
    const dmx = /^U\d+:\d+$/.test(fixture?.address ?? "") ? fixture.address : Number.isInteger(fixture?.start) ?
      `U${String(fixture.universe ?? 1).padStart(2, "0")}:${String(fixture.start).padStart(3, "0")}` : "";
    const place = assets.get(item.place);
    return {id: item.id, kind: item.kind, status: item.status, title: [item.label, name].filter(Boolean).join(" · "), fields: {
      label: item.label, inventory: item.inventory, id: item.id, name, model: [maker, model].filter(Boolean).join(" "),
      maker, product: model, serial, department, location: [place?.label, place?.data?.name].filter(Boolean).join(" · "),
      logical: fixture?.name, dmx, mode: link?.mode || fixture?.mode || fixture?.profileRef?.modeId, signal,
      length: Number.isFinite(meters) ? `${formatDecimal.format(meters)} m` : "", endA: cableEnds.get(item.id)?.A,
      endB: cableEnds.get(item.id)?.B, lastCheck: deDate(lastChecks.get(item.id)), nextCheck: deDate(dueChecks.get(item.id)), ...planCables.get(item.id)}};
  }).sort((a, b) => a.title.localeCompare(b.title, "de", {numeric: true}));
}

// ISO/IEC 15417 symbol widths. Each character uses six alternating runs except the stop symbol.
const code128 = `212222 222122 222221 121223 121322 131222 122213 122312 132212 221213
221312 231212 112232 122132 122231 113222 123122 123221 223211 221132
221231 213212 223112 312131 311222 321122 321221 312212 322112 322211
212123 212321 232121 111323 131123 131321 112313 132113 132311 211313
231113 231311 112133 112331 132131 113123 113321 133121 313121 211331
231131 213113 213311 213131 311123 311321 331121 312113 312311 332111
314111 221411 431111 111224 111422 121124 121421 141122 141221 112214
112412 122114 122411 142112 142211 241211 221114 413111 241112 134111
111242 121142 121241 114212 124112 124211 411212 421112 421211 212141
214121 412121 111143 111341 131141 114113 114311 411113 411311 113141
114131 311141 411131 211412 211214 211232 2331112`.split(/\s+/);

export function encodeCode128(value) {
  if (!/^[\x20-\x7e]{1,80}$/.test(value ?? "")) throw new Error("Code 128 benötigt 1 bis 80 druckbare ASCII-Zeichen.");
  const codes = [104, ...Array.from(value, char => char.charCodeAt(0) - 32)];
  const checksum = codes.reduce((sum, code, index) => sum + code * (index || 1), 0) % 103;
  codes.push(checksum, 106);
  const bars = [];
  let position = 10;
  for (const code of codes) {
    for (const [index, run] of Array.from(code128[code], Number).entries()) {
      if (index % 2 === 0) bars.push({position, width: run});
      position += run;
    }
  }
  return {codes, bars, units: position + 10};
}

const escapeXml = value => String(value ?? "").toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
  .replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"}[char]));
export const rasterDataUrl = value => typeof value === "string" && /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
const num = value => String(round(value));
const rect = (x, y, w, h, rest = "") => `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${rest}/>`;
const line = (x1, y1, x2, y2, rest) => `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}"${rest}/>`;
const textSvg = (x, baseline, size, anchor, color, bold, text) =>
  `<text x="${num(x)}" y="${num(baseline)}" font-family="Arial,sans-serif" font-size="${num(size)}" text-anchor="${anchor}"${bold ? ' font-weight="700"' : ""} fill="${color}">${escapeXml(text)}</text>`;
const svgRoot = ({width,height,background = "#ffffff"}, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}mm" height="${num(height)}mm" viewBox="0 0 ${num(width)} ${num(height)}">${rect(0, 0, width, height, ` fill="${background}"`)}${body}</svg>`;

function renderQr(qr, object) {
  if (Number.isInteger(qr?.size) && qr.size >= 21 && qr.size <= 177 && Array.isArray(qr.modules) && qr.modules.length === qr.size ** 2) {
    let path = "";
    for (let y = 0; y < qr.size; y += 1) {
      for (let x = 0; x < qr.size;) {
        if (qr.modules[y * qr.size + x] !== 1) { x += 1; continue; }
        const start = x;
        do { x += 1; } while (x < qr.size && qr.modules[y * qr.size + x] === 1);
        path += `M${start + 4} ${y + 4}h${x - start}v1h-${x - start}z`;
      }
    }
    if (!path) throw new Error("Der QR-Code enthält keine gültige Matrix.");
    const units = qr.size + 8;
    return {art: `<g transform="scale(${object.w / units})">${rect(0,0,units,units,' fill="#ffffff"')}<path fill="#000000" shape-rendering="crispEdges" d="${path}"/></g>`, units};
  }
  if (rasterDataUrl(qr?.image)) return {art: `<image href="${qr.image}" width="${object.w}" height="${object.h}"/>`, units: 0};
  throw new Error("Der QR-Code konnte nicht geladen werden.");
}

function renderText(object, value, measure, warnings) {
  if (!value) return "";
  const {w,h,color,align,bold,fontSize} = object;
  const lines = String(value).split(/\r?\n/);
  const widthAtOneMillimeter = measure ? Math.max(...lines.map(row => measure(row,bold))) : 0;
  const size = Math.min(fontSize, h / (1.14 * lines.length), widthAtOneMillimeter > 0 ? w / widthAtOneMillimeter : Infinity);
  if (size < 2) warnings.add("Mindestens ein Text ist kleiner als 2 mm. Lesbarkeit im Testdruck prüfen.");
  const x = {left: 0, center: w * 0.5, right: w}[align];
  const anchor = {left: "start", center: "middle", right: "end"}[align];
  return lines.map((row, index) => textSvg(x, size * (0.9 + 1.14 * index), size, anchor, color, bold, row)).join("");
}

function luminance(color) {
  const channels = [1,3,5].map(offset => Number.parseInt(color.slice(offset,offset+2),16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function labelUsesData(layout) {
  return layout.objects.some(object => object.type === "qr" || object.type === "field" || object.type === "barcode" && !object.customData);
}

export function renderLabel(layout, {row, qr, logo, measure, preview = false} = {}) {
  const warnings = new Set();
  const clips = [];
  const body = layout.objects.map((object, index) => {
    const {type, x, y, w, h, color, stroke} = object;
    let art = "";
    if (type === "text") art = renderText(object, object.text, measure, warnings);
    if (type === "field") {
      const value = row?.fields[object.field];
      if (!value && row) warnings.add(`${labelFields[object.field]} fehlt.`);
      art = renderText(object, value ? object.prefix + value : "", measure, warnings);
    }
    if (art && (type === "text" || type === "field")) {
      const levels = [luminance(color),luminance(layout.background)];
      const contrast = (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
      if (contrast < 4.5) warnings.add("Text und Hintergrund haben wenig Kontrast.");
    }
    if (type === "logo" && rasterDataUrl(logo)) art = `<image href="${logo}" width="${w}" height="${h}"/>`;
    if (type === "qr" && (!preview || qr)) {
      const rendered = renderQr(qr, object);
      if (rendered.units ? w / rendered.units < 0.32 : w < 13) warnings.add("QR-Code sehr klein. Testdruck scannen.");
      art = rendered.art;
    }
    const barcode = type === "barcode" && (object.customData ? object.text : row?.fields[object.field]);
    if (barcode) {
      let encoded;
      try { encoded = encodeCode128(barcode); }
      catch (error) {
        if (!preview) throw error;
        warnings.add(error.message);
        return "";
      }
      const scale = w / encoded.units;
      const size = object.humanReadable ? Math.min(2.5, h * 0.22, w / (barcode.length * 0.7)) : 0;
      const barHeight = h - size * 1.3;
      if (scale < 0.19 || barHeight < 5) warnings.add("Code 128 sehr klein. Testdruck scannen.");
      art = rect(0,0,w,h,' fill="#ffffff"') + `<g fill="#000000" shape-rendering="crispEdges">${encoded.bars.map(({position,width}) =>
        rect(position * scale, 0, width * scale, barHeight)).join("")}</g>`;
      if (size) art += textSvg(w / 2, h - size * 0.15, size, "middle", "#000000", false, barcode);
    } else if (type === "barcode" && !preview) throw new Error("Für Code 128 fehlt der Inhalt.");
    const inset = Math.min(stroke, w, h) / 2;
    const pen = ` stroke="${color}" stroke-width="${num(inset * 2)}"`;
    if (type === "frame") art = rect(inset,inset,w - inset * 2,h - inset * 2, ` fill="none"${pen}`);
    if (type === "line") {
      const coords = {
        horizontal: [0,h / 2,w,h / 2], vertical: [w / 2,0,w / 2,h],
        descending: [inset,inset,w - inset,h - inset], ascending: [inset,h - inset,w - inset,inset]
      }[object.diagonal];
      art = line(...coords, pen);
    }
    if (!art) return "";
    const text = type === "field" || type === "text";
    const clip = `label-text-${index}`;
    if (text) clips.push(`<clipPath id="${clip}">${rect(0,0,w,h)}</clipPath>`);
    return `<g transform="translate(${x} ${y})"${text ? ` clip-path="url(#${clip})"` : ""}>${art}</g>`;
  }).join("");
  const title = row?.fields.inventory || row?.fields.label || "Etikett";
  return {title, svg: svgRoot(layout,(clips.length ? `<defs>${clips.join("")}</defs>` : "") + body),
    widthMm: layout.width, heightMm: layout.height, warnings: [...warnings]};
}

export function createCalibrationLabel() {
  const title = "Kalibrieretikett";
  const pen = ' stroke="#000000" stroke-width="0.34"';
  const body = textSvg(25, 8, 3.4, "middle", "#000000", true, title) +
    line(10,15,40,15,pen) + line(10,12.5,10,17.5,pen) + line(40,12.5,40,17.5,pen) +
    textSvg(25, 23, 3.2, "middle", "#000000", false, "30 mm · Maßstab 100 %");
  return {title, widthMm: 50, heightMm: 30, svg: svgRoot({width: 50, height: 30},body)};
}
