export const fixtureTypes = [
  ["moving-head", "Moving Head"], ["moving-head-wash", "Moving Head Wash"], ["moving-head-spot", "Moving Head Spot"],
  ["moving-head-beam", "Moving Head Beam"], ["moving-head-hybrid", "Moving Head Hybrid"], ["scanner", "Scanner"],
  ["led-par", "LED-PAR"], ["led-bar", "LED-Bar"], ["led-strip", "LED-Streifen"], ["pixel-bar", "Pixel-Bar"],
  ["matrix", "LED-Matrix"], ["panel", "LED-Panel"], ["wash", "Wash Light"], ["strobe", "Stroboskop"],
  ["blinder", "Blinder"], ["profile-spot", "Profilscheinwerfer"], ["followspot", "Verfolger"],
  ["fresnel", "Fresnel"], ["halogen", "Halogen"], ["dimmer", "Dimmer / Dimmerpack"], ["relay-pack", "Relay Pack"],
  ["switch-pack", "Switchpack"], ["color-changer", "Farbwechsler"], ["fog", "Nebelmaschine"],
  ["hazer", "Hazer"], ["effect", "Effektgerät"], ["fan", "Ventilator"], ["laser", "Laser"],
  ["rgb", "RGB"], ["rgbw", "RGBW"], ["rgbww", "RGBWW"], ["dmx-channel", "Einzelner DMX-Kanal"],
  ["halogen-par","Halogen-PAR"], ["led-tube","LED-Tube"], ["table-light","Tischleuchte"], ["uplight","Uplight"],
  ["fazer","Fazer"], ["low-fog","Bodennebelmaschine"], ["mirror-ball","Spiegelkugel"],
  ["dmx-interface","DMX-Interface"], ["dmx-splitter","DMX-Splitter"], ["dmx-node","DMX-Node"],
  ["truss","Traverse"], ["power-distributor","Stromverteiler"], ["emergency-light","Notleuchte"],
  ["exit-light","Rettungszeichenleuchte"], ["custom", "Benutzerdefiniert"]
].map(([id, name]) => ({id, name}));

export const functionNames = Object.freeze({
  dimmer: "Dimmer", red: "Rot", green: "Grün", blue: "Blau", white: "Weiß", "warm-white": "Warmweiß",
  "cold-white": "Kaltweiß", amber: "Amber", uv: "UV", lime: "Limettengrün", cyan: "Cyan", magenta: "Magenta",
  yellow: "Gelb", indigo: "Indigo", "color-wheel": "Farbrad", "color-macro": "Farbmakro",
  "color-temperature": "Farbtemperatur", "color-wheel-rotation": "Farbradrotation", pan: "Pan", tilt: "Tilt",
  "pan-fine": "Pan fein", "tilt-fine": "Tilt fein", "pan-continuous": "Pan-Endlosdrehung",
  "tilt-continuous": "Tilt-Endlosdrehung", "pan-tilt-speed": "Pan/Tilt-Geschwindigkeit", focus: "Fokus",
  zoom: "Zoom", iris: "Iris", frost: "Frost", prism: "Prisma", "prism-rotation": "Prismendrehung", gobo: "Gobo",
  "gobo-rotation": "Goborotation", "gobo-shake": "Gobo-Shake", "beam-angle": "Abstrahlwinkel",
  "beam-position": "Strahlposition", "framing-blade": "Blendenschieber", "framing-rotation": "Blendenschieber-Drehung",
  shutter: "Shutter", "shutter-open": "Shutter offen", "shutter-closed": "Shutter geschlossen", strobe: "Stroboskop",
  "strobe-speed": "Stroboskopgeschwindigkeit", "strobe-duration": "Stroboskopdauer", speed: "Geschwindigkeit",
  effect: "Effekt", "effect-speed": "Effektgeschwindigkeit", "effect-duration": "Effektdauer",
  "effect-parameter": "Effektparameter", "sound-sensitivity": "Mikrofonempfindlichkeit", rotation: "Drehung",
  "automatic-motion": "Automatische Bewegung",
  timing: "Zeit", fan: "Lüfter", fog: "Nebel", "fog-type": "Nebelart", haze: "Haze", relay: "Relais",
  laser: "Laser", reset: "Reset", "factory-reset": "Werkseinstellungen", "lamp-on": "Lampe einschalten",
  "lamp-off": "Lampe ausschalten", "lamp-control": "Lampenkontrolle", calibration: "Kalibrierung",
  service: "Service", maintenance: "Wartung", control: "Gerätesteuerung", "mode-switch": "Moduswechsel",
  "firmware-update": "Firmware-Update", "no-function": "Keine Funktion", fine: "Feinkanal", custom: "Benutzerdefiniert"
});

export function isDangerousFunction(functionId) {
  return typeof functionId === "string" && /^(?:reset|factory-reset|lamp-on|lamp-off|lamp-control|calibration|service|maintenance|control|mode-switch|laser|firmware-update|automatic-motion|strobe)(?:$|-)/.test(functionId);
}

const colorFunctions = new Set(["red", "green", "blue", "white", "warm-white", "cold-white", "amber", "uv",
  "lime", "cyan", "magenta", "yellow", "indigo"]);
const cleanText = value => typeof value === "string" ? value.trim() : "";
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const entries = value => record(value) ? Object.entries(value) : [];
const allowedId = /^[a-z\d][a-z\d_-]{0,127}$/i;
const allowedKey = /^[a-z][a-z\d]*(?:-[a-z\d]+)*$/;
const byte = value => Number.isInteger(value) && value >= 0 && value <= 255;
const slot = value => Number.isInteger(value) && value >= 1 && value <= 512;
const finite = value => typeof value === "number" && Number.isFinite(value);
const optional = value => value === undefined || value === null || value === "";

function webUrl(value) {
  if (typeof value !== "string") return false;
  try { return ["http:", "https:"].includes(new URL(value).protocol); }
  catch { return false; }
}

function slug(value) {
  return cleanText(value).toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu, "").replaceAll("ß", "ss")
    .replace(/[^a-z\d]+/g, "-").replace(/^-|-$/g, "").slice(0, 100).replace(/-$/, "");
}

function functionGroup(functionId) {
  if (functionId === "dimmer") return "intensity";
  if (colorFunctions.has(functionId) || functionId.startsWith("color-")) return "color";
  if (/^(?:pan|tilt)(?:$|-)/.test(functionId)) return "position";
  if (/^(?:focus|zoom|iris|frost|prism|beam|framing)(?:$|-)/.test(functionId)) return "beam";
  if (/^gobo(?:$|-)/.test(functionId)) return "gobo";
  if (/^(?:shutter|strobe)(?:$|-)/.test(functionId)) return "shutter";
  if (isDangerousFunction(functionId) || functionId === "relay") return "control";
  if (/^(?:fog|haze|fan)(?:$|-)/.test(functionId)) return "environmental";
  if (/^(?:effect|sound|rotation|speed|timing)(?:$|-)/.test(functionId)) return "effect";
  return "";
}

