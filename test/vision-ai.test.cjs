"use strict";

const assert = require("node:assert/strict");
const {test} = require("node:test");
const fs = require("node:fs");
const {join} = require("node:path");
const {tmpdir} = require("node:os");
const {createHash} = require("node:crypto");
const {execFileSync} = require("node:child_process");
const {createVisionAi, modelFiles, programs} = require("../lib/vision-ai.cjs");
const {createAiTools} = require("../lib/ai-tools.cjs");

const folder = t => { const dir = fs.mkdtempSync(join(tmpdir(), "pgb-bild-")); t.after(() => fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5})); return dir; };
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const item = (role, file, bytes) => ({role, file, size: bytes.length, sha256: sha(bytes), url: `https://models.example.org/${file}`});
const png = Buffer.from("89504e470d0a1a0a00", "hex").toString("base64");
// Stands in for llama-server: checks the key and answers with what the test wants.
const fake = `#!${process.execPath}
const http = require("node:http"), at = name => process.argv[process.argv.indexOf(name) + 1];
if (at("--host") !== "127.0.0.1" || process.env.PGB_NO_GPU !== undefined && !process.argv.includes("none")) process.exit(3);
http.createServer((req, res) => {
  if (req.url === "/health") return res.end("{}");
  if (req.headers.authorization !== "Bearer " + process.env.LLAMA_API_KEY) { res.statusCode = 401; return res.end("{}"); }
  let body = ""; req.on("data", part => body += part); req.on("end", () => {
    const data = JSON.parse(body), [image, text] = data.messages[0].content;
    if (text.text === "warte") return;
    if (!image.image_url.url.startsWith("data:image/png;base64,")) { res.statusCode = 400; return res.end("{}"); }
    const schema = data.response_format?.json_schema.schema, answer = !schema ? "Eine Bühne." : schema.properties.items ? JSON.stringify({items: [{what: "Schlagzeug", box: [100, 200, 400, 600]}, {what: "Unsinn", box: [500, 500, 100, 100]}, {what: "Zu groß", box: [0, 0, 4000, 10]}]}) : JSON.stringify({type: "led-par", manufacturer: "Eurolite", model: "", count: 2, description: "Zwei Scheinwerfer.", sure: true});
    res.end(JSON.stringify({choices: [{message: {content: answer}}]}));
  });
}).listen(Number(at("--port")), "127.0.0.1");
`;
function setup(t, options = {}) {
  const dir = folder(t), source = folder(t), model = Buffer.from("Modell".repeat(9000)), eyes = Buffer.from("Augen".repeat(3000));
  fs.mkdirSync(join(source, "llama-test"));
  fs.writeFileSync(join(source, "llama-test", "llama-server"), fake, {mode: 0o755});
  execFileSync("tar", ["-czf", "program.tar.gz", "llama-test"], {cwd: source});
  const archive = fs.readFileSync(join(source, "program.tar.gz")), served = {"m.gguf": model, "e.gguf": eyes, "program.tar.gz": archive}, asked = [];
  const ai = createVisionAi({directory: dir, files: [item("model", "m.gguf", model), item("eyes", "e.gguf", eyes)], program: {file: "program.tar.gz", sha256: sha(archive), about: archive.length}, startMs: 10_000,
    fetchImpl: async (url, {headers}) => { const name = url.split("/").pop(), from = Number(/bytes=(\d+)-/.exec(headers.Range ?? "")?.[1] ?? 0); asked.push([name, from]); return new Response(options.broken === name ? Buffer.alloc(served[name].length - from, 7) : served[name].subarray(from), {status: from ? 206 : 200}); }, ...options.ai});
  t.after(() => ai.stop());
  return {ai, dir, asked, model};
}
const unix = {skip: process.platform === "win32" ? "Testprogramm nur unter macOS und Linux" : false};

