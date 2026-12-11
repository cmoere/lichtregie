"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {selectInstaller} = require("../lib/updates.cjs");

function release(version = "0.10.0", suffix = "mac-arm64.dmg") {
  const filename = `Lichtregie-${version}-${suffix}`;
  return {
    tag_name: `v${version}`,
    assets: [{name: filename, size: 15_000, digest: `sha256:${"a".repeat(64)}`,
      browser_download_url: `https://github.com/cmoere/lichtregie/releases/download/v${version}/${filename}`}]
  };
}

test("wählt den passenden Installer und vergleicht Versionsnummern numerisch", () => {
  assert.equal(selectInstaller(release(), "0.9.9", "darwin", "arm64").filename, "Lichtregie-0.10.0-mac-arm64.dmg");
  assert.equal(selectInstaller(release(), "0.10.0", "darwin", "arm64"), null);
  assert.equal(selectInstaller(release(), "0.11.0", "darwin", "arm64"), null);
  assert.ok(selectInstaller(release("0.10.0", "windows-x64.exe"), "0.9.0", "win32", "x64"));
  assert.throws(() => selectInstaller(release(), "0.9.0", "darwin", "x64"), /passende Installer/);
});

test("lehnt fremde Downloadadressen und fehlende Prüfsummen ab", () => {
  const elsewhere = release();
  elsewhere.assets[0].browser_download_url = elsewhere.assets[0].browser_download_url.replace("github.com", "example.com");
  assert.throws(() => selectInstaller(elsewhere, "0.9.0", "darwin", "arm64"), /Prüfsumme/);
  const unverified = release();
  delete unverified.assets[0].digest;
  assert.throws(() => selectInstaller(unverified, "0.9.0", "darwin", "arm64"), /Prüfsumme/);
});