export function validateProfile(input) {
  if (!record(input)) return ["Das Geräteprofil muss ein Objekt sein."];
  const issues = [];
  const issue = (where, message) => issues.push(`${where}: ${message}`);
  function readList(value, where, required = false) {
    if (!Array.isArray(value)) {
      if (!optional(value) || required) issue(where, "Liste erwartet.");
      return [];
    }
    if (required && !value.length) issue(where, "Mindestens ein Eintrag ist erforderlich.");
    return value;
  }
  function checkText(value, where, required = false) {
    if ((!optional(value) && typeof value !== "string") || (required && !cleanText(value))) {
      issue(where, required ? "Text ist erforderlich." : "Text erwartet.");
    }
  }
  function checkId(value, where, ids) {
    if (typeof value !== "string" || !allowedId.test(value)) issue(where, "Ungültige Kennung.");
    else if (ids?.has(value)) issue(where, `Kennung ${value} ist doppelt vorhanden.`);
    else ids?.add(value);
  }
  function checkKey(value, where) {
    if (!optional(value) && (typeof value !== "string" || !allowedKey.test(value))) {
      issue(where, "Kleinbuchstaben, Zahlen und Bindestriche erwartet.");
    }
  }
  function checkUrl(value, where) {
    if (!optional(value) && !webUrl(value)) issue(where, "HTTP- oder HTTPS-Adresse erwartet.");
  }
  function checkSourceIds(value, where, validIds) {
    const ids = readList(value, where);
    for (const id of ids) {
      if (!validIds.has(id)) issue(where, `Unbekannte Quellenkennung ${cleanText(id) || "(leer)"}.`);
    }
  }
  checkId(input.id, "Profilkennung");
  checkText(input.model, "Gerätemodell", true);
  checkKey(input.type, "Gerätetyp");
  if (!optional(input.revision) && (!Number.isSafeInteger(input.revision) || input.revision < 1)) {
    issue("Revision", "Positive ganze Zahl erwartet.");
  }
  for (const [key, label] of [["manufacturer", "Hersteller"], ["description", "Beschreibung"],
    ["deviceVersion", "Geräteversion"], ["firmware", "Firmware"]]) checkText(input[key], label);
  for (const [key, label] of [["manualUrl", "Handbuch"], ["websiteUrl", "Produktseite"], ["imageUrl", "Bild"]]) {
    checkUrl(input[key], label);
  }
  readList(input.physical, "Physische Daten").forEach((value, i) => {
    const where = `Physischer Eintrag ${i + 1}`;
    if (!record(value)) return issue(where, "Objekt erwartet.");
    checkText(value.label, `${where}, Bezeichnung`, true);
    checkText(value.value, `${where}, Wert`, true);
  });
  const pixelIds = new Set();
  readList(input.pixels, "Pixel").forEach((value, i) => {
    const where = `Pixel ${i + 1}`;
    if (!record(value)) return issue(where, "Objekt erwartet.");
    checkId(value.id, where, pixelIds);
    checkText(value.name, `${where}, Name`, true);
    for (const dimension of ["x", "y"]) {
      if (!optional(value[dimension]) && !finite(value[dimension])) issue(`${where}, ${dimension}`, "Zahl erwartet.");
    }
  });
  const sourceIds = new Set();
  readList(input.sources, "Quellen").forEach((value, i) => {
    const where = `Quelle ${i + 1}`;
    if (!record(value)) return issue(where, "Objekt erwartet.");
    checkId(value.id, where, sourceIds);
    checkText(value.title, `${where}, Titel`, true);
    checkUrl(value.url, `${where}, Adresse`);
    checkText(value.excerpt, `${where}, Auszug`);
    checkText(value.analyzedAt, `${where}, Analysedatum`);
    checkKey(value.status, `${where}, Status`);
    if (!optional(value.page) && typeof value.page !== "string" && (!Number.isSafeInteger(value.page) || value.page < 1)) {
      issue(`${where}, Seite`, "Seitenangabe erwartet.");
    }
  });
  const modeIds = new Set();
  readList(input.modes, "DMX-Modi", true).forEach((mode, i) => {
    const modeLabel = `Modus ${i + 1}`;
    if (!record(mode)) return issue(modeLabel, "Objekt erwartet.");
    checkId(mode.id, modeLabel, modeIds);
    checkText(mode.name, `${modeLabel}, Name`, true);
    if (!slot(mode.footprint)) issue(`${modeLabel}, Kanalzahl`, "Ganze Zahl von 1 bis 512 erwartet.");
    const channelIds = new Set();
    const channelsByNumber = new Map();
    const channels = readList(mode.channels, `${modeLabel}, Kanäle`, true);
    channels.forEach((channel, j) => {
      const where = `${modeLabel}, Kanal ${channel?.number ?? j + 1}`;
      if (!record(channel)) return issue(where, "Objekt erwartet.");
      checkId(channel.id, where, channelIds);
      checkText(channel.name, `${where}, Name`, true);
      checkKey(channel.function, `${where}, Funktion`);
      checkText(channel.group, `${where}, Gruppe`);
      checkText(channel.unit, `${where}, Einheit`);
      if (!slot(channel.number) || channel.number > mode.footprint) issue(where, "Kanalnummer liegt außerhalb des Modus.");
      else if (channelsByNumber.has(channel.number)) issue(where, "Kanalnummer ist doppelt vorhanden.");
      else channelsByNumber.set(channel.number, channel);
      const min = optional(channel.min) ? 0 : channel.min;
      const max = optional(channel.max) ? 255 : channel.max;
      if (!byte(min) || !byte(max) || min > max) issue(`${where}, Wertebereich`, "Geordnete DMX-Werte von 0 bis 255 erwartet.");
      for (const [key, label] of [["default", "Standardwert"], ["home", "Home-Wert"], ["blackout", "Blackout-Wert"]]) {
        const value = channel[key];
        if (!optional(value) && (!byte(value) || value < min || value > max)) issue(`${where}, ${label}`, "Wert liegt außerhalb des Kanalbereichs.");
      }
      if (!optional(channel.invert) && typeof channel.invert !== "boolean") issue(`${where}, Invertierung`, "Ja oder Nein erwartet.");
      for (const key of ["physicalMin", "physicalMax"]) {
        if (!optional(channel[key]) && !finite(channel[key])) issue(`${where}, Physischer Wertebereich`, "Zahl erwartet.");
      }
      if (!optional(channel.pixel) && !pixelIds.has(channel.pixel)) issue(where, "Pixel ist nicht im Profil definiert.");
      checkSourceIds(channel.sourceIds, `${where}, Quellen`, sourceIds);
      const ranges = [];
      readList(channel.ranges, `${where}, Bereiche`).forEach((range, k) => {
        const rangeLabel = `${where}, Bereich ${k + 1}`;
        if (!record(range)) return issue(rangeLabel, "Objekt erwartet.");
        checkText(range.name, `${rangeLabel}, Name`, true);
        checkText(range.description, `${rangeLabel}, Beschreibung`);
        checkKey(range.function, `${rangeLabel}, Funktion`);
        checkSourceIds(range.sourceIds, `${rangeLabel}, Quellen`, sourceIds);
        if (!byte(range.min) || !byte(range.max) || range.min > range.max || range.min < min || range.max > max) {
          issue(rangeLabel, "DMX-Bereich liegt außerhalb des Kanals oder ist falsch begrenzt.");
        } else ranges.push(range);
      });
      let previousEnd = -1;
      for (const range of ranges.sort((a, b) => a.min - b.min || a.max - b.max)) {
        if (range.min <= previousEnd) issue(where, `DMX-Bereich ${range.min}–${range.max} überschneidet sich.`);
        previousEnd = Math.max(previousEnd, range.max);
      }
    });
    if (slot(mode.footprint)) {
      for (let number = 1; number <= mode.footprint; number += 1) {
        if (!channelsByNumber.has(number)) issue(modeLabel, `Kanal ${number} fehlt.`);
      }
    }
    const fineTargets = new Set();
    for (const [number, channel] of channelsByNumber) {
      if (optional(channel.fine)) continue;
      const where = `${modeLabel}, Kanal ${number}, Feinkanal`;
      if (channel.fine === number || !channelsByNumber.has(channel.fine)) issue(where, "Andere vorhandene Kanalnummer erwartet.");
      else if (fineTargets.has(channel.fine)) issue(where, "Feinkanal ist mehrfach zugeordnet.");
      else if (!optional(channelsByNumber.get(channel.fine).fine)) issue(where, "Ein Feinkanal darf keinen weiteren Feinkanal haben.");
      fineTargets.add(channel.fine);
    }
  });
  return issues;
}

const ledPotManual = {
  id: "thomann-led-pot-v6",
  title: "Fun Generation LED Pot 12×1W RGBW · Thomann V6",
  url: "https://images.static-thomann.de/pics/atg/atgdata/document/manual/377666_512676_v6_en_online.pdf",
  page: "34–36",
  excerpt: "Kanal 6 bei 0: Blackout. Im Farbmakro-Modus ist Kanal 7 bei 0–15 Schwarz (RGBW jeweils 0).",
  analyzedAt: "",
  status: "manufacturer"
};

const algamZxManual = {
  id: "algam-mw19x15zx-2026",
  title: "Algam Lighting MW19x15ZX · Bedienungsanleitung",
  url: "https://algam-akeneo-prod.s3.eu-west-3.amazonaws.com/public/products/5/2/c/2/52c2a4c04cc981d8e40a6d6839ab2a9b738cfd0a_MW19x15ZX___USERMANUAL___PRINT___5L___2026_03___for_production.pdf",
  page: "22–24",
  excerpt: "Auto Speed regelt das Tempo des Effekts auf Kanal 7. Auto Mode: 0–49 ohne Funktion, 50–199 Automatik, 200–255 Musiksteuerung. Reset: 0–249 ohne Funktion, 250–255 löst Reset aus.",
  analyzedAt: "",
  status: "manufacturer"
};

const algamZManual = {
  id: "algam-mw19x15z",
  title: "Algam Lighting MW19x15Z · Bedienungsanleitung",
  url: "https://algam-akeneo-prod.s3.eu-west-3.amazonaws.com/public/products/0/7/2/c/072cff7fe668429952fa4dc437cf2002934e0bd5_MW19X15Z_USER_MANUAL.pdf",
  page: "PDF 7–8, 16–18",
  excerpt: "Reset (Kanal 15 im 15-Kanal-Modus, Kanal 23 im 23-Kanal-Modus): 0–249 ohne Funktion, 250–255 löst Reset aus.",
  analyzedAt: "",
  status: "manufacturer"
};

function isOriginalLightkeyProfile(profile, manufacturer, model, source) {
  return profile.revision === 1 && profile.manufacturer === manufacturer && profile.model === model &&
    profile.sources.some(item => item.id === "lightkey" && item.status === "imported") &&
    !profile.sources.some(item => item.id === source.id);
}

