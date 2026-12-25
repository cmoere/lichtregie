"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const {createEuroliteUsb} = require("../lib/eurolite-usb.cjs");
const {createOutputManager, assertProtectedOutputs} = require("../lib/multi-output.cjs");

function fixture(serial = "EU42", claimError, shortTransfer = false) {
  const operations = [];
  const endpoint = {address:2, transferType:2, transfer(data, callback) { operations.push(data); callback(null, data.length - Number(shortTransfer)); }};
  const device = {
    busNumber:1, deviceAddress:4, deviceDescriptor:{idVendor:0x0403,idProduct:0x6001,iSerialNumber:3},
    open(config = true) { operations.push(config ? "open" : "descriptor"); },
    close() { operations.push("close"); },
    getStringDescriptor(index, callback) { assert.equal(index,3); callback(null,serial); },
    controlTransfer(type, request, value, index, buffer, callback) {
      operations.push([type,request,value,index,buffer.length]); callback();
    },
    interfaces:[{endpoints:[endpoint], claim() {
      if (claimError) throw claimError;
      operations.push("claim");
    }, release(callback) { operations.push("release"); callback(); }}]
  };
  return {device,operations};
}

const route = {universe:1,kind:"usb",path:"ftdi:EU42",profile:"eurolite-direct"};
const frames = {1:Array(512).fill(17)};

test("direkter MK2-Test initialisiert FTDI und sendet dabei keine DMX-Frames", async () => {
  const {device,operations} = fixture();
  const usb = createEuroliteUsb({platform:"darwin",getDevices:()=>[device]});
  assert.equal((await usb.list())[0].path, route.path);
  assert.deepEqual(operations.splice(0), ["descriptor","close"]);
  const transport = usb.transport(route.path);
  await transport.open();
  await transport.close();
  assert.deepEqual(operations, ["descriptor","close","open","claim",[0x40,3,12,0,0],"release","close"]);
});

test("der Ausgabedienst überträgt vollständige Frames direkt per USB ohne seriellen Port", async () => {
  const {device,operations} = fixture();
  const euroliteUsb = createEuroliteUsb({platform:"darwin",getDevices:()=>[device]});
  const manager = createOutputManager({platform:"darwin",euroliteUsb,repeatDelayMs:1,
    SerialPort:{list(){ assert.fail("Für direkten USB-Zugriff wird kein serieller Port benötigt"); }}});
  const {id} = await manager.start([route],frames);
  await manager.stop(id,frames);
  const packets = operations.filter(Buffer.isBuffer);
  assert.equal(packets.length,4);
  for (const packet of packets) {
    assert.deepEqual([...packet.subarray(0,6)], [0x7e,6,1,2,0,17]);
    assert.equal(packet.length,518);
    assert.equal(packet.at(-1),0xe7);
  }
  assert.deepEqual(operations.slice(-2), ["release","close"]);
});

test("uneindeutige oder belegte USB-Geräte bleiben ohne Ausgabe und USB-Schutzsperren gelten auch direkt", async () => {
  const first = fixture();
  const second = fixture();
  const devices = createEuroliteUsb({platform:"darwin",getDevices:()=>[first.device,second.device]});
  assert.ok((await devices.list()).every(item=>!item.path));
  await assert.rejects(devices.transport(route.path).open(), /nicht eindeutig/);
  const busy = fixture("EU42",Object.assign(Error("busy"),{errno:-6}));
  const usb = createEuroliteUsb({platform:"darwin",getDevices:()=>[busy.device]});
  await assert.rejects(usb.transport(route.path).open(), /Beende andere Lichtprogramme/);
  assert.equal(busy.operations.at(-1),"close");
  assert.ok(!busy.operations.some(Buffer.isBuffer));
  assert.throws(() => assertProtectedOutputs([route],{blockedDestinations:[{kind:"usb",path:"/dev/cu.usbserial-EU42"}]}, {}, "darwin"), /Schutzsperre/);
});

test("eine gekürzte USB-Übertragung wird nicht als gesendet bestätigt", async () => {
  const {device} = fixture("EU42", undefined, true);
  const usb = createEuroliteUsb({platform:"darwin",getDevices:()=>[device]});
  const transport = usb.transport(route.path);
  await transport.open();
  try { await assert.rejects(transport.write(frames[1]), /Unvollständiger DMX-Frame \(517 von 518 Byte\)/); }
  finally { await transport.close(); }
});
