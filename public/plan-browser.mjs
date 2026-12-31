// "Im Browser bearbeiten": hands a copy of the stage plan to a tablet or another computer and shows
// the returned changes for confirmation. Waiting continues in the background when the window closes.
import {localize} from "./i18n.mjs";
import {linkWay} from "./link-way.mjs";
import {mergePlan, packPlan, planChanges, planCopy, planTransferLimit, planWithoutPhotos, unpackPlan} from "./plan-edit.mjs";

const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});
const button = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };

/**
 * request(action, body) talks to /phone-photo. getProject() → {projectName, room, fixtures (drawing
 * data), overlays, targets, project (state)}. apply(merged) writes the confirmed changes.
 */
export function createPlanBrowser({request, getProject, apply, openCloud, notify, onWaiting = () => {}}) {
  let job = null;
  let dialog = null;

  function shell(title) {
    dialog?.remove();
    dialog = el("dialog", "", "pgb-phone-dialog");
    const heading = el("h2", title);
    heading.id = "pgb-plan-browser-title";
    dialog.setAttribute("aria-labelledby", heading.id);
    const status = el("p");
    status.setAttribute("role", "status");
    const body = el("div", "", "pgb-ai-results");
    const actions = el("div", "", "lp-dialog-actions");
    dialog.append(heading, status, body, actions);
    dialog.addEventListener("cancel", event => { event.preventDefault(); hide(); });
    (document.querySelector("#lps") ?? document.body).append(dialog);
    dialog.showModal();
    return {status, body, actions};
  }
  function hide() { dialog?.close(); dialog?.remove(); dialog = null; }
  function stop(tell = true) {
    if (!job) return;
    clearTimeout(job.timer);
    if (tell) void request("cancel", {id: job.link.id}).catch(() => {});
    job = null;
    onWaiting(false);
  }

  function showLink() {
    const {status, body, actions} = shell("Plan im Browser bearbeiten");
    status.textContent = "Scanne den Code mit Tablet oder Handy, oder öffne den Link an einem anderen PC. Sende den Plan dort zurück, dann erscheinen die Änderungen hier. Der Link gilt 90 Minuten.";
    const code = el("div", "", "pgb-phone-code");
    code.append(Object.assign(new Image(320, 320), {src: job.link.image, alt: localize("QR-Code für den Plan")}));
    const copy = button("Link kopieren", async () => {
      try { await navigator.clipboard.writeText(job.link.url); copy.textContent = localize("Kopiert"); }
      catch { copy.textContent = localize("Kopieren nicht möglich"); }
    });
    body.append(job.choice.element, code, job.choice.hint(job.link), copy);
    actions.append(button("Bearbeitung beenden", () => { stop(); hide(); }), button("Im Hintergrund warten", hide, "lk-primary"));
  }

  /** A new choice of the connection needs a new link; the plan is copied again as it is now. */
  function restart(choice) { stop(); void open(choice); }
  async function open(known = null) {
    if (job) return showLink();
    const {status, body, actions} = shell("Plan im Browser bearbeiten");
    let choices = known;
    status.textContent = "Link wird erstellt …";
    actions.append(button("Abbrechen", hide));
    const mine = dialog;
    try {
      const {project, ...source} = getProject();
      const sent = planWithoutPhotos(planCopy(source));
      const packed = await packPlan(sent);
      if (packed.length > planTransferLimit) throw Error("Der Plan ist für die Übertragung zu groß.");
      const choice = known ?? await linkWay(request, () => restart(choice));
      choices = choice;
      const link = await request("start-plan", {plan: packed, ...choice.way});
      if (dialog !== mine) { void request("cancel", {id: link.id}).catch(() => {}); return; }
      job = {link, sent, project, choice, timer: 0, includePhotos: false};
      onWaiting(true);
      showLink();
      wait();
    } catch (error) {
      if (dialog !== mine) return;
      status.textContent = error.message;
      if (choices) body.replaceChildren(choices.element);
      actions.replaceChildren(button("Schließen", hide), ...(error.signIn ? [button("Anmelden", () => { hide(); openCloud(); })] : []));
    }
  }

  function wait() {
    const current = job;
    current.timer = setTimeout(async () => {
      if (job !== current) return;
      try {
        const answer = await request("status", {id: current.link.id});
        if (job !== current) return;
        if (answer.state === "done") {
          const plan = await unpackPlan(answer.plan);
          stop(false);
          return review(current, plan);
        }
        if (answer.state !== "waiting") {
          stop(false);
          if (dialog) hide();
          return notify("Der Link zum Bearbeiten des Plans ist abgelaufen.", "warning");
        }
      } catch (error) { if (/ungültig/.test(error.message)) { stop(false); hide(); return notify(error.message, "warning"); } }
      wait();
    }, 3000);
  }

  function review(current, plan, applied = () => {}) {
    const {status, body, actions} = shell("Änderungen aus dem Browser");
    const {project} = getProject();
    let merged;
    try {
      if (project !== current.project) throw Error("Inzwischen ist ein anderes Projekt geöffnet. Die Änderungen wurden nicht übernommen.");
      if (JSON.stringify(planCopy(getProject()).room) !== JSON.stringify(current.sent.room)) throw Error("Die Raummaße wurden inzwischen am PC geändert. Die Änderungen passen nicht mehr.");
      const includePhotos = current.includePhotos !== false;
      const returned = includePhotos ? plan : planWithoutPhotos(plan);
      if (!includePhotos) {
        const names = new Map(current.sent.fixtures.map(item => [item.id, item.name]));
        returned.fixtures = returned.fixtures.filter(item => names.has(item.id)).map(item => ({...item, name: names.get(item.id)}));
      }
      merged = mergePlan(project, planChanges(current.sent, returned), {includePhotos});
    } catch (error) {
      status.textContent = error.message;
      actions.append(button("Schließen", hide));
      return;
    }
    status.textContent = merged.count ? "Prüfe die Liste vor der Übernahme. Neue Geräte kannst du anschließend im Patch zuordnen." : "Es gibt nichts zu übernehmen.";
    const list = el("ul", "", "pgb-ai-findings");
    const row = (kind, name) => { const item = el("li"); const label = el("strong", name); label.dataset.localized = ""; item.append(label, el("small", kind)); return item; };
    list.append(...merged.fixtures.map(item => row("Gerät", item.name)), ...merged.addedFixtures.map(item => row("Neues Gerät", item.name)), ...merged.overlays.map(item => row(item.to ? "Objekt" : "Objekt gelöscht", (item.to ?? item.from).name || (item.to ?? item.from).kind)),
      ...merged.added.map(item => row("Neues Objekt", item.name || item.kind)), ...merged.cables.map(({from, to}) => row(!to ? "Kabel gelöscht" : from ? "Kabel" : "Neues Kabel", (to ?? from).name)), ...(merged.cableData ? [row("Kabelplan", "Leistungen und Reserve")] : []),
      ...merged.targets.map(item => row(item.from ? "Zielpunkt" : "Neuer Zielpunkt", item.to.name)));
    body.append(list);
    if (merged.skipped.length) body.append(el("p", `Nicht übernommen, weil inzwischen am PC geändert: ${merged.skipped.join(", ")}.`));
    actions.append(button(merged.count ? "Verwerfen" : "Schließen", hide));
    if (merged.count) actions.append(button("Übernehmen", () => {
      try { apply(merged); hide(); applied(); } catch (error) { status.textContent = error.message; }
    }, "lk-primary"));
  }
  return {open, review, close() { stop(); hide(); }};
}
