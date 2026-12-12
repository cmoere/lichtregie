import {normalizeProfile} from "./profile-model.mjs";

const maxArchive = 64 * 1024 * 1024;
const maxDescription = 8 * 1024 * 1024;
const zipEndMagic = 0x06054b50;
const zipDirectoryMagic = 0x02014b50;
const zipLocalMagic = 0x04034b50;
const decoder = new TextDecoder("utf-8", {fatal: true});

async function readDescription(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 22 || buffer.byteLength > maxArchive) {
    throw Error("Die GDTF-Datei hat eine ungültige Größe.");
  }
  const bytes = new Uint8Array(buffer);
  const zip = new DataView(buffer);
  let end = bytes.length - 22;
  const oldest = Math.max(0, end - 65535);
  while (end >= oldest && (zip.getUint32(end, true) !== zipEndMagic || end + 22 + zip.getUint16(end + 20, true) !== bytes.length)) end -= 1;
  if (end < oldest || zip.getUint16(end + 4, true) || zip.getUint16(end + 6, true)) {
    throw Error("Die GDTF-Datei benötigt ein vollständiges ZIP-Archiv.");
  }
  const count = zip.getUint16(end + 10, true);
  let cursor = zip.getUint32(end + 16, true);
  const directoryEnd = cursor + zip.getUint32(end + 12, true);
  if (directoryEnd > end) throw Error("Das ZIP-Inhaltsverzeichnis ist beschädigt.");
  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > directoryEnd || zip.getUint32(cursor, true) !== zipDirectoryMagic) throw Error("Das ZIP-Inhaltsverzeichnis ist beschädigt.");
    const nameSize = zip.getUint16(cursor + 28, true);
    const next = cursor + 46 + nameSize + zip.getUint16(cursor + 30, true) + zip.getUint16(cursor + 32, true);
    if (next > directoryEnd) throw Error("Das ZIP-Inhaltsverzeichnis ist beschädigt.");
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameSize));
    if (name === "description.xml" || name === "./description.xml") {
      const flags = zip.getUint16(cursor + 8, true);
      const method = zip.getUint16(cursor + 10, true);
      const storedSize = zip.getUint32(cursor + 20, true);
      const length = zip.getUint32(cursor + 24, true);
      const start = zip.getUint32(cursor + 42, true);
      if ((flags & 1) || ![0, 8].includes(method) || !length || length > maxDescription || start + 30 > directoryEnd ||
          zip.getUint32(start, true) !== zipLocalMagic) throw Error("Die GDTF-Beschreibung ist verschlüsselt, zu groß oder ungültig.");
      const data = start + 30 + zip.getUint16(start + 26, true) + zip.getUint16(start + 28, true);
      if (data + storedSize > directoryEnd) throw Error("Die GDTF-Beschreibung ist beschädigt.");
      const content = bytes.subarray(data, data + storedSize);
      if (method === 0) {
        if (length !== content.length) throw Error("Die GDTF-Beschreibung hat eine unerwartete Länge.");
        return decoder.decode(content);
      }
      const stream = new Blob([content]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.getReader();
      const decompressed = new Uint8Array(length);
      let offset = 0;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          if (offset + chunk.value.length > length) throw Error("Die entpackte GDTF-Beschreibung überschreitet ihre gemeldete Größe.");
          decompressed.set(chunk.value, offset);
          offset += chunk.value.length;
        }
      } finally {
        await reader.cancel();
      }
      if (offset !== length) throw Error("Die GDTF-Beschreibung hat eine unerwartete Länge.");
      return decoder.decode(decompressed);
    }
    cursor = next;
  }
  throw Error("Im GDTF-Archiv fehlt description.xml.");
}

const get = (element, name) => element?.getAttribute(name)?.trim() ?? "";
const children = (element, name) => [...(element?.children ?? [])].filter(child => child.localName === name);
const child = (element, name) => children(element, name)[0];
const number = value => value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;

function asDmx(value, width) {
  const match = /^(\d+)\/([1-4])(s?)$/.exec(value);
  if (!match) throw Error("DMX-Wert im GDTF-Profil ist ungültig.");
  const source = Number(match[1]);
  const sourceWidth = Number(match[2]);
  if (source >= 256 ** sourceWidth) throw Error("DMX-Wert überschreitet die angegebene Auflösung.");
  if (width <= sourceWidth) return Math.floor(source / (256 ** (sourceWidth - width)));
  const high = source * 256 ** (width - sourceWidth);
  return match[3] || sourceWidth > 1 ? high : high + source;
}

