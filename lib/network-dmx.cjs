"use strict";
// Packets of Art-Net (ArtDmx) and sACN (E1.31). Used by the lighting desk and by the Room Control server; no other parts needed.

const artnetPort = 6454;
const sacnPort = 5568;
const dmxSlots = 512;
const maxArtAddress = 0x7fff;
const maxSacnUniverse = 63999;

function integerInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function validateLevels(levels) {
  if (!Array.isArray(levels) || levels.length !== dmxSlots) {
    throw Error("Ein DMX-Frame muss 512 Werte zwischen 0 und 255 enthalten.");
  }
  for (const value of levels) {
    if (!integerInRange(value, 0, 255)) {
      throw Error("Ein DMX-Frame muss 512 Werte zwischen 0 und 255 enthalten.");
    }
  }
}

function artDmxPacket(address, sequence, levels) {
  if (!integerInRange(address, 0, maxArtAddress) || !integerInRange(sequence, 0, 255)) {
    throw Error("Ungültige Art-Net-Port-Adresse oder Sequenznummer.");
  }
  validateLevels(levels);
  const packet = Buffer.alloc(18 + dmxSlots);
  packet.write("Art-Net\0", 0, "ascii");
  packet.writeUInt16LE(0x5000, 8);
  packet.writeUInt16BE(14, 10);
  packet[12] = sequence;
  packet.writeUInt16LE(address, 14);
  packet.writeUInt16BE(dmxSlots, 16);
  packet.set(levels, 18);
  return packet;
}

/** priority: E1.31 priority of the source (0–200); receivers that know it follow the highest one. */
function sacnDataPacket(universe, sequence, cid, levels, terminated = false, {priority = 100, name = "Lichtregie"} = {}) {
  if (!integerInRange(universe, 1, maxSacnUniverse) || !integerInRange(sequence, 0, 255) ||
      !Buffer.isBuffer(cid) || cid.length !== 16 || typeof terminated !== "boolean" || !integerInRange(priority, 0, 200)) {
    throw Error("Ungültiges sACN-Universum, Sequenzwert oder Quellkennung.");
  }
  validateLevels(levels);
  const root = 16;
  const framing = 38;
  const dmp = 115;
  const slots = 126;
  const packet = Buffer.alloc(slots + dmxSlots);
  packet.writeUInt16BE(root, 0);
  packet.write("ASC-E1.17", 4, "ascii");
  packet.writeUInt16BE(0x7000 | (packet.length - root), root);
  packet.writeUInt32BE(0x00000004, 18);
  packet.set(cid, 22);
  packet.writeUInt16BE(0x7000 | (packet.length - framing), framing);
  packet.writeUInt32BE(0x00000002, 40);
  packet.write(name.slice(0, 63), 44, "ascii");
  packet[108] = priority;
  packet[111] = sequence;
  packet[112] = terminated ? 0x40 : 0;
  packet.writeUInt16BE(universe, 113);
  packet.writeUInt16BE(0x7000 | (packet.length - dmp), dmp);
  packet[117] = 0x02;
  packet[118] = 0xa1;
  packet.writeUInt16BE(1, 121);
  packet.writeUInt16BE(dmxSlots + 1, 123);
  packet.set(levels, slots);
  return packet;
}

/** Multicast group of a sACN universe. */
const sacnGroup = universe => `239.255.${universe >> 8}.${universe & 255}`;

// Art-Net 4, ArtPoll and ArtPollReply. Only offer directed broadcasts from
// the OS, never accept an arbitrary destination or a packet from the client.
const ipv4Number=ip=>ip.split(".").reduce((n,v)=>(n*256+Number(v))>>>0,0);
const addressText=n=>[24,16,8,0].map(shift=>(n>>>shift)&255).join(".");
function artNetworks(interfaces=require("node:os").networkInterfaces()) {
  const available=[];
  for(const [name,items] of Object.entries(interfaces)) for(const item of items ?? []) {
    if(item.internal || item.family!=="IPv4" || !item.netmask) continue;
    const mask=ipv4Number(item.netmask),ip=ipv4Number(item.address);
    if (!mask || mask>=0xfffffffe) continue;
    const broadcast=addressText(ip|~mask);
    if (broadcast!=="255.255.255.255") available.push({name,address:item.address,mask,broadcast});
  }
  return available;
}
function readArtNode(packet,host) {
  if (!Buffer.isBuffer(packet) || packet.length<207 ||
      packet.toString("latin1",0,8)!=="Art-Net\0" || packet.readUInt16LE(8)!==0x2100) return null;
  const text=(from,to)=>packet.toString("utf8",from,to).split("\0")[0].replace(/[\x00-\x1f]/g,"").trim();
  const base=(packet[18]&127)<<8 | (packet[19]&15)<<4;
  const addresses=[];
  for (let i=0;i<Math.min(4,packet.readUInt16BE(172));i++) {
    if ((packet[174+i]&0xbf)===128) addresses.push(base | packet[190+i]&15);
  }
  return addresses.length ? {host,name:text(26,44)||text(44,108)||host,addresses} : null;
}

async function pollNodes(address,{interfaces,createSocket=require("node:dgram").createSocket,timeout=3000}={}) {
  const net=artNetworks(interfaces).find(item=>item.address===address);
  if (!net) throw Error("Wähle ein verfügbares lokales Netzwerk.");
  const packet=Buffer.alloc(22);
  packet.write("Art-Net\0");packet.writeUInt16LE(0x2000,8);packet.writeUInt16BE(14,10);
  packet[12]=16;
  const socket=createSocket("udp4"), nodes=new Map();
  let timer;
  try {
    await new Promise((resolve,reject)=>{
      socket.on("error",reject);
      socket.on("message",(data,remote)=>{
        const host=remote.address;
        if (remote.port!==artnetPort || (ipv4Number(host)&net.mask)!==(ipv4Number(address)&net.mask)) return;
        const node=readArtNode(data,host);
        if (!node) return;
        for (const port of node.addresses) if(nodes.size<512) nodes.set(host+"/"+port,{name:node.name,host,address:port});
      });
      socket.bind(artnetPort,address,()=>{
        try {
          socket.setBroadcast(true);
          socket.send(packet,artnetPort,net.broadcast,error=>{if(error)reject(error);});
          timer=setTimeout(resolve,timeout);
        } catch(error) {reject(error);}
      });
    });
    return [...nodes.values()];
  } finally {
    clearTimeout(timer);
    try {socket.close(()=>{});} catch { /* bind failed */ }
  }
}

module.exports = {artNetworks,readArtNode,pollNodes,artnetPort, sacnPort, dmxSlots, maxArtAddress, maxSacnUniverse, integerInRange, validateLevels, artDmxPacket, sacnDataPacket, sacnGroup};
