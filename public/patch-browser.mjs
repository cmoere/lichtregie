import {addBrand} from "./brand-assets.mjs";
// Devices at the left of the patch: search, favourites and filter, manufacturers next to their profiles. A profile is dragged
// into the channel grid; a small window then asks for mode, number and names, while the grid already shows the places.
import {el, named} from "./lightkey-ui.mjs";
import {attachIcon} from "./icons.mjs";
import {localize} from "./i18n.mjs";
import {openContextMenu} from "./desk-inspector.mjs";
import {fixtureTypeGroups} from "./fixture-type-icons.mjs";
import {lampPicture} from "./lamp-pictures.mjs";
import {freeShort, planStarts, shortNames} from "./patch-plan.mjs";

export const profileDrag = "application/x-pgb-profile";
const collator = new Intl.Collator("de", {sensitivity: "base", numeric: true});
const channels = count => `${count} ${count === 1 ? "Kanal" : "Kanäle"}`;
const shelves = [["own", "Eigene Profile"], ["builtin", "Eingebaute Profile"]];
/** Generic profiles have no manufacturer. */
const rawMaker = profile => profile.manufacturer || localize("Allgemein");

/**
 * host: {root, library (browse, favorite …), grid(), getFixtures(), getUniverses(), addDevices(options), locked() reason or "", status(text)}
 */
