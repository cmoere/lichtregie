"use strict";

const {existsSync, readFileSync, writeFileSync} = require("node:fs");
const {join} = require("node:path");

const root = join(__dirname, "..");
const headings = {
  new: {de: "Neu", en: "New"},
  improved: {de: "Verbessert", en: "Improved"},
  fixed: {de: "Behoben", en: "Fixed"},
  security: {de: "Sicherheit", en: "Safety and security"},
  known: {de: "Noch offen / Hinweise", en: "Known limitations and notes"},
  practice: {de: "Bedienung und Einordnung", en: "Use and context"}
};
const detailStart = /^(?:<!-- pgb-light-release-details -->|## Ausführliche Versionshinweise)\s*$/m;

function releaseBuilds(directory = root) {
  const history = JSON.parse(readFileSync(join(directory, "public", "releases.json"), "utf8"));
  return history.versions.flatMap(line => line.builds);
}

function markdown(build, language) {
  const lines = [`### ${build.overview.label[language]}`, "", build.overview.text[language]];
  for (const [key, entries] of Object.entries(build.sections)) {
    if (!entries.length) continue;
    lines.push("", `#### ${headings[key][language]}`, "");
    for (const {label, text} of entries) lines.push(`- **${label[language]}**. ${text[language]}`);
  }
  return lines.join("\n");
}

function withReleaseDetails(original, build) {
  const previous = original.replace(/\r\n/g, "\n").split(detailStart)[0].trim();
  const title = previous || `## PGB Light ${build.version}`;
  const detailed = ["## Ausführliche Versionshinweise", markdown(build, "de"),
    "## Detailed release notes", markdown(build, "en")].join("\n\n");
  return `${title}\n\n${detailed}\n`;
}

if (require.main === module) {
  const requested = process.argv[2] || require("../package.json").version;
  const builds = releaseBuilds().filter(build => requested === "--all" || build.version === requested);
  if (!builds.length) throw Error(`Keine Versionshinweise für ${requested}.`);
  for (const build of builds) {
    const path = join(root, "docs", "releases", `${build.version}.md`);
    const original = existsSync(path) ? readFileSync(path, "utf8") : "";
    writeFileSync(path, withReleaseDetails(original, build));
  }
  console.log(`Versionshinweise geschrieben: ${builds.length}`);
}

module.exports = {headings, releaseBuilds, withReleaseDetails};
