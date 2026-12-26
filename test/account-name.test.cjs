"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {accountName} = require("../lib/account-name.cjs");

test("der Name des Computerkontos behält seine Umlaute", async () => {
  const asked = [];
  const windows = answer => accountName({platform: "win32", login: "corbin", run: async (command, args) => { asked.push([command, args.at(-1)]); return answer; }});
  assert.equal(await windows(Buffer.from("Corbin Mörchen", "utf8").toString("base64")), "Corbin Mörchen");
  assert.match(asked[0][1], /ToBase64String\(\[Text\.Encoding\]::UTF8/);
  assert.equal(await windows(""), "corbin", "ohne vollen Namen der Anmeldename");
  assert.equal(await windows("Zugriff verweigert"), "corbin");
  assert.equal(await accountName({platform: "darwin", login: "corbin", run: async () => "Corbin Mörchen"}), "Corbin Mörchen");
  assert.equal(await accountName({platform: "darwin", login: "corbin", run: async () => "Corbin M\ufffdrchen"}), "corbin");
  assert.equal(await accountName({platform: "linux", login: "corbin", run: async () => assert.fail("fragt nichts ab")}), "corbin");
});
