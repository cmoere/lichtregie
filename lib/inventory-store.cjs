"use strict";

const {DatabaseSync, backup} = require("node:sqlite");
const {randomInt, createHash} = require("node:crypto");
const {createInventoryAuth, canPerform} = require("./inventory-auth.cjs");
const {createPlanning} = require("./inventory-planning.cjs");
const {createOperations} = require("./inventory-operations.cjs");
const {createSafety, safetyCodes} = require("./inventory-safety.cjs");
const {createProtocols} = require("./protocol-store.cjs");
const {normalizePlanPhotos} = require("../public/plan-photos.mjs");

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const idPattern = /^[A-HJ-NP-Z2-9]{16}$/;
const kinds = ["device", "cable", "location", "case", "consumable"];
const statuses = ["active", "storage", "reserve", "maintenance", "repair", "defective", "loan", "blocked", "archived"];
const signals = ["DMX", "Strom", "Netzwerk", "Audio", "Video", "USB", "Sonstiges"];
const categories = {
  device: ["M","MW","MS","MB","MH","P","LP","HP","F","T","U","L","LS","LTU","LM","PN","W","S","B","FR","PS","FS","BL","ST","UV","SL","HL","TL","AL","NL","WL","PX","GO","SP","LAS","E","H","N","FN","SN","SB","V","CF","FX","D","DPK","DMR","DMP","FDW","PGW","PBW","R","SW","DI","DS","DN","DM","DT","DW","DR","RD","DC","LC","FC","MC","TC","PC","MON","TB","RC","HU","NET","AP","RT","SV","SD","NT","CH","AK","USV","TRF","PD","KT","SK","UVT","STK","TR","TE","TW","TH","WH","HC","CL","SF","SPG","BS","LSZ","MBF","RG","LD","CASE","BG","AD","TM","GOE","FF","DF","LB","ET","SKP","KV","ZB","MIC","MICR","MICT","MIX","PM","STG","AMP","LSPE","SUB","DI-A","HP-A","IC","CAM","CAP","VID","PRJ","DSP","SCR","REC","ENC","NAS","SRV","X"],
  cable: ["DMX","DMX3","DMX5","XLR","MIC","AES","CAT","FIB","EC","PC","PCT","SCH","IEC","CEE","SPC","LS","JACK","RCA","USB","USBC","USBB","HDMI","DP","SDI","BNC","MIDI","DC","EXT","MULTI","HYB","SPL","Y","ADP","SYNC"],
  location: ["G","RG","SA","FOH","TR","LG","SCHR","REG","BOX","POS"],
  case: ["CASE","BOX"], consumable: ["VM"]
};
categories.device.push(...safetyCodes.filter(prefix => !categories.device.includes(prefix)));

function fault(message, status = 400) {
  return Object.assign(Error(message), {status});
}

function text(value, limit, required = false) {
  const clean = typeof value === "string" ? value.trim() : "";
  if (clean.length > limit || required && !clean) throw fault("Prüfe die Pflichtfelder und Textlängen.");
  return clean;
}

function choice(value, options, fallback) {
  if (value == null || value === "") return fallback;
  if (!options.includes(value)) throw fault("Unbekannter Auswahlwert.");
  return value;
}

function decimal(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 10000000) throw fault("Ungültiger Zahlenwert.");
  return value;
}

function code(value) {
  const key = text(value, 16, true).toUpperCase();
  if (!/^[A-Z][A-Z0-9]{0,13}(?:-[A-Z0-9]{1,6})?$/.test(key)) throw fault("Das Kürzel muss mit einem Buchstaben beginnen.");
  return key;
}

function labelNumber(value, prefix) {
  const label = value.toUpperCase();
  const tail = label.startsWith(prefix) ? label.slice(prefix.length) : "";
  if (!/^[- ]?\d{1,12}$/.test(tail) || Number(tail.replace(/^[- ]/, "")) < 1) {
    throw fault("Die Kennung muss das bestehende Kürzel und eine positive Nummer enthalten.");
  }
  return Number(tail.replace(/^[- ]/, ""));
}

function newId(draw) {
  const id = Array.from({length: 16}, () => alphabet[draw(alphabet.length)]).join("");
  return /[A-Z]/.test(id) && /[2-9]/.test(id) ? id : null;
}

