// First start: what the AI does and does not do, before anything is downloaded. Shown once; Settings → KI opens it again.
import {attachIcon} from "./icons.mjs";

const el = (tag, text = "", className = "") => { const node = document.createElement(tag); if (text) node.textContent = text; if (className) node.className = className; return node; };
export const noticePoints = Object.freeze([
  ["monitor", "Läuft auf diesem Computer", "Dein Projekt und deine Fotos gehen für die KI nicht ins Internet. Braucht LUMI etwas aus dem Internet, fragt LUMI vorher jedes Mal und zeigt, was gesendet wird. Nur dein Feedback speichert PGB Light nach der Anmeldung in eurer Cloud, abschaltbar unter Einstellungen → KI."],
  ["alert", "Kann sich irren", "Prüfe Antworten und Vorschläge, vor allem bei Strom, Traversen und Sicherheit."],
  ["lock", "Kann kein Licht live steuern", "Die KI startet selbst keine Cues, bewegt keine Scheinwerfer und sendet keine DMX-Werte. Live steuerst immer nur du."],
  ["check", "Schlägt nur vor", "Du siehst jede Änderung vorher, übernimmst sie selbst und kannst sie zurücknehmen."],
  ["download", "Einmaliger Download", "LUMI Basic lädt beim ersten Start etwa 2,5 GB. Unter Einstellungen → KI siehst du die Empfehlung für deinen Rechner und kannst Standard (5 GB) oder Pro (9 GB) wählen. Die Bild-KI bleibt separat."]
]);

/** Resolves to "use", "without" or null (closed without an answer; the question comes again next time). */
export function askAboutAi(root, {again = false} = {}) {
  return new Promise(resolve => {
    const dialog = el("dialog", "", "pgb-ai-dialog pgb-ai-notice"), head = el("header"), list = el("ul"), actions = el("div", "", "lp-dialog-actions"), mark = el("span", "", "pgb-ai-notice-mark"), title = el("h2", "KI in PGB Light");
    title.id = "pgb-ai-notice-title";
    dialog.setAttribute("aria-labelledby", title.id);
    attachIcon(mark, "bot");
    const words = el("div");
    words.append(title, el("p", "PGB Light kann dir mit künstlicher Intelligenz (KI) helfen: Fragen beantworten, Fehler suchen, Bühne, Licht und Effekte vorbereiten."));
    head.append(mark, words);
    for (const [icon, heading, text] of noticePoints) {
      const item = el("li"), sign = el("span"), part = el("div");
      attachIcon(sign, icon);
      part.append(el("b", heading), el("p", text));
      item.append(sign, part);
      list.append(item);
    }
    const finish = answer => { dialog.close(); dialog.remove(); resolve(answer); };
    const choose = (label, answer, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", () => finish(answer)); return node; };
    const use = again ? choose("Schließen", null, "lk-primary") : choose("KI verwenden", "use", "lk-primary");
    actions.append(...(again ? [] : [choose("Ohne KI starten", "without")]), use);
    dialog.append(head, list, el("p", "Du kannst das jederzeit unter Einstellungen → KI ändern. LUMI arbeitet auch ohne den Download, versteht dann aber weniger.", "lp-caption"), actions);
    dialog.addEventListener("cancel", event => { event.preventDefault(); finish(null); });
    root.append(dialog);
    dialog.showModal();
    use.focus();
  });
}
