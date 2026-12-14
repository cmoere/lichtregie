import {uiLocale} from "./i18n.mjs";
import {attachActionIcon, attachIcon} from "./icons.mjs";

const kinds = {visual:"Sichtprüfung", functional:"Funktionsprüfung", electrical:"Elektrische Prüfung", cable:"Kabelprüfung",
  dmx:"DMX-Signalprüfung", battery:"Akkuprüfung", cleaning:"Reinigung", maintenance:"Wartung", repair:"Reparatur",
  replacement:"Austausch", retirement:"Ausmusterung", release:"Freigabe", return:"Wartungsbedarf bei Rückgabe"};
const inspections = new Set(["visual", "functional", "electrical", "cable", "dmx", "battery"]);
const results = {pass:"Bestanden", fail:"Nicht bestanden / Mangel", open:"Offen", done:"Durchgeführt", released:"Freigegeben"};
const assetStatuses = {active:"Aktiv", storage:"Eingelagert", reserve:"Reserve", maintenance:"Wartung", repair:"In Reparatur",
  defective:"Defekt", loan:"Ausgeliehen", blocked:"Gesperrt", archived:"Archiviert"};
const loanStatuses = {planned:"Vorgemerkt", out:"Ausgeliehen", returned:"Zurückgegeben", cancelled:"Storniert"};
const purchaseStatuses = {proposed:"Vorgeschlagen", review:"In Prüfung", approval:"Genehmigung erforderlich", approved:"Genehmigt",
  rejected:"Abgelehnt", ordered:"Bestellt", delivered:"Geliefert", inventoried:"Inventarisiert", installed:"Installiert"};
const purchaseActions = {review:"Prüfung beginnen", approval:"Genehmigung anfordern", approved:"Genehmigen", rejected:"Ablehnen",
  ordered:"Bestellung erfassen", delivered:"Lieferung erfassen", inventoried:"Inventar verknüpfen", installed:"Installation dokumentieren", edit:"Angaben bearbeiten"};
const nextPurchase = {proposed:["review", "rejected"], review:["approval", "rejected"], approval:["approved", "rejected"],
  approved:["ordered", "rejected"], ordered:["delivered"], delivered:["inventoried"], inventoried:["installed"]};
const priorities = {low:"Niedrig", normal:"Normal", high:"Hoch", urgent:"Dringend"};
const currencies = ["EUR", "CHF", "USD", "GBP"].map(value => [value, value]);
const available = ["active", "storage", "reserve"];
const serviceable = asset => ["device", "cable", "case"].includes(asset.kind);
const today = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const formatDate = value => value ? value.slice(0, 10).split("-").reverse().join(".") : "—";
const formatTime = new Intl.DateTimeFormat(uiLocale, {dateStyle:"short", timeStyle:"short"});
const money = (cents, currency) => cents == null ? "—" : new Intl.NumberFormat(uiLocale, {style:"currency", currency}).format(cents / 100);
const assetName = asset => asset ? `${asset.label} · ${asset.data.name ?? asset.data.model ?? asset.id}` : "Objekt fehlt";

function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function append(tag, className, ...children) {
  const node = el(tag, "", className);
  node.append(...children);
  return node;
}

function button(label, click, icon) {
  const node = el("button", label);
  node.type = "button";
  node.addEventListener("click", click);
  return icon ? attachIcon(node, icon) : attachActionIcon(node, label);
}

function options(values, value, required = false) {
  const select = el("select");
  for (const [key, label] of values) select.add(new Option(label, key));
  if (value !== undefined) select.value = value;
  select.required = required;
  return select;
}

