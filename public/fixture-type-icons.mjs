// Small line icons for every device type (24×24, stroke 2, round caps – matches the Lucide style)
// and the grouping used by the device type picker.
export const fixtureTypeIconPaths = Object.freeze({
  "moving-head": '<path d="M8 21.5h8"/><path d="M9.5 21.5 10.5 18h3l1 3.5"/><path d="M4 8.5V13a3.5 3.5 0 0 0 3.5 3.5h9A3.5 3.5 0 0 0 20 13V8.5"/><path d="M12 16.5V18"/><rect x="6.5" y="3" width="11" height="11" rx="3.5"/><circle cx="12" cy="8.5" r="2.5"/>',
  "moving-head-wash": '<path d="M8 21.5h8"/><path d="M9.5 21.5 10.5 18h3l1 3.5"/><path d="M4 8.5V13a3.5 3.5 0 0 0 3.5 3.5h9A3.5 3.5 0 0 0 20 13V8.5"/><path d="M12 16.5V18"/><circle cx="12" cy="8.5" r="6"/><circle cx="12" cy="8.5" r=".6" fill="currentColor"/><circle cx="9.4" cy="7" r=".6" fill="currentColor"/><circle cx="14.6" cy="7" r=".6" fill="currentColor"/><circle cx="9.4" cy="10" r=".6" fill="currentColor"/><circle cx="14.6" cy="10" r=".6" fill="currentColor"/><circle cx="12" cy="5.4" r=".6" fill="currentColor"/><circle cx="12" cy="11.6" r=".6" fill="currentColor"/>',
  "moving-head-spot": '<path d="M8 21.5h8"/><path d="M9.5 21.5 10.5 18h3l1 3.5"/><path d="M4 8.5V13a3.5 3.5 0 0 0 3.5 3.5h9A3.5 3.5 0 0 0 20 13V8.5"/><path d="M12 16.5V18"/><rect x="6.5" y="2.5" width="11" height="12" rx="2.5"/><circle cx="12" cy="8.5" r="3.5"/><path d="M12 6.6v3.8M10.1 8.5h3.8"/>',
  "moving-head-beam": '<path d="M8 21.5h8"/><path d="M9.5 21.5 10.5 18h3l1 3.5"/><path d="M4 8.5V13a3.5 3.5 0 0 0 3.5 3.5h9A3.5 3.5 0 0 0 20 13V8.5"/><path d="M12 16.5V18"/><rect x="7" y="4" width="10" height="10" rx="5"/><circle cx="12" cy="9" r="1.6" fill="currentColor"/><path d="M12 4V1"/>',
  "moving-head-hybrid": '<path d="M8 21.5h8"/><path d="M9.5 21.5 10.5 18h3l1 3.5"/><path d="M4 8.5V13a3.5 3.5 0 0 0 3.5 3.5h9A3.5 3.5 0 0 0 20 13V8.5"/><path d="M12 16.5V18"/><rect x="6.5" y="3" width="11" height="11" rx="3.5"/><circle cx="12" cy="8.5" r="3"/><path d="m12 6.6 1.7 2.9h-3.4z"/>',
  "scanner": '<rect x="2" y="9" width="11" height="6" rx="1.5"/><path d="M13 12h2.5"/><path d="m14.5 16.5 3.5-9"/><path d="m16.5 11 5.5-6M16.5 11l5.5 1"/><path d="M7.5 15v3.5M5 18.5h5"/>',
  "led-par": '<path d="M12 4V1.5M10 1.5h4"/><path d="M4.5 12.5V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6.5"/><circle cx="12" cy="13.5" r="7"/><circle cx="12" cy="13.5" r=".75" fill="currentColor"/><circle cx="12" cy="10" r=".75" fill="currentColor"/><circle cx="12" cy="17" r=".75" fill="currentColor"/><circle cx="9" cy="11.75" r=".75" fill="currentColor"/><circle cx="15" cy="11.75" r=".75" fill="currentColor"/><circle cx="9" cy="15.25" r=".75" fill="currentColor"/><circle cx="15" cy="15.25" r=".75" fill="currentColor"/>',
  "halogen-par": '<path d="M12 4V1.5M10 1.5h4"/><path d="M4.5 12.5V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6.5"/><circle cx="12" cy="13.5" r="7"/><circle cx="12" cy="13.5" r="4"/><path d="M10.6 13.5h2.8"/>',
  "fresnel": '<path d="M12 4V1.5M10 1.5h4"/><path d="M4.5 12.5V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6.5"/><circle cx="12" cy="13.5" r="7"/><circle cx="12" cy="13.5" r="4.3"/><circle cx="12" cy="13.5" r="1.8"/><path d="M3 9.5 1.5 8M21 9.5 22.5 8M3 17.5 1.5 19M21 17.5l1.5 1.5"/>',
  "wash": '<path d="M12 4V1.5M10 1.5h4"/><path d="M4.5 12.5V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6.5"/><circle cx="12" cy="13.5" r="7"/><path d="M8.5 11.5a4.5 4.5 0 0 1 3.5-2"/><path d="M7.5 14.5a4.5 4.5 0 0 0 1.2 2.6"/>',
  "profile-spot": '<path d="M9 7.5V3M7 3h4"/><rect x="2" y="9" width="6" height="7" rx="1.5"/><path d="M8 10h6v5H8"/><path d="m14 9.5 7-2v10l-7-2z"/><path d="M10 10V7.5M12 10V7.5M10 15v2M12 15v2"/>',
  "followspot": '<rect x="2" y="5" width="5" height="6" rx="1.2"/><path d="M7 6h6v4H7"/><path d="m13 5.5 7-2v9l-7-2z"/><path d="M10 10v3"/><path d="M10 13 5.5 22M10 13l4.5 9M10 13v9"/>',
  "led-bar": '<rect x="2" y="8" width="20" height="7" rx="1.5"/><circle cx="5" cy="11.5" r=".9" fill="currentColor"/><circle cx="8.6" cy="11.5" r=".9" fill="currentColor"/><circle cx="12.2" cy="11.5" r=".9" fill="currentColor"/><circle cx="15.8" cy="11.5" r=".9" fill="currentColor"/><circle cx="19.2" cy="11.5" r=".9" fill="currentColor"/><path d="M4.5 15v3M19.5 15v3M3 18h3M18 18h3"/>',
  "pixel-bar": '<rect x="2" y="8" width="20" height="7" rx="1.5"/><path d="M7 8v7M12 8v7M17 8v7"/><rect x="7.8" y="9.6" width="3.4" height="3.8" rx=".6" fill="currentColor" stroke="none"/><rect x="17.8" y="9.6" width="3" height="3.8" rx=".6" fill="currentColor" stroke="none"/><path d="M4.5 15v3M19.5 15v3M3 18h3M18 18h3"/>',
  "led-strip": '<circle cx="6.5" cy="9.5" r="4.5"/><circle cx="6.5" cy="9.5" r="1.5"/><path d="M6.5 14H22v4H6.5a2 2 0 0 1 0-4"/><rect x="9.7" y="15.2" width="1.6" height="1.6" rx=".3" fill="currentColor" stroke="none"/><rect x="13.7" y="15.2" width="1.6" height="1.6" rx=".3" fill="currentColor" stroke="none"/><rect x="17.7" y="15.2" width="1.6" height="1.6" rx=".3" fill="currentColor" stroke="none"/>',
  "led-tube": '<rect x="9" y="2" width="6" height="20" rx="2"/><path d="M9 5h6M9 19h6"/><path d="M12 8v2M12 12v2M12 16v.5"/><path d="M5.5 9 3.5 8M5.5 12H3M5.5 15l-2 1M18.5 9l2-1M18.5 12H21M18.5 15l2 1"/>',
  "matrix": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="7.5" cy="7.5" r="1.3"/><circle cx="7.5" cy="12" r="1.3"/><circle cx="7.5" cy="16.5" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="16.5" r="1.3"/><circle cx="16.5" cy="7.5" r="1.3"/><circle cx="16.5" cy="12" r="1.3"/><circle cx="16.5" cy="16.5" r="1.3"/>',
  "panel": '<rect x="3" y="3" width="18" height="12" rx="1.5"/><path d="M3 9h18M9 3v12M15 3v12"/><path d="M12 15v3M7.5 22l4.5-4 4.5 4"/>',
  "uplight": '<rect x="6" y="16" width="12" height="5.5" rx="1.5"/><circle cx="12" cy="18.75" r="1" fill="currentColor"/><path d="M8.5 16 5 3M15.5 16 19 3"/><path d="M12 13.5v-4M12 7V5"/>',
  "table-light": '<path d="M9 2.5h6l3 7H6z"/><path d="M12 9.5V20"/><path d="M7.5 21.5h9"/><path d="M8.5 13l-2 2M15.5 13l2 2"/>',
  "rgb": '<circle cx="9" cy="9.5" r="5"/><circle cx="15" cy="9.5" r="5"/><circle cx="12" cy="15" r="5"/>',
  "rgbw": '<circle cx="8.5" cy="8.5" r="4.5"/><circle cx="15.5" cy="8.5" r="4.5"/><circle cx="8.5" cy="15.5" r="4.5"/><circle cx="15.5" cy="15.5" r="4.5"/>',
  "rgbww": '<circle cx="12" cy="6" r="3.6"/><circle cx="6" cy="10.8" r="3.6"/><circle cx="18" cy="10.8" r="3.6"/><circle cx="8.3" cy="17.8" r="3.6"/><circle cx="15.7" cy="17.8" r="3.6"/>',
  "color-changer": '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5V10M12 14v7.5M3.8 7.3l6.5 3.7M13.7 13l6.5 3.7M3.8 16.7l6.5-3.7M13.7 11l6.5-3.7"/>',
  "halogen": '<path d="M9 17.5v-2c0-1.2-.5-2.2-1.4-3.1A6 6 0 1 1 16.4 12.4c-.9.9-1.4 1.9-1.4 3.1v2"/><path d="M9 17.5h6M9.5 20h5M11 22.5h2"/><path d="M10.5 12.5 12 10l1.5 2.5"/>',
  "blinder": '<path d="M12 5V2M10 2h4"/><rect x="2" y="5" width="20" height="13" rx="2"/><circle cx="7.5" cy="11.5" r="3.5"/><circle cx="16.5" cy="11.5" r="3.5"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="16.5" cy="11.5" r="1"/>',
  "strobe": '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="m13 8.5-3 3.5h4l-3 3.5"/><path d="M5 4l1.5 1.5M12 2.5V4.5M19 4l-1.5 1.5M5 20l1.5-1.5M12 21.5v-2M19 20l-1.5-1.5"/>',
  "fog": '<rect x="2" y="12" width="11" height="8" rx="2"/><path d="M13 15h2.5"/><path d="M4.5 20v1.5M10.5 20v1.5"/><path d="M15.5 13.5a2.5 2.5 0 0 1 2.3-3.4 3 3 0 0 1 5 1.6 2.3 2.3 0 0 1-.3 4.4h-4.6"/><path d="M5 9a2 2 0 0 1 3.5-1.5 2.5 2.5 0 0 1 4.5 1"/>',
  "hazer": '<rect x="2" y="12" width="11" height="8" rx="2"/><path d="M13 15h2.5"/><path d="M4.5 20v1.5M10.5 20v1.5"/><path d="M16 12.5c1.5-1 3-1 4.5 0M16 15.5c1.8-1 3.8-1 6 0M16 18.5c1.5-1 3-1 4.5 0"/><path d="M4 8.5c2-1 4-1 6 0M7 5.5c2-1 4-1 6 0"/>',
  "fazer": '<rect x="2" y="12" width="11" height="8" rx="2"/><path d="M13 15h2.5"/><path d="M4.5 20v1.5M10.5 20v1.5"/><circle cx="7.5" cy="16" r="2"/><path d="M7.5 14v4M5.5 16h4"/><path d="M16 12.5c1.5-1 3-1 4.5 0M16 15.5c1.8-1 3.8-1 6 0M16 18.5c1.5-1 3-1 4.5 0"/>',
  "low-fog": '<rect x="2" y="5" width="11" height="8" rx="2"/><path d="M13 9h2.5"/><path d="M5 2v3M10 2v3"/><path d="M2 17c2-1.3 4 1.3 6 0s4 1.3 6 0 4 1.3 6 0 1.4-.6 2-.6M2 21c2-1.3 4 1.3 6 0s4 1.3 6 0 4 1.3 6 0 1.4-.6 2-.6"/>',
  "effect": '<path d="M12 2.5 14 9l6.5 2L14 13l-2 6.5L10 13l-6.5-2L10 9z"/><path d="M19 2v3M17.5 3.5h3M5 18v3M3.5 19.5h3"/>',
  "laser": '<rect x="2" y="15" width="9" height="6" rx="1.5"/><circle cx="8.5" cy="18" r="1" fill="currentColor"/><path d="M9.5 18 21 3M9.5 18 22 9M9.5 18H22"/>',
  "mirror-ball": '<path d="M12 1.5V5"/><circle cx="12" cy="13.5" r="8.5"/><path d="M3.5 13.5h17M5 9h14M5 18h14M12 5c-3 3.5-3 13.5 0 17M12 5c3 3.5 3 13.5 0 17"/>',
  "fan": '<circle cx="12" cy="10.5" r="8.5"/><circle cx="12" cy="10.5" r="1.5"/><path d="M12 9c-.5-2.5 0-5 2.5-5.5M13.4 11.2c2.4.5 4.2 2.3 3.4 4.6M10.6 11.3c-1.9 1.8-4.3 2.4-5.8.6"/><path d="M12 19v3M8.5 22h7"/>',
  "dimmer": '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6.5 8.5v7M11 8.5v7M15.5 8.5v7"/><path d="M5 13h3M9.5 10h3M14 14h3"/><path d="M19.5 9v6"/>',
  "relay-pack": '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 14.5h2.5l3-3.5M10.5 14.5h3"/><path d="M15 9h4M15 12h4M15 15h4"/>',
  "switch-pack": '<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="4.8" y="8.5" width="2.4" height="7" rx="1.2"/><circle cx="6.0" cy="10.2" r=".7" fill="currentColor"/><rect x="8.8" y="8.5" width="2.4" height="7" rx="1.2"/><circle cx="10.0" cy="13.8" r=".7" fill="currentColor"/><rect x="12.8" y="8.5" width="2.4" height="7" rx="1.2"/><circle cx="14.0" cy="10.2" r=".7" fill="currentColor"/><rect x="16.8" y="8.5" width="2.4" height="7" rx="1.2"/><circle cx="18.0" cy="13.8" r=".7" fill="currentColor"/>',
  "dmx-channel": '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="6.5"/><circle cx="9" cy="10.5" r="1" fill="currentColor"/><circle cx="15" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="15" r="1" fill="currentColor"/><path d="M12 2.5v3"/>',
  "dmx-interface": '<rect x="2" y="7" width="13" height="10" rx="2"/><path d="M15 12h2"/><circle cx="20" cy="12" r="2.5"/><path d="M2 12H.5"/><rect x="4.5" y="10" width="5" height="4" rx=".8"/><path d="M12 10v4"/>',
  "dmx-splitter": '<rect x="2" y="9" width="5" height="6" rx="1.2"/><path d="M7 12h3"/><path d="M10 12c3 0 3-6.5 6-6.5h2M10 12c3 0 3 6.5 6 6.5h2M10 12h8"/><circle cx="20" cy="5.5" r="1.5"/><circle cx="20" cy="12" r="1.5"/><circle cx="20" cy="18.5" r="1.5"/>',
  "dmx-node": '<rect x="3" y="3" width="18" height="9" rx="2"/><path d="M6.5 6.5h4v3h-4z"/><circle cx="16" cy="7.5" r="1" fill="currentColor"/><path d="M8 12v3M16 12v3"/><circle cx="8" cy="18" r="3"/><circle cx="16" cy="18" r="3"/>',
  "power-distributor": '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="3.2"/><circle cx="16" cy="12" r="3.2"/><path d="M6.9 12h.01M9.1 12h.01M14.9 12h.01M17.1 12h.01"/><path d="M12 19v3"/>',
  "truss": '<path d="M2 7h20M2 17h20"/><path d="M2 7v10M22 7v10"/><path d="M2 17 7 7l5 10 5-10 5 10"/>',
  "emergency-light": '<rect x="2.5" y="6" width="19" height="9" rx="2"/><path d="M8 10.5h8"/><path d="M6 18l-1.5 2.5M12 18.5V21M18 18l1.5 2.5"/><path d="M12 6V3.5"/>',
  "exit-light": '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8.5" cy="8.3" r="1.2" fill="currentColor" stroke="none"/><path d="m6 16 1.6-2.3 1.9 1.1.5-3.2 1.8 1.6"/><path d="m8.2 10.3-2.2 1"/><path d="M14 12h5M17 9.5l2.5 2.5-2.5 2.5"/>',
  "custom": '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'
});

