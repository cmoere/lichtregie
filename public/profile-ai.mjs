import {validateProfile} from "./profile-model.mjs";

const endpoint = "/profiles/ai/";
const fileTypes = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json"
};
const progressLabels = {
  prepare: "Quellen werden vorbereitet …",
  search: "Öffentliche Quellen werden recherchiert …",
  extract: "Die Quellen werden in einen Profilentwurf übertragen …",
  check: "Profilentwurf und Quellenverweise werden geprüft …",
  retry: "Der Anbieter ist ausgelastet. Die Anfrage wird erneut versucht …"
};
const sourceLabels = {
  detected: "Textstelle gefunden", uncertain: "Zu prüfen", undocumented: "Ohne Beleg",
  manufacturer: "Herstellerangabe", confirmed: "Bestätigt", conflicting: "Widersprüchlich", imported: "Importiert"
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, className) {
  const node = element("button", text, className);
  node.type = "button";
  return node;
}

function field(label, control, className) {
  const fieldNode = element("label", "", className ?? "profile-ai-field");
  fieldNode.append(element("span", label), control);
  return fieldNode;
}

function details(title) {
  const node = element("details");
  node.append(element("summary", title));
  return node;
}

function safeLink(url) {
  try {
    const parsed = new URL(url);
    if (["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password) return parsed.href;
  } catch { /* URLs are optional for local sources. */ }
  return "";
}

function sourceItem(source) {
  const row = element("li", "", "profile-ai-source");
  const url = safeLink(source.url);
  let label = element("strong", source.title);
  if (url) {
    label = element("a", source.title);
    label.href = url;
    label.target = "_blank";
    label.rel = "noopener noreferrer";
    if (typeof window.lichtregie?.openSource === "function") label.addEventListener("click", event => {
      event.preventDefault();
      Promise.resolve(window.lichtregie.openSource(url)).catch(() => {});
    });
  }
  row.append(label, element("span", `${sourceLabels[source.status] ?? "Zu prüfen"}${source.page ? ` · Seite ${source.page}` : ""}`, "profile-ai-badge"));
  if (url) row.append(element("p", url, "profile-ai-url"));
  if (source.excerpt) row.append(element("blockquote", source.excerpt));
  return row;
}

function appendModePreview(parent, profile) {
  const sourceNames = new Map(profile.sources.map(source => [source.id, source.title]));
  for (const [index, mode] of profile.modes.entries()) {
    const group = details(`${mode.name || "Unbenannter Modus"} · ${mode.footprint ?? "?"} DMX-Kanäle`);
    group.open = index === 0;
    if (!mode.channels.length) {
      group.append(element("p", "Für diesen Modus fehlen die Kanalangaben."));
      parent.append(group);
      continue;
    }
    const list = element("div", "", "profile-ai-table-wrap");
    const table = element("table");
    const head = element("thead");
    const headRow = element("tr");
    const body = element("tbody");
    for (const name of ["Kanal", "Funktion", "Wertebereiche", "Quellen"]) {
      const th = element("th", name);
      th.scope = "col";
      headRow.append(th);
    }
    head.append(headRow);
    for (const channel of mode.channels) {
      const row = element("tr");
      const ranges = element("td", channel.ranges.length ? "" : "–");
      for (const range of channel.ranges) ranges.append(element("div", `${range.min ?? "?"}–${range.max ?? "?"} ${range.name}`));
      const linked = [...new Set([...channel.sourceIds, ...channel.ranges.flatMap(range => range.sourceIds)])];
      row.append(element("td", String(channel.number ?? "?")), element("td", channel.name || channel.function), ranges,
        element("td", linked.map(id => sourceNames.get(id)).filter(Boolean).join(" · ") || "Offen"));
      body.append(row);
    }
    table.append(head, body);
    list.append(table);
    group.append(list);
    parent.append(group);
  }
}

function issueText(issue) {
  if (typeof issue === "string") return issue;
  return issue?.message || "Ein Profilfeld muss geprüft werden.";
}

function fileData(file, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const reader = new FileReader();
    const abort = () => reader.abort();
    signal.addEventListener("abort", abort, {once: true});
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.onerror = () => reject(Error(`Die Datei ${file.name} konnte nicht gelesen werden.`));
    reader.onabort = () => reject(signal.reason ?? new DOMException("Abgebrochen", "AbortError"));
    reader.onloadend = () => signal.removeEventListener("abort", abort);
    reader.readAsDataURL(file);
  });
}

