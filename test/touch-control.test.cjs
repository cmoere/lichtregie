"use strict";

const assert = require("node:assert/strict");
const https = require("node:https");
const {test} = require("node:test");
const {createTouchControl} = require("../lib/touch-control.cjs");

test("iPad-Freigabe trennt den HTTPS-Endpunkt vom Lichtpult und akzeptiert nur ausgewählte Aktionen",async t=>{
  let allowed = true;
  const control = createTouchControl({
    addresses:()=>["127.0.0.1"],canControl:()=>allowed,readJson:async req=>{
      let raw = "";
      for await (const chunk of req) raw += chunk;
      return JSON.parse(raw);
    }
  });
  t.after(()=>control.stop());
  const {url,fingerprint,viewerUrl,viewerQr} = await control.start({address:"127.0.0.1",cues:[{id:"cue-1",name:"Bühne"}],
    faders:[{id:"master",name:"Grand Master"}]});
  const pairing = new URL(url);
  const authorization = "Bearer "+pairing.hash.slice(1);
  const request = (path,{token=authorization,origin=pairing.origin,body}={}) => new Promise((resolve,reject)=>{
    const req = https.request(pairing.origin+path,{rejectUnauthorized:false,method:body?"POST":"GET",
      headers:{authorization:token,origin,...(body?{"Content-Type":"application/json"}:{})}},response=>{
      assert.equal(response.socket.getPeerCertificate().fingerprint256,fingerprint);
      let data = "";
      response.on("data",chunk=>{data+=chunk;});
      response.on("end",()=>resolve({status:response.statusCode,body:data}));
    });
    req.on("error",reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
  assert.equal((await request("/")).status,200);
  assert.equal((await request("/api/state",{token:"Bearer wrong"})).status,401);
  assert.equal((await request("/api/state",{origin:"https://other.invalid"})).status,403);
  assert.equal((await request("/api/action",{body:{kind:"cue",id:"cue-1"}})).status,409);
  const snapshot = {ready:true,cues:["cue-1"],faders:[{id:"master",value:55}],active:null};
  assert.deepEqual(control.poll(snapshot).commands,[]);
  assert.ok(viewerUrl && viewerUrl!==url && viewerQr.startsWith("data:image/"));
  const token="Bearer "+new URL(viewerUrl).hash.slice(1);
  const remote=JSON.parse((await request("/api/state",{token})).body);
  assert.equal(remote.readOnly,true);
  assert.equal(remote.faders[0].value,55);
  assert.equal(JSON.parse((await request("/api/state")).body).readOnly,false);
  for(const body of [{kind:"cue",id:"cue-1"},{kind:"fader",id:"master",value:42}]) {
    assert.equal((await request("/api/action",{token,body})).status,403);
  }
  assert.deepEqual(control.poll(snapshot).commands,[]);
  assert.equal((await request("/api/action",{body:{kind:"cue",id:"cue-2"}})).status,400);
  assert.equal((await request("/api/action",{body:{kind:"fader",id:"master",value:120}})).status,400);
  assert.equal((await request("/api/action",{body:{kind:"cue",id:"cue-1"}})).status,202);
  assert.equal((await request("/api/action",{body:{kind:"fader",id:"master",value:42}})).status,202);
  assert.deepEqual(control.poll(snapshot).commands.map(({kind,id,value})=>[kind,id,value]),
    [["cue","cue-1",undefined],["fader","master",42]]);
  assert.deepEqual(control.poll(snapshot).commands,[]);
  allowed = false;
  assert.equal((await request("/api/action",{body:{kind:"cue",id:"cue-1"}})).status,409);
  assert.equal((await control.stop()).running,false);
});
