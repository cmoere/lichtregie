// Algam Lighting and Light4Me: channel assignments transcribed from the linked user manuals.
// Where a manual contradicts itself, the channel says so instead of guessing a value.
const ch = (name, fn, extra = {}) => ({name, function: fn, ...extra});
const r = (min, max, name, fn, description) => ({min, max, name, function: fn, ...(description ? {description} : {})});
const ranged = (name, fn, ranges, extra = {}) => ch(name, fn, {ranges, ...extra});
const idle = (min, max) => r(min, max, "Keine Funktion", "no-function");
const mode = (name, channels, id = `${channels.length}ch`) => ({id, name: `${channels.length} Kanäle · ${name}`, channels});
const brand = (manufacturer, key, websiteUrl) => (id, model, type, manualUrl, page, modes, extra = {}) => ({
  id: `extra-${key}-${id}`, manufacturer, model, type, websiteUrl, manualUrl, modes,
  sources: [{id: "manual", title: `${manufacturer} ${model} · DMX-Kanalbelegung`, url: manualUrl, page, status: "manual"}], ...extra
});
const algam = brand("Algam Lighting", "algam-lighting", "https://algam-lighting.com");
const light4me = brand("Light4Me", "light4me", "https://www.prolighting.de/de/hersteller/light4me.html");
const cdn = file => `https://cdn.algam.net/pub/collections/documents_AE/ALGLIG/${file}`;
const pro = file => `https://images.prolighting.de/manuals/${file}`;

const names = {red: "Rot", green: "Grün", blue: "Blau", white: "Weiß", "warm-white": "Warmweiß", "cold-white": "Kaltweiß", amber: "Amber", uv: "UV"};
const colors = (...list) => list.map(fn => ch(names[fn], fn));
const rgb = colors("red", "green", "blue");
const rgbw = colors("red", "green", "blue", "white");
const rgbww = colors("red", "green", "blue", "warm-white");
const hex = colors("red", "green", "blue", "white", "amber", "uv");
const dimmer = ch("Dimmer", "dimmer");
const tempo = ch("Tempo", "effect-speed");
const axis = (name, fn, degrees) => ch(name, fn, degrees ? {physicalMin: 0, physicalMax: degrees, unit: "°"} : {});
const move = (pan, tilt) => [axis("Pan", "pan", pan), axis("Tilt", "tilt", tilt)];
const move16 = (pan, tilt, first = 1) => [{...axis("Pan", "pan", pan), fine: first + 1}, ch("Pan fein", "pan-fine"),
  {...axis("Tilt", "tilt", tilt), fine: first + 3}, ch("Tilt fein", "tilt-fine")];
const slowMove = ch("Pan/Tilt-Tempo", "pan-tilt-speed");
const zoneList = (count, name) => Array.from({length: count}, (_, index) => ({id: `zone-${index + 1}`, name: `${name} ${index + 1}`}));
const zones = (count, name, palette) => zoneList(count, name).flatMap(zone => palette.map(item => ({...item, pixel: zone.id, name: `${zone.name} · ${item.name}`})));
// Some tables only say “0–255 slow to fast”. 0 is then listed as the resting value.
const rest = note => r(0, 0, "Ruhewert", "no-function", note);
const strobe = (off, description) => ranged("Stroboskop", "strobe", [off === null ? rest("Die Anleitung nennt nur „0–255 langsam bis schnell“.") : idle(0, off),
  r((off ?? 0) + 1, 255, "Langsam bis schnell", "strobe", description)], {default: 0});
const list = (names, step, first, last, fn) => names.map((name, index) => r(first + index * step, index === names.length - 1 ? last : first + (index + 1) * step - 1, name, fn));
const numbered = (count, name, step, first, last, fn) => list(Array.from({length: count}, (_, index) => `${name} ${index + 1}`), step, first, last, fn);

// ---- Algam Lighting ---------------------------------------------------------------------------
// Many PARs share one layout: programme choice in steps of 50, the last channel sets colour or speed.
const mixes = ["Rot", "Grün", "Blau", "Weiß", "Rot + Grün", "Rot + Blau", "Grün + Blau", "Alle Farben"];
const programs = (free = 50, fixed = 100) => ranged("Programm", "effect", [idle(0, free), r(free + 1, fixed, "Feste Farbe (Auswahl im nächsten Kanal)", "color-macro"),
  r(101, 150, "Farbsprung", "mode-switch"), r(151, 200, "Farbüberblendung", "mode-switch"), r(201, 250, "Farbpuls", "mode-switch"),
  r(251, 255, "Musiksteuerung", "mode-switch")], {default: 0});
const choice = ch("Farbauswahl / Tempo", "effect-parameter");
const slimPrograms = ranged("Programm", "effect", [idle(0, 50), r(51, 101, "Farbüberblendung", "mode-switch"), r(102, 152, "Farbsprung", "mode-switch"),
  r(153, 203, "Musiksteuerung 1", "mode-switch"), r(204, 255, "Musiksteuerung 2", "mode-switch")], {default: 0});
const slimSpeed = ch("Tempo / Mikrofonempfindlichkeit", "effect-speed");
const par8 = palette => mode("Dimmer, Farben, Stroboskop, Programme", [dimmer, ...palette, strobe(4), programs(), choice]);

