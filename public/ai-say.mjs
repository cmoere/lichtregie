// Finished sentences of the AI helper in the language of the app, and the search in the manual.
import {exactText, localize, uiLanguage} from "./i18n.mjs";
import {plain} from "./ai-words.mjs";

/** Where a new sentence begins; names in quotation marks are never cut. */
function sentences(text) {
  const parts = [];
  let start = 0, quoted = false;
  for (let at = 0; at < text.length; at++) {
    if (text[at] === "„") quoted = true;
    else if ("“”".includes(text[at])) quoted = false;
    else if (!quoted && /[.?!:]/.test(text[at]) && /^\s+[A-ZÄÖÜ„]/.test(text.slice(at + 1)) && !/\b(?:z|d|u|B|h|ca|Nr|Dr|St)$/.test(text.slice(start, at))) { parts.push(text.slice(start, at + 1)); start = at + 1; }
  }
  parts.push(text.slice(start));
  return parts;
}
/** Translates sentence by sentence and, in details, part by part ("PAR · Universum 1 · Adresse 5"). */
export function inWords(text, translate = localize, language = uiLanguage, exact = exactText) {
  if (language !== "en" || !text) return text;
  const point = words => words.replace(/(\d),(\d)/g, "$1.$2"), whole = exact(text);
  if (whole) return point(whole);
  return point(text.split(" · ").map(part => sentences(part).map(piece => { const [, before, core] = /^(\s*)([\s\S]*)$/.exec(piece); return before + translate(core); }).join("")).join(" · "));
}

const filler = new Set("ich du er sie es wir man der die das den dem des ein eine einen einem einer und oder aber wie wo was wer wann warum kann kannst muss soll will mir mich mit von zu zum zur im in am an auf fur bei ist sind wird werden nicht noch auch denn dann hier da so the a an and or how where what who when why can do does i you we to of for with on in at is are be it my me please bitte geht machen mache legen lege anlegen".split(" "));
const stem = word => word.replace(/(?:ungen|ung|en|ern|er|es|e|n|s)$/, "");
const wordsOf = text => plain(text).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !filler.has(word)).map(stem);
/** Sections of the manual that fit a question best: [{chapter, chapterTitle, title, text, score}]. */
export function manualHits(question, manual, limit = 3) {
  const wanted = [...new Set(wordsOf(question))];
  if (!wanted.length || !manual) return [];
  const all = manual.chapters.flatMap(chapter => chapter.sections.map(([title, ...text]) => ({chapter: chapter.id, chapterTitle: chapter.title, title, text: text.filter(part => typeof part === "string").join(" "), parts: text.filter(part => typeof part === "string"), key: new Set(wordsOf(`${chapter.title} ${chapter.keywords ?? ""} ${title}`)), head: new Set(wordsOf(title))})));
  const bodies = all.map(part => new Set(wordsOf(part.text))), weight = word => Math.log(1 + all.length / (1 + bodies.filter((body, index) => body.has(word) || all[index].key.has(word)).length));
  const weights = wanted.map(weight), most = weights.reduce((sum, value) => sum + value, 0);
  return all.map((part, index) => ({...part, score: wanted.reduce((sum, word, at) => sum + weights[at] * ((bodies[index].has(word) ? 1 : 0) + (part.key.has(word) ? 1 : 0) + (part.head.has(word) ? 1.5 : 0)), 0) / most}))
    .filter(part => part.score >= .9).sort((a, b) => b.score - a.score).slice(0, limit).map(({key: _key, head: _head, ...part}) => part);
}
