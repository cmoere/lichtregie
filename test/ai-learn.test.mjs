import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {alike, createLearning} from "../public/ai-learn.mjs";
import {blocksOf, plainText} from "../public/ai-text.mjs";
const {createAiTools} = createRequire(import.meta.url)("../lib/ai-tools.cjs");

function memory(start = null) { let value = start, at = 0, id = 0; return {store: {read: () => value, write: next => { value = next; }}, options: {now: () => ++at, newId: () => `n${++id}`}, get value() { return value; }}; }

test("Ähnliche Sätze: Zahlen müssen gleich sein, Füllwörter zählen nicht", () => {
  assert.equal(alike("Mach es gemütlich", "mach es gemütlich!") > .8, true);
  assert.equal(alike("Wie hell ist PAR 5?", "Wie hell ist PAR 6?"), 0);
  assert.equal(alike("Wie hell ist PAR 5?", "Wie hell ist der PAR 5"), 1);
  assert.equal(alike("Welche Cues gibt es?", "Wo steht das Klavier?"), 0);
  assert.equal(alike("", "???"), alike("???", ""));
});

test("Lernen: gemerkt, nach dem Neustart noch da, gleiche Frage ersetzt die alte Antwort", () => {
  const disk = memory(), learning = createLearning(disk.store, disk.options);
  assert.equal(learning.meaning("Mach es knuffig"), null);
  learning.add({kind: "meaning", question: "Mach es knuffig", text: "Mach Lobpreis dunkler"});
  learning.add({kind: "meaning", question: "mach es knuffig", text: "Mach Predigt dunkler"});
  assert.equal(learning.items().length, 1);
  const again = createLearning(disk.store, disk.options);
  assert.equal(again.meaning("Mach es bitte knuffig"), "Mach Predigt dunkler");
  assert.equal(again.meaning("Mach es hell"), null);
  again.remove(again.items()[0].id);
  assert.equal(createLearning(disk.store).items().length, 0);
});

test("Lernen: Korrekturen gelten nur für ihr Projekt oder ihre Datei", () => {
  const disk = memory(), learning = createLearning(disk.store, disk.options);
  learning.add({kind: "fact", question: "Wie viele Kanäle hat der PAR?", text: "Er hat 8 Kanäle.", scope: "projekt:a"});
  learning.add({kind: "good", question: "Wie viele Kanäle hat der PAR?", text: "Kurz und gut.", scope: "projekt:a"});
  assert.deepEqual(learning.forQuestion("Wie viele Kanäle hat der PAR?", "projekt:a").map(({kind}) => kind), ["fact", "good"]);
  assert.deepEqual(learning.forQuestion("Wie viele Kanäle hat der PAR?", "projekt:b"), []);
  assert.deepEqual(learning.forQuestion("Wo steht das Klavier?", "projekt:a"), []);
});

test("Lernen: ein Wunsch zur Länge, abschaltbar, alles löschbar, kaputte Daten stören nicht", () => {
  const disk = memory(), learning = createLearning(disk.store, disk.options);
  learning.add({kind: "style", text: "short"});
  learning.add({kind: "style", text: "long"});
  assert.equal(learning.style, "long");
  assert.equal(learning.items().length, 1);
  assert.equal(learning.add({kind: "style", text: "laut"}), null);
  assert.equal(learning.add({kind: "live", question: "x", text: "y"}), null);
  learning.on = false;
  assert.equal(learning.style, "");
  assert.equal(learning.add({kind: "meaning", question: "a", text: "b"}), null);
  assert.equal(createLearning(disk.store).on, false);
  learning.on = true; learning.clear();
  assert.equal(learning.items().length, 0);
  for (const broken of ["{", "null", "[]", '{"items":[1,{"kind":"fact"}]}']) assert.deepEqual(createLearning(memory(broken).store).items(), []);
  const failing = createLearning({read() { throw Error("zu"); }, write() { throw Error("voll"); }}, disk.options);
  assert.ok(failing.add({kind: "meaning", question: "Mach es knuffig", text: "Mach Predigt wärmer"}));
  assert.equal(failing.meaning("Mach es knuffig"), "Mach Predigt wärmer");
});

