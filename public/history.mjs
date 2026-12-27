// "Verlauf": every change and everything else that happened in PGB Light, with who did it, for 180 days.
// The list lies on disk (lib/change-history.cjs); entries wait here until the server has taken them.
import {historyTime} from "./change-log.mjs";
import {localize, uiLocale} from "./i18n.mjs";
import {userName} from "./print-stand.mjs";

const oldKey = "pgb-light-history", queueKey = "pgb-light-history-queue";
const levels = {change: "Änderung", info: "Information", warning: "Warnung", error: "Fehler", print: "Druck"};
const listeners = new Set();
let send = null, queue = null, recent = [], timer = 0, sending = false;

const stored = key => { try { const list = JSON.parse(globalThis.localStorage?.getItem(key) ?? "[]"); return Array.isArray(list) ? list.filter(entry => entry && typeof entry.message === "string" && entry.at) : []; } catch { return []; } };
const waiting = () => queue ??= stored(queueKey);
function keepQueue() {
  try { if (queue.length) globalThis.localStorage?.setItem(queueKey, JSON.stringify(queue.slice(-2000))); else globalThis.localStorage?.removeItem(queueKey); } catch { /* Storage full: the entries still wait in this window. */ }
}
function later(wait = 800) { if (!timer) { timer = setTimeout(() => { timer = 0; void flushHistory(); }, wait); timer.unref?.(); } }

/** Hands waiting entries to the server. */
export async function flushHistory() {
  if (!send || sending || !waiting().length) return;
  sending = true;
  const part = queue.slice(0, 1000).map(entry => ({...entry}));
  try {
    await send("add", {entries: part});
    const done = new Map(part.map(entry => [entry.id, entry.count ?? 1]));
    queue = queue.filter(entry => !done.has(entry.id) || (entry.count ?? 1) > done.get(entry.id));
    keepQueue();
    for (const listener of listeners) listener();
    if (queue.length) later();
  } catch { later(10000); }
  finally { sending = false; }
}
/** request(action, body) → /change-history. The list of older versions of PGB Light moves there once. */
export async function connectHistory(request) {
  send = request;
  const old = stored(oldKey).slice(0, 5000);
  try {
    if (old.length) await send("add", {entries: old});
    globalThis.localStorage?.removeItem(oldKey);
  } catch { /* Tried again at the next start. */ }
  await flushHistory();
  try { recent = [...waiting()].reverse().concat((await send("list", {limit: 2000})).entries); } catch { /* Only for printing without a filter. */ }
}

/** Adds one entry. Repeats of the same message within 5 s are merged. changes: [{label, from, to}]. */
export function recordHistory(message, {level = "info", area = "", project = "", changes = [], source = "app", who = userName(), id, at = Date.now()} = {}) {
  const text = String(message ?? "").trim().slice(0, 500), list = waiting();
  if (!text) return null;
  const last = recent[0];
  if (!id && !changes.length && last?.message === text && !last.changes?.length && at - last.at < 5000) {
    last.count = (last.count ?? 1) + 1;
    if (!list.includes(last)) list.push(last);
  } else {
    const entry = {id: id ?? `${at.toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`, at, who, source, level: Object.hasOwn(levels, level) ? level : "info", area: String(area).slice(0, 60), project: String(project).slice(0, 120), message: text, changes, count: 1};
    recent.unshift(entry);
    if (recent.length > 2000) recent.length = 2000;
    list.push(entry);
  }
  keepQueue();
  later();
  return recent[0];
}
/** Entries from the online plan (changed on the web or by another computer); known ones are not doubled. */
export function importHistory(entries) {
  const known = new Set([...waiting(), ...recent].map(entry => entry.id)), fresh = (entries ?? []).filter(entry => !known.has(entry.id) && entry.at > Date.now() - historyTime);
  waiting().push(...fresh.map(entry => ({...entry, level: "change", project: "", area: entry.area || "Online-Plan"})));
  if (fresh.length) { keepQueue(); later(0); }
  return fresh.length;
}
export function onHistory(listener) { listeners.add(listener); return () => listeners.delete(listener); }
/** The newest entries, for printing without a selection. */
export const historyEntries = () => [...recent];
export const historyLevelName = level => levels[level] ?? level;

