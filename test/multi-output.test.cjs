"use strict";

const assert = require("node:assert/strict");
const {EventEmitter, once} = require("node:events");
const {test} = require("node:test");
const {setImmediate: nextTurn} = require("node:timers/promises");
const {artDmxPacket, sacnDataPacket, createOutputManager, assertProtectedOutputs} = require("../lib/multi-output.cjs");

const cid = Buffer.from("caa95141b72d4b36bcf9b42594119926", "hex");
const levels = (first, last = first) => {
  const slots = Array(512).fill(0);
  slots[0] = first;
  slots[511] = last;
  return slots;
};

test("ArtDmx codiert Port-Adresse, Datagrammlänge und 512 Kanäle", () => {
  const packet = artDmxPacket(0x6719, 254, levels(23, 255));
  assert.equal(packet.length, 530);
  assert.equal(packet.subarray(0, 8).toString("ascii"), "Art-Net\0");
  assert.deepEqual([...packet.subarray(8, 18)], [0x00, 0x50, 0, 14, 254, 0, 0x19, 0x67, 2, 0]);
  assert.equal(packet[18], 23);
  assert.equal(packet.at(-1), 255);
  assert.throws(() => artDmxPacket(32768, 0, levels(1)));
  assert.throws(() => artDmxPacket(0, 256, levels(1)));
  assert.throws(() => artDmxPacket(0, 1, Array(512)));
});

test("sACN codiert E1.31-Schichten, Null-Startcode und Stream_Terminated", () => {
  const packet = sacnDataPacket(63999, 255, cid, levels(45, 99));
  assert.equal(packet.length, 638);
  assert.deepEqual([...packet.subarray(0, 4)], [0, 0x10, 0, 0]);
  assert.equal(packet.subarray(4, 16).toString("ascii"), "ASC-E1.17\0\0\0");
  assert.equal(packet.readUInt16BE(16), 0x726e);
  assert.equal(packet.readUInt32BE(18), 4);
  assert.deepEqual(packet.subarray(22, 38), cid);
  assert.equal(packet.readUInt16BE(38), 0x7258);
  assert.equal(packet.readUInt32BE(40), 2);
  assert.equal(packet.subarray(44, 108).toString("ascii").replace(/\0+$/, ""), "Lichtregie");
  assert.deepEqual([...packet.subarray(108, 126)], [100, 0, 0, 255, 0, 0xf9, 0xff,
    0x72, 0x0b, 0x02, 0xa1, 0, 0, 0, 1, 2, 1, 0]);
  assert.equal(packet[126], 45);
  assert.equal(packet.at(-1), 99);
  assert.equal(sacnDataPacket(1, 0, cid, levels(0), true)[112], 0x40);
  assert.throws(() => sacnDataPacket(0, 0, cid, levels(0)));
  assert.throws(() => sacnDataPacket(1, 0, Buffer.alloc(15), levels(0)));
  assert.throws(() => sacnDataPacket(1, 0, cid, levels(256)));
});

function udpFixture(onSend = (_message, done) => done()) {
  const sockets = [];
  const sent = [];
  function createSocket(type) {
    assert.equal(type, "udp4");
    const socket = new EventEmitter();
    socket.bind = (port, callback) => {
      socket.localPort = port;
      callback();
    };
    socket.send = (packet, port, host, callback) => {
      const message = {packet, port, host, socket};
      sent.push(message);
      onSend(message, callback);
    };
    socket.close = callback => {
      socket.closed = true;
      callback();
      socket.emit("transport-closed");
    };
    sockets.push(socket);
    return socket;
  }
  return {createSocket, sockets, sent};
}

function usbFixture() {
  const ports = [];
  const devices = [{path: "COM7", vendorId: "0403", productId: "6001"}, {path: "COM22"}];
  class SerialPort extends EventEmitter {
    static async list() { return devices; }
    constructor(settings) {
      super();
      this.settings = settings;
      this.writes = [];
      this.isOpen = false;
      ports.push(this);
    }
    open(done) {
      this.isOpen = true;
      done();
    }
    write(packet, done) {
      this.writes.push(packet);
      done();
      if (packet[1] === 3) this.emit("data", Buffer.from([0x7e, 3, 5, 0, 0, 0, 0, 0, 0, 0xe7]));
    }
    drain(done) { done(); }
    close(done) {
      this.isOpen = false;
      this.emit("close");
      done();
    }
  }
  return {SerialPort, ports};
}

