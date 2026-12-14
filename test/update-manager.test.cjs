"use strict";

const assert = require("node:assert/strict");
const {mkdtempSync, readFileSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {test} = require("node:test");
const {compareVersions, newestRelease, selectInstaller} = require("../lib/updates.cjs");
const {createUpdateManager, createUpdatePreferences, updatePromptAction, UPDATE_CHECK_DELAY_AFTER_WORKSPACE_MS} = require("../lib/update-manager.cjs");
const {macBundle, macScript, windowsArguments} = require("../lib/update-install.cjs");

const update = {version: "0.13.0", filename: "Lichtregie-0.13.0-mac-arm64.dmg", size: 1000, releaseNotes: "## PGB Light 0.13.0\n- Neu", publishedAt: "2026-12-15T00:00:00Z"};

function memoryPreferences(initial = {}) {
  let value = {automaticUpdates: true, autoDownloadUpdates: true, installUpdatesOnQuit: false, betaUpdates: false, betaWarningAccepted: false, ...initial};
  return {get: () => ({...value}), update: patch => (value = {...value, ...patch})};
}

function manager(options = {}) {
  const published = [];
  const calls = {install: [], quit: 0, settings: 0};
  let clock = 0;
  const instance = createUpdateManager({
    currentVersion: "0.12.0", isPackaged: true, preferences: options.preferences ?? memoryPreferences(),
    find: options.find ?? (async () => ({latest: "0.13.0", update})),
    download: options.download ?? (async (item, progress) => { progress(.5, 500); clock += 1000; progress(1, 1000); return "/tmp/installer"; }),
    install: async (file, settings) => { calls.install.push([file, settings]); },
    publish: status => published.push(status), prompt: options.prompt ?? (async () => 4),
    openSettings: () => calls.settings++, quit: () => calls.quit++, confirmInstall: options.confirmInstall,
    now: () => clock, setTimer: options.setTimer ?? setTimeout, clearTimer: () => {}
  });
  return {instance, published, calls};
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test("vergleicht Versionen mit Beta-Vorabversionen", () => {
  assert.ok(compareVersions("0.13.0", "0.13.0-beta.2") > 0);
  assert.ok(compareVersions("0.13.0-beta.2", "0.13.0-beta.1") > 0);
  assert.ok(compareVersions("0.13.0-beta.1", "0.12.9") > 0);
  assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
  const releases = [{tag_name: "v0.12.0"}, {tag_name: "v0.13.0-beta.1", prerelease: true}, {tag_name: "v0.14.0", draft: true}];
  assert.equal(newestRelease(releases).tag_name, "v0.12.0");
  assert.equal(newestRelease(releases, {allowPrerelease: true}).tag_name, "v0.13.0-beta.1");
  const beta = {tag_name: "v0.13.0-beta.1", prerelease: true, body: "Hinweise", assets: [{name: "Lichtregie-0.13.0-beta.1-windows-x64.exe", size: 10,
    digest: `sha256:${"b".repeat(64)}`, browser_download_url: "https://github.com/cmoere/lichtregie/releases/download/v0.13.0-beta.1/Lichtregie-0.13.0-beta.1-windows-x64.exe"}]};
  assert.throws(() => selectInstaller(beta, "0.12.0", "win32", "x64"), /freigegebene/);
  assert.equal(selectInstaller(beta, "0.12.0", "win32", "x64", {allowPrerelease: true}).releaseNotes, "Hinweise");
});

test("Auswahl im Update-Dialog entspricht GottesdienstRegie", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(updatePromptAction), ["install-now", "later", "install-on-exit", "open-settings", "cancel", "cancel"]);
});

test("prüft nach dem Start und fragt pro Version nur einmal", async () => {
  let scheduled;
  let prompts = 0;
  const {instance, published} = manager({setTimer: (callback, delay) => { scheduled = {callback, delay}; }, prompt: async () => { prompts++; return 4; }});
  instance.workspaceReady();
  assert.equal(scheduled.delay, UPDATE_CHECK_DELAY_AFTER_WORKSPACE_MS);
  scheduled.callback();
  await settle();
  assert.deepEqual(published.map(status => status.state), ["checking", "available"]);
  await instance.check();
  await settle();
  assert.equal(prompts, 1);
});

test("keine automatische Prüfung, wenn sie abgeschaltet ist", () => {
  let scheduled = false;
  const {instance} = manager({preferences: memoryPreferences({automaticUpdates: false}), setTimer: () => { scheduled = true; }});
  instance.workspaceReady();
  assert.equal(scheduled, false);
});

