"use strict";

const available = ["active", "storage", "reserve"];
const maintainable = ["device", "cable", "case"];
const inspectionKinds = ["visual", "functional", "electrical", "cable", "dmx", "battery"];
const workKinds = ["cleaning", "maintenance", "repair", "replacement", "retirement"];
const currencies = ["EUR", "CHF", "USD", "GBP"];
const transitions = {
  proposed: ["review", "rejected"], review: ["approval", "rejected"], approval: ["approved", "rejected"],
  approved: ["ordered", "rejected"], ordered: ["delivered"], delivered: ["inventoried"], inventoried: ["installed"]
};

function createOperations({db, reserveId, getAsset, fault}) {
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const today = () => {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  };
  const now = () => new Date().toISOString();
  const reject = message => { throw fault(message, 409); };

  function migrate() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ops_maintenance (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids, asset TEXT NOT NULL REFERENCES assets,
        kind TEXT NOT NULL, performed TEXT NOT NULL, person TEXT NOT NULL, responsible TEXT NOT NULL,
        result TEXT NOT NULL, notes TEXT NOT NULL, measurements TEXT NOT NULL, defects TEXT NOT NULL,
        action_taken TEXT NOT NULL, evidence TEXT NOT NULL, next_due TEXT,
        blocked INTEGER NOT NULL CHECK(blocked IN (0,1)), previous_status TEXT NOT NULL,
        new_status TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL,
        related TEXT REFERENCES ops_maintenance
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ops_maintenance_asset ON ops_maintenance(asset, kind, performed);
      CREATE TABLE IF NOT EXISTS ops_loans (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids, revision INTEGER NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('planned','out','returned','cancelled')),
        borrower TEXT NOT NULL, purpose TEXT NOT NULL, planned_start TEXT NOT NULL, planned_end TEXT NOT NULL,
        checked_out TEXT, checked_in TEXT, handover_by TEXT NOT NULL, returned_by TEXT NOT NULL,
        handover_evidence TEXT NOT NULL, return_evidence TEXT NOT NULL, cancel_reason TEXT NOT NULL,
        created_by TEXT NOT NULL, created_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ops_loan_items (
        loan TEXT NOT NULL REFERENCES ops_loans, asset TEXT NOT NULL REFERENCES assets, is_root INTEGER NOT NULL,
        previous_status TEXT, checkout_version INTEGER, handover_condition TEXT NOT NULL,
        return_condition TEXT NOT NULL, return_status TEXT, PRIMARY KEY(loan, asset)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ops_loan_asset ON ops_loan_items(asset, loan);
      CREATE TABLE IF NOT EXISTS ops_procurement (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids, revision INTEGER NOT NULL, status TEXT NOT NULL,
        title TEXT NOT NULL, quantity INTEGER NOT NULL, currency TEXT NOT NULL, budget_year INTEGER NOT NULL,
        estimate_cents INTEGER, estimate_date TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
        details TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ops_procurement_assets (
        request TEXT NOT NULL REFERENCES ops_procurement, asset TEXT NOT NULL UNIQUE REFERENCES assets,
        PRIMARY KEY(request, asset)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ops_procurement_events (
        request TEXT NOT NULL REFERENCES ops_procurement, revision INTEGER NOT NULL, action TEXT NOT NULL,
        actor TEXT NOT NULL, at TEXT NOT NULL, details TEXT NOT NULL, PRIMARY KEY(request, revision)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS ops_budgets (
        year INTEGER NOT NULL, currency TEXT NOT NULL, cents INTEGER NOT NULL,
        note TEXT NOT NULL, revision INTEGER NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL,
        PRIMARY KEY(year, currency)
      ) STRICT;
      CREATE TRIGGER IF NOT EXISTS ops_hold_loaned_asset
      BEFORE UPDATE ON assets
      WHEN EXISTS (SELECT 1 FROM ops_loan_items i JOIN ops_loans l ON l.id=i.loan
        WHERE i.asset=OLD.id AND l.status='out')
      BEGIN
        SELECT RAISE(ABORT, 'Aktive Ausleihe');
      END;
      CREATE TRIGGER IF NOT EXISTS ops_hold_loaned_container_update
      BEFORE UPDATE OF place ON assets
      WHEN NEW.place IS NOT OLD.place AND EXISTS (SELECT 1 FROM ops_loan_items i JOIN ops_loans l ON l.id=i.loan
        WHERE i.asset=NEW.place AND l.status='out')
      BEGIN
        SELECT RAISE(ABORT, 'Aktive Ausleihe');
      END;
      CREATE TRIGGER IF NOT EXISTS ops_hold_loaned_container_insert
      BEFORE INSERT ON assets
      WHEN EXISTS (SELECT 1 FROM ops_loan_items i JOIN ops_loans l ON l.id=i.loan
        WHERE i.asset=NEW.place AND l.status='out')
      BEGIN
        SELECT RAISE(ABORT, 'Aktive Ausleihe');
      END;
    `);
  }

  function words(value, label, {required = false, max = 500} = {}) {
    if (value != null && typeof value !== "string") throw fault(`${label} muss ein Text sein.`);
    const result = value?.trim() ?? "";
    if (required && !result) throw fault(`${label} ist erforderlich.`);
    if (result.length > max) throw fault(`${label} darf höchstens ${max} Zeichen umfassen.`);
    return result;
  }

  function choice(value, options, label) {
    if (!options.includes(value)) throw fault(`${label} ist ungültig.`);
    return value;
  }

  function date(value, label, {optional = false, past = false} = {}) {
    if (optional && (value == null || value === "")) return null;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01"
      || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
      throw fault(`${label} ist kein gültiges Datum.`);
    }
    if (past && value > today()) throw fault(`${label} darf nicht in der Zukunft liegen.`);
    return value;
  }

  function integer(value, label, min, max) {
    if (!Number.isSafeInteger(value) || value < min || value > max) throw fault(`${label} ist ungültig.`);
    return value;
  }

  function amount(value, label, optional = false) {
    if (optional && (value == null || value === "")) return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1000000000
      || Math.abs(value * 100 - Math.round(value * 100)) > 1e-5) {
      throw fault(`${label} muss einen gültigen Betrag mit höchstens zwei Nachkommastellen enthalten.`);
    }
    return Math.round(value * 100);
  }

  function key(value, label = "Objekt") {
    if (typeof value !== "string" || !/^[A-HJ-NP-Z2-9]{16}$/.test(value)) throw fault(`${label} ist ungültig.`);
    return value;
  }

  function identifierList(value, label) {
    if (!Array.isArray(value) || !value.length || value.length > 300) throw fault(`${label} muss 1 bis 300 Einträge enthalten.`);
    const result = value.map(id => key(id, label));
    if (new Set(result).size !== result.length) throw fault(`${label} enthält doppelte Objekte.`);
    return result;
  }

  function revision(row, value) {
    if (row.revision !== value) reject("Der Vorgang wurde inzwischen geändert. Lade die Daten erneut.");
  }

  function assetFor(value, version) {
    const asset = getAsset(key(value));
    if (asset.version !== version) reject("Der Bestand wurde inzwischen geändert. Lade die Inventardaten erneut.");
    return asset;
  }

  function rowFor(table, value, label) {
    const row = one(`SELECT * FROM ${table} WHERE id=?`, key(value, label));
    if (!row) throw fault(`${label} wurde nicht gefunden.`, 404);
    return row;
  }

  function loanInProgress(assetId) {
    return one(`SELECT 1 FROM ops_loan_items i JOIN ops_loans l ON l.id=i.loan WHERE i.asset=? AND l.status='out'`, assetId);
  }

  function assertAssetPlace(place) {
    if (place && loanInProgress(place)) reject("Der Behälter ist ausgeliehen. Änderungen sind nach der Rückgabe möglich.");
  }

  function assertAssetCreate(status, place) {
    if (status === "loan") reject("Verwende für die Ausgabe die Ausleihverwaltung.");
    assertAssetPlace(place);
  }

  function blockedByTest(assetId) {
    return one(`SELECT rowid, * FROM ops_maintenance WHERE asset=? AND (blocked=1 OR kind='release') ORDER BY rowid DESC LIMIT 1`, assetId);
  }

  function assertAssetEdit(asset, nextStatus, nextPlace = asset.place) {
    if (loanInProgress(asset.id)) reject("Der Zustand und Bestand eines ausgeliehenen Objekts kann erst bei Rückgabe geändert werden.");
    if (nextPlace !== asset.place) assertAssetPlace(nextPlace);
    if (asset.status !== "loan" && nextStatus === "loan") reject("Verwende für die Ausgabe die Ausleihverwaltung.");
    if (maintainable.includes(asset.kind) && available.includes(nextStatus) &&
      (["maintenance", "repair", "defective", "blocked"].includes(asset.status) || blockedByTest(asset.id)?.blocked)) {
      reject("Eine dokumentierte Prüfsperre muss in der Wartungsverwaltung freigegeben werden.");
    }
  }

  function assertAssetUse(asset) {
    if (!available.includes(asset.status) || loanInProgress(asset.id) || blockedByTest(asset.id)?.blocked) {
      reject("Das Objekt ist für diese Installation nicht verfügbar.");
    }
  }

  function activeUse(asset) {
    return one(`SELECT 1 FROM links WHERE installation='active' AND asset=? UNION ALL
      SELECT 1 FROM cables WHERE installation='active' AND (cable=? OR end_a IN (SELECT id FROM ports WHERE asset=?)
      OR end_b IN (SELECT id FROM ports WHERE asset=?)) LIMIT 1`, asset, asset, asset, asset);
  }

  const assetStatus = (asset, status) => run("UPDATE assets SET status=?, version=version+1 WHERE id=?", status, asset.id);

  function recordMaintenance(value, actor) {
    const asset = assetFor(value.asset, value.version);
    if (!maintainable.includes(asset.kind) || ["archived", "loan"].includes(asset.status) || loanInProgress(asset.id)) {
      reject("Für dieses Objekt ist derzeit kein Wartungseintrag möglich.");
    }
    const kind = choice(value.kind, [...inspectionKinds, ...workKinds], "Art des Vorgangs");
    const inspection = inspectionKinds.includes(kind);
    const result = choice(value.result, inspection ? ["pass", "fail", "open"] : ["done", "fail", "open"], "Ergebnis");
    const performed = date(value.performed, "Termin", {past: true});
    const person = words(value.person, "Ausführende Person", {required: true, max: 100});
    const responsible = words(value.responsible, "Verantwortliche Person", {max: 100});
    const notes = words(value.notes, "Dokumentation", {required: true, max: 4000});
    const measurements = words(value.measurements, "Messwerte", {max: 2000});
    const defects = words(value.defects, "Mängel", {required: result === "fail", max: 2000});
    const action = words(value.actionTaken, "Maßnahmen", {max: 2000});
    const evidence = words(value.evidence, "Protokollverweis", {required: kind === "electrical" && result === "pass", max: 400});
    const nextDue = date(value.nextDue, "Nächster Termin", {optional: true});
    if (nextDue && nextDue < performed) throw fault("Der nächste Termin muss am oder nach dem erfassten Termin liegen.");
    const blocked = result === "fail" || value.block === true;
    const newStatus = blocked ? "blocked" : asset.status;
    const id = reserveId();
    run(`INSERT INTO ops_maintenance VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`,
      id, asset.id, kind, performed, person, responsible, result, notes, measurements, defects, action, evidence,
      nextDue, Number(blocked), asset.status, newStatus, actor, now());
    if (newStatus !== asset.status) assetStatus(asset, newStatus);
    return {id, asset: asset.id, oldStatus: asset.status, status: newStatus};
  }

  function releaseMaintenance(value, actor) {
    const asset = assetFor(value.asset, value.version);
    if (!maintainable.includes(asset.kind) || !["maintenance", "repair", "defective", "blocked"].includes(asset.status)
      || loanInProgress(asset.id)) reject("Für diesen Objektstatus ist keine Wartungsfreigabe möglich.");
    const report = one("SELECT rowid, * FROM ops_maintenance WHERE id=? AND asset=? AND result='pass' AND blocked=0", key(value.report, "Prüfnachweis"), asset.id);
    const blocker = blockedByTest(asset.id);
    if (!report || blocker && (report.rowid <= blocker.rowid || report.performed < blocker.performed)) {
      reject("Für die Freigabe ist ein neuer dokumentierter, bestandener Prüfnachweis zu diesem Objekt erforderlich.");
    }
    const openFailures = all(`SELECT kind, MAX(performed) AS performed, MAX(rowid) AS last_row FROM ops_maintenance
      WHERE asset=? AND blocked=1 AND rowid > COALESCE((SELECT MAX(rowid) FROM ops_maintenance WHERE asset=? AND kind='release'), 0)
        AND kind IN ('visual','functional','electrical','cable','dmx','battery') GROUP BY kind`, asset.id, asset.id);
    if (openFailures.some(failure => !one(`SELECT 1 FROM ops_maintenance WHERE asset=? AND kind=? AND result='pass' AND blocked=0
      AND rowid>? AND performed>=?`, asset.id, failure.kind, failure.last_row, failure.performed))) {
      reject("Jede gesperrte Prüfart braucht einen neuen bestandenen Nachweis, bevor das Objekt freigegeben werden kann.");
    }
    const status = choice(value.status, available, "Zielstatus");
    const notes = words(value.reason, "Begründung", {required: true, max: 2000});
    const person = words(value.person, "Freigebende Person", {required: true, max: 100});
    const id = reserveId();
    run(`INSERT INTO ops_maintenance VALUES (?,?,'release',?,?,?,'released',?,'','','','',NULL,0,?,?,?,?,?)`,
      id, asset.id, today(), person, person, notes, asset.status, status, actor, now(), report.id);
    assetStatus(asset, status);
    return {id, asset: asset.id, oldStatus: asset.status, status, report: report.id};
  }

  function loanAssets(roots) {
    const result = new Map();
    for (const root of roots) {
      const entries = all(`WITH RECURSIVE contents(id) AS (
        SELECT id FROM assets WHERE id=? UNION SELECT a.id FROM assets a JOIN contents c ON a.place=c.id WHERE a.status<>'archived'
      ) SELECT a.* FROM assets a JOIN contents c ON a.id=c.id ORDER BY a.id`, root);
      if (!entries.length) getAsset(root);
      for (const asset of entries) {
        if (result.has(asset.id)) throw fault("Objekte dürfen nur einmal übergeben werden. Ein ausgewählter Behälter enthält seine Objekte bereits.");
        if (result.size >= 300) throw fault("Eine Ausleihe kann höchstens 300 Objekte enthalten.");
        if (!maintainable.includes(asset.kind)) throw fault("Für Ausleihen stehen Geräte, Kabel und Behälter zur Verfügung. Prüfe den Inhalt des Behälters.");
        result.set(asset.id, {...asset, isRoot: Number(root === asset.id)});
      }
    }
    return result;
  }

  function loanEligibility(asset, start, end, loan = "") {
    if (!available.includes(asset.status) || blockedByTest(asset.id)?.blocked) reject(`Das Objekt ${asset.label} ist derzeit nicht verfügbar.`);
    if (activeUse(asset.id)) reject(`Das Objekt ${asset.label} ist in der aktiven Installation gebunden.`);
    const conflict = one(`SELECT l.id FROM ops_loan_items i JOIN ops_loans l ON l.id=i.loan
      WHERE i.asset=? AND l.id<>? AND (l.status='out' OR (l.status='planned' AND l.planned_start<=? AND l.planned_end>=?))`,
      asset.id, loan, end, start);
    if (conflict) reject(`Das Objekt ${asset.label} ist für diesen Zeitraum bereits vorgemerkt oder ausgeliehen.`);
  }

  function createLoan(value, actor) {
    const selected = identifierList(value.assets, "Objektauswahl");
    const borrower = words(value.borrower, "Verantwortliche Person", {required: true, max: 100});
    const purpose = words(value.purpose, "Verwendungszweck", {required: true, max: 1000});
    const start = date(value.plannedStart, "Geplante Ausgabe");
    const end = date(value.plannedEnd, "Geplante Rückgabe");
    if (end < start || end < today()) throw fault("Geplante Ausgabe und Rückgabe müssen in zeitlicher Reihenfolge liegen. Die Rückgabe darf nicht zurückliegen.");
    const assets = loanAssets(selected);
    for (const asset of assets.values()) loanEligibility(asset, start, end);
    const id = reserveId();
    run(`INSERT INTO ops_loans (id,revision,status,borrower,purpose,planned_start,planned_end,handover_by,returned_by,handover_evidence,return_evidence,cancel_reason,created_by,created_at)
      VALUES (?,1,'planned',?,?,?,?,'','','','','',?,?)`, id, borrower, purpose, start, end, actor, now());
    for (const asset of assets.values()) run(`INSERT INTO ops_loan_items (loan,asset,is_root,handover_condition,return_condition) VALUES (?,?,?,'','')`, id, asset.id, asset.isRoot);
    return {id, revision: 1, items: [...assets.keys()]};
  }

  function loanReports(value, items) {
    if (!Array.isArray(value) || value.length !== items.length) throw fault("Dokumentiere jedes Objekt der Ausleihe einzeln.");
    const entries = new Map();
    for (const entry of value) {
      if (!entry || typeof entry !== "object") throw fault("Die Objektliste ist ungültig.");
      const id = key(entry.id);
      if (entries.has(id)) throw fault("Die Objektliste enthält doppelte Einträge.");
      entries.set(id, entry);
    }
    return items.map(item => {
      const entry = entries.get(item.asset);
      if (!entry) throw fault("Die Objektliste stimmt nicht mit der Ausleihe überein.");
      return {item, entry, asset: assetFor(item.asset, entry.version),
        condition: words(entry.condition, "Zustandsbeschreibung", {required: true, max: 1000})};
    });
  }

  function updateLoan(value, actor) {
    const loan = rowFor("ops_loans", value.id, "Ausleihe");
    revision(loan, value.revision);
    const action = choice(value.action, ["checkout", "return", "cancel"], "Ausleihvorgang");
    if (action === "return" ? loan.status !== "out" : loan.status !== "planned") reject("Der Ausleihstatus lässt diesen Schritt nicht zu.");
    if (action === "cancel") {
      const reason = words(value.reason, "Stornierungsgrund", {required: true});
      run("UPDATE ops_loans SET status='cancelled', revision=revision+1, cancel_reason=? WHERE id=?", reason, loan.id);
      return {id: loan.id, status: "cancelled", revision: loan.revision + 1};
    }
    const items = all("SELECT * FROM ops_loan_items WHERE loan=? ORDER BY asset", loan.id);
    const performed = date(value.date, action === "checkout" ? "Ausgabedatum" : "Rückgabedatum", {past: true});
    const evidence = words(value.evidence, "Protokollverweis", {max: 400});
    const reports = loanReports(value.items, items);
    if (action === "checkout") {
      const roots = items.filter(item => item.is_root).map(item => item.asset);
      const assets = loanAssets(roots);
      if (assets.size !== items.length || items.some(item => !assets.has(item.asset))) reject("Der Behälterinhalt hat sich geändert. Storniere die Vormerkung und erfasse die aktuelle Auswahl.");
      const end = loan.planned_end < today() ? today() : loan.planned_end;
      for (const {asset} of reports) loanEligibility(asset, performed, end, loan.id);
      for (const {asset, condition} of reports) {
        assetStatus(asset, "loan");
        run(`UPDATE ops_loan_items SET previous_status=?, checkout_version=?, handover_condition=? WHERE loan=? AND asset=?`,
          asset.status, asset.version + 1, condition, loan.id, asset.id);
      }
      run(`UPDATE ops_loans SET status='out', revision=revision+1, checked_out=?, handover_by=?, handover_evidence=? WHERE id=?`,
        performed, actor, evidence, loan.id);
      return {id: loan.id, status: "out", revision: loan.revision + 1};
    }
    if (performed < loan.checked_out) throw fault("Die Rückgabe muss am oder nach dem Ausgabedatum liegen.");
    for (const {asset, item, entry} of reports) {
      if (asset.status !== "loan" || asset.version !== item.checkout_version || !available.includes(item.previous_status)) {
        reject("Ein ausgeliehenes Objekt wurde inzwischen geändert. Die Rückgabe wurde nicht gespeichert.");
      }
      choice(entry.disposition, ["restore", "maintenance", "repair", "defective", "blocked"], "Status nach Rückgabe");
    }
    run(`UPDATE ops_loans SET status='returned', revision=revision+1, checked_in=?, returned_by=?, return_evidence=? WHERE id=?`,
      performed, actor, evidence, loan.id);
    for (const {asset, item, condition, entry} of reports) {
      const status = entry.disposition === "restore" ? item.previous_status : entry.disposition;
      assetStatus(asset, status);
      run("UPDATE ops_loan_items SET return_condition=?, return_status=? WHERE loan=? AND asset=?", condition, status, loan.id, asset.id);
      if (!available.includes(status)) {
        run(`INSERT INTO ops_maintenance VALUES (?,?,'return',?,?,'','open',?,'',?,'',?,NULL,1,?,?,?,?,NULL)`,
          reserveId(), asset.id, performed, actor, "Wartungsbedarf bei Rückgabe aus Ausleihe " + loan.id, condition, evidence,
          asset.status, status, actor, now());
      }
    }
    return {id: loan.id, status: "returned", revision: loan.revision + 1};
  }

  const procurementText = {
    maker: ["Hersteller", 100], model: ["Modell", 120], supplier: ["Lieferant", 120],
    article: ["Artikelnummer", 100], purpose: ["Einsatzbereich", 300], reason: ["Begründung", 2000],
    accessory: ["Zubehör", 500], alternatives: ["Alternativen und Ersatzgeräte", 1000],
    estimateSource: ["Preisquelle", 500], technicalSource: ["Technische Quelle", 500],
    orderNumber: ["Bestellnummer", 120], invoice: ["Rechnungsverweis", 200],
    deliveryReference: ["Lieferschein", 200], warranty: ["Garantie oder Gewährleistung", 400],
    installationNote: ["Installationsnachweis", 1000]
  };

  function detailsFor(value, existing = {}) {
    const details = {...existing};
    for (const [field, [label, max]] of Object.entries(procurementText)) {
      if (Object.hasOwn(value, field)) details[field] = words(value[field], label, {max});
    }
    if (Object.hasOwn(value, "productUrl")) {
      details.productUrl = words(value.productUrl, "Produktlink", {max: 1000});
      if (details.productUrl) {
        let parsed;
        try { parsed = new URL(details.productUrl); } catch { throw fault("Der Produktlink ist ungültig."); }
        if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw fault("Der Produktlink muss eine Webseite ohne Zugangsdaten sein.");
      }
    }
    if (Object.hasOwn(value, "priority")) details.priority = choice(value.priority, ["low", "normal", "high", "urgent"], "Priorität");
    if (Object.hasOwn(value, "dmxChannels")) details.dmxChannels = value.dmxChannels == null ? null : integer(value.dmxChannels, "DMX-Kanäle", 0, 32768);
    if (Object.hasOwn(value, "watts")) details.watts = value.watts == null ? null : integer(value.watts, "Leistungsaufnahme", 0, 100000000);
    for (const [field, label] of Object.entries({technicalDate: "Stand der technischen Angaben", orderDate: "Bestelldatum", deliveryDate: "Lieferdatum"})) {
      if (Object.hasOwn(value, field)) details[field] = date(value[field], label, {optional: true, past: true});
    }
    for (const [field, label] of Object.entries({orderAmount: "Bestellsumme", actualAmount: "Tatsächliche Summe"})) {
      if (Object.hasOwn(value, field)) details[field + "Cents"] = amount(value[field], label, true);
    }
    if ((details.dmxChannels != null || details.watts != null) && (!details.technicalDate || !details.technicalSource)) {
      throw fault("Für technische Angaben sind Quelle und Stand erforderlich.");
    }
    if (details.orderDate && details.deliveryDate && details.deliveryDate < details.orderDate) {
      throw fault("Das Lieferdatum muss am oder nach dem Bestelldatum liegen.");
    }
    return details;
  }

  function procurementData(value, row) {
    const title = words(value.title ?? row?.title, "Bezeichnung", {required: true, max: 160});
    const quantity = integer(value.quantity ?? row?.quantity, "Stückzahl", 1, 300);
    const currency = choice(value.currency ?? row?.currency, currencies, "Währung");
    const budgetYear = integer(value.budgetYear ?? row?.budget_year, "Budgetjahr", 1900, 9999);
    const estimate = Object.hasOwn(value, "estimate") ? amount(value.estimate, "Geschätzte Gesamtsumme", true) : row?.estimate_cents ?? null;
    const estimateDate = Object.hasOwn(value, "estimateDate") ? date(value.estimateDate, "Stand der Preisschätzung", {optional: true, past: true}) : row?.estimate_date ?? null;
    const details = detailsFor(value, row ? JSON.parse(row.details) : {priority: "normal"});
    words(details.reason, "Begründung", {required: true, max: 2000});
    if (estimate != null && (!estimateDate || !details.estimateSource)) throw fault("Für die Preisschätzung sind Quelle und Stand erforderlich.");
    return {title, quantity, currency, budgetYear, estimate, estimateDate, details};
  }

  function procurementEvent(id, revision, action, actor, details) {
    run("INSERT INTO ops_procurement_events VALUES (?,?,?,?,?,?)", id, revision, action, actor, now(), JSON.stringify(details));
  }

  function createProcurement(value, actor) {
    const {title, quantity, currency, budgetYear, estimate, estimateDate, details} = procurementData(value);
    const id = reserveId();
    run(`INSERT INTO ops_procurement VALUES (?,1,'proposed',?,?,?,?,?,?,?,?,?)`,
      id, title, quantity, currency, budgetYear, estimate, estimateDate, actor, now(), JSON.stringify(details));
    procurementEvent(id, 1, "proposed", actor, {reason: details.reason});
    return {id, status: "proposed", revision: 1};
  }

  function updateProcurement(value, actor) {
    const row = rowFor("ops_procurement", value.id, "Beschaffungsvorgang");
    revision(row, value.revision);
    const action = choice(value.action, ["edit", ...(transitions[row.status] ?? [])], "Beschaffungsschritt");
    const status = action === "edit" ? row.status : action;
    if (action === "edit" && ["rejected", "installed"].includes(row.status)) reject("Der Beschaffungsvorgang ist abgeschlossen.");
    const {title, quantity, currency, budgetYear, estimate, estimateDate, details} = procurementData(value, row);
    if (["ordered", "delivered", "inventoried", "installed"].includes(row.status)
      && (quantity !== row.quantity || currency !== row.currency || budgetYear !== row.budget_year)) {
      reject("Stückzahl, Währung und Budgetjahr sind nach der Bestellung festgeschrieben.");
    }
    if (["ordered", "delivered", "inventoried", "installed"].includes(status)
      && (!details.supplier || !details.orderNumber || !details.orderDate || details.orderAmountCents == null)) {
      throw fault("Lieferant, Bestellnummer, Bestelldatum und Bestellsumme müssen dokumentiert sein.");
    }
    if (["delivered", "inventoried", "installed"].includes(status) && !details.deliveryDate) throw fault("Dokumentiere das Lieferdatum.");
    if (details.actualAmountCents != null && !details.invoice) throw fault("Die tatsächliche Summe braucht einen Rechnungs- oder Belegverweis.");
    const comment = words(value.comment, "Vermerk", {required: ["approved", "rejected"].includes(action), max: 2000});
    let linked = [];
    if (action === "inventoried") {
      linked = identifierList(value.assets, "Inventargegenstände");
      if (linked.length !== quantity) throw fault("Verknüpfe für jedes gelieferte Stück genau einen Inventargegenstand.");
      for (const id of linked) {
        const asset = getAsset(id);
        if (asset.status === "archived" || ["location", "consumable"].includes(asset.kind)) {
          reject(`Das Objekt ${asset.label} kann nicht als einzeln inventarisiertes Stück verknüpft werden.`);
        }
        if (one("SELECT 1 FROM ops_procurement_assets WHERE asset=?", id)) reject(`Das Objekt ${asset.label} gehört bereits zu einer Beschaffung.`);
      }
      for (const id of linked) run("INSERT INTO ops_procurement_assets VALUES (?,?)", row.id, id);
    }
    if (status === "installed") words(details.installationNote, "Installationsnachweis", {required: true, max: 1000});
    const next = row.revision + 1;
    run(`UPDATE ops_procurement SET revision=?,status=?,title=?,quantity=?,currency=?,budget_year=?,estimate_cents=?,estimate_date=?,details=? WHERE id=?`,
      next, status, title, quantity, currency, budgetYear, estimate, estimateDate, JSON.stringify(details), row.id);
    procurementEvent(row.id, next, action, actor, {comment, ...(linked.length ? {assets: linked} : {})});
    return {id: row.id, status, revision: next};
  }

  function setBudget(value, actor) {
    const year = integer(value.year, "Budgetjahr", 1900, 9999);
    const currency = choice(value.currency, currencies, "Währung");
    const cents = amount(value.amount, "Budget");
    const note = words(value.note, "Budgetvermerk", {max: 1000});
    const row = one("SELECT revision FROM ops_budgets WHERE year=? AND currency=?", year, currency);
    revision(row ?? {revision: 0}, value.revision);
    const next = (row?.revision ?? 0) + 1;
    run(`INSERT INTO ops_budgets VALUES (?,?,?,?,?,?,?) ON CONFLICT(year,currency) DO UPDATE
      SET cents=excluded.cents,note=excluded.note,revision=excluded.revision,actor=excluded.actor,at=excluded.at`,
      year, currency, cents, note, next, actor, now());
    return {year, currency, revision: next};
  }

  function by(rows, key) {
    const index = new Map();
    for (const row of rows) {
      if (!index.has(row[key])) index.set(row[key], []);
      index.get(row[key]).push(row);
    }
    return index;
  }

  function budgetsWithTotals(procurement) {
    const periods = new Map();
    const keyOf = (year, currency) => `${year}/${currency}`;
    const empty = {plannedCents: 0, committedCents: 0, actualCents: 0, unknown: 0};
    for (const budget of all("SELECT * FROM ops_budgets")) periods.set(keyOf(budget.year, budget.currency), {...budget, ...empty});
    for (const row of procurement) {
      if (row.status === "rejected") continue;
      const periodKey = keyOf(row.budget_year, row.currency);
      if (!periods.has(periodKey)) periods.set(periodKey, {year: row.budget_year, currency: row.currency, cents: null, revision: 0, ...empty});
      const period = periods.get(periodKey);
      if (row.details.actualAmountCents != null && ["delivered", "inventoried", "installed"].includes(row.status)) {
        period.actualCents += row.details.actualAmountCents;
      } else if (["ordered", "delivered", "inventoried", "installed"].includes(row.status)) {
        period.committedCents += row.details.orderAmountCents;
      } else if (row.estimate_cents != null) {
        period.plannedCents += row.estimate_cents;
      } else {
        period.unknown += 1;
      }
    }
    return [...periods.values()].sort((a, b) => b.year - a.year || a.currency.localeCompare(b.currency));
  }

  function snapshot() {
    const log = all("SELECT * FROM ops_maintenance ORDER BY performed DESC,rowid DESC");
    const due = [];
    const seen = new Set();
    const archived = new Set(all("SELECT id FROM assets WHERE status='archived'").map(row => row.id));
    for (const row of log) {
      const key = `${row.asset}/${row.kind}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (row.next_due && !archived.has(row.asset)) due.push(row);
    }
    due.sort((a, b) => a.next_due.localeCompare(b.next_due));
    const items = by(all("SELECT * FROM ops_loan_items ORDER BY is_root DESC, asset"), "loan");
    const loans = all("SELECT * FROM ops_loans ORDER BY rowid DESC").map(row => ({...row, items: items.get(row.id) ?? []}));
    const assets = by(all("SELECT * FROM ops_procurement_assets ORDER BY asset"), "request");
    const events = by(all("SELECT * FROM ops_procurement_events ORDER BY revision DESC"), "request");
    const procurement = all("SELECT * FROM ops_procurement ORDER BY rowid DESC").map(row => ({...row, details: JSON.parse(row.details),
      assets: (assets.get(row.id) ?? []).map(item => item.asset),
      events: (events.get(row.id) ?? []).map(event => ({...event, details: JSON.parse(event.details)}))}));
    return {maintenance: log, due, loans, procurement, budgets: budgetsWithTotals(procurement)};
  }

  const writes = {
    "ops-maintenance-record": recordMaintenance,
    "ops-maintenance-release": releaseMaintenance,
    "ops-loan-create": createLoan,
    "ops-loan-update": updateLoan,
    "ops-procurement-create": createProcurement,
    "ops-procurement-update": updateProcurement,
    "ops-budget-set": setBudget
  };
  return {migrate, snapshot, writes, assertAssetCreate, assertAssetEdit, assertAssetUse};
}

module.exports = {createOperations};
