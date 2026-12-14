import {strict as assert} from "node:assert";
import {randomUUID} from "node:crypto";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import store from "../lib/inventory-store.cjs";
import api from "../lib/inventory-api.cjs";
import {protocolDay,protocolChecks} from "../public/protocol-model.mjs";
import {composePrintReport,createPrintSources,selectPrintRows} from "../public/print-sources.mjs";

const actor = {role:"admin",username:"Technikteam"};
const request = body => ({request:randomUUID(),...body});
const form = overrides => ({type:"general",status:"draft",title:"Lichttechnik-Team",day:"2026-12-13",
  project:{id:"project-1",name:"Bühne"},checks:[],...overrides});

test("speichert Geräteprüfung und übergreifende Protokolle unabhängig vom Projekt und über einen Neustart", t=>{
  const directory = mkdtempSync(join(tmpdir(),"pgb-protocols-"));
  const file = join(directory,"inventory.sqlite");
  let db = store.openInventory(file);
  t.after(()=>{db.close();rmSync(directory,{recursive:true,force:true});});
  const apply = (action,body) => db.apply(action,body,actor);
  const asset = apply("create",request({kind:"device",code:"M",name:"Bühnenkopf",maker:"Hersteller A",model:"Spot",
    serial:"S008",profile:"model:1",mode:"standard"}))[0];
  const content = request(form({type:"inspection",target:{kind:"asset",id:asset.id},title:"Prüfung Bühnenkopf",
    status:"recorded",author:"M. Test",checks:[{item:"Befestigung",outcome:"issue",notes:"Nachprüfung einplanen"}]}));
  const inspection = apply("protocol-save",content);
  assert.deepEqual(apply("protocol-save",content),inspection);
  assert.equal(inspection.issues,1);
  assert.equal(inspection.target.inventory,asset.inventory);
  assert.equal(inspection.target.serial,"S008");
  assert.equal(inspection.updatedBy,actor.username);
  const handover = apply("protocol-save",request(form({type:"handover",title:"Dienstübergabe",followUp:"Netzwerkplan aktualisieren"})));
  const logical = apply("protocol-save",request(form({type:"inspection",target:{kind:"fixture",id:"spot-left",
    installation:"active",name:"Links",dmx:"U01:001"},title:"Patchgerät geprüft"})));
  apply("edit",request({id:asset.id,version:1,name:"Bühnenkopf neu",label:"M37"}));
  assert.equal(apply("snapshot").operations.maintenance.length,0);
  assert.equal(apply("snapshot").assets.find(item=>item.id===asset.id).status,"storage");
  db.close();
  db = store.openInventory(file);
  assert.deepEqual(apply("protocol-get",{id:inspection.id}),inspection);
  assert.equal(apply("protocol-list",{scope:{kind:"asset",id:asset.id},query:"BÜHNENKOPF"}).entries[0].target.label,asset.label);
  assert.deepEqual(apply("protocol-list",{scope:"general"}).entries.map(row=>row.id),[handover.id]);
  assert.equal(apply("protocol-list",{scope:{kind:"fixture",id:"spot-left",project:"project-1"}}).entries[0].id,logical.id);
  assert.equal(apply("protocol-list",{scope:{kind:"fixture",id:"spot-left",project:"project-2"}}).entries.length,0);
  assert.equal(apply("protocol-list",{query:"Nachprüfung"}).entries.length,0);
});