const mb200Colors = Array.from({length: 15}, (_, index) => index ? `Farbe ${index}` : "Weiß");
const mb200 = [...move16(540, 270), dimmer,
  ranged("Shutter / Stroboskop", "shutter", [r(0, 3, "Shutter geschlossen", "shutter-closed"), r(4, 103, "Stroboskop · langsam bis schnell", "strobe"),
    r(104, 107, "Shutter offen", "shutter-open"), r(108, 207, "Puls-Stroboskop · langsam bis schnell", "strobe"), r(208, 212, "Shutter offen", "shutter-open"),
    r(213, 251, "Zufalls-Stroboskop · langsam bis schnell", "strobe"), r(252, 255, "Shutter offen", "shutter-open")], {blackout: 0}),
  ranged("Farbrad", "color-wheel", [...mb200Colors.flatMap((name, index) => [r(index * 10, index * 10 + 4, name, "color-wheel"),
    r(index * 10 + 5, index * 10 + 9, `${name} + ${mb200Colors[(index + 1) % 15]}`, "color-wheel")]),
    r(150, 200, "Farbrad rückwärts · schnell bis langsam", "color-wheel-rotation"), r(201, 255, "Farbrad vorwärts · langsam bis schnell", "color-wheel-rotation")], {default: 0}),
  // The English table prints 201–255 for gobo 11; its place between 10 (50–54) and 12 (60–64) leaves 55–59.
  ranged("Goborad", "gobo", [r(0, 4, "Offen", "gobo"), ...Array.from({length: 17}, (_, index) => r(5 + index * 5, 9 + index * 5, `Gobo ${index + 1}`, "gobo",
    index === 10 ? "In der Anleitung steht hier „201–255“ – offensichtlich ein Druckfehler, denn Gobo 10 liegt bei 50–54 und Gobo 12 bei 60–64." : "")),
    r(90, 94, "Kreis-Gobo Shake", "gobo-shake"), ...Array.from({length: 17}, (_, index) => r(95 + index * 5, 99 + index * 5, `Gobo ${index + 1} Shake`, "gobo-shake")),
    r(180, 215, "Goborad vorwärts · schnell bis langsam", "gobo-rotation"), r(216, 255, "Goborad rückwärts · langsam bis schnell", "gobo-rotation")], {default: 0}),
  ...[1, 2].map(number => ranged(`Prisma ${number}`, "prism", [r(0, 127, "Stellung 1", "prism", "Die Anleitung schreibt nur „pop“ und sagt nicht eindeutig, ob das Prisma im Strahl ist."),
    r(128, 255, "Stellung 2", "prism", "Die Anleitung schreibt nur „cut-over“ und sagt nicht eindeutig, ob das Prisma im Strahl ist.")], {default: 0})),
  ranged("Prismendrehung", "prism-rotation", [r(0, 127, "Winkel einstellen", "prism-rotation"), r(128, 190, "Vorwärts · schnell bis langsam", "prism-rotation"),
    r(191, 192, "Stopp", "no-function"), r(193, 255, "Rückwärts · langsam bis schnell", "prism-rotation")], {default: 0}),
  ranged("LED-Ring", "effect", [idle(0, 15), r(16, 23, "Farbsprung", "effect"), r(24, 31, "Farbüberblendung", "effect"),
    ...numbered(7, "Szene", 32, 32, 255, "effect")], {default: 0}),
  ch("Fokus", "focus"),
  ranged("Frost und Regenbogen", "frost", [r(0, 127, "Aus", "no-function"), r(128, 191, "Frost", "frost"), r(192, 255, "Regenbogen", "effect")], {default: 0}),
  ranged("Automatik", "mode-switch", [idle(0, 9), r(10, 127, "Automatik", "automatic-motion"), r(128, 255, "Musiksteuerung", "automatic-motion")], {default: 0}),
  ranged("Reset", "reset", [idle(0, 25), r(26, 50, "Reset: kleine Motoren", "reset"), r(61, 85, "Reset: Pan und Tilt", "reset"), r(251, 255, "Reset: alles", "reset")], {default: 0})];

const steps = (names, step) => names.map((name, index) => [index * step, index * step + step - 1, name]);
const ms100Colors = ["Weiß", ...Array.from({length: 7}, (_, index) => `Farbe ${index + 1}`)];
const ms100 = [dimmer,
  ranged("Stroboskop", "strobe", [idle(0, 3), r(4, 251, "Langsam bis schnell", "strobe"), idle(252, 255)], {default: 0}),
  ...move16(540, 270, 3), slowMove,
  ranged("Farbrad", "color-wheel", [...steps(ms100Colors, 5).map(([a, b, name]) => r(a, b, name, "color-wheel")),
    ...ms100Colors.map((name, index) => r(40 + index * 5, 44 + index * 5, `${name} + ${ms100Colors[(index + 1) % 8]}`, "color-wheel")),
    r(80, 255, "Farbrad drehen · langsam bis schnell", "color-wheel-rotation")], {default: 0}),
  ranged("Goborad (feste Gobos)", "gobo", [r(0, 9, "Offen", "gobo"), ...numbered(7, "Gobo", 10, 10, 79, "gobo"),
    r(80, 129, "Gegen den Uhrzeigersinn · langsam bis schnell", "gobo-rotation"), r(130, 134, "Offen", "gobo"),
    r(135, 220, "Im Uhrzeigersinn · langsam bis schnell", "gobo-rotation"),
    ...Array.from({length: 7}, (_, index) => r(221 + index * 5, 225 + index * 5, `Gobo ${index + 1} Shake`, "gobo-shake"))], {default: 0}),
  ranged("Goborad (drehbare Gobos)", "gobo", [r(0, 9, "Offen", "gobo"), ...numbered(6, "Gobo", 10, 10, 69, "gobo"),
    r(70, 129, "Gegen den Uhrzeigersinn · langsam bis schnell", "gobo-rotation"), r(130, 134, "Offen", "gobo"),
    r(135, 225, "Im Uhrzeigersinn · langsam bis schnell", "gobo-rotation"),
    ...Array.from({length: 6}, (_, index) => r(226 + index * 5, 230 + index * 5, `Gobo ${index + 1} Shake`, "gobo-shake"))], {default: 0}),
  ranged("Gobodrehung", "gobo-rotation", [r(0, 63, "Feste Stellung", "gobo-rotation"), r(64, 127, "Im Uhrzeigersinn · langsam bis schnell", "gobo-rotation"),
    r(128, 190, "Im Uhrzeigersinn · schnell bis langsam", "gobo-rotation"), r(191, 192, "Stopp", "no-function"),
    r(193, 255, "Gegen den Uhrzeigersinn · langsam bis schnell", "gobo-rotation")], {default: 0}),
  ranged("Prisma", "prism", [r(0, 9, "Ohne Prisma", "no-function"), r(10, 14, "Mit Prisma", "prism"), r(15, 255, "Prisma drehen · langsam bis schnell", "prism-rotation")], {default: 0}),
  ch("Fokus", "focus"),
  ranged("Reset", "reset", [
    rest("Die Tabelle dieses Kanals ist in der Anleitung widersprüchlich."),
    r(1, 255, "Reset · Angabe der Anleitung widersprüchlich", "reset", "Die Tabelle nennt 0–249 „RESET total“ und lässt 250–255 leer; vermutlich sind die Zeilen vertauscht. Prüfe den Kanal am Gerät, bevor du ihn benutzt.")], {default: 0})];

