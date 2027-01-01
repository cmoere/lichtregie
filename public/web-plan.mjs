// The stage and cable plan on the web (site/kabelplan) and "Mit PGB Light Software anmelden":
// uploading the plan, fetching what was changed there, and handing over the sign-in after asking.
import {localize} from "./i18n.mjs";
import {planChanges, planCopy, readPlan} from "./plan-edit.mjs";

const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});
const named = (tag, text) => { const node = el(tag, text); node.dataset.localized = ""; return node; };
const button = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };
const pages = {kabelplan: "Bühne und Kabel", szenenplan: "Online-Szenenplan"};
const stamp = time => new Date(time).toLocaleString(document.documentElement.lang === "en" ? "en-GB" : "de-DE", {dateStyle: "short", timeStyle: "short"});

/**
 * request(action, body) talks to /firebase/plan. getProject() as in plan-browser.mjs; review(current, plan, done)
 * shows the changes for confirmation. openPage(url) opens the default browser, revised(before, after) reports a new revision.
 */
export function createWebPlan({request, getProject, review, openPage, openCloud, locked = () => false, revised = () => {}, tell}) {
  let dialog = null;
  let waiting = "";

  function shell(title) {
    dialog?.remove();
    dialog = el("dialog", "", "pgb-phone-dialog");
    const heading = el("h2", title);
    heading.id = "pgb-web-plan-title";
    dialog.setAttribute("aria-labelledby", heading.id);
    const status = el("p");
    status.setAttribute("role", "status");
    const body = el("div", "", "pgb-ai-results"), actions = el("div", "", "lp-dialog-actions");
    dialog.append(heading, status, body, actions);
    const mine = dialog;
    dialog.addEventListener("cancel", event => { event.preventDefault(); hide(); });
    // Locking the app closes open dialogs from outside.
    dialog.addEventListener("close", () => { if (dialog === mine) hide(); });
    (document.querySelector("#lps") ?? document.body).append(dialog);
    dialog.showModal();
    return {status, body, actions, open: () => dialog === mine};
  }
  function hide() { const old = dialog; dialog = null; old?.close(); old?.remove(); }
  const closing = (label = "Schließen") => button(label, hide);
  const signIn = () => button("Anmelden", () => { hide(); openCloud(); }, "lk-primary");
  const facts = rows => { const list = el("dl", "", "pgb-web-facts"); for (const [label, value] of rows) list.append(el("dt", label), named("dd", value)); return list; };

  function failed({status, body, actions}, error) {
    status.textContent = error.message;
    body.replaceChildren();
    actions.replaceChildren(closing(), ...(error.signIn ? [signIn()] : []));
  }

  /** A page asked for the sign-in. Nothing happens without the confirmation here. */
  async function askSignIn(page) {
    if (!Object.hasOwn(pages, page)) return;
    if (locked()) { waiting = page; return; }
    waiting = "";
    const view = shell("Im Web anmelden");
    view.status.textContent = "Konto wird geprüft …";
    view.actions.append(closing("Abbrechen"));
    try {
      const {signedIn, editor, email, organization} = await request("status");
      if (!view.open()) return;
      view.status.textContent = "Eine Webseite von PGB Light möchte dich mit dem Konto dieses Computers anmelden. Bestätige nur, wenn du gerade selbst dort auf „Mit PGB Light Software anmelden“ gedrückt hast.";
      const rows = [["Seite", localize(pages[page])]];
      if (signedIn) rows.push(["Konto", email ?? ""], ["Organisation", organization ?? ""]);
      view.body.append(facts(rows), el("p", editor || !signedIn ? "Danach öffnet sich die Seite in deinem Standardbrowser. Du bleibst dort angemeldet, bis du dich abmeldest." : "Dein Konto darf nur lesen. Melde dich auf der Webseite mit Benutzername oder E-Mail und Passwort an.", "lp-caption"));
      const accept = button("Anmelden", () => void openWeb(page), "lk-primary");
      if (editor || !signedIn) view.actions.append(accept);
      view.actions.firstElementChild.focus();
    } catch (error) { if (view.open()) failed(view, error); }
  }

  async function openWeb(page) {
    const view = shell("Im Web anmelden");
    view.status.textContent = "Anmeldung wird übergeben …";
    view.actions.append(closing("Abbrechen"));
    try {
      const {url} = await request("web-login", {page});
      if (!view.open()) return;
      openPage(url);
      hide();
      tell("Die Seite öffnet sich im Browser. Du bist dort gleich angemeldet.");
    } catch (error) { if (view.open()) failed(view, error); }
  }

  async function showCode(page) {
    const view = shell("Auf dem Handy öffnen");
    view.status.textContent = "Code wird erstellt …";
    view.actions.append(closing());
    try {
      const {image, email} = await request("web-login-code", {page});
      if (!view.open()) return;
      view.status.textContent = "Scanne den Code mit deinem eigenen Handy oder Tablet. Es wird dort mit deinem Konto angemeldet. Der Code gilt drei Minuten und nur einmal.";
      const code = el("div", "", "pgb-phone-code");
      code.append(Object.assign(new Image(320, 320), {src: image, alt: localize("QR-Code für die Anmeldung")}));
      view.body.append(code, facts([["Konto", email]]));
    } catch (error) { if (view.open()) failed(view, error); }
  }

  const counted = ({stage, sent}) => {
    if (!stage || !sent) return 0;
    try { return planChanges(readPlan(sent), readPlan(stage)).count; } catch { return 1; }
  };

  async function open() {
    const view = shell("Online-Plan");
    view.status.textContent = "Online-Plan wird geprüft …";
    view.actions.append(closing());
    try {
      const answer = await request("stage");
      if (view.open()) show(view, answer);
    } catch (error) { if (view.open()) failed(view, error); }
  }

  function show(view, answer) {
    const {stage, updatedAt, organization, editor} = answer, count = counted(answer), {projectName} = getProject();
    view.status.textContent = !stage ? "Hier legst du deinen Bühnen- und Kabelplan ins Web. Andere aus deiner Organisation sehen ihn dort, und wer bearbeiten darf, kann Geräte, Objekte und Kabel ändern."
      : count ? `Neue Änderungen im Web: ${count}.` : "Im Web wurde seit dem letzten Hochladen nichts geändert.";
    const rows = [["Organisation", organization ?? ""]];
    if (stage) rows.push(["Plan im Web", stage.name || "–"], ["Stand", updatedAt ? stamp(updatedAt) : "–"]);
    view.body.replaceChildren(facts(rows), ...(!editor ? [el("p", "Zum Hochladen brauchst du die Rolle Administrator oder Bearbeitung.", "lp-caption")] : []));
    const localName = planCopy(getProject()).name;
    const foreign = stage && stage.name !== localName && stage.name !== localName.slice(0, 60).trimEnd();
    const upload = () => {
      if (!count && !foreign) return void send(view, answer);
      view.status.textContent = count ? `Neue Änderungen im Web: ${count}. Beim Hochladen gehen sie verloren.` : `Im Web liegt der Plan eines anderen Projekts. Beim Hochladen wird er durch „${projectName}“ ersetzt.`;
      view.actions.replaceChildren(closing("Abbrechen"), button("Trotzdem hochladen", () => void send(view, answer), "lk-primary"));
    };
    const fetchChanges = () => {
      if (foreign) {
        view.status.textContent = "Die Änderungen gehören zu einem anderen Projekt. Öffne zuerst das passende Projekt.";
        return;
      }
      hide();
      review({project: getProject().project, sent: readPlan(answer.sent)}, readPlan(stage), () => void send(null, answer));
    };
    if (stage && editor) view.body.append(button("Im Web öffnen", () => void openWeb("kabelplan")), button("Auf dem Handy öffnen", () => void showCode("kabelplan")));
    view.actions.replaceChildren(closing(), ...(editor ? [button("Plan hochladen", upload, count ? "" : "lk-primary")] : []), ...(count ? [button(`Änderungen holen (${count})`, fetchChanges, "lk-primary")] : []));
  }

  /** view null: in the background after the changes were taken over. */
  async function send(view, {revision}) {
    if (view) { view.status.textContent = "Plan wird hochgeladen …"; view.actions.replaceChildren(closing()); }
    try {
      const {project: _project, ...source} = getProject();
      const saved = await request("save-stage", {plan: {revision, stage: planCopy(source)}});
      revised(revision, saved.revision);
      if (view?.open()) show(view, await request("stage"));
      tell(view ? "Der Plan ist im Web." : "Änderungen übernommen. Der Plan im Web ist auf demselben Stand.");
    } catch (error) { if (view?.open()) failed(view, error); else tell(error.message, "warning"); }
  }

  return {open, openWeb, askSignIn, unlocked() { if (waiting && !locked()) void askSignIn(waiting); }};
}