function formatNumber(value) {
  return new Intl.NumberFormat("de-DE").format(value);
}

export function mountProfileAI(container, {request, onDraft, onClose}) {
  let settings = null;
  let current = null;
  let progressTimer = null;
  let disposed = false;
  const lifecycle = new AbortController();
  const panel = element("section", "", "profile-ai");
  const header = element("header", "", "profile-ai-header");
  const title = element("h2", "Geräteprofil mit KI erstellen");
  const close = button("Schließen");
  header.append(title, close);
  const form = element("form", "", "profile-ai-form");
  const mode = element("select");
  for (const [value, label] of [["research", "Gerät recherchieren"], ["analyze", "Eigene Quellen auswerten"]]) {
    const option = element("option", label);
    option.value = value;
    mode.append(option);
  }
  const provider = element("select");
  const manufacturer = element("input");
  const model = element("input");
  manufacturer.maxLength = model.maxLength = 160;
  manufacturer.autocomplete = model.autocomplete = "off";
  const group = element("div", "", "profile-ai-grid");
  group.append(field("Aufgabe", mode), field("KI-Anbieter", provider), field("Hersteller", manufacturer), field("Modell", model));
  const providerStatus = element("p", "Anbieter werden geprüft …", "profile-ai-help");
  providerStatus.setAttribute("role", "status");
  const reload = button("Anbieterstatus erneut prüfen");
  reload.hidden = true;
  const sourceOptions = element("fieldset", "", "profile-ai-input-sources");
  sourceOptions.append(element("legend", "Quellen und Gerätehinweise"));
  const urls = element("textarea");
  urls.rows = 2;
  urls.maxLength = 16_008;
  urls.spellcheck = false;
  const text = element("textarea");
  text.rows = 4;
  text.spellcheck = false;
  text.maxLength = 120_000;
  const files = element("input");
  files.type = "file";
  files.multiple = true;
  files.accept = Object.keys(fileTypes).map(extension => `.${extension}`).join(",");
  const notes = element("input");
  notes.maxLength = 1500;
  notes.placeholder = "z. B. Firmware 1.4 oder 16-Kanal-Modus";
  const fileHelp = element("p", "PDF, Bild oder UTF-8-Text", "profile-ai-help");
  sourceOptions.append(field("Öffentliche Quelllinks (ein Link pro Zeile)", urls), field("Quelltext oder DMX-Tabelle", text),
    field("Dateien", files), fileHelp, field("Version oder weitere Hinweise", notes));
  const privacy = element("p", "Die ausgewählten Eingaben und Dateien werden zur Auswertung an den gewählten Anbieter gesendet. Dabei können API-Kosten anfallen.", "profile-ai-help");
  const actions = element("div", "", "profile-ai-actions");
  const start = button("Recherche starten", "profile-ai-primary");
  start.type = "submit";
  start.disabled = true;
  const cancel = button("Abbrechen");
  cancel.hidden = true;
  actions.append(start, cancel);
  const status = element("p", "", "profile-ai-status");
  status.setAttribute("role", "status");
  form.append(group, providerStatus, reload, sourceOptions, privacy, actions, status);
  const result = element("div", "", "profile-ai-result");
  panel.append(header, form, result);
  container.replaceChildren(panel);

  function updateProvider() {
    const selected = settings?.providers.find(entry => entry.id === provider.value);
    start.disabled = !selected?.configured || Boolean(current);
    providerStatus.textContent = selected?.configured ? `${selected.name} ist konfiguriert · ${selected.model}`
      : selected?.setup || "Es ist kein KI-Anbieter konfiguriert.";
  }

  async function loadProviders() {
    reload.hidden = true;
    providerStatus.textContent = "Anbieter werden geprüft …";
    try {
      settings = await request(endpoint + "status", {}, {signal: lifecycle.signal});
      if (disposed) return;
      provider.replaceChildren();
      for (const entry of settings.providers) {
        const option = element("option", entry.configured ? entry.name : `${entry.name} · Einrichtung nötig`);
        option.value = entry.id;
        provider.append(option);
      }
      if (settings.preferred) provider.value = settings.preferred;
      const limit = settings.limits;
      text.maxLength = limit.text;
      fileHelp.textContent = `PDF, PNG, JPG, WebP, GIF oder UTF-8-Text · ${limit.fileCount} Dateien · insgesamt ${Math.floor(limit.fileBytes / 1024 / 1024)} MB`;
      updateProvider();
    } catch (error) {
      if (disposed) return;
      providerStatus.textContent = error.message || "Der Anbieterstatus konnte nicht geladen werden.";
      reload.hidden = false;
    }
  }

  function setStatus(message, failed = false) {
    status.textContent = message;
    status.dataset.error = String(failed);
  }

  function stopProgress() {
    clearTimeout(progressTimer);
    progressTimer = null;
  }

  function setBusy(busy) {
    form.setAttribute("aria-busy", String(busy));
    for (const control of [mode, provider, manufacturer, model, urls, text, files, notes]) control.disabled = busy;
    cancel.hidden = !busy;
    start.disabled = busy || !settings?.providers.find(entry => entry.id === provider.value)?.configured;
  }

  function renderResult(data) {
    const heading = element("h3", data.profile ? "Profilentwurf prüfen" : "Keine auswertbaren Quellen gefunden");
    const content = [heading];
    const {profile, quality, warnings, usage} = data;
    const stage = [data.providerName, data.model];
    if (data.searches) stage.push(`${data.searches} Suchvorgänge`);
    if (Number.isSafeInteger(usage?.totalTokens)) stage.push(`${formatNumber(usage.totalTokens)} Tokens${data.cached ? " im ursprünglichen Lauf" : ""}`);
    if (data.cached) stage.push("Aus Zwischenspeicher");
    content.push(element("p", stage.filter(Boolean).join(" · "), "profile-ai-help"));
    if (profile) {
      content.push(element("strong", [profile.manufacturer, profile.model].filter(Boolean).join(" ") || "Modell offen"));
      if (profile.deviceVersion || profile.firmware) content.push(element("p", [profile.deviceVersion, profile.firmware && `Firmware ${profile.firmware}`].filter(Boolean).join(" · ")));
      content.push(element("p", `${quality.sources} Quellen · ${quality.modes} Modi · ${quality.linkedChannels} von ${quality.channels} Kanälen mit Quellenbezug`, "profile-ai-help"));
      if (quality.ranges) content.push(element("p", `${quality.linkedRanges} von ${quality.ranges} Wertebereichen mit Quellenbezug`, "profile-ai-help"));
      appendModePreview({append: node => content.push(node)}, profile);
      if (profile.sources.length) {
        const citations = details("Quellen und Fundstellen");
        citations.open = true;
        const list = element("ol", "", "profile-ai-sources");
        for (const source of profile.sources) list.append(sourceItem(source));
        citations.append(list);
        content.push(citations);
      }
    }
    if (warnings?.length) {
      const group = details("Offene Angaben und Warnungen");
      group.open = true;
      const list = element("ul");
      for (const warning of warnings) list.append(element("li", warning));
      group.append(list);
      content.push(group);
    }
    const resultActions = element("div", "", "profile-ai-actions");
    if (profile) {
      const issues = validateProfile(profile);
      if (issues.length) {
        const group = details(`Im Profileditor zu korrigieren (${issues.length})`);
        const list = element("ul");
        for (const issue of issues) list.append(element("li", issueText(issue)));
        group.append(list);
        content.push(group);
      }
      const review = element("input");
      review.type = "checkbox";
      const acknowledge = element("label", "", "profile-ai-review");
      acknowledge.append(review, element("span", "Ich habe die Quellen und offenen Angaben für den Entwurf geprüft."));
      const use = button("Im Profileditor öffnen", "profile-ai-primary");
      use.disabled = true;
      review.addEventListener("change", () => { use.disabled = !review.checked; });
      use.addEventListener("click", () => { if (review.checked && !disposed) onDraft(profile); });
      content.push(acknowledge);
      resultActions.append(use);
    }
    const retry = button("Neu auswerten");
    retry.addEventListener("click", () => analyze(true));
    resultActions.append(retry);
    content.push(resultActions);
    result.replaceChildren(...content);
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: "nearest"});
  }

  async function analyze(refresh = false) {
    if (current || disposed || !settings?.providers.find(entry => entry.id === provider.value)?.configured) return;
    const links = urls.value.split(/\r?\n/).map(url => url.trim()).filter(Boolean);
    const selection = [...files.files];
    const limit = settings.limits;
    if (links.length > limit.urls) return setStatus(`Verwende höchstens ${limit.urls} Links.`, true);
    if (selection.length > limit.fileCount || selection.reduce((sum, file) => sum + file.size, 0) > limit.fileBytes) {
      return setStatus("Die Dateiauswahl überschreitet das angegebene Limit.", true);
    }
    if (mode.value === "research" && !model.value.trim() && !links.length) return setStatus("Gib das genaue Modell oder einen öffentlichen Quelllink an.", true);
    if (mode.value === "analyze" && !text.value.trim() && !links.length && !selection.length) return setStatus("Füge mindestens einen Quelltext, einen Link oder eine Datei hinzu.", true);
    const controller = new AbortController();
    const {signal} = controller;
    current = controller;
    setBusy(true);
    result.replaceChildren();
    setStatus("Quellen werden vorbereitet …");
    try {
      const uploads = [];
      for (const file of selection) {
        const mime = fileTypes[file.name.split(".").at(-1).toLowerCase()];
        if (!mime || !file.size) throw Error(`Die Datei ${file.name} ist leer oder hat ein nicht unterstütztes Format.`);
        uploads.push({name: file.name, mime, data: await fileData(file, signal)});
      }
      signal.throwIfAborted();
      const requestId = crypto.randomUUID();
      const poll = async () => {
        if (current !== controller || signal.aborted) return;
        try {
          const {stage} = await request(endpoint + "progress", {requestId}, {signal});
          if (current === controller && !signal.aborted && progressLabels[stage]) setStatus(progressLabels[stage]);
        } catch { /* The result request holds the final status. */ }
        if (current === controller && !signal.aborted) progressTimer = setTimeout(poll, 1200);
      };
      setStatus("Anfrage läuft …");
      progressTimer = setTimeout(poll, 450);
      const data = await request(endpoint + "analyze", {
        provider: provider.value, mode: mode.value, manufacturer: manufacturer.value,
        model: model.value, notes: notes.value, text: text.value, urls: links, files: uploads, refresh, requestId
      }, {signal, timeout: 125_000});
      signal.throwIfAborted();
      setStatus(data.profile ? "Auswertung abgeschlossen." : "Auswertung beendet.");
      renderResult(data);
    } catch (error) {
      if (!disposed) setStatus(signal.aborted ? "Auswertung abgebrochen." : error.message || "Die Auswertung ist fehlgeschlagen.", !signal.aborted);
    } finally {
      stopProgress();
      current = null;
      if (!disposed) setBusy(false);
    }
  }

  function dispose() {
    disposed = true;
    lifecycle.abort();
    current?.abort();
    stopProgress();
  }

  mode.addEventListener("change", () => { start.textContent = mode.value === "research" ? "Recherche starten" : "Quellen auswerten"; });
  provider.addEventListener("change", updateProvider);
  form.addEventListener("submit", event => {
    event.preventDefault();
    analyze();
  });
  close.addEventListener("click", () => { dispose(); onClose(); });
  cancel.addEventListener("click", () => current?.abort());
  reload.addEventListener("click", loadProviders);
  loadProviders();
  return dispose;
}
