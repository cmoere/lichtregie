"use strict";

const assert = require("node:assert/strict");
const {once} = require("node:events");
const {mkdtemp, rm} = require("node:fs/promises");
const http = require("node:http");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {test} = require("node:test");
const {createLocalAssistant} = require("../lib/local-assistant.cjs");
const {createLocalKnowledge} = require("../lib/local-knowledge.cjs");

async function start(t, fetchImpl, knowledge, authorizeProfile) {
  const assistant = createLocalAssistant({fetchImpl, preferredModel: "vision:latest", knowledge, authorizeProfile});
  const server = http.createServer((req, res) => {
    if (!assistant.matches(req)) return res.writeHead(404).end();
    assistant.handle(req, res, {
      async requestJson(request) {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        return JSON.parse(Buffer.concat(chunks).toString());
      },
      response(response, status, value) {
        return response.writeHead(status, {"Content-Type": "application/json"}).end(JSON.stringify(value));
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async (route, body, signal) => fetch(`http://127.0.0.1:${server.address().port}/local-assistant/${route}`, {
    method: body ? "POST" : "GET",
    headers: body && {"Content-Type": "application/json"},
    body: body && JSON.stringify(body),
    signal
  });
}

const models = {models: [
  {name: "vision:latest", size: 15_000}, {name: "text:latest", size: 10_000},
  {name: "model:120b-cloud", size: 100}, {name: "remote:latest", size: 100, remote_host: "https://ollama.com"},
  {name: "model:unavailable", size: 0}
]};

function upstream(url, options) {
  assert.equal(new URL(url).origin, "http://127.0.0.1:11434");
  assert.equal(options.redirect, "error");
  if (url.endsWith("/api/tags")) return Response.json(models);
  if (url.endsWith("/api/show")) {
    const {model} = JSON.parse(options.body);
    return Response.json({capabilities: model === "vision:latest" ? ["completion", "vision"] : ["completion"]});
  }
  throw Error("Unexpected request");
}

test("lists only locally installed models and rejects image requests for a text model", async t => {
  const request = await start(t, upstream);
  const status = await (await request("status?model=model%3A120b-cloud")).json();
  assert.deepEqual(status.names, ["text:latest", "vision:latest"]);
  assert.deepEqual(status.selected, {name: "vision:latest", chat: true, vision: true});
  assert.equal(typeof status.pdf, "boolean");
  const image = {mime: "image/png", data: "iVBORw0KGgo="};
  const chat = await request("chat", {model: "text:latest", question: "Was ist auf dem Bild zu sehen?", image});
  assert.equal(chat.status, 400);
  assert.match((await chat.json()).error, /Bildunterstützung/);
});

test("forwards local chat messages, selected sources, corrections and a supported image with no tools", async t => {
  let received;
  const request = await start(t, (url, options) => {
    if (!url.endsWith("/api/chat")) return upstream(url, options);
    received = JSON.parse(options.body);
    return Response.json({message: {content: "Antwort [Q1]"}, done: true, done_reason: "stop"});
  });
  const image = {mime: "image/png", data: "iVBORw0KGgo="};
  const response = await request("chat", {
    model: "vision:latest", question: "Was steht in meiner Quelle?", image,
    sources: [{name: "Handbuch", text: "Quelltext https://example.com"}],
    corrections: [{name: "Gerätetyp", text: "Bestätigte Korrektur"}],
    history: [{role: "user", content: "Hallo"}, {role: "assistant", content: "Guten Tag"}]
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {content: "Antwort [Q1]", incomplete: false});
  assert.equal(received.stream, false);
  assert.equal(received.tools, undefined);
  assert.deepEqual(received.messages.map(item => item.role), ["system", "user", "assistant", "user"]);
  assert.deepEqual(received.messages.at(-1).images, [image.data]);
  assert.match(received.messages.at(-1).content, /"id":"Q1","name":"Handbuch"/);
  assert.match(received.messages.at(-1).content, /Bestätigte Korrektur/);
});

test("cancelling the browser request aborts the local model call", async t => {
  let startChat;
  let stopChat;
  const started = new Promise(resolve => { startChat = resolve; });
  const stopped = new Promise(resolve => { stopChat = resolve; });
  const request = await start(t, (url, options) => {
    if (!url.endsWith("/api/chat")) return upstream(url, options);
    return new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        stopChat();
        reject(options.signal.reason);
      }, {once: true});
      startChat();
    });
  });
  const controller = new AbortController();
  const response = assert.rejects(request("chat", {model: "text:latest", question: "Hallo"}, controller.signal), {name: "AbortError"});
  await started;
  controller.abort();
  await Promise.all([response, stopped]);
});

test("file text extraction remains available when Ollama is offline", async t => {
  const request = await start(t, () => { throw Error("Connection refused"); });
  const status = await (await request("status")).json();
  assert.equal(status.online, false);
  assert.match(status.message, /Ollama antwortet lokal nicht/);
  const document = await request("document", {name: "Licht.txt", data: Buffer.from("Bühnenlicht").toString("base64")});
  assert.deepEqual(await document.json(), {name: "Licht.txt", text: "Bühnenlicht"});
});

test("the chat uses persisted approved evidence for exact scopes and excludes superseded context", async t => {
  const directory = await mkdtemp(join(tmpdir(), "pgb-light-assistant-"));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const file = join(directory, "knowledge.json");
  const scope = {manufacturer: "M", model: "T200", firmware: "2.2", mode: "12 CH"};
  const content = {
    kind: "correction", name: "Kanal 2", text: "0–9 geschlossen; 10–255 offen", scope, author: "Technik",
    reason: "Originaltabelle geprüft", source: {name: "DMX-Handbuch", page: "3"}
  };
  let received;
  const complete = (url, options) => {
    if (url.endsWith("/api/tags")) return Response.json({models: [{name: "text:latest", size: 10_000, digest: "a".repeat(64)}]});
    if (!url.endsWith("/api/chat")) return upstream(url, options);
    received = JSON.parse(options.body);
    return Response.json({message: {content: "Antwort"}, done: true, done_reason: "stop"});
  };
  let request = await start(t, complete, createLocalKnowledge({file}));
  const saved = await (await request("knowledge/save", content)).json();
  const confirmation = {id: saved.id, expectedVersion: saved.version, action: "approve", actor: "Technik", confirmed: true};
  assert.equal((await request("knowledge/review", confirmation)).status, 200);
  const backup = await (await request("knowledge/export")).json();
  assert.equal(backup.records[0].versions[1].status, "active");

  request = await start(t, complete, createLocalKnowledge({file}));
  const chat = {model: "text:latest", question: "Was bedeutet Kanal 2?", scope,
    history: [{role: "user", content: "Vorherige Variante"}, {role: "assistant", content: "Alter falscher Wert"}],
    corrections: [{name: "Unspezifisch", text: "Manuell empfangener Wert"}]};
  let response = await (await request("chat", chat)).json();
  assert.equal(response.knowledge[0].source.name, "DMX-Handbuch");
  assert.equal(response.knowledge[0].version, 2);
  assert.equal(response.modelVersion, "text:latest · sha256:" + "a".repeat(64));
  assert.deepEqual(received.messages.map(item => item.role), ["system", "user"]);
  assert.match(received.messages.at(-1).content, /W1.*0–9 geschlossen/);
  assert.doesNotMatch(received.messages.at(-1).content, /Manuell empfangener Wert/);

  const otherMode = await (await request("chat", {...chat, scope: {...scope, mode: "16 CH"}})).json();
  assert.deepEqual(otherMode.knowledge, []);
  assert.doesNotMatch(received.messages.at(-1).content, /0–9 geschlossen/);
  assert.equal((await request("knowledge/review", {...confirmation, action: "withdraw", expectedVersion: 2})).status, 200);
  response = await (await request("chat", chat)).json();
  assert.deepEqual(response.knowledge, []);
  assert.doesNotMatch(received.messages.at(-1).content, /0–9 geschlossen/);
});

test("profile knowledge contributions use the configured local authorization before a write", async t => {
  const writes = [];
  const store = {async save(value) { writes.push([value.kind, value.author]); return {id: "example"}; }};
  const authorize = async token => {
    if (token !== "operator") throw Object.assign(Error("Fachliche Anmeldung erforderlich."), {status: 403});
    return "Bestätigte Person";
  };
  const request = await start(t, upstream, store, authorize);
  assert.equal((await request("knowledge/save", {kind: "profile", confirmed: true})).status, 403);
  assert.equal((await request("knowledge/save", {kind: "correction"})).status, 200);
  assert.equal((await request("knowledge/save", {kind: "profile", token: "operator", author: "Ungeprüft", confirmed: true})).status, 200);
  assert.deepEqual(writes, [["correction", undefined], ["profile", "Bestätigte Person"]]);
});

function wordDocument(xml) {
  const name=Buffer.from("word/document.xml"), data=Buffer.from(xml);
  const local=Buffer.alloc(30), index=Buffer.alloc(46), end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);
  local.writeUInt32LE(require("node:zlib").crc32(data),14);
  local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
  index.writeUInt32LE(0x02014b50);index.writeUInt16LE(20,4);local.copy(index,6,4,30);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);
  end.writeUInt32LE(index.length+name.length,12);end.writeUInt32LE(local.length+name.length+data.length,16);
  return Buffer.concat([local,name,data,index,name,end]).toString("base64");
}

test("Word service order keeps paragraph breaks and ignores deleted text",async t=>{
  const request=await start(t);
  const data=wordDocument('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Einlass &amp; Musik</w:t></w:r></w:p><w:p><w:del><w:r><w:delText>Veraltet</w:delText></w:r></w:del><w:r><w:t>Predigt</w:t></w:r></w:p></w:body></w:document>');
  const response=await request("document",{name:"Sonntag.docx",data});
  assert.equal((await response.json()).text,"Einlass & Musik\nPredigt");
  const invalid=await request("document",{name:"Sonntag.docx",data:wordDocument("<html>wrong format</html>")});
  assert.equal(invalid.ok,false);
});