test("Antworten: Listen, Tabellen und Code werden erkannt, HTML bleibt Text", () => {
  const text = "Ein **Gobo**:\n\n1. Eins\n2. Zwei\n   weiter\n\n| Kanal | Funktion |\n|---|---|\n| 6 | Gobo |\n\n```\nA  B\n```\n## Mehr\n- <img src=x onerror=alert(1)>";
  assert.deepEqual(blocksOf(text).map(({type}) => type), ["p", "ol", "table", "code", "h", "ul"]);
  assert.equal(plainText(text), "Ein Gobo:\n\n1. Eins\n2. Zwei weiter\n\nKanal\tFunktion\n6\tGobo\n\nA  B\n\nMehr\n\n• <img src=x onerror=alert(1)>");
  assert.doesNotMatch(readFileSync(new URL("../public/ai-text.mjs", import.meta.url), "utf8"), /innerHTML|insertAdjacentHTML/);
});

test("KI-Routen: Korrekturen, Länge und neuer Versuch erreichen das Modell; die Antwort kommt stückweise", async () => {
  const seen = [], tools = createAiTools({builtinAi: {installed: () => true, generate: async options => { seen.push(options); options.onText?.("Acht "); options.onText?.("Kanäle."); return {value: {}, text: "Acht Kanäle."}; }}});
  await tools.run("ask", {text: "Wie viele?", facts: "PAR", learned: [{kind: "fact", question: "Wie viele?", text: "Er hat 8 Kanäle."}, {kind: "good", text: "Kurz."}, {kind: "fact", text: 5}], style: "short"});
  assert.match(seen[0].prompt, /Er hat 8 Kanäle\./);
  assert.match(seen[0].prompt, /Kurz\./);
  assert.match(seen[0].system, /sehr kurze Antworten/);
  await tools.run("ask", {text: "Wie viele?", facts: "PAR", again: true});
  assert.ok(seen[1].temperature > seen[0].temperature);
  assert.doesNotMatch(seen[1].prompt, /Korrekturen/);
  const call = async (body, headers = {}) => {
    const {EventEmitter} = await import("node:events"), lines = [], res = Object.assign(new EventEmitter(), {headersSent: false, writableEnded: false, writeHead(status, head) { this.headersSent = true; this.type = head["Content-Type"]; }, write(line) { lines.push(line); }, end() { this.writableEnded = true; }});
    let plain = null;
    await tools.handle({method: "POST", url: "/ai-tools/ask", headers}, res, {response: (_res, status, value) => { plain = {status, value}; }, requestJson: async () => body});
    return {plain, type: res.type, lines: lines.join("").trim().split("\n").filter(Boolean).map(line => JSON.parse(line))};
  };
  const live = await call({text: "Wie viele?", facts: "PAR", stream: true});
  assert.match(live.type, /ndjson/);
  assert.deepEqual(live.lines, [{part: "Acht "}, {part: "Kanäle."}, {done: {text: "Acht Kanäle."}}]);
  assert.deepEqual((await call({text: "Wie viele?", facts: "PAR"})).plain, {status: 200, value: {text: "Acht Kanäle."}});
});

test("KI-Helfer: während der Arbeit nur Beenden, der Hinweis steht einmal unten im Fenster", () => {
  const source = readFileSync(new URL("../public/ai-helper.mjs", import.meta.url), "utf8");
  assert.match(source, /if \(!text\.trim\(\) \|\| job\) return;/);
  assert.doesNotMatch(source, /Antwort der KI\./);
  assert.equal(source.match(/KI kann Fehler machen/g)?.length, 1);
  const library = readFileSync(new URL("../public/project-library.mjs", import.meta.url), "utf8");
  assert.match(library, /const first = !openedBefore\(\);/);
  const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(page, /<option value="petrol">[^<]+<\/option><option value="blue">/);
});
