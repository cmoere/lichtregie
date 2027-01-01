"use strict";
// Project library for the start page: several complete PGB Light projects on this computer,
// switchable with one click. Templates (demo, Gottesdienst from Lightkey) can be write-protected.
const {DatabaseSync} = require("node:sqlite");
const {randomUUID} = require("node:crypto");
const {cleanProjectName} = require("../public/project-name.mjs");

const fault = (message, status = 400) => Object.assign(Error(message), {status});
// "demo" is the first demo project, the others carry their own name: "demo-festival".
const validKind = kind => typeof kind === "string" && /^(?:project|template|demo(?:-[a-z]{2,20})?)$/.test(kind);
const maximum = 24 * 1024 * 1024;

function createProjectLibrary(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=1000;
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, locked INTEGER NOT NULL,
      payload TEXT NOT NULL, fixtures INTEGER NOT NULL, cues INTEGER NOT NULL, created INTEGER NOT NULL, edited INTEGER NOT NULL) STRICT;`);
  // Lists from before 0.34 know neither when a project was last opened nor its small picture.
  const columns = new Set(db.prepare("PRAGMA table_info(projects)").all().map(column => column.name));
  if (!columns.has("opened")) db.exec("ALTER TABLE projects ADD COLUMN opened INTEGER NOT NULL DEFAULT 0");
  if (!columns.has("picture")) db.exec("ALTER TABLE projects ADD COLUMN picture TEXT NOT NULL DEFAULT ''");
  // Who made it; lists from before 0.43 do not know this.
  if (!columns.has("author")) db.exec("ALTER TABLE projects ADD COLUMN author TEXT NOT NULL DEFAULT ''");
  // Until 0.41 demo projects could be changed. What somebody changed is theirs: it stays as an ordinary project.
  db.exec("UPDATE projects SET kind='project' WHERE locked=0 AND edited<>created AND (kind='demo' OR kind LIKE 'demo-%')");
  const fields = "id,name,kind,locked,fixtures,cues,created,edited,opened,picture,author";
  const known = id => summary(db.prepare(`SELECT ${fields} FROM projects WHERE id=?`).get(id));
  // Small picture of the stage, taken by the desk itself.
  const cleanPicture = picture => typeof picture === "string" && picture.length <= 200000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(picture) ? picture : null;
  const validId = id => typeof id === "string" && /^[a-z0-9-]{8,64}$/i.test(id);
  const cleanName = name => cleanProjectName(name) || "Unbenanntes Projekt";
  const summary = row => ({id: row.id, name: row.name, kind: row.kind, locked: row.locked === 1, fixtures: row.fixtures,
    cues: row.cues, created: row.created, edited: row.edited,
    opened: row.opened || row.edited, picture: row.picture, author: row.author});
  const cleanAuthor = name => typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  const size = value => Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0;
  const counts = project => ({fixtures: size(project?.fixtures), cues: size(project?.lightkey?.cues) || size(project?.cues)});

  function list() {
    return db.prepare(`SELECT ${fields} FROM projects ORDER BY CASE WHEN opened>0 THEN opened ELSE edited END DESC, edited DESC`).all().map(summary);
  }
  function read({id} = {}) {
    if (!validId(id)) throw fault("Unbekanntes Projekt.", 404);
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(id);
    if (!row) throw fault("Das Projekt wurde nicht gefunden.", 404);
    return {...summary(row), project: JSON.parse(row.payload)};
  }
  function save({id, name, kind = "project", locked = false, project, picture, opened = false, allowLocked = false} = {}) {
    if (!project || typeof project !== "object" || Array.isArray(project)) throw fault("Das Projekt ist ungültig.");
    if (!validKind(kind)) throw fault("Unbekannte Projektart.");
    const payload = JSON.stringify(project);
    if (Buffer.byteLength(payload) > maximum) throw fault("Das Projekt ist zu groß für die Projektliste.", 413);
    const now = Date.now();
    const existing = validId(id) ? db.prepare("SELECT id,name,locked,kind,created,edited,payload FROM projects WHERE id=?").get(id) : null;
    // Write-protected projects stay as they are; only a new copy can be edited.
    if (existing?.locked === 1 && !allowLocked) return known(id);
    const key = existing ? existing.id : validId(id) ? id : randomUUID();
    const {fixtures, cues} = counts(project), title = cleanName(name ?? project.projectName);
    // Storing the same content again is not a change.
    const edited = existing?.payload === payload && existing.name === title ? existing.edited : now;
    db.prepare(`INSERT INTO projects (id,name,kind,locked,payload,fixtures,cues,created,edited) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind,
      locked=excluded.locked, payload=excluded.payload, fixtures=excluded.fixtures, cues=excluded.cues, edited=excluded.edited`)
      .run(key, title, kind, locked ? 1 : 0, payload, fixtures, cues, existing?.created ?? now, edited);
    db.prepare("UPDATE projects SET author=? WHERE id=?").run(cleanAuthor(project.createdBy), key);
    return touch({id: key, picture, opened});
  }
  /** Remembers when a project was opened and what it looked like; its content stays as it is, also for write-protected ones. */
  function touch({id, picture, opened = false} = {}) {
    if (!validId(id)) throw fault("Unbekanntes Projekt.", 404);
    const image = cleanPicture(picture);
    if (image) db.prepare("UPDATE projects SET picture=? WHERE id=?").run(image, id);
    if (opened === true) db.prepare("UPDATE projects SET opened=? WHERE id=?").run(Date.now(), id);
    if (!db.prepare("SELECT 1 FROM projects WHERE id=?").get(id)) throw fault("Das Projekt wurde nicht gefunden.", 404);
    return known(id);
  }
  /** Stores a template of the app: one per kind, always write-protected. A changed project is never replaced. */
  function template({kind, name, project, opened, picture} = {}) {
    if (!validKind(kind) || !kind.startsWith("demo")) throw fault("Unbekannte Projektart.");
    const row = db.prepare("SELECT id,locked,edited,created FROM projects WHERE kind=? ORDER BY locked DESC").get(kind);
    if (row && row.locked !== 1 && row.edited !== row.created) { db.prepare("UPDATE projects SET kind='project' WHERE id=?").run(row.id); return template({kind, name, project, opened, picture}); }
    return save({id: row?.id, name, kind, locked: true, project, picture, opened, allowLocked: true});
  }
  function rename({id, name} = {}) {
    const record = read({id});
    if (record.locked) throw fault("Dieses Projekt ist schreibgeschützt.", 403);
    db.prepare("UPDATE projects SET name=?, edited=? WHERE id=?").run(cleanName(name), Date.now(), id);
    return list();
  }
  /** Enters who made a project, also in the project itself, so that a file of it knows it too. */
  function author({id, name} = {}) {
    const record = read({id});
    if (record.locked) throw fault("Dieses Projekt ist schreibgeschützt.", 403);
    const createdBy = cleanAuthor(name), {createdBy: _old, ...project} = record.project;
    db.prepare("UPDATE projects SET author=?, payload=? WHERE id=?").run(createdBy, JSON.stringify(createdBy ? {...project, createdBy} : project), id);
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
      case "template": return template(body);
      case "touch": return touch(body);
      case "rename": return rename(body);
      case "author": return author(body);
      case "remove": return remove(body);
      default: throw fault("Unbekannte Aktion der Projektliste.");
    }
  }
  return {list, read, save, rename, remove, run, close: () => db.close()};
}

module.exports = {createProjectLibrary};
