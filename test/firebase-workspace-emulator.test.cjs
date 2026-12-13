"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {createFirebaseWorkspace,verifyPrivateDatabase}=require("../lib/firebase-workspace.cjs");
const settings=require("../lib/firebase-config.cjs");

const origin="http://127.0.0.1:9000/";
const ns=new URL(settings.databaseURL).hostname.split(".")[0];
const active=process.env.PGB_FIREBASE_EMULATOR==="1";
const password="Das-ist-nur-ein-Emulatorpasswort";

test("öffentliche Firebase-Daten sperren die Anmeldung vor dem Senden der Zugangsdaten",async t=>{
  const path="pgbLightV5/gemeinde/projects/show/draft";
  const verifier=status=>verifyPrivateDatabase(path,async(url,options)=>{
    assert.equal(url.origin,new URL(settings.databaseURL).origin);
    assert.equal(url.pathname,`/${path}.json`);
    assert.equal(url.searchParams.get("shallow"),"true");
    assert.equal(options.headers,undefined);
    return new Response(null,{status});
  });
  await verifier(401);
  await verifier(403);
  await assert.rejects(verifier(404),{status:503});
  const service=createFirebaseWorkspace({verifyAccess:()=>verifier(200),openClient:()=>assert.fail("Cloud-Anmeldung trotz offenem Lesezugriff")});
  t.after(()=>service.close());
  await assert.rejects(service.run("login",{organization:"gemeinde",project:"show",email:"test@example.test",password}),
    {status:403,message:/Lesen ohne Anmeldung/});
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
function rtdb(path,token,content) {
  const url=new URL(path+".json",origin);
  url.searchParams.set("ns",ns);
  if (token && token!=="owner") url.searchParams.set("auth",token);
  return fetch(url,{...(token==="owner"?{headers:{authorization:"Bearer owner"}}:{}),
    ...(content!==undefined?{method:"PUT",body:JSON.stringify(content)}:{})});
}
async function waitReady(service,token,revision) {
  for (let attempt=0;attempt<70;attempt++) {
    const status=await service.run("status",{token});
    if (status.connected && status.seen && (!revision || status.remote?.revision===revision)) return status;
    await new Promise(resolve=>setTimeout(resolve,80));
  }
  throw Error("Der RTDB-Emulator meldete keine vollständig synchronisierte Verbindung.");
}

test("Firebase-Emulator prüft Anmeldung, Rollen, Online-Revisionskonflikte und Zugriffsschutz",{skip:!active,timeout:35000},async t=>{
  const [editor,second,reader,stranger]=await Promise.all([createUser(),createUser(),createUser(),createUser()]);
  const organization=randomUUID();
  const project=randomUUID();
  const scope={organization,project};
  const base="pgbLightV5/"+organization;
  const path=base+"/projects/"+project;
  assert.equal((await rtdb(base,"owner",{
    members:{[editor.uid]:"admin",[second.uid]:"editor",[reader.uid]:"viewer",[stranger.uid]:"editor"},
    projects:{[project]:{members:{[editor.uid]:"editor",[second.uid]:"editor",[reader.uid]:"viewer"}}}
  })).status,200);

  const service=createFirebaseWorkspace({emulator:true});
  t.after(()=>service.close());
  const e=await service.run("login",{...scope,...editor});
  const s=await service.run("login",{...scope,...second});
  const r=await service.run("login",{...scope,...reader});
  await assert.rejects(service.run("login",{...scope,...stranger}),{status:403});
  await Promise.all([e,s,r].map(item=>waitReady(service,item.token)));
  assert.equal((await rtdb(path+"/draft")).ok,false);
  assert.equal((await rtdb(path+"/draft",stranger.idToken)).ok,false);
  assert.equal((await rtdb(path+"/members/"+stranger.uid,stranger.idToken,"editor")).ok,false);

  const draft={version:2,projectName:"Emulatorprobe",fixtures:[],cues:[],universes:[]};
  const options={project:draft,base:0};
  await assert.rejects(service.run("publish",{token:r.token,operation:randomUUID(),...options}),{status:403});
  const changed=await Promise.allSettled([e,s].map(session=>service.run("publish",{token:session.token,operation:randomUUID(),...options})));
  assert.equal(changed.filter(result=>result.status==="fulfilled").length,1);
  assert.equal(changed.find(result=>result.status==="rejected").reason.status,409);
  await waitReady(service,r.token,1);
  assert.equal((await service.run("read",{token:r.token})).project.projectName,draft.projectName);
  const next=await service.run("publish",{token:e.token,base:1,operation:randomUUID(),project:{...draft,projectName:"Geprüfter Entwurf"}});
  assert.equal(next.remote.revision,2);
  assert.equal((await rtdb(path+"/draft",editor.idToken,null)).ok,false);
  assert.equal((await rtdb(path+"/draft/author",reader.idToken,reader.uid)).ok,false);
});