// Correct the original Lightkey import while retaining its channel IDs and footprint.
function repairImportedLedPot(profile) {
  if (!isOriginalLightkeyProfile(profile, "Fun Generation", "LED Pot 12x1W RGBW", ledPotManual)) return;

  const mode = profile.modes.find(candidate => candidate.id === "mode-3" && candidate.footprint === 8);
  if (!mode || mode.channels.map(channel => channel.function).join(",") !== "dimmer,red,green,blue,white,mode-switch,effect,shutter") return;
  const [selector, parameter] = mode.channels.slice(5, 7);
  const blackout = selector.ranges.find(range => range.min === 0 && range.max === 0 &&
    range.name === "Blackout" && range.function === "mode-switch");
  const blackMacro = parameter.ranges.find(range => range.min === 0 && range.max === 15 &&
    range.name === "Color 1" && range.function === "effect");
  if (!blackout || !blackMacro || selector.default !== null || parameter.default !== 0 ||
      selector.fine !== null || parameter.fine !== null) return;

  // Channel 7 is used only when channel 6 selects a macro, a program or sound control.
  // Even within the colour macro mode, the documented first colour on channel 7 is black.
  Object.assign(blackout, {function: "no-function", sourceIds: [...blackout.sourceIds, ledPotManual.id]});
  Object.assign(blackMacro, {name: "Schwarz", function: "no-function", sourceIds: [...blackMacro.sourceIds, ledPotManual.id]});
  selector.default = 0;
  profile.sources.push({...ledPotManual});
  profile.manualUrl ||= ledPotManual.url;
}

function repairImportedAlgamZx(profile) {
  if (!isOriginalLightkeyProfile(profile, "Algam Lighting", "MW19x15ZX", algamZxManual)) return;

  let repaired = false;
  for (const mode of profile.modes.filter(candidate => [16, 24].includes(candidate.footprint))) {
    const auto = mode.channels.find(channel => channel.number === mode.footprint - 3);
    const speed = mode.channels.find(channel => channel.number === mode.footprint - 2);
    const reset = mode.channels.find(channel => channel.number === mode.footprint);
    const [resetRange] = reset?.ranges ?? [];
    const [idle, automatic, music] = auto?.ranges ?? [];
    if (auto?.function !== "custom" || auto.name !== "Auto Mode" || auto.ranges.length !== 3 ||
        idle.min !== 0 || idle.max !== 49 || idle.function !== "no-function" ||
        automatic.min !== 50 || automatic.max !== 199 || automatic.name !== "Automatic Mode" || automatic.function !== "custom" ||
        music.min !== 200 || music.max !== 255 || music.name !== "Music Mode" || music.function !== "custom" ||
        speed?.function !== "effect-speed" || speed.name !== "Auto Speed" || speed.default !== 0 ||
        speed.min !== 0 || speed.max !== 255 || speed.fine !== null || speed.ranges.length ||
        reset?.function !== "control" || reset.default !== null || reset.min !== 0 || reset.max !== 255 ||
        reset.fine !== null || reset.ranges.length !== 1 || resetRange.min !== 250 || resetRange.max !== 255 ||
        resetRange.name !== "Reset" || resetRange.function !== "control") continue;

    // An effect speed value is a parameter. The separate macro and auto-mode channels still decide whether an effect runs.
    for (const range of [automatic, music]) {
      range.function = "automatic-motion";
      range.sourceIds = [...new Set([...range.sourceIds, algamZxManual.id])];
    }
    speed.ranges.push({min: 0, max: 255, name: "Programmtempo", description: "", function: "effect-speed",
      sourceIds: [algamZxManual.id]});
    reset.default = 0;
    reset.ranges.unshift({min: 0, max: 249, name: "Keine Funktion", description: "", function: "no-function",
      sourceIds: [algamZxManual.id]});
    resetRange.sourceIds = [...new Set([...resetRange.sourceIds, algamZxManual.id])];
    repaired = true;
  }
  if (repaired) {
    profile.sources.push({...algamZxManual});
    profile.manualUrl ||= algamZxManual.url;
  }
}

// The import only names the reset range. The manual documents 0–249 as "No function" in both modes.
function repairImportedAlgamZ(profile) {
  if (!isOriginalLightkeyProfile(profile, "Algam Lighting", "MW19x15Z", algamZManual)) return;

  let repaired = false;
  for (const mode of profile.modes.filter(candidate => [15, 23].includes(candidate.footprint))) {
    const reset = mode.channels.find(channel => channel.number === mode.footprint);
    const [resetRange] = reset?.ranges ?? [];
    if (reset?.function !== "control" || reset.default !== null || reset.min !== 0 || reset.max !== 255 ||
        reset.fine !== null || reset.ranges.length !== 1 || resetRange.min !== 250 || resetRange.max !== 255 ||
        resetRange.name !== "Reset" || resetRange.function !== "control") continue;
    reset.default = 0;
    reset.ranges.unshift({min: 0, max: 249, name: "Keine Funktion", description: "", function: "no-function",
      sourceIds: [algamZManual.id]});
    resetRange.sourceIds = [...new Set([...resetRange.sourceIds, algamZManual.id])];
    repaired = true;
  }
  if (repaired) {
    profile.sources.push({...algamZManual});
    profile.manualUrl ||= algamZManual.url;
  }
}

export function normalizeProfile(input) {
  const issues = validateProfile(input);
  if (issues.length) throw Object.assign(new Error(issues.join("\n")), {issues});
  const nullable = value => optional(value) ? null : value;
  const references = values => [...new Set(values ?? [])];
  const normalized = {
    id: input.id, revision: nullable(input.revision) ?? 1, manufacturer: cleanText(input.manufacturer), model: cleanText(input.model),
    type: cleanText(input.type) || "custom", description: cleanText(input.description), deviceVersion: cleanText(input.deviceVersion),
    firmware: cleanText(input.firmware), manualUrl: cleanText(input.manualUrl), websiteUrl: cleanText(input.websiteUrl),
    imageUrl: cleanText(input.imageUrl), physical: (input.physical || []).map(({label, value}) => ({label: label.trim(), value: value.trim()})),
    pixels: (input.pixels || []).map(pixel => ({id: pixel.id, name: pixel.name.trim(), x: nullable(pixel.x), y: nullable(pixel.y)})),
    sources: (input.sources || []).map(source => ({id: source.id, title: source.title.trim(), url: cleanText(source.url),
      page: typeof source.page === "number" ? source.page : cleanText(source.page), excerpt: cleanText(source.excerpt),
      analyzedAt: cleanText(source.analyzedAt), status: cleanText(source.status) || "undocumented"})),
    modes: input.modes.map(mode => ({id: mode.id, name: mode.name.trim(), footprint: mode.footprint,
      channels: mode.channels.map(channel => ({id: channel.id, number: channel.number, name: channel.name.trim(),
        function: cleanText(channel.function) || "custom", group: cleanText(channel.group), min: nullable(channel.min) ?? 0,
        max: nullable(channel.max) ?? 255, default: nullable(channel.default), home: nullable(channel.home),
        blackout: nullable(channel.blackout), fine: nullable(channel.fine), invert: channel.invert === true,
        physicalMin: nullable(channel.physicalMin), physicalMax: nullable(channel.physicalMax), unit: cleanText(channel.unit),
        pixel: cleanText(channel.pixel), sourceIds: references(channel.sourceIds), ranges: (channel.ranges || []).map(range => ({
          min: range.min, max: range.max, name: range.name.trim(), description: cleanText(range.description),
          function: cleanText(range.function) || cleanText(channel.function) || "custom", sourceIds: references(range.sourceIds)
        })).sort((a, b) => a.min - b.min)})).sort((a, b) => a.number - b.number)}))
  };
  if (/^lightkey-algam-lighting-mw19x15zx-e427b3c7x*$/.test(normalized.id)) repairImportedAlgamZx(normalized);
  if (/^lightkey-algam-lighting-mw19x15z-6ee7a67fx*$/.test(normalized.id)) repairImportedAlgamZ(normalized);
  if (/^lightkey-fun-generation-led-pot-12x1w-rgbw-259322fex*$/.test(normalized.id)) repairImportedLedPot(normalized);
  return normalized;
}

const unsetChannel = number => ({id: `channel-${number}`, number, name: "Nicht belegt", function: "no-function"});
const standardChannel = (functionId, index) => ({id: `channel-${index + 1}`, number: index + 1,
  name: functionNames[functionId], function: functionId, group: functionGroup(functionId)});
const genericDescription = "Allgemeiner DMX-Baustein. Gleiche die Kanalreihenfolge mit dem verwendeten Gerät ab.";

function genericMode(id, name, functions) {
  return {id, name, footprint: functions.length, channels: functions.map((functionId, index) => ({
    ...standardChannel(functionId, index),
    ...(functionId === "dimmer" || colorFunctions.has(functionId) ? {default: 0, blackout: 0} : {})
  }))};
}

