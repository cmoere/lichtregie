import {ask} from "./ask-dialog.mjs";
import {localize, uiLanguage, uiLocale} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";

/* "Updates und Version" panel: same states, buttons and options as in GottesdienstRegie. */

export function localizedReleaseNotes(value, language = uiLanguage) {
  const source = String(value ?? "");
  const german = /^## Ausführliche Versionshinweise\s*$/m.exec(source);
  const english = /^## Detailed release notes\s*$/m.exec(source);
  if (!german || !english || english.index <= german.index) return source;
  return language === "en" ? source.slice(english.index + english[0].length).trim() :
    source.slice(german.index + german[0].length, english.index).trim();
}

export function conciseReleaseSummary(value) {
  return String(value ?? "").split(/\r?\n/)
    .map(line => line.replace(/^\s*[-*•#>]+\s*/, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").trim())
    .filter(line => line && !/^PGB Light\s+\d/i.test(line) && !/^Veröffentlicht|^Released|^Die Prüfsummen|^Die macOS-Pakete/i.test(line))
    .slice(0, 2).join(" · ");
}

export function plainReleaseNotes(value) {
  return String(value ?? "").split(/\r?\n/)
    .map(line => line.replace(/^#{1,6}\s*/, "").replace(/^\s*[-*]\s+/, "• ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, ""))
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function remainingText(seconds) {
  if (seconds === undefined) return localize("Restzeit wird berechnet …");
  return seconds < 60
    ? localize("ca. [#1#] Sek. verbleibend").replace("[#1#]", String(Math.max(1, seconds)))
    : localize("ca. [#1#] Min. verbleibend").replace("[#1#]", String(Math.max(1, Math.ceil(seconds / 60))));
}

export function updateStatusText(status) {
  const fill = (text, value) => localize(text).replace("[#1#]", value ?? "");
  switch (status?.state) {
    case "checking": return localize("Suche nach Updates …");
    case "available": return fill("Version [#1#] ist verfügbar.", status.version);
    case "not-available": return localize("PGB Light ist aktuell.");
    case "downloading": return `${fill("Update wird heruntergeladen: [#1#] %", String(status.percent ?? 0))} · ${remainingText(status.etaSeconds)}`;
    case "cancelled": return localize(status.message || "Der Update-Download wurde abgebrochen.");
    case "downloaded": return fill("Version [#1#] ist bereit zur Installation.", status.version);
    case "error": return fill("Updatefehler: [#1#]", localize(status.message || "Unbekannter Fehler"));
    case "development": return localize("Updateprüfung ist nur in der installierten App verfügbar.");
    default: return "";
  }
}

export function mountUpdateSettings(root, api) {
  const field = name => root.querySelector(`[data-${name}]`);
  const state = field("update-state");
  const bar = state.querySelector("i");
  const text = state.querySelector("span");
  const brief = state.querySelector("small");
  const cancel = field("update-cancel");
  const check = field("update");
  const download = field("update-download");
  const install = field("update-install");
  const notes = field("update-notes");
  const options = {automaticUpdates: field("update-automatic"), autoDownloadUpdates: field("update-auto-download"),
    installUpdatesOnQuit: field("update-on-quit"), betaUpdates: field("update-beta")};
  const date = new Intl.DateTimeFormat(uiLocale, {dateStyle: "medium", timeStyle: "short"});
  const megabytes = new Intl.NumberFormat(uiLocale, {style: "unit", unit: "megabyte", maximumFractionDigits: 1});
  let status = {state: "idle"};
  let events = 0;
  let preferences = {};

  attachIcon(cancel, "close");
  attachIcon(check, "refresh");
  attachIcon(download, "download");
  attachIcon(install, "check");

  function render() {
    const message = updateStatusText(status);
    state.hidden = !message;
    state.className = `pgb-update-state ${status.state}`;
    text.textContent = message;
    const progress = status.state === "downloading";
    bar.style.width = progress ? `${status.percent ?? 0}%` : "0";
    if (progress) {
      state.setAttribute("role", "progressbar");
      state.setAttribute("aria-valuenow", String(status.percent ?? 0));
      state.setAttribute("aria-valuemin", "0");
      state.setAttribute("aria-valuemax", "100");
    } else {
      state.setAttribute("role", "status");
      for (const name of ["aria-valuenow", "aria-valuemin", "aria-valuemax"]) state.removeAttribute(name);
    }
    const body = localizedReleaseNotes(status.releaseNotes);
    const summary = status.state === "available" ? conciseReleaseSummary(body) : "";
    brief.textContent = summary;
    brief.hidden = !summary;
    cancel.hidden = !progress;
    check.disabled = ["checking", "downloading"].includes(status.state);
    download.hidden = !["available", "cancelled"].includes(status.state);
    install.hidden = status.state !== "downloaded";
    const releaseNotes = plainReleaseNotes(body);
    notes.hidden = !releaseNotes;
    notes.querySelector("p").textContent = releaseNotes;
  }

  function apply(next) {
    if (next?.state !== "checking") events++;
    status = next || {state: "idle"};
    render();
  }

  function renderPreferences() {
    for (const [key, input] of Object.entries(options)) {
      input.checked = preferences[key] === true;
      input.disabled = false;
    }
    field("update-channel").textContent = localize(preferences.betaUpdates ? "BETA" : "Stabil");
  }

  async function savePreference(patch) {
    for (const input of Object.values(options)) input.disabled = true;
    try { preferences = await api.setPreferences(patch); }
    catch { field("update-preferences-error").textContent = localize("Die Update-Einstellungen konnten nicht gespeichert werden."); }
    renderPreferences();
  }

  for (const [key, input] of Object.entries(options)) {
    input.addEventListener("change", async () => {
      if (key === "betaUpdates" && input.checked && !preferences.betaWarningAccepted &&
        !await ask(localize("Beta-Versionen enthalten neue Funktionen früher, können aber noch Fehler oder unfertige Bereiche enthalten. Beta-Updates aktivieren?"))) {
        input.checked = false;
        return;
      }
      field("update-preferences-error").textContent = "";
      void savePreference({[key]: input.checked});
    });
  }

  check.addEventListener("click", async () => {
    const before = events;
    apply({state: "checking"});
    try {
      const result = await api.check();
      if (events === before && result) apply(result);
    } catch (error) {
      if (events === before) apply({state: "error", message: error?.message});
    }
  });
  download.addEventListener("click", () => void api.download());
  install.addEventListener("click", () => void api.install());
  cancel.addEventListener("click", () => void api.cancelDownload());
  api.onStatus(apply);

  async function refresh() {
    try { apply(await api.status()); } catch { /* The next status event updates the panel. */ }
    try {
      preferences = await api.preferences();
      renderPreferences();
    } catch {
      field("update-preferences-error").textContent = localize("Die Update-Einstellungen konnten nicht gelesen werden.");
    }
    try {
      const meta = await api.metadata();
      field("update-version").textContent = meta.version;
      void loadHistory(meta.version);
      field("update-installed").textContent = date.format(new Date(meta.installedAt));
      field("update-modified").textContent = date.format(new Date(meta.modifiedAt));
      field("update-size").textContent = megabytes.format(meta.fileSize / 1024 / 1024);
      field("update-executable").textContent = meta.executable;
      field("update-details").hidden = false;
    } catch {
      field("update-details").hidden = true;
      void loadHistory(null);
    }
  }

  let history = null;
  async function loadHistory(version) {
    const host = field("release-history");
    if (!host) return;
    try {
      history ??= await fetch("/releases.json").then(response => { if (!response.ok) throw Error(); return response.json(); });
      renderReleaseHistory(host, history, {current: version, openWeb: api.openWeb});
    } catch {
      host.replaceChildren(Object.assign(document.createElement("p"), {textContent: localize("Versionshinweise konnten nicht geladen werden.")}));
    }
  }

  void refresh();
  return {refresh, loadHistory, focus: () => root.scrollIntoView({block: "start"})};
}

/* Update history like GottesdienstRegie: version lines, builds with overview and sections. */
const categoryNames = {new: "Neu", improved: "Verbessert", fixed: "Behoben", security: "Sicherheit",
  known: "Noch offen / Hinweise", practice: "Bedienung und Einordnung"};

export function releaseText(value, language = uiLanguage) {
  if (typeof value === "string") return value;
  return value?.[language] ?? value?.de ?? value?.en ?? "";
}

export function renderReleaseHistory(host, data, {current, language = uiLanguage, openWeb} = {}) {
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const date = new Intl.DateTimeFormat(uiLocale, {dateStyle: "long"});
  host.replaceChildren();
  if (openWeb) {
    const web = make("button", localize("Versionshinweise im Web öffnen"), "pgb-release-web");
    web.type = "button";
    web.addEventListener("click", openWeb);
    attachIcon(web, "upload");
    host.append(web);
  }
  (data?.versions ?? []).forEach((line, lineIndex) => {
    const lineNode = make("details", "", "pgb-release-line");
    lineNode.open = lineIndex === 0 || line.builds.some(build => build.version === current);
    lineNode.append(make("summary", `${localize("Version")} ${line.line}`));
    line.builds.forEach((build, buildIndex) => {
      const buildNode = make("details", "", "pgb-release-build");
      buildNode.open = build.version === current || (lineIndex === 0 && buildIndex === 0 && !current);
      const summary = make("summary");
      summary.append(make("span", build.version));
      const meta = make("small", build.releaseDate ? date.format(new Date(build.releaseDate + "T12:00:00")) : "");
      if (build.version === current) meta.textContent += ` · ${localize("Aktuelle Version")}`;
      summary.append(meta);
      if (build.version === current) buildNode.dataset.current = "true";
      buildNode.append(summary);
      if (build.overview) {
        const overview = make("section");
        overview.append(make("h4", releaseText(build.overview.label, language)), make("p", releaseText(build.overview.text, language)));
        buildNode.append(overview);
      }
      for (const [key, entries] of Object.entries(build.sections ?? {})) {
        if (!entries?.length) continue;
        const section = make("section", "", `pgb-release-${key}`);
        section.append(make("h4", localize(categoryNames[key] ?? key)));
        for (const entry of entries) {
          const row = make("p");
          row.append(make("b", releaseText(entry.label, language) + ". "), make("span", releaseText(entry.text, language)));
          section.append(row);
        }
        buildNode.append(section);
      }
      lineNode.append(buildNode);
    });
    host.append(lineNode);
  });
}
