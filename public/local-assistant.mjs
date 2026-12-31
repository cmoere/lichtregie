import {ask} from "./ask-dialog.mjs";
import {uiLocale} from "./i18n.mjs";
import {mountBuiltinAi} from "./builtin-ai.mjs";
import {attachPhonePhoto} from "./phone-photo.mjs";
const base = "/local-assistant/";
const storageKey = "pgb-light-local-assistant-v1";
const textLimit = 150_000;
const sourceBudget = 16_000;
const fileLimit = 8 * 1024 * 1024;
const imageLimit = 5 * 1024 * 1024;
const textExtensions = ".docx,.txt,.md,.csv,.tsv,.log,.json";
const imageTypes = ["image/png", "image/jpeg", "image/webp"];
const scopeLabels = {manufacturer: "Hersteller", model: "Exaktes Modell", firmware: "Firmware", mode: "DMX-Modus"};
const kindNames = {correction: "Korrektur", profile: "Geräteprofil", document: "Quellenauszug", alias: "Funktionssynonym", solution: "Bestätigte Lösung"};
const reviewStates = {draft: "Entwurf", active: "Freigegeben", rejected: "Abgelehnt", withdrawn: "Zurückgezogen", archived: "Archiviert"};
const scopeInputs = () => Object.entries(scopeLabels).map(([key, label]) => `<label>${label} <input name="${key}" maxlength="160"></label>`).join("");
const scopeFrom = fields => Object.fromEntries(Object.keys(scopeLabels).map(name => [name, fields[name].value.trim()]));
const scopeText = scope => Object.values(scope).filter(Boolean).join(" · ");
const sourceText = source => [source.name, source.page && `S. ${source.page}`, source.table].filter(Boolean).join(" · ");
const displayDate = value => new Date(value).toLocaleString(uiLocale);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action) {
  const node = element("button", label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function readState() {
  const empty = {model: "", sources: [], corrections: [], answers: []};
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (!data) return empty;
    const valid = entry => typeof entry?.id === "string" && typeof entry.name === "string" && typeof entry.text === "string";
    return {
      model: typeof data.model === "string" ? data.model : "",
      sources: Array.isArray(data.sources) ? data.sources.filter(valid).slice(0, 12) : [],
      corrections: Array.isArray(data.corrections) ? data.corrections.filter(valid).slice(0, 24) : [],
      answers: Array.isArray(data.answers) ? data.answers.filter(valid).slice(0, 30) : []
    };
  } catch {
    return empty;
  }
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Die Datei konnte nicht gelesen werden."));
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.readAsDataURL(file);
  });
}

function keywords(question) {
  return [...new Set(question.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(word => word.length >= 4) ?? [])];
}

function excerpt(text, limit, terms) {
  if (text.length <= limit) return text;
  const step = Math.min(1400, limit - 80);
  const count = Math.max(1, Math.floor((limit - 26) / (step + 5)));
  const sections = [];
  for (let offset = 0; offset < text.length; offset += step) {
    const part = text.slice(offset, offset + step);
    const lowercase = part.toLocaleLowerCase();
    const score = terms.reduce((sum, term) => sum + Number(lowercase.includes(term)), 0);
    sections.push({offset, part, score});
  }
  const selected = sections.sort((a, b) => b.score - a.score).slice(0, count).sort((a, b) => a.offset - b.offset);
  return "[Auszug]\n" + selected.map(section => section.part.trim()).join("\n[…]\n");
}

function recentHistory(conversation) {
  const history = [];
  let length = 0;
  for (const turn of conversation.slice(-4).reverse()) {
    if (!turn.answer || turn.scope) continue;
    const answer = turn.answer.slice(0, 6000);
    if (length + turn.question.length + answer.length > 7200) break;
    history.unshift({role: "user", content: turn.question}, {role: "assistant", content: answer});
    length += turn.question.length + answer.length;
  }
  return history;
}

function record(name, text) {
  return {id: crypto.randomUUID(), name, text};
}

