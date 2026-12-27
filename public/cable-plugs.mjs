// Connectors of the cable plan: which ones exist for a kind of cable, and a small drawing of the
// face of each one, so that they can be recognised without knowing the name. Own simple drawings.
const svgNS = "http://www.w3.org/2000/svg";
const ring = (count, radius, size, start = -90, tone = "pin") => Array.from({length: count}, (_, index) => { const angle = (start + index * 360 / count) * Math.PI / 180; return ["c", 16 + Math.cos(angle) * radius, 16 + Math.sin(angle) * radius, size, tone]; });
const round = (tone = "body", radius = 13) => ["c", 16, 16, radius, tone];
const nut = [["p", "M9 3.9h14L30 16l-7 12.1H9L2 16z", "body"], ["c", 16, 16, 9.5, "inner"]];
const cee = (tone, count, size) => [round(tone), ["c", 16, 16, 9.8, "inner"], ...ring(count, 6.6, 1.5, 90), ["r", 14.4, 27, 3.2, 3.4, 1, tone], ...(size ? [["t", 16, 18.6, size]] : [])];
const lan = (x, y, scale) => [["r", x, y, 16 * scale, 13 * scale, 1.2, "inner"], ["r", x + 5 * scale, y + 13 * scale - .4, 6 * scale, 3 * scale, .6, "inner"], ...Array.from({length: 8}, (_, index) => ["r", x + (1.6 + index * 1.7) * scale, y + 1.4 * scale, 1 * scale, 5 * scale, 0, "pin"])];
const jack = size => [["r", 2, 16 - size * 1.5, 9, size * 3, 1.5, "body"], ["r", 11, 16 - size, 11, size * 2, 0, "pin"], ["r", 14, 16 - size, 1.4, size * 2, 0, "gap"], ["r", 18, 16 - size, 1.4, size * 2, 0, "gap"], ["p", `M22 ${16 - size}h3l4 ${size}l-4 ${size}h-3z`, "pin"]];

