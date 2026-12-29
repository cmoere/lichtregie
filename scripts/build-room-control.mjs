// Builds the package for the Raspberry Pi: one program file without any npm installation, the web pages and the device library.
// Usage: node scripts/build-room-control.mjs → dist/pgb-room-control-VERSION.tar.gz and dist/room-control-install.sh
import {execFileSync} from "node:child_process";
import {chmodSync, copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";
import {buildPage, pages} from "./build-room-pages.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), {version} = JSON.parse(readFileSync(join(root, "package.json"), "utf8")), name = `pgb-room-control-${version}`, target = join(root, "dist", name);
rmSync(target, {recursive: true, force: true}); mkdirSync(target, {recursive: true});
await build({entryPoints: [join(root, "room-control", "server.mjs")], outfile: join(target, "server.mjs"), bundle: true, format: "esm", platform: "node", target: "node22", minifySyntax: true, legalComments: "none", external: ["bufferutil", "utf-8-validate"], logLevel: "warning",
  // Some packages are CommonJS and ask for parts of Node at run time.
  banner: {js: "import {createRequire as pgbRequire} from \"node:module\"; const require = pgbRequire(import.meta.url);"}});
cpSync(join(root, "room-control", "web"), join(target, "web"), {recursive: true});
for (const page of pages) writeFileSync(join(target, "web", `${page}.html`), buildPage(page));
for (const file of ["swagger-ui-bundle.js", "swagger-ui.css"]) copyFileSync(join(root, "node_modules", "swagger-ui-dist", file), join(target, "web", file));
execFileSync(process.execPath, [join(root, "scripts", "build-room-catalogue.mjs"), join(target, "catalogue")], {stdio: "inherit"});
for (const folder of ["install", "examples"]) cpSync(join(root, "room-control", folder), join(target, folder), {recursive: true});
copyFileSync(join(root, "docs", "room-control.md"), join(target, "ANLEITUNG.md"));
writeFileSync(join(target, "version.json"), JSON.stringify({version}) + "\n");
const licence = item => { const folder = join(root, "node_modules", item), info = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")); let text = `Lizenz: ${info.license}`; for (const file of ["LICENSE", "LICENSE.md", "LICENSE.txt", "license"]) try { text = readFileSync(join(folder, file), "utf8"); break; } catch { /* next name */ } return `===== ${item} ${info.version}\n${text.trim()}`; };
writeFileSync(join(target, "LIZENZEN.txt"), `${["ws", "@peculiar/x509", "multicast-dns", "qrcode", "swagger-ui-dist"].map(licence).join("\n\n")}\n`);
for (const file of ["install/install.sh", "install/uninstall.sh", "examples/wandtaster.sh"]) chmodSync(join(target, file), 0o755);
execFileSync("tar", ["-czf", `${name}.tar.gz`, name], {cwd: join(root, "dist")});
copyFileSync(join(root, "room-control", "install", "install.sh"), join(root, "dist", "room-control-install.sh"));
for (const page of pages) copyFileSync(join(target, "web", `${page}.html`), join(root, "dist", `${page}.html`));
console.log(`dist/${name}.tar.gz`);