export const fixtureTypeGroups = Object.freeze([
  ["Bewegte Scheinwerfer", ["moving-head", "moving-head-wash", "moving-head-spot", "moving-head-beam", "moving-head-hybrid", "scanner"]],
  ["LED und Farbe", ["led-par", "wash", "led-bar", "pixel-bar", "led-strip", "led-tube", "matrix", "panel", "uplight", "table-light", "rgb", "rgbw", "rgbww", "color-changer"]],
  ["Theater und Halogen", ["profile-spot", "fresnel", "followspot", "halogen-par", "halogen", "blinder", "strobe"]],
  ["Effekte und Atmosphäre", ["fog", "hazer", "fazer", "low-fog", "effect", "laser", "mirror-ball", "fan"]],
  ["Steuerung und Strom", ["dimmer", "relay-pack", "switch-pack", "dmx-channel", "dmx-interface", "dmx-splitter", "dmx-node", "power-distributor", "truss"]],
  ["Sicherheit", ["emergency-light", "exit-light"]],
  ["Sonstiges", ["custom"]]
]);

export function fixtureTypeIcon(type, className = "fl-type-icon") {
  const paths = fixtureTypeIconPaths[type] ?? fixtureTypeIconPaths.custom;
  const template = document.createElement("template");
  template.innerHTML = `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  return template.content.firstElementChild;
}
