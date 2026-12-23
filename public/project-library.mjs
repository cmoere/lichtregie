// Start page: switch between complete projects on this computer, create an empty project,
// the demo project or the write-protected Gottesdienst project from the Lightkey template.
import {ask} from "./ask-dialog.mjs";
import {attachIcon} from "./icons.mjs";
import {uiLocale} from "./i18n.mjs";

const activeKey = "pgb-light-library-active";
const kindLabel = {demo: "Demo", template: "Vorlage"};
const count = value => Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0;
const isEmpty = project => !count(project.fixtures) && !count(project.cues) && !count(project.lightkey?.cues) && !count(project.lightkey?.presets);

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function readActive() {
  try { return localStorage.getItem(activeKey) || null; } catch { return null; }
}
function writeActive(id) {
  try { if (id) localStorage.setItem(activeKey, id); else localStorage.removeItem(activeKey); } catch { /* Not remembered in this browser. */ }
}

/**
 * host: container element. Callbacks from the app:
 *  getProject() current project (plain object), applyProject(project) loads one,
 *  emptyProject(name), demoProject(), buildService() imports the Lightkey template into the
 *  current (empty) project, blocked() reason why switching is not possible right now ("" = ok),
 *  openLive() jumps to live operation, status(text, level).
 */
export function mountProjectLibrary(host, {request, getProject, applyProject, emptyProject, demoProject, buildService, blocked, openLive, status}) {
  const send = (action, body) => request("/project-library", {action, body});
  const dateFormat = new Intl.DateTimeFormat(uiLocale, {dateStyle: "medium", timeStyle: "short"});
  let active = readActive();
  let projects = [];
  let working = false;

  const intro = element("p", "Wähle das Projekt für diesen Rechner. Jedes Projekt enthält Geräte, Patch, Szenen und den Lightkey-Bereich. Beim Wechsel wird das aktuelle Projekt automatisch gespeichert.", "pgb-start-intro");
  const message = element("p", "", "pgb-start-message");
  message.setAttribute("role", "status");
  const currentHost = element("section", "", "pgb-start-current");
  const createHost = element("section", "", "pgb-start-create");
  const listHost = element("section", "", "pgb-start-list");
  host.replaceChildren(intro, message, currentHost, createHost, listHost);

  const button = (label, icon, action, className = "") => {
    const node = element("button", label, className);
    node.type = "button";
    attachIcon(node, icon);
    node.addEventListener("click", () => perform(action));
    return node;
  };
  const say = (text, level = "info") => { message.textContent = text; message.dataset.level = level; };

  async function perform(task) {
    if (working) return;
    working = true;
    host.setAttribute("aria-busy", "true");
    say("");
    try { await task(); }
    catch (error) { say(error.message || "Das hat nicht geklappt.", "error"); }
    finally { working = false; host.removeAttribute("aria-busy"); await refresh().catch(() => {}); }
  }

  function guard() {
    const reason = blocked();
    if (reason) throw Error(reason);
  }

  /** Stores the open project in the list (write-protected projects stay unchanged). */
  async function saveCurrent() {
    const project = getProject();
    const record = projects.find(item => item.id === active);
    if (record?.locked) return record;
    if (!record && isEmpty(project)) return null;
    const saved = await send("save", {id: active ?? undefined, name: project.projectName, kind: record?.kind ?? "project", project});
    active = saved.id;
    writeActive(active);
    return saved;
  }

  async function open(id) {
    guard();
    if (id === active) { openLive(); return; }
    await saveCurrent();
    const record = await send("read", {id});
    applyProject(record.project);
    active = record.id;
    writeActive(active);
    status(`Projekt „${record.name}“ geöffnet.`);
  }

  async function createFrom(project, {name, kind = "project", locked = false}) {
    applyProject({...project, projectName: name, ...(locked ? {locked: true} : {})});
    const saved = await send("create", {name, kind, locked, project: getProject()});
    active = saved.id;
    writeActive(active);
    return saved;
  }

  async function createEmpty() {
    guard();
    await saveCurrent();
    await createFrom(emptyProject(), {name: "Neues Projekt"});
    status("Neues leeres Projekt angelegt.");
  }

  async function createDemo() {
    guard();
    const existing = projects.find(item => item.kind === "demo");
    if (existing && !confirm("Es gibt schon ein Demo-Projekt. Ein weiteres anlegen? (Abbrechen öffnet das vorhandene.)")) return open(existing.id);
    await saveCurrent();
    await createFrom(demoProject(), {name: "Demo-Projekt", kind: "demo"});
    status("Demo-Projekt angelegt: 8 Geräte und 9 Szenen für einen Gottesdienst. Zum Ausprobieren in der Live-Ansicht.");
  }

  async function createService() {
    guard();
    const existing = projects.find(item => item.kind === "template");
    if (existing) return open(existing.id);
    await saveCurrent();
    say("Gottesdienst-Projekt wird aus der Lightkey-Datei erstellt …");
    applyProject({...emptyProject(), projectName: "Gottesdienst (Lightkey)"});
    await buildService();
    const project = {...getProject(), projectName: "Gottesdienst (Lightkey)", locked: true};
    applyProject(project);
    const saved = await send("create", {name: "Gottesdienst (Lightkey)", kind: "template", locked: true, project: getProject()});
    active = saved.id;
    writeActive(active);
    say("");
    status("Gottesdienst-Projekt aus der Lightkey-Datei erstellt. Es ist schreibgeschützt – für Änderungen eine Kopie anlegen.");
  }

  // Rebuilds the protected Gottesdienst project from the Lightkey file (e.g. after an update brought new import features).
  async function rebuild(record) {
    guard();
    if (!confirm(`„${record.name}“ neu aus der Lightkey-Datei erstellen? Das schreibgeschützte Projekt wird ersetzt; bearbeitbare Kopien bleiben unverändert.`)) return;
    await saveCurrent();
    say("Gottesdienst-Projekt wird neu aus der Lightkey-Datei erstellt …");
    applyProject({...emptyProject(), projectName: "Gottesdienst (Lightkey)"});
    await buildService();
    applyProject({...getProject(), projectName: "Gottesdienst (Lightkey)", locked: true});
    const saved = await send("create", {name: "Gottesdienst (Lightkey)", kind: "template", locked: true, project: getProject()});
    active = saved.id;
    writeActive(active);
    projects = await send("remove", {id: record.id});
    say("");
    status("Gottesdienst-Projekt neu aus der Lightkey-Datei erstellt (inklusive Bühnenzeichnung).");
  }

  async function copy(id) {
    guard();
    await saveCurrent();
    const record = await send("read", {id});
    const {locked, ...project} = record.project;
    await createFrom(project, {name: `${record.name} (Kopie)`.slice(0, 80)});
    status(`Bearbeitbare Kopie von „${record.name}“ angelegt und geöffnet.`);
  }

  async function rename(record) {
    const name = prompt("Neuer Name für das Projekt:", record.name);
    if (!name?.trim()) return;
    projects = await send("rename", {id: record.id, name: name.trim()});
    if (record.id === active) {
      const project = getProject();
      applyProject({...project, projectName: name.trim().slice(0, 80)}, {keepView: true});
    }
  }

  async function remove(record) {
    if (record.id === active) throw Error("Das geöffnete Projekt kann nicht gelöscht werden. Öffne zuerst ein anderes.");
    if (!await ask(`„${record.name}“ von diesem Rechner löschen? Das lässt sich nicht rückgängig machen.`)) return;
    projects = await send("remove", {id: record.id});
  }

  const describe = record => [`${record.fixtures} Geräte`, `${record.cues} Szenen/Cues`,
    `geändert ${dateFormat.format(record.edited)}`].join(" · ");

  function badges(record) {
    const wrap = element("span", "", "pgb-start-badges");
    if (record.locked) wrap.append(Object.assign(attachIcon(element("span", "Schreibgeschützt", "pgb-start-badge is-locked"), "lock")));
    if (kindLabel[record.kind]) wrap.append(element("span", kindLabel[record.kind], "pgb-start-badge"));
    return wrap;
  }

  function renderCurrent() {
    const project = getProject();
    const record = projects.find(item => item.id === active);
    const card = element("div", "", "pgb-start-card is-current");
    const icon = attachIcon(element("span", "", "pgb-start-card-icon"), record?.kind === "template" ? "church" : record?.kind === "demo" ? "sparkles" : "projects");
    const text = element("div", "", "pgb-start-card-text");
    text.append(element("span", "Geöffnetes Projekt", "pgb-start-eyebrow"), element("strong", project.projectName || "Unbenanntes Projekt"),
      element("span", record ? describe(record) : `${project.fixtures?.length ?? 0} Geräte · ${project.cues?.length ?? 0} Szenen`, "pgb-start-meta"));
    if (record) text.append(badges(record));
    const actions = element("div", "", "pgb-start-actions");
    actions.append(button("Live-Steuerung öffnen", "play", async () => openLive(), "pgb-start-primary"));
    if (project.locked && record) actions.append(button("Bearbeitbare Kopie anlegen", "copy", () => copy(record.id)));
    card.append(icon, text, actions);
    if (project.locked) card.append(element("p", "Dieses Projekt ist schreibgeschützt: Szenen und Cues lassen sich abspielen, aber Geräte, Patch, Szenen und Lightkey-Programmierung nicht ändern.", "pgb-start-note"));
    currentHost.replaceChildren(element("h3", "Aktuell"), card);
  }

  function renderCreate() {
    const tile = (title, text, icon, action, extra = "") => {
      const node = element("button", "", "pgb-start-tile " + extra);
      node.type = "button";
      const glyph = attachIcon(element("span", "", "pgb-start-tile-icon"), icon);
      node.append(glyph, element("strong", title), element("span", text));
      node.addEventListener("click", () => perform(action));
      return node;
    };
    const service = projects.find(item => item.kind === "template");
    const grid = element("div", "", "pgb-start-tiles");
    grid.append(
      tile("Leeres Projekt", "Ohne Geräte und Szenen neu beginnen.", "filePlus", createEmpty),
      tile("Demo-Projekt", "8 Geräte und 9 Szenen zum Ausprobieren – ohne angeschlossene Technik.", "sparkles", createDemo),
      tile(service ? "Gottesdienst öffnen" : "Gottesdienst aus Lightkey", "Das Gottesdienst-Projekt der Philippus-Gemeinde aus der Lightkey-Datei – schreibgeschützt, damit nichts verstellt wird.", "church", createService, "is-service")
    );
    createHost.replaceChildren(element("h3", "Neues Projekt"), grid);
  }

  function renderList() {
    const rows = element("div", "", "pgb-start-rows");
    for (const record of projects) {
      const row = element("div", "", "pgb-start-row" + (record.id === active ? " is-active" : ""));
      const icon = attachIcon(element("span", "", "pgb-start-row-icon"), record.kind === "template" ? "church" : record.kind === "demo" ? "sparkles" : "projects");
      const text = element("div", "", "pgb-start-row-text");
      const title = element("strong", record.name);
      text.append(title, element("span", describe(record), "pgb-start-meta"));
      if (record.locked || kindLabel[record.kind]) text.append(badges(record));
      const actions = element("div", "", "pgb-start-actions");
      if (record.id === active) actions.append(element("span", "Geöffnet", "pgb-start-open-label"));
      else actions.append(button("Öffnen", "arrowRight", () => open(record.id), "pgb-start-primary"));
      actions.append(button("Kopie", "copy", () => copy(record.id)));
      if (record.kind === "template") actions.append(button("Neu erstellen", "refresh", () => rebuild(record)));
      if (!record.locked) actions.append(button("Umbenennen", "edit", () => rename(record)));
      if (record.id !== active) actions.append(button("Löschen", "trash", () => remove(record), "pgb-start-danger"));
      row.append(icon, text, actions);
      rows.append(row);
    }
    if (!projects.length) rows.append(element("p", "Noch keine gespeicherten Projekte.", "pgb-start-meta"));
    listHost.replaceChildren(element("h3", `Alle Projekte auf diesem Rechner (${projects.length})`), rows);
  }

  function render() {
    renderCurrent();
    renderCreate();
    renderList();
  }

  async function refresh() {
    projects = await send("list");
    if (active && !projects.some(item => item.id === active)) { active = null; writeActive(null); }
    render();
  }

  return {
    refresh: () => perform(async () => { if (!blocked()) await saveCurrent(); }),
    /** First start: put the open project into the list; reopen write-protected projects unchanged. */
    async initialize() {
      try {
        projects = await send("list");
        const record = projects.find(item => item.id === active);
        if (record?.locked && !blocked()) applyProject((await send("read", {id: record.id})).project, {keepView: true});
        else if (!record) {
          // Only remember a project that has content (a fresh, empty browser adds nothing).
          active = null;
          writeActive(null);
          await saveCurrent();
        }
        await refresh();
      } catch (error) {
        say(error.message || "Die Projektliste ist nicht erreichbar.", "error");
      }
    },
    /** Keep the list copy current (called after saving; cheap enough every few seconds). */
    async sync() {
      if (working || blocked()) return;
      const record = projects.find(item => item.id === active);
      if (!record || record.locked) return;
      await saveCurrent().catch(() => {});
    },
    get activeId() { return active; }
  };
}
