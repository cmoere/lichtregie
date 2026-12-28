// Settings → AI: what the AI helper remembered from feedback, with a switch and a way to delete it.
import {ask} from "./ask-dialog.mjs";
import {attachIcon} from "./icons.mjs";
import {plainText} from "./ai-text.mjs";
import {localize} from "./i18n.mjs";

const el = (tag, text = "", className = "") => { const node = document.createElement(tag); if (text) node.textContent = text; if (className) node.className = className; return node; };
const raw = (tag, text, className = "") => { const node = el(tag, text, className); node.dataset.localized = ""; return node; };
const words = {meaning: "bedeutet", fact: "Korrektur", good: "Gute Antwort"};

/** cloud() → {organization, stored, at, error}; signIn() opens the sign-in; sync() joins now. */
export function mountLearning(container, learning, {cloud = () => ({organization: ""}), signIn = () => {}, sync = () => {}} = {}) {
  const card = el("section", "", "pgb-builtin-ai pgb-learned"), head = el("div", "", "pgb-builtin-ai-text"), detail = el("span", "", "pgb-builtin-ai-detail"), label = el("label", "", "pgb-builtin-ai-auto"), box = Object.assign(el("input"), {type: "checkbox"}), list = el("ul"), clear = el("button", "Alles vergessen");
  head.append(el("strong", "Aus Feedback lernen"), detail);
  const share = el("label", "", "pgb-builtin-ai-auto"), shareBox = Object.assign(el("input"), {type: "checkbox"}), state = el("p", "", "pgb-learned-cloud"), login = el("button", "Anmelden …");
  share.append(shareBox, el("span", "In der Cloud speichern und mit dem Team teilen"));
  login.type = "button";
  login.addEventListener("click", signIn);
  shareBox.addEventListener("change", () => { learning.cloud = shareBox.checked; void sync(); });
  state.setAttribute("role", "status");
  label.append(box, el("span", "Der KI-Helfer merkt sich Korrekturen und gute Antworten"));
  clear.type = "button";
  box.addEventListener("change", () => { learning.on = box.checked; });
  clear.addEventListener("click", async () => { if (await ask(cloud().stored && learning.cloud ? "Alles vergessen, was der KI-Helfer gelernt hat? Das gilt auch in der Cloud für dein ganzes Team." : "Alles vergessen, was der KI-Helfer aus deinem Feedback gelernt hat?", "Vergessen")) learning.clear(); });
  card.append(head, label, share, state, login, list, clear);
  container.replaceChildren(card);
  function draw() {
    const items = learning.items();
    box.checked = learning.on;
    const {organization, stored, error} = cloud();
    detail.textContent = "Bei ähnlichen Fragen nutzt der KI-Helfer deine Korrekturen. Das Sprachmodell selbst wird nicht verändert.";
    shareBox.checked = learning.cloud;
    shareBox.disabled = !learning.on;
    login.hidden = !learning.cloud || Boolean(organization) || Boolean(error);
    state.textContent = !learning.cloud ? "Bleibt auf diesem Computer." : error ? `Die Cloud ist gerade nicht erreichbar: ${error}` : !organization ? "Noch nur auf diesem Computer. Melde dich an, dann wird es in der Cloud gespeichert." :
      stored ? `Gespeichert in der Cloud von „${organization}“. Alle im Team profitieren davon.` : `Geladen aus der Cloud von „${organization}“. Zum Speichern ist die Rolle Bearbeitung nötig.`;
    list.hidden = clear.hidden = !items.length;
    list.replaceChildren(...items.map(item => {
      const row = el("li"), part = el("div"), remove = el("button");
      const text = plainText(item.text).replace(/\s+/g, " ");
      part.append(...(item.kind === "style" ? [el("b", item.text === "short" ? "Kürzere Antworten" : "Ausführlichere Antworten")] : [raw("b", `„${item.question}“`), raw("span", `${localize(words[item.kind])}: ${text.length > 160 ? `${text.slice(0, 157)} …` : text}`)]));
      remove.type = "button";
      remove.title = "Vergessen";
      remove.setAttribute("aria-label", "Vergessen");
      attachIcon(remove, "close");
      remove.addEventListener("click", () => learning.remove(item.id));
      row.append(part, remove);
      return row;
    }));
  }
  learning.onChange(draw);
  draw();
  return {refresh: draw};
}
