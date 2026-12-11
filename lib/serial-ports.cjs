"use strict";

function isSerialPort(path, platform = process.platform) {
  if (typeof path !== "string") return false;
  if (platform === "win32") return /^COM[1-9]\d*$/i.test(path);
  if (platform === "darwin") return /^\/dev\/cu\.[a-z0-9._-]+$/i.test(path);
  return false;
}

module.exports = {isSerialPort};
