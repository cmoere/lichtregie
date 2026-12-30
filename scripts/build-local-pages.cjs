"use strict";
// Builds the phone and plan pages the desktop app serves itself in the local network into
// public/handy/. Same pages as on GitHub Pages, but with a direct connection instead of the relay.
// Run `npm run local-pages` after changing them; a test compares the result.
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const root = path.join(__dirname, "..");
const target = path.join(root, "public", "handy");

async function localPages() {
  const site = name => path.join(root, "site", "src", name);
  const result = await esbuild.build({entryPoints: {webscan: site("webscan.mjs"), foto: site("local-foto.mjs"), planen: site("local-planen.mjs"), lang: site("lang.mjs")}, absWorkingDir: root,
    outdir: target, bundle: true, format: "esm", platform: "browser", target: ["chrome110", "safari16", "firefox115"], minify: true, legalComments: "inline", write: false, logLevel: "warning"});
  const files = new Map(result.outputFiles.map(file => [path.basename(file.path), Buffer.from(file.contents)]));
  for (const [name, ...source] of [["webscan.html","site","src","webscan.html"],["webscan.css","site","src","webscan.css"],["foto.html", "site", "foto", "index.html"], ["planen.html", "site", "planen", "index.html"], ["foto.css", "site", "foto", "foto.css"],
    ["plan.css", "site", "planen", "plan.css"], ["site.css", "site", "site.css"]]) files.set(name, fs.readFileSync(path.join(root, ...source)));
  return files;
}

if (require.main === module) localPages().then(files => {
  fs.rmSync(target, {recursive: true, force: true});
  fs.mkdirSync(target, {recursive: true});
  for (const [name, data] of files) fs.writeFileSync(path.join(target, name), data);
  console.log(`Seiten für das WLAN gebaut: ${[...files.keys()].join(", ")}`);
}).catch(error => { console.error(error); process.exit(1); });

module.exports = {localPages};
