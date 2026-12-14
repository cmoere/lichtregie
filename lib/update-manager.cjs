"use strict";

const {mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} = require("node:fs");
const {join} = require("node:path");

/* Same update behaviour as GottesdienstRegie: check after the workspace has opened, ask once per
   version, download with progress, speed and remaining time, cancel, install and restart, or
   install when the app quits. */

const UPDATE_CHECK_DELAY_AFTER_WORKSPACE_MS = 2000;
const defaultPreferences = Object.freeze({
  automaticUpdates: true, autoDownloadUpdates: true, installUpdatesOnQuit: false, betaUpdates: false, betaWarningAccepted: false
});
const promptActions = ["install-now", "later", "install-on-exit", "open-settings", "cancel"];

function updatePromptAction(response) {
  return promptActions[response] ?? "cancel";
}

function createUpdatePreferences(directory) {
  const file = join(directory, "update-settings.json");
  let current = {...defaultPreferences};
  try {
    const stored = JSON.parse(readFileSync(file, "utf8"));
    for (const key of Object.keys(defaultPreferences)) if (typeof stored?.[key] === "boolean") current[key] = stored[key];
  } catch { /* Defaults apply until the first change is saved. */ }
  return {
    get: () => ({...current}),
    update(patch) {
      const next = {...current};
      for (const [key, value] of Object.entries(patch ?? {})) {
        if (!Object.hasOwn(defaultPreferences, key) || typeof value !== "boolean") throw Error("Ungültige Update-Einstellung.");
        next[key] = value;
      }
      if (patch?.betaUpdates === true) next.betaWarningAccepted = true;
      const temporary = file + ".tmp";
      try {
        mkdirSync(directory, {recursive: true});
        writeFileSync(temporary, JSON.stringify(next), {mode: 0o600});
        renameSync(temporary, file);
      } catch {
        try { rmSync(temporary, {force: true}); } catch { /* The next write reuses the file name. */ }
        throw Error("Die Update-Einstellungen konnten nicht gespeichert werden.");
      }
      current = next;
      return {...current};
    }
  };
}

function createUpdateManager({currentVersion, isPackaged, preferences, find, download, install, publish, prompt, openSettings,
  confirmInstall = async () => true, quit, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout}) {
  let status = {state: "idle"};
  let pending = null;
  let installer = "";
  let controller = null;
  let checking = null;
  let downloading = null;
  let installNow = false;
  let timer;
  const prompted = new Set();
  let speed = 0;
  let sample = null;

  function setStatus(next) {
    if (next.version && next.version === status.version && !next.releaseNotes && status.releaseNotes) {
      next = {...next, releaseNotes: status.releaseNotes, publishedAt: status.publishedAt};
    }
    status = next;
    publish({...status});
    return {...status};
  }

  async function performCheck() {
    if (!isPackaged) return setStatus({state: "development", version: currentVersion});
    if (["downloading", "downloaded"].includes(status.state)) return {...status};
    setStatus({state: "checking"});
    try {
      const result = await find(currentVersion, {allowPrerelease: preferences.get().betaUpdates});
      if (!result.update) {
        pending = null;
        return setStatus({state: "not-available", version: result.latest || currentVersion});
      }
      pending = result.update;
      const available = setStatus({state: "available", version: pending.version, releaseNotes: pending.releaseNotes,
        publishedAt: pending.publishedAt, prerelease: pending.prerelease, total: pending.size});
      void promptForUpdate(pending);
      return available;
    } catch (error) {
      return setStatus({state: "error", message: error?.message || String(error)});
    }
  }

  function check() {
    if (!checking) checking = performCheck().finally(() => { checking = null; });
    return checking;
  }

  function progress(fraction, transferred) {
    const time = now();
    if (sample) {
      const seconds = (time - sample.time) / 1000;
      if (seconds >= .25) {
        const current = Math.max(0, (transferred - sample.transferred) / seconds);
        speed = speed ? speed * .72 + current * .28 : current;
        sample = {time, transferred};
      }
    } else sample = {time, transferred};
    const percent = Math.round(fraction * 100);
    const remaining = Math.max(0, pending.size - transferred);
    const etaSeconds = speed > 0 && percent >= 3 ? Math.round(remaining / speed) : undefined;
    setStatus({state: "downloading", version: pending.version, percent, transferred, total: pending.size,
      bytesPerSecond: Math.round(speed), etaSeconds});
  }

  async function performDownload() {
    if (!pending || !["available", "cancelled", "error"].includes(status.state)) return false;
    controller = new AbortController();
    speed = 0;
    sample = null;
    setStatus({state: "downloading", version: pending.version, percent: 0, transferred: 0, total: pending.size});
    try {
      installer = await download(pending, progress, {signal: controller.signal});
      controller = null;
      setStatus({state: "downloaded", version: pending.version, releaseNotes: pending.releaseNotes, publishedAt: pending.publishedAt});
      if (installNow) await installDownloaded();
      return true;
    } catch (error) {
      const cancelled = controller?.signal.aborted;
      controller = null;
      installNow = false;
      if (cancelled) setStatus({state: "cancelled", version: pending.version, message: "Der Update-Download wurde abgebrochen."});
      else setStatus({state: "error", message: error?.message || String(error)});
      return cancelled;
    }
  }

  function startDownload() {
    if (!downloading) downloading = performDownload().finally(() => { downloading = null; });
    return downloading;
  }

  function cancelDownload() {
    if (!controller || status.state !== "downloading") return false;
    controller.abort();
    return true;
  }

  async function installDownloaded() {
    if (status.state !== "downloaded" || !installer) return false;
    if (!await confirmInstall()) {
      installNow = false;
      return false;
    }
    const file = installer;
    installer = "";
    await install(file, {relaunch: true});
    quit();
    return true;
  }

  async function promptForUpdate(update) {
    if (prompted.has(update.version)) return;
    prompted.add(update.version);
    const action = updatePromptAction(await prompt(update));
    if (action === "open-settings") openSettings();
    else if (action === "install-now") {
      installNow = true;
      if (status.state === "downloaded") await installDownloaded();
      else void startDownload();
    } else if (action === "install-on-exit") {
      installNow = false;
      preferences.update({installUpdatesOnQuit: true});
      publish({...status});
      void startDownload();
    } else if (action === "later") {
      installNow = false;
      if (preferences.get().autoDownloadUpdates) void startDownload();
    } else cancelDownload();
  }

  function workspaceReady() {
    clearTimer(timer);
    if (preferences.get().automaticUpdates) timer = setTimer(() => void check(), UPDATE_CHECK_DELAY_AFTER_WORKSPACE_MS);
  }

  /** Called while the app quits: hands a finished download to the installer without restarting. */
  async function installOnQuit() {
    clearTimer(timer);
    cancelDownload();
    if (status.state !== "downloaded" || !installer || !preferences.get().installUpdatesOnQuit) return false;
    const file = installer;
    installer = "";
    await install(file, {relaunch: false});
    return true;
  }

  return {
    status: () => ({...status}),
    check,
    download: startDownload,
    cancelDownload,
    install: () => { installNow = true; return installDownloaded(); },
    workspaceReady,
    installOnQuit,
    stop: () => { clearTimer(timer); cancelDownload(); }
  };
}

module.exports = {UPDATE_CHECK_DELAY_AFTER_WORKSPACE_MS, defaultPreferences, updatePromptAction, createUpdatePreferences, createUpdateManager};
