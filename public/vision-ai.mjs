// Settings card of the picture AI: an extra model that recognises devices and a stage on photos. Loaded only on request.
import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";

const el = (tag, text = "", className = "") => { const node = document.createElement(tag); if (text) node.textContent = text; if (className) node.className = className; return node; };
const gigabytes = bytes => (bytes / 1e9).toLocaleString(uiLocale, {minimumFractionDigits: 1, maximumFractionDigits: 1});

export function mountVisionAi(container, {request}) {
  const card = el("section", "", "pgb-builtin-ai"), words = el("div", "", "pgb-builtin-ai-text"), title = el("strong", "Bild-KI"), detail = el("span", "Wird geprüft …", "pgb-builtin-ai-detail"), progress = el("progress", "", "pgb-builtin-ai-progress"), actions = el("div", "", "pgb-builtin-ai-actions"), note = el("p", "", "pgb-builtin-ai-note");
  card.setAttribute("aria-live", "polite");
  progress.max = 1;
  const action = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };
  const load = action("Bild-KI herunterladen", () => call("download"), "pgb-builtin-ai-download"), stop = action("Download stoppen", () => call("cancel")), remove = action("Bild-KI entfernen", async () => { if (await ask("Bild-KI von diesem Computer entfernen? Sie kann jederzeit erneut geladen werden.", "Entfernen")) call("remove"); });
  words.append(title, detail);
  actions.append(load, stop, remove);
  card.append(words, progress, actions, note);
  container.replaceChildren(card);
  let timer = null;
  function render({supported, installed, download, model, error, memoryWarning}) {
    clearTimeout(timer);
    const size = gigabytes(model.size), share = download ? Math.min(1, download.received / download.total) : 0;
    card.dataset.state = download ? "download" : installed ? "ready" : "missing";
    title.textContent = installed ? "Bild-KI · bereit" : download ? "Bild-KI wird geladen …" : "Bild-KI für Fotos (freiwillig)";
    detail.textContent = !supported ? "Für diesen Computer gibt es die Bild-KI nicht." : download ? download.stage === "verify" ? "Datei wird geprüft …" : `${gigabytes(download.received)} von ${size} GB · ${Math.floor(share * 100)} %` : installed ? `${model.name} · läuft auf diesem Computer, ohne Internet` : `Erkennt Geräte und den Bühnenaufbau auf Fotos. Einmalig ${size} GB laden.`;
    progress.hidden = !download;
    progress.value = share;
    load.hidden = !supported || installed || Boolean(download);
    stop.hidden = !download;
    remove.hidden = !installed;
    note.textContent = error || (supported ? memoryWarning || (installed ? "" : `Modell: ${model.name} (${model.vendor}, Lizenz ${model.license}). Empfohlen sind 16 GB Arbeitsspeicher. Eine Auswertung kann ein paar Minuten dauern.`) : "");
    note.dataset.error = String(Boolean(error));
    if (download) timer = setTimeout(refresh, 800);
  }
  async function call(name) { try { render(await request(`/ai/vision/${name}`, {})); } catch (error) { note.textContent = error.message; note.dataset.error = "true"; } }
  const refresh = () => call("status");
  void refresh();
  return {refresh};
}