const rgb = ["red", "green", "blue"];
const genericPatterns = [
  ["generic-dmx", "Einzelner DMX-Kanal", "dmx-channel", ["custom"]],
  ["generic-dimmer", "Dimmer", "dimmer", ["dimmer"]],
  ["generic-rgb", "RGB", "rgb", rgb], ["generic-rgbw", "RGBW", "rgbw", [...rgb, "white"]],
  ["generic-rgbww", "RGB + Warmweiß + Kaltweiß", "rgbww", [...rgb, "warm-white", "cold-white"]],
  ["generic-dimmer-rgb", "Dimmer + RGB", "rgb", ["dimmer", ...rgb]], ["generic-rgb-dimmer", "RGB + Dimmer", "rgb", [...rgb, "dimmer"]],
  // Typical layouts of inexpensive LED fixtures (check against the manual of the device).
  ["generic-rgba", "RGBA", "led-par", [...rgb, "amber"]],
  ["generic-rgbwa", "RGBWA", "led-par", [...rgb, "white", "amber"]],
  ["generic-rgbwauv", "RGBWA + UV", "led-par", [...rgb, "white", "amber", "uv"]],
  ["generic-dimmer-rgbw", "Dimmer + RGBW", "led-par", ["dimmer", ...rgb, "white"]],
  ["generic-par-6", "LED-PAR · Dimmer, RGB, Strobe, Modus", "led-par", ["dimmer", ...rgb, "strobe", "mode-switch"]],
  ["generic-par-7", "LED-PAR · Dimmer, RGB, Strobe, Modus, Tempo", "led-par", ["dimmer", ...rgb, "strobe", "mode-switch", "speed"]],
  ["generic-par-8", "LED-PAR · Dimmer, RGBW, Strobe, Modus, Tempo", "led-par", ["dimmer", ...rgb, "white", "strobe", "mode-switch", "speed"]],
  ["generic-par-10", "LED-PAR · Dimmer, RGBWA + UV, Strobe, Modus, Tempo", "led-par", ["dimmer", ...rgb, "white", "amber", "uv", "strobe", "mode-switch", "speed"]],
  ["generic-par-rgb-strobe", "RGB + Strobe", "led-par", [...rgb, "strobe"]],
  ["generic-tunable-white", "Tunable White · Kalt- und Warmweiß", "panel", ["cold-white", "warm-white"]],
  ["generic-dimmer-cct", "Dimmer + Farbtemperatur", "panel", ["dimmer", "color-temperature"]],
  ["generic-uv", "UV", "led-bar", ["uv"]],
  ["generic-strobe", "Stroboskop · Dimmer, Blitzrate", "strobe", ["dimmer", "strobe-speed"]],
  ["generic-fog", "Nebelmaschine · Nebelausstoß", "fog", ["fog"]],
  ["generic-hazer", "Hazer · Dunst, Lüfter", "hazer", ["haze", "fan"]],
  ["generic-fan", "Ventilator", "fan", ["fan"]],
  ["generic-relay", "Schaltkanal", "relay-pack", ["relay"]],
  ["generic-moving-wash-14", "Moving Head Wash · 14 Kanäle", "moving-head-wash",
    ["pan", "pan-fine", "tilt", "tilt-fine", "pan-tilt-speed", "dimmer", "strobe", ...rgb, "white", "zoom", "color-macro", "reset"]],
  ["generic-moving-spot-11", "Moving Head Spot · 11 Kanäle", "moving-head-spot",
    ["pan", "tilt", "pan-fine", "tilt-fine", "pan-tilt-speed", "color-wheel", "gobo", "dimmer", "strobe", "automatic-motion", "reset"]],
  ["generic-moving-beam-16", "Moving Head Beam · 16 Kanäle", "moving-head-beam",
    ["color-wheel", "strobe", "dimmer", "gobo", "prism", "prism-rotation", "effect", "frost", "focus", "pan", "pan-fine", "tilt", "tilt-fine", "pan-tilt-speed", "automatic-motion", "reset"]],
  ["generic-scanner-6", "Scanner · 6 Kanäle", "scanner", ["pan", "tilt", "color-wheel", "gobo", "shutter", "dimmer"]],
  ["generic-laser-7", "Laser · 7 Kanäle", "laser", ["mode-switch", "effect", "effect-speed", "rotation", "pan", "tilt", "color-macro"]],
  // LED stripes behind a DMX decoder/dimmer: one channel per colour output.
  ["generic-fresnel-cct","LED-Fresnel · Dimmer und Farbtemperatur","fresnel",["dimmer","color-temperature"]],
  ["generic-panel-wwcw","Studiopanel · Warmweiß und Kaltweiß","panel",["warm-white","cold-white"]],
  ["generic-uplight-rgbwa","Akku-Uplight RGBWA · 5 Kanäle","uplight",[...rgb,"white","amber"]],
  ["generic-table-rgbw","Tischleuchte RGBW · 4 Kanäle","table-light",[...rgb,"white"]],
  ["generic-tube-dim-rgbw","LED-Tube · Dimmer und RGBW","led-tube",["dimmer",...rgb,"white"]],
  ["generic-blinder-wwcw","Blinder · Warmweiß und Kaltweiß","blinder",["warm-white","cold-white"]],
  ["generic-profile-zoom","LED-Profilscheinwerfer · Dimmer, Zoom, Fokus","profile-spot",["dimmer","zoom","focus"]],
  ["generic-panel-rgbcct","Flächenleuchte RGB+CCT · 5 Kanäle","panel",[...rgb,"warm-white","cold-white"]],
  ["generic-strip-1", "LED-Streifen einfarbig · DMX-Decoder 1 Kanal", "led-strip", ["dimmer"]],
  ["generic-strip-cct", "LED-Streifen Tunable White · Warm- und Kaltweiß", "led-strip", ["warm-white", "cold-white"]],
  ["generic-strip-rgb", "LED-Streifen RGB · DMX-Decoder 3 Kanäle", "led-strip", rgb],
  ["generic-strip-rgbw", "LED-Streifen RGBW · DMX-Decoder 4 Kanäle", "led-strip", [...rgb, "white"]],
  ["generic-strip-rgbcct", "LED-Streifen RGB+CCT · DMX-Decoder 5 Kanäle", "led-strip", [...rgb, "warm-white", "cold-white"]],
  ["generic-strip-dimmer-rgb", "LED-Streifen RGB mit Master-Dimmer · 4 Kanäle", "led-strip", ["dimmer", ...rgb]],
  ["generic-strip-dimmer-rgbw", "LED-Streifen RGBW mit Master-Dimmer · 5 Kanäle", "led-strip", ["dimmer", ...rgb, "white"]]
];
const panTilt = genericMode("16-bit", "16 Bit · 4 Kanäle", ["pan", "pan-fine", "tilt", "tilt-fine"]);
panTilt.channels[0].fine = 2;
panTilt.channels[2].fine = 4;
const rgbPixels = Array.from({length: 4}, (_, i) => ({id: `pixel-${i + 1}`, name: `Pixel ${i + 1}`, x: i + 1, y: 1}));
const rgbPixelMode = genericMode("standard", "RGB · 4 Pixel", rgbPixels.flatMap(() => rgb));
rgbPixelMode.channels.forEach((channel, i) => { channel.pixel = rgbPixels[Math.floor(i / 3)].id; });

// Pixel stripes (e.g. WS2811/WS2812 behind a DMX pixel controller): RGB per pixel, up to 170 pixels per universe.
function pixelStrip(count) {
  const pixels = Array.from({length: count}, (_, i) => ({id: `pixel-${i + 1}`, name: `Pixel ${i + 1}`, x: i + 1, y: 1}));
  const mode = genericMode("standard", `RGB · ${count} Pixel · ${count * 3} Kanäle`, pixels.flatMap(() => rgb));
  mode.channels.forEach((channel, i) => { channel.pixel = pixels[Math.floor(i / 3)].id; });
  return {id: `generic-pixel-strip-${count}`, model: `Pixel-Streifen RGB · ${count} Pixel`, type: "led-strip", pixels, modes: [mode]};
}

function dimmerPack(count, botex = false) {
  const pixels = Array.from({length: count}, (_, i) => ({id: "output-" + (i+1), name: "Ausgang " + (i+1), x:i+1, y:1}));
  const separate = genericMode("separate", (botex ? "Separate · " : "") + count + " Kanäle", Array(count).fill("dimmer"));
  separate.channels.forEach((channel, i) => { channel.pixel = pixels[i].id; channel.name = pixels[i].name; });
  return {id: "generic-dimmer-pack-" + count, type:"dimmer", model:"DMX-Dimmerpack · " + count + " Ausgänge", pixels, modes:[separate]};
}

const botexSeparate = dimmerPack(4, true);
export const botexPack = normalizeProfile({...botexSeparate, id:"botex-mpx-405", manufacturer:"Botex", model:"MPX-405",
  description:"DMX-Dimmerpack. Im Empfangsmodus steuert Separate die vier Ausgänge einzeln, Parallel alle gemeinsam.",
  manualUrl:"https://images.thomann.de/pics/atg/atgdata/document/manual/152999_mpx_405_uk.pdf",
  websiteUrl:"https://www.thomann.de/de/botex_mpx405v.htm",
  modes:[...botexSeparate.modes, genericMode("parallel", "Parallel · 1 Kanal", ["dimmer"])]});