export function mountPatchBrowser(container, host) {
  const {library} = host;
  container.classList.add("pb-root");
  const plain = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };
  const symbol = (label, icon, run, className = "") => { const node = plain("", run, className); node.title = localize(label); node.setAttribute("aria-label", node.title); attachIcon(node, icon); return node; };
  // "cameo" and "Cameo" are one manufacturer: written the way it is written most often, with capital letters where there is a choice.
  let spelling = new Map();
  const makerOf = profile => spelling.get(rawMaker(profile).toLowerCase()) ?? rawMaker(profile);
  function spell() {
    const seen = new Map();
    for (const {profile} of library.browse({})) { const name = rawMaker(profile), key = name.toLowerCase(), forms = seen.get(key) ?? new Map(); forms.set(name, (forms.get(name) ?? 0) + (name === key ? 0 : 1000) + 1); seen.set(key, forms); }
    spelling = new Map([...seen].map(([key, forms]) => [key, [...forms].sort((a, b) => b[1] - a[1])[0][0]]));
  }
  let maker = null, chosen = null, onlyFavorites = false, filter = null, pending = null, found = [];

  /* ---------- head: search, favourites, filter, more ---------- */
  const search = Object.assign(document.createElement("input"), {type: "text", placeholder: localize("Suchen"), autocomplete: "off", spellcheck: false});
  search.setAttribute("aria-label", localize("Geräteprofile suchen"));
  const clear = symbol("Suche leeren", "close", () => { search.value = ""; show(); search.focus(); }, "pb-clear"), glass = attachIcon(el("i", "", "pb-glass"), "search");
  const field = el("label", "", "pb-search");
  field.append(glass, search, clear);
  const star = symbol("Nur Favoriten", "star", () => { onlyFavorites = !onlyFavorites; show(); }, "pb-tool pb-star");
  const below = node => { const box = node.getBoundingClientRect(); return {clientX: box.left - 1, clientY: box.bottom + 3, preventDefault() {}, stopPropagation() {}}; };
  const funnel = symbol("Filtern", "chevron", () => openContextMenu(host.root, below(funnel), [
    ["Alle Geräte", () => { filter = null; show(); }, {checked: !filter}],
    ["Zuletzt verwendet", () => { filter = {recent: true}; show(); }, {checked: Boolean(filter?.recent)}],
    ["Eigene Profile", () => { filter = {own: true}; show(); }, {checked: Boolean(filter?.own)}], null,
    ...fixtureTypeGroups.map(([name, types]) => [name, () => { filter = {name, types}; show(); }, {checked: filter?.name === name}])]), "pb-tool pb-funnel");
  const more = symbol("Weitere Aktionen", "more", () => openContextMenu(host.root, below(more), moreMenu()), "pb-tool pb-more");
  const head = el("div", "", "pb-head");
  head.append(field, star, funnel, more);
  const moreMenu = () => {
    const entry = chosen && library.entry(chosen);
    return [
      ["Neues Profil …", () => library.open({page: "new"}), {icon: "plus"}],
      ["Mit KI erstellen …", () => library.open({page: "ai"}), {icon: "sparkles"}],
      ["Datei importieren …", () => library.open({page: "import"}), {icon: "download"}], null,
      ["Angaben zum Profil …", () => library.open({profileId: chosen}), {icon: "book", disabled: !entry}],
      [entry && library.favorite(chosen) ? "Aus den Favoriten nehmen" : "Zu den Favoriten", () => { library.toggleFavorite(chosen); show(); }, {icon: "star", disabled: !entry}],
      ["Patchen …", () => begin(chosen), {icon: "arrowRight", disabled: !entry}], null,
      ["Ganze Gerätebibliothek …", () => library.open(), {icon: "library"}]
    ];
  };

  /* ---------- two columns ---------- */
  const makers = el("div", "", "pb-makers"), profiles = el("div", "", "pb-profiles"), columns = el("div", "", "pb-columns"), foot = el("p", "", "pb-foot"), missing = plain("Mein Gerät ist nicht dabei", () => library.open({page: "add"}), "pb-missing");
  attachIcon(missing, "chevron");
  for (const [node, label] of [[makers, "Hersteller"], [profiles, "Geräteprofile"]]) { node.setAttribute("role", "listbox"); node.setAttribute("aria-label", localize(label)); }
  foot.setAttribute("role", "status");
  columns.append(makers, profiles);
  const card = el("div", "", "pb-card");
  card.append(head, columns);
  container.append(card, foot, missing);

  function show() {
    const words = search.value.trim();
    clear.hidden = !words;
    star.setAttribute("aria-pressed", String(onlyFavorites));
    funnel.dataset.on = String(Boolean(filter));
    funnel.title = filter ? localize(filter.name ?? (filter.recent ? "Zuletzt verwendet" : "Eigene Profile")) : localize("Filtern");
    found = library.browse({search: words, favorites: onlyFavorites, recent: filter?.recent, own: filter?.own, types: filter?.types});
    const names = new Map();
    for (const {profile} of found) names.set(makerOf(profile), (names.get(makerOf(profile)) ?? 0) + 1);
    const list = [...names.keys()].sort(collator.compare);
    if (!names.has(maker)) maker = list[0] ?? null;
    makers.replaceChildren(...list.map(name => {
      const node = addBrand(named("button", name, "pb-row"), name);
      node.type = "button";
      node.setAttribute("role", "option");
      node.setAttribute("aria-selected", String(name === maker));
      node.tabIndex = name === maker ? 0 : -1;
      node.title = `${name} · ${names.get(name)}`;
      if (name === maker) attachIcon(node, "chevron");
      node.addEventListener("click", () => { maker = name; chosen = null; showProfiles(); mark(); });
      return node;
    }));
    showProfiles();
    makers.querySelector("[aria-selected=true]")?.scrollIntoView({block: "nearest"});
  }
  const mark = () => { for (const node of makers.children) { const on = node.textContent === maker; if (on !== (node.getAttribute("aria-selected") === "true")) { node.setAttribute("aria-selected", String(on)); node.tabIndex = on ? 0 : -1; if (on) attachIcon(node, "chevron"); else node.querySelector("svg")?.remove(); } } };
  function showProfiles() {
    const mine = found.filter(({profile}) => makerOf(profile) === maker).sort((a, b) => collator.compare(a.profile.model, b.profile.model)), parts = [];
    if (!mine.some(({profile}) => profile.id === chosen)) chosen = mine[0]?.profile.id ?? null;
    for (const [key, label] of shelves) {
      const rows = mine.filter(({kind}) => ["own", "ai", "imported"].includes(kind) === (key === "own"));
      if (rows.length) parts.push(el("h4", label), ...rows.map(rowOf));
    }
    if (!parts.length) parts.push(el("p", library.loading() ? "Gerätekatalog wird geladen …" : onlyFavorites ? "Keine Favoriten. Der Stern an einem Profil nimmt es auf." : "Kein passendes Profil.", "pb-none"));
    profiles.replaceChildren(...parts);
    const total = search.value.trim() || onlyFavorites || filter;
    foot.textContent = !found.length ? "Keine Geräteprofile gefunden" : total ? `${mine.length} von ${found.length} gefundenen Geräteprofilen` : `${mine.length} von ${found.length} Geräteprofilen`;
  }
  function rowOf({profile}) {
    const row = el("div", "", "pb-row pb-profile"), loved = library.favorite(profile.id), heart = symbol(loved ? "Aus den Favoriten nehmen" : "Zu den Favoriten", "star", event => { event.stopPropagation(); library.toggleFavorite(profile.id); show(); }, "pb-love");
    heart.tabIndex = -1;
    heart.setAttribute("aria-pressed", String(loved));
    row.append(profile.manufacturer ? named("span", profile.model) : el("span", profile.model), heart);
    row.dataset.profile = profile.id;
    row.draggable = true;
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", String(profile.id === chosen));
    row.tabIndex = profile.id === chosen ? 0 : -1;
    row.title = `${profile.model}\n${profile.modes.map(mode => `${localize(mode.name)} (${localize(channels(mode.footprint))})`).slice(0, 8).join("\n")}\n${localize("Ins Raster ziehen oder doppelklicken")}`;
    const pick = () => { chosen = profile.id; for (const node of profiles.querySelectorAll(".pb-profile")) { const on = node === row; node.setAttribute("aria-selected", String(on)); node.tabIndex = on ? 0 : -1; } if (pending) begin(profile.id, pending); };
    row.addEventListener("pointerdown", pick);
    row.addEventListener("dblclick", () => begin(profile.id));
    row.addEventListener("contextmenu", event => { pick(); openContextMenu(host.root, event, moreMenu()); });
    row.addEventListener("dragstart", event => {
      const reason = host.locked();
      if (reason) { event.preventDefault(); host.status(reason); return; }
      cancel();
      dragged = profile.id;
      event.dataTransfer.setData(profileDrag, profile.id);
      event.dataTransfer.setData("text/plain", profile.model);
      event.dataTransfer.effectAllowed = "copy";
    });
    row.addEventListener("dragend", () => { dragged = null; if (!pending) host.grid().preview(null); });
    return row;
  }
  let dragged = null;
  search.addEventListener("input", show);
  const step = (list, node, by) => { const rows = [...list.querySelectorAll(".pb-row")], next = rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(node) + by))]; return next && next !== node ? next : null; };
  container.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const row = event.target.closest?.(".pb-row"), {key} = event;
    if (event.target === search) {
      if (key === "ArrowDown") (profiles.querySelector("[aria-selected=true]") ?? makers.querySelector("[aria-selected=true]"))?.focus();
      else if (key === "Escape" && search.value) { search.value = ""; show(); }
      else if (key === "Enter" && chosen) begin(chosen);
      else return;
    } else if (row?.parentNode === makers) {
      if (key === "ArrowDown" || key === "ArrowUp") { const next = step(makers, row, key === "ArrowDown" ? 1 : -1); if (next) { next.click(); next.focus(); } }
      else if (key === "ArrowRight" || key === "Enter") profiles.querySelector("[aria-selected=true]")?.focus();
      else return;
    } else if (row) {
      if (key === "ArrowDown" || key === "ArrowUp") { const next = step(profiles, row, key === "ArrowDown" ? 1 : -1); if (next) { next.dispatchEvent(new PointerEvent("pointerdown")); next.focus(); } }
      else if (key === "ArrowLeft") makers.querySelector("[aria-selected=true]")?.focus();
      else if (key === "Enter" || key === " ") begin(row.dataset.profile);
      else return;
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });

  /* ---------- the window at the new devices ---------- */
  const shortsTaken = () => host.getFixtures().map(fixture => fixture.shortName);
  const modeOf = () => pending.profile.modes.find(mode => mode.id === pending.modeId) ?? pending.profile.modes[0];
  function plan() {
    const {footprint} = modeOf();
    try { pending.starts = planStarts(host.getFixtures(), {universe: pending.universe, from: pending.from, footprint, count: pending.count, shared: pending.shared}); pending.problem = ""; }
    catch (error) { pending.starts = []; pending.problem = error.message; }
    const names = shortNames(pending.short, pending.count);
    host.grid().preview(pending.starts.map((start, index) => ({start, footprint, short: names[index], name: pending.profile.model})), pending.universe);
  }
  /** Opens the window for a profile; where: universe and address, otherwise the first free place. */
  function begin(id, where = {}) {
    const reason = host.locked(), entry = library.entry(id);
    if (reason) { host.status(reason); return; }
    if (!entry) return;
    const {profile} = entry, same = pending?.profile.id === id ? pending : null;
    const universe = where.universe ?? host.grid().getView().universeId, kept = pending;
    pending = {profile, universe, from: where.from ?? 1, count: kept?.count ?? 1, modeId: same?.modeId ?? library.lastMode(id) ?? profile.modes[0].id, short: kept && !kept.auto ? kept.short : freeShort(profile.type, shortsTaken()), auto: kept?.auto ?? true,
      name: profile.model.slice(0, 36), number: null, groups: "", location: "", notes: "", shared: false, tab: kept?.tab ?? "kind"};
    plan();
    if (pending.starts.length) pending.from = pending.starts[0];
    draw();
  }
  let sheet = null;
  function cancel() {
    if (!pending) return;
    pending = null;
    host.grid().preview(null);
    sheet?.remove();
    sheet = null;
    removeEventListener("resize", place);
  }
  function place() {
    if (!sheet) return;
    const box = host.grid().anchor(), {width, height} = sheet.getBoundingClientRect(), room = document.documentElement;
    if (!box) return;
    const middle = box.left + Math.min(box.width / 2, 60), left = Math.max(8, Math.min(middle - width / 2, room.clientWidth - width - 8)), under = box.bottom + 12 + height < room.clientHeight - 6 || box.top - 12 - height < 6;
    sheet.style.left = `${left}px`;
    sheet.style.top = `${under ? Math.max(8, Math.min(box.bottom + 12, room.clientHeight - height - 8)) : box.top - 12 - height}px`;
    sheet.dataset.side = under ? "below" : "above";
    arrow.style.left = `${Math.max(16, Math.min(width - 16, middle - left))}px`;
  }
  const arrow = el("i", "", "pb-arrow");
  const row = (label, control, wide = false) => { const node = el("label", "", `pb-field${wide ? " is-wide" : ""}`); node.append(el("span", label), control); return node; };
  function input(type, value, change, more = {}) {
    const node = Object.assign(document.createElement(type === "area" ? "textarea" : "input"), {...(type === "area" ? {rows: 4} : {type}), value: value ?? "", ...more});
    node.addEventListener("input", () => change(type === "number" ? node.valueAsNumber : node.value));
    return node;
  }
  function select(entries, value, change) {
    const node = document.createElement("select");
    node.append(...entries.map(([id, label]) => new Option(label, id)));
    node.value = String(value);
    node.addEventListener("change", () => change(node.value));
    return node;
  }
  function draw(focus = true) {
    const {profile} = pending;
    sheet?.remove();
    sheet = el("form", "", "pb-sheet");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", localize("Geräte patchen"));
    const tabs = el("div", "", "pb-tabs"), body = el("div", "", "pb-body"), foot = el("div", "", "pb-add"), buttons = el("div", "", "pb-buttons"), problem = el("p", "", "pb-problem");
    tabs.setAttribute("role", "tablist");
    const refresh = () => { plan(); problem.textContent = pending.problem; problem.hidden = !pending.problem; go.disabled = Boolean(pending.problem); if (where) where.textContent = span(); place(); };
    const span = () => pending.starts.length ? `${localize("Adressen")} ${pending.starts.map(start => `${start}–${start + modeOf().footprint - 1}`).slice(0, 4).join(", ")}${pending.starts.length > 4 ? " …" : ""}` : "";
    let where = null;
    for (const [id, label] of [["kind", "Gerät"], ["patch", "Patch"], ["notes", "Notizen"]]) {
      const tab = plain(label, () => { pending.tab = id; draw(false); });
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(pending.tab === id));
      tabs.append(tab);
    }
    const modes = select(profile.modes.map(mode => [mode.id, `${localize(mode.name)} (${localize(channels(mode.footprint))})`]), pending.modeId, value => { pending.modeId = value; refresh(); });
    if (pending.tab === "kind") {
      const title = el("div", "", "pb-title");
      if (profile.manufacturer) title.append(addBrand(named("span", profile.manufacturer),profile.manufacturer));
      title.append(profile.manufacturer ? named("b", profile.model) : el("b", profile.model));
      const top = el("div", "", "pb-kind");
      top.append(lampPicture(profile.type), title);
      body.append(top, row("Modus", modes, true));
    } else if (pending.tab === "patch") {
      const universes = host.getUniverses(), start = input("number", pending.from, value => { if (!Number.isInteger(value) || value < 1 || value > 512) return; pending.from = value; refresh(); }, {min: 1, max: 512, step: 1});
      const shared = Object.assign(document.createElement("input"), {type: "checkbox", checked: pending.shared});
      shared.addEventListener("change", () => { pending.shared = shared.checked; refresh(); });
      where = named("p", span(), "pb-where");
      body.append(row("Universum", select(universes.map(({id, name}) => [id, name || `${localize("Universum")} ${id}`]), pending.universe, value => { pending.universe = Number(value); refresh(); })), row("Startadresse", start),
        row("Kurzname", input("text", pending.short, value => { pending.short = value; pending.auto = false; refresh(); }, {maxLength: 16})), row("Gerätenummer", input("number", pending.number, value => { pending.number = Number.isInteger(value) && value > 0 ? value : null; }, {min: 1, max: 99999, step: 1})),
        row("Gerätename", input("text", pending.name, value => { pending.name = value; }, {maxLength: 40}), true), row("Gruppen", input("text", pending.groups, value => { pending.groups = value; }, {placeholder: localize("Kommagetrennt")}), true));
      const share = el("label", "", "pb-check is-wide");
      share.append(shared, el("span", "Alle auf dieselbe Adresse"));
      body.append(share, where);
    } else {
      body.append(row("Position oder Standort", input("text", pending.location, value => { pending.location = value; }, {maxLength: 80}), true), row("Notizen", input("area", pending.notes, value => { pending.notes = value; }, {maxLength: 240}), true));
    }
    const amount = input("number", pending.count, value => { if (Number.isInteger(value) && value >= 1 && value <= 256) { pending.count = value; words.textContent = value === 1 ? "Gerät" : "Geräte"; refresh(); } }, {min: 1, max: 256, step: 1}), words = el("b", pending.count === 1 ? "Gerät" : "Geräte");
    amount.setAttribute("aria-label", localize("Anzahl der Geräte"));
    const by = change => { amount.value = Math.max(1, Math.min(256, pending.count + change)); amount.dispatchEvent(new Event("input")); };
    const spin = el("span", "", "pb-spin"), up = symbol("Ein Gerät mehr", "chevron", () => by(1), "is-up"), down = symbol("Ein Gerät weniger", "chevron", () => by(-1), "is-down");
    spin.append(up, down);
    foot.append(amount, spin, words);
    const go = plain("Patchen", () => {}, "pb-go");
    go.type = "submit";
    buttons.append(plain("Abbrechen", cancel), go);
    const base = el("div", "", "pb-base");
    base.append(foot, problem, buttons);
    sheet.append(arrow, tabs, body, base);
    sheet.addEventListener("submit", event => { event.preventDefault(); apply(); });
    sheet.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Escape") { event.preventDefault(); cancel(); profiles.querySelector("[aria-selected=true]")?.focus(); } });
    host.root.append(sheet);
    refresh();
    place();
    removeEventListener("resize", place);
    addEventListener("resize", place);
    if (focus) { amount.focus(); amount.select(); }
  }
  function apply() {
    const {profile, universe, count, starts, shared, notes, location, number, groups, modeId} = pending, names = shortNames(pending.short, count), problem = sheet.querySelector(".pb-problem");
    if (!starts.length) return;
    try {
      const reason = host.locked();
      if (reason) throw Error(reason);
      host.addDevices({profile, modeId, universe, count, start: starts[0], automatic: false, shared, name: pending.name.trim() || profile.model, shortName: names[0], number, location, notes,
        groups: groups.split(/[,;]/).map(item => item.trim()).filter(Boolean), overrides: starts.map((start, index) => ({start, shortName: names[index]}))});
      library.used(profile.id, modeId);
      cancel();
      host.grid().select(host.getFixtures().slice(-count).map(({id}) => id));
      host.status(count === 1 ? `„${names[0] || profile.model}“ gepatcht.` : names[0] ? `${count} Geräte gepatcht: ${names[0]} bis ${names.at(-1)}.` : `${count} Geräte gepatcht.`);
    } catch (error) { problem.textContent = error.message; problem.hidden = false; place(); }
  }
  library.onChange(() => { spell(); show(); });
  spell();
  show();

  return {
    show,
    focus() { container.scrollIntoView({block: "nearest"}); search.focus(); search.select(); },
    cancel,
    get open() { return Boolean(pending); },
    /** While a profile hangs at the pointer: the place it would take. */
    over(universe, address) {
      const entry = dragged && library.entry(dragged);
      if (!entry) return false;
      const mode = entry.profile.modes.find(item => item.id === library.lastMode(dragged)) ?? entry.profile.modes[0];
      try { const [start] = planStarts(host.getFixtures(), {universe, from: address, footprint: mode.footprint}); host.grid().preview([{start, footprint: mode.footprint, short: freeShort(entry.profile.type, shortsTaken()), name: entry.profile.model}]); return true; }
      catch { host.grid().preview(null); return false; }
    },
    drop(universe, address) { if (dragged) begin(dragged, {universe, from: address}); },
    /** A click on a free address while the window is open moves the new devices there. */
    move(universe, address) { if (!pending) return false; Object.assign(pending, {universe, from: address}); draw(false); return true; }
  };
}
