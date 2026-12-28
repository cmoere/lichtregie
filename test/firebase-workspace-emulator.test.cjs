"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {createFirebaseWorkspace,verifyPrivateFirestore}=require("../lib/firebase-workspace.cjs");
const settings=require("../lib/firebase-config.cjs");

const database=`http://127.0.0.1:8080/v1/projects/${settings.projectId}/databases/(default)/documents`;
const active=process.env.PGB_FIREBASE_EMULATOR==="1";
const password="Das-ist-nur-ein-Emulatorpasswort";

test("die Vorabprüfung verwendet Firestore und sperrt öffentlich lesbare Projektdaten",async t=>{
  const scope={organization:"gemeinde",project:"show"};
  const verifier=status=>verifyPrivateFirestore(scope,async(url,options)=>{
    assert.equal(url.origin,"https://firestore.googleapis.com");
    assert.match(url.pathname,/\/pgbLightV7\/gemeinde\/projects\/show\/pgbLight(?:Drafts\/current|Releases)$/);
    assert.equal(options.headers,undefined);
    return new Response(null,{status});
  });
  await verifier(401);
  await verifier(403);
  await assert.rejects(verifier(404),{status:503,message:/Datenbank in der Cloud/});
  const service=createFirebaseWorkspace({verifyAccess:()=>verifier(200),openClient:()=>assert.fail("Anmeldung trotz offenem Firestore-Zugriff")});
  t.after(()=>service.close());
  await assert.rejects(service.run("login",{...scope,email:"test@example.test",password}),{status:403,message:/ohne Anmeldung/});
});

async function createUser() {
  const email=randomUUID()+"@example.test";
  const url="http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key="+settings.apiKey;
  const response=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.equal(response.status,200);
  const {localId:uid,idToken}=await response.json();
  return {email,password,uid,idToken};
}
function fsRequest(path,token,{method="GET",fields}={}) {
  const headers={"content-type":"application/json"};
  if (token) headers.authorization="Bearer "+token;
  return fetch(database+"/"+path,{method,headers,body:fields===undefined?undefined:JSON.stringify({fields})});
}
async function setRole(path,user,role) {
  const result=await fsRequest(path+"/members/"+user.uid,"owner",{method:"PATCH",fields:{role:{stringValue:role}}});
  assert.equal(result.status,200,await result.text());
}
async function waitReady(service,token,revision,approved=0) {
  for (let attempt=0;attempt<80;attempt++) {
    const status=await service.run("status",{token});
    if (status.connected && status.seen && (!revision || status.remote?.revision===revision) &&
      (!approved || status.approved?.revision===approved)) return status;
    await new Promise(resolve=>setTimeout(resolve,80));
  }
  throw Error("Der Firestore-Emulator hat keine bestätigte Revision gemeldet.");
}
async function denied(path,token,options) {
  const response=await fsRequest(path,token,options);
  assert.ok([401,403].includes(response.status),await response.text());
}