export const genericProfiles = [
  ...genericPatterns.map(([id, model, type, functions]) => ({id, model, type,
    modes: [genericMode("standard", `${functions.length} ${functions.length === 1 ? "Kanal" : "Kanäle"}`, functions)]})),
  {id: "generic-pan-tilt", model: "Pan / Tilt", type: "moving-head", modes: [
    genericMode("8-bit", "8 Bit · 2 Kanäle", ["pan", "tilt"]), panTilt]},
  {id: "generic-rgb-pixels", model: "RGB-Pixel · 4 Zellen", type: "pixel-bar", pixels: rgbPixels, modes: [rgbPixelMode]},
  ...[2,4,6,8,12].map(count => dimmerPack(count)),
  ...[10, 30, 60, 170].map(count => pixelStrip(count))
].map(profile => normalizeProfile({...profile, description: genericDescription}));

const importedTypes = {
  "moving-head": "moving-head", "moving-head-wash": "moving-head-wash", "moving-head-spot": "moving-head-spot",
  "moving-head-beam": "moving-head-beam", "moving-head-hybrid": "moving-head-hybrid", "barrel-scanner": "scanner",
  scanner: "scanner", dimmer: "dimmer", blinder: "blinder", strobe: "strobe", "color-changer": "color-changer",
  "colour-changer": "color-changer", "led-par": "led-par", "led-bar": "led-bar", "led-bar-pixels": "pixel-bar",
  "led-strip": "led-strip", "pixel-bar": "pixel-bar", matrix: "matrix", "led-matrix": "matrix", "led-panel": "panel",
  "fog-machine": "fog", fog: "fog", smoke: "fog", hazer: "hazer", haze: "hazer", fan: "fan", laser: "laser",
  effect: "effect", flower: "effect", fresnel: "fresnel", "profile-spot": "profile-spot", wash: "wash"
};

function importedType(name) {
  const key = slug(name);
  return Object.hasOwn(importedTypes, key) ? importedTypes[key] : "custom";
}

// Open Fixture Library categories are broad ("Color Changer" covers PARs, bars and washes).
// Combine all categories with typical words in the model name for a precise device type.
const oflNameTypes = [
  [/\b(?:follow ?spot|verfolger)\b/i, "followspot"], [/\bfresnel\b/i, "fresnel"],
  [/\b(?:profile|ellipsoidal|source ?four|leko|zoom ?spot)\b/i, "profile-spot"], [/\bblinder\b/i, "blinder"],
  [/\b(?:strobe|stroboscope)\b/i, "strobe"], [/\b(?:pixel ?bar|pixelbar)\b/i, "pixel-bar"],
  [/\b(?:bar|batten|leiste)\b/i, "led-bar"], [/\b(?:tube|röhre)\b/i, "led-tube"], [/\b(?:strip|tape|streifen)\b/i, "led-strip"],
  [/\b(?:panel|wall ?wash|cyc)\b/i, "panel"], [/\bmatrix\b/i, "matrix"], [/\bup ?light\b/i, "uplight"],
  [/\b(?:par|parcan|par ?\d+|slimpar|tripar|quadpar|hexpar|separ|ml-?(?:56|64)|cob|pot\b)/i, "led-par"], [/\bwash\b/i, "wash"],
  [/\b(?:bulb|glühlampe|glühbirne|halogen)\b/i, "halogen"], [/\b(?:light ?can|lightcan)\b/i, "uplight"],
  [/\b(?:mirror ?ball|spiegelkugel)\b/i, "mirror-ball"], [/\b(?:dimmer ?pack|dimmer|dimmerpack)\b/i, "dimmer"],
  [/\b(?:switch ?pack|relay)\b/i, "relay-pack"]
];
export function typeFromName(name) {
  for (const [pattern, type] of oflNameTypes) if (pattern.test(String(name ?? ""))) return type;
  return null;
}

function oflDeviceType(input) {
  const categories = (Array.isArray(input.categories) ? input.categories : []).map(slug);
  const name = String(input.name ?? "");
  if (categories.includes("moving-head")) {
    if (/\bhybrid\b/i.test(name)) return "moving-head-hybrid";
    if (/\bbeam\b/i.test(name)) return "moving-head-beam";
    if (/\b(?:wash|zoom ?wash)\b/i.test(name)) return "moving-head-wash";
    if (/\b(?:spot|profile)\b/i.test(name)) return "moving-head-spot";
    return "moving-head";
  }
  for (const [category, type] of [["scanner", "scanner"], ["barrel-scanner", "scanner"], ["laser", "laser"], ["hazer", "hazer"],
    ["smoke", "fog"], ["fan", "fan"], ["pixel-bar", "pixel-bar"], ["matrix", "matrix"]]) {
    if (categories.includes(category)) return type;
  }
  for (const [pattern, type] of oflNameTypes) if (pattern.test(name)) return type;
  const primary = importedTypes[categories[0]];
  if (primary && primary !== "color-changer" && primary !== "dimmer") return primary;
  if (categories.includes("color-changer")) return categories.includes("dimmer") ? "led-par" : "color-changer";
  if (categories.includes("dimmer")) return "dimmer";
  for (const category of categories) if (importedTypes[category]) return importedTypes[category];
  return importedType(input.categories?.[0]);
}

function uniqueId(name, prefix, used) {
  const base = slug(name) || prefix;
  let id = base;
  for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
  used.add(id);
  return id;
}

const bareCapabilityMap = {
  NoFunction: "no-function", Intensity: "dimmer", ColorPreset: "color-macro", ColorTemperature: "color-temperature",
  Pan: "pan", Tilt: "tilt", PanContinuous: "pan-continuous", TiltContinuous: "tilt-continuous",
  PanTiltSpeed: "pan-tilt-speed", StrobeSpeed: "strobe-speed", StrobeDuration: "strobe-duration", Focus: "focus",
  Zoom: "zoom", Iris: "iris", IrisEffect: "iris", Frost: "frost", FrostEffect: "frost", Prism: "prism",
  PrismRotation: "prism-rotation", BeamAngle: "beam-angle", BeamPosition: "beam-position", Effect: "effect",
  EffectSpeed: "effect-speed", EffectDuration: "effect-duration", EffectParameter: "effect-parameter",
  SoundSensitivity: "sound-sensitivity", BladeInsertion: "framing-blade", BladeRotation: "framing-rotation",
  BladeSystemRotation: "framing-rotation", Fog: "fog", FogOutput: "fog", FogType: "fog-type",
  Rotation: "rotation", Speed: "speed", Time: "timing", Maintenance: "maintenance", Generic: "custom"
};

function describedFunction(label, fallback) {
  const key = slug(label);
  if (/^(?:no-function|no-action|unused|not-used|reserved|keine-funktion)(?:$|-)/.test(key)) return "no-function";
  if (/^(?:factory-reset|reset|reboot|gerate-reset)(?:$|-)/.test(key)) return key.startsWith("factory") ? "factory-reset" : "reset";
  if (/^(?:lamp-on|lamp-off)(?:$|-)/.test(key)) return key.startsWith("lamp-on") ? "lamp-on" : "lamp-off";
  if (/\b(?:auto|automatic)-(?:pan|tilt|movement|motion|move)\b/.test(key)) return "automatic-motion";
  return fallback;
}

function oflFunction(capability, name, wheels) {
  if (capability.type === "ColorIntensity") {
    const color = slug(capability.color);
    return colorFunctions.has(color) ? color : "custom";
  }
  if (capability.type === "ShutterStrobe") {
    if (capability.shutterEffect === "Open") return "shutter-open";
    if (capability.shutterEffect === "Closed") return "shutter-closed";
    return "strobe";
  }
  if (/^Wheel/.test(capability.type)) {
    const wheelKeys = [capability.wheel ?? name].flat();
    const slotTypes = new Set(wheelKeys.flatMap(key => wheels?.[key]?.slots?.map(item => item.type) || []));
    const wheelName = slug(wheelKeys.join(" "));
    if (slotTypes.has("Gobo") || /\bgobos?\b/.test(wheelName)) {
      return /Rotation$/.test(capability.type) ? "gobo-rotation" : capability.type === "WheelShake" ? "gobo-shake" : "gobo";
    }
    if (slotTypes.has("Color") || /\bcolou?rs?\b/.test(wheelName)) {
      return /Rotation$/.test(capability.type) ? "color-wheel-rotation" : "color-wheel";
    }
    return "custom";
  }
  const known = Object.hasOwn(bareCapabilityMap, capability.type) ? bareCapabilityMap[capability.type] : "custom";
  return describedFunction(capability.comment, known);
}

function mainFunction(ranges, fallback) {
  const functions = new Set(ranges.map(range => range.function));
  if (functions.size === 1) return ranges[0].function;
  if (functions.size && [...functions].every(id => /^(?:shutter|strobe|no-function)/.test(id))) return "shutter";
  return fallback;
}

const oflEntities = {Intensity: ["brightness", "%"], Pan: ["angle", "deg"], Tilt: ["angle", "deg"],
  Zoom: ["angle", "deg"], BeamAngle: ["angle", "deg"], ColorTemperature: ["colorTemperature", "K"]};

