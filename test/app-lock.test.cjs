const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync, readFileSync} = require("node:fs");
const {join} = require("node:path");
const {tmpdir} = require("node:os");
const {createAppLock} = require("../lib/app-lock.cjs");

test("Sperre mit eigenem Passwort", () => {
  const file = join(mkdtempSync(join(tmpdir(), "lock-")), "lock.json");
  let clock = 0;
  const lock = createAppLock({file, now: () => clock});
  assert.throws(() => lock.lock(), /Passwort/, "ohne Passwort keine Sperre");
  assert.throws(() => lock.configure({password: "abc"}), /mindestens 4/);
  lock.configure({password: "geheim1", mode: "full", onStart: true});
  assert.ok(!readFileSync(file, "utf8").includes("geheim1"), "Passwort nur als Hash gespeichert");
  assert.equal(lock.lock().locked, true);
  assert.throws(() => lock.configure({current: "geheim1", mode: "live"}), /Entsperre/, "gesperrt keine Änderungen");
  assert.throws(() => lock.unlock("falsch"), /falsch/);
  assert.throws(() => lock.unlock("falsch"), /falsch/);
  assert.throws(() => lock.unlock("falsch"), /falsch/);
  assert.throws(() => lock.unlock("geheim1"), /Fehlversuche/, "nach drei Fehlern gebremst");
  clock += 6000;
  assert.equal(lock.unlock("geheim1").locked, false);
  assert.throws(() => lock.configure({current: "nein", mode: "live"}), /falsch/, "Änderung braucht das aktuelle Passwort");
  const restarted = createAppLock({file, now: () => clock});
  assert.equal(restarted.status().locked, true, "Beim Start gesperrt");
  assert.equal(restarted.status().mode, "full");
  assert.equal(restarted.reset().configured, false, "Administrator hebt Sperre auf");
});