const art = {kind: "artnet", host: "192.168.10.15", address: 0, universe: 1};
const sacn = {kind: "sacn", host: "192.168.10.20", address: 15, universe: 2};

test("Multicast erlaubt nur die ausdrücklich gewählte sACN-Gruppe",async()=>{
  const {createSocket,sent}=udpFixture((message,done)=>done());
  const manager=createOutputManager({createSocket,repeatDelayMs:1});
  const route={...sacn,host:"239.255.0.15",multicast:true};
  for (const bad of [{...route,multicast:false},{...route,address:16},{...route,kind:"artnet"}]) {
    await assert.rejects(manager.start([bad],{2:levels(25)}),/IPv4/);
  }
  assert.throws(()=>assertProtectedOutputs([route],{blockedDestinations:[sacn]}),/Schutzsperre/);
  await assert.rejects(manager.start([route,{...sacn,universe:3}],{2:levels(25),3:levels(30)}),/mehrfach/);
  await manager.start([route],{2:levels(25)});
  await manager.shutdown();
  assert.ok(sent.length && sent.every(msg=>msg.host===route.host && msg.port===5568));
});

test("mehrere USB- und Netzwerk-Ausgänge starten erst nach dem ersten geschriebenen Frame", async () => {
  let releaseArt;
  const {createSocket, sockets, sent} = udpFixture((message, done) => {
    if (message.port === 6454 && !releaseArt) releaseArt = done;
    else done();
  });
  const {SerialPort, ports} = usbFixture();
  const manager = createOutputManager({createSocket, SerialPort, platform: "win32", repeatDelayMs: 1});
  const usbMk2 = {kind: "usb", path: "com7", profile: "eurolite-mk2", universe: 3};
  const usbPro = {kind: "usb", path: "COM22", profile: "usb-dmx-pro", universe: 4};
  const starting = manager.start([art, sacn, usbMk2, usbPro], {
    1: levels(11), 2: levels(22), 3: levels(33), 4: levels(44), 5: levels(55)
  });
  assert.equal(manager.busy, true);
  await nextTurn();
  assert.equal(manager.active, false);
  assert.deepEqual(sent.map(message => [message.socket.localPort, message.port, message.host]),
    [[6454, 6454, art.host], [0, 5568, sacn.host]]);
  assert.deepEqual(ports.map(port => [port.settings.path, port.settings.baudRate,
    port.writes.map(packet => packet[1])]), [["COM7", 250000, [6]], ["COM22", 57600, [3, 6]]]);
  releaseArt();
  const {id} = await starting;
  assert.equal(manager.active, true);
  assert.deepEqual(await manager.frame(id, {1: levels(12), 2: levels(23), 3: levels(34), 4: levels(45)}), {});
  assert.equal(ports[0].writes.at(-1)[5], 34);
  assert.equal(ports[1].writes.at(-1)[5], 45);
  await manager.stop(id, {1: levels(1), 2: levels(2), 3: levels(3), 4: levels(4)});
  assert.equal(manager.active, false);
  assert.equal(manager.busy, false);
  assert.ok(ports.every(port => !port.isOpen));
  assert.ok(sockets.every(socket => socket.closed));
  assert.deepEqual(ports[0].writes.slice(-3).map(packet => packet[5]), [3, 3, 3]);
  assert.deepEqual(ports[1].writes.slice(-3).map(packet => packet[5]), [4, 4, 4]);
  const artPackets = sent.filter(message => message.port === 6454).map(({packet}) => packet);
  assert.deepEqual(artPackets.map(packet => [packet[12], packet[18]]), [[1, 11], [2, 12], [3, 1], [4, 1], [5, 1]]);
  const sacnPackets = sent.filter(message => message.port === 5568).map(({packet}) => packet);
  assert.deepEqual(sacnPackets.map(packet => [packet[111], packet[112], packet[126]]),
    [[0, 0, 22], [1, 0, 23], [2, 0, 2], [3, 64, 2], [4, 64, 2], [5, 64, 2]]);
  assert.ok(sacnPackets.every(packet => packet.subarray(22, 38).equals(sacnPackets[0].subarray(22, 38))));
});

