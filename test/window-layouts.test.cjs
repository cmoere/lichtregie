"use strict";

const assert=require("node:assert/strict");
const {test}=require("node:test");
const {mkdtempSync,rmSync}=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const {createWindowLayouts,visibleBounds}=require("../lib/window-layouts.cjs");

test("Benannte Anordnungen und der zuletzt offene Arbeitsplatz überleben einen Neustart",t=>{
  const directory=mkdtempSync(join(tmpdir(),"pgb-window-layout-"));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const layouts=createWindowLayouts(directory);
  const main={x:20,y:80,width:900,height:700,maximized:false};
  const stage={x:-1200,y:20,width:800,height:640,maximized:true};
  layouts.save("Probe",{main,stage});
  layouts.save("Live",{main});
  layouts.remember({main:{...main,y:200}});
  layouts.flush();
  const next=createWindowLayouts(directory);
  assert.deepEqual(next.status(),{active:"Live",names:["Live","Probe"]});
  assert.deepEqual(next.last,{main:{...main,y:200}});
  assert.deepEqual(next.select("Probe"),{main,stage});
  next.remove("Probe");
  assert.deepEqual(next.status(),{active:null,names:["Live"]});
});

test("Fenster bleiben nach Abziehen eines Bildschirms erreichbar",()=>{
  const monitors=[{x:0,y:0,width:1440,height:900},{x:-1280,y:0,width:1280,height:800}];
  const saved={x:-900,y:60,width:800,height:600};
  const defaults={width:760,height:590,minWidth:390,minHeight:350};
  assert.deepEqual(visibleBounds(saved,defaults,monitors),saved);
  assert.deepEqual(visibleBounds(saved,defaults,monitors.slice(0,1)),{width:760,height:590});
  assert.deepEqual(visibleBounds({x:1290,y:640,width:800,height:600},defaults,monitors),{x:640,y:300,width:800,height:600});
});
