// Builds public/fixture-catalogue-extra.json: devices that the open catalogues lack, typed in from the
// manufacturers' own manuals. Only channel layouts that the cited manual states are included.
const fs = require("node:fs");
const path = require("node:path");
const chauvet = require("./chauvet-profiles.cjs");
const multibrand = require("./multibrand-profiles.cjs");
const algamLight4me = require("./algam-light4me-profiles.cjs");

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
// Channel 2 selects 20 colours and colour changes, first hard (from 0), then with a fade (from 128), six values each.
const apeColours = ["Warmweiß", "Rot", "Orange", "Gelb", "Gelbgrün", "Grün", "Cyan", "Cyanblau", "Blau", "Blau-Magenta", "Magenta", "Pastellrot", "Pastellgrün",
  "Pastellblau", "Blau > Rot", "Magenta > Warmweiß", "Warmweiß > Blau", "Pastellrot > Pastellgrün > Pastellblau", "Gelb > Magenta > Blau", "Regenbogen"];
const apeSteps = (from, end, text) => apeColours.map((name, index) => ({min: from + index * 6, max: index === 19 ? end : from + index * 6 + 5,
  name: name + text, function: "color-macro"}));
const ape3 = {id: "3ch", name: "3C · Dimmer, Farbe, Tempo", channels: [ch("Dimmer", "dimmer"),
  ch("Farbe / Farbwechsel", "color-macro", {default: 0, ranges: [...apeSteps(0, 127, ""), ...apeSteps(128, 255, " · weich")]}), ch("Tempo", "speed")]};

const apeDevices = [
  ["lightcan", "LightCan", "uplight", [ape4, ape8, ape3], [apeLightCan, apeSource]],
  ["apestick4", "ApeStick4", "led-bar", [ape4, ape8, ape3], [apeSource]],
  ["apelight-mini", "ApeLight mini", "uplight", [ape4, ape8, ape3], [apeSource]],
  ["apelight-maxi", "ApeLight maxi", "uplight", [ape4, ape8, ape3], [apeSource]],
  ["mobilight4", "MobiLight4", "uplight", [ape3], [apeSource]],
  ["apelight-art", "ApeLight ART", "uplight", [ape3], [apeSource]]
].map(([id, model, type, modes, sources]) => ({id: `extra-apelabs-${id}`, manufacturer: "Ape Labs", model, type,
  description: apeNote, websiteUrl: "https://apelabs.com", sources, modes}));

// Current product manuals distinguish warm white from neutral white and
// document the pixel channel order separately for each footprint.
const rgbWarmWhite = [["Rot","red"],["Grün","green"],["Blau","blue"],["Warmweiß","warm-white"]];
const marvelColours = [...rgbWarmWhite,["Neutralweiß","white"],["Limettengrün","lime"]];
const mode = (name, channels) => ({id:`${channels.length}ch`,name,channels});
const colors = palette => palette.map(([name, fn])=>ch(name,fn));
const fineColors = palette => palette.flatMap(([name, fn], index)=>[ch(name,fn,{fine:2*index+2}),ch(name+" fein","fine")]);
const range = (min,max,name,fn) => ({min,max,name,function:fn});
const apeEffect = mode("7 Kanäle · Ape Labs", [
  ...colors(rgbWarmWhite), ch("Dimmer","dimmer"),
  ch("Tempo / Stroboskop","strobe",{ranges:[range(0,0,"Aus","no-function"),range(1,255,"Langsam bis schnell","strobe")]}),
  ch("Musikmodus","mode-switch",{ranges:[range(0,124,"Aus","no-function"),range(125,255,"Internes Mikrofon","mode-switch")]})
]);
const standard = mode("4 Kanäle · RGB + Warmweiß",colors(rgbWarmWhite));
const fine = mode("8 Kanäle · RGB + Warmweiß (16 Bit)",fineColors(rgbWarmWhite));
const pixelId = index => `pixel-${index+1}`;
const pixelMode = (count,palette) => mode(`${count*palette.length} Kanäle · ${count} Pixel`,
  Array.from({length:count},(_,index)=>colors(palette).map(channel=>({...channel,name:`Pixel ${index+1} · ${channel.name}`,pixel:pixelId(index)}))).flat());
