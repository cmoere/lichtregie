// Channel assignments are transcribed from the linked manufacturer documents.
const ch = (name, fn, extra = {}) => ({name, function: fn, ...extra});
const r = (min, max, name, fn, description) => ({min, max, name, function: fn, ...(description ? {description} : {})});
const off = (min, max) => r(min, max, "Keine Funktion", "no-function");
const ranges = (name, fn, entries, extra) => ch(name, fn, {ranges: entries, ...extra});
const mode = (name, channels, id = `${channels.length}ch`) => ({id, name, channels});
const profile = (manufacturer, id, model, type, websiteUrl, manualUrl, page, modes, extra = {}) => ({
  id: `extra-${manufacturer.toLowerCase()}-${id}`, manufacturer, model, type, websiteUrl, manualUrl, modes,
  sources: [{id: "manual", title: `${manufacturer} ${model} · DMX-Kanalbelegung`, url: manualUrl, page, status: "manual"}],
  ...extra
});
const dimmer = ch("Dimmer", "dimmer");
const dimmer16 = [ch("Dimmer", "dimmer", {fine: 2}), ch("Dimmer fein", "fine")];
const tw = [ch("Kaltweiß", "cold-white"), ch("Warmweiß", "warm-white")];
const rgb = [ch("Rot", "red"), ch("Grün", "green"), ch("Blau", "blue")];
const rgbw = [...rgb, ch("Weiß", "white")];
const shutterOpen = (min, max) => r(min, max, "Shutter offen", "shutter-open");
const shutterClosed = (min, max) => r(min, max, "Shutter geschlossen", "shutter-closed");
const strobe = (min, max, name = "Stroboskop · langsam bis schnell") => r(min, max, name, "strobe");
const swatch = (min, max, name) => r(min, max, name, "color-macro");
const kelvin = (min, max, name) => r(min, max, name, "color-temperature");
const setting = (min, max, name, duration) => r(min, max, name, "control", duration && `${duration} s halten, laut Hersteller.`);
const hall = uuid => `https://portal.adamhall.com/api/downloadcenter/article/download/${uuid}`;
const cameo = (id, model, type, category, uuid, page, modes, extra) => profile("Cameo", id, model, type,
  `https://www.cameolight.com/en/${category}`, hall(uuid), page, modes, extra);

const simpleShutter = ranges("Shutter / Stroboskop", "shutter", [shutterOpen(0, 5), strobe(6, 255)]);
const cameoShutter = (early) => ranges("Shutter / Stroboskop", "shutter", [
  shutterOpen(0, 5), shutterClosed(6, 10), ...early,
  strobe(80, 102, "Zufälliges Stroboskop"), strobe(103, 127, "Stroboskop mit Unterbrechungen"),
  strobe(128, 250), shutterOpen(251, 255)
], {blackout: 6});
const qSpotShutter = cameoShutter([
  strobe(11, 33, "Zufälliger Puls"), strobe(34, 56, "Zufällige Aufblendung"), strobe(57, 79, "Zufällige Abblendung")
]);
const rootShutter = cameoShutter([
  strobe(11, 22, "Auf- und Abblendung"), strobe(23, 33, "Zufällige Auf- und Abblendung"),
  strobe(34, 45, "Aufblendung"), strobe(46, 56, "Zufällige Aufblendung"),
  strobe(57, 68, "Abblendung"), strobe(69, 79, "Zufällige Abblendung")
]);
const curve = ranges("Dimmerkurve", "control", [
  off(0, 5), setting(6, 63, "Linear"), setting(64, 127, "Exponentiell"),
  setting(128, 191, "Logarithmisch"), setting(192, 255, "S-Kurve")
]);
const qSpotCct = ranges("Farbtemperatur", "color-temperature", [off(0, 5), kelvin(6, 255, "Kaltweiß bis Warmweiß")]);
const qSpot = cameo("q-spot-40-tw", "Q-SPOT 40 TW", "led-par", "spot/q-spot-40-tw-clqs40tw",
  "cc5443b2-fb03-40ea-af2e-d180fb352d87", "1–2", [
    mode("Dimmer", [dimmer]), mode("Kaltweiß und Warmweiß", tw),
    mode("3-1 · Dimmer, Farbtemperatur, Stroboskop", [dimmer, qSpotCct, simpleShutter], "3ch-1"),
    mode("3-2 · Dimmer, Kaltweiß, Warmweiß", [dimmer, ...tw], "3ch-2"),
    mode("Erweitert (16 Bit)", [...dimmer16, qSpotShutter, ...tw, qSpotCct,
      ranges("Dimmerverhalten", "control", [off(0, 5), setting(6, 127, "LED"), setting(128, 255, "Halogen")]), curve])
  ]);