const plug = (label, types, shape) => Object.freeze({label, types, shape});
export const cablePlugs = Object.freeze({
  xlr3: plug("XLR 3-polig", ["dmx", "audio"], [round(), ["c", 16, 16, 10.4, "inner"], ["r", 14.6, 3.4, 2.8, 3.4, .6, "gap"], ["c", 11, 13, 1.9, "pin"], ["c", 21, 13, 1.9, "pin"], ["c", 16, 21.4, 1.9, "pin"]]),
  xlr5: plug("XLR 5-polig", ["dmx"], [round(), ["c", 16, 16, 10.4, "inner"], ["r", 14.6, 3.4, 2.8, 3.4, .6, "gap"], ...ring(5, 6.2, 1.6, 126)]),
  dmxIp: plug("DMX-Schraubstecker (Outdoor, IP65)", ["dmx"], [...nut, ...ring(3, 4.4, 1.7, 90)]),
  schuko: plug("Schuko", ["power"], [round(), ["c", 16, 16, 10.6, "inner"], ["c", 11, 16, 2.1, "pin"], ["c", 21, 16, 2.1, "pin"], ["r", 14, 4.4, 4, 3.4, .5, "pin"], ["r", 14, 24.2, 4, 3.4, .5, "pin"]]),
  euro: plug("Eurostecker (flach)", ["power"], [["p", "M8 10h16l5 6-5 6H8l-5-6z", "body"], ["c", 11, 16, 1.9, "pin"], ["c", 21, 16, 1.9, "pin"]]),
  iec: plug("Kaltgerätestecker (IEC C13)", ["power"], [["p", "M4 8h24v10l-5 6H9l-5-6z", "body"], ["r", 8.4, 12, 2.6, 6, .4, "gap"], ["r", 21, 12, 2.6, 6, .4, "gap"], ["r", 14.7, 15, 2.6, 6, .4, "gap"]]),
  iec14: plug("Kaltgerätestecker Ausgang (IEC C14)", ["power"], [["p", "M4 8h24v10l-5 6H9l-5-6z", "body"], ["p", "M6.6 10.6h18.8v6.4l-3.6 4.4H10.2L6.6 17z", "inner"], ["r", 9.6, 12.4, 1.8, 5, .3, "pin"], ["r", 20.6, 12.4, 1.8, 5, .3, "pin"], ["r", 15.1, 14.6, 1.8, 5, .3, "pin"]]),
  iec8: plug("Eurobuchse (IEC C7)", ["power"], [["p", "M10 10a6 6 0 1 0 0 12c3 0 3-1.4 6-1.4s3 1.4 6 1.4a6 6 0 1 0 0-12c-3 0-3 1.4-6 1.4s-3-1.4-6-1.4z", "body"], ["c", 10, 16, 2, "gap"], ["c", 22, 16, 2, "gap"]]),
  powerconIn: plug("powerCON blau (Eingang)", ["power"], [round(), ["c", 16, 16, 10, "blue"], ["c", 16, 16, 4.6, "inner"], ["r", 14.8, 4.6, 2.4, 4.6, .5, "gap"], ["r", 22.6, 14.8, 4.6, 2.4, .5, "gap"], ["r", 4.8, 14.8, 4.6, 2.4, .5, "gap"]]),
  powerconOut: plug("powerCON grau (Ausgang)", ["power"], [round(), ["c", 16, 16, 10, "grey"], ["c", 16, 16, 4.6, "inner"], ["r", 14.8, 4.6, 2.4, 4.6, .5, "gap"], ["r", 22.6, 14.8, 4.6, 2.4, .5, "gap"], ["r", 4.8, 14.8, 4.6, 2.4, .5, "gap"]]),
  true1: plug("powerCON TRUE1", ["power"], [round("yellow"), ["c", 16, 16, 10, "body"], ["c", 16, 16, 6.8, "inner"], ...ring(3, 4, 1.5, 90), ["r", 13, 1.6, 6, 4, 1, "yellow"]]),
  powerIp: plug("Strom-Schraubstecker (Outdoor, IP65)", ["power"], [...nut, ["r", 11, 12, 2.2, 5.4, .4, "pin"], ["r", 18.8, 12, 2.2, 5.4, .4, "pin"], ["r", 14.9, 16.4, 2.2, 5.4, .4, "pin"]]),
  ceeBlue: plug("CEE blau 230 V 16 A", ["power"], cee("blue", 3)),
  cee16: plug("CEE rot 16 A", ["power"], cee("red", 5, "16")), cee32: plug("CEE rot 32 A", ["power"], cee("red", 5, "32")), cee63: plug("CEE rot 63 A", ["power"], cee("red", 5, "63")),
  socapex: plug("Socapex 19-polig", ["power"], [round(), ["c", 16, 16, 11, "inner"], ...ring(12, 8.6, 1.1), ...ring(6, 4.6, 1.1), ["c", 16, 16, 1.1, "pin"]]),
  rj45: plug("RJ45 (Netzwerk)", ["network", "dmx", "video"], [["r", 4, 5, 24, 22, 2.5, "body"], ...lan(8, 8, 1)]),
  ethercon: plug("etherCON", ["network", "dmx", "video"], [round(), ...lan(10, 10.2, .75)]),
  fiber: plug("Glasfaser LC", ["network", "video"], [["r", 4, 9, 11, 14, 1.5, "body"], ["r", 17, 9, 11, 14, 1.5, "body"], ["c", 9.5, 17, 2.2, "blue"], ["c", 22.5, 17, 2.2, "blue"]]),
  jack63: plug("Klinke 6,3 mm", ["audio"], jack(3.4)), jack35: plug("Klinke 3,5 mm", ["audio"], jack(2)),
  cinch: plug("Cinch", ["audio", "video"], [["c", 16, 16, 11, "red"], ["c", 16, 16, 7.6, "inner"], ["c", 16, 16, 2.6, "pin"]]),
  speakon: plug("speakON", ["audio"], [round("body"), ["c", 16, 16, 10, "blue"], ["c", 16, 16, 6, "inner"], ...ring(4, 8, 1.2, 45), ["c", 16, 16, 2, "body"]]),
  multicore: plug("Multicore", ["audio"], [["r", 2, 7, 28, 18, 2.5, "body"], ...[0, 1, 2].flatMap(line => Array.from({length: 7}, (_, index) => ["c", 5.8 + index * 3.4, 11.4 + line * 4.6, 1.1, "pin"]))]),
  hdmi: plug("HDMI", ["video"], [["p", "M4 10h24v6.6L24.6 22H7.4L4 16.6z", "body"], ["p", "M6.4 12.4h19.2v3.4l-2.2 3.6H8.6l-2.2-3.6z", "inner"], ["r", 9, 14.4, 14, 1.8, 0, "pin"]]),
  displayport: plug("DisplayPort", ["video"], [["p", "M4 10h24v12H8.4L4 17.8z", "body"], ["p", "M6.4 12.4h19.2v7.2H9.4L6.4 16.8z", "inner"], ["r", 9.6, 14.8, 14, 1.8, 0, "pin"]]),
  sdi: plug("BNC / SDI", ["video"], [["r", 1.6, 14, 4, 4, 1, "body"], ["r", 26.4, 14, 4, 4, 1, "body"], ["c", 16, 16, 11.4, "body"], ["c", 16, 16, 7.6, "inner"], ["c", 16, 16, 1.7, "pin"]]),
  vga: plug("VGA", ["video"], [["p", "M5.4 9h21.2a3 3 0 0 1 3 3.6l-1.5 8a3 3 0 0 1-3 2.4H6.9a3 3 0 0 1-3-2.4l-1.5-8a3 3 0 0 1 3-3.6z", "body"], ...[0, 1, 2].flatMap(line => Array.from({length: 5}, (_, index) => ["c", 8.4 + index * 3.8, 12.4 + line * 3.6, 1.1, "pin"]))]),
  usbA: plug("USB-A", ["usb"], [["r", 3, 9.5, 26, 13, 1.2, "body"], ["r", 5.2, 11.8, 21.6, 8.4, .5, "inner"], ["r", 5.2, 11.8, 21.6, 3.6, 0, "blue"]]),
  usbB: plug("USB-B", ["usb"], [["p", "M9.5 5h13l4.5 4.5V27H5V9.5z", "body"], ["r", 9, 11, 14, 12, .8, "inner"], ["r", 12, 14, 8, 6, .5, "pin"]]),
  usbC: plug("USB-C", ["usb", "video"], [["r", 3.4, 10.6, 25.2, 10.8, 5.4, "body"], ["r", 6, 13, 20, 6, 3, "inner"], ["r", 9.6, 15, 12.8, 2, .8, "pin"]]),
  usbMicro: plug("Micro-USB", ["usb"], [["p", "M6 12h20v4l-3 4.6H9L6 16z", "body"], ["r", 10.4, 14, 11.2, 2, 0, "pin"]]),
  terminal: plug("Klemme (fest verdrahtet)", ["power", "dmx", "audio", "network", "usb", "video"], [["r", 3, 7, 26, 18, 2, "body"], ...[8.4, 16, 23.6].flatMap(x => [["c", x, 13.4, 2.8, "pin"], ["r", x - 2, 12.8, 4, 1.2, 0, "gap"], ["r", x - 1.8, 18.8, 3.6, 4, .4, "gap"]])]),
  open: plug("Offene Kabelenden", ["power", "dmx", "audio", "network", "usb", "video"], [["r", 2, 11, 11, 10, 2, "body"], ["p", "M13 13.4c5 0 5-6 10-6h2", "wire-a"], ["p", "M13 16h13", "wire-b"], ["p", "M13 18.6c5 0 5 6 10 6h2", "wire-c"], ["r", 25, 6.4, 4, 2, 0, "pin"], ["r", 26, 15, 4, 2, 0, "pin"], ["r", 25, 23.6, 4, 2, 0, "pin"]])
});
export const plugsFor = type => Object.keys(cablePlugs).filter(id => type === "other" || cablePlugs[id].types.includes(type));
export const plugLabel = id => cablePlugs[id]?.label ?? "";
const byLabel = new Map(Object.entries(cablePlugs).map(([id, {label}]) => [label.toLowerCase(), id]));
/** Reads a written connector ("powerCON TRUE1", "3-pin XLR IP65", "KALTGERÄT"); null when it is not clear. */
export function plugFromText(value, direction = "") {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return null;
  if (byLabel.has(text)) return byLabel.get(text);
  if (/true\s?1/.test(text)) return "true1";
  if (/power\s?con|power twist/.test(text)) return /32/.test(text) ? null : /grau|grey|gray/.test(text) || direction === "out" && !/blau|blue/.test(text) ? "powerconOut" : /blau|blue/.test(text) || direction === "in" ? "powerconIn" : null;
  if (/schuko/.test(text)) return "schuko";
  if (/c19|c20/.test(text)) return null;
  if (/\bc14\b/.test(text)) return "iec14";
  if (/\bc7\b|\bc8\b/.test(text)) return "iec8";
  if (/\bc13\b|kaltger|^iec$/.test(text)) return direction === "out" ? "iec14" : "iec";
  if (/^euro(stecker)?$/.test(text)) return "euro";
  if (/cee/.test(text)) return /blau|blue|230/.test(text) ? "ceeBlue" : /63/.test(text) ? "cee63" : /32/.test(text) ? "cee32" : /16/.test(text) ? "cee16" : null;
  if (/socapex/.test(text)) return "socapex";
  if (/ethercon/.test(text)) return "ethercon";
  if (/rj\s?-?45/.test(text)) return "rj45";
  if (/(^|\D)5\s?-?\s?(pin|pol)|xlr\s?-?5/.test(text)) return "xlr5";
  if (/(^|\D)3\s?-?\s?(pin|pol)|xlr\s?-?3/.test(text)) return "xlr3";
  if (/speakon/.test(text)) return "speakon";
  return null;
}
/** Short text for one cable: "Schuko → powerCON"; "" when nothing is known. */
export function plugPair({from, to} = {}, translate = text => text) {
  if (!from && !to) return "";
  return from === to ? translate(plugLabel(from)) : [from, to].map(id => id ? translate(plugLabel(id)) : "?").join(" → ");
}

/** The drawing as SVG element; without id a dashed circle ("still open"). */
export function plugIcon(document, id, size = 32) {
  const make = (tag, attributes, text = "") => { const node = document.createElementNS(svgNS, tag); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value)); node.textContent = text; return node; };
  const icon = make("svg", {viewBox: "0 0 32 32", width: size, height: size, class: "pgb-plug-icon", "aria-hidden": "true"});
  for (const [kind, ...values] of cablePlugs[id]?.shape ?? [["c", 16, 16, 12, "open"]]) {
    const tone = kind === "t" ? "plug-text" : `plug-${values.at(-1)}`;
    icon.append(kind === "c" ? make("circle", {cx: values[0].toFixed(2), cy: values[1].toFixed(2), r: values[2], class: tone}) : kind === "r" ? make("rect", {x: values[0], y: values[1], width: values[2], height: values[3], rx: values[4], class: tone})
      : kind === "t" ? make("text", {x: values[0], y: values[1], class: tone}, values[2]) : make("path", {d: values[0], class: tone}));
  }
  return icon;
}
