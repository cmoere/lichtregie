const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");

test("Lizenzdateien der Installer passen zur Lizenzvereinbarung", () => {
  const windows = fs.readFileSync(path.join(root, "build", "windows", "eula.txt"), "utf8");
  assert.ok(windows.startsWith("﻿"), "Windows-Datei braucht das UTF-8-BOM");
  for (const language of ["de", "en"]) {
    const source = fs.readFileSync(path.join(root, "licenses", `EULA-${language}.txt`), "utf8");
    const mac = fs.readFileSync(path.join(root, "build", `license_${language}.txt`), "utf8");
    // The macOS disk image stores the text as Mac Roman: no BOM, no arrows.
    assert.equal(mac, source.replaceAll("→", ">"), `build/license_${language}.txt ist veraltet`);
    assert.ok(!mac.startsWith("﻿"));
    assert.ok(windows.includes(source.trim().split("\n")[0]));
  }
});