const dateTime = new Intl.DateTimeFormat(uiLocale, {dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Berlin"});
export const formatHistoryTime = at => dateTime.format(new Date(at));
const partText = text => String(text).split(" › ").map(part => localize(part)).join(" › ");
/** "Position: 1 / 2 m → 3 / 2 m" */
export const changeText = ({label, from, to}) => from === undefined && to === undefined ? partText(label) : `${partText(label)}: ${from ? `${localize(from)} → ` : ""}${localize(to)}`;

export function historyCsv(list) {
  const cell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return "﻿" + [["Zeitpunkt", "Person", "Bereich", "Projekt", "Art", "Eintrag", "Vorher und nachher", "Wo", "Anzahl"].map(cell).join(";"),
    ...list.map(entry => [formatHistoryTime(entry.at), entry.who, entry.area, entry.project, historyLevelName(entry.level),
      entry.message, (entry.changes ?? []).map(changeText).join("\n"), entry.source === "web" ? "Web" : "PGB Light", entry.count ?? 1].map(cell).join(";"))].join("\r\n");
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
const plain = (tag, text, className) => { const node = element(tag, text, className); node.dataset.localized = ""; return node; };

/** One table row; the first three changes are visible, the rest folds out. */
export function historyRow(entry) {
  const row = element("tr"), time = element("time", formatHistoryTime(entry.at)), timeCell = element("td"), what = element("td"), changes = entry.changes ?? [];
  row.dataset.level = entry.level ?? "change";
  time.dateTime = new Date(entry.at).toISOString();
  timeCell.append(time);
  what.append(element("span", entry.message + (entry.count > 1 ? ` (${entry.count}×)` : "")));
  const lines = list => { const box = element("ul", "", "pgb-history-changes"); box.append(...list.map(change => plain("li", changeText(change)))); return box; };
  if (changes.length) what.append(lines(changes.slice(0, 3)));
  if (changes.length > 3) { const more = element("details"); more.append(element("summary", `${changes.length - 3} weitere Angaben`), lines(changes.slice(3))); what.append(more); }
  const place = element("td", entry.area ? localize(entry.area) : "–");
  place.dataset.localized = "";
  if (entry.source === "web") place.append(" · Web");
  row.append(timeCell, plain("td", entry.who || "–"), place, what);
  return row;
}

/**
 * The page: search, filters, export, print, and earlier versions of the projects.
 * openVersion({name, at, project}) opens one as a copy.
 */
export function mountHistory(host, {onPrint, onNotice = () => {}, openVersion = null} = {}) {
  const filters = {query: "", level: "change", area: "", who: "", from: "", to: ""}, page = 200;
  let shown = 0, serial = 0;
  const bar = element("div", "", "pgb-history-bar"), select = name => { const node = element("select"); node.setAttribute("aria-label", name); return node; };
  const search = Object.assign(element("input"), {type: "search", placeholder: "Verlauf durchsuchen …"});
  search.setAttribute("aria-label", "Verlauf durchsuchen");
  const level = select("Art"), area = select("Bereich"), who = select("Person");
  level.append(new Option("Nur Änderungen", "change"), new Option("Alles", ""), ...Object.entries(levels).filter(([id]) => id !== "change").map(([id, name]) => new Option(name, id)));
  const date = name => { const node = Object.assign(element("input"), {type: "date"}); node.setAttribute("aria-label", name); return node; }, from = date("Von"), to = date("Bis");
  const button = (text, run) => { const node = element("button", text); node.type = "button"; node.addEventListener("click", run); return node; };
  bar.append(search, level, area, who, from, to, button("Als Tabelle (CSV) speichern", () => void everything().then(list => {
    const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(new Blob([historyCsv(list)], {type: "text/csv;charset=utf-8"})), download: `PGB-Light-Verlauf-${new Date().toISOString().slice(0, 10)}.csv`});
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    onNotice("Verlauf als Tabelle gespeichert.");
  }).catch(failed)), button("Drucken", () => void everything().then(list => onPrint?.(list)).catch(failed)));
  const summary = element("p", "", "pgb-history-summary"), table = element("table", "", "pgb-history-table"), head = element("thead"), headRow = element("tr"), body = element("tbody");
  summary.setAttribute("role", "status");
  for (const label of ["Zeitpunkt", "Person", "Bereich", "Was wurde geändert"]) headRow.append(element("th", label));
  head.append(headRow);
  table.append(head, body);
  const more = button("Ältere anzeigen", () => void load(true));
  const versions = element("details", "", "pgb-history-versions"), versionBody = element("div");
  versions.append(element("summary", "Frühere Stände der Projekte"), versionBody);
  versions.addEventListener("toggle", () => { if (versions.open) void loadVersions(); });
  host.replaceChildren(...(openVersion ? [versions] : []), bar, summary, table, more);

  const failed = error => { summary.textContent = error.message; };
  const wanted = () => ({query: filters.query, level: filters.level, area: filters.area, who: filters.who, from: filters.from ? Date.parse(`${filters.from}T00:00:00`) : null, to: filters.to ? Date.parse(`${filters.to}T23:59:59.999`) : null});
  async function everything() { await flushHistory(); return (await send("list", {...wanted(), limit: 20000})).entries; }
  function fill(node, first, list) {
    const chosen = node.value;
    node.replaceChildren(new Option(first, ""), ...list.map(name => { const option = new Option(name, name); if (node === who) option.dataset.localized = ""; return option; }));
    node.value = list.includes(chosen) ? chosen : "";
  }
  async function load(further = false) {
    if (!send) return;
    const mine = ++serial;
    try {
      const answer = await send("list", {...wanted(), limit: page, offset: further ? shown : 0});
      if (mine !== serial) return;
      if (!further) { body.replaceChildren(); shown = 0; fill(area, "Alle Bereiche", answer.areas); fill(who, "Alle Personen", answer.people); }
      body.append(...answer.entries.map(historyRow));
      shown += answer.entries.length;
      more.hidden = shown >= answer.total;
      summary.textContent = answer.total === answer.all && answer.total === 1 ? "1 Eintrag aus den letzten 180 Tagen" : answer.total === answer.all ? `${answer.total} Einträge aus den letzten 180 Tagen` : `${answer.total} von ${answer.all} Einträgen aus den letzten 180 Tagen`;
      if (!shown) {
        const row = element("tr"), cell = element("td", answer.all ? "Keine Einträge passen zum Filter." : "Noch keine Einträge. Hier erscheint alles, was du in PGB Light änderst.");
        cell.colSpan = 4;
        row.append(cell);
        body.append(row);
      }
    } catch (error) { if (mine === serial) failed(error); }
  }
  async function loadVersions(project = "") {
    try {
      const {versions: list, projects} = await send("versions", {project}), choose = select("Projekt"), rows = element("ul", "", "pgb-version-list");
      choose.append(new Option("Alle Projekte", ""), ...projects.map(item => { const option = new Option(item.name, item.project, false, item.project === project); option.dataset.localized = ""; return option; }));
      choose.addEventListener("change", () => void loadVersions(choose.value));
      rows.append(...list.map(item => {
        const line = element("li"), open = button("Als Kopie öffnen", async () => { open.disabled = true; try { await openVersion(await send("version", {id: item.id})); } catch (error) { failed(error); } finally { open.disabled = false; } });
        line.append(plain("b", formatHistoryTime(item.at)), plain("span", [item.name, `${item.fixtures} ${localize("Geräte")}`, item.who].filter(Boolean).join(" · ")), open);
        return line;
      }));
      versionBody.replaceChildren(element("p", "Jeder Stand öffnet sich als neues Projekt, dein jetziges Projekt bleibt unverändert. Aus der letzten Woche gibt es einen Stand alle paar Minuten, danach einen je Stunde und nach einem Monat einen je Tag.", "lp-caption"), choose,
        list.length ? rows : element("p", "Noch kein früherer Stand. Der erste entsteht mit deiner nächsten Änderung.", "lp-caption"));
    } catch (error) { failed(error); }
  }
  let typing = 0;
  search.addEventListener("input", () => { filters.query = search.value; clearTimeout(typing); typing = setTimeout(load, 200); });
  for (const [node, name] of [[level, "level"], [area, "area"], [who, "who"], [from, "from"], [to, "to"]]) node.addEventListener("change", () => { filters[name] = node.value; void load(); });
  const off = onHistory(() => { if (host.isConnected && !host.closest("[hidden]") && shown <= page && !body.querySelector("details[open]")) void load(); });
  const refresh = () => { void flushHistory().then(() => load()); if (versions.open) void loadVersions(); };
  refresh();
  return {refresh, dispose: off};
}
