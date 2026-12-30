"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const fs = require("node:fs");
const {mkdtemp, rm, writeFile} = require("node:fs/promises");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createHash} = require("node:crypto");
const {createBuiltinAi, grammarSchema, fitSchema, model} = require("../lib/builtin-ai.cjs");
const {createProfileAi, draftSchema} = require("../lib/profile-ai.cjs");
const {createLocalAssistant} = require("../lib/local-assistant.cjs");
const {layoutText} = require("../lib/document-reader.cjs");

const bytes = Buffer.from("GGUF-Testmodell-".repeat(4096));
const testModel = {...model, file: "test.gguf", url: "https://models.example.org/test.gguf", size: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex")};

async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), "pgb-ai-"));
  t.after(() => rm(dir, {recursive: true, force: true}));
  return dir;
}

async function waitFor(ai) {
  for (let i = 0; i < 200 && ai.status().download; i++) await new Promise(resolve => setTimeout(resolve, 10));
  return ai.status();
}

const respond = (body, status = 200) => new Response(new ReadableStream({start(controller) {
  for (let offset = 0; offset < body.length; offset += 8192) controller.enqueue(body.subarray(offset, offset + 8192));
  controller.close();
}}), {status});

test("das Modell ist fest auf eine geprüfte Quelle mit Prüfsumme und offener Lizenz gesetzt", () => {
  assert.match(model.url, /^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[0-9a-f]{40}\//);
  assert.match(model.sha256, /^[0-9a-f]{64}$/);
  assert.equal(model.license, "Apache-2.0");
  assert.ok(model.size > 1e9 && model.size < 4e9);
});

test("Download prüft Größe und Prüfsumme und setzt abgebrochene Downloads fort", async t => {
  const dir = await folder(t);
  const half = bytes.length / 2;
  await writeFile(join(dir, "test.gguf.part"), bytes.subarray(0, half));
  const requests = [];
  const ai = createBuiltinAi({directory: dir, modelInfo: testModel, fetchImpl: async (url, options) => {
    requests.push(options.headers.Range);
    assert.equal(url, testModel.url);
    return respond(bytes.subarray(half), 206);
  }});
  assert.equal(ai.status().installed, false);
  ai.startDownload();
  const done = await waitFor(ai);
  assert.equal(done.error, "");
  assert.equal(done.installed, true);
  assert.deepEqual(requests, [`bytes=${half}-`]);
  assert.equal(fs.existsSync(join(dir, "test.gguf.part")), false);
  await ai.remove();
  assert.equal(ai.status().installed, false);
});

test("das Modell lädt sich automatisch; Stoppen schaltet den Automatik-Download ab", async t => {
  const dir = await folder(t);
  let calls = 0;
  const ai = createBuiltinAi({directory: dir, modelInfo: testModel, fetchImpl: async () => { calls++; return respond(bytes); }});
  assert.equal(ai.status().auto, true);
  assert.equal(ai.status().asked, false);
  ai.autoStart({delayMs: 5});
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(calls, 0, "vor der Antwort auf den KI-Hinweis lädt nichts");
  await ai.setAuto(true);
  assert.equal(ai.status().asked, true);
  for (let i = 0; i < 200 && !ai.installed(); i++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(ai.installed(), true);
  assert.equal(calls, 1);
  await ai.remove();
  const again = createBuiltinAi({directory: dir, modelInfo: testModel, fetchImpl: async () => { calls++; return respond(bytes); }});
  assert.equal(again.status().auto, false, "nach dem Entfernen lädt PGB Light das Modell nicht ungefragt neu");
  again.autoStart({delayMs: 5});
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(calls, 1);
  await again.setAuto(true);
  const done = await waitFor(again);
  assert.equal(done.installed, true);
});

test("eine falsche Prüfsumme verwirft die Datei", async t => {
  const dir = await folder(t);
  const broken = Buffer.from(bytes);
  broken[10] ^= 1;
  const ai = createBuiltinAi({directory: dir, modelInfo: testModel, fetchImpl: async () => respond(broken)});
  ai.startDownload();
  const done = await waitFor(ai);
  assert.equal(done.installed, false);
  assert.match(done.error, /Prüfsumme/);
  assert.equal(fs.existsSync(join(dir, "test.gguf.part")), false);
});

test("JSON-Schema wird in eine Grammatik übersetzt und Antworten werden auf das Schema zugeschnitten", () => {
  const grammar = grammarSchema(draftSchema);
  assert.ok(grammar.properties.modes.items.properties.channels.items.properties.number.oneOf);
  assert.equal(JSON.stringify(grammar).includes("anyOf"), false);
  const fitted = fitSchema({schemaVersion: 7, manufacturer: "x".repeat(500), modes: [{name: "A", footprint: 9999,
    channels: [{number: "2", name: "Dimmer", min: 0, max: 300, ranges: []}]}]}, draftSchema);
  assert.equal(fitted.schemaVersion, 1);
  assert.equal(fitted.manufacturer.length, 160);
  assert.equal(fitted.modes[0].footprint, null);
  assert.equal(fitted.modes[0].channels[0].number, 2);
  assert.equal(fitted.modes[0].channels[0].max, null);
  assert.deepEqual(fitted.evidence, []);
});

function fakeBuiltin(answer, calls = []) {
  return {
    model: testModel, installed: () => true,
    status: () => ({name: "Eingebaute KI · Test", installed: true}),
    async generate(request) {
      calls.push(request);
      return typeof answer === "function" ? answer(request) : answer;
    }
  };
}

test("die Profilanalyse nutzt die eingebaute KI ohne Ollama und belegt jeden Wert mit der echten Tabellenzeile", async () => {
  const text = ["Hersteller Lichtwerke · Modell PAR 7 · Firmware 1.4", "8-Kanal-Modus (8 DMX-Kanäle)", "Kanal   Funktion   Wert",
    "1   Dimmer   0-255", "2   Strobe   0-9 kein Strobe; 10-255 Strobe langsam bis schnell", "3   Rot   0-255"].join("\n");
  const compact = {manufacturer: "Lichtwerke", model: "PAR 7", firmware: "1.4", type: "led-par", warnings: [], modes: [{name: "8-Kanal-Modus", footprint: 8, channels: [
    {n: 1, name: "Dimmer", function: "dimmer", ranges: [{min: 0, max: 255, name: "Dimmer"}]},
    {n: 2, name: "Stroboskop", function: "strobe", ranges: [{min: 0, max: 9, name: "kein Strobe"}, {min: 10, max: 255, name: "Strobe langsam bis schnell"}]},
    {n: 3, name: "Rot", function: "red", ranges: [{min: 0, max: 300, name: "Rot"}]},
    {n: 9, name: "Erfunden", function: "custom", ranges: []}]}]};
  const calls = [];
  const answer = ["HERSTELLER: Lichtwerke", "MODELL: PAR 7", "FIRMWARE: 1.4", "TYP: led-par", "MODUS: 8-Kanal-Modus | 8",
    "1 | Dimmer | dimmer | 0-255 Dimmer", "2 | Stroboskop | strobe | 0-9 kein Strobe; 10-255 Strobe langsam bis schnell",
    "3 | Rot | red | 0-300 Rot", "9 | Erfunden | custom | 0-255 Erfunden"].join("\n");
  const ai = createProfileAi({builtinAi: fakeBuiltin(() => ({text: answer, incomplete: false}), calls),
    fetchProvider: async () => { throw Error("Ollama nicht gestartet"); }});
  const status = await ai.status();
  assert.equal(status.preferred, "builtin");
  assert.equal(status.selected.builtin, true);
  const result = await ai.run({mode: "analyze", text});
  assert.equal(result.provider, "builtin");
  assert.equal(calls.length, 1);
  assert.match(calls[0].prompt, /1   Dimmer   0-255/);
  const [mode] = result.profile.modes;
  assert.equal(result.profile.model, "PAR 7");
  assert.equal(result.profile.firmware, "1.4");
  assert.equal(mode.footprint, 8);
  assert.deepEqual(mode.channels.map(channel => [channel.number, channel.name, channel.function]),
    [[1, "Dimmer", "dimmer"], [2, "Strobe", "strobe"], [3, "Rot", "red"]]);
  assert.deepEqual(mode.channels[1].ranges.map(range => [range.min, range.max]), [[0, 9], [10, 255]]);
  assert.equal(mode.channels[2].max, null, "der erfundene Wertebereich 0-300 ist nicht belegt");
  assert.equal(calls[0].schema, undefined, "ohne Grammatik – schneller");
});

test("ohne geladenes Modell erklärt die Analyse den einmaligen Download", async () => {
  const builtin = {...fakeBuiltin({}), installed: () => false, status: () => ({name: "Eingebaute KI", installed: false})};
  const ai = createProfileAi({builtinAi: builtin, fetchProvider: async () => { throw Error("aus"); }});
  const status = await ai.status();
  assert.equal(status.selected, null);
  assert.match(status.providers[0].setup, /einmalig/);
  await assert.rejects(ai.run({mode: "analyze", text: "x", provider: "builtin"}), error => error.status === 409);
});

test("der Assistent antwortet mit der eingebauten KI und liest Bildtext per OCR", async () => {
  const calls = [];
  const builtinAi = fakeBuiltin(request => ({text: "Kanal 2 steuert den Strobe.", incomplete: false}), calls);
  const reader = {ocrImage: async () => "Kanal 2   Strobe   010-255", pdfPages: async () => ["Seite"]};
  const assistant = createLocalAssistant({builtinAi, reader, fetchImpl: async () => { throw Error("Ollama aus"); }});
  let sent;
  const respond = (res, status, value) => { sent = {status, value}; };
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]).toString("base64");
  const body = {model: "builtin", question: "Was macht Kanal 2?", image: {mime: "image/png", data: png}};
  const req = Object.assign(require("node:stream").Readable.from([]), {url: "/local-assistant/chat", method: "POST", headers: {}});
  const res = Object.assign(new (require("node:events"))(), {once() {}});
  await assistant.handle(req, res, {response: respond, requestJson: async () => body});
  assert.equal(sent.status, 200, JSON.stringify(sent.value));
  assert.equal(sent.value.content, "Kanal 2 steuert den Strobe.");
  assert.match(calls[0].prompt, /Strobe   010-255/);
  const statusReq = {url: "/local-assistant/status?model=", method: "GET", headers: {}};
  await assistant.handle(statusReq, res, {response: respond, requestJson: async () => ({})});
  assert.equal(sent.value.selected.name, "builtin");
  assert.equal(sent.value.pdf, true);
});

