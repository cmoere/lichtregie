import test from "node:test";
import assert from "node:assert/strict";
import {normalizeLumiWork,preparation,addPrepared,contextualFixture,addressEvidence,handoverText} from "../public/lumi-work.mjs";
import {restoreProject} from "../public/show-model.mjs";
import {packShow} from "../public/show-project.mjs";

test("team tasks and verified knowledge survive project files; raw chat and URLs are discarded",()=>{
  const work=normalizeLumiWork({tasks:[
    {id:"one", title:"Aufbau", owner:"Regie", due:"2026-12-30",done:true,target:{kind:"view",id:"inventory"}},
    {id:"two", title:"Licht",target:{kind:"url",id:"https://invalid.example"}},
    {id:"one", title:"Duplicate"}
  ], notes:[{id:"note",title:"Altar",detail:"Geprüfter Modus",confirmed:"2026-12-29",chat:"privat"}],chat:["privat"]});
  assert.equal(work.tasks.length,2);
  assert.equal(work.tasks[1].target,null);
  assert.equal(Object.hasOwn(work.notes[0],"chat"),false);
  const local=restoreProject({version:2,fixtures:[],lights:[],cues:[],active:-1,master:100,blackout:true,projectName:"Kirche",lumiWork:work});
  assert.deepEqual(local.lumiWork,work);
  assert.deepEqual(packShow(local).project.lumiWork,work);
});
test("Sunday preparation reports only recorded storage and dark moves, shows sources and deduplicates tasks",()=>{
  const facts={project:{eventLog:{active:"sonntag",events:[{id:"sonntag",title:"Sonntag",day:"2027-01-03"}]}},
    program:{storage:["a"],fixtures:{a:{name:"PAR 4"}},cues:{b:{name:"Predigt",darkMove:{a:{}}}}}};
  const plan=preparation(facts,"de",[{level:"warning",text:"DMX-Adresse fehlt",action:"patch"}]);
  assert.equal(plan.title,"Sonntag");
  assert.ok(plan.rows.some(row=>row.detail==="PAR 4"&&row.source.includes("Lager")));
  assert.ok(plan.rows.some(row=>row.detail==="Predigt"));
  assert.ok(plan.rows.some(row=>row.detail==="DMX-Adresse fehlt" && row.target.id==="patch"));
  let id=0;
  let work=addPrepared(null,plan.rows,()=>String(++id));
  work.tasks[0].done=true;
  work.tasks[0].owner="Licht";
  assert.deepEqual(addPrepared(work,plan.rows,()=>String(++id)),work);
  const draft=handoverText(work,"Kirche");
  assert.match(draft,/- \[x\].*Licht/);
  assert.match(draft,/- \[ \].*PAR 4/);
  assert.ok(!preparation({program:{}}).rows.some(row=>row.target.id==="storage"));
});
test("context only resolves the selected fixture and exact occupied addresses",()=>{
  const facts={fixtures:[
    {id:"a",universe:1,start:1,end:3,addresses:[1,3]},
    {id:"b",universe:1,start:2,end:2,addresses:[2]},
    {id:"c",universe:1,start:3,end:3,addresses:[3]},
    {id:"d",universe:2,start:3,end:3,addresses:[3]}
  ]};
  assert.equal(contextualFixture({kind:"fixture",id:"missing"},facts),null);
  assert.equal(contextualFixture({kind:"fixture",id:"a"},facts).id,"a");
  assert.deepEqual(addressEvidence(facts,"a").peers.map(row=>row.id),["c"]);
});
