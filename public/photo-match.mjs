// Evaluates recognised text from photos: finds device profiles for a name plate and compares the
// address and channel mode on a device display with the patch. Pure functions.
import {occupied, profileMode} from "./patch-model.mjs";

const plain = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ß", "ss");
// Characters that text recognition mixes up on small print.
const canonical = value => plain(value).replace(/[^a-z0-9]/g, "").replace(/[oq]/g, "0").replace(/[il|]/g, "1").replace(/s/g, "5").replace(/b/g, "8").replace(/z/g, "2");
const words = value => plain(value).split(/[^a-z0-9]+/).filter(Boolean);

/** Profiles whose manufacturer and model appear in the text, best match first: [{profile, score}]. */
export function matchProfiles(text, profiles, limit = 6) {
  const joined = canonical(text);
  if (joined.length < 3) return [];
  // "PLL-480" is one word; recognition may also split it, so neighbours are joined as well.
  const read = plain(text).split(/\s+/).map(canonical).filter(Boolean);
  const found = new Set([...words(text).map(canonical), ...read, ...read.slice(1).map((token, index) => read[index] + token)]);
  const has = token => found.has(token) || (token.length >= 6 && joined.includes(token));
  const matches = [];
  for (const profile of profiles) {
    const maker = words(profile.manufacturer).filter(token => token.length > 1).map(canonical);
    const model = canonical(profile.model);
    if (model.length < 2) continue;
    const tokens = plain(profile.model).split(/\s+/).filter(token => canonical(token));
    const parts = tokens.map((token, index) => {
      const key = canonical(token);
      // A lone number ("8", "230") also occurs as a voltage or channel count: it counts only next to the word before it.
      if (/^\d+$/.test(key) && /^[\d\W]+$/.test(token)) return {weight: 2, code: true, hit: index > 0 && found.has(canonical(tokens[index - 1]) + key)};
      const code = /\d/.test(token) && /[a-z]/.test(token);
      // Words such as "LED" or "Par" occur on nearly every label; parts with digits identify a model.
      return {weight: code ? 3 : token.length > 3 ? 1.5 : 0.5, code, hit: has(key)};
    });
    const sum = list => list.reduce((total, part) => total + part.weight, 0);
    const hit = sum(parts.filter(part => part.hit)) / sum(parts);
    const whole = model.length >= 5 && joined.includes(model);
    const coded = parts.filter(part => part.code);
    if (!whole && (hit < 0.6 || (coded.length && !coded.some(part => part.hit)))) continue;
    const makerHit = maker.length ? maker.filter(has).length / maker.length : 0;
    const score = (whole ? 1 : hit * 0.9) * 0.7 + makerHit * 0.3;
    if (score >= 0.6) matches.push({profile, score, length: model.length});
  }
  // The longest matching model name wins: "MW19x15ZX" before "MW19x15Z".
  return matches.sort((a, b) => b.score - a.score || b.length - a.length).slice(0, limit).map(({profile, score}) => ({profile, score}));
}

/** Address and channel count on a device display; null when not readable. */
export function readDisplay(text) {
  const source = String(text ?? "").replace(/[|]/g, "1");
  const channels = Number(/(\d{1,3})\s*-?\s*(?:ch\b|channels?\b|kan(?:al|ale|äle)?\b)/i.exec(source)?.[1] ?? /\b(?:ch|channels?|kanal(?:modus)?)\s*[.:=-]?\s*(\d{1,3})\b/i.exec(source)?.[1]) || null;
  const rest = source.replace(/(\d{1,3})\s*-?\s*(?:ch\b|channels?\b|kan(?:al|ale|äle)?\b)/gi, " ").replace(/\b(?:ch|channels?|kanal(?:modus)?|mode|modus)[ \t]*[.:=-]?[ \t]*\d{1,3}\b/gi, " ");
  const digits = value => Number(value.replace(/[oO]/g, "0").replace(/[lI]/g, "1").replace(/S/g, "5"));
  const valid = value => Number.isInteger(value) && value >= 1 && value <= 512;
  const named = /\b(?:dmx\s*)?(?:adresse|address|addr|adr|start|dmx|a|d)\s*[.:=-]?\s*([0-9oOlIS]{1,3})\b/i.exec(rest);
  const lone = [...rest.matchAll(/(?<![\d.,:])([0-9oO]{3})(?![\d.,:]|\s*(?:v|w|hz|°))/gi)].map(match => digits(match[1])).filter(valid);
  const address = named && valid(digits(named[1])) ? digits(named[1]) : lone[0] ?? null;
  return {address, channels: channels && channels <= 512 ? channels : null};
}

/** Compares a display with the patch. Returns [{ok, message}] in plain words. */
export function compareDisplay({address, channels}, fixture, fixtures = []) {
  const mode = profileMode(fixture);
  const start = fixture.start ?? occupied(fixture)[0] ?? null;
  const results = [];
  if (Number.isInteger(address)) {
    if (start === null) results.push({ok: false, message: `„${fixture.name}“ hat im Patch noch keine Adresse. Am Gerät steht ${address}.`});
    else if (start === address) results.push({ok: true, message: `Die Adresse ${address} stimmt mit dem Patch überein.`});
    else {
      const other = fixtures.find(item => item !== fixture && item.id !== fixture.id && (item.start ?? occupied(item)[0]) === address);
      results.push({ok: false, message: `Am Gerät steht ${address}, im Patch ${start}. Stelle eine der beiden Adressen um.`});
      if (other) results.push({ok: false, message: `Adresse ${address} gehört im Patch zu „${other.name}“. Vielleicht sind die Geräte vertauscht.`});
    }
  }
  if (Number.isInteger(channels) && mode) {
    if (mode.footprint === channels) results.push({ok: true, message: `Der ${channels}-Kanal-Modus stimmt mit dem Patch überein.`});
    else {
      const fitting = fixture.definition.modes.find(item => item?.footprint === channels);
      results.push({ok: false, message: `Am Gerät ist ein ${channels}-Kanal-Modus eingestellt, im Patch „${mode.name}“ mit ${mode.footprint} Kanälen.`});
      results.push({ok: false, message: fitting ? `Im Geräteprofil gibt es dafür „${fitting.name}“.` : `Das Geräteprofil enthält keinen Modus mit ${channels} Kanälen.`});
    }
  }
  return results;
}
