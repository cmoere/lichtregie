// Page „Room Control“: connection of this desk to the room server that keeps the hall light usable without this computer.
import {ask} from "./ask-dialog.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {el, named} from "./lightkey-ui.mjs";

const button = (text, action, icon, className = "") => {
  const node = el("button", text, className); node.type = "button";
  if (icon) { node.textContent = ""; attachIcon(node, icon); node.append(el("span", text)); }
  node.addEventListener("click", action); return node;
};
const field = (label, input, hint = "") => { const node = el("label", "", "rc-field"); node.append(el("span", label), input); if (hint) node.append(el("small", hint)); return node; };
const input = options => Object.assign(document.createElement("input"), {autocomplete: "off", spellcheck: false, ...options});
const sentence = (text, ...values) => localize(text).replace(/\{(\d)\}/g, (_, index) => values[index]);

/**
 * request: app server; outputs(): network outputs of the project in use; take(frames)/giveBack(): switch of the DMX output;
 * scenes(): plain scenes of the desk; project(): name, fixtures and profiles.
 */
export function mountRoomControl(node, {request, outputs, scenes, project, take, giveBack, status, busy, openLink, openHelp, changed = () => {}}) {
  let link = {configured: false, online: false, owns: false, outputs: []}, found = null, searching = false, chosen = null, working = "", problem = "", qr = "", shown = false, signature = "", result = "";
  const send = (action, data = {}) => request("/room-control", {action, ...data});
  async function run(name, work) {
    if (working) return;
    working = name; problem = ""; render();
    try { return await work(); } catch (error) { problem = error.message; } finally { working = ""; render(); }
  }
  function accept(next) {
    const before = link; link = next;
    if (before.owns !== link.owns || before.online !== link.online || before.configured !== link.configured || before.bypass !== link.bypass || before.lost !== link.lost) changed(before, link);
    if (shown) render();
  }
  async function poll() { try { accept(await send("status")); } catch { /* the app server restarts */ } }
  async function search() { searching = true; render(); try { found = await send("discover"); } catch (error) { problem = error.message; found = []; } finally { searching = false; render(); } }
  const pick = (address, resolve = null) => run("inspect", async () => { chosen = {...await send("inspect", {address, resolve}), resolve, address}; });
  const pair = code => run("pair", async () => { accept(await send("pair", {address: chosen.address, resolve: chosen.resolve, fingerprint: chosen.fingerprint, code})); chosen = null; qr = ""; status("Room Control verbunden"); });
  const covered = () => outputs().filter(item => link.outputs.some(other => other.protocol === item.kind && other.address === item.address && (other.mode === "multicast" || item.multicast === true || other.host === item.host)));

  async function acquire() {
    let force = false;
    if (link.state?.control.owner === "foh" && !link.owns) {
      if (!await ask(sentence("„{0}“ steuert gerade das Licht. Trotzdem übernehmen?", link.state.control.holder?.name ?? "PGB Light"), "Übernehmen")) return;
      force = true;
    }
    await run("take", async () => {
      const wanted = outputs();
      if (!wanted.length) throw Error(localize("Dieses Projekt hat keinen Netzwerk-DMX-Ausgang. Richte ihn unter „DMX-Ausgabe“ ein."));
      const {frames} = await send("acquire", {outputs: wanted.map(({id, kind, host, address, multicast}) => ({universe: id, kind, host, address, multicast})), force});
      await poll();
      try { await take(new Map(Object.entries(frames).map(([id, levels]) => [Number(id), levels]))); }
      catch (error) { await send("release"); await poll(); throw error; }
      await poll();
    });
  }
  const release = () => run("release", async () => { await giveBack(); await send("release"); await poll(); status("Raumsteuerung hat das Licht wieder"); });
  async function transfer() {
    const list = scenes(), {name, fixtures, profiles} = project();
    if (!fixtures.length) return void (problem = "In diesem Projekt gibt es noch keine Geräte.", render());
    const dialog = document.createElement("dialog"), form = document.createElement("form"), boxes = [];
    dialog.className = "rc-dialog"; form.method = "dialog";
    form.append(el("h2", "Szenen übertragen"), el("p", "Übertragen werden alle Geräte und das Licht der gewählten Szenen. Namen, Reihenfolge und Freigaben am Raumserver bleiben. Szenen mit Effekten fehlen hier."));
    const box = el("div", "", "rc-picks");
    for (const scene of list) { const line = el("label", "", "rc-pick"), check = input({type: "checkbox", checked: false}); line.append(check, named("span", scene.name)); boxes.push([scene, check]); box.append(line); }
    const actions = el("div", "", "rc-actions"), every = button("Alle auswählen", () => { const on = boxes.some(([, check]) => !check.checked); for (const [, check] of boxes) check.checked = on; }), cancel = button("Abbrechen", () => dialog.close()), go = el("button", "Übertragen", "rc-primary"); go.value = "yes";
    actions.append(...(list.length > 1 ? [every] : []), cancel, go); form.append(box, actions); dialog.append(form); node.append(dialog);
    dialog.addEventListener("close", () => { const yes = dialog.returnValue === "yes", picked = boxes.filter(([, check]) => check.checked).map(([scene]) => scene); dialog.remove(); if (yes) void push(picked); });
    dialog.showModal();
    const push = picked => run("send", async () => {
      const universes = outputs().map(({id, name: label, kind, host, address, multicast}) => ({id, name: label, protocol: kind, host, address, mode: multicast ? "multicast" : "unicast"}));
      const answer = await send("import", {data: {project: name || "PGB Light", universes, profiles, fixtures, scenes: picked.map(scene => ({key: scene.cue, name: scene.name, color: scene.tile?.color ?? null, fade: scene.fade, looks: Object.fromEntries(fixtures.map((fixture, index) => [fixture.id, scene.lights[index]]).filter(([, light]) => light))}))}});
      const skipped = answer.fixtures.skipped;
      result = `${sentence("{0} Szenen und {1} Geräte übertragen.", answer.scenes.added + answer.scenes.updated, answer.fixtures.added + answer.fixtures.updated)}${skipped.length ? ` ${localize("Nicht übernommen:")} ${skipped.slice(0, 6).map(item => `${item.name} (${localize(item.reason)})`).join(", ")}` : ""}`;
      status(result);
    });
  }
  const note = (text, level = "info", ...extra) => { const line = el("div", "", "rc-note"); line.dataset.level = level; const copy = named("p", localize(text)); line.append(copy, ...extra); if (level === "error") line.setAttribute("role", "alert"); return line; };

  function connectPage() {
    const page = el("div", "", "rc-stack"), intro = el("section", "", "rc-card");
    intro.append(el("h3", "Licht im Saal ohne diesen Computer"), el("p", "Ein kleiner Server im Technikraum (zum Beispiel ein Raspberry Pi) schaltet das Saallicht über ein fest montiertes iPad. Er braucht diesen Computer dafür nicht. Hier verbindest du PGB Light mit ihm und übernimmst bei Veranstaltungen die Steuerung."));
    if (openHelp) intro.append(button("Anleitung öffnen", openHelp, "book"));
    page.append(intro);
    const card = el("section", "", "rc-card");
    if (!chosen) {
      card.append(el("h3", "Raumserver finden"));
      const list = el("div", "", "rc-list");
      for (const item of found ?? []) { const row = button("", () => void pick(item.address, item.addresses[0]), "", "rc-row"); row.append(named("b", item.name), named("small", `${item.address}${item.addresses.length ? ` · ${item.addresses.join(", ")}` : ""}`)); list.append(row); }
      if (searching) list.append(el("p", "Das Netzwerk wird durchsucht …", "rc-hint")); else if (found && !found.length) list.append(el("p", "Kein Raumserver gefunden. Ist er eingeschaltet und im selben Netzwerk?", "rc-hint"));
      const address = input({placeholder: "licht.local"}), form = document.createElement("form"); form.className = "rc-line";
      form.addEventListener("submit", event => { event.preventDefault(); void pick(address.value || "licht.local"); });
      const go = el("button", working === "inspect" ? "Einen Moment …" : "Weiter"); go.disabled = Boolean(working);
      form.append(field("Oder Adresse eingeben", address), go);
      card.append(list, button("Noch einmal suchen", () => void search(), "refresh"), form);
    } else {
      card.append(el("h3", "Verbinden"), named("p", `${chosen.name} · ${chosen.origin.replace("https://", "")}`));
      const code = input({placeholder: "0000 0000", inputMode: "numeric", maxLength: 9}), form = document.createElement("form"); form.className = "rc-line"; code.setAttribute("aria-label", localize("Code"));
      form.addEventListener("submit", event => { event.preventDefault(); void pair(code.value); });
      const go = el("button", working === "pair" ? "Einen Moment …" : "Verbinden", "rc-primary"); go.disabled = Boolean(working);
      form.append(field("Code", code, "In der Verwaltung des Raumservers: iPads → PGB Light verbinden"), go);
      const print = el("p", "", "rc-hint"); print.append(el("span", "Fingerabdruck, muss mit der Verwaltung übereinstimmen:"), " ", named("code", chosen.fingerprint.slice(0, 23)));
      card.append(form, print, button("Anderen Server wählen", () => { chosen = null; render(); }), button("Verwaltung öffnen", () => openLink(`${chosen.origin}/admin`), "external"));
      queueMicrotask(() => code.focus());
    }
    page.append(card); return page;
  }
  function connectedPage() {
    const page = el("div", "", "rc-stack"), state = link.state, foh = state?.control.owner === "foh", mine = link.owns, head = el("section", "", "rc-card rc-head"), dot = el("span", "", "rc-dot"), text = el("div");
    dot.dataset.on = String(link.online); text.append(named("b", link.name || "Room Control"), named("small", `${link.origin.replace("https://", "")} · ${localize(link.online ? "Verbindung steht" : link.waiting ? "Verbindung wird aufgebaut …" : "Nicht erreichbar")}`)); head.append(dot, text, button("Verwaltung öffnen", () => openLink(`${link.origin}/admin`), "external"));
    page.append(head);
    if (link.lost) page.append(note(link.lost, "error"));
    if (link.problem) page.append(note(link.problem, "error"));
    const control = el("section", "", "rc-card");
    control.append(el("h3", "Wer steuert das Licht?"), named("p", mine ? localize("Dieses Lichtpult (FOH)") : link.bypass ? localize("Dieses Lichtpult, ohne den Raumserver") : !link.online ? localize("Unbekannt, solange der Raumserver nicht erreichbar ist") : foh ? sentence("Ein anderes Lichtpult: {0}", state.control.holder?.name ?? "?") : localize("Raumsteuerung (iPad und Zeitpläne)"), "rc-big"));
    if (link.online && !mine && !foh) control.append(named("p", state?.held ? localize("Das letzte Bild des Lichtpults wird gehalten.") : state?.on ? `${localize("Aktive Szene")}: ${state.scene?.name ?? localize("Einzelne Bereiche")} · ${Math.round(state.brightness)} %` : localize("Das Licht ist aus."), "rc-hint"));
    const fits = covered(), actions = el("div", "", "rc-actions start");
    if (mine) actions.append(button(working === "release" ? "Einen Moment …" : "Steuerung zurückgeben", () => void release(), "undo", "rc-primary"));
    else if (link.online) actions.append(button(working === "take" ? "Einen Moment …" : "Steuerung übernehmen", () => void acquire(), "faders", "rc-primary"));
    else if (!link.bypass && !link.waiting) actions.append(button("Ohne Raumserver senden", async () => { if (await ask("Läuft der Raumserver doch, senden zwei Geräte gleichzeitig und das Licht kann flackern. Trotzdem ohne ihn senden?", "Ohne Raumserver senden")) await run("offline", async () => accept(await send("offline"))); }, "alert"));
    for (const item of actions.children) item.disabled = Boolean(working) || busy();
    control.append(actions);
    if (mine) control.append(el("p", "Die iPads sind gesperrt oder eingeschränkt. Beendest du PGB Light, übernimmt der Raumserver mit dem letzten Bild.", "rc-hint"));
    else if (link.online && !outputs().length) control.append(note("Dieses Projekt hat keinen Netzwerk-DMX-Ausgang. Richte ihn unter „DMX-Ausgabe“ ein.", "warning"));
    else if (link.online && !fits.length) control.append(note(sentence("Die DMX-Ausgänge passen nicht zusammen. Am Raumserver: {0}. In diesem Projekt: {1}.", link.outputs.map(item => `${item.protocol} ${item.host || "Multicast"} · ${item.address}`).join(", ") || "–", outputs().map(item => `${item.kind} ${item.host} · ${item.address}`).join(", ")), "warning"));
    else if (link.online) control.append(el("p", "Das Bild der Raumsteuerung bleibt stehen, bis du am Pult etwas einschaltest. Dann blendet es über.", "rc-hint"));
    page.append(control);
    if (link.online) {
      const pads = el("section", "", "rc-card"), locked = Boolean(state?.lock.all);
      pads.append(el("h3", "iPads"), named("p", localize(locked ? "Die Bedienung ist gesperrt." : foh ? "Während das Lichtpult steuert, sind die iPads eingeschränkt." : "Die Bedienung ist frei.")));
      const line = el("div", "", "rc-actions start"); line.append(button(locked ? "iPads freigeben" : "iPads sperren", () => void run("lock", async () => { await send("lock", {on: !locked}); await poll(); }), locked ? "unlock" : "lock"), button("QR-Code für ein iPad", () => void run("qr", async () => { qr = qr ? "" : (await send("qr")).qr; }), "qr"), button("iPads verwalten", () => openLink("https://pgbielefeld.neocities.org/admin-licht"), "external"), button("iPad-Seite ansehen", () => openLink("https://pgbielefeld.neocities.org/licht"), "external")); pads.append(line);
      if (qr) { const figure = el("figure", "", "rc-qr"), image = new Image(240, 240); image.src = qr; image.alt = localize("QR-Code für ein iPad"); figure.append(image, el("figcaption", "Mit der Kamera des iPads scannen. Der Code zum Verbinden steht in der Verwaltung unter „iPads“.")); pads.append(figure); }
      const share = el("section", "", "rc-card"); share.append(el("h3", "Szenen"), el("p", "Überträgt Szenen und Geräte aus diesem Projekt auf den Raumserver, damit sie ohne diesen Computer laufen.")); const send2 = el("div", "", "rc-actions start"); send2.append(button(working === "send" ? "Wird übertragen …" : "Szenen übertragen", () => void transfer(), "upload")); share.append(send2); if (result) share.append(note(result));
      const both = el("div", "", "rc-columns"); both.append(pads, share); page.append(both);
    }
    const end = el("div", "", "rc-actions start");
    end.append(button("Verbindung entfernen", async () => { if (mine) return void (problem = "Gib zuerst die Steuerung zurück.", render()); if (await ask("Verbindung zum Raumserver entfernen? Der Raumserver und die iPads arbeiten weiter.", "Entfernen")) await run("forget", async () => { accept(await send("forget")); found = null; void search(); }); }, "close"));
    if (openHelp) end.append(button("Anleitung öffnen", openHelp, "book"));
    page.append(end); return page;
  }
  function render() {
    if (!shown || node.querySelector("dialog[open]")) return;
    const next = JSON.stringify([link, found, searching, chosen, working, problem, qr, result, outputs(), busy()], (key, value) => ["time", "lastBeat", "changed"].includes(key) ? undefined : value);
    // Typing in a field must not be interrupted by a repeated status.
    if (next === signature) return;
    const typed = [...node.querySelectorAll("input:not([type=checkbox])")].map(item => [item.placeholder, item.value]), focused = node.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
    signature = next;
    node.replaceChildren(...(problem ? [note(problem, "error")] : []), link.configured ? connectedPage() : connectPage());
    [...node.querySelectorAll("input:not([type=checkbox])")].forEach((item, index) => { if (typed[index]?.[0] === item.placeholder) item.value = typed[index][1]; if (focused && !index) item.focus(); });
  }
  setInterval(() => { if (link.configured || shown) void poll(); }, 1000);
  void poll();
  return {
    poll, render,
    get link() { return link; },
    show(visible) { shown = visible; if (!visible) return; signature = ""; render(); void poll().then(() => { if (!link.configured && !found && !searching) void search(); }); },
    /** This output belongs to the room server right now and must not be opened here. */
    blocks: item => link.configured && !link.owns && !link.bypass && link.outputs.some(other => other.protocol === item.kind && other.address === item.address && (other.mode === "multicast" || item.multicast === true || other.host === item.host))
  };
}