test("Firestore prüft Mitgliedschaft, Konflikte, atomare Empfangsbelege und unveränderliche Freigaben",{skip:!active,timeout:60000},async t=>{
  const [admin,programmer,reader,stranger,lead]=await Promise.all(Array.from({length:5},()=>createUser()));
  const scope={organization:randomUUID(),project:randomUUID()};
  const base="pgbLightV7/"+scope.organization;
  const path=base+"/projects/"+scope.project;
  const draftPath=path+"/pgbLightDrafts/current";
  const releasePath=path+"/pgbLightReleases";
  assert.equal((await fsRequest(path,"owner",{method:"PATCH",fields:{name:{stringValue:"Show"}}})).status,200);

  await Promise.all([[admin,"admin","editor"],[programmer,"editor","programmer"],[reader,"editor","operator"],[lead,"editor","lead"]]
    .flatMap(([user,orgRole,projectRole])=>[setRole(base,user,orgRole),setRole(path,user,projectRole)]));
  await setRole(base,stranger,"editor");
  let cursor=0;
  const cached=[];
  const service=createFirebaseWorkspace({emulator:true,releaseCursor:()=>cursor,saveReleaseCursor:(_,revision)=>{cursor=revision;},
    cacheRelease:(scope,entry)=>cached.push([scope,entry])});
  t.after(()=>service.close());
  const e=await service.run("login",{...scope,...admin});
  const p=await service.run("login",{...scope,...programmer});
  const r=await service.run("login",{...scope,...reader});
  const l=await service.run("login",{...scope,...lead});
  await assert.rejects(service.run("login",{...scope,...stranger}),{status:403});
  await Promise.all([e,p,r,l].map(item=>waitReady(service,item.token)));
  await denied(draftPath,null);
  await denied(releasePath+"?pageSize=1",null);
  await denied(draftPath,stranger.idToken);
  await denied(path+"/members/"+stranger.uid,stranger.idToken,{method:"PATCH",fields:{role:{stringValue:"lead"}}});
  await denied(path+"/members/"+reader.uid,programmer.idToken);

  const draft={version:2,projectName:"Emulatorprobe",fixtures:[],cues:[],universes:[]};
  const options={project:draft,base:0};
  await assert.rejects(service.run("publish",{token:r.token,operation:randomUUID(),...options}),{status:403});
  const attempts=[e,p].map(session=>({token:session.token,operation:randomUUID(),...options}));
  const changed=await Promise.allSettled(attempts.map(attempt=>service.run("publish",attempt)));
  assert.equal(changed.filter(result=>result.status==="fulfilled").length,1);
  assert.equal(changed.find(result=>result.status==="rejected").reason.status,409);
  await waitReady(service,r.token,1);
  assert.equal((await service.run("read",{token:r.token})).project.projectName,draft.projectName);
  await assert.rejects(service.run("approve",{token:e.token,revision:1}),{status:409});

  const musicShow={version:1,active:"wedding",profiles:{wedding:{brightness:40,mode:"osc"}},
    markers:[{id:"start",kind:"palette",ref:"gold",at:12,fade:2}],audioFile:"lokal.wav"};
  const next=await service.run("publish",{token:e.token,base:1,operation:randomUUID(),ready:true,project:{...draft,projectName:"Geprüfter Entwurf",musicShow}});
  assert.equal(next.receipt.revision,2);
  assert.equal(next.receipt.metadata.baseRevision,1);
  assert.equal(next.receipt.ready,true);
  const replay=await service.run("publish",attempts[changed.findIndex(result=>result.status==="fulfilled")]);
  assert.equal(replay.receipt.revision,1);
  assert.equal(replay.remote.revision,2);

  const saved=await fsRequest(draftPath,admin.idToken);
  assert.equal(saved.status,200);
  const {fields}=await saved.json();
  await denied(draftPath,admin.idToken,{method:"DELETE"});
  await denied(draftPath,reader.idToken,{method:"PATCH",fields:{...fields,author:{stringValue:reader.uid}}});
  await denied(draftPath,admin.idToken,{method:"PATCH",fields:{...fields,extra:{booleanValue:true}}});
  await denied(draftPath,admin.idToken,{method:"PATCH",fields:{...fields,payload:{integerValue:"9"}}});
  await denied(draftPath,admin.idToken,{method:"PATCH",fields:{...fields,revision:{integerValue:"3"}}});
  await denied(path+"/pgbLightReceipts/"+next.receipt.operation,admin.idToken,{method:"DELETE"});

  await waitReady(service,p.token,2);
  await assert.rejects(service.run("approve",{token:p.token,revision:2}),{status:403});
  await denied(releasePath+"/3",lead.idToken,{method:"PATCH",fields:{...fields,
    approvedBy:{stringValue:lead.uid},approvedAt:{timestampValue:new Date().toISOString()}}});
  await waitReady(service,l.token,2);
  const approved=await service.run("approve",{token:l.token,revision:2});
  assert.equal(approved.approvedBy,lead.uid);
  assert.equal(approved.project.projectName,"Geprüfter Entwurf");
  assert.equal(approved.project.musicShow.markers[0].at,12);
  assert.equal(approved.project.musicShow.profiles.wedding.mode,"osc");
  assert.equal(approved.project.musicShow.audioFile,undefined);
  assert.equal(cached[0][1].operation,next.receipt.operation);
  await waitReady(service,r.token,2,2);
  assert.deepEqual(await service.run("releases",{token:r.token}),{downloaded:2,count:1});
  assert.deepEqual(await service.run("releases",{token:r.token}),{downloaded:2,count:0});
  assert.equal(cached.length,2);
  await denied(releasePath+"/2",null);
  await denied(releasePath+"/2",stranger.idToken);
  await denied(releasePath+"/2",admin.idToken,{method:"DELETE"});
  await denied(releasePath+"/2",lead.idToken,{method:"PATCH",fields:{approvedBy:{stringValue:lead.uid}}});
});

