import assert from "node:assert/strict";
import {test} from "node:test";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createDailyTestHistory,retention} from "../lib/daily-test-history.cjs";
import {collectTestFrame,makeTestReport,testReportCsv} from "../public/daily-test-report.mjs";
import {createPrintSources} from "../public/print-sources.mjs";

function runFixture() {
  const name = "=SUM(1+2)";
  const device = {id:"fixture",name,model:"Fixture RGBW",universe:1,start:1,planned:["red","green","tilt"],observed:new Set()};
  return {id:"542cc14d-aaff-4be8-8ee1-810e8e682f20",physical:true,automatic:true,
    project:"Bühne",installation:"Saal",startedAt:Date.now()-60000,baseline:{1:[0,0,127,0]},
    devices:[device],plan:[{universe:1,colors:[{role:"red",slot:0,fine:null},{role:"green",slot:1,fine:null}],
      axes:[{role:"tilt",slot:2,fine:3}]}],acknowledged:0,phases:new Set()};
}

test("der Testbericht erfasst bestätigte Änderungen und lässt unveränderte Funktionen offen",()=>{
  const run = runFixture();
  collectTestFrame(run,{1:[20,0,127,0]},6000);
  collectTestFrame(run,{1:[0,0,127,0]},18000);
  collectTestFrame(run,{1:[0,0,127,1]},51000);
  const report = makeTestReport(run,"complete",60020,{baseline:true});
  assert.equal(report.acknowledged,3);
  assert.deepEqual(report.phases,[0,1,4]);
  assert.deepEqual(report.devices[0].observed,["red","tilt"]);
  const csv = testReportCsv(report);
  assert.match(csv,/"'=SUM\(1\+2\)";"U01:001"/);
  const source = createPrintSources({dailyTestReport:report,state:{fixtures:[]},project:"Anderes Projekt"},null).get("daily-test");
  assert.equal(source.printDefaults.project,"Bühne");
  assert.equal(source.sections[1].entries[0].values.observed,"Rot, Tilt");
});

test("die lokale SQLite-Historie übersteht Neustarts und löscht Berichte am 60-Tage-Stichtag",()=>{
  const directory = mkdtempSync(join(tmpdir(),"pgb-daily-tests-"));
  const file = join(directory,"reports.sqlite");
  let now = Date.now()+1000;
  let store = createDailyTestHistory(file,{clock:()=>now});
  try {
    const report = makeTestReport(runFixture(),"complete",60000,{baseline:true});
    const old = {...report,id:"c0864579-4eba-4fa8-83df-93c0a640d826",
      startedAt:now-retention-1000,endedAt:now-retention+1,outcome:"interrupted",baseline:false};
    assert.deepEqual(store.run("save",report),report);
    store.run("save",old);
    assert.deepEqual(store.run("save",{...report,outcome:"cancelled"}),report);
    assert.throws(()=>store.run("save",{...report,physical:false}),/ungültige Daten/);
    assert.throws(()=>store.run("save",{...report,endedAt:now-retention}),/ungültige Daten/);
    assert.throws(()=>store.run("save",{...report,devices:[{...report.devices[0],observed:["pan"]}]}),/ungültige Daten/);
    store.close();
    now++;
    store = createDailyTestHistory(file,{clock:()=>now});
    assert.deepEqual(store.run("list").map(item=>item.id),[report.id]);
    assert.deepEqual(store.run("read",report.id),report);
    assert.throws(()=>store.run("read",old.id),{status:404});
    now = report.endedAt + retention;
    assert.deepEqual(store.run("list"),[]);
  } finally { store.close(); rmSync(directory,{recursive:true,force:true}); }
});
