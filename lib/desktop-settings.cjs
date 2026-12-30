"use strict";

const {mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} = require("node:fs");
const {join} = require("node:path");

const loginName = "PGB Light";
/** Sizes of the interface that can be chosen. */
const sizes = [0.8, 0.9, 1, 1.1, 1.25, 1.5];

function createDesktopSettings({app,powerSaveBlocker,directory,platform,executable,allowLogin=true}) {
  const file = join(directory,"desktop-settings.json");
  const temporary = file + ".tmp";
  const canRegister = allowLogin && app.isPackaged && ["darwin","win32"].includes(platform);
  const loginOptions = platform === "win32" ? {path:executable,args:[]} : {};
  let wakeId;
  let wakeRequested = false;
  let wakeProblem = "";
  // PGB Light opens in full screen unless this was switched off.
  let fullScreen = true;
  let size = 1;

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
      fullScreen = data?.fullScreen !== false;
      if (sizes.includes(data?.size)) size = data.size;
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
    return {fullScreen,size,wakeRequested,wakeActive:wakeActive(),wakeProblem,login:loginStatus()};
  }

  function store(values) {
    try {
      mkdirSync(directory,{recursive:true});
      writeFileSync(temporary,JSON.stringify(values),{mode:0o600});
      // A Windows scanner may briefly hold the file after the write. Keep replacement atomic.
      try { renameSync(temporary,file); }
      catch (error) {
        if (process.platform !== "win32" || !["EPERM","EACCES","EBUSY"].includes(error.code)) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10);
        renameSync(temporary,file);
      }
    } catch (error) {
      try { rmSync(temporary,{force:true}); } catch { /* The next write uses the same temporary file. */ }
      throw error;
    }
  }

  function setFullScreen(enabled) {
    try { store({keepAwake:wakeRequested,fullScreen:enabled,size}); }
    catch { throw Error("Die Einstellung für das Vollbild konnte nicht gespeichert werden."); }
    fullScreen = enabled;
  }

  function setSize(value) {
    try { store({keepAwake:wakeRequested,fullScreen,size:value}); }
    catch { throw Error("Die Größe konnte nicht gespeichert werden."); }
    size = value;
  }

  function setWake(enabled) {
    const previous = wakeRequested;
    applyWake(enabled);
    try {
      store({keepAwake:enabled,fullScreen,size});
      wakeRequested = enabled;
      wakeProblem = "";
    } catch {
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
    if (setting === "size" && sizes.includes(enabled)) { setSize(enabled); return status(); }
    if (typeof enabled !== "boolean" || !["keepAwake","login","fullScreen"].includes(setting)) throw Error("Ungültige Desktop-Einstellung.");
    if (setting === "keepAwake") setWake(enabled);
    else if (setting === "fullScreen") setFullScreen(enabled);
    else setLogin(enabled);
    return status();
  }

  function stop() {
    if (wakeActive()) powerSaveBlocker.stop(wakeId);
    wakeId = undefined;
  }

  return {start,status,update,stop};
}

module.exports = {createDesktopSettings,sizes};