const rootCct = override => ranges("Farbtemperatur", "color-temperature", [
  ...(override ? [off(0, 8), kelvin(9, 9, "Warmweiß")] : [kelvin(0, 0, "Warmweiß")]),
  kelvin(override ? 10 : 1, 87, "Warmweiß bis 3200 K"),
  kelvin(88, 88, "3200 K"), kelvin(89, 128, "3200 bis 4000 K"),
  kelvin(129, 129, "4000 K"), kelvin(130, 169, "4000 bis 5600 K"),
  kelvin(170, 170, "5600 K"), kelvin(171, 210, "5600 bis 6500 K"),
  kelvin(211, 211, "6500 K"), kelvin(212, 251, "6500 K bis Kaltweiß"), kelvin(252, 255, "Kaltweiß")
]);
const rootMusic = ranges("Musiksteuerung", "mode-switch", [
  off(0, 5), r(6, 255, "Musiksteuerung", "mode-switch", "Steuert den Stroboskopeffekt über das interne Mikrofon.")
]);
const rootDelay = ranges("DMX Delay", "timing", [off(0, 5), r(6, 255, "0,1 bis 2,0 s", "timing")]);
const rootModes = [
  mode("Dimmer", [dimmer]), mode("Kaltweiß und Warmweiß", tw),
  mode("3-1 · Dimmer, Stroboskop, Musiksteuerung", [dimmer, rootShutter, rootMusic], "3ch-1"),
  mode("3-2 · Dimmer, Stroboskop, Farbtemperatur", [dimmer, simpleShutter, rootCct(false)], "3ch-2"),
  mode("Erweitert (16 Bit)", [...dimmer16, rootShutter, ...tw, rootCct(true), rootMusic])
];
const root = cameo("root-par-tw", "ROOT PAR TW", "led-par", "par/root-par-tw-clrootpartw",
  "0453ce1f-84bb-490a-b429-7ea6fe070c07", "1–5", [
    ...rootModes,
    ...rootModes.map(base => mode(`${base.name} + DMX Delay`,
      [...base.channels, rootDelay], `${base.id}-delay`))
  ], {firmware: "ab 1.1"});

const f1Pwm = [800, 1200, 2000, 3600, 12000, 25000];
const f1Settings = ranges("Geräteeinstellungen", "control", [
  off(0, 5), setting(6, 127, "Dimmerverhalten LED", 5), setting(128, 191, "Dimmerverhalten Halogen", 5),
  setting(192, 196, "Lüfter automatisch", 5), setting(197, 201, "Lüfter aus", 3),
  setting(202, 206, "Lüfter niedrig", 3), setting(207, 211, "Lüfter mittel", 3), setting(212, 218, "Lüfter hoch", 3),
  ...f1Pwm.map((hz, index) => setting(219 + index * 5, index === 5 ? 249 : 223 + index * 5, `PWM ${hz} Hz`, 5)),
  off(250, 255)
]);
const f1 = cameo("f1-t", "F1 T", "fresnel", "fresnel/f1-t-clf1t",
  "18d7ff29-7883-4ea7-ab3e-43812f45667e", "75–76", [
    mode("Dimmer", [dimmer]), mode("Dimmer (16 Bit)", dimmer16, "2ch-fine"),
    mode("Dimmer und Stroboskop", [dimmer, qSpotShutter], "2ch-strobe"),
    mode("Dimmer, Stroboskop, Dimmerverhalten", [dimmer, qSpotShutter,
      ranges("Dimmerverhalten", "control", [off(0, 5), setting(6, 127, "LED", 5), setting(128, 191, "Halogen", 5), off(192, 255)])]),
    mode("Dimmerkurve und Geräteeinstellungen", [dimmer, qSpotShutter, curve, f1Settings]),
    mode("Geräteeinstellungen (16 Bit)", [...dimmer16, qSpotShutter, curve, f1Settings])
  ]);

