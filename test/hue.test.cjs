"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const tls = require("node:tls");
const {once} = require("node:events");
const {X509Certificate} = require("node:crypto");
const selfsigned = require("selfsigned");
const {createHue, handshake, colorXY} = require("../lib/hue.cjs");

const host = "192.168.10.24";
const pin = Array(32).fill("12").join(":");
const room = "87953f85-08ff-43fe-bacd-cb7808e1de28";
const zone = "01d49bd8-f9e2-4287-9634-ba9ab0dabc14";
const house = "53c4aa50-7756-40ff-a854-3b1a3b54cb71";
const scene = "48adbc40-f726-4a2d-8f0b-24d4f7087ab2";
const light = "590bdd34-6eca-43b0-b255-fbcbf69ecc30";

test("Hue requires private IP, reviewed pin and physical link button, and keeps the key server-side", async () => {
  let linkButton = false;
  let saved, calls = [], allowed = true;
  const store = {available: () => true, get: () => saved, set: (_key, value) => { saved = value; }, remove: () => { saved = null; }};
  const hue = createHue({store, allowed: () => allowed, probe: async () => ({pin, identity: "Bridge"}),
    request: async (bridge, path, operation) => {
      calls.push({bridge, path, operation});
      return linkButton ? [{success: {username: "test_application_key"}}] : [{error: {type: 101}}];
    }});
  await assert.rejects(hue.run({action: "inspect", host: "192.168.10.24:443"}), /IPv4/);
  await assert.rejects(hue.run({action: "inspect", host: "127.0.0.1"}), /IPv4/);
  await assert.rejects(hue.run({action: "pair", host, pin}), /Fingerabdruck/);
  assert.deepEqual(await hue.run({action: "inspect", host}), {host, pin, identity: "Bridge"});
  await assert.rejects(hue.run({action: "pair", host, pin: pin.replace("12", "13")}), /Fingerabdruck/);
  assert.equal(calls.length, 0);
  await assert.rejects(hue.run({action: "pair", host, pin}), /Drücke die Taste/);
  linkButton = true;
  const result = await hue.run({action: "pair", host, pin});
  assert.deepEqual(result, {paired: true, host, identity: "Bridge", persistent: true});
  assert.equal(saved.key, "test_application_key");
  assert.deepEqual(await createHue({store}).run({action: "status"}), result);
  await assert.rejects(hue.run({action: "pair", host, pin}), /Trenne zuerst/);
  allowed = false;
  await assert.rejects(hue.run({action: "set", id: light, on: true}), {status: 403});
  allowed = true;
  assert.equal((await hue.run({action: "forget"})).paired, false);
  assert.equal(saved, null);
});

test("Hue controls named CLIP v2 resources with restricted payloads and no whole-home target", async () => {
  const calls = [];
  const data = [
    {id: room, type: "room", metadata: {name: "Kirche"}, children: [{rid: light, rtype: "light"}]},
    {id: house, type: "bridge_home"},
    {id: zone, type: "grouped_light", owner: {rid: room}, on: {on: false}},
    {id: "76339321-cd38-47d7-b71d-aaebd5eb3d68", type: "grouped_light", owner: {rid: house}, on: {on: false}},
    {id: light, type: "light", metadata: {name: "Altar"}, on: {on: true}, dimming: {}, color: {}},
    {id: scene, type: "scene", metadata: {name: "Einlass"}, group: {rid: room}}
  ];
  const hue = createHue({store: {get: () => ({host, pin, key: "test_application_key"})},
    request: async (_, path, options) => {
      calls.push({path, options});
      return {data: options ? [] : data, errors: []};
    }});
  const result = await hue.run({action: "list"});
  assert.deepEqual(result.resources.map(item => item.name), ["Kirche", "Altar", "Einlass"]);
  assert.equal(result.resources[0].color, true);
  assert.equal(result.resources[0].dimmable, true);
  await assert.rejects(hue.run({action: "set", id: room, on: false}), /Hue-Ziele/);
  await assert.rejects(hue.run({action: "set", id: light, on: true, brightness: 0}), /Helligkeit/);
  await hue.run({action: "set", id: light, on: true, brightness: 65, color: "#ff0000"});
  assert.equal(calls.at(-1).path, "/clip/v2/resource/light/" + light);
  assert.deepEqual(calls.at(-1).options, {method: "PUT", data: {on: {on: true}, dimming: {brightness: 65}, color: {xy: colorXY("#ff0000")}}});
  await hue.run({action: "set", id: zone, on: false, brightness: 50, color: "#ff0000"});
  assert.deepEqual(calls.at(-1).options.data, {on: {on: false}});
  await hue.run({action: "set", id: scene});
  assert.deepEqual(calls.at(-1), {path: "/clip/v2/resource/scene/" + scene, options: {method: "PUT", data: {recall: {action: "active"}}}});
});

test("Hue checks the pinned certificate on the TLS handshake before sending a command", async t => {
  const cert = await selfsigned.generate([{name: "commonName", value: "Mock Hue"}], {keyType: "ec", curve: "P-256"});
  const server = tls.createServer({key: cert.private, cert: cert.cert});
  let received = "";
  server.on("secureConnection", socket => {
    socket.on("data", data => { received += data.toString(); });
    socket.on("error", () => {});
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const connect = options => tls.connect({...options, host: "127.0.0.1", port: server.address().port});
  const verified = expected => new Promise((resolve, reject) => {
    handshake(host, expected, (error, socket) => {
      if (error) reject(error);
      else socket.end("test local command", resolve);
    }, connect);
  });
  await assert.rejects(verified(pin), /Zertifikat/);
  assert.equal(received, "");
  await verified(new X509Certificate(cert.cert).fingerprint256);
  for (let attempt = 0; attempt < 30 && !received; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(received, "test local command");
});
