// Colours for the ambient light that follows the slides of GottesdienstRegie.
// frameColors() is the same analysis that the GottesdienstRegie "Lichtoperator" view uses, so both
// programs suggest the same colours for a slide.

/** Up to two dominant colours of a slide image (RGBA pixels); [] for neutral (black/white/grey) slides. */
export function frameColors(pixels, width = 0) {
  const height = pixels.length / 4 / width;
  if (Number.isInteger(width) && width >= 8 && Number.isInteger(height) && height >= 8) {
    // Spatial medians remove thin text strokes before measuring the broad background areas.
    const horizontal = new Uint8ClampedArray(pixels);
    const filtered = new Uint8ClampedArray(pixels);
    const pass = (source, target, alongX) => {
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        if (source[offset + 3] < 240) continue;
        const red = [], green = [], blue = [];
        for (let delta = -3; delta <= 3; delta++) {
          const sx = alongX ? Math.max(0, Math.min(width - 1, x + delta)) : x;
          const sy = alongX ? y : Math.max(0, Math.min(height - 1, y + delta));
          const sample = (sy * width + sx) * 4;
          if (source[sample + 3] < 240) continue;
          red.push(source[sample]); green.push(source[sample + 1]); blue.push(source[sample + 2]);
        }
        const middle = Math.floor(red.length / 2);
        target[offset] = red.sort((a, b) => a - b)[middle];
        target[offset + 1] = green.sort((a, b) => a - b)[middle];
        target[offset + 2] = blue.sort((a, b) => a - b)[middle];
      }
    };
    pass(pixels, horizontal, true);
    pass(horizontal, filtered, false);
    pixels = filtered;
  }
  const groups = new Map();
  let total = 0, chromatic = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 240) continue;
    total++;
    const r = pixels[index] / 255, g = pixels[index + 1] / 255, b = pixels[index + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min, lightness = (max + min) / 2;
    const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * lightness - 1));
    if (chroma < .14 || saturation < .24 || lightness < .06) continue;
    const hue = (max === r ? (g - b) / chroma + (g < b ? 6 : 0) : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) * 60;
    const family = hue < 15 || hue >= 345 ? "red" : hue < 45 ? "orange" : hue < 75 ? "yellow" : hue < 170 ? "green" : hue < 200 ? "cyan" : hue < 255 ? "blue" : hue < 290 ? "purple" : "pink";
    chromatic++;
    const group = groups.get(family) ?? {count: 0, lightness: 0};
    group.count++; group.lightness += lightness; groups.set(family, group);
  }
  if (!total || chromatic / total < .05) return [];
  const ranked = [...groups.entries()].sort((a, b) => b[1].count - a[1].count);
  const weight = ranked.reduce((sum, [, group]) => sum + group.count, 0);
  const selected = ranked[0][1].count / weight >= .78 ? ranked.slice(0, 1) : ranked.filter(([, group], index) => index === 0 || group.count / weight >= .18).slice(0, 2);
  const palette = {
    red: ["#FF8A80", "#E53935", "#8F1D24"], orange: ["#FFC078", "#FF8C1A", "#B9540A"],
    yellow: ["#FFF29A", "#F9D648", "#B58B12"], green: ["#A3E56D", "#35B24A", "#166534"],
    cyan: ["#8DE4EE", "#20BED1", "#12697A"], blue: ["#86C5FF", "#2673E8", "#173B8F"],
    purple: ["#CCA1F2", "#934DDB", "#522080"], pink: ["#FFA5D5", "#E94C9E", "#951D5D"]
  };
  return selected.map(([family, group]) => {
    const lightness = group.lightness / group.count;
    const shade = lightness >= .68 ? 0 : lightness <= .30 ? 2 : 1;
    return palette[family][shade].toLowerCase();
  });
}

