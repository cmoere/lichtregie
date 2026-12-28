// When the AI helper needs the internet and what it would look for. Pure; the asking itself happens in the helper.
import {plain} from "./ai-words.mjs";

const address = /(?:https?:\/\/[^\s<>"“”„]+|(?<![@\p{L}\p{N}._-])(?:[a-z0-9-]+\.)+(?:de|com|org|net|eu|info|io|at|ch|uk|tv|app|dev|shop|berlin|nrw)(?:\/[^\s<>"“”„]*)?(?![\p{L}\p{N}_@-]))/iu;
const online = [/\b(?:such|schau|guck|kuck|find|sieh|seh|les|lies|frag|recherch)\w*\b.*\b(?:internet|online|web|wikipedia|google|im netz)\b/, /\b(?:im|aus dem|uber das) (?:internet|netz)\b/, /\b(?:google|googel|googl|recherchier)\w*\b/,
  /\b(?:online|internet|wikipedia)\b.*\b(?:such|schau|guck|kuck|find|nachseh|nachles|recherch)\w*\b/, /\b(?:search|look|find|check|browse)\b.*\b(?:web|internet|online|wikipedia)\b/, /\bon the (?:web|internet)\b/];
// Nothing in a project or in the manual knows these.
const outside = /\b(?:kostet|kosten|preis|preise|preiswert|teuer|billig\w*|lieferbar|kaufen|kaufe|wetter|nachrichten|costs?|price|prices|buy|weather)\b/;
// Parts of the program with "Online" or "Web" in their name are no wish for a search.
const own = /\b(?:online ?-?plan|webseiten von pgb|im web (?:bearbeiten|offnen|planen)|web ?-?plan|szenenplan)\b/;

/** What a sentence wants from the internet: {url, question}, {query} or null. */
export function webWish(text) {
  const link = address.exec(text)?.[0]?.replace(/[.,;:!?)]+$/, "");
  if (link) return {url: link, question: text.replace(link, " ").replace(/\s+/g, " ").trim()};
  const words = plain(text).replace(/ä/g, "a");
  if (own.test(words) || !outside.test(words) && !online.some(rule => rule.test(words))) return null;
  const query = searchWords(text);
  return query ? {query} : null;
}
const nouns = [[/^(?:kostet|kosten)$/i, "Preis"], [/^costs?$/i, "price"], [/^(?:schwer|wiegt)$/i, "Gewicht"], [/^(?:heavy|weighs?)$/i, "weight"]];
const filler = new Set("bitte mal kannst kannste könntest du mir mich ich wir uns doch noch eben kurz schnell such suche suchen sucht nach schau schaue schauen guck gucke gucken kuck sieh sehen find finde finden heraus raus herausfinden recherchiere recherchier recherchieren google googel googeln googele lies lese frag im in dem aus internet online web netz wikipedia ob und oder was wer wie wo wann warum welche welcher welches viel viele ist sind war bedeutet heißt eigentlich ein eine einen einem einer der die das den des zu zum zur über von für es gibt please can could you me search look up find check browse the on internet for about what who how when where why which much many is are does mean a an".split(" "));
/** Search words of a sentence: without question words and politeness; quoted parts and model names stay whole. */
export function searchWords(text) {
  const parts = String(text).match(/„[^“]+“|"[^"]+"|[\p{L}\p{N}][\p{L}\p{N}.+/&'-]*/gu) ?? [];
  const kept = parts.map(part => part.replace(/[„“"]/g, "").replace(/[.'-]+$/, "")).filter(part => part && !filler.has(part.toLowerCase()));
  // "Wie schwer ist X" is looked up as "X Gewicht".
  for (const [asked, noun] of nouns) { const at = kept.findIndex(part => asked.test(part)); if (at >= 0 && kept.length > 1) { kept.splice(at, 1); kept.push(noun); } }
  return kept.slice(0, 10).join(" ").slice(0, 120);
}
/** The language model says that it needs the internet: "INTERNET: Suchwörter". */
export function webRequest(answer) {
  const words = /^[\s*_`"„]*INTERNET\s*:[\s*_`"„]*([^\n]{2,160})/i.exec(answer)?.[1]?.replace(/[*_`"“]+\s*$/, "").trim();
  return words ? searchWords(words) || null : null;
}
/** While an answer is being written: whether it could still become such a line. */
export const maybeRequest = written => { const start = written.replace(/^[\s*_`"„]+/, "").toUpperCase(); return "INTERNET:".startsWith(start.slice(0, 9)); };
/** The same search in the browser of the person. */
export const browserSearch = query => `https://duckduckgo.com/?${new URLSearchParams({q: query})}`;