test("ungültige Ziele, doppelte Ziele und fehlende Frames öffnen keine Ausgänge", async () => {
  const {createSocket, sockets} = udpFixture();
  const manager = createOutputManager({createSocket});
  for (const host of ["licht.example", "192.168.0.205:5568", "::1", "224.0.0.1", "0.0.0.0", "255.255.255.255"]) {
    await assert.rejects(manager.start([{...art, host}], {1: levels(40)}), /IPv4/);
  }
  await assert.rejects(manager.start([{...sacn, address: 0}], {2: levels(40)}), /63999/);
  await assert.rejects(manager.start([art, {...art, universe: 2}], {1: levels(40), 2: levels(50)}), /mehrfach/);
  await assert.rejects(manager.start([art, sacn], {1: levels(40)}), /Universum 2/);
  await assert.rejects(manager.start([art], {1: levels(40)}, {safeFrames: {}}), /Universum 1/);
  assert.equal(sockets.length, 0);
});

test("Watchdog verwendet den gespeicherten sicheren Frame und sperrt die alte Sitzung", async () => {
  const {createSocket, sockets, sent} = udpFixture();
  const manager = createOutputManager({createSocket, keepaliveMs: 30, repeatDelayMs: 1});
  const safe = levels(47);
  const {id} = await manager.start([art], {1: levels(89)}, {safeFrames: {1: safe}});
  safe[0] = 100;
  const deadline = new AbortController();
  const timeout = setTimeout(() => deadline.abort(), 1500);
  try { await once(sockets[0], "transport-closed", {signal: deadline.signal}); }
  finally { clearTimeout(timeout); }
  await nextTurn();
  assert.equal(manager.active, false);
  assert.equal(manager.busy, false);
  assert.equal(sockets[0].closed, true);
  assert.deepEqual(sent.map(({packet}) => packet[18]), [89, 47, 47, 47]);
  await assert.rejects(manager.frame(id, {1: levels(25)}), /unterbrochen/);
  await manager.shutdown();
  await assert.rejects(manager.start([art], {1: levels(89)}), /beendet/);
});

test("Netzwerkfehler beendet auch gesunde Ausgänge und verwendet ohne Vorgabe Nullwerte", async () => {
  const {createSocket, sockets, sent} = udpFixture((message, done) => {
    done(message.port === 5568 && message.packet[126] === 31 ? Error("UDP unterbrochen") : undefined);
  });
  const manager = createOutputManager({createSocket, repeatDelayMs: 1});
  const {id} = await manager.start([art, sacn], {1: levels(25), 2: levels(26)});
  await assert.rejects(manager.frame(id, {1: levels(30), 2: levels(31)}), /UDP unterbrochen/);
  await manager.shutdown();
  assert.ok(sockets.every(socket => socket.closed));
  const artPackets = sent.filter(message => message.port === 6454).map(({packet}) => packet);
  assert.deepEqual(artPackets.map(packet => packet[18]), [25, 30, 0, 0, 0]);
  const sacnPackets = sent.filter(message => message.port === 5568).map(({packet}) => packet);
  assert.deepEqual(sacnPackets.map(packet => [packet[112], packet[126]]),
    [[0, 26], [0, 31], [0, 0], [64, 0], [64, 0], [64, 0]]);
});

test("ein Stop vor der Übertragung lässt keinen wartenden Live-Frame auf das Netzwerk", async () => {
  const {createSocket, sent} = udpFixture();
  const manager = createOutputManager({createSocket, repeatDelayMs: 1});
  const {id} = await manager.start([art], {1: levels(34)});
  await assert.rejects(manager.stop("alte Sitzung"), /unterbrochen/);
  assert.equal(manager.active, true);
  const pending = manager.frame(id, {1: levels(90)});
  const stopping = manager.stop(id);
  await assert.rejects(pending, /unterbrochen/);
  await stopping;
  assert.deepEqual(sent.map(({packet}) => packet[18]), [34, 0, 0, 0]);
});

