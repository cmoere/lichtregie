"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const dgram=require("node:dgram");
const {createMusicOsc,oscMessage}=require("../lib/music-osc.cjs");

function message(address,type="",value) {
  const block=text=>Buffer.concat([Buffer.from(text),Buffer.alloc(4-text.length%4)]);
  const data=Buffer.alloc(type?4:0);
  if (type==="i") data.writeInt32BE(value);
  if (type==="f") data.writeFloatBE(value);
  return Buffer.concat([block(address),block(","+type),data]);
}

test("der OSC-Eingang versteht ausschließlich lokale Tempo-, Beat- und Positionsdaten",async t=>{
  const udp=dgram.createSocket("udp4");
  let time=1000;
  const osc=createMusicOsc({now:()=>time});
  t.after(()=>osc.stop());
  await new Promise(resolve=>udp.bind(0,"127.0.0.1",resolve));
  const port=udp.address().port;
  await new Promise(resolve=>udp.close(resolve));
  await osc.start(port);
  await assert.rejects(osc.start(port),/läuft bereits/);
  const remote=dgram.createSocket("udp4");
  t.after(()=>remote.close());
  for (const packet of [message("/pgblight/tempo","i",128),message("/pgblight/beat"),message("/pgblight/time","f",47.25),
    message("/pgblight/blackout","i",1),message("/pgblight/tempo","i",20000)]) {
    await new Promise((resolve,reject)=>remote.send(packet,port,"127.0.0.1",error=>error?reject(error):resolve()));
  }
  for (let attempt=0;attempt<20 && osc.status().position!==47.25;attempt++) await new Promise(resolve=>setTimeout(resolve,15));
  assert.deepEqual(osc.status(),{port,bpm:128,beatAge:0,position:47.25});
  const second=dgram.createSocket("udp4");
  t.after(()=>second.close());
  const competing=()=>new Promise((resolve,reject)=>second.send(message("/pgblight/tempo","i",170),port,"127.0.0.1",
    error=>error?reject(error):resolve()));
  await competing();
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(osc.status().bpm,128);
  assert.equal(oscMessage(message("/pgblight/blackout","i",1)),null);
  assert.equal(oscMessage(message("/pgblight/tempo","f",NaN)),null);
  assert.equal(oscMessage(Buffer.from("malformed\x00")),null);
  time+=2400;
  assert.equal(osc.status().bpm,null);
  assert.equal(osc.status().position,null);
  await competing();
  for (let attempt=0;attempt<20 && osc.status().bpm===null;attempt++) await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(osc.status().bpm,170);
  assert.equal(osc.status().beatAge,null);
});

test("der OSC-Eingang meldet Portkonflikte und hinterlässt keinen geöffneten Eingang",async t=>{
  const udp=dgram.createSocket("udp4");
  t.after(()=>udp.close());
  await new Promise(resolve=>udp.bind(0,"127.0.0.1",resolve));
  const osc=createMusicOsc();
  t.after(()=>osc.stop());
  await assert.rejects(osc.start(udp.address().port),/bereits belegt/);
  assert.equal(osc.status().port,null);
});
