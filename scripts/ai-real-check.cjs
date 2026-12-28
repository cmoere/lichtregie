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
  // Layout: steps become a list, and every answer can be split into blocks.
  const {blocksOf, inlineOf} = await import("../public/ai-text.mjs"), {webRequest, webWish} = await import("../public/ai-web.mjs");
  const steps = await tools.run("ask", {text: "Wie bereite ich einen PAR für den Gottesdienst vor? Nenne die Schritte.", facts: "Gerät PAR 1: LED-PAR, Universum 1 · Adresse 1–8.", manual: "PAR vorbereiten: Gerät aufhängen und mit dem Safety sichern. Strom anschließen. DMX-Kabel anschließen. Adresse am Gerät einstellen. Danach im Lichtpult prüfen, ob das Gerät reagiert."});
  console.log(`Gestaltung:\n${steps.text}\n→ ${blocksOf(steps.text).map(({type}) => type).join(", ")}`);
  if (!blocksOf(steps.text).some(({type}) => type === "ol" || type === "ul")) throw Error("Schritte kommen nicht als Liste.");
  // It says when it needs the internet, and never for the project itself.
  let asked = 0;
  for (const [text, wanted] of [["Wer hat den Moving Head erfunden und in welchem Jahr?", true], ["Welche neuen Scheinwerfer hat die Firma Cameo dieses Jahr vorgestellt?", true], ["Welche Adresse hat PAR 1?", false], ["Wie viele Geräte habe ich?", false], ["Wie speichere ich ein Preset?", false]]) {
    const {text: said} = await tools.run("ask", {text, facts: "Gerät PAR 1: LED-PAR, Universum 1 · Adresse 1–8.\nGeräte insgesamt: 1", manual: wanted ? "" : "Preset speichern: Wähle Geräte, stelle das Licht ein und klicke auf Preset speichern."}), request = webRequest(said);
    console.log(`${Boolean(request) === wanted ? "✓" : "✗"} ${text} → ${request ? `Internet: ${request}` : said}`);
    if (request && !wanted) throw Error("Eine Frage zum Projekt darf nicht ins Internet.");
    if (request && wanted) asked++;
  }
  if (!asked) throw Error("Die KI sagt nie, dass sie das Internet braucht.");
  // The real services, and an answer that only uses what they say.
  const wish = webWish("Such im Internet nach Art-Net"), {sources} = await tools.run("web-search", {...wish, language: "de"});
  console.log(`Internet: ${sources.map(({title, site, url, text}) => `${title} (${site}, ${text.length} Zeichen) ${url}`).join(" | ")}`);
  if (!sources.some(({site, text}) => site === "Wikipedia" && text.length > 80)) throw Error("Die Suche liefert keine Fundstelle.");
  const online = await tools.run("web-answer", {question: "Was ist Art-Net?", sources});
  console.log(`Antwort aus dem Internet:\n${online.text}`);
  if (!/DMX/i.test(online.text) || !blocksOf(online.text).some(block => inlineOf(block.text ?? block.items?.join(" ") ?? "").some(({type}) => type === "mark"))) throw Error("Die Antwort nennt ihre Quellen nicht.");
  const lamp = (await tools.run("web-search", {query: "Stairville MH-X25 Gewicht", language: "de"})).sources;
  console.log("Lampe:", JSON.stringify(lamp.slice(0, 3)));
  if (!lamp.some(({site, text}) => site === "Open Fixture Library" && /10,3 kg/.test(text))) throw Error("Das Datenblatt der Lampe fehlt.");
  const heavy = await tools.run("web-answer", {question: "Wie schwer ist der Stairville MH-X25?", sources: lamp});
  console.log(`Gewicht: ${heavy.text}`);
  if (!/10[.,]3/.test(heavy.text)) throw Error("Das Gewicht stimmt nicht.");
  for (const query of ["Moving Head Erfinder", "Cameo Scheinwerfer neu", "Art-Net"]) console.log(`Suche „${query}“:`, JSON.stringify((await tools.run("web-search", {query, language: "de"})).sources.map(({title, site}) => `${title} (${site})`)));
  const page = await tools.run("web-read", {url: "https://de.wikipedia.org/wiki/DMX_(Lichttechnik)"});
  console.log(`Webseite gelesen: ${page.title}, ${page.pages.join("").length} Zeichen`);
  if (!/512/.test(page.pages.join(""))) throw Error("Die Webseite wurde nicht richtig gelesen.");
  for (const url of ["https://localhost/", "https://192.168.1.1/", "https://169.254.169.254/latest"]) await tools.run("web-read", {url}).then(() => { throw Error(`${url} wurde gelesen.`); }, error => { if (error.status !== 400) throw error; });
  console.log("Bühne:", JSON.stringify((await tools.run("stage", {text: "Trommeln hinten links, dazu dreißig Sitzplätze im Saal und ein Rednerpult rechts vorne"})).items));
  console.log("Namen:", JSON.stringify((await tools.run("names", {items: [{id: "0", name: "Predigt"}, {id: "1", name: "Wasserefekt"}, {id: "2", name: "lobpreis hel"}]})).items));
  await ai.unload();
  console.log("Eingebaute KI: alles in Ordnung.");
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
