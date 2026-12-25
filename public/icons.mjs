import {lucideIcons} from "./lucide-icons.mjs";

const svg = "http://www.w3.org/2000/svg";
const paths = {
  home: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  church: "M10 9h4M12 7v5M14 21v-3a2 2 0 0 0-4 0v3M18 9l3.6 1.8a2 2 0 0 1 1.1 1.8V19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-6.4a2 2 0 0 1 1.1-1.8L6 9M18 22V5l-6-3-6 3v17",
  sparkles: "M9.9 15.5a2 2 0 0 0-1.4-1.4L2.4 12.5a.5.5 0 0 1 0-1l6.1-1.6a2 2 0 0 0 1.4-1.4l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1l-6.1 1.6a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0zM20 3v4M22 5h-4",
  filePlus: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2zM14 2v6h6M9 15h6M12 12v6",
  play: "M8 5l12 7-12 7z",
  lock: "M6 11h12v10H6zm2 0V7a4 4 0 0 1 8 0v4",
  unlock: "M6 11h12v10H6zm2 0V7a4 4 0 0 1 8-1",
  keyboard: "M3 6h18v12H3zm4 4h1m3 0h1m3 0h1m-9 4h8",
  copy: "M8 8h12v12H8zM4 16V4h12",
  trash: "M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3",
  columns: "M3 4h18v16H3zm9 0v16",
  up: "M12 19V5m-6 6 6-6 6 6",
  down: "M12 5v14m-6-6 6 6 6-6",
  folder: "M3 6h6l2 2h10v11H3zm9 5v5m-2.5-2.5h5",
  group: "M4 19a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5l2 2.5h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1zM3 10.5h18",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  stop: "M6 6h12v12H6z",
  faders: "M6 3v5m0 4v9m6-18v10m0 4v4m6-18v2m0 4v12M3 8h6v4H3zm6 5h6v4H9zm6-8h6v4h-6z",
  patch: "M4 4h16v16H4zm0 5h16M4 15h16M9 4v16m6-16v16",
  library: "M4 4h4v16H4zm5 0h4v16H9zm6 1 4-1 4 15-4 1z",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4M12 11v10M7 5l9 4",
  settings: "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-7 0v6",
  lamp: "M9 18h6m-5 3h4m-2-18a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z",
  lampOff: "M3 3l18 18M9 18h6m-5 3h4m-6-8a6 6 0 0 1-1-8m3-2a6 6 0 0 1 6 10l-1 1",
  arrowRight: "M4 12h16m-7-7 7 7-7 7",
  arrowLeft: "M20 12H4m7-7-7 7 7 7",
  plug: "M8 3v5m8-5v5M5 8h14v2a7 7 0 0 1-7 7 7 7 0 0 1-7-7zm7 9v4",
  refresh: "M20 7v5h-5M4 17v-5h5m-4 0a7 7 0 0 1 13-4l2 4M4 12l2 4a7 7 0 0 0 13-4",
  check: "M5 12l4 4 10-10",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  close: "M5 5l14 14m0-14L5 19",
  save: "M5 3h12l4 4v14H3V3zm2 0v7h10V3M7 21v-7h10v7",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  upload: "M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4",
  find: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 6 6",
  edit: "M14 5l5 5M4 20l5-1L21 7l-4-4L5 15z",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15",
  cable: "M2 7h5v5H2zm15 5h5v5h-5zm-10-2h1a4 4 0 0 1 4 4 4 4 0 0 0 4 4h1",
  team: "M9 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm-6 18v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 1 1 0 6m2 3a5 5 0 0 1 3 5v3",
  history: "M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6m3-4v5l3 2",
  qr: "M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 0v6h6m-3-6h3v3m-9-6h3m-3 3h1",
  print: "M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6zm11-2h1",
  wrench: "M21 7l-5 5-4-4 5-5a6 6 0 0 0-8 7l-6 7a2 2 0 0 0 3 3l7-6a6 6 0 0 0 8-7z",
  loan: "M3 6h15l-4-4m4 4-4 4M21 18H6l4-4m-4 4 4 4",
  purchase: "M2 4h3l3 12h11l3-9H6m3 13h.1m9 0h.1",
  bug: "M8 6l-2-3m10 3 2-3M7 11h10M4 9l3 3m13-3-3 3M4 16h3m13 0h-3M12 6a5 5 0 0 1 5 5v5a5 5 0 0 1-10 0v-5a5 5 0 0 1 5-5zm0 7v7",
  sidebar:"M3 5h18v14H3zM9 5v14m-4-10h2m-2 4h2", inspector:"M3 5h18v14H3zM15 5v14m2-10h2m-2 4h2",
  menu:"M4 6h16M4 12h16M4 18h16",
  monitor:"M3 4h18v13H3zm9 13v4m-5 0h10", expand:"M10 4H4v6m10-6h6v6M4 14v6h6m10-6v6h-6",
  undo:"M10 6l-5 5 5 5M5 11h10a4 4 0 0 1 0 8", redo:"M14 6l5 5-5 5m5-5H9a4 4 0 0 0 0 8",
  star:"M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z",
  alert:"M12 3l9 17H3zM12 9v5m0 3h.01", pause:"M8 5h2v14H8zm6 0h2v14h-2z",
  moving:"M7 21h10v-4H7zm2-4v-3m6 3v-3M6 8a6 6 0 0 1 12 0v2a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z",
  movingWash:"M7 21h10v-4H7zm2-4v-4m6 4v-4M7 5h10l2 7H5zm2 3h.01m3 0h.01m3 0h.01",
  movingBeam:"M7 21h10v-4H7zm5-4v-5M8 8h8v4H8zm4 0V2",
  movingSpot:"M7 21h10v-4H7zm5-4v-4M7 6h10v7H7zm5-3v3m-6-2 1 2m11-2-1 2",
  scanner:"M4 5h9v14H4zm9 10 5-6 3 4-5 6zM7 8h3m-3 3h3",
  ledPar:"M6 5h12l2 11H4zm2 3h.01m4 0h.01m4 0h.01m-6 4h.01m4 0h.01m-7 4v4h10v-4",
  par:"M6 5h12l2 11H4zm6 1v9M7 16v4h10v-4",
  profileSpot:"M3 8h12l4 4-4 4H3zm6-3v3m0 8v3m10-7h3",
  fresnel:"M4 6h9l5 4v4l-5 4H4zm10 0v12m-5-8h2m-2 4h2",
  follow:"M4 6h14l3 4-3 4H4zm8 8v6m-4 0 4-3 4 3",
  ledBar:"M3 8h18v8H3zm4 4h.01m3 0h.01m4 0h.01m3 0h.01",
  tube:"M6 9h12a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6zm1 0v6m10-6v6",
  matrix:"M4 4h16v16H4zm4 4h.01m4 0h.01m4 0h.01M8 12h.01m4 0h.01m4 0h.01M8 16h.01m4 0h.01m4 0h.01",
  strip:"M3 15h18v4H3zm4-4V8m5 3V5m5 6V8",
  tableLight:"M6 13l3-7h6l3 7zm6 0v5m-5 0h10",
  uplight:"M7 15h10l2 6H5zm2-3L6 5m6 6V3m3 9 3-7",
  strobe:"M3 7h18v10H3zm9 2-2 4h4l-2 2",
  blinder:"M3 7h18v10H3zm4 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 1 0 0-4z",
  haze:"M3 9c4-5 7 4 12 0s6 0 6 0M3 13c4-5 7 4 12 0s6 0 6 0M3 17c4-5 7 4 12 0s6 0 6 0",
  fog:"M3 13h8v7H3zm8 2h3m-2-4c0-3 4-4 5-1 3-1 4 1 4 4",
  lowFog:"M3 10h7v7H3zm7 4h4m-2 4c2-3 4 3 8 0m-9 3c3-2 6 2 10 0",
  effect:"M12 4v2m0 12v2M4 12h2m12 0h2M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2m-6 1 3 3-3 3-3-3z",
  ball:"M12 3v4m0 0a7 7 0 1 0 0 14 7 7 0 1 0 0-14zm-7 7h14m-7-7v14",
  splitter:"M3 10h6v4H3zm6 2h5m0-5v10m0-10h6m-6 5h6m-6 5h6",
  node:"M4 5h16v14H4zm4 4h8v4H8zm2 7h.01m4 0h.01",
  relay:"M4 6h16v12H4zm4 8h3l4-4m0 4h2",
  broom:"M19 3l-7.5 8.5M9 10l5 5M8 11c-1 3-3 4-5 4 2 2 4 5 6 6 4 0 7-3 7-6M7 17l2-1m0 4 2-3",
  hand:"M7 12V6.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4l-2.500-4a1.500 1.500 0 0 1 2.500-1.700L7 13",
  gauge:"M4 17a8.500 8.500 0 1 1 16 0M12 15l4-5m-4 5h.01",
  ramp:"M4 18 20 6v12z",
  hue:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  warm:"M12 3s6 6 6 11a6 6 0 0 1-12 0c0-5 6-11 6-11z",
  pan:"M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4", tilt:"M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4",
  view:"M3 5h18v14H3zM3 13h18M15 5v14",
  truss:"M3 6h18v12H3zm0 12 6-12 6 12 6-12",
  power:"M12 3 6 13h5l-1 8 8-11h-5z",
  emergencyLamp:"M3 6h18v12H3zm5 6v3m4-5v5m4-3v3",
  exit:"M3 5h18v14H3zm7 7h7m-3-3 3 3-3 3",
  spark:"M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"
};