function oflPhysicalRange(capability) {
  const entity = capability && Object.hasOwn(oflEntities, capability.type) && oflEntities[capability.type];
  if (!entity) return {};
  const [key, unit] = entity;
  const read = value => String(value ?? "").match(/^([+-]?\d+(?:\.\d+)?)(deg|K|%)$/);
  const from = read(capability[`${key}Start`] ?? capability[key]);
  const to = read(capability[`${key}End`] ?? capability[key]);
  if (from?.[2] !== unit || to?.[2] !== unit) return {};
  return {physicalMin: Number(from[1]), physicalMax: Number(to[1]), unit: unit === "deg" ? "°" : unit};
}

/** {"powerCON": "input and output"} → entries for power input and output. */
function oflPower(value) {
  if (!record(value)) return [];
  const list = Object.entries(value).filter(([, use]) => typeof use === "string"), names = direction => list.filter(([, use]) => use.includes(direction)).map(([name]) => name);
  if (!list.length || list.some(([name]) => name === "Hardwired" || name === "Proprietary")) return [];
  return [["Stromeingang", names("input").join(" / ")], ["Stromausgang", names("output").join(" / ") || "nicht vorhanden"]];
}

function oflPhysical(value) {
  if (!record(value)) return [];
  return [["Maße (B × H × T)", Array.isArray(value.dimensions) ? `${value.dimensions.join(" × ")} mm` : null],
    ["Gewicht", finite(value.weight) ? `${value.weight} kg` : null], ["Leistung", finite(value.power) ? `${value.power} W` : null],
    ["DMX-Anschluss", value.DMXconnector], ...oflPower(value.powerConnectors), ["Leuchtmittel", value.bulb?.type],
    ["Farbtemperatur", finite(value.bulb?.colorTemperature) ? `${value.bulb.colorTemperature} K` : null],
    ["Lichtstrom", finite(value.bulb?.lumens) ? `${value.bulb.lumens} lm` : null], ["Linse", value.lens?.name],
    ["Abstrahlwinkel", Array.isArray(value.lens?.degreesMinMax) ? `${value.lens.degreesMinMax.join("–")}°` : null]]
    .filter(([, value]) => cleanText(value)).map(([label, value]) => ({label, value}));
}

function oflMatrix(value) {
  const leaves = [];
  if (Array.isArray(value?.pixelCount)) {
    const dimensions = value.pixelCount;
    if (dimensions.length !== 3 || !dimensions.every(slot) || dimensions.reduce((a, b) => a * b, 1) > 4096) {
      throw Error("Ungültige Pixelanzahl in der OFL-Matrix (maximal 4096 Pixel).");
    }
    const [width, height, depth] = dimensions;
    const active = dimensions.map(n => n > 1);
    for (let z = 1; z <= depth; z++) for (let y = 1; y <= height; y++) for (let x = 1; x <= width; x++) {
      const axes = [x, y, z].filter((_, i) => active[i]);
      const key = axes.length > 1 ? `(${axes.join(", ")})` : String(axes[0] ?? 1);
      leaves.push({key, x, y, z});
    }
  } else if (Array.isArray(value?.pixelKeys)) {
    value.pixelKeys.forEach((plane, z) => plane.forEach((row, y) => row.forEach((key, x) => {
      if (key !== null) leaves.push({key, x: x + 1, y: y + 1, z: z + 1});
    })));
  }
  const groups = Object.keys(record(value?.pixelGroups) ? value.pixelGroups : {});
  const used = new Set();
  const pixels = new Map([...leaves, ...groups.map(key => ({key}))].map(({key, x, y}) => [key, {
    id: uniqueId(key, "pixel", used), name: key, x, y
  }]));
  function orderedKeys(order) {
    if (Array.isArray(order)) return order;
    if (order === "eachPixelGroup") return groups;
    if (order === "eachPixelABC") return leaves.map(item => item.key).sort((a, b) => a.localeCompare(b, "en", {numeric: true}));
    const axes = typeof order === "string" && order.match(/^eachPixel([XYZ]{3})$/)?.[1].toLowerCase();
    if (!axes || new Set(axes).size !== 3) throw Error("Unbekannte Kanalreihenfolge in der OFL-Matrix.");
    return [...leaves].sort((a, b) => a[axes[2]] - b[axes[2]] || a[axes[1]] - b[axes[1]] || a[axes[0]] - b[axes[0]])
      .map(item => item.key);
  }
  return {pixels, orderedKeys};
}

function oflChannelDefinitions(input, matrix) {
  const definitions = new Map();
  const switching = new Set();
  const replacePixel = (name, pixelKey) => pixelKey ? name.replaceAll("$pixelKey", () => pixelKey) : name;
  function register(key, data, pixelKey) {
    const realKey = replacePixel(key, pixelKey);
    const name = replacePixel(cleanText(data.name) || key, pixelKey);
    const capabilities = data.capability ? [data.capability] : data.capabilities || [];
    const aliases = (data.fineChannelAliases || []).map(alias => replacePixel(alias, pixelKey));
    for (const capability of capabilities) {
      for (const alias of Object.keys(capability.switchChannels || {})) switching.add(replacePixel(alias, pixelKey));
    }
    definitions.set(realKey, {name, data, capabilities, aliases, pixelKey, index: 0});
    aliases.forEach((alias, index) => definitions.set(alias, {name: alias, data, capabilities, aliases, pixelKey, index: index + 1}));
  }
  for (const [key, data] of entries(input.availableChannels)) register(key, data);
  for (const pixelKey of matrix.pixels.keys()) {
    for (const [key, data] of entries(input.templateChannels)) register(key, data, pixelKey);
  }
  return {definitions, switching, replacePixel};
}

const colorNames = {white: "Weiß", red: "Rot", green: "Grün", blue: "Blau", yellow: "Gelb", orange: "Orange", amber: "Bernstein", pink: "Pink", magenta: "Magenta", cyan: "Cyan", turquoise: "Türkis", purple: "Violett", violet: "Violett", lavender: "Lavendel",
  "light blue": "Hellblau", "dark blue": "Dunkelblau", "light green": "Hellgrün", "dark green": "Dunkelgrün", "light red": "Hellrot", "dark red": "Dunkelrot", "yellow-green": "Gelbgrün", "warm white": "Warmweiß", "cold white": "Kaltweiß", uv: "UV", lime: "Limette", indigo: "Indigo"};
