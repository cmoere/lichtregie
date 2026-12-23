const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const readText = pathFromRoot => fs.readFileSync(path.join(root, pathFromRoot), "utf8").replace(/\r\n/g, "\n");

test("Lizenzdateien der Installer passen zur Lizenzvereinbarung", () => {
  const windows = readText("build/windows/eula.txt");
  assert.ok(windows.startsWith("﻿"), "Windows-Datei braucht das UTF-8-BOM");
  const sourceTexts = [];
  for (const language of ["de", "en"]) {
    const source = readText(`licenses/EULA-${language}.txt`);
    sourceTexts.push(source);
    const mac = readText(`build/license_${language}.txt`);
    // The macOS disk image stores the text as Mac Roman: no BOM, no arrows.
    assert.equal(mac, source.replaceAll("→", ">"), `build/license_${language}.txt ist veraltet`);
    assert.ok(!mac.startsWith("﻿"));
  }
  assert.equal(windows, "﻿" + sourceTexts.join("\n"), "Windows muss beide vollständigen Fassungen enthalten");
});
