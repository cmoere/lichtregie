// Watches what the light depends on: are the DMX gateways reachable, and does somebody else send on the same universes?
import dgram from "node:dgram";
import net from "node:net";
import network from "../../lib/network-dmx.cjs";
import input from "../../lib/dmx-input.cjs";

export function probe(host, port = 80, timeout = 2000) {
  return new Promise(resolve => {
    const socket = net.connect({host, port}), done = answer => { socket.destroy(); resolve(answer); };
    socket.setTimeout(timeout, () => done(false));
    socket.once("connect", () => done(true));
    // "Refused" is an answer of the device too: it is switched on and reachable.
    socket.once("error", error => done(error.code === "ECONNREFUSED"));
  });
}

export function createMonitor({universes, ownAddresses, log, changed, cid, interval = 20000, check = probe, listen = true, quiet = () => false, now = Date.now, ports = {artnet: network.artnetPort, sacn: network.sacnPort}}) {
  const hosts = new Map(), foreign = new Map(), sockets = new Map();
  let timer = null, running = false;
  async function round() {
    if (running) return;
    running = true;
    try {
      const wanted = new Set(universes().filter(item => item.mode !== "multicast" && item.enabled !== false).map(item => item.host));
      for (const host of [...hosts.keys()]) if (!wanted.has(host)) hosts.delete(host);
      await Promise.all([...wanted].map(async host => {
        let online = await check(host);
        // One lost answer is no failure; the second attempt decides.
        if (!online) online = await check(host);
        const before = hosts.get(host);
        if (before?.online !== online) {
          hosts.set(host, {online, since: now()});
          if (before || !online) log({level: online ? "info" : "error", area: "network", message: online ? `DMX-Gateway ${host} ist wieder erreichbar` : `DMX-Gateway ${host} antwortet nicht`, actor: "System"});
          changed();
        }
      }));
      for (const [key, item] of foreign) if (now() - item.last > 10000) { foreign.delete(key); changed(); }
    } finally { running = false; }
  }
  function heard(kind, packet, address) {
    const data = input.parseDmxPacket(kind, packet);
    if (!data) return;
    const own = kind === "sacn" ? packet.subarray(22, 38).equals(cid) : ownAddresses().includes(address);
    const universe = universes().find(item => item.protocol === kind && item.address === data.universe);
    // While a lighting desk has the control, it is meant to send.
    if (own || !universe || quiet()) return;
    const key = `${kind}:${data.universe}:${address}`, known = foreign.get(key);
    foreign.set(key, {protocol: kind, address: data.universe, universe: Number(universe.id), from: address, name: kind === "sacn" ? packet.subarray(44, 108).toString("utf8").replace(/\0.*$/s, "") : "", priority: kind === "sacn" ? packet[108] : null, last: now()});
    if (!known) { log({level: "warning", area: "network", message: `Ein anderes Gerät (${address}) sendet auf Universum ${universe.id}`, actor: "System"}); changed(); }
  }
  function receive(kind) {
    const wanted = universes().filter(item => item.protocol === kind);
    if (!wanted.length || !listen) { sockets.get(kind)?.close(); sockets.delete(kind); return; }
    let socket = sockets.get(kind);
    if (!socket) {
      socket = dgram.createSocket({type: "udp4", reuseAddr: true});
      socket.on("error", () => { try { socket.close(); } catch { /* closed */ } sockets.delete(kind); });
      socket.on("message", (packet, from) => { try { heard(kind, packet, from.address); } catch { /* not DMX */ } });
      socket.unref();
      sockets.set(kind, socket);
      socket.joined = new Set();
      socket.bind(ports[kind], () => { socket.ready = true; join(socket, wanted); });
    } else if (socket.ready) join(socket, wanted);
    function join(target, items) { if (kind === "sacn") for (const item of items) { const group = network.sacnGroup(item.address); if (!target.joined.has(group)) { try { target.addMembership(group); target.joined.add(group); } catch { /* no network yet */ } } } }
  }
  return {
    refresh() { receive("sacn"); receive("artnet"); void round(); },
    start() { this.refresh(); timer = setInterval(() => { receive("sacn"); receive("artnet"); void round(); }, interval); timer.unref(); },
    round, heard,
    gateways: () => [...hosts].map(([host, item]) => ({host, ...item})),
    others: () => [...foreign.values()],
    close() { clearInterval(timer); for (const socket of sockets.values()) try { socket.close(); } catch { /* closed */ } sockets.clear(); }
  };
}
