"use strict";
// End-to-end check of the built-in AI with the real model (run in CI, needs ~3 GB download):
// download + checksum, profile extraction from a sample manual, assistant answer.
const os = require("node:os");
const path = require("node:path");
const {createBuiltinAi} = require("../lib/builtin-ai.cjs");
const {createProfileAi} = require("../lib/profile-ai.cjs");
const {createLocalAssistant} = require("../lib/local-assistant.cjs");
const {createAiTools} = require("../lib/ai-tools.cjs");

const manual = `Muster-Licht GmbH · Bedienungsanleitung
Modell: PAR 7x10 RGBW · Firmware 2.1

DMX-Modi
4-Kanal-Modus (4 DMX-Kanäle)
Kanal   Funktion   Wert
1   Rot   0-255
2   Grün   0-255
3   Blau   0-255
4   Weiß   0-255

8-Kanal-Modus (8 DMX-Kanäle)
Kanal   Funktion   Wert
1   Dimmer   0-255
2   Rot   0-255
3   Grün   0-255
4   Blau   0-255
5   Weiß   0-255
6   Strobe   0-9 kein Strobe; 10-255 Strobe langsam bis schnell
7   Programme   0-255
8   Programmgeschwindigkeit   0-255`;

(async () => {
  process.env.PGB_AI_DEBUG = "1";
  const directory = process.env.PGB_AI_MODELS || path.join(os.homedir(), ".pgb-ai-models");
  const ai = createBuiltinAi({directory});
  if (!ai.installed()) {
    ai.startDownload();
    let last = 0;
    while (ai.status().download) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const state = ai.status().download;
      if (state && state.received - last > 250e6) { last = state.received; console.log(`Download ${(state.received / 1e9).toFixed(2)} GB · ${state.stage}`); }
    }
    const status = ai.status();
    if (!status.installed) throw Error(`Download fehlgeschlagen: ${status.error}`);
  }
  console.log("Modell vorhanden, Prüfsumme bestätigt.");

  let started = Date.now();
  const profileAi = createProfileAi({builtinAi: ai, fetchProvider: async () => { throw Error("kein Ollama"); }});
  const result = await profileAi.run({mode: "analyze", provider: "builtin", manufacturer: "Muster-Licht", model: "PAR 7x10 RGBW", text: manual},
    {signal: AbortSignal.timeout(30 * 60 * 1000), progress: stage => console.log(`Analyse: ${stage} nach ${Math.round((Date.now() - started) / 1000)} s`)});
  console.log(`Analyse fertig in ${Math.round((Date.now() - started) / 1000)} s`);
  console.log(JSON.stringify({manufacturer: result.profile?.manufacturer, model: result.profile?.model,
    modes: result.profile?.modes.map(mode => ({name: mode.name, footprint: mode.footprint, channels: mode.channels.map(c => `${c.number} ${c.name} ${c.function}`)})),
    warnings: result.warnings, issues: result.validationIssues}, null, 2));
  const modes = result.profile?.modes ?? [];
  if (!modes.some(mode => mode.channels.length >= 4)) throw Error("Die KI hat keinen belegten DMX-Modus mit mindestens 4 Kanälen geliefert.");
  if (!modes.some(mode => mode.channels.some(c => c.number === 6 && /strobe/i.test(c.name)))) throw Error("Kanal 6 (Strobe) fehlt im 8-Kanal-Modus.");

  started = Date.now();
  const assistant = createLocalAssistant({builtinAi: ai, fetchImpl: async () => { throw Error("kein Ollama"); }});
  let sent;
  const req = Object.assign(require("node:stream").Readable.from([]), {url: "/local-assistant/chat", method: "POST", headers: {}});
  const res = Object.assign(new (require("node:events"))(), {once() {}});
  await assistant.handle(req, res, {response: (r, status, value) => { sent = {status, value}; }, requestJson: async () => ({
    model: "builtin", question: "Welche Kanäle braucht der PAR im 8-Kanal-Modus und welcher Kanal ist der Strobe?",
    sources: [{name: "Handbuch", text: manual}]})});
  console.log(`Antwort nach ${Math.round((Date.now() - started) / 1000)} s (HTTP ${sent.status}):\n${sent.value.content ?? sent.value.error}`);
  if (sent.status !== 200 || !/6/.test(sent.value.content)) throw Error("Der Assistent hat keine brauchbare Antwort geliefert.");

  // AI helper: free sentences become commands the rules know, answers stay with the project data.
  const tools = createAiTools({builtinAi: ai}), names = {fixtures: ["PAR 1", "PAR 2", "PAR 3", "Moving Head 1"], cues: ["Predigt", "Lobpreis", "Gebet"], objects: ["Front-Traverse", "Altar"]};
  let right = 0;
  const sentences = [["Bei der Predigt ist es mir zu kalt", "look"], ["Der erste PAR tut keinen Mucks", "fault"], ["Ich brauche vorne ein Klavier und zwei Notenständer", "stage"], ["Lass die Lampen wie Meereswellen blau hin und her wogen", "effect"], ["Wie viele Scheinwerfer habe ich eigentlich?", "question"], ["Die drei PARs sollen an die Front-Traverse", "place"]];
  for (const [text, kind] of sentences) { const answer = await tools.run("intent", {text, ...names}); console.log(`${answer.kind === kind ? "✓" : "✗"} „${text}“ → ${answer.kind}: ${answer.sentence}`); right += answer.kind === kind; }
  // What the person explained before helps with a sentence that is only a little alike.
  const explained = await tools.run("intent", {text: "Mach es für das Gebet auch so richtig knuffig", ...names, examples: [{question: "Mach es bei der Predigt knuffig", text: "Mach die Predigt etwas wärmer und dunkler"}]});
  console.log(`${explained.kind === "look" ? "✓" : "✗"} gelernt: „knuffig“ → ${explained.kind}: ${explained.sentence}`);
  if (explained.kind !== "look") throw Error("Gelernte Beispiele helfen nicht.");
  if (right < 4) throw Error(`Nur ${right} von ${sentences.length} Sätzen richtig eingeordnet.`);
  const reply = await tools.run("ask", {text: "An welchem Universum hängt PAR 2 und welche Adresse hat er?", facts: "Gerät PAR 1: LED-PAR, Universum 1 · Adresse 1–8.\nGerät PAR 2: LED-PAR, Universum 3 · Adresse 117–124."});
  console.log(`Antwort: ${reply.text}`);
  if (!/3/.test(reply.text) || !/117/.test(reply.text)) throw Error("Die Antwort nutzt die Projektdaten nicht.");
  // The answer arrives in parts, a correction of the person counts and a new try works.
  const question = {text: "Wie viele DMX-Kanäle braucht PAR 2?", facts: "Gerät PAR 2: LED-PAR, Universum 3 · Adresse 117."}, parts = [];
  const live = await tools.run("ask", question, undefined, part => parts.push(part));
  console.log(`Antwort in ${parts.length} Teilen: ${live.text}`);
  if (parts.length < 2 || parts.join("").trim() !== live.text.trim()) throw Error("Die Antwort kommt nicht stückweise an.");
  const corrected = await tools.run("ask", {...question, again: true, style: "short", learned: [{kind: "fact", question: question.text, text: "PAR 2 läuft im 8-Kanal-Modus und braucht 8 Kanäle."}]});
  console.log(`Mit Korrektur: ${corrected.text}`);
  if (!/8|acht/i.test(corrected.text)) throw Error("Die Korrektur wird nicht berücksichtigt.");
  const {passagesOf, passagesFor} = await import("../public/ai-document.mjs"), passages = passagesOf(["Safety: never open the housing.", "Setting the DMX address: press MENU until Addr appears, choose 001 to 512 with UP or DOWN and confirm with ENTER.", manual, "Weight: 0.9 kg. Fuse: T 1 A, 250 V."], {name: "Anleitung.pdf"});
  for (const [question, expected] of [["Wie stelle ich die Adresse ein?", /MENU/i], ["Wie schwer ist das Gerät?", /0[.,]9/], ["Welcher Kanal ist der Strobe im 8-Kanal-Modus?", /6/]]) {
    const {text: said} = await tools.run("read", {question, passages: passagesFor(question, passages)});
    console.log(`${expected.test(said) ? "✓" : "✗"} ${question} → ${said}`);
    if (!expected.test(said)) throw Error("Die Antwort zur Anleitung stimmt nicht.");
  }
  console.log("Bühne:", JSON.stringify((await tools.run("stage", {text: "Trommeln hinten links, dazu dreißig Sitzplätze im Saal und ein Rednerpult rechts vorne"})).items));
  console.log("Namen:", JSON.stringify((await tools.run("names", {items: [{id: "0", name: "Predigt"}, {id: "1", name: "Wasserefekt"}, {id: "2", name: "lobpreis hel"}]})).items));
  await ai.unload();
  console.log("Eingebaute KI: alles in Ordnung.");
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
