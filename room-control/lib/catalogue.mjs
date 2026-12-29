// The device library of PGB Light, prepared by build-catalogue.mjs: a small index in memory, the profiles stay on the disk.
import {closeSync, existsSync, openSync, readFileSync, readSync} from "node:fs";
import {inflateRawSync} from "node:zlib";

const plain = text => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function createCatalogue(folder) {
  let index = null;
  const load = () => index ??= existsSync(`${folder}/index.json`) ? JSON.parse(readFileSync(`${folder}/index.json`, "utf8")).map(([key, manufacturer, model, type, modes, offset, length]) => ({key, manufacturer, model, type, modes, offset, length, text: plain(`${manufacturer} ${model}`)})) : [];
  const show = ({key, manufacturer, model, type, modes}) => ({key, manufacturer, model, type, modes});
  return {
    size: () => load().length,
    search(query, limit = 40) {
      const words = plain(query).split(/\s+/).filter(Boolean), found = load().filter(item => words.every(word => item.text.includes(word)));
      return {total: found.length, profiles: found.slice(0, limit).map(show)};
    },
    get(key) {
      const item = load().find(entry => entry.key === key);
      if (!item) return null;
      const file = openSync(`${folder}/data.bin`, "r"), buffer = Buffer.alloc(item.length);
      try { readSync(file, buffer, 0, item.length, item.offset); } finally { closeSync(file); }
      return JSON.parse(inflateRawSync(buffer).toString("utf8"));
    }
  };
}
