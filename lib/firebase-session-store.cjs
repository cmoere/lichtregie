"use strict";

const {mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} = require("node:fs");
const {dirname} = require("node:path");

/* Remembered Firebase sign-ins ("Angemeldet bleiben"). The file holds the Firebase Auth
   persistence entries (refresh token) per organisation and project, encrypted with the
   operating system's key store through Electron safeStorage. Without encryption nothing
   is stored. */

function createSessionStore({file, encrypt, decrypt, available = () => true}) {
  let cache = null;

  function load() {
    if (cache) return cache;
    cache = {version: 1, entries: {}};
    if (!available()) return cache;
    try {
      const data = JSON.parse(decrypt(readFileSync(file)));
      if (data?.version === 1 && data.entries && typeof data.entries === "object") cache = data;
    } catch { /* A missing or unreadable file means no remembered sign-in. */ }
    return cache;
  }

  function save() {
    if (!available()) throw Object.assign(Error("Dieser Rechner kann Anmeldedaten nicht verschlüsselt speichern."), {status: 409});
    const temporary = file + ".tmp";
    try {
      mkdirSync(dirname(file), {recursive: true, mode: 0o700});
      writeFileSync(temporary, encrypt(JSON.stringify(cache)), {mode: 0o600});
      renameSync(temporary, file);
    } catch (error) {
      rmSync(temporary, {force: true});
      throw error;
    }
  }

  return {
    available,
    get(key) { return load().entries[key] ?? null; },
    set(key, entry) { load().entries[key] = {...entry, savedAt: new Date().toISOString()}; save(); },
    remove(key) {
      if (!load().entries[key]) return;
      delete cache.entries[key];
      if (Object.keys(cache.entries).length) save();
      else { cache = {version: 1, entries: {}}; rmSync(file, {force: true}); }
    },
    list() {
      return Object.entries(load().entries).map(([key, entry]) => ({key, email: entry.email, organization: entry.organization,
        project: entry.project, savedAt: entry.savedAt}));
    }
  };
}

/** Firebase Auth persistence backed by a plain object; every change calls `changed`. */
// Firebase keys the stored user by app name; every connection uses a fresh app name, so the
// name is dropped from the key to let a restarted app find the saved sign-in.
const storageKey = key => String(key).replace(/:pgb-light-[0-9a-f-]+$/i, ":pgb-light");

function storedPersistence(values, changed) {
  return class StoredPersistence {
    static type = "LOCAL";
    constructor() { this.type = "LOCAL"; }
    async _isAvailable() { return true; }
    async _set(key, value) { values[storageKey(key)] = value; changed(); }
    async _get(key) { return Object.hasOwn(values, storageKey(key)) ? values[storageKey(key)] : null; }
    async _remove(key) { delete values[storageKey(key)]; changed(); }
    _addListener() {}
    _removeListener() {}
  };
}

module.exports = {createSessionStore, storedPersistence, storageKey};
