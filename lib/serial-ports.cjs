"use strict";

function isSerialPort(path, platform = process.platform) {
  if (typeof path !== "string") return false;
  if (platform === "win32") return /^COM[1-9]\d*$/i.test(path);
  if (platform === "darwin") return /^\/dev\/cu\.[a-z0-9._-]+$/i.test(path);
  return false;
}

function isEuroliteMk2Port(port) {
  return String(port.vendorId).toLowerCase() === "0403" && String(port.productId).toLowerCase() === "6001";
}

function serialSettings(port, profile) {
  if (profile === "eurolite-mk2") {
    if (!isEuroliteMk2Port(port)) throw Error("Wähle den FTDI-Port deines EUROLITE MK2.");
    return {baudRate: 250000, dataBits: 8, stopBits: 2, parity: "none"};
  }
  if (profile === "usb-dmx-pro") return {baudRate: 57600};
  throw Error("Wähle den Typ deines USB-DMX-Interfaces.");
}

module.exports = {isSerialPort, isEuroliteMk2Port, serialSettings};
