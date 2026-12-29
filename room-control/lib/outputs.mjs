// Real DMX output into the network: sACN (E1.31) and Art-Net, one sender per universe. The packets come from the same code as in PGB Light.
import dgram from "node:dgram";
import {randomBytes} from "node:crypto";
import network from "../../lib/network-dmx.cjs";

const {artDmxPacket, artnetPort, sacnDataPacket, sacnGroup, sacnPort} = network;
export const outputKey = item => `${item.protocol}:${item.mode === "multicast" ? "multicast" : item.host}:${item.address}`;

/** universes: [{id, protocol, mode, host, address, priority}] */
export function createOutputs({cid = randomBytes(16), createSocket = dgram.createSocket, ports = {artnet: artnetPort, sacn: sacnPort}, networkInterface = "", onError = () => {}} = {}) {
  let socket = null, opening = null, universes = [];
  const sequences = new Map(), stats = new Map();
  function open() {
    return opening ??= new Promise(resolve => {
      const created = createSocket({type: "udp4", reuseAddr: true});
      created.on("error", error => { onError(null, error); if (socket === created) { try { created.close(); } catch { /* closed */ } socket = null; opening = null; } });
      created.bind(0, () => {
        socket = created;
        created.unref?.();
        try { created.setMulticastTTL(4); if (networkInterface) created.setMulticastInterface(networkInterface); } catch (error) { onError(null, error); }
        resolve();
      });
    });
  }
  const stat = id => { if (!stats.has(id)) stats.set(id, {packets: 0, errors: 0, lastSent: 0, lastError: ""}); return stats.get(id); };
  function packet(universe, levels, terminated) {
    const last = sequences.get(universe.id), sequence = universe.protocol === "artnet" ? (last ?? 0) % 255 + 1 : ((last ?? -1) + 1) & 255;
    sequences.set(universe.id, sequence);
    return universe.protocol === "artnet" ? artDmxPacket(universe.address, sequence, levels) : sacnDataPacket(universe.address, sequence, cid, levels, terminated, {priority: universe.priority, name: "PGB Light Room Control"});
  }
  function send(universe, levels, terminated = false) {
    if (!socket) { void open(); return Promise.resolve(false); }
    const host = universe.mode === "multicast" ? sacnGroup(universe.address) : universe.host;
    return new Promise(resolve => {
      const own = stat(universe.id), failed = error => {
        own.errors += 1;
        if (own.lastError !== error.message) { own.lastError = error.message; onError(universe, error); }
        resolve(false);
      };
      try {
        socket.send(packet(universe, levels, terminated), ports[universe.protocol], host, error => {
          if (error) return failed(error);
          own.packets += 1; own.lastSent = Date.now(); own.lastError = "";
          resolve(true);
        });
      } catch (error) { failed(error); }
    });
  }
  return {
    open,
    configure(list) { universes = list; for (const id of [...stats.keys()]) if (!list.some(item => item.id === id)) { stats.delete(id); sequences.delete(id); } },
    /** frames: Map id → 512 levels; active(id): this server is responsible for the universe. */
    send: (frames, active = () => true) => Promise.all(universes.filter(universe => frames.has(universe.id) && active(universe.id)).map(universe => send(universe, frames.get(universe.id)))),
    /** Tells sACN receivers that this source leaves, so that the other one takes effect without a waiting time. */
    async end(frames, ids) {
      for (const universe of universes) if (universe.protocol === "sacn" && ids.includes(universe.id) && frames.has(universe.id)) for (let count = 0; count < 3; count += 1) await send(universe, frames.get(universe.id), true);
    },
    stats: id => ({...stat(id)}),
    cid,
    close() { try { socket?.close(); } catch { /* closed */ } socket = null; opening = null; }
  };
}
