"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {DatabaseSync} = require("node:sqlite");
const {randomUUID} = require("node:crypto");
const {mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {openInventory} = require("../lib/inventory-store.cjs");
const {createInventoryApi} = require("../lib/inventory-api.cjs");

const body = values => ({request:randomUUID(), ...values});
const device = {kind:"device", code:"M", name:"Inventargerät für Offline-Test", profile:"fixture:1", mode:"standard"};
const classification = (kind, target, overrides) => ({kind,target,version:0,classification:"show",approval:"approved",
  source:"Offline-Testnachweis",responsible:"Testverantwortung",powerSupply:"Dokumentierter Testpfad",...overrides});
const independent = (asset, overrides) => classification("asset",asset,{classification:"independent",...overrides});
const patch = {universe:3,start:19,footprint:2,profile:"fixture:1",mode:"standard"};

function database() {
  const directory = mkdtempSync(join(tmpdir(),"lichtregie-safety-"));
  return {file:join(directory,"test.sqlite"),remove:()=>rmSync(directory,{recursive:true,force:true})};
}

function memory(t) {
  const store = openInventory(":memory:");
  t.after(store.close);
  const admin = store.applyAccount("auth-bootstrap",{username:"test-admin",password:"Lokaler Offline Testzugang"},{username:"Test"});
  const write = (action, data) => store.apply(action, body(data), admin);
  return {store,write,approve:(kind,target,overrides)=>write("safety-classify",classification(kind,target,overrides))};
}

test("historische NL-Aliase und aktive Bestandszuordnungen bleiben bei der Migration erhalten", t => {
  const {file,remove} = database();
  const original = openInventory(file);
  const asset = original.apply("create",body({...device,code:"NL"}),"Test")[0];
  original.close();
  const sql = new DatabaseSync(file);
  sql.prepare("INSERT INTO links VALUES ('active','old-fixture',?,?,?)").run(asset.id,device.profile,device.mode);
  sql.exec("PRAGMA user_version=2");
  sql.close();

  const upgraded = openInventory(file);
  t.after(() => { upgraded.close(); remove(); });
  const stored = upgraded.apply("snapshot").assets.find(item=>item.id===asset.id);
  assert.equal(stored.label,asset.label);
  assert.equal(stored.inventory,asset.inventory);
  assert.equal(stored.data.historicCategory,"Notenpultlicht");
  assert.equal(stored.safety.classification,"unknown");
  assert.deepEqual(upgraded.lookup(asset.label),[asset.id]);
  assert.equal(upgraded.apply("snapshot").links[0].asset,asset.id);
  assert.deepEqual(upgraded.outputRestrictions().unresolvedPaths,["old-fixture"]);
  const newStand = upgraded.apply("create",body({...device,code:"NPL"}),"Test")[0];
  assert.match(newStand.label,/^NPL/);
  upgraded.apply("assign",body({logical:"old-fixture",reason:"Klassifikation vor Neuvergabe"}),"Test");
  assert.deepEqual(upgraded.outputRestrictions().unresolvedPaths,[]);
});

test("weder Inventarkürzel, Profil noch persönliches Administrationskonto umgehen die aktive Schutzprüfung", t => {
  const {store,write,approve} = memory(t);
  const emergency = write("create",{...device,code:"NL"})[0];
  const stand = write("create",{...device,code:"NPL"})[0];
  approve("logical","fixture");
  const assign = asset => write("assign",{logical:"fixture",asset,profile:device.profile,mode:device.mode});
  assert.throws(()=>assign(emergency.id),/Showfreigabe/);
  assert.throws(()=>assign(stand.id),/Showfreigabe/);
  write("safety-classify",independent(emergency.id));
  assert.throws(()=>assign(emergency.id),/unabhängige Sicherheitsanlage/);
  assert.throws(()=>approve("asset",emergency.id,{version:1}),/dauerhaft/);
  assert.throws(()=>store.apply("safety-classify",body(classification("asset",stand.id)),"Test"),{status:403});
  approve("asset",stand.id);
  assert.equal(assign(stand.id).asset,stand.id);
  assert.throws(()=>write("edit",{id:stand.id,version:1,profile:"andere:2"}),/aktive Zuordnung/);
  assert.deepEqual(store.outputRestrictions().blockedLogicals,[]);
});

test("Schutz folgt gemischten Pfaden und blockiert die dokumentierten physischen Ziele", t => {
  const {store,write,approve} = memory(t);
  const light = write("create",device)[0];
  const exit = write("create",{...device,code:"RL"})[0];
  approve("logical","fixture");
  approve("asset",light.id);
  approve("switch","show-relay");
  approve("supply","distribution");
  const circuit = write("plan-save-circuit",{name:"Dokumentierter Stromkreis"}).id;
  approve("circuit",circuit);
  write("safety-classify",independent(exit.id));
  assert.deepEqual(store.outputRestrictions().unresolvedPaths,[]);
  write("assign",{logical:"fixture",asset:light.id,profile:device.profile,mode:device.mode});
  const document = (fromKind,from,toKind,to)=>write("safety-dependency-save",{
    fromKind,from,toKind,to,version:0,source:"Offline erfasste Prüfreferenz"
  });
  document("logical","fixture","switch","show-relay");
  document("switch","show-relay","supply","distribution");
  document("supply","distribution","circuit",circuit);
  write("plan-set-load",{circuit,asset:exit.id,watts:5});
  assert.deepEqual(store.outputRestrictions().blockedLogicals,["fixture"]);
  assert.deepEqual(store.outputRestrictions().unresolvedPaths,["fixture"]);
  const destination = {kind:"artnet",host:"192.0.2.45",address:6};
  write("safety-output-save",{kind:"logical",target:"fixture",universe:3,destination,source:"Physisch dokumentierte Zuordnung"});
  const result = store.outputRestrictions();
  assert.deepEqual(result.unresolvedPaths,[]);
  assert.deepEqual(result.blockedUniverses,[3]);
  assert.deepEqual(result.blockedDestinations,[destination]);
  const snapshot = store.apply("snapshot");
  assert.equal(snapshot.planning.circuits[0].safety.classification,"independent");
  assert.equal(snapshot.assets.find(item=>item.id===light.id).safety.classification,"independent");
  assert.equal(snapshot.links[0].asset,light.id);
});

test("Sicherheitsanlagendokumentation und erfasste Prüfungen bleiben getrennt von Freigaben", t => {
  const {store,write} = memory(t);
  const {id} = write("create",{...device,code:"RL",maker:"Erfasster Testhersteller",serial:"Testnummer"})[0];
  const document = {asset:id,version:0,category:"Rettungszeichen",responsibleOffice:"Zuständige Stelle",ratedDuration:"Dokumentierte Dauer"};
  assert.throws(()=>write("safety-document-save",document),/zuerst/);
  write("safety-classify",independent(id,{approval:"pending"}));
  write("safety-document-save",document);
  assert.throws(()=>write("safety-document-save",document),{status:409});
  const inspection = {asset:id,type:"duration",performedOn:"2026-02-28",outcome:"defects",examiner:"Dokumentierte Fachperson"};
  assert.throws(()=>write("safety-inspection-add",inspection),/Pflichtfelder/);
  assert.throws(()=>write("safety-inspection-add",{...inspection,performedOn:"2026-02-30",defects:"Dokumentierter Testmangel"}),/Prüfdatum/);
  write("safety-inspection-add",{...inspection,defects:"Dokumentierter Testmangel",measured:"Erfasster Messwert",nextOn:"2027-01-02"});
  const {safety} = store.apply("snapshot");
  assert.equal(safety.documents[0].ratedDuration,"Dokumentierte Dauer");
  assert.equal(safety.inspections[0].measured,"Erfasster Messwert");
  assert.equal(safety.inspections[0].actor,"test-admin");
  assert.equal(safety.records[0].approval,"pending");
  assert.deepEqual(store.outputRestrictions().blockedDestinations,[]);
});

test("zusätzliche Notfallfreigabe verbindet geprüfte Patchwerte mit freigegebenem physischem Inventar", t => {
  const {store,write,approve} = memory(t);
  const {id} = write("create",{...device,code:"NBL"})[0];
  const supplemental = {classification:"supplemental", patch, emergencyAssignment:"Notfallplan 1"};
  assert.throws(()=>approve("logical","fixture",supplemental),/Gerätewerte/);
  assert.throws(()=>approve("logical","fixture",{...supplemental,verifiedValues:{3:64}}),/Gerätewert/);
  approve("logical","fixture",{...supplemental,verifiedValues:{1:64,2:0}});
  assert.equal(store.outputRestrictions().logicals[0].approved,false);
  approve("asset",id,{classification:"supplemental"});
  write("assign",{logical:"fixture",asset:id,profile:patch.profile,mode:patch.mode});
  const [logical] = store.outputRestrictions().logicals;
  assert.equal(logical.approved,true);
  assert.deepEqual(logical.patch,patch);
  assert.deepEqual(logical.verifiedValues,{1:64,2:0});
});

test("Worker verlangt ein persönliches Konto und trennt private Ausgabeeinschränkungen vom Inventar-API", async t => {
  const {file,remove} = database();
  const api = createInventoryApi(file,{});
  t.after(async () => { await api.close(); remove(); });
  const password = "Lokaler Offline Testzugang";
  const values = body(classification("logical","fixture"));
  await assert.rejects(api.run("safety-classify",values,"",false),{status:403});
  await api.run("auth-bootstrap",{username:"test-admin",password},"",false);
  const {token} = await api.run("auth-login",{username:"test-admin",password},"",false);
  await assert.rejects(api.run("output-restrictions",{},token,false),{status:403});
  await assert.rejects(api.run("safety-classify",values,token,true),{status:409});
  await api.run("safety-classify",values,token,false);
  const restrictions = await api.outputRestrictions();
  assert.equal(restrictions.logicals[0].id,"fixture");
  assert.equal(restrictions.logicals[0].approved,true);
});