test("Bild-KI: feste Quellen mit Prüfsumme, offene Lizenz, kein Programm für Intel-Macs", () => {
  for (const file of modelFiles) { assert.match(file.url, /^https:\/\/huggingface\.co\/Qwen\/[^/]+\/resolve\/[0-9a-f]{40}\//); assert.match(file.sha256, /^[0-9a-f]{64}$/); }
  for (const program of Object.values(programs)) assert.match(program.sha256, /^[0-9a-f]{64}$/);
  const status = createVisionAi({directory: tmpdir(), platform: "darwin-x64"}).status();
  assert.equal(status.supported, false);
  assert.equal(status.installed, false);
});

test("Bild-KI: lädt nur auf Wunsch, setzt fort, prüft, antwortet und lässt sich entfernen", unix, async t => {
  const {ai, dir, asked, model} = setup(t);
  assert.deepEqual(asked, [], "ohne Klick lädt nichts");
  await assert.rejects(ai.look({image: {data: png, mime: "image/png"}, prompt: "x"}), {missingVision: true, status: 409});
  fs.mkdirSync(join(dir, "bild-ki"));
  fs.writeFileSync(join(dir, "bild-ki", "m.gguf.part"), model.subarray(0, 1000));
  ai.startDownload();
  await ai.whenIdle();
  assert.equal(ai.status().error, "");
  assert.equal(ai.installed(), true);
  assert.deepEqual(asked.map(([, from]) => from), [1000, 0, 0]);
  const tools = createAiTools({visionAi: ai});
  assert.deepEqual(await tools.run("look", {kind: "stage", data: png}), {items: [{what: "Schlagzeug", x: .1, y: .2, w: .3, h: .4}]}, "unmögliche Rahmen fallen weg");
  assert.equal((await tools.run("look", {kind: "device", data: png})).type, "led-par");
  assert.deepEqual(await tools.run("look", {kind: "question", question: "Was ist das?", data: png}), {text: "Eine Bühne."});
  await assert.rejects(tools.run("look", {kind: "stage", data: Buffer.from("kein Bild").toString("base64")}), /JPEG/);
  assert.equal(ai.status().running, true);
  await ai.remove();
  assert.equal(fs.existsSync(join(dir, "bild-ki")), false);
});

test("Bild-KI: eine falsche Prüfsumme verwirft die Datei; während der DMX-Ausgabe arbeitet sie nicht", unix, async t => {
  const wrong = setup(t, {broken: "e.gguf"});
  wrong.ai.startDownload();
  await wrong.ai.whenIdle();
  assert.match(wrong.ai.status().error, /Prüfsumme/);
  assert.equal(wrong.ai.installed(), false);
  const live = setup(t, {ai: {isLive: () => true}});
  live.ai.startDownload();
  await live.ai.whenIdle();
  await assert.rejects(live.ai.look({image: {data: png, mime: "image/png"}, prompt: "x"}), /DMX-Ausgabe/);
  assert.equal(live.ai.status().running, false);
  let on = false;
  const later = setup(t, {ai: {isLive: () => on}});
  later.ai.startDownload();
  await later.ai.whenIdle();
  const asking = later.ai.look({image: {data: png, mime: "image/png"}, prompt: "warte"});
  setTimeout(() => { on = true; }, 600);
  await assert.rejects(asking, /DMX-Ausgabe gestartet/);
  assert.equal(later.ai.status().running, false);
});

test("Sprachmodell: Satz einordnen, Fragen, Namen und Bühne gehen begrenzt an die KI", async () => {
  const calls = [], answers = {intent: {kind: "look", sentence: "Mach die Predigt wärmer"}, names: {items: []}, stage: {items: []}};
  const tools = createAiTools({builtinAi: {installed: () => true, generate: async request => { calls.push(request); return {value: request.schema?.properties.sentence ? answers.intent : answers.names, text: "Antwort"}; }}});
  assert.deepEqual(await tools.run("intent", {text: "gemütlicher", fixtures: Array(500).fill("PAR"), cues: ["Predigt"], objects: []}), answers.intent);
  assert.ok(calls[0].prompt.length < 2000);
  assert.deepEqual(await tools.run("ask", {text: "Was ist ein Gobo?", facts: "x".repeat(50_000), manual: "y".repeat(50_000)}), {text: "Antwort"});
  assert.ok(calls[1].prompt.length < 14_000);
  await tools.run("names", {items: [{id: "1", name: "predigt"}]});
  await tools.run("stage", {text: "Band links"});
  await assert.rejects(tools.run("names", {items: []}));
  await assert.rejects(tools.run("ask", {text: ""}));
  await assert.rejects(createAiTools({builtinAi: {installed: () => false}}).run("ask", {text: "x"}), {missingModel: true});
});
