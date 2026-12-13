"use strict";

const {isIPv4} = require("node:net");
const {randomUUID} = require("node:crypto");
const {isSerialPort} = require("./serial-ports.cjs");

const classifications = ["independent", "supplemental", "show", "unknown"];
const subjects = ["asset", "logical", "port", "circuit", "switch", "supply"];
const safetyCodes = ["NL", "RL", "SWL", "NBL", "EVL", "ABL", "NZ", "NSA", "USV", "AK", "NPL"];
const topologyActions = [
  "assign", "connect", "disconnect", "plan-save-circuit", "plan-remove-circuit", "plan-set-load", "plan-remove-load",
  "safety-classify", "safety-dependency-save", "safety-dependency-remove", "safety-output-save", "safety-output-remove"
];
const topologyFrozen = (action, body) => topologyActions.includes(action) &&
  (action.startsWith("safety-") || !body?.installation || body.installation === "active");
const keyOf = (kind, id) => kind + ":" + id;
const allowed = record => record?.approval === "approved" &&
  (record.classification === "show" || record.classification === "supplemental");

function createSafety({db, fault}) {
  const many = (query, ...values) => db.prepare(query).all(...values);
  const one = (query, ...values) => db.prepare(query).get(...values);

  function migrate() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS safety_records (
        kind TEXT NOT NULL, target TEXT NOT NULL, classification TEXT NOT NULL
          CHECK(classification IN ('independent','supplemental','show','unknown')),
        approval TEXT NOT NULL CHECK(approval IN ('pending','approved')),
        version INTEGER NOT NULL, changed_at TEXT NOT NULL, actor TEXT NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(kind,target)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS safety_dependencies (
        id TEXT PRIMARY KEY NOT NULL, from_kind TEXT NOT NULL, from_target TEXT NOT NULL,
        to_kind TEXT NOT NULL, to_target TEXT NOT NULL, version INTEGER NOT NULL,
        source TEXT NOT NULL, changed_at TEXT NOT NULL, actor TEXT NOT NULL,
        UNIQUE(from_kind,from_target,to_kind,to_target)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS safety_outputs (
        id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL,
        universe INTEGER, destination TEXT NOT NULL CHECK(json_valid(destination)),
        source TEXT NOT NULL, changed_at TEXT NOT NULL, actor TEXT NOT NULL,
        UNIQUE(kind,target,destination)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS safety_documents (
        asset TEXT PRIMARY KEY NOT NULL REFERENCES assets, version INTEGER NOT NULL,
        changed_at TEXT NOT NULL, actor TEXT NOT NULL, data TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS safety_inspections (
        id TEXT PRIMARY KEY NOT NULL, asset TEXT NOT NULL REFERENCES assets,
        performed_on TEXT NOT NULL, recorded_at TEXT NOT NULL, actor TEXT NOT NULL, data TEXT NOT NULL
      ) STRICT;
    `);
  }

  function words(value, limit, required = false) {
    if (value != null && typeof value !== "string") throw fault("Ungültige Sicherheitsdokumentation.");
    const result = value?.trim() ?? "";
    if (result.length > limit || required && !result) throw fault("Prüfe die Pflichtfelder und Textlängen der Sicherheitsdokumentation.");
    return result;
  }

  function select(value, choices) {
    if (!choices.includes(value)) throw fault("Ungültige Auswahl in der Sicherheitsdokumentation.");
    return value;
  }

  function integer(value, min, max) {
    if (!Number.isInteger(value) || value < min || value > max) throw fault("Ungültige Adresse oder ungültiger Gerätewert.");
    return value;
  }

  function calendarDate(value, required = false) {
    const result = words(value, 10, required);
    if (!result) return "";
    const date = new Date(result + "T00:00:00.000Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== result) {
      throw fault("Ungültiges Prüfdatum.");
    }
    return result;
  }

  function subject(kind, value, create = false) {
    select(kind, subjects);
    const id = words(value, 64, true);
    const table = {asset: "assets", port: "ports", circuit: "plan_circuits"}[kind];
    if (table) {
      if (!one("SELECT id FROM " + table + " WHERE id=?", id)) throw fault("Das zu klassifizierende Objekt wurde nicht gefunden.", 404);
    } else {
      if (!/^[a-z0-9-]+$/i.test(id)) throw fault("Verwende eine interne Kennung mit Buchstaben, Ziffern und Bindestrichen.");
      if (!create && kind !== "logical" && !one("SELECT 1 FROM safety_records WHERE kind=? AND target=?", kind, id)) {
        throw fault("Erfasse zuerst die Klassifikation dieser Abhängigkeit.", 404);
      }
    }
    return id;
  }

  function checkVersion(stored, version) {
    if ((stored?.version ?? 0) !== version) throw fault("Der Sicherheitsdatensatz wurde inzwischen geändert. Lade ihn erneut.", 409);
  }

  function verifyPatch(value) {
    if (!value) return null;
    if (typeof value !== "object" || Array.isArray(value)) throw fault("Ungültige Patch-Dokumentation.");
    const start = integer(value.start, 1, 512);
    return {
      universe: integer(value.universe, 1, 63999),
      start,
      footprint: integer(value.footprint, 1, 513 - start),
      profile: words(value.profile, 160, true),
      mode: words(value.mode, 128, true)
    };
  }

  function verifyValues(value, footprint) {
    if (value == null) return {};
    if (typeof value !== "object" || Array.isArray(value)) throw fault("Ungültige geprüfte Gerätewerte.");
    return Object.fromEntries(Object.entries(value).map(([offset, level]) => {
      if (!/^[1-9]\d{0,2}$/.test(offset)) throw fault("Geprüfte Gerätewerte benötigen relative Kanalnummern.");
      return [integer(Number(offset), 1, footprint), integer(level, 0, 255)];
    }));
  }

  function classify(value, actor) {
    const {kind, classification, approval} = value;
    const id = subject(kind, value.target, true);
    select(classification, classifications);
    select(approval, ["pending", "approved"]);
    const previous = one("SELECT * FROM safety_records WHERE kind=? AND target=?", kind, id);
    checkVersion(previous, value.version);
    if (previous?.classification === "independent" && classification !== "independent") {
      throw fault("Diese unabhängige Anlage ist dauerhaft von der Showsteuerung getrennt.", 409);
    }
    if (classification === "unknown" && approval === "approved") throw fault("Eine unbekannte Zuordnung kann nicht freigegeben werden.");
    const showApproved = allowed({classification, approval});
    const patch = kind === "logical" ? verifyPatch(value.patch) : null;
    const verifiedValues = verifyValues(value.verifiedValues, patch?.footprint ?? 512);
    const emergencyAssignment = words(value.emergencyAssignment, 500);
    if (showApproved && classification === "supplemental" && kind === "logical" &&
        (!patch || Object.keys(verifiedValues).length !== patch.footprint || !emergencyAssignment)) {
      throw fault("Für zusätzliche Notfallbeleuchtung sind ein geprüfter Patch, Gerätewerte und die Notfallzuordnung erforderlich.");
    }
    if (value.blackMaster != null && typeof value.blackMaster !== "boolean") throw fault("Ungültige Freigabe für Blackout und Grand Master.");
    const data = {
      name: words(value.name, 120),
      source: words(value.source, 1000, true),
      responsible: words(value.responsible, 120, true),
      powerSupply: words(value.powerSupply, 1000, showApproved),
      independentSupply: words(value.independentSupply, 1000),
      blackMaster: showApproved && value.blackMaster === true,
      emergencyAssignment,
      patch,
      verifiedValues
    };
    const version = (previous?.version ?? 0) + 1;
    db.prepare(`INSERT INTO safety_records VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(kind,target) DO UPDATE SET classification=excluded.classification, approval=excluded.approval,
      version=excluded.version, changed_at=excluded.changed_at, actor=excluded.actor, data=excluded.data`)
      .run(kind, id, classification, approval, version, new Date().toISOString(), actor, JSON.stringify(data));
    return {kind, target: id, version};
  }

  function saveDependency(value, actor) {
    const {fromKind, toKind} = value;
    const from = subject(fromKind, value.from);
    const to = subject(toKind, value.to);
    if (fromKind === toKind && from === to) throw fault("Eine Abhängigkeit benötigt zwei verschiedene Objekte.");
    const source = words(value.source, 1000, true);
    const previous = one(`SELECT * FROM safety_dependencies
      WHERE from_kind=? AND from_target=? AND to_kind=? AND to_target=?`, fromKind, from, toKind, to);
    checkVersion(previous, value.version);
    const version = (previous?.version ?? 0) + 1;
    const id = previous?.id ?? randomUUID();
    db.prepare(`INSERT INTO safety_dependencies VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET version=excluded.version, source=excluded.source,
      changed_at=excluded.changed_at, actor=excluded.actor`)
      .run(id, fromKind, from, toKind, to, version, source, new Date().toISOString(), actor);
    return {id, version};
  }

  function removeDependency(value) {
    words(value.source, 1000, true);
    const id = words(value.id, 36, true);
    const previous = one("SELECT version FROM safety_dependencies WHERE id=?", id);
    if (!previous) throw fault("Die Abhängigkeit wurde nicht gefunden.", 404);
    checkVersion(previous, value.version);
    db.prepare("DELETE FROM safety_dependencies WHERE id=?").run(id);
    return {id};
  }

  function destinationOf(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw fault("Wähle einen physischen Ausgang.");
    const kind = select(value.kind, ["usb", "artnet", "sacn"]);
    if (kind === "usb") {
      const path = words(value.path, 256, true);
      if (isSerialPort(path, "win32")) return {kind, path: path.toUpperCase()};
      if (isSerialPort(path, "darwin")) return {kind, path};
      throw fault("Gib einen dokumentierten seriellen macOS- oder Windows-Port ein.");
    }
    const host = words(value.host, 15, true);
    const firstOctet = Number(host.split(".")[0]);
    if (!isIPv4(host) || firstOctet < 1 || firstOctet >= 224) throw fault("Gib die IPv4-Adresse eines einzelnen DMX-Empfängers ein.");
    const address = kind === "artnet" ? integer(value.address, 0, 32767) : integer(value.address, 1, 63999);
    return {kind, host, address};
  }

  function saveOutput(value, actor) {
    const {kind} = value;
    const target = subject(kind, value.target);
    const universe = value.universe == null ? null : integer(value.universe, 1, 63999);
    const destination = JSON.stringify(destinationOf(value.destination));
    const source = words(value.source, 1000, true);
    const id = randomUUID();
    const result = db.prepare("INSERT OR IGNORE INTO safety_outputs VALUES (?,?,?,?,?,?,?,?)")
      .run(id, kind, target, universe, destination, source, new Date().toISOString(), actor);
    if (!result.changes) throw fault("Dieser physische Ausgang ist bei diesem Objekt bereits dokumentiert.", 409);
    return {id};
  }

  function removeOutput(value) {
    words(value.source, 1000, true);
    const id = words(value.id, 36, true);
    if (!db.prepare("DELETE FROM safety_outputs WHERE id=?").run(id).changes) {
      throw fault("Die Ausgangszuordnung wurde nicht gefunden.", 404);
    }
    return {id};
  }

  function independentAsset(value) {
    const asset = subject("asset", value.asset);
    if (one("SELECT classification FROM safety_records WHERE kind='asset' AND target=?", asset)?.classification !== "independent") {
      throw fault("Klassifiziere das Objekt zuerst als unabhängige Sicherheitsanlage.");
    }
    return asset;
  }

  function saveDocument(value, actor) {
    const asset = independentAsset(value);
    const previous = one("SELECT * FROM safety_documents WHERE asset=?", asset);
    checkVersion(previous, value.version);
    const data = {};
    for (const [field, limit] of Object.entries({
      category: 120, circuit: 120, supply: 500, battery: 500, ratedDuration: 120, operation: 120,
      centralUnit: 120, references: 2000, faultReport: 2000, responsibleOffice: 120
    })) {
      data[field] = words(value[field], limit, field === "responsibleOffice" || field === "category");
    }
    const version = (previous?.version ?? 0) + 1;
    db.prepare(`INSERT INTO safety_documents VALUES (?,?,?,?,?)
      ON CONFLICT(asset) DO UPDATE SET version=excluded.version, changed_at=excluded.changed_at,
      actor=excluded.actor, data=excluded.data`)
      .run(asset, version, new Date().toISOString(), actor, JSON.stringify(data));
    return {asset, version};
  }

  function addInspection(value, actor) {
    const asset = independentAsset(value);
    const performedOn = calendarDate(value.performedOn, true);
    const recordedAt = new Date().toISOString();
    if (performedOn > recordedAt.slice(0, 10)) throw fault("Erfasse nur bereits durchgeführte Prüfungen.");
    const nextOn = calendarDate(value.nextOn);
    if (nextOn && nextOn < performedOn) throw fault("Der nächste Termin liegt vor dem Prüftag.");
    const data = {
      type: select(value.type, ["function", "duration", "maintenance", "other"]),
      outcome: select(value.outcome, ["passed", "defects", "failed", "undetermined"]),
      examiner: words(value.examiner, 120, true),
      measured: words(value.measured, 1500),
      defects: words(value.defects, 1500, value.outcome === "failed" || value.outcome === "defects"),
      measures: words(value.measures, 1500),
      nextOn,
      reference: words(value.reference, 1500)
    };
    const id = randomUUID();
    db.prepare("INSERT INTO safety_inspections VALUES (?,?,?,?,?,?)")
      .run(id, asset, performedOn, recordedAt, actor, JSON.stringify(data));
    return {id, asset};
  }

  const unpack = ({data, ...row}) => ({...row, ...JSON.parse(data)});
  const outputs = () => many("SELECT * FROM safety_outputs ORDER BY id")
    .map(row => ({...row, destination: JSON.parse(row.destination)}));

  function graph(excludedLogical) {
    const records = new Map(many("SELECT * FROM safety_records").map(row => [keyOf(row.kind, row.target), unpack(row)]));
    const edges = new Map();
    function link(left, right) {
      if (!edges.has(left)) edges.set(left, new Set());
      if (!edges.has(right)) edges.set(right, new Set());
      edges.get(left).add(right);
      edges.get(right).add(left);
    }
    const dependencies = many("SELECT * FROM safety_dependencies ORDER BY id");
    const links = many(`SELECT l.logical, l.asset, l.profile, l.mode, a.data AS asset_data
      FROM links l JOIN assets a ON a.id=l.asset WHERE l.installation='active'`)
      .filter(row => row.logical !== excludedLogical);
    const logicalDependencies = new Set();
    for (const row of dependencies) {
      link(keyOf(row.from_kind, row.from_target), keyOf(row.to_kind, row.to_target));
      if (row.from_kind === "logical") logicalDependencies.add(row.from_target);
      if (row.to_kind === "logical") logicalDependencies.add(row.to_target);
    }
    for (const row of links) link(keyOf("logical", row.logical), keyOf("asset", row.asset));
    for (const row of many("SELECT circuit,asset FROM plan_loads WHERE installation='active'")) {
      link(keyOf("circuit", row.circuit), keyOf("asset", row.asset));
    }
    for (const row of many(`SELECT c.cable, c.end_a, c.end_b, ce.cable_a, ce.cable_b FROM cables c
        LEFT JOIN connection_ends ce USING(installation,cable) JOIN ports p ON c.end_a=p.id
        WHERE c.installation='active' AND p.signal IN ('DMX','Strom','Netzwerk','USB')`)) {
      for (const id of [row.end_a, row.end_b, row.cable_a, row.cable_b].filter(Boolean)) {
        link(keyOf("port", id), keyOf("asset", row.cable));
      }
    }
    for (const row of many("SELECT id,asset FROM ports")) {
      const key = keyOf("port", row.id);
      if (records.has(key) || edges.has(key)) link(key, keyOf("asset", row.asset));
    }
    const cache = new Map();
    function component(key) {
      if (cache.has(key)) return cache.get(key);
      const members = new Set([key]);
      let independent = false;
      let blocked = false;
      for (const entry of members) {
        const record = records.get(entry);
        independent ||= record?.classification === "independent";
        blocked ||= !allowed(record);
        for (const neighbor of edges.get(entry) ?? []) members.add(neighbor);
      }
      const result = {members, independent, blocked};
      for (const entry of members) cache.set(entry, result);
      return result;
    }
    return {records, component, dependencies, links, logicalDependencies};
  }

  function assertAssignment(logical, asset, profile, mode) {
    const {records, component} = graph(logical);
    const logicalKey = keyOf("logical", logical);
    const physicalKey = keyOf("asset", asset);
    const logicalState = component(logicalKey);
    const physicalState = component(physicalKey);
    if (logicalState.independent || physicalState.independent) {
      throw fault("Eine unabhängige Sicherheitsanlage oder ihr Versorgungsweg ist für die Showsteuerung gesperrt.", 409);
    }
    if (logicalState.blocked || physicalState.blocked) {
      throw fault("Für das logische Gerät, Inventargerät oder einen verbundenen Pfad fehlt die dokumentierte Showfreigabe.", 409);
    }
    const logicalRecord = records.get(logicalKey);
    if (logicalRecord.patch && (logicalRecord.patch.profile !== profile || logicalRecord.patch.mode !== mode)) {
      throw fault("Profilrevision und DMX-Modus stimmen nicht mit der geprüften Zuordnung überein.", 409);
    }
  }

  function outputRestrictions() {
    const {records, component, links, logicalDependencies} = graph();
    const bindings = outputs();
    const bound = new Set(bindings.map(row => keyOf(row.kind, row.target)));
    const linked = new Map(links.map(row => [row.logical, row]));
    const ids = new Set([...links.map(row => row.logical), ...logicalDependencies]);
    for (const row of records.values()) if (row.kind === "logical") ids.add(row.target);
    for (const row of bindings) if (row.kind === "logical") ids.add(row.target);

    const blockedLogicals = new Set();
    const blockedUniverses = new Set();
    const blockedDestinations = new Map();
    const unresolvedPaths = [];
    const logicals = [];
    for (const id of ids) {
      const key = keyOf("logical", id);
      const record = records.get(key);
      const association = linked.get(id);
      const physical = association ? keyOf("asset", association.asset) : null;
      const assetData = association ? JSON.parse(association.asset_data) : null;
      const assetMatches = !assetData || assetData.profile === association.profile && assetData.mode === association.mode;
      const patchMatches = !record?.patch || !association ||
        record.patch.profile === association.profile && record.patch.mode === association.mode;
      const approved = !component(key).blocked && patchMatches && assetMatches;
      const supplementalPhysical = physical && records.get(physical)?.classification === "supplemental";
      if (record) {
        const classification = component(key).independent ? "independent" : record.classification;
        logicals.push({...record, id, classification, approved: approved &&
          (classification !== "supplemental" || Boolean(supplementalPhysical))});
      }
      if (approved) continue;
      blockedLogicals.add(id);
      if ((association || logicalDependencies.has(id)) && !bound.has(key) && !bound.has(physical)) unresolvedPaths.push(id);
    }
    for (const row of bindings) {
      if (!component(keyOf(row.kind, row.target)).blocked &&
          !(row.kind === "logical" && blockedLogicals.has(row.target)) &&
          !(row.kind === "asset" && links.some(link => link.asset === row.target && blockedLogicals.has(link.logical)))) continue;
      if (row.universe !== null) blockedUniverses.add(row.universe);
      blockedDestinations.set(JSON.stringify(row.destination), row.destination);
    }
    return {blockedLogicals: [...blockedLogicals], blockedUniverses: [...blockedUniverses],
      blockedDestinations: [...blockedDestinations.values()], unresolvedPaths, logicals};
  }

  function snapshot() {
    const boundary = graph();
    const mark = (kind, id) => {
      const key = keyOf(kind, id);
      const record = boundary.records.get(key);
      const {independent, blocked} = boundary.component(key);
      return {classification: independent ? "independent" : record?.classification ?? "unknown", blocked};
    };
    return {mark, data: {
      records: [...boundary.records.values()].map(row => ({...row, effective: mark(row.kind, row.target)})),
      dependencies: boundary.dependencies,
      outputs: outputs(),
      documents: many("SELECT * FROM safety_documents ORDER BY asset").map(unpack),
      inspections: many("SELECT * FROM safety_inspections ORDER BY performed_on DESC, recorded_at DESC").map(unpack)
    }};
  }

  const writes = {
    "safety-classify": classify,
    "safety-dependency-save": saveDependency,
    "safety-dependency-remove": removeDependency,
    "safety-output-save": saveOutput,
    "safety-output-remove": removeOutput,
    "safety-document-save": saveDocument,
    "safety-inspection-add": addInspection
  };
  return {migrate, writes, assertAssignment, outputRestrictions, snapshot};
}

module.exports = {createSafety, safetyCodes, topologyFrozen};
