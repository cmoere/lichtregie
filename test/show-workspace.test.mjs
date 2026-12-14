import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {createShowWorkspace} from "../lib/show-workspace.cjs";
import {applyShowProgramming,compareInstallation,offlineShow,packShow} from "../public/show-project.mjs";
import {mergeShows} from "../public/show-merge.mjs";
import {macroCommands,newLight,restoreProject} from "../public/show-model.mjs";

function project() {
  const fixtures=[
    {id:"front",name:"Frontlicht",profile:"dimmer",channels:[1],x:20,y:25},
    {id:"back",name:"Hinterlicht",profile:"dimmer",channels:[2],x:70,y:50}
  ];
  const cue={id:"song",revision:1,name:"Lied",fade:1,lights:fixtures.map((_,index)=>({...newLight(),level:35+index*15}))};
  return {version:2,showId:"show",cueListId:"regular",cueListName:"Gottesdienst",cueListRevision:1,
    cues:[cue],cueLists:[{id:"rehearsal",revision:1,name:"Probe",cues:[{...structuredClone(cue),id:"rehearsal-song"}]}],
    projectName:"Sonntag",fixtures,active:0,blackout:false,master:95,lights:cue.lights,
    universes:[{id:1,name:"Bühne",kind:"artnet",host:"192.168.10.3",address:0}],
    presets:[{id:"brightness",revision:1,name:"Helligkeit",kind:"level",lights:{front:cue.lights[0]}}],
    macros:[{id:"macro",name:"Front",revision:1,steps:["SELECT front","AT 40"]}]};
}

test("SQLite speichert Entwurf, Programmer, Vormerkung und bestätigte Freigabe über einen Neustart",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"pgb-shows-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,"shows.sqlite");
  let active=true;
  const initial=createShowWorkspace(path,{offlineShow,isBusy:()=>active});
  let id;
  let workstation;
  const scope={organization:"pgb",project:"church",revision:2};
  try {
    assert.throws(()=>initial.assertPhysical(),{status:403});
    assert.throws(()=>initial.run("remote"),{status:409});
    active=false;
    assert.equal(initial.local().authorized,true);
    initial.assertPhysical();
    workstation=initial.run("remote").workstation;
    assert.throws(()=>initial.assertPhysical(),{status:403});
    ({id}=initial.run("create",{project:project()}));
    assert.equal(initial.run("checkpoint",{id,base:1,note:"Beginn"}).revision,1);
    const changed={...project(),projectName:"Abend"};
    assert.equal(initial.run("save",{id,base:1,project:changed,working:{lights:changed.lights,dirty:true}}).revision,2);
    assert.throws(()=>initial.run("save",{id,base:1,project:project()}),{status:409});
    initial.run("queue",{scope:"person:pgb:church",value:{pending:{operation:"unique",base:1,project:offlineShow(changed)}}});
    initial.cacheRelease(scope,{revision:2,name:"Abend",approvedAt:100,approvedBy:"leitung",project:changed});
    initial.cacheRelease(scope,{revision:2,name:"Fremde Version",approvedAt:200,approvedBy:"leitung",project:project()});
    initial.saveReleaseCursor(scope,2);
    initial.saveReleaseCursor(scope,1);
    assert.throws(()=>initial.run("applied",scope),{status:403});
  } finally {initial.close();}
  const legacy=new DatabaseSync(path);
  try {
    legacy.prepare("INSERT INTO released VALUES (?,?,?,?,?)").run(scope.organization,scope.project,scope.revision,
      JSON.stringify({revision:2,name:"Frühere Freigabe",approvedAt:80,project:offlineShow(project())}),null);
  } finally {legacy.close();}
  const reopened=createShowWorkspace(path,{offlineShow});
  try {
    assert.deepEqual(reopened.status(),{mode:"remote",remoteOnly:false,authorized:true,workstation,active:id});
    assert.throws(()=>reopened.assertPhysical(),{status:403});
    assert.equal(reopened.run("read",{id}).project.projectName,"Abend");
    assert.equal(reopened.run("read",{id}).working.lights[0].level,35);
    assert.equal(reopened.run("queue",{scope:"person:pgb:church"}).pending.operation,"unique");
    assert.equal(reopened.run("release",scope).name,"Abend");
    assert.equal(reopened.run("release",scope).applied,null);
    assert.equal(reopened.releaseCursor(scope),2);
    assert.equal(reopened.run("release",{...scope,source:"rtdb"}).name,"Frühere Freigabe");
    assert.deepEqual(reopened.run("releases").map(item=>item.source),["firestore","rtdb"]);
    assert.equal(reopened.run("restore",{id,base:2,revision:1}).project.projectName,"Sonntag");
    assert.deepEqual(reopened.run("history",{id}).map(item=>item.revision),[2,1]);
    reopened.local();
    assert.throws(()=>reopened.run("applied",{...scope,source:"rtdb"}),{status:403});
    reopened.run("applied",scope);
    assert.ok(reopened.run("release",scope).applied>0);
  } finally {reopened.close();}
  const restricted=createShowWorkspace(path,{offlineShow,remoteOnly:true});
  try {
    assert.throws(()=>restricted.local(),{status:403});
    assert.throws(()=>restricted.assertPhysical(),{status:403});
  } finally {restricted.close();}
});

