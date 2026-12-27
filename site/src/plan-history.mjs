/* Change history on the web pages: who changed what in the online plan in the last 180 days. */
import {localize} from "../../public/i18n.mjs";
import {historyRow} from "../../public/history.mjs";
import {planHistory, readScenePlan} from "./plan-store.mjs";
import {button, el} from "./plan-tools.mjs";

const page = 100;
let organization = null;

/** Folded under the plan and only loaded when it is opened; null hides it (signed out). */
export function showPlanHistory(next) {
  const host = document.getElementById("history");
  organization = next;
  host.open = false;
  host.hidden = !next;
  const body = el("div");
  host.replaceChildren(el("summary", "Änderungshistorie (180 Tage)"), body);
  host.ontoggle = () => { if (host.open && organization) void load(body); };
}

async function load(body) {
  const mine = organization, status = el("p", "Wird geladen …");
  body.replaceChildren(status);
  try {
    const {plan} = await readScenePlan(mine), list = planHistory(plan);
    if (mine !== organization) return;
    if (!list.length) { status.textContent = localize("Noch keine Änderungen aufgezeichnet."); return; }
    const table = el("table", "", "history-table"), head = el("tr"), rows = el("tbody"), wrap = el("div", "", "history-scroll");
    for (const label of ["Zeitpunkt", "Person", "Bereich", "Was wurde geändert"]) head.append(el("th", label));
    const top = el("thead");
    top.append(head);
    table.append(top, rows);
    let shown = 0;
    const more = button("Ältere anzeigen", () => add());
    const add = () => { rows.append(...list.slice(shown, shown + page).map(historyRow)); shown += page; more.hidden = shown >= list.length; status.textContent = `${list.length} ${localize("Einträge aus den letzten 180 Tagen")}`; };
    add();
    wrap.append(table);
    body.append(wrap, more);
  } catch (error) { status.textContent = localize(error.message); }
}
