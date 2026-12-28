// Device profiles of the demo project, taken unchanged from the Open Fixture Library (MIT License).
// Run after an update of the catalogue: node scripts/build-demo-devices.mjs
import {readFileSync, writeFileSync} from "node:fs";
import {importProfiles} from "../public/profile-model.mjs";

const catalogue = JSON.parse(readFileSync(new URL("../public/fixture-catalogue-data.json", import.meta.url)));
const wanted = {front: "LED Theater Spot 100", par: "LED Theatre Spot 120 FC", wash: "Hero Wash 340FX RGBW Zoom", spot: "MH-X25", bar: "Giga Bar Frost Pix 8 RGB", blinder: "LED Blinder 2 COB",
  // Outside and decoration. A LED hose hangs on a controller with three channels: the general profile "RGB Fader".
  uplight: "Outdoor PAR Tri 12", accu: "Freedom H1", flood: "Flat Pro Flood IP65 Tri", hose: "RGB Fader", tube: "LED DMX Pixel Tube 16 RGB IP20", strip: "Sunstrip Active MKII", strobe: "Thunder Wash 100 RGB", haze: "Hz-200 Compact Hazer"};
const profiles = Object.fromEntries(Object.entries(wanted).map(([key, name]) => {
  const fixture = catalogue.fixtures.find(item => item.name === name);
  if (!fixture) throw Error(`Gerät fehlt im Katalog: ${name}`);
  return [key, importProfiles([fixture])[0]];
}));
writeFileSync(new URL("../public/demo-geraete.json", import.meta.url), JSON.stringify({source: catalogue.source, license: catalogue.license, url: catalogue.url, profiles}) + "\n");