test("PDF-Text behält Tabellenspalten", () => {
  const item = (str, x, y) => ({str, transform: [10, 0, 0, 10, x, y], width: str.length * 5});
  const text = layoutText([item("Kanal", 10, 700), item("Funktion", 80, 700), item("1", 10, 680), item("Dimmer", 80, 680), item("0-255", 200, 680.6)]);
  assert.equal(text, "Kanal   Funktion\n1   Dimmer   0-255");
});

test("lange Handbücher: die eingebaute KI bekommt die Seiten mit DMX-Tabelle", async () => {
  const filler = "Sicherheitshinweise und allgemeine Beschreibung. ".repeat(300);
  const pages = [`Modell PAR 7 ${filler}`, filler, filler, "8-Kanal-Modus\n1   Dimmer   0-255\n2   Rot   0-255", filler];
  const file = {name: "Handbuch.pdf", mime: "application/pdf", data: Buffer.from("%PDF-1.4 test").toString("base64")};
  let prompt = "";
  const ai = createProfileAi({builtinAi: fakeBuiltin(request => { prompt = request.prompt;
    return {text: "MODELL: PAR 7\nTYP: led-par", incomplete: false}; }),
  documentTool: async () => Buffer.from(pages.join("\f")), fetchProvider: async () => { throw Error("aus"); }});
  const result = await ai.run({mode: "analyze", files: [file]});
  assert.match(prompt, /1   Dimmer   0-255/);
  assert.ok(Buffer.byteLength(prompt) < 24_000);
  assert.ok(result.warnings.some(warning => /Seiten mit DMX-Angaben: 1, 4/.test(warning)), result.warnings.join(" | "));
});

