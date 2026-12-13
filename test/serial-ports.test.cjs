"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {isSerialPort, isEuroliteMk2Port, availableSerialPorts, findSerialDevice, serialSettings} = require("../lib/serial-ports.cjs");
const {parseMacUsb, parseWindowsUsb} = require("../lib/usb-devices.cjs");

test("Windows akzeptiert COM-Ports einschließlich zweistelliger Nummern", () => {
  for (const path of ["COM3", "COM10", "com42"]) assert.ok(isSerialPort(path, "win32"));
  for (const path of ["COM0", "COM", "COM12.exe", "/dev/cu.usbserial-A42", null]) {
    assert.equal(isSerialPort(path, "win32"), false);
  }
});

test("macOS akzeptiert serielle cu-Geräte und lehnt Windows-Namen ab", () => {
  for (const path of ["/dev/cu.usbserial-A42", "/dev/cu.usbmodem2101"]) {
    assert.ok(isSerialPort(path, "darwin"));
  }
  for (const path of ["COM3", "/dev/tty.usbserial-A42", "/dev/cu.../file", undefined]) {
    assert.equal(isSerialPort(path, "darwin"), false);
  }
});

test("andere Betriebssysteme erhalten keinen USB-Port", () => {
  assert.equal(isSerialPort("/dev/cu.usbserial-A42", "linux"), false);
});

test("EUROLITE MK2 verwendet den FTDI-Port mit 250.000 Baud", () => {
  const ftdi = {path: "COM3", vendorId: "0403", productId: "6001"};
  const otherPort = {path: "COM4", vendorId: "1A86", productId: "7523"};
  assert.ok(isEuroliteMk2Port(ftdi));
  assert.equal(isEuroliteMk2Port({path: "COM5"}), false);
  assert.deepEqual(serialSettings(ftdi, "eurolite-mk2"), {baudRate: 250000, dataBits: 8, stopBits: 2, parity: "none"});
  assert.throws(() => serialSettings(otherPort, "eurolite-mk2"), /FTDI-Port/);
  assert.deepEqual(serialSettings(ftdi, "usb-dmx-pro"), {baudRate: 57600});
  assert.throws(() => serialSettings(ftdi, "unbekannt"), /Typ/);
});

test("Anschlusssuche zeigt alle seriellen Ports und prüft ein ausgewähltes Gerät erneut", () => {
  const ftdi = {path:"COM11", manufacturer:"FTDI", vendorId:"0403", productId:"6001", serialNumber:"Interface-A"};
  const ports = [{path:"COM22"}, ftdi, {path:"COM3", vendorId:"1A86", productId:"7523"}, {path:"/dev/tty0"}];
  const available = availableSerialPorts(ports, "win32");
  assert.deepEqual(available.map(port => [port.path, port.mk2Candidate]), [["COM3",false],["COM11",true],["COM22",false]]);
  const selection = {...available[1], path:"com11"};
  assert.equal(findSerialDevice(ports, selection, "win32"), ftdi);
  assert.throws(() => findSerialDevice([], selection, "win32"), /nicht angeschlossen/);
  assert.throws(() => findSerialDevice([{...ftdi, serialNumber:"Interface-B"}], selection, "win32"), /anderes Gerät/);
});

test("USB-Geräte ohne seriellen Port sind im USB-Bestand sichtbar", () => {
  const mac = {SPUSBDataType:[{_name:"Bus",_items:[{_name:"Hub", vendor_id:"0x1234", product_id:"0x5678", _items:[
    {_name:"USB-Interface", vendor_id:"0x0403  (FTDI)", product_id:"0x6001",manufacturer:"FTDI"}
  ]}]}]};
  assert.deepEqual(parseMacUsb(mac).map(device => device.name), ["Hub","USB-Interface"]);
  const windows = [{Name:"USB-Interface", Manufacturer:"FTDI", PNPDeviceID:"USB\\VID_0403&PID_6001\\1234"},
    {Name:"Zusammengesetzte Funktion", PNPDeviceID:"USB\\VID_0403&PID_6001&MI_00\\1234"},
    {Name:"PCI-Controller", PNPDeviceID:"PCI\\VID_0403&PID_6001\\1234"}];
  assert.deepEqual(parseWindowsUsb(windows), [{name:"USB-Interface", manufacturer:"FTDI", vendorId:"0403", productId:"6001"}]);
});
