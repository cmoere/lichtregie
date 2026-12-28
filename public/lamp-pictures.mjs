// Shaded drawings of lamps for the patch window: what kind of device a profile is, at a glance. Own drawings, one per body.
const metal = `<linearGradient id="lpm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a7f88"/><stop offset=".45" stop-color="#3a3d43"/><stop offset="1" stop-color="#17191c"/></linearGradient>
<linearGradient id="lpb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf" stop-opacity=".95"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0"/></linearGradient>
<radialGradient id="lpg"><stop offset="0" stop-color="#fffef2"/><stop offset=".7" stop-color="#ffeeb0"/><stop offset="1" stop-color="#c9b36a"/></radialGradient>`;
const cell = (x, y, r = 3.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#lpg)"/>`;
const bodies = {
  par: `<g transform="rotate(-38 50 46)"><path d="M33 62h34l13 36H20z" fill="url(#lpb)"/><path d="M36 20q14-9 28 0l4 38H32z" fill="url(#lpm)"/><path d="M40 27h20M39 33h22" stroke="#6b6f77" stroke-width="1.4"/><rect x="29" y="56" width="42" height="7" rx="2.5" fill="#33363b"/><ellipse cx="50" cy="62.5" rx="18" ry="3.2" fill="url(#lpg)"/></g>
<path d="M24 47 34 12h30l8 26" fill="none" stroke="#2c2f34" stroke-width="4.4" stroke-linejoin="round"/><path d="M24 47 34 12h30l8 26" fill="none" stroke="#70757d" stroke-width="1.2" stroke-linejoin="round"/><circle cx="25" cy="46" r="3.6" fill="#44474d"/><circle cx="71" cy="38" r="3.6" fill="#44474d"/>`,
  head: `<path d="M41 26 22 2h36L59 26z" fill="url(#lpb)" transform="rotate(180 45 14) translate(0 -2)" opacity="0"/><path d="M58 22 96 0v40z" fill="url(#lpb)" transform="rotate(-8 58 22)" opacity=".0"/><rect x="26" y="80" width="48" height="14" rx="4" fill="url(#lpm)"/><rect x="33" y="84" width="16" height="5" rx="1" fill="#7fb6c4"/><path d="M27 34v30q0 14 14 14h18q14 0 14-14V34h-8v28q0 8-8 8H43q-8 0-8-8V34z" fill="url(#lpm)"/>
<g transform="rotate(-24 50 38)"><path d="M36 14h28l14-16H22z" fill="url(#lpb)" transform="rotate(180 50 6)"/><rect x="35" y="14" width="30" height="46" rx="8" fill="url(#lpm)"/><ellipse cx="50" cy="15" rx="13" ry="4" fill="url(#lpg)"/><path d="M40 30h20M40 36h20" stroke="#6b6f77" stroke-width="1.4"/></g><circle cx="31" cy="38" r="4" fill="#44474d"/><circle cx="69" cy="38" r="4" fill="#44474d"/>`,
  bar: `<path d="M10 52h80l8 40H2z" fill="url(#lpb)"/><rect x="6" y="36" width="88" height="18" rx="4" fill="url(#lpm)"/>${[14, 26, 38, 50, 62, 74, 86].map(x => cell(x, 47, 4.2)).join("")}<path d="M24 36V26h10M76 36V26H66" fill="none" stroke="#33363b" stroke-width="4" stroke-linejoin="round"/>`,
  panel: `<rect x="12" y="16" width="76" height="54" rx="5" fill="url(#lpm)"/>${[26, 42, 58, 74].flatMap(x => [29, 43, 57].map(y => cell(x, y, 5))).join("")}<path d="M50 70v10M32 90l18-10 18 10" fill="none" stroke="#33363b" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  profile: `<path d="M74 34 100 16v48z" fill="url(#lpb)" transform="rotate(12 74 40)"/><g transform="rotate(12 48 40)"><rect x="8" y="28" width="26" height="26" rx="6" fill="url(#lpm)"/><rect x="32" y="33" width="24" height="16" fill="#33363b"/><path d="M54 31l20-5v30l-20-5z" fill="url(#lpm)"/><ellipse cx="74" cy="41" rx="3.4" ry="14.5" fill="url(#lpg)"/><path d="M13 34h16M13 40h16M13 46h16" stroke="#6b6f77" stroke-width="1.4"/></g><path d="M34 42V12h22v32" fill="none" stroke="#2c2f34" stroke-width="4.4" stroke-linejoin="round"/>`,
  fog: `<g fill="#b9c0c8" opacity=".55"><circle cx="72" cy="38" r="11"/><circle cx="84" cy="30" r="9"/><circle cx="86" cy="46" r="10"/><circle cx="95" cy="38" r="8"/></g><rect x="8" y="40" width="52" height="34" rx="6" fill="url(#lpm)"/><rect x="58" y="50" width="9" height="9" rx="2" fill="#44474d"/><path d="M16 50h22M16 57h22M16 64h22" stroke="#6b6f77" stroke-width="1.6"/><path d="M16 74v5M52 74v5" stroke="#1c1e21" stroke-width="5" stroke-linecap="round"/>`,
  pack: `<rect x="8" y="30" width="84" height="40" rx="5" fill="url(#lpm)"/>${[22, 38, 54, 70].map((x, i) => `<path d="M${x} 40v20" stroke="#0b0c0d" stroke-width="4" stroke-linecap="round"/><rect x="${x - 5}" y="${[43, 50, 46, 53][i]}" width="10" height="6" rx="1.6" fill="#aab0b8"/>`).join("")}<circle cx="84" cy="40" r="2.4" fill="#5fd38a"/>`,
  effect: `<path d="M50 40 4 92M50 40l-14 58M50 40l14 58M50 40l46 52" stroke="url(#lpb)" stroke-width="9" opacity=".8"/><circle cx="50" cy="36" r="24" fill="url(#lpm)"/>${[[42, 26], [56, 24], [36, 38], [50, 38], [63, 36], [44, 49], [57, 48]].map(([x, y]) => cell(x, y, 3.6)).join("")}<path d="M50 12V3" stroke="#33363b" stroke-width="4" stroke-linecap="round"/>`
};
/** Which drawing fits a type of the profile library. */
export function lampBody(type = "") {
  if (/moving|scanner/.test(type)) return "head";
  if (/bar|strip|tube/.test(type)) return "bar";
  if (/matrix|panel|blinder|strobe/.test(type)) return "panel";
  if (/profile|follow|fresnel/.test(type)) return "profile";
  if (/fog|haz|faz|fan/.test(type)) return "fog";
  if (/pack|dimmer|channel|interface|splitter|node|power/.test(type)) return "pack";
  if (/effect|laser|mirror/.test(type)) return "effect";
  return "par";
}
let serial = 0;
export function lampPicture(type) {
  const box = document.createElement("span"), mine = `lp${++serial}`;
  box.className = "pb-lamp";
  box.setAttribute("aria-hidden", "true");
  // Every drawing brings its own colours: the same names twice on a page would point at the first one, even when it is hidden.
  box.innerHTML = `<svg viewBox="0 0 100 100"><defs>${metal}</defs>${bodies[lampBody(type)]}</svg>`.replace(/lp([mbg])\b/g, `${mine}$1`);
  return box;
}
