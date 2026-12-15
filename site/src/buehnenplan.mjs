/* Online stage plan: opens the plan from the QR code on the printed stage plan. The data is in
   the address fragment (#p1.…), so nothing is uploaded or stored on a server. */
import {readStageShare} from "../../public/stage-share.mjs";
import {createStageView} from "../../public/stage-view.mjs";
import {fixtureTypes} from "../../public/profile-model.mjs";

const typeNames = Object.fromEntries(fixtureTypes.map(type => [type.id, type.name]));
const pad = value => String(value).padStart(2, "0");
const stand = time => { const d = new Date(time); return `Stand: ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});

async function start() {
  const host = document.getElementById("view");
  let plan;
  try { plan = await readStageShare(location.hash); } catch { plan = null; }
  if (!plan) {
    document.getElementById("list").replaceChildren(el("p", "Kein Bühnenplan im Link. Scanne den QR-Code auf dem ausgedruckten Bühnenplan aus PGB Light."));
    host.hidden = true;
    document.querySelector(".stage-modes").hidden = true;
    document.getElementById("help").hidden = true;
    return;
  }
  document.getElementById("title").textContent = plan.projectName || "Bühnenplan";
  document.title = `${plan.projectName || "Bühnenplan"} · PGB Light`;
  document.getElementById("meta").textContent = `${stand(plan.stand)} · ${plan.fixtures.length} Geräte`;
  const fixtures = plan.fixtures.map((item, index) => ({...item, id: `f${index}`}));
  const outputs = new Map(fixtures.map(item => [item.id, {color: [255, 226, 170], level: 0.3}]));
  const view = createStageView(host);
  const buttons = [...document.querySelectorAll("[data-mode]")];
  async function mode(next) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.mode === next));
    await view.setMode(next);
    view.update({room: plan.room, fixtures, overlays: plan.overlays, outputs});
  }
  for (const button of buttons) button.addEventListener("click", () => mode(button.dataset.mode));
  await mode("2d");
  const table = el("table", "", "stage-table");
  const head = table.createTHead().insertRow();
  for (const label of ["Gerät", "Typ", "Universum", "Adresse"]) head.append(el("th", label));
  const body = table.createTBody();
  for (const item of [...fixtures].sort((a, b) => a.universe - b.universe || a.start - b.start)) {
    const row = body.insertRow();
    row.append(el("td", item.name), el("td", typeNames[item.type] ?? ""), el("td", item.universe ? String(item.universe) : ""),
      el("td", item.start ? String(item.start).padStart(3, "0") : "–"));
  }
  document.getElementById("list").replaceChildren(table);
}
window.addEventListener("hashchange", () => location.reload());
start();
