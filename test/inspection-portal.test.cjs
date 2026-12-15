"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {randomUUID} = require("node:crypto");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {openInventory} = require("../lib/inventory-store.cjs");
const {createInventoryApi} = require("../lib/inventory-api.cjs");
const {createInspectionPortal} = require("../lib/inspection-portal.cjs");

const jpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ4BwW//2Q==";
const admin = {role:"admin",username:"Technikteam"};
const readOnly = {role:"viewer",username:"Nur Lesen"};
const form = {title:"Webprüfung",day:"2026-12-14",author:"F. Prüfung",checks:[{item:"Gehäuse",outcome:"issue",notes:"Kratzer"}],
  photos:[{src:jpeg,caption:"Kratzer am Gehäuse"}]};

test("Prüf-Link schreibt genau ein Geräteprotokoll mit Fotos und verrät keine Inventarhistorie",async t=>{
  const directory = mkdtempSync(join(tmpdir(),"pgb-inspection-store-"));
  const file = join(directory,"inventory.sqlite");
  let store = openInventory(file);
  t.after(()=>{store.close();rmSync(directory,{recursive:true,force:true});});
  const [asset] = store.apply("create",{kind:"device",code:"M",name:"Moving Head",serial:"VERTRAULICH",request:randomUUID()},admin);
  const target = {kind:"asset",id:asset.id};
  assert.throws(()=>store.apply("inspection-issue",{type:"inspection",target},readOnly),{status:403});
  const {token,expires} = store.apply("inspection-issue",{type:"inspection",target},admin);
  assert.ok(expires>Date.now());
  store.close();
  store = openInventory(file);
  const info = store.inspectionLink({token});
  assert.equal(info.target.inventory,asset.inventory);
  assert.equal(info.target.serial,undefined);
  assert.throws(()=>store.submitInspection({token,form:{...form,photos:[{src:"data:image/svg+xml;base64,AAAA"}]}}),{status:400});
  const hugePhoto = Buffer.from(jpeg.split(",")[1],"base64");
  const marker = hugePhoto.indexOf(Buffer.from([0xff,0xc0]));
  hugePhoto.writeUInt16BE(6000,marker+7);
  assert.throws(()=>store.submitInspection({token,form:{...form,
    photos:[{src:"data:image/jpeg;base64,"+hugePhoto.toString("base64")}]} }),{status:400});
  const body = {...form,id:"foreign",type:"general",status:"draft",target:null};
  const receipt = store.submitInspection({token,form:body});
  assert.deepEqual(store.submitInspection({token,form:body}),receipt);
  assert.throws(()=>store.submitInspection({token,form:{...form,title:"Neuer Versuch"}}),{status:409});
  assert.deepEqual(store.inspectionLink({token}),{receipt});
  const saved = store.apply("protocol-get",receipt,readOnly);
  assert.deepEqual(saved.photos,form.photos);
  assert.equal(saved.target.id,asset.id);
  assert.equal(saved.type,"inspection");
  assert.equal(saved.web,true);
  assert.equal(saved.status,"recorded");
  assert.equal(store.apply("protocol-list",{scope:target},readOnly).entries[0].photoCount,1);
  assert.ok(!JSON.stringify(store.apply("protocol-list",{scope:target},readOnly)).includes(jpeg));
  const {composePrintReport,createPrintSources,selectPrintRows} = await import("../public/print-sources.mjs");
  const source = createPrintSources({state:{},protocolData:{document:saved}},null).get("protocol");
  const parts = selectPrintRows(source);
  const columns = new Map(parts.map(part=>[part.id,new Set(part.columns.map(col=>col.key))]));
  const printed = composePrintReport(null,source,parts,columns);
  const photo = printed.sections.find(section=>section.photo);
  assert.equal(photo.image.src,jpeg);
  assert.equal(photo.caption,form.photos[0].caption);
  columns.get("protocol-photos").clear();
  assert.ok(!composePrintReport(null,source,parts,columns).sections.some(section=>section.photo));
  store.apply("inspection-revoke",{token},admin);
  assert.throws(()=>store.inspectionLink({token}),{status:404});
  assert.equal(store.apply("protocol-get",receipt,readOnly).id,receipt.id);
});

