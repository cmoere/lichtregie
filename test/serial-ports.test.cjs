"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {isSerialPort} = require("../lib/serial-ports.cjs");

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
