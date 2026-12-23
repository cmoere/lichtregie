import test from "node:test";
import assert from "node:assert/strict";
import {readyForLoginTest} from "../public/login-light-test.mjs";

const route = {kind:"usb",profile:"eurolite-direct",path:"ftdi:TEST"};
const ready = {elapsed:65000,unlocked:true,appUnlocked:true,routes:[route],ports:[{path:route.path,direct:true}]};
test("login delay, both locks and physical USB assignment are mandatory",()=>{
  for (const change of [{elapsed:64999},{elapsed:NaN},{unlocked:false},{unlocked:undefined},{appUnlocked:false},
    {ports:[]},{ports:[{direct:true,path:"ftdi:OTHER"}]},{routes:[{kind:"virtual"}]}])
    assert.equal(readyForLoginTest({...ready,...change}),false);
  assert.equal(readyForLoginTest(ready),true);
  assert.equal(readyForLoginTest({...ready,routes:[{kind:"usb",path:"unused"},route]}),true);
});

import {scheduleLoginTest} from "../public/login-light-test.mjs";
function simulation(){
  let next;
  const s={time:0,count:0,valid:true,mac:true,app:true,ports:ready.ports};
  s.cancel=scheduleLoginTest({
    now:()=>s.time,valid:()=>s.valid,scan:async()=>s.ports,unlocked:async()=>s.mac,
    routes:()=>({appUnlocked:s.app,routes:ready.routes}),start:()=>s.count++,display:()=>{},
    later:(callback,delay)=>{next=async()=>{next=null;s.time+=delay;await callback();};}
  });
  s.tick=async()=>{if(next)await next();};
  return s;
}
test("login waits for both unlocks and late connection then fires exactly once",async()=>{
 const s=simulation();
 for(let i=0;i<64;i++)await s.tick();
 assert.equal(s.count,0);
 s.mac=false;await s.tick();assert.equal(s.count,0);
 s.mac=true;s.app=false;await s.tick();assert.equal(s.count,0);
 s.app=true;s.ports=[];await s.tick();assert.equal(s.count,0);
 s.ports=ready.ports;await s.tick();await s.tick();assert.equal(s.count,1);
});
test("manual takeover and skip cancel pending login tests",async()=>{
 for(const method of [s=>s.cancel(),s=>s.valid=false]){
  const s=simulation();method(s);
  for(let i=0;i<75;i++)await s.tick();
  assert.equal(s.count,0);
 }
});

import {loginRegistration,loginFlag} from "../lib/login-light-test.cjs";
import {existsSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
test("Mac registration is opt-in and reversible",t=>{
 const home=mkdtempSync(join(tmpdir(),"lichtregie-login-"));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 const setting=loginRegistration({app:{isPackaged:true},platform:"darwin",executable:"/Applications/Lichtregie.app/Contents/MacOS/Lichtregie",home});
 assert.equal(setting.enabled(),false);
 setting.set(true);
 assert.equal(setting.enabled(),true);
 setting.set(false);
 assert.equal(setting.enabled(),false);
});
test("Mac registration follows the app after it was moved",t=>{
 const home=mkdtempSync(join(tmpdir(),"lichtregie-login-"));
 t.after(()=>rmSync(home,{recursive:true,force:true}));
 const at=folder=>loginRegistration({app:{isPackaged:true},platform:"darwin",executable:`${folder}/Lichtregie.app/Contents/MacOS/Lichtregie`,home});
 const file=join(home,"Library","LaunchAgents","io.github.cmoere.lichtregie.login-test.plist");
 const before=at("/Users/pult/Downloads"), after=at("/Applications");
 before.set(true);
 assert.equal(after.enabled(),false);
 after.set(true);
 assert.equal(after.enabled(),true);
 assert.match(readFileSync(file,"utf8"),/<string>\/Applications\/Lichtregie\.app<\/string>/);
 before.set(true);
 after.set(false);
 assert.equal(existsSync(file),false);
});
test("Windows login test is distinct from normal startup",()=>{
 const executable="C:\\Apps\\Lichtregie.exe";
 let entries=[{name:"PGB Light",scope:"user",path:executable,args:[],enabled:true}];
 const app={isPackaged:true,getLoginItemSettings:()=>({launchItems:entries}),
   setLoginItemSettings(item){entries=entries.filter(e=>e.name!==item.name);if(item.openAtLogin) entries.push({...item,scope:"user"});}};
 const setting=loginRegistration({app,platform:"win32",executable,home:""});
 assert.equal(setting.enabled(),false);
 setting.set(true);
 assert.deepEqual(entries[1].args,[loginFlag]);
 setting.set(false);
 assert.equal(entries.length,1);
});