function openInventory(path, {draw = randomInt} = {}) {
  const db = new DatabaseSync(path);
  const auth = createInventoryAuth({db, reserveId, fault});
  const planning = createPlanning({db, reserveId, getAsset, getInstallation, fault});
  const operations = createOperations({db, reserveId, getAsset, fault});
  const safety = createSafety({db, fault});
  const protocols = createProtocols({db, fault, text, reserveId, getAsset, getInstallation});
  try {
    db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;");
    const previousSchema = db.prepare("PRAGMA user_version").get().user_version;
    if (previousSchema > 3) {
      throw fault("Die Inventardatenbank benötigt eine neuere Lichtregie-Version.");
    }
    db.exec(`
      CREATE TABLE IF NOT EXISTS ids (id TEXT PRIMARY KEY NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS counters (space TEXT, prefix TEXT, number INTEGER NOT NULL, PRIMARY KEY(space,prefix)) STRICT;
      CREATE TABLE IF NOT EXISTS labels (space TEXT, key TEXT, owner TEXT NOT NULL REFERENCES ids, PRIMARY KEY(space,key)) STRICT;
      CREATE TABLE IF NOT EXISTS categories (kind TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(kind, code)) STRICT;
      CREATE TABLE IF NOT EXISTS assets (
        id TEXT PRIMARY KEY REFERENCES ids, kind TEXT NOT NULL, code TEXT NOT NULL, label TEXT NOT NULL,
        inventory TEXT UNIQUE, version INTEGER NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL,
        place TEXT REFERENCES assets
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ports (
        id TEXT PRIMARY KEY REFERENCES ids, asset TEXT NOT NULL REFERENCES assets, name TEXT NOT NULL COLLATE NOCASE,
        signal TEXT NOT NULL, connector TEXT NOT NULL, gender TEXT NOT NULL, direction TEXT NOT NULL, UNIQUE(asset,name)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS links (
        installation TEXT NOT NULL, logical TEXT NOT NULL, asset TEXT NOT NULL REFERENCES assets,
        profile TEXT NOT NULL, mode TEXT NOT NULL, PRIMARY KEY(installation,logical), UNIQUE(installation,asset)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS installations (
        key TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS cables (
        installation TEXT NOT NULL REFERENCES installations, cable TEXT NOT NULL REFERENCES assets,
        end_a TEXT NOT NULL REFERENCES ports, end_b TEXT NOT NULL REFERENCES ports, status TEXT NOT NULL,
        PRIMARY KEY(installation,cable), CHECK(end_a<>end_b)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS connection_ends(
        installation TEXT NOT NULL, cable TEXT NOT NULL, cable_a TEXT NOT NULL REFERENCES ports, cable_b TEXT NOT NULL REFERENCES ports,
        PRIMARY KEY(installation,cable), FOREIGN KEY(installation,cable) REFERENCES cables ON DELETE CASCADE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS audit (
        seq INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, body TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY, digest TEXT NOT NULL, answer TEXT NOT NULL
      ) STRICT;
      INSERT OR IGNORE INTO installations VALUES ('active','Aktive Installation','active');
    `);
    auth.migrate();
    planning.migrate();
    operations.migrate();
    safety.migrate();
    protocols.migrate();
    if (previousSchema < 3) {
      db.exec(`UPDATE assets SET data=json_set(data,'$.historicCategory','Notenpultlicht')
        WHERE kind='device' AND code='NL'`);
    }
    db.exec("PRAGMA user_version = 3; COMMIT;");
  } catch (error) {
    db.close();
    throw error;
  }

  function reserveId() {
    const insert = db.prepare("INSERT OR IGNORE INTO ids VALUES (?)");
    for (let attempt = 0; attempt < 128; attempt += 1) {
      const id = newId(draw);
      if (id && insert.run(id).changes) return id;
    }
    throw fault("Es konnte keine neue interne ID reserviert werden.", 409);
  }

  function allocate(space, prefix, owner, width, dash) {
    const bump = db.prepare(`INSERT INTO counters VALUES (?, ?, 1)
      ON CONFLICT(space,prefix) DO UPDATE SET number=number+1 RETURNING number`);
    for (;;) {
      const {number} = bump.get(space, prefix);
      const label = prefix + (dash ? "-" : "") + String(number).padStart(width, "0");
      if (reserveLabel(space, prefix + ":" + number, label, owner)) return label;
    }
  }

  function reserveLabel(space, key, label, owner) {
    const read = db.prepare("SELECT owner FROM labels WHERE space=? AND key=?");
    const insert = db.prepare("INSERT OR IGNORE INTO labels VALUES (?,?,?)");
    const entries = [[space,key],[space+"-visible",label]];
    if (entries.some(([namespace,id])=>{
      const current = read.get(namespace,id);
      return current && current.owner !== owner;
    })) return false;
    for (const [namespace,id] of entries) insert.run(namespace,id,owner);
    return true;
  }

  function getAsset(id) {
    const row = db.prepare("SELECT * FROM assets WHERE id=?").get(id);
    if (!row) throw fault("Das Objekt wurde nicht gefunden.", 404);
    return row;
  }

  function getInstallation(id) {
    const item = db.prepare("SELECT * FROM installations WHERE key=?").get(id);
    if (!item) throw fault("Die Installation wurde nicht gefunden.", 404);
    return item;
  }

  function parseData(value, existing = {}) {
    const data = {...existing};
    for (const [key, limit] of Object.entries({name:100, maker:100, model:120, serial:100, rdm:40, department:60,
      notes:2000, signal:25, color:30, profile:128, mode:128, condition:60, unit:32})) {
      if (Object.hasOwn(value, key)) data[key] = text(value[key], limit, key === "name");
    }
    for (const key of ["meters", "price", "quantity", "minimum"]) {
      if (Object.hasOwn(value, key)) data[key] = decimal(value[key]);
    }
    if (data.signal) choice(data.signal, signals);
    if (Object.hasOwn(value, "photos")) {
      const photos = normalizePlanPhotos(value.photos);
      if (!Array.isArray(value.photos) || photos.length !== value.photos.length) throw fault("Erlaubt sind bis zu 15 vorbereitete JPEG-Fotos pro Inventarobjekt.");
      if (photos.length) data.photos = photos; else delete data.photos;
    }
    return data;
  }

  function optionalPlace(id, owner) {
    if (!id) return null;
    let place = getAsset(id);
    if (!["location","case"].includes(place.kind) || place.status === "archived") throw fault("Wähle einen aktiven Standort oder Behälter.");
    while (place) {
      if (place.id === owner) throw fault("Ein Objekt kann sich nicht selbst enthalten.");
      place = place.place ? getAsset(place.place) : null;
    }
    return id;
  }

  function createAssets(value) {
    const kind = choice(value.kind, kinds);
    if (!kind) throw fault("Wähle einen Objekttyp.");
    const prefix = code(value.code);
    if (!categories[kind].includes(prefix) && !db.prepare("SELECT 1 FROM categories WHERE kind=? AND code=?").get(kind, prefix)) {
      throw fault("Das Kürzel ist für diesen Objekttyp nicht registriert.");
    }
    const count = value.count ?? 1;
    if (!Number.isInteger(count) || count < 1 || count > 100) throw fault("Ein Vorgang kann 1 bis 100 Objekte anlegen.");
    const data = parseData(value);
    text(data.name, 100, true);
    if (count > 1 && data.serial) throw fault("Seriennummern müssen pro Objekt erfasst werden.");
    const place = optionalPlace(value.place);
    const status = choice(value.status, statuses, "storage");
    operations.assertAssetCreate(status, place);
    const insert = db.prepare("INSERT INTO assets VALUES (?,?,?,?,?,1,?,?,?)");
    const result = [];
    for (let index = 0; index < count; index += 1) {
      const id = reserveId();
      const label = allocate(kind, prefix, id, kind === "cable" ? 4 : 2, kind === "cable");
      const inventory = kind === "device" ? allocate("inventory", code(value.inventoryPrefix || "LT"), id, 6, true) : null;
      insert.run(id, kind, prefix, label, inventory, status, JSON.stringify(data), place);
      result.push({id, label, inventory});
    }
    return result;
  }

  function editAsset(value) {
    const asset = getAsset(value.id);
    if (asset.version !== value.version) throw fault("Das Objekt wurde inzwischen geändert. Lade die Daten erneut.", 409);
    const previousData = JSON.parse(asset.data);
    const data = parseData(value, previousData);
    if ((data.profile !== previousData.profile || data.mode !== previousData.mode) &&
        db.prepare("SELECT 1 FROM links WHERE installation='active' AND asset=?").get(asset.id)) {
      throw fault("Löse zuerst die aktive Zuordnung, bevor Profilrevision oder DMX-Modus geändert werden.", 409);
    }
    const status = choice(value.status, statuses, asset.status);
    const place = Object.hasOwn(value, "place") ? optionalPlace(value.place, asset.id) : asset.place;
    let label = asset.label;
    if (value.label) {
      const number = labelNumber(text(value.label, 32, true), asset.code);
      const key = asset.code + ":" + number;
      const cable = asset.kind === "cable";
      label = asset.code + (cable ? "-" : "") + String(number).padStart(cable ? 4 : 2, "0");
      if (!reserveLabel(asset.kind,key,label,asset.id)) throw fault("Diese Kennung ist dauerhaft reserviert.", 409);
    }
    if (["blocked","defective","repair","archived"].includes(asset.status) && status === "active") {
      text(value.reason, 500, true);
    }
    if (status === "archived" && (db.prepare("SELECT 1 FROM assets WHERE place=? AND status<>'archived'").get(asset.id) ||
        db.prepare("SELECT 1 FROM links WHERE asset=?").get(asset.id) ||
        db.prepare(`SELECT 1 FROM cables WHERE cable=? OR end_a IN (SELECT id FROM ports WHERE asset=?) OR end_b IN (SELECT id FROM ports WHERE asset=?)`).get(asset.id, asset.id, asset.id))) {
      throw fault("Entferne vor der Archivierung die aktiven Zuordnungen dieses Objekts.");
    }
    operations.assertAssetEdit(asset, status, place);
    db.prepare("UPDATE assets SET label=?, version=version+1, status=?, data=?, place=? WHERE id=?").run(label, status, JSON.stringify(data), place, asset.id);
    return {id: asset.id, version: asset.version + 1};
  }

  function addPort(value) {
    const asset = getAsset(value.asset);
    if (asset.status === "archived" || !["cable","device"].includes(asset.kind)) throw fault("Dieses Objekt kann keine Anschlüsse erhalten.");
    operations.assertAssetEdit(asset, asset.status);
    const id = reserveId();
    const name = text(value.name, 30, true).toUpperCase();
    const signal = choice(value.signal, signals);
    const connector = text(value.connector, 48, true).toUpperCase();
    const gender = choice(value.gender, ["male","female","none"], "none");
    const direction = choice(value.direction, ["in","out","both"], "both");
    if (!signal) throw fault("Wähle die Signalart.");
    if (db.prepare("SELECT 1 FROM ports WHERE asset=? AND name=?").get(asset.id,name)) throw fault("Die Anschlusskennung ist bereits vorhanden.", 409);
    db.prepare("INSERT INTO ports VALUES (?, ?, ?, ?, ?, ?, ?)").run(id,asset.id,name,signal,connector,gender,direction);
    return {id};
  }

  function connectCable(value) {
    const installation = getInstallation(value.installation || "active");
    const cable = getAsset(value.cable);
    if (cable.kind !== "cable" || ["archived","defective","blocked","repair"].includes(cable.status)) throw fault("Das Kabel ist für diese Verbindung nicht verfügbar.");
    operations.assertAssetUse(cable);
    const port = id => db.prepare("SELECT p.*, a.kind, a.status FROM ports p JOIN assets a ON p.asset=a.id WHERE p.id=?").get(id);
    const endA = port(value.cableA);
    const endB = port(value.cableB);
    const a = port(value.endA);
    const b = port(value.endB);
    if (endA?.asset !== cable.id || endB?.asset !== cable.id || endA.id === endB.id || a?.kind !== "device" || b?.kind !== "device" || a.id === b.id ||
        [a,b].some(item => ["archived","defective","blocked","repair"].includes(item.status))) throw fault("Wähle zwei unterschiedliche Kabelenden und zwei verfügbare Geräteanschlüsse.");
    operations.assertAssetUse(getAsset(a.asset));
    operations.assertAssetUse(getAsset(b.asset));
    if (a.direction === b.direction && a.direction !== "both") throw fault("Die Anschlussrichtungen sind inkompatibel.");
    for (const [end, target] of [[endA,a],[endB,b]]) {
      if (end.signal !== target.signal || end.connector !== target.connector ||
          (end.gender === "none" ? target.gender !== "none" : end.gender === target.gender || target.gender === "none")) throw fault("Signal, Steckertyp oder Steckergeschlecht passen nicht zusammen.");
    }
    const signal = JSON.parse(cable.data).signal;
    if (endA.signal !== endB.signal || signal && endA.signal !== signal) throw fault("Die Signalarten der Kabelenden passen nicht zum Kabel.");
    const used = db.prepare("SELECT cable FROM cables WHERE installation=? AND (end_a IN (?,?) OR end_b IN (?,?)) AND cable<>?")
      .get(installation.key, a.id, b.id, a.id, b.id, cable.id);
    if (used) throw fault("Ein Geräteanschluss ist bereits belegt.", 409);
    const status = installation.kind === "plan" ? "planned" : "confirmed";
    db.prepare(`INSERT INTO cables VALUES (?,?,?,?,?) ON CONFLICT(installation,cable)
      DO UPDATE SET end_a=excluded.end_a,end_b=excluded.end_b,status=excluded.status`).run(installation.key,cable.id,a.id,b.id,status);
    db.prepare("INSERT OR REPLACE INTO connection_ends VALUES (?,?,?,?)").run(installation.key,cable.id,endA.id,endB.id);
    return {id: cable.id};
  }

  function assign(value) {
    const installation = getInstallation(value.installation || "active");
    const logical = text(value.logical, 48, true);
    if (!/^[a-z0-9-]+$/i.test(logical)) throw fault("Ungültige logische Geräte-ID.");
    const old = db.prepare("SELECT asset FROM links WHERE installation=? AND logical=?").get(installation.key, logical);
    if (old && old.asset !== value.asset) text(value.reason, 500, true);
    if (!value.asset) {
      db.prepare("DELETE FROM links WHERE installation=? AND logical=?").run(installation.key,logical);
      return {logical};
    }
    const asset = getAsset(value.asset);
    operations.assertAssetUse(asset);
    const data = JSON.parse(asset.data);
    const profile = text(value.profile, 160, true);
    const mode = text(value.mode, 128, true);
    if (asset.kind !== "device" || !["storage","active","reserve"].includes(asset.status) || data.profile !== profile || data.mode !== mode) {
      throw fault("Für den Tausch müssen Inventargerät, bestätigte Profilrevision und DMX-Modus zum Patch passen.");
    }
    if (db.prepare("SELECT 1 FROM links WHERE installation=? AND asset=? AND logical<>?").get(installation.key,asset.id,logical)) {
      throw fault("Das Inventargerät ist in dieser Installation bereits zugeordnet.", 409);
    }
    if (installation.kind === "active") safety.assertAssignment(logical, asset.id, profile, mode);
    db.prepare(`INSERT INTO links VALUES (?,?,?,?,?) ON CONFLICT(installation,logical)
      DO UPDATE SET asset=excluded.asset,profile=excluded.profile,mode=excluded.mode`).run(installation.key,logical,asset.id,profile,mode);
    return {logical, previous: old?.asset ?? null, asset: asset.id};
  }

  /** Some areas are only for those who work in them. */
  const auditVisible = maySee => row => (!row.action.startsWith("ops-loan") || maySee("ops-loan-update")) &&
    (!row.action.startsWith("ops-procure") && row.action !== "ops-budget-set" || maySee("ops-procurement-update")) &&
    (!row.action.startsWith("auth-") || maySee("auth-users"));
  /** Everything that was done in the inventory, newest first. Kept for good; before: go on below this number. */
  function auditList({query = "", before = null, limit = 200} = {}, actor) {
    const maySee = action => typeof actor === "string" || !actor || canPerform(actor, action), visible = auditVisible(maySee), rows = [], words = text(query, 200).toLowerCase().split(/\s+/).filter(Boolean);
    const amount = Math.min(1000, Math.max(1, Math.trunc(limit) || 200)), labelOf = db.prepare("SELECT label FROM assets WHERE id=?"), older = db.prepare("SELECT * FROM audit WHERE seq<? ORDER BY seq DESC LIMIT 500");
    let next = Number.isInteger(before) ? before : Number.MAX_SAFE_INTEGER;
    while (rows.length <= amount) {
      const part = older.all(next);
      if (!part.length) break;
      next = part.at(-1).seq;
      for (const row of part) {
        if (!visible(row)) continue;
        const body = JSON.parse(row.body), {result, details} = body, made = Array.isArray(result) ? result : [];
        const known = [result?.id, details?.id, details?.asset, details?.cable].map(id => typeof id === "string" ? labelOf.get(id)?.label : null).find(Boolean);
        const subject = made.length ? made.length > 3 ? `${made[0].label} bis ${made.at(-1).label}` : made.map(({label}) => label).join(", ") : known || result?.logical || details?.name || "";
        const entry = {seq: row.seq, at: row.at, actor: row.actor, action: row.action, subject, reason: details?.reason ?? "", changes: body.changes ?? []};
        if (words.every(word => [entry.actor, entry.action, subject, entry.reason, details?.name, ...entry.changes.flatMap(({field, from, to}) => [field, from, to])].join(" ").toLowerCase().includes(word))) rows.push(entry);
        if (rows.length > amount) break;
      }
    }
    return {rows: rows.slice(0, amount), more: rows.length > amount};
  }
  function snapshot(actor) {
    const all = table => db.prepare("SELECT * FROM " + table).all();
    const maySee = action => typeof actor === "string" || !actor || canPerform(actor, action);
    const {loans, procurement, budgets, ...maintenance} = operations.snapshot();
    const safetySnapshot = safety.snapshot();
    const showPlanning = planning.snapshot();
    const safetyOf = (kind, id) => safetySnapshot.mark(kind, id);
    const audit = db.prepare("SELECT * FROM audit ORDER BY seq DESC LIMIT 100").all().filter(auditVisible(maySee))
      .map(row => ({...row, body: JSON.parse(row.body)}));
    const assets = all("assets").map(asset => ({...asset, data: JSON.parse(asset.data), safety: safetyOf("asset", asset.id)}));
    const ports = all("ports").map(port => ({...port, safety: safetyOf("port", port.id)}));
    const portMap = new Map(ports.map(port => [port.id, port]));
    const connections = db.prepare("SELECT * FROM cables LEFT JOIN connection_ends USING(installation,cable)").all().map(row => ({
      ...row, safetyIndependent: safetyOf("asset", row.cable).classification === "independent" ||
        [row.end_a, row.end_b, row.cable_a, row.cable_b].some(id =>
          portMap.get(id)?.safety.classification === "independent" ||
          portMap.has(id) && safetyOf("asset", portMap.get(id).asset).classification === "independent")
    }));
    return {schema: 3, categories, customCategories: all("categories"), installations: all("installations"),
      assets, ports, connections, links: all("links").map(row => ({...row, safety: safetyOf("logical", row.logical)})), audit,
      safety: safetySnapshot.data,
      planning: {...showPlanning, circuits: showPlanning.circuits.map(row => ({...row, safety: safetyOf("circuit", row.id)}))},
      operations: {...maintenance,
        ...(maySee("ops-loan-update") ? {loans} : {}),
        ...(maySee("ops-procurement-update") ? {procurement, budgets} : {})}};
  }

  const writes = {
    ...planning.writes, ...operations.writes, ...safety.writes,
    "protocol-save": protocols.save,
    create: createAssets, edit: editAsset, port: addPort, connect: connectCable, assign,
    disconnect(value) {
      return {removed: db.prepare("DELETE FROM cables WHERE installation=? AND cable=?").run(value.installation || "active", value.cable).changes};
    },
    category(value) {
      const kind = choice(value.kind, kinds);
      const prefix = code(value.code);
      if (!kind || categories[kind].includes(prefix) || db.prepare("SELECT 1 FROM categories WHERE kind=? AND code=?").get(kind,prefix)) {
        throw fault("Dieses Kürzel ist im Namensraum bereits registriert.", 409);
      }
      db.prepare("INSERT INTO categories VALUES (?,?,?)").run(kind,prefix,text(value.name, 80, true));
      return {kind, code: prefix};
    },
    plan(value) {
      const key = reserveId();
      db.prepare("INSERT INTO installations VALUES (?,?,'plan')").run(key,text(value.title, 100, true));
      return {key};
    }
  };

  /** The fields of an object as plain values, to see what an edit changed. */
  function assetFields(id) {
    const asset = typeof id === "string" ? db.prepare("SELECT * FROM assets WHERE id=?").get(id) : null;
    if (!asset) return null;
    const place = asset.place ? db.prepare("SELECT label FROM assets WHERE id=?").get(asset.place)?.label ?? "" : "";
    return {label: asset.label, status: asset.status, place, ...Object.fromEntries(Object.entries(JSON.parse(asset.data)).filter(([, item]) => item === null || typeof item !== "object"))};
  }
  function apply(action, value, actor) {
    if (action === "snapshot") return snapshot(actor);
    if (action === "history") return auditList(value ?? {}, actor);
    if (action === "inspection-issue" || action === "inspection-revoke") {
      if (!canPerform(actor,action,value)) throw fault("Für diese Aktion fehlt die Inventarberechtigung.",403);
      return action === "inspection-issue" ? protocols.issue(value,actor.username) : protocols.revoke(value);
    }
    if (typeof action === "string" && action.startsWith("protocol-")) {
      if (!canPerform(actor, action, value)) throw fault("Für diese Aktion fehlt die Inventarberechtigung.",403);
      if (action === "protocol-list") return protocols.list(value);
      if (action === "protocol-get") return protocols.get(value);
    }
    if (!Object.hasOwn(writes, action) || !value || Array.isArray(value)) throw fault("Unbekannter Inventarvorgang.", 404);
    if (Object.hasOwn(safety.writes, action) && !canPerform(actor, action, value)) {
      throw fault("Für die Sicherheitsdokumentation ist ein berechtigtes persönliches Konto erforderlich.", 403);
    }
    const actorName = typeof actor === "string" ? actor : actor?.username;
    const request = text(value.request, 64, true);
    const digest = createHash("sha256").update(JSON.stringify([action, value])).digest("hex");
    db.exec("BEGIN IMMEDIATE");
    try {
      const saved = db.prepare("SELECT * FROM requests WHERE id=?").get(request), before = action === "edit" ? assetFields(value.id) : null;
      if (saved && saved.digest !== digest) throw fault("Dieser Auftrag wurde bereits mit anderen Daten verwendet.", 409);
      const result = saved ? JSON.parse(saved.answer) : writes[action](value, actorName);
      if (!saved) {
        const {request: omitted, photos, ...details} = value;
        if (Array.isArray(photos)) details.photoCount = photos.length;
        const entry = action === "protocol-save" ? {result:{id:result.id,revision:result.revision}} : {result, details};
        if (before) { const after = assetFields(value.id); entry.changes = Object.keys({...before, ...after}).filter(key => (before[key] ?? "") !== (after[key] ?? "")).map(field => ({field, from: before[field] ?? "", to: after[field] ?? ""})); }
        db.prepare("INSERT INTO audit(at,actor,action,body) VALUES (?,?,?,?)").run(new Date().toISOString(),actorName,action,JSON.stringify(entry));
        db.prepare("INSERT INTO requests VALUES (?,?,?)").run(request,digest,JSON.stringify(result));
      }
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function applyAccount(action, value, actor) {
    if (!Object.hasOwn(auth.managementActions, action) || !value || Array.isArray(value)) {
      throw fault("Unbekannter Kontovorgang.", 404);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = auth.managementActions[action](value, actor);
      db.prepare("INSERT INTO audit(at,actor,action,body) VALUES (?,?,?,?)").run(new Date().toISOString(), actor.username,
        action, JSON.stringify({result, details: {id: result.id, username: result.username}}));
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return {
    apply, applyAccount, auth,
    inspectionLink: protocols.inspect,
    submitInspection: protocols.submit,
    outputRestrictions() {
      db.exec("BEGIN");
      try {
        return safety.outputRestrictions();
      } finally {
        db.exec("ROLLBACK");
      }
    },
    label(id) {
      const {id: immutable, kind} = getAsset(id);
      return "PGB:" + kind + ":" + immutable;
    },
    lookup(value) {
      const key = text(value, 96, true).toUpperCase();
      const qr = /^PGB:([A-Z]+):([A-HJ-NP-Z2-9]{16})$/.exec(key);
      if (qr) return db.prepare("SELECT id FROM assets WHERE kind=? AND id=?").all(qr[1].toLowerCase(),qr[2]).map(row=>row.id);
      return db.prepare(`SELECT DISTINCT a.id FROM assets a
        LEFT JOIN labels l ON l.owner=a.id AND l.space=a.kind || '-visible'
        WHERE a.id=? OR a.label=? OR a.inventory=? OR l.key=?`).all(key,key,key,key).map(row=>row.id);
    },
    backup: target => backup(db, target),
    close: () => db.close()
  };
}

module.exports = {openInventory, idPattern};
