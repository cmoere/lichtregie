const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");

test("installer licence files match the licence agreement", () => {
  for (const language of ["de", "en"]) {
    const source = fs.readFileSync(path.join(root, "licenses", `EULA-${language}.txt`), "utf8");
    const installer = fs.readFileSync(path.join(root, "build", `license_${language}.txt`), "utf8");
    assert.equal(installer.replace(/^﻿/, ""), source, `build/license_${language}.txt ist veraltet`);
    assert.match(source, /Haftung|liability/);
  }
});
