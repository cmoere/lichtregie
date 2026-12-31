/* Pictures for the ranges of a function channel: colours of colour wheels and macros, gobos, prisms.
   Only what the name in the fixture profile says is drawn; everything else keeps its number. Pure, for tests. */

const words = [
  [/^(?:warm ?wei(?:ß|ss)|warm ?white|ww|cto|3200 ?k)$/, "#ffc890"], [/^(?:kalt ?wei(?:ß|ss)|cold ?white|cool ?white|cw|ctb)$/, "#dfeaff"], [/^(?:wei(?:ß|ss)|white|w|open white)$/, "#ffffff"],
  [/^(?:rot|red|r)$/, "#ff0000"], [/^(?:grün|green|g)$/, "#00e03a"], [/^(?:blau|blue|b)$/, "#0030ff"], [/^(?:gelb|yellow|y)$/, "#ffe000"], [/^orange$/, "#ff7a00"], [/^(?:bernstein|amber|a)$/, "#ffa000"],
  [/^(?:cyan|türkis|turquoise)$/, "#00e5ff"], [/^(?:magenta|fuchsia)$/, "#ff00c8"], [/^(?:pink|rosa)$/, "#ff4fb0"], [/^(?:violett|violet|lila|purple)$/, "#8a00ff"], [/^(?:lavendel|lavender)$/, "#b79cff"],
  [/^indigo$/, "#3a00c8"], [/^(?:uv|schwarzlicht|black ?light)$/, "#4a00b8"], [/^(?:limette|lime)$/, "#a8ff00"], [/^(?:hellblau|himmelblau|sky ?blue|ice ?blue)$/, "#6fc7ff"], [/^(?:dunkelblau|navy|congo|congo blue)$/, "#1400a8"], [/^(?:hellgrün|mint)$/, "#8cffa8"], [/^(?:dunkelgrün)$/, "#007a24"]
];
const mix = (color, other, share) => "#" + [1, 3, 5].map(at => Math.round(parseInt(color.slice(at, at + 2), 16) * (1 - share) + parseInt(other.slice(at, at + 2), 16) * share).toString(16).padStart(2, "0")).join("");
function oneColor(text) {
  const name = text.trim().toLowerCase().replace(/\s+/g, " ");
  const direct = words.find(([pattern]) => pattern.test(name));
  if (direct) return direct[1];
  const [, tone, rest] = /^(light|hell|pale|dark|dunkel|deep|tief)[ -]?(.+)$/.exec(name) ?? [];
  const base = rest && words.find(([pattern]) => pattern.test(rest));
  return base ? mix(base[1], /light|hell|pale/.test(tone) ? "#ffffff" : "#000000", .45) : null;
}
/** Colours a range name stands for ("Red", "Rot/Blau", "Red + Green"), or null. */
export function rangeColors(name) {
  const text = String(name ?? "").replace(/\([^)]*\)/g, " ").replace(/\b(?:colou?r|farbe)\s*\d*\s*[:-]?\s*(?=\S)/gi, "").trim();
  if (/^rgbw?$/i.test(text)) return ["#ffffff"];
  const parts = text.split(/\s*(?:\/|\+|&|\bund\b|\band\b)\s*/i).filter(Boolean), colors = parts.map(oneColor);
  return colors.length && colors.length < 5 && colors.every(Boolean) ? colors : null;
}

const off = /^(?:off|aus|none|keine?(?: .*)?|no function|no effect|schwarz|black|blackout|closed)$/i;
const open = /^(?:open|offen|kein gobo|no gobo|gobo 0|no prism|kein prisma)$/i;
const moving = /rotat|dreh|übergang|sprung|yo-?yo|scroll|spin|rainbow|regenbogen|cycle|jump|fade|gradient|pulse|random|change|wechsel|effect|effekt|auto|program/i;
const shaking = /shake|wackel|bounce/i;
const shapes = [[/\bdots?\b|punkt|kreise|circles|bubbles/i, "dots"], [/star|stern/i, "star"], [/triang|dreieck/i, "triangle"], [/spiral|swirl|wirbel|vortex/i, "spiral"], [/flower|blume|blüte|petal/i, "flower"], [/line|linie|bars?\b|streifen|stripe/i, "lines"],
  [/snow|schnee/i, "snow"], [/\bsun\b|sonne/i, "sun"], [/fire|feuer|flamme/i, "fire"], [/tunnel|target|zielscheibe/i, "tunnel"], [/square|quadrat|viereck/i, "square"], [/moon|mond/i, "moon"],
  [/heart|herz/i, "heart"], [/ring/i, "ring"], [/leaf|leaves|blatt|blätter|foliage/i, "leaf"], [/break ?up|glass|glas|water|wasser|cloud|wolke/i, "breakup"], [/window|fenster/i, "window"], [/cross|kreuz/i, "cross"], [/cone|kegel|fan|fächer|rays|strahlen/i, "rays"]];