/** Name and colours of a place on a wheel, as the Open Fixture Library describes it; between two slots both. */
function oflSlot(capability, channel, wheels) {
  const wheel = wheels?.[[capability.wheel ?? channel].flat()[0]]?.slots, numbers = capability.slotNumber != null ? [capability.slotNumber] : [capability.slotNumberStart, capability.slotNumberEnd];
  if (!/^Wheel(?:Slot|Shake|SlotRotation)?$/.test(capability.type) || !wheel?.length || !numbers.every(Number.isFinite)) return null;
  // 2.5 is the split between 2 and 3; after the last slot the wheel goes on with the first.
  const places = [...new Set(numbers.flatMap(number => [Math.floor(number), Math.ceil(number)]))].map(number => ({number, slot: wheel[((number - 1) % wheel.length + wheel.length) % wheel.length]}));
  if (places.length > 2) return null;
  const names = places.map(({number, slot}) => slot.type === "Open" ? "Offen" : slot.type === "Closed" ? "Geschlossen" : colorNames[cleanText(slot.name).toLowerCase()] ?? (cleanText(slot.name) || `${slot.type === "Gobo" ? "Gobo" : "Position"} ${number}`));
  const colors = places.map(({slot}) => slot.type === "Open" ? ["#ffffff"] : (slot.colors ?? []).filter(color => /^#[0-9a-f]{6}$/i.test(color)));
  return {name: names.join(" / "), colors: places.some(({slot}) => slot.type === "Color") && colors.every(list => list.length) ? colors.flat().slice(0, 4).join(" ").toLowerCase() : ""};
}

/** What a range turns or plays: "Rechts drehen", "Winkel", the name of the program. Without it several ranges had the same name. */
function oflMotion(capability) {
  if (capability.type === "Effect") return cleanText(capability.effectName) || {ColorJump: "Farbsprung", ColorFade: "Farbübergang"}[capability.effectPreset] || "";
  if (!/^(?:Wheel|WheelSlot|Prism)?Rotation$/.test(capability.type)) return "";
  if (capability.angle != null || capability.angleStart != null) return "Drehwinkel";
  const speeds = [capability.speed ?? capability.speedStart, capability.speed ?? capability.speedEnd].map(value => String(value ?? "")), back = value => /CCW|reverse|^-/.test(value), still = value => /^(?:stop|0\D*)$/.test(value);
  if (speeds.every(still)) return "Stopp";
  const ways = new Set(speeds.filter(value => value && !still(value)).map(back));
  return ways.size > 1 ? "Drehen, beide Richtungen" : ways.has(true) ? "Links drehen" : ways.has(false) ? "Rechts drehen" : "";
}

function oflDmxRanges(capabilities, resolution, name, wheels) {
  const divisor = 256 ** (resolution - 1);
  const ranges = [];
  let ambiguous = false;
  for (const capability of capabilities) {
    const original = capability.dmxRange ?? [0, divisor * 256 - 1];
    if (!Array.isArray(original) || original.length !== 2 || original.some(value => !Number.isInteger(value) || value < 0 || value >= divisor * 256) || original[0] > original[1]) {
      throw Error(`Ungültiger OFL-DMX-Bereich in „${name}“.`);
    }
    const [min, max] = original;
    // Only expose wholesale byte buckets. A mixed bucket needs its original fine-byte boundaries.
    const start = Math.ceil(min / divisor);
    const end = Math.floor((max + 1) / divisor) - 1;
    if (min % divisor || (max + 1) % divisor) ambiguous = true;
    if (start > end) continue;
    const functionId = oflFunction(capability, name, wheels);
    const place = oflSlot(capability, name, wheels);
    const detail = capability.shutterEffect || place?.name || oflMotion(capability) || (capability.slotNumber == null ? "" : `Position ${capability.slotNumber}`);
    ranges.push({min: start, max: end, name: cleanText(capability.comment) || cleanText(detail) || functionNames[functionId] || capability.type,
      ...(place?.colors ? {description: place.colors} : {}), function: functionId, sourceIds: ["ofl"]});
  }
  return {ranges, ambiguous};
}

function oflDefault(value, resolution, index) {
  if (value === undefined) return null;
  const max = 256 ** resolution - 1;
  const percentage = typeof value === "string" && value.match(/^([\d.]+)%$/);
  const numeric = percentage ? Math.floor(Number(percentage[1]) / 100 * max) : value;
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > max) throw Error("Ungültiger OFL-Standardwert.");
  return Math.floor(numeric / 256 ** Math.max(0, resolution - 1 - index)) % 256;
}

function importOfl(input, manufacturerData) {
  const warnings = new Set();
  const matrix = oflMatrix(input.matrix);
  const {definitions, switching, replacePixel} = oflChannelDefinitions(input, matrix);
  const modeIds = new Set();
  const modes = input.modes.map(mode => {
    const names = mode.channels.flatMap(entry => {
      if (entry === null || typeof entry === "string") return [entry];
      if (entry?.insert !== "matrixChannels" || !["perPixel", "perChannel"].includes(entry.channelOrder) || !Array.isArray(entry.templateChannels)) {
        throw Error("Nicht unterstützter OFL-Kanalblock.");
      }
      const keys = matrix.orderedKeys(entry.repeatFor);
      if (!keys.length || keys.some(key => !matrix.pixels.has(key))) throw Error("OFL-Matrixblock verweist auf unbekannte Pixel.");
      const resolve = (channel, key) => channel === null ? null : replacePixel(channel, key);
      return entry.channelOrder === "perPixel"
        ? keys.flatMap(key => entry.templateChannels.map(channel => resolve(channel, key)))
        : entry.templateChannels.flatMap(channel => keys.map(key => resolve(channel, key)));
    });
    if (!slot(names.length)) throw Error("Ein OFL-Modus muss 1 bis 512 DMX-Kanäle belegen.");
    const channels = names.map((key, index) => {
      const number = index + 1;
      if (key === null) return {...unsetChannel(number), sourceIds: ["ofl"]};
      if (switching.has(key)) {
        warnings.add("Dynamisch umgeschaltete OFL-Kanäle müssen manuell zugeordnet werden.");
        return {id: `channel-${number}`, number, name: key, function: "control", sourceIds: ["ofl"]};
      }
      const definition = definitions.get(key);
      if (!definition) throw Error(`Unbekannter OFL-Kanal „${key}“.`);
      const {name, data, capabilities, aliases, pixelKey, index: fineIndex} = definition;
      const resolution = Number(data.dmxValueResolution?.replace("bit", "")) / 8 || aliases.length + 1;
      if (![1, 2, 3].includes(resolution)) throw Error(`Nicht unterstützte Auflösung in OFL-Kanal „${key}“.`);
      const firstFineIndex = aliases.map(alias => names.indexOf(alias) + 1).filter(Boolean);
      if (firstFineIndex.length > 1) warnings.add("Bei OFL-Kanälen über 16 Bit ist nur der erste Feinkanal gekoppelt.");
      const {ranges, ambiguous} = fineIndex ? {ranges: [], ambiguous: false} : oflDmxRanges(capabilities, resolution, name, input.wheels);
      if (ambiguous) warnings.add("OFL-Bereiche mit Feinbyte-Grenzen erscheinen nur für vollständig belegte Grobbyte-Werte. Gerätetabelle hinzuziehen.");
      let functionId = mainFunction(ranges, "custom");
      if (ambiguous) functionId = "control";
      if (fineIndex) {
        const coarseFunction = capabilities.length === 1 ? oflFunction(capabilities[0], name, input.wheels) : "";
        functionId = ["pan", "tilt"].includes(coarseFunction) && fineIndex === 1 ? `${coarseFunction}-fine` : "fine";
      }
      return {id: `channel-${number}`, number, name, function: functionId, group: functionGroup(functionId),
        default: oflDefault(data.defaultValue, resolution, fineIndex), fine: fineIndex ? null : (firstFineIndex[0] ?? null),
        pixel: matrix.pixels.get(pixelKey)?.id, sourceIds: ["ofl"], ranges,
        ...(!fineIndex && capabilities.length === 1 ? oflPhysicalRange(capabilities[0]) : {})};
    });
    return {id: uniqueId(mode.shortName || mode.name, "mode", modeIds), name: mode.name, footprint: names.length, channels};
  });
  const manufacturerKey = cleanText(input.manufacturerKey);
  const fixtureKey = cleanText(input.fixtureKey);
  const manufacturer = cleanText(input.manufacturer?.name) || cleanText(input.manufacturer) ||
    cleanText(manufacturerKey && Object.hasOwn(manufacturerData ?? {}, manufacturerKey) ? manufacturerData[manufacturerKey]?.name : "") || manufacturerKey;
  const url = cleanText(input.oflURL) || (manufacturerKey && fixtureKey
    ? `https://open-fixture-library.org/${encodeURIComponent(manufacturerKey)}/${encodeURIComponent(fixtureKey)}` : "");
  const id = `ofl-${slug([manufacturerKey || manufacturer, fixtureKey || input.name].filter(Boolean).join("-")) || "fixture"}`;
  const physical = [...oflPhysical(input.physical), ...input.modes.flatMap(mode => oflPhysical(mode.physical)
    .map(item => ({...item, label: `${mode.name} · ${item.label}`})))];
  return normalizeProfile({id, manufacturer, model: input.name, type: oflDeviceType(input),
    description: [input.comment, ...warnings].filter(Boolean).join("\n"), firmware: input.rdm?.softwareVersion,
    manualUrl: input.links?.manual?.[0], websiteUrl: input.links?.productPage?.[0], physical,
    pixels: [...matrix.pixels.values()], sources: [{id: "ofl", title: "Open Fixture Library", url, status: "imported"}], modes});
}

export function importProfiles(input) {
  let data = input;
  if (typeof input === "string") {
    if (/^\s*</.test(input)) return importQlc(input);
    try { data = JSON.parse(input); }
    catch { throw Error("Die Datei enthält kein gültiges Profil-JSON."); }
  }
  const profiles = Array.isArray(data) ? data : Array.isArray(data?.profiles) ? data.profiles : [data];
  if (!profiles.length) throw Error("Die Datei enthält keine Geräteprofile.");
  const ids = new Set();
  return profiles.map(profile => {
    if (!record(profile)) throw Error("Unbekanntes Geräteprofilformat.");
    const isOfl = Array.isArray(profile.modes) && (record(profile.availableChannels) || record(profile.templateChannels));
    const normalized = isOfl ? importOfl(profile, data?.manufacturers) : normalizeProfile(profile);
    const key = `${normalized.id}:${normalized.revision}`;
    if (ids.has(key)) throw Error(`Die Profilkennung „${normalized.id}“ ist in Revision ${normalized.revision} mehrfach vorhanden.`);
    ids.add(key);
    return normalized;
  });
}

const qlcPresets = {
  PositionPan: "pan", PositionTilt: "tilt", PositionPanFine: "pan-fine", PositionTiltFine: "tilt-fine",
  IntensityMasterDimmer: "dimmer", IntensityDimmer: "dimmer", IntensityRed: "red", IntensityGreen: "green",
  IntensityBlue: "blue", IntensityWhite: "white", IntensityAmber: "amber", IntensityUV: "uv", IntensityCyan: "cyan",
  IntensityMagenta: "magenta", IntensityYellow: "yellow", IntensityLime: "lime", ShutterOpen: "shutter-open",
  ShutterClose: "shutter-closed", ShutterClosed: "shutter-closed", PrismEffectOn: "prism", PrismEffectOff: "prism",
  GoboMacro: "gobo", GoboShakeMacro: "gobo-shake", ColorMacro: "color-macro", ColorDoubleMacro: "color-macro"
};

function qlcFunction(preset, group, color, name) {
  if (Object.hasOwn(qlcPresets, preset)) return qlcPresets[preset];
  if (/^Shutter(?:Strobe|Pulse)|^Strobe/.test(preset)) return "strobe";
  if (/^SpeedPanTilt/.test(preset)) return "pan-tilt-speed";
  for (const [prefix, id] of [["BeamFocus", "focus"], ["BeamZoom", "zoom"], ["BeamIris", "iris"], ["BeamFrost", "frost"],
    ["Rotation", group === "gobo" ? "gobo-rotation" : group === "prism" ? "prism-rotation" : "rotation"]]) {
    if (preset.startsWith(prefix)) return id;
  }
  const colorId = slug(color);
  if (colorFunctions.has(colorId)) return colorId;
  const key = slug(name);
  if (key === "open" && group === "shutter") return "shutter-open";
  if (/^(?:close|closed)$/.test(key) && group === "shutter") return "shutter-closed";
  if (/\bstrobe\b/.test(key) && group === "shutter") return "strobe";
  const nameFunctions = new Set(["dimmer", "focus", "zoom", "iris", "frost", "prism", "prism-rotation", "gobo-rotation", "pan-tilt-speed"]);
  if (nameFunctions.has(key)) return key;
  const groups = {intensity: "dimmer", colour: "color-wheel", color: "color-wheel", gobo: "gobo", shutter: "shutter",
    pan: "pan", tilt: "tilt", speed: "speed", prism: "prism", effect: "effect", maintenance: "maintenance", nothing: "no-function"};
  return describedFunction(name, Object.hasOwn(groups, group) ? groups[group] : "custom");
}

const xmlChildren = (element, name) => Array.from(element?.childNodes || []).filter(child => child.nodeType === 1 && child.localName === name);
const xmlChild = (element, name) => xmlChildren(element, name)[0];
const xmlText = (element, name) => cleanText(xmlChild(element, name)?.textContent);
const xmlAttribute = (element, name) => cleanText(element?.getAttribute(name));
const xmlInteger = value => /^\d+$/.test(value) ? Number(value) : NaN;

function qlcPhysical(element) {
  const fields = [
    ["Bulb", "Type", "Leuchtmittel", ""], ["Bulb", "Lumens", "Lichtstrom", " lm"],
    ["Bulb", "ColourTemperature", "Farbtemperatur", " K"], ["Dimensions", "Weight", "Gewicht", " kg"],
    ["Dimensions", "Width", "Breite", " mm"], ["Dimensions", "Height", "Höhe", " mm"],
    ["Dimensions", "Depth", "Tiefe", " mm"], ["Lens", "Name", "Linse", ""],
    ["Lens", "DegreesMin", "Minimaler Abstrahlwinkel", "°"], ["Lens", "DegreesMax", "Maximaler Abstrahlwinkel", "°"],
    ["Focus", "PanMax", "Maximaler Pan-Winkel", "°"], ["Focus", "TiltMax", "Maximaler Tilt-Winkel", "°"],
    ["Technical", "PowerConsumption", "Leistung", " W"], ["Technical", "DmxConnector", "DMX-Anschluss", ""]
  ];
  return fields.flatMap(([node, attr, label, unit]) => {
    const value = xmlAttribute(xmlChild(element, node), attr);
    return value && (!unit || Number(value) > 0) ? [{label, value: `${value}${unit}`}] : [];
  });
}

export function importQlc(xml, Parser = globalThis.DOMParser) {
  if (typeof xml !== "string") throw Error("QLC+-Profile müssen als XML-Text vorliegen.");
  if (typeof Parser !== "function") throw Error("Der QLC+-Import benötigt einen XML-Parser.");
  if (/<!ENTITY|<!DOCTYPE\s+[^>]*(?:\[|\bSYSTEM\b|\bPUBLIC\b)/i.test(xml)) throw Error("Die QLC+-Datei enthält eine externe oder benutzerdefinierte XML-Deklaration.");
  const document = new Parser().parseFromString(xml, "application/xml");
  const root = document.documentElement;
  if (root?.localName !== "FixtureDefinition" || document.getElementsByTagName("parsererror").length) {
    throw Error("Die Datei ist keine gültige QLC+-Gerätedefinition (.qxf).");
  }
  const warnings = new Set();
  const definitions = new Map();
  for (const node of xmlChildren(root, "Channel")) {
    const name = xmlAttribute(node, "Name");
    if (!name || definitions.has(name)) throw Error("QLC+-Kanalname fehlt oder ist doppelt vorhanden.");
    const preset = xmlAttribute(node, "Preset");
    const group = slug(xmlText(node, "Group"));
    const fallback = qlcFunction(preset, group, xmlText(node, "Colour"), name);
    const fine = xmlAttribute(xmlChild(node, "Group"), "Byte") === "1" || ["pan-fine", "tilt-fine"].includes(fallback);
    const ranges = xmlChildren(node, "Capability").map(capability => {
      const label = cleanText(capability.textContent);
      const rangePreset = xmlAttribute(capability, "Preset");
      const detected = qlcFunction(rangePreset, group, "", label);
      const functionId = detected === "custom" ? fallback : detected;
      if (xmlChildren(capability, "Alias").length) warnings.add("Dynamische QLC+-Kanal-Aliase müssen manuell zugeordnet werden.");
      return {min: xmlInteger(xmlAttribute(capability, "Min")), max: xmlInteger(xmlAttribute(capability, "Max")),
        name: label || functionNames[functionId] || "DMX-Bereich", function: functionId, sourceIds: ["qlc"]};
    });
    const explicitDefault = xmlAttribute(node, "Default");
    const coarseFunction = fallback.replace(/-fine$/, "");
    const fineFunction = ["pan", "tilt"].includes(coarseFunction) ? `${coarseFunction}-fine` : "fine";
    definitions.set(name, {name, function: fine ? fineFunction : mainFunction(ranges, fallback),
      default: explicitDefault ? xmlInteger(explicitDefault) : null, fine, coarseFunction, ranges, sourceIds: ["qlc"]});
  }
  const pixels = [];
  const physical = qlcPhysical(xmlChild(root, "Physical"));
  const modeIds = new Set();
  const modes = xmlChildren(root, "Mode").map(node => {
    const name = xmlAttribute(node, "Name");
    const id = uniqueId(name, "mode", modeIds);
    const references = new Map();
    for (const channel of xmlChildren(node, "Channel")) {
      const number = xmlInteger(xmlAttribute(channel, "Number")) + 1;
      const channelName = cleanText(channel.textContent);
      const definition = definitions.get(channelName);
      if (!slot(number) || references.has(number)) throw Error(`Ungültige Kanalnummer im QLC+-Modus „${name}“.`);
      if (!definition) throw Error(`Unbekannter QLC+-Kanal „${channelName}“.`);
      references.set(number, definition);
    }
    const footprint = Math.max(0, ...references.keys());
    const addresses = new Map();
    xmlChildren(node, "Head").forEach((head, index) => {
      const pixelId = `${id}-pixel-${index + 1}`;
      pixels.push({id: pixelId, name: `${name} · Kopf ${index + 1}`});
      for (const channel of xmlChildren(head, "Channel")) {
        const number = xmlInteger(cleanText(channel.textContent)) + 1;
        if (!references.has(number)) throw Error(`QLC+-Kopf verweist im Modus „${name}“ auf einen unbekannten Kanal.`);
        if (addresses.has(number)) warnings.add("QLC+-Kanäle mit mehreren Kopf-Zuordnungen werden als gemeinsame Kanäle geführt.");
        addresses.set(number, addresses.has(number) ? "" : pixelId);
      }
    });
    const channels = Array.from({length: footprint}, (_, index) => {
      const number = index + 1;
      const definition = references.get(number);
      if (!definition) return {id: `channel-${number}`, number, name: `Kanal ${number}`, function: "custom"};
      const {fine, coarseFunction, ...data} = definition;
      const pixel = addresses.get(number);
      const sameControl = ([address, candidate]) => candidate.coarseFunction === coarseFunction && addresses.get(address) === pixel;
      const candidates = [...references].filter(sameControl);
      const low = candidates.filter(([, candidate]) => candidate.fine);
      const high = candidates.filter(([, candidate]) => !candidate.fine);
      if (fine && (low.length !== 1 || high.length !== 1)) warnings.add("Mehrdeutige QLC+-Feinkanäle müssen manuell gekoppelt werden.");
      return {...data, id: `channel-${number}`, number, group: functionGroup(data.function), pixel,
        fine: !fine && low.length === 1 && high.length === 1 ? low[0][0] : null};
    });
    physical.push(...qlcPhysical(xmlChild(node, "Physical")).map(item => ({...item, label: `${name} · ${item.label}`})));
    return {id, name, footprint, channels};
  });
  const manufacturer = xmlText(root, "Manufacturer");
  const model = xmlText(root, "Model");
  return [normalizeProfile({id: `qlc-${slug(`${manufacturer}-${model}`) || "fixture"}`, manufacturer, model,
    type: importedType(xmlText(root, "Type")), description: [...warnings].join("\n"),
    physical, pixels, modes,
    sources: [{id: "qlc", title: "QLC+-Gerätedefinition", status: "imported"}]})];
}
