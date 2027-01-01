"use strict";
// Change history of this computer: every entry and earlier versions of the projects for 180 days, on disk.
const {DatabaseSync} = require("node:sqlite");
const {createHash, randomUUID} = require("node:crypto");
const {gzipSync, gunzipSync} = require("node:zlib");
const {cleanProjectName} = require("../public/project-name.mjs");

const day = 24 * 60 * 60 * 1000;
const retention = 180 * day;
const maximum = 24 * 1024 * 1024;
const levels = new Set(["info", "warning", "error", "change", "print"]);
const fault = (message, status = 400) => Object.assign(Error(message), {status});
const text = (value, max) => String(value ?? "").trim().slice(0, max);

function createChangeHistory(path, {clock = Date.now} = {}) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=1000; PRAGMA auto_vacuum=INCREMENTAL;
    CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, source TEXT NOT NULL, level TEXT NOT NULL,
      area TEXT NOT NULL, project TEXT NOT NULL, message TEXT NOT NULL, changes TEXT NOT NULL, count INTEGER NOT NULL, search TEXT NOT NULL) STRICT;
    CREATE INDEX IF NOT EXISTS entries_at ON entries (at DESC);
    CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, project TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL,
      digest TEXT NOT NULL, fixtures INTEGER NOT NULL, payload BLOB NOT NULL) STRICT;
    CREATE INDEX IF NOT EXISTS versions_at ON versions (project, at DESC);`);

  /** Older than 180 days goes; of the versions one an hour stays after a week and one a day after a month. */
  function purge() {
    const now = clock();
    db.prepare("DELETE FROM entries WHERE at<=?").run(now - retention);
    db.prepare("DELETE FROM versions WHERE at<=?").run(now - retention);
    for (const [age, step] of [[7 * day, 60 * 60 * 1000], [30 * day, day]]) {
      // The step stands in the text: a bound number would divide with decimals.
      db.prepare(`DELETE FROM versions WHERE at<? AND EXISTS (SELECT 1 FROM versions AS later WHERE later.project=versions.project AND later.at/${step}=versions.at/${step} AND (later.at>versions.at OR later.at=versions.at AND later.rowid>versions.rowid))`).run(now - age);
    }
    db.exec("PRAGMA incremental_vacuum");
  }
  purge();
  const timer = setInterval(purge, 60 * 60 * 1000);
  timer.unref();

  const insert = db.prepare(`INSERT INTO entries VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET count=max(count,excluded.count)`);
  function add({entries} = {}) {
    if (!Array.isArray(entries) || entries.length > 5000) throw fault("Die Einträge des Verlaufs sind ungültig.");
    const now = clock();
    let added = 0;
    db.exec("BEGIN");
    try {
      for (const item of entries) {
        const at = typeof item?.at === "number" ? item.at : Date.parse(item?.at ?? ""), message = text(item?.message, 500);
        if (!/^[A-Za-z0-9-]{8,64}$/.test(item?.id ?? "") || !message || !Number.isFinite(at) || at <= now - retention) continue;
        const changes = (Array.isArray(item.changes) ? item.changes : []).slice(0, 220).map(line => ({label: text(line?.label, 200), ...(line?.from !== undefined || line?.to !== undefined ? {from: text(line.from, 200), to: text(line.to, 200)} : {})}));
        const who = text(item.who, 120), area = text(item.area, 60), project = text(item.project, 120);
        insert.run(item.id, Math.trunc(Math.min(at, now)), who, item.source === "web" ? "web" : "app", levels.has(item.level) ? item.level : "info", area, project, message, JSON.stringify(changes),
          Number.isInteger(item.count) && item.count > 0 ? Math.min(item.count, 1000000) : 1, [message, who, area, project, ...changes.flatMap(({label, from, to}) => [label, from, to])].filter(Boolean).join(" ").toLowerCase().slice(0, 20000));
        added++;
      }
      db.exec("COMMIT");
    } catch (error) { db.exec("ROLLBACK"); throw error; }
    return {added};
  }
  const row = ({search: _search, changes, ...item}) => ({...item, changes: JSON.parse(changes)});
  function list({query = "", level = "", area = "", who = "", from = null, to = null, limit = 200, offset = 0} = {}) {
    const where = ["at>?"], values = [clock() - retention], put = (sql, value) => { where.push(sql); values.push(value); };
    for (const word of text(query, 200).toLowerCase().split(/\s+/).filter(Boolean)) put("instr(search,?)>0", word);
    if (level) put("level=?", text(level, 20));
    if (area) put("area=?", text(area, 60));
    if (who) put("who=?", text(who, 120));
    if (Number.isFinite(from)) put("at>=?", from);
    if (Number.isFinite(to)) put("at<=?", to);
    const sql = where.join(" AND "), amount = Math.min(20000, Math.max(1, Math.trunc(limit) || 200));
    return {entries: db.prepare(`SELECT * FROM entries WHERE ${sql} ORDER BY at DESC, rowid DESC LIMIT ? OFFSET ?`).all(...values, amount, Math.max(0, Math.trunc(offset) || 0)).map(row),
      total: db.prepare(`SELECT count(*) AS amount FROM entries WHERE ${sql}`).get(...values).amount, all: db.prepare("SELECT count(*) AS amount FROM entries").get().amount,
      areas: db.prepare("SELECT DISTINCT area FROM entries WHERE area<>'' ORDER BY area").all().map(item => item.area), people: db.prepare("SELECT DISTINCT who FROM entries WHERE who<>'' ORDER BY who").all().map(item => item.who)};
  }

  const versionFields = "id,project,name,at,who,fixtures";
  function keep({project, name, who, json} = {}) {
    if (typeof json !== "string" || json.length < 2 || Buffer.byteLength(json) > maximum) throw fault("Der Projektstand ist ungültig.");
    let value;
    try { value = JSON.parse(json); } catch { throw fault("Der Projektstand ist ungültig."); }
    if (!Array.isArray(value?.fixtures)) throw fault("Der Projektstand ist ungültig.");
    const key = text(project, 80) || "ohne", digest = createHash("sha256").update(json).digest("hex");
    const known = db.prepare(`SELECT ${versionFields} FROM versions WHERE project=? AND digest=?`).get(key, digest);
    // The same state again only moves to the front.
    if (known) { db.prepare("UPDATE versions SET at=? WHERE id=?").run(clock(), known.id); return {id: known.id, stored: false}; }
    const id = randomUUID();
    db.prepare("INSERT INTO versions VALUES (?,?,?,?,?,?,?,?)").run(id, key, cleanProjectName(name) || "Unbenanntes Projekt", clock(), text(who, 120), digest, value.fixtures.length, gzipSync(json));
    return {id, stored: true};
  }
  const versions = ({project = "", limit = 500} = {}) => ({versions: db.prepare(`SELECT ${versionFields} FROM versions WHERE ?='' OR project=? ORDER BY at DESC, rowid DESC LIMIT ?`).all(text(project, 80), text(project, 80), Math.min(2000, Math.max(1, Math.trunc(limit) || 500))),
    projects: db.prepare("SELECT project, name, max(at) AS at FROM versions GROUP BY project ORDER BY at DESC").all()});
  function version({id} = {}) {
    const found = typeof id === "string" ? db.prepare("SELECT * FROM versions WHERE id=?").get(id) : null;
    if (!found) throw fault("Diesen Projektstand gibt es nicht mehr.", 404);
    return {id: found.id, name: found.name, at: found.at, project: JSON.parse(gunzipSync(found.payload).toString())};
  }
  return {
    run(action, body) {
      switch (action) {
        case "add": return add(body);
        case "list": return list(body);
        case "keep": return keep(body);
        case "versions": return versions(body);
        case "version": return version(body);
        default: throw fault("Unbekannte Aktion des Verlaufs.");
      }
    },
    purge, close() { clearInterval(timer); db.close(); }
  };
}

module.exports = {createChangeHistory, retention};
