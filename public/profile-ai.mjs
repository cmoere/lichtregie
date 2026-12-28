import {attachPhonePhoto} from "./phone-photo.mjs";
import {uiLocale} from "./i18n.mjs";
import {validateProfile} from "./profile-model.mjs";
import {mountBuiltinAi} from "./builtin-ai.mjs";

const endpoint = "/profiles/ai/";
const fileTypes = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json"
};
const progressLabels = {
  prepare: "Quellen werden vorbereitet …",
  model: "Die KI wird gestartet …",
  pdf: "PDF-Text und Tabellen werden ausgelesen …",
  ocr: "Text im Bild wird erkannt …",
  extract: "Die KI wertet die Quellen auf diesem Computer aus – das kann einige Minuten dauern …",
  check: "Profilentwurf und Quellenverweise werden geprüft …",
  retry: "Die KI ist ausgelastet. Die Auswertung wird erneut versucht …"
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
  row.id = `profile-ai-${source.id}`;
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
  if (source.analyzedAt) row.append(element("p", new Date(source.analyzedAt).toLocaleString(uiLocale), "profile-ai-help"));
  return row;
}

function appendModePreview(parent, profile) {
  const sources = new Map(profile.sources.map(source => [source.id, source]));
  function appendReferences(parent, ids) {
    for (const id of ids) {
      const source = sources.get(id);
      if (!source) continue;
      const label = [source.title, source.page && `S. ${source.page}`, source.status === "uncertain" && "OCR prüfen"].filter(Boolean).join(" · ");
      const link = element("a", label, "profile-ai-citation");
      link.href = `#profile-ai-${id}`;
      link.addEventListener("click", event => {
        event.preventDefault();
        const target = document.getElementById(`profile-ai-${id}`);
        if (!target) return;
        target.closest("details").open = true;
        target.tabIndex = -1;
        target.focus({preventScroll: true});
        target.scrollIntoView({block: "nearest"});
      });
      parent.append(link);
    }
  }
  for (const [index, mode] of profile.modes.entries()) {
    const group = details(`${mode.name || "Unbenannter Modus"} · ${mode.footprint ?? "?"} DMX-Kanäle`);
    group.open = index === 0;
    if (mode.sourceIds?.length) {
      const modeSources = element("p", "", "profile-ai-help");
      appendReferences(modeSources, mode.sourceIds);
      group.append(modeSources);
    }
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
      for (const range of channel.ranges) {
        const entry = element("div", `${range.min ?? "?"}–${range.max ?? "?"} ${range.name}`);
        appendReferences(entry, range.sourceIds.filter(id => !channel.sourceIds.includes(id)));
        ranges.append(entry);
      }
      const values = [["Standard", channel.default], ["Home", channel.home], ["Blackout", channel.blackout], ["Feinkanal", channel.fine]]
        .filter(([, value]) => Number.isInteger(value)).map(([label, value]) => `${label} ${value}`);
      if (values.length) ranges.append(element("div", values.join(" · "), "profile-ai-help"));
      const citations = element("td", channel.sourceIds.length ? "" : "Offen");
      appendReferences(citations, channel.sourceIds);
      row.append(element("td", String(channel.number ?? "?")), element("td", channel.name || channel.function), ranges, citations);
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
  return new Intl.NumberFormat(uiLocale).format(value);
}

export function validateAiEvidenceCoverage(profile) {
  const issues = [];
  for (const [index, mode] of profile.modes.entries()) {
    for (const channel of mode.channels) {
      if (channel.function === "no-function" && !channel.ranges.length) continue;
      const location = `${mode.name || `Modus ${index + 1}`}, Kanal ${channel.number ?? "?"}`;
      if (!channel.ranges.length) {
        if (!Number.isInteger(channel.min) || !Number.isInteger(channel.max)) {
          issues.push(`${location} · Dokumentierte DMX-Grenzen ergänzen.`);
        }
        continue;
      }
      const ranges = channel.ranges.filter(range => Number.isInteger(range.min) && Number.isInteger(range.max))
        .sort((a, b) => a.min - b.min);
      const min = channel.min ?? 0;
      const max = channel.max ?? 255;
      let next = min;
      for (const range of ranges) {
        if (range.min > next) issues.push(`${location} · Wertebereich ${next}–${range.min - 1} prüfen.`);
        next = Math.max(next, range.max + 1);
      }
      if (next <= max) issues.push(`${location} · Wertebereich ${next}–${max} prüfen.`);
    }
  }
  return issues;
}

export function mountProfileAI(container, {request, onDraft, onClose, findProfiles, start: given = null}) {
  let settings = null;
  let current = null;
  let progressTimer = null;
  let disposed = false;
  let statusRequest = 0;
  const lifecycle = new AbortController();
  const panel = element("section", "", "profile-ai");
  const header = element("header", "", "profile-ai-header");
  const title = element("h2", "Geräteprofil mit KI erstellen");
  const close = button("Schließen");
  header.append(title, close);
  const form = element("form", "", "profile-ai-form");
  const manufacturer = element("input");
  const model = element("input");
  const firmware = element("input");
  const dmxMode = element("input");
  for (const input of [manufacturer, model, firmware, dmxMode]) {
    input.maxLength = 160;
    input.autocomplete = "off";
  }
  if (document.getElementById("pgb-manufacturers")) manufacturer.setAttribute("list", "pgb-manufacturers");
  const group = element("div", "", "profile-ai-grid");
  group.append(field("Hersteller", manufacturer), field("Gerätemodell", model), field("Firmware", firmware), field("DMX-Modus", dmxMode));
  const libraryMatches = element("div", "", "profile-ai-library");
  libraryMatches.hidden = true;
  const runtime = element("select");
  runtime.disabled = true;
  const runtimeStatus = element("p", "KI wird geprüft …", "profile-ai-help");
  runtimeStatus.setAttribute("role", "status");
  const reload = button("Erneut prüfen");
  const runtimeActions = element("div", "", "profile-ai-runtime");
  const builtinHost = element("div", "", "profile-ai-builtin");
  runtimeActions.append(builtinHost, field("KI-Modell", runtime), reload, runtimeStatus);
  const builtin = mountBuiltinAi(builtinHost, {request: (path, body) => request(path, body, {signal: lifecycle.signal}), compact: true,
    onChange: () => loadRuntime()});
  const sourceOptions = element("fieldset", "", "profile-ai-input-sources");
  sourceOptions.append(element("legend", "Dokumente und DMX-Tabellen"));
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
  notes.placeholder = "z. B. Gerätevariante oder Tabellenüberschrift";
  const fileHelp = element("p", "PDF, Bild oder UTF-8-Text", "profile-ai-help");
  sourceOptions.append(field("Quelltext oder DMX-Tabelle", text), field("Dateien", files), fileHelp,
    field("Quelllinks für die manuelle Recherche", urls), field("Weitere Gerätehinweise", notes));
  attachPhonePhoto(files, {kind: "profile"});
  const privacy = element("p", "Die KI wertet die Unterlagen auf diesem Computer aus – nichts wird ins Internet gesendet. Text in Bildern und Fotos wird automatisch erkannt. Quelllinks dienen als Verweise.", "profile-ai-help");
  const actions = element("div", "", "profile-ai-actions");
  const start = button("Mit KI auswerten", "profile-ai-primary");
  start.type = "submit";
  start.disabled = true;
  const cancel = button("Abbrechen");
  cancel.hidden = true;
  actions.append(start, cancel);
  const status = element("p", "", "profile-ai-status");
  status.setAttribute("role", "status");
  form.append(group, libraryMatches, runtimeActions, sourceOptions, privacy, actions, status);
  const result = element("div", "", "profile-ai-result");
  panel.append(header, form, result);
  container.replaceChildren(panel);

  function updateStart() {
    const manualLinksOnly = Boolean(urls.value.trim()) && !text.value.trim() && !files.files.length;
    start.textContent = manualLinksOnly ? "Quelllinks anzeigen" : "Mit KI auswerten";
    start.disabled = Boolean(current) || (!manualLinksOnly && (!settings?.selected || settings.isLive));
  }

  function updateLibraryMatches() {
    const matches = model.value.trim() ? findProfiles?.({manufacturer: manufacturer.value.trim(), model: model.value.trim(), firmware: firmware.value.trim()}) : [];
    libraryMatches.hidden = !matches?.length;
    if (!matches?.length) return;
    const items = matches.map(match => {
      const open = button(match.label);
      open.addEventListener("click", () => { dispose(); match.open(); });
      return open;
    });
    libraryMatches.replaceChildren(element("strong", "Passende Profile in der Bibliothek"), ...items);
  }

  async function loadRuntime() {
    const version = ++statusRequest;
    const requested = runtime.value;
    reload.disabled = true;
    runtime.disabled = true;
    runtimeStatus.textContent = "KI wird geprüft …";
    settings = null;
    updateStart();
    try {
      const status = await request(endpoint + "status", {runtimeModel: requested}, {signal: lifecycle.signal});
      if (disposed || version !== statusRequest) return;
      settings = status;
      runtime.replaceChildren();
      for (const model of settings.models) {
        const label = model.builtin ? `${model.label}${model.installed ? "" : " (noch nicht geladen)"}` :
          `${model.label ?? model.name} · ${formatNumber(Math.round(model.size / 1024 / 1024))} MB`;
        const option = element("option", label);
        option.value = model.name;
        runtime.append(option);
      }
      if (settings.selected) runtime.value = settings.selected.name;
      else if (requested && settings.models.some(entry => entry.name === requested)) runtime.value = requested;
      const limit = settings.limits;
      text.maxLength = limit.text;
      fileHelp.textContent = `PDF, PNG, JPG, WebP, GIF oder UTF-8-Text · ${limit.fileCount} Dateien · insgesamt ${Math.floor(limit.fileBytes / 1024 / 1024)} MB`;
      if (settings.isLive) runtimeStatus.textContent = "Die KI-Analyse ist bei aktiver DMX-Ausgabe pausiert.";
      else if (settings.selected) {
        const selected = settings.selected;
        runtimeStatus.textContent = selected.builtin ? "Bereit · Text, PDF und Bilder (Texterkennung)" :
          ["Ollama verbunden", selected.vision ? "Text und Bild" : "Text", selected.digest && `Modell-ID ${selected.digest.slice(0, 12)}`].filter(Boolean).join(" · ");
      } else runtimeStatus.textContent = settings.providers.find(provider => provider.setup)?.setup ?? "";
    } catch (error) {
      if (!disposed && version === statusRequest) runtimeStatus.textContent = error.message || "Der KI-Status konnte nicht geladen werden.";
    } finally {
      if (!disposed && version === statusRequest) {
        reload.disabled = Boolean(current);
        runtime.disabled = Boolean(current) || !settings?.models.length;
        updateStart();
      }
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
    for (const control of [manufacturer, model, firmware, dmxMode, urls, text, files, notes, reload]) control.disabled = busy;
    runtime.disabled = busy || !settings?.models.length;
    cancel.hidden = !busy;
    updateStart();
  }

  function renderResult(data) {
    const heading = element("h3", data.profile ? "Profilentwurf prüfen" : "Quellen und offene Angaben");
    const content = [heading];
    const {profile, quality, warnings, usage} = data;
    if (data.model) {
      const stage = [data.providerName, data.model];
      if (Number.isFinite(data.durationMs)) stage.push(`${formatNumber(Math.round(data.durationMs / 100) / 10)} s Laufzeit`);
      if (Number.isSafeInteger(usage?.totalTokens)) stage.push(`${formatNumber(usage.totalTokens)} Tokens`);
      if (data.cached) stage.push("Aus Zwischenspeicher");
      content.push(element("p", stage.join(" · "), "profile-ai-help"));
    }
    if (profile) {
      content.push(element("strong", [profile.manufacturer, profile.model].filter(Boolean).join(" ") || "Modell offen"));
      if (profile.deviceVersion || profile.firmware) content.push(element("p", [profile.deviceVersion, profile.firmware && `Firmware ${profile.firmware}`].filter(Boolean).join(" · ")));
      content.push(element("p", `${quality.sources} Quellen und Fundstellen · ${quality.modes} Modi · ${quality.channels} Kanäle · ${quality.ranges} Wertebereiche`, "profile-ai-help"));
      appendModePreview({append: node => content.push(node)}, profile);
    }
    if ((profile?.sources ?? data.sources)?.length) {
      const citations = details("Quellen und Fundstellen");
      citations.open = !profile;
      const list = element("ol", "", "profile-ai-sources");
      for (const source of profile?.sources ?? data.sources) list.append(sourceItem(source));
      citations.append(list);
      content.push(citations);
    }
    if (warnings?.length) {
      const group = details("Offene Angaben und Warnungen");
      group.open = true;
      const list = element("ul");
      for (const warning of warnings) list.append(element("li", warning));
      group.append(list);
      content.push(group);
    }
    if (data.imageFindings?.length) {
      const group = details("Bildablesungen zur manuellen Prüfung");
      group.open = true;
      const list = element("ul");
      for (const finding of data.imageFindings) list.append(element("li", finding));
      group.append(list);
      content.push(group);
    }
    const resultActions = element("div", "", "profile-ai-actions");
    if (profile) {
      const issues = [...new Set([...(data.validationIssues ?? []), ...validateProfile(profile), ...validateAiEvidenceCoverage(profile)])];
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
      acknowledge.append(review, element("span", "Ich habe die Fundstellen und offenen Angaben für den Entwurf geprüft."));
      const use = button("Im Profileditor öffnen", "profile-ai-primary");
      use.disabled = true;
      review.addEventListener("change", () => { use.disabled = !review.checked; });
      use.addEventListener("click", () => {
        if (review.checked && !disposed) onDraft(profile, {model: data.model, modelDigest: data.modelDigest, validationIssues: issues});
      });
      content.push(acknowledge);
      resultActions.append(use);
    }
    if (data.model) {
      const retry = button("Neu auswerten");
      retry.addEventListener("click", () => analyze(true));
      resultActions.append(retry);
    }
    if (resultActions.childElementCount) content.push(resultActions);
    result.replaceChildren(...content);
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: "nearest"});
  }

  async function analyze(refresh = false) {
    if (current || disposed) return;
    const links = urls.value.split(/\r?\n/).map(url => url.trim()).filter(Boolean);
    const selection = [...files.files];
    const hasDocuments = selection.length > 0 || Boolean(text.value.trim());
    if (hasDocuments && (!settings?.selected || settings.isLive)) return;
    const limit = settings?.limits ?? {urls: 8, fileCount: 4, fileBytes: 8 * 1024 * 1024};
    if (links.length > limit.urls) return setStatus(`Verwende höchstens ${limit.urls} Links.`, true);
    if (selection.length > limit.fileCount || selection.reduce((sum, file) => sum + file.size, 0) > limit.fileBytes) {
      return setStatus("Die Dateiauswahl überschreitet das angegebene Limit.", true);
    }
    if (!hasDocuments && !links.length) return setStatus("Füge einen Quelltext, ein Dokument oder einen Quelllink hinzu.", true);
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
          const {stage, elapsedMs} = await request(endpoint + "progress", {requestId}, {signal});
          if (current === controller && !signal.aborted && progressLabels[stage]) {
            setStatus(`${progressLabels[stage]}${Number.isFinite(elapsedMs) ? ` ${Math.floor(elapsedMs / 1000)} s` : ""}`);
          }
        } catch { /* The result request holds the final status. */ }
        if (current === controller && !signal.aborted) progressTimer = setTimeout(poll, 1200);
      };
      setStatus("Anfrage läuft …");
      progressTimer = setTimeout(poll, 450);
      const data = await request(endpoint + "analyze", {
        provider: settings?.selected?.builtin ? "builtin" : "ollama", runtimeModel: settings?.selected?.name, mode: "analyze", manufacturer: manufacturer.value,
        model: model.value, firmware: firmware.value, dmxMode: dmxMode.value, notes: notes.value,
        text: text.value, urls: links, files: uploads, refresh, requestId
      }, {signal});
      signal.throwIfAborted();
      setStatus(data.profile ? "Auswertung abgeschlossen." : "Quellenübersicht bereit.");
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
    builtin.dispose();
    lifecycle.abort();
    current?.abort();
    stopProgress();
  }

  for (const input of [manufacturer, model, firmware]) input.addEventListener("input", updateLibraryMatches);
  for (const input of [text, urls]) input.addEventListener("input", updateStart);
  files.addEventListener("change", updateStart);
  // Opened from the AI helper with a manual that is already there.
  if (given?.files?.length) { const box = new DataTransfer(); for (const file of given.files) box.items.add(file); files.files = box.files; }
  if (given?.text) text.value = given.text.slice(0, text.maxLength);
  if (given?.manufacturer) manufacturer.value = given.manufacturer;
  if (given?.model) model.value = given.model;
  runtime.addEventListener("change", loadRuntime);
  form.addEventListener("submit", event => {
    event.preventDefault();
    analyze();
  });
  close.addEventListener("click", () => { dispose(); onClose(); });
  cancel.addEventListener("click", () => current?.abort());
  reload.addEventListener("click", loadRuntime);
  loadRuntime();
  return dispose;
}