const fixtureIcons = Object.freeze({
  "moving-head":"moving","moving-head-wash":"movingWash","moving-head-beam":"movingBeam","moving-head-spot":"movingSpot",
  "moving-head-hybrid":"moving","scanner":"scanner","led-par":"ledPar","halogen":"par","halogen-par":"par","profile-spot":"profileSpot",
  "fresnel":"fresnel","followspot":"follow","led-bar":"ledBar","pixel-bar":"ledBar","led-tube":"tube","matrix":"matrix",
  "led-strip":"strip","table-light":"tableLight","uplight":"uplight","wash":"ledPar","panel":"matrix","strobe":"strobe",
  "blinder":"blinder","hazer":"haze","fazer":"haze","fog":"fog","low-fog":"lowFog","effect":"effect","mirror-ball":"ball",
  "dmx-interface":"plug","dmx-splitter":"splitter","dmx-node":"node","relay-pack":"relay","switch-pack":"relay","dimmer":"faders",
  "truss":"truss","power-distributor":"power","emergency-light":"emergencyLamp","exit-light":"exit"
});

export function attachFixtureIcon(node,type) {
  return attachIcon(node,fixtureIcons[type] || "lamp");
}

export function attachIcon(node, name) {
  if (!node || (!Object.hasOwn(paths, name) && !Object.hasOwn(lucideIcons, name))) return node;
  const old = node.firstElementChild;
  if (old?.classList.contains("lp-icon")) {
    if (node.dataset.icon === name) return node;
    old.remove();
  }
  const glyph = node.ownerDocument.createElementNS(svg, "svg");
  glyph.classList.add("lp-icon");
  // Same drawing as GottesdienstRegie: Lucide shapes, 1.8 stroke, round caps.
  for (const [attribute, value] of Object.entries({viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
    "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false"})) {
    glyph.setAttribute(attribute, value);
  }
  const shapes = Object.hasOwn(lucideIcons, name) ? lucideIcons[name] : [["path", {d: paths[name]}]];
  for (const [tag, attributes] of shapes) {
    const shape = node.ownerDocument.createElementNS(svg, tag);
    for (const [attribute, value] of Object.entries(attributes)) shape.setAttribute(attribute, value);
    glyph.append(shape);
  }
  node.classList.add("lp-has-icon");
  node.dataset.icon = name;
  node.prepend(glyph);
  return node;
}

