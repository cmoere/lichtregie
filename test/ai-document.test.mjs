import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {aboutDocument, findPassages, isDocument, isImage, modesIn, overview, passagesFor, passagesOf} from "../public/ai-document.mjs";

const {createAiTools} = createRequire(import.meta.url)("../lib/ai-tools.cjs");
const pages = ["User Manual\nMuster-Licht LED Pot 12x1W RGBW", "Safety\nNever open the housing.\nKeep a minimum distance of 0.5 m to flammable materials.", "Setting the DMX address\nPress MENU until the display shows Addr.\nSelect 001 to 512.",
  "8-channel mode\nChannel   Value   Function\n1   0-255   Red\n2   0-255   Green\n3   0-255   Blue\n4   0-255   White\n5   0-255   Dimmer\n6   0-9   No function\n7   0-255   Programme\n8   0-255   Speed\n4Ch mode\n1   0-255   Red", "Technical data\nWeight: 0.9 kg\nFuse: T 1 A, 250 V\nPower: 230 V, 18 W, 50 Hz"];
const passages = passagesOf(pages, {name: "Anleitung.pdf"}), found = (question, before) => passagesFor(question, passages, before).map(({page}) => page);

test("Fragen finden die richtige Seite, auch deutsch gefragt in einer englischen Anleitung", () => {
  assert.deepEqual(found("Wie stelle ich die Adresse ein?"), [3]);
  assert.deepEqual(found("How do I set the address?"), [3]);
  assert.deepEqual(found("Wie schwer ist das Gerät?"), [5]);
  assert.deepEqual(found("Welchen Abstand muss ich einhalten?"), [2]);
  assert.deepEqual(found("und die Sicherung?", "Wie schwer ist das Gerät?"), [5]);
  assert.deepEqual(found("Zeig mir die DMX-Tabelle"), [4]);
  assert.deepEqual(found("Wie backe ich Kuchen?"), [], "nichts gefunden bleibt nichts gefunden");
});

test("DMX-Modi und passende Geräte aus der Anleitung, ohne Spannung und Frequenz zu verwechseln", () => {
  assert.deepEqual(modesIn(pages).map(({channels}) => channels), [4, 8]);
  assert.deepEqual(modesIn(["Mode   DMX channels\n6CH   14CH\n230 V 50 Hz"]).map(({channels}) => channels), [6, 14]);
  const fixtures = [{id: "a", name: "P1", model: "LED Pot 12x1W RGBW", channels: 8}, {id: "b", name: "P2", model: "LED Pot 12x1W RGBW", channels: 6}, {id: "c", name: "MH1", model: "MW19x15Z", channels: 8}, {id: "d", name: "Alt", model: "PAR", channels: 1}];
  const about = aboutDocument({name: "Anleitung.pdf", pages}, {fixtures});
  assert.deepEqual(about.fixtures.map(({name}) => name), ["P1", "P2"]);
  assert.deepEqual(about.odd.map(({name}) => name), ["P2"], "6 Kanäle nennt die Anleitung nicht");
});

test("Lange Dateien werden in Abschnitte mit Seitenzahl geteilt", () => {
  const long = Array.from({length: 80}, (_, page) => `Kapitel ${page + 1}\n${"Text über Licht und Technik. ".repeat(120)}`), all = passagesOf(long);
  assert.ok(all.every(({text}) => text.length <= 1000));
  assert.equal(all.at(-1).page, 80);
  const short = overview(all);
  assert.ok(short.reduce((sum, {text}) => sum + text.length, 0) <= 9000 && short[0].page === 1 && short.at(-1).page > 30);
  assert.ok(findPassages("Kapitel 57", all)[0].page === 57);
  assert.ok(isDocument({name: "A.PDF"}) && isDocument({name: "a.docx"}) && !isDocument({name: "a.doc"}) && isImage({type: "", name: "x.JPG"}));
});

test("Dateien lesen: Text in alter Kodierung, falsche und leere Dateien", async () => {
  const tools = createAiTools({reader: {pdfPages: async () => ["Seite eins", ""]}}), read = (name, bytes) => tools.run("document", {name, data: Buffer.from(bytes).toString("base64")});
  assert.deepEqual(await read("a.txt", Buffer.from("Übergabe", "latin1")), {pages: ["Übergabe"], cut: false});
  assert.deepEqual(await read("a.pdf", "%PDF-1.4 x"), {pages: ["Seite eins", ""], cut: false});
  await assert.rejects(read("a.pdf", "kein PDF"), {status: 400});
  await assert.rejects(read("a.docx", "PK"), /Word-Dokument/);
  await assert.rejects(read("a.doc", "PK"), /Dateiart/);
  await assert.rejects(read("a.txt", " "), {status: 422});
  await assert.rejects(tools.run("document", {name: "a.txt", data: "A".repeat(36 * 1024 * 1024)}), {status: 413});
});

test("Fragen zur Datei: begrenzte Auszüge mit Seite, ohne Auszug keine Antwort", async () => {
  const calls = [], tools = createAiTools({builtinAi: {installed: () => true, generate: async request => { calls.push(request); return {text: "Drücke MENU (Seite 3)."}; }}});
  assert.deepEqual(await tools.run("read", {question: "Adresse?", passages: Array.from({length: 30}, () => ({name: "A.pdf", page: 3, text: "x".repeat(5000)}))}), {text: "Drücke MENU (Seite 3)."});
  assert.ok(calls[0].prompt.length < 13_000 && calls[0].prompt.includes("[A.pdf, Seite 3]"));
  await assert.rejects(tools.run("read", {question: "Adresse?", passages: []}));
});

test("Der Hinweis unter dem KI-Helfer nennt mögliche Fehler", () => {
  const source = readFileSync(new URL("../public/ai-helper.mjs", import.meta.url), "utf8");
  assert.ok(source.includes("KI kann Fehler machen. Prüfe die Inhalte.") && !source.includes("Macht nur Vorschläge"));
});
