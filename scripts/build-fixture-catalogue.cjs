"use strict";
// Builds public/fixture-catalogue-data.json from the Open Fixture Library (MIT License,
// https://github.com/OpenLightingProject/open-fixture-library). Usage:
//   git clone --depth 1 https://github.com/OpenLightingProject/open-fixture-library.git /tmp/ofl
//   node scripts/build-fixture-catalogue.cjs /tmp/ofl
const fs = require("node:fs");
const path = require("node:path");
const {execFileSync} = require("node:child_process");

(async () => {
  const source = process.argv[2];
  if (!source || !fs.existsSync(path.join(source, "fixtures", "manufacturers.json"))) {
    console.error("Pfad zur Open Fixture Library angeben (Ordner mit fixtures/manufacturers.json).");
    process.exit(1);
  }
  const {importProfiles} = await import("../public/profile-model.mjs");
  const commit = execFileSync("git", ["-C", source, "log", "-1", "--format=%H %cs"]).toString().trim().split(" ");
  const manufacturers = JSON.parse(fs.readFileSync(path.join(source, "fixtures", "manufacturers.json"), "utf8"));
  const profiles = [];
  const skipped = [];
  for (const key of Object.keys(manufacturers).filter(key => !key.startsWith("$")).sort()) {
    const dir = path.join(source, "fixtures", key);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter(name => name.endsWith(".json")).sort()) {
      const fixture = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (fixture.redirectTo) continue;
      const input = {...fixture, manufacturer: manufacturers[key].name, manufacturerKey: key, fixtureKey: file.replace(/\.json$/, "")};
      try {
        importProfiles([input]);
        delete input.$schema;
        profiles.push(input);
      } catch (error) {
        skipped.push(`${key}/${file}: ${error.message}`);
      }
    }
  }
  const out = {source: "Open Fixture Library", license: "MIT", url: "https://github.com/OpenLightingProject/open-fixture-library",
    commit: commit[0], date: commit[1], count: profiles.length,
    manufacturers: new Set(profiles.map(profile => profile.manufacturer)).size,
    websites: Object.fromEntries(Object.entries(manufacturers).filter(([key, value]) => !key.startsWith("$") && value.website).map(([key, value]) => [key, value.website])),
    fixtures: profiles};
  const target = path.join(__dirname, "..", "public", "fixture-catalogue-data.json");
  fs.writeFileSync(target, JSON.stringify(out));
  console.log(`${profiles.length} Profile von ${out.manufacturers} Herstellern · ${(fs.statSync(target).size / 1e6).toFixed(1)} MB · ${skipped.length} übersprungen`);
  if (skipped.length) console.log(skipped.slice(0, 40).join("\n"));
})();
