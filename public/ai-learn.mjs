// What the AI helper learns from feedback. The language model itself is not trained: corrections are kept on this
// computer, after signing in also in the cloud of the organisation, and used again for the same or a similar question. Everything can be looked at and deleted in the settings.
import {plain, withDigits} from "./ai-words.mjs";
import {mergeLearned, sameLearned, sharedItem} from "./ai-shared.mjs";

export const learnKey = "pgb-light-ai-learned";
const most = 300, kinds = new Set(["meaning", "fact", "style", "good"]), styles = new Set(["short", "long"]);
const filler = new Set("ich du er sie es wir man der die das den dem des ein eine einen einem einer und oder bitte mal doch the a an and or please is are ist sind zu to".split(" "));
const stem = word => word.length > 4 ? word.replace(/(?:ern|en|er|es|em|e|n|s)$/, "") : word;
const keysOf = text => new Set(withDigits(plain(text)).split(/[^a-z0-9%#]+/).filter(word => word && !filler.has(word)).map(stem));
const numbers = text => (withDigits(plain(text)).match(/\d+/g) ?? []).sort().join();
/** 0 … 1: how much two sentences have in common. */
export function alike(first, second) {
  if (plain(first) === plain(second)) return 1;
  const a = keysOf(first), b = keysOf(second), shared = [...a].filter(word => b.has(word)).length;
  // "PAR 5" and "PAR 6" are different things, however similar the rest is.
  return !a.size || !b.size || numbers(first) !== numbers(second) ? 0 : shared / (a.size + b.size - shared);
}
const clean = (value, limit) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
function normal(item) {
  if (!item || !kinds.has(item.kind) || typeof item.id !== "string") return null;
  const entry = {id: item.id.slice(0, 40), kind: item.kind, question: clean(item.question, 500), text: String(item.text ?? "").trim().slice(0, item.kind === "good" ? 900 : 500), scope: clean(item.scope, 200), at: Number(item.at) || 0};
  return entry.kind === "style" ? styles.has(entry.text) ? entry : null : entry.question && entry.text ? entry : null;
}

/** store: {read() → string or null, write(string)}; it may fail, then what was learned lasts until the program ends. */
export function createLearning(store, {now = Date.now, newId = () => crypto.randomUUID()} = {}) {
  let on = true, cloud = true, items = [], gone = [];
  try { const saved = JSON.parse(store.read() ?? "null"); on = saved?.on !== false; cloud = saved?.cloud !== false; gone = Array.isArray(saved?.gone) ? saved.gone : []; items = (Array.isArray(saved?.items) ? saved.items : []).map(normal).filter(Boolean).slice(-most); } catch { /* Starts empty. */ }
  const listeners = new Set(), save = () => { try { store.write(JSON.stringify({on, cloud, items, gone})); } catch { /* Lasts until the program ends. */ } for (const run of listeners) run(); };
  const forget = list => { gone = mergeLearned({gone}, {gone: list.filter(({kind}) => kind !== "style").map(({id}) => ({id, at: now()}))}).gone; };
  const best = (question, kind, scope, least) => items.filter(item => item.kind === kind && (scope === null || item.scope === scope)).map(item => ({item, score: alike(question, item.question)})).filter(({score}) => score >= least).sort((a, b) => b.score - a.score || b.item.at - a.item.at).map(({item}) => item);
  return {
    get on() { return on; }, set on(next) { on = Boolean(next); save(); },
    /** Shared with the organisation after signing in. */
    get cloud() { return cloud; }, set cloud(next) { cloud = Boolean(next); save(); },
    items: () => structuredClone(items).reverse(),
    /** For the cloud: everything but the personal wish for the length of answers. */
    shared: () => ({items: items.map(sharedItem).filter(Boolean), gone: structuredClone(gone)}),
    /** Takes over the list of the organisation; what was learned here meanwhile stays. Returns whether something changed. */
    join(other) {
      const mine = this.shared(), merged = mergeLearned(mine, other);
      if (sameLearned(mergeLearned(mine), merged) && merged.items.length === mine.items.length) return false;
      items = [...items.filter(({kind}) => kind === "style"), ...merged.items];
      gone = merged.gone;
      save();
      return true;
    },
    /** The same question replaces what was learned before; one wish for the length counts. */
    add(item) {
      const entry = normal({...item, id: newId(), at: now()});
      if (!on || !entry) return null;
      items = items.filter(other => entry.kind === "style" ? other.kind !== "style" : !(other.kind === entry.kind && other.scope === entry.scope && plain(other.question) === plain(entry.question)));
      items = [...items, entry].slice(-most);
      save();
      return entry;
    },
    remove(id) { forget(items.filter(item => item.id === id)); items = items.filter(item => item.id !== id); save(); },
    clear() { forget(items); items = []; save(); },
    /** What the person meant by this sentence the last time, or null. */
    meaning: sentence => on ? best(sentence, "meaning", null, .85)[0]?.text ?? null : null,
    /** For the language model: corrections and one good answer to similar questions about the same project or file. */
    forQuestion(question, scope) {
      if (!on) return [];
      return [...best(question, "fact", scope, .45).slice(0, 3), ...best(question, "good", scope, .6).slice(0, 1)].map(({kind, question: asked, text}) => ({kind, question: asked, text}));
    },
    /** Sentences the person explained before, as examples for understanding a new one that is a little alike. */
    examples: sentence => on ? best(sentence, "meaning", null, .2).slice(0, 4).map(({question, text}) => ({question, text})) : [],
    get style() { return on ? items.find(({kind}) => kind === "style")?.text ?? "" : ""; },
    onChange(run) { listeners.add(run); }
  };
}
