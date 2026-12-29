// Prepares the device library of PGB Light for the Room Control server: a small index and one compressed block per device,
// so that a Raspberry Pi does not have to hold all profiles in memory. Usage: node scripts/build-room-catalogue.mjs TARGET
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {deflateRawSync} from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), target = process.argv[2] ?? join(root, "room-control", "catalogue");
// The conversion itself is the one of the app; its worker gets the two things a browser would provide.
const profiles = await new Promise((resolve, reject) => {
  globalThis.self = {addEventListener: (name, work) => { globalThis.start = work; }, postMessage: data => data.error ? reject(Error(data.error)) : resolve(data.profiles)};
  globalThis.fetch = async url => { const data = readFileSync(join(root, "public", url)); return url.endsWith(".gz") ? {ok: true, body: new Blob([data]).stream()} : {ok: true, json: async () => JSON.parse(data)}; };
  import("../public/fixture-catalogue-worker.mjs").then(() => globalThis.start({data: {url: "fixture-catalogue-data.json", qlcUrl: "fixture-catalogue-qlc.json.gz", extraUrl: "fixture-catalogue-extra.json"}}), reject);
});
const index = [], blocks = [], used = new Set(); let offset = 0;
for (const profile of profiles.sort((a, b) => `${a.manufacturer} ${a.model}`.localeCompare(`${b.manufacturer} ${b.model}`, "de"))) {
  const key = `${profile.id}:${profile.revision}`;
  if (used.has(key)) continue;
  used.add(key);
  const block = deflateRawSync(JSON.stringify(profile), {level: 9});
  index.push([key, profile.manufacturer, profile.model, profile.type, profile.modes.length, offset, block.length]); blocks.push(block); offset += block.length;
}
mkdirSync(target, {recursive: true});
writeFileSync(join(target, "index.json"), JSON.stringify(index)); writeFileSync(join(target, "data.bin"), Buffer.concat(blocks));
console.log(`${index.length} Geräte, ${Math.round(offset / 1024)} KB`);
