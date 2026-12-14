"use strict";

const {mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} = require("node:fs");
const {join} = require("node:path");

const loginName = "PGB Light";

function createDesktopSettings({app,powerSaveBlocker,directory,platform,executable,allowLogin=true}) {
  const file = join(directory,"desktop-settings.json");
  const temporary = file + ".tmp";
  const canRegister = allowLogin && app.isPackaged && ["darwin","win32"].includes(platform);
  const loginOptions = platform === "win32" ? {path:executable,args:[]} : {};
  let wakeId;
  let wakeRequested = false;
  let wakeProblem = "";

  function wakeActive() {
    return wakeId !== undefined && powerSaveBlocker.isStarted(wakeId);
  }
  function applyWake(enabled) {
    if (enabled === wakeActive()) return;
    if (enabled) {
      wakeId = powerSaveBlocker.start("prevent-display-sleep");
      if (!wakeActive()) throw Error("Der Wachhaltemodus konnte nicht aktiviert werden.");
    } else stop();
  }

  function start() {
    try {
      const data = JSON.parse(readFileSync(file,"utf8"));
      wakeRequested = data?.keepAwake === true;
      if (wakeRequested) applyWake(true);
    } catch (error) {
      if (error.code !== "ENOENT") wakeProblem = "Der gespeicherte Wachhaltemodus konnte nicht geladen oder aktiviert werden.";
    }
  }

  function loginStatus() {
    if (!canRegister) return "unavailable";
    try {
      const result = app.getLoginItemSettings(loginOptions);
      if (platform === "win32") {
        const entry = result.launchItems?.find(item=>item.scope === "user" && item.name === loginName &&
          item.path.toLowerCase() === executable.toLowerCase() && !item.args.length);
        return entry ? entry.enabled ? "on" : "approval" : "off";
      }
      if (result.status === "requires-approval") return "approval";
      if (result.status === "not-found") return "unavailable";
      return result.openAtLogin || result.status === "enabled" ? "on" : "off";
    } catch {
      return "unavailable";
    }
  }

  function status() {
    return {wakeRequested,wakeActive:wakeActive(),wakeProblem,login:loginStatus()};
  }

  function setWake(enabled) {
    const previous = wakeRequested;
    applyWake(enabled);
    try {
      mkdirSync(directory,{recursive:true});
      writeFileSync(temporary,JSON.stringify({keepAwake: enabled}),{mode:0o600});
      renameSync(temporary,file);
      wakeRequested = enabled;
      wakeProblem = "";
    } catch {
      try { rmSync(temporary,{force:true}); } catch { /* The next write uses the same temporary file. */ }
      applyWake(previous);
      throw Error("Der Wachhaltemodus konnte nicht gespeichert werden.");
    }
  }

  function setLogin(enabled) {
    if (!canRegister) throw Error("Der Autostart ist für diese App-Ausführung nicht verfügbar.");
    try {
      app.setLoginItemSettings({...loginOptions,openAtLogin:enabled,...(platform === "win32" ? {name:loginName,enabled} : {})});
    } catch {
      throw Error("Das Betriebssystem konnte den Autostart nicht ändern.");
    }
    const actual = loginStatus();
    if (enabled ? !["on","approval"].includes(actual) : actual !== "off") {
      throw Error("Das Betriebssystem hat die Autostart-Änderung nicht bestätigt.");
    }
  }

  function update(setting,enabled) {
    if (typeof enabled !== "boolean" || !["keepAwake","login"].includes(setting)) throw Error("Ungültige Desktop-Einstellung.");
    if (setting === "keepAwake") setWake(enabled);
    else setLogin(enabled);
    return status();
  }

  function stop() {
    if (wakeActive()) powerSaveBlocker.stop(wakeId);
    wakeId = undefined;
  }

  return {start,status,update,stop};
}

module.exports = {createDesktopSettings};
