"use strict";

const assert = require("node:assert/strict");
const {readdirSync, readFileSync} = require("node:fs");
const {join} = require("node:path");
const {test} = require("node:test");
const {headings, withReleaseDetails} = require("../scripts/release-notes.cjs");

const root = join(__dirname, "..");
const history = JSON.parse(readFileSync(join(root, "public", "releases.json"), "utf8"));
const builds = history.versions.flatMap(line => line.builds.map(build => ({...build, line: line.line})));
const compare = (a, b) => a.split(".").map(Number).reduce((result, value, index) => result || value - b.split(".").map(Number)[index], 0);

test("die Update-Historie enthält die aktuelle Version und alle Versionshinweise", () => {
  const {version} = require(join(root, "package.json"));
  const versions = builds.map(build => build.version);
  assert.ok(versions.includes(version), `Version ${version} fehlt in public/releases.json`);
  for (const file of readdirSync(join(root, "docs", "releases"))) {
    assert.ok(versions.includes(file.replace(/\.md$/, "")), `${file} fehlt in public/releases.json`);
  }
  assert.equal(new Set(versions).size, versions.length, "keine doppelten Versionen");
});

test("Versionen sind absteigend, gehören zur richtigen Linie und sind zweisprachig", () => {
  for (let index = 1; index < builds.length; index++) assert.ok(compare(builds[index - 1].version, builds[index].version) > 0);
  for (const build of builds) {
    assert.equal(build.version.split(".").slice(0, 2).join("."), build.line);
    assert.match(build.releaseDate, /^\d{4}-\d{2}-\d{2}$/);
    const texts = [build.overview?.label, build.overview?.text, ...Object.values(build.sections).flat().flatMap(entry => [entry.label, entry.text])];
    for (const text of texts) assert.ok(text?.de && text?.en, `${build.version}: Text ohne Deutsch oder Englisch`);
    assert.ok(build.sections.practice?.length, `${build.version}: Bedienung und Einordnung fehlen`);
    for (const section of Object.keys(build.sections)) assert.ok(headings[section], `${build.version}: Überschrift für ${section} fehlt`);
    const markdown = readFileSync(join(root, "docs", "releases", `${build.version}.md`), "utf8").replace(/\r\n/g, "\n");
    assert.equal(withReleaseDetails(markdown, build), markdown, `${build.version}: npm run release:notes ausführen`);
  }
});

test("Update-Dialog zeigt aus zweisprachigen Hinweisen die gewählte Sprache", async () => {
  const {localizedReleaseNotes} = await import("../public/update-settings.mjs");
  const build = builds[0];
  const markdown = withReleaseDetails("", build);
  assert.ok(localizedReleaseNotes(markdown, "de").includes(build.overview.text.de));
  assert.ok(!localizedReleaseNotes(markdown, "de").includes(build.overview.text.en));
  assert.ok(localizedReleaseNotes(markdown, "en").includes(build.overview.text.en));
  assert.ok(!localizedReleaseNotes(markdown, "en").includes(build.overview.text.de));
  assert.equal(localizedReleaseNotes("Ältere Versionshinweise", "en"), "Ältere Versionshinweise");
});
