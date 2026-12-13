"use strict";

const {randomUUID} = require("node:crypto");
const {createSocket: createDgramSocket} = require("node:dgram");
const {isIPv4} = require("node:net");
const {SerialPort: SystemSerialPort} = require("serialport");
const {widgetHandshake, frameFromLevels} = require("./dmx.cjs");
const {isSerialPort, findSerialDevice, serialSettings, serialOpenError} = require("./serial-ports.cjs");
const {createEuroliteUsb, directProfile, isEuroliteUsbPath} = require("./eurolite-usb.cjs");

const artnetPort = 6454;
const sacnPort = 5568;
const dmxSlots = 512;
const maxArtAddress = 0x7fff;
const maxSacnUniverse = 63999;
const zeroLevels = Array(dmxSlots).fill(0);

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

function sacnDataPacket(universe, sequence, cid, levels, terminated = false) {
  if (!integerInRange(universe, 1, maxSacnUniverse) || !integerInRange(sequence, 0, 255) ||
      !Buffer.isBuffer(cid) || cid.length !== 16 || typeof terminated !== "boolean") {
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
  packet.write("Lichtregie", 44, "ascii");
  packet[108] = 100;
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

function outputDefinitions(outputs, platform) {
  if (!Array.isArray(outputs) || outputs.length === 0) {
    throw Error("Wähle mindestens einen physischen DMX-Ausgang.");
  }
  const destinations = new Set();
  const definitions = Array.from(outputs, output => {
    if (!output || !integerInRange(output.universe, 1, maxSacnUniverse)) {
      throw Error("Ungültiges DMX-Universum.");
    }
    const {universe, kind, path, profile, host, address, identity} = output;
    if (kind === "usb") {
      const valid = profile === directProfile ? platform === "darwin" && isEuroliteUsbPath(path) :
        isSerialPort(path, platform) && ["eurolite-mk2", "usb-dmx-pro"].includes(profile);
      if (!valid) {
        throw Error("Wähle den USB-Seriell-Port und Typ deines Interfaces.");
      }
      if (identity !== undefined && (typeof identity !== "string" || identity.length > 256)) throw Error("Ungültige Gerätekennung.");
    } else {
      if (kind !== "artnet" && kind !== "sacn") throw Error("Unbekannter DMX-Ausgang.");
      const firstOctet = typeof host === "string" && isIPv4(host) ? Number(host.split(".")[0]) : 0;
      if (firstOctet === 0 || firstOctet >= 224) {
        throw Error("Gib die IPv4-Adresse eines einzelnen DMX-Empfängers ein.");
      }
      if (kind === "artnet" && !integerInRange(address, 0, maxArtAddress)) {
        throw Error("Die Art-Net-Port-Adresse muss zwischen 0 und 32767 liegen.");
      }
      if (kind === "sacn" && !integerInRange(address, 1, maxSacnUniverse)) {
        throw Error("Das sACN-Universum muss zwischen 1 und 63999 liegen.");
      }
    }
    const destination = destinationKey(output, platform);
    if (destinations.has(destination)) throw Error("Ein DMX-Ziel ist mehrfach belegt.");
    destinations.add(destination);
    return {universe, kind, path, profile, host, address, identity};
  });
  if (definitions.some(item => item.profile === directProfile && item.kind === "usb") &&
      definitions.some(item => item.profile !== directProfile && item.kind === "usb")) {
    throw Error("Verwende für diese Sitzung entweder direkten USB-Zugriff oder serielle USB-Ausgänge. Beide Modi können dasselbe Gerät ansprechen.");
  }
  return definitions;
}

function destinationKey({kind, path, host, address}, platform) {
  if (kind === "usb") return `usb:${platform === "win32" ? path.toUpperCase() : path}`;
  return `${kind}:${host}:${address}`;
}

function assertProtectedOutputs(outputs, restrictions = {}, context = {}, platform = process.platform) {
  const {blockedUniverses = [], blockedDestinations = [], blockedLogicals = [], unresolvedPaths = []} = restrictions;
  const {fixtureIds = []} = context;
  if (unresolvedPaths.length) {
    throw Error(`DMX-Schutzsperre: Der Ausgabepfad für ${unresolvedPaths.join(", ")} ist ungeklärt.`);
  }
  if (blockedUniverses.length && !blockedDestinations.length) {
    throw Error("DMX-Schutzsperre: Für gesperrte Geräte fehlt eine dokumentierte physische Ausgabebindung.");
  }
  const blockedFixture = fixtureIds.find(id => blockedLogicals.includes(id));
  if (blockedFixture) throw Error(`DMX-Schutzsperre: Die Zuordnung für „${blockedFixture}“ ist nicht freigegeben.`);
  const destinations = new Set(blockedDestinations.map(destination => destinationKey(destination, platform)));
  if (outputs.some(output => output.kind === "usb" && output.profile === directProfile) &&
      blockedDestinations.some(destination => destination.kind === "usb")) {
    throw Error("DMX-Schutzsperre: Ein dokumentierter geschützter USB-Port kann zum selben Gerät gehören. Direkter USB-Zugriff bleibt gesperrt.");
  }
  const blocked = outputs.find(output => blockedUniverses.includes(output.universe) || destinations.has(destinationKey(output, platform)));
  if (blocked) {
    // Every supported transport sends a complete universe. Zero is also a DMX value.
    const target = blocked.universe == null ? blocked.path : `Universum ${blocked.universe}`;
    throw Error(`DMX-Schutzsperre: ${target} ist mit einem geschützten Ausgabepfad verbunden.`);
  }
}

function frameSnapshot(frames, outputs) {
  if (!frames || typeof frames !== "object" || Array.isArray(frames)) {
    throw Error("DMX-Frames müssen nach Universum angegeben werden.");
  }
  const snapshot = new Map();
  for (const [key, levels] of Object.entries(frames)) {
    const universe = Number(key);
    if (!integerInRange(universe, 1, maxSacnUniverse) || String(universe) !== key) {
      throw Error("Ungültiges DMX-Universum.");
    }
    validateLevels(levels);
    snapshot.set(universe, levels.slice());
  }
  for (const {universe} of outputs) {
    if (!snapshot.has(universe)) throw Error(`Für Universum ${universe} fehlt ein DMX-Frame.`);
  }
  return snapshot;
}

function portCall(port, method, ...args) {
  return new Promise((resolve, reject) => {
    port[method](...args, error => error ? reject(error) : resolve());
  });
}

async function within(operation, ms, message) {
  let deadline;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => { deadline = setTimeout(() => reject(Error(message)), ms); })
    ]);
  } finally {
    clearTimeout(deadline);
  }
}