export const hexToRgb = hex => [1, 3, 5].map(index => parseInt(String(hex).slice(index, index + 2), 16) || 0);
export const rgbToHex = rgb => "#" + rgb.map(value => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0")).join("");
export const validColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Mixes two colours (t = share of b, 0…1). Mixing happens in linear light, like two lamps on one wall. */
export function mixColors(a, b, t = 0.5) {
  const lin = value => Math.pow(value / 255, 2.2);
  const gam = value => Math.pow(value, 1 / 2.2) * 255;
  const [ra, ga, ba] = hexToRgb(a).map(lin);
  const [rb, gb, bb] = hexToRgb(b).map(lin);
  return rgbToHex([gam(ra + (rb - ra) * t), gam(ga + (gb - ga) * t), gam(ba + (bb - ba) * t)]);
}

function hsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return [h, max === 0 ? 0 : d / max, max];
}
function fromHsv(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

/**
 * Turns a slide colour into a colour that looks good as light: full colour on the lamp, brightness as level.
 * White/grey becomes warm white (cold LED white looks harsh in a church), pale colours get stronger.
 */
export function lightColor(hex, {warmWhite = true, boost = true} = {}) {
  const [h, s, v] = hsv(hexToRgb(hex));
  if (s < 0.12) return {color: warmWhite ? "#ffd7a0" : "#ffffff", factor: Math.max(0.2, v)};
  const saturation = boost ? Math.min(1, s * 1.35 + 0.15) : s;
  return {color: rgbToHex(fromHsv(h, saturation, 1)), factor: Math.max(0.25, Math.min(1, 0.45 + v * 0.55))};
}

/** Colour per ambient fixture: "blend" = all show the mixed colour, "split" = alternate between both colours. */
export function fixtureColors(count, colors, mix = "blend") {
  const list = colors.filter(validColor).slice(0, 2);
  if (!list.length) return Array(count).fill(null);
  if (list.length === 1) return Array(count).fill(list[0]);
  if (mix === "split") return Array.from({length: count}, (_, index) => list[index % 2]);
  return Array(count).fill(mixColors(list[0], list[1]));
}

/**
 * Which colours an element gets: a manual setting in PGB Light wins, then the colours of the slide,
 * then the colours remembered from an earlier service (songs come back).
 */
export function elementColors({title = "", auto = null, overrides = {}, memory = {}} = {}) {
  const key = elementKey(title);
  const manual = key ? overrides[key] : null;
  if (manual?.mode === "off") return {colors: [], mix: "blend", source: "off"};
  if (manual?.mode === "manual" && manual.colors?.some(validColor)) {
    return {colors: manual.colors.filter(validColor).slice(0, 2), mix: manual.mix === "split" ? "split" : "blend", source: "manual"};
  }
  if (Array.isArray(auto)) return {colors: auto.slice(0, 2), mix: manual?.mix === "split" ? "split" : "blend", source: "slide"};
  const remembered = key ? memory[key] : null;
  if (remembered?.length) return {colors: remembered.slice(0, 2), mix: manual?.mix === "split" ? "split" : "blend", source: "memory"};
  return {colors: [], mix: "blend", source: "unknown"};
}

/** Same element across services: case and spacing do not matter. */
export const elementKey = title => String(title ?? "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 200);

/** Settings with defaults (stored in the project). */
export function normalizeAmbient(value) {
  const number = (input, min, max, fallback) => typeof input === "number" && Number.isFinite(input) ? Math.min(max, Math.max(min, input)) : fallback;
  const overrides = {};
  for (const [key, entry] of Object.entries(value?.overrides ?? {}).slice(0, 500)) {
    if (!entry || typeof entry !== "object") continue;
    const mode = ["manual", "off", "auto"].includes(entry.mode) ? entry.mode : "auto";
    const colors = Array.isArray(entry.colors) ? entry.colors.filter(validColor).slice(0, 2).map(color => color.toLowerCase()) : [];
    overrides[elementKey(key)] = {mode, colors, mix: entry.mix === "split" ? "split" : "blend", ...(typeof entry.title === "string" ? {title: entry.title.slice(0, 200)} : {})};
  }
  const memory = {};
  for (const [key, colors] of Object.entries(value?.memory ?? {}).slice(-300)) {
    if (Array.isArray(colors)) memory[elementKey(key)] = colors.filter(validColor).slice(0, 2);
  }
  return {
    enabled: value?.enabled === true,
    fixtures: Array.isArray(value?.fixtures) ? value.fixtures.filter(id => typeof id === "string").slice(0, 500) : [],
    fade: number(value?.fade, 0, 30, 2),
    level: number(value?.level, 5, 100, 70),
    warmWhite: value?.warmWhite !== false,
    boost: value?.boost !== false,
    neutral: ["hold", "warm", "off"].includes(value?.neutral) ? value.neutral : "hold",
    outside: ["hold", "off"].includes(value?.outside) ? value.outside : "hold",
    overrides,
    memory
  };
}