test("ein ungültiger Stop-Frame beendet die Ausgabe mit dem gespeicherten sicheren Frame", async () => {
  const {createSocket, sent} = udpFixture();
  const manager = createOutputManager({createSocket, repeatDelayMs: 1});
  const {id} = await manager.start([art], {1: levels(34)}, {safeFrames: {1: levels(9)}});
  await assert.rejects(manager.stop(id, {1: [1, 2, 3]}), /512 Werte/);
  assert.equal(manager.busy, false);
  assert.deepEqual(sent.map(({packet}) => packet[18]), [34, 9, 9, 9]);
});

test("geschützte physische Ziele können auch mit Nullwerten und anderem Universum nicht geöffnet werden", async () => {
  const {createSocket, sockets} = udpFixture();
  const {SerialPort, ports} = usbFixture();
  const restrictions = {blockedDestinations: [art, {kind: "usb", path: "COM7"}]};
  const manager = createOutputManager({createSocket, SerialPort, platform: "win32",
    assertOutputAllowed: (outputs, context, platform) => assertProtectedOutputs(outputs, restrictions, context, platform)});
  await assert.rejects(manager.start([{...art, universe: 23}], {23: levels(0)}), /Schutzsperre/);
  const usb = {kind: "usb", path: "com7", profile: "eurolite-mk2", universe: 1};
  await assert.rejects(manager.start([usb], {1: levels(0)}), /Schutzsperre/);
  assert.equal(ports.length, 0);
  assert.equal(sockets.length, 0);
  assert.throws(() => assertProtectedOutputs([art], {unresolvedPaths: ["unbekannter Anschluss"]}), /ungeklärt/);
  assert.throws(() => assertProtectedOutputs([{...art, universe: 23}], {blockedUniverses: [1]}), /Ausgabebindung/);
  assert.doesNotThrow(() => assertProtectedOutputs([art], {blockedLogicals: ["dokumentation"]}));
  assert.throws(() => assertProtectedOutputs([art], {blockedLogicals: ["dokumentation"]}, {fixtureIds: ["dokumentation"]}),
    /Schutzsperre/);
});

test("Schutzsperren gelten auch für laufende Frames und Abschlussframes einschließlich sACN Release", async () => {
  const {createSocket, sent, sockets} = udpFixture();
  const restrictions = {blockedDestinations: []};
  const manager = createOutputManager({createSocket, repeatDelayMs: 1, reportError() {},
    assertOutputAllowed: (outputs, context) => assertProtectedOutputs(outputs, restrictions, context)});
  const first = await manager.start([sacn], {2: levels(18)}, {safeFrames: {2: levels(22)}});
  restrictions.blockedDestinations.push(sacn);
  await assert.rejects(manager.frame(first.id, {2: levels(0)}), /Schutzsperre/);
  await assert.rejects(manager.stop(first.id, {2: levels(255)}), /Schutzsperre/);
  assert.equal(sockets[0].closed, true);
  assert.deepEqual(sent.map(({packet}) => packet[126]), [18]);
});

function incidentPlan() {
  return {version: 19, approvedBy: "Betriebsleitung", approvedAt: "2026-03-05T13:08:00.000Z",
    incidentFrames: {1: levels(91)}, neutralFrames: {1: levels(19)}};
}

test("Notfallwerte haben Vorrang vor Rohdaten und bleiben bis zur gesonderten Freigabe wirksam", async () => {
  const {createSocket, sent} = udpFixture();
  const manager = createOutputManager({createSocket, repeatDelayMs: 1});
  const {id} = await manager.start([art], {1: levels(34)});
  const plan = incidentPlan();
  const activated = await manager.activateIncident(id, plan);
  assert.equal(activated.mode, "incident");
  assert.equal(activated.version, 19);
  assert.equal(activated.frames[1][0], 91);
  plan.incidentFrames[1][0] = 9;
  activated.frames[1][0] = 7;
  assert.deepEqual(await manager.frame(id, {1: levels(255)}), {mode: "incident", version: 19});
  await assert.rejects(manager.stop(id, {1: levels(0)}), /Beende zuerst/);
  assert.equal((await manager.releaseIncident(id)).frames[1][0], 19);
  assert.deepEqual(await manager.frame(id, {}), {mode: "neutral", version: 19});
  assert.deepEqual(await manager.resumeShow(id), {mode: "show"});
  await manager.frame(id, {1: levels(44)});
  await manager.stop(id);
  assert.deepEqual(sent.map(({packet}) => packet[18]), [34, 91, 91, 19, 19, 44, 19, 19, 19]);
});