const haze = cameo("instant-haze-1400-g2", "INSTANT HAZE 1400 G2", "hazer",
  "haze-machines/instant-haze-1400-g2-clih1400g2", "4b96e4b4-ca88-4afa-be0e-f4236730c4cd", "126", [
    mode("Haze und Lüfter", [ranges("Haze-Menge", "haze", [off(0, 2), r(3, 255, "Haze-Menge", "haze")]), ch("Lüfter", "fan")])
  ]);
const fogChannel = ranges("Nebelmenge", "fog", [off(0, 5), r(6, 255, "Nebelmenge", "fog")]);
const fog = cameo("instant-fog-1700-t-pro", "INSTANT FOG 1700 T PRO", "fog",
  "fog-machines/instant-fog-1700-t-pro-clif1700tpro", "e19879c2-c074-4ce0-be0a-dd3e66f62ab5", "57", [
    mode("Nebelmenge", [fogChannel]),
    mode("Nebelmenge und Timer", [fogChannel, ranges("Timer-Intervall", "timing", [
      r(0, 5, "Dauerbetrieb", "timing"), r(6, 255, "1 bis 60 s", "timing")
    ]), ranges("Timer-Dauer", "timing", [r(0, 255, "1 bis 60 s", "timing")])])
  ]);

const adjShutter = ranges("Shutter / Stroboskop", "shutter", [
  shutterClosed(0, 31), shutterOpen(32, 63), strobe(64, 95), shutterOpen(96, 127),
  strobe(128, 159, "Puls · langsam bis schnell"), shutterOpen(160, 191),
  strobe(192, 223, "Zufälliges Stroboskop"), shutterOpen(224, 255)
], {blackout: 0});
const centry = name => `https://assets.centryngroup.com/dl/files/${name}.pdf`;
const dimmerPresets = ["Standard", "Bühne", "TV", "Architektur", "Theater", "Bühne 2"];
const dimmerDelays = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const delayRanges = (delays, first) => delays.map((seconds, index) =>
  r(first + index, first + index, `${String(seconds).replace(".", ",")} s`, "timing"));
const elationTiming = ranges("Dimmermodus / Verzögerung", "timing", [
  ...dimmerPresets.map((name, index) => r(index ? index * 20 + 1 : 0, (index + 1) * 20, name, "timing")),
  ...delayRanges(dimmerDelays, 121), r(142, 255, "Standardwert", "timing")
]);
const elationRefreshRates = [900, 1000, 1100, 1200, 1300, 1400, 1500, 2500, 4000, 5000, 10000, 15000, 20000, 25000];
const elationSettings = ranges("PWM-Frequenz und Dimmerkurve", "control", [
  off(0, 100), ...elationRefreshRates.map((hz, index) => setting(101 + index * 5, 105 + index * 5, `PWM ${hz} Hz`, 5)),
  off(171, 200), setting(201, 210, "Linear"), setting(211, 220, "Quadratisch"),
  setting(221, 230, "Invers quadratisch"), setting(231, 240, "S-Kurve"), off(241, 255)
]);
const elationModes = [
  mode("Dimmer", [dimmer]), mode("Dimmer (16 Bit)", dimmer16),
  mode("Dimmer, Stroboskop, Dimmermodus", [dimmer, adjShutter, elationTiming]),
  mode("Standard (16 Bit)", [...dimmer16, adjShutter, elationTiming]),
  mode("Extended (16 Bit)", [...dimmer16, adjShutter, elationTiming, elationSettings])
];
const elation = [[4, "KLF048__DL__009"], [6, "KLF060__DL__004"]].map(([number, document]) =>
  profile("Elation", `kl-fresnel-${number}-cw`, `KL Fresnel ${number} CW`, "fresnel",
    `https://www.elationlighting.com/products/kl-fresnel-${number}-cw`, centry(document), "1–2", elationModes,
    {firmware: "ab 1.03"}));

