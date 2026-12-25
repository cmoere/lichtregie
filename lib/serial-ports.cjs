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

function portIdentity(port) {
  if (!port.serialNumber) return "";
  return [port.vendorId || "", port.productId || "", port.serialNumber].join(":").slice(0, 256);
}

function availableSerialPorts(devices, platform = process.platform) {
  return devices.filter(device => isSerialPort(device.path, platform)).map(device => ({
    path: device.path, name: device.manufacturer || "", serialNumber: device.serialNumber || "",
    vendorId: device.vendorId || "", productId: device.productId || "",
    identity: portIdentity(device), mk2Candidate: isEuroliteMk2Port(device)
  })).sort((a, b) => a.path.localeCompare(b.path, "de", {numeric: true}));
}

function findSerialDevice(devices, {path, identity}, platform = process.platform) {
  const key = value => platform === "win32" ? value.toUpperCase() : value;
  const device = devices.find(candidate => isSerialPort(candidate.path, platform) && key(candidate.path) === key(path));
  if (!device) throw Error(`Der gewählte Port ${path} ist nicht angeschlossen. Prüfe den Anschluss oder wähle ihn neu.`);
  if (identity && identity !== portIdentity(device)) throw Error(`An ${path} wurde ein anderes Gerät erkannt. Wähle das Interface neu.`);
  return device;
}

function serialSettings(port, profile) {
  if (profile === "eurolite-mk2") {
    if (!isEuroliteMk2Port(port)) throw Error("Wähle den FTDI-Port deines EUROLITE MK2.");
    return {baudRate: 250000, dataBits: 8, stopBits: 2, parity: "none"};
  }
  if (profile === "usb-dmx-pro") return {baudRate: 57600};
  throw Error("Wähle den Typ deines USB-DMX-Interfaces.");
}

function serialOpenError(path, error) {
  if (/busy|cannot lock|access denied|zugriff verweigert|permission|denied/i.test(error.message)) {
    return Error(`${path} ist belegt oder nicht zugänglich. Beende Lightkey und andere Lichtprogramme und prüfe den Anschluss erneut.`, {cause:error});
  }
  return Error(`${path} konnte nicht geöffnet werden: ${error.message}`, {cause:error});
}

module.exports = {isSerialPort, isEuroliteMk2Port, availableSerialPorts, findSerialDevice, serialSettings, serialOpenError};
