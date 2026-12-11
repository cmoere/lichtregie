"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {isSerialPort, isEuroliteMk2Port, serialSettings} = require("../lib/serial-ports.cjs");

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
