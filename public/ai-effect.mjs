// "Slow blue wave from left to right" → an effect of the desk with matching settings. The result is an ordinary effect:
// everything about it can be changed before and after it is taken over.
import {colorsIn, hasWord, plain, withDigits} from "./ai-words.mjs";
import {effectColorCount, effectFeature, effectTemplates, newEffect} from "./lightkey-effects.mjs";
import {curveTemplates} from "./effect-curves.mjs";

const kinds = [
  ["position-circle", "kreisen?|kreist|kreis|kreisend\\w*|kreisbewegung|circles?|circling"], ["position-eight", "acht(?:er)?|achten|figure eight|figure of eight"], ["position-tilt", "nicken|nickend\\w*|auf und ab|hoch und runter|hoch und tief|nod(?:ding)?|up and down"],
  ["position-pan", "schwenken|schwenkt|schwenkend\\w*|schwenk\\w*|hin und her schwenk\\w*|sway(?:ing)?|swing(?:ing)?|panning"], ["position-diagonal", "diagonal\\w*"],
  ["color-rainbow", "regenbogen\\w*|rainbow|bunt\\w*|disco\\w*|party\\w*|colou?rful"], ["color-fire", "feuerfarben|flammenfarben"], ["dimmer-fire", "feuer\\w*|kerzen\\w*|kaminfeuer|flackernd\\w*|flamme\\w*|fire|candle\\w*|flicker\\w*"], ["dimmer-sparkle", "funkeln\\w*|glitzern\\w*|sterne\\w*|sternenhimmel|sparkl\\w*|twinkl\\w*|glitter\\w*"],
  ["dimmer-breathe", "atmen\\w*|atmet|atmend\\w*|pulsier\\w*|puls|sanft an und ab|anschwell\\w*|breath\\w*|puls(?:e|ing|ating)"], ["dimmer-meteor", "meteor\\w*|sternschnuppe\\w*|komet\\w*|shooting star"], ["dimmer-rain", "regen|tropfen|rain|drops?"], ["dimmer-snakes", "schlangen?|snakes?"],
  ["dimmer-fill", "full\\w*|aufbauen\\w*|nach und nach|fill\\w*|build up"], ["dimmer-scan", "pendel\\w*|hin und her|hin und zuruck|ping ?pong|back and forth"], ["dimmer-double", "doppelwelle|double wave"], ["dimmer-ramp", "rampe|ramp"], ["dimmer-chase", "lauflicht\\w*|laufen\\w*|lauf(?:t|end\\w*)|nacheinander|chaser?|running|one after another"],
  ["dimmer-curve", "blitz\\w*|gewitter|strobos?k?o?p?\\w*|strobe\\w*|flash\\w*|lightning|blinken\\w*|blinkend\\w*|blinking|zucken\\w*"],
  ["color-fade", "farbwechsel\\w*|abwechselnd|im wechsel|wechselnd|alternat\\w*|farben wechseln|uberblenden|wechselt? (?:die )?farben?|colou?r (?:change|fade)|fade between"], ["color-gradient", "farbverlauf\\w*|verlauf|gradient"], ["dimmer-wave", "wellen?|wogen\\w*|meer|ozean|wasser\\w*|waves?|ocean|water"], ["zoom-wave", "zoom\\w*"]
];
const colorKind = {"dimmer-chase": "color-chase", "dimmer-meteor": "color-meteor", "dimmer-rain": "color-rain", "dimmer-fill": "color-fill", "dimmer-fire": "color-fire", "dimmer-curve": "color-steps"};
export const effectWords = new RegExp(`(?<![a-z0-9])(?:effekt\\w*|effects?|${kinds.map(([, words]) => words).join("|")})(?![a-z0-9])`);

const flashWords = "blitz\\w*|gewitter|strobos?k?o?p?\\w*|strobe\\w*|flash\\w*|lightning|blinken\\w*|blinkend\\w*|blinking|zucken\\w*";
const speeds = [["ganz langsam\\w*|sehr langsam\\w*|extrem langsam\\w*|very slow", .06], ["langsam\\w*|ruhig\\w*|sanft\\w*|gemachlich\\w*|slow\\w*|calm|gentle|soft\\w*", .125], ["sehr schnell\\w*|rasant\\w*|very fast", 2], ["schnell\\w*|flott\\w*|wild\\w*|fast|quick\\w*", 1]];

