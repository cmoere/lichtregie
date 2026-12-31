"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {randomUUID} = require("node:crypto");
const {openInventory, idPattern} = require("../lib/inventory-store.cjs");
const {createInventoryApi} = require("../lib/inventory-api.cjs");

const body = values => ({request: randomUUID(), ...values});
const device = {kind:"device", code:"M", name:"Gerät für den Test", profile:"fixture:1", mode:"standard"};

function memory(t, options) {
  const db = openInventory(":memory:",options);
  t.after(db.close);
  let admin;
  return (action, data={})=>{
    if (action === "safety-classify") {
      admin ??= db.applyAccount("auth-bootstrap", {username:"testkonto",password:"Inventar-Pruefzugang"}, {username:"Testkonto"});
      return db.apply(action, body({...data,version:0,classification:"show",approval:"approved",
        source:"Testfreigabe",responsible:"Testverantwortung",powerSupply:"Dokumentierter Showstromkreis"}), admin);
    }
    return db.apply(action, body(data), "Testkonto");
  };
}

test("Inventarfotos sind auf 15 je Objekt begrenzt und stehen nicht als Bilddaten im Protokoll", t => {
  const apply = memory(t);
  const photo = {src:"data:image/jpeg;base64,/9j/2Q==",caption:"Anschlüsse"};
  const photos = Array(15).fill(photo);
  const [{id}] = apply("create",{kind:"cable",code:"DMX5",name:"Testkabel",photos});
  const saved = () => apply("snapshot").assets.find(item=>item.id===id);
  assert.deepEqual(saved().data.photos, photos);
  assert.throws(()=>apply("edit",{id,version:1,photos:[...photos,photo]}),/15/);
  apply("edit",{id,version:1,photos:[]});
  assert.equal(saved().data.photos, undefined);
  const {audit} = apply("snapshot");
  assert.deepEqual(audit.map(item=>item.body.details.photoCount), [0,15]);
  assert.doesNotMatch(JSON.stringify(audit), /data:image/);
});

test("inventarisiert einzeln, reserviert normalisierte Kennungen und erhält ID und Inventarnummer bei Archivierung", t => {
  const apply = memory(t);
  const items = apply("create",{...device,count:3});
  assert.deepEqual(items.map(item=>item.label),["M01","M02","M03"]);
  assert.deepEqual(items.map(item=>item.inventory),["LT-000001","LT-000002","LT-000003"]);
  assert.equal(new Set(items.map(item=>item.id)).size,3);
  assert.ok(items.every(item=>idPattern.test(item.id) && /[A-Z]/.test(item.id) && /[2-9]/.test(item.id)));
  apply("edit",{id:items[0].id,version:1,status:"archived"});
  assert.throws(()=>apply("edit",{id:items[1].id,version:1,label:"m0001"}),/reserviert/);
  const fourth = apply("create",device)[0];
  assert.equal(fourth.label,"M04");
  apply("edit",{id:items[0].id,version:2,status:"active",reason:"Nachweis erfasst"});
  assert.equal(apply("snapshot").assets.find(item=>item.id===items[0].id).inventory,items[0].inventory);
  assert.throws(()=>apply("edit",{id:items[0].id,version:1}),/inzwischen/);
});

test("erneute Aufträge sind atomar und kollidierende interne IDs werden neu gezogen", t => {
  const generated = ["ABCDEFGHJKLMNPQ2","ABCDEFGHJKLMNPQ2","ABCDEFGHJKLMNPQ3"].join("");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let index = 0;
  const db = openInventory(":memory:",{draw:()=>alphabet.indexOf(generated[index++])});
  t.after(db.close);
  const payload = body({...device,count:2});
  const first = db.apply("create",payload,"Testkonto");
  assert.deepEqual(first.map(item=>item.id),["ABCDEFGHJKLMNPQ2","ABCDEFGHJKLMNPQ3"]);
  assert.deepEqual(db.apply("create",payload,"Testkonto"),first);
  assert.throws(()=>db.apply("create",{...payload,count:3},"Testkonto"),/anderen Daten/);
  assert.equal(db.apply("snapshot").audit.length,1);
});

