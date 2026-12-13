"use strict";

const {randomUUID} = require("node:crypto");
const {readFile, mkdir, rename, rm, writeFile} = require("node:fs/promises");
const {homedir} = require("node:os");
const {dirname, join, resolve} = require("node:path");

const backupFormat = "pgb-light-local-knowledge";
const fileLimit = 8 * 1024 * 1024;
const scopeFields = ["manufacturer", "model", "firmware", "mode"];
const scopeLabels = ["Hersteller", "Exaktes Modell", "Firmware", "DMX-Modus"];
const kinds = ["correction", "profile", "document", "alias", "solution"];
const statuses = ["draft", "active", "rejected", "withdrawn", "archived"];
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const stores = new Map();

class KnowledgeError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function field(value, maxLength, label, required = false) {
  const text = value ?? "";
  if (typeof text !== "string" || (required && !text.trim()) || /\u0000/.test(text)) {
    throw new KnowledgeError(400, `${label} fehlt oder ist ungültig.`);
  }
  if (text.length > maxLength) throw new KnowledgeError(413, `${label} ist zu lang.`);
  return text.trim();
}

function normalize(value) {
  return value.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
}

function readScope(input, required = false) {
  return Object.fromEntries(scopeFields.map((key, index) => [key, field(input?.[key], 160, scopeLabels[index], required)]));
}

function scopeKey(scope) {
  const parts = scopeFields.map(key => normalize(scope[key]));
  return parts.every(Boolean) ? JSON.stringify(parts) : "";
}

function sourceDetails(source) {
  const checksum = field(source?.checksum, 64, "Prüfsumme").toLowerCase();
  if (checksum && !/^[a-f0-9]{64}$/.test(checksum)) throw new KnowledgeError(400, "Die Prüfsumme muss ein SHA-256-Wert sein.");
  return {
    name: field(source?.name, 240, "Quellennachweis"),
    id: field(source?.id, 2000, "Quellen-ID oder Link"),
    page: field(source?.page, 80, "Seite"),
    table: field(source?.table, 160, "Tabellenbereich"),
    checksum
  };
}

function references(values) {
  if (!Array.isArray(values) || values.length > 20) throw new KnowledgeError(400, "Profilreferenzen sind ungültig.");
  return values.map(value => ({
    id: field(value?.id, 180, "Profil-ID", true),
    version: field(Number.isSafeInteger(value?.version) ? String(value.version) : value?.version, 80, "Profilversion", true)
  }));
}

function recordContent(value) {
  if (!kinds.includes(value?.kind)) throw new KnowledgeError(400, "Wähle die Art des Wissenseintrags.");
  const name = field(value.name, 180, "Titel", true);
  return {
    kind: value.kind, name, topic: field(value.topic, 180, "Fachlicher Schlüssel") || name,
    text: field(value.text, 16_000, "Bestätigte Angabe", true),
    scope: readScope(value.scope), source: sourceDetails(value.source),
    group: field(value.group, 160, "Funktionsgruppe"),
    original: field(value.original, 6000, "Originalwert"),
    proposal: field(value.proposal, 6000, "KI-Vorschlag"),
    reason: field(value.reason, 2000, "Begründung"),
    author: field(value.author, 160, "Bearbeitet von", true),
    modelVersion: field(value.modelVersion, 180, "Lokale Modellversion"),
    profileRefs: references(value.profileRefs ?? [])
  };
}

function verifyApproval(content) {
  readScope(content.scope, true);
  field(content.source.name, 240, "Quellennachweis", true);
  field(content.reason, 2000, "Begründung", true);
  if (content.kind === "profile" && !content.profileRefs.length) {
    throw new KnowledgeError(400, "Ein bestätigtes Profil benötigt eine Profil-ID und eine Version.");
  }
}

function latestActive(versions) {
  const latest = latestRelease(versions);
  return latest?.status === "active" ? latest : null;
}

function latestRelease(versions) {
  return versions.findLast(version => ["active", "withdrawn", "archived"].includes(version.status));
}

function latestRevision(versions) {
  return versions.at(-1);
}

function matchingProfile(records, content) {
  const key = scopeKey(content.scope);
  const {id} = content.profileRefs[0];
  return records.find(record => record.versions.some(version =>
    version.kind === "profile" && version.profileRefs[0]?.id === id && scopeKey(version.scope) === key));
}

function now() {
  return new Date().toISOString();
}

function empty() {
  return {format: backupFormat, schema: 1, records: [], indexedAt: "", indexCheck: ""};
}

function invalidBackup() {
  return new KnowledgeError(400, "Die Datei ist keine gültige PGB-Light-Wissenssicherung.");
}

