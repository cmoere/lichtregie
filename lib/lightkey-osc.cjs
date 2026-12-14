"use strict";

const dgram = require("node:dgram");

/* OSC input for the Lightkey area. Accepts Lightkey's address set (/live, /palette, /output, /beat,
   /fixture) and queues the messages for the app, which polls them. Listens on 127.0.0.1 unless
   the operator explicitly allows the network. */

const allowedRoots = new Set(["live", "palette", "output", "beat", "fixture"]);

function readString(packet, offset) {
  const end = packet.indexOf(0, offset);
  if (end === -1) return null;
  const next = (end + 4) & ~3;
  if (next > packet.length) return null;
  return {value: packet.toString("utf8", offset, end), next};
}

function parseMessage(packet) {
  const address = readString(packet, 0);
  if (!address || !address.value.startsWith("/") || address.value.length > 400) return null;
  const root = address.value.split("/")[1];
  if (!allowedRoots.has(root)) return null;
  const tags = readString(packet, address.next);
  if (!tags || !tags.value.startsWith(",")) return {address: address.value, args: []};
  let offset = tags.next;
  const args = [];
  for (const tag of tags.value.slice(1)) {
    if (tag === "i") { if (offset + 4 > packet.length) return null; args.push(packet.readInt32BE(offset)); offset += 4; }
    else if (tag === "f") { if (offset + 4 > packet.length) return null; args.push(packet.readFloatBE(offset)); offset += 4; }
    else if (tag === "d") { if (offset + 8 > packet.length) return null; args.push(packet.readDoubleBE(offset)); offset += 8; }
    else if (tag === "s") { const text = readString(packet, offset); if (!text) return null; args.push(text.value.slice(0, 200)); offset = text.next; }
    else if (tag === "T") args.push(true);
    else if (tag === "F") args.push(false);
    else if (tag === "N") args.push(null);
    else return null;
  }
  return {address: address.value, args: args.map(value => typeof value === "number" && !Number.isFinite(value) ? 0 : value)};
}

function parsePacket(packet, depth = 0) {
  if (packet.length < 4 || packet.length > 8192 || packet.length % 4 || depth > 4) return [];
  if (packet.subarray(0, 8).toString("ascii") === "#bundle\0") {
    const messages = [];
    let offset = 16;
    while (offset + 4 <= packet.length) {
      const size = packet.readInt32BE(offset);
      offset += 4;
      if (size <= 0 || offset + size > packet.length) break;
      messages.push(...parsePacket(packet.subarray(offset, offset + size), depth + 1));
      offset += size;
    }
    return messages;
  }
  const message = parseMessage(packet);
  return message ? [message] : [];
}

function createLightkeyOsc() {
  let socket = null;
  let port = null;
  let network = false;
  let queue = [];

  async function stop() {
    const previous = socket;
    socket = null;
    port = null;
    queue = [];
    if (previous) await new Promise(resolve => previous.close(resolve));
    return status();
  }

  async function start(candidate, allowNetwork) {
    if (!Number.isInteger(candidate) || candidate < 1024 || candidate > 65535) throw Error("Gib einen UDP-Port zwischen 1024 und 65535 ein.");
    await stop();
    const listener = dgram.createSocket("udp4");
    listener.on("message", packet => {
      for (const message of parsePacket(packet)) {
        queue.push(message);
        if (queue.length > 200) queue.shift();
      }
    });
    await new Promise((resolve, reject) => {
      listener.once("error", reject);
      listener.bind(candidate, allowNetwork ? "0.0.0.0" : "127.0.0.1", () => { listener.off("error", reject); resolve(); });
    }).catch(error => {
      listener.close();
      throw Error(error.code === "EADDRINUSE" ? `UDP-Port ${candidate} ist bereits belegt.` : "Der OSC-Eingang konnte nicht geöffnet werden.");
    });
    socket = listener;
    port = candidate;
    network = allowNetwork === true;
    return status();
  }

  function status() { return {port, network}; }
  function poll() {
    const messages = queue;
    queue = [];
    return {...status(), messages};
  }

  return {start, stop, status, poll};
}

module.exports = {createLightkeyOsc, parsePacket};
