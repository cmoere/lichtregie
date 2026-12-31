// Reads the order of a service (pasted text, PDF, photo) and proposes one scene per item.
import {keywordDraft, moodOf} from "./scene-draft.mjs";

export const orderKinds = Object.freeze({einlass: "Einlass", begruessung: "Begrüßung", lied: "Lied / Musik", gebet: "Gebet", lesung: "Lesung", predigt: "Predigt",
  abendmahl: "Abendmahl", video: "Video", ansage: "Ansagen", segen: "Segen", auszug: "Auszug", sonstiges: "Sonstiges"});
const english = {einlass: "Doors open", begruessung: "Welcome", lied: "Song / music", gebet: "Prayer", lesung: "Reading", predigt: "Sermon",
  abendmahl: "Communion", video: "Video", ansage: "Announcements", segen: "Blessing", auszug: "Closing", sonstiges: "Other"};
/** Labels kept out of the global dictionary: the same words are often names of the user's scenes. */
export const orderKindNames = language => language === "en" ? english : orderKinds;
export const orderLimit = 32;

const time = /^\s*(?:ca\.?\s*)?\d{1,2}[:.]\d{2}(?:\s*uhr)?(?:\s*[-–]\s*\d{1,2}[:.]\d{2}(?:\s*uhr)?)?\s*[-–:|]?\s*/i;
const bullet = /^\s*(?:\(?\d{1,2}[.)]\s+|[-–•*▪◦]\s+)/;
const heading = /^(?:gottesdienst|ablauf|ablaufplan|programm|datum|uhrzeit|zeit|was|wer|leitung|technik|thema)\b/i;

/** Items of the text in order: [{title, kind}]. */
export function parseOrder(text) {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n").map(line => line.trim()).filter(Boolean).slice(0, 400);
  const read = lines.map(line => {
    const timed = time.test(line);
    let rest = line.replace(time, "");
    const listed = bullet.test(rest);
    rest = rest.replace(bullet, "").replace(time, "");
    // Table columns: the first one is the item, the rest is who and what.
    const title = rest.split(/\t|\s{3,}|\s\|\s/)[0].replace(/\s*\(\s*\d+\s*min\.?\s*\)\s*$/i, "").replace(/\s+/g, " ").trim();
    return {title, kind: moodOf(rest), marked: timed || listed, letters: (title.match(/\p{L}/gu) ?? []).length};
  }).filter(item => item.letters >= 3 && !(heading.test(item.title) && !item.kind));
  // With times or numbers only those lines are items; loose text needs a known word.
  const structured = read.filter(item => item.marked).length >= 3;
  return cleanItems(read.filter(item => structured ? item.marked : item.kind && item.title.length <= 60));
}

/** Validates items from the parser or the AI and shortens names to what a scene may have. */
export function cleanItems(items) {
  const used = new Map();
  return (Array.isArray(items) ? items : []).flatMap(item => {
    const title = typeof item?.title === "string" ? item.title.replace(/\s+/g, " ").trim().slice(0, 28).trim() : "";
    if (!title) return [];
    const count = (used.get(title.toLowerCase()) ?? 0) + 1;
    used.set(title.toLowerCase(), count);
    return [{title: count > 1 ? `${title} ${count}` : title, kind: Object.hasOwn(orderKinds, item.kind) ? item.kind : moodOf(title) ?? "sonstiges"}];
  }).slice(0, orderLimit);
}

/** Adds the source of each scene: an existing scene of the same kind or a new draft. */
export function planScenes(items, cues, rig) {
  return items.map(item => {
    const exact = cues.findIndex(cue => cue.name.toLowerCase() === item.title.toLowerCase());
    const similar = exact >= 0 ? exact : item.kind === "sonstiges" ? -1 : cues.findIndex(cue => moodOf(cue.name) === item.kind);
    return {...item, cue: similar >= 0 ? similar : null, draft: keywordDraft(item.title, rig, {name: item.title, kind: item.kind})};
  });
}

export function orderDraftText(text,docs=[]) {
  if (!/^(?:plane|bereite|erstelle|erstelle mir|erstellt|mache?|entwirf|create|plan|prepare|draft)\b/i.test(text.trim()) ||
      !/\b(?:gottesdienst|gottesdienstablauf|ablauf|ablaufplan|szenenliste|service order|order of service|church service|cue list)\b/i.test(text)) return null;
  const inline=text.split("\n").slice(1).join("\n");
  return [inline,...docs.flatMap(file=>file.pages ?? [])].join("\n").trim();
}
