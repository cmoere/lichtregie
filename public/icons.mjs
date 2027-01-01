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
  down: "M12 5v14m-6-6 6 6 6-6", chevron: "m6 9.5 6 6 6-6", repeat: "m17 2.5 4 4-4 4M3 11V9.500a3 3 0 0 1 3-3h15M7 21.500l-4-4 4-4M21 13v1.500a3 3 0 0 1-3 3H3", pageButtons: "M3.500 4.500h7v6h-7zM13.500 4.500h7v6h-7zM3.500 13.500h7v6h-7zM13.500 13.500h7v6h-7z", pageList: "M8.500 6h12M8.500 12h12M8.500 18h12M3.500 5h1.500v2H3.500zM3.500 11h1.500v2H3.500zM3.500 17h1.500v2H3.500z",
  folder: "M3 6h6l2 2h10v11H3zm9 5v5m-2.5-2.5h5",
  group: "M4 19a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5l2 2.5h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1zM3 10.5h18",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  stop: "M6 6h12v12H6z",
  faders: "M6 3v5m0 4v9m6-18v10m0 4v4m6-18v2m0 4v12M3 8h6v4H3zm6 5h6v4H9zm6-8h6v4h-6z",
  patch: "M4 4h16v16H4zm0 5h16M4 15h16M9 4v16m6-16v16",
  patchPanel: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0zm8 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM7 16h2m6 0h2",
  library: "M4 4h4v16H4zm5 0h4v16H9zm6 1 4-1 4 15-4 1z",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4M12 11v10M7 5l9 4",
  settings: "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-7 0v6",
  lamp: "M9 18h6m-5 3h4m-2-18a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z",
  lampOff: "M3 3l18 18M9 18h6m-5 3h4m-6-8a6 6 0 0 1-1-8m3-2a6 6 0 0 1 6 10l-1 1",
  arrowOut: "M7 17 17 7M8.5 7H17v8.5",
  arrowRight: "M4 12h16m-7-7 7 7-7 7",
  arrowLeft: "M20 12H4m7-7-7 7 7 7",
  plug: "M8 3v5m8-5v5M5 8h14v2a7 7 0 0 1-7 7 7 7 0 0 1-7-7zm7 9v4",
  refresh: "M20 7v5h-5M4 17v-5h5m-4 0a7 7 0 0 1 13-4l2 4M4 12l2 4a7 7 0 0 0 13-4",
  check: "M5 12l4 4 10-10",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  clip: "M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6",
  thumbUp: "M7 10v12M15 5.88L14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88z",
  thumbDown: "M17 14V2M9 18.12L10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88z",
  send: "M4 12 20 4l-5 16-4-7zM11 13l9-9",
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
  moving:"M7 21h10M8.500 21v-1.500a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1V21M12 18.500V17M6.500 9v3.500A4.500 4.500 0 0 0 11 17h2a4.500 4.500 0 0 0 4.500-4.500V9M12 4a4.700 4.700 0 1 0 0 9.400A4.700 4.700 0 0 0 12 4zM12 6.700a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  movingWash:"M7 21h10M8.500 21v-1.500a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1V21M12 18.500V17M6 9v3.500A4.500 4.500 0 0 0 10.500 17h3a4.500 4.500 0 0 0 4.500-4.500V9M12 3.500a5.200 5.200 0 1 0 0 10.400 5.200 5.200 0 0 0 0-10.400zM12 8.700h.01M12 6h.01M12 11.400h.01M9.700 7.300h.01M14.300 7.300h.01M9.700 10.100h.01M14.300 10.100h.01",
  movingBeam:"M7 21h10M8.500 21v-1.500a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1V21M12 18.500V17M7 10.500v2.500a4 4 0 0 0 4 4h2a4 4 0 0 0 4-4v-2.500M9.500 8h5v5a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1zM10.500 5.500V2.500M13.500 5.500V2.500M12 5.500V2",
  movingSpot:"M7 21h10M8.500 21v-1.500a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1V21M12 18.500V17M6.500 10v2.500A4.500 4.500 0 0 0 11 17h2a4.500 4.500 0 0 0 4.500-4.500V10M8.300 6.500l5.600-2.100a1 1 0 0 1 1.300.6l1.700 4.500a1 1 0 0 1-.6 1.300l-5.600 2.100a1 1 0 0 1-1.300-.6L7.700 7.800a1 1 0 0 1 .6-1.300z",
  scanner:"M3.500 5h9a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM5.500 9h5M5.500 12h5M13.500 14h2.500M16.200 15.800l5-6.500M16 14l3.500 2.700",
  ledPar:"M12 3.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM12 11h.01M12 7.500h.01M12 14.500h.01M9 9.200h.01M15 9.200h.01M9 12.800h.01M15 12.800h.01M4.500 11H3v5.500a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4V11h-1.500",
  par:"M12 3.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM12 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 11H3v5.500a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4V11h-1.500",
  profileSpot:"M2.500 8.500h5l1-1.500h7l5.500-1v11l-5.500-1h-7l-1-1.500h-5zM15.500 7v9M9 16l1.500 4.500h3L15 16M12 7V3.500",
  fresnel:"M4 7.500h9l4.500-2v12l-4.500-2H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zM13 7.500v8M17.500 5.500l3-2v16l-3-2M6 15.500l2 5h2l2-5M6 10.500h3.500M6 12.500h3.500",
  follow:"M3 7.500h11.500l5-1.500v8l-5-1.500H3a.5.5 0 0 1-.5-.5V8a.5.5 0 0 1 .5-.500zM14.500 7.500v5M10 12.500V17M10 17l-4 4M10 17l4 4M10 17v4M5.500 7.500v-2h4v2",
  ledBar:"M3 8.500h18a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM5.500 12h.01M8.750 12h.01M12 12h.01M15.250 12h.01M18.500 12h.01M6 15.500V18M18 15.500V18",
  tube:"M4.500 9.500h15a2.500 2.500 0 0 1 0 5h-15a2.500 2.500 0 0 1 0-5zM5.500 9.500v5M18.500 9.500v5M8.500 12h7",
  matrix:"M4 3.500h16a.5.5 0 0 1 .5.500v16a.5.5 0 0 1-.5.500H4a.5.5 0 0 1-.5-.500V4a.5.5 0 0 1 .5-.500zM7.500 7.500h.01M12 7.500h.01M16.500 7.500h.01M7.500 12h.01M12 12h.01M16.500 12h.01M7.500 16.500h.01M12 16.500h.01M16.500 16.500h.01",
  strip:"M2.500 14c3-5 6-5 9.500-2s6.500 3 9.500-2M2.500 18c3-5 6-5 9.500-2s6.500 3 9.500-2M2.500 14v4M21.500 10v4M7 13.300h.01M12 15h.01M17 15.300h.01",
  tableLight:"M8.500 4h7l3 8h-13zM12 12v7M8 20.500h8M10 19h4",
  uplight:"M6.500 15h11l1.500 5.500H5zM9 15l-1-2.500h8L15 15M8 9 6.500 4.500M12 9V3.500M16 9l1.500-4.500",
  strobe:"M3 6.500h18a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM12.800 8.500 10 12.500h4l-2.800 3.500M5 9.500h2.500M5 12h2M5 14.500h2.500M16.500 9.500H19M17 12h2M16.500 14.500H19",
  blinder:"M4 5.500h16a1.500 1.500 0 0 1 1.500 1.500v10a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 17V7A1.500 1.500 0 0 1 4 5.500zM7.500 8.700a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600zM16.500 8.700a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600zM7.500 12h.01M16.500 12h.01",
  haze:"M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 12.500c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
  fog:"M3 13.500h7a.5.5 0 0 1 .5.500v5a.5.5 0 0 1-.5.500H3a.5.5 0 0 1-.5-.500v-5a.5.5 0 0 1 .5-.500zM10.500 15.500h2v2h-2M15 17.500h4a2.700 2.700 0 0 0 .4-5.400A3.800 3.800 0 0 0 12 11.500M9.500 9.500a4 4 0 0 1 6.500-3M5 13.500v-2h3v2",
  lowFog:"M3 9.500h7a.5.5 0 0 1 .5.500v6a.5.5 0 0 1-.5.500H3a.5.5 0 0 1-.5-.500v-6a.5.5 0 0 1 .5-.500zM13 14.500c1.500-1.500 2.800-1.500 4 0s2.800 1.500 4.500 0M13 18c1.500-1.500 2.800-1.500 4 0s2.800 1.500 4.500 0M3 20h7",
  effect:"M12 4v2m0 12v2M4 12h2m12 0h2M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2m-6 1 3 3-3 3-3-3z",
  ball:"M12 2.500V6M12 6a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM4.500 13.500h15M5.700 9.500h12.600M5.700 17.500h12.600M12 6c-2.500 2-3.700 4.500-3.700 7.500S9.500 19 12 21M12 6c2.500 2 3.700 4.500 3.700 7.500S14.500 19 12 21",
  splitter:"M3 10h6v4H3zm6 2h5m0-5v10m0-10h6m-6 5h6m-6 5h6",
  node:"M4 5h16v14H4zm4 4h8v4H8zm2 7h.01m4 0h.01",
  relay:"M4 6h16v12H4zm4 8h3l4-4m0 4h2",
  broom:"M19 3l-7.5 8.5M9 10l5 5M8 11c-1 3-3 4-5 4 2 2 4 5 6 6 4 0 7-3 7-6M7 17l2-1m0 4 2-3",
  hand:"M7 12V6.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4l-2.500-4a1.500 1.500 0 0 1 2.500-1.700L7 13",
  gauge:"M4 17a8.500 8.500 0 1 1 16 0M12 15l4-5m-4 5h.01",
  ramp:"M4 18.500 20 6v12.500z",
  hue:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  warm:"M12 3s6 6 6 11a6 6 0 0 1-12 0c0-5 6-11 6-11z",
  pan:"M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4", tilt:"M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4",
  view:"M3 5h18v14H3zM3 13h18M15 5v14",
  truss:"M2 7h20M2 17h20M2 7l5 10 5-10 5 10 5-10M2 7v10M22 7v10",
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
