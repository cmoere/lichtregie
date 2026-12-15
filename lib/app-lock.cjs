"use strict";

/* Lock for the whole app with its own password, like Lightkey: "live" leaves only live
   operation open, "full" covers everything. The password is stored as a salted scrypt hash;
   wrong entries are slowed down. An inventory administrator can reset a forgotten password. */

const {randomBytes, scryptSync, timingSafeEqual} = require("node:crypto");
const {mkdirSync, readFileSync, renameSync, writeFileSync} = require("node:fs");
const {dirname} = require("node:path");

const modes = new Set(["live", "full"]);
const scryptOptions = {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024};
const fault = (message, status = 400) => Object.assign(Error(message), {status});

function hashPassword(password, salt = randomBytes(16)) {
  return {salt: salt.toString("base64"), hash: scryptSync(password, salt, 32, scryptOptions).toString("base64")};
}

function createAppLock({file, now = Date.now} = {}) {
  let state = {version: 1, secret: null, mode: "live", onStart: false, locked: false};
  try {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (saved?.version === 1) state = {...state, ...saved, mode: modes.has(saved.mode) ? saved.mode : "live"};
  } catch { /* No lock configured yet. */ }
  if (state.secret && state.onStart) state.locked = true;
  if (!state.secret) state.locked = false;
  let failures = 0;
  let blockedUntil = 0;

  function save() {
    if (!file) return;
    mkdirSync(dirname(file), {recursive: true});
    const temporary = `${file}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(state), {mode: 0o600});
    renameSync(temporary, file);
  }
  function matches(password) {
    if (!state.secret || typeof password !== "string") return false;
    const expected = Buffer.from(state.secret.hash, "base64");
    const actual = scryptSync(password, Buffer.from(state.secret.salt, "base64"), expected.length, scryptOptions);
    return timingSafeEqual(expected, actual);
  }
  /** Throttle: after 3 wrong entries the wait doubles from 5 s up to 5 min. */
  function check(password) {
    if (now() < blockedUntil) throw fault(`Zu viele Fehlversuche. Bitte in ${Math.ceil((blockedUntil - now()) / 1000)} Sekunden erneut versuchen.`, 429);
    if (matches(password)) { failures = 0; return; }
    failures += 1;
    if (failures >= 3) blockedUntil = now() + Math.min(300000, 5000 * 2 ** (failures - 3));
    throw fault("Das Passwort ist falsch.", 401);
  }
  function validPassword(password) {
    if (typeof password !== "string" || password.length < 4 || password.length > 128) throw fault("Das Passwort braucht mindestens 4 Zeichen.");
  }
  const status = () => ({configured: Boolean(state.secret), locked: state.locked, mode: state.mode, onStart: state.onStart,
    retryAfter: Math.max(0, Math.ceil((blockedUntil - now()) / 1000))});

  return {
    status,
    /** Sets or changes password and options. Needs the current password once one exists. */
    configure({current, password, mode, onStart} = {}) {
      if (state.locked) throw fault("Entsperre PGB Light zuerst.", 423);
      if (state.secret) check(current);
      if (password !== undefined && password !== "") { validPassword(password); state.secret = hashPassword(password); }
      if (!state.secret) throw fault("Lege zuerst ein Passwort fest.");
      if (mode !== undefined) { if (!modes.has(mode)) throw fault("Unbekannter Sperrmodus."); state.mode = mode; }
      if (onStart !== undefined) state.onStart = onStart === true;
      save();
      return status();
    },
    lock() {
      if (!state.secret) throw fault("Lege zuerst in den Einstellungen ein Passwort für die Sperre fest.", 409);
      state.locked = true;
      save();
      return status();
    },
    unlock(password) {
      if (!state.locked) return status();
      check(password);
      state.locked = false;
      save();
      return status();
    },
    /** Removes password and lock after an inventory administrator confirmed it. */
    reset() {
      state = {...state, secret: null, locked: false, onStart: false};
      failures = 0;
      blockedUntil = 0;
      save();
      return status();
    },
    remove(current) {
      if (state.locked) throw fault("Entsperre PGB Light zuerst.", 423);
      if (state.secret) check(current);
      return this.reset();
    }
  };
}

module.exports = {createAppLock};