/** What a function channel is about: "color", "gobo", "prism" or "list". */
export function channelTopic(channel) {
  const id = String(channel?.function ?? ""), name = String(channel?.name ?? "");
  if (/^gobo(?!-rotation|-index)/.test(id) || /\bgobo/i.test(name) && !/rotat|dreh|speed|tempo/i.test(name)) return "gobo";
  if (/^prism(?!-rotation)/.test(id)) return "prism";
  if (/^color-(?:wheel|macro)$/.test(id)) return "color";
  // A wheel whose last ranges run an effect is still a colour wheel.
  if ((channel?.ranges ?? []).filter(range => /^color-(?:wheel|macro)$/.test(range.function ?? "")).length > 1) return "color";
  return (channel?.ranges ?? []).filter(range => rangeColors(range.name)).length >= 3 ? "color" : "list";
}

/**
 * Picture of one range: {colors} | {rainbow} | {off} | {open} | {shape} | {facets}, with the number for the others.
 * description: exact colours from the profile. turning: the range runs a movement, its bar sets the speed.
 */
export function rangeTile(topic, name, index, description = "") {
  const text = String(name ?? "").trim(), turning = moving.test(text), shaken = shaking.test(text), number = Number(/(\d+)\s*(?:$|\()/.exec(text)?.[1] ?? /\b(\d+)\b/.exec(text)?.[1] ?? index + 1);
  if (off.test(text)) return {off: true};
  if (open.test(text)) return topic === "color" ? {open: true, colors: ["#ffffff"]} : {open: true};
  if (topic === "color") { const colors = String(description ?? "").match(/#[0-9a-f]{6}/gi) ?? rangeColors(text); return colors ? {colors} : turning ? {rainbow: true, turning} : {number}; }
  if (topic === "gobo") { const shape = shapes.find(([pattern]) => pattern.test(text))?.[1]; return {...(shape ? {shape} : {number}), ...(turning ? {turning} : {}), ...(shaken ? {shaken} : {})}; }
  if (topic === "prism") { const facets = Number(/(\d+)/.exec(text)?.[1]); return facets > 1 && facets < 13 ? {facets, ...(turning ? {turning} : {})} : {number, ...(turning ? {turning} : {})}; }
  return {number};
}

/** Own drawings, each inside of a circle with radius 10. */
const petals = (count, draw) => Array.from({length: count}, (_, index) => `<g transform="rotate(${index * 360 / count})">${draw}</g>`).join("");
const pictures = {
  dots: petals(8, `<circle cy="-6.300" r="1.250"/>`) + petals(4, `<circle cy="-2.900" r="1.050"/>`), star: `<path d="M0-8.200 2-2.800 7.800-2.500 3.300 1.100 4.800 6.600 0 3.500-4.800 6.600-3.300 1.100-7.800-2.500-2-2.800z"/>`, triangle: `<path fill-rule="evenodd" d="M0-7.500 6.800 4.700h-13.600zM0-3.300-3.200 2.600h6.400z"/>`,
  spiral: petals(6, `<path d="M0-.8C1.600-3.500 4.600-4.300 6-7 2.600-8.900 -1.600-5.600 0-.8z"/>`), flower: petals(6, `<path d="M0-1.300C-2.900-3.700-2.300-7.600 0-8.300 2.300-7.600 2.900-3.700 0-1.300z"/>`) + `<circle r="1"/>`, lines: `<path d="M-5.500-6.300h11v1.700h-11zM-7.400-2.700h14.800V-1h-14.800zM-7.400 1h14.800v1.700h-14.800zM-5.500 4.600h11v1.700h-11z"/>`,
  heart: `<path d="M0 6.800C-8.800 1.200-7.200-6-3.300-6-1.500-6-.3-4.700 0-3.500.3-4.700 1.500-6 3.300-6 7.200-6 8.800 1.200 0 6.800z"/>`, ring: `<path fill-rule="evenodd" d="M0-7.800a7.800 7.800 0 1 0 0 15.600A7.800 7.800 0 0 0 0-7.800zm0 2.400a5.400 5.400 0 1 1 0 10.800 5.400 5.400 0 0 1 0-10.800z"/>`,
  leaf: petals(3, `<path d="M0-.6C-4.600-3-3.600-7.300 0-8.500 3.600-7.300 4.600-3 0-.6z"/><path d="M0-1v-6" stroke="#0c0c0f" stroke-width=".7"/>`), breakup: `<path d="M-7.200-1.800C-6-5.600-3-7-1-6.300-1-4-3.400-3.700-3.600-1.400-4.800-.4-6.300-.6-7.200-1.800zM1.200-6.900C4-7 6.300-5.200 6.900-3 5-2.100 3.500-3.500 2.200-3.300.7-4.200.4-5.800 1.200-6.900zM-6.500 1.300C-4.300.3-2.700 1.500-2 3.300-2.200 5-3 6.300-4 6.100-5.600 5-6.700 3.200-6.500 1.300zM1.400 1.400C3 .2 5.600-.4 7.300.8 7 3.600 5.400 5.900 3.200 6.700 1.500 5.700 2 4.200.9 3.300.6 2.500.8 1.800 1.400 1.400zM-1.300-1.700C.2-2.700 1.700-1.800 1.600-.5.600.7-.9.8-1.700-.1-1.900-.700-1.800-1.300-1.300-1.700z"/>`, window: `<path d="M-6.200-.7v-1.500A6.200 6.200 0 0 1-.7-8.200v7.500zM.7-8.200a6.200 6.200 0 0 1 5.500 6v1.500H.7zM-6.200.7h5.500v6.200h-5.500zM.7.700h5.500v6.200H.7z"/>`,
  cross: `<path d="M-1.300-7.800h2.600v3.900h4v2.600h-4v9h-2.600v-9h-4v-2.600h4z"/>`, rays: petals(12, `<path d="M0-1.800 1-8.400h-2z"/>`), snow: petals(6, `<path d="M-.5 0h1v-8h-1zM0-4.200l2.500-2.300.7.800L0-2.800-3.200-5.700l.7-.8z"/>`), sun: petals(12, `<path d="M-.700-5.300h1.400L0-8.500z"/>`) + `<circle r="4.200"/>`,
  fire: `<path d="M.5-8.300C1.500-5 5.500-3 5.500 1.500 5.500 5 3 7.500 0 7.500S-5.500 5-5.500 1.800C-5.500-.5-4-2-3-3.500-2.700-2-2-1.300-1.200-1-1.500-4-.8-6.500.5-8.300zM.3.600C.6 2-1.900 2.800-1.900 4.700-1.900 5.900-1 6.500 0 6.500S2 5.800 2 4.600C2 3 1 2.200.3.600z" fill-rule="evenodd"/>`, tunnel: `<path fill-rule="evenodd" d="M0-8a8 8 0 1 0 0 16A8 8 0 0 0 0-8zm0 1.700a6.300 6.300 0 1 1 0 12.600A6.300 6.300 0 0 1 0-6.300zm0 1.600a4.700 4.700 0 1 0 0 9.400 4.700 4.700 0 0 0 0-9.400zM0-3a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/><circle r="1.400"/>`,
  square: `<path fill-rule="evenodd" d="M-5.700-5.700H5.700V5.700H-5.700zM-3.500-3.500v7h7v-7z"/>`, moon: `<path d="M2.500-7.200a7.500 7.500 0 1 0 5 10.200A6.500 6.500 0 0 1 2.500-7.200z"/>`
};
/** Prism seen from the front: as many sectors as it has facets, with thin gaps. */
const facets = count => Array.from({length: count}, (_, index) => {
  const gap = .1, from = index * 2 * Math.PI / count - Math.PI / 2 + gap, to = (index + 1) * 2 * Math.PI / count - Math.PI / 2 - gap, at = (angle, r) => `${(Math.cos(angle) * r).toFixed(2)} ${(Math.sin(angle) * r).toFixed(2)}`, middle = (from + to) / 2;
  return `<path d="M${at(middle, 1.300)}L${at(from, 8)}A8 8 0 0 1 ${at(to, 8)}z"/>`;
}).join("");
export function goboMask(shape) {
  if (!Object.hasOwn(pictures,shape)) return "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-11 -11 22 22"><g fill="white">${pictures[shape]}</g></svg>`;
}

export function tilePicture(tile) {
  const wrap = inner => `<svg viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10" fill="#0c0c0f"/><g fill="#fff">${inner}</g></svg>`;
  if (tile.open) return wrap(`<circle r="8"/>`);
  if (tile.shape) return wrap(pictures[tile.shape]);
  if (tile.facets) return wrap(facets(tile.facets));
  return "";
}
