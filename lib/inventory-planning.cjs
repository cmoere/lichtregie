"use strict";

const {isIPv4} = require("node:net");

const coordinateLimit = 4096;

function summarizePower(circuit, loads) {
  const knownLoads = loads.filter(load => load.watts !== null);
  const documentedWatts = knownLoads.length ? knownLoads.reduce((sum, load) => sum + load.watts, 0) : null;
  const unknownLoads = loads.length - knownLoads.length;
  const singlePhase = circuit.phase === "single";
  const nominalVA = singlePhase && circuit.voltage !== null && circuit.amps !== null ? circuit.voltage * circuit.amps : null;
  const estimatedAmps = singlePhase && circuit.voltage !== null && documentedWatts !== null
    ? documentedWatts / circuit.voltage : null;
  const estimatedReserveVA = nominalVA !== null && documentedWatts !== null && !unknownLoads
    ? nominalVA - documentedWatts : null;
  return {documentedWatts, unknownLoads, nominalVA, estimatedAmps, estimatedReserveVA};
}

function createPlanning({db, reserveId, getAsset, getInstallation, fault}) {
  function migrate() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS plan_positions (
        installation TEXT NOT NULL REFERENCES installations, asset TEXT NOT NULL REFERENCES assets,
        x REAL NOT NULL, y REAL NOT NULL, PRIMARY KEY (installation, asset)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS plan_circuits (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids, installation TEXT NOT NULL REFERENCES installations,
        name TEXT NOT NULL COLLATE NOCASE, phase TEXT, voltage REAL, amps REAL, notes TEXT NOT NULL,
        UNIQUE (installation, name), UNIQUE (installation, id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS plan_loads (
        installation TEXT NOT NULL, circuit TEXT NOT NULL, asset TEXT NOT NULL REFERENCES assets,
        watts REAL, notes TEXT NOT NULL, PRIMARY KEY (installation, circuit, asset),
        FOREIGN KEY (installation, circuit) REFERENCES plan_circuits (installation, id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS plan_network (
        id TEXT PRIMARY KEY NOT NULL REFERENCES ids, installation TEXT NOT NULL REFERENCES installations,
        asset TEXT NOT NULL REFERENCES assets, port TEXT REFERENCES ports,
        address TEXT, prefix INTEGER, vlan INTEGER, hostname TEXT, notes TEXT NOT NULL
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS plan_network_address_vlan
        ON plan_network (installation, vlan, address) WHERE vlan IS NOT NULL AND address IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS plan_network_hostname_vlan
        ON plan_network (installation, vlan, hostname) WHERE vlan IS NOT NULL AND hostname IS NOT NULL;
    `);
  }

  function installationOf(value) {
    return getInstallation(value.installation || "active").key;
  }

  function availableAsset(id, kinds) {
    if (typeof id !== "string" || !id) throw fault("Wähle ein Inventarobjekt.");
    const asset = getAsset(id);
    if (asset.status === "archived" || !kinds.includes(asset.kind)) {
      throw fault("Wähle ein verfügbares Inventarobjekt für diese Zuordnung.");
    }
    return asset;
  }

  function optionalText(value, label, maximum) {
    if (value == null || value === "") return null;
    if (typeof value !== "string" || value.trim().length > maximum) {
      throw fault(label + " darf höchstens " + maximum + " Zeichen enthalten.");
    }
    return value.trim() || null;
  }

  function optionalNumber(value, label, minimum, maximum, integer = false) {
    if (value == null || value === "") return null;
    if (!Number.isFinite(value) || value < minimum || value > maximum || integer && !Number.isInteger(value)) {
      throw fault(label + " muss zwischen " + minimum + " und " + maximum + " liegen.");
    }
    return value;
  }

  function circuitById(installation, id) {
    if (typeof id !== "string") throw fault("Wähle einen Stromkreis.");
    const row = db.prepare("SELECT * FROM plan_circuits WHERE installation=? AND id=?").get(installation, id);
    if (!row) throw fault("Der Stromkreis wurde in dieser Installation nicht gefunden.", 404);
    return row;
  }

  function networkById(installation, id) {
    if (typeof id !== "string") throw fault("Wähle einen Netzwerkeintrag.");
    const row = db.prepare("SELECT * FROM plan_network WHERE installation=? AND id=?").get(installation, id);
    if (!row) throw fault("Der Netzwerkeintrag wurde in dieser Installation nicht gefunden.", 404);
    return row;
  }

  const writes = {
    "plan-set-position"(value) {
      const installation = installationOf(value);
      const {id: asset} = availableAsset(value.asset, ["device", "location", "case"]);
      const x = optionalNumber(value.x, "X", 0, coordinateLimit);
      const y = optionalNumber(value.y, "Y", 0, coordinateLimit);
      if (x === null || y === null) throw fault("Gib beide Koordinaten an.");
      db.prepare(`INSERT INTO plan_positions (installation, asset, x, y) VALUES (?, ?, ?, ?)
        ON CONFLICT (installation, asset) DO UPDATE SET x=excluded.x, y=excluded.y`).run(installation, asset, x, y);
      return {asset, x, y};
    },
    "plan-remove-position"(value) {
      const installation = installationOf(value);
      if (typeof value.asset !== "string") throw fault("Wähle ein Inventarobjekt.");
      const {changes: removed} = db.prepare("DELETE FROM plan_positions WHERE installation=? AND asset=?").run(installation, value.asset);
      return {removed};
    },
    "plan-save-circuit"(value) {
      const installation = installationOf(value);
      const existing = value.id ? circuitById(installation, value.id) : null;
      const name = optionalText(value.name, "Der Name", 80);
      const phase = value.phase || null;
      const voltage = optionalNumber(value.voltage, "Die Spannung in V", 1, 1500);
      const amps = optionalNumber(value.amps, "Der Nennstrom in A", 0.01, 10000);
      const notes = optionalText(value.notes, "Die Notiz", 1000) ?? "";
      if (!name) throw fault("Gib dem Stromkreis einen Namen.");
      if (![null, "single", "three"].includes(phase)) throw fault("Wähle eine gültige Phasenangabe.");
      const nameKey = name.normalize().toLowerCase();
      const names = db.prepare("SELECT name FROM plan_circuits WHERE installation=? AND id<>?").all(installation, existing?.id ?? "");
      if (names.some(row => row.name.normalize().toLowerCase() === nameKey)) {
        throw fault("Dieser Stromkreisname ist in der Installation bereits vergeben.", 409);
      }
      const id = existing?.id ?? reserveId();
      db.prepare(`INSERT INTO plan_circuits (id, installation, name, phase, voltage, amps, notes) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET name=excluded.name, phase=excluded.phase,
        voltage=excluded.voltage, amps=excluded.amps, notes=excluded.notes`).run(id, installation, name, phase, voltage, amps, notes);
      return {id};
    },
    "plan-remove-circuit"(value) {
      const installation = installationOf(value);
      const {id} = circuitById(installation, value.id);
      if (db.prepare("SELECT 1 FROM plan_loads WHERE installation=? AND circuit=?").get(installation, id)) {
        throw fault("Entferne vor dem Stromkreis seine Gerätezuordnungen.", 409);
      }
      const {changes: removed} = db.prepare("DELETE FROM plan_circuits WHERE id=?").run(id);
      return {removed};
    },
    "plan-set-load"(value) {
      const installation = installationOf(value);
      const {id: circuit} = circuitById(installation, value.circuit);
      const {id: asset} = availableAsset(value.asset, ["device"]);
      const watts = optionalNumber(value.watts, "Die dokumentierte Leistung in W", 0, 10000000);
      const notes = optionalText(value.notes, "Die Notiz", 1000) ?? "";
      db.prepare(`INSERT INTO plan_loads (installation, circuit, asset, watts, notes) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (installation, circuit, asset) DO UPDATE SET watts=excluded.watts, notes=excluded.notes`)
        .run(installation, circuit, asset, watts, notes);
      return {circuit, asset};
    },
    "plan-remove-load"(value) {
      const installation = installationOf(value);
      const {id: circuit} = circuitById(installation, value.circuit);
      if (typeof value.asset !== "string") throw fault("Wähle ein Inventargerät.");
      const {changes: removed} = db.prepare("DELETE FROM plan_loads WHERE installation=? AND circuit=? AND asset=?")
        .run(installation, circuit, value.asset);
      return {removed};
    },
    "plan-save-network"(value) {
      const installation = installationOf(value);
      const existing = value.id ? networkById(installation, value.id) : null;
      const {id: asset} = availableAsset(value.asset, ["device"]);
      const port = optionalText(value.port, "Die Anschluss-ID", 32);
      if (port && !db.prepare("SELECT 1 FROM ports WHERE id=? AND asset=? AND signal='Netzwerk'").get(port, asset)) {
        throw fault("Wähle einen Netzwerkanschluss dieses Geräts.");
      }
      const address = optionalText(value.address, "Die IPv4-Adresse", 15);
      const prefix = optionalNumber(value.prefix, "Die CIDR-Präfixlänge", 0, 32, true);
      const vlan = optionalNumber(value.vlan, "Die VLAN-ID", 1, 4094, true);
      const hostname = optionalText(value.hostname, "Der Hostname", 254)?.toLowerCase().replace(/\.$/, "") ?? null;
      const notes = optionalText(value.notes, "Die Notiz", 1000) ?? "";
      if (address && !isIPv4(address)) throw fault("Gib eine gültige IPv4-Adresse ein.");
      if (prefix !== null && !address) throw fault("Eine CIDR-Präfixlänge benötigt eine IPv4-Adresse.");
      if (hostname !== null && (hostname.length > 253 ||
          hostname.split(".").some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)))) {
        throw fault("Gib einen gültigen Hostnamen ein.");
      }
      const candidates = db.prepare(`SELECT address, hostname FROM plan_network
        WHERE installation=? AND vlan=? AND id<>? AND (address=? OR hostname=?)`).all(
        installation, vlan, existing?.id ?? "", address, hostname);
      if (address && candidates.some(row => row.address === address)) throw fault("Diese IPv4-Adresse ist im VLAN bereits vergeben.", 409);
      if (hostname && candidates.some(row => row.hostname === hostname)) throw fault("Dieser Hostname ist im VLAN bereits vergeben.", 409);
      const id = existing?.id ?? reserveId();
      db.prepare(`INSERT INTO plan_network (id, installation, asset, port, address, prefix, vlan, hostname, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET asset=excluded.asset,
        port=excluded.port, address=excluded.address, prefix=excluded.prefix, vlan=excluded.vlan,
        hostname=excluded.hostname, notes=excluded.notes`).run(id, installation, asset, port, address, prefix, vlan, hostname, notes);
      return {id};
    },
    "plan-remove-network"(value) {
      const installation = installationOf(value);
      const {id} = networkById(installation, value.id);
      const {changes: removed} = db.prepare("DELETE FROM plan_network WHERE id=?").run(id);
      return {removed};
    }
  };

  function snapshot() {
    const positions = db.prepare("SELECT * FROM plan_positions ORDER BY installation, asset").all();
    const loads = db.prepare("SELECT * FROM plan_loads ORDER BY installation, circuit, asset").all();
    const loadsByCircuit = new Map();
    for (const load of loads) {
      if (!loadsByCircuit.has(load.circuit)) loadsByCircuit.set(load.circuit, []);
      loadsByCircuit.get(load.circuit).push(load);
    }
    const circuits = db.prepare("SELECT * FROM plan_circuits ORDER BY installation, name, id").all()
      .map(row => ({...row, ...summarizePower(row, loadsByCircuit.get(row.id) ?? [])}));
    const network = db.prepare("SELECT * FROM plan_network ORDER BY installation, vlan, asset, port, id").all();
    return {positions, circuits, loads, network};
  }

  return {migrate, snapshot, writes};
}

module.exports = {createPlanning};
