"use strict";

function packet(label, payload) {
  const header = Buffer.from([0x7e, label, payload.length & 255, payload.length >> 8]);
  return Buffer.concat([header, payload, Buffer.from([0xe7])]);
}

const blackPacket = packet(6, Buffer.alloc(513));

function receivePacket(onPacket) {
  let buffer = Buffer.alloc(0);
  return chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const start = buffer.indexOf(0x7e);
      buffer = start === -1 ? Buffer.alloc(0) : buffer.subarray(start);
      if (buffer.length < 4) return;
      const length = buffer[2] | (buffer[3] << 8);
      if (length > 600) {
        buffer = buffer.subarray(1);
        continue;
      }
      const end = 4 + length;
      if (buffer.length <= end) return;
      if (buffer[end] !== 0xe7) {
        buffer = buffer.subarray(1);
        continue;
      }
      onPacket(buffer[1], buffer.subarray(4, end));
      buffer = buffer.subarray(end + 1);
    }
  };
}

function widgetHandshake(port) {
  return new Promise((resolve, reject) => {
    function finish(error) {
      clearTimeout(timer);
      port.off("data", data);
      port.off("error", finish);
      if (error) reject(error);
      else resolve();
    }
    const timer = setTimeout(() => finish(new Error(
      "Keine passende USB-DMX-Pro-Antwort. Prüfe Anschluss, Port und ob eine andere Lichtsoftware das Interface geöffnet hat."
    )), 1500);
    const data = receivePacket((label, payload) => {
      if (label === 3 && payload.length === 5) finish();
    });
    port.on("data", data);
    port.on("error", finish);
    port.write(packet(3, Buffer.alloc(2)), error => {
      if (error) finish(error);
    });
  });
}

function frameFromLevels(levels) {
  if (!Array.isArray(levels) || levels.length !== 512 ||
      !levels.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
    throw Error("Ein DMX-Frame muss 512 Werte zwischen 0 und 255 enthalten.");
  }
  const bytes = Buffer.alloc(513);
  bytes.set(levels, 1);
  return packet(6, bytes);
}


module.exports = {widgetHandshake, blackPacket, frameFromLevels};
