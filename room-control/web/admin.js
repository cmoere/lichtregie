import {ask, button, createApi, createLive, el, icon, t, toast} from "./client.js";
import {sceneSymbols} from "./icons.js";
import {language} from "./text.js";

const root = document.getElementById("app"), api = createApi("admin");
document.documentElement.lang = language;
let me = null, state = null, system = null, live = null, page = location.hash.slice(1) || "dashboard", online = true, store = {}, content = null, drawing = 0;
const can = scope => me?.scopes.includes(scope);
const time = at => at ? new Date(at).toLocaleString(language, {day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit"}) : t("nie");
const ago = at => { if (!at) return t("nie"); const minutes = Math.round((Date.now() - at) / 60000); return minutes < 2 ? t("gerade eben") : minutes < 60 ? t("vor {0} Minuten", minutes) : time(at); };
const run = async (work, done) => { try { const result = await work(); if (done) toast(done); return result ?? true; } catch (error) { if (error.code === "not_authenticated") void begin(); else toast(error.message, "error"); return null; } };

// ---- Building blocks for forms ----
const field = (label, input, hint) => el("label", {class: "field"}, label, input, hint ? el("small", {}, hint) : null);
const input = (value = "", options = {}) => el("input", {value: value ?? "", ...options});
const number = (value, options = {}) => el("input", {type: "number", inputmode: "decimal", value: value ?? "", step: "any", ...options});
const select = (value, options, extra = {}) => el("select", extra, ...options.map(([key, label]) => el("option", {value: key, selected: String(key) === String(value ?? "")}, label)));
const check = (label, value, options = {}) => { const box = el("input", {type: "checkbox", checked: Boolean(value), ...options}); return Object.assign(el("label", {class: "check"}, box, el("span", {}, label)), {box}); };
const numeric = node => node.value.trim() === "" ? null : Number(node.value.replace(",", "."));
/** Form in a window; submit(form) returns the promise of the request. */
function editor(title, body, submit, {yes = t("Speichern"), large = false, remove, done = t("Gespeichert")} = {}) {
  const dialog = el("dialog", {class: large ? "large" : ""}), form = el("form", {onsubmit: async event => {
    event.preventDefault();
    const save = form.querySelector("[type=submit]"); save.disabled = true;
    const result = await run(submit, done); save.disabled = false;
    if (result) { dialog.close(); await refresh(); }
  }}, el("h2", {}, title), ...[body].flat(), el("div", {class: "actions sheet-foot"}, remove ? button(t("Löschen"), {symbol: "trash", kind: "quiet", onclick: async () => { if (await remove()) { dialog.close(); await refresh(); } }}) : null, button(t("Abbrechen"), {onclick: () => dialog.close()}), button(yes, {kind: "primary", type: "submit"})));
  dialog.append(form); dialog.addEventListener("close", () => dialog.remove()); document.body.append(dialog); dialog.showModal();
  return dialog;
}
function show(title, body) { const dialog = el("dialog", {}, el("div", {class: "sheet"}, el("h2", {}, title), ...[body].flat(), el("div", {class: "actions"}, button(t("Fertig"), {kind: "primary", onclick: () => dialog.close()})))); dialog.addEventListener("close", () => { dialog.remove(); void refresh(); }); document.body.append(dialog); dialog.showModal(); return dialog; }
const remove = (title, path) => async () => await ask(title, t("Das lässt sich nur mit einer Sicherung rückgängig machen."), t("Löschen"), {danger: true}) && await run(() => api("DELETE", path), t("Gelöscht"));
const picks = (items, chosen, label = item => item.name) => { const set = new Set(chosen); const boxes = items.map(item => Object.assign(check(label(item), set.has(item.id)), {key: item.id})); return Object.assign(el("div", {class: "picks"}, ...(boxes.length ? boxes : [el("p", {class: "hint"}, t("Noch nichts vorhanden."))])), {read: () => boxes.filter(item => item.box.checked).map(item => item.key)}); };
/** "All or a selection" of something. */
function release(items, value, label) {
  const all = check(label, !value.length), list = picks(items, value.length ? value : items.map(item => item.id)), sync = () => { list.hidden = all.box.checked; };
  all.box.addEventListener("change", sync); sync();
  return Object.assign(el("div", {class: "stack"}, all, list), {read: () => all.box.checked ? [] : list.read()});
}
function symbolPicker(value) {
  let chosen = value; const buttons = sceneSymbols.map(name => el("button", {type: "button", "aria-label": name, "aria-pressed": String(name === value), onclick: () => { chosen = name; for (const node of buttons) node.setAttribute("aria-pressed", String(node.getAttribute("aria-label") === name)); }}, icon(name)));
  return Object.assign(el("div", {class: "symbols"}, ...buttons), {read: () => chosen});
}
/** List whose entries can be dragged; the arrows do the same without a mouse. */
function sortable(items, path, draw) {
  let from = null; const list = el("div", {class: "rows"}), ids = items.map(item => item.id);
  const save = next => run(() => api("PUT", path, {ids: next})).then(refresh);
  const move = (index, target) => { const next = [...ids]; next.splice(target, 0, ...next.splice(index, 1)); void save(next); };
  items.forEach((item, index) => {
    const row = el("div", {class: "row", draggable: can("config") ? "true" : null, ondragstart: event => { from = index; row.classList.add("dragging"); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.id); }, ondragend: () => { from = null; for (const node of list.children) node.classList.remove("dragging", "over"); },
      ondragover: event => { if (from === null) return; event.preventDefault(); for (const node of list.children) node.classList.toggle("over", node === row && from !== index); }, ondrop: event => { event.preventDefault(); if (from !== null && from !== index) move(from, index); }}, ...draw(item));
    if (can("config")) row.querySelector(".actions")?.prepend(button("", {symbol: "up", kind: "quiet", "aria-label": t("Nach oben"), disabled: !index, onclick: () => move(index, index - 1)}), button("", {symbol: "down", kind: "quiet", "aria-label": t("Nach unten"), disabled: index === items.length - 1, onclick: () => move(index, index + 1)}));
    list.append(row);
  });
  return list;
}
const row = (symbol, title, detail, ...actions) => [symbol ? icon(symbol) : null, el("div", {class: "grow"}, el("b", {}, title), detail ? el("small", {}, detail) : null), el("div", {class: "actions"}, ...actions)];
const edit = (label, onclick) => button("", {symbol: "edit", kind: "quiet", "aria-label": `${t("Bearbeiten")}: ${label}`, onclick});
const badge = (kind, text) => el("span", {class: `badge ${kind}`}, text);
const head = (title, text, ...actions) => el("div", {class: "page-head"}, el("h1", {}, title), ...actions, text ? el("p", {}, text) : null);
const empty = (text, ...actions) => el("div", {class: "note"}, icon("info"), el("div", {class: "stack"}, el("p", {}, text), actions.length ? el("div", {class: "actions start"}, ...actions) : null));

// ---- Sign-in ----
function login(setup, message = "") {
  live?.close(); live = null; me = null;
  const code = input("", {inputmode: "numeric", autocomplete: "off", placeholder: "0000-0000", required: true}), name = input("", {autocomplete: "username", required: true, maxlength: 40}), password = input("", {type: "password", autocomplete: setup ? "new-password" : "current-password", required: true}), again = input("", {type: "password", autocomplete: "new-password", required: true});
  const problem = el("p", {class: "note error", role: "alert", hidden: !message}, message), wrong = text => { problem.textContent = text; problem.hidden = false; };
  const form = el("form", {class: "card", onsubmit: async event => {
    event.preventDefault();
    if (setup && password.value !== again.value) return wrong(t("Die beiden Passwörter sind verschieden."));
    try { await api("POST", setup ? "/auth/setup" : "/auth/login", {...(setup ? {code: code.value} : {}), name: name.value, password: password.value}); await begin(); } catch (error) { wrong(error.message); }
  }}, el("img", {src: "/assets/icon-180.png", width: 72, height: 72, alt: ""}), el("h1", {}, setup ? t("Room Control einrichten") : t("Room Control")), el("p", {class: "hint"}, setup ? t("Lege den ersten Administrator an. Den Einrichtungscode zeigt der Server am Ende der Installation oder mit „sudo pgb-room-control setup-code“.") : t("Anmeldung für die Veranstaltungstechnik.")),
    setup ? field(t("Einrichtungscode"), code) : null, field(t("Benutzername"), name), field(t("Passwort"), password, setup ? t("Mindestens 10 Zeichen.") : ""), setup ? field(t("Passwort wiederholen"), again) : null, problem, button(setup ? t("Einrichten") : t("Anmelden"), {kind: "primary", type: "submit"}));
  root.replaceChildren(el("div", {class: "login"}, form)); (setup ? code : name).focus();
}
async function begin() {
  let session; try { session = await api("GET", "/auth/session"); } catch (error) { root.replaceChildren(el("div", {class: "login"}, el("div", {class: "card"}, el("h1", {}, t("Keine Verbindung zum Lichtserver")), el("p", {}, error.message), button(t("Erneut versuchen"), {kind: "primary", onclick: begin})))); return; }
  if (session.setup) return login(true);
  if (session.actor?.kind !== "user") return login(false);
  me = session.actor; live?.close();
  live = createLive("admin", {
    message(event) { if (event.type === "state") { state = event.state; if (page === "dashboard") renderDashboardState(); } else if (event.type === "changed") { if (!document.querySelector("dialog[open]")) queue(); } else if (event.type === "log" && page === "logs" && !document.querySelector("dialog[open]")) queue(); },
    status(value, revoked) { if (revoked) return login(false, t("Du wurdest abgemeldet.")); online = value; document.querySelector(".offline")?.toggleAttribute("hidden", online); if (value) queue(); }
  });
  await refresh();
}
let queued = null;
const queue = () => { clearTimeout(queued); queued = setTimeout(() => void refresh(), 250); };

// ---- Pages ----
const pages = {dashboard: ["dashboard", "Übersicht", "read"], scenes: ["scenes", "Szenen", "read"], rooms: ["rooms", "Räume und Geräte", "read"], panels: ["tablet", "iPads", "config"], schedules: ["calendar", "Zeitpläne", "read"], settings: ["settings", "Einstellungen", "read"], users: ["users", "Benutzer", "admin"], logs: ["history", "Protokoll", "config"]};
async function refresh() {
  if (!me) return;
  const run2 = ++drawing;
  try {
    if (!pages[page] || !can(pages[page][2])) page = "dashboard";
    const wanted = {system: "/system", scenes: "/scenes", devices: "/devices", zones: "/zones", settings: "/settings", ...(page === "schedules" ? {schedules: "/schedules"} : {}), ...(can("config") ? {panels: "/panels"} : {}), ...(page === "users" ? {users: "/users", keys: "/keys"} : {}), ...(page === "settings" && can("admin") ? {backups: "/backups"} : {})};
    const answers = await Promise.all(Object.entries(wanted).map(async ([name, path]) => [name, await api("GET", path)]));
    if (run2 !== drawing) return;
    store = Object.fromEntries(answers); system = store.system; state ??= (await api("GET", "/status"));
    const shown = [await views[page]()].flat().filter(Boolean);
    if (run2 !== drawing) return;
    frame(); content.replaceChildren(...shown); renderDashboardState();
  } catch (error) { if (error.code === "not_authenticated") login(false); else if (error.code !== "offline") toast(error.message, "error"); }
}
function frame() {
  const problems = system.problems.length;
  const nav = el("nav", {class: "nav", "aria-label": t("Verwaltung")}, el("div", {class: "nav-title"}, el("img", {src: "/assets/icon-180.png", width: 38, height: 38, alt: ""}), el("span", {}, "Room Control", el("small", {}, store.settings.general.name))),
    ...Object.entries(pages).filter(([, [, , scope]]) => can(scope)).map(([key, [symbol, label]]) => el("button", {type: "button", "aria-current": key === page ? "page" : null, onclick: () => { page = key; history.replaceState(null, "", `#${key}`); void refresh(); scrollTo(0, 0); }}, icon(symbol), t(label), key === "dashboard" && problems ? el("span", {class: "count"}, String(problems)) : null)),
    el("div", {class: "nav-foot"}, el("button", {type: "button", onclick: () => open("/api/docs", "_blank", "noopener")}, icon("code"), t("API-Dokumentation")), el("button", {type: "button", onclick: async () => { await run(() => api("POST", "/auth/logout")); login(false); }}, icon("exit"), t("Abmelden")), el("small", {class: "hint"}, `${me.name} · ${t("Version")} ${system.version}`)));
  content = el("main", {class: "page"});
  root.replaceChildren(el("div", {class: "shell"}, nav, el("div", {}, el("div", {class: "note error offline", role: "alert", hidden: online}, icon("wifiOff"), t("Keine Verbindung zum Lichtserver. Es wird automatisch neu verbunden.")), content)));
}
const ownerText = () => state.control.owner === "foh" ? t("Lichtpult: {0}", state.control.holder?.name ?? "PGB Light") : t("Raumsteuerung");
let stateBox = null;
function renderDashboardState() {
  if (!stateBox?.isConnected || !state) return;
  const foh = state.control.owner === "foh";
  stateBox.replaceChildren(
    el("div", {class: "card stat"}, el("span", {}, t("Aktive Szene")), el("b", {}, foh ? "–" : state.held ? t("Licht vom Lichtpult gehalten") : state.on ? state.scene?.name ?? t("Einzelne Bereiche") : t("Licht aus")), el("small", {}, state.on && !foh ? `${Math.round(state.brightness)} %${state.offAt ? ` · ${t("aus um {0}", new Date(state.offAt).toLocaleTimeString(language, {hour: "2-digit", minute: "2-digit"}))}` : ""}` : "")),
    el("div", {class: "card stat"}, el("span", {}, t("Wer steuert?")), el("b", {}, ownerText()), foh && can("config") ? button(t("Zurückholen"), {symbol: "undo", onclick: async () => { if (await ask(t("Steuerung vom Lichtpult zurückholen?"), t("Das Lichtpult verliert sofort die Kontrolle. Mache das nicht während einer Veranstaltung."), t("Zurückholen"), {danger: true})) await run(() => api("POST", "/control/revoke")); }}) : el("small", {}, foh ? "" : t("Der Mac am FOH wird dafür nicht gebraucht."))),
    el("div", {class: "card stat"}, el("span", {}, t("iPad-Bedienung")), el("b", {}, state.lock.all ? t("Gesperrt") : t("Frei")), can("config") ? button(state.lock.all ? t("Freigeben") : t("Sperren"), {symbol: state.lock.all ? "unlock" : "lock", onclick: lock}) : null));
}
async function lock() {
  if (state.lock.all) return run(() => api("POST", "/control/unlock"), t("iPads freigegeben"));
  const reason = input("", {maxlength: 120, placeholder: t("z. B. Aufbau für Sonntag")});
  editor(t("iPad-Bedienung sperren"), field(t("Hinweis für die iPads"), reason), () => api("POST", "/control/lock", reason.value.trim() ? {reason: reason.value.trim()} : {}), {yes: t("Sperren"), done: t("iPads gesperrt")});
}
const length = seconds => seconds > 172800 ? t("{0} Tage", Math.floor(seconds / 86400)) : seconds > 7200 ? t("{0} Stunden", Math.floor(seconds / 3600)) : t("{0} Minuten", Math.floor(seconds / 60));
const views = {
  dashboard() {
    stateBox = el("div", {class: "stats"}); const {load, outputs, clients, problems} = system, first = !store.scenes.scenes.length || !outputs.length;
    return [head(t("Übersicht"), ""), first ? guide() : null, problems.length ? el("div", {class: "stack"}, ...problems.map(item => el("div", {class: `note ${item.level === "error" ? "error" : "warning"}`}, icon("alert"), el("p", {}, t(item.text))))) : el("div", {class: "note"}, icon("check"), t("Alles in Ordnung.")), stateBox,
      el("div", {class: "columns"},
        el("section", {class: "card"}, el("h2", {}, t("Szenen")), store.scenes.scenes.length ? el("div", {class: "actions start"}, ...store.scenes.scenes.map(scene => button(scene.name, {symbol: scene.symbol, disabled: !can("control"), onclick: () => run(() => api("POST", `/scenes/${scene.id}/activate`, {}))}))) : el("p", {class: "hint"}, t("Noch keine Szene angelegt."))),
        el("section", {class: "card"}, el("h2", {}, t("DMX-Ausgabe")), outputs.length ? el("div", {class: "rows"}, ...outputs.map(item => el("div", {class: "row"}, ...row("network", item.name, `${item.protocol === "sacn" ? "sACN" : "Art-Net"} · ${t("Universum")} ${item.address} · ${item.mode === "multicast" ? "Multicast" : item.host}`), item.gateway?.online === false || item.lastError ? badge("bad", t("Gestört")) : item.sending ? badge("good", t("Sendet")) : badge("warn", item.enabled ? t("Lichtpult sendet") : t("Aus"))))) : el("p", {class: "hint"}, t("Noch kein DMX-Ausgang eingerichtet."))),
        el("section", {class: "card"}, el("h2", {}, t("Verbundene Geräte")), clients.length ? el("div", {class: "rows"}, ...clients.map(item => el("div", {class: "row"}, ...row({panel: "tablet", desk: "desk", key: "key"}[item.kind] ?? "users", item.name, `${{panel: "iPad", desk: "PGB Light", key: t("API-Schlüssel"), user: t("Verwaltung")}[item.kind]} · ${item.address}`), badge("good", t("Verbunden"))))) : el("p", {class: "hint"}, t("Gerade ist nichts verbunden."))),
        el("section", {class: "card"}, el("h2", {}, t("Server")), el("div", {class: "rows"}, ...[["cpu", t("Auslastung"), `${load.cpu} % · ${t("Speicher")} ${load.memory} %${load.temperature === null ? "" : ` · ${load.temperature} °C`}`], ["clock", t("Läuft seit"), length(system.uptime)], ["network", t("Adresse"), `${system.origin} · ${system.addresses.join(", ") || t("kein Netzwerk")}`], ["shield", t("Zertifikat gültig bis"), new Date(system.certificate.validTo).toLocaleDateString(language)]].map(item => el("div", {class: "row"}, ...row(...item))))))];
  },
  scenes() {
    const {scenes} = store.scenes;
    return [head(t("Szenen"), t("Ziehe die Szenen in die Reihenfolge, in der sie auf den iPads stehen sollen."), can("config") ? button(t("Aktuelles Licht speichern"), {symbol: "save", onclick: capture}) : null, can("config") ? button(t("Neue Szene"), {symbol: "plus", kind: "primary", onclick: () => sceneEditor()}) : null),
      scenes.length ? el("section", {class: "card"}, sortable(scenes, "/scenes/order", scene => row(scene.symbol, scene.name, [scene.kind === "off" ? t("Schaltet alles aus") : `${scene.brightness} %`, scene.fade === null ? "" : t("Überblendung {0} s", scene.fade), Object.keys(scene.looks).length ? t("{0} Geräte aus PGB Light", Object.keys(scene.looks).length) : "", scene.hidden ? t("auf iPads ausgeblendet") : !scene.panels.length ? "" : t("nur auf {0} iPads", scene.panels.length)].filter(Boolean).join(" · "),
        can("control") ? button(t("Einschalten"), {onclick: () => run(() => api("POST", `/scenes/${scene.id}/activate`, {}))}) : null, can("config") ? button("", {symbol: "copy", kind: "quiet", "aria-label": `${t("Verdoppeln")}: ${scene.name}`, onclick: () => run(() => api("POST", `/scenes/${scene.id}/duplicate`)).then(refresh)}) : null, can("config") ? edit(scene.name, () => sceneEditor(scene)) : null))) :
        empty(t("Lege Szenen hier an oder übertrage sie aus PGB Light: dort „Room Control“ öffnen und „Szenen übertragen“ wählen."), can("config") ? button(t("Übliche Szenen vorschlagen"), {symbol: "scenes", onclick: suggest}) : null)];
  },
  rooms() {
    const {fixtures, groups, rooms, universes} = store.devices, zones = store.zones.zones, config = can("config"), addresses = item => item.start ?? Math.min(...item.channels.filter(Boolean));
    const tab = store.tab = views.tab ?? "zones", tabs = {zones: t("Bereiche"), fixtures: t("Scheinwerfer"), groups: t("Gruppen"), universes: t("DMX-Universen")};
    const lists = {
      zones: () => [head(t("Bereiche"), t("Ein Bereich ist das, was auf dem iPad einen eigenen Regler bekommt, zum Beispiel „Saal vorne“."), config ? button(t("Neuer Raum"), {symbol: "plus", onclick: () => roomEditor()}) : null, config ? button(t("Neuer Bereich"), {symbol: "plus", kind: "primary", onclick: () => zoneEditor()}) : null),
        zones.length ? el("section", {class: "card"}, sortable(zones, "/zones/order", zone => row(zone.symbol, zone.name, [rooms.find(item => item.id === zone.roomId)?.name, t("{0} Geräte", zone.fixtures.length + zone.groups.length), zone.visible ? t("auf iPads freigegeben") : t("nur für Technik"), zone.duringFoh ? t("auch bei FOH-Steuerung") : ""].filter(Boolean).join(" · "), config ? edit(zone.name, () => zoneEditor(zone)) : null))) : empty(t("Lege zuerst die DMX-Universen und Scheinwerfer an, danach die Bereiche.")),
        rooms.length ? el("section", {class: "card"}, el("h2", {}, t("Räume")), el("div", {class: "rows"}, ...rooms.map(item => el("div", {class: "row"}, ...row("rooms", item.name, "", config ? edit(item.name, () => roomEditor(item)) : null))))) : null],
      fixtures: () => [head(t("Scheinwerfer"), t("Einfacher ist die Übernahme aus PGB Light. Dann stimmen Geräteprofile und Adressen schon."), config ? button(t("Neuer Scheinwerfer"), {symbol: "plus", kind: "primary", disabled: !universes.length, onclick: () => fixtureEditor()}) : null),
        fixtures.length ? el("section", {class: "card"}, el("div", {class: "rows"}, ...fixtures.map(item => el("div", {class: "row"}, ...row("device", item.name, item.problem ?? `${t("Universum")} ${item.universe} · ${t("Adresse")} ${addresses(item)} · ${profileName(item)}`, config ? button("", {symbol: "eye", kind: "quiet", "aria-label": `${t("Kurz aufleuchten")}: ${item.name}`, onclick: () => run(() => api("POST", `/fixtures/${item.id}/identify`))}) : null, config ? edit(item.name, () => fixtureEditor(item)) : null))))) : empty(universes.length ? t("Noch keine Scheinwerfer.") : t("Lege zuerst ein DMX-Universum an."))],
      groups: () => [head(t("Gruppen"), t("Gruppen fassen Scheinwerfer zusammen, die in mehreren Bereichen vorkommen."), config ? button(t("Neue Gruppe"), {symbol: "plus", kind: "primary", onclick: () => groupEditor()}) : null),
        groups.length ? el("section", {class: "card"}, el("div", {class: "rows"}, ...groups.map(item => el("div", {class: "row"}, ...row("scenes", item.name, t("{0} Geräte", item.fixtures.length), config ? edit(item.name, () => groupEditor(item)) : null))))) : empty(t("Noch keine Gruppe."))],
      universes: () => [head(t("DMX-Universen"), t("Beim ENTTEC DIN Ethergate: dieselbe IP-Adresse, dasselbe Protokoll und dieselbe Universumsnummer wie auf seiner Webseite."), config ? button(t("Neues Universum"), {symbol: "plus", kind: "primary", onclick: () => universeEditor()}) : null),
        universes.length ? el("section", {class: "card"}, el("div", {class: "rows"}, ...universes.map(item => el("div", {class: "row"}, ...row("network", `${item.id} · ${item.name}`, `${item.protocol === "sacn" ? `sACN · ${t("Priorität")} ${item.priority}` : "Art-Net"} · ${t("Universum")} ${item.address} · ${item.mode === "multicast" ? "Multicast" : item.host}${item.enabled ? "" : ` · ${t("ausgeschaltet")}`}`, config ? edit(item.name, () => universeEditor(item)) : null))))) : empty(t("Noch kein Universum eingerichtet."))]
    };
    return [el("div", {class: "tabs", role: "tablist"}, ...Object.entries(tabs).map(([key, label]) => el("button", {type: "button", role: "tab", "aria-selected": String(key === tab), onclick: () => { views.tab = key; void refresh(); }}, label))), ...lists[tab]()];
  },
  panels() {
    const {panels: pads, desks} = store.panels, admin = can("admin");
    const status = item => !item.paired ? badge("warn", t("Nicht verbunden")) : item.online ? badge("good", t("Online")) : badge("", t("Offline"));
    return [head("iPads", t("Jedes iPad hat einen eigenen Zugang, eigene Szenen und eine eigene Helligkeitsgrenze."), admin ? button(t("Neues iPad"), {symbol: "plus", kind: "primary", onclick: () => panelEditor()}) : null),
      pads.length ? el("section", {class: "card"}, el("div", {class: "rows"}, ...pads.map(item => el("div", {class: "row"}, icon("tablet"), el("div", {class: "grow"}, el("b", {}, item.name), el("small", {}, [item.room, t("höchstens {0} %", item.maxBrightness), t("zuletzt aktiv: {0}", ago(item.lastSeen))].filter(Boolean).join(" · "))), item.locked ? badge("bad", t("Gesperrt")) : null, status(item),
        el("div", {class: "actions"}, button(item.locked ? t("Entsperren") : t("Sperren"), {symbol: item.locked ? "unlock" : "lock", onclick: () => run(() => api("PATCH", `/panels/${item.id}`, {locked: !item.locked})).then(refresh)}), admin ? button(t("Verbinden"), {symbol: "qr", onclick: () => pair(item)}) : null, edit(item.name, () => panelEditor(item))))))) : empty(t("Lege ein iPad an und verbinde es mit dem Code.")),
      el("section", {class: "card"}, el("h2", {}, t("Lichtpulte (PGB Light)")), desks.length ? el("div", {class: "rows"}, ...desks.map(item => el("div", {class: "row"}, icon("desk"), el("div", {class: "grow"}, el("b", {}, item.name), el("small", {}, t("zuletzt aktiv: {0}", ago(item.lastSeen)))), status(item), admin ? button("", {symbol: "trash", kind: "quiet", "aria-label": `${t("Entfernen")}: ${item.name}`, onclick: async () => { if (await remove(t("„{0}“ entfernen?", item.name), `/panels/${item.id}`)()) await refresh(); }}) : null))) : el("p", {class: "hint"}, t("Noch kein PGB Light verbunden.")), admin ? el("div", {class: "actions start"}, button(t("PGB Light verbinden"), {symbol: "plus", onclick: pairDesk})) : null)];
  },
  schedules() {
    const {schedules} = store.schedules, names = [t("So"), t("Mo"), t("Di"), t("Mi"), t("Do"), t("Fr"), t("Sa")], order = [1, 2, 3, 4, 5, 6, 0];
    const what = item => item.action === "scene" ? t("Szene „{0}“", store.scenes.scenes.find(scene => scene.id === item.scene)?.name ?? "?") : {off: t("Alles ausschalten"), lock: t("iPads sperren"), unlock: t("iPads freigeben")}[item.action];
    return [head(t("Zeitpläne"), t("Zeitpläne laufen auf dem Server, auch ohne iPad und Mac. Solange das Lichtpult steuert, werden sie übersprungen."), can("config") ? button(t("Neuer Zeitplan"), {symbol: "plus", kind: "primary", onclick: () => scheduleEditor()}) : null),
      schedules.length ? el("section", {class: "card"}, el("div", {class: "rows"}, ...schedules.map(item => el("div", {class: "row"}, ...row("calendar", `${item.time} · ${item.name}`, `${what(item)} · ${item.date ? new Date(`${item.date}T12:00`).toLocaleDateString(language) : item.days.length === 7 ? t("jeden Tag") : order.filter(day => item.days.includes(day)).map(day => names[day]).join(", ") || t("kein Tag gewählt")}`), badge(item.enabled ? "good" : "", item.enabled ? t("An") : t("Aus")), can("config") ? edit(item.name, () => scheduleEditor(item)) : null)))) : empty(t("Noch kein Zeitplan. Ein guter Anfang: jeden Tag um 23:30 alles ausschalten."))];
  },
  settings: () => settingsPage(),
  users() {
    const {users} = store.users, roles = {admin: t("Administrator"), technician: t("Technik"), operator: t("Bedienung"), viewer: t("Nur ansehen")};
    return [head(t("Benutzer"), "", button(t("Neuer Benutzer"), {symbol: "plus", kind: "primary", onclick: () => userEditor()})),
      el("section", {class: "card"}, el("div", {class: "rows"}, ...users.map(user => el("div", {class: "row"}, ...row("users", user.name, `${roles[user.role]} · ${t("zuletzt angemeldet: {0}", ago(user.lastLogin))}`), user.disabled ? badge("bad", t("Gesperrt")) : null, edit(user.name, () => userEditor(user)))))),
      el("section", {class: "card"}, el("h2", {}, t("API-Schlüssel")), el("p", {class: "hint"}, t("Für Wandtaster, Haussteuerung und andere Programme. Jeder Schlüssel hat nur die gewählten Rechte.")), el("div", {class: "rows"}, ...store.keys.keys.map(key => el("div", {class: "row"}, ...row("key", key.name, `…${key.hint} · ${key.scopes.join(", ")} · ${t("zuletzt benutzt: {0}", ago(key.lastUsed))}`), button("", {symbol: "trash", kind: "quiet", "aria-label": `${t("Widerrufen")}: ${key.name}`, onclick: async () => { if (await remove(t("„{0}“ widerrufen?", key.name), `/keys/${key.id}`)()) await refresh(); }})))), el("div", {class: "actions start"}, button(t("Neuer Schlüssel"), {symbol: "plus", onclick: keyEditor})))];
  },
  async logs() {
    const filter = views.filter ??= {level: "", area: "", search: ""}, query = new URLSearchParams(Object.entries({...filter, limit: 150}).filter(([, value]) => value !== ""));
    const {entries} = await api("GET", `/logs?${query}`), areas = {system: t("Server"), operation: t("Bedienung"), control: t("Steuerung"), config: t("Einrichtung"), network: t("Netzwerk"), security: t("Zugang"), panel: t("Tipps auf iPads")};
    const search = input(filter.search, {type: "search", placeholder: t("Suchen"), "aria-label": t("Suchen"), onchange: () => { filter.search = search.value.trim(); void refresh(); }});
    const pick = (name, options) => { const node = select(filter[name], options, {"aria-label": name, onchange: () => { filter[name] = node.value; void refresh(); }}); return node; };
    return [head(t("Protokoll"), t("Bedienung und Fehler der letzten 180 Tage.")), el("div", {class: "form"}, search, pick("level", [["", t("Alles")], ["problems", t("Nur Warnungen und Fehler")]]), pick("area", [["", t("Alle Themen")], ...Object.entries(areas)])),
      el("section", {class: "card scroll"}, el("table", {}, el("thead", {}, el("tr", {}, ...[t("Zeit"), t("Thema"), t("Was"), t("Wer")].map(text => el("th", {}, text)))), el("tbody", {}, ...entries.map(entry => el("tr", {dataset: {level: entry.level}}, el("td", {}, time(entry.time)), el("td", {}, areas[entry.area] ?? entry.area), el("td", {}, entry.message), el("td", {}, entry.actor)))))), entries.length === 150 ? el("p", {class: "hint"}, t("Es werden die neuesten 150 Einträge gezeigt.")) : null];
  }
};
const profileName = item => { const profile = item.profileRef && store.devices.profiles.find(entry => entry.id === item.profileRef.id && entry.revision === item.profileRef.revision); return profile ? `${profile.manufacturer} ${profile.model}, ${profile.modes.find(mode => mode.id === item.profileRef.modeId)?.name ?? ""}` : simpleTypes[item.profile] ?? item.profile; };
const simpleTypes = {dimmer: t("Dimmer (1 Kanal)"), rgb: t("RGB (3 Kanäle)"), dimmerRgb: t("Dimmer + RGB (4 Kanäle)"), rgbDimmer: t("RGB + Dimmer (4 Kanäle)"), custom: t("Eigene Kanäle"), moving: "Moving Head"};
function guide() {
  const steps = [[system.outputs.length, t("DMX-Universum mit der IP-Adresse des Gateways anlegen"), "rooms", "universes"], [store.devices.fixtures.length, t("Scheinwerfer aus PGB Light übernehmen oder selbst anlegen"), "rooms", "fixtures"], [store.zones.zones.length, t("Bereiche für die iPads bilden"), "rooms", "zones"], [store.scenes.scenes.length, t("Szenen anlegen"), "scenes"], [store.panels?.panels.some(item => item.paired), t("iPad verbinden"), "panels"]];
  return el("section", {class: "card"}, el("h2", {}, t("Die nächsten Schritte")), el("div", {class: "rows"}, ...steps.map(([done, label, target, tab], index) => el("div", {class: "row"}, icon(done ? "check" : "chevron"), el("div", {class: "grow"}, el("b", {}, `${index + 1}. ${label}`)), done ? badge("good", t("Fertig")) : button(t("Öffnen"), {onclick: () => { page = target; if (tab) views.tab = tab; void refresh(); }})))));
}

// ---- Editors ----
function sceneEditor(scene) {
  const zones = store.zones.zones, off = scene?.kind === "off";
  const name = input(scene?.name, {required: true, maxlength: 60}), description = input(scene?.description, {maxlength: 200}), symbols = symbolPicker(scene?.symbol ?? "light"), tint = check(t("Eigene Symbolfarbe"), scene?.color), color = el("input", {type: "color", value: scene?.color ?? "#317983"}), kind = select(scene?.kind ?? "scene", [["scene", t("Licht einschalten")], ["off", t("Alles ausschalten")]]);
  const fade = number(scene?.fade, {min: 0, max: 600, placeholder: String(store.settings.fades.scene)}), brightness = number(scene?.brightness ?? 100, {min: 0, max: 100}), autoOff = number(scene?.autoOff, {min: 0, max: 1440, placeholder: String(store.settings.autoOff.minutes || t("nie"))}), confirm = check(t("Vor dem Einschalten nachfragen"), scene?.confirm), hidden = check(t("Auf iPads ausblenden"), scene?.hidden);
  const panels = release(store.panels.panels, scene?.panels ?? [], t("Auf allen iPads zeigen"));
  const mixes = zones.map(zone => {
    const own = scene?.levels?.[zone.id], used = check(zone.name, own), level = el("input", {type: "range", min: 0, max: 100, value: own?.level ?? 80, "aria-label": `${zone.name} ${t("Helligkeit")}`}), output = el("output"), tone = el("input", {type: "color", value: own?.color ?? "#ffffff", "aria-label": `${zone.name} ${t("Farbe")}`, hidden: !zone.colorable});
    let colored = Boolean(own?.color); tone.addEventListener("input", () => { colored = tone.value.toLowerCase() !== "#ffffff"; });
    const sync = () => { level.disabled = !used.box.checked; tone.disabled = !used.box.checked; output.textContent = used.box.checked ? `${level.value} %` : "–"; }; used.box.addEventListener("change", sync); level.addEventListener("input", sync); sync();
    return {id: zone.id, node: el("div", {class: "mix"}, used, level, output, tone), read: () => used.box.checked ? {level: Number(level.value), color: colored ? tone.value : null, white: own?.white ?? null} : null};
  });
  const looks = Object.keys(scene?.looks ?? {}).length, light = el("fieldset", {}, el("legend", {}, t("Licht")), looks ? el("p", {class: "hint"}, t("Diese Szene enthält das Licht von {0} Geräten aus PGB Light. Hier kannst du einzelne Bereiche zusätzlich dimmen.", looks)) : null, ...(mixes.length ? mixes.map(item => item.node) : [el("p", {class: "hint"}, t("Lege unter „Räume und Geräte“ zuerst Bereiche an."))]));
  const sync = () => { light.hidden = kind.value === "off"; }; kind.addEventListener("change", sync); if (off) sync();
  editor(scene ? t("Szene bearbeiten") : t("Neue Szene"), [el("div", {class: "form"}, field(t("Name"), name), field(t("Beschreibung (freiwillig)"), description), field(t("Was passiert?"), kind)), el("fieldset", {}, el("legend", {}, t("Symbol")), symbols, el("div", {class: "actions start"}, tint, color)), light,
    el("div", {class: "form"}, field(t("Überblendzeit in Sekunden"), fade, t("Leer: wie in den Einstellungen")), field(t("Helligkeit beim Einschalten in %"), brightness), field(t("Automatisch aus nach Minuten"), autoOff, t("0: nie. Leer: wie in den Einstellungen"))), el("div", {}, confirm, hidden), el("fieldset", {}, el("legend", {}, t("Freigabe")), panels)],
  () => api(scene ? "PATCH" : "POST", scene ? `/scenes/${scene.id}` : "/scenes", {name: name.value, description: description.value, symbol: symbols.read(), color: tint.box.checked ? color.value : null, kind: kind.value, fade: numeric(fade), brightness: numeric(brightness) ?? 100, autoOff: numeric(autoOff), confirm: confirm.box.checked, hidden: hidden.box.checked, panels: panels.read(), levels: Object.fromEntries(mixes.map(item => [item.id, item.read()]).filter(([, value]) => value))}),
  {large: true, remove: scene && remove(t("Szene „{0}“ löschen?", scene.name), `/scenes/${scene.id}`)});
}
function capture() { const name = input("", {required: true, maxlength: 60}); editor(t("Aktuelles Licht als Szene speichern"), [el("p", {class: "hint"}, t("Gespeichert wird, wie die Bereiche gerade eingestellt sind.")), field(t("Name"), name)], () => api("POST", "/scenes/capture", {name: name.value})); }
async function suggest() {
  const list = [["Saallicht", "ceiling"], ["Reinigungslicht", "clean"], ["Gottesdienst", "church"], ["Lobpreis", "music"], ["Gebetsabend", "pray"], ["Bibelstunde", "book"], ["Veranstaltung", "party"], ["Bühnenlicht", "spot"], ["Ambientelicht", "ambient"], ["Alles ausschalten", "off"]], choice = picks(list.map(([name]) => ({id: name, name: t(name)})), list.map(([name]) => name));
  editor(t("Übliche Szenen anlegen"), [el("p", {class: "hint"}, t("Es entstehen leere Szenen mit Name und Symbol. Danach stellst du ihr Licht ein.")), choice], async () => { for (const name of choice.read()) await api("POST", "/scenes", {name: t(name), symbol: list.find(item => item[0] === name)[1], ...(name === "Alles ausschalten" ? {kind: "off", confirm: true} : {})}); return true; }, {yes: t("Anlegen"), done: t("Szenen angelegt")});
}
function zoneEditor(zone) {
  const {fixtures, groups, rooms} = store.devices, name = input(zone?.name, {required: true, maxlength: 60}), room = select(zone?.roomId, [["", t("Kein Raum")], ...rooms.map(item => [item.id, item.name])]), symbols = symbolPicker(zone?.symbol ?? "light"), own = picks(fixtures, zone?.fixtures ?? [], item => `${item.name} · ${item.universe}.${item.start ?? Math.min(...item.channels.filter(Boolean))}`), sets = picks(groups, zone?.groups ?? []);
  const open = check(t("Auf iPads freigeben"), zone?.visible ?? true), color = check(t("Farbe darf geändert werden"), zone?.colorable), foh = check(t("Bleibt bedienbar, während das Lichtpult steuert (nur wenn es diesen DMX-Ausgang nicht benutzt)"), zone?.duringFoh), max = number(zone?.maxLevel ?? 100, {min: 1, max: 100});
  editor(zone ? t("Bereich bearbeiten") : t("Neuer Bereich"), [el("div", {class: "form"}, field(t("Name"), name), field(t("Raum"), room), field(t("Größte Helligkeit in %"), max)), el("fieldset", {}, el("legend", {}, t("Symbol")), symbols), el("fieldset", {}, el("legend", {}, t("Scheinwerfer")), own), groups.length ? el("fieldset", {}, el("legend", {}, t("Gruppen")), sets) : null, el("div", {}, open, color, foh)],
    () => api(zone ? "PATCH" : "POST", zone ? `/zones/${zone.id}` : "/zones", {name: name.value, roomId: room.value || null, symbol: symbols.read(), fixtures: own.read(), groups: sets.read(), visible: open.box.checked, colorable: color.box.checked, duringFoh: foh.box.checked, maxLevel: numeric(max) ?? 100}), {large: true, remove: zone && remove(t("Bereich „{0}“ löschen?", zone.name), `/zones/${zone.id}`)});
}
function roomEditor(item) { const name = input(item?.name, {required: true, maxlength: 60}); editor(item ? t("Raum bearbeiten") : t("Neuer Raum"), field(t("Name"), name), () => api(item ? "PATCH" : "POST", item ? `/rooms/${item.id}` : "/rooms", {name: name.value}), {remove: item && remove(t("Raum „{0}“ löschen?", item.name), `/rooms/${item.id}`)}); }
function groupEditor(item) { const name = input(item?.name, {required: true, maxlength: 60}), own = picks(store.devices.fixtures, item?.fixtures ?? []); editor(item ? t("Gruppe bearbeiten") : t("Neue Gruppe"), [field(t("Name"), name), own], () => api(item ? "PATCH" : "POST", item ? `/groups/${item.id}` : "/groups", {name: name.value, fixtures: own.read()}), {remove: item && remove(t("Gruppe „{0}“ löschen?", item.name), `/groups/${item.id}`)}); }
function fixtureEditor(item) {
  const {universes, profiles} = store.devices, name = input(item?.name, {required: true, maxlength: 40}), universe = select(item?.universe ?? universes[0]?.id, universes.map(entry => [entry.id, `${entry.id} · ${entry.name}`])), start = number(item ? item.start ?? Math.min(...item.channels.filter(Boolean)) : "", {min: 1, max: 512, step: 1, required: true});
  const type = select(item?.profileRef ? `ref:${item.profileRef.id}:${item.profileRef.revision}` : item?.profile ?? "dimmer", []), mode = select("", []), modeField = field(t("Modus am Gerät"), mode), known = [...profiles];
  const fill = value => { type.replaceChildren(...Object.entries(simpleTypes).filter(([key]) => !["custom", "moving"].includes(key) || key === item?.profile).map(([key, label]) => el("option", {value: key}, label)), ...known.map(profile => el("option", {value: `ref:${profile.id}:${profile.revision}`}, `${profile.manufacturer} ${profile.model}`)), el("option", {value: "search"}, t("In der Gerätebibliothek suchen …"))); type.value = value; modes(); };
  const modes = () => { const profile = known.find(entry => type.value === `ref:${entry.id}:${entry.revision}`); modeField.hidden = !profile; mode.replaceChildren(...(profile?.modes ?? []).map(entry => el("option", {value: entry.id, selected: entry.id === item?.profileRef?.modeId}, `${entry.name} · ${entry.footprint} ${t("Kanäle")}`))); };
  let before = type.value; const query = input("", {type: "search", placeholder: t("Hersteller oder Modell")}), results = el("div", {class: "rows"}), finder = el("div", {class: "stack", hidden: true}, query, results);
  let timer = null; query.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(async () => { const found = await run(() => api("GET", `/profiles?${new URLSearchParams({search: query.value, limit: 12})}`)); if (!found) return; results.replaceChildren(...found.profiles.map(profile => el("div", {class: "row"}, el("div", {class: "grow"}, el("b", {}, `${profile.manufacturer} ${profile.model}`)), button(t("Nehmen"), {onclick: async () => { const saved = await run(() => api("POST", "/profiles", {catalogue: profile.key})); if (!saved) return; if (!known.some(entry => entry.id === saved.id && entry.revision === saved.revision)) known.push({...saved, manufacturer: profile.manufacturer, model: profile.model}); finder.hidden = true; fill(before = `ref:${saved.id}:${saved.revision}`); }}))), found.total > 12 ? el("p", {class: "hint"}, t("{0} Treffer – genauer suchen", found.total)) : found.total ? "" : el("p", {class: "hint"}, t("Nichts gefunden."))); }, 250); });
  query.addEventListener("keydown", event => { if (event.key === "Enter") event.preventDefault(); });
  type.addEventListener("change", () => { if (type.value === "search") { finder.hidden = false; type.value = before; query.focus(); } else before = type.value; modes(); });
  fill(item?.profileRef ? `ref:${item.profileRef.id}:${item.profileRef.revision}` : item?.profile ?? "dimmer"); before = type.value;
  editor(item ? t("Scheinwerfer bearbeiten") : t("Neuer Scheinwerfer"), [el("div", {class: "form"}, field(t("Name"), name), field(t("Gerät"), type), modeField, field(t("Universum"), universe), field(t("DMX-Adresse"), start)), finder], () => { const [, id, revision] = type.value.split(":"); const ref = type.value.startsWith("ref:"); return api(item ? "PATCH" : "POST", item ? `/fixtures/${item.id}` : "/fixtures", {name: name.value, universe: Number(universe.value), start: numeric(start), ...(ref ? {profile: "custom", profileRef: {id, revision: Number(revision), modeId: mode.value}} : {profile: type.value, profileRef: null})}); },
    {large: true, remove: item && remove(t("„{0}“ löschen?", item.name), `/fixtures/${item.id}`)});
}
function universeEditor(item) {
  const used = store.devices.universes.map(entry => entry.id), next = Array.from({length: 64}, (_, index) => index + 1).find(id => !used.includes(id)), id = number(item?.id ?? next, {min: 1, max: 64, step: 1, disabled: Boolean(item)}), name = input(item?.name ?? "", {maxlength: 50, placeholder: "Saal"});
  const protocol = select(item?.protocol ?? "sacn", [["sacn", "sACN (E1.31)"], ["artnet", "Art-Net"]]), mode = select(item?.mode ?? "unicast", [["unicast", t("Direkt an eine IP-Adresse (empfohlen)")], ["multicast", t("Multicast (nur sACN)")]]), host = input(item?.host, {placeholder: "192.168.1.50", inputmode: "decimal"}), address = number(item?.address ?? 1, {min: 0, max: 63999, step: 1}), priority = number(item?.priority ?? 100, {min: 1, max: 200, step: 1}), enabled = check(t("Ausgabe eingeschaltet"), item?.enabled ?? true);
  editor(item ? t("Universum bearbeiten") : t("Neues Universum"), [el("div", {class: "form"}, field(t("Nummer hier"), id), field(t("Name"), name), field(t("Protokoll"), protocol), field(t("Senden"), mode), field(t("IP-Adresse des DMX-Gateways"), host, t("Gib dem Gateway eine feste Adresse.")), field(t("Universum am Gateway"), address), field(t("sACN-Priorität"), priority, t("Kleiner als am Lichtpult ({0}), damit das Pult Vorrang hat.", store.settings.control.fohPriority))), enabled],
    () => api("PUT", `/universes/${item?.id ?? numeric(id)}`, {...(name.value.trim() ? {name: name.value.trim()} : {}), protocol: protocol.value, mode: mode.value, host: host.value.trim(), address: numeric(address) ?? 0, priority: numeric(priority) ?? 100, enabled: enabled.box.checked}), {remove: item && remove(t("Universum „{0}“ löschen?", item.name), `/universes/${item.id}`)});
}
function panelEditor(item) {
  const name = input(item?.name, {required: true, maxlength: 60}), room = input(item?.room, {maxlength: 60}), max = number(item?.maxBrightness ?? 100, {min: 1, max: 100}), appearance = select(item?.appearance ?? "auto", [["auto", t("Automatisch, 7 bis 19 Uhr hell")], ["light", t("Hell")], ["dark", t("Dunkel")]]), idle = number(item?.display?.idleSeconds ?? 45, {min: 15, max: 600}), rest = number(item?.display?.standbyBrightness ?? 22, {min: 8, max: 100});
  const labels = {scenes: t("Szenen einschalten"), brightness: t("Gesamthelligkeit"), zones: t("Einzelne Bereiche"), color: t("Farben"), off: t("Alles ausschalten"), autoOff: t("Automatisches Ausschalten")}, functions = Object.entries(labels).map(([key, label]) => [key, check(label, item?.functions[key] ?? true)]);
  const scenes = release(store.scenes.scenes, item?.scenes ?? [], t("Alle freigegebenen Szenen")), zones = release(store.zones.zones, item?.zones ?? [], t("Alle freigegebenen Bereiche"));
  editor(item ? t("iPad einstellen") : t("Neues iPad"), [el("div", {class: "form"}, field(t("Name"), name), field(t("Ort"), room), field(t("Größte Helligkeit in %"), max), field(t("Darstellung"), appearance), field(t("Abdunkeln nach (Sekunden)"), idle), field(t("Resthelligkeit in %"), rest)), el("fieldset", {}, el("legend", {}, t("Erlaubte Funktionen")), el("div", {class: "picks"}, ...functions.map(([, node]) => node))), el("fieldset", {}, el("legend", {}, t("Szenen")), scenes), el("fieldset", {}, el("legend", {}, t("Bereiche")), zones),
    item && can("admin") ? el("div", {class: "actions start"}, button(t("Gerätetoken für /licht"), {symbol: "key", onclick: () => padToken(item)}), !item.paired ? null : button(t("Zugang widerrufen"), {symbol: "shield", onclick: async () => { if (await ask(t("Zugang von „{0}“ widerrufen?", item.name), t("Das iPad braucht danach einen neuen Code."), t("Widerrufen"), {danger: true})) await run(() => api("POST", `/panels/${item.id}/revoke`), t("Zugang widerrufen")); }})) : null],
  async () => { const saved = await api(item ? "PATCH" : "POST", item ? `/panels/${item.id}` : "/panels", {name: name.value, room: room.value, maxBrightness: numeric(max) ?? 100, appearance: appearance.value, display: {...item?.display, idleSeconds: numeric(idle) ?? 45, standbyBrightness: numeric(rest) ?? 22, updatedAt: Date.now()}, functions: Object.fromEntries(functions.map(([key, node]) => [key, node.box.checked])), scenes: scenes.read(), zones: zones.read()}); if (!item) setTimeout(() => void pair(saved), 50); return saved; }, {large: true, remove: item && can("admin") && remove(t("iPad „{0}“ entfernen?", item.name), `/panels/${item.id}`)});
}
async function pair(item) {
  if (item.paired && !await ask(t("„{0}“ neu verbinden?", item.name), t("Das bisher verbundene iPad verliert dabei den Zugang."), t("Neu verbinden"))) return;
  const info = await run(() => api("POST", `/panels/${item.id}/pairing`)); if (!info) return;
  show(t("„{0}“ verbinden", item.name), [el("p", {}, t("1. Scanne mit der Kamera des iPads den Code. Die Seite richtet das Zertifikat ein und legt das Symbol „Licht“ an.")), el("img", {class: "qr", src: info.qr, alt: info.setupUrl}), el("p", {class: "hint"}, info.setupUrl), el("p", {}, t("2. Öffne danach das Symbol auf dem Home-Bildschirm, tippe „Einrichten“ und gib diesen Code ein:")), el("p", {class: "code"}, `${info.code.slice(0, 4)} ${info.code.slice(4)}`), el("p", {class: "hint"}, t("Der Code gilt einmal, bis {0} Uhr.", new Date(info.expires).toLocaleTimeString(language, {hour: "2-digit", minute: "2-digit"})))]);
}
async function padToken(item) {
  if (!await ask(t("Gerätetoken für „{0}“ erstellen?", item.name), t("Für die Seite /licht auf der Gemeinde-Website. Ein bisher verbundenes iPad mit diesem Namen verliert dabei den Zugang."), t("Erstellen"))) return;
  const made = await run(() => api("POST", `/panels/${item.id}/token`)); if (!made) return;
  show(t("Gerätetoken für „{0}“", item.name), [el("p", {}, t("Trage in /licht als Server-Basis-URL und iPad-Gerätetoken ein:")), el("p", {class: "secret"}, system.origin), el("p", {class: "secret"}, made.token), el("p", {class: "hint"}, t("Der Token wird nicht noch einmal angezeigt."))]);
}
async function pairDesk() { const info = await run(() => api("POST", "/desks/pairing")); if (info) show(t("PGB Light verbinden"), [el("p", {}, t("Öffne in PGB Light „Room Control“, wähle diesen Server und gib den Code ein:")), el("p", {class: "code"}, `${info.code.slice(0, 4)} ${info.code.slice(4)}`), el("p", {class: "hint"}, `${info.address} · ${t("Prüfe dort, ob der Fingerabdruck so beginnt: {0}", info.fingerprint.slice(0, 23))}`)]); }
function scheduleEditor(item) {
  const names = [[1, t("Mo")], [2, t("Di")], [3, t("Mi")], [4, t("Do")], [5, t("Fr")], [6, t("Sa")], [0, t("So")]], name = input(item?.name, {required: true, maxlength: 60}), at = input(item?.time ?? "23:30", {type: "time", required: true}), days = names.map(([day, label]) => [day, check(label, item ? item.days.includes(day) : true)]), date = input(item?.date, {type: "date"}), enabled = check(t("Eingeschaltet"), item?.enabled ?? true);
  const action = select(item?.action ?? "off", [["off", t("Alles ausschalten")], ["scene", t("Szene einschalten")], ["lock", t("iPads sperren")], ["unlock", t("iPads freigeben")]]), scene = select(item?.scene, store.scenes.scenes.map(entry => [entry.id, entry.name])), sceneField = field(t("Szene"), scene), sync = () => { sceneField.hidden = action.value !== "scene"; }; action.addEventListener("change", sync); sync();
  editor(item ? t("Zeitplan bearbeiten") : t("Neuer Zeitplan"), [el("div", {class: "form"}, field(t("Name"), name), field(t("Uhrzeit"), at), field(t("Was passiert?"), action), sceneField, field(t("Nur an einem Datum (freiwillig)"), date)), el("fieldset", {}, el("legend", {}, t("Wochentage")), el("div", {class: "picks"}, ...days.map(([, node]) => node))), enabled],
    () => api(item ? "PATCH" : "POST", item ? `/schedules/${item.id}` : "/schedules", {name: name.value, time: at.value.slice(0, 5), action: action.value, scene: action.value === "scene" ? scene.value || null : null, days: days.filter(([, node]) => node.box.checked).map(([day]) => day), date: date.value || null, enabled: enabled.box.checked}), {remove: item && remove(t("Zeitplan „{0}“ löschen?", item.name), `/schedules/${item.id}`)});
}
function userEditor(user) {
  const name = input(user?.name, {required: true, maxlength: 40, autocomplete: "off"}), password = input("", {type: "password", autocomplete: "new-password", required: !user}), role = select(user?.role ?? "technician", [["admin", t("Administrator: alles")], ["technician", t("Technik: Szenen, Geräte, Einstellungen")], ["operator", t("Bedienung: Licht schalten")], ["viewer", t("Nur ansehen")]]), disabled = check(t("Gesperrt"), user?.disabled);
  editor(user ? t("Benutzer bearbeiten") : t("Neuer Benutzer"), [field(t("Benutzername"), name), field(user ? t("Neues Passwort (leer: bleibt)") : t("Passwort"), password, t("Mindestens 10 Zeichen.")), field(t("Rolle"), role), user ? disabled : null], () => api(user ? "PATCH" : "POST", user ? `/users/${user.id}` : "/users", {name: name.value, role: role.value, ...(password.value ? {password: password.value} : {}), ...(user ? {disabled: disabled.box.checked} : {})}), {remove: user && remove(t("Benutzer „{0}“ löschen?", user.name), `/users/${user.id}`)});
}
function keyEditor() {
  const name = input("", {required: true, maxlength: 60, placeholder: t("Wandtaster Eingang")}), labels = {read: t("Zustand lesen"), control: t("Licht schalten"), config: t("Einrichtung ändern"), foh: t("Steuerung übernehmen (Lichtpult)"), admin: t("Benutzer und Zugänge verwalten")}, scopes = Object.entries(labels).map(([key, label]) => [key, check(label, ["read", "control"].includes(key))]);
  editor(t("Neuer API-Schlüssel"), [field(t("Name"), name), el("fieldset", {}, el("legend", {}, t("Rechte")), ...scopes.map(([, node]) => node))], async () => { const key = await api("POST", "/keys", {name: name.value, scopes: scopes.filter(([, node]) => node.box.checked).map(([scope]) => scope)}); setTimeout(() => show(t("Schlüssel „{0}“", key.name), [el("p", {}, t("Kopiere den Schlüssel jetzt. Er wird nicht noch einmal angezeigt.")), el("p", {class: "secret"}, key.token)]), 50); return key; }, {yes: t("Anlegen"), done: t("Schlüssel angelegt")});
}

