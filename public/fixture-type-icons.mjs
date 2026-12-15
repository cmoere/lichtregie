// Small line icons for every device type (24×24, stroke 2, round caps – matches the Lucide style)
// and the grouping used by the device type picker.
const head = '<rect x="5" y="18.5" width="14" height="2.5" rx="1"/><path d="M7 18.5V8.5M17 18.5V8.5"/><rect x="8.5" y="5" width="7" height="10" rx="3"/>';
const can = '<circle cx="12" cy="10.5" r="7"/><path d="M12 17.5V20M8 21h8"/>';

export const fixtureTypeIconPaths = Object.freeze({
  "moving-head": head + '<circle cx="12" cy="10" r="1.6"/>',
  "moving-head-wash": head + '<path d="M10.6 8.6h.01M13.4 8.6h.01M10.6 11.4h.01M13.4 11.4h.01"/>',
  "moving-head-spot": head + '<circle cx="12" cy="10" r="2"/><path d="M12 5V1.5"/>',
  "moving-head-beam": head + '<path d="M12 10h.01M12 5V1"/><path d="M10.5 1.5 12 5l1.5-3.5"/>',
  "moving-head-hybrid": head + '<circle cx="12" cy="10" r="1.6"/><path d="M10.5 5 9.5 1.5M13.5 5l1-3.5"/>',
  "scanner": '<rect x="2" y="8" width="12" height="8" rx="2"/><path d="m14 12 4-3.5v7z"/><path d="M18 12h4M18 9.5l3-2M18 14.5l3 2"/>',
  "led-par": can + '<path d="M12 10.5h.01M9.2 8.2h.01M14.8 8.2h.01M9.2 12.8h.01M14.8 12.8h.01"/>',
  "halogen-par": can + '<circle cx="12" cy="10.5" r="3"/>',
  "wash": '<circle cx="12" cy="10" r="7"/><path d="M12 7.2h.01M9.5 11.5h.01M14.5 11.5h.01M12 17v2M7 21l5-2 5 2"/>',
  "led-bar": '<rect x="2" y="9" width="20" height="6" rx="1.5"/><path d="M6 12h.01M10 12h.01M14 12h.01M18 12h.01"/>',
  "pixel-bar": '<rect x="2" y="9" width="20" height="6" rx="1.5"/><path d="M6 9v6M10 9v6M14 9v6M18 9v6"/>',
  "led-strip": '<path d="M2 16c3-8 7 4 10-4s7 4 10-4"/><path d="M5.5 11.5h.01M12 12h.01M18.5 11.5h.01"/>',
  "led-tube": '<rect x="4" y="10" width="16" height="4" rx="2"/><path d="M2 12h2M20 12h2M8 7l-1-2M12 7V5M16 7l1-2"/>',
  "matrix": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  "panel": '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M3 10h18M12 4v12M8 21l4-5 4 5"/>',
  "uplight": '<path d="M8 21h8l1-9H7z"/><path d="M9 9 7.5 3M12 9V2M15 9l1.5-6"/>',
  "table-light": '<path d="M8 3h8l2 7H6z"/><path d="M12 10v9M8 21h8"/>',
  "rgb": '<circle cx="9" cy="9" r="5"/><circle cx="15" cy="9" r="5"/><circle cx="12" cy="15" r="5"/>',
  "rgbw": '<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="8" cy="16" r="4"/><circle cx="16" cy="16" r="4"/>',
  "rgbww": '<circle cx="12" cy="6" r="3.5"/><circle cx="6" cy="11" r="3.5"/><circle cx="18" cy="11" r="3.5"/><circle cx="8.5" cy="18" r="3.5"/><circle cx="15.5" cy="18" r="3.5"/>',
  "color-changer": '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l7.8 4.5M12 12l-7.8 4.5"/>',
  "profile-spot": '<path d="M2 8h11l4-2v12l-4-2H2z"/><path d="M17 12h5M7 16v4M4 21h6"/>',
  "followspot": '<path d="M3 5h11l4-1.5v9L14 11H3z"/><path d="M18 8h4M9 11v5M5 22l4-6 4 6"/>',
  "fresnel": '<circle cx="12" cy="10.5" r="7"/><circle cx="12" cy="10.5" r="4.5"/><circle cx="12" cy="10.5" r="1.8"/><path d="M12 17.5V20M8 21h8"/>',
  "halogen": '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
  "blinder": '<rect x="2" y="6" width="20" height="11" rx="2"/><circle cx="7.5" cy="11.5" r="3"/><circle cx="16.5" cy="11.5" r="3"/><path d="M8 20h8"/>',
  "strobe": '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m13 8-3 4h4l-3 4"/>',
  "fog": '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 17H7M17 21H9"/>',
  "hazer": '<path d="M3 8h13a3 3 0 1 0-3-3"/><path d="M3 12h17a3 3 0 1 1-3 3"/><path d="M3 16h8"/>',
  "fazer": '<rect x="2" y="9" width="9" height="8" rx="2"/><path d="M11 13h3M16 9c2 0 2 4 4 4M16 17c2 0 2-4 4-4M16 13h6"/>',
  "low-fog": '<rect x="5" y="3" width="9" height="7" rx="1.5"/><path d="M14 6.5h3"/><path d="M2 14c2.5-2 5 2 7.5 0s5 2 7.5 0 3.5 1 5 0M2 19c2.5-2 5 2 7.5 0s5 2 7.5 0 3.5 1 5 0"/>',
  "effect": '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M17 5h4M5 17v4M3 19h4"/>',
  "laser": '<rect x="2" y="14" width="8" height="6" rx="1.5"/><path d="M10 15 22 4M10 17l12-7M10 19h12"/>',
  "mirror-ball": '<circle cx="12" cy="13" r="8"/><path d="M12 2v3M4.5 10h15M4.5 16h15M12 5c-3 3-3 13 0 16M12 5c3 3 3 13 0 16"/>',
  "fan": '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 2 3 0 5M14 12c4 0 7 1 7 4 0 2-3 2-5 0M12 14c0 4-1 7-4 7-2 0-2-3 0-5M10 12c-4 0-7-1-7-4 0-2 3-2 5 0"/>',
  "dimmer": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 8v8M12 8v8M16 8v8M6.5 13h3M10.5 10h3M14.5 14h3"/>',
  "relay-pack": '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="7.5" cy="15" r="1"/><circle cx="12.5" cy="10" r="1"/><path d="m8.2 14.3 3.8-3.8M16 9h2M16 15h2"/>',
  "switch-pack": '<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16" cy="12" r="3"/>',
  "dmx-channel": '<circle cx="12" cy="12" r="9"/><path d="M8 10h.01M16 10h.01M12 15h.01M12 3v2.5"/>',
  "dmx-interface": '<rect x="6" y="2" width="12" height="9" rx="2"/><path d="M12 11v3M8 14h8v5a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3z"/><path d="M10 6h.01M14 6h.01"/>',
  "dmx-splitter": '<circle cx="4" cy="12" r="2"/><path d="M6 12h4M10 12l4-6h6M10 12h10M10 12l4 6h6"/>',
  "dmx-node": '<rect x="9" y="2" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3M12 12V8"/>',
  "power-distributor": '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="2"/><circle cx="15.5" cy="9.5" r="2"/><circle cx="8.5" cy="15.5" r="2"/><circle cx="15.5" cy="15.5" r="2"/>',
  "truss": '<rect x="2" y="8" width="20" height="8" rx="0.5"/><path d="M2 16 7 8l5 8 5-8 5 8"/>',
  "emergency-light": '<rect x="3" y="9" width="18" height="8" rx="2"/><path d="M12 4v2.5M6 5l1.2 2.2M18 5l-1.2 2.2M9 13h6"/>',
  "exit-light": '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="9.5" cy="8.6" r="1"/><path d="m7 16 2-3 2 1 1-3M9.5 11.5 12 13.5M15 9h4v8h-4"/>',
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
