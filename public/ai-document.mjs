// Manuals and other files in the AI helper: cuts the text into passages, finds the ones that fit a question (also
// across German and English), and sees which DMX modes and which fixtures of the project a manual is about.
import {plain, withDigits} from "./ai-words.mjs";
import {matchProfiles} from "./photo-match.mjs";

export const documentTypes = ".pdf,.docx,.txt,.md,.csv,.tsv,.log,.json";
export const imageTypes = "image/png,image/jpeg,image/webp";
export const isImage = file => /^image\/(?:png|jpeg|webp)$/.test(file.type) || /\.(?:png|jpe?g|webp)$/i.test(file.name);
export const isDocument = file => new RegExp(`(?:${documentTypes.replaceAll(".", "\\.").replaceAll(",", "|")})$`, "i").test(file.name);

const filler = new Set("ich du er sie es wir man der die das den dem des ein eine einen einem einer und oder aber wie wo was wer wann warum welche welcher welches welchen kann kannst muss soll will mir mich mit von zu zum zur im in am an auf fur bei ist sind wird werden nicht noch auch denn dann hier da so gibt steht hat haben habe geht machen gerat gerate anleitung handbuch dokument datei seite bitte the a an and or how where what who when why which can do does i you we to of for with on at is are be it my me please there fixture device manual document file page has have".split(" "));
const stem = word => word.length > 4 ? word.replace(/(?:ungen|ung|ings?|ern|en|er|es|em|e|n|s)$/, "") : word;
// Words that mean the same in manuals; the first of a group stands for all.
const same = [["adress", "address", "startadress", "dipschalter", "dip"], ["kanal", "kanäle", "channel", "ch"], ["modus", "modi", "mode", "betriebsart", "betriebsmodus", "personality"], ["gewicht", "wiegt", "schwer", "weight", "weigh", "kg"], ["leistung", "strom", "stromverbrauch", "verbrauch", "watt", "power", "consumption", "anschlusswert", "leistungsaufnahme"], ["spannung", "voltage", "volt", "netzspannung"],
  ["sicherung", "fuse"], ["reinig", "sauber", "clean", "cleaning", "wartung", "maintenance"], ["menü", "menu", "taste", "tasten", "button", "display", "anzeige"], ["einstell", "stellen", "einricht", "set", "setting", "setup", "select", "wahl", "auswahl"], ["zurücksetzen", "reset", "werkseinstell", "factory", "default"], ["abstand", "distance", "mindestabstand", "entfern"],
  ["temperatur", "temperature", "umgebungstemperatur", "ambient"], ["maß", "maße", "abmess", "größe", "gross", "dimension", "size"], ["helligkeit", "dimmer", "brightness", "intensity"], ["farbe", "farb", "color", "colour"], ["funk", "wireless", "wdmx"], ["slave", "master"], ["musik", "sound", "mikrofon", "music"], ["strobe", "strob", "blitz", "shutter"], ["montage", "montier", "aufhäng", "befestig", "mount", "rigging", "install", "clamp", "fangseil", "safety"],
  ["rot", "red"], ["grün", "green"], ["blau", "blue"], ["weiß", "white"], ["schwenk", "pan"], ["neig", "tilt"], ["fehler", "problem", "störung", "error", "fault", "troubleshooting"], ["stecker", "anschluss", "buchse", "connector", "connection", "plug"], ["lampe", "led", "leuchtmittel", "lamp", "bulb"], ["winkel", "abstrahlwinkel", "angle", "beam"], ["nebel", "fog", "smoke", "fluid", "flüssigkeit"], ["schutzart", "ip", "outdoor", "wasserdicht", "waterproof"], ["garantie", "warranty"]];
const groups = new Map(same.flatMap(list => list.map(word => [stem(plain(word)), stem(plain(list[0]))])));
const keyOf = word => { const base = stem(word); return groups.get(base) ?? groups.get(word) ?? base; };
const keysOf = text => withDigits(plain(text)).split(/[^a-z0-9]+/).filter(word => (word.length > 1 || /\d/.test(word)) && !filler.has(word)).flatMap(word => {
  // "8ch", "24kanal" and German compounds ("dmxstartadresse") also count with their parts.
  const split = /^(\d+)([a-z]{2,})$/.exec(word), inside = word.length > 9 ? [...groups.keys()].filter(key => key.length > 4 && word.includes(key)).map(key => groups.get(key)) : [];
  return [...(split ? [split[1], keyOf(split[2])] : [keyOf(word)]), ...inside];
});