test("„Später“ lädt im Hintergrund, Fortschritt mit Geschwindigkeit und Restzeit", async () => {
  const {instance, published} = manager({prompt: async () => 1});
  await instance.check();
  await settle(); await settle();
  const downloading = published.filter(status => status.state === "downloading");
  assert.ok(downloading.some(status => status.percent === 50));
  assert.ok(downloading.at(-1).bytesPerSecond > 0);
  assert.equal(published.at(-1).state, "downloaded");
  assert.equal(published.at(-1).releaseNotes, update.releaseNotes);
});

test("„Jetzt installieren“ lädt, installiert mit Neustart und beendet die App", async () => {
  const {instance, calls} = manager({prompt: async () => 0});
  await instance.check();
  await settle(); await settle(); await settle();
  assert.deepEqual(calls.install, [["/tmp/installer", {relaunch: true}]]);
  assert.equal(calls.quit, 1);
  assert.equal(await instance.installOnQuit(), false, "kein zweiter Installationsstart beim Beenden");
});

test("laufende Ausgabe kann die Installation verhindern", async () => {
  const {instance, calls} = manager({prompt: async () => 0, confirmInstall: async () => false});
  await instance.check();
  await settle(); await settle(); await settle();
  assert.equal(calls.install.length, 0);
  assert.equal(instance.status().state, "downloaded");
});

test("„Beim Beenden installieren“ speichert die Einstellung und installiert ohne Neustart", async () => {
  const preferences = memoryPreferences();
  const {instance, calls} = manager({prompt: async () => 2, preferences});
  await instance.check();
  await settle(); await settle();
  assert.equal(preferences.get().installUpdatesOnQuit, true);
  assert.equal(await instance.installOnQuit(), true);
  assert.deepEqual(calls.install, [["/tmp/installer", {relaunch: false}]]);
});

test("Download lässt sich abbrechen und erneut starten", async () => {
  let release;
  const download = (item, progress, {signal}) => new Promise((resolve, reject) => {
    progress(.1, 100);
    signal.addEventListener("abort", () => reject(Error("abgebrochen")));
    release = () => resolve("/tmp/installer");
  });
  const {instance} = manager({download});
  await instance.check();
  const running = instance.download();
  await settle();
  assert.equal(instance.status().state, "downloading");
  assert.equal(instance.cancelDownload(), true);
  await running;
  assert.equal(instance.status().state, "cancelled");
  const again = instance.download();
  await settle();
  release();
  await again;
  assert.equal(instance.status().state, "downloaded");
});

test("Fehler und Entwicklungsmodus werden als Status gemeldet", async () => {
  const failing = manager({find: async () => { throw Error("offline"); }});
  assert.deepEqual(await failing.instance.check(), {state: "error", message: "offline"});
  const current = manager({find: async () => ({latest: "0.12.0", update: null})});
  assert.equal((await current.instance.check()).state, "not-available");
  const development = createUpdateManager({currentVersion: "0.12.0", isPackaged: false, preferences: memoryPreferences(), publish: () => {}});
  assert.equal((await development.check()).state, "development");
});

test("Update-Einstellungen werden dauerhaft gespeichert", () => {
  const folder = mkdtempSync(join(tmpdir(), "pgb-update-"));
  try {
    const preferences = createUpdatePreferences(folder);
    assert.equal(preferences.get().automaticUpdates, true);
    preferences.update({betaUpdates: true, autoDownloadUpdates: false});
    const stored = JSON.parse(readFileSync(join(folder, "update-settings.json"), "utf8"));
    assert.equal(stored.betaUpdates, true);
    assert.equal(stored.betaWarningAccepted, true);
    assert.equal(createUpdatePreferences(folder).get().autoDownloadUpdates, false);
    assert.throws(() => preferences.update({unknown: true}), /Ungültige/);
    assert.throws(() => preferences.update({betaUpdates: "ja"}), /Ungültige/);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});

test("Installer startet still unter Windows und tauscht die App unter macOS", () => {
  assert.deepEqual(windowsArguments(true), ["/S", "--updated", "--force-run"]);
  assert.deepEqual(windowsArguments(false), ["/S", "--updated"]);
  assert.equal(macBundle("/Applications/Lichtregie.app/Contents/MacOS/Lichtregie"), "/Applications/Lichtregie.app");
  assert.equal(macBundle("/usr/local/bin/node"), null);
  const script = macScript({dmg: "/tmp/a'b/Lichtregie.dmg", bundle: "/Applications/Lichtregie.app", pid: 42, relaunch: true});
  assert.match(script, /kill -0 42/);
  assert.match(script, /'\/tmp\/a'\\''b\/Lichtregie\.dmg'/);
  assert.match(script, /open "\$target"/);
  assert.doesNotMatch(macScript({dmg: "/tmp/x.dmg", bundle: "/Applications/Lichtregie.app", pid: 1, relaunch: false}), /open "\$target"/);
});