test("Gerätetausch hält logische Identität und protokolliert den Grund", t => {
  const apply = memory(t);
  const [a,b] = apply("create",{...device,count:2});
  const fixture = {logical:"legacy-1",profile:"fixture:1",mode:"standard"};
  apply("safety-classify",{kind:"logical",target:fixture.logical});
  for (const item of [a,b]) apply("safety-classify",{kind:"asset",target:item.id});
  assert.equal(apply("assign",{...fixture,asset:a.id}).asset,a.id);
  assert.throws(()=>apply("assign",{...fixture,logical:"legacy-2",asset:a.id}),/bereits/);
  assert.throws(()=>apply("assign",{...fixture,asset:b.id,profile:"andere:2",reason:"Tausch"}),/passen/);
  assert.throws(()=>apply("assign",{...fixture,asset:b.id}),/Pflichtfelder/);
  assert.equal(apply("assign",{...fixture,asset:b.id,reason:"Ersatzgerät"}).previous,a.id);
  const result = apply("snapshot");
  assert.equal(result.links[0].logical,"legacy-1");
  assert.equal(result.links[0].asset,b.id);
  assert.equal(result.audit[0].body.details.reason,"Ersatzgerät");
});

test("Kabelenden, belegte Ports und getrennte Planungsinstallationen", t => {
  const apply = memory(t);
  const [a,b,c] = apply("create",{...device,count:3});
  const [cable,second] = apply("create",{kind:"cable",code:"DMX5",name:"Testkabel",signal:"DMX",meters:10,count:2});
  assert.equal(cable.label,"DMX5-0001");
  const port = (asset,name,gender,direction,signal="DMX")=>apply("port",{asset:asset.id,name,gender,direction,signal,connector:"XLR 5"}).id;
  const endA = port(a,"OUT","female","out");
  const endB = port(b,"IN","male","in");
  const endC = port(c,"IN","male","in","Audio");
  const cableA = port(cable,"A","male","both");
  const cableB = port(cable,"B","female","both");
  const connection = {cable:cable.id,cableA,cableB,endA,endB};
  apply("connect",connection);
  assert.throws(()=>apply("connect",{...connection,endB:endC}),/Signal/);
  assert.throws(()=>apply("connect",{...connection,cable:second.id,cableA:port(second,"A","male","both"),cableB:port(second,"B","female","both")}),/belegt/);
  const plan = apply("plan",{title:"Alternative"});
  apply("connect",{...connection,installation:plan.key});
  assert.deepEqual(new Set(apply("snapshot").connections.map(row=>row.status)),new Set(["confirmed","planned"]));
  apply("disconnect",{installation:plan.key,cable:cable.id});
  assert.equal(apply("snapshot").connections[0].installation,"active");
});

test("zwei SQLite-Worker vergeben Nummern nebenläufig und erzeugen eine lesbare Sicherung", async t => {
  const directory = mkdtempSync(join(tmpdir(),"lichtregie-inventory-"));
  const file = join(directory,"test.sqlite");
  const env = {LICHTREGIE_INVENTORY_EDITOR_TOKEN:"edit",LICHTREGIE_INVENTORY_READER_TOKEN:"read"};
  const first = createInventoryApi(file,env);
  const second = createInventoryApi(file,env);
  t.after(async()=>{ await Promise.all([first.close(),second.close()]); rmSync(directory,{recursive:true,force:true}); });
  await assert.rejects(first.run("snapshot",{},"invalid",false), error=>error.status===403);
  await assert.rejects(first.run("create",body(device),"read",false), error=>error.status===403);
  await assert.rejects(first.run("assign",body({}),"edit",true), error=>error.status===409);
  const results = await Promise.all([first.run("create",body({...device,count:2}),"edit"),second.run("create",body({...device,count:2}),"edit")]);
  assert.deepEqual(results.flat().map(item=>item.label).sort(),["M01","M02","M03","M04"]);
  assert.equal((await second.run("snapshot",{},"read")).assets.length,4);
  assert.equal((await second.run("snapshot",{},"read")).readOnly,true);
  const asset = results[0][0];
  const label = await second.run("label",{id:asset.id},"read");
  assert.equal(label.value,"PGB:device:"+asset.id);
  assert.match(label.image,/^data:image\/png;base64,/);
  assert.deepEqual((await second.run("lookup",{value:label.value},"read")).ids,[asset.id]);
  await first.run("edit",body({id:asset.id,version:1,label:"M44"}),"edit");
  assert.deepEqual((await second.run("lookup",{value:asset.label},"read")).ids,[asset.id]);
  await assert.rejects(first.run("backup",{},"read"),error=>error.status===403);
  const {file: backup} = await first.run("backup",{},"edit");
  const restored = openInventory(backup);
  try {
    assert.deepEqual(restored.apply("snapshot").assets.map(item=>item.label).sort(),
      ["M01","M02","M03","M04"].filter(value=>value!==asset.label).concat("M44").sort());
  } finally { restored.close(); }
});