function date(value, required = true) {
  if (!value && !required) return "";
  if (typeof value !== "string" || !timePattern.test(value) || !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value) throw invalidBackup();
  return value;
}

function appendVersion(record, content, status, actor, previousVersion = null, note = "") {
  record.versions.push({
    ...content, id: record.id, version: record.versions.length + 1,
    status, date: now(), actor, previousVersion, note
  });
}

function checkedBackup(input) {
  if (input?.format !== backupFormat || input.schema !== 1 || !Array.isArray(input.records) || input.records.length > 1500) {
    throw invalidBackup();
  }
  const ids = new Set();
  const records = input.records.map(record => {
    if (typeof record?.id !== "string" || !idPattern.test(record.id) || ids.has(record.id) ||
      !Array.isArray(record.versions) || !record.versions.length || record.versions.length > 500) throw invalidBackup();
    ids.add(record.id);
    const versions = record.versions.map((value, index) => {
      if (value?.id !== record.id || value.version !== index + 1 || !statuses.includes(value.status) ||
        (value.previousVersion !== null && (!Number.isInteger(value.previousVersion) || value.previousVersion < 1 ||
          value.previousVersion > index))) throw invalidBackup();
      const content = recordContent(value);
      if (value.status === "active") verifyApproval(content);
      if (!index && !["draft", "active"].includes(value.status)) throw invalidBackup();
      if (index && value.status !== "draft" && !value.previousVersion) throw invalidBackup();
      return {
        ...content, id: record.id, version: value.version, status: value.status, date: date(value.date),
        actor: field(value.actor, 160, "Geprüft von", true), previousVersion: value.previousVersion,
        note: field(value.note, 2000, "Prüfvermerk")
      };
    });
    return {id: record.id, versions};
  });
  return {...empty(), records, indexedAt: date(input.indexedAt, false), indexCheck: date(input.indexCheck, false)};
}

function buildIndex(state) {
  const index = new Map();
  for (const record of state.records) {
    const entry = latestActive(record.versions);
    if (!entry) continue;
    const key = scopeKey(entry.scope);
    if (!index.has(key)) index.set(key, new Map());
    const topics = index.get(key);
    const topic = normalize(entry.topic);
    if (!topics.has(topic)) topics.set(topic, []);
    topics.get(topic).push(entry);
  }
  return index;
}

function isConflict(entries) {
  return new Set(entries.map(entry => entry.text.trim())).size > 1;
}

const synonymGroups = [
  ["dimmer", "helligkeit", "intensität", "intensity"],
  ["strobe", "stroboskop", "blitz"],
  ["shutter", "verschluss", "blende"],
  ["pan", "schwenken", "schwenk"],
  ["tilt", "neigen", "neigung"],
  ["colour", "color", "farbe", "farbrad"],
  ["gobo", "muster", "goborad"],
  ["focus", "fokus", "schärfe"]
];

function words(value) {
  return normalize(value).match(/[\p{L}\p{N}]+/gu) || [];
}

function knownAliases(index, scope) {
  if (!scope) return [];
  return [...(index.get(scope)?.values() || [])]
    .filter(entries => !isConflict(entries))
    .flatMap(entries => entries.filter(entry => entry.kind === "alias").map(entry =>
      [entry.topic, ...entry.text.split(/[,;\n]+/)].map(normalize).filter(term => words(term).length === 1)));
}

function searchTerms(search, index, key) {
  const groups = [...synonymGroups, ...knownAliases(index, key)];
  return [...new Set(words(search))].map(term => new Set([term, ...groups.filter(terms => terms.includes(term)).flat()]));
}

function searchMatches(entry, terms) {
  if (!terms.length) return 0;
  const details = new Set(words([entry.name, entry.topic, entry.text, entry.group, entry.source.name,
    ...Object.values(entry.scope)].join(" ")));
  return terms.filter(group => [...group].some(term => details.has(term))).length;
}

