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

module.exports = {artnetPort, sacnPort, dmxSlots, maxArtAddress, maxSacnUniverse, integerInRange, validateLevels, artDmxPacket, sacnDataPacket, sacnGroup};