test("Projektpakete halten die Lichtprogrammierung und entfernen Ausgaberouten sowie Laufzeitwerte",()=>{
  const original=project();
  original.fixtures[0].movementLimits={pan:[5,55]};
  original.apiKey="darf nicht mit";
  const packed=packShow(original);
  assert.equal(packed.format,"pgb-light-project");
  assert.equal(packed.schema,1);
  assert.deepEqual(packed.project.universes,[{id:1,name:"Bühne",kind:"virtual"}]);
  assert.equal(packed.project.fixtures[0].movementLimits,undefined);
  assert.equal(packed.project.apiKey,undefined);
  assert.equal(packed.project.active,-1);
  assert.equal(packed.project.lights[0].level,0);
  assert.equal(packed.project.cues[0].lights[0].level,35);
  assert.equal(packed.project.cueLists[0].cues[0].lights[1].level,50);
  assert.equal(packed.project.macros[0].steps[1],"AT 40");
  assert.throws(()=>packShow({...packed,schema:2}),/Dateiformat/);
  assert.throws(()=>macroCommands("SELECT front; GO"),/Live-Steuerung/);
});

test("Freigabe behält lokale Adressen und ordnet Szenen und Cue-Listen den Geräte-IDs zu",()=>{
  const source=project();
  const installed=restoreProject({...source,fixtures:[
    {...source.fixtures[1],universe:2,channels:[21]},
    {...source.fixtures[0],channels:[33],groups:["Saal"],x:40}],
    universes:[...source.universes,{id:2,name:"Saal",kind:"virtual"}]});
  const incoming=restoreProject(offlineShow(source));
  const result=compareInstallation(installed,incoming);
  assert.equal(result.errors.length,0);
  assert.ok(result.notices.some(item=>item.includes("gespeicherte Adresse")));
  const applied=applyShowProgramming(installed,incoming);
  assert.equal(applied.fixtures[0].channels[0],21);
  assert.equal(applied.universes[0].host,source.universes[0].host);
  assert.deepEqual(applied.cues[0].lights.map(light=>light.level),[50,35]);
  assert.deepEqual(applied.cueLists[0].cues[0].lights.map(light=>light.level),[50,35]);
  assert.equal(applied.active,-1);
  assert.equal(applied.blackout,true);
  installed.fixtures[0].profile="moving";
  assert.throws(()=>applyShowProgramming(installed,incoming),/anderes Profil/);
});

test("die Zusammenführung kombiniert unabhängige Änderungen und zeigt beide konkurrierenden Werte",()=>{
  const base=offlineShow(project());
  const local=structuredClone(base);
  const remote=structuredClone(base);
  local.cues[0].lights[0].level=50;
  remote.cues[0].lights[1].color="#00ff00";
  local.fixtures[0].groups=["Vorne"];
  remote.fixtures[1].groups=["Hinten"];
  let result=mergeShows(base,local,remote);
  assert.deepEqual(result.conflicts,[]);
  assert.equal(result.project.cues[0].lights[0].level,50);
  assert.equal(result.project.cues[0].lights[1].color,"#00ff00");
  assert.deepEqual(result.project.fixtures.map(device=>device.groups),[["Vorne"],["Hinten"]]);
  remote.cues[0].lights[0].level=80;
  result=mergeShows(base,local,remote);
  assert.equal(result.conflicts.length,1);
  const [entry]=result.conflicts;
  assert.deepEqual(entry.path,["cues","song","lights","front","level"]);
  assert.deepEqual([entry.before,entry.local,entry.remote],[35,50,80]);
  const resolved=mergeShows(base,local,remote,{[entry.key]:"remote"});
  assert.equal(resolved.project.cues[0].lights[0].level,80);
  assert.equal(resolved.conflicts.length,0);
});
