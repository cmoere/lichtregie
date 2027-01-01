// Project browser, the first thing PGB Light shows: recently used projects with a small picture of their stage,
// new projects, files from this computer and the demo projects side by side.
import {ask} from "./ask-dialog.mjs";
import {openContextMenu} from "./desk-inspector.mjs";
import {attachIcon} from "./icons.mjs";
import {localize, uiLocale} from "./i18n.mjs";
import {named} from "./lightkey-ui.mjs";
import {createSeason, greeting} from "./start-season.mjs";
import {cleanProjectName, projectNameField} from "./project-name.mjs";

const activeKey = "pgb-light-library-active", closedKey = "pgb-light-library-closed", amountKey = "pgb-light-library-amount";
const amounts = [6, 12, 24, 0];
const count = value => Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0;
const isEmpty = project => !count(project.fixtures) && !count(project.cues) && !count(project.lightkey?.cues) && !count(project.lightkey?.presets);
const symbolOf = kind => kind.startsWith("demo") ? "sparkles" : "projects";
/** Kind a demo project is stored with. */
const demoKind = id => id === "gemeinde" ? "demo" : `demo-${id}`;

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const readStore = key => { try { return localStorage.getItem(key) || null; } catch { return null; } };
const writeStore = (key, value) => { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* Not remembered in this browser. */ } };
const readActive = () => readStore(activeKey), writeActive = id => writeStore(activeKey, id);

/**
 * host: container element. Callbacks from the app:
 *  getProject() current project (plain object), applyProject(project) loads one,
 *  emptyProject(name), demos: list of the demo projects, demoProject(id),
 *  importLightkey(bytes, name) a .lightkeyproj, readProject(value) checks a project file (null = not one),
 *  away() a project from the offline workspace is on the desk (this list is not in charge then),
 *  blocked() reason why switching is not possible right now ("" = ok), picture() small picture of the stage or null,
 *  lightsOn() whether closing changes the light, lightsOff() ends it, onClosed(closed) a project was closed or opened,
 *  form(title, fields, submit, label) asks for a name, openLive() jumps to live operation, openSettings(), openHelp(),
 *  status(text, level), version text or a promise of it, userName() for the greeting.
 */
