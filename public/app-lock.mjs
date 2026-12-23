import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";

/* Lock for PGB Light with its own password, like Lightkey.
   "live": only live operation (Live, Lightkey, emergency, help, Stream Deck) stays open.
   "full": a lock screen covers everything until the password is entered. */

export const liveViews = new Set(["live", "lightkey", "incident", "help", "safety-guide", "ambient"]);
export const liveRoutes = new Set(["live", "lightkey", "incident", "help", "safety-guide", "ambient"]);

export function mountAppLock({root, request, toolbar, settingsHost, onChange, status, onEmergency}) {
  let state = {configured: false, locked: false, mode: "live", onStart: false};
  const el = (tag, text = "", className = "") => {
    const node = document.createElement(tag);
    if (text) node.textContent = localize(text);
    if (className) node.className = className;
    return node;
  };
  const input = (type, label, autocomplete) => {
    const wrap = el("label", "", "pgb-lock-field");
    const control = Object.assign(document.createElement("input"), {type, autocomplete});
    control.setAttribute("aria-label", localize(label));
    wrap.append(el("span", label), control);
    return {wrap, control};
  };
  const call = body => request("/app-lock", body);

  // Toolbar button
  const lockButton = el("button", "", "pgb-icon-button pgb-lock-button");
  lockButton.type = "button";
  attachIcon(lockButton, "lock");
  lockButton.addEventListener("click", () => lockNow());
  toolbar?.prepend(lockButton);

  // Lock screen (full) and banner (live)
  const screen = el("div", "", "pgb-lock-screen");
  screen.hidden = true;
  screen.setAttribute("role", "dialog");
  screen.setAttribute("aria-modal", "true");
  screen.setAttribute("aria-labelledby", "pgb-lock-title");
  const banner = el("div", "", "pgb-lock-banner");
  banner.hidden = true;
  root.append(screen, banner);

  function unlockForm({compact = false} = {}) {
    const form = el("form", "", compact ? "pgb-lock-form pgb-lock-compact" : "pgb-lock-form");
    const password = input("password", "Passwort", "current-password");
    const message = el("p", "", "pgb-lock-message");
    message.setAttribute("role", "status");
    const submit = el("button", "Entsperren", "pgb-lock-primary");
    submit.type = "submit";
    attachIcon(submit, "unlock");
    form.append(password.wrap, submit, message);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      submit.disabled = true;
      message.textContent = "";
      try {
        await apply(await call({action: "unlock", password: password.control.value}));
        password.control.value = "";
        status("PGB Light entsperrt.");
      } catch (error) {
        message.textContent = error.message;
        password.control.select();
      } finally { submit.disabled = false; }
    });
    if (!compact) {
      const forgot = el("button", "Passwort vergessen?", "pgb-lock-link");
      forgot.type = "button";
      const recovery = el("form", "", "pgb-lock-recovery");
      recovery.hidden = true;
      const user = input("text", "Benutzername (Inventar-Administrator)", "username");
      const secret = input("password", "Passwort des Administrators", "current-password");
      const go = el("button", "Sperre aufheben");
      go.type = "submit";
      const info = el("p", "", "pgb-lock-message");
      info.setAttribute("role", "status");
      recovery.append(el("p", "Ein Administrator des Inventars kann die Sperre aufheben. Danach ist kein Sperr-Passwort mehr gesetzt.", "pgb-lock-hint"), user.wrap, secret.wrap, go, info);
      forgot.addEventListener("click", () => { recovery.hidden = !recovery.hidden; if (!recovery.hidden) user.control.focus(); });
      recovery.addEventListener("submit", async event => {
        event.preventDefault();
        go.disabled = true;
        try {
          await apply(await call({action: "recover", username: user.control.value, password: secret.control.value}));
          status("Sperre durch Administrator aufgehoben. Lege in den Einstellungen ein neues Passwort fest.", "warning");
        } catch (error) { info.textContent = error.message; }
        finally { go.disabled = false; secret.control.value = ""; }
      });
      const wrap = el("div");
      wrap.append(form, forgot, recovery);
      return wrap;
    }
    return form;
  }

  function renderScreen() {
    const card = el("div", "", "pgb-lock-card");
    const symbol = el("span", "", "pgb-lock-symbol");
    attachIcon(symbol, "lock");
    const title = el("h2", "PGB Light ist gesperrt");
    title.id = "pgb-lock-title";
    card.append(symbol, title, el("p", "Gib das Passwort der Sperre ein, um PGB Light zu bedienen.", "pgb-lock-hint"), unlockForm());
    if (onEmergency) {
      const emergency = el("button", "Notfall: DMX-Signal halten", "pgb-lock-emergency");
      emergency.type = "button";
      attachIcon(emergency, "siren");
      emergency.addEventListener("click", () => onEmergency());
      card.append(emergency);
    }
    screen.replaceChildren(card);
    queueMicrotask(() => screen.querySelector("input[type=password]")?.focus());
  }

  function renderBanner() {
    const text = el("span", "Gesperrt – nur Live-Bedienung");
    attachIcon(text, "lock");
    const open = el("button", "Entsperren");
    open.type = "button";
    const popover = el("div", "", "pgb-lock-popover");
    popover.hidden = true;
    popover.append(unlockForm({compact: true}));
    open.addEventListener("click", () => { popover.hidden = !popover.hidden; if (!popover.hidden) popover.querySelector("input")?.focus(); });
    banner.replaceChildren(text, open, popover);
  }

  // Settings section
  const section = el("section", "", "lp-setting pgb-lock-settings");
  settingsHost?.append(section);
  function renderSettings() {
    if (!section.isConnected) return;
    section.replaceChildren();
    const head = el("h3", "Sperre mit Passwort");
    section.append(head, el("p", state.configured
      ? "PGB Light lässt sich sperren und nur mit dem Passwort wieder entsperren – wie bei Lightkey."
      : "Lege ein eigenes Passwort fest. Danach kannst du PGB Light über das Schloss oben rechts sperren.", "pgb-lock-hint"));
    const form = el("form", "", "pgb-lock-config");
    const current = input("password", "Aktuelles Passwort", "current-password");
    const next = input("password", state.configured ? "Neues Passwort (leer = unverändert)" : "Passwort", "new-password");
    const repeat = input("password", "Passwort wiederholen", "new-password");
    const mode = el("label", "", "pgb-lock-field");
    const select = document.createElement("select");
    select.add(new Option(localize("Nur Live-Bedienung erlauben"), "live"));
    select.add(new Option(localize("Alles sperren (Sperrbildschirm)"), "full"));
    select.value = state.mode;
    mode.append(el("span", "Beim Sperren"), select);
    const start = el("label", "", "pgb-lock-check");
    const onStart = Object.assign(document.createElement("input"), {type: "checkbox", checked: state.onStart});
    start.append(onStart, el("span", "Beim Start gesperrt öffnen"));
    const save = el("button", state.configured ? "Einstellungen speichern" : "Passwort festlegen", "pgb-lock-primary");
    save.type = "submit";
    const message = el("p", "", "pgb-lock-message");
    message.setAttribute("role", "status");
    if (state.configured) form.append(current.wrap);
    form.append(next.wrap, repeat.wrap, mode, start, save, message);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      message.textContent = "";
      if (next.control.value !== repeat.control.value) { message.textContent = localize("Die Passwörter stimmen nicht überein."); return; }
      if (!state.configured && !next.control.value) { message.textContent = localize("Lege ein Passwort fest."); return; }
      try {
        await apply(await call({action: "configure", current: current.control.value, password: next.control.value, mode: select.value, onStart: onStart.checked}));
        status(localize("Sperre gespeichert."));
      } catch (error) { message.textContent = error.message; }
    });
    section.append(form);
    if (state.configured) {
      const actions = el("div", "", "pgb-lock-actions");
      const lock = el("button", "Jetzt sperren");
      lock.type = "button";
      attachIcon(lock, "lock");
      lock.addEventListener("click", () => lockNow());
      const remove = el("button", "Sperre entfernen");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!current.control.value) { message.textContent = localize("Gib zum Entfernen das aktuelle Passwort ein."); current.control.focus(); return; }
        if (!await ask(localize("Sperre und Passwort entfernen?"))) return;
        try { await apply(await call({action: "remove", current: current.control.value})); status(localize("Sperre entfernt.")); }
        catch (error) { message.textContent = error.message; }
      });
      actions.append(lock, remove);
      section.append(actions);
    }
  }

  async function lockNow() {
    if (!state.configured) {
      status("Lege zuerst unter Einstellungen → Sperre mit Passwort ein Passwort fest.", "warning");
      onChange?.({...state, openSettings: true});
      return;
    }
    try { await apply(await call({action: "lock"})); }
    catch (error) { status(error.message, "error"); }
  }

  async function apply(next) {
    const changed = next.locked !== state.locked || next.mode !== state.mode;
    state = next;
    const mode = state.locked ? state.mode : "off";
    root.dataset.appLock = mode;
    lockButton.setAttribute("aria-pressed", String(state.locked));
    lockButton.title = localize(state.locked ? "PGB Light ist gesperrt" : state.configured ? "PGB Light sperren" : "Sperre einrichten");
    lockButton.setAttribute("aria-label", lockButton.title);
    attachIcon(lockButton, state.locked ? "lock" : "unlock");
    screen.hidden = mode !== "full";
    banner.hidden = mode !== "live";
    if (mode === "full") renderScreen(); else screen.replaceChildren();
    if (mode === "live") renderBanner(); else banner.replaceChildren();
    renderSettings();
    if (changed) onChange?.(state);
  }

  const ready = call({action: "status"}).then(apply).catch(() => apply(state));
  return {
    ready,
    lock: lockNow,
    get mode() { return state.locked ? state.mode : "off"; },
    get locked() { return state.locked; },
    get configured() { return state.configured; },
    refresh: renderSettings
  };
}
