// "Stand: 01.01.2020 20:00" – the state/print time shown on everything that can be printed.
const pad = value => String(value).padStart(2, "0");

export function standDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  return `${pad(valid.getDate())}.${pad(valid.getMonth() + 1)}.${valid.getFullYear()} ${pad(valid.getHours())}:${pad(valid.getMinutes())}`;
}

export function standText(value) {
  return `Stand: ${standDate(value)}`;
}

// Who prints: the name from Settings → "Dein Name" (stored on this computer).
const nameKey = "pgb-light-user-name";
export function userName() {
  try { return (globalThis.localStorage?.getItem(nameKey) ?? "").trim().slice(0, 80); } catch { return ""; }
}
export function setUserName(value) {
  try { globalThis.localStorage?.setItem(nameKey, String(value ?? "").trim().slice(0, 80)); } catch {}
}

/** "Stand: 01.01.2020 20:00 · Gedruckt von Max" (the name only when one is set). */
export function printText(value, name = userName()) {
  return standText(value) + (name ? ` · Gedruckt von ${name}` : "");
}

/** Adds a print-only "Stand" line to a page (for pages printed with window.print()). */
export function addPrintStand(document, host = document.body, className = "pgb-print-stand") {
  let line = host.querySelector(":scope > ." + className);
  if (!line) {
    line = document.createElement("p");
    line.className = className;
    host.append(line);
  }
  line.textContent = printText();
  return line;
}