const actionIcons = {
  "Bestand": "box", "Inventar":"box", "Patch-Zuordnung":"patch", "Verkabelung":"cable", "Historie":"history",
  "Anlagenplan":"map", "Infrastruktur":"map", "Betrieb":"wrench", "Konten":"team", "Benutzer":"team", "Wartung":"wrench",
  "Ausleihe":"loan", "Beschaffung":"purchase", "Gerätebibliothek":"library",
  "Neues Objekt":"plus", "Gerät hinzufügen":"plus", "Neue Planungsinstallation":"plus", "Kürzel hinzufügen":"plus",
  "Neues Profil":"plus", "Kabel verbinden":"cable", "QR-Etikett":"qr", "Inventarcode öffnen":"qr",
  "Etikett drucken":"print", "Drucken / PDF":"print", "Inventar als CSV":"download", "Inventar als JSON":"download",
  "Grafik":"map", "Strom":"plug", "Netzwerk":"cable", "Neues Konto":"plus", "Administrationskonto einrichten":"team",
  "Im Plan platzieren":"plus", "Stromkreis anlegen":"plus", "Netzwerkeintrag anlegen":"plus",
  "Passwort ändern":"edit", "Persönlich anmelden":"team", "Zugriffsschlüssel verwenden":"team",
  "Profil importieren":"upload", "Profil exportieren":"download", "Profil bearbeiten":"edit", "Patch als CSV":"download",
  "Patch als JSON":"download", "Patch drucken":"print",
  "SQLite-Sicherung anlegen":"save", "Details":"find", "Bearbeiten":"edit", "Importieren":"upload", "Speichern":"save",
  "Schließen":"close", "Abbrechen":"close", "Anmelden":"team", "Abmelden":"team", "Testprotokoll öffnen":"bug"
};

export function attachActionIcon(node, label = node.textContent) {
  return attachIcon(node, actionIcons[label.trim()]);
}