function list(state, index, input) {
  const filters = readScope(input);
  const source = normalize(field(input?.source, 240, "Quelle"));
  const group = normalize(field(input?.group, 160, "Funktionsgruppe"));
  const search = field(input?.search, 240, "Suchtext");
  const status = field(input?.status, 20, "Prüfstatus");
  if (status && !statuses.includes(status)) throw new KnowledgeError(400, "Der Prüfstatus ist ungültig.");
  const lookup = searchTerms(search, index, scopeKey(filters));
  const counts = {active: 0, profiles: 0, corrections: 0, documents: 0, draft: 0, withdrawn: 0, conflicts: 0};
  const activeEntries = [];
  const conflictingIds = new Set();
  for (const topics of index.values()) {
    for (const entries of topics.values()) {
      if (!isConflict(entries)) continue;
      counts.conflicts++;
      for (const entry of entries) conflictingIds.add(entry.id);
    }
  }
  const records = [];
  for (const record of state.records) {
    const draft = latestRevision(record.versions);
    const active = latestActive(record.versions);
    if (active) {
      counts.active++;
      if (active.kind === "profile") counts.profiles++;
      if (active.kind === "correction") counts.corrections++;
      if (active.kind === "document") counts.documents++;
      activeEntries.push(active);
    }
    if (draft.status === "draft") counts.draft++;
    if (latestRelease(record.versions)?.status === "withdrawn") counts.withdrawn++;
    const visible = [draft, active].filter(Boolean).some(entry => {
      if (!scopeFields.every(key => !filters[key] || normalize(entry.scope[key]) === normalize(filters[key])) ||
        (source && !normalize(entry.source.name + " " + entry.source.id).includes(source)) ||
        (group && normalize(entry.group) !== group) || (status && status !== entry.status)) return false;
      return searchMatches(entry, lookup) === lookup.length;
    });
    if (visible) records.push({...record, activeVersion: active?.version ?? null, conflict: conflictingIds.has(record.id)});
  }
  const indexedSources = [...new Set(activeEntries.filter(entry => !conflictingIds.has(entry.id))
    .sort((a, b) => b.date.localeCompare(a.date)).map(entry => entry.source.name))].slice(0, 5);
  return {
    records: records.sort((a, b) => latestRevision(b.versions).date.localeCompare(latestRevision(a.versions).date)),
    counts, indexedSources, indexedAt: state.indexedAt, indexCheck: state.indexCheck
  };
}

