import {addPrintStand} from "./print-stand.mjs";
const collator = new Intl.Collator("de", {numeric: true, sensitivity: "base"});
const searchable = value => String(value ?? "").toLocaleLowerCase("de").normalize("NFD").replace(/\p{Diacritic}/gu, "");

export async function printTechnicalSheet(sheet, printer, bodyClass = "tt-printing") {
  const document = sheet.ownerDocument;
  const window = document.defaultView;
  addPrintStand(document, sheet);
  document.body.append(sheet);
  document.body.classList.add(bodyClass);
  const cleanup = () => {
    sheet.remove();
    document.body.classList.remove(bodyClass);
  };
  try {
    if (printer) {
      await printer();
    } else {
      await new Promise((resolve, reject) => {
        const done = () => { cleanup(); resolve(); };
        window.addEventListener("afterprint", done, {once: true});
        try {
          window.print();
        } catch (error) {
          window.removeEventListener("afterprint", done);
          reject(error);
        }
      });
    }
  } finally {
    if (sheet.isConnected) cleanup();
  }
}

export function mountTechnicalTable(host, {columns, settings = {}, label, getGroup, onRowsChange}) {
  const document = host.ownerDocument;
  const window = document.defaultView;
  const element = (tag, className = "", text = "") => {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  const button = (text, className) => {
    const node = element("button", className, text);
    node.type = "button";
    return node;
  };
  const columnSettings = settings.order ||= columns.map(column => column.id);
  const widths = settings.widths ||= {};
  const filters = settings.filters ||= {};
  const controls = element("details", "tt-filters");
  const controlLabel = element("summary", "", "Spaltenfilter");
  const filterFields = element("div", "tt-filter-fields");
  const reset = button("Spaltenfilter zurücksetzen", "tt-clear");
  controls.append(controlLabel, filterFields, reset);
  const scroll = element("div", "tt-scroll");
  const table = element("table", "tt-table");
  table.setAttribute("aria-label", label);
  const colgroup = element("colgroup");
  const header = table.createTHead().insertRow();
  const body = table.createTBody();
  table.prepend(colgroup);
  scroll.append(table);
  host.classList.add("tt-root");
  host.replaceChildren(controls, scroll);

  const displayedColumns = () => columnSettings.map(id => columns.find(column => column.id === id));
  let rows = [];
  let ordered = [];
  let headerDrag;

  for (const column of columns) {
    if (column.filter === false) continue;
    const control = element("input");
    control.type = "search";
    control.setAttribute("aria-label", `Spaltenfilter ${column.label}`);
    control.value = filters[column.id] || "";
    control.addEventListener("input", () => {
      filters[column.id] = control.value;
      renderBody();
    });
    const field = element("label");
    field.append(element("span", "", column.label), control);
    filterFields.append(field);
  }
  reset.addEventListener("click", () => {
    for (const key of Object.keys(filters)) delete filters[key];
    for (const input of filterFields.querySelectorAll("input")) input.value = "";
    renderBody();
  });

  function moveColumn(columnId, targetId) {
    const from = columnSettings.indexOf(columnId);
    const to = columnSettings.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    columnSettings.splice(from, 1);
    columnSettings.splice(to, 0, columnId);
    renderHeader();
    renderBody();
    [...header.querySelectorAll(".tt-sort")].find(control => control.dataset.column === columnId)?.focus();
  }

  function setWidth(column, col, grip, value) {
    const width = Math.min(640, Math.max(column.minWidth || 72, Math.round(value)));
    widths[column.id] = width;
    col.style.width = `${width}px`;
    grip.setAttribute("aria-valuenow", width);
    updateTableWidth();
  }

  function updateTableWidth() {
    const width = columns.reduce((total, column) => total + (widths[column.id] || column.width || 140), 0);
    table.style.width = `${width}px`;
  }

  function renderHeader() {
    colgroup.replaceChildren();
    header.replaceChildren();
    for (const column of displayedColumns()) {
      const col = element("col");
      const width = widths[column.id] || column.width || 140;
      col.style.width = `${width}px`;
      colgroup.append(col);
      const cell = element("th");
      cell.scope = "col";
      const order = settings.sort?.id === column.id ? settings.sort.direction : "";
      if (order) cell.setAttribute("aria-sort", order === 1 ? "ascending" : "descending");
      const sort = button(column.label, "tt-sort");
      sort.dataset.column = column.id;
      sort.title = `${column.label} sortieren · Ziehen oder Alt + Pfeiltasten zum Verschieben`;
      sort.draggable = true;
      const direction = element("span", "tt-sort-mark", order === 1 ? "↑" : order === -1 ? "↓" : "");
      direction.setAttribute("aria-hidden", "true");
      sort.append(direction);
      sort.addEventListener("click", () => {
        settings.sort = {id: column.id, direction: order === 1 ? -1 : 1};
        renderHeader();
        renderBody();
        [...header.querySelectorAll(".tt-sort")].find(control => control.dataset.column === column.id)?.focus();
      });
      sort.addEventListener("keydown", event => {
        if (!event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const index = columnSettings.indexOf(column.id) + (event.key === "ArrowLeft" ? -1 : 1);
        moveColumn(column.id, columnSettings[index]);
      });
      sort.addEventListener("dragstart", event => {
        headerDrag = column.id;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", column.label);
      });
      sort.addEventListener("dragend", () => { headerDrag = undefined; });
      cell.addEventListener("dragover", event => {
        if (!headerDrag || headerDrag === column.id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      });
      cell.addEventListener("drop", event => {
        if (!headerDrag) return;
        event.preventDefault();
        moveColumn(headerDrag, column.id);
        headerDrag = undefined;
      });
      const grip = element("span", "tt-resize");
      grip.tabIndex = 0;
      grip.setAttribute("role", "separator");
      grip.setAttribute("aria-label", `Breite der Spalte ${column.label}`);
      grip.setAttribute("aria-orientation", "vertical");
      grip.setAttribute("aria-valuemin", column.minWidth || 72);
      grip.setAttribute("aria-valuemax", "640");
      grip.setAttribute("aria-valuenow", width);
      grip.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const start = event.clientX;
        const initial = col.getBoundingClientRect().width;
        const resize = next => setWidth(column, col, grip, initial + next.clientX - start);
        grip.setPointerCapture(event.pointerId);
        grip.addEventListener("pointermove", resize);
        grip.addEventListener("lostpointercapture", () => grip.removeEventListener("pointermove", resize), {once: true});
      });
      grip.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        setWidth(column, col, grip, col.getBoundingClientRect().width + (event.key === "ArrowLeft" ? -12 : 12));
      });
      cell.append(sort, grip);
      header.append(cell);
    }
    updateTableWidth();
  }

  function renderBody() {
    const activeFilters = columns.filter(column => filters[column.id]?.trim());
    controlLabel.textContent = activeFilters.length ? `Spaltenfilter (${activeFilters.length})` : "Spaltenfilter";
    reset.disabled = !activeFilters.length;
    ordered = rows.filter(row => activeFilters.every(column =>
      searchable(column.value(row)).includes(searchable(filters[column.id].trim()))));
    const sorted = columns.find(column => column.id === settings.sort?.id);
    if (sorted) {
      const compare = (a, b) => {
        const first = sorted.sortValue ? sorted.sortValue(a) : sorted.value(a);
        const second = sorted.sortValue ? sorted.sortValue(b) : sorted.value(b);
        if (first == null || first === "") return second == null || second === "" ? 0 : 1;
        if (second == null || second === "") return -1;
        const difference = typeof first === "number" && typeof second === "number" ? first - second : collator.compare(first, second);
        return difference * settings.sort.direction;
      };
      ordered.sort(compare);
    }
    const fragment = document.createDocumentFragment();
    const byGroup = new Map();
    for (const row of ordered) {
      const name = getGroup?.(row) || "";
      if (!byGroup.has(name)) byGroup.set(name, []);
      byGroup.get(name).push(row);
    }
    ordered = [...byGroup.values()].flat();
    const visibleColumns = displayedColumns();
    for (const [name, groupRows] of byGroup) {
      if (name) {
        const groupRow = element("tr", "tt-group");
        const cell = element("th", "", name);
        cell.colSpan = columns.length;
        groupRow.append(cell);
        fragment.append(groupRow);
      }
      for (const data of groupRows) {
        const row = element("tr");
        for (const column of visibleColumns) {
          const value = column.render ? column.render(data) : column.value(data);
          const cell = element("td");
          cell.dataset.column = column.id;
          if (value != null && value !== "") cell.append(typeof value === "number" ? String(value) : value);
          row.append(cell);
        }
        fragment.append(row);
      }
    }
    body.replaceChildren(fragment);
    onRowsChange?.([...ordered]);
  }

  renderHeader();
  return {
    setRows(next) {
      rows = next;
      renderBody();
    },
    getRows: () => [...ordered]
  };
}
