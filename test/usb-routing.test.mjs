import test from "node:test";
import assert from "node:assert/strict";
import {assignedUsbPort,resolveUsbRoutes} from "../public/patch-model.mjs";
import {availableSerialPorts,findSerialDevice} from "../lib/serial-ports.cjs";

const device = (path,serialNumber) => ({path,serialNumber,vendorId:"0403",productId:"6001"});
const route = (universe,path,id) => ({universe,path,identity:"0403:6001:"+id,kind:"usb",profile:"eurolite-mk2"});

test("Seriennummern folgen zwei vertauschten COM-Anschlüssen ohne Projektänderung",()=>{
  const routes=[route(1,"COM3","A"),route(2,"COM7","B")];
  const devices=[device("COM3","B"),device("COM7","A")];
  const resolved=resolveUsbRoutes(routes,availableSerialPorts(devices,"win32"));
  assert.deepEqual(resolved.map(r=>r.path),["COM7","COM3"]);
  assert.deepEqual(routes.map(r=>r.path),["COM3","COM7"]);
  for (const r of resolved) assert.equal(findSerialDevice(devices,r,"win32").path,r.path);
  assert.throws(()=>findSerialDevice([device("COM7","C")],resolved[0],"win32"),/anderes Gerät/);
});

test("macOS erkennt den neuen seriellen Anschluss und lässt Direkt-USB und Netzwerk unverändert",()=>{
  const serial=route(1,"/dev/cu.old","A");
  const direct={kind:"usb",profile:"eurolite-direct",path:"ftdi:B",universe:2};
  const net={kind:"sacn",universe:3};
  const ports=[...availableSerialPorts([device("/dev/cu.new","A")],"darwin"),{direct:true,path:"ftdi:B"}];
  assert.deepEqual(resolveUsbRoutes([serial,direct,net],ports),[{...serial,path:"/dev/cu.new"},direct,net]);
});

test("Keine Auswahl bei fehlender, fremder oder mehrdeutiger Kennung und Doppelbelegung",()=>{
  const a=route(1,"COM1","A");
  const ports=availableSerialPorts([device("COM2","A")],"win32");
  for (const devices of [[],[device("COM1","B")],[device("COM1","A"),device("COM2","A")]]) {
    assert.throws(()=>resolveUsbRoutes([a],availableSerialPorts(devices,"win32")),/nicht eindeutig/);
  }
  assert.equal(assignedUsbPort({...a,identity:""},ports),undefined);
  assert.throws(()=>resolveUsbRoutes([a,{...a,universe:2}],ports),/mehrfach/);
});
