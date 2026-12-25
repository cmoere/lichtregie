import assert from "node:assert/strict";
import test from "node:test";
import {matchingInterface, outputKey, outputRoutes} from "../public/auto-output.mjs";

const port = (path, extra = {}) => ({path, identity: "0403:6001:" + path, serialNumber: path, vendorId: "0403", productId: "6001", mk2Candidate: true, ...extra});
const usb = (id, path) => ({id, name: "U" + id, kind: "usb", path, identity: "0403:6001:" + path, profile: "eurolite-mk2"});
const lamp = (id, universe, start = 1) => ({id, name: id, universe, start, channels: [], profileRef: {id: "p", revision: 1, modeId: "m"}});

test("Startet, was angeschlossen ist, und wartet auf den Rest", () => {
  const project = {universes: [usb(1, "COM3"), usb(2, "COM4"), {id: 3, kind: "sacn", host: "10.0.0.2", address: 1}, {id: 4, kind: "virtual"}], fixtures: [lamp("a", 1), lamp("b", 2), lamp("c", 4)]};
  const {ready, missing} = outputRoutes(project, [port("COM3")]);
  assert.deepEqual(ready.map(item => item.id), [1]);
  assert.deepEqual(missing.map(item => item.id), [2]);
  assert.deepEqual(outputRoutes(project, []).ready, []);
  assert.deepEqual(outputRoutes({...project, fixtures: [...project.fixtures, lamp("d", 3)]}, []).ready.map(item => item.id), [3], "Netzwerk braucht kein Interface");
});

test("Ordnet nur einen eindeutigen Fall von selbst zu", () => {
  const virtual = id => ({id, kind: "virtual"});
  const one = {universes: [virtual(1), virtual(2)], fixtures: [lamp("a", 1)]};
  assert.deepEqual([matchingInterface(one, [port("COM3")]).universe.id, matchingInterface(one, [port("COM3")]).port.path], [1, "COM3"]);
  assert.equal(matchingInterface(one, [port("COM3"), port("COM4")]), null, "zwei Interfaces");
  assert.equal(matchingInterface({...one, fixtures: [lamp("a", 1), lamp("b", 2)]}, [port("COM3")]), null, "zwei offene Universen");
  assert.equal(matchingInterface(one, [port("COM3", {mk2Candidate: false, productId: "1234"})]), null, "fremdes USB-Gerät");
  assert.equal(matchingInterface({universes: [usb(1, "COM3"), virtual(2)], fixtures: [lamp("a", 1), lamp("b", 2)]}, [port("COM3")]), null, "schon vergeben");
  assert.equal(matchingInterface(one, [port("COM3"), port("usb:1", {direct: true})]).port.path, "COM3", "dasselbe Gerät doppelt gemeldet");
});

test("Namen ändern die Ausgabe nicht, Adressen schon", () => {
  const project = {universes: [usb(1, "COM3")], fixtures: [lamp("a", 1)]};
  const key = value => outputKey(value, outputRoutes(value, [port("COM3")]).ready);
  assert.equal(key(project), key({...project, fixtures: [{...lamp("a", 1), name: "Neu"}]}));
  assert.notEqual(key(project), key({...project, fixtures: [lamp("a", 1, 9)]}));
});