function controlFunction(attribute) {
  const key = attribute.toLowerCase();
  if (/^pan(?:$|coarse)/.test(key)) return "pan";
  if (/^tilt(?:$|coarse)/.test(key)) return "tilt";
  if (/^dimmer/.test(key)) return "dimmer";
  if (/^strobe/.test(key)) return "strobe";
  if (/^shutter/.test(key)) return "shutter";
  if (/^gobo\d/.test(key)) return /rot|pos/.test(key) ? "gobo-rotation" : "gobo";
  if (/^colortemperature/.test(key)) return "color-temperature";
  if (/^color\d/.test(key)) return "color-wheel";
  if (/^prism/.test(key)) return /rot|pos/.test(key) ? "prism-rotation" : "prism";
  if (/^colormacro/.test(key)) return "color-macro";
  return ({coloradd_r: "red", coloradd_g: "green", coloradd_b: "blue", coloradd_w: "white", coloradd_ww: "warm-white",
    coloradd_cw: "cold-white", coloradd_uv: "uv", coloradd_a: "amber", zoom: "zoom", focus: "focus",
    iris: "iris", frost: "frost", reset: "reset", control: "control", none: "no-function",
    fan: "fan", fog: "fog", hazer: "haze", relay: "relay"})[key] || "custom";
}

function importMode(mode, index) {
  const list = children(child(mode, "DMXChannels"), "DMXChannel");
  const covered = new Map();
  for (const channel of list) {
    const raw = get(channel, "Offset");
    if (!raw || raw === "None") continue;
    if (!["", "1"].includes(get(channel, "DMXBreak"))) throw Error("DMX-Breaks und über Geometrien versetzte Adressen");
    const slots = raw.split(",").map(value => Number(value));
    if (slots.length > 2 || new Set(slots).size !== slots.length || slots.some(slot => !Number.isInteger(slot) || slot < 1 || slot > 512 || covered.has(slot))) {
      throw Error("ungültige Kanaloffsets, Überschneidungen oder mehr als 16 Bit");
    }
    const functions = children(channel, "LogicalChannel").flatMap(logical => children(logical, "ChannelFunction").map(part => ({
      part, attribute: get(part, "Attribute") || get(logical, "Attribute")
    })));
    if (!functions.length || functions.some(({part}) => get(part, "ModeMaster") || child(part, "SubChannelSet"))) {
      throw Error("fehlende oder von anderen Kanälen abhängige Wertebereiche");
    }
    const width = slots.length;
    const boundaries = [];
    const resolutionStep = width === 2 ? 256 : 1;
    const boundary = value => {
      const encoded = asDmx(value || "0/1s", width);
      const unmirrored = width === 2 && /\/1s?$/.test(value || "0/1s") ? encoded >> 8 : null;
      if (unmirrored === null && encoded % resolutionStep) throw Error("Wertebereiche mit Feinkanalgrenzen");
      return unmirrored ?? encoded / resolutionStep;
    };
    for (const {part, attribute} of functions) {
      const name = get(part, "Name") || attribute;
      const functionId = controlFunction(attribute);
      const first = boundary(get(part, "DMXFrom"));
      boundaries.push({min: first, name, function: functionId});
      for (const range of children(part, "ChannelSet")) {
        const min = boundary(get(range, "DMXFrom"));
        if (min < first) throw Error("ungültige Unterbereiche");
        const label = get(range, "Name");
        const classification = /(?:strob|flash|blitz)/i.test(label) ? "strobe"
          : /^(?:closed|geschlossen|shutter.?(?:off|closed))$/i.test(label) ? "shutter-closed"
            : /^(?:open|offen|shutter.?open)$/i.test(label) ? "shutter-open"
              : /reset|werkseinstellung/i.test(label) ? "reset" : functionId;
        if (min === first) boundaries[boundaries.length - 1] = {min, name: label || name, function: classification};
        else boundaries.push({min, name: label || name, function: classification});
      }
    }
    boundaries.sort((a, b) => a.min - b.min);
    if (new Set(boundaries.map(item => item.min)).size !== boundaries.length) throw Error("überlappende Funktionen");
    const ranges = boundaries.map((item, i) => ({...item, max: (boundaries[i + 1]?.min ?? 256) - 1}));
    const initial = get(channel, "InitialFunction").split(".").at(-1);
    const initialNode = functions.find(({part}) => get(part, "Name") === initial)?.part ?? functions[0].part;
    const defaultText = get(initialNode, "Default") || get(channel, "Default");
    const defaultValue = defaultText ? asDmx(defaultText, width) : null;
    const linked = slots[1] ?? null;
    const sameFunction = new Set(ranges.map(range => range.function)).size === 1;
    const blackout = ranges.find(range => range.function === "shutter-closed")?.min ?? null;
    covered.set(slots[0], {
      id: "slot-" + slots[0], number: slots[0], name: get(functions[0].part, "Name") || functions[0].attribute || "Kanal " + slots[0],
      function: sameFunction ? ranges[0].function : "custom",
      default: width === 2 && defaultValue !== null ? defaultValue >> 8 : defaultValue,
      blackout, fine: linked, ranges
    });
    if (linked) covered.set(linked, {id: "slot-" + linked, number: linked, name: "Feinkanal " + slots[0], function: "fine", default: defaultValue === null ? null : defaultValue & 255});
  }
  if (!covered.size) throw Error("keine physischen DMX-Kanäle");
  const footprint = Math.max(...covered.keys());
  const channels = Array.from({length: footprint}, (_, index) => {
    const number = index + 1;
    return covered.get(number) ?? {id: "slot-" + number, number, name: "Nicht belegt", function: "no-function"};
  });
  return {id: "gdtf-mode-" + (index + 1), name: get(mode, "Name") || "Modus " + (index + 1), footprint, channels};
}