const wash14 = (pan, tilt, resetFrom) => {
  const shutter = ranged("Shutter / Dimmer / Stroboskop", "shutter", [r(0, 7, "Shutter geschlossen", "shutter-closed"), r(8, 134, "Dimmer 0–100 %", "dimmer"),
    r(135, 239, "Stroboskop · langsam bis schnell", "strobe"), r(240, 255, "Shutter offen", "shutter-open")], {blackout: 0});
  const reset = ranged("Reset", "reset", resetFrom ? [idle(0, resetFrom - 1), r(resetFrom, 255, "Reset", "reset")] : [
    rest("Die Anleitung nennt keinen genauen Bereich."), r(1, 255, "Reset", "reset", "Die Anleitung nennt keinen genauen Bereich.")], {default: 0});
  return [
    mode("Kompakt", [...move(pan, tilt), shutter, ...rgbw, slowMove, reset]),
    mode("16-Bit-Bewegung, Farben, Programme", [...move16(pan, tilt), slowMove, shutter, ...rgbw,
      ranged("Farbmakro", "color-macro", [idle(0, 7), r(8, 231, "Gespeicherte Farben", "color-macro"), r(232, 255, "Farbsprung", "mode-switch")], {default: 0}),
      ch("Tempo Farbsprung", "effect-speed"),
      ranged("Automatik", "mode-switch", [idle(0, 7), r(8, 63, "Automatik 1", "automatic-motion"), r(64, 127, "Automatik 2", "automatic-motion"),
        r(128, 191, "Musiksteuerung 1", "automatic-motion"), r(192, 255, "Musiksteuerung 2", "automatic-motion")], {default: 0}), reset])
  ];
};

const washMacros = extra => ranged("Farbmakro", "effect", [idle(0, 29), ...list(["Rot", "Grün", "Blau", "Rot + Grün", "Rot + Blau", "Grün + Blau"], 10, 30, 89, "effect"),
  r(90, 139, "RGBW", "effect"), r(140, 169, "Farbpuls", "effect"), r(170, 199, "Farbüberblendung", "effect"), r(200, 208, "Farbsprung", "effect"), ...extra], {default: 0});
const washShutter = open => ranged("Shutter / Stroboskop", "shutter", [r(0, 9, "Shutter offen", "shutter-open"),
  r(10, open ? 249 : 255, "Stroboskop · langsam bis schnell", "strobe"), ...(open ? [r(250, 255, "Shutter offen", "shutter-open")] : [])]);
const lateReset = (from, note) => ranged("Reset", "reset", [idle(0, from - 1), r(from, 255, "Reset", "reset", note)], {default: 0});
const mwZ = [...move16(540, 270), slowMove, ch("Zoom", "zoom"), dimmer, washShutter(false)];
const zxMacros = ranged("Farbmakro", "effect", [idle(0, 1), ...list(["Rot", "Grün", "Blau", "Weiß", "Gelb", "Violett", "Hellrosa", "Blau 2", "Cyan", "Kaltweiß", "Kaltweiß 2",
  "Farbsprung", "Farbüberblendung", "Farbpuls"], 2, 2, 29, "effect"), r(30, 251, "Effekt auswählen", "effect"), r(252, 255, "Zufall", "effect")], {default: 0});
const mwZx = palette => [...move16(540, 270), dimmer, washShutter(true), zxMacros, ch("Fokus", "focus"), ...palette,
  ranged("Automatik", "mode-switch", [idle(0, 49), r(50, 199, "Automatik", "automatic-motion"), r(200, 255, "Musiksteuerung", "automatic-motion")], {default: 0}),
  ch("Effekttempo", "effect-speed"), slowMove, lateReset(250)];

const barPrograms = ranged("Programm", "effect", [idle(0, 5), ...[[6, 36], [37, 68], [69, 100], [101, 132], [133, 164], [165, 196], [197, 228], [229, 255]]
  .map(([a, b], index) => r(a, b, `Programm ${index + 1}`, "mode-switch"))], {default: 0});
const quad = [mode("Rot, Grün, Blau, Weiß", rgbw)];
const slimQuad = ["510", "710", "1210"].map((size, index) => algam(`slimpar-${size}-quad`, `SLIMPAR ${size} QUAD`, "led-par",
  size === "710" ? cdn("SLIMPAR%20710%20QUAD%20-%20USERMANUAL%20-%202024-03%20-%20WEB.pdf")
    : "https://algam-akeneo-prod.s3.eu-west-3.amazonaws.com/public/products/b/4/4/9/b44991ec637ae845904d3505358dccdf875e4e33_SLIMPAR_510_710_1210_QUAD_USER__MANUAL.pdf",
  "DMX PROTOCOL", [mode("Dimmer, RGBW, Stroboskop, Programme", [dimmer, ...rgbw, strobe(0), slimPrograms, slimSpeed])],
  {description: `${[5, 7, 12][index]} × 10 W RGBW.`}));
const slimHex = ["510", "710", "1210"].map((size, index) => algam(`slimpar-${size}-hex`, `SLIMPAR ${size} HEX`, "led-par",
  cdn("SLIMPAR_510-710-1210_HEX_MANUAL.pdf"), "DMX PROTOCOL", [mode("Dimmer, RGBWA + UV, Stroboskop, Programme", [dimmer, ...hex, strobe(0), slimPrograms, slimSpeed])],
  {description: `${[5, 7, 12][index]} × 10 W RGBWA + UV.`}));

