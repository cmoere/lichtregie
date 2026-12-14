"use strict";

const types = ["inspection", "maintenance", "event", "handover", "fault", "general"];
const outcomes = ["open", "ok", "issue", "skipped", "na"];
const identifier = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const pageSize = 25;
const searchable = value => String(value ?? "").normalize("NFC").toLocaleLowerCase("de");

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
        maker:data.maker, model:data.model, serial:data.serial, place};
    }
    if (value.kind !== "fixture" || !project.id) throw fault("Ungültiger Protokollbezug.");
    const installation = getInstallation(id(value.installation));
    const link = db.prepare("SELECT asset FROM links WHERE installation=? AND logical=?").get(installation.key,targetId);
    if (link) return target({kind:"asset", id:link.asset}, project);
    return {kind:"fixture", id:targetId, name:text(value.name,120,true), label:text(value.label,100),
      maker:text(value.maker,120), model:text(value.model,120), place:text(value.place,120), dmx:text(value.dmx,24),
      installation:installation.key, mode:text(value.mode,100)};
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

  function save(value, actor) {
    const previous = value.id ? get(value) : null;
    if (previous && value.revision !== previous.revision) {
      throw fault("Das Protokoll wurde inzwischen geändert. Öffne den gespeicherten Stand erneut oder speichere deine Fassung als Kopie.",409);
    }
    const source = previous ?? (value.copyOf ? get({id:value.copyOf}) : null);
    const project = source?.project ?? {id:value.project?.id ? id(value.project.id) : "", name:text(value.project?.name,120)};
    const equipment = source ? source.target : target(value.target,project);
    const type = value.type;
    const status = value.status;
    if (!types.includes(type) || !["draft","recorded"].includes(status) || !equipment && ["inspection","maintenance"].includes(type)) {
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
    const updated = new Date().toISOString();
    const summary = {id:previous?.id ?? reserveId(), revision:(previous?.revision ?? 0)+1,
      day, updated, type, target:equipment, project, status, title:text(value.title,140,true),
      author:text(value.author,120,status==="recorded"), event:text(value.event,140), place:text(value.place,140),
      issues:checks.filter(check=>check.outcome==="issue").length};
    const document = {...summary, created:previous?.created ?? updated, updatedBy:actor,
      checks, notes:text(value.notes,7000), followUp:text(value.followUp,5000), followUpOwner:text(value.followUpOwner,120)};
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

  return {migrate, list, get, save};
}

module.exports = {createProtocols};
