"use strict";
// Project library for the start page: several complete PGB Light projects on this computer,
// switchable with one click. Templates (demo, Gottesdienst from Lightkey) can be write-protected.
const {DatabaseSync} = require("node:sqlite");
const {randomUUID} = require("node:crypto");

const fault = (message, status = 400) => Object.assign(Error(message), {status});
const kinds = new Set(["project", "demo", "template"]);
const maximum = 24 * 1024 * 1024;

function createProjectLibrary(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=1000;
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, locked INTEGER NOT NULL,
      payload TEXT NOT NULL, fixtures INTEGER NOT NULL, cues INTEGER NOT NULL, created INTEGER NOT NULL, edited INTEGER NOT NULL) STRICT;`);
  const validId = id => typeof id === "string" && /^[a-z0-9-]{8,64}$/i.test(id);
  const cleanName = name => typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : "Unbenanntes Projekt";
  const summary = row => ({id: row.id, name: row.name, kind: row.kind, locked: row.locked === 1, fixtures: row.fixtures,
    cues: row.cues, created: row.created, edited: row.edited});
  const size = value => Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0;
  const counts = project => ({fixtures: size(project?.fixtures), cues: size(project?.lightkey?.cues) || size(project?.cues)});

  function list() {
    return db.prepare("SELECT id,name,kind,locked,fixtures,cues,created,edited FROM projects ORDER BY edited DESC").all().map(summary);
  }
  function read({id} = {}) {
    if (!validId(id)) throw fault("Unbekanntes Projekt.", 404);
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!row) throw fault("Das Projekt wurde nicht gefunden.", 404);
    return {...summary(row), project: JSON.parse(row.payload)};
  }
  function save({id, name, kind = "project", locked = false, project, allowLocked = false} = {}) {
    if (!project || typeof project !== "object" || Array.isArray(project)) throw fault("Das Projekt ist ungültig.");
    if (!kinds.has(kind)) throw fault("Unbekannte Projektart.");
    const payload = JSON.stringify(project);
    if (Buffer.byteLength(payload) > maximum) throw fault("Das Projekt ist zu groß für die Projektliste.", 413);
    const now = Date.now();
    const existing = validId(id) ? db.prepare("SELECT id,locked,kind,created FROM projects WHERE id=?").get(id) : null;
    // Write-protected projects stay as they are; only a new copy can be edited.
    if (existing?.locked === 1 && !allowLocked) return summary(db.prepare("SELECT id,name,kind,locked,fixtures,cues,created,edited FROM projects WHERE id=?").get(id));
    const key = existing ? existing.id : validId(id) ? id : randomUUID();
    const {fixtures, cues} = counts(project);
    db.prepare(`INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind,
      locked=excluded.locked, payload=excluded.payload, fixtures=excluded.fixtures, cues=excluded.cues, edited=excluded.edited`)
      .run(key, cleanName(name ?? project.projectName), kind, locked ? 1 : 0, payload, fixtures, cues, existing?.created ?? now, now);
    return summary(db.prepare("SELECT id,name,kind,locked,fixtures,cues,created,edited FROM projects WHERE id=?").get(key));
  }
  function rename({id, name} = {}) {
    const record = read({id});
    if (record.locked) throw fault("Dieses Projekt ist schreibgeschützt.", 403);
    db.prepare("UPDATE projects SET name=?, edited=? WHERE id=?").run(cleanName(name), Date.now(), id);
    return list();
  }
  function remove({id} = {}) {
    if (!validId(id)) throw fault("Unbekanntes Projekt.", 404);
    db.prepare("DELETE FROM projects WHERE id=?").run(id);
    return list();
  }
  function run(action, body) {
    switch (action) {
      case "list": return list();
      case "read": return read(body);
      case "save": return save({...body, allowLocked: false});
      case "create": return save({...body, id: undefined, allowLocked: true});
      case "rename": return rename(body);
      case "remove": return remove(body);
      default: throw fault("Unbekannte Aktion der Projektliste.");
    }
  }
  return {list, read, save, rename, remove, run, close: () => db.close()};
}

module.exports = {createProjectLibrary};
