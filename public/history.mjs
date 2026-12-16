// "Verlauf": a permanent list of everything that happened in PGB Light on this computer
// (saved scenes, DMX on/off, imports, prints, room changes, errors …), with who did it.
import {userName} from "./print-stand.mjs";
import {uiLocale} from "./i18n.mjs";

const key = "pgb-light-history";
const limit = 5000;
const levels = {info: "Information", warning: "Warnung", error: "Fehler", change: "Änderung", print: "Druck"};
let entries = null;
let saveTimer = null;
const listeners = new Set();

function load() {
  if (entries) return entries;
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(key) ?? "[]");
    entries = Array.isArray(parsed) ? parsed.filter(entry => entry && typeof entry.message === "string" && entry.at) : [];
  } catch { entries = []; }
  return entries;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { globalThis.localStorage?.setItem(key, JSON.stringify(entries.slice(0, limit))); }
    catch { entries.splice(Math.floor(entries.length / 2)); try { globalThis.localStorage?.setItem(key, JSON.stringify(entries)); } catch {} }
  }, 300);
}

/** Adds one entry. Repeats of the same message within 5 s are merged. */
export function recordHistory(message, {level = "info", area = "", project = ""} = {}) {
  const text = String(message ?? "").trim().slice(0, 500);
  if (!text) return null;
  const list = load();
  const now = Date.now();
  const last = list[0];
  if (last && last.message === text && now - Date.parse(last.at) < 5000) { last.count = (last.count ?? 1) + 1; save(); return last; }
  const entry = {id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at: new Date(now).toISOString(),
    who: userName(), level: Object.hasOwn(levels, level) ? level : "info", area: String(area).slice(0, 60),
    project: String(project).slice(0, 120), message: text};
  list.unshift(entry);
  if (list.length > limit) list.length = limit;
  save();
  for (const listener of listeners) listener(entry);
  return entry;
}

export function historyEntries() { return [...load()]; }
export function clearHistory() { entries = []; save(); for (const listener of listeners) listener(null); }
export function onHistory(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export const historyLevelName = level => levels[level] ?? level;

const dateTime = new Intl.DateTimeFormat(uiLocale, {dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Berlin"});
export const formatHistoryTime = at => dateTime.format(new Date(at));

export function filterHistory(list, {query = "", level = "", area = "", from = "", to = ""} = {}) {
  const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  const start = from ? Date.parse(from + "T00:00:00") : -Infinity;
  const end = to ? Date.parse(to + "T23:59:59.999") : Infinity;
  return list.filter(entry => {
    const time = Date.parse(entry.at);
    if (time < start || time > end) return false;
    if (level && entry.level !== level) return false;
    if (area && entry.area !== area) return false;
    const haystack = `${entry.message} ${entry.who} ${entry.area} ${entry.project}`.toLowerCase();
    return words.every(word => haystack.includes(word));
  });
}

export function historyCsv(list) {
  const cell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return "﻿" + [["Zeitpunkt", "Person", "Bereich", "Projekt", "Art", "Eintrag", "Anzahl"].map(cell).join(";"),
    ...list.map(entry => [formatHistoryTime(entry.at), entry.who, entry.area, entry.project, historyLevelName(entry.level),
      entry.message, entry.count ?? 1].map(cell).join(";"))].join("\r\n");
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** The "Verlauf" page: search, filters, export, print, clear. */
export function mountHistory(host, {onPrint, onNotice = () => {}} = {}) {
  const filters = {query: "", level: "", area: "", from: "", to: ""};
  const bar = element("div", "", "pgb-history-bar");
  const search = Object.assign(element("input"), {type: "search", placeholder: "Verlauf durchsuchen …"});
  search.setAttribute("aria-label", "Verlauf durchsuchen");
  const level = element("select");
  level.setAttribute("aria-label", "Art");
  level.append(new Option("Alle Arten", ""), ...Object.entries(levels).map(([id, name]) => new Option(name, id)));
  const area = element("select");
  area.setAttribute("aria-label", "Bereich");
  const from = Object.assign(element("input"), {type: "date"});
  from.setAttribute("aria-label", "Von");
  const to = Object.assign(element("input"), {type: "date"});
  to.setAttribute("aria-label", "Bis");
  const exportButton = element("button", "Als Tabelle (CSV) speichern");
  const printButton = element("button", "Drucken");
  const clearButton = element("button", "Verlauf leeren");
  for (const button of [exportButton, printButton, clearButton]) button.type = "button";
  bar.append(search, level, area, from, to, exportButton, printButton, clearButton);
  const summary = element("p", "", "pgb-history-summary");
  const table = element("table", "", "pgb-history-table");
  const head = element("thead");
  const headRow = element("tr");
  for (const label of ["Zeitpunkt", "Person", "Bereich", "Art", "Eintrag"]) headRow.append(element("th", label));
  head.append(headRow);
  const body = element("tbody");
  table.append(head, body);
  host.replaceChildren(bar, summary, table);

  const current = () => filterHistory(load(), filters);
  function render() {
    const areas = [...new Set(load().map(entry => entry.area).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const chosen = area.value;
    area.replaceChildren(new Option("Alle Bereiche", ""), ...areas.map(name => new Option(name, name)));
    area.value = areas.includes(chosen) ? chosen : "";
    filters.area = area.value;
    const list = current();
    summary.textContent = list.length === load().length ? `${list.length} Einträge` : `${list.length} von ${load().length} Einträgen`;
    body.replaceChildren(...list.slice(0, 500).map(entry => {
      const row = element("tr");
      row.dataset.level = entry.level;
      const time = element("time", formatHistoryTime(entry.at));
      time.dateTime = entry.at;
      const timeCell = element("td");
      timeCell.append(time);
      row.append(timeCell, element("td", entry.who || "–"), element("td", entry.area || "–"), element("td", historyLevelName(entry.level)),
        element("td", entry.message + (entry.count > 1 ? ` (${entry.count}×)` : "")));
      return row;
    }));
    if (!list.length) {
      const row = element("tr");
      const cell = element("td", load().length ? "Keine Einträge passen zum Filter." : "Noch keine Einträge. Hier erscheint alles, was du in PGB Light tust.");
      cell.colSpan = 5;
      row.append(cell);
      body.append(row);
    }
    if (list.length > 500) summary.textContent += " · die neuesten 500 werden angezeigt, Export und Druck enthalten alle";
  }
  search.addEventListener("input", () => { filters.query = search.value; render(); });
  level.addEventListener("change", () => { filters.level = level.value; render(); });
  area.addEventListener("change", () => { filters.area = area.value; render(); });
  from.addEventListener("change", () => { filters.from = from.value; render(); });
  to.addEventListener("change", () => { filters.to = to.value; render(); });
  exportButton.addEventListener("click", () => {
    const blob = new Blob([historyCsv(current())], {type: "text/csv;charset=utf-8"});
    const link = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob),
      download: `PGB-Light-Verlauf-${new Date().toISOString().slice(0, 10)}.csv`});
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    onNotice("Verlauf als Tabelle gespeichert.");
  });
  printButton.addEventListener("click", () => onPrint?.(current()));
  clearButton.addEventListener("click", () => {
    if (!globalThis.confirm("Den gesamten Verlauf auf diesem Computer löschen? Das lässt sich nicht rückgängig machen.")) return;
    clearHistory();
    recordHistory("Verlauf geleert.", {level: "change", area: "Verlauf"});
  });
  const off = onHistory(() => { if (host.isConnected && !host.closest("[hidden]")) render(); });
  render();
  return {refresh: render, dispose: off};
}