const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {randomBytes}=require("node:crypto");
const {createSessionStore}=require("../lib/firebase-session-store.cjs");

async function emulatorScope(roles) {
  const users=await Promise.all(roles.map(()=>createUser()));
  const scope={organization:randomUUID(),project:randomUUID()};
  const base="pgbLightV7/"+scope.organization;
  const path=base+"/projects/"+scope.project;
  assert.equal((await fsRequest(path,"owner",{method:"PATCH",fields:{name:{stringValue:"Show"}}})).status,200);
  await Promise.all(roles.flatMap(([orgRole,projectRole],index)=>[
    orgRole && setRole(base,users[index],orgRole),projectRole && setRole(path,users[index],projectRole)].filter(Boolean)));
  return {users,scope,base,path};
}

test("große Projekte werden komprimiert synchronisiert",{skip:!active,timeout:60000},async t=>{
  const {users:[admin],scope}=await emulatorScope([["admin","lead"]]);
  const service=createFirebaseWorkspace({emulator:true});
  t.after(()=>service.close());
  const session=await service.run("login",{...scope,...admin});
  await waitReady(service,session.token);
  const notes="Lichtstimmung ".repeat(250000);
  const project={version:2,projectName:"Groß",fixtures:[],cues:[],universes:[],lightkey:{format:1,presets:{},notes}};
  assert.ok(JSON.stringify(project).length>3*1024*1024,"größer als ein Firestore-Dokument");
  const published=await service.run("publish",{token:session.token,base:0,operation:randomUUID(),project});
  assert.equal(published.receipt.revision,1);
  await waitReady(service,session.token,1);
  assert.equal((await service.run("read",{token:session.token})).project.lightkey.notes.length,notes.length);
});

