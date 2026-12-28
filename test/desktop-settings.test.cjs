"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {mkdirSync,mkdtempSync,rmSync,writeFileSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createDesktopSettings} = require("../lib/desktop-settings.cjs");

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(),"pgb-desktop-settings-"));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const ids = new Set();
  const powerSaveBlocker = {
    start(type) {
      assert.equal(type,"prevent-display-sleep");
      ids.add(0);
      return 0;
    },
    isStarted: id=>ids.has(id),
    stop: id=>ids.delete(id)
  };
  const make = options=>createDesktopSettings({app:{isPackaged:false},powerSaveBlocker,
    directory,platform:"linux",executable:"/pgb/light",...options});
  return {make,directory,ids};
}

test("speichert Wachhaltemodus über Neustarts und gibt ihn beim Beenden frei",t=>{
  const {make,ids} = fixture(t);
  const first = make();
  first.start();
  assert.equal(first.status().wakeActive,false);
  assert.equal(first.update("keepAwake",true).wakeActive,true);
  first.update("keepAwake",true);
  assert.equal(ids.size,1);
  first.stop();
  assert.equal(ids.size,0);

  const second = make();
  second.start();
  assert.equal(second.status().wakeRequested,true);
  assert.equal(second.status().wakeActive,true);
  assert.equal(second.update("keepAwake",false).wakeActive,false);
  second.stop();

  const third = make();
  third.start();
  assert.equal(third.status().wakeRequested,false);
  assert.throws(()=>third.update("keepAwake","true"),/Ungültige/);
});

test("lässt den Wachhaltemodus bei einem Speicherfehler im vorherigen Zustand",t=>{
  const {make,directory,ids} = fixture(t);
  const settings = make();
  settings.start();
  mkdirSync(join(directory,"desktop-settings.json"));
  assert.throws(()=>settings.update("keepAwake",true),/nicht gespeichert/);
  assert.equal(settings.status().wakeRequested,false);
  assert.equal(ids.size,0);
  rmSync(join(directory,"desktop-settings.json"),{recursive:true});
  writeFileSync(join(directory,"desktop-settings.json"),"kein JSON");
  settings.start();
  assert.match(settings.status().wakeProblem,/nicht geladen/);
});

test("registriert den passenden Windows-Benutzerstart und liest dessen Freigabe zurück",t=>{
  const {make} = fixture(t);
  const path = "C:\\Program Files\\Lichtregie\\Lichtregie.exe";
  let registered;
  const unrelated = {scope:"machine",name:"Andere App",path,args:[],enabled:true};
  const app = {
    isPackaged:true,
    getLoginItemSettings(options) {
      assert.deepEqual(options,{path,args:[]});
      return {launchItems:[unrelated,...(registered ? [registered] : [])]};
    },
    setLoginItemSettings(options) {
      assert.deepEqual(options,{path,args:[],name:"PGB Light",openAtLogin:options.openAtLogin,enabled:options.openAtLogin});
      registered = options.openAtLogin ? {scope:"user",name:options.name,path,args:[],enabled:true} : undefined;
    }
  };
  const settings = make({app,platform:"win32",executable:path});
  assert.equal(settings.status().login,"off");
  assert.equal(settings.update("login",true).login,"on");
  registered.enabled = false;
  assert.equal(settings.status().login,"approval");
  assert.equal(settings.update("login",false).login,"off");
});

test("zeigt ausstehende macOS-Freigaben und meldet nicht bestätigte Änderungen",t=>{
  const {make} = fixture(t);
  let mode = "not-registered";
  const app = {isPackaged:true,getLoginItemSettings:()=>({status:mode}),setLoginItemSettings({openAtLogin}) {
    mode = openAtLogin ? "requires-approval" : "not-registered";
  }};
  const settings = make({app,platform:"darwin"});
  assert.equal(settings.status().login,"off");
  assert.equal(settings.update("login",true).login,"approval");
  mode = "enabled";
  assert.equal(settings.status().login,"on");
  assert.equal(settings.update("login",false).login,"off");
  app.setLoginItemSettings = ()=>{};
  assert.throws(()=>settings.update("login",true),/nicht bestätigt/);
  assert.equal(make({app,platform:"darwin",allowLogin:false}).status().login,"unavailable");
  assert.equal(make().status().login,"unavailable");
});

test("öffnet im Vollbild, bis es abgeschaltet wird, und behält dabei den Wachhaltemodus",t=>{
  const {make,directory} = fixture(t);
  const first = make();
  first.start();
  assert.equal(first.status().fullScreen,true);
  first.update("keepAwake",true);
  assert.equal(first.update("fullScreen",false).fullScreen,false);
  first.stop();
  const second = make();
  second.start();
  assert.deepEqual([second.status().fullScreen,second.status().wakeRequested],[false,true]);
  second.update("keepAwake",false);
  second.stop();
  const third = make();
  third.start();
  assert.equal(third.status().fullScreen,false);
  // Settings from before this choice existed.
  writeFileSync(join(directory,"desktop-settings.json"),'{"keepAwake":false}');
  const old = make();
  old.start();
  assert.equal(old.status().fullScreen,true);
});

test("merkt sich die Größe der Oberfläche und nimmt nur die angebotenen Werte",t=>{
  const {make,directory} = fixture(t);
  const first = make();
  first.start();
  assert.equal(first.status().size,1);
  assert.equal(first.update("size",1.25).size,1.25);
  first.update("fullScreen",false);
  for (const value of [2,0,"1.1",true,NaN]) assert.throws(()=>first.update("size",value),/Ungültige/);
  first.stop();
  const second = make();
  second.start();
  assert.equal(second.status().size,1.25);
  assert.equal(second.status().fullScreen,false);
  second.stop();
  writeFileSync(join(directory,"desktop-settings.json"),JSON.stringify({size:9}));
  const third = make();
  third.start();
  assert.equal(third.status().size,1);
  third.stop();
});