test("das Zeilenformat der KI wird tolerant gelesen", () => {
  const {parseCompactText} = require("../lib/profile-ai.cjs");
  const parsed = parseCompactText(["Hier ist das Ergebnis:", "**HERSTELLER:** Muster", "MODELL: X 1", "TYP: led-par",
    "MODUS: 4-Kanal-Modus | 4", "- 1 | Rot | red | 0-255 Rot", "2 | Grün | gruen | 0 - 255", "abc", "MODUS: 2-Kanal | x", "1 | Dimmer | dimmer | 0–255 Dimmer"].join("\n"),
  ["led-par"], ["red", "green", "dimmer", "custom"]);
  assert.equal(parsed.manufacturer, "Muster");
  assert.equal(parsed.modes.length, 2);
  assert.deepEqual(parsed.modes[0].channels.map(c => [c.n, c.name, c.function, c.ranges.length]), [[1, "Rot", "red", 1], [2, "Grün", "custom", 1]]);
  assert.equal(parsed.modes[1].footprint, null);
  assert.equal(parsed.modes[1].channels[0].ranges[0].max, 255);
});

test("LUMI empfiehlt anhand von RAM, CPU und Platz nur verfügbare Stufen", () => {
  const {recommendTier, tiers} = require("../lib/builtin-ai.cjs");
  const options = Object.keys(tiers).map(key=>({key,available:true}));
  const choose=(ram,threads)=>recommendTier(ram*1024**3,threads,options);
  assert.equal(choose(8,12),"basic");
  assert.equal(choose(16,6),"standard");
  assert.equal(choose(32,8),"pro");
  assert.equal(choose(32,4),"basic");
  options[2].available=false;
  assert.equal(choose(32,8),"standard");
  options.forEach(item=>item.available=false);
  assert.equal(choose(32,8),null);
  for (const info of Object.values(tiers)) {
    assert.match(info.url,/^https:\/\/huggingface\.co\/unsloth\/.+\/resolve\/[a-f0-9]{40}\//);
    assert.match(info.sha256,/^[a-f0-9]{64}$/);
    assert.ok(info.url.endsWith("/"+info.file));
  }
});

test("LUMI wechselt offline, lädt erst nach Auswahl, behält Basic und merkt sich die Stufe", async t=>{
  const directory=await folder(t);
  const catalogue={basic:testModel,standard:{...testModel,name:"Standard",file:"std.gguf"},pro:{...testModel,file:"pro.gguf"}};
  let calls=0,live=true;
  const start=()=>createBuiltinAi({directory,catalogue,totalMemory:()=>32*1024**3,isLive:()=>live,fetchImpl:async()=>{calls++;return respond(bytes)}});
  await writeFile(join(directory,testModel.file),bytes);
  const ai=start();
  assert.equal(ai.status().tier,"basic");
  assert.equal(ai.installed(),true);
  await assert.rejects(ai.selectTier("pro"),{status:409});
  live=false;
  await assert.rejects(ai.selectTier("__proto__"),{status:400});
  await ai.selectTier("standard");
  assert.equal(ai.model.name,"Standard");
  assert.equal(ai.installed(),false);
  assert.equal(ai.status().auto,false);
  assert.equal(calls,0);
  assert.equal(start().status().tier,"standard");
  await ai.setAuto(true);
  await assert.rejects(ai.selectTier("basic"),{status:409});
  assert.equal((await waitFor(ai)).installed,true);
  await ai.selectTier("basic");
  assert.equal(ai.installed(),true);
  await ai.selectTier("standard");
  assert.equal(ai.installed(),true);
  assert.equal(calls,1);
  await ai.remove();
  assert.ok(fs.existsSync(join(directory,testModel.file)));
});

test("LUMI blockiert zu große Stufen auch am lokalen API-Endpunkt", async t=>{
  const directory=await folder(t);
  const ai=createBuiltinAi({directory,totalMemory:()=>8*1024**3});
  const req={method:"POST",url:"/ai/builtin/tier-pro"};
  assert.ok(ai.matches(req));
  assert.equal(ai.matches({...req,method:"GET"}),false);
  const code=await ai.handle(req,{}, {response:(_,status)=>status});
  assert.equal(code,409);
  assert.equal(ai.status().tier,"basic");
});