function createLocalKnowledge({file}) {
  let state;
  let index;
  let queue = Promise.resolve();

  async function load() {
    if (state) return;
    let data;
    try {
      const raw = await readFile(file);
      if (raw.length > fileLimit) throw invalidBackup();
      data = checkedBackup(JSON.parse(raw.toString("utf8")));
    } catch (error) {
      if (error.code !== "ENOENT") throw new KnowledgeError(500, "Die lokale Wissensdatei konnte nicht gelesen werden.");
      data = empty();
    }
    state = data;
    index = buildIndex(state);
  }

  function work(operation) {
    const action = queue.then(async () => {
      await load();
      return operation();
    });
    queue = action.catch(() => {});
    return action;
  }

  async function persist(next, {reindex = true, checked = false} = {}) {
    if (reindex) next.indexedAt = now();
    if (!checked) next.indexCheck = "";
    const bytes = Buffer.from(JSON.stringify(next));
    if (bytes.length > fileLimit || next.records.length > 1500 || next.records.some(record => record.versions.length > 500)) {
      throw new KnowledgeError(413, "Die lokale Wissenssicherung hat das Größenlimit erreicht.");
    }
    const tmp = file + "." + randomUUID() + ".tmp";
    try {
      await mkdir(dirname(file), {recursive: true, mode: 0o700});
      await writeFile(tmp, bytes, {flag: "wx", mode: 0o600, flush: true});
      await rename(tmp, file);
    } catch {
      await rm(tmp, {force: true}).catch(() => {});
      throw new KnowledgeError(500, "Die lokale Wissensdatei konnte nicht gespeichert werden.");
    }
    state = next;
    if (reindex) index = buildIndex(next);
  }

  function existing(data, id, expectedVersion) {
    const record = data.records.find(record => record.id === id);
    if (!record) throw new KnowledgeError(404, "Der Wissenseintrag wurde nicht gefunden.");
    if (expectedVersion !== record.versions.length) {
      throw new KnowledgeError(409, "Der Wissenseintrag wurde inzwischen geändert. Lade die Historie erneut.");
    }
    return record;
  }

  return {
    list: filters => work(() => structuredClone(list(state, index, filters))),
    retrieve: (scope, {query = ""} = {}) => work(() => {
      const key = scopeKey(readScope(scope));
      const topics = index.get(key);
      const terms = searchTerms(field(query, 4000, "Suchtext"), index, key);
      const matches = [];
      const conflicts = [];
      for (const entries of topics?.values() || []) {
        if (isConflict(entries)) {
          conflicts.push({topic: entries[0].topic, sources: entries.map(entry => ({id: entry.id, version: entry.version, source: entry.source}))});
        } else {
          matches.push(entries.reduce((latest, entry) => entry.date >= latest.date ? entry : latest));
        }
      }
      const ranked = matches.map(entry => ({entry, score: searchMatches(entry, terms)}))
        .sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date));
      return structuredClone({matches: ranked.map(result => result.entry), conflicts});
    }),
    save: input => work(async () => {
      const content = recordContent(input);
      const approved = input.confirmed === true;
      if (approved) verifyApproval(content);
      const next = structuredClone(state);
      let record;
      if (input.id) {
        record = existing(next, input.id, input.expectedVersion);
        if ((latestRevision(record.versions).kind === "profile") !== (content.kind === "profile")) {
          throw new KnowledgeError(409, "Die Zuordnung eines Wissenseintrags zu einem Geräteprofil kann nicht geändert werden.");
        }
      } else if (approved && content.kind === "profile") {
        record = matchingProfile(next.records, content);
        const active = record && latestActive(record.versions);
        if (active && JSON.stringify(recordContent(active)) === JSON.stringify(content)) {
          return {id: record.id, version: active.version};
        }
        if (record?.versions.some(version => version.status === "active" &&
          version.profileRefs[0]?.version === content.profileRefs[0].version && version.text !== content.text)) {
          throw new KnowledgeError(409, "Diese Profilversion ist bereits mit einer abweichenden Kanalbelegung dokumentiert.");
        }
      }
      if (!record) {
        record = {id: randomUUID(), versions: []};
        next.records.push(record);
      }
      appendVersion(record, content, approved ? "active" : "draft", content.author, record.versions.length || null);
      await persist(next, {reindex: approved});
      return {id: record.id, version: record.versions.length};
    }),
    review: input => work(async () => {
      const actor = field(input?.actor, 160, "Geprüft von", true);
      const note = field(input?.note, 2000, "Prüfvermerk");
      if (input?.confirmed !== true) throw new KnowledgeError(400, "Bestätige die Änderung an der Lernhistorie ausdrücklich.");
      const next = structuredClone(state);
      const record = existing(next, input.id, input.expectedVersion);
      const latest = latestRevision(record.versions);
      const active = latestActive(record.versions);
      let target = latest;
      let status;
      switch (input.action) {
        case "approve":
        case "reject":
          if (latest.status !== "draft") throw new KnowledgeError(409, "Diese Aktion ist nur für einen offenen Entwurf verfügbar.");
          status = input.action === "approve" ? "active" : "rejected";
          break;
        case "withdraw":
          if (!active) throw new KnowledgeError(409, "Es gibt keine aktive Freigabe zur Rücknahme.");
          target = active;
          status = "withdrawn";
          break;
        case "archive":
          if (latest.status === "archived") throw new KnowledgeError(409, "Der Eintrag ist bereits archiviert.");
          status = "archived";
          break;
        case "rollback":
          target = record.versions.find(version => version.status === "active" && version.version === input.version);
          if (!target || target.version === active?.version) throw new KnowledgeError(409, "Wähle eine frühere freigegebene Version.");
          status = "active";
          break;
        default:
          throw new KnowledgeError(400, "Die Aktion in der Lernhistorie ist ungültig.");
      }
      const content = recordContent(target);
      if (status === "active") verifyApproval(content);
      appendVersion(record, content, status, actor, target.version, note);
      await persist(next, {reindex: status !== "rejected"});
      return {id: record.id, version: record.versions.length};
    }),
    export: () => work(() => structuredClone(state)),
    import: input => work(async () => {
      if (input?.confirmed !== true) throw new KnowledgeError(400, "Bestätige die Wiederherstellung der Wissenssicherung.");
      const incoming = checkedBackup(input.backup);
      const next = structuredClone(state);
      const records = new Map(next.records.map(record => [record.id, record]));
      let imported = 0;
      for (const record of incoming.records) {
        const previous = records.get(record.id);
        if (!previous) {
          next.records.push(record);
          imported++;
          continue;
        }
        const overlap = Math.min(previous.versions.length, record.versions.length);
        for (let index = 0; index < overlap; index++) {
          if (JSON.stringify(previous.versions[index]) !== JSON.stringify(record.versions[index])) {
            throw new KnowledgeError(409, "Die Sicherung enthält eine abweichende Historie derselben ID.");
          }
        }
        if (record.versions.length > previous.versions.length) {
          previous.versions = record.versions;
          imported++;
        }
      }
      if (imported) await persist(next);
      return {imported};
    }),
    rebuild: () => work(async () => {
      const next = checkedBackup(state);
      next.indexCheck = now();
      await persist(next, {checked: true});
      return {indexedAt: next.indexedAt, indexCheck: next.indexCheck};
    })
  };
}

function getLocalKnowledge(file = process.env.LICHTREGIE_KNOWLEDGE_FILE || join(homedir(), ".lichtregie", "local-knowledge.json")) {
  const path = resolve(file);
  if (!stores.has(path)) stores.set(path, createLocalKnowledge({file: path}));
  return stores.get(path);
}

module.exports = {createLocalKnowledge, getLocalKnowledge, fileLimit};
