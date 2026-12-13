"use strict";

const {execFile} = require("node:child_process");
const {win32} = require("node:path");
const {promisify} = require("node:util");
const run = promisify(execFile);

function parseMacUsb(report) {
  const devices = [];
  function visit(entries) {
    for (const entry of entries ?? []) {
      const vendorId = /^0x([a-f0-9]{4})\b/i.exec(entry.vendor_id)?.[1];
      const productId = /^0x([a-f0-9]{4})\b/i.exec(entry.product_id)?.[1];
      if (vendorId && productId) devices.push({name: entry._name, manufacturer: entry.manufacturer, vendorId, productId});
      visit(entry._items);
    }
  }
  visit(report.SPUSBDataType);
  return devices;
}

function parseWindowsUsb(report) {
  return [report].flat().filter(Boolean).flatMap(entry => {
    const ids = /^USB\\VID_([a-f0-9]{4})&PID_([a-f0-9]{4})[^\\]*\\/i.exec(entry.PNPDeviceID);
    if (!ids || /&MI_[a-f0-9]{2}\\/i.test(entry.PNPDeviceID)) return [];
    return [{name: entry.Name, manufacturer: entry.Manufacturer, vendorId: ids[1], productId: ids[2]}];
  });
}

async function connectedUsbDevices(platform = process.platform) {
  const options = {timeout: 11000, maxBuffer: 2 * 1024 * 1024, windowsHide: true};
  if (platform === "darwin") {
    const {stdout} = await run("/usr/sbin/system_profiler", ["SPUSBDataType", "-json"], options);
    return parseMacUsb(JSON.parse(stdout));
  }
  if (platform === "win32") {
    const executable = win32.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const query = "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); " +
      "Get-CimInstance Win32_PnPEntity -Filter \"Present = TRUE AND PNPDeviceID LIKE 'USB%'\" -ErrorAction Stop | " +
      "Select-Object Name, Manufacturer, PNPDeviceID | ConvertTo-Json -Compress";
    const {stdout} = await run(executable, ["-NoProfile", "-NonInteractive", "-Command", query], options);
    return parseWindowsUsb(stdout.trim() ? JSON.parse(stdout) : []);
  }
  throw Error("Die USB-Geräteliste ist unter macOS und Windows verfügbar.");
}

module.exports = {connectedUsbDevices, parseMacUsb, parseWindowsUsb};
