"use strict";
// End-to-end check of the picture AI with the real model and program (run in CI, needs ~3 GB download).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {createVisionAi} = require("../lib/vision-ai.cjs");
const {createAiTools} = require("../lib/ai-tools.cjs");

(async () => {
  const ai = createVisionAi({directory: process.env.PGB_AI_MODELS || path.join(os.homedir(), ".pgb-ai-models"), startMs: 600_000});
  ai.startDownload();
  await ai.whenIdle();
  if (!ai.installed()) throw Error(`Download fehlgeschlagen: ${ai.status().error}`);
  console.log("Bild-KI vorhanden, Prüfsummen bestätigt.");
  const tools = createAiTools({visionAi: ai}), data = fs.readFileSync(path.join(__dirname, "ai-test-stage.jpg")).toString("base64");
  const timed = async (name, body) => { const started = Date.now(), answer = await tools.run("look", {data, ...body}); console.log(`${name} nach ${Math.round((Date.now() - started) / 1000)} s:`, JSON.stringify(answer)); return answer; };
  const {items} = await timed("Bühne", {kind: "stage"}), {fromPicture} = await import("../public/ai-stage.mjs");
  const found = fromPicture(items, {room: {width: 12, depth: 8, height: 5}, overlays: []});
  console.log("Im Plan:", found.entries.map(({name, at}) => `${name} (${at.x.toFixed(1)}/${at.y.toFixed(1)})`).join(", "), "· unbekannt:", found.unknown.join(", "));
  await timed("Gerät", {kind: "device"});
  await timed("Frage", {kind: "question", question: "Was steht auf dieser Bühne?"});
  if (found.entries.length < 2) throw Error("Die Bild-KI hat auf dem Testbild keine zwei Objekte erkannt, die der Plan kennt.");
  ai.stop();
  console.log("Bild-KI: alles in Ordnung.");
})().catch(error => { console.error(error); process.exit(1); });
