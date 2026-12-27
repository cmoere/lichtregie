// Shared setup card for the built-in AI: shows whether the language model is on this
// computer, downloads it on request (with progress, resumable) and can remove it again.
import {ask} from "./ask-dialog.mjs";
const route = "/ai/builtin/";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

const gigabytes = bytes => (bytes / 1e9).toLocaleString("de-DE", {minimumFractionDigits: 1, maximumFractionDigits: 1});

export function mountBuiltinAi(container, {request, onChange, compact = false} = {}) {
  const card = element("section", "pgb-builtin-ai" + (compact ? " is-compact" : ""));
  card.setAttribute("aria-live", "polite");
  const head = element("div", "pgb-builtin-ai-head");
  const icon = element("span", "pgb-builtin-ai-icon");
  icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>`;
  const text = element("div", "pgb-builtin-ai-text");
  const title = element("strong", "", "Eingebaute KI");
  const detail = element("span", "pgb-builtin-ai-detail", "Wird geprüft …");
  text.append(title, detail);
  head.append(icon, text);
  const progress = element("progress", "pgb-builtin-ai-progress");
  progress.max = 1;
  progress.hidden = true;
  const actions = element("div", "pgb-builtin-ai-actions");
  const download = element("button", "pgb-builtin-ai-download", "KI-Modell herunterladen");
  download.type = "button";
  const cancel = element("button", "", "Download stoppen");
  cancel.type = "button";
  const remove = element("button", "pgb-builtin-ai-remove", "Modell entfernen");
  remove.type = "button";
  actions.append(download, cancel, remove);
  const autoLabel = element("label", "pgb-builtin-ai-auto");
  const autoBox = element("input");
  autoBox.type = "checkbox";
  autoLabel.append(autoBox, document.createTextNode(" Automatisch herunterladen und aktuell halten"));
  const note = element("p", "pgb-builtin-ai-note");
  card.append(head, progress, actions, autoLabel, note);
  container.replaceChildren(card);

  let state = null;
  let timer = null;
  let disposed = false;
  let lastInstalled = null;

  function render(next) {
    state = next;
    const {installed, download: running, model, error, memoryWarning} = next;
    // Before the notice about the AI was answered nothing loads by itself.
    const size = `${gigabytes(model.size)} GB`, auto = next.auto !== false && next.asked !== false;
    card.dataset.state = running ? "download" : installed ? "ready" : "missing";
    title.textContent = installed ? "Eingebaute KI · bereit" : running ? "KI-Modell wird geladen …" : "Eingebaute KI · Modell fehlt";
    if (running) {
      const share = running.total ? running.received / running.total : 0;
      progress.hidden = false;
      progress.value = running.stage === "verify" ? 1 : share;
      detail.textContent = running.stage === "verify" ? "Datei wird geprüft …" : running.stage === "check" ? "Bisheriger Download wird fortgesetzt …" :
        `${gigabytes(running.received)} von ${size} · ${Math.floor(share * 100)} %`;
    } else {
      progress.hidden = true;
      detail.textContent = installed ? `${model.name} · läuft auf diesem Computer, ohne Internet` :
        auto ? `Wird automatisch geladen (${size}) – danach kostenlos und offline` :
        `Einmalig ${size} laden – danach kostenlos und offline`;
    }
    if (running?.automatic) title.textContent = "KI wird automatisch geladen …";
    autoBox.checked = auto;
    autoLabel.hidden = installed;
    download.hidden = installed || Boolean(running) || auto;
    cancel.hidden = !running;
    remove.hidden = !installed || compact;
    note.textContent = error || memoryWarning || (installed ? "" :
      `Modell: ${model.name} (${model.vendor}, Lizenz ${model.license}). Wird von Hugging Face geladen und per Prüfsumme kontrolliert. Fragen und Dokumente verlassen den Computer nicht.`);
    note.dataset.error = String(Boolean(error));
    if (lastInstalled !== null && lastInstalled !== installed) onChange?.(next);
    lastInstalled = installed;
    clearTimeout(timer);
    if (!disposed && (running || (!installed && auto))) timer = setTimeout(refresh, running ? 800 : 5000);
  }

  async function call(action) {
    try {
      render(await request(route + action, action === "status" ? {} : {}));
    } catch (error) {
      note.textContent = error.message || "Die eingebaute KI ist nicht erreichbar.";
      note.dataset.error = "true";
    }
  }
  const refresh = () => call("status");

  download.addEventListener("click", () => call("download"));
  cancel.addEventListener("click", () => call("cancel"));
  autoBox.addEventListener("change", () => call(autoBox.checked ? "auto-on" : "auto-off"));
  remove.addEventListener("click", async () => {
    if (await ask("KI-Modell von diesem Computer entfernen? Es kann jederzeit erneut geladen werden.")) call("remove");
  });
  refresh();
  return {refresh, get state() { return state; }, dispose() { disposed = true; clearTimeout(timer); }};
}