const vegasSymbols = ["Kein Symbol",..."1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ","?","!",":)","Pfeil links","Pfeil rechts",
  "Pfeil nach oben","Pfeil nach unten","Herz","Martiniglas","Musiknote","#","Dreieck","Quadrat","Quadrat invertiert",
  "Raute","Raute gefüllt","Raute invertiert","Plus","Minus","Geteilt","Mal","Gleich","Schneeflocke","Schachbrett"];
const vegasText = mode("8 Kanäle · Symbole", [...apeEffect.channels,ch("Symbol","effect",{ranges:[
  ...vegasSymbols.map((name,value)=>range(value,value,name,value ? "effect" : "no-function")),
  range(64,255,"67","effect")
]})]);

const currentApeDevices = [
  // Maxi, Mini and LightCan: the current manual pages (2026) list the same three modes; the older devices stay above.
  ["maxi","Maxi","uplight",0,[standard,fine,apeEffect]],
  ["mini","Mini","uplight",0,[standard,fine,apeEffect]],
  ["lightcan","LightCan 2 Plus","uplight",0,[standard,fine,apeEffect],"lightcan-2-plus"],
  ["lightcan","TableLight 2 Plus","table-light",0,[standard,fine,apeEffect],"tablelight-2-plus"],
  ["apecoin","ApeCoin","uplight",0,[standard,fine,apeEffect]],
  ["flood15","Flood 15","wash",0,[standard,fine,apeEffect]],
  ["neon-tube","Neon Tube","led-tube",0,[standard,fine,apeEffect]],
  ["stripe","Stripe","led-strip",0,[standard,fine,apeEffect]],
  ["neon-tube-pix","Neon Tube PIX","led-tube",32,[standard,apeEffect,...[8,16,32].map(n=>pixelMode(n,rgbWarmWhite))]],
  ["stripe-pix","Stripe PIX","led-strip",16,[standard,apeEffect,...[8,16].map(n=>pixelMode(n,rgbWarmWhite))]],
  ["marvel","Marvel","wash",9,[mode("6 Kanäle · RGB, Warmweiß, Neutralweiß, Lime",colors(marvelColours)),
    mode("12 Kanäle · Farbmischung (16 Bit)",fineColors(marvelColours)),apeEffect,pixelMode(9,rgbWarmWhite),pixelMode(9,marvelColours)]],
  ["vegas","Vegas","matrix",25,[standard,apeEffect,vegasText,pixelMode(25,rgbWarmWhite)]]
].map(([slug,model,type,count,modes,id=slug])=>{
  const manualUrl = `https://apelabs.com/en/manual/${slug}/dmx.html`;
  return {id:`extra-apelabs-${id}`,manufacturer:"Ape Labs",model,type,manualUrl,websiteUrl:"https://apelabs.com",
    sources:[{id:"apelabs",title:`Ape Labs ${model} · DMX modes`,url:manualUrl,status:"manual"}],
    ...(count ? {pixels:Array.from({length:count},(_,index)=>({id:pixelId(index),name:`Pixel ${index+1}`}))} : {}),modes};
});

const botex = [{
  id: "extra-botex-led-x-dimmer-3-pro", manufacturer: "Botex", model: "LED X-Dimmer 3 Pro", type: "led-strip",
  description: "DMX-Dimmer für LED-Streifen: je ein Kanal für Rot, Grün und Blau. Die Startadresse wird an den DIP-Schaltern eingestellt.",
  websiteUrl: "https://www.thomann.de", sources: [{id: "botex", title: "Botex LED X-Dimmer 3 Pro – Kurzanleitung",
    url: "https://images.static-thomann.de/pics/atg/atgdata/document/gettingstarted/391393_quick_start_guide_de_online.pdf", status: "manual"}],
  modes: [{id: "3ch", name: "3 Kanäle · Rot, Grün, Blau", channels: [ch("Rot", "red"), ch("Grün", "green"), ch("Blau", "blue")]}]
}];

const fixtures = [...apeDevices, ...currentApeDevices, ...botex, ...chauvet, ...multibrand, ...algamLight4me].map(item => ({...item, revision: 1,
  modes: item.modes.map(mode => ({...mode, footprint: mode.channels.length}))}));
const out = {source: "Herstelleranleitungen", license: "Angaben der Hersteller", url: "https://cmoere.github.io/lichtregie/",
  date: new Date().toISOString().slice(0, 10), count: fixtures.length, fixtures};
fs.writeFileSync(path.join(__dirname, "..", "public", "fixture-catalogue-extra.json"), JSON.stringify(out, null, 1) + "\n");
console.log(fixtures.length + " Geräte");