async function allWrites(writes) {
  const results = await Promise.allSettled(writes);
  const failed = results.find(result => result.status === "rejected");
  if (failed) throw failed.reason;
}

function usbTransport(port, profile, interrupted, ensureOpening, ioTimeoutMs, reportError) {
  let disposed = false;
  port.on("error", interrupted);
  port.on("close", interrupted);
  function closePort() {
    if (!port.isOpen) return;
    return within(portCall(port, "close"), ioTimeoutMs, "USB-Port konnte nicht geschlossen werden.");
  }
  return {
    async open() {
      // The OS may finish opening a port after its deadline. Close that handle as well.
      const opening = portCall(port, "open");
      opening.then(() => {
        if (disposed) return closePort();
      }, () => {}).catch(reportError);
      await within(opening, ioTimeoutMs, "Zeitüberschreitung beim Öffnen.").catch(error => { throw serialOpenError(port.path, error); });
      ensureOpening();
      if (profile === "usb-dmx-pro") await widgetHandshake(port);
    },
    write(levels) {
      return within((async () => {
        if (!port.isOpen) throw Error("Die USB-DMX-Verbindung ist unterbrochen.");
        await portCall(port, "write", frameFromLevels(levels));
        if (!port.isOpen) throw Error("Die USB-DMX-Verbindung ist unterbrochen.");
        await portCall(port, "drain");
      })(), ioTimeoutMs, "Ein USB-DMX-Frame konnte nicht übertragen werden.");
    },
    async close() {
      disposed = true;
      await closePort();
    }
  };
}