test("Wiederanlauf und Watchdog verwenden die hinterlegte zusätzliche Notfallausgabe", async () => {
  const {createSocket, sockets, sent} = udpFixture();
  const manager = createOutputManager({createSocket, keepaliveMs: 30, repeatDelayMs: 1});
  await manager.start([art], {1: levels(34)}, {safeFrames: {1: levels(8)}, incidentPlan: incidentPlan()});
  const deadline = new AbortController();
  const timeout = setTimeout(() => deadline.abort(), 1500);
  try { await once(sockets[0], "transport-closed", {signal: deadline.signal}); }
  finally { clearTimeout(timeout); }
  assert.deepEqual(sent.map(({packet}) => packet[18]), [91, 91, 91, 91]);
});

test("eine Notfallaktivierung verdrängt einen noch wartenden gewöhnlichen Frame", async () => {
  const {createSocket, sent} = udpFixture();
  const manager = createOutputManager({createSocket, repeatDelayMs: 1});
  const {id} = await manager.start([art], {1: levels(34)});
  const pending = manager.frame(id, {1: levels(255)});
  const activation = manager.activateIncident(id, incidentPlan());
  assert.deepEqual(await pending, {mode: "incident", version: 19});
  assert.equal((await activation).frames[1][0], 91);
  await manager.shutdown();
  assert.deepEqual(sent.map(({packet}) => packet[18]), [34, 91, 91, 91, 91, 91]);
});

test("sACN uses per-universe priorities and limits takeover to assigned universes",async()=>{
  const {createSocket,sent}=udpFixture((message,done)=>done());
  const manager=createOutputManager({createSocket,repeatDelayMs:1});
  const routes=[{...sacn,priority:76},{...sacn,address:16,universe:3,priority:105}];
  const frames={2:levels(20),3:levels(30)};
  try {
    await manager.start(routes,frames);
    assert.deepEqual(sent.slice(0,2).map(m=>m.packet[108]),[76,105]);
    manager.setPriority(120,[2]);
  } finally {await manager.shutdown();}
  assert.deepEqual([...new Set(sent.slice(2).map(m=>m.packet[108]))].sort(),[105,120]);
});

const discovery=require("../lib/network-dmx.cjs");
test("ArtPoll sends a directed request to the selected interface only",async()=>{
  const interfaces={LAN:[{family:"IPv4",address:"192.168.3.15",netmask:"255.255.254.0",internal:false}]};
  const targets=discovery.artNetworks?.(interfaces);
  assert.equal(targets?.[0].broadcast,"192.168.3.255");
  const {createSocket,sent}=udpFixture((message,done)=>done());
  const open=type=>{
    const s=createSocket(type);
    s.bind=(port,ip,ready)=>{s.localPort=port;ready();};
    s.setBroadcast=()=>{};
    return s;
  };
  await discovery.pollNodes("192.168.3.15",{interfaces,createSocket:open,timeout:10});
  assert.equal(sent.length,1);
  assert.equal(sent[0].host,"192.168.3.255");
  assert.equal(sent[0].port,6454);
  assert.equal(sent[0].packet.toString("ascii",0,8),"Art-Net\0");
  assert.equal(sent[0].packet.readUInt16LE(8),0x2000);
  assert.equal(sent[0].packet.readUInt16BE(10),14);
  await assert.rejects(discovery.pollNodes("10.0.0.1",{interfaces,createSocket:open}),/Netz/);
});
test("ArtPollReply decodes only DMX outputs and rejects truncated replies",()=>{
  const packet=Buffer.alloc(239);
  packet.write("Art-Net\0");packet.writeUInt16LE(0x2100,8);
  packet.write("Stage left",26);packet[18]=2;packet[19]=3;
  packet[173]=2;packet[174]=128;packet[175]=64;packet[190]=4;
  assert.deepEqual(discovery.readArtNode?.(packet,"192.168.3.100"),{host:"192.168.3.100",name:"Stage left",addresses:[564]});
  assert.equal(discovery.readArtNode(packet.subarray(0,198),"192.168.3.100"),null);
});