/** What a description means: {type, colors, base, direction, fanMode, speed, beat, feature, name}; null without a known kind of movement or change. */
export function readEffect(description) {
  const text = withDigits(plain(description)), colors = colorsIn(description).map(({hex}) => hex), found = kinds.find(([, words]) => hasWord(text, words));
  let type = found?.[0] ?? (hasWord(text, "effekte?|effects?") || hasWord(text, "langsam\\w*|schnell\\w*|slow|fast") && colors.length > 1 ? colors.length > 1 ? "color-fade" : "dimmer-wave" : null);
  if (!type) return null;
  // Two colours run through each other; one colour stays below the brightness.
  if (colors.length > 1) type = colorKind[type] ?? (type === "dimmer-wave" ? colors.length > 2 ? "color-gradient" : "color-soft-chase" : type === "dimmer-scan" ? "color-soft-chase" : type === "dimmer-breathe" ? "color-fade" : type);
  if (type === "color-fade" && colors.length > 2) type = "color-steps";
  // "Lauflicht Blitz": flashes that run. A flash alone: all lights at once, on and off.
  const flash = hasWord(text, flashWords), strobe = flash && found?.[0] === "dimmer-curve";
  const template = effectTemplates.find(item => item.type === type), want = effectColorCount({type}), speed = speeds.find(([words]) => hasWord(text, words))?.[1] ?? null;
  const slow = speed !== null && speed < .5, beats = /(\d{1,3})\s*(?:schlage?n?|beats?|takte?n?|bars?)/.exec(text), seconds = /(\d{1,3}(?:[.,]\d)?)\s*(?:s|sek\w*|sec\w*)(?![a-z])/.exec(text);
  const toLeft = /(?:von |from )?(?:rechts|right)\s*(?:nach|to)\s*(?:links|left)/.test(text), middle = hasWord(text, "von der mitte|aus der mitte|nach aussen|from the (?:middle|center|centre)|outwards"), inward = hasWord(text, "nach innen|zur mitte|inwards|to the (?:middle|center|centre)"), random = hasWord(text, "zufallig\\w*|durcheinander|random\\w*"), together = hasWord(text, "gleichzeitig|alle zusammen|gemeinsam|synchron\\w*|together|at once") || strobe && !random && !hasWord(text, "nacheinander|gewitter|lightning");
  const size = hasWord(text, "leicht\\w*|dezent\\w*|klein\\w*|wenig|subtle|small|slight\\w*") ? .5 : null;
  return {named: Boolean(found) || colors.length > 1, type, colors: want ? [...colors, ...template.palette ?? ["#ff7a1a", "#1f4dff", "#7a3cff"]].filter((color, index, list) => list.indexOf(color) === index).slice(0, want) : type === "color-steps" ? colors.slice(0, 12) : [], color: want || type === "color-steps" ? null : colors[0] ?? (type === "dimmer-fire" ? "#ff8a2a" : null),
    direction: toLeft || inward ? -1 : 1, fanMode: middle || inward ? "mirror" : random || strobe && hasWord(text, "gewitter|lightning") ? "random" : "linear", together, speed: seconds ? Math.min(20, Math.max(.01, 1 / Number(seconds[1].replace(",", ".")))) : beats ? Math.min(20, 1 / Math.max(1, Number(beats[1]))) : flash ? strobe ? (slow ? 1 : 3) / Math.max(1, type === "color-steps" ? colors.length : 1) : slow ? speed : 2 : speed ?? template.speed ?? .5, beatSync: !seconds && !strobe, flash, ...(type === "dimmer-curve" ? {curve: hasWord(text, "gewitter|lightning") ? curveTemplates.lightning : curveTemplates.square} : strobe ? {smooth: 0, offset: 0} : {}), size, feature: effectFeature({type})};
}
/** Settings → effect for the fixtures (UUIDs in their order from left to right). */
export function buildEffect(wish, uuids) {
  const extra = {speed: wish.speed, direction: wish.direction, fanMode: wish.fanMode, beatSync: wish.beatSync !== false, ...(wish.type === "color-steps" ? {samples: wish.colors} : wish.colors?.length ? {colors: wish.colors} : {}), ...(wish.together ? {fan: 0} : {}), ...(wish.curve ? {curve: wish.curve} : {}), ...(wish.smooth === undefined ? {} : {smooth: wish.smooth, offset: wish.offset}), ...(wish.size ? {size: wish.size} : {})};
  const effect = newEffect(wish.type, uuids, extra);
  if (wish.feature === "Intensity" && wish.base) effect.base = wish.base;
  return effect;
}
/** Preset with the effect: the fixtures come on, in the colour that was named. */
export function effectPreset(name, wish, uuids, program) {
  const fixtures = {};
  for (const uuid of uuids) {
    const map = program.fixtures[uuid]?.map ?? {}, colored = Object.keys(map.color ?? {}).length > 0, tone = wish.color ?? wish.colors?.[0];
    const segment = {...(wish.feature === "PanTilt" ? {} : {intensity: 1}), ...(tone && colored && wish.feature !== "PanTilt" ? {color: [1, 3, 5].map(at => parseInt(tone.slice(at, at + 2), 16) / 255)} : {})};
    fixtures[uuid] = {features: [...("intensity" in segment ? ["Intensity"] : []), ...("color" in segment ? ["Color"] : [])], custom: {}, segments: [segment]};
  }
  return {name, fixtures, effects: [buildEffect(wish, uuids)]};
}
/** Preset without movement: the fixtures shine in one colour or brightness. */
export function lookPreset(name, {color = null, level = 1}, uuids, program, slotOf = () => null) {
  const fixtures = {};
  for (const uuid of uuids) {
    const colored = color && Object.keys(program.fixtures[uuid]?.map?.color ?? {}).length > 0, slot = color && !colored ? slotOf(uuid, color) : null;
    fixtures[uuid] = {features: ["Intensity", ...(colored ? ["Color"] : []), ...(slot ? [slot.key] : [])], custom: slot ? {[slot.key]: [slot.index, .5]} : {}, segments: [{intensity: level, ...(colored ? {color: [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255)} : {})}]};
  }
  return {name, fixtures, effects: []};
}
/** Can the fixture do it? */
export const ableTo = (info, feature) => feature === "PanTilt" ? Boolean(info?.map?.pan && info.map.tilt) : feature === "Color" ? Object.keys(info?.map?.color ?? {}).length > 0 || (info?.cells ?? 1) > 1 && !info.mono : feature === "Zoom" ? Boolean(info?.map?.zoom) : Boolean(info?.map?.intensity || Object.keys(info?.map?.color ?? {}).length);
