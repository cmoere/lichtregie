"use strict";
// Builds the public HTTPS pages for GitHub Pages into _site/: start page, phone inspection
// form (relayed through Firebase) and the online scene plan. Run with `npm run site`.
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const firebaseConfig = require("../lib/firebase-config.cjs");
const {withMenu} = require("./site-menu.cjs");
const {buildGuides, buildDownload, buildLicenses} = require("./site-content.cjs");

const root = path.join(__dirname, "..");
const out = path.join(root, "_site");
fs.rmSync(out, {recursive: true, force: true});
for (const page of ["", "pruefung", "foto", "szenenplan", "buehnenplan", "planen", "kabelplan"]) {
  fs.mkdirSync(path.join(out, page), {recursive: true});
  fs.writeFileSync(path.join(out, page, "index.html"), withMenu(fs.readFileSync(path.join(root, "site", page, "index.html"), "utf8"), page));
}
fs.mkdirSync(path.join(out, "assets"), {recursive: true});
fs.cpSync(path.join(root,"public","handbuch"),path.join(out,"handbuch"),{recursive:true});
// The app shows the same handbook without this menu.
fs.writeFileSync(path.join(out, "handbuch", "index.html"), withMenu(fs.readFileSync(path.join(root, "public", "handbuch", "index.html"), "utf8"), "handbuch"));
fs.copyFileSync(path.join(root, "site", "menu.css"), path.join(out, "assets", "menu.css"));
fs.copyFileSync(path.join(root, "site", "site.css"), path.join(out, "assets", "site.css"));
fs.copyFileSync(path.join(root, "public", "inspection.css"), path.join(out, "assets", "inspection.css"));
fs.copyFileSync(path.join(root, "site", "foto", "foto.css"), path.join(out, "assets", "foto.css"));
fs.copyFileSync(path.join(root, "site", "planen", "plan.css"), path.join(out, "assets", "plan.css"));
fs.copyFileSync(path.join(root, "site", "account.css"), path.join(out, "assets", "account.css"));
fs.copyFileSync(path.join(root, "site", "szenenplan", "szenenplan.css"), path.join(out, "assets", "szenenplan.css"));
fs.copyFileSync(path.join(root, "public", "stage-view.css"), path.join(out, "assets", "stage-view.css"));
fs.copyFileSync(path.join(root, "public", "gemeinde.png"), path.join(out, "assets", "gemeinde.png"));
// Icon for the home screen of the iPad and the two pages that are also kept on the parish website
fs.mkdirSync(path.join(out, "room-control"), {recursive: true});
for (const name of ["icon-180.png", "licht.html", "admin-licht.html"]) fs.copyFileSync(path.join(root, "room-control", "web", name), path.join(out, "room-control", name));
for (const name of ["pgb-light.webp", "vorschau.jpg"]) fs.copyFileSync(path.join(root, "site", "media", name), path.join(out, "assets", name));
fs.writeFileSync(path.join(out, ".nojekyll"), "");

async function main() {
  await esbuild.build({
    entryPoints: {start: path.join(root, "site", "src", "start.mjs"), menu: path.join(root, "site", "src", "menu.mjs"), pruefung: path.join(root, "site", "src", "pruefung.mjs"), foto: path.join(root, "site", "src", "foto.mjs"), szenenplan: path.join(root, "site", "src", "szenenplan.mjs"), download: path.join(root, "site", "src", "download.mjs"), lang: path.join(root, "site", "src", "lang.mjs"), buehnenplan: path.join(root, "site", "src", "buehnenplan.mjs"), planen: path.join(root, "site", "src", "planen.mjs"), kabelplan: path.join(root, "site", "src", "kabelplan.mjs")},
    outdir: path.join(out, "assets"), bundle: true, splitting: true, chunkNames: "teil-[hash]", format: "esm", platform: "browser", target: ["chrome110", "safari16", "firefox115"],
    minify: true, legalComments: "linked", define: {__FIREBASE_CONFIG__: JSON.stringify(firebaseConfig)}, logLevel: "warning"
  });
  const guides = buildGuides({root, out});
  const download = await buildDownload({root, out});
  buildLicenses({root, out});
  console.log(`Webseiten gebaut: ${path.relative(root, out)} · ${guides} Anleitungen · Download ${download.version || "ohne Release"} (${download.assets} Dateien)`);
}
main().catch(error => { console.error(error); process.exit(1); });