const algamDevices = [
  algam("par-410-quad", "PAR 410 QUAD", "led-par", cdn("PAR%20410%20QUAD%20-%20USERMANUAL%20-%202024-03%20-%20WEB.pdf"), "16–17", [...quad,
    mode("Dimmer, RGBW, Stroboskop, Farbauswahl", [dimmer, ...rgbw, strobe(null),
      ranged("Farbauswahl / Programme", "color-macro", [r(0, 19, "Rot", "color-macro"), ...list(["Grün", "Blau", "Weiß", "Rot + Grün", "Grün + Blau"], 16, 20, 99, "color-macro"),
        r(100, 109, "Rot + Blau", "color-macro"), r(110, 127, "RGBW", "color-macro"), r(128, 169, "Farbsprung", "mode-switch"), r(170, 210, "Farbüberblendung", "mode-switch"),
        r(211, 255, "Musiksteuerung", "mode-switch")], {default: 0}), tempo])], {description: "4 × 10 W RGBW, Abstrahlwinkel 22°."}),
  ...slimQuad, ...slimHex,
  algam("parwash-730-quad", "PARWASH 730 QUAD", "led-par", cdn("PARWASH%20730%20QUAD%20-%20USERMANUAL%20-%202024-06%20-%20WEB.pdf"), "8–9",
    [mode("Rot, Grün, Blau, Warmweiß", rgbww), mode("Dimmer, RGB + Warmweiß, Stroboskop, Programme", [dimmer, ...rgbww, strobe(4), programs(),
      ranged("Farbauswahl / Tempo", "effect-parameter", list(mixes.map(name => name === "Weiß" ? "Warmweiß" : name), 32, 0, 255, "effect-parameter"))])],
    {description: "7 × 30 W RGB + Warmweiß."}),
  algam("ip-par-725-quad", "IP PAR 725 QUAD", "led-par", "https://manuals.plus/m/c0023dc67b6107b2328e48a32b387df7d1932a30bbc2787c27d39e6cab34bfeb", "DMX PROTOCOL", [...quad,
    mode("Dimmer, RGBW, Stroboskop, Farbtemperatur, Programme", [dimmer, ...rgbw, strobe(4), ch("Farbtemperatur (CTO)", "color-temperature"), programs(), choice])],
    {description: "7 × 25 W RGBW, IP65."}),
  algam("ip-par-1212-hex", "IP PAR 1212 HEX", "led-par", cdn("USERMANUAL%20-IP%20PAR%201212%20HEX%20-%202024-03%20-%20WEB.pdf"), "DMX PROTOCOL",
    [mode("RGBWA + UV", hex), par8(hex)], {description: "12 × 12 W RGBWA + UV, IP65, Abstrahlwinkel 40°."}),
  algam("eventpar", "EVENTPAR", "uplight", cdn("EVENT_PAR_MANUAL_v2-2020.pdf"), "DMX PROTOCOL", [mode("RGBWA + UV", hex),
    mode("Dimmer, RGBWA + UV, Stroboskop, Programme", [dimmer, ...hex, strobe(null), ranged("Programm", "effect", [idle(0, 9), r(10, 50, "Feste Farbe (Auswahl im nächsten Kanal)", "color-macro"),
      r(51, 100, "Farbüberblendung", "mode-switch"), r(101, 150, "Farbsprung", "mode-switch"), r(151, 200, "Farbpuls", "mode-switch"),
      ...numbered(3, "Musiksteuerung", 20, 201, 255, "mode-switch")], {default: 0}), choice])], {description: "Akku-Scheinwerfer 6 × 12 W RGBWA + UV mit Funk-DMX, Abstrahlwinkel 25°."}),
  algam("eventpar-44-quad-ip", "EVENTPAR 44 QUAD IP", "uplight", cdn("EVENTPAR%2044%20QUAD%20IP%20-%20USERMANUAL%20-%202024-03%20-%20WEB.pdf"), "DMX PROTOCOL",
    [mode("Rot, Grün, Blau, Warmweiß", rgbww), mode("Dimmer, RGB + Warmweiß, Stroboskop, Programme", [dimmer, ...rgbww, strobe(null), programs(), choice])],
    {description: "Akku-Scheinwerfer 4 × 4 W RGB + Warmweiß mit Funk-DMX, IP65, Abstrahlwinkel 25°."}),
  algam("parcob-450-cw-ww", "PARCOB 450 CW-WW", "blinder", cdn("USERMANUAL%20-%20PAR%20COB450%20CW-WW%20-%202024-05%20-%20WEB.pdf"), "DMX PROTOCOL", [
    mode("2 × Warmweiß und Kaltweiß", zones(2, "Gruppe", colors("warm-white", "cold-white"))),
    mode("Dimmer, 2 × Warmweiß und Kaltweiß, Stroboskop, Programme", [dimmer, ...zones(2, "Gruppe", colors("warm-white", "cold-white")), strobe(4), programs(), choice])],
    {description: "4 × 50 W COB, 2 × Warmweiß und 2 × Kaltweiß.", pixels: zoneList(2, "Gruppe")}),
  algam("barwash-36", "BARWASH 36", "led-bar", cdn("BARWASH36_MANUAL.pdf"), "DMX PROTOCOL", [mode("Rot, Grün, Blau", rgb),
    mode("RGB, Dimmer, Stroboskop", [...rgb, dimmer, strobe(15, "0,3 bis 20 Hz.")]),
    mode("3 RGB-Abschnitte, Programme", [...zones(3, "Abschnitt", rgb), strobe(15), barPrograms,
      ranged("Programmtempo", "effect-speed", [r(0, 250, "Langsam bis schnell", "effect-speed"), r(251, 255, "Musiksteuerung", "mode-switch")], {default: 0}), dimmer])],
    {description: "12 × 3 W RGB in drei Abschnitten, Abstrahlwinkel 42°.", pixels: zoneList(3, "Abschnitt")}),
  algam("barwash-36-uv", "BARWASH 36-UV", "led-bar", cdn("BARWASH36-UV%20-%20USERMANUAL%20-%202025-06.pdf"), "P.7",
    [{id: "1ch", name: "1 Kanal · UV", channels: colors("uv")}], {description: "12 × 3 W UV, 1 m lang."}),
  algam("stagebar-ii", "STAGEBAR-II", "led-bar", "https://algam-akeneo-prod.s3.eu-west-3.amazonaws.com/public/products/6/4/5/1/645157e24370ec0a6900ba672ca475e320b2f7cd_USERMANUAL__STAGEBAR_II___2024_02___WEB.pdf", "DMX PROTOCOL", [
    mode("4 Scheinwerfer einzeln, 4 Blitz-LEDs", [...zoneList(4, "Scheinwerfer").flatMap(zone => [...rgb, dimmer, strobe(null)].map(item => ({...item, pixel: zone.id, name: `${zone.name} · ${item.name}`}))),
      ...[1, 2, 3, 4].map(number => ({...strobe(null), name: `Blitz-LED ${number} · Tempo`}))]),
    mode("Geräteprogramme", [ranged("Betriebsart", "mode-switch", [r(0, 9, "Dunkel", "no-function"), r(10, 50, "Automatik Scheinwerfer", "mode-switch"), r(51, 90, "Automatik Blitz", "mode-switch"),
      r(91, 130, "Automatik gemischt", "mode-switch"), r(131, 170, "Musik Scheinwerfer", "mode-switch"), r(171, 210, "Musik Blitz", "mode-switch"), r(211, 255, "Musik gemischt", "mode-switch")], {default: 0}),
      ch("Programmauswahl", "effect-parameter"), ch("Tempo", "effect-speed")])],
    {description: "Lichtset mit 4 RGB-Scheinwerfern (je 3 × 9 W) und 4 weißen Blitz-LEDs. Der 5-Kanal-Modus fehlt hier, weil dort Dimmer und Stroboskop auf einem Kanal liegen.",
      pixels: zoneList(4, "Scheinwerfer")}),
  algam("mw19x15z", "MW19x15Z", "moving-head-wash", "https://algam-akeneo-prod.s3.eu-west-3.amazonaws.com/public/products/0/7/2/c/072cff7fe668429952fa4dc437cf2002934e0bd5_MW19X15Z_USER_MANUAL.pdf", "PDF 16–18", [
    mode("RGBW", [...mwZ, ...rgbw, washMacros([]), ch("Makrotempo", "effect-speed"), lateReset(250)]),
    mode("3 × RGBW", [...mwZ, ...zones(3, "Ring", rgbw), washMacros(numbered(4, "Bewegtes Muster", 10, 209, 255, "effect")), ch("Makrotempo", "effect-speed"), lateReset(250)])],
    {description: "19 × 15 W RGBW, Zoom 6–50°, Pan 540°, Tilt 270°.", pixels: zoneList(3, "Ring")}),
  algam("mw19x15zx", "MW19x15ZX", "moving-head-wash", "https://algam-akeneo-prod.s3.eu-west-3.amazonaws.com/public/products/5/2/c/2/52c2a4c04cc981d8e40a6d6839ab2a9b738cfd0a_MW19x15ZX___USERMANUAL___PRINT___5L___2026_03___for_production.pdf", "22–24",
    [mode("RGBW", mwZx(rgbw)), mode("3 × RGBW", mwZx(zones(3, "Ring", rgbw)))], {description: "19 × 15 W RGBW, 6–40°, Pan 540°, Tilt 270°.", pixels: zoneList(3, "Ring")}),
  algam("miniwash-710", "MINIWASH 710", "moving-head-wash", cdn("MINIWASH710%20-%20USERMANUAL%20-%202026-01%20-%20WEB.pdf"), "DMX PROTOCOL", wash14(540, 270, 0),
    {description: "7 × 10 W RGBW, Pan 540°, Tilt 270° (am Gerät verkleinerbar)."}),
  algam("mb200", "MB200", "moving-head-beam", cdn("MB200%20-%20USERMANUAL%20-%202024-12%20-%20WEB.pdf"), "24–27", [mode("Alle Funktionen", mb200),
    mode("Alle Funktionen mit Tempo", [...mb200, slowMove, ch("Farbtempo", "speed"), ch("Dimmertempo", "speed"), ch("Gobotempo", "speed")])],
    {description: "200 W LED, 4–25°, 14 Farben, 17 Gobos, zwei Prismen, LED-Ring, Pan 540°, Tilt 270°."}),
  algam("ms100", "MS100", "moving-head-spot", "https://public.shopcdn.co.uk/prebeat/67d83b7547d1527647671e9dd5b181a9b2148ac1c0395e75eb96fb08_MS100_USER_MANUAL.pdf", "PDF 8", [mode("Alle Funktionen", ms100)],
    {description: "100 W LED, 15°, zwei Goboräder, Prisma, Pan 540°, Tilt 270°."})
];