function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], {type: "application/json"}));
  const link = element("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountLocalAssistant(container, {apiKey}) {
  container.classList.add("pgb-assistant");
  container.innerHTML = `
    <header class="pgb-assistant-header">
      <p>Fragen zur Lichttechnik klären und eigene Quellen auf diesem Rechner auswerten.</p>
      <div class="pgb-assistant-model">
        <div data-la-builtin></div>
        <label>KI-Modell <select data-la-model disabled><option value="">Modelle werden beim Öffnen geprüft</option></select></label>
        <button type="button" data-la-refresh>Erneut prüfen</button>
        <p data-la-status role="status">Die eingebaute KI läuft auf diesem Computer.</p>
      </div>
    </header>
    <div class="pgb-assistant-layout">
      <section class="pgb-assistant-chat" aria-label="Chat mit LUMI">
        <header class="pgb-assistant-section-header">
          <h3>Chat mit LUMI</h3>
          <button type="button" data-la-new disabled>Neuer Chat</button>
        </header>
        <div class="pgb-assistant-log" data-la-log role="log" aria-label="Chatverlauf" tabindex="0">
          <p data-la-empty>Hallo, ich bin LUMI! Was möchtest du über deine Geräte wissen? Du kannst mir auch ein Handbuch oder ein Foto zeigen.</p>
        </div>
        <form class="pgb-assistant-form" data-la-form>
          <label>Nachricht <textarea name="question" rows="3" maxlength="4000" required placeholder="Was möchtest du wissen? Enter sendet, Umschalt+Enter neue Zeile, ↑ holt die letzte Frage zurück. Bilder einfügen (Strg/Cmd+V) oder hineinziehen."></textarea></label>
          <details data-la-chat-scope>
            <summary>Freigegebenes Gerätewissen abrufen</summary>
            <fieldset class="pgb-assistant-fields">
              <legend>Gerätebezug</legend>
              ${scopeInputs()}
              <span class="pgb-assistant-muted">Fülle für den Abgleich alle vier Felder aus.</span>
            </fieldset>
          </details>
          <p data-la-image-help>Bildanhänge benötigen ein Modell mit Bildunterstützung.</p>
          <div class="pgb-assistant-actions">
            <button type="button" data-la-image-button disabled>Bild anhängen</button>
            <input data-la-image-file type="file" accept="image/png,image/jpeg,image/webp" hidden>
            <span data-la-image-name></span>
            <button type="button" data-la-image-remove hidden>Bild entfernen</button>
            <button type="button" data-la-abort hidden>Abbrechen</button>
            <button class="pgb-assistant-send" type="submit" data-la-send disabled>Senden</button>
          </div>
          <p data-la-chat-status role="status"></p>
        </form>
      </section>
      <aside class="pgb-assistant-library" aria-label="Lokales Wissen">
        <section class="pgb-assistant-section">
          <h3>Quellen</h3>
          <p>Wähle die Quellen für die nächste Frage. Lange Dokumente werden in Auszügen verwendet.</p>
          <form class="pgb-assistant-upload" data-la-upload>
            <label>Dokument <input name="file" type="file" accept="${textExtensions}" required></label>
            <button type="submit">Datei hinzufügen</button>
          </form>
          <p data-la-pdf>TXT, MD, CSV, TSV, LOG und JSON in UTF-8. PDF wird beim Öffnen geprüft.</p>
          <details data-la-source-details>
            <summary>Quelltext einfügen</summary>
            <form data-la-source-form class="pgb-assistant-stack">
              <label>Titel <input name="title" maxlength="180" required></label>
              <label>Quelltext <textarea name="text" rows="4" maxlength="${textLimit}" required></textarea></label>
              <button type="submit">Quelle speichern</button>
            </form>
          </details>
          <ul data-la-sources></ul>
          <div class="pgb-assistant-actions">
            <button type="button" data-la-sources-export>Quellen sichern</button>
            <button type="button" data-la-sources-import>Quellen übernehmen</button>
            <input data-la-sources-file type="file" accept=".json,application/json" hidden>
          </div>
        </section>
        <section class="pgb-assistant-section">
          <details data-la-saved-details>
            <summary>Gespeicherte Antworten</summary>
            <ul data-la-saved></ul>
          </details>
        </section>
        <p data-la-library-status role="status"></p>
      </aside>
    </div>
    <section class="pgb-assistant-section pgb-assistant-knowledge" aria-labelledby="pgb-knowledge-heading">
      <header class="pgb-assistant-section-header">
        <h3 id="pgb-knowledge-heading">KI-Wissen &amp; Lernhistorie</h3>
        <div class="pgb-assistant-actions">
          <button type="button" data-la-knowledge-new>Wissenseintrag erfassen</button>
          <button type="button" data-la-knowledge-export>Sicherung exportieren</button>
          <button type="button" data-la-knowledge-import>Sicherung importieren</button>
          <input data-la-knowledge-file type="file" accept=".json,application/json" hidden>
          <button type="button" data-la-knowledge-rebuild>Index neu erstellen</button>
        </div>
      </header>
      <p data-la-knowledge-metrics></p>
      <p data-la-knowledge-index></p>
      <p data-la-knowledge-status role="status"></p>
      <details data-la-knowledge-filters>
        <summary>Wissenseinträge filtern</summary>
        <form data-la-knowledge-search class="pgb-assistant-stack">
          <div class="pgb-assistant-fields">
            <label>Volltext oder Funktionssynonym <input name="search" maxlength="240"></label>
            ${scopeInputs()}
            <label>Quelle <input name="source" maxlength="240"></label>
            <label>Funktionsgruppe <input name="group" maxlength="160"></label>
            <label>Prüfstatus <select name="status"><option value="">Alle</option>
              ${Object.entries(reviewStates).map(([value, name]) => `<option value="${value}">${name}</option>`).join("")}</select></label>
          </div>
          <div class="pgb-assistant-actions"><button type="submit">Filtern</button><button type="reset">Filter zurücksetzen</button></div>
        </form>
      </details>
      <details data-la-correction-details>
        <summary>Wissensentwurf bearbeiten</summary>
        <form data-la-correction-form class="pgb-assistant-stack">
          <div class="pgb-assistant-fields">
            <label>Art <select name="kind">${Object.entries(kindNames).filter(([value]) => value !== "profile").map(([value, name]) => `<option value="${value}">${name}</option>`).join("")}</select></label>
            <label>Titel <input name="title" maxlength="180" required></label>
            <label>Fachlicher Schlüssel <input name="topic" maxlength="180" placeholder="z. B. Kanal 1"></label>
            <label>Funktionsgruppe <input name="group" maxlength="160"></label>
            ${scopeInputs()}
          </div>
          <label>Korrigierte oder bestätigte Angabe <textarea name="text" rows="4" maxlength="16000" required></textarea></label>
          <div class="pgb-assistant-fields">
            <label>Quelle <input name="source" maxlength="240"></label>
            <label>Quellen-ID oder Link <input name="sourceId" maxlength="2000"></label>
            <label>Seite <input name="page" maxlength="80"></label>
            <label>Tabellenbereich <input name="table" maxlength="160"></label>
            <label>SHA-256 der Quelle <input name="checksum" maxlength="64" pattern="[a-fA-F0-9]{64}"></label>
            <label>Bearbeitet von <input name="author" maxlength="160" required></label>
            <label>Lokale Modellversion <input name="modelVersion" maxlength="180"></label>
            <label>Profil-ID <input name="profileId" maxlength="180"></label>
            <label>Profilversion <input name="profileVersion" maxlength="80"></label>
          </div>
          <label>Originalwert <textarea name="original" rows="2" maxlength="6000"></textarea></label>
          <label>KI-Vorschlag <textarea name="proposal" rows="2" maxlength="6000"></textarea></label>
          <label>Begründung <textarea name="reason" rows="2" maxlength="2000"></textarea></label>
          <p>Ein Entwurf wird erst nach fachlicher Freigabe mit Gerätebezug, Quelle und Begründung abgerufen.</p>
          <button type="submit">Entwurf speichern</button>
        </form>
      </details>
      <form data-la-knowledge-review class="pgb-assistant-stack" hidden>
        <p data-la-knowledge-review-title></p>
        <div class="pgb-assistant-fields">
          <label>Geprüft von <input name="actor" maxlength="160" required></label>
          <label>Prüfvermerk <input name="note" maxlength="2000"></label>
        </div>
        <label class="pgb-assistant-confirm"><input type="checkbox" name="confirm" required> Ich bestätige diese Änderung der Lernhistorie.</label>
        <div class="pgb-assistant-actions"><button type="submit">Anwenden</button><button type="button" data-la-knowledge-cancel>Abbrechen</button></div>
      </form>
      <details data-la-legacy-details hidden>
        <summary>Frühere unzugeordnete Korrekturen</summary>
        <ul data-la-corrections></ul>
      </details>
      <ul class="pgb-assistant-knowledge-list" data-la-knowledge-entries></ul>
    </section>`;
  const field = name => container.querySelector(`[data-la-${name}]`);
  const elements = Object.fromEntries(["model", "refresh", "status", "new", "log", "empty", "form", "image-help",
    "image-button", "image-file", "image-name", "image-remove", "abort", "send", "chat-status", "upload", "pdf",
    "source-details", "source-form", "sources", "correction-details", "correction-form", "corrections", "saved-details",
    "saved", "library-status", "chat-scope", "legacy-details", "sources-export", "sources-import", "sources-file",
    "knowledge-new", "knowledge-export", "knowledge-import", "knowledge-file", "knowledge-rebuild", "knowledge-metrics",
    "knowledge-index", "knowledge-status", "knowledge-search", "knowledge-review", "knowledge-review-title", "knowledge-cancel",
    "knowledge-entries"].map(name => [name, field(name)]));
  const state = readState();
  const selectedSources = new Set(state.sources.filter(source => source.selected).map(source => source.id).slice(0, 8));
  const conversation = [];
  const questionInput = elements.form.elements.question;
  let modelDetails;
  let phoneButton;
  let statusRequest;
  let activeRequest;
  let attachment;
  let readingImage = false;
  let editingKnowledge;
  let pendingReview;
  let knowledgeRequest;
  let updatingKnowledge = false;
  let reviewer = "";

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function libraryNotice(message) {
    elements["library-status"].textContent = message;
  }

  function persistEntry(message) {
    const saved = persist();
    libraryNotice(saved ? message : "Der lokale Speicher ist nicht verfügbar. Änderungen gelten bis zum Schließen der App.");
  }

  async function api(path, {body, signal} = {}) {
    const headers = {"x-lichtpult-key": apiKey};
    if (body) headers["Content-Type"] = "application/json";
    let response;
    try {
      response = await fetch(base + path, {method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), signal});
    } catch (error) {
      if (signal?.aborted) throw error;
      throw Error("Die Verbindung zur lokalen App wurde unterbrochen.");
    }
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Die lokale Anfrage ist fehlgeschlagen.");
    return result;
  }

  function updateChatControls() {
    const ready = Boolean(modelDetails && modelDetails.chat !== false && modelDetails.name === elements.model.value);
    const vision = ready && (modelDetails.vision || modelDetails.ocr);
    const busy = Boolean(activeRequest);
    elements.send.disabled = busy || readingImage || !ready || Boolean(attachment && !vision) || !questionInput.value.trim();
    elements.new.disabled = busy || readingImage || !conversation.length;
    elements.abort.hidden = !busy;
    elements.model.disabled = busy || Boolean(statusRequest) || !elements.model.options[0]?.value;
    elements["image-button"].disabled = !vision || busy || readingImage;
    if (phoneButton) phoneButton.disabled = elements["image-button"].disabled;
    elements["image-remove"].hidden = !attachment;
    elements["image-remove"].disabled = busy || readingImage;
    elements["image-name"].textContent = attachment?.name ?? "";
    elements["image-help"].textContent = vision ? (modelDetails.ocr && !modelDetails.vision ?
      "PNG, JPEG oder WebP bis 5 MB. Der Text im Bild (z. B. eine DMX-Tabelle) wird automatisch erkannt." :
      "PNG, JPEG oder WebP bis 5 MB. Das Bild gilt für die nächste Nachricht.") :
      attachment ? "Für dieses Bild wähle ein Modell mit Bildunterstützung oder entferne den Anhang." : "Bildanhänge benötigen ein Modell mit Bildunterstützung.";
  }

  async function refresh(model = state.model) {
    if (activeRequest) return;
    statusRequest?.abort();
    const current = new AbortController();
    statusRequest = current;
    elements.refresh.disabled = true;
    modelDetails = undefined;
    elements.status.textContent = "KI wird geprüft …";
    updateChatControls();
    try {
      const status = await api("status?model=" + encodeURIComponent(model), {signal: current.signal});
      if (current.signal.aborted) return;
      elements.model.replaceChildren();
      if (!status.names.length) elements.model.add(new Option("Kein lokales Modell verfügbar", ""));
      for (const name of status.names) elements.model.add(new Option(status.labels?.[name] ?? name, name));
      if (status.selected) {
        elements.model.value = status.selected.name;
        state.model = status.selected.name;
        persist();
      } else if (status.names.includes(model)) {
        elements.model.value = model;
      }
      modelDetails = status.selected;
      elements.status.textContent = status.selected?.vision ? `${status.message} Bildunterstützung verfügbar.` : status.message;
      elements.upload.elements.file.accept = textExtensions + (status.pdf ? ",.pdf" : "");
      elements.pdf.textContent = status.pdf ? "Unterstützt PDF, DOCX und UTF-8-Textdateien bis 8 MB." :
        "DOCX und UTF-8-Textdateien bis 8 MB. Für PDF wird der lokale PDF-Textleser pdftotext benötigt.";
    } catch (error) {
      if (!current.signal.aborted) elements.status.textContent = error.message;
    } finally {
      if (statusRequest === current) {
        statusRequest = undefined;
        elements.refresh.disabled = false;
        updateChatControls();
      }
    }
  }

  function removeEntry(collection, entry) {
    state[collection] = state[collection].filter(value => value.id !== entry.id);
    selectedSources.delete(entry.id);
    renderLibrary();
    persistEntry("Eintrag entfernt.");
    if (collection === "sources") refreshKnowledge();
  }

  function renderEntries(collection, list, emptyText, selectable = false) {
    list.replaceChildren();
    if (!state[collection].length) {
      list.append(element("li", emptyText, "pgb-assistant-muted"));
      return;
    }
    for (const entry of [...state[collection]].reverse()) {
      const item = element("li", "", "pgb-assistant-entry");
      const detail = element("details");
      detail.append(element("summary", entry.name), element("p", entry.text, "pgb-assistant-content"));
      if (collection === "answers" && Array.isArray(entry.references) && entry.references.length) {
        detail.append(element("p", entry.references.join(" · "), "pgb-assistant-muted"));
      }
      if (selectable) {
        const toggle = element("input");
        toggle.type = "checkbox";
        toggle.checked = selectedSources.has(entry.id);
        toggle.setAttribute("aria-label", `Quelle verwenden – ${entry.name}`);
        toggle.addEventListener("change", () => {
          if (toggle.checked && selectedSources.size >= 8) {
            toggle.checked = false;
            libraryNotice("Wähle bis zu acht Quellen für eine Frage.");
            return;
          }
          if (toggle.checked) selectedSources.add(entry.id);
          else selectedSources.delete(entry.id);
          entry.selected = toggle.checked;
          persistEntry(toggle.checked ? "Quelle für den Chat ausgewählt." : "Quelle abgewählt.");
        });
        item.append(toggle);
      }
      const remove = button("Entfernen", () => removeEntry(collection, entry));
      remove.setAttribute("aria-label", `Entfernen – ${entry.name}`);
      item.append(detail, remove);
      if (collection === "corrections") {
        item.append(button("Als Entwurf übernehmen", () => prepareKnowledge({name: entry.name, text: entry.text})));
      } else if (collection === "sources") {
        item.append(button("Für Wissensentwurf", () => prepareKnowledge({
          kind: "document", name: entry.name, text: entry.text.slice(0, 16_000), source: {name: entry.name, id: entry.id, checksum: entry.checksum}
        })));
      }
      list.append(item);
    }
  }

  function renderLibrary() {
    renderEntries("sources", elements.sources, "Noch keine Quellen.", true);
    elements["legacy-details"].hidden = !state.corrections.length;
    renderEntries("corrections", elements.corrections, "");
    renderEntries("answers", elements.saved, "Noch keine gespeicherten Antworten.");
  }

  function addSource(name, text, checksum) {
    if (!name || !text) throw Error("Gib einen Titel und Quelltext ein.");
    const combined = state.sources.reduce((length, entry) => length + entry.text.length, text.length);
    if (state.sources.length >= 12 || combined > 650_000) throw Error("Der lokale Quellenspeicher ist voll. Entferne eine vorhandene Quelle.");
    const entry = record(name, text);
    if (checksum) entry.checksum = checksum;
    entry.selected = selectedSources.size < 8;
    if (entry.selected) selectedSources.add(entry.id);
    state.sources.push(entry);
    renderLibrary();
    persistEntry(entry.selected ? "Quelle gespeichert und für den Chat ausgewählt." : "Quelle gespeichert.");
    refreshKnowledge();
  }

  function contextFor(question) {
    const chosen = state.sources.filter(source => selectedSources.has(source.id));
    const terms = keywords(question);
    const allowance = Math.floor(sourceBudget / Math.max(1, chosen.length));
    const sources = chosen.map(source => ({name: source.name, text: excerpt(source.text, allowance, terms)}));
    return sources;
  }

  function addMessage(role, text) {
    const message = element("article", "", `pgb-assistant-message pgb-assistant-message-${role}`);
    const copy = element("p", text, "pgb-assistant-content");
    message.append(element("h4", role === "user" ? "Du" : "LUMI"), copy);
    if (role === "assistant") {
      const copyButton = element("button", "Kopieren", "pgb-assistant-copy");
      copyButton.type = "button";
      copyButton.title = "Antwort in die Zwischenablage kopieren";
      copyButton.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(copy.textContent); copyButton.textContent = "Kopiert"; }
        catch { copyButton.textContent = "Nicht möglich"; }
        setTimeout(() => { copyButton.textContent = "Kopieren"; }, 1500);
      });
      message.append(copyButton);
    }
    elements.empty.hidden = true;
    elements.log.append(message);
    elements.log.scrollTop = elements.log.scrollHeight;
    return {message, copy};
  }

  function saveAnswer(turn) {
    if (state.answers.length >= 30) {
      libraryNotice("Die Liste ist voll. Entferne eine gespeicherte Antwort.");
      return;
    }
    if (turn.savedId && state.answers.some(entry => entry.id === turn.savedId)) {
      elements["saved-details"].open = true;
      libraryNotice("Diese Antwort ist bereits gespeichert.");
      return;
    }
    const entry = record(turn.question.slice(0, 180), turn.answer);
    entry.references = turn.references;
    turn.savedId = entry.id;
    state.answers.push(entry);
    renderLibrary();
    elements["saved-details"].open = true;
    persistEntry("Antwort gespeichert.");
  }

  function correctAnswer(turn) {
    prepareKnowledge({name: turn.question.slice(0, 180), proposal: turn.answer.slice(0, 6000), scope: turn.scope,
      source: turn.source, modelVersion: turn.modelVersion || turn.model});
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (elements.send.disabled) return;
    const question = questionInput.value.trim();
    const sources = contextFor(question);
    const scope = scopeFrom(elements.form.elements);
    const scoped = Object.values(scope).filter(Boolean).length;
    if (scoped && scoped < 4) {
      elements["chat-scope"].open = true;
      elements["chat-status"].textContent = "Gib Hersteller, exaktes Modell, Firmware und Modus an oder leere alle vier Felder.";
      return;
    }
    const chosen = state.sources.filter(source => selectedSources.has(source.id));
    const turn = {question, model: modelDetails.name, scope: scoped ? scope : undefined,
      source: chosen.length === 1 ? {name: chosen[0].name, id: chosen[0].id, checksum: chosen[0].checksum} : undefined,
      references: sources.map((source, index) => `[Q${index + 1}] ${source.name}${source.text.startsWith("[Auszug]\n") ? " (Auszug)" : ""}`)};
    const current = new AbortController();
    activeRequest = current;
    const payload = {model: turn.model, question, sources, scope: turn.scope, history: recentHistory(conversation)};
    if (attachment) payload.image = attachment;
    const user = addMessage("user", question);
    if (turn.scope) user.message.append(element("p", scopeText(turn.scope), "pgb-assistant-muted"));
    if (attachment) user.message.append(element("p", `Bild: ${attachment.name}`, "pgb-assistant-muted"));
    const reply = addMessage("assistant", "LUMI schreibt eine Antwort …");
    conversation.push(turn);
    questionInput.value = "";
    elements["chat-status"].textContent = "LUMI arbeitet …";
    updateChatControls();
    try {
      const answer = await api("chat", {body: payload, signal: current.signal});
      turn.answer = answer.content;
      turn.modelVersion = answer.modelVersion;
      reply.copy.textContent = answer.content;
      if (answer.incomplete) reply.message.append(element("p", "Das Modell hat diese Antwort vorzeitig beendet.", "pgb-assistant-muted"));
      for (const entry of answer.knowledge ?? []) {
        turn.references.push(`[${entry.id}] ${entry.name} · Version ${entry.version} · ${sourceText(entry.source)}`);
      }
      if (turn.scope && !answer.knowledge?.length) {
        reply.message.append(element("p", "Für diesen Gerätebezug wurde kein freigegebener, widerspruchsfreier Wissenseintrag gefunden.", "pgb-assistant-muted"));
      }
      for (const conflict of answer.conflicts ?? []) {
        reply.message.append(element("p", `Offener Quellenwiderspruch zu „${conflict.topic}“ · ${conflict.sources.map(entry => sourceText(entry.source)).join(" / ")}`, "pgb-assistant-muted"));
      }
      if (turn.references.length) {
        const refs = element("details", "", "pgb-assistant-references");
        refs.append(element("summary", "Übermittelte Quellen"));
        const list = element("ul");
        list.append(...turn.references.map(reference => element("li", reference)));
        refs.append(list);
        reply.message.append(refs);
      }
      const actions = element("div", "", "pgb-assistant-actions");
      actions.append(button("Antwort speichern", () => saveAnswer(turn)), button("Korrektur erfassen", () => correctAnswer(turn)));
      reply.message.append(actions);
      attachment = undefined;
      elements["chat-status"].textContent = "Antwort erhalten.";
    } catch (error) {
      const message = current.signal.aborted ? "Lokale Anfrage abgebrochen." : error.message;
      reply.copy.textContent = message;
      elements["chat-status"].textContent = message;
      if (!questionInput.value.trim()) questionInput.value = question;
    } finally {
      activeRequest = undefined;
      const returnFocus = document.activeElement === elements.abort;
      updateChatControls();
      if (returnFocus) questionInput.focus();
    }
  }

  elements.refresh.addEventListener("click", () => refresh(elements.model.value || state.model));
  const builtinCard = mountBuiltinAi(container.querySelector("[data-la-builtin]"), {
    request: (path, body) => fetch(path, {method: "POST", headers: {"x-lichtpult-key": apiKey, "Content-Type": "application/json"},
      body: JSON.stringify(body ?? {})}).then(async response => {
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Die eingebaute KI ist nicht erreichbar.");
      return result;
    }),
    onChange: () => refresh(elements.model.value === "builtin" || !state.model ? "builtin" : state.model)});
  elements.model.addEventListener("change", () => refresh(elements.model.value));
  elements.form.addEventListener("submit", sendMessage);
  questionInput.addEventListener("input", updateChatControls);
  elements.abort.addEventListener("click", () => activeRequest?.abort());
  elements.new.addEventListener("click", () => {
    conversation.length = 0;
    elements.log.replaceChildren(elements.empty);
    elements.empty.hidden = false;
    questionInput.value = "";
    for (const name of Object.keys(scopeLabels)) elements.form.elements[name].value = "";
    elements["chat-scope"].open = false;
    attachment = undefined;
    elements["chat-status"].textContent = "Neuer Chat geöffnet.";
    updateChatControls();
    questionInput.focus();
  });
  elements["image-button"].addEventListener("click", () => elements["image-file"].click());
  phoneButton = attachPhonePhoto(elements["image-file"], {kind: "assistant", after: elements["image-button"]});
  elements["image-remove"].addEventListener("click", () => {
    attachment = undefined;
    updateChatControls();
  });
  // Keyboard: Enter sends, Shift+Enter makes a new line, ↑/↓ in an empty box walk through earlier questions, Esc stops.
  const asked = [];
  let askedIndex = -1;
  questionInput.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (!elements.send.disabled) elements.form.requestSubmit(elements.send);
      return;
    }
    if (event.key === "Escape" && activeRequest) { event.preventDefault(); activeRequest.abort(); return; }
    const atStart = questionInput.selectionStart === 0 && questionInput.selectionEnd === 0;
    if (event.key === "ArrowUp" && asked.length && (!questionInput.value || (askedIndex >= 0 && atStart))) {
      event.preventDefault();
      askedIndex = askedIndex < 0 ? asked.length - 1 : Math.max(0, askedIndex - 1);
      questionInput.value = asked[askedIndex];
      updateChatControls();
    } else if (event.key === "ArrowDown" && askedIndex >= 0) {
      event.preventDefault();
      askedIndex = askedIndex + 1 < asked.length ? askedIndex + 1 : -1;
      questionInput.value = askedIndex < 0 ? "" : asked[askedIndex];
      updateChatControls();
    }
  });
  elements.form.addEventListener("submit", () => {
    const text = questionInput.value.trim();
    if (text && asked.at(-1) !== text) asked.push(text);
    if (asked.length > 50) asked.shift();
    askedIndex = -1;
  }, {capture: true});
  // Pasting or dropping a picture attaches it (screenshots of manuals work, the text in them is read).
  async function attachImage(file) {
    if (!file || elements["image-button"].disabled) return false;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    elements["image-file"].files = transfer.files;
    elements["image-file"].dispatchEvent(new Event("change"));
    return true;
  }
  questionInput.addEventListener("paste", event => {
    const file = [...(event.clipboardData?.files ?? [])].find(item => imageTypes.includes(item.type));
    if (file) { event.preventDefault(); void attachImage(file); }
  });
  for (const target of [questionInput, elements.log]) {
    target.addEventListener("dragover", event => { if ([...(event.dataTransfer?.items ?? [])].some(item => item.kind === "file")) event.preventDefault(); });
    target.addEventListener("drop", event => {
      const file = [...(event.dataTransfer?.files ?? [])].find(item => imageTypes.includes(item.type));
      if (!file) return;
      event.preventDefault();
      void attachImage(file);
    });
  }
  elements["image-file"].addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    readingImage = true;
    updateChatControls();
    try {
      if (!imageTypes.includes(file.type) || file.size > imageLimit || file.size === 0) {
        throw Error("Wähle ein PNG-, JPEG- oder WebP-Bild bis 5 MB.");
      }
      attachment = {name: file.name, mime: file.type, data: await readFile(file)};
      elements["chat-status"].textContent = "Bild angehängt.";
    } catch (error) {
      elements["chat-status"].textContent = error.message;
    } finally {
      readingImage = false;
      updateChatControls();
    }
  });
  elements.upload.addEventListener("submit", async event => {
    event.preventDefault();
    const form = elements.upload;
    const file = form.elements.file.files[0];
    if (!file) return;
    const submit = form.querySelector("button");
    submit.disabled = true;
    try {
      if (!file.size || file.size > fileLimit) throw Error("Wähle ein Dokument bis 8 MB.");
      libraryNotice("Dokument wird lokal gelesen …");
      const result = await api("document", {body: {name: file.name, data: await readFile(file), includeChecksum: true}});
      addSource(result.name, result.text, result.checksum);
      form.reset();
    } catch (error) {
      libraryNotice(error.message);
    } finally {
      submit.disabled = false;
    }
  });
  elements["source-form"].addEventListener("submit", async event => {
    event.preventDefault();
    const form = elements["source-form"];
    try {
      const text = form.elements.text.value.trim();
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      const checksum = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
      addSource(form.elements.title.value.trim(), text, checksum);
      form.reset();
      elements["source-details"].open = false;
    } catch (error) {
      libraryNotice(error.message);
    }
  });
  function prepareKnowledge(entry = {}, currentVersion) {
    if (updatingKnowledge) return;
    const form = elements["correction-form"];
    form.reset();
    editingKnowledge = currentVersion ? {id: entry.id, expectedVersion: currentVersion} : undefined;
    for (const name of ["kind", "topic", "group", "text", "original", "proposal", "reason", "modelVersion"]) {
      if (entry[name]) form.elements[name].value = entry[name];
    }
    form.elements.title.value = entry.name || "";
    form.elements.author.value = entry.author || reviewer;
    for (const name of Object.keys(scopeLabels)) form.elements[name].value = entry.scope?.[name] || "";
    for (const name of ["page", "table", "checksum"]) form.elements[name].value = entry.source?.[name] || "";
    form.elements.source.value = entry.source?.name || "";
    form.elements.sourceId.value = entry.source?.id || "";
    form.elements.profileId.value = entry.profileRefs?.[0]?.id || "";
    form.elements.profileVersion.value = entry.profileRefs?.[0]?.version || "";
    editingKnowledge = editingKnowledge && {...editingKnowledge, profileRefs: entry.profileRefs?.slice(1) ?? []};
    elements["correction-details"].open = true;
    form.elements[entry.name ? "text" : "title"].focus();
  }

  function prepareReview(record, action, label, version) {
    if (updatingKnowledge) return;
    const current = record.versions.at(-1);
    pendingReview = {id: record.id, expectedVersion: current.version, action, version};
    const form = elements["knowledge-review"];
    form.reset();
    form.elements.actor.value = reviewer;
    elements["knowledge-review-title"].textContent = `${label} · ${current.name}`;
    form.hidden = false;
    form.elements.actor.focus();
  }

  function renderKnowledge(result) {
    const c = result.counts;
    elements["knowledge-metrics"].textContent = [
      `${c.active} Freigaben`, `${c.profiles} bestätigte Profile`, `${c.corrections} Korrekturen`,
      `${c.documents} freigegebene Quellenauszüge`, `${state.sources.length} lokale Chatquellen`,
      `${c.draft} Entwürfe`, `${c.conflicts} offene Widersprüche`, `${c.withdrawn} zurückgezogen`
    ].join(" · ");
    const lastIndex = result.indexedAt ? `Index aktualisiert am ${displayDate(result.indexedAt)}.` : "Der Index enthält noch keine Freigaben.";
    const integrity = result.indexCheck ? ` Indexprüfung bestanden am ${displayDate(result.indexCheck)}.` : "";
    const indexedSources = result.indexedSources.length ? ` Zuletzt indexierte Quellen · ${result.indexedSources.join(", ")}.` : "";
    elements["knowledge-index"].textContent = lastIndex + integrity + indexedSources + " Für das gewählte Ollama-Modell liegt hier keine Testauswertung vor.";
    const list = elements["knowledge-entries"];
    list.replaceChildren();
    if (!result.records.length) {
      list.append(element("li", "Keine passenden Wissenseinträge.", "pgb-assistant-muted"));
      return;
    }
    for (const record of result.records) {
      const current = record.versions.at(-1);
      const active = record.versions.find(version => version.version === record.activeVersion);
      const item = element("li");
      const detail = element("details", "", "pgb-assistant-knowledge-item");
      detail.append(element("summary", `${current.name} · ${kindNames[current.kind]} · ${reviewStates[current.status]} (V${current.version})`));
      const summary = element("p", [scopeText(current.scope), sourceText(current.source), current.group].filter(Boolean).join(" · "));
      if (summary.textContent) detail.append(summary);
      if (record.conflict) detail.append(element("p", "Offener Widerspruch mit einer anderen Freigabe. Die betroffene Angabe bleibt beim Abruf gesperrt."));
      if (active && active !== current) detail.append(element("p", `Aktive Freigabe V${active.version}`));
      const actions = element("div", "", "pgb-assistant-actions");
      if (current.kind !== "profile") actions.append(button("Bearbeiten", () => prepareKnowledge(current, current.version)));
      if (current.status === "draft") {
        actions.append(
          button("Freigeben", () => prepareReview(record, "approve", "Entwurf freigeben")),
          button("Ablehnen", () => prepareReview(record, "reject", "Entwurf ablehnen"))
        );
      }
      if (active) {
        actions.append(button("Freigabe zurückziehen", () => prepareReview(record, "withdraw", "Freigabe zurückziehen")));
        if (!record.conflict) actions.append(button("Im Chat abrufen", () => {
          for (const name of Object.keys(scopeLabels)) elements.form.elements[name].value = active.scope[name];
          elements["chat-scope"].open = true;
          questionInput.focus();
        }));
      }
      if (current.status !== "archived") actions.append(button("Archivieren", () => prepareReview(record, "archive", "Eintrag archivieren")));
      detail.append(actions);
      const history = element("ol", "", "pgb-assistant-history");
      for (const version of [...record.versions].reverse()) {
        const row = element("li");
        const change = element("details");
        change.open = version === current;
        change.append(
          element("summary", `V${version.version} · ${reviewStates[version.status]} · ${displayDate(version.date)} · ${version.actor}`),
          element("p", version.text, "pgb-assistant-content")
        );
        for (const [label, value] of [
          ["Gerätebezug", scopeText(version.scope)], ["Quelle", sourceText(version.source)], ["Quellen-ID oder Link", version.source.id],
          ["SHA-256", version.source.checksum], ["Bearbeitet von", version.author], ["Originalwert", version.original],
          ["KI-Vorschlag", version.proposal], ["Begründung", version.reason], ["Prüfvermerk", version.note],
          ["Lokale Modellversion", version.modelVersion],
          ["Profilversionen", version.profileRefs.map(reference => `${reference.id} V${reference.version}`).join(", ")]
        ]) {
          if (value) change.append(element("p", `${label} · ${value}`, "pgb-assistant-content"));
        }
        if (version.previousVersion) change.append(element("p", `Basiert auf V${version.previousVersion}`));
        if (version.status === "active" && version !== active) {
          change.append(button(`Freigabe V${version.version} wiederherstellen`,
            () => prepareReview(record, "rollback", `Freigabe V${version.version} wiederherstellen`, version.version)));
        }
        row.append(change);
        history.append(row);
      }
      detail.append(history);
      item.append(detail);
      list.append(item);
    }
  }

  async function refreshKnowledge() {
    knowledgeRequest?.abort();
    const current = new AbortController();
    knowledgeRequest = current;
    try {
      const search = new URLSearchParams(new FormData(elements["knowledge-search"]));
      const result = await api("knowledge?" + search, {signal: current.signal});
      if (!current.signal.aborted) renderKnowledge(result);
    } catch (error) {
      if (!current.signal.aborted) elements["knowledge-status"].textContent = error.message;
    }
  }

  async function changeKnowledge(control, action) {
    if (updatingKnowledge) return;
    updatingKnowledge = true;
    if (control) control.disabled = true;
    elements["knowledge-status"].textContent = "";
    try {
      elements["knowledge-status"].textContent = await action();
      await refreshKnowledge();
    } catch (error) {
      elements["knowledge-status"].textContent = error.message;
    } finally {
      if (control) control.disabled = false;
      updatingKnowledge = false;
    }
  }

  elements["knowledge-new"].addEventListener("click", () => prepareKnowledge());
  elements["knowledge-search"].addEventListener("submit", event => {
    event.preventDefault();
    refreshKnowledge();
  });
  elements["knowledge-search"].addEventListener("reset", () => setTimeout(refreshKnowledge, 0));
  elements["correction-form"].addEventListener("submit", event => {
    event.preventDefault();
    const form = elements["correction-form"];
    const values = form.elements;
    const value = name => values[name].value.trim();
    const profileRefs = [...(editingKnowledge?.profileRefs ?? [])];
    if (value("profileId") || value("profileVersion")) profileRefs.unshift({id: value("profileId"), version: value("profileVersion")});
    const body = {
      id: editingKnowledge?.id, expectedVersion: editingKnowledge?.expectedVersion, kind: value("kind"), name: value("title"),
      topic: value("topic"), group: value("group"), text: value("text"), scope: scopeFrom(values),
      source: {name: value("source"), id: value("sourceId"), page: value("page"), table: value("table"), checksum: value("checksum")},
      author: value("author"), original: value("original"), proposal: value("proposal"), reason: value("reason"),
      modelVersion: value("modelVersion"), profileRefs
    };
    changeKnowledge(event.submitter, async () => {
      await api("knowledge/save", {body});
      reviewer = body.author;
      form.reset();
      editingKnowledge = undefined;
      elements["correction-details"].open = false;
      return "Entwurf gespeichert. Öffne den Eintrag für die fachliche Freigabe.";
    });
  });
  elements["knowledge-cancel"].addEventListener("click", () => {
    pendingReview = undefined;
    elements["knowledge-review"].hidden = true;
  });
  elements["knowledge-review"].addEventListener("submit", event => {
    event.preventDefault();
    if (!pendingReview) return;
    const fields = elements["knowledge-review"].elements;
    const body = {...pendingReview, actor: fields.actor.value, note: fields.note.value, confirmed: fields.confirm.checked};
    changeKnowledge(event.submitter, async () => {
      await api("knowledge/review", {body});
      reviewer = body.actor;
      pendingReview = undefined;
      elements["knowledge-review"].hidden = true;
      return "Lernhistorie aktualisiert.";
    });
  });
  elements["knowledge-export"].addEventListener("click", event => changeKnowledge(event.currentTarget, async () => {
    download("pgb-light-wissenssicherung.json", await api("knowledge/export"));
    return "Wissenssicherung exportiert.";
  }));
  elements["knowledge-import"].addEventListener("click", () => elements["knowledge-file"].click());
  elements["knowledge-file"].addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || !await ask("Diese Sicherung kann freigegebene Wissenseinträge und deren Historie wiederherstellen. Sicherung übernehmen?")) return;
    changeKnowledge(elements["knowledge-import"], async () => {
      if (file.size > fileLimit) throw Error("Wähle eine Wissenssicherung bis 8 MB.");
      const backup = JSON.parse(await file.text());
      const {imported} = await api("knowledge/import", {body: {backup, confirmed: true}});
      return `${imported} Wissensverläufe aus der Sicherung übernommen.`;
    });
  });
  elements["knowledge-rebuild"].addEventListener("click", event => changeKnowledge(event.currentTarget, async () => {
    await api("knowledge/rebuild", {body: {}});
    return "Wissensindex aus den gespeicherten Freigaben neu erstellt.";
  }));
  elements["sources-export"].addEventListener("click", () => {
    download("pgb-light-chatquellen.json", {format: "pgb-light-chat-sources", schema: 1, sources: state.sources});
    libraryNotice("Quellen exportiert.");
  });
  elements["sources-import"].addEventListener("click", () => elements["sources-file"].click());
  elements["sources-file"].addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > fileLimit) throw Error("Wähle eine Quellensicherung bis 8 MB.");
      const backup = JSON.parse(await file.text());
      if (backup?.format !== "pgb-light-chat-sources" || backup.schema !== 1 || !Array.isArray(backup.sources) || backup.sources.length > 12) {
        throw Error("Die Datei ist keine gültige Chatquellensicherung.");
      }
      const imported = new Map(state.sources.map(source => [source.id, source]));
      for (const source of backup.sources) {
        if (typeof source?.id !== "string" || !/^[a-f0-9-]{36}$/i.test(source.id) ||
          typeof source.name !== "string" || !source.name.trim() || source.name.length > 180 ||
          typeof source.text !== "string" || !source.text.trim() || source.text.length > textLimit ||
          (source.checksum !== undefined && !/^[a-f0-9]{64}$/.test(source.checksum))) {
          throw Error("Die Sicherung enthält eine ungültige Quelle.");
        }
        const duplicate = imported.get(source.id);
        if (duplicate && (duplicate.name !== source.name || duplicate.text !== source.text || duplicate.checksum !== source.checksum)) {
          throw Error("Die Sicherung enthält eine abweichende Quelle mit derselben ID.");
        }
        if (!duplicate) imported.set(source.id, {id: source.id, name: source.name, text: source.text, checksum: source.checksum, selected: false});
      }
      const sources = [...imported.values()];
      if (sources.length > 12 || sources.reduce((sum, source) => sum + source.text.length, 0) > 650_000) {
        throw Error("Für diese Sicherung ist im lokalen Quellenspeicher zu wenig Platz.");
      }
      const added = sources.length - state.sources.length;
      state.sources = sources;
      renderLibrary();
      persistEntry(`${added} Quellen übernommen.`);
      refreshKnowledge();
    } catch (error) {
      libraryNotice(error.message);
    }
  });
  renderLibrary();
  updateChatControls();
  return {refresh() { refresh(); refreshKnowledge(); builtinCard.refresh(); }};
}
