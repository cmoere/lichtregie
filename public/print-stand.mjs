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

/** Adds a print-only "Stand" line to a page (for pages printed with window.print()). */
export function addPrintStand(document, host = document.body, className = "pgb-print-stand") {
  let line = host.querySelector(":scope > ." + className);
  if (!line) {
    line = document.createElement("p");
    line.className = className;
    line.dataset.localized = "native";
    host.append(line);
  }
  line.textContent = standText();
  return line;
}
