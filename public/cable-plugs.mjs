// Connectors of the cable plan: which ones exist for a kind of cable, and a small drawing of the
// face of each one, so that they can be recognised without knowing the name. Own simple drawings.
const svgNS = "http://www.w3.org/2000/svg";
const ring = (count, radius, size, start = -90, tone = "pin") => Array.from({length: count}, (_, index) => { const angle = (start + index * 360 / count) * Math.PI / 180; return ["c", 16 + Math.cos(angle) * radius, 16 + Math.sin(angle) * radius, size, tone]; });
const round = (tone = "body", radius = 13) => ["c", 16, 16, radius, tone];
const nut = [["p", "M9 3.9h14L30 16l-7 12.1H9L2 16z", "body"], ["c", 16, 16, 9.5, "inner"]];
const cee = (tone, count, size) => [round(tone), ["c", 16, 16, 9.8, "inner"], ...ring(count, 6.6, 1.5, 90), ["r", 14.4, 27, 3.2, 3.4, 1, tone], ...(size ? [["t", 16, 18.6, size]] : [])];
const lan = (x, y, scale) => [["r", x, y, 16 * scale, 13 * scale, 1.2, "inner"], ["r", x + 5 * scale, y + 13 * scale - .4, 6 * scale, 3 * scale, .6, "inner"], ...Array.from({length: 8}, (_, index) => ["r", x + (1.6 + index * 1.7) * scale, y + 1.4 * scale, 1 * scale, 5 * scale, 0, "pin"])];
const jack = size => [["r", 2, 16 - size * 1.5, 9, size * 3, 1.5, "body"], ["r", 11, 16 - size, 11, size * 2, 0, "pin"], ["r", 14, 16 - size, 1.4, size * 2, 0, "gap"], ["r", 18, 16 - size, 1.4, size * 2, 0, "gap"], ["p", `M22 ${16 - size}h3l4 ${size}l-4 ${size}h-3z`, "pin"]];