test("prüft Rechte, Referenzen, Revisionskonflikte und idempotente Aufträge", async t=>{
  const directory = mkdtempSync(join(tmpdir(),"pgb-protocol-api-"));
  const inventory = api.createInventoryApi(join(directory,"inventory.sqlite"),{
    LICHTREGIE_INVENTORY_ADMIN_TOKEN:"test-admin",LICHTREGIE_INVENTORY_READER_TOKEN:"test-read"
  });
  t.after(async()=>{await inventory.close();rmSync(directory,{recursive:true,force:true});});
  const run = (action,body,token="test-admin")=>inventory.run(action,body,token,true);
  await assert.rejects(run("protocol-save",request(form()),"test-read"),{status:403});
  await assert.rejects(run("protocol-list",{},"wrong"),{status:403});
  for (const invalid of [{day:"2026-02-29"},{status:"recorded"},{type:"maintenance"},{checks:[{item:"Licht",outcome:"invented"}]}]) {
    await assert.rejects(run("protocol-save",request(form(invalid))),{status:400});
  }
  await assert.rejects(run("protocol-save",request(form({target:{kind:"asset",id:"UNKNOWN"}}))),{status:404});
  const previous = await run("protocol-save",request(form()));
  const edited = await run("protocol-save",request({...previous,title:"Neue Fassung"}));
  assert.equal(edited.revision,2);
  assert.equal(edited.created,previous.created);
  const stale = request({...previous,title:"Parallele Änderung"});
  await assert.rejects(run("protocol-save",stale),{status:409});
  const copy = await run("protocol-save",request(form({copyOf:previous.id,title:stale.title})));
  assert.notEqual(copy.id,previous.id);
  assert.equal(copy.revision,1);
  assert.equal((await run("protocol-get",{id:previous.id},"test-read")).title,edited.title);
  assert.equal((await run("protocol-list",{type:"general"},"test-read")).entries.length,2);
});

test("sortiert und paginiert gefilterte Protokolle ohne doppelte Einträge", t=>{
  const db = store.openInventory(":memory:");
  t.after(db.close);
  for (let day=1;day<=27;day++) {
    db.apply("protocol-save",request(form({day:`2026-12-${String(day).padStart(2,"0")}`,title:`Lichtdienst ${day}`})),actor);
  }
  const first = db.apply("protocol-list",{page:1,query:"LICHTDIENST"},actor);
  const second = db.apply("protocol-list",{page:2,query:"lichtdienst"},actor);
  assert.equal(first.entries.length,25);
  assert.ok(first.more);
  assert.equal(first.entries[0].title,"Lichtdienst 27");
  assert.deepEqual(second.entries.map(row=>row.title),["Lichtdienst 2","Lichtdienst 1"]);
  assert.equal(second.more,false);
});

test("bietet gerätebezogene Prüfpunkte und gibt gespeicherte Befunde als Druckbericht aus",()=>{
  assert.equal(protocolDay(new Date("2026-12-13T23:30:00Z")),"2026-12-14");
  assert.match(protocolChecks("inspection",{assetKind:"cable"})[0],/Zugentlastung/);
  assert.ok(protocolChecks("inspection",{topics:["movement"]}).some(item=>item.includes("Bewegungsbereich")));
  assert.ok(protocolChecks("inspection",{code:"N"}).some(item=>item.includes("Fluid")));
  const protocol = form({id:"PROTOKOLL202612",revision:2,author:"Kim",updated:"2026-12-13T10:00:00Z",updatedBy:"kim",
    type:"inspection",target:{kind:"asset",id:"ASSET202612",name:"Scheinwerfer",inventory:"LT-000005"},
    checks:[{item:"Bewegungsgrenzen",outcome:"issue",notes:"Genauer Befund"}],followUp:"Wartung am Montag"});
  const sources = createPrintSources({state:{},protocolData:{document:protocol,register:[protocol]}},null);
  const source = sources.get("protocol");
  assert.match(source.fileName,/LT-000005_PROTOKOLL202612$/);
  const parts = selectPrintRows(source);
  const enabled = new Map(parts.map(part=>[part.id,new Set(part.columns.map(col=>col.key))]));
  const output = composePrintReport(null,source,parts,enabled);
  assert.deepEqual(output.sections.map(section=>section.title),[
    "Protokolldaten","Gerät / Inventarobjekt","Prüfpunkte und Befunde","Zusammenfassung und Folgemaßnahmen"
  ]);
  assert.deepEqual(output.sections[2].rows[0],[{text:"Bewegungsgrenzen",literal:true},"Mangel",{text:"Genauer Befund",literal:true}]);
  assert.equal(selectPrintRows(source,{mode:"filtered",query:"genauer befund"})[2].entries.length,1);
  assert.equal(sources.get("protocol-register").sections[0].entries[0].values.id,protocol.id);
});
