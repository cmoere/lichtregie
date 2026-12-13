import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {openInventory} from "../lib/inventory-store.cjs";
import {getPlanGraph} from "../public/inventory-planning.mjs";

const device = {kind: "device", code: "M", name: "Scheinwerfer"};
const writeTo = db => (action, data) => db.apply(action, {request: randomUUID(), ...data}, "Planung");

function memory(t) {
  const db = openInventory(":memory:");
  t.after(db.close);
  return {write: writeTo(db), snapshot: () => db.apply("snapshot")};
}

test("Grafik verwendet bestehende Verkabelung und speichert Positionen je Installation", t => {
  const {write, snapshot} = memory(t);
  const [a, b, separate] = write("create", {...device, count: 3});
  const [cable] = write("create", {kind: "cable", code: "DMX5", name: "DMX-Kabel", signal: "DMX", meters: 10});
  const port = (asset, name, gender, direction = "both") => write("port", {
    asset: asset.id, name, gender, direction, connector: "XLR 5", signal: "DMX"
  }).id;
  const endA = port(a, "Ausgang", "female", "out");
  const endB = port(b, "Eingang", "male", "in");
  const cableA = port(cable, "A", "male");
  const cableB = port(cable, "B", "female");
  write("connect", {cable: cable.id, cableA, cableB, endA, endB});
  const {key: installation} = write("plan", {title: "Variante"});
  write("plan-set-position", {asset: a.id, x: 26, y: 30});
  write("plan-set-position", {installation, asset: a.id, x: 120, y: 240});
  write("plan-set-position", {installation, asset: separate.id, x: 80, y: 80});
  assert.throws(() => write("plan-set-position", {asset: a.id, x: -1, y: 0}), /zwischen/);
  assert.throws(() => write("plan-set-position", {asset: cable.id, x: 50, y: 150}), /verfügbares Inventarobjekt/);

  const active = getPlanGraph(snapshot(), "active");
  assert.deepEqual(active.nodes.map(row => [row.asset.id, row.x, row.y, row.saved]), [
    [a.id, 26, 30, true], [b.id, 183, 30, false]
  ]);
  assert.deepEqual(active.edges.map(edge => [edge.signal, edge.a.id, edge.b.id, edge.cableA.id, edge.cableB.id]), [
    ["DMX", endA, endB, cableA, cableB]
  ]);
  const variant = getPlanGraph(snapshot(), installation);
  assert.deepEqual(variant.nodes.map(row => [row.asset.id, row.x, row.y]), [[a.id, 120, 240], [separate.id, 80, 80]]);
  assert.equal(variant.edges.length, 0);
  write("plan-remove-position", {installation, asset: a.id});
  assert.deepEqual(getPlanGraph(snapshot(), installation).nodes.map(row => row.asset.id), [separate.id]);
  assert.equal(snapshot().audit[0].action, "plan-remove-position");
});

test("Stromkreise berücksichtigen dokumentierte, offene und dreiphasige Lasten", t => {
  const {write, snapshot} = memory(t);
  const [a, b] = write("create", {...device, count: 2});
  const {key: installation} = write("plan", {title: "Stromplanung"});
  const {id: circuit} = write("plan-save-circuit", {installation, name: "Bühne", phase: "single", voltage: 230, amps: 16});
  assert.throws(() => write("plan-save-circuit", {installation, name: "BÜHNE"}), {status: 409});
  assert.throws(() => write("plan-set-load", {circuit, asset: a.id, watts: 230}), {status: 404});
  write("plan-set-load", {installation, circuit, asset: a.id, watts: 230, notes: "Typenschild"});
  write("plan-set-load", {installation, circuit, asset: b.id});
  const summary = () => {
    const {documentedWatts, unknownLoads, nominalVA, estimatedAmps, estimatedReserveVA} = snapshot().planning.circuits[0];
    return [documentedWatts, unknownLoads, nominalVA, estimatedAmps, estimatedReserveVA];
  };
  assert.deepEqual(summary(), [230, 1, 3680, 1, null]);
  write("plan-set-load", {installation, circuit, asset: b.id, watts: 3680});
  assert.deepEqual(summary(), [3910, 0, 3680, 17, -230]);
  assert.throws(() => write("plan-remove-circuit", {installation, id: circuit}), {status: 409});
  write("plan-save-circuit", {installation, id: circuit, name: "Bühne", phase: "three", voltage: 400, amps: 16});
  assert.deepEqual(summary(), [3910, 0, null, null, null]);
  write("plan-remove-load", {installation, circuit, asset: a.id});
  write("plan-remove-load", {installation, circuit, asset: b.id});
  write("plan-remove-circuit", {installation, id: circuit});
  assert.equal(snapshot().planning.circuits.length, 0);
});

test("Netzwerk validiert Geräteports und Adressen und speichert VLAN-Einträge dauerhaft", t => {
  const directory = mkdtempSync(join(tmpdir(), "lichtregie-plan-"));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const file = join(directory, "inventory.sqlite");
  const first = openInventory(file);
  let entry;
  try {
    const write = writeTo(first);
    const [a, b] = write("create", {...device, count: 2});
    const {id: port} = write("port", {asset: a.id, name: "LAN", connector: "RJ45", signal: "Netzwerk", direction: "both", gender: "female"});
    const record = {asset: a.id, port, address: "192.168.10.2", prefix: 24, vlan: 12, hostname: "LIGHT.Local."};
    entry = write("plan-save-network", record).id;
    assert.throws(() => write("plan-save-network", {...record, asset: b.id}), /dieses Geräts/);
    assert.throws(() => write("plan-save-network", {...record, address: "192.168.10.256"}), /IPv4-Adresse/);
    assert.throws(() => write("plan-save-network", {...record, address: ""}), /benötigt eine IPv4-Adresse/);
    assert.throws(() => write("plan-save-network", {...record, hostname: "second"}), /IPv4-Adresse ist im VLAN bereits vergeben/);
    assert.throws(() => write("plan-save-network", {...record, address: "192.168.10.3"}), /Hostname ist im VLAN bereits vergeben/);
    write("plan-save-network", {...record, vlan: 13});
    const {key: installation} = write("plan", {title: "Netzwerkplanung"});
    write("plan-save-network", {...record, installation});
    assert.throws(() => write("plan-remove-network", {installation, id: entry}), {status: 404});
  } finally { first.close(); }

  const second = openInventory(file);
  try {
    const rows = second.apply("snapshot").planning.network;
    assert.equal(rows.length, 3);
    assert.equal(rows.find(row => row.id === entry).hostname, "light.local");
    writeTo(second)("plan-remove-network", {id: entry});
    assert.equal(second.apply("snapshot").planning.network.length, 2);
  } finally { second.close(); }
});