// ---- Settings ----
function settingsPage() {
  const all = store.settings, admin = can("admin"), config = can("config"), scenes = [["", t("Szene wählen")], ...store.scenes.scenes.map(scene => [scene.id, scene.name])];
  const section = (title, hint, body, read, allowed = config) => { const form = el("form", {class: "card stack", onsubmit: async event => { event.preventDefault(); if (await run(() => api("PATCH", "/settings", read()), t("Gespeichert"))) await refresh(); }}, el("h2", {}, title), hint ? el("p", {class: "hint"}, hint) : null, ...[body].flat(), el("div", {class: "actions"}, button(t("Speichern"), {kind: "primary", type: "submit", disabled: !allowed}))); return form; };
  const withScene = (mode, scene) => { const node = field(t("Szene"), scene), sync = () => { node.hidden = mode.value !== "scene"; }; mode.addEventListener("change", sync); sync(); return node; };
  const name = input(all.general.name, {required: true, maxlength: 60}), contact = input(all.general.contact, {maxlength: 120});
  const offMinutes = number(all.autoOff.minutes, {min: 0, max: 1440, step: 1}), warn = number(all.autoOff.warn, {min: 0, max: 60, step: 1}), sceneFade = number(all.fades.scene, {min: 0, max: 600}), offFade = number(all.fades.off, {min: 0, max: 600});
  const start = select(all.start.mode, [["restore", t("Licht wie vorher")], ["scene", t("Bestimmte Szene")], ["off", t("Aus bleiben")]]), startScene = select(all.start.scene, scenes);
  const release2 = select(all.control.afterRelease, [["hold", t("Bild des Lichtpults halten")], ["previous", t("Szene von vorher")], ["scene", t("Bestimmte Szene")]]), releaseScene = select(all.control.releaseScene, scenes), releaseFade = number(all.control.releaseFade, {min: 0, max: 600});
  const fallback = select(all.control.fallback, [["hold", t("Letztes Bild halten (empfohlen)")], ["previous", t("Szene von vorher")], ["scene", t("Bestimmte Szene")], ["silent", t("Nichts senden, bis jemand bedient")]]), fallbackScene = select(all.control.fallbackScene, scenes), fallbackFade = number(all.control.fallbackFade, {min: 0, max: 600}), beat = number(all.control.heartbeatTimeout, {min: 2, max: 60, step: 1}), fohPriority = number(all.control.fohPriority, {min: 1, max: 200, step: 1}), during = select(all.control.panelsDuringFoh, [["locked", t("Ganz gesperrt")], ["partial", t("Freie Bereiche bleiben bedienbar")]]);
  const net = input(all.network.name, {required: true, maxlength: 40, pattern: "[a-z0-9](?:[a-z0-9\\-]*[a-z0-9])?"}), origins = input(all.network.allowedOrigins.join(", "), {placeholder: "https://pgbielefeld.neocities.org"}), zone = input(all.time.zone, {required: true});
  let guarded = [...all.output.protected]; const guardList = el("div", {class: "rows"}), drawGuard = () => guardList.replaceChildren(...guarded.map((item, index) => el("div", {class: "row"}, ...row("shield", item.name || t("Gesperrter Ausgang"), `${item.protocol === "sacn" ? "sACN" : "Art-Net"} · ${t("Universum")} ${item.address} · ${item.host || t("alle Gateways")}`, button("", {symbol: "trash", kind: "quiet", "aria-label": t("Entfernen"), disabled: !admin, onclick: () => { guarded.splice(index, 1); drawGuard(); }}))))); drawGuard();
  const guardName = input("", {placeholder: t("Notlicht Flur"), maxlength: 60}), guardProtocol = select("sacn", [["sacn", "sACN"], ["artnet", "Art-Net"]]), guardHost = input("", {placeholder: t("IP oder leer für alle")}), guardAddress = number("", {min: 0, max: 63999, step: 1, placeholder: t("Universum")});
  const daily = check(t("Jede Nacht auf dem Server sichern"), all.backup.daily), keep = number(all.backup.keep, {min: 1, max: 60, step: 1});
  return [head(t("Einstellungen"), config ? "" : t("Du kannst die Einstellungen ansehen, aber nicht ändern.")), el("div", {class: "columns"},
    section(t("Allgemein"), "", el("div", {class: "form"}, field(t("Überschrift auf den iPads"), name), field(t("Ansprechpartner"), contact)), () => ({general: {name: name.value, contact: contact.value}})),
    section(t("Zeiten"), "", el("div", {class: "form"}, field(t("Automatisch aus nach Minuten"), offMinutes, t("0: nie")), field(t("Vorher warnen (Minuten)"), warn), field(t("Überblendung bei Szenen (Sekunden)"), sceneFade), field(t("Überblendung beim Ausschalten (Sekunden)"), offFade)), () => ({autoOff: {minutes: numeric(offMinutes) ?? 0, warn: numeric(warn) ?? 0}, fades: {scene: numeric(sceneFade) ?? 0, off: numeric(offFade) ?? 0}})),
    section(t("Nach einem Stromausfall"), t("So beginnt der Server, wenn er wieder Strom hat."), el("div", {class: "form"}, field(t("Licht"), start), withScene(start, startScene)), () => ({start: {mode: start.value, scene: startScene.value || null}})),
    section(t("Wenn das Lichtpult die Steuerung zurückgibt"), "", el("div", {class: "form"}, field(t("Licht"), release2), withScene(release2, releaseScene), field(t("Überblendung (Sekunden)"), releaseFade)), () => ({control: {afterRelease: release2.value, releaseScene: releaseScene.value || null, releaseFade: numeric(releaseFade) ?? 0}})),
    section(t("Wenn das Lichtpult ausfällt"), t("Gilt bei Absturz, Strom- oder Netzausfall am FOH."), el("div", {class: "form"}, field(t("Licht"), fallback), withScene(fallback, fallbackScene), field(t("Überblendung (Sekunden)"), fallbackFade), field(t("Ausfall nach Sekunden ohne Lebenszeichen"), beat), field(t("iPads, während das Lichtpult steuert"), during), field(t("sACN-Priorität des Lichtpults"), fohPriority)), () => ({control: {fohPriority: numeric(fohPriority) ?? 110, fallback: fallback.value, fallbackScene: fallbackScene.value || null, fallbackFade: numeric(fallbackFade) ?? 0, heartbeatTimeout: numeric(beat) ?? 4, panelsDuringFoh: during.value}})),
    section(t("Geschützte DMX-Ausgänge"), t("Sicherheits- und Notbeleuchtung gehört nicht in diese Steuerung. Trage hier Ausgänge ein, die niemals benutzt werden dürfen."), [guardList, el("div", {class: "form"}, guardName, guardProtocol, guardHost, guardAddress), el("div", {class: "actions start"}, button(t("Zur Liste hinzufügen"), {symbol: "plus", disabled: !admin, onclick: () => { if (numeric(guardAddress) === null) return toast(t("Trage die Universumsnummer ein."), "error"); guarded.push({protocol: guardProtocol.value, host: guardHost.value.trim(), address: numeric(guardAddress), name: guardName.value.trim()}); guardName.value = guardHost.value = guardAddress.value = ""; drawGuard(); }}))], () => ({output: {protected: guarded}}), admin),
    section(t("Netzwerk"), t("Unter diesem Namen finden iPads den Server: https://{0}.local. Nach einer Änderung müssen iPads neu verbunden werden.", all.network.name), el("div", {class: "form"}, field(t("Name im Netzwerk"), net), field(t("Zeitzone"), zone), field(t("Webseiten, die mit einem Token steuern dürfen"), origins, t("Für /licht und /admin-licht auf Neocities; mehrere mit Komma"))), () => ({network: {name: net.value.trim().toLowerCase(), allowedOrigins: origins.value.split(",").map(item => item.trim().replace(/\/$/, "")).filter(Boolean)}, time: {zone: zone.value.trim()}}), admin),
    section(t("Sicherung"), "", [el("div", {class: "form"}, field(t("Aufbewahren (Anzahl)"), keep)), daily, admin ? el("div", {class: "actions start"}, button(t("Sicherung herunterladen"), {symbol: "download", onclick: backup}), button(t("Datei einspielen"), {symbol: "upload", onclick: restore})) : null, admin && store.backups.backups.length ? el("div", {class: "rows"}, ...store.backups.backups.slice(0, 5).map(item => el("div", {class: "row"}, ...row("save", item.file.replace(".json", ""), `${Math.max(1, Math.round(item.size / 1024))} KB`, button(t("Einspielen"), {onclick: async () => { if (await ask(t("Diese Sicherung einspielen?"), t("Alles wird auf diesen Stand gesetzt. Der jetzige Stand wird vorher gesichert, der Server startet neu."), t("Einspielen"), {danger: true})) await restarted(() => api("POST", "/restore", {file: item.file})); }}))))) : null], () => ({backup: {daily: daily.box.checked, keep: numeric(keep) ?? 14}})))];
}
function backup() { const password = input("", {type: "password", autocomplete: "new-password", minlength: 8, required: true}); editor(t("Sicherung herunterladen"), [el("p", {class: "hint"}, t("Die Datei enthält alle Einstellungen und Zugänge. Sie wird mit diesem Passwort verschlüsselt. Ohne das Passwort ist sie wertlos.")), field(t("Passwort für die Datei"), password)], async () => { const data = await api("POST", "/backup", {password: password.value}), url = URL.createObjectURL(new Blob([JSON.stringify(data)], {type: "application/json"})); el("a", {href: url, download: `room-control-${new Date().toISOString().slice(0, 10)}.json`}).click(); setTimeout(() => URL.revokeObjectURL(url), 10000); return true; }, {yes: t("Herunterladen"), done: t("Sicherung erstellt")}); }
function restore() { const file = el("input", {type: "file", accept: ".json,application/json", required: true}), password = input("", {type: "password", autocomplete: "off"}); editor(t("Sicherung einspielen"), [el("p", {class: "hint"}, t("Alles wird auf diesen Stand gesetzt. Der jetzige Stand wird vorher gesichert, der Server startet neu.")), field(t("Datei"), file), field(t("Passwort der Datei"), password)], async () => { let data; try { data = JSON.parse(await file.files[0].text()); } catch { throw Error(t("Das ist keine Sicherung von Room Control.")); } const answer = await api("POST", "/restore", {backup: data, password: password.value}); setTimeout(waiting, 100); return answer; }, {yes: t("Einspielen"), done: t("Der Server startet neu")}); }
async function restarted(work) { if (await run(work, t("Der Server startet neu"))) waiting(); }
async function waiting() { live?.close(); for (let count = 0; count < 40; count += 1) { await new Promise(resolve => setTimeout(resolve, 1500)); try { await api("GET", "/ping"); return void begin(); } catch { /* still starting */ } } location.reload(); }
void begin();
