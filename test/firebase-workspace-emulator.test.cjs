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
  await assert.rejects(verifier(404),{status:503,message:/Standarddatenbank/});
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