test("angemeldet bleiben stellt die Sitzung nach einem Neustart wieder her",{skip:!active,timeout:60000},async t=>{
  const {users:[editor],scope}=await emulatorScope([["editor","programmer"]]);
  const folder=mkdtempSync(join(tmpdir(),"pgb-firebase-session-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const store=()=>createSessionStore({file:join(folder,"sessions.bin"),encrypt:text=>Buffer.from(text).reverse(),decrypt:buffer=>Buffer.from(buffer).reverse().toString()});
  const first=createFirebaseWorkspace({emulator:true,sessionStore:store()});
  const login=await first.run("login",{...scope,...editor,remember:true});
  assert.equal(login.remembered,true);
  await first.close();
  const second=createFirebaseWorkspace({emulator:true,sessionStore:store()});
  t.after(()=>second.close());
  assert.equal((await second.run("remembered")).entries[0].email,editor.email);
  const restored=await second.run("restore",scope);
  assert.equal(restored.uid,editor.uid);
  assert.equal(restored.writable,true);
  await second.run("logout",{token:restored.token});
  assert.deepEqual((await second.run("remembered")).entries,[]);
  await assert.rejects(second.run("restore",scope),{status:404});
});

test("Mitglieder, Rollen und Beitrittsanfragen in der App",{skip:!active,timeout:60000},async t=>{
  const {users:[admin,lead,programmer,newcomer],scope,base,path}=await emulatorScope([["admin","lead"],["editor","lead"],["editor","programmer"],[null,null]]);
  const service=createFirebaseWorkspace({emulator:true});
  t.after(()=>service.close());
  const failed=await service.run("login",{...scope,...newcomer}).catch(error=>error);
  assert.equal(failed.status,403);
  assert.equal(failed.canRequest,true);
  assert.deepEqual(await service.run("request-access",{...scope,...newcomer,name:"Neu",message:"Bitte freischalten"}),{requested:true,uid:newcomer.uid});
  const a=await service.run("login",{...scope,...admin});
  const l=await service.run("login",{...scope,...lead});
  const p=await service.run("login",{...scope,...programmer});
  const list=await service.run("members",{token:a.token});
  assert.equal(list.requests[0].email,newcomer.email);
  assert.ok(list.organization.some(member=>member.uid===lead.uid && member.role==="editor"));
  await assert.rejects(service.run("members",{token:p.token}),{status:403});
  await service.run("set-role",{token:a.token,level:"organization",uid:newcomer.uid,role:"editor",email:newcomer.email,name:"Neu"});
  const granted=await service.run("set-role",{token:a.token,level:"project",uid:newcomer.uid,role:"operator",email:newcomer.email,resolveRequest:true});
  assert.equal(granted.requests.length,0);
  assert.ok((await service.run("login",{...scope,...newcomer})).token);
  const leadView=await service.run("members",{token:l.token});
  assert.deepEqual(leadView.organization,[]);
  assert.ok(leadView.project.some(member=>member.uid===newcomer.uid && member.role==="operator"));
  await service.run("set-role",{token:l.token,level:"project",uid:newcomer.uid,role:"programmer"});
  await assert.rejects(service.run("set-role",{token:l.token,level:"organization",uid:newcomer.uid,role:"admin"}),{status:403});
  await assert.rejects(service.run("set-role",{token:a.token,level:"organization",uid:admin.uid,role:null}),{status:409});
  await assert.rejects(service.run("set-role",{token:l.token,level:"project",uid:lead.uid,role:"viewer"}),{status:409});
  await denied(base+"/members/"+admin.uid,admin.idToken,{method:"DELETE"});
  await denied(base+"/members/"+programmer.uid,lead.idToken,{method:"PATCH",fields:{role:{stringValue:"admin"},
    updatedBy:{stringValue:lead.uid},updatedAt:{timestampValue:new Date().toISOString()}}});
  await denied(path+"/members/"+lead.uid,programmer.idToken,{method:"DELETE"});
  await denied(base+"/accessRequests/"+admin.uid,newcomer.idToken,{method:"PATCH",fields:{email:{stringValue:newcomer.email}}});
  await service.run("set-role",{token:a.token,level:"project",uid:newcomer.uid,role:null});
  await assert.rejects(service.run("login",{...scope,...newcomer}),{status:403});
});

test("Inventar und Protokolle werden als geprüfte Revision übertragen",{skip:!active,timeout:120000},async t=>{
  const {users:[editor,viewer],scope,base}=await emulatorScope([["editor","programmer"],["viewer","viewer"]]);
  const database=randomBytes(2*1024*1024);
  let imported=null;
  const inventory={
    exportDatabase:async token=>{assert.equal(token,"inventar");return {data:database,counts:{assets:3,protocols:2,accounts:1}};},
    importDatabase:async(data,token)=>{assert.equal(token,"inventar");imported=data;return {replaced:true,backup:"/tmp/sicherung.sqlite"};}
  };
  const service=createFirebaseWorkspace({emulator:true,inventory});
  t.after(()=>service.close());
  const e=await service.run("login",{...scope,...editor});
  const v=await service.run("login",{...scope,...viewer});
  assert.equal(await service.run("inventory-status",{token:e.token}),null);
  await assert.rejects(service.run("inventory-upload",{token:v.token,inventoryToken:"inventar"}),{status:403});
  const first=await service.run("inventory-upload",{token:e.token,inventoryToken:"inventar",base:0,description:"Erster Stand"});
  assert.equal(first.revision,1);
  assert.ok(first.parts>=3);
  assert.equal(first.counts.protocols,2);
  const second=await service.run("inventory-upload",{token:e.token,inventoryToken:"inventar",base:1});
  assert.equal(second.revision,2);
  await assert.rejects(service.run("inventory-upload",{token:e.token,inventoryToken:"inventar",base:1}),{status:409});
  const result=await service.run("inventory-download",{token:v.token,inventoryToken:"inventar",revision:2});
  assert.equal(result.revision,2);
  assert.ok(imported.equals(database));
  const parts=await fsRequest(base+"/pgbLightInventoryParts?pageSize=300",editor.idToken);
  const uploads=new Set(((await parts.json()).documents ?? []).map(doc=>doc.fields.upload.stringValue));
  assert.deepEqual(uploads,new Set([first.upload,second.upload]),"ältere Uploads werden gelöscht");
  await denied(base+"/pgbLightInventoryParts/"+second.upload+"-0",editor.idToken,{method:"DELETE"});
  await denied(base+"/pgbLightInventory/current",viewer.idToken,{method:"DELETE"});
  await denied(base+"/pgbLightInventory/current",null);
});

test("Prüf-Links über HTTPS: Handy reicht über Firebase ein, der Rechner übernimmt ins Inventar",{skip:!active,timeout:60000},async t=>{
  const {createHash}=require("node:crypto");
  const [editor,viewer]=await Promise.all([createUser(),createUser()]);
  const scope={organization:randomUUID(),project:randomUUID()};
  const base="pgbLightV7/"+scope.organization;
  assert.equal((await fsRequest(base+"/projects/"+scope.project,"owner",{method:"PATCH",fields:{name:{stringValue:"Show"}}})).status,200);
  await Promise.all([setRole(base,editor,"editor"),setRole(base+"/projects/"+scope.project,editor,"programmer"),
    setRole(base,viewer,"viewer"),setRole(base+"/projects/"+scope.project,viewer,"viewer")]);
  const received=[];
  const service=createFirebaseWorkspace({emulator:true,inventory:{submitInspection:async body=>{received.push(body);return {id:"protokoll-1"};}}});
  t.after(()=>service.close());
  const session=await service.run("login",{...scope,...editor});
  await waitReady(service,session.token);
  assert.equal(service.cloudStatus().editor,true);
  const token="A".repeat(43);
  const id=createHash("sha256").update(token).digest("hex");
  const published=await service.relay.publish({token,open:{type:"inspection",target:{name:"PAR 1"}}});
  assert.equal(published.url,`https://cmoere.github.io/lichtregie/pruefung/#${token}`);
  // The phone (no account) reads the link and hands in the protocol in two parts.
  const head=await fsRequest("pgbLightRelay/"+id,null);
  assert.equal(head.status,200);
  assert.match((await head.json()).fields.open.stringValue,/PAR 1/);
  await denied("pgbLightRelay",null);
  const form=JSON.stringify({title:"Prüfung",notes:"x".repeat(10)});
  for (const [index,chunk] of [form.slice(0,10),form.slice(10)].entries()) {
    const part=await fsRequest(`pgbLightRelay/${id}/parts/abcdefgh-${index}`,null,{method:"PATCH",fields:{data:{stringValue:chunk}}});
    assert.equal(part.status,200,await part.text());
  }
  await denied(`pgbLightRelay/${id}/parts/abcdefgh-0`,null,{method:"PATCH",fields:{data:{stringValue:"überschreiben"}}});
  await denied(`pgbLightRelay/${id}/parts/abcdefgh-0`,viewer.idToken);
  const submission=await fetch(database+`/pgbLightRelay/${id}/submission?documentId=current`,{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({fields:{parts:{integerValue:"2"},attempt:{stringValue:"abcdefgh"},sha256:{stringValue:createHash("sha256").update(form).digest("hex")},
      createdAt:{timestampValue:new Date().toISOString()}}})});
  // createdAt must be the server time: a client time is refused, the server timestamp is accepted.
  assert.ok([400,403].includes(submission.status));
  const commit=await fetch(database.replace("/documents","/documents:commit"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({writes:[{
    update:{name:`projects/${settings.projectId}/databases/(default)/documents/pgbLightRelay/${id}/submission/current`,
      fields:{parts:{integerValue:"2"},attempt:{stringValue:"abcdefgh"},sha256:{stringValue:createHash("sha256").update(form).digest("hex")}}},
    updateTransforms:[{fieldPath:"createdAt",setToServerValue:"REQUEST_TIME"}]}]})});
  assert.equal(commit.status,200,await commit.text());
  await denied(`pgbLightRelay/${id}/parts/zzzzzzzz-0`,null,{method:"PATCH",fields:{data:{stringValue:"zu spät"}}});
  await service.relay.poll();
  assert.equal(received.length,1);
  assert.deepEqual(received[0],{token,form:JSON.parse(form)});
  const done=await (await fsRequest("pgbLightRelay/"+id,null)).json();
  assert.equal(JSON.parse(done.fields.receipt.stringValue).id,"protokoll-1");
  assert.equal((await fsRequest(`pgbLightRelay/${id}/submission/current`,editor.idToken)).status,404,"Einreichung aufgeräumt");
  // A viewer may not publish links; strangers may not change receipts.
  await denied("pgbLightRelay/"+"b".repeat(64),viewer.idToken,{method:"PATCH",fields:{org:{stringValue:scope.organization}}});
  await denied("pgbLightRelay/"+id,null,{method:"PATCH",fields:{receipt:{stringValue:"gefälscht"}}});
  await service.relay.remove(token);
  assert.equal((await fsRequest("pgbLightRelay/"+id,null)).status,404,"widerrufen");
});

test("Online-Szenenplan: Bearbeiter speichern mit Revision, Leser nur lesen",{skip:!active,timeout:60000},async t=>{
  const [editor,viewer]=await Promise.all([createUser(),createUser()]);
  const scope={organization:randomUUID(),project:randomUUID()};
  const base="pgbLightV7/"+scope.organization;
  assert.equal((await fsRequest(base+"/projects/"+scope.project,"owner",{method:"PATCH",fields:{name:{stringValue:"Show"}}})).status,200);
  await Promise.all([setRole(base,editor,"editor"),setRole(base+"/projects/"+scope.project,editor,"programmer"),
    setRole(base,viewer,"viewer"),setRole(base+"/projects/"+scope.project,viewer,"viewer")]);
  const service=createFirebaseWorkspace({emulator:true});
  t.after(()=>service.close());
  const session=await service.run("login",{...scope,...editor});
  await waitReady(service,session.token);
  assert.deepEqual(await service.plan.read(),{revision:0,fixtures:[],scenes:[],organization:scope.organization});
  const scenes=[{name:"Predigt",fade:2,lights:[{level:80,color:"#ffcc88"}]}];
  assert.deepEqual(await service.plan.save({revision:0,fixtures:[{id:"par-1",name:"PAR 1"}],scenes}),{revision:1});
  // The rules accept handing over the sign-in, and the page may delete it again.
  const handover=await service.webLogin({page:"kabelplan"});
  assert.match(handover.url,/\/kabelplan\/#pgb=[A-Za-z0-9_-]{43}$/);
  await service.relay.remove(handover.url.split("#pgb=")[1]);
  // User names live in the same collection: created once, readable before the sign-in, removed with the change.
  const name="licht-"+randomUUID().slice(0,8);
  assert.equal((await service.run("set-login-name",{token:session.token,name})).loginName,name);
  const second=await service.run("login",{...scope,email:name.toUpperCase(),password});
  assert.equal(second.loginName,name);
  await service.run("set-login-name",{token:session.token,name:""});
  await assert.rejects(service.run("login",{...scope,email:name,password}),{status:401});
  await assert.rejects(service.plan.save({revision:0,fixtures:[],scenes:[]}),{status:409});
  const plan=await service.plan.read();
  assert.equal(plan.revision,1);
  assert.deepEqual(plan.scenes,scenes);
  assert.equal((await fsRequest(base+"/scenePlan/current",viewer.idToken)).status,200,"Leser dürfen lesen");
  await denied(base+"/scenePlan/current",viewer.idToken,{method:"PATCH",fields:{revision:{integerValue:"2"}}});
  await denied(base+"/scenePlan/current",null);
});
