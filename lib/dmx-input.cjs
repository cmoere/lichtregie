"use strict";

const dgram = require("node:dgram");
const {networkInterfaces} = require("node:os");

/* DMX input over the network: a lighting console or a node sends Art-Net or sACN, PGB Light reads the
   values. Nothing is ever sent from here. Off until the operator switches it on. */

const artnetPort = 6454, sacnPort = 5568, maxUniverses = 64;
const kinds = new Set(["artnet", "sacn"]);

/** {protocol, universe, levels, source} of a packet with DMX values, otherwise null. */
function parseDmxPacket(kind, packet) {
  if (kind === "artnet") {
    if (packet.length < 20 || packet.toString("latin1", 0, 8) !== "Art-Net\0" || packet.readUInt16LE(8) !== 0x5000) return null;
    const count = packet.readUInt16BE(16);
    if (count < 2 || count > 512 || packet.length < 18 + count) return null;
    return {protocol: "artnet", universe: packet.readUInt16LE(14) & 0x7fff, priority: 100, source: "", levels: packet.subarray(18, 18 + count)};
  }
  if (packet.length < 127 || packet.readUInt16BE(0) !== 16 || packet.toString("latin1", 4, 13) !== "ASC-E1.17") return null;
  if (packet.readUInt32BE(18) !== 4 || packet.readUInt32BE(40) !== 2 || packet[117] !== 2 || packet[125] !== 0) return null;
  // Preview data is not meant for the stage, a terminated stream has no values any more.
  if (packet[112] & 0xc0) return null;
  const count = packet.readUInt16BE(123) - 1;
  if (count < 1 || count > 512 || packet.length < 126 + count) return null;
  return {protocol: "sacn", universe: packet.readUInt16BE(113), priority: packet[108], source: packet.toString("hex", 22, 38), levels: packet.subarray(126, 126 + count)};
}

function createDmxInput({createSocket = dgram.createSocket, interfaces = networkInterfaces, now = Date.now, artPort = artnetPort, sacnListenPort = sacnPort} = {}) {
  const sockets = new Map(), universes = new Map();
  let revision = 0, wanted = [];

  /** Own packets come back from the network. They must not switch anything here. */
  const own = address => Object.values(interfaces()).flat().some(entry => entry && !entry.internal && entry.address === address);
  function receive(kind, packet, remote) {
    if (own(remote.address)) return;
    const data = parseDmxPacket(kind, packet);
    if (!data) return;
    const key = `${data.protocol}:${data.universe}`, sender = `${remote.address}/${data.source}`, at = now();
    let entry = universes.get(key);
    if (!entry) {
      if (universes.size >= maxUniverses) return;
      universes.set(key, entry = {protocol: data.protocol, universe: data.universe, levels: new Uint8Array(512), marks: new Float64Array(512), sender, priority: data.priority, address: remote.address, at: 0});
    }
    // Two consoles in one universe: the higher priority counts, otherwise the first one until it falls silent.
    if (entry.sender !== sender) {
      if (at - entry.at < 2500 && data.priority <= entry.priority) return;
      Object.assign(entry, {sender, address: remote.address});
    }
    entry.priority = data.priority;
    entry.at = at;
    let mark = 0;
    data.levels.forEach((value, index) => { if (entry.levels[index] === value) return; mark ||= ++revision; entry.levels[index] = value; entry.marks[index] = mark; });
  }

  async function stop() {
    const open = [...sockets.values()];
    sockets.clear();
    universes.clear();
    wanted = [];
    await Promise.all(open.map(socket => new Promise(resolve => socket.close(resolve))));
    return status();
  }
  async function open(kind, joined) {
    const socket = createSocket({type: "udp4", reuseAddr: true}), port = kind === "artnet" ? artPort : sacnListenPort;
    socket.on("message", (packet, remote) => receive(kind, packet, remote));
    try {
      await new Promise((resolve, reject) => { socket.once("error", reject); socket.bind(port, "0.0.0.0", () => { socket.off("error", reject); resolve(); }); });
    } catch (error) {
      socket.close();
      throw Error(error.code === "EADDRINUSE" ? `UDP-Port ${port} ist bereits von einem anderen Programm belegt.` : "Der DMX-Eingang konnte nicht geöffnet werden.");
    }
    socket.on("error", () => { /* A broken packet or network change must not end the program. */ });
    if (kind === "sacn") for (const universe of joined) {
      const group = `239.255.${universe >> 8}.${universe & 255}`;
      const own_ = Object.values(interfaces()).flat().filter(entry => entry && entry.family === "IPv4" && !entry.internal).map(entry => entry.address);
      for (const address of own_.length ? own_ : [undefined]) try { socket.addMembership(group, address); } catch { /* This interface has no multicast; unicast still arrives. */ }
    }
    sockets.set(kind, socket);
  }
  /** protocols: ["artnet", "sacn"], sacn: universes to listen to. */
  async function start({protocols, sacn = [1]} = {}) {
    const list = [...new Set(Array.isArray(protocols) ? protocols : [])];
    if (!list.length || list.some(kind => !kinds.has(kind))) throw Error("Wähle Art-Net oder sACN.");
    const joined = [...new Set(Array.isArray(sacn) ? sacn : [])];
    if (list.includes("sacn") && (!joined.length || joined.length > 20 || joined.some(universe => !Number.isInteger(universe) || universe < 1 || universe > 63999))) throw Error("Gib sACN-Universen von 1 bis 63999 ein, höchstens 20.");
    await stop();
    try { for (const kind of list) await open(kind, joined); } catch (error) { await stop(); throw error; }
    wanted = list;
    return status();
  }
  function status() {
    const at = now();
    return {on: sockets.size > 0, protocols: [...wanted], universes: [...universes.values()].map(entry => ({protocol: entry.protocol, universe: entry.universe, address: entry.address, active: at - entry.at < 3000}))};
  }
  /** Channels that changed after `since`: [protocol, universe, channel (1–512), value 0–255]. */
  function poll(since = 0) {
    const changes = [], from = Number.isFinite(since) && since <= revision ? since : 0;
    for (const entry of universes.values()) entry.marks.forEach((mark, index) => { if (mark > from) changes.push([entry.protocol, entry.universe, index + 1, entry.levels[index]]); });
    return {...status(), revision, changes};
  }
  return {start, stop, status, poll};
}

module.exports = {createDmxInput, parseDmxPacket};
