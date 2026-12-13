"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {randomUUID} = require("node:crypto");
const {openInventory} = require("../lib/inventory-store.cjs");

const day = delta => {
  const date = new Date();
  date.setDate(date.getDate() + delta);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const device = {kind:"device", code:"M", name:"Prüfgerät", profile:"fixture:1", mode:"standard"};
function memory(t) {
  const db = openInventory(":memory:");
  t.after(db.close);
  let admin;
  return (action, data = {}) => {
    const request = randomUUID();
    if (action === "safety-classify") {
      admin ??= db.applyAccount("auth-bootstrap", {username:"pruefkonto",password:"Inventar-Pruefzugang"}, {username:"Prüfkonto"});
      return db.apply(action, {request,...data,version:0,classification:"show",approval:"approved",
        source:"Testfreigabe",responsible:"Testverantwortung",powerSupply:"Dokumentierter Showstromkreis"}, admin);
    }
    return db.apply(action, {request,...data}, "Prüfkonto");
  };
}
const asset = (apply, id) => apply("snapshot").assets.find(item => item.id === id);
const operations = apply => apply("snapshot").operations;

function maintenance(apply, id, fields) {
  return apply("ops-maintenance-record", {asset:id, version:asset(apply, id).version, kind:"visual", result:"pass",
    performed:day(0), person:"Fachperson", notes:"Prüfung vor Ort dokumentiert.", ...fields});
}

function release(apply, id, report) {
  return apply("ops-maintenance-release", {asset:id, version:asset(apply, id).version, report, status:"storage",
    person:"Freigabeverantwortung", reason:"Beanstandung nachgeprüft und behoben."});
}

test("Prüfnachweise sperren den Bestand und benötigen passende Nachprüfungen für die Freigabe", t => {
  const apply = memory(t);
  const {id} = apply("create", device)[0];
  const previous = maintenance(apply, id, {kind:"electrical", evidence:"Protokoll E-01"});
  assert.throws(() => maintenance(apply, id, {kind:"electrical"}), /Protokollverweis/);
  assert.throws(() => maintenance(apply, id, {result:"fail"}), /Mängel/);
  maintenance(apply, id, {kind:"electrical", result:"fail", defects:"Schutzleiter unterbrochen", nextDue:day(2)});
  maintenance(apply, id, {kind:"visual", result:"fail", defects:"Gehäuse beschädigt", nextDue:day(1)});
  assert.equal(asset(apply, id).status, "blocked");
  assert.deepEqual(operations(apply).due.map(item => item.kind), ["visual", "electrical"]);
  assert.throws(() => apply("edit", {id, version:asset(apply, id).version, status:"storage"}), /Prüfsperre/);
  assert.throws(() => apply("assign", {logical:"logical", asset:id, profile:device.profile, mode:device.mode}), /nicht verfügbar/);
  assert.throws(() => release(apply, id, previous.id), /neuer dokumentierter/);
  const laterVisual = maintenance(apply, id, {nextDue:day(10)});
  assert.throws(() => release(apply, id, laterVisual.id), /Jede gesperrte Prüfart/);
  const electrical = maintenance(apply, id, {kind:"electrical", evidence:"Protokoll E-02", nextDue:day(20)});
  assert.equal(release(apply, id, electrical.id).status, "storage");
  const log = operations(apply).maintenance;
  assert.equal(log[0].related, electrical.id);
  assert.equal(log[0].actor, "Prüfkonto");
  assert.equal(log[0].previous_status, "blocked");
  assert.equal(asset(apply, id).status, "storage");
  assert.deepEqual(operations(apply).due.map(row => row.next_due), [day(10), day(20)]);
});

test("Ausleihen reservieren ganze Cases, prüfen Ausgabe und schreiben Rückgabezustände atomar", t => {
  const apply = memory(t);
  const container = apply("create", {kind:"case", code:"CASE", name:"Transportcase"})[0];
  const item = apply("create", {...device, place:container.id, status:"reserve"})[0];
  const create = assets => apply("ops-loan-create", {assets, borrower:"Materialverantwortung", purpose:"Veranstaltung", plannedStart:day(0), plannedEnd:day(3)});
  assert.throws(() => create([container.id, item.id]), /nur einmal/);
  apply("safety-classify",{kind:"logical",target:"logical"});
  apply("safety-classify",{kind:"asset",target:item.id});
  apply("assign", {logical:"logical", asset:item.id, profile:device.profile, mode:device.mode});
  assert.throws(() => create([container.id]), /aktiven Installation/);
  apply("assign", {logical:"logical", reason:"Ausbau"});
  const loan = create([container.id]);
  assert.throws(() => create([item.id]), /bereits vorgemerkt/);
  const report = (id, fields = {}) => ({id, version:asset(apply, id).version, condition:"Zustand vor Ort dokumentiert", ...fields});
  const update = (action, revision, items, fields = {}) => apply("ops-loan-update", {id:loan.id, revision, action, date:day(0), items, ...fields});
  assert.throws(() => update("checkout", 1, [report(item.id)]), /jedes Objekt/);
  assert.equal(asset(apply, item.id).status, "reserve");
  const additional = apply("create", {...device, place:container.id})[0];
  assert.throws(() => update("checkout", 1, [report(container.id), report(item.id)]), /Behälterinhalt/);
  apply("edit", {id:additional.id, version:1, place:""});
  const checkout = update("checkout", 1, [report(container.id), report(item.id)]);
  assert.equal(checkout.status, "out");
  assert.equal(asset(apply, item.id).status, "loan");
  assert.throws(() => apply("edit", {id:item.id, version:2, status:"storage"}), /erst bei Rückgabe/);
  assert.throws(() => apply("edit", {id:additional.id, version:2, place:container.id}), /Behälter ist ausgeliehen/);
  assert.throws(() => update("return", 1, []), /inzwischen geändert/);
  assert.throws(() => update("return", 2, [report(container.id, {disposition:"restore"}), report(item.id, {disposition:"active"})]), /Status nach Rückgabe/);
  assert.equal(operations(apply).loans[0].status, "out");
  const returned = update("return", 2, [report(container.id, {disposition:"restore"}), report(item.id, {disposition:"defective", condition:"Riss im Gehäuse"})]);
  assert.equal(returned.status, "returned");
  assert.equal(asset(apply, container.id).status, "storage");
  assert.equal(asset(apply, item.id).status, "defective");
  assert.equal(operations(apply).loans[0].items.find(row => row.asset === item.id).return_condition, "Riss im Gehäuse");
  assert.equal(operations(apply).maintenance[0].blocked, 1);
  const cancellation = create([additional.id]);
  assert.throws(() => apply("ops-loan-update", {id:cancellation.id, revision:1, action:"cancel"}), /Stornierungsgrund/);
  assert.equal(apply("ops-loan-update", {id:cancellation.id, revision:1, action:"cancel", reason:"Termin abgesagt"}).status, "cancelled");
});

test("Beschaffung verknüpft Inventar nach dokumentierter Lieferung und zählt Kosten je Status einmal", t => {
  const apply = memory(t);
  const year = Number(day(0).slice(0, 4));
  const proposal = {title:"Ersatzgerät", quantity:2, budgetYear:year, currency:"EUR", reason:"Ausfallreserve", estimate:180.25, estimateDate:day(0)};
  assert.throws(() => apply("ops-procurement-create", proposal), /Quelle und Stand/);
  assert.throws(() => apply("ops-procurement-create", {...proposal, estimateSource:"Angebot A-43", watts:30}), /technische Angaben/);
  const request = apply("ops-procurement-create", {...proposal, estimateSource:"Angebot A-43", watts:30, technicalSource:"Datenblatt", technicalDate:day(0)});
  const duplicate = {...proposal, request:randomUUID(), estimate:null};
  assert.deepEqual(apply("ops-procurement-create", duplicate), apply("ops-procurement-create", duplicate));
  const stage = (current, action, data = {}) => apply("ops-procurement-update", {id:current.id, revision:current.revision, action, ...data});
  const budgetValues = () => {
    const {cents, plannedCents, committedCents, actualCents, unknown} = operations(apply).budgets[0];
    return [cents, plannedCents, committedCents, actualCents, unknown];
  };
  apply("ops-budget-set", {year, currency:"EUR", amount:250, revision:0});
  assert.throws(() => apply("ops-budget-set", {year, currency:"EUR", amount:240, revision:0}), /inzwischen geändert/);
  assert.deepEqual(budgetValues(), [25000,18025,0,0,1]);
  assert.throws(() => stage(request, "ordered"), /Beschaffungsschritt/);
  const review = stage(request, "review");
  assert.throws(() => stage(request, "review"), /inzwischen geändert/);
  const approval = stage(review, "approval");
  assert.throws(() => stage(approval, "approved"), /Vermerk/);
  const approved = stage(approval, "approved", {comment:"Budgetfreigabe dokumentiert"});
  assert.throws(() => stage(approved, "ordered"), /Bestellnummer/);
  const ordered = stage(approved, "ordered", {supplier:"Techniklieferant", orderNumber:"B-100", orderDate:day(0), orderAmount:175});
  assert.deepEqual(budgetValues(), [25000,0,17500,0,1]);
  assert.throws(() => stage(ordered, "edit", {quantity:1}), /festgeschrieben/);
  assert.throws(() => stage(ordered, "delivered", {deliveryDate:day(0), actualAmount:170}), /Belegverweis/);
  const delivered = stage(ordered, "delivered", {deliveryDate:day(0), actualAmount:170.21, invoice:"R-101"});
  assert.deepEqual(budgetValues(), [25000,0,0,17021,1]);
  const ids = apply("create", {...device, count:2}).map(item => item.id);
  assert.throws(() => stage(delivered, "inventoried", {assets:ids.slice(0,1)}), /genau einen Inventargegenstand/);
  const inventoried = stage(delivered, "inventoried", {assets:ids});
  assert.throws(() => stage(inventoried, "installed"), /Installationsnachweis/);
  const installed = stage(inventoried, "installed", {installationNote:"Im Materiallager am definierten Einsatzplatz bereitgestellt"});
  const saved = operations(apply).procurement.find(row => row.id === request.id);
  assert.equal(installed.status, "installed");
  assert.deepEqual(new Set(saved.assets), new Set(ids));
  assert.deepEqual(saved.events.map(row => row.action), ["installed", "inventoried", "delivered", "ordered", "approved", "approval", "review", "proposed"]);
  assert.equal(saved.events.find(row => row.action === "approved").details.comment, "Budgetfreigabe dokumentiert");
});