// ---- Light4Me ---------------------------------------------------------------------------------
const macroNames = ["Rot", "Grün", "Blau", "Weiß + Amber", "UV", "Rot + Grün + Blau + Weiß", "UV + Gelb", "Rot + Amber", "Rot + Grün + Blau + Weiß + Amber"];
const accuMacros = ranged("Farbmakros", "color-macro", [idle(0, 10), ...[[11, 31], [32, 53], [54, 75], [76, 96], [97, 119], [120, 141], [142, 185], [186, 207], [208, 255]]
  .map(([a, b], index) => r(a, b, macroNames[index], "color-macro"))], {default: 0});
const sound = ranged("Musiksteuerung", "mode-switch", [idle(0, 15), r(16, 255, "Musiksteuerung", "mode-switch")], {default: 0});
const decoMacros = ranged("Farben und Programme", "color-macro", [idle(0, 5), ...list(["Rot", "Grün", "Blau", "Weiß", "Gelb", "Violett"], 10, 6, 65, "color-macro"), r(66, 71, "Cyan", "color-macro"),
  r(72, 81, "Alle Farben", "color-macro"), ...numbered(8, "Programm", 10, 82, 161, "mode-switch"), r(162, 171, "Programme 1–8 nacheinander", "mode-switch"),
  ...list(["Rot", "Grün", "Blau", "Weiß", "Violett", "Gelb"].map(name => `Verlauf ${name}`), 10, 172, 231, "mode-switch"), r(232, 247, "Verlauf alle Farben", "mode-switch"),
  r(248, 255, "Musiksteuerung", "mode-switch")], {default: 0});
