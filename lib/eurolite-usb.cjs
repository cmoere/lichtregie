"use strict";

const {frameFromLevels} = require("./dmx.cjs");

const directProfile = "eurolite-direct";
const endpointAddress = 0x02;
const timeout = 500;
const usbPath = serial => /^[-\w.]{1,100}$/.test(serial) ? `ftdi:${serial}` : "";
const isEuroliteUsbPath = path => typeof path === "string" && /^ftdi:[-\w.]{1,100}$/.test(path);

function call(target, method, ...args) {
  return new Promise((resolve, reject) => target[method](...args, (error, value) => error ? reject(error) : resolve(value)));
}

function usbError(error) {
  if (error.errno === -3 || error.errno === -6) {
    return Error("macOS verweigert den direkten USB-Zugriff. Beende Lightkey und andere Lichtprogramme. Falls ein serieller Anschluss erkannt wird, prüfe die serielle MK2-Ausgabe.", {cause:error});
  }
  if (error.errno === -4) return Error("Das EUROLITE-Interface wurde getrennt. Verbinde es erneut und suche nach Hardware.", {cause:error});
  return Error("Direkter EUROLITE-USB-Zugriff fehlgeschlagen: " + error.message, {cause:error});
}

async function serialOf(device) {
  const index = device.deviceDescriptor.iSerialNumber;
  if (!index) return "";
  device.timeout = timeout;
  const serial = await call(device, "getStringDescriptor", index);
  return typeof serial === "string" ? serial.trim() : "";
}

function createEuroliteUsb({platform = process.platform, getDevices = () => require("usb").getDeviceList()} = {}) {
  const supported = platform === "darwin";
  let scanning;

  async function candidates() {
    const devices = getDevices().filter(({deviceDescriptor:d}) => d.idVendor === 0x0403 && d.idProduct === 0x6001);
    const results = [];
    for (const device of devices) {
      const location = `USB-Bus ${device.busNumber} · Gerät ${device.deviceAddress}`;
      let opened = false;
      try {
        device.open(false);
        opened = true;
        const serialNumber = await serialOf(device);
        const path = usbPath(serialNumber);
        results.push({path, location, serialNumber, problem:path ? "" : "Keine eindeutige USB-Seriennummer lesbar."});
      } catch (error) {
        results.push({path:"", location, problem:usbError(error).message});
      } finally {
        if (opened) device.close();
      }
    }
    const paths = results.map(device => device.path);
    return results.map(device => device.path && paths.filter(path => path === device.path).length > 1 ?
      {...device, path:"", problem:"Mehrere Geräte melden dieselbe USB-Seriennummer."} : device);
  }

  function list() {
    if (!supported) return Promise.resolve([]);
    scanning ??= candidates().finally(() => { scanning = null; });
    return scanning;
  }

  function transport(path) {
    if (!supported || !isEuroliteUsbPath(path)) throw Error("Wähle ein erkanntes EUROLITE-Interface für den direkten USB-Zugriff unter macOS.");
    let device;
    let claimed;
    let endpoint;
    async function close() {
      if (!device) return;
      try { if (claimed) await call(claimed, "release"); }
      finally {
        const handle = device;
        device = claimed = endpoint = undefined;
        handle.close();
      }
    }
    return {
      async open() {
        try {
          const listed = (await list()).find(item => item.path === path);
          if (!listed) throw Error("Das zugewiesene USB-Gerät ist nicht eindeutig erreichbar. Prüfe den Anschluss oder wähle es neu.");
          const matches = getDevices().filter(item => item.deviceDescriptor.idVendor === 0x0403 && item.deviceDescriptor.idProduct === 0x6001 &&
            `USB-Bus ${item.busNumber} · Gerät ${item.deviceAddress}` === listed.location);
          if (matches.length !== 1) throw Error("Das USB-Gerät hat sich seit der Suche geändert.");
          const handle = matches[0];
          handle.open();
          device = handle;
          if (usbPath(await serialOf(device)) !== path) throw Error("Am USB-Anschluss wurde ein anderes Gerät erkannt.");
          const selected = device.interfaces.find(iface => iface.endpoints.some(item => item.address === endpointAddress && item.transferType === 2));
          if (!selected) throw Error("Das USB-Gerät stellt keinen passenden Ausgabe-Endpunkt bereit.");
          selected.claim();
          claimed = selected;
          endpoint = selected.endpoints.find(item => item.address === endpointAddress);
          endpoint.timeout = timeout;
          // FT232R vendor request used by the documented MK2 driver, divisor 3 MHz / 250 kHz.
          await call(device, "controlTransfer", 0x40, 0x03, 12, 0, Buffer.alloc(0));
        } catch (error) {
          await close().catch(() => {});
          throw usbError(error);
        }
      },
      async write(levels) {
        if (!endpoint) throw Error("Das EUROLITE-Interface ist nicht geöffnet.");
        try {
          const frame = frameFromLevels(levels);
          const transferred = await call(endpoint, "transfer", frame);
          if (transferred !== frame.length) throw Error(`Unvollständiger DMX-Frame (${transferred} von ${frame.length} Byte).`);
        }
        catch (error) { throw usbError(error); }
      },
      close
    };
  }

  return {supported, list, transport};
}

module.exports = {createEuroliteUsb, directProfile, isEuroliteUsbPath};
