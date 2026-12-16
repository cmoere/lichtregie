// Builds public/fixture-catalogue-extra.json: devices that the open catalogues lack, typed in from the
// manufacturers' own manuals. Only channel layouts that the cited manual states are included.
const fs = require("node:fs");
const path = require("node:path");

const ch = (name, fn, extra = {}) => ({name, function: fn, ...extra});
const apeSource = {id: "apelabs", title: "Ape Labs – Bedienungsanleitung, Kapitel „DMX Modes/DMX Sheets“",
  url: "https://apelabs.com/en/manual/apestick/dmx.html", status: "manual"};
const apeLightCan = {id: "apelabs-lightcan", title: "Ape Labs LightCan – Bedienungsanleitung (DMX Sheets)",
  url: "https://partydj.be/PDF-files/Handleidingen/Light/ApeLabs/LightCan-Manual.pdf", status: "manual"};
const apeNote = "Kabellos: Steuerung per DMX über einen W-APE-Transceiver (oder MobiLight4). Gruppe, DMX-Adresse und DMX-Modus werden am Transceiver eingestellt. Ohne DMX-Daten für mehr als 10 Sekunden wechselt das Gerät zurück zur Fernbedienung.";

// Modes listed in the Ape Labs manuals (LightCan, ApeStick4, ApeLight mini/maxi).
const ape4 = {id: "4ch", name: "4C · Rot, Grün, Blau, Weiß (8 Bit, Standard)", channels: [
  ch("Rot", "red"), ch("Grün", "green"), ch("Blau", "blue"), ch("Weiß", "white")]};
const ape8 = {id: "8ch", name: "8C · Rot, Grün, Blau, Weiß (16 Bit)", channels: [
  ch("Rot", "red", {fine: 2}), ch("Rot fein", "fine"), ch("Grün", "green", {fine: 4}), ch("Grün fein", "fine"),
  ch("Blau", "blue", {fine: 6}), ch("Blau fein", "fine"), ch("Weiß", "white", {fine: 8}), ch("Weiß fein", "fine")]};
const ape3 = {id: "3ch", name: "3C · Dimmer, Programm, Tempo", channels: [
  ch("Dimmer", "dimmer"), ch("Programm", "effect"), ch("Tempo", "speed")]};

const apeDevices = [
  ["lightcan", "LightCan", "uplight", [ape4, ape8, ape3], [apeLightCan, apeSource]],
  ["apestick4", "ApeStick4", "led-bar", [ape4, ape8, ape3], [apeSource]],
  ["apelight-mini", "ApeLight mini", "uplight", [ape4, ape8, ape3], [apeSource]],
  ["apelight-maxi", "ApeLight maxi", "uplight", [ape4, ape8, ape3], [apeSource]],
  ["mobilight4", "MobiLight4", "uplight", [ape3], [apeSource]],
  ["apelight-art", "ApeLight ART", "uplight", [ape3], [apeSource]]
].map(([id, model, type, modes, sources]) => ({id: `extra-apelabs-${id}`, manufacturer: "Ape Labs", model, type,
  description: apeNote, websiteUrl: "https://apelabs.com", sources, modes}));

const botex = [{
  id: "extra-botex-led-x-dimmer-3-pro", manufacturer: "Botex", model: "LED X-Dimmer 3 Pro", type: "led-strip",
  description: "DMX-Dimmer für LED-Streifen: je ein Kanal für Rot, Grün und Blau. Die Startadresse wird an den DIP-Schaltern eingestellt.",
  websiteUrl: "https://www.thomann.de", sources: [{id: "botex", title: "Botex LED X-Dimmer 3 Pro – Kurzanleitung",
    url: "https://images.static-thomann.de/pics/atg/atgdata/document/gettingstarted/391393_quick_start_guide_de_online.pdf", status: "manual"}],
  modes: [{id: "3ch", name: "3 Kanäle · Rot, Grün, Blau", channels: [ch("Rot", "red"), ch("Grün", "green"), ch("Blau", "blue")]}]
}];

const fixtures = [...apeDevices, ...botex].map(item => ({...item, revision: 1,
  modes: item.modes.map(mode => ({...mode, footprint: mode.channels.length}))}));
const out = {source: "Herstelleranleitungen", license: "Angaben der Hersteller", url: "https://cmoere.github.io/lichtregie/",
  date: new Date().toISOString().slice(0, 10), count: fixtures.length, fixtures};
fs.writeFileSync(path.join(__dirname, "..", "public", "fixture-catalogue-extra.json"), JSON.stringify(out, null, 1) + "\n");
console.log(fixtures.length + " Geräte");