const adjMacroColors = [
  "Aus", "R", "G", "B", "W", "A", "UV", "R+G", "R+B", "R+W", "R+A", "R+UV", "G+B", "G+W", "G+A", "G+UV",
  "B+W", "B+A", "B+UV", "W+A", "W+UV", "A+UV", "R+G+B", "R+G+W", "R+G+A", "R+G+UV", "R+B+W", "R+B+A",
  "R+B+UV", "R+W+A", "R+W+UV", "R+A+UV", "G+B+W", "G+B+A", "G+B+UV", "G+W+A", "G+W+UV", "G+A+UV",
  "B+W+A", "B+W+UV", "B+A+UV", "W+A+UV", "R+G+B+W", "R+G+B+A", "R+G+B+UV", "R+G+W+A", "R+G+W+UV",
  "R+G+A+UV", "R+B+W+A", "R+B+W+UV", "R+B+A+UV", "R+W+A+UV", "G+B+W+A", "G+B+W+UV", "G+B+A+UV",
  "G+W+A+UV", "B+W+A+UV", "R+G+B+W+A", "R+G+B+W+UV", "R+G+B+A+UV", "R+G+W+A+UV", "R+B+W+A+UV",
  "G+B+W+A+UV", "R+G+B+W+A+UV"
];
const adjMix = [...rgbw, ch("Amber", "amber"), ch("UV", "uv")];
const adjMacro = ranges("Farbmakro", "color-macro", [
  off(0, 3), ...adjMacroColors.slice(1).map((name, index) => swatch(4 + index * 4, 7 + index * 4, name))
]);
const adjCct = [
  ch("Farbtemperatur", "color-temperature", {physicalMin: 2300, physicalMax: 9900, unit: "K"}),
  ranges("Farbtemperatur · Festwerte", "color-temperature", [
    off(0, 22), ...Array.from({length: 77}, (_, index) => kelvin(23 + index, 23 + index, `${(23 + index) * 100} K`)),
    off(100, 255)
  ])
];
const adjProgram = [
  ranges("Interne Programme", "mode-switch", [
    off(0, 10), r(11, 25, "Programm 1", "mode-switch"),
    setting(26, 26, "Widersprüchliche Zuordnung in der Anleitung"),
    ...[[27, 43], [44, 60], [61, 76], [77, 93], [94, 110], [111, 126], [127, 143], [144, 160],
      [161, 176], [177, 193], [194, 210], [211, 226]].map(([min, max], index) => r(min, max, `Programm ${index + 2}`, "mode-switch")),
    off(227, 255)
  ]), ch("Programmtempo", "effect-speed"), ch("Programmüberblendung", "effect-duration")
];
const adjDimmerSetup = [
  ranges("Dimmermodus / Verzögerung", "timing", [
    r(0, 20, "Gerätemenü", "timing"),
    ...dimmerPresets.map((name, index) => r(21 + index * 20, 40 + index * 20, name, "timing")),
    ...delayRanges(dimmerDelays.slice(1), 141), r(161, 255, "Gerätemenü", "timing")
  ]),
  ranges("Dimmerkurve", "control", [
    setting(0, 20, "Quadratisch"), setting(21, 40, "Linear"), setting(41, 60, "Invers quadratisch"),
    setting(61, 80, "S-Kurve"), off(81, 255)
  ], {default: 81})
];
const adjIntensity8 = [adjShutter, dimmer];
const adjIntensity16 = coarse => [adjShutter, ch("Dimmer", "dimmer", {fine: coarse + 1}), ch("Dimmer fein", "fine")];
const element = profile("ADJ", "element-h-ip", "Element H IP", "uplight", "https://www.adj.com/products/element-h-ip",
  centry("ELEMENTHIP_USERMANUAL"), "23–28", [
    mode("RGBWA + UV", adjMix), mode("RGBWA + UV, Shutter und Dimmer", [...adjMix, ...adjIntensity8]),
    mode("Dimmer (16 Bit)", [...adjMix, ...adjIntensity16(8)]),
    mode("Farbmakros und Farbtemperatur", [...adjMix, adjMacro, ...adjCct, ...adjIntensity16(11)]),
    mode("Programme und Dimmerkurve", [...adjMix, ...adjIntensity16(8), ...adjProgram, ...adjDimmerSetup]),
    mode("Farbmakros und Programme", [...adjMix, adjMacro, ...adjCct, ...adjIntensity16(11), ...adjProgram]),
    mode("Erweitert", [...adjMix, adjMacro, ...adjCct, ...adjIntensity16(11), ...adjProgram, ...adjDimmerSetup])
  ], {description: "Die Herstellertabelle ordnet DMX-Wert 26 auf dem Programmkanal zwei Programmen zu. Der Wert ist als widersprüchlich markiert."});