const auraMain = (color) => ranged("RGBW-Reihe · Programm", "effect", [r(0, 3, color ? "Feste Farbe" : "Feste Farbe (Auswahl im nächsten Kanal)", color ? "no-function" : "color-macro"),
  ...numbered(49, "Programm", 4, 4, 199, "mode-switch"), r(200, 203, "Programme 1–49 nacheinander", "mode-switch"), r(204, 207, "Musiksteuerung 1", "mode-switch"), r(208, 255, "Musiksteuerung 2", "mode-switch")], {default: 0});
const auraSide = (color) => ranged("RGB-Reihe · Programm", "effect", [r(0, 2, color ? "Feste Farbe" : "Feste Farbe (Auswahl im nächsten Kanal)", color ? "no-function" : "color-macro"),
  ...numbered(66, "Programm", 3, 3, 200, "mode-switch"), r(201, 203, "Programme 1–66 nacheinander", "mode-switch"), r(204, 206, "Musiksteuerung 1", "mode-switch"), r(207, 255, "Musiksteuerung 2", "mode-switch")], {default: 0});
const side = rgb.map(item => ({...item, pixel: "rgb-1", name: `RGB-Reihe · ${item.name}`}));
const wheel7 = ["Rot", "Hellgrün", "Blau", "Grün", "Pink", "Orange", "Violett"];
const scroll = (name, fn, forward, back) => [r(128, 191, `${name} drehen · schnell bis langsam`, fn), r(192, 255, `${name} rückwärts drehen · langsam bis schnell`, fn)];
const modes3 = (auto, music, label = "Automatik") => ranged(label, "mode-switch", [idle(0, auto - 1), r(auto, music - 1, "Automatik", "automatic-motion"), r(music, 255, "Musiksteuerung", "automatic-motion")], {default: 0});
const afterFive = "Wird nach 5 Sekunden ausgelöst.";
const focusTail = [ch("Pan/Tilt-Tempo", "pan-tilt-speed"), dimmer, strobe(null),
  ranged("Farbrad", "color-wheel", [r(0, 159, "Farbe auswählen", "color-wheel"), r(160, 255, "Farbwechsel · langsam bis schnell", "color-wheel-rotation")], {default: 0}),
  ranged("Goborad", "gobo", [r(0, 119, "Festes Gobo", "gobo"), r(120, 255, "Goborad drehen · langsam bis schnell", "gobo-rotation")], {default: 0}),
  ranged("Prisma", "prism", [r(0, 99, "Aus", "no-function"), r(100, 127, "An", "prism"), r(128, 255, "Prisma drehen · langsam bis schnell", "prism-rotation")], {default: 0}),
  ranged("Siebenfarben-Effekt", "effect", [r(0, 126, "Aus", "no-function"), r(127, 255, "An", "effect")], {default: 0}), modes3(60, 160), lateReset(250, afterFive)];
const miniTail = [ranged("Farbrad", "color-wheel", [r(0, 139, "Feste Farbe", "color-wheel"), r(140, 255, "Farbwechsel · langsam bis schnell", "color-wheel-rotation")], {default: 0}),
  ranged("Goborad", "gobo", [r(0, 63, "Festes Gobo", "gobo"), r(64, 127, "Gobo-Shake", "gobo-shake"), r(128, 255, "Goborad drehen · langsam bis schnell", "gobo-rotation")], {default: 0}),
  strobe(null), dimmer, slowMove,
  ranged("Automatik", "mode-switch", [idle(0, 59), ...[4, 3, 2, 1].map((number, index) => r(60 + index * 25, 84 + index * 25, `Automatik ${number}`, "automatic-motion")),
    ...[1, 2, 3, 4].map((number, index) => r(160 + index * 25, index === 3 ? 255 : 184 + index * 25, `Musiksteuerung ${number}`, "automatic-motion"))], {default: 0}),
  lateReset(250, afterFive), ranged("LED-Ring", "effect", [idle(0, 4), r(5, 109, "Feste Farbe", "effect"), r(110, 255, "Programme", "effect")], {default: 0})];
const ringPairs = ["Rot + Grün", "Rot + Blau", "Grün + Blau"];
const spiderHead = [axis("Pan", "pan"), ch("Tilt 1", "tilt"), ch("Tilt 2", "tilt"), ch("Pan/Tilt-Tempo", "pan-tilt-speed"), dimmer,
  ranged("Shutter / Stroboskop", "shutter", [r(0, 7, "Stroboskop aus", "no-function"), r(8, 15, "Shutter offen", "shutter-open"), r(16, 131, "Stroboskop · langsam bis schnell", "strobe"),
    r(132, 139, "Shutter offen", "shutter-open"), r(140, 181, "Stroboskop-Effekt 1", "strobe"), r(182, 189, "Shutter offen", "shutter-open"), r(190, 231, "Stroboskop-Effekt 2", "strobe"),
    r(232, 239, "Shutter offen", "shutter-open"), r(240, 247, "Stroboskop-Effekt 3", "strobe"), r(248, 255, "Shutter offen", "shutter-open")])];
const spiderTail = ranged("Automatik und Reset", "mode-switch", [idle(0, 7), r(8, 63, "Automatik", "automatic-motion"), r(64, 127, "Musiksteuerung", "automatic-motion"), r(128, 255, "Reset", "reset")], {default: 0});

