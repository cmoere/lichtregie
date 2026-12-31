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

const net = require("node:net");
const {EventEmitter, once} = require("node:events");
const {PassThrough} = require("node:stream");
const {advertiseOs2l} = require("../lib/os2l-discovery.cjs");
const {launchLink} = require("../lib/ableton-link.cjs");
const {djInterfaces} = require("../lib/music-osc.cjs");

test("OS2L LAN is opt-in with a named peer and DNS-SD follows its TCP lifetime", async t => {
  const selected = djInterfaces()[0]?.address;
  const input = createMusicOsc();
  await assert.rejects(input.start(49171, "os2l", {address: "0.0.0.0", peer: "127.0.0.1"}), /IP-Adresse/);
  if (!selected) return t.skip("Kein privater IPv4-Adapter");
  const probe = net.createServer().listen(0, selected);
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  let published = null, stopped = false;
  const announce = options => {
    published = {address: options.address, port: options.port};
    options.onState(true);
    return () => { stopped = true; };
  };
  const osc = createMusicOsc({advertise: announce});
  t.after(() => osc.stop());
  await assert.rejects(osc.start(port, "os2l", {address: selected, peer: "8.8.8.8"}), /private IPv4/);
  const parts = selected.split(".");
  parts[3] = parts[3] === "7" ? "8" : "7";
  await osc.start(port, "os2l", {address: selected, peer: parts.join("."), discover: false});
  const wrongPeer = net.connect(port, selected);
  await once(wrongPeer, "close");
  assert.equal(osc.status().connected, false);
  assert.equal(published, null);
  await osc.stop();
  await osc.start(port, "os2l", {address: selected, peer: selected});
  assert.deepEqual(published, {address: selected, port});
  assert.equal(osc.status().discovery, "active");
  const peer = net.connect(port, selected);
  t.after(() => peer.destroy());
  await once(peer, "connect");
  peer.write('{"evt":"btn","name":"blackout","state":"on"} {"evt":"beat","pos":42,"bpm":123}');
  for (let i = 0; i < 50 && !osc.status().bpm; i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(osc.status().bpm, 123);
  assert.equal(osc.status().pos, 42);
  await osc.stop();
  assert.equal(stopped, true);
});

test("OS2L discovery returns a browse record with SRV, TXT and selected adapter address", () => {
  const dns = new EventEmitter(), packets = [], state = [];
  dns.respond = (packet, peer, done) => {
    packets.push(packet);
    (typeof peer === "function" ? peer : done)();
  };
  dns.destroy = () => state.push("closed");
  const close = advertiseOs2l({address: "192.168.2.30", port: 49171, onState: value => state.push(value), createSocket: options => {
    assert.equal(options.interface, "192.168.2.30");
    return dns;
  }});
  dns.emit("ready");
  dns.emit("query", {questions: [{type: "PTR", name: "_os2l._tcp.local."}]}, {port: 5353});
  assert.equal(packets[1].answers[0].name, "_os2l._tcp.local");
  assert.equal(packets[1].additionals.find(record => record.type === "SRV").data.port, 49171);
  assert.equal(packets[1].additionals.find(record => record.type === "A").data, "192.168.2.30");
  close();
  assert.ok(packets.at(-1).every(record => record.ttl === 0));
  assert.deepEqual(state, [true, "closed"]);
});

test("managed Link requires a peer, expires tempo and cleans up on input switch", async t => {
  let callbacks, clock = 115, stopped = false;
  const input = createMusicOsc({now: () => clock, startLink: options => {
    callbacks = options;
    return {ready: Promise.resolve(), stop: async () => { stopped = true; }};
  }});
  t.after(() => input.stop());
  await input.start(null, "link");
  callbacks.onBeat({pos: 21, bpm: 105});
  assert.equal(input.status().bpm, null);
  callbacks.onPeers(2);
  callbacks.onBeat({pos: 21, bpm: 105});
  assert.equal(input.status().pos, 21);
  clock += 2300;
  assert.equal(input.status().beatAge, null);
  callbacks.onBeat({pos: 22, bpm: 105});
  callbacks.onPeers(0);
  assert.equal(input.status().bpm, null);
  await input.stop();
  assert.equal(stopped, true);
  callbacks.onBeat({pos: 23, bpm: 105});
  assert.equal(input.status().bpm, null);
});

test("Link helper accepts split JSON and reports missing packages without exposing stderr", async () => {
  function mockProcess() {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => child.emit("close");
    child.stdin.on("finish", child.kill);
    return child;
  }
  const child = mockProcess(), events = [];
  const bridge = launchLink({script: "helper.py", python: "linked-python", onPeers: n => events.push(n),
    onBeat: event => events.push(event.pos), onExit: error => events.push(error), run: (executable, args, options) => {
      assert.equal(executable, "linked-python");
      assert.deepEqual(args, ["helper.py", "link", "--stdio"]);
      assert.equal(options.shell, false);
      return child;
    }});
  child.stdout.write('{"kind":"rea');
  child.stdout.write('dy"}\n{"kind":"peers","count":1}\n{"kind":"beat","bpm":125,"pos":16}\n');
  await bridge.ready;
  await bridge.stop();
  assert.deepEqual(events, [1, 16]);
  const missing = mockProcess();
  const unavailable = launchLink({script: "helper.py", run: () => missing, onExit() {}});
  const rejects = assert.rejects(unavailable.ready, /aalink/);
  missing.stdout.write('{"kind":"error","reason":"missing-aalink"}\n');
  missing.emit("close");
  await rejects;
});