function udpTransport(kind, createSocket, interrupted, ioTimeoutMs) {
  const socket = createSocket("udp4");
  socket.on("error", interrupted);
  return {
    async open() {
      let failed;
      try {
        await within(new Promise((resolve, reject) => {
          failed = reject;
          socket.once("error", failed);
          socket.bind(kind === "artnet" ? artnetPort : 0, resolve);
        }), ioTimeoutMs, "Der UDP-Port konnte nicht geöffnet werden.");
      } finally {
        socket.off("error", failed);
      }
    },
    // UDP completion means the local OS accepted the datagram. ArtDmx and E1.31
    // have no per-frame acknowledgment from the gateway or its DMX devices.
    send(packet, host) {
      return within(portCall(socket, "send", packet, kind === "artnet" ? artnetPort : sacnPort, host),
        ioTimeoutMs, "Ein Netzwerk-DMX-Frame konnte nicht übertragen werden.");
    },
    async close() {
      try {
        await within(new Promise(resolve => socket.close(resolve)), ioTimeoutMs,
          "Der UDP-Port konnte nicht geschlossen werden.");
      } catch (error) {
        if (error.code !== "ERR_SOCKET_DGRAM_NOT_RUNNING") throw error;
      }
    }
  };
}

function createOutputManager({
  SerialPort = SystemSerialPort, createSocket = createDgramSocket, platform = process.platform,
  euroliteUsb = createEuroliteUsb({platform}),
  keepaliveMs = 2500, ioTimeoutMs = 650, repeatDelayMs = 45,
  assertOutputAllowed = () => {},
  reportError = error => console.error(error.message)
} = {}) {
  const cid = Buffer.from(randomUUID().replaceAll("-", ""), "hex");
  const artSequences = new Uint8Array(maxArtAddress + 1);
  const sacnSequences = new Uint8Array(maxSacnUniverse + 1);
  let session = null;
  let shuttingDown = false;

  function disconnected() {
    return Error("Die DMX-Ausgabe ist unterbrochen.");
  }

  function networkWriter(output, transport) {
    const {kind, host, address} = output;
    if (kind === "artnet") {
      return levels => {
        artSequences[address] = artSequences[address] % 255 + 1;
        return transport.send(artDmxPacket(address, artSequences[address], levels), host);
      };
    }
    return (levels, terminated) => {
      const sequence = sacnSequences[address];
      sacnSequences[address] = (sequence + 1) & 0xff;
      return transport.send(sacnDataPacket(address, sequence, cid, levels, terminated), host);
    };
  }

  async function prepare(current) {
    function ensureOpening() {
      if (current.phase !== "opening") throw disconnected();
    }
    function interrupted() {
      if (current.phase !== "stopping") end(current).catch(reportError);
    }

    ensureOpening();
    const needsUsb = current.outputs.some(output => output.kind === "usb" && output.profile !== directProfile);
    const devices = needsUsb ? await within(SerialPort.list(), ioTimeoutMs,
      "Die USB-Ports konnten nicht gelesen werden.") : [];
    ensureOpening();
    const network = new Map();
    for (const output of current.outputs) {
      let write;
      if (output.kind === "usb" && output.profile === directProfile) {
        const transport = euroliteUsb.transport(output.path);
        current.transports.push(transport);
        write = transport.write;
      } else if (output.kind === "usb") {
        const device = findSerialDevice(devices, output, platform);
        const port = new SerialPort({path: device.path, ...serialSettings(device, output.profile),
          autoOpen: false, lock: true});
        const transport = usbTransport(port, output.profile, interrupted, ensureOpening, ioTimeoutMs, reportError);
        current.transports.push(transport);
        write = transport.write;
      } else {
        if (!network.has(output.kind)) {
          const transport = udpTransport(output.kind, createSocket, interrupted, ioTimeoutMs);
          current.transports.push(transport);
          network.set(output.kind, transport);
        }
        write = networkWriter(output, network.get(output.kind));
      }
      const guardedWrite = (levels, terminated) => {
        assertOutputAllowed([output], current.context, platform);
        return write(levels, terminated);
      };
      current.endpoints.push({output, write: guardedWrite, started: false});
    }
    await allWrites(current.transports.map(transport => transport.open()));
    ensureOpening();
  }

  function watchdog(current) {
    clearTimeout(current.watchdog);
    current.expires = performance.now() + keepaliveMs;
    current.watchdog = setTimeout(() => end(current).catch(reportError), keepaliveMs);
    current.watchdog.unref();
  }

  function writeSnapshot(current, frames) {
    assertOutputAllowed(current.outputs, current.context, platform);
    return allWrites(current.endpoints.map(async endpoint => {
      if (current.phase === "stopping") throw disconnected();
      endpoint.started = true;
      await endpoint.write(frames.get(endpoint.output.universe));
    }));
  }

  function incidentSnapshot(plan, definitions) {
    const {incidentFrames, neutralFrames, version, approvedBy, approvedAt} = plan;
    return {incident: frameSnapshot(incidentFrames, definitions), neutral: frameSnapshot(neutralFrames, definitions),
      version, approvedBy, approvedAt};
  }

  function requestedFrames(current, frames) {
    return current.incident?.[current.mode] ?? frames;
  }

  function transmittedState(current) {
    const {mode, incident} = current;
    if (mode === "show") return {mode};
    const {version, approvedBy, approvedAt} = incident;
    const frames = Object.fromEntries([...incident[mode]].map(([universe, levels]) => [universe, levels.slice()]));
    return {mode, version, approvedBy, approvedAt, frames};
  }

  function liveSession(id) {
    const current = session;
    if (!current || current.id !== id || current.phase !== "active") throw disconnected();
    if (performance.now() >= current.expires) {
      end(current).catch(reportError);
      throw disconnected();
    }
    return current;
  }

  async function transmit(current, frames) {
    const pending = Promise.resolve(current.pending).then(async () => {
      const {mode, incident} = current;
      await writeSnapshot(current, requestedFrames(current, frames));
      return mode === "show" ? {} : {mode, version: incident.version};
    });
    current.pending = pending;
    try {
      const result = await pending;
      if (current.phase !== "active") throw disconnected();
      watchdog(current);
      return result;
    } catch (error) {
      end(current).catch(reportError);
      throw error;
    } finally {
      if (current.pending === pending) current.pending = null;
    }
  }

  async function sendIncidentTransition(current, mode) {
    current.transitioning = true;
    current.mode = mode;
    try {
      await transmit(current);
      return transmittedState(current);
    } finally {
      current.transitioning = false;
    }
  }

  async function writeSafe(endpoint, levels) {
    const wait = () => new Promise(resolve => setTimeout(resolve, repeatDelayMs));
    const isSacn = endpoint.output.kind === "sacn";
    if (isSacn) {
      try {
        await endpoint.write(levels);
      } finally {
        // Release the sACN stream after the safe data has had time to reach the output.
        for (let count = 0; count < 3; count += 1) {
          await wait();
          await endpoint.write(levels, true);
        }
      }
      return;
    }
    for (let count = 0; count < 3; count += 1) {
      if (count > 0) await wait();
      await endpoint.write(levels);
    }
  }

  function end(current, safeFrames = requestedFrames(current, current.safeFrames)) {
    if (current.stopping) return current.stopping;
    current.phase = "stopping";
    clearTimeout(current.watchdog);
    current.stopping = (async () => {
      try {
        await current.pending?.catch(() => {});
        const started = current.endpoints.filter(endpoint => endpoint.started);
        const safeResults = await Promise.allSettled(started.map(endpoint =>
          writeSafe(endpoint, safeFrames?.get(endpoint.output.universe) ?? zeroLevels)));
        const closed = await Promise.allSettled(current.transports.map(transport => transport.close()));
        const failed = [...safeResults, ...closed].find(result => result.status === "rejected");
        if (failed) throw failed.reason;
      } finally {
        session = null;
      }
    })();
    return current.stopping;
  }

  return {
    async start(outputs, frames, {safeFrames, context, incidentPlan, incidentMode = "incident"} = {}) {
      if (shuttingDown) throw Error("Das Lichtpult wird beendet.");
      if (session) throw Error("Es läuft bereits eine DMX-Ausgabe.");
      const definitions = outputDefinitions(outputs, platform);
      assertOutputAllowed(definitions, context, platform);
      if (incidentPlan && !["incident", "neutral"].includes(incidentMode)) throw Error("Ungültiger Notfallzustand.");
      const incident = incidentPlan ? incidentSnapshot(incidentPlan, definitions) : null;
      const mode = incident ? incidentMode : "show";
      const initial = frameSnapshot(frames, definitions);
      const safe = safeFrames === undefined ? undefined : frameSnapshot(safeFrames, definitions);
      const current = {
        id: randomUUID(), outputs: definitions, safeFrames: safe, context, phase: "opening", incident, mode,
        endpoints: [], transports: []
      };
      session = current;
      current.pending = Promise.resolve().then(async () => {
        await prepare(current);
        if (current.phase !== "opening") throw disconnected();
        await writeSnapshot(current, requestedFrames(current, initial));
      });
      try {
        await current.pending;
        if (current.phase !== "opening") throw disconnected();
        current.phase = "active";
        watchdog(current);
        return {id: current.id};
      } catch (error) {
        await end(current).catch(reportError);
        throw error;
      } finally {
        current.pending = null;
      }
    },
    async frame(id, frames) {
      const current = liveSession(id);
      if (current.pending) throw Error("Ein DMX-Frame wird bereits übertragen.");
      const snapshot = current.mode === "show" ? frameSnapshot(frames, current.outputs) : undefined;
      return transmit(current, snapshot);
    },
    async activateIncident(id, plan) {
      const current = liveSession(id);
      if (current.transitioning) throw Error("Ein zusätzlicher Notfallzustand wird bereits übertragen.");
      if (current.mode === "incident") throw Error("Der zusätzliche Notfallmodus ist bereits aktiv.");
      current.incident = incidentSnapshot(plan, current.outputs);
      return sendIncidentTransition(current, "incident");
    },
    async releaseIncident(id) {
      const current = liveSession(id);
      if (current.transitioning) throw Error("Ein zusätzlicher Notfallzustand wird bereits übertragen.");
      if (current.mode !== "incident") throw Error("Der zusätzliche Notfallmodus ist nicht aktiv.");
      return sendIncidentTransition(current, "neutral");
    },
    async resumeShow(id) {
      const current = liveSession(id);
      if (current.mode !== "neutral" || current.pending) {
        throw Error("Die neutrale Übergangsszene muss vor der Showfreigabe vollständig übertragen sein.");
      }
      current.safeFrames = current.incident.neutral;
      current.incident = null;
      current.mode = "show";
      return transmittedState(current);
    },
    async stop(id, frames) {
      const current = session;
      if (id !== undefined && (!current || id !== current.id)) throw disconnected();
      if (!current) return;
      if (current.mode === "incident") throw Error("Beende zuerst den zusätzlichen Notfallmodus.");
      if (current.mode === "neutral") return end(current);
      let safe;
      try {
        if (frames !== undefined) safe = frameSnapshot(frames, current.outputs);
      } catch (error) {
        await end(current).catch(reportError);
        throw error;
      }
      await end(current, safe);
    },
    async shutdown() {
      shuttingDown = true;
      if (session) await end(session);
    },
    get active() { return session?.phase === "active"; },
    get busy() { return session !== null; },
    get mode() { return session?.mode ?? null; }
  };
}

module.exports = {createOutputManager, artDmxPacket, sacnDataPacket, assertProtectedOutputs};