const h2o = profile("ADJ", "h2o-dmx-ir", "H2O DMX IR", "effect", "https://www.adj.com/products/h2o-dmx-ir",
  centry("H2O181__DL__001"), "14", [mode("Dimmer, Effektrad, Farbrad", [
    ch("Dimmer", "dimmer", {min: 1, default: 1, blackout: 1}), ranges("Drehung des Effektrads", "rotation", [
      r(0, 9, "Stopp", "rotation"), r(10, 120, "Im Uhrzeigersinn · schnell bis langsam", "rotation"),
      r(121, 134, "Stopp", "rotation"), r(135, 245, "Gegen Uhrzeigersinn · langsam bis schnell", "rotation"),
      r(246, 255, "Stopp", "rotation")
    ]),
    ranges("Farbrad", "color-wheel", [
      ...["Weiß", "Weiß + Orange", "Orange", "Orange + Grün", "Grün", "Grün + Blau", "Blau", "Blau + Gelb",
        "Gelb", "Gelb + Violett", "Violett", "Violett + Weiß"].map((name, index) =>
        r(index * 11, index === 11 ? 127 : index * 11 + 10, name, "color-wheel")),
      r(128, 187, "Gegen Uhrzeigersinn · schnell bis langsam", "color-wheel-rotation"),
      r(188, 196, "Stopp", "color-wheel-rotation"),
      r(197, 255, "Im Uhrzeigersinn · langsam bis schnell", "color-wheel-rotation")
    ])
  ])], {description: "Die DMX-Tabelle dokumentiert Wert 1 als 0 % Helligkeit. Wert 0 ist für den Dimmer nicht angegeben."});

const klsPixels = Array.from({length: 4}, (_, index) => ({id: `spot-${index + 1}`, name: `Spot ${index + 1}`}));
const spots = channels => klsPixels.flatMap(pixel => channels.map(channel =>
  ({...channel, name: `${pixel.name} · ${channel.name}`, pixel: pixel.id})));
