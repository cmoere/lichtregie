import assert from "node:assert/strict";
import {test} from "node:test";
import {defaultLayout, normalizeKeyAction, normalizeStreamDeck} from "../public/streamdeck-model.mjs";
import {commandCanRun, commandDefinitions} from "../public/commands.mjs";

test("Stream-Deck-Belegung wird geprüft und bereinigt", () => {
  assert.equal(normalizeKeyAction({type: "scene"}), null, "Szene ohne Ziel fällt weg");
  assert.equal(normalizeKeyAction({type: "format-c"}), null, "unbekannte Aktionen fallen weg");
  assert.deepEqual(normalizeKeyAction({type: "scene", target: "abc", label: "  Predigt  ", color: "#FF0000"}), {type: "scene", target: "abc", label: "Predigt", color: "#ff0000"});
  assert.equal(normalizeKeyAction({type: "go", color: "red"}).color, undefined, "nur gültige Farben");
  const layout = normalizeStreamDeck({pages: [{name: "", keys: {"0": {type: "go"}, "99": {type: "go"}, x: {type: "go"}}}], dials: [{type: "master"}, {type: "rm -rf"}]});
  assert.deepEqual(layout.pages[0], {name: "Seite 1", keys: {0: {type: "go"}}});
  assert.deepEqual(layout.dials, [{type: "master"}, null, null, null]);
  assert.equal(normalizeStreamDeck(undefined).pages.length, 1, "leere Belegung bekommt eine Seite");
});

test("Vorschlag: Transport vorne, Notfall unten rechts, Lightkey auf Seite 2", () => {
  const layout = defaultLayout({columns: 5, rows: 3, scenes: ["a", "b", "c"], lightkeyCues: ["x", "y"]});
  const [show, lightkey] = layout.pages;
  assert.equal(show.keys[0].type, "go");
  assert.equal(show.keys[14].type, "emergency");
  assert.equal(show.keys[13].type, "page-next");
  assert.deepEqual([5, 6, 7].map(slot => show.keys[slot].target), ["a", "b", "c"]);
  assert.equal(lightkey.keys[0].target, "x");
  assert.equal(lightkey.keys[14].type, "emergency", "Notfall auf jeder Seite");
  const mini = defaultLayout({columns: 3, rows: 2, scenes: ["a"], lightkeyCues: ["x"]});
  assert.equal(mini.pages.length, 1, "Mini: keine zweite Seite");
  assert.equal(mini.pages[0].keys[5].type, "emergency");
});

test("GO vom Stream Deck: jede Ansicht, aber nur bei laufender Ausgabe", () => {
  const go = commandDefinitions.find(item => item.id === "live.go");
  const ready = {view: "lightkey", modal: false, outputReady: true, arranging: false, incident: false, testing: false};
  assert.equal(commandCanRun(go, "streamdeck", ready), true);
  assert.equal(commandCanRun(go, "keyboard", {...ready, armed: true, localWindow: true, focused: true}), false, "Tastatur bleibt an die Live-Ansicht gebunden");
  assert.equal(commandCanRun(go, "streamdeck", {...ready, outputReady: false}), false);
  assert.equal(commandCanRun(go, "streamdeck", {...ready, incident: true}), false, "Notfallmodus sperrt");
  const save = commandDefinitions.find(item => item.id === "project.save");
  assert.equal(commandCanRun(save, "streamdeck", ready), false, "nur Live-Befehle");
});

test("Belegung bleibt im Projekt erhalten", async () => {
  const {restoreProject} = await import("../public/show-model.mjs");
  const project = {version: 2, fixtures: [], lights: [], cues: [], active: -1, master: 100, blackout: false, universes: [{id: 1, name: "U1"}],
    streamDeck: {version: 1, pages: [{name: "Show", keys: {3: {type: "blackout"}}}], dials: []}};
  const restored = restoreProject(project);
  assert.ok(restored, "Projekt gültig");
  assert.deepEqual(restored.streamDeck.pages[0].keys[3], {type: "blackout"});
});
