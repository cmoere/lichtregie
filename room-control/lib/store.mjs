// Persistent data of the server: one SQLite file. Written with full synchronisation, so a power cut never leaves half a change.
import {mkdirSync, chmodSync} from "node:fs";
import {dirname} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {randomUUID} from "node:crypto";

export const itemKinds = Object.freeze(["scene", "room", "zone", "group", "fixture", "profile", "universe", "schedule", "panel", "user", "key"]);
const schemaVersion = 1;

export function createStore(file, {now = Date.now} = {}) {
  if (file !== ":memory:") mkdirSync(dirname(file), {recursive: true, mode: 0o700});
  const db = new DatabaseSync(file);
  if (file !== ":memory:") chmodSync(file, 0o600);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id)) STRICT;
    CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, data TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, time INTEGER NOT NULL, level TEXT NOT NULL, area TEXT NOT NULL, message TEXT NOT NULL, actor TEXT NOT NULL, details TEXT) STRICT;
    CREATE INDEX IF NOT EXISTS log_time ON log(time);`);
  const version = db.prepare("PRAGMA user_version").get().user_version;
  if (version > schemaVersion) throw Error("Die Datenbank gehört zu einer neueren Version. Installiere die aktuelle Version des Servers.");
  db.exec(`PRAGMA user_version=${schemaVersion}`);
  const sql = Object.fromEntries(Object.entries({
    list: "SELECT id, data FROM items WHERE kind=? ORDER BY position, created, id", get: "SELECT data FROM items WHERE kind=? AND id=?",
    top: "SELECT COALESCE(MAX(position), 0) + 1 AS next FROM items WHERE kind=?",
    insert: "INSERT INTO items (kind, id, position, data, created, updated) VALUES (?, ?, ?, ?, ?, ?)",
    update: "UPDATE items SET data=?, updated=? WHERE kind=? AND id=?", remove: "DELETE FROM items WHERE kind=? AND id=?",
    place: "UPDATE items SET position=? WHERE kind=? AND id=?", clear: "DELETE FROM items WHERE kind=?",
    setting: "SELECT data FROM settings WHERE name=?", save: "INSERT INTO settings (name, data) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET data=excluded.data",
    log: "INSERT INTO log (time, level, area, message, actor, details) VALUES (?, ?, ?, ?, ?, ?)", prune: "DELETE FROM log WHERE time < ? OR (area = 'panel' AND time < ?)", limit: "DELETE FROM log WHERE id <= (SELECT MAX(id) FROM log) - ?"
  }).map(([name, text]) => [name, db.prepare(text)]));
  const parse = row => row && JSON.parse(row.data);
  let writes = 0, depth = 0;
  const store = {
    list: kind => sql.list.all(kind).map(parse),
    get: (kind, id) => parse(sql.get.get(kind, String(id))) ?? null,
    add(kind, data) {
      const item = {id: randomUUID(), ...data};
      sql.insert.run(kind, item.id, sql.top.get(kind).next, JSON.stringify(item), now(), now());
      return item;
    },
    put(kind, item) {
      if (!sql.update.run(JSON.stringify(item), now(), kind, item.id).changes) sql.insert.run(kind, item.id, sql.top.get(kind).next, JSON.stringify(item), now(), now());
      return item;
    },
    remove: (kind, id) => sql.remove.run(kind, String(id)).changes > 0,
    clear: kind => { sql.clear.run(kind); },
    /** ids in the wished order; items that are not named keep their order behind them. */
    order(kind, ids) {
      store.transaction(() => [...new Set([...ids, ...store.list(kind).map(item => item.id)])].forEach((id, index) => sql.place.run(index + 1, kind, id)));
    },
    setting: (name, fallback = null) => { const row = sql.setting.get(name); return row ? parse(row) : fallback; },
    save: (name, value) => { sql.save.run(name, JSON.stringify(value)); return value; },
    transaction(work) {
      if (depth) return work();
      db.exec("BEGIN IMMEDIATE"); depth += 1;
      try { const result = work(); db.exec("COMMIT"); return result; }
      catch (error) { db.exec("ROLLBACK"); throw error; }
      finally { depth -= 1; }
    },
    log({level = "info", area = "system", message, actor = "", details = null}) {
      const entry = {time: now(), level, area, message: String(message).slice(0, 500), actor: String(actor).slice(0, 80), details};
      entry.id = Number(sql.log.run(entry.time, entry.level, entry.area, entry.message, entry.actor, details === null ? null : JSON.stringify(details)).lastInsertRowid);
      if ((writes += 1) % 200 === 1) { sql.prune.run(now() - 180 * 86400000, now() - 30 * 86400000); sql.limit.run(50000); }
      return entry;
    },
    logs({level, area, before, search, since, not, limit = 100} = {}) {
      const where = [], values = [];
      if (level) { where.push(level === "problems" ? "level IN ('warning','error')" : "level=?"); if (level !== "problems") values.push(level); }
      if (area) { where.push("area=?"); values.push(area); }
      if (since) { where.push("time>=?"); values.push(since); }
      if (not) { where.push("area<>?"); values.push(not); }
      if (before) { where.push("id<?"); values.push(before); }
      if (search) { where.push("(message LIKE ? ESCAPE '\\' OR actor LIKE ? ESCAPE '\\')"); const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`; values.push(like, like); }
      return db.prepare(`SELECT id, time, level, area, message, actor, details FROM log ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY id DESC LIMIT ?`).all(...values, limit)
        .map(row => ({...row, details: row.details ? JSON.parse(row.details) : null}));
    },
    hasEvent: id => Boolean(db.prepare("SELECT 1 FROM log WHERE area='panel' AND json_extract(details, '$.eventId')=? LIMIT 1").get(id)),
    close() { db.close(); }
  };
  return store;
}