function field(name, label, type, value = "", required = false) {
  const control = el(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") control.type = type;
  control.value = value ?? "";
  control.required = required;
  if (type === "date") control.min = "1900-01-01";
  if (type === "number") control.min = "0";
  return [name, label, control];
}

const text = (name, label, value, required) => field(name, label, "text", value, required);
const note = (name, label, value, required) => field(name, label, "textarea", value, required);
const select = (name, label, values, value, required) => [name, label, options(values, value, required)];
const dateField = (name, label, value, required) => field(name, label, "date", value, required);
function number(name, label, value, required, step = "1", min = "0") {
  const item = field(name, label, "number", value, required);
  item[2].step = step;
  item[2].min = min;
  return item;
}

function labeled([, label, control]) {
  control.setAttribute("aria-label",label);
  return append("label", "ivo-field", el("span", label), control);
}

function form(mount, title, {fields, save, verb = "Speichern", extra}) {
  const submit = el("button", verb);
  submit.type = "submit";
  attachIcon(submit, "save");
  const status = el("p", "", "ivo-message");
  status.setAttribute("role", "alert");
  const editor = append("form", "ivo-editor", el("h3", title), append("div", "ivo-fields", ...fields.map(labeled)));
  if (extra) editor.append(extra);
  editor.append(status, append("div", "iv-actions", submit, button("Abbrechen", () => mount.replaceChildren())));
  editor.addEventListener("submit", async event => {
    event.preventDefault();
    const values = Object.fromEntries(fields.map(([key,, node]) => [key, node.type === "checkbox" ? node.checked
      : node.type === "number" ? (node.value ? node.valueAsNumber : null) : node.value]));
    submit.disabled = true;
    status.textContent = "";
    try { await save(values); } catch (error) { status.textContent = error.message; }
    finally { submit.disabled = false; }
  });
  mount.replaceChildren(editor);
  editor.querySelector("input,select,textarea")?.focus();
}

function table(headers, rows, empty) {
  if (!rows.length) return el("p", empty, "ivo-muted");
  const header = append("tr", "", ...headers.map(label => {
    const th = el("th", label);
    th.scope = "col";
    return th;
  }));
  const data = rows.map(row => append("tr", "", ...row.map(value => append("td", "", value ?? "—"))));
  return append("div", "iv-table", append("table", "", append("thead", "", header), append("tbody", "", ...data)));
}

function recordDetails(title, entries) {
  const list = el("dl", "", "ivo-details-list");
  for (const [label, value] of entries) {
    if (value == null || value === "" || value === "—") continue;
    list.append(el("dt", label), append("dd", "", value));
  }
  return append("details", "ivo-record", el("summary", title), list);
}

function productLink(value) {
  if (!value) return "";
  const parsed = new URL(value);
  if (!["http:", "https:"].includes(parsed.protocol)) return value;
  const link = el("a", value);
  link.href = parsed.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function assetPicker(assets, title) {
  const search = field("search", "Objekte suchen", "search");
  const list = el("div", "", "ivo-picker-list");
  const feedback = el("p", "", "ivo-muted");
  feedback.setAttribute("role", "status");
  const chosen = new Set();
  const rows = assets.map(asset => {
    const control = el("input");
    control.type = "checkbox";
    control.value = asset.id;
    control.addEventListener("change", () => {
      if (control.checked) chosen.add(asset.id);
      else chosen.delete(asset.id);
      report();
    });
    const label = assetName(asset);
    return {match: `${label} ${asset.inventory ?? ""} ${asset.data.serial ?? ""}`.toLocaleLowerCase("de"),
      node: append("label", "ivo-choice", control, el("span", label))};
  });
  function report() {
    const query = search[2].value.trim().toLocaleLowerCase("de");
    let matches = 0;
    for (const row of rows) {
      row.node.hidden = !row.match.includes(query);
      if (!row.node.hidden) matches += 1;
    }
    feedback.textContent = matches ? `${chosen.size} ausgewählt · ${matches} gefunden` : `${chosen.size} ausgewählt · Keine passenden Objekte`;
  }
  search[2].addEventListener("input", report);
  list.append(...rows.map(row => row.node));
  report();
  return {node:append("fieldset", "ivo-picker", el("legend", title), labeled(search), list, feedback), values:() => [...chosen]};
}

function maintenanceView(context, content, editor) {
  const {operations, assets, asset, write, can} = context;
  const maintenanceAssets = assets.filter(item => serviceable(item) && !["archived", "loan"].includes(item.status));
  const blocked = maintenanceAssets.filter(item => ["maintenance", "repair", "defective", "blocked"].includes(item.status));
  const actions = el("div", "", "iv-actions");
  if (can("ops-maintenance-record") && maintenanceAssets.length) actions.append(button("Wartung oder Prüfung erfassen", record, "plus"));
  if (can("ops-maintenance-release") && blocked.length) actions.append(button("Objekt freigeben", release, "check"));
  function record() {
    const kind = select("kind", "Vorgang", Object.entries(kinds).filter(([id]) => !["release", "return"].includes(id)));
    const result = select("result", "Dokumentiertes Ergebnis", []);
    const defect = note("defects", "Festgestellte Mängel");
    const evidence = text("evidence", "Protokoll-, Dokument- oder Fotoverweis");
    const current = () => {
      defect[2].required = result[2].value === "fail";
      evidence[2].required = kind[2].value === "electrical" && result[2].value === "pass";
    };
    function updateResults() {
      result[2].replaceChildren(new Option("Ergebnis auswählen", ""));
      for (const key of [inspections.has(kind[2].value) ? "pass" : "done", "fail", "open"]) result[2].add(new Option(results[key], key));
      result[2].required = true;
      current();
    }
    kind[2].addEventListener("change", updateResults);
    result[2].addEventListener("change", current);
    updateResults();
    form(editor, "Wartung oder Prüfung erfassen", {fields:[
      select("asset", "Objekt", maintenanceAssets.map(item => [item.id, assetName(item)])), kind, result,
      dateField("performed", "Ausgeführt am", today(), true), text("person", "Ausführende Person", "", true), text("responsible", "Verantwortliche Person"),
      note("notes", "Dokumentation", "", true), note("measurements", "Messwerte"), defect, note("actionTaken", "Durchgeführte Maßnahmen"),
      evidence, dateField("nextDue", "Festgelegter nächster Termin"), field("block", "Objekt für den Einsatz sperren", "checkbox")],
      save: value => write("ops-maintenance-record", {...value, version:asset(value.asset).version})});
  }
  function release() {
    const selected = select("asset", "Gesperrtes oder nicht verfügbares Objekt", blocked.map(item => [item.id, assetName(item)]));
    const report = select("report", "Bestandener Prüfnachweis", [], undefined, true);
    function updateReports() {
      report[2].replaceChildren(new Option("Prüfnachweis auswählen", ""));
      for (const row of operations.maintenance.filter(row => row.asset === selected[2].value && row.result === "pass" && !row.blocked)) {
        report[2].add(new Option(`${formatDate(row.performed)} · ${kinds[row.kind]} · ${row.person}`, row.id));
      }
    }
    selected[2].addEventListener("change", updateReports);
    updateReports();
    form(editor, "Objekt nach dokumentierter Prüfung freigeben", {fields:[selected, report,
      select("status", "Status nach Freigabe", available.map(id => [id, assetStatuses[id]]), "storage"),
      text("person", "Freigebende Person", "", true), note("reason", "Begründung", "", true)], verb:"Freigabe speichern",
      save: value => write("ops-maintenance-release", {...value, version:asset(value.asset).version})});
  }
  const maintenanceStatus = table(["Objekt", "Inventarstatus"], blocked.map(item => [assetName(item), assetStatuses[item.status]]), "Keine Objekte mit Wartungsbedarf, Defekt oder Sperre erfasst.");
  const due = operations.due.map(row => [assetName(asset(row.asset)), kinds[row.kind], formatDate(row.next_due),
    row.next_due < today() ? "Überfällig" : row.next_due === today() ? "Heute fällig" : "Geplant"]);
  const history = operations.maintenance.map(row => [formatDate(row.performed), assetName(asset(row.asset)), kinds[row.kind], results[row.result],
    recordDetails("Protokoll öffnen", [["Ausführende Person",row.person],["Verantwortliche Person",row.responsible],["Erfasst durch",row.actor],
      ["Dokumentation",row.notes],["Messwerte",row.measurements],["Mängel",row.defects],["Maßnahmen",row.action_taken],
      ["Protokollverweis",row.evidence],["Prüfnachweis-ID",row.related],["Nächster Termin",formatDate(row.next_due)],
      ["Status",`${assetStatuses[row.previous_status]} → ${assetStatuses[row.new_status]}`]])]);
  content.append(actions, editor, el("h3", "Prüftermine"), table(["Objekt", "Vorgang", "Termin", "Fälligkeit"], due, "Keine Prüftermine festgelegt."),
    el("h3", "Wartungsbedarf und Sperren"), maintenanceStatus, el("h3", "Wartungs- und Prüfprotokolle"),
    table(["Datum", "Objekt", "Vorgang", "Ergebnis", "Protokoll"], history, "Noch keine Wartungs- oder Prüfprotokolle erfasst."));
}

function loanView({operations, assets, asset, write, can, snapshot}, content, editor) {
  const action = "ops-loan-update";
  const activePorts = new Set(snapshot.connections.filter(row => row.installation === "active").flatMap(row => [row.end_a, row.end_b]));
  const bound = new Set([...snapshot.links.filter(row => row.installation === "active").map(row => row.asset),
    ...snapshot.connections.filter(row => row.installation === "active").map(row => row.cable),
    ...snapshot.ports.filter(port => activePorts.has(port.id)).map(port => port.asset)]);
  const eligible = assets.filter(item => serviceable(item) && available.includes(item.status) && !bound.has(item.id));
  if (can("ops-loan-create") && eligible.length) content.append(append("div", "iv-actions", button("Ausleihe vormerken", create, "plus")));
  function create() {
    const picker = assetPicker(eligible, "Ausleihgegenstände");
    picker.node.firstElementChild.after(el("p", "Ein ausgewählter Behälter schließt seinen aktuellen Inhalt ein.", "ivo-muted"));
    form(editor, "Ausleihe vormerken", {fields:[text("borrower", "Verantwortliche Person", "", true), note("purpose", "Verwendungszweck", "", true),
      dateField("plannedStart", "Geplante Ausgabe", today(), true), dateField("plannedEnd", "Geplante Rückgabe", today(), true)], extra:picker.node,
      save:value => write("ops-loan-create", {...value, assets:picker.values()})});
  }
  function cancel(loan) {
    form(editor, "Vormerkung stornieren", {fields:[note("reason", "Stornierungsgrund", "", true)], verb:"Vormerkung stornieren",
      save:value => write(action, {id:loan.id, revision:loan.revision, action:"cancel", ...value})});
  }
  function handover(loan, kind) {
    const checkout = kind === "checkout";
    const reports = [];
    const items = el("div", "", "ivo-loan-items");
    for (const item of loan.items) {
      const object = asset(item.asset);
      const condition = note("condition", "Dokumentierter Zustand", "", true);
      const controls = [labeled(condition)];
      const disposition = select("disposition", "Status nach Rückgabe", [["restore",assetStatuses[item.previous_status] ?? "Vor der Ausgabe"],
        ...["maintenance", "repair", "defective", "blocked"].map(id => [id, assetStatuses[id]])]);
      if (!checkout) controls.push(labeled(disposition));
      items.append(append("fieldset", "ivo-loan-object", el("legend", assetName(object)), ...controls));
      reports.push(() => ({id:item.asset, version:object?.version, condition:condition[2].value, ...(checkout ? {} : {disposition:disposition[2].value})}));
    }
    form(editor, checkout ? "Ausgabe protokollieren" : "Rückgabe protokollieren", {fields:[
      dateField("date", checkout ? "Tatsächliche Ausgabe" : "Tatsächliche Rückgabe", today(), true), text("evidence", "Protokoll- oder Fotoverweis")], extra:items,
      save:value => write(action, {id:loan.id, revision:loan.revision, action:kind, ...value, items:reports.map(report => report())})});
  }
  const rows = operations.loans.map(loan => {
    const state = loan.status === "out" && loan.planned_end < today() ? "Ausgeliehen · Rückgabe überfällig" : loanStatuses[loan.status];
    const controls = el("div", "", "iv-actions");
    if (can(action) && loan.status === "planned") controls.append(button("Ausgabe erfassen", () => handover(loan, "checkout"), "upload"), button("Stornieren", () => cancel(loan), "close"));
    if (can(action) && loan.status === "out") controls.append(button("Rückgabe erfassen", () => handover(loan, "return"), "download"));
    const entries = [["Verwendungszweck",loan.purpose],["Ausgabe",formatDate(loan.checked_out)],["Ausgabe erfasst durch",loan.handover_by],
      ["Ausgabebeleg",loan.handover_evidence],["Rückgabe",formatDate(loan.checked_in)],["Rückgabe erfasst durch",loan.returned_by],
      ["Rückgabebeleg",loan.return_evidence],["Stornierungsgrund",loan.cancel_reason]];
    for (const item of loan.items) {
      entries.push([assetName(asset(item.asset)), [item.is_root ? "Ausgewählt" : "Behälterinhalt", item.handover_condition && `Ausgabe: ${item.handover_condition}`,
        item.return_condition && `Rückgabe: ${item.return_condition}`, assetStatuses[item.return_status]].filter(Boolean).join(" · ")]);
    }
    return [loan.borrower, state, `${formatDate(loan.planned_start)} – ${formatDate(loan.planned_end)}`,
      recordDetails(`${loan.items.length} Objekte und Protokoll`, entries), controls];
  });
  content.append(editor, table(["Verantwortliche Person", "Status", "Geplanter Zeitraum", "Protokoll", "Aktionen"], rows, "Noch keine Ausleihen erfasst."));
}

function procurementView({operations, assets, asset, write, can}, content, editor) {
  const createAction = "ops-procurement-create";
  const updateAction = "ops-procurement-update";
  const budgetAction = "ops-budget-set";
  const actions = el("div", "", "iv-actions");
  if (can(createAction)) actions.append(button("Beschaffung vorschlagen", () => proposal(), "plus"));
  if (can(budgetAction)) actions.append(button("Budget festlegen", () => budget(), "plus"));
  content.append(actions, editor);

  function proposal(row) {
    const data = row?.details ?? {};
    const canChangeQuantity = !row || ["proposed", "review", "approval", "approved"].includes(row.status);
    const base = [text("title", "Bezeichnung", row?.title, true), text("maker", "Hersteller", data.maker),
      text("model", "Modell", data.model), text("supplier", "Lieferant", data.supplier), text("article", "Artikelnummer", data.article),
      field("productUrl", "Produktlink", "url", data.productUrl),
      select("priority", "Priorität", Object.entries(priorities), data.priority ?? "normal"),
      text("purpose", "Einsatzbereich", data.purpose), note("reason", "Begründung", data.reason, true),
      note("accessory", "Zubehör", data.accessory), note("alternatives", "Alternativen und Ersatzgeräte", data.alternatives),
      number("estimate", "Geschätzte Gesamtsumme", row?.estimate_cents == null ? "" : row.estimate_cents / 100, false, "0.01"),
      text("estimateSource", "Preisquelle", data.estimateSource), dateField("estimateDate", "Stand der Preisschätzung", row?.estimate_date),
      number("dmxChannels", "Benötigte DMX-Kanäle", data.dmxChannels), number("watts", "Geschätzte Leistungsaufnahme in Watt", data.watts),
      text("technicalSource", "Technische Quelle", data.technicalSource), dateField("technicalDate", "Stand der technischen Angaben", data.technicalDate)];
    const choice = canChangeQuantity ? [number("quantity", "Stückzahl", row?.quantity ?? 1, true, "1", "1"),
      select("currency", "Währung", currencies, row?.currency ?? "EUR"),
      number("budgetYear", "Budgetjahr", row?.budget_year ?? Number(today().slice(0, 4)), true, "1", "1900")] : [];
    const raw = row && !canChangeQuantity ? orderFields(data) : [];
    const receipt = row && ["delivered", "inventoried"].includes(row.status) ? deliveryFields(data) : [];
    form(editor, row ? "Beschaffung bearbeiten" : "Beschaffung vorschlagen", {fields:[...choice, ...base, ...raw, ...receipt],
      save:value => row ? write(updateAction, {id:row.id, revision:row.revision, action:"edit", ...value}) : write(createAction, value)});
  }
  function orderFields(data) {
    return [text("orderNumber", "Bestellnummer", data.orderNumber, true), dateField("orderDate", "Bestelldatum", data.orderDate, true),
      number("orderAmount", "Dokumentierte Bestellsumme", data.orderAmountCents == null ? "" : data.orderAmountCents / 100, true, "0.01")];
  }
  function deliveryFields(data) {
    return [dateField("deliveryDate", "Lieferdatum", data.deliveryDate, true), text("deliveryReference", "Lieferschein", data.deliveryReference),
      number("actualAmount", "Tatsächliche Summe", data.actualAmountCents == null ? "" : data.actualAmountCents / 100, false, "0.01"),
      text("invoice", "Rechnungs- oder Belegverweis", data.invoice), text("warranty", "Garantie oder Gewährleistung", data.warranty)];
  }
  function advance(row, action) {
    const fields = [note("comment", "Vermerk", "", ["approved", "rejected"].includes(action))];
    if (action === "ordered") fields.unshift(text("supplier", "Lieferant", row.details.supplier, true), ...orderFields(row.details));
    if (action === "delivered") fields.unshift(...deliveryFields(row.details));
    if (action === "installed") fields.unshift(note("installationNote", "Installationsnachweis", row.details.installationNote, true));
    const alreadyLinked = new Set(operations.procurement.flatMap(candidate => candidate.assets));
    const picker = action === "inventoried" ? assetPicker(assets.filter(item => serviceable(item) && item.status !== "archived" && !alreadyLinked.has(item.id)),
      `Inventargegenstände · ${row.quantity} erforderlich`) : null;
    form(editor, purchaseActions[action], {fields, verb:purchaseActions[action], extra:picker?.node,
      save:value => write(updateAction, {id:row.id, revision:row.revision, action, ...value, ...(picker ? {assets:picker.values()} : {})})});
  }
  function budget(row) {
    const year = row ? [] : [number("year", "Budgetjahr", Number(today().slice(0, 4)), true, "1", "1900"),
      select("currency", "Währung", currencies, "EUR")];
    form(editor, row ? `Budget ${row.year} · ${row.currency} bearbeiten` : "Budget festlegen", {fields:[...year,
      number("amount", "Budgetbetrag", row?.cents == null ? "" : row.cents / 100, true, "0.01"), note("note", "Budgetvermerk", row?.note)],
      save:value => write(budgetAction, row ? {...value, year:row.year, currency:row.currency, revision:row.revision} : {...value, revision:0})});
  }
  const purchases = operations.procurement.map(row => {
    const data = row.details;
    const controls = el("div", "", "iv-actions");
    if (can(updateAction)) {
      for (const action of nextPurchase[row.status] ?? []) controls.append(button(purchaseActions[action], () => advance(row, action), action === "rejected" ? "close" : "check"));
      if (!["rejected", "installed"].includes(row.status)) controls.append(button(purchaseActions.edit, () => proposal(row), "edit"));
    }
    const entries = [["Hersteller und Modell",[data.maker, data.model].filter(Boolean).join(" · ")],["Lieferant",data.supplier],["Artikelnummer",data.article],
      ["Produktlink",productLink(data.productUrl)],["Einsatzbereich",data.purpose],["Begründung",data.reason],["Zubehör",data.accessory],
      ["Alternativen und Ersatzgeräte",data.alternatives],["Preisquelle",data.estimateSource],["Stand der Preisschätzung",formatDate(row.estimate_date)],
      ["DMX-Kanäle",data.dmxChannels?.toString()],["Leistungsaufnahme",data.watts != null ? `${data.watts} W` : ""],
      ["Technische Quelle",data.technicalSource],["Stand der technischen Angaben",formatDate(data.technicalDate)],
      ["Bestellnummer",data.orderNumber],["Bestelldatum",formatDate(data.orderDate)],["Bestellsumme",money(data.orderAmountCents,row.currency)],
      ["Lieferdatum",formatDate(data.deliveryDate)],["Lieferschein",data.deliveryReference],["Tatsächliche Summe",money(data.actualAmountCents,row.currency)],
      ["Rechnung oder Beleg",data.invoice],["Garantie oder Gewährleistung",data.warranty],["Installationsnachweis",data.installationNote],
      ["Inventargegenstände",row.assets.map(id => assetName(asset(id))).join(", ")]];
    const history = el("ol", "", "ivo-events");
    for (const event of row.events) {
      const description = purchaseStatuses[event.action] ?? purchaseActions[event.action];
      const comment = event.details.comment || event.details.reason;
      history.append(el("li", `${formatTime.format(new Date(event.at))} · ${description} · ${event.actor}${comment ? ` · ${comment}` : ""}`));
    }
    entries.push(["Verlauf", history]);
    return [row.title, String(row.quantity), purchaseStatuses[row.status], priorities[data.priority], money(row.estimate_cents,row.currency),
      recordDetails("Vorgang öffnen", entries), controls];
  });
  const budgets = operations.budgets.map(row => {
    const total = row.plannedCents + row.committedCents + row.actualCents;
    return [`${row.year} · ${row.currency}`, money(row.cents,row.currency), money(row.plannedCents,row.currency), money(row.committedCents,row.currency),
      money(row.actualCents,row.currency), money(row.cents == null ? null : row.cents - total,row.currency), String(row.unknown),
      can(budgetAction) ? button(row.cents == null ? "Budget festlegen" : "Bearbeiten", () => budget(row), "edit") : row.note];
  });
  content.append(el("h3", "Beschaffungsvorgänge"), table(["Bezeichnung", "Stück", "Status", "Priorität", "Schätzung", "Details", "Aktionen"],
    purchases, "Noch keine Beschaffungsvorgänge erfasst."), el("h3", "Budgets und Kosten"),
    table(["Jahr", "Budget", "Geschätzt", "Bestellt", "Tatsächlich", "Voraussichtlich frei", "Ohne Preis", "Budget"], budgets, "Noch keine Budgets oder Kostendaten erfasst."));
}

const selectedViews = new WeakMap();
const views = {
  maintenance: ["Wartung", "Wartung und Prüfungen", maintenanceView], loan: ["Ausleihe", "Ausleihe und Übergabe", loanView],
  procurement: ["Beschaffung", "Beschaffung und Budget", procurementView]
};

export function renderInventoryOperations(container, {snapshot, write, can = () => !snapshot.readOnly, view, onPrint}) {
  const raw = snapshot.operations;
  const keys = ["maintenance", "due", "loans", "procurement", "budgets"];
  const operations = Object.fromEntries(keys.map(key => [key, raw?.[key] ?? []]));
  const assets = [...snapshot.assets].sort((a, b) => a.label.localeCompare(b.label, "de", {numeric:true}));
  const assetById = new Map(assets.map(asset => [asset.id, asset]));
  const context = {snapshot, operations, assets, asset:id => assetById.get(id), write, can};
  const visible = Object.entries(views).filter(([id]) => id === "maintenance" || Array.isArray(raw?.[id === "loan" ? "loans" : "procurement"])
    || can(id === "loan" ? "ops-loan-create" : "ops-procurement-create"));
  if (Object.hasOwn(views,view)) selectedViews.set(container,view);
  const selected = selectedViews.get(container);
  const active = visible.some(([id]) => id === selected) ? selected : visible[0][0];
  const tabs = append("nav", "iv-actions ivo-nav");
  tabs.setAttribute("aria-label", "Inventarbetrieb");
  for (const [id, [label]] of visible) {
    const tab = button(label, () => { selectedViews.set(container, id); renderInventoryOperations(container, {snapshot, write, can,onPrint}); });
    tab.setAttribute("aria-pressed", String(id === active));
    tabs.append(tab);
  }
  const [, title, render] = views[active];
  const content = append("section", "ivo-content", el("h3", title));
  if (onPrint) content.append(button("Druckvorschau",()=>onPrint({report:{maintenance:"service",loan:"loans",procurement:"procurement"}[active]}),"print"));
  render(context, content, el("section", "", "ivo-edit-area"));
  container.replaceChildren(append("div", "ivo", tabs, content));
}