const klsStrobe = name => ranges(name, "strobe", [off(0, 9), strobe(10, 255)]);
const klsProgramSpeed = ch("Programmtempo", "effect-speed");
const kls60Programs = ranges("Programme", "mode-switch", [
  off(0, 14),
  ...Array.from({length: 24}, (_, index) => r(15 + index * 10, index === 23 ? 255 : 24 + index * 10,
    index < 12 ? `Automatik ${index + 1}` : `Musiksteuerung ${index - 11}`, "mode-switch"))
]);
const eurolite = (id, model, article, slug, document, page, modes) => profile("Eurolite", id, model, "led-bar",
  `https://www.steinigke.de/mpn${article}-${slug}.html`,
  `https://www.steinigke.de/download/${article}-Anleitung-${document}-${slug}-de_en.pdf`, page, modes,
  {description: `Kompakt-Lichtset mit vier einzeln adressierbaren Spots. Steinigke-Artikelnummer ${article}.`, pixels: klsPixels});
const kls60 = eurolite("led-kls-60-ww", "LED KLS-60 WW", "42109602", "eurolite-led-kls-60-ww-kompakt-lichtset", "127689-1.0000", "14–15", [
  mode("Gesamtdimmer", [dimmer]), mode("Gesamtdimmer und Programme", [dimmer, kls60Programs, klsProgramSpeed]),
  mode("Vier Einzeldimmer", spots([dimmer])),
  mode("Vier Einzeldimmer und Stroboskop", [...spots([dimmer]), klsStrobe("Stroboskop")]),
  mode("Vier Einzeldimmer und Programme", [...spots([dimmer]), klsStrobe("Stroboskop"), kls60Programs, klsProgramSpeed]),
  mode("Dimmer und Stroboskop je Spot", spots([dimmer, klsStrobe("Stroboskop")]))
]);
const kls180Colors = [
  [10, 19, "Rot"], [20, 29, "Grün"], [30, 39, "Blau"], [40, 49, "Weiß"], [50, 59, "Gelb"], [60, 69, "Magenta"],
  [70, 79, "Cyan"], [80, 89, "Dunkelorange"], [90, 109, "Grüngelb"], [110, 119, "Lachs"], [120, 129, "Türkis"],
  [130, 139, "Hellgrün"], [140, 149, "Orange"], [150, 159, "Strohgelb"], [160, 169, "Lavendel"],
  [170, 179, "Hellblau"], [180, 189, "Dunkelblau"], [190, 199, "Pink"], [200, 209, "Kaltweiß"], [210, 219, "Warmweiß"]
];
const kls180Palette = ranges("Farbvorgabe", "color-macro", [
  off(0, 9), ...kls180Colors.map(([min, max, name]) => swatch(min, max, name)),
  r(220, 229, "Farbüberblendung", "mode-switch"), r(230, 255, "Farbwechsel", "mode-switch")
]);
const kls180Program = split => ranges("Programme", "mode-switch", [
  off(0, 9), r(10, split - 1, "Automatik mit Tempo", "mode-switch"), r(split, 255, "Musiksteuerung mit Tempo", "mode-switch")
]);
const kls180SpotStrobe = klsStrobe("Stroboskop der Spots");
const kls180LedStrobe = klsStrobe("Stroboskop der Zusatz-LEDs");
const kls180 = eurolite("akku-kls-180", "AKKU KLS-180", "41701000", "eurolite-akku-kls-180-kompakt-lichtset", "128960-1.0000", "17–18", [
  mode("RGB gesamt", rgb), mode("RGBW gesamt", rgbw),
  mode("Farbvorgaben je Spot", [dimmer, kls180SpotStrobe, ...spots([kls180Palette]), kls180LedStrobe, kls180Program(100)]),
  mode("RGBW je Spot", [dimmer, kls180SpotStrobe, ch("Programmtempo der Zusatz-LEDs", "effect-speed"),
    kls180LedStrobe, ...spots(rgbw), kls180Program(130)])
]);

module.exports = [qSpot, root, f1, haze, fog, ...elation, element, h2o, kls60, kls180];