const plug = (label, types, shape) => Object.freeze({label, types, shape}), more = (label, types, shape) => Object.freeze({label, types, shape, rare: true});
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
  sdi: plug("BNC / SDI", ["video", "audio"], [["r", 1.6, 14, 4, 4, 1, "body"], ["r", 26.4, 14, 4, 4, 1, "body"], ["c", 16, 16, 11.4, "body"], ["c", 16, 16, 7.6, "inner"], ["c", 16, 16, 1.7, "pin"]]),
  vga: plug("VGA", ["video"], [["p", "M5.4 9h21.2a3 3 0 0 1 3 3.6l-1.5 8a3 3 0 0 1-3 2.4H6.9a3 3 0 0 1-3-2.4l-1.5-8a3 3 0 0 1 3-3.6z", "body"], ...[0, 1, 2].flatMap(line => Array.from({length: 5}, (_, index) => ["c", 8.4 + index * 3.8, 12.4 + line * 3.6, 1.1, "pin"]))]),
  usbA: plug("USB-A", ["usb"], [["r", 3, 9.5, 26, 13, 1.2, "body"], ["r", 5.2, 11.8, 21.6, 8.4, .5, "inner"], ["r", 5.2, 11.8, 21.6, 3.6, 0, "blue"]]),
  usbB: plug("USB-B", ["usb"], [["p", "M9.5 5h13l4.5 4.5V27H5V9.5z", "body"], ["r", 9, 11, 14, 12, .8, "inner"], ["r", 12, 14, 8, 6, .5, "pin"]]),
  usbC: plug("USB-C", ["usb", "video"], [["r", 3.4, 10.6, 25.2, 10.8, 5.4, "body"], ["r", 6, 13, 20, 6, 3, "inner"], ["r", 9.6, 15, 12.8, 2, .8, "pin"]]),
  usbMicro: plug("Micro-USB", ["usb"], [["p", "M6 12h20v4l-3 4.6H9L6 16z", "body"], ["r", 10.4, 14, 11.2, 2, 0, "pin"]]),
  xlr4: more("XLR 4-polig (12 V, Farbwechsler)", ["power", "dmx"], [round(), ["c", 16, 16, 10.4, "inner"], ["r", 14.6, 3.4, 2.8, 3.4, .6, "gap"], ...ring(4, 5.8, 1.7, 45)]),
  iec19: more("Kaltgerätestecker 16 A (IEC C19)", ["power"], [["r", 3, 6.5, 26, 19, 2, "body"], ["r", 13.2, 10.6, 5.6, 2.6, .4, "gap"], ["r", 6.6, 18, 5.6, 2.6, .4, "gap"], ["r", 19.8, 18, 5.6, 2.6, .4, "gap"]]),
  iec20: more("Kaltgerätestecker 16 A Ausgang (IEC C20)", ["power"], [["r", 3, 6.5, 26, 19, 2, "body"], ["r", 5.4, 8.9, 21.2, 14.2, 1.2, "inner"], ["r", 13.4, 11.4, 5.2, 2, .3, "pin"], ["r", 7.4, 17.8, 5.2, 2, .3, "pin"], ["r", 19.4, 17.8, 5.2, 2, .3, "pin"]]),
  iec5: more("Kleeblattstecker (IEC C5)", ["power"], [["p", "M11.4 13.2a5.6 5.6 0 1 1 9.2 0 5.8 5.8 0 1 1-4.6 9.9 5.8 5.8 0 1 1-4.6-9.9z", "body"], ["c", 16, 10, 1.8, "gap"], ["c", 11, 18.4, 1.8, "gap"], ["c", 21, 18.4, 1.8, "gap"]]),
  powercon32: more("powerCON 32 A", ["power"], [round(), ["c", 16, 16, 10.4, "grey"], ["c", 16, 16, 6.6, "inner"], ["r", 14.8, 4.4, 2.4, 4, .5, "gap"], ["r", 23.6, 14.8, 4, 2.4, .5, "gap"], ["r", 4.4, 14.8, 4, 2.4, .5, "gap"], ["t", 16, 18.7, "32"]]),
  ceeBlue32: more("CEE blau 230 V 32 A", ["power"], cee("blue", 3, "32")), cee125: more("CEE rot 125 A", ["power"], cee("red", 5, "125")),
  perilex: more("Perilex 16 A", ["power"], [round(), ["c", 16, 16, 10.8, "inner"], ["r", 14.8, 7.4, 2.4, 4.6, .3, "pin"], ["r", 14.8, 20, 2.4, 4.6, .3, "pin"], ["r", 7.4, 14.8, 4.6, 2.4, .3, "pin"], ["r", 20, 14.8, 4.6, 2.4, .3, "pin"], ["p", "M14.4 14.4h3.2v3.2h-3.2z", "pin"]]),
  harting16: more("Harting 16-polig (Lastmulticore)", ["power"], [["r", 1.6, 8, 28.8, 16, 2, "body"], ["r", 4.6, 10.6, 22.8, 10.8, 1, "inner"], ...[0, 1].flatMap(line => Array.from({length: 8}, (_, index) => ["c", 6.7 + index * 2.66, 13.4 + line * 5.2, 1, "pin"]))]),
  powerlock: more("Powerlock (Einzelleiter)", ["power"], [round(), ["c", 16, 16, 9.4, "yellow"], ["c", 16, 16, 6.6, "inner"], ["c", 16, 16, 3.8, "pin"]]),
  wieland: more("Wieland GST18 (Hausinstallation)", ["power"], [["p", "M4 9h24v14H4z", "body"], ["p", "M6.2 11.2h19.6v9.6H6.2z", "inner"], ["c", 10, 16, 2.2, "pin"], ["c", 16, 16, 2.2, "pin"], ["c", 22, 16, 2.2, "pin"]]),
  typeB: more("USA (Typ B, NEMA 5-15)", ["power"], [["p", "M8 6h16a3 3 0 0 1 3 3v9a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8V9a3 3 0 0 1 3-3z", "body"], ["r", 10, 10, 2.2, 6.4, .3, "pin"], ["r", 19.8, 10, 2.2, 6.4, .3, "pin"], ["c", 16, 20.8, 2.2, "pin"]]),
  typeG: more("Großbritannien (Typ G)", ["power"], [["p", "M9 4h14l5 10v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V14z", "body"], ["r", 14.6, 8, 2.8, 6, .3, "pin"], ["r", 7.6, 18.4, 5.6, 2.6, .3, "pin"], ["r", 18.8, 18.4, 5.6, 2.6, .3, "pin"]]),
  typeJ: more("Schweiz (Typ J)", ["power"], [["p", "M8 9h16l5 7-5 7H8l-5-7z", "body"], ["c", 9.6, 15, 1.9, "pin"], ["c", 22.4, 15, 1.9, "pin"], ["c", 16, 18.4, 1.9, "pin"]]),
  dc: more("Hohlstecker (Netzteil)", ["power"], [["c", 16, 16, 9.6, "body"], ["c", 16, 16, 6.2, "pin"], ["c", 16, 16, 3.2, "gap"]]),
  ledStrip: more("LED-Streifen 4-polig (RGB)", ["power", "dmx"], [["r", 3, 10.6, 26, 10.8, 1.4, "body"], ...["pin", "red", "green", "blue"].map((tone, index) => ["r", 6 + index * 5.4, 13.6, 3.8, 4.8, .4, tone])]),
  phoenix: more("Phoenix-Klemmstecker", ["dmx", "audio", "power"], [["r", 3, 8, 26, 16, 1.4, "green"], ...[6, 14, 22].flatMap(x => [["c", x + 2, 12.2, 1.9, "pin"], ["r", x, 16.8, 4, 4.4, .3, "gap"]])]),
  m12: more("M12 5-polig", ["dmx", "network"], [["c", 16, 16, 12, "grey"], ["c", 16, 16, 9, "inner"], ...ring(4, 5.2, 1.4, 45), ["c", 16, 16, 1.4, "pin"], ["r", 14.8, 6.6, 2.4, 2.2, .3, "gap"]]),
  rj45Ip: more("RJ45 wasserdicht (Outdoor, IP65)", ["network", "dmx"], [["p", "M9 3.9h14L30 16l-7 12.1H9L2 16z", "body"], ...lan(10, 10.2, .75)]),
  sc: more("Glasfaser SC", ["network", "video"], [["r", 3, 8, 12, 16, 1, "blue"], ["r", 17, 8, 12, 16, 1, "blue"], ["c", 9, 16, 2.6, "pin"], ["c", 23, 16, 2.6, "pin"]]),
  opticalcon: more("opticalCON", ["network", "video"], [round(), ["r", 8.6, 10.6, 14.8, 10.8, 1.4, "inner"], ["c", 12.6, 16, 1.9, "blue"], ["c", 19.4, 16, 1.9, "blue"]]),
  sma: more("SMA (Funkantenne)", ["network", "dmx", "audio", "other"], [["p", "M10 5.6h12L28 16l-6 10.4H10L4 16z", "yellow"], ["c", 16, 16, 6.6, "inner"], ["c", 16, 16, 1.7, "pin"]]),
  miniXlr3: more("Mini-XLR 3-polig", ["audio", "dmx"], [["c", 16, 16, 10, "body"], ["c", 16, 16, 7.6, "inner"], ["r", 14.9, 6.2, 2.2, 2.6, .4, "gap"], ["c", 12.7, 14.2, 1.4, "pin"], ["c", 19.3, 14.2, 1.4, "pin"], ["c", 16, 19.8, 1.4, "pin"]]),
  miniXlr4: more("Mini-XLR 4-polig", ["audio"], [["c", 16, 16, 10, "body"], ["c", 16, 16, 7.6, "inner"], ["r", 14.9, 6.2, 2.2, 2.6, .4, "gap"], ...ring(4, 4.2, 1.3, 45)]),
  speakon8: more("speakON 8-polig (NL8)", ["audio"], [round(), ["c", 16, 16, 11, "blue"], ["c", 16, 16, 6.6, "inner"], ...ring(8, 8.9, 1.1, 22.5), ["c", 16, 16, 2.2, "body"]]),
  banana: more("Bananenstecker", ["audio"], [["r", 2, 6, 11, 7, 1.8, "red"], ["r", 2, 19, 11, 7, 1.8, "body"], ["r", 13, 8, 15, 3, 1.5, "pin"], ["r", 13, 21, 15, 3, 1.5, "pin"]]),
  midi: more("MIDI (DIN 5-polig)", ["audio"], [round("grey"), ["c", 16, 16, 10.6, "inner"], ...[180, 135, 90, 45, 0].map(angle => ["c", 16 - Math.cos(angle * Math.PI / 180) * 6.4, 17 + Math.sin(angle * Math.PI / 180) * 5.6 - 1, 1.5, "pin"]), ["r", 14.2, 4.8, 3.6, 2.6, .4, "gap"]]),
  toslink: more("Optisch (TOSLINK)", ["audio"], [["p", "M9 6h14l3 4v16H6V10z", "body"], ["p", "M11 9.6h10l1.6 2.4v10.4H9.4V12z", "inner"], ["c", 16, 17, 2.4, "red"]]),
  dsub25: more("D-Sub 25-polig (Multicore)", ["audio"], [["p", "M4 9.6h24a2.6 2.6 0 0 1 2.6 3l-1.2 7a2.6 2.6 0 0 1-2.6 2.2H5.2A2.6 2.6 0 0 1 2.6 19.6l-1.2-7A2.6 2.6 0 0 1 4 9.6z", "body"], ...Array.from({length: 13}, (_, index) => ["c", 4.6 + index * 1.9, 13.6, .75, "pin"]), ...Array.from({length: 12}, (_, index) => ["c", 5.55 + index * 1.9, 17.8, .75, "pin"])]),
  hdmiMini: more("Mini-HDMI", ["video"], [["p", "M7 11.6h18v4.6l-2.6 4H9.6l-2.6-4z", "body"], ["p", "M9 13.4h14v2.4l-1.6 2.6H10.6L9 15.8z", "inner"], ["r", 11, 14.7, 10, 1.3, 0, "pin"]]),
  hdmiMicro: more("Micro-HDMI", ["video"], [["p", "M9.6 12.6h12.8v3.8l-1.4 2.6H11l-1.4-2.6z", "body"], ["r", 12, 14.6, 8, 1.5, 0, "pin"]]),
  miniDp: more("Mini-DisplayPort", ["video"], [["p", "M8 11h16v7.6l-2.2 2.4H10.2L8 18.6z", "body"], ["p", "M10 13h12v5l-1.2 1.2h-9.6L10 18z", "inner"], ["r", 12, 15.2, 8, 1.5, 0, "pin"]]),
  dvi: more("DVI", ["video"], [["r", 1.6, 9, 28.8, 14, 2.4, "body"], ...[0, 1, 2].flatMap(line => Array.from({length: 7}, (_, index) => ["r", 4.6 + index * 2.5, 12 + line * 3, 1.5, 1.5, 0, "pin"])), ["r", 23.4, 15.4, 5.2, 1.2, 0, "pin"], ["r", 25.4, 12, 1.2, 8, 0, "pin"]]),
  usbB3: more("USB-B 3.0", ["usb"], [["p", "M11 3.6h10v6h4.6V28H6.4V9.6H11z", "body"], ["r", 10, 14, 12, 10, .6, "inner"], ["r", 12.6, 16.6, 6.8, 4.6, .4, "blue"], ["r", 12.6, 5.8, 6.8, 2.4, .3, "blue"]]),
  usbMini: more("Mini-USB", ["usb"], [["p", "M7 11h18v5.4l-2.2 2v3H9.2v-3L7 16.4z", "body"], ["r", 11, 14, 10, 2.2, 0, "pin"]]),
  lightning: more("Lightning", ["usb", "audio"], [["r", 2.6, 9.6, 12, 12.8, 2.4, "body"], ["r", 14.6, 11.8, 14, 8.4, 3, "grey"], ...Array.from({length: 4}, (_, index) => ["r", 17 + index * 2.6, 13.4, 1.5, 5.2, .3, "pin"])]),
  special: more("Sonderstecker des Herstellers", ["power", "dmx", "audio", "network", "usb", "video"], [["r", 4, 4, 24, 24, 5, "body"], ["r", 7, 7, 18, 18, 3, "inner"], ...[0, 1, 2].flatMap(line => [0, 1, 2].map(row => ["c", 11 + row * 5, 11 + line * 5, 1.5, "pin"]))]),
  terminal: plug("Klemme (fest verdrahtet)", ["power", "dmx", "audio", "network", "usb", "video"], [["r", 3, 7, 26, 18, 2, "body"], ...[8.4, 16, 23.6].flatMap(x => [["c", x, 13.4, 2.8, "pin"], ["r", x - 2, 12.8, 4, 1.2, 0, "gap"], ["r", x - 1.8, 18.8, 3.6, 4, .4, "gap"]])]),
  open: plug("Offene Kabelenden", ["power", "dmx", "audio", "network", "usb", "video"], [["r", 2, 11, 11, 10, 2, "body"], ["p", "M13 13.4c5 0 5-6 10-6h2", "wire-a"], ["p", "M13 16h13", "wire-b"], ["p", "M13 18.6c5 0 5 6 10 6h2", "wire-c"], ["r", 25, 6.4, 4, 2, 0, "pin"], ["r", 26, 15, 4, 2, 0, "pin"], ["r", 25, 23.6, 4, 2, 0, "pin"]])
});
/** Connectors for a kind of cable: the usual ones first, then the rare ones (see isRarePlug). */
export const plugsFor = type => Object.keys(cablePlugs).filter(id => type === "other" || cablePlugs[id].types.includes(type)).sort((a, b) => isRarePlug(a) - isRarePlug(b));
export const isRarePlug = id => cablePlugs[id]?.rare === true;
export const plugLabel = id => cablePlugs[id]?.label ?? "";
const byLabel = new Map(Object.entries(cablePlugs).map(([id, {label}]) => [label.toLowerCase(), id]));
/** Reads a written connector ("powerCON TRUE1", "3-pin XLR IP65", "KALTGERÄT"); null when it is not clear. */
export function plugFromText(value, direction = "") {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return null;
  if (byLabel.has(text)) return byLabel.get(text);
  if (/true\s?1/.test(text)) return "true1";
  if (/power\s?con|power twist/.test(text)) return /32/.test(text) ? "powercon32" : /grau|grey|gray/.test(text) || direction === "out" && !/blau|blue/.test(text) ? "powerconOut" : /blau|blue/.test(text) || direction === "in" ? "powerconIn" : null;
  if (/schuko/.test(text)) return "schuko";
  if (/\bc19\b|\bc20\b/.test(text)) return direction === "out" || !direction && /c20/.test(text) ? "iec20" : "iec19";
  if (/\bc5\b|kleeblatt/.test(text)) return "iec5";
  if (/\bc14\b/.test(text)) return "iec14";
  if (/\bc7\b|\bc8\b/.test(text)) return "iec8";
  if (/\bc13\b|kaltger|^iec$/.test(text)) return direction === "out" ? "iec14" : "iec";
  if (/^euro(stecker)?$/.test(text)) return "euro";
  if (/cee/.test(text)) return /blau|blue|230/.test(text) ? /32/.test(text.replace("230", "")) ? "ceeBlue32" : "ceeBlue" : /125/.test(text) ? "cee125" : /63/.test(text) ? "cee63" : /32/.test(text) ? "cee32" : /16/.test(text) ? "cee16" : null;
  if (/socapex/.test(text)) return "socapex";
  if (/perilex/.test(text)) return "perilex";
  if (/power\s?lock/.test(text)) return "powerlock";
  if (/hohlstecker|barrel/.test(text)) return "dc";
  if (/mini\s?-?xlr/.test(text)) return /4/.test(text) ? "miniXlr4" : /3/.test(text) ? "miniXlr3" : null;
  if (/xlr\s?-?4|xlr.*(^|\D)4\s?-?\s?(pin|pol)|(^|\D)4\s?-?\s?(pin|pol).*xlr/.test(text)) return "xlr4";
  if (/optical\s?con/.test(text)) return "opticalcon";
  if (/ethercon/.test(text)) return "ethercon";
  if (/rj\s?-?45/.test(text)) return "rj45";
  if (/(^|\D)5\s?-?\s?(pin|pol)|xlr\s?-?5/.test(text)) return "xlr5";
  if (/(^|\D)3\s?-?\s?(pin|pol)|xlr\s?-?3/.test(text)) return "xlr3";
  if (/speakon/.test(text)) return /nl8|(^|\D)8\s?-?\s?(pin|pol)/.test(text) ? "speakon8" : "speakon";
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