/** Pages → passages of a few lines each: [{doc, name, page, text}]. */
export function passagesOf(pages, {doc = 0, name = "", size = 900} = {}) {
  const passages = [];
  pages.forEach((page, index) => {
    let text = "";
    const push = () => { if (text.trim().length > 2) passages.push({doc, name, page: index + 1, text: text.trim()}); text = ""; };
    for (const line of page.split("\n").flatMap(line => line.length > size ? line.match(new RegExp(`.{1,${size}}(?:\\s|$)`, "g")) ?? [line.slice(0, size)] : [line])) {
      if (text.length + line.length > size) push();
      text += `${line}\n`;
    }
    push();
  });
  return passages;
}
/** The passages that fit a question best, in reading order. */
export function findPassages(question, passages, limit = 4) {
  const wanted = [...new Set(keysOf(question))];
  if (!wanted.length || !passages.length) return [];
  const prepared = passages.map(passage => { const keys = keysOf(passage.text), count = new Map(); for (const key of keys) count.set(key, (count.get(key) ?? 0) + 1); return {count, length: Math.max(40, keys.length)}; });
  const mean = prepared.reduce((sum, item) => sum + item.length, 0) / prepared.length, weight = new Map(wanted.map(key => [key, Math.log(1 + (passages.length + .5) / (.5 + prepared.filter(({count}) => count.has(key)).length))]));
  const rated = passages.map((passage, index) => { const {count, length} = prepared[index]; return {...passage, index, score: wanted.reduce((sum, key) => { const hits = count.get(key) ?? 0; return sum + weight.get(key) * hits * 2.2 / (hits + 1.2 * (.4 + .6 * length / mean)); }, 0)}; }).filter(({score}) => score > 0).sort((a, b) => b.score - a.score);
  return rated.filter(({score}) => score >= rated[0].score * .35).slice(0, limit).sort((a, b) => a.index - b.index).map(({score: _score, index: _index, ...passage}) => passage);
}
const tableQuestion = /dmx ?-?(?:tabelle|table|chart)|kanal(?:tabelle|belegung|ubersicht)|jeder kanal|alle kanale|each channel|all channels|channel (?:table|list|chart)/;
/** The passages with DMX tables: several lines that begin with a channel number. */
export const tablesOf = passages => passages.filter(({text}) => text.split("\n").filter(line => /^\s*(?:ch\.? ?)?\d{1,3}(?:\s{2,}\S|\s+\d{1,3}\s*[-–]\s*\d)/i.test(line)).length >= 3);
/** Passages for a question; "und die Sicherung?" asks by itself first and only then together with the question before. */
export function passagesFor(question, passages, before = "", limit = 7) {
  const text = plain(question), tables = tableQuestion.test(text) ? tablesOf(passages).slice(0, limit) : [];
  if (tables.length) return tables;
  const own = findPassages(question, passages, limit);
  return own.length || !before || !/^(?:und|and|was ist mit|what about)(?![a-z])/.test(text) ? own : findPassages(`${before} ${question}`, passages, limit);
}
/** Passages spread over the whole document, for a summary: the beginning counts most. */
export function overview(passages, room = 9000) {
  const chosen = new Set();
  let used = 0;
  const take = index => { if (index < passages.length && !chosen.has(index) && used + passages[index].text.length <= room) { chosen.add(index); used += passages[index].text.length; } };
  for (let index = 0; index < 4; index++) take(index);
  const step = Math.max(1, passages.length / 10);
  for (let at = 4; at < passages.length; at += step) take(Math.floor(at));
  return [...chosen].sort((a, b) => a - b).map(index => passages[index]);
}

/** DMX modes a manual names: [{channels, page}], the smallest first. */
export function modesIn(pages) {
  const found = new Map();
  pages.forEach((page, index) => {
    const lines = page.split("\n").map(plain);
    for (const [at, text] of lines.entries()) {
      for (const hit of text.matchAll(/(?<![\d.,/])(\d{1,3})[ -]?(?:dmx[ -]?)?(kanale?n?|channels?|ch)(?:[ -]?(modus|mode|betrieb))?(?![a-z0-9])/g)) {
        const channels = Number(hit[1]), sure = hit[3] || /modus|modi|modes?|personality|betriebsart|dmx/.test(`${lines[at - 1] ?? ""} ${text}`);
        if (channels > 0 && channels <= 200 && sure && !found.has(channels)) found.set(channels, {channels, page: index + 1});
      }
    }
  });
  return [...found.values()].sort((a, b) => a.channels - b.channels).slice(0, 12);
}
const canonical = text => plain(text).replace(/[^a-z0-9]/g, "");
/** What a manual is about: DMX modes, profiles of the library and fixtures of the project with that model. */
export function aboutDocument({name, pages}, {profiles = [], fixtures = []} = {}) {
  const front = `${name.replace(/\.[a-z]+$/i, "").replace(/[_-]+/g, " ")}\n${pages.slice(0, 3).join("\n").slice(0, 6000)}`, all = canonical(front), modes = modesIn(pages);
  const own = fixtures.filter(({model}) => canonical(model).length > 3 && /\d/.test(model) && all.includes(canonical(model)));
  return {modes, profiles: matchProfiles(front, profiles, 3).map(({profile}) => profile), fixtures: own,
    // A mode of the patch that the manual does not name is worth a look.
    odd: modes.length ? own.filter(({channels}) => !modes.some(mode => mode.channels === channels)) : []};
}
