"use strict";

const assert = require("node:assert/strict");
const {EventEmitter} = require("node:events");
const {test} = require("node:test");
const {widgetHandshake, blackPacket, frameFromLevels} = require("../lib/dmx.cjs");

test("512 DMX-Kanäle mit USB-DMX-Pro-Rahmen", () => {
  const values = Array(512).fill(0);
  values[0] = 123;
  values[511] = 255;
  const frame = frameFromLevels(values);
  assert.equal(frame.length, 518);
  assert.deepEqual([...frame.subarray(0, 6)], [0x7e, 6, 1, 2, 0, 123]);
  assert.deepEqual([...frame.subarray(-2)], [255, 0xe7]);
  assert.ok(blackPacket.subarray(4, -1).every(byte => byte === 0));
});

test("ungültige DMX-Werte werden abgewiesen", () => {
  assert.throws(() => frameFromLevels([255]));
  assert.throws(() => frameFromLevels(Array(512).fill(-1)));
  assert.throws(() => frameFromLevels(Array(512).fill(256)));
  assert.throws(() => frameFromLevels(Array(512).fill(1.5)));
});

test("USB-Prüfung akzeptiert eine fragmentierte Pro-Antwort", async () => {
  const port = new EventEmitter();
  port.write = (frame, done) => {
    assert.deepEqual([...frame], [0x7e, 3, 2, 0, 0, 0, 0xe7]);
    done();
    port.emit("data", Buffer.from([0, 0x7e, 3, 5]));
    port.emit("data", Buffer.from([0, 1, 2, 0x7e, 16, 25, 0xe7]));
  };
  await widgetHandshake(port);
  assert.equal(port.listenerCount("data"), 0);
});

test("ein Portfehler bricht die USB-Prüfung ab und räumt Listener auf", async () => {
  const port = new EventEmitter();
  port.write = (_, done) => done(Error("USB getrennt"));
  await assert.rejects(widgetHandshake(port), /USB getrennt/);
  assert.equal(port.listenerCount("data"), 0);
  assert.equal(port.listenerCount("error"), 0);
});