/** Whether the program was already open in this window; a new start of the program begins without it. */
function openedBefore() {
  try { const before = sessionStorage.getItem("pgb-light-opened") === "1"; sessionStorage.setItem("pgb-light-opened", "1"); return before; } catch { return false; }
}
export function mountProjectLibrary(host, {request, getProject, applyProject, emptyProject, demos: offered = [], demoProject, importLightkey, readProject, blocked, away = () => false,
  picture, lightsOn, lightsOff, onClosed, form, userName = () => "", openLive, openSettings, openHelp, status, version = ""}) {
  // Right after the start the app can be busy for a while (loading the AI, for example). What changes nothing twice is simply asked again.
  const repeatable = new Set(["list", "read", "touch"]);
  async function send(action, body) {
    for (let attempt = 1; ; attempt++) {
      try { return await request("/project-library", {action, body}); }
      catch (error) { if (attempt === 3 || error.name !== "TimeoutError" || !repeatable.has(action)) throw error; }
    }
  }
  const dateFormat = new Intl.DateTimeFormat(uiLocale, {dateStyle: "medium", timeStyle: "short"}), timeFormat = new Intl.DateTimeFormat(uiLocale, {timeStyle: "short"});
  let active = readActive();
  let closed = readStore(closedKey) === "1", waiting = false;
  let amount = amounts.includes(Number(readStore(amountKey) ?? NaN)) ? Number(readStore(amountKey)) : 12;
  let projects = [];
  let working = false;
  let chosen = null;
  let serial = 0;

  const message = element("p", "", "pgb-start-message");
  message.setAttribute("role", "status");
  const fileInput = Object.assign(element("input"), {type: "file", accept: ".json,.pgblight,.lightkeyproj", hidden: true});
  const side = element("aside", "", "pgb-start-side"), shelf = element("div", "", "pgb-start-shelf"), foot = element("footer", "", "pgb-start-foot");
  const panel = element("div", "", "pgb-start-panel");
  panel.append(side, shelf, foot);
  const hello = element("p", "", "pgb-start-hello"), season = createSeason({page: host.closest(".pgb-start") ?? host, panel});
  host.replaceChildren(hello, panel, fileInput);
  function greet() {
    const [text, name] = greeting(new Date(), userName());
    hello.replaceChildren(element("span", text), ...(name ? [document.createTextNode(", "), named("b", name)] : []));
  }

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

  function setClosed(next, {keep = false} = {}) {
    closed = next;
    writeStore(closedKey, next ? "1" : null);
    onClosed(next && !away(), keep);
  }
  /** The desk plays: the browser is done. */
  function enter() { waiting = false; setClosed(false); openLive(); }

  /** Stores the open project in the list (write-protected projects stay unchanged). */
  async function saveCurrent() {
    const project = getProject();
    const record = projects.find(item => item.id === active);
    const image = closed ? null : picture(Boolean(record?.picture));
    if (record?.locked) return image ? send("touch", {id: record.id, picture: image}) : record;
    if (!record && isEmpty(project)) return null;
    const saved = await send("save", {id: active ?? undefined, name: project.projectName, kind: record?.kind ?? "project", project, picture: image});
    active = saved.id;
    writeActive(active);
    return saved;
  }

  async function open(id) {
    guard();
    if (id === active && !closed) { openLive(); return; }
    // Still loaded since the program was opened: light that was restored after a crash stays on.
    if (id === active && waiting) { setClosed(false, {keep: true}); waiting = false; await send("touch", {id, opened: true}); openLive(); return; }
    await saveCurrent();
    const record = await send("read", {id});
    applyProject(record.project);
    active = record.id;
    writeActive(active);
    await send("touch", {id, opened: true});
    status(`Projekt „${record.name}“ geöffnet.`);
    enter();
  }

  /** The write-protected "Gottesdienst (Lightkey)" of earlier versions is gone; the history keeps it like any deleted project. Own copies stay. */
  async function dropService() {
    if (blocked()) return;
    for (const record of projects.filter(item => item.kind === "template" && item.locked)) {
      if (record.id === active) { active = null; writeActive(null); applyProject(emptyProject()); }
      projects = await send("remove", {id: record.id});
    }
  }

  /** Back to the project browser. As in Lightkey the lights go off, so it asks first when some are on. */
  async function close() {
    guard();
    if (closed) return;
    if (lightsOn() && !await ask("Projekt schließen?\nDas Licht geht dabei aus.", "Projekt schließen")) return;
    guard();
    // Stored before anything is switched off; without a stored copy the project stays open.
    const saved = await saveCurrent();
    await lightsOff();
    if (!saved) { active = null; writeActive(null); }
    chosen = active;
    setClosed(true);
  }

  /** New projects and copies belong to whoever makes them; a file keeps the name that is in it. */
  async function createFrom(project, {name, kind = "project", locked = false, by = userName()}) {
    const {createdBy: _earlier, ...rest} = project;
    applyProject({...rest, ...(by ? {createdBy: by} : {}), projectName: name, ...(locked ? {locked: true} : {})});
    const saved = await send("create", {name, kind, locked, project: getProject(), opened: true});
    active = saved.id;
    writeActive(active);
    return saved;
  }

  /** A name nobody has yet: "Neues Projekt", "Neues Projekt 2" … */
  function freeName(name) {
    const taken = new Set(projects.map(item => item.name));
    for (let number = 1; ; number++) { const next = cleanProjectName(name, number > 1 ? ` ${number}` : ""); if (!taken.has(next)) return next; }
  }

  /** New project: first the name, then the first steps in the desk. */
  function askNew() {
    const reason = blocked();
    if (reason) { say(reason, "error"); return; }
    form("Neues Projekt", [["name", "Name", freeName(localize("Neues Projekt")), {...projectNameField, required: true}]], ({name}) => { void perform(() => createEmpty(name.trim())); }, "Anlegen");
  }

  async function createEmpty(name) {
    guard();
    await saveCurrent();
    await createFrom(emptyProject(), {name: name || localize("Neues Projekt")});
    status("Neues leeres Projekt angelegt.");
    enter();
  }

  /** A file from the computer becomes a project of its own; the open project stays as it is. */
  async function openFile(file) {
    guard();
    const title = cleanProjectName(file.name.replace(/\.[^.]+$/, ""));
    if (/\.lightkeyproj$/i.test(file.name)) {
      const bytes = new Uint8Array(await file.arrayBuffer()), before = getProject();
      await saveCurrent();
      applyProject({...emptyProject(), projectName: title});
      // A file that cannot be read leaves everything as it was.
      try { await importLightkey(bytes, file.name); }
      catch (error) { applyProject(before); throw error; }
      await createFrom(getProject(), {name: freeName(title)});
    } else {
      let value = null;
      try { value = JSON.parse(await file.text()); } catch { /* Reported below. */ }
      const project = readProject(value);
      if (!project) throw Error("Diese Datei enthält kein Projekt von PGB Light oder Lightkey.");
      await saveCurrent();
      const {locked, ...rest} = project;
      await createFrom(rest, {name: freeName(project.projectName || title), by: project.createdBy ?? ""});
    }
    status(`Projekt „${getProject().projectName}“ geöffnet.`);
    enter();
  }

  async function exportFile(record) {
    if (record.id === active && !closed) await saveCurrent();
    const {project} = await send("read", {id: record.id});
    const link = Object.assign(element("a"), {download: `${record.name.replace(/[\\/:*?"<>|]+/g, "-")}.json`});
    link.href = URL.createObjectURL(new Blob([JSON.stringify({format: "lichtregie-project", ...project}, null, 2)], {type: "application/json"}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function createDemo({id, name, fixtures}) {
    guard();
    const kind = demoKind(id), existing = projects.find(item => item.kind === kind), title = localize(name);
    if (existing?.id === active && !closed) return openLive();
    await saveCurrent();
    // Always the template of this version; the stored one is only a copy for the list.
    applyProject({...await demoProject(id), projectName: title, locked: true});
    active = (await send("template", {name: title, kind, project: getProject(), opened: true})).id;
    writeActive(active);
    status(`Vorlage „${title}“ geöffnet: ${fixtures} Geräte zum Ausprobieren.`);
    enter();
  }

  async function copy(id) {
    guard();
    await saveCurrent();
    const record = await send("read", {id});
    const {locked, ...project} = record.project;
    await createFrom(project, {name: freeName(cleanProjectName(record.name, ` (${localize("Kopie")})`))});
    status(`Bearbeitbare Kopie von „${record.name}“ angelegt und geöffnet.`);
    enter();
  }

  function rename(record) {
    form("Projekt umbenennen", [["name", "Name", record.name, {...projectNameField, required: true}]], ({name}) => {
      const next = name.trim();
      if (next && next !== record.name) void perform(async () => {
        projects = await send("rename", {id: record.id, name: next});
        if (record.id === active) applyProject({...getProject(), projectName: cleanProjectName(next)}, {keepView: true});
      });
    });
  }

  function askAuthor(record) {
    form("Ersteller des Projekts", [["name", "Name", record.author || userName(), {maxLength: 60}]], ({name}) => {
      const next = name.trim();
      if (next !== record.author) void perform(async () => {
        projects = await send("author", {id: record.id, name: next});
        if (record.id === active) { const {createdBy: _old, ...project} = getProject(); applyProject(next ? {...project, createdBy: next} : project, {keepView: true}); }
      });
    });
  }

  async function remove(record) {
    if (record.id === active && !closed) throw Error("Das geöffnete Projekt kann nicht gelöscht werden. Öffne zuerst ein anderes.");
    if (!await ask(`„${record.name}“ von diesem Rechner löschen? Das lässt sich nicht rückgängig machen.`)) return;
    projects = await send("remove", {id: record.id});
    if (record.id === active) { active = null; writeActive(null); applyProject(emptyProject()); }
  }

  /** "Heute, 14:05" for today, otherwise the date. */
  function when(time) {
    const day = value => new Date(value).toDateString();
    if (day(time) === day(Date.now())) return `${localize("Heute")}, ${timeFormat.format(time)}`;
    if (day(time) === day(Date.now() - 864e5)) return `${localize("Gestern")}, ${timeFormat.format(time)}`;
    return dateFormat.format(time);
  }
  const contents = record => `${record.fixtures} Geräte · ${record.cues} Cues`;

  /* Entries of the shelf: a stored project ({record}) or a demo that is only made when it is opened ({make}). */
  let entries = [];
  const entryOf = key => entries.find(entry => entry.key === key) ?? null;
  const templateOf = record => offered.find(demo => demoKind(demo.id) === record?.kind);
  const start = entry => perform(entry.make ?? (() => { const demo = templateOf(entry.record); return demo ? createDemo(demo) : open(entry.record.id); }));

  function menuOf(entry) {
    const {record} = entry;
    if (!record) return [["Öffnen", () => start(entry), {icon: "arrowRight"}]];
    const running = record.id === active && !closed;
    return [
      [running ? "Zurück zum Projekt" : "Öffnen", () => start(entry), {icon: "arrowRight"}],
      running ? ["Projekt schließen", () => perform(close), {icon: "close"}] : null,
      null,
      ["Umbenennen …", () => rename(record), {icon: "edit", disabled: record.locked, key: "F2"}],
      ["Ersteller eintragen …", () => askAuthor(record), {icon: "team", disabled: record.locked}],
      ["Kopie anlegen", () => perform(() => copy(record.id)), {icon: "copy"}],
      ["Als Datei sichern …", () => perform(() => exportFile(record)), {icon: "download"}],
      null,
      ["Löschen …", () => perform(() => remove(record)), {icon: "trash", danger: true, disabled: running}]
    ].filter((item, index, all) => item || all[index - 1]);
  }

  function choose(key, focus = false) {
    chosen = key;
    for (const card of shelf.querySelectorAll(".pgb-start-card")) {
      const on = card.dataset.entry === key;
      card.setAttribute("aria-selected", String(on));
      card.tabIndex = on ? 0 : -1;
      if (on && focus) { card.focus({preventScroll: true}); card.scrollIntoView({block: "nearest", inline: "nearest"}); }
    }
    if (!shelf.querySelector('.pgb-start-card[tabindex="0"]')) shelf.querySelector(".pgb-start-card")?.setAttribute("tabindex", "0");
    renderFoot();
  }

  /** Next card in a direction, by what is seen: the nearest one in the row above or below. */
  function neighbour(card, key) {
    const cards = [...shelf.querySelectorAll(".pgb-start-card")], at = cards.indexOf(card);
    if (key === "Home") return cards[0];
    if (key === "End") return cards.at(-1);
    if (key === "ArrowLeft") return cards[at - 1];
    if (key === "ArrowRight") return cards[at + 1];
    const from = card.getBoundingClientRect(), down = key === "ArrowDown";
    const rows = cards.map(node => ({node, box: node.getBoundingClientRect()})).filter(({box}) => down ? box.top > from.top + 4 : box.top < from.top - 4);
    const row = down ? Math.min(...rows.map(({box}) => box.top)) : Math.max(...rows.map(({box}) => box.top));
    return rows.filter(({box}) => Math.abs(box.top - row) < 4).sort((a, b) => Math.abs(a.box.left - from.left) - Math.abs(b.box.left - from.left))[0]?.node;
  }

  function cardOf(entry) {
    const {record} = entry, card = element("div", "", "pgb-start-card"), running = record && record.id === active && !closed;
    card.dataset.entry = entry.key;
    card.setAttribute("role", "option");
    card.tabIndex = -1;
    const view = element("span", "", "pgb-start-picture");
    if (entry.picture) view.append(Object.assign(element("img"), {src: entry.picture, alt: "", draggable: false}));
    else attachIcon(view, symbolOf(entry.kind));
    if (record?.locked) { const badge = attachIcon(element("i", "", "pgb-start-lock"), "lock"); badge.title = localize("Schreibgeschützt"); view.append(badge); }
    const name = named("strong", entry.name), detail = element("span", "", "pgb-start-meta");
    if (running) detail.append(element("em", "Geöffnet"));
    else detail.textContent = record && !entry.demo ? when(record.opened) : entry.text;
    // Who made it. Templates come with the program.
    const maker = entry.demo || record?.locked && templateOf(record) ? "PGB Light" : record?.author ?? "", by = element("span", maker ? "" : "Ersteller nicht bekannt", "pgb-start-by");
    if (maker) by.append(element("span", "Erstellt von"), " ", named("b", maker));
    card.append(view, name, detail, by);
    card.title = entry.demo ? [entry.name, localize(entry.about), entry.text, `${localize("Erstellt von")}: PGB Light`].join("\n") : record ? [entry.name, localize(contents(record)), `${localize("Geändert")}: ${dateFormat.format(record.edited)}`, `${localize("Erstellt")}: ${dateFormat.format(record.created)}`, maker ? `${localize("Erstellt von")}: ${maker}` : localize("Ersteller nicht bekannt")].join("\n") : "";
    card.addEventListener("pointerdown", event => { if (event.pointerType !== "touch") choose(entry.key, true); });
    card.addEventListener("click", event => { if (event.pointerType === "touch") void start(entry); else choose(entry.key, true); });
    card.addEventListener("dblclick", () => void start(entry));
    card.addEventListener("contextmenu", event => { choose(entry.key); openContextMenu(host.closest("#lps") ?? host, event, menuOf(entry)); });
    card.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "Enter" || event.key === " ") void start(entry);
      else if (event.key === "F2" && record && !record.locked) rename(record);
      else if (event.key === "Delete" && record && !running) void perform(() => remove(record));
      else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) { const next = neighbour(card, event.key); if (next) choose(next.dataset.entry, true); }
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
    return card;
  }

  /** Cards in rows, or (row) all of them next to each other, with arrows where not all fit. */
  function sectionOf(title, list, extra, row = false) {
    const section = element("section"), head = element("header"), grid = element("div", "", `pgb-start-grid${row ? " is-row" : ""}`);
    head.append(element("h3", title));
    if (extra) head.append(extra);
    grid.setAttribute("role", "listbox");
    grid.setAttribute("aria-label", localize(title));
    grid.append(...list.map(cardOf));
    section.append(head, grid);
    if (row) arrowsFor(grid, head);
    return section;
  }

  let rowAt = 0, sized = null;
  function arrowsFor(grid, head) {
    const arrow = (label, side) => { const node = element("button", "", `pgb-start-arrow is-${side}`); node.type = "button"; node.title = localize(label); node.setAttribute("aria-label", node.title); node.tabIndex = -1; attachIcon(node, "chevron");
      node.addEventListener("click", () => grid.scrollBy({left: (side === "left" ? -.8 : .8) * grid.clientWidth, behavior: "smooth"})); return node; };
    const left = arrow("Vorherige zeigen", "left"), right = arrow("Weitere zeigen", "right");
    head.append(left, right);
    const show = () => { rowAt = grid.scrollLeft; const rest = grid.scrollWidth - grid.clientWidth; left.hidden = right.hidden = rest < 4; left.disabled = rowAt < 4; right.disabled = rowAt > rest - 4; grid.dataset.more = `${rowAt < 4 ? "" : "left "}${rowAt > rest - 4 ? "" : "right"}`; };
    grid.addEventListener("scroll", show, {passive: true});
    // The wheel moves the row sideways only with Shift or a trackpad; otherwise the page scrolls as usual.
    sized?.disconnect();
    sized = new ResizeObserver(show);
    sized.observe(grid);
    const at = rowAt;
    requestAnimationFrame(() => { grid.scrollLeft = at; show(); });
  }

  function renderShelf() {
    greet();
    const recent = amount ? projects.slice(0, amount) : projects;
    const pictureOf = id => `/projekt-${id === "gemeinde" ? "demo" : id}.jpg`, madeFor = kind => offered.find(demo => demoKind(demo.id) === kind);
    const shown = recent.map(record => ({key: record.id, record, kind: record.kind, name: record.name, picture: record.picture || (madeFor(record.kind) ? pictureOf(madeFor(record.kind).id) : "")}));
    // The demo projects always stay together below, also those that were opened and are among the last used.
    const demos = [
      ...offered.map(demo => {
        const kind = demoKind(demo.id), record = projects.find(item => item.kind === kind) ?? null;
        return {key: `demo:${demo.id}`, demo: true, kind, record, name: record?.name ?? localize(demo.name), picture: pictureOf(demo.id), text: `${localize(demo.size)} · ${localize(`${record?.fixtures ?? demo.fixtures} Geräte`)}`,
          about: demo.text, make: () => createDemo(demo)};
      })
    ];
    entries = [...shown, ...demos];
    const parts = [];
    if (projects.length) {
      const menu = element("button", "", "pgb-start-amount");
      menu.type = "button";
      menu.setAttribute("aria-label", localize("Anzahl der gezeigten Projekte"));
      menu.title = localize("Anzahl der gezeigten Projekte");
      attachIcon(menu, "chevron");
      menu.addEventListener("click", event => {
        const box = menu.getBoundingClientRect();
        openContextMenu(host.closest("#lps") ?? host, {clientX: box.left, clientY: box.bottom + 2, preventDefault() { event.preventDefault(); }, stopPropagation() { event.stopPropagation(); }},
          amounts.map(value => [value ? `${value} Projekte zeigen` : "Alle Projekte zeigen", () => { amount = value; writeStore(amountKey, String(value)); renderShelf(); }, {icon: value === amount ? "check" : null, gap: true}]));
      });
      parts.push(sectionOf("Zuletzt verwendet", shown, menu));
      if (projects.length > recent.length) {
        const all = element("button", `Alle ${projects.length} Projekte zeigen`, "pgb-start-all");
        all.type = "button";
        all.addEventListener("click", () => { amount = 0; writeStore(amountKey, "0"); renderShelf(); });
        parts.push(all);
      }
    }
    if (demos.length) parts.push(sectionOf("Demo-Projekte", demos, null, true));
    shelf.replaceChildren(...parts);
    choose(entryOf(chosen) ? chosen : shown[0]?.key ?? demos[0]?.key ?? null);
  }

  function renderSide() {
    const brand = element("div", "", "pgb-start-brand"), logo = Object.assign(element("img"), {src: "/gemeinde.png", alt: "", width: 84, height: 84});
    brand.append(logo, element("strong", "PGB Light"));
    const number = element("span");
    void Promise.resolve(version).then(text => { if (text) number.textContent = `Version ${text}`; });
    brand.append(number);
    const actions = element("div", "", "pgb-start-new");
    const choice = (label, icon, run) => { const node = element("button", label); node.type = "button"; attachIcon(node, icon); node.addEventListener("click", run); return node; };
    actions.append(choice("Neues Projekt …", "filePlus", askNew), choice("Projekt importieren …", "upload", () => fileInput.click()));
    const links = element("div", "", "pgb-start-links");
    links.append(choice("Einstellungen", "settings", openSettings), choice("Hilfe", "book", openHelp));
    side.replaceChildren(brand, actions, links);
  }

  function renderFoot() {
    const entry = entryOf(chosen), more = element("button", "", "pgb-start-more"), go = element("button", "Öffnen", "pgb-start-primary");
    more.type = go.type = "button";
    attachIcon(more, "more");
    more.title = localize("Weitere Aktionen für das ausgewählte Projekt");
    more.setAttribute("aria-label", more.title);
    more.disabled = go.disabled = !entry;
    more.addEventListener("click", event => { const box = more.getBoundingClientRect(); openContextMenu(host.closest("#lps") ?? host, {clientX: box.left, clientY: box.top - 4, preventDefault() { event.preventDefault(); }, stopPropagation() { event.stopPropagation(); }}, menuOf(entry)); });
    go.addEventListener("click", () => void start(entry));
    const back = [];
    if (!closed) { const node = element("button", "Zurück zum Projekt"); node.type = "button"; node.addEventListener("click", openLive); back.push(node); }
    foot.replaceChildren(message, ...back, more, go);
  }

  renderSide();

  // Files from the computer: chosen, or dropped anywhere on the browser.
  fileInput.addEventListener("change", () => { const file = fileInput.files?.[0]; fileInput.value = ""; if (file) void perform(() => openFile(file)); });
  host.addEventListener("dragover", event => { if (![...event.dataTransfer?.types ?? []].includes("Files")) return; event.preventDefault(); panel.dataset.drop = "true"; });
  host.addEventListener("dragleave", event => { if (!panel.contains(event.relatedTarget)) delete panel.dataset.drop; });
  host.addEventListener("drop", event => { delete panel.dataset.drop; const file = event.dataTransfer?.files?.[0]; if (!file) return; event.preventDefault(); void perform(() => openFile(file)); });

  async function refresh() {
    projects = await send("list");
    if (active && !projects.some(item => item.id === active)) { active = null; writeActive(null); }
    renderShelf();
  }

  return {
    refresh: () => perform(async () => { if (!closed && !blocked()) await saveCurrent(); }),
    close: () => perform(close),
    /** An editable copy of the open project; true when it is open. */
    async copyActive() { const before = active; if (before) await perform(() => copy(before)); return Boolean(active && active !== before); },
    create: askNew,
    get activeId() { return active; },
    /** An earlier version from the history as a new project. */
    async openCopy(project, name) {
      guard();
      await saveCurrent();
      const {locked: _locked, ...rest} = project;
      const saved = await createFrom(rest, {name: freeName(name)});
      status(`Früherer Stand als „${saved.name}“ geöffnet.`);
      enter();
    },
    greet,
    /** The start page is shown or left. */
    season,
    get closed() { return closed && !away(); },
    /** The offline workspace was opened or left. */
    workspaceChanged() { onClosed(closed && !away()); renderFoot(); },
    /** First start: put the open project into the list; reopen write-protected projects unchanged. */
    async initialize() {
      try {
        projects = await send("list");
        await dropService();
        let record = projects.find(item => item.id === active);
        // A demo project of an earlier version that nobody has changed becomes a template; changed ones are ordinary projects by now.
        if (record && !record.locked && templateOf(record) && !blocked()) {
          record = await send("template", {name: record.name, kind: record.kind, project: {...(await send("read", {id: record.id})).project, locked: true}});
          projects = await send("list");
        }
        if (record?.locked && !blocked()) applyProject((await send("read", {id: record.id})).project, {keepView: true});
        else if (!record) {
          // Only remember a project that has content (a fresh, empty browser adds nothing).
          active = null;
          writeActive(null);
          await saveCurrent();
        }
        // The program always opens with the choice of projects; the one used last stands first. Loading the page
        // again (e.g. after changing the language) goes on where it was, and so does a locked desk.
        const first = !openedBefore();
        if (closed || !active) setClosed(true);
        else if (first && !blocked()) { chosen = active; waiting = true; setClosed(true, {keep: true}); }
        else { setClosed(false); await send("touch", {id: active, opened: true}); }
        await refresh();
        // Enter opens the project that was used last.
        if (closed && (!document.activeElement || document.activeElement === document.body)) shelf.querySelector("[aria-selected=true]")?.focus({preventScroll: true});
      } catch (error) {
        // Without the list nobody could open a project again: the one that is loaded stays usable.
        setClosed(false);
        say(error.message || "Die Projektliste ist nicht erreichbar.", "error");
      }
    },
    /** Keep the list copy current (called after saving; cheap enough every few seconds). */
    async sync() {
      if (working || closed || blocked()) return;
      const record = projects.find(item => item.id === active);
      if (!record || record.locked) return;
      await saveCurrent().catch(() => {});
    },
    get activeId() { return active; }
  };
}
