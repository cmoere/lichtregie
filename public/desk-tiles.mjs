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
const moving = /rotat|dreh|scroll|spin|rainbow|regenbogen|cycle|jump|fade|gradient|pulse|random|change|wechsel|effect|effekt|auto|program/i;
const shaking = /shake|wackel|bounce/i;
const shapes = [[/\bdots?\b|punkt|kreise|circles|bubbles/i, "dots"], [/star|stern/i, "star"], [/triang|dreieck/i, "triangle"], [/spiral|swirl|wirbel|vortex/i, "spiral"], [/flower|blume|blüte|petal/i, "flower"], [/line|linie|bars?\b|streifen|stripe/i, "lines"],
  [/heart|herz/i, "heart"], [/ring/i, "ring"], [/leaf|leaves|blatt|blätter|foliage/i, "leaf"], [/break ?up|glass|glas|water|wasser|cloud|wolke/i, "breakup"], [/window|fenster/i, "window"], [/cross|kreuz/i, "cross"], [/cone|kegel|fan|fächer|rays|strahlen/i, "rays"]];

/** What a function channel is about: "color", "gobo", "prism" or "list". */
export function channelTopic(channel) {
  const id = String(channel?.function ?? ""), name = String(channel?.name ?? "");
  if (/^gobo(?!-rotation|-index)/.test(id) || /\bgobo/i.test(name) && !/rotat|dreh|speed|tempo/i.test(name)) return "gobo";
  if (/^prism(?!-rotation)/.test(id)) return "prism";
  if (/^color-(?:wheel|macro)$/.test(id)) return "color";
  return (channel?.ranges ?? []).filter(range => rangeColors(range.name)).length >= 3 ? "color" : "list";
}

/**
 * Picture of one range: {colors} | {rainbow} | {off} | {open} | {shape} | {facets}, with the number for the others.
 * turning: the range runs a movement, its bar sets the speed.
 */
export function rangeTile(topic, name, index) {
  const text = String(name ?? "").trim(), turning = moving.test(text), shaken = shaking.test(text), number = Number(/(\d+)\s*(?:$|\()/.exec(text)?.[1] ?? /\b(\d+)\b/.exec(text)?.[1] ?? index + 1);
  if (off.test(text)) return {off: true};
  if (open.test(text)) return {open: true};
  if (topic === "color") { const colors = rangeColors(text); return colors ? {colors} : turning ? {rainbow: true, turning} : {number}; }
  if (topic === "gobo") { const shape = shapes.find(([pattern]) => pattern.test(text))?.[1]; return {...(shape ? {shape} : {number}), ...(turning ? {turning} : {}), ...(shaken ? {shaken} : {})}; }
  if (topic === "prism") { const facets = Number(/(\d+)/.exec(text)?.[1]); return facets > 1 && facets < 13 ? {facets, ...(turning ? {turning} : {})} : {number, ...(turning ? {turning} : {})}; }
  return {number};
}

/** Own drawings, each inside of a circle with radius 10. */
const petals = (count, draw) => Array.from({length: count}, (_, index) => `<g transform="rotate(${index * 360 / count})">${draw}</g>`).join("");
const pictures = {
  dots: petals(6, `<circle cy="-6" r="1.9"/>`) + `<circle r="1.9"/>`, star: `<path d="M0-8 2.1-2.9 7.6-2.5 3.4 1.1 4.7 6.5 0 3.6-4.7 6.5-3.4 1.1-7.6-2.5-2.1-2.900z"/>`, triangle: `<path d="M0-7 6.5 4.500h-13z"/>`,
  spiral: petals(5, `<path d="M0 0C1-4 5-5 5.5-7.5 1.5-8 -1.5-4 0 0z"/>`), flower: petals(6, `<ellipse cy="-4.6" rx="1.9" ry="3.4"/>`), lines: `<path d="M-6.5-5h13v2.200h-13zM-7.5-1.100h15v2.200h-15zM-6.5 2.800h13V5h-13z"/>`,
  heart: `<path d="M0 7C-9 1-7-6-3.2-6-1.3-6 0-4.3 0-3.2 0-4.3 1.3-6 3.2-6 7-6 9 1 0 7z"/>`, ring: `<path fill-rule="evenodd" d="M0-7.500a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zm0 3.500a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>`,
  leaf: petals(3, `<path d="M0 0C-4-3-3-7 0-8 3-7 4-3 0 0z"/>`), breakup: `<path d="M-7-2-3-6-1-2zM1-7 6-4 3-1zM-6 1-1 0-3 5zM1 2l6-1-3 5zM-1-1l3 1-1 3z"/>`, window: `<path d="M-6-6h5v5h-5zM1-6h5v5H1zM-6 1h5v5h-5zM1 1h5v5H1z"/>`,
  cross: `<path d="M-1.5-7.500h3v4h4v3h-4v8h-3v-8h-4v-3h4z"/>`, rays: petals(8, `<path d="M0-2 1.3-8h-2.600z"/>`)
};
export function tilePicture(tile) {
  const wrap = inner => `<svg viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10" fill="#0c0c0f"/><g fill="#fff">${inner}</g></svg>`;
  if (tile.open) return wrap(`<circle r="8"/>`);
  if (tile.shape) return wrap(pictures[tile.shape]);
  if (tile.facets) return wrap(petals(tile.facets, `<circle cy="-5.5" r="${Math.min(3, 13 / tile.facets)}"/>`));
  return "";
}
