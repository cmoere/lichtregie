"use strict";

const {createHash,randomBytes} = require("node:crypto");
const types = ["inspection", "maintenance", "event", "handover", "fault", "general"];
const outcomes = ["open", "ok", "issue", "skipped", "na"];
const identifier = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const pageSize = 25;
const searchable = value => String(value ?? "").normalize("NFC").toLocaleLowerCase("de");
const linkHash = value => createHash("sha256").update(value).digest("hex");
const photoLimit = 390 * 1024;
const jpeg = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;

function validPhotoSize(bytes) {
  for (let offset=2;offset+8<bytes.length;) {
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9 || offset+2>bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length<2 || offset+length>bytes.length) return false;
    if (marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker)) {
      if (length<8) return false;
      const height = bytes.readUInt16BE(offset+3);
      const width = bytes.readUInt16BE(offset+5);
      return width>0 && height>0 && Math.max(width,height)<=1600;
    }
    offset += length;
  }
  return false;
}

function createProtocols({db, fault, text, reserveId, getAsset, getInstallation}) {
  function migrate() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS protocols (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids,
        revision INTEGER NOT NULL, day TEXT NOT NULL, updated TEXT NOT NULL,
        kind TEXT NOT NULL, target TEXT NOT NULL, project TEXT NOT NULL,
        summary TEXT NOT NULL, document TEXT NOT NULL, search TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS protocols_by_date ON protocols(day DESC, updated DESC, id);
      CREATE INDEX IF NOT EXISTS protocols_by_target ON protocols(kind, target, project, day DESC, updated DESC, id);
      CREATE TABLE IF NOT EXISTS inspection_links (
        digest TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL, setup TEXT NOT NULL, issuer TEXT NOT NULL,
        submission TEXT, receipt TEXT
      ) STRICT;
      CREATE INDEX IF NOT EXISTS inspection_links_by_expiry ON inspection_links(expires);
    `);
  }

  function id(value) {
    if (typeof value !== "string" || !identifier.test(value)) throw fault("Ungültiger Protokollbezug.");
    return value;
  }

  function target(value, project) {
    if (!value) return null;
    const targetId = id(value.id);
    if (value.kind === "asset") {
      const row = getAsset(targetId);
      const data = JSON.parse(row.data);
      const place = row.place ? getAsset(row.place).label : "";
      return {kind:"asset", id:row.id, name:data.name || data.model || row.label, label:row.label, inventory:row.inventory,
        maker:data.maker, model:data.model, serial:data.serial, place, assetKind:row.kind, code:row.code};
    }
    if (value.kind !== "fixture" || !project.id) throw fault("Ungültiger Protokollbezug.");
    const installation = getInstallation(id(value.installation));
    const link = db.prepare("SELECT asset FROM links WHERE installation=? AND logical=?").get(installation.key,targetId);
    if (link) return target({kind:"asset", id:link.asset}, project);
    return {kind:"fixture", id:targetId, name:text(value.name,120,true), label:text(value.label,100),
      maker:text(value.maker,120), model:text(value.model,120), place:text(value.place,120), dmx:text(value.dmx,24),
      installation:installation.key, mode:text(value.mode,100),
      topics:Array.isArray(value.topics) ? [...new Set(value.topics.filter(topic=>["movement","fog"].includes(topic)))] : []};
  }

  function get(value) {
    const row = db.prepare("SELECT document FROM protocols WHERE id=?").get(id(value?.id));
    if (!row) throw fault("Das Protokoll wurde nicht gefunden.",404);
    return JSON.parse(row.document);
  }

  function list(value = {}) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw fault("Ungültige Protokollsuche.");
    const {scope, type, query, page = 1} = value;
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || type && !types.includes(type)) {
      throw fault("Ungültige Protokollsuche.");
    }
    const clauses = [];
    const parameters = [];
    if (scope === "general") clauses.push("kind=''");
    else if (scope) {
      if (!["asset","fixture"].includes(scope.kind)) throw fault("Ungültiger Protokollbezug.");
      clauses.push("kind=? AND target=?");
      parameters.push(scope.kind, id(scope.id));
      if (scope.kind === "fixture") {
        clauses.push("project=?");
        parameters.push(id(scope.project));
      }
    }
    if (type) {
      clauses.push("json_extract(summary,'$.type')=?");
      parameters.push(type);
    }
    const needle = searchable(text(query,160));
    if (needle) {
      clauses.push("instr(search,?)>0");
      parameters.push(needle);
    }
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const entries = db.prepare("SELECT summary FROM protocols" + where +
      " ORDER BY day DESC, updated DESC, id LIMIT ? OFFSET ?").all(...parameters,pageSize+1,(page-1)*pageSize);
    return {entries:entries.slice(0,pageSize).map(row=>JSON.parse(row.summary)), more:entries.length>pageSize, page};
  }

  function photos(value) {
    if (!Array.isArray(value) || value.length > 3) throw fault("Füge höchstens drei Fotos hinzu.");
    return value.map(photo=>{
      const source = photo?.src;
      const encoded = typeof source === "string" && source.length <= photoLimit * 4 / 3 + 32 && jpeg.exec(source)?.[1];
      const bytes = encoded && Buffer.from(encoded,"base64");
      if (!bytes || bytes.length < 20 || bytes.length > photoLimit || bytes.toString("base64") !== encoded ||
          bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217 || !validPhotoSize(bytes)) {
        throw fault("Ein Foto hat ein ungültiges JPEG-Format oder ist zu groß.");
      }
      return {src:source,caption:text(photo.caption,180)};
    });
  }

  function projectInfo(value) {
    return {id:value?.id ? id(value.id) : "",name:text(value?.name,120)};
  }

  function validType(type,equipment) {
    return types.includes(type) && (Boolean(equipment) || !["inspection","maintenance"].includes(type));
  }

  function save(value, actor, prepared) {
    const previous = value.id ? get(value) : null;
    if (previous && value.revision !== previous.revision) {
      throw fault("Das Protokoll wurde inzwischen geändert. Öffne den gespeicherten Stand erneut oder speichere deine Fassung als Kopie.",409);
    }
    const source = previous ?? (value.copyOf ? get({id:value.copyOf}) : null);
    const project = prepared?.project ?? source?.project ?? projectInfo(value.project);
    const equipment = prepared ? prepared.target : source ? source.target : target(value.target,project);
    const type = value.type;
    const status = value.status;
    if (!validType(type,equipment) || !["draft","recorded"].includes(status)) {
      throw fault("Wähle eine passende Protokollart und einen gültigen Status.");
    }
    const day = value.day;
    const parsedDate = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day) : NaN;
    if (!Number.isFinite(parsedDate) || new Date(parsedDate).toISOString().slice(0,10) !== day || day.startsWith("0000")) {
      throw fault("Gib ein gültiges Protokolldatum ein.");
    }
    if (!Array.isArray(value.checks) || value.checks.length > 30) throw fault("Ein Protokoll kann bis zu 30 Prüfpunkte enthalten.");
    const checks = value.checks.map(check=>{
      if (!outcomes.includes(check?.outcome)) throw fault("Das Ergebnis eines Prüfpunkts ist ungültig.");
      return {item:text(check.item,180,true), outcome:check.outcome, notes:text(check.notes,1500)};
    });
    const attached = photos(value.photos ?? source?.photos ?? []);
    const updated = new Date().toISOString();
    const summary = {id:previous?.id ?? reserveId(), revision:(previous?.revision ?? 0)+1,
      day, updated, type, target:equipment, project, status, title:text(value.title,140,true),
      author:text(value.author,120,status==="recorded"), event:text(value.event,140), place:text(value.place,140),
      issues:checks.filter(check=>check.outcome==="issue").length,photoCount:attached.length};
    const document = {...summary, created:previous?.created ?? updated, updatedBy:actor,
      checks, notes:text(value.notes,7000), followUp:text(value.followUp,5000), followUpOwner:text(value.followUpOwner,120),
      photos:attached,...(prepared || source?.web ? {web:true} : {})};
    const search = searchable([summary.id,summary.title,summary.author,summary.event,summary.place,project.name,
      ...Object.values(equipment ?? {})].filter(Boolean).join(" "));
    if (previous) {
      db.prepare(`UPDATE protocols SET revision=?,day=?,updated=?,summary=?,document=?,search=? WHERE id=?`)
        .run(summary.revision,day,updated,JSON.stringify(summary),JSON.stringify(document),search,summary.id);
    } else {
      db.prepare("INSERT INTO protocols VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(summary.id,summary.revision,day,updated,equipment?.kind ?? "",equipment?.id ?? "",project.id,
          JSON.stringify(summary),JSON.stringify(document),search);
    }
    return document;
  }

  function lookupLink(token) {
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw fault("Der Prüf-Link ist ungültig.",404);
    const digest = linkHash(token);
    const row = db.prepare("SELECT * FROM inspection_links WHERE digest=? AND expires>?").get(digest,Date.now());
    if (!row) throw fault("Der Prüf-Link ist abgelaufen oder wurde widerrufen.",404);
    return row;
  }

  function issue(value, actor) {
    const project = projectInfo(value?.project);
    const equipment = target(value?.target,project);
    const type = value?.type;
    if (!validType(type,equipment)) throw fault("Wähle eine passende Protokollart und einen gültigen Status.");
    const setup = {project,target:equipment,type,event:text(value.event,140)};
    const token = randomBytes(32).toString("base64url");
    const expires = Date.now()+2*60*60*1000;
    db.prepare("DELETE FROM inspection_links WHERE expires<=?").run(Date.now());
    db.prepare("INSERT INTO inspection_links(digest,expires,setup,issuer) VALUES (?,?,?,?)")
      .run(linkHash(token),expires,JSON.stringify(setup),actor);
    return {token,expires};
  }

  function inspect(value) {
    const row = lookupLink(value?.token);
    if (row.receipt) return {receipt:JSON.parse(row.receipt)};
    const {target:equipment,type,event} = JSON.parse(row.setup);
    const visible = equipment && {name:equipment.name,label:equipment.label,inventory:equipment.inventory,
      assetKind:equipment.assetKind,code:equipment.code,place:equipment.place,topics:equipment.topics};
    return {type,target:visible,event,expires:row.expires};
  }

  function submit(value) {
    if (!value?.form || typeof value.form !== "object" || Array.isArray(value.form)) throw fault("Die Prüfungsdaten fehlen.");
    const fingerprint = linkHash(JSON.stringify(value.form));
    db.exec("BEGIN IMMEDIATE");
    try {
      const row = lookupLink(value.token);
      if (row.receipt && row.submission !== fingerprint) throw fault("Über diesen Prüf-Link wurde bereits ein Protokoll erfasst.",409);
      let receipt = row.receipt && JSON.parse(row.receipt);
      if (!receipt) {
        const setup = JSON.parse(row.setup);
        const {title,day,author,place,event,checks,notes,followUp,followUpOwner,photos} = value.form;
        const saved = save({title,day,author,place,event,checks,notes,followUp,followUpOwner,photos,type:setup.type,status:"recorded"},row.issuer,setup);
        receipt = {id:saved.id,day:saved.day};
        db.prepare("UPDATE inspection_links SET submission=?,receipt=? WHERE digest=?")
          .run(fingerprint,JSON.stringify(receipt),row.digest);
        db.prepare("INSERT INTO audit(at,actor,action,body) VALUES (?,?,?,?)")
          .run(saved.updated,row.issuer,"inspection-submit",JSON.stringify({result:receipt}));
      }
      db.exec("COMMIT");
      return receipt;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function revoke(value) {
    const row = lookupLink(value?.token);
    db.prepare("DELETE FROM inspection_links WHERE digest=?").run(row.digest);
    return {revoked:true};
  }

  return {migrate,list,get,save,issue,inspect,submit,revoke};
}

module.exports = {createProtocols};
