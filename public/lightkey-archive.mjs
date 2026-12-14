/* Reads Lightkey project files (.lightkeyproj): an Apple binary property list (bplist00)
   that holds an NSKeyedArchiver object graph. Format notes: github.com/jimhoggey/Lightkey-Skill
   (MIT). Works in the browser and in Node; no dependencies. */

export class PlistUid {
  constructor(value) { this.value = value; }
}

const textDecoder = new TextDecoder("utf-8");

function readUInt(bytes, offset, size) {
  let value = 0;
  for (let index = 0; index < size; index++) value = value * 256 + bytes[offset + index];
  return value;
}

export function parseBinaryPlist(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const header = textDecoder.decode(bytes.subarray(0, 8));
  if (!header.startsWith("bplist0")) throw Error("Die Datei ist keine binäre Property-List.");
  if (bytes.length < 40) throw Error("Die Lightkey-Datei ist unvollständig.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const trailer = bytes.length - 32;
  const offsetSize = bytes[trailer + 6];
  const refSize = bytes[trailer + 7];
  const count = readUInt(bytes, trailer + 8, 8);
  const top = readUInt(bytes, trailer + 16, 8);
  const tableStart = readUInt(bytes, trailer + 24, 8);
  if (!offsetSize || !refSize || count > 5_000_000 || tableStart + count * offsetSize > trailer) {
    throw Error("Die Objekttabelle der Lightkey-Datei ist beschädigt.");
  }
  const offsets = new Array(count);
  for (let index = 0; index < count; index++) offsets[index] = readUInt(bytes, tableStart + index * offsetSize, offsetSize);
  const cache = new Map();
  const active = new Set();

  function length(info, offset) {
    if (info !== 0xf) return {size: info, start: offset + 1};
    const marker = bytes[offset + 1];
    if (marker >> 4 !== 0x1) throw Error("Ungültige Längenangabe in der Lightkey-Datei.");
    const width = 1 << (marker & 0xf);
    return {size: readUInt(bytes, offset + 2, width), start: offset + 2 + width};
  }

  function readInteger(offset, width) {
    if (width === 8) {
      const value = view.getBigInt64(offset);
      return value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value;
    }
    if (width === 16) {
      const value = view.getBigUint64(offset + 8);
      return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value;
    }
    return readUInt(bytes, offset, width);
  }

  function object(ref) {
    if (cache.has(ref)) return cache.get(ref);
    if (ref >= count) throw Error("Ungültiger Objektverweis in der Lightkey-Datei.");
    if (active.has(ref)) throw Error("Zyklische Struktur in der Property-List.");
    active.add(ref);
    const offset = offsets[ref];
    const marker = bytes[offset];
    const type = marker >> 4;
    const info = marker & 0xf;
    let value;
    switch (type) {
      case 0x0: value = info === 0x8 ? false : info === 0x9 ? true : null; break;
      case 0x1: value = readInteger(offset + 1, 1 << info); break;
      case 0x2: value = info === 2 ? view.getFloat32(offset + 1) : view.getFloat64(offset + 1); break;
      case 0x3: value = new Date(Date.UTC(2001, 0, 1) + view.getFloat64(offset + 1) * 1000); break;
      case 0x4: { const {size, start} = length(info, offset); value = bytes.slice(start, start + size); break; }
      case 0x5: { const {size, start} = length(info, offset); value = textDecoder.decode(bytes.subarray(start, start + size)); break; }
      case 0x6: {
        const {size, start} = length(info, offset);
        let text = "";
        for (let index = 0; index < size; index++) text += String.fromCharCode(view.getUint16(start + index * 2));
        value = text;
        break;
      }
      case 0x7: { const {size, start} = length(info, offset); value = textDecoder.decode(bytes.subarray(start, start + size)); break; }
      case 0x8: value = new PlistUid(readUInt(bytes, offset + 1, info + 1)); break;
      case 0xa: case 0xb: case 0xc: {
        const {size, start} = length(info, offset);
        value = [];
        for (let index = 0; index < size; index++) value.push(object(readUInt(bytes, start + index * refSize, refSize)));
        break;
      }
      case 0xd: {
        const {size, start} = length(info, offset);
        value = {};
        for (let index = 0; index < size; index++) {
          const key = object(readUInt(bytes, start + index * refSize, refSize));
          value[String(key)] = object(readUInt(bytes, start + (size + index) * refSize, refSize));
        }
        break;
      }
      default: throw Error(`Unbekannter Datentyp ${type} in der Lightkey-Datei.`);
    }
    active.delete(ref);
    cache.set(ref, value);
    return value;
  }
  return object(top);
}

const arrayClasses = new Set(["NSArray", "NSMutableArray", "NSSet", "NSMutableSet", "NSOrderedSet", "NSMutableOrderedSet"]);
const dictionaryClasses = new Set(["NSDictionary", "NSMutableDictionary"]);
const stringClasses = new Set(["NSString", "NSMutableString"]);
const dataClasses = new Set(["NSData", "NSMutableData"]);

function uuidText(bytes) {
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function nsColor(raw, resolve) {
  const components = raw.NSRGB ?? raw.NSComponents;
  if (components instanceof Uint8Array) {
    const [r = 1, g = 1, b = 1, a = 1] = new TextDecoder().decode(components).replace(/\0/g, "").trim().split(/\s+/).map(Number);
    return {r, g, b, a};
  }
  if (raw.NSWhite instanceof Uint8Array) {
    const [w = 1, a = 1] = new TextDecoder().decode(raw.NSWhite).replace(/\0/g, "").trim().split(/\s+/).map(Number);
    return {r: w, g: w, b: w, a};
  }
  return {r: 1, g: 1, b: 1, a: 1, raw: resolve(raw)};
}

/** Decodes an NSKeyedArchiver graph into plain objects. Class instances keep their class in `$class`
    and every field, so nothing of the file is dropped. Cycles are kept as shared references. */
export function unarchive(plist) {
  if (plist?.$archiver !== "NSKeyedArchiver" || !Array.isArray(plist.$objects) || !plist.$top) {
    throw Error("Die Datei ist kein Lightkey-Projekt (NSKeyedArchiver fehlt).");
  }
  const objects = plist.$objects;
  const decoded = new Map();

  function className(raw) {
    return raw?.$class instanceof PlistUid ? objects[raw.$class.value]?.$classname ?? null : null;
  }
  function resolve(value) {
    if (value instanceof PlistUid) return node(value.value);
    if (Array.isArray(value)) return value.map(resolve);
    return value;
  }
  function node(index) {
    if (index === 0) return null;
    if (decoded.has(index)) return decoded.get(index);
    const raw = objects[index];
    if (raw === undefined) throw Error("Ungültiger Verweis im Lightkey-Projekt.");
    if (raw === null || typeof raw !== "object" || raw instanceof Uint8Array || raw instanceof Date) {
      decoded.set(index, raw);
      return raw;
    }
    const name = className(raw);
    if (!name) {
      const plain = {};
      decoded.set(index, plain);
      for (const [key, value] of Object.entries(raw)) plain[key] = resolve(value);
      return plain;
    }
    if (stringClasses.has(name)) {
      const text = typeof raw["NS.string"] === "string" ? raw["NS.string"]
        : raw["NS.bytes"] instanceof Uint8Array ? textDecoder.decode(raw["NS.bytes"]) : "";
      decoded.set(index, text);
      return text;
    }
    if (name === "NSUUID") {
      const value = raw["NS.uuidbytes"] instanceof Uint8Array && raw["NS.uuidbytes"].length === 16 ? uuidText(raw["NS.uuidbytes"]) : null;
      decoded.set(index, value);
      return value;
    }
    if (dataClasses.has(name)) {
      const value = raw["NS.data"] instanceof Uint8Array ? raw["NS.data"] : new Uint8Array();
      decoded.set(index, value);
      return value;
    }
    if (name === "NSDate") {
      const value = new Date(Date.UTC(2001, 0, 1) + Number(raw["NS.time"] ?? 0) * 1000);
      decoded.set(index, value);
      return value;
    }
    if (arrayClasses.has(name)) {
      const list = [];
      decoded.set(index, list);
      for (const item of raw["NS.objects"] ?? []) list.push(resolve(item));
      if (name.includes("Set")) Object.defineProperty(list, "$set", {value: true});
      return list;
    }
    if (dictionaryClasses.has(name)) {
      const map = {};
      decoded.set(index, map);
      const keys = raw["NS.keys"] ?? [];
      const values = raw["NS.objects"] ?? [];
      keys.forEach((key, position) => { map[String(resolve(key))] = resolve(values[position]); });
      return map;
    }
    if (name === "NSColor") {
      const color = nsColor(raw, resolve);
      decoded.set(index, color);
      return color;
    }
    const instance = {$class: name};
    decoded.set(index, instance);
    for (const [key, value] of Object.entries(raw)) {
      if (key !== "$class") instance[key] = resolve(value);
    }
    return instance;
  }

  const top = {};
  for (const [key, value] of Object.entries(plist.$top)) top[key] = resolve(value);
  const classes = {};
  for (const raw of objects) {
    const name = className(raw);
    if (name) classes[name] = (classes[name] ?? 0) + 1;
  }
  return {top, classes, objectCount: objects.length};
}

export function readLightkeyArchive(bytes) {
  return unarchive(parseBinaryPlist(bytes));
}

/** "{{x, y}, {w, h}}" → {x, y, width, height}; "{x, y}" → {x, y}. */
export function parseGeometry(value) {
  if (typeof value !== "string") return null;
  const numbers = value.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
  if (numbers.length === 4) return {x: numbers[0], y: numbers[1], width: numbers[2], height: numbers[3]};
  if (numbers.length === 2) return {x: numbers[0], y: numbers[1]};
  return null;
}

/** Lightkey colour: 64-bit integer, 16 bits per channel, blue lowest, red in bits 32–47. */
export function unpackLightkeyColor(value) {
  const packed = typeof value === "bigint" ? value : BigInt(Math.trunc(Number(value) || 0));
  const channel = shift => Number((packed >> BigInt(shift)) & 0xffffn) / 65535;
  return {r: channel(32), g: channel(16), b: channel(0)};
}

export function bytesToBase64(bytes) {
  let text = "";
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(text);
}