const light4meDevices = [
  light4me("accu-par-6x10w", "ACCU PAR 6x10W", "uplight", pro("L4M1438_LIGHT4ME_ACCU_PAR_6x10W_-_user_manual_PL_ENG.pdf"), "DMX structure", [
    mode("Rot, Grün, Blau", rgb), mode("RGBW", rgbw), mode("RGBWA", hex.slice(0, 5)), mode("RGBWA + UV", hex),
    mode("RGBW, Programme, Stroboskop", [...rgbw, ranged("Automatik", "mode-switch", [idle(0, 10), r(11, 255, "Automatik", "mode-switch")], {default: 0}), tempo, strobe(15), sound]),
    mode("RGBWA, Dimmer, Makros, Stroboskop", [...hex.slice(0, 5), ch("Dimmer RGBW", "dimmer"), ch("Dimmer Amber", "dimmer"), accuMacros, tempo, strobe(15), sound]),
    mode("RGBWA + UV, Dimmer, Makros, Stroboskop", [...rgbw, ch("Dimmer Amber", "dimmer"), ch("Dimmer UV", "dimmer"), ch("Dimmer RGBW", "dimmer"), ...hex.slice(4), accuMacros, tempo, strobe(15), sound])],
    {description: "Akku-Scheinwerfer 6 × 10 W RGBWA + UV."}),
  light4me("p4-ww", "P4 WW", "led-par", "https://www.mediaexpert.pl/products/files/74/7475354/Instrukcja-obslugi-LIGHT4ME-LED-Par-P4-WW.pdf", "DMX structure", [
    mode("Dimmer, Stroboskop, Programme, 4 Linsen", [dimmer, strobe(10, "0 bis 20 Hz."), ranged("Programm", "effect", [idle(0, 39), ...list(["Sprung", "Überblendung", "Puls", "Verlauf", "Automatik"], 40, 40, 239, "mode-switch"),
      r(240, 255, "Musiksteuerung", "mode-switch")], {default: 0}), ch("Tempo / Mikrofonempfindlichkeit", "effect-speed"), ...zones(4, "Linse", colors("warm-white"))])],
    {description: "Warmweißer Scheinwerfer mit vier Linsen.", pixels: zoneList(4, "Linse")}),
  light4me("black-par-7x10w-rgbwa", "BLACK PAR 7x10W RGBWA", "led-par", "https://www.mediaexpert.pl/products/files/44/4416764/instrukcja-obslugi-15112428.pdf", "TRYB DMX", [
    mode("Dimmer, RGBWA, Stroboskop, Programme", [dimmer, ...hex.slice(0, 5), strobe(9), ranged("Programm", "effect", [idle(0, 50), r(51, 100, "Farbsprung", "mode-switch"), r(101, 150, "Farbüberblendung", "mode-switch"),
      r(151, 200, "Farbpuls", "mode-switch"), r(201, 250, "Automatik", "mode-switch"), r(251, 255, "Musiksteuerung", "mode-switch")], {default: 0}), tempo])], {description: "7 × 10 W RGBWA."}),
  light4me("deco-bar-24-rgbw-v2", "DECO BAR 24 RGBW V2", "pixel-bar", pro("LIGHT4ME_DECO_BAR_24_RGBW_V2_-_instrukcja_obslugi_user_manual_PL_ENG.pdf"), "DMX structure", [
    mode("RGBW (C001)", rgbw), mode("Dimmer, RGBW (d001)", [dimmer, ...rgbw]),
    mode("Dimmer, RGBW, Stroboskop, Programme (H001)", [dimmer, ...rgbw, strobe(null), decoMacros, tempo], "8ch-h"),
    mode("2 Abschnitte RGBW (E001)", zones(2, "Abschnitt", rgbw), "8ch-e"), mode("4 Abschnitte RGBW (L001)", zones(4, "Abschnitt", rgbw)),
    mode("8 Abschnitte RGBW (P001)", zones(8, "Abschnitt", rgbw)), mode("Farben und Programme (A001)", [decoMacros, tempo])],
    {description: "LED-Bar mit 24 LEDs in bis zu 8 Abschnitten. In Klammern steht der Eintrag im Gerätemenü.", pixels: zoneList(8, "Abschnitt")}),
  light4me("aura-pixel-bar-24x3w", "AURA PIXEL BAR 24x3W", "pixel-bar", pro("LIGHT4ME_AURA_PIXEL_BAR_24x3W_-_instrukcja_obslugi_user_manual_PL_ENG.pdf"), "DMX structure", [
    mode("RGBW-Reihe und RGB-Reihe, Programme", [dimmer, strobe(9), ...rgbw, auraMain(true), tempo, ch("RGBW-Reihe · Hintergrundfarbe", "color-macro", {default: 0}), ...side,
      auraSide(true), ch("RGB-Reihe · Tempo", "effect-speed"), ch("RGB-Reihe · Hintergrundfarbe", "color-macro", {default: 0})]),
    mode("Geräteprogramme", [dimmer, strobe(9), auraMain(false), ch("RGBW-Reihe · Farbe / Tempo", "effect-parameter"), ch("RGBW-Reihe · Hintergrundfarbe", "color-macro", {default: 0}),
      auraSide(false), ch("RGB-Reihe · Farbe / Tempo", "effect-parameter"), ch("RGB-Reihe · Hintergrundfarbe", "color-macro", {default: 0})]),
    mode("8 Abschnitte RGBW, RGB-Reihe", [dimmer, strobe(9), ...zones(8, "Abschnitt", rgbw), ...side, auraSide(true),
      ch("RGB-Reihe · Tempo", "effect-speed"), ch("RGB-Reihe · Hintergrundfarbe", "color-macro", {default: 0})]),
    mode("8 Abschnitte RGBW, 16 Abschnitte RGB", [...zones(8, "Abschnitt", rgbw), ...auraCells(16)]),
    mode("8 Abschnitte RGBW, 32 Abschnitte RGB", [...zones(8, "Abschnitt", rgbw), ...auraCells(32)])],
    {description: "LED-Bar mit einer RGBW-Reihe (24 × 3 W) und einer RGB-Reihe.",
      pixels: [...zoneList(8, "Abschnitt"), ...Array.from({length: 32}, (_, index) => ({id: `rgb-${index + 1}`, name: `RGB ${index + 1}`}))]}),
  light4me("compact-pmh-7x8w", "COMPACT PMH 7x8W", "moving-head-wash", pro("L4M1206_LIGHT4ME_COMPACT_PMH_7x8W_-_instrukcja_obslugi_user_manual_PL_ENG.pdf"), "9", wash14(0, 0, 150), {description: "7 × 8 W RGBW."}),
  light4me("spider-head-6x10", "SPIDER HEAD 6x10", "moving-head-beam", pro("light4me_spider_head_6x10_-_instrukcja_obs_ugi_user_manual_pl_eng.pdf"), "10", [
    mode("RGBW gemeinsam", [...spiderHead, ...rgbw, spiderTail]), mode("RGBW je Leiste", [...spiderHead, ...zones(2, "Leiste", rgbw), spiderTail])],
    {description: "Zwei bewegliche Leisten mit je 3 × 10 W RGBW, gemeinsames Pan, zwei Tilt-Achsen.", pixels: zoneList(2, "Leiste")}),
  light4me("focus-100-beam", "FOCUS 100 BEAM", "moving-head-beam", pro("LIGHT4ME_FOCUS_100_BEAM_-_instrukcja_obs_ugi_user_manual_PL_ENG.pdf"), "9", [
    mode("16-Bit-Bewegung", [...move16(540, 180), ...focusTail]), mode("Kompakt", [...move(540, 180), ...focusTail])],
    {description: "100 W LED, 8 Farben, 12 Gobos, Prisma, Pan 540°, Tilt 180°."}),
  light4me("100-spot-ring", "100 SPOT RING", "moving-head-spot", pro("L4M1091_LIGHT4ME_100_SPOT_RING_-_user_manual_PL_ENG.pdf"), "12", [mode("Alle Funktionen", [...move16(0, 0), slowMove, dimmer, strobe(0),
    ranged("Farbrad", "color-wheel", [r(0, 15, "Offen", "color-wheel"), ...list(wheel7, 16, 16, 127, "color-wheel"), ...scroll("Farbrad", "color-wheel-rotation")], {default: 0}),
    ranged("Goborad", "gobo", [r(0, 7, "Offen", "gobo"), ...numbered(7, "Gobo", 8, 8, 63, "gobo"),
      ...[[64, 73, 7], [74, 82, 6], [83, 91, 5], [92, 100, 4], [101, 109, 3], [110, 118, 2], [119, 127, 1]].map(([a, b, number]) => r(a, b, `Gobo ${number} Shake`, "gobo-shake")),
      ...scroll("Goborad", "gobo-rotation")], {default: 0}),
    ranged("Prisma", "prism", [r(0, 7, "Aus", "no-function"), r(8, 127, "An", "prism"), r(128, 255, "Prisma drehen · langsam bis schnell", "prism-rotation")], {default: 0}),
    ranged("LED-Ring · Farbe", "effect", [r(0, 31, "Aus", "no-function"), ...list(["Rot", "Grün", "Blau", ...ringPairs, "Rot + Grün + Blau"], 32, 32, 255, "effect")], {default: 0}),
    ranged("LED-Ring · Effekt", "effect", [idle(0, 4), ...[[5, 30], [31, 56], [57, 82], [83, 105], [106, 131], [132, 157], [158, 183], [184, 209], [210, 234], [235, 255]]
      .map(([a, b], index) => r(a, b, `Effekt ${index + 1}`, "effect"))], {default: 0}), ch("LED-Ring · Tempo", "effect-speed"), modes3(50, 201), lateReset(241, afterFive)])],
    {description: "100-W-Spot mit LED-Ring, 7 Farben, 7 Gobos, Prisma."}),
  light4me("red-line-spot-120w", "RED LINE SPOT 120W", "moving-head-spot", pro("light4me_red_line_spot_120w_-_instrukcja_obs_ugi_user_manual_pl_eng.pdf"), "PDF 5–6", [mode("Alle Funktionen", [...move16(540, 270), slowMove, dimmer, strobe(null),
    ranged("Farbrad", "color-wheel", [r(0, 7, "Offen", "color-wheel"), ...[[8, 15], [16, 23], [24, 31], [32, 39], [40, 47], [48, 55], [56, 63], [64, 71], [72, 79], [80, 87], [88, 96], [97, 104], [105, 112], [113, 127]]
      .map(([a, b], index) => r(a, b, `Farbe ${index + 1}`, "color-wheel")), ...scroll("Farbrad", "color-wheel-rotation")], {default: 0}),
    ranged("Goborad", "gobo", [r(0, 15, "Offen", "gobo"), ...numbered(7, "Gobo", 16, 16, 127, "gobo"), ...scroll("Goborad", "gobo-rotation")], {default: 0}),
    ranged("Prisma", "prism", [r(0, 7, "An (laut Anleitung)", "prism"), r(8, 127, "Aus (laut Anleitung)", "prism", "Ungewöhnlich, aber so steht es in der Anleitung."),
      r(128, 255, "Prisma drehen · langsam bis schnell", "prism-rotation")], {default: 0}),
    ch("Fokus", "focus"), ranged("LED-Ring", "effect", [idle(0, 7), ...list(["Rot", "Grün", "Blau", ...ringPairs], 18, 8, 115, "effect"), r(116, 120, "Rot + Grün + Blau", "effect"),
      ...numbered(8, "Effekt", 15, 121, 255, "effect")], {default: 0}), modes3(50, 150), lateReset(241, afterFive)])],
    {description: "120-W-Spot mit LED-Ring, 14 Farben, 7 Gobos, Prisma, Pan 540°, Tilt 270°."}),
  light4me("mini-spot-60-ring", "MINI SPOT 60 RING", "moving-head-spot", pro("light4me_mini_spot_60_ring_Bedienungsanleitung.pdf"), "6", [
    mode("16-Bit-Bewegung", [...move16(0, 0), ...miniTail]), mode("Kompakt", [...move(0, 0), ...miniTail])], {description: "Kleiner 60-W-Spot mit LED-Ring."})
];
function auraCells(count) {
  return Array.from({length: count}, (_, index) => rgb.map(item => ({...item, pixel: `rgb-${index + 1}`, name: `RGB ${index + 1} · ${item.name}`}))).flat();
}
module.exports = [...algamDevices, ...light4meDevices];