test("separates Prüfportal nimmt Handy-Protokolle an und bietet keine Steuerungs- oder Inventar-Endpunkte",async t=>{
  const directory = mkdtempSync(join(tmpdir(),"pgb-inspection-http-"));
  const inventory = createInventoryApi(join(directory,"inventory.sqlite"),{});
  const files = new Map([["/pruefung",{body:"<h1>Prüfprotokoll</h1>",type:"text/html"}],
    ["/app.js",{body:"lokales Lichtpult",type:"text/javascript"}]]);
  const readJson = async req=>{
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks).toString());
  };
  const respond = (res,status,value,mime="application/json")=>{
    res.writeHead(status,{"Content-Type":mime});
    res.end(typeof value==="string" ? value : JSON.stringify(value));
  };
  // Own HTTPS reverse proxy: the portal itself only listens on 127.0.0.1.
  const portal = createInspectionPortal({inventory,files,readJson,respond,port:0,publicUrl:"https://pruefung.example.org"});
  t.after(async()=>{await portal.stop();await inventory.close();rmSync(directory,{recursive:true,force:true});});
  assert.equal(portal.status().running,false);
  const started = await portal.start();
  assert.deepEqual(started.urls,["https://pruefung.example.org/pruefung"],"nach außen nur HTTPS ohne IP-Adresse");
  const address = started.local;
  assert.match(await (await fetch(address)).text(),/Prüfprotokoll/);
  const origin = new URL(address).origin;
  const post = (path,body,source=origin)=>fetch(origin+path,{
    method:"POST",headers:{"Content-Type":"application/json",Origin:source},body:JSON.stringify(body)
  });
  const {token} = await inventory.run("inspection-issue",{type:"handover"});
  assert.equal((await post("/api/inspection",{action:"open",token},"https://anderer-ursprung.invalid")).status,403);
  assert.equal((await post("/outputs/start",{token})).status,404);
  assert.equal((await post("/inventory",{action:"snapshot",token})).status,404);
  assert.equal((await fetch(origin+"/app.js")).status,404);
  const [a,b] = await Promise.all([
    post("/api/inspection",{action:"submit",token,form}),
    post("/api/inspection",{action:"submit",token,form:{...form,title:"Zweite Prüfung"}})
  ]);
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  const receipt = await (a.ok ? a : b).json();
  assert.equal((await inventory.run("protocol-get",receipt)).photos[0].caption,form.photos[0].caption);
});

test("liest ein Inventar-QR und einen Prüf-Link mit dem mitgelieferten Browser-Decoder",()=>{
  const qr = require("qrcode");
  const decode = require("jsqr");
  for (const value of ["PGB:device:ABCDEFGHJKLMNPQ2","https://cmoere.github.io/lichtregie/pruefung/?lang=de#"+"a".repeat(43)]) {
    const {size,data} = qr.create(value,{errorCorrectionLevel:"M"}).modules;
    const edge = (size+8)*5;
    const raster = new Uint8ClampedArray(edge*edge*4).fill(255);
    for (let y=0;y<size;y++) {
      for (let x=0;x<size;x++) {
        if (!data[y*size+x]) continue;
        for (let yy=0;yy<5;yy++) {
          for (let xx=0;xx<5;xx++) {
            const offset = ((y*5+20+yy)*edge+x*5+20+xx)*4;
            raster.fill(0,offset,offset+3);
          }
        }
      }
    }
    assert.equal(decode(raster,edge,edge)?.data,value);
  }
});

test("Prüf-Links laufen ohne eigenen Proxy über die HTTPS-Seite und öffnen keinen Netzwerk-Port",async()=>{
  let account = {signedIn:false,editor:false};
  const portal = createInspectionPortal({inventory:null,files:new Map(),readJson:null,respond:null,
    cloud:{site:"https://cmoere.github.io/lichtregie",status:()=>account}});
  await assert.rejects(portal.start(),{status:401,message:/Synchronisationszentrum/});
  account = {signedIn:true,editor:true};
  const status = await portal.start();
  assert.equal(status.running,true);
  assert.deepEqual(status.urls,["https://cmoere.github.io/lichtregie/pruefung/"]);
  assert.ok(status.urls.every(url=>url.startsWith("https://") && !/\d+\.\d+\.\d+\.\d+/.test(url)),"keine IP-Adresse");
  account = {signedIn:true,editor:false};
  assert.equal(portal.status().running,false,"ohne Bearbeiterrolle keine Links");
  await portal.stop();
});
