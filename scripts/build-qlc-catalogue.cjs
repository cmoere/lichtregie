"use strict";
// Adds the QLC+ fixture definitions (Apache License 2.0, https://github.com/mcallegari/qlcplus,
// folder resources/fixtures) to the device catalogue as public/fixture-catalogue-qlc.json.
// Devices that the Open Fixture Library already has are skipped. Usage:
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/mcallegari/qlcplus /tmp/qlc
//   git -C /tmp/qlc sparse-checkout set resources/fixtures
//   node scripts/build-qlc-catalogue.cjs /tmp/qlc
const fs = require("node:fs");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {DOMParser} = require("@xmldom/xmldom");
const zlib = require("node:zlib");

// Leaves out empty values and everything PGB Light derives again when loading (see fixture-catalogue-worker.mjs).
const drop = (value, key) => value === null || value === "" || value === false || (Array.isArray(value) && !value.length) ||
  key === "sourceIds" || key === "group" || key === "sources";
function compact(value, parent = "") {
  if (Array.isArray(value)) return value.map(item => compact(item, parent));
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (drop(item, key)) continue;
    if (parent === "channels" && (key === "id" || key === "number" || (key === "min" && item === 0) || (key === "max" && item === 255))) continue;
    if (key === "revision" && item === 1) continue;
    out[key] = compact(item, key);
  }
  return out;
}

(async () => {
  const source = process.argv[2];
  const folder = source && path.join(source, "resources", "fixtures");
  if (!folder || !fs.existsSync(folder)) {
    console.error("Pfad zum QLC+-Quellcode angeben (Ordner mit resources/fixtures).");
    process.exit(1);
  }
  const {importQlc} = await import("../public/profile-model.mjs");
  const [commit, date] = execFileSync("git", ["-C", source, "log", "-1", "--format=%H %cs"]).toString().trim().split(" ");
  const key = text => String(text ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const brand = name => key(name).replace(/^(americandj|adj)$/, "adj").replace(/lighting$|lights$|light$|professional$|pro$/, "");
  const ofl = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "fixture-catalogue-data.json"), "utf8"));
  const known = new Set(ofl.fixtures.map(item => `${brand(item.manufacturer)}|${key(item.name)}`));
  // Use the Open Fixture Library spelling of a manufacturer when both have it (e.g. "American DJ" → "ADJ").
  const names = new Map(ofl.fixtures.map(item => [brand(item.manufacturer), item.manufacturer]));
  const files = [];
  const walk = dir => { for (const name of fs.readdirSync(dir).sort()) { const file = path.join(dir, name); if (fs.statSync(file).isDirectory()) walk(file); else if (name.endsWith(".qxf")) files.push(file); } };
  walk(folder);
  const profiles = [];
  const skipped = [];
  let duplicates = 0;
  const seen = new Set();
  const quiet = {warning() {}, error() {}, fatalError(message) { throw Error(message); }};
  class Parser { parseFromString(xml, type) { return new DOMParser({onError: (level, message) => { if (level === "fatalError") throw Error(message); }, errorHandler: quiet}).parseFromString(xml, type); } }
  for (const file of files) {
    const relative = path.relative(source, file).split(path.sep).join("/");
    try {
      const imported = importQlc(fs.readFileSync(file, "utf8"), Parser);
      const profile = Array.isArray(imported) ? imported[0] : imported;
      profile.manufacturer = names.get(brand(profile.manufacturer)) ?? profile.manufacturer;
      const id = `${brand(profile.manufacturer)}|${key(profile.model)}`;
      if (known.has(id) || seen.has(id)) { duplicates++; continue; }
      seen.add(id);
      profile.id = `qlc-${key(profile.manufacturer)}-${key(profile.model)}`.slice(0, 120);
      profiles.push({...compact(profile), file: relative});
    } catch (error) {
      skipped.push(`${relative}: ${error.message}`);
    }
  }
  const out = {source: "QLC+", license: "Apache-2.0", url: "https://github.com/mcallegari/qlcplus", commit, date, count: profiles.length,
    manufacturers: new Set(profiles.map(profile => profile.manufacturer)).size, profiles};
  const target = path.join(__dirname, "..", "public", "fixture-catalogue-qlc.json.gz");
  fs.writeFileSync(target, zlib.gzipSync(JSON.stringify(out), {level: 9}));
  console.log(`${profiles.length} neue Profile von ${out.manufacturers} Herstellern · ${duplicates} schon im Katalog · ${skipped.length} übersprungen · ${(fs.statSync(target).size / 1e6).toFixed(1)} MB`);
  if (skipped.length) console.log(skipped.slice(0, 15).join("\n"));
})();