export async function importGdtf(buffer, fileName, Parser = globalThis.DOMParser) {
  const xml = await readDescription(buffer);
  if (!Parser || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("Die GDTF-Beschreibung enthält unzulässige XML-Deklarationen.");
  const document = new Parser().parseFromString(xml, "application/xml");
  const fixture = child(document.documentElement, "FixtureType");
  if (document.documentElement?.localName !== "GDTF" || !fixture || document.querySelector("parsererror")) throw Error("Das Archiv enthält keine GDTF-Gerätebeschreibung.");
  if (fixture.querySelector("GeometryReference > Break")) throw Error("Diese GDTF-Datei verwendet Geometrie-Referenzen mit Adressversatz. Nutze für dieses Gerät ein OFL- oder QLC+-Profil.");
  const manufacturer = get(fixture, "Manufacturer");
  const model = get(fixture, "Name") || get(fixture, "LongName");
  const fixtureId = get(fixture, "FixtureTypeID");
  const modes = [];
  const omitted = [];
  for (const [index, item] of children(child(fixture, "DMXModes"), "DMXMode").entries()) {
    try {
      modes.push(importMode(item, index));
    } catch (error) {
      omitted.push((get(item, "Name") || "Modus " + (index + 1)) + ": " + error.message);
    }
  }
  if (!modes.length) throw Error("Für dieses GDTF-Profil wurde kein physisch unterstützter DMX-Modus übernommen. " + omitted.join(" · "));
  const key = [manufacturer, model].join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 96);
  const id = /^\{?[a-f\d]{8}-[a-f\d-]{27,32}\}?$/i.test(fixtureId) ? fixtureId.replace(/[{}]/g, "") : key || "geraet";
  const description = [get(fixture, "Description"), omitted.length ? "Weitere Modi übersprungen: " + omitted.join(" · ") : ""].filter(Boolean).join(" ");
  return [normalizeProfile({
    id: "gdtf-" + id, manufacturer, model, type: "custom", description,
    sources: [{id: "gdtf", title: fileName || "GDTF description.xml", status: "imported"}],
    modes: modes.map(mode => ({...mode, channels: mode.channels.map(channel => ({...channel, sourceIds: ["gdtf"],
      ranges: (channel.ranges ?? []).map(range => ({...range, sourceIds: ["gdtf"]}))}))}))
  })];
}
