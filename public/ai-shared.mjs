// What the AI helper learned, shared through the cloud of the organisation: joining two lists and the place it has in
// the online plan document. Pure functions for the app, the local service and the web pages.
import {plain} from "./ai-words.mjs";

export const mostLearned = 300;
const mostGone = 600, kinds = new Set(["meaning", "fact", "good"]);
const clean = (value, limit) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
const validId = id => typeof id === "string" && /^[A-Za-z0-9-]{1,40}$/.test(id);
/** One entry as it is stored, or null. The wish for short or long answers is personal and is never shared. */
export function sharedItem(item) {
  if (!item || !kinds.has(item.kind) || !validId(item.id)) return null;
  const entry = {id: item.id, kind: item.kind, question: clean(item.question, 500), text: String(item.text ?? "").trim().slice(0, item.kind === "good" ? 900 : 500), scope: clean(item.scope, 200), at: Number(item.at) || 0};
  return entry.question && entry.text ? entry : null;
}
const topic = item => JSON.stringify([item.kind, item.scope, plain(item.question).replace(/[?!.,;:]+/g, "").trim()]);
/** Joins {items, gone}: what one side deleted stays deleted, and the newest answer to the same question counts. */
export function mergeLearned(...sides) {
  const gone = new Map(), items = new Map();
  for (const side of sides) for (const entry of Array.isArray(side?.gone) ? side.gone : []) if (validId(entry?.id)) gone.set(entry.id, Math.max(gone.get(entry.id) ?? 0, Number(entry.at) || 0));
  for (const side of sides) for (const given of Array.isArray(side?.items) ? side.items : []) {
    const item = sharedItem(given);
    if (!item || gone.has(item.id)) continue;
    const key = topic(item), other = items.get(key);
    if (!other || item.at > other.at || item.at === other.at && item.id > other.id) items.set(key, item);
  }
  return {items: [...items.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(-mostLearned),
    gone: [...gone].map(([id, at]) => ({id, at})).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).slice(-mostGone)};
}
export const sameLearned = (a, b) => JSON.stringify([a?.items ?? [], a?.gone ?? []]) === JSON.stringify([b?.items ?? [], b?.gone ?? []]);
/**
 * The learned list lies in the document of the online plan (ai: {items, gone, revision, since}). revision: made by a
 * change of this list; since: the last revision of the plan itself. So a plan opened before is not out of date.
 */
export const planUpToDate = (content, current, revision) => revision === current || content?.ai?.revision === current && Number.isInteger(revision) && revision >= content.ai.since && revision < current;
export const withLearned = (content, current, learned) => ({...content, ai: {items: learned.items, gone: learned.gone, revision: current + 1, since: content?.ai?.revision === current && current > 0 ? content.ai.since : current}});
