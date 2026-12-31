"use strict";

const {spawn} = require("node:child_process");
const {join} = require("node:path");
const {delimiter} = require("node:path");
const {existsSync} = require("node:fs");

const missing = "Ableton Link braucht Python 3 mit aalink. Installiere aalink für den Python-Interpreter von PGB Light.";
const executableMissing = "Python 3 wurde nicht gefunden. Prüfe die Installation oder setze PGB_LIGHT_PYTHON.";
const helperError = "Der Ableton-Link-Helfer wurde beendet.";

function jsonLines(onMessage) {
  let pending = "";
  return chunk => {
    pending += chunk;
    let newline;
    while ((newline = pending.indexOf("\n")) !== -1) {
      const row = pending.slice(0, newline);
      pending = pending.slice(newline + 1);
      if (row.length > 512) return false;
      let value;
      try { value = JSON.parse(row); } catch { return false; }
      if (!value || typeof value !== "object") return false;
      onMessage(value);
    }
    return pending.length <= 512;
  };
}

function launchLink({onBeat, onPeers, onExit, run = spawn, script, python = process.env.PGB_LIGHT_PYTHON} = {}) {
  const helper = script || [process.resourcesPath && join(process.resourcesPath, "helpers", "pgb-dj-bridge.py"),
    join(__dirname, "..", "helpers", "pgb-dj-bridge.py")].find(path => path && existsSync(path));
  if (!helper) throw Error(helperError);
  const windows = process.platform === "win32";
  const paths = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  const detected = windows ? paths.flatMap(path => ["py.exe", "python.exe", "python3.exe"].map(name => join(path, name)))
    .find(path => !/\\WindowsApps\\/i.test(path) && existsSync(path)) : null;
  const executable = python || detected || (windows ? "py" : "python3");
  const args = /(?:^|[\\/])py(?:\.exe)?$/i.test(executable) ? ["-3", helper] : [helper];
  const child = run(executable, [...args, "link", "--stdio"], {windowsHide: true, stdio: ["pipe", "pipe", "pipe"], shell: false});
  let timer, initialized = false, stopping = false, failure = helperError;
  let accept, reject;
  const ready = new Promise((resolve, refuse) => { accept = resolve; reject = refuse; });
  child.stdin.on("error", () => {});
  child.stderr.resume();
  child.stdout.setEncoding("utf8");
  const parse = jsonLines(event => {
    if (event.kind === "error" && event.reason === "missing-aalink") failure = missing;
    if (event.kind === "ready" && !initialized) {
      initialized = true;
      clearTimeout(timer);
      accept();
    }
    if (!initialized || stopping) return;
    if (event.kind === "peers" && Number.isSafeInteger(event.count) && event.count >= 0) onPeers(Math.min(999, event.count));
    if (event.kind === "beat" && Number.isFinite(event.bpm) && event.bpm >= 30 && event.bpm <= 240 &&
        Number.isSafeInteger(event.pos)) onBeat(event);
  });
  child.stdout.on("data", data => {
    if (!stopping && !parse(data)) child.kill();
  });
  child.once("error", error => {
    if (!initialized && error.code === "ENOENT") failure = executableMissing;
  });
  const closed = new Promise(resolve => {
    child.once("close", () => {
      clearTimeout(timer);
      if (!initialized) reject(Error(stopping ? "Ableton Link wurde geschlossen." : failure));
      if (!stopping) onExit(failure);
      resolve();
    });
  });
  timer = setTimeout(() => child.kill(), 4500);
  timer.unref();
  async function stop() {
    if (stopping) return closed;
    stopping = true;
    child.stdin.end();
    const force = setTimeout(() => child.kill(), 650);
    force.unref();
    try { await closed; } finally { clearTimeout(force); }
  }
  return {ready, stop};
}

module.exports = {launchLink, jsonLines};
