// LUMI: one panel for questions, help with faults and commands in plain language. Every command ends in a proposal
// with a preview; the person takes it over, and one click takes it back. Nothing in here switches light on or off.
import {localize, uiLanguage} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {drawOutline} from "./model-outline.mjs";
import {normalizeRoom, objectKinds, objectMeters, roomBodies} from "./room-model.mjs";
import {sampleEffect} from "./desk-effects.mjs";
import {effectChoices, effectColorCount, effectFeature} from "./lightkey-effects.mjs";
import {mountLumiSpace} from "./lumi-space.mjs";
import {mountLumiWork,evidenceCard} from "./lumi-work-view.mjs";
import {addPrepared,preparation,contextualFixture} from "./lumi-work.mjs";
import {orderDraftText} from "./service-order.mjs";
import {photoActions} from "./lumi-photo.mjs";
import {fileData, imagePicker, jpegData, pictureOf, readPhotoText} from "./ai-tools.mjs";
import {ableTo, buildEffect, effectPreset, lookPreset} from "./ai-effect.mjs";
import {isDiagnosis,lightDiagnostic,comparisonQuery,compareScenes,transitionQuery,inspectTransition} from "./lumi-diagnosis.mjs";
import {faultSteps, symptomIds, symptomNames} from "./ai-faults.mjs";
import {changeWords, planLook, toHex} from "./ai-look.mjs";
import {cueNames, fixtureGroups, fixtureNames, mergeAiNames, schemes} from "./ai-names.mjs";
import {planPlace} from "./ai-place.mjs";
import {addressText, chooseCue, factsText, isQuestion} from "./ai-project.mjs";
import {fromPicture, layStage, readStage} from "./ai-stage.mjs";
import {corrected, understand} from "./ai-understand.mjs";
import {suggestions} from "./ai-suggest.mjs";
import {greeting} from "./start-season.mjs";
import {inWords, manualHits} from "./ai-say.mjs";
import {aboutDocument, documentTypes, imageTypes, isDocument, isImage, overview, passagesFor, passagesOf} from "./ai-document.mjs";
import {plainText, richText} from "./ai-text.mjs";
import {browserSearch, maybeRequest, searchWords, webRequest, webWish} from "./ai-web.mjs";
import {canPan, plain, typeName, typesIn} from "./ai-words.mjs";

const el = (tag, text = "", className = "") => { const node = document.createElement(tag); if (text) node.textContent = text; if (className) node.className = className; return node; };
/** Names and finished sentences: never translated a second time. */
const raw = (tag, text, className = "") => { const node = el(tag, text, className); node.dataset.localized = ""; return node; };
const said = (tag, text, className = "") => raw(tag, inWords(text), className);
const button = (label, run, className = "", icon = null) => { const node = el("button", icon ? "" : label, className); node.type = "button"; if (icon) { attachIcon(node, icon); if (!/\bis-icon\b/.test(className)) node.append(el("span", label)); else { node.setAttribute("aria-label", label); node.title = label; } } node.addEventListener("click", run); return node; };
/** Leads out of the conversation, to the manual or a place in the program: an arrow in front says so. */
const link = (label, run, isName = false) => { const node = button("", run, "is-link"), text = isName ? raw("span", label) : el("span", label); attachIcon(node, "arrowOut"); node.append(text); return node; };
const select = (entries, value, label, onChange) => { const node = document.createElement("select"); node.setAttribute("aria-label", localize(label)); for (const [id, text, name] of entries) node.append(new Option(name ? text : localize(text), id, false, String(id) === String(value))); node.dataset.localized = ""; node.addEventListener("change", () => onChange(node.value)); return node; };
const svg = (parent, tag, attributes) => { const node = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value); parent.append(node); return node; };
const shown = 6;

/** Plan as a small picture: what is there stays pale, what is new or moved stands out. news: overlay items; moves: [{cx, cy, from?}]. */
function miniPlan(facts, {news = [], moves = []} = {}) {
  const room = normalizeRoom(facts.room), node = document.createElementNS("http://www.w3.org/2000/svg", "svg"), pad = .15;
  node.setAttribute("viewBox", `${-pad} ${-pad} ${room.width + 2 * pad} ${room.depth + 2 * pad}`);
  node.setAttribute("class", "pgb-helper-plan");
  node.setAttribute("role", "img");
  node.setAttribute("aria-label", localize("Vorschau im Plan"));
  svg(node, "rect", {x: 0, y: 0, width: room.width, height: room.depth, class: "room"});
  const draw = (item, className) => {
    const m = objectMeters(item, room), group = svg(node, "g", {transform: `translate(${m.cx} ${m.cy}) rotate(${m.rotation || 0})`, class: className}), body = objectKinds[item.kind].model ?? roomBodies[item.kind];
    if (body) drawOutline(svg, group, body, "top", m.w, m.d); else svg(group, "rect", {x: -m.w / 2, y: -m.d / 2, width: m.w, height: m.d});
  };
  for (const item of facts.project.overlays ?? []) if (objectKinds[item.kind]) draw(item, "is-there");
  for (const item of news) draw(item, "is-new");
  const moved = new Set(moves.map(({key}) => key));
  for (const fixture of facts.fixtures) if (!moved.has(`f:${fixture.id}`)) svg(node, "circle", {cx: fixture.x / 100 * room.width, cy: fixture.y / 100 * room.depth, r: .12, class: "lamp"});
  for (const move of moves) svg(node, "circle", {cx: move.cx, cy: move.cy, r: .17, class: "lamp is-new"});
  return node;
}

/**
 * host: {facts(), allowed() (throws), desk: {program, lookOf, activeIds, replaceProgram, addPresetCue, openPreset, openCue, selectFixtures}, apply(kind, run) → {same(), undo()},
 *   placeItems(plan), addObjects(items), rename(list), group(list), renameCues(list), addDevices(options), reference(type), open(target), now(fixtureId),
 *   openScene(text), openCheck(), openHelp(chapter), openSettings(), openDevicePhoto(), openLibrary(), openProfile({files, text, manufacturer, model}), profiles(), request(name, body, {signal, onText}), learning, cloud() → name of the organisation what is learned is shared with or "", userName(), projectId(), live(), vision() → Promise<{supported, installed}>, aiReady() → Promise<boolean>, assertIdle()}
 */
export function createAiHelper(root, host) {
  const panel = el("aside", "", "pgb-helper"), feed = el("div", "", "pgb-helper-feed"), form = el("form", "", "pgb-helper-form"), input = document.createElement("textarea"), send = button("Senden", () => {}, "lk-primary is-icon", "send");
  panel.hidden = true;
  panel.setAttribute("aria-label", "LUMI");
  const head = el("header"), title = el("h2", "LUMI");
  const close = button("Schließen", () => hide(), "is-icon", "close"), clear = button("Neu beginnen", () => { reset(); input.focus(); }, "is-icon", "refresh");
  attachIcon(title, "bot");
  head.append(title, clear, close);
  feed.setAttribute("role", "log");
  feed.tabIndex = 0;
  Object.assign(input, {rows: 2, maxLength: 1000, placeholder: localize("Frag LUMI oder beschreibe deine Lichtidee …")});
  input.setAttribute("aria-label", "Nachricht an LUMI");
  send.type = "submit";
  const photo = button("Foto", () => photoStep(), "is-icon", "camera");
  const chooser = Object.assign(document.createElement("input"), {type: "file", multiple: true, hidden: true, accept: `${documentTypes},${imageTypes}`}), attach = button("Datei hinzufügen", () => chooser.click(), "is-icon", "clip"), files = el("div", "", "pgb-helper-files");
  chooser.addEventListener("change", () => { const chosen = [...chooser.files]; chooser.value = ""; void addFiles(chosen); });
  files.hidden = true;
  const halt = button("Antwort beenden", () => stop(), "is-icon pgb-helper-stop", "stop");
  halt.hidden = true;
  form.append(files, input, attach, photo, send, halt, chooser);
  panel.append(head, feed, form, el("p", "KI kann Fehler machen. Prüfe die Inhalte.", "pgb-helper-note"));
  root.append(panel);
  let context = {}, last = null, opener = null, timers = new Set(), run = 0, docs = [], sent = [], job = null, stick = true;
  const {learning} = host, copies = new WeakMap(), gone = () => Object.assign(Error(""), {gone: true});

  /* ---------- feed ---------- */
  // Somebody who scrolled up to read stays there while an answer is written.
  feed.addEventListener("scroll", () => { stick = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60; }, {passive: true});
  const scroll = (always = true) => requestAnimationFrame(() => { if (always || stick) feed.scrollTop = feed.scrollHeight; });
  const bubble = (className = "") => { const node = el("div", "", `pgb-helper-said ${className}`); feed.append(node); while (feed.children.length > 60) feed.firstElementChild.remove(); if (!job && sent.length) requestAnimationFrame(() => { if (!job && sent.length) placeBar(sent.at(-1)); }); scroll(); return node; };
  /** What links in an answer may open: places in the program, and web addresses that did not come from the language model alone. */
  const linksOf = (known = [], sources = []) => ({known, sources, open(url) { const place = /^pgb:([a-z-]+)$/.exec(url)?.[1]; if (!place) host.openUrl(url); else if (place === "help") host.openHelp("start"); else if (place === "settings") host.openSettings(); else if (["live", "build", "patch", "stage", "outputs", "cloud"].includes(place)) host.open({kind: "view", id: place}); }});
  const addresses = text => String(text ?? "").match(/https?:\/\/[^\s<>"“”„]+/g)?.map(url => url.replace(/[.,;:!?)]+$/, "")) ?? [];
  const reply = (text, ...rest) => { const node = bubble(); if (text) node.append(richText(inWords(text), linksOf())); node.append(...rest); scroll(); return node; };
  const chips = entries => {
    const row = el("div", "", "pgb-helper-chips");
    for (const entry of entries) {
      if (entry instanceof Node) { row.append(entry); continue; }
      const [label, action, name, icon] = entry;
      const chip = button(label, action, "", icon);
      if (name) chip.dataset.localized = "";
      row.append(chip);
    }
    return row;
  };
  const fail = error => reply(error.message);
  const guard = action => async () => { try { await action(); } catch (error) { if(!error.gone)fail(error); } };
  const list = (rows, more = shown) => {
    const box = el("ul", "", "pgb-helper-rows");
    const draw = count => {
      box.replaceChildren(...rows.slice(0, count).map(row => {
        const item = el("li"), line = row.open ? button("", () => host.open(row.open)) : el("div");
        if (row.open) attachIcon(line, "arrowOut");
        line.append(raw("b", row.general ? localize(row.label) : row.label), ...(row.detail ? [said("small", row.detail)] : []));
        item.append(line);
        return item;
      }));
      if (rows.length > count) { const item = el("li"); item.append(button(`Alle ${rows.length} zeigen`, () => draw(rows.length), "is-more")); box.append(item); }
    };
    draw(rows.length <= more + 2 ? rows.length : more);
    return box;
  };
  const seen = new Set();
  let greeted = null;
  /** Greets by name and offers other sentences every time; each of them fits the open project. */
  function welcome() {
    const [text, first] = greeting(new Date(), host.userName()), hello = text === "Gute Nacht" ? "Hallo" : text, offers = el("div");
    const draw = () => offers.replaceChildren(chips([[uiLanguage==="en"?"Light check":"Lichtdiagnose",()=>void handle(uiLanguage==="en"?"Light check":"Lichtdiagnose"),true],[uiLanguage==="en"?"Scene comparison":"Szenenvergleich",()=>void handle(uiLanguage==="en"?"Scene comparison":"Szenenvergleich"),true],...suggestions(host.facts(), {language: uiLanguage, seen}).map(sentence => [sentence, () => { void handle(sentence); }, true]), other]));
    const other = button("Andere Vorschläge", draw, "is-quiet", "refresh");
    const box = greeted = bubble("is-welcome");
    box.append(raw("h3", `${localize(hello)}${first ? ` ${first}` : ""}!`), el("p", "Ich bin LUMI, deine Lichtassistenz. Was möchtest du heute machen?"), offers);
    draw();
    scroll();
  }
  function reset() { if (job) drop(); space.reset(); input.value=""; run++; context = {}; last = null; docs = []; sent = []; drawFiles(); for (const timer of timers) clearInterval(timer); timers.clear(); feed.replaceChildren(); welcome(); }

  /* ---------- proposals ---------- */
  /** Card with preview and "Übernehmen"; options.draw(redraw) returns {nodes, disabled}, options.apply() does it and returns what was said afterwards. */
  function proposal(heading, options) {
    const {kind, open = null, after = null} = options;
    const project = host.projectId(), revision = host.version?.(kind);
    const card = bubble("is-card"), body = el("div", "", "pgb-helper-body"), foot = el("footer"), note = el("p", "", "pgb-helper-status");
    note.setAttribute("role", "status");
    const take = button("Übernehmen", () => {
      try {
        host.allowed();
        if (host.projectId()!==project || host.version?.(kind)!==revision) throw Error(localize("Das Projekt hat sich seit der Vorschau geändert. Erstelle den Vorschlag erneut."));
        let done;
        const step = host.apply(kind, () => { done = options.apply(); });
        card.classList.add("is-done", "is-applied");
        for (const control of body.querySelectorAll("button,input,select")) control.disabled = true;
        const back = async () => {
          try {
            host.allowed();
            if (host.projectId()!==project || !step.same()) throw Error(localize("Seit der Übernahme hat sich dieser Bereich geändert. Die neueren Änderungen bleiben erhalten."));
            step.undo();
            card.classList.remove("is-applied");
            foot.replaceChildren(attachIcon(el("span", "Zurückgenommen.", "lumi-action-result"), "undo"));
            if (last?.step === step) last = null;
          } catch (error) { note.textContent = error.message; }
        };
        const undo = button("Rückgängig", back, "", "undo");
        last = {step, back};
        foot.replaceChildren(attachIcon(el("span", "Übernommen.", "is-ok lumi-action-result"), "check"), undo, ...(open || done?.open ? [link("Ansehen", () => host.open(done?.open ?? open))] : []), ...(done?.more ?? []));
        after?.(done);
        scroll();
      } catch (error) { note.textContent = error.message; }
    }, "lk-primary", "check");
    foot.append(take, button("Verwerfen", () => { card.classList.add("is-done"); foot.replaceChildren(el("span", "Verworfen.")); }, "", "close"));
    const redraw = () => { const result = options.draw(redraw); body.replaceChildren(...result.nodes); take.disabled = result.disabled === true; scroll(); };
    card.append(said("h3", heading), ...(options.lead ? [said("p", options.lead)] : []), body, note, foot);
    redraw();
    return {card, redraw};
  }
  const hints = texts => texts.filter(Boolean).map(text => said("p", text, "pgb-helper-hint"));

  function look({change, cue, only, others = []}) {
    const all = [cue, ...others];
    if (!others.length && !only) {
      const plan = planLook(host.desk.program, cue.id, change);
      // Before and after would look the same: ask instead of offering nothing.
      const before = host.desk.lookOf(cue.id), after = host.desk.lookOf(cue.id, plan.program), alike = !change.fade && before.length === after.length && before.every((item, index) => Math.abs(item.level - after[index].level) < .03 && item.color.every((value, at) => Math.abs(value - after[index].color[at]) * Math.max(item.level, .3) < .09));
      if ((!plan.any || alike) && !plan.noColor.length && !plan.sequences) {
        const tone = change.color && !change.color.less ? localize(change.color.name) : null, say = (de, en) => [either(de, en), either(`Mach „${cue.name}“ ${de}`, `Make “${cue.name}” ${en}`)];
        context.cue = cue.id;
        question(`„${cue.name}“ sieht schon so aus. Was möchtest du stattdessen?`, [...(tone ? effectAnswers(`in ${tone}`).slice(0, 3) : []), say("heller", "brighter"), say("dunkler", "darker"), say("wärmer", "warmer")], null, link("Cue zeigen", () => host.open({kind: "cue", id: cue.id})));
        return;
      }
    }
    let current = cue;
    context.cue = cue.id;
    proposal("Lichtstimmung ändern", {lead: `So würde „${cue.name}“ danach aussehen:`, kind: "desk", open: {kind: "cue", id: cue.id},
      /** Always from the desk as it is now: it may have changed since the card was drawn. */
      work() {
        const program = host.desk.program, uuids = only ? new Set(Object.entries(program.fixtures).filter(([, info]) => only.list.some(({id}) => id === info.fixture)).map(([uuid]) => uuid)) : null;
        return planLook(program, current.id, change, {only: uuids});
      }, draw(redraw) {
      const plan = this.work();
      const before = host.desk.lookOf(current.id), after = host.desk.lookOf(current.id, plan.program), swatches = (looks, label) => {
        const row = el("div", "", "pgb-helper-look"), dots = el("span");
        for (const item of looks.slice(0, 24)) { const dot = el("i"); dot.title = `${item.name}: ${Math.round(item.level * 100)} %`; dot.style.setProperty("--light", toHex(item.color)); dot.style.setProperty("--level", String(.12 + .88 * item.level)); dots.append(dot); }
        row.append(el("small", label), dots);
        return row;
      };
      return {disabled: !plan.any, nodes: [
        all.length > 1 ? select(all.map(item => [item.id, `${item.name}${item.page ? ` · ${item.page.name}` : ""}`, true]), current.id, "Cue", value => { current = all.find(({id}) => id === value); context.cue = value; redraw(); }) : raw("b", current.name),
        said("p", `${changeWords(change.color ? {...change, color: {...change.color, name: localize(change.color.name)}} : change).map(word => localize(word)).join(", ")}${only ? ` · ${only.list.length} Geräte` : ""}`), swatches(before, "Vorher"), swatches(after, "Nachher"),
        ...hints([!plan.any && !plan.noColor.length && "Daran ändert sich nichts. Vielleicht sind die Werte schon am Anschlag.", plan.noColor.length && `${plan.noColor.length} Geräte haben keine Farbmischung und behalten ihre Farbe.`, plan.shared && "Das Preset wird auch woanders benutzt. Dieser Cue bekommt deshalb eine eigene Kopie.",
          plan.sequences && "Der Cue enthält eine Sequenz. Deren Schritte bleiben unverändert.", host.desk.activeIds().has(current.id) && "Der Cue ist gerade an. Die Änderung wirkt sofort."])]};
    }, apply() { host.desk.replaceProgram(this.work().program); return {open: {kind: "cue", id: current.id}}; }});
  }

  /** Lights that get a colour or brightness without there being a cue for it yet: a new button. */
  function paint({change, fixtures, text}) {
    const program = host.desk.program, info = new Map(Object.entries(program.fixtures).map(([uuid, item]) => [item.fixture, {uuid, item}])), color = change.color?.hex ?? null;
    const lamps = fixtures.filter(fixture => fixture.lamp && info.has(fixture.id) && ableTo(info.get(fixture.id).item, "Intensity")), colored = color ? lamps.filter(fixture => ableTo(info.get(fixture.id).item, "Color") || host.desk.wheelSlot(info.get(fixture.id).uuid, color)) : lamps, plain = lamps.length - colored.length;
    if (!colored.length) { reply(color ? "Diese Geräte haben keine Farbmischung. Frag mich zum Beispiel nach der Helligkeit." : "Diese Geräte kann ich nicht heller oder dunkler machen."); return; }
    const level = change.level?.set ?? 1, uuids = colored.map(({id}) => info.get(id).uuid), name = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, value: `${text.charAt(0).toUpperCase()}${text.slice(1)}`.replace(/[.!]+$/, "").slice(0, 40)});
    name.setAttribute("aria-label", "Name");
    proposal("Neue Lichtstimmung", {lead: colored.length === 1 ? `So sieht „${colored[0].name}“ danach aus:` : `So sehen ${colored.length} Geräte danach aus:`, kind: "desk", draw() {
      const row = el("div", "", "pgb-helper-look"), dots = el("span"), field = el("label"), fields = el("div", "", "pgb-helper-fields");
      for (const fixture of [...colored].sort((a, b) => a.x - b.x).slice(0, 24)) { const dot = el("i"); dot.title = fixture.name; dot.style.setProperty("--light", color ?? "#ffffff"); dot.style.setProperty("--level", String(.12 + .88 * level)); dots.append(dot); }
      row.append(el("small", "Nachher"), dots);
      field.append(el("span", "Name"), name);
      fields.append(field);
      return {nodes: [said("p", changeWords(change.color ? {...change, color: {...change.color, name: localize(change.color.name)}} : change).map(word => localize(word)).join(", ")), row, fields,
        ...hints([plain > 0 && `${plain} Geräte haben keine Farbmischung und bleiben weg.`])]};
    }, apply() {
      const title = name.value.trim() || localize("Neue Lichtstimmung"), added = host.desk.addPresetCue({page: localize("Entwürfe"), name: title, preset: lookPreset(title, {color, level}, uuids, host.desk.program, host.desk.wheelSlot)});
      context.cue = added.cue;
      return {open: {kind: "cue", id: added.cue}, more: [link("In Design anpassen", () => host.open({kind: "preset", id: added.preset}))]};
    }, after: () => reply("Der Cue liegt auf der Seite „Entwürfe“. Er ist noch nicht eingeschaltet.")});
  }

  /* ---------- asking back ---------- */
  const english = uiLanguage === "en", either = (de, en) => english ? en : de;
  /** A question with ready answers; whatever is typed next also counts as an answer to it. */
  function question(text, sentences, sentence, ...links) {
    context.pending = sentence ?? null;
    const box = reply(text, chips([...sentences.map(([label, whole]) => [label, () => void handle(whole), true]), ...links]));
    box.classList.add("is-question");
    return box;
  }
  const effectAnswers = (words, heads = false) => [[either("Lauflicht", "Chase"), either("Lauflicht", "Chase")], [either("Welle", "Wave"), either("Welle", "Wave")], [either("Blitz", "Strobe"), either("Blitz", "Strobe")], [either("Funkeln", "Sparkle"), either("Funkeln", "Sparkle")], [either("Atmen", "Breathing"), either("Atmen", "Breathing")],
    ...(words ? [] : [[either("Regenbogen", "Rainbow"), either("Regenbogen", "Rainbow")]]), ...(heads ? [[either("Moving Heads kreisen", "Moving heads circle"), either("Moving Heads kreisen", "Moving heads circle")]] : [])].map(([label, whole]) => [label, words ? `${whole} ${words}` : whole]);
  /** Whether these lights can show a colour at all. */
  const colorful = fixtures => { const items = Object.entries(host.desk?.program.fixtures ?? {}); return fixtures.some(({id}) => { const [uuid, item] = items.find(([, item]) => item.fixture === id) ?? []; return item && (ableTo(item, "Color") || host.desk.wheelSlot?.(uuid, "#0000ff")); }); };
  function askBack({about, cue, fixtures = [], colors = [], text}) {
    const tones = colors.map(name => localize(name)), words = tones.length ? either(`in ${tones.join(" und ")}`, `in ${tones.join(" and ")}`) : "", heads = host.facts().fixtures.some(({type}) => canPan(type));
    if (about === "cue") {
      const say = (de, en) => [either(de, en), either(`Mach „${cue.name}“ ${de}`, `Make “${cue.name}” ${en}`)];
      question(`Was soll ich an „${cue.name}“ ändern?`, [say("heller", "brighter"), say("dunkler", "darker"), say("wärmer", "warmer"), say("kälter", "colder"), say("kräftiger", "more saturated"), say("blau", "blue"), say("warmweiß", "warm white")], text, link("Cue zeigen", () => host.open({kind: "cue", id: cue.id})));
    } else if (about === "fixtures") {
      const group = fixtures[0].groups.find(name => fixtures.every(({groups}) => groups.includes(name))), label = fixtures.length <= 6 ? fixtures.map(({name}) => name).join(", ") : group ?? null;
      const say = (short, whole) => [short, whole];
      question(fixtures.length === 1 ? `Was möchtest du mit „${fixtures[0].name}“ machen?` : `Was möchtest du mit den ${fixtures.length} Geräten machen?`, label ? [...(colorful(fixtures) ? [say(either("Blaues Licht", "Blue light"), `${label} ${either("blau", "blue")}`)] : []), say(either("Voll an", "Full on"), `${label} ${either("auf", "to")} 100 %`), say("50 %", `${label} ${either("auf", "to")} 50 %`), say(either("Lauflicht", "Chase"), either(`Lauflicht mit ${label}`, `Chase with ${label}`)),
        say(either("Leuchtet nicht", "Does not light up"), either(`${label} leuchtet nicht`, `${label} does not light up`)), say(either("Daten zeigen", "Show details"), either(`Zeig mir ${label}`, `Show me ${label}`))] : [], text);
    } else if (about === "color") {
      question(`Was soll ${tones.join(` ${localize("und")} `)} werden?`, [...(tones.length === 1 ? [[either("Alle Scheinwerfer", "All lights"), either(`Alle Scheinwerfer ${tones[0].toLowerCase()}`, `All lights ${tones[0].toLowerCase()}`)]] : [[either("Farbwechsel", "Colour change"), `${either("Farbwechsel", "Colour change")} ${words}`]]), ...effectAnswers(words).slice(0, 4)], text);
    } else if (about === "effect") question("Welche Art Effekt möchtest du?", effectAnswers(words, heads), text);
    else {
      // Nothing fits: first the kind of task, then the details.
      const near = chooseCue(text, host.facts());
      const topics = [["Licht ändern", () => host.facts().cues.length ? act["which-cue"]({change: null}) : reply("Im Projekt gibt es noch keinen Cue.")], ["Effekt bauen", () => askBack({about: "effect", text: null})],
        ["Etwas auf die Bühne stellen", () => question("Was soll auf die Bühne? Zum Beispiel:", either([["Schlagzeug hinten links"], ["Kanzel rechts und 40 Stühle"], ["Klavier in die Mitte"]], [["Drums back left"], ["Lectern on the right and 40 chairs"], ["Piano in the middle"]]).map(([line]) => [line, line]))],
        ["Fehler suchen", () => fault({symptom: null, fixtures: []})], ["Etwas fragen", () => question("Was möchtest du wissen? Zum Beispiel:", samples().slice(0, 4).map(line => [line, line]))]];
      const box = question("Das habe ich nicht verstanden. Worum geht es?", [], text);
      box.append(chips([...(near && !near.sure ? [[inWords(`Meinst du „${near.cue.name}“?`), () => void handle(`Mach „${near.cue.name}“`), true]] : []), ...topics.map(([label, run]) => button(label, () => { run(); scroll(); }))]));
    }
    scroll();
  }

  function place(first) {
    let plan = first, trussName = null;
    const facts = host.facts();
    proposal(plan.kind === "fixtures" ? "Geräte platzieren" : "Objekte verschieben", {lead: plan.target.name ? `Ich habe die ${plan.items.length} Geräte gleichmäßig auf der Traverse verteilt. So sieht es im Plan aus:` : "So sieht es im Plan aus:", kind: "room", open: {kind: "view", id: "stage"}, draw(redraw) {
      const news = plan.create ? [host.objectOf(plan.create)] : [];
      return {nodes: [raw("b", plan.items.map(item => item.name).join(", ")), ...(plan.target.name ? [raw("p", `${localize("Ziel")}: ${plan.target.name}`)] : []), miniPlan(facts, {news, moves: plan.kind === "fixtures" ? plan.moves : [], ...(plan.kind === "objects" ? {news: plan.moves.map(move => host.moved(move))} : {})}),
        ...(plan.trusses?.length > 1 && !plan.create ? [select(plan.trusses.map(item => [item.name, item.name, true]), trussName ?? plan.target.name, "Traverse", value => { const next = planPlace(`${plan.items.map(item => item.name).join(", ")} auf ${value}`, facts); trussName = value; if (next) plan = next; redraw(); })] : []), ...hints(plan.notes)]};
    }, apply() { host.placeItems(plan); return null; }});
  }

  function stage(first, sentence, {source = null} = {}) {
    let read = first, chosen = read.entries.map(() => true);
    const facts = host.facts(), space = {room: facts.room, overlays: facts.project.overlays ?? []};
    let laid = [];
    const card = proposal("Bühnenplan", {lead: read.entries.length === 1 ? "Das habe ich verstanden und in den Plan gesetzt:" : `Ich habe ${read.entries.length} Dinge verstanden und im Plan verteilt:`, kind: "room", open: {kind: "view", id: "stage"}, draw(redraw) {
      const entries = read.entries.filter((_, index) => chosen[index]);
      laid = layStage(entries, space).map(({item}) => item);
      const table = el("ul", "", "pgb-helper-things");
      read.entries.forEach((entry, index) => {
        const row = el("li"), label = el("label"), check = Object.assign(document.createElement("input"), {type: "checkbox", checked: chosen[index]}), count = Object.assign(document.createElement("input"), {type: "number", min: 1, max: 300, value: entry.count});
        check.addEventListener("change", () => { chosen[index] = check.checked; redraw(); });
        count.setAttribute("aria-label", "Anzahl");
        count.addEventListener("change", () => { entry.count = Math.min(300, Math.max(1, Math.round(count.valueAsNumber) || 1)); redraw(); });
        label.append(check, el("span", entry.seats ? "Stühle" : entry.name));
        row.append(label, ...(entry.set || entry.at ? [] : [count]));
        table.append(row);
      });
      const full = space.overlays.length + laid.length > 300;
      return {disabled: !laid.length || full, nodes: [table, miniPlan(facts, {news: laid}), ...hints([read.unknown.length && `Das kenne ich nicht: ${read.unknown.join(", ")}.`, read.lamps && "Scheinwerfer platziere ich extra. Schreib zum Beispiel: Stell 6 PARs auf die Fronttraverse.", source, read.entries.some((entry, index) => chosen[index] && entry.seats) && space.overlays.some(item => /chair|pew/.test(item.kind)) && "Im Plan stehen schon Stühle. Die neuen kommen dazu.", full && "Der Plan hat Platz für höchstens 300 Objekte. Wähle weniger aus."])]};
    }, apply() { host.addObjects(laid); return null; }});
    // The language model may know what the rules did not.
    if (read.unknown.length && sentence) void host.aiReady().then(ready => {
      if (!ready || card.card.classList.contains("is-done")) return;
      const more = button("Mit KI genauer lesen", guard(async () => {
        more.disabled = true;
        const {items} = await thinking(options => host.request("stage", {text: sentence}, options), "Ich lese deine Beschreibung noch einmal genauer …"), better = readStage(items.map(item => `${item.count} ${item.what} ${item.side === "mitte" ? "in der Mitte" : item.side} ${item.row === "saal" ? "im Saal" : item.row === "mitte" ? "" : item.row}`.trim()).join(", "));
        more.remove();
        if (better.entries.length) { read = better; chosen = read.entries.map(() => true); card.redraw(); } else reply("Die KI hat nichts Genaueres gefunden.");
      }));
      card.card.querySelector("footer").append(more);
    });
  }

  function effect({wish: first, fixtures, text}) {
    const facts = host.facts(), program = host.desk.program, info = new Map(Object.entries(program.fixtures).map(([uuid, item]) => [item.fixture, {uuid, item}]));
    let wish = first, type = first.type;
    const feature = wish.feature, usable = facts.fixtures.filter(fixture => fixture.lamp && info.has(fixture.id) && ableTo(info.get(fixture.id).item, feature));
    if (!usable.length) { reply("Im Projekt gibt es kein Gerät, das diesen Effekt kann."); return; }
    const named = fixtures.list.filter(fixture => usable.some(({id}) => id === fixture.id)), groups = [...new Set(usable.flatMap(fixture => fixture.groups))];
    // Coloured effects run on lights that mix colours; the lights of the hall and the white ones only when they are chosen.
    const mixing = usable.filter(fixture => ableTo(info.get(fixture.id).item, "Color"));
    const sets = [...(named.length ? [["named", localize(`Genannte Geräte (${named.length})`), named]] : []), ...(mixing.length > 1 && mixing.length < usable.length ? [["color", localize(`Geräte mit Farbmischung (${mixing.length})`), mixing]] : []), ["all", localize(`Alle passenden Geräte (${usable.length})`), usable], ...groups.map(group => [`g:${group}`, group, usable.filter(fixture => fixture.groups.includes(group))])];
    let set = sets[0][0];
    const name = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, value: `${text.charAt(0).toUpperCase()}${text.slice(1)}`.replace(/[.!]+$/, "").slice(0, 40)});
    name.setAttribute("aria-label", "Name");
    let stop = () => {};
    proposal("Effekt", {lead: "Ich habe daraus einen Effekt gebaut. So läuft er:", kind: "desk", draw(redraw) {
      stop();
      const chosen = [...sets.find(([id]) => id === set)[2]].sort((a, b) => a.x - b.x), effect = buildEffect(wish, Array.from({length: 8}, (_, index) => String(index))), lamps = el("div", "", `pgb-helper-lamps${feature === "PanTilt" ? " is-moving" : ""}`);
      this.uuids = chosen.map(({id}) => info.get(id).uuid);
      lamps.append(...Array.from({length: 8}, () => el("i")));
      const started = performance.now(), tint = wish.color, timer = setInterval(() => {
        if (!lamps.isConnected || panel.hidden) { if (!lamps.isConnected && performance.now() - started > 500) { clearInterval(timer); timers.delete(timer); } return; }
        sampleEffect(effect, (performance.now() - started) / 1000).forEach((segment, index) => {
          const node = lamps.children[index], color = tint && feature !== "Color" ? tint : toHex(segment.color);
          node.style.setProperty("--light", color);
          node.style.setProperty("--level", String(.08 + .92 * Math.min(1, Math.max(0, segment.intensity))));
          if (feature === "PanTilt") node.style.setProperty("transform", `translate(${(segment.pan * 14).toFixed(1)}px,${((segment.tilt - Math.PI / 2) * 14).toFixed(1)}px)`);
        });
      }, 40);
      timers.add(timer);
      stop = () => { clearInterval(timer); timers.delete(timer); };
      const row = (label, control) => { const node = el("label"); node.append(el("span", label), control); return node; };
      const tempo = Object.assign(document.createElement("input"), {type: "range", min: -5, max: 2, step: .25, value: Math.log2(wish.speed)});
      tempo.addEventListener("change", () => { wish = {...wish, speed: 2 ** tempo.valueAsNumber, beatSync: false}; redraw(); });
      const colors = (effectColorCount({type}) || wish.colors.length ? wish.colors : [wish.color ?? "#ffffff"]).map((color, index) => { const node = Object.assign(document.createElement("input"), {type: "color", value: color}); node.setAttribute("aria-label", "Farbe"); node.addEventListener("change", () => { wish = wish.colors.length ? {...wish, colors: wish.colors.map((old, at) => at === index ? node.value : old)} : {...wish, color: node.value}; redraw(); }); return node; });
      const tones = el("span"); tones.append(...colors);
      const fields = el("div", "", "pgb-helper-fields");
      fields.append(row("Name", name), row("Geräte", select(sets.map(([id, label]) => [id, label, id.startsWith("g:")]), set, "Geräte", value => { set = value; redraw(); })),
        row("Art", select(effectChoices.filter(item => effectFeature(item) === feature && !/-curve$/.test(item.type) && item.key === item.type).map(item => [item.type, item.name]).concat(first.curve ? [["dimmer-curve", "Blitz"]] : []), type, "Art", value => { type = value; const count = effectColorCount({type}); wish = {...wish, type, colors: count ? [...wish.colors, wish.color, "#ff7a1a", "#1f4dff", "#7a3cff"].filter((color, index, all) => color && all.indexOf(color) === index).slice(0, count) : []}; redraw(); })),
        row("Tempo", tempo), ...(feature === "PanTilt" ? [] : [row("Farbe", tones)]),
        row("Richtung", select([["1", "Nach rechts"], ["-1", "Nach links"], ["mirror", "Von der Mitte nach außen"]], wish.fanMode === "mirror" ? "mirror" : String(wish.direction), "Richtung", value => { wish = value === "mirror" ? {...wish, fanMode: "mirror", direction: 1} : {...wish, fanMode: "linear", direction: Number(value)}; redraw(); })));
      return {nodes: [lamps, fields, ...hints([feature === "PanTilt" && "Der Effekt bewegt nur. Licht kommt weiter aus deinen anderen Cues.", wish.flash && "Blitzendes Licht kann bei manchen Menschen Anfälle auslösen. Nutze es nur kurz und kündige es an."])]};
    }, apply() {
      stop();
      const title = name.value.trim() || localize("Effekt"), added = host.desk.addPresetCue({page: localize("Entwürfe"), name: title, preset: effectPreset(title, wish, this.uuids, host.desk.program)});
      context.cue = added.cue;
      return {open: {kind: "cue", id: added.cue}, more: [link("In Design anpassen", () => host.open({kind: "preset", id: added.preset}))]};
    }, after: () => reply("Der Cue liegt auf der Seite „Entwürfe“. Er ist noch nicht eingeschaltet.")});
  }

  /** rows: [{id, old, name}] with a checkbox and a field each. */
  function nameRows(rows, state, redraw) {
    const table = el("ul", "", "pgb-helper-names");
    table.append(...rows.map(row => {
      const item = el("li"), check = Object.assign(document.createElement("input"), {type: "checkbox", checked: !state.off.has(row.id)}), field = Object.assign(document.createElement("input"), {type: "text", maxLength: 40, value: state.edits.get(row.id) ?? row.name});
      check.setAttribute("aria-label", `${row.old} umbenennen`);
      field.setAttribute("aria-label", `Neuer Name für ${row.old}`);
      check.addEventListener("change", () => { if (check.checked) state.off.delete(row.id); else state.off.add(row.id); redraw?.(); });
      field.addEventListener("change", () => { state.edits.set(row.id, field.value.trim() || row.name); });
      item.append(check, raw("span", row.old), field, ...(row.why ? [said("small", row.why)] : []));
      return item;
    }));
    return table;
  }
  const chosenNames = (rows, state) => rows.filter(row => !state.off.has(row.id)).map(row => ({...row, name: state.edits.get(row.id) ?? row.name}));
  function names() {
    const facts = host.facts(), lamps = facts.fixtures;
    const box = reply("Was soll ich aufräumen?");
    box.append(chips([["Geräte", () => deviceNames(lamps)], ["Cues", () => cues()], ["Gruppen", () => groups(lamps)]]));
  }
  function deviceNames(lamps) {
    if (!lamps.length) { reply("Im Projekt gibt es noch keine Geräte."); return; }
    let scheme = "kind", state = {off: new Set(), edits: new Map()};
    proposal("Gerätenamen", {lead: `Ich habe ${lamps.length} Gerätenamen verglichen. Das würde ich ändern:`, kind: "names", open: {kind: "view", id: "patch"}, draw(redraw) {
      this.rows = fixtureNames(lamps, scheme);
      return {disabled: !this.rows.length, nodes: [select(schemes, scheme, "Muster", value => { scheme = value; state = {off: new Set(), edits: new Map()}; redraw(); }), ...(this.rows.length ? [nameRows(this.rows, state), ...hints(["Gezählt wird von hinten nach vorne und von links nach rechts."])] : [el("p", "Die Namen passen schon zu diesem Muster.")])]};
    }, apply() { host.rename(chosenNames(this.rows, state).map(({id, name}) => ({id, name}))); return null; }});
  }
  function cues() {
    const facts = host.facts();
    let rows = cueNames(facts.cues);
    const state = {off: new Set(), edits: new Map()};
    const card = proposal("Cue-Namen", {lead: `Ich habe ${facts.cues.length} Cue-Namen durchgesehen. Das würde ich ändern:`, kind: "names", open: {kind: "view", id: "live"}, draw: () => ({disabled: !rows.length, nodes: rows.length ? [nameRows(rows, state)] : [el("p", "Die Cue-Namen sind schon ordentlich.")]}), apply() { host.renameCues(chosenNames(rows, state)); return null; }});
    if (facts.cues.length) void host.aiReady().then(ready => {
      if (!ready || card.card.classList.contains("is-done")) return;
      const more = button("Mit KI prüfen", guard(async () => {
        more.disabled = true;
        const short = facts.cues.slice(0, 80), {items} = await thinking(options => host.request("names", {items: short.map((cue, index) => ({id: String(index), name: cue.name}))}, options), `Ich vergleiche ${short.length} Cue-Namen …`);
        const count = rows.length;
        rows = mergeAiNames(rows, facts.cues, items.map(item => ({id: short[Number(item.id)]?.id, name: item.name})));
        more.remove();
        card.redraw();
        if (rows.length === count) reply("Die KI hat keine weiteren Vorschläge.");
      }));
      card.card.querySelector("footer").append(more);
    });
  }
  function groups(lamps) {
    const rows = fixtureGroups(lamps), state = {off: new Set()};
    if (!rows.length) { reply("Jedes Gerät ist schon in einer Gruppe."); return; }
    proposal("Gruppen", {kind: "names", open: {kind: "view", id: "patch"}, draw() {
      const table = el("ul", "", "pgb-helper-rows");
      for (const [group, items] of Object.entries(Object.groupBy(rows, row => row.group))) {
        const item = el("li"), label = el("label"), check = Object.assign(document.createElement("input"), {type: "checkbox", checked: !state.off.has(group)});
        check.addEventListener("change", () => { if (check.checked) state.off.delete(group); else state.off.add(group); });
        label.append(check, raw("b", localize(group)), raw("small", items.map(({name}) => name).join(", ")));
        item.append(label);
        table.append(item);
      }
      return {nodes: [...hints([`${rows.length} Geräte sind noch in keiner Gruppe.`]), table]};
    }, apply() { host.group(rows.filter(row => !state.off.has(row.group)).map(({id, group}) => ({id, group: localize(group)}))); return null; }});
  }

  function addFixture(sentence) {
    const facts = host.facts(), types = typesIn(sentence)?.types ?? [], same = facts.fixtures.find(fixture => types.includes(fixture.type) && host.reference(fixture.id)), open = link("Gerät hinzufügen …", () => host.openLibrary());
    if (!same) { reply(facts.fixtures.length ? "Dieses Gerät gibt es im Projekt noch nicht. Wähle im Gerätekatalog das genaue Modell, damit Kanäle und Funktionen stimmen." : "Wähle im Gerätekatalog das genaue Modell, damit Kanäle und Funktionen stimmen.", open); return; }
    const device = host.reference(same.id), amount = Number(/(?<!\d)(\d{1,2})(?!\d)/.exec(sentence)?.[1] ?? 1);
    let count = Math.min(64, Math.max(1, amount)), universe = same.universe;
    proposal("Geräte hinzufügen", {lead: "Ich nehme ein Gerät aus deinem Projekt als Vorlage und suche freie Adressen:", kind: "patch", open: {kind: "view", id: "patch"}, draw(redraw) {
      const plan = host.planDevices({...device, count, universe}), number = Object.assign(document.createElement("input"), {type: "number", min: 1, max: 64, value: count}), fields = el("div", "", "pgb-helper-fields");
      number.addEventListener("change", () => { count = Math.min(64, Math.max(1, Math.round(number.valueAsNumber) || 1)); redraw(); });
      const row = (label, control) => { const node = el("label"); node.append(el("span", label), control); return node; };
      fields.append(row("Anzahl", number), row("Universum", select(facts.universes.map(item => [item.id, `${item.id} · ${item.name}`, true]), universe, "Universum", value => { universe = Number(value); redraw(); })));
      return {disabled: !plan.starts, nodes: [raw("b", `${device.profile.manufacturer} ${device.profile.model}`), said("p", `Gleiches Modell und gleicher Modus wie ${same.name}.`), fields,
        said("p", plan.starts ? `Adressen: ${plan.starts.join(", ")}` : "In diesem Universum ist nicht genug Platz."), ...hints(["Stelle an den Geräten dieselben Adressen und denselben Modus ein."])]};
    }, apply() { host.addDevices({...device, count, universe}); return null; }});
    reply("Ist es ein anderes Modell?", open);
  }

  /* ---------- faults ---------- */
  function fault({symptom, fixtures, by}) {
    const facts = host.facts();
    if (!symptom) { const box = reply("Was stimmt nicht?"); box.append(chips(symptomIds.map(id => [symptomNames[id], () => fault({symptom: id, fixtures, by})]))); return; }
    if (!fixtures.length) {
      const lamps = facts.fixtures.filter(fixture => fixture.lamp);
      if (!lamps.length) { reply("Im Projekt gibt es noch keine Geräte."); return; }
      const box = reply("Um welches Gerät geht es?"), pick = select([["", "Gerät wählen …"], ...lamps.map(fixture => [fixture.id, `${fixture.name} · ${inWords(addressText(fixture))}`, true])], "", "Gerät", id => { if (id) { pick.disabled = true; fault({symptom, fixtures: [lamps.find(fixture => fixture.id === id)], by: "name"}); } });
      box.append(pick);
      return;
    }
    const twins = by === "name" && fixtures.length > 1 && new Set(fixtures.map(({name}) => name)).size < fixtures.length;
    if (twins) { reply("Diesen Namen gibt es mehrmals. Welches Gerät meinst du?", chips(fixtures.slice(0, 12).map(fixture => [`${fixture.name} · ${inWords(addressText(fixture))}`, () => fault({symptom, fixtures: [fixture], by: "one"}), true]))); return; }
    const [fixture, ...others] = fixtures, steps = faultSteps(fixture, facts, symptom, {now: host.now(fixture.id), others}), card = bubble("is-card"), done = el("ul", "", "pgb-helper-checks"), current = el("div", "", "pgb-helper-step");
    card.append(raw("h3", `${localize(symptomNames[symptom])}: ${fixture.name}${others.length ? localize(` und ${others.length} weitere`) : ""}`), said("small", `${addressText(fixture)}${fixture.mode ? ` · Modus ${fixture.mode}` : ""}`), el("p", "Ich prüfe zuerst, was im Projekt steht. Nach dem Rest frage ich dich."), done, current);
    let at = 0;
    const tick = (step, state, text) => { const row = el("li", "", `is-${state}`); row.append(el("b", step.title), said("small", text)); done.append(row); };
    const finish = () => { current.replaceChildren(el("p", "Schön, dass es wieder geht."), ...(done.querySelector(".is-ask") ? [link("Als Störung festhalten", () => host.open({kind: "view", id: "fault"}))] : [])); scroll(); };
    const openers = step => step.open ? [link({fixture: "Im Patch zeigen", cable: "Kabel zeigen", design: "In Design zeigen", test: "Gerätetest öffnen"}[step.open.kind] ?? "Öffnen", () => host.open(step.open))] : [];
    function next() {
      while (at < steps.length && steps[at].state === "ok") { tick(steps[at], "ok", steps[at].text); at++; }
      const step = steps[at];
      if (!step) { current.replaceChildren(el("p", "Mehr kann ich von hier aus nicht prüfen.")); return; }
      const row = el("div", "", "pgb-helper-chips"), advise = text => { tick(step, "ask", text); row.replaceChildren(button("Jetzt geht es", finish, "lk-primary"), button("Weiter suchen", () => { at++; next(); }), ...openers(step)); current.replaceChildren(el("b", step.title), said("p", text), row); scroll(); };
      if (step.state === "end") { current.replaceChildren(el("b", step.title), said("p", step.text), ...openers(step)); }
      else if (step.state === "bad") { tick(step, "bad", step.text); row.append(button("Erledigt, weiter", () => { at++; next(); }, "lk-primary"), button("Jetzt geht es", finish), ...openers(step)); current.replaceChildren(row); }
      else { row.append(button(step.yes, () => { tick(step, "ok", "Geprüft."); at++; next(); }), button(step.no, () => advise(step.advice)), ...openers(step)); current.replaceChildren(el("b", step.title), said("p", step.question), row); }
      scroll();
    }
    next();
  }

  /* ---------- photos ---------- */
  function photoStep() {
    const box = reply("Was soll ich auf dem Foto erkennen?");
    box.append(chips([[uiLanguage==="en"?"Analyse photos together":"Fotos gemeinsam auswerten",()=>chooser.click()]]));
    box.append(chips([["Bühnenaufbau", () => void picture("stage")], ["Gerät", () => void picture("device")], ["Frage zum Bild", () => void picture("question")]]));
  }
  async function picture(kind, given = null) {
    const state = await host.vision().catch(() => null);
    if (!state?.supported) { reply("Die Bild-KI gibt es für diesen Computer nicht. Das Typenschild und die DMX-Anzeige lese ich trotzdem.", link("Typenschild oder DMX-Anzeige lesen …", () => host.openDevicePhoto())); return; }
    if (!state.installed) {
      reply(`Dafür braucht PGB Light einmalig die Bild-KI (etwa ${(state.model.size / 1e9).toFixed(1).replace(".", uiLanguage === "en" ? "." : ",")} GB). Danach läuft sie ohne Internet auf diesem Computer.`, chips([link("Bild-KI einrichten …", () => host.openSettings()), ...(kind === "device" ? [link("Nur Typenschild oder DMX-Anzeige lesen …", () => host.openDevicePhoto())] : [])]));
      return;
    }
    const question = kind === "question" ? Object.assign(document.createElement("input"), {type: "text", maxLength: 500, placeholder: localize("Deine Frage zum Bild")}) : null;
    question?.setAttribute("aria-label", localize("Deine Frage zum Bild"));
    const look = file => guard(async () => {
      host.assertIdle();
      const canvas = await pictureOf(file, 1280);
      if (!given) bubble("is-me").append(Object.assign(new Image(), {src: canvas.toDataURL("image/jpeg", .7), alt: ""}));
      const answer = await thinking(async options => host.request("look", {data: await jpegData(canvas), kind, ...(question ? {question: question.value.trim() || localize("Was ist auf dem Bild zu sehen?")} : {})}, options), kind === "stage" ? "Ich suche auf dem Foto nach Möbeln, Instrumenten und Personen. Das kann ein paar Minuten dauern …" : "Ich sehe mir das Foto an. Das kann ein paar Minuten dauern …", "picture");
      if (kind === "question") { const box = bubble("is-ai"); box.append(richText(answer.text)); copies.set(box, answer.text); return; }
      if (kind === "device") return seenDevice(answer);
      const facts = host.facts(), found = fromPicture(answer.items, {room: facts.room, overlays: facts.project.overlays ?? []});
      if (!found.entries.length) { reply("Auf dem Foto habe ich keine Objekte sicher erkannt."); return; }
      stage({...found, lamps: 0}, "", {source: "Aus dem Foto geschätzt. Prüfe Art und Platz der Objekte."});
    })();
    if (given && !question) { void look(given); return; }
    const box = reply(given ? "Was möchtest du zu dem Bild wissen?" : kind === "stage" ? "Fotografiere die Bühne gerade von vorne." : "Wähle ein Foto oder nimm eines mit dem Handy auf.");
    if (question) box.append(question);
    if (given) { const go = button("Fragen", () => void look(given), "lk-primary"); box.append(go); question.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); go.click(); } }); question.focus(); }
    else box.append(imagePicker(kind === "stage" ? "stage" : kind === "device" ? "nameplate" : "photo", file => void look(file)));
    scroll();
  }
  function seenDevice(answer) {
    const known = [answer.manufacturer, answer.model].filter(Boolean).join(" "), box = reply(answer.sure ? `Das ist vermutlich: ${localize(typeName(answer.type))}.` : `Ich bin nicht sicher. Es könnte sein: ${localize(typeName(answer.type))}.`);
    box.append(raw("p", answer.description), ...(known ? [said("p", `Gelesen: ${known}. Vergleiche es mit dem Typenschild.`)] : []), chips([link("Im Gerätekatalog suchen …", () => host.openLibrary(known)), link("Typenschild genau lesen …", () => host.openDevicePhoto())]));
    scroll();
  }

  /* ---------- files ---------- */
  function drawFiles() {
    files.hidden = !docs.length;
    files.replaceChildren(...docs.map(doc => { const chip = el("span", "", "pgb-helper-file"), remove = button("Datei entfernen", () => { docs = docs.filter(item => item !== doc); drawFiles(); input.focus(); }, "is-icon", "close"); chip.append(raw("b", doc.name), remove); return chip; }));
    input.placeholder = localize(docs.length ? "Frage zur Datei …" : "Frag LUMI oder beschreibe deine Lichtidee …");
  }
  async function addFiles(chosen) {
    if (job || !chosen.length) return;
    if(host.live()){reply("Während der DMX-Ausgabe werden keine Dateien gelesen. Schalte dafür unter DMX-Ausgabe die Ausgabe kurz aus.");return;}
    await during(async () => {
    const mine = run, list = chosen.slice(0, 4);
    const images=list.filter(isImage);
    if(images.length>1) reply(uiLanguage==="en"?"Select an analysis below the images.":"Wähle die gemeinsame Auswertung unter den Bildern.");
    for (const [index, file] of list.entries()) {
      if (mine !== run) return;
      try {
        if (isImage(file)) await imageStep(file);
        else if (!isDocument(file)) reply(`${file.name}: Diese Dateiart kann ich nicht lesen. Möglich sind PDF, Bilder und Textdateien (TXT, MD, CSV, LOG, JSON).`);
        else await addDocument(file, list.length > 1 ? `Datei ${index + 1} von ${list.length}: ` : "");
      } catch (error) { if (error.gone) return; fail(error); }
    }
    if(mine===run && images.length>1)photoChoices(images);
    if (chosen.length > 4) reply("Es gehen höchstens vier Dateien auf einmal.");
    });
  }
  async function addDocument(file, count = "") {
    if (file.size > 25 * 1024 * 1024) throw Error("Die Datei ist zu groß. Möglich sind bis zu 25 MB.");
    host.assertIdle("Während der DMX-Ausgabe werden keine Dateien gelesen. Schalte dafür unter DMX-Ausgabe die Ausgabe kurz aus.");
    const {pages, cut} = await thinking(async options => host.request("document", {name: file.name, data: await fileData(file)}, options), `${count}Ich lese „${file.name}“ …`, "file");
    settle(pages.length === 1 ? `„${file.name}“ gelesen, 1 Seite.` : `„${file.name}“ gelesen, ${pages.length} Seiten.`);
    keepDocument({name: file.name, file, pages, cut});
  }
  function keepDocument(doc) {
    const facts = host.facts(), about = aboutDocument(doc, {profiles: host.profiles(), fixtures: facts.fixtures});
    doc.passages = passagesOf(doc.pages, {name: doc.name});
    doc.about = about;
    docs = [...docs.filter(({name}) => name !== doc.name), doc].slice(-4);
    drawFiles();
    const box = bubble("is-card is-file"), names = about.fixtures.map(({name}) => name);
    const pin=button(uiLanguage==="en"?"Save to knowledge":"In Wissen speichern",async()=>{
      pin.disabled=true;pin.textContent=await space.pin(doc);
      pin.disabled=/^(Saved|Gespeichert)$/.test(pin.textContent);
    });
    if (!doc.storedId) box.append(pin);
    box.append(raw("h3", doc.name), said("p", doc.pages.length === 1 ? "1 Seite gelesen." : `${doc.pages.length} Seiten gelesen.`));
    if (about.modes.length) box.append(said("p", `DMX-Modi in der Datei: ${about.modes.map(({channels}) => channels).join(", ")} Kanäle.`));
    if (names.length) box.append(said("p", `Passt zu deinem Projekt: ${names.slice(0, 8).join(", ")}${names.length > 8 ? " …" : ""}.`));
    box.append(...hints([about.odd.length && `Prüfe den Modus: ${about.odd.slice(0, 4).map(({name}) => name).join(", ")} ist mit ${about.odd[0].channels} Kanälen gepatcht. Diese Zahl finde ich in der Datei nicht.`, doc.cut && "Die Datei ist sehr lang. Ich habe nur den Anfang gelesen."]),
      el("p", "Deine Fragen gehen jetzt an diese Datei. Entferne sie unten, um wieder nach dem Projekt zu fragen."),
      chips([["Zusammenfassen", () => void askAbout("Fasse die Datei kurz zusammen.", doc)], ...(about.modes.length || names.length || about.profiles.length ? [["DMX-Tabelle zeigen", () => void askAbout("Zeig mir die DMX-Tabelle: Welche Modi gibt es und was macht jeder Kanal?", doc)], ["Adresse einstellen", () => void askAbout("Wie stelle ich die DMX-Adresse und den DMX-Modus ein?", doc)], ["Geräteprofil erstellen …", () => profileFrom(doc)]] : []),
        ...(names.length ? [["Patch mit Handbuch vergleichen",()=>compareDocumentPatch(readWorkContext())],link("In Design auswählen", () => host.open({kind: "design", ids: about.fixtures.map(({id}) => id)}))] : [])]));
    scroll();
  }
  function compareDocumentPatch(context) {
    const project=host.projectId(), facts=host.facts(), fixture=contextualFixture(context,facts);
    const entries=[];
    for(const doc of docs){
      const about=aboutDocument(doc,{fixtures:facts.fixtures});
      for(const row of about.fixtures.filter(row=>!fixture || row.id===fixture.id)){
        entries.push({row,doc,modes:about.modes});
      }
    }
    const box=reply(localize("Patch und Handbuch vergleichen"));
    if(!entries.length){
      box.append(said("p","Ich kann die angehängten Dateien keinem passenden Gerätemodell zuordnen. Öffne das Handbuch für das genaue Modell."));
      return;
    }
    for(const {row,doc,modes} of entries.slice(0,12)){
      box.append(raw("b",row.name),raw("p",localize("Quelle · Patch im geöffneten Projekt")+" · "+row.channels+" CH · "+row.mode));
      const words=modes.map(mode=>mode.channels+" CH ("+localize(/\.docx$/i.test(doc.name)?"Haupttext":"Seite "+mode.page)+")");
      box.append(raw("p",localize("Quelle")+" · "+doc.name+" · "+(words.join(", ")||localize("Keine DMX-Modi erkannt."))));
      box.append(said("p",!words.length?"Prüfe die DMX-Tabelle im Originalhandbuch.":modes.some(mode=>mode.channels===row.channels)
        ?"Die Kanalzahl passt zu mindestens einem gefundenen Modus. Vergleiche zusätzlich den Modusnamen am Gerät."
        :"Abweichung: Die Kanalzahl aus dem Patch wurde im Handbuchtext nicht gefunden. Prüfe Modell, Modus und Handbuchausgabe."));
      box.append(chips([["Patch öffnen",()=>{if(host.projectId()===project)host.open({kind:"fixture",id:row.id});}]]));
    }
  }
  /** Button below a file: the question appears like a typed one and can be changed. */
  function askAbout(question, doc) { if (!docs.includes(doc)) { docs = [...docs, doc].slice(-4); drawFiles(); } return handle(localize(question)); }
  function profileFrom(doc) {
    const known = doc.about.profiles[0], pages = new Set(doc.about.modes.map(({page}) => page)), small = doc.file && doc.file.size <= 8 * 1024 * 1024;
    // A big manual: only the pages around the DMX tables.
    const text = small ? "" : doc.pages.filter((_, index) => !pages.size || [index - 1, index, index + 1, index + 2].some(at => pages.has(at))).join("\n\n");
    host.openProfile({...(small ? {files: [doc.file]} : {text}), ...(known ? {manufacturer: known.manufacturer, model: known.model} : {})});
  }
  const places = (passages, open = false) => {
    const box = document.createElement("details");
    box.className = "pgb-helper-places";
    box.open = open;
    box.append(el("summary", "Stellen in der Datei"), ...passages.map(({name, page, text}) => { const part = el("div"); part.append(raw("b", `${name ? `${name} · ` : ""}${localize(`Seite ${page}`)}`), raw("pre", text)); return part; }));
    return box;
  };
  const summaryWish = /zusammenfass|(?:fass\w*|fasse) .*zusammen|kurzfassung|uberblick|summar|overview/;
  async function askDocument(question, record) {
    const mine = run, passages = docs.flatMap(doc => doc.passages), names = docs.length === 1 ? `„${docs[0].name}“` : `${docs.length} Dateien`, whole = summaryWish.test(plain(question)), before = context.question ?? "";
    step(whole ? `Ich gehe ${names} von vorne bis hinten durch …` : `Ich suche in ${names} nach passenden Stellen …`, whole ? "file" : "find");
    const found = whole ? overview(passages) : passagesFor(question, passages, before), ready = await host.aiReady();
    if (mine !== run) throw gone();
    if (!found.length) { settle("Nichts Passendes gefunden."); reply("Dazu finde ich in der Datei nichts. Versuche es mit einem anderen Wort.", chips([["Im Projekt nachsehen", () => { docs = []; drawFiles(); void resend(record, record.text, {again: true, files: []}); }]])); return; }
    const pages = [...new Set(found.map(({page}) => page))];
    settle(whole ? found.length < passages.length ? `${passages.length} Abschnitte gefunden, die wichtigsten ${found.length} lese ich.` : `Ich lese alle ${found.length} Abschnitte.` : pages.length === 1 ? `Gefunden auf Seite ${pages[0]}.` : `Gefunden auf den Seiten ${pages.join(", ")}.`);
    context.question = question;
    if (ready) {
      const box = await write("read", {question: whole ? localize("Fasse diese Datei kurz zusammen: Was für ein Gerät oder Thema ist es, welche DMX-Modi gibt es, was muss man beim Anschließen und bei der Sicherheit beachten?") : question, before: whole ? "" : before, passages: found}, record, whole ? "Ich schreibe die Zusammenfassung …" : "Ich lese die Stellen und schreibe die Antwort …");
      if (whole) { if (found.length < passages.length) box.append(el("small", "Aus den wichtigsten Teilen der Datei, nicht aus jeder Seite.", "pgb-helper-ai")); } box.append(places(found));
    } else if (whole) reply("Zum Zusammenfassen brauche ich die eingebaute KI. Du kannst sie unter Einstellungen → KI laden. Während der DMX-Ausgabe pausiert sie.", link("Einstellungen öffnen", () => host.openSettings()));
    else {
      const box = reply("Das steht dazu in der Datei:");
      box.append(places(found.slice(0, 3), true), el("small", "Mit der eingebauten KI fasse ich die Stellen als Antwort zusammen. Du kannst sie unter Einstellungen → KI laden. Während der DMX-Ausgabe pausiert sie.", "pgb-helper-ai"));
      ownCorrections(record);
    }
  }
  /** A picture that was attached or dropped: what to do with it is asked first. */
  async function imageStep(file) {
    const canvas = await thinking(()=>pictureOf(file, 1280),file.name,"picture"), view = Object.assign(new Image(), {src: canvas.toDataURL("image/jpeg", .7), alt: file.name});
    bubble("is-me").append(view);
    photoChoices([file]);
    reply("Was soll ich mit dem Bild machen?").append(chips([["Text lesen", () => void guard(async () => {
      host.assertIdle();
      const {text} = await thinking(async options => readPhotoText(await pictureOf(file, 2400), async image => host.request("ocr", {data:await jpegData(image), words:false}, options), host.assertIdle), "Ich lese den Text auf dem Bild …", "scan");
      if ((text ?? "").trim().length < 3) { reply("Auf dem Bild habe ich keinen Text erkannt."); return; }
      keepDocument({name: file.name, file, pages: [text], cut: false});
    })()], ["Bühnenaufbau", () => void picture("stage", file)], ["Gerät", () => void picture("device", file)], ["Frage zum Bild", () => void picture("question", file)]]));
    scroll();
  }

  /* ---------- understanding ---------- */
  /** One piece of work at a time: until it is done or stopped nothing else can be sent. */
  async function during(work) {
    if (job) return work();
    const own = job = {abort: new AbortController(), box: null, steps: [], partial: null, model: false, started: performance.now()};
    setBusy(true);
    // The light comes first: the language model pauses as soon as the DMX output starts.
    const watch = setInterval(() => { if (own.model && host.live()) stop("Angehalten, weil die DMX-Ausgabe gestartet ist."); }, 400);
    try { return await work(); } finally { clearInterval(watch); if (job === own) finish(own); }
  }
  function setBusy(on) {
    panel.classList.toggle("is-busy", on);
    feed.setAttribute("aria-busy", String(on));
    const focused = document.activeElement === (on ? send : halt);
    send.hidden = on;
    halt.hidden = !on;
    attach.disabled = photo.disabled = on;
    if (focused) (on ? halt : input).focus({preventScroll: true});
  }
  function finish(own) {
    const {box, steps} = own;
    if (box) {
      const seconds = Math.round((performance.now() - own.started) / 1000);
      const current = steps.at(-1)?.node;
      current?.classList.remove("is-now");
      box.open = false;
      box.classList.add("is-done");
      box.querySelector("summary").replaceChildren(raw("span", steps.length === 1 ? steps[0].node.textContent.replace(/\s*…$/, "") : `${localize(`${steps.length} Schritte`)}${seconds > 1 ? ` · ${seconds} s` : ""}`));
    }
    job = null;
    setBusy(false);
    if (sent.length) { placeBar(sent.at(-1)); space.persist(); }
    if(!panel.hidden)void space.model();
    scroll(false);
  }
  /** Ends the work: what is already written stays. */
  function stop(text = "Beendet.") {
    const own = job;
    if (!own) return;
    run++;
    own.abort.abort();
    if (own.partial) own.partial.append(el("small", text, "pgb-helper-ai")); else reply(text);
    finish(own);
  }
  /** Ends the work without a word: something else takes its place. */
  function drop() { const own = job; if (!own) return; run++; own.abort.abort(); own.box?.remove(); own.partial?.remove(); job = null; setBusy(false); }
  /** What is being done right now, in plain words: shown one below the other while the work goes on. */
  function step(text, icon = "bot") {
    if (!job) return;
    if (!job.box) { const box = job.box = el("details", "", "pgb-helper-work"), list = el("ol"); box.open = true; box.append(el("summary", "Arbeitet …"), list); feed.append(box); }
    job.steps.at(-1)?.node.classList.remove("is-now");
    const node = attachIcon(said("li", text, "is-now"), icon);
    job.box.querySelector("ol").append(node);
    job.steps.push({node});
    scroll(false);
  }
  /** The step is done: says what came out of it. */
  function settle(text) {
    const node = job?.steps.at(-1)?.node;
    if (!node) return;
    node.replaceChildren(node.firstElementChild, document.createTextNode(inWords(text)));
    node.classList.remove("is-now");
  }
  /** Runs one request with its step; call gets {signal}. */
  function thinking(call, text, icon) {
    return during(async () => {
      const mine = run, own = job;
      own.model = true;
      step(text, icon);
      try { const value = await call({signal: own.abort.signal}); if (mine !== run) throw gone(); return value; }
      catch (error) { throw mine !== run || own.abort.signal.aborted ? gone() : error; }
      finally { own.model = false; }
    });
  }
  const scope = () => docs.length ? `datei:${docs.map(({name}) => name).sort().join("|")}` : `projekt:${host.projectId()}`;
  /** Lets the language model write an answer that appears word by word. Returns its bubble. */
  async function write(name, body, record, text, {sources = [], mayAsk = false} = {}) {
    const links = linksOf([...addresses(record.text), ...record.docs.map(({url}) => url).filter(Boolean)], sources);
    let box = null, written = "", waiting = false;
    const own = job, learned = learning.forQuestion(record.text, scope()), draw = () => { waiting = false; if (!box || own !== job) return; box.replaceChildren(richText(written, links)); scroll(false); };
    const answer = await thinking(options => host.request(name, {...body, stream: true, again: record.again === true, learned, style: learning.style}, {...options, onText(part) {
      if (own !== job) return;
      written += part;
      if (!box) { if (!written.trim() || mayAsk && maybeRequest(written)) return; box = own.partial = bubble("is-ai"); }
      if (!waiting) { waiting = true; setTimeout(draw, 60); }
    }}), text);
    // It says itself that this needs the internet: then the person is asked first.
    const wanted = mayAsk ? webRequest(answer.text) : null;
    if (wanted) { box?.remove(); own.partial = null; settle("Dafür brauche ich das Internet."); return {wanted}; }
    settle("Antwort geschrieben.");
    box ??= bubble("is-ai");
    box.replaceChildren(richText(answer.text, links), ...(learned.some(({kind}) => kind === "fact") ? [el("small", "Deine frühere Korrektur ist berücksichtigt.", "pgb-helper-ai")] : []));
    copies.set(box, answer.text);
    record.ai = answer.text;
    return box;
  }
  /** Without the language model a correction is simply shown again. */
  function ownCorrections(record) {
    const own = learning.forQuestion(record.text, scope()).filter(({kind}) => kind === "fact");
    if (own.length) { const box = reply("Das hast du dazu früher korrigiert:"); box.append(...own.map(({text}) => raw("p", text))); }
  }
  const act = {
    storage() {
      const names = host.storedFixtures();
      const box = reply("Öffne im Lichtpult über das Gerätesymbol „Lager öffnen“. Prüfe laufende Cues, bevor du „Zurück auf die Bühne“ oder „Alle zurück“ wählst. Die Adressen bleiben erhalten.");
      box.append(raw("p", names.length ? localize("Im Lager") + " (" + names.length + ") · " + names.slice(0,8).join(", ") + (names.length>8?" …":"") : localize("Lager ist leer")),
        chips([...(names.length ? [["Lager öffnen", () => host.openStorage()]] : []), ["Hilfe", () => host.openHelp("lager")]]));
    },
    webscan: () => reply("Drucke den A4-Messmarker bei 100 % und prüfe die Außenkante. Scanne den QR-Code im WLAN. Lege den Marker für Bodenmaße auf den Boden und für die Höhe an die Wand. Prüfe jede Schätzung. Auch externe LiDAR-Dateien kannst du öffnen.", chips([["LUMI WebScan",()=>host.webScan()],["Bühnenfoto mit LUMI",()=>void picture("stage")]])),
    venues: () => reply("Unter „Orte & Fotos“ kannst du einen Ort speichern oder einen Grundriss fotografieren. Auf einem Bühnenfoto suche ich nach Objekten. Prüfe meine Vorschläge und miss Breite, Länge und Höhe vor Ort.",chips([["LUMI WebScan",()=>host.webScan()],["Orte & Fotos",()=>host.openVenues()],["Bühnenfoto mit LUMI",()=>void picture("stage")]])),
    equipment: () => reply("Beim Botex MPX-405 im Empfangsmodus braucht Separate vier DMX-Adressen, Parallel nur eine. Ab Adresse 10 sind das 10 bis 13 oder nur 10. Recorder, Lichtpulte und Wings findest du als Vorlagen im Inventar und im Raumplan.", chips([["Botex MPX-405",()=>host.openLibrary("MPX-405")],["DMX-Dimmerpack",()=>host.openLibrary("Dimmerpack")],["Inventar",()=>host.openHelp("inventar")]])),
    photoTips: () => reply("Fotografiere das Typenschild gerade und ohne Blitz. Fülle das Bild mit Modell und Hersteller. Prüfe Adresse und Modus am Display, bevor du das Profil übernimmst.", link("Gerät per Foto prüfen",()=>host.openDevicePhoto())),
    tiers: () => reply("In den KI-Einstellungen findest du die Hardwareempfehlung für Basic, Standard und Pro. Wähle eine kleinere Stufe, wenn dein Rechner zu langsam reagiert.", link("Einstellungen",()=>host.openSettings())),
    windowHelp: () => reply("Über Ansicht und Vollbild wechselst du zurück ins Fenster. Unter Windows geht das auch mit F11. Im Vollbild findest du Minimieren und Schließen oben rechts."),
    identity: () => reply("Ich bin LUMI, deine Lichtassistenz in PGB Light. Ich helfe dir bei Fragen zu deinem Projekt, zu Geräten und zu Lichtszenen."),
    hello: () => welcome(), examples: () => welcome(), thanks: () => reply("Gern."),
    undo: () => last ? last.back().then(() => { if (!last) reply("Ich habe den letzten Schritt zurückgenommen."); }) : reply("Von mir gibt es gerade nichts zurückzunehmen. Nutze „Rückgängig“ im Menü „Bearbeiten“."),
    answer({answer}) {
      context.answer = answer;
      if (answer.cue) context.cue = answer.cue;
      const box = reply(answer.text, ...(answer.rows.length ? [list(answer.rows)] : [])), buttons = [];
      if (answer.fixtures?.length) buttons.push(link("In Design auswählen", () => host.open({kind: "design", ids: answer.fixtures.map(({id}) => id)})));
      if (answer.universe) buttons.push(link("Universum öffnen", () => host.open({kind: "universe", id: answer.universe})));
      if (answer.open) buttons.push(link("Öffnen", () => host.open(answer.open)));
      if (answer.openFirst) buttons.unshift(link("Öffnen", () => host.open(answer.openFirst)));
      if (buttons.length) box.append(chips(buttons));
      scroll();
    },
    fault, names, look, effect, paint, ask: askBack,
    place: ({plan}) => plan.moves.length ? place(plan) : reply(plan.notes[0] ?? "Dafür habe ich keinen Platz gefunden."),
    "place-who": () => reply("Solche Geräte habe ich im Projekt nicht gefunden. Nenne sie so, wie sie im Patch heißen."),
    stage: ({stage: read, text}) => stage(read, text),
    scene: ({text}) => { reply("Ich öffne „Szene beschreiben“ mit deinem Text."); host.openScene(text); },
    check: () => host.openCheck(),
    rename({fixtures, cue, name}) {
      if (cue) { proposal("Cue umbenennen", {kind: "names", open: {kind: "cue", id: cue.id}, draw: () => ({nodes: [raw("p", `${cue.name} → ${name}`)]}), apply() { host.renameCues([{id: cue.id, name}]); return null; }}); return; }
      proposal("Gerät umbenennen", {kind: "names", open: {kind: "fixture", id: fixtures[0].id}, draw: () => ({nodes: fixtures.map((fixture, index) => raw("p", `${fixture.name} → ${fixtures.length > 1 ? `${name} ${index + 1}` : name}`))}), apply() { host.rename(fixtures.map((fixture, index) => ({id: fixture.id, name: fixtures.length > 1 ? `${name} ${index + 1}` : name}))); return null; }});
    },
    group: ({fixtures, name}) => {
      const picked=new Set(fixtures.filter(fixture=>!fixture.groups?.includes(name)).map(fixture=>fixture.id));
      proposal("Gruppe", {kind:"names",open:{kind:"view",id:"patch"},draw(redraw) {
        const list=el("div","","pgb-helper-rows");
        for (const fixture of fixtures) {
          const label=el("label"), exists=fixture.groups?.includes(name);
          const check=Object.assign(el("input"),{type:"checkbox",checked:picked.has(fixture.id),disabled:exists===true});
          check.onchange=()=>{if(check.checked)picked.add(fixture.id);else picked.delete(fixture.id);redraw();};
          label.append(check,raw("b",fixture.name),raw("small",exists?localize("Bereits in der Gruppe"):(fixture.groups?.join(", ")||"—")+" → "+[...(fixture.groups??[]),name].join(", ")));
          list.append(label);
        }
        return {nodes:[raw("b",name),list],disabled:!picked.size};
      },apply(){host.group([...picked].map(id=>({id,group:name})));return null;}});
    },
    "add-fixture": (_, sentence) => addFixture(sentence),
    "which-cue"({change, only, text = null}) {
      const all = host.facts().cues;
      context.pending = text;
      if (!all.length) { reply("Im Projekt gibt es noch keinen Cue."); return; }
      const box = reply("Welchen Cue soll ich ändern?"), pick = select([["", "Cue wählen …"], ...all.map(cue => [cue.id, `${cue.name}${cue.page ? ` · ${cue.page.name}` : ""}`, true])], "", "Cue", id => { if (id) { pick.disabled = true; const cue = all.find(cue => cue.id === id); if (change) look({change, only, cue}); else askBack({about: "cue", cue, text: null}); } });
      box.append(pick);
    },
    switch: ({cue}) => reply("Licht schaltest immer du selbst. Ich zeige dir nur die Stelle.", link(cue ? "Cue zeigen" : "Live öffnen", () => host.open(cue ? {kind: "cue", id: cue.id} : {kind: "view", id: "live"}))),
    delete: ({fixtures, cue}) => reply("Löschen musst du selbst. Ich zeige dir die Stelle.", link("Öffnen", () => host.open(cue ? {kind: "cue", id: cue.id} : fixtures.length ? {kind: "fixture", id: fixtures[0].id} : {kind: "view", id: "stage"})))
  };
  /* ---------- own messages can be changed ---------- */
  function message(text) {
    const node = bubble("is-me"), record = {node, text, context: {...context}, docs: [...docs]};
    sent.push(record);
    showMessage(record);
    return record;
  }
  function showMessage(record, changed = false) {
    const edit = button("Nachricht bearbeiten", () => editMessage(record), "is-icon pgb-helper-edit", "edit");
    record.node.classList.remove("is-editing");
    record.node.replaceChildren(raw("p", record.text), ...(record.docs.length ? [raw("small", record.docs.map(({name}) => name).join(", "))] : []), ...(changed ? [el("small", "Nachträglich geändert")] : []), edit);
  }
  function editMessage(record) {
    // Still working on an answer: it is not needed any more, the changed message gets a new one.
    const dropped = Boolean(job);
    if (job) drop();
    const field = Object.assign(document.createElement("textarea"), {value: record.text, maxLength: 1000, rows: 2}), row = el("div", "", "pgb-helper-chips");
    const back = () => { showMessage(record, record.changed); input.focus({preventScroll: true}); if (dropped) void resend(record, record.text, {again: false}); };
    const go = () => { const text = field.value.trim(); if (!text) return; void resend(record, text); input.focus({preventScroll: true}); };
    field.setAttribute("aria-label", "Nachricht bearbeiten");
    field.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); go(); } else if (event.key === "Escape") { event.preventDefault(); back(); } });
    row.append(button("Abbrechen", back), button("Senden", go, "lk-primary"));
    record.node.classList.add("is-editing");
    record.node.replaceChildren(field, row);
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
  /** The conversation goes on from the changed message. What was taken over stays, with its "Rückgängig". */
  async function resend(record, text, {again = text === record.text, files: kept = record.docs} = {}) {
    if (job) drop();
    run++;
    for (let node = record.node.nextElementSibling; node;) { const next = node.nextElementSibling; if (!node.classList.contains("is-applied")) node.remove(); node = next; }
    sent = sent.slice(0, sent.indexOf(record) + 1);
    context = {...record.context};
    docs = [...kept];
    drawFiles();
    Object.assign(record, {docs: [...kept], changed: record.changed || text !== record.text, text, again, ai: "", meant: "", bar: null, vote: ""});
    showMessage(record, record.changed);
    // Applied cards of the old conversation move above the changed message, so the new answer follows it.
    while (record.node.nextElementSibling) record.node.before(record.node.nextElementSibling);
    await answerTo(record);
  }
  async function handle(sentence) {
    const text = sentence.trim();
    if (!text || job) return;
    if (space.changed()) reset();
    await answerTo(message(text));
  }
  /** Every answer takes at least this long; meanwhile the steps show what happens. */
  const patience = 5000;
  /** Waits until the work has taken so many milliseconds. */
  async function until(time) {
    const mine = run, own = job, rest = own ? own.started + time - performance.now() : 0;
    if (rest > 0) await new Promise(resolve => { const timer = setTimeout(resolve, rest); own.abort.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, {once: true}); });
    if (mine !== run) throw gone();
  }
  const plans = {effect: "Ich stelle den Effekt zusammen: Art, Farben und Tempo.", look: "Ich rechne die Änderung aus und vergleiche vorher und nachher.", paint: "Ich stelle die neue Lichtstimmung zusammen.", place: "Ich rechne Abstände und Platz auf der Traverse aus.", stage: "Ich suche freie Plätze im Bühnenplan.",
    fault: "Ich gehe die häufigsten Ursachen durch.", names: "Ich prüfe die Namen.", rename: "Ich prüfe die Namen.", group: "Ich prüfe die Gruppen.", answer: "Ich stelle die Antwort zusammen.", ask: "Mir fehlt noch etwas, ich frage nach.", "which-cue": "Mir fehlt noch etwas, ich frage nach.", switch: "Ich suche die passende Stelle.", delete: "Ich suche die passende Stelle."};
  const vague = new Set([null, "ask", "answer", "which-cue"]);
  /** The sentence; if it only answers the question before, both together. */
  function reading(text, facts, before) {
    const alone = understand(text, facts, context);
    if (!before || !(vague.has(alone.intent) || alone.intent === "effect" && alone.wish.colors.length + Boolean(alone.wish.color) === 0) || isQuestion(text) || text.split(/\s+/).length > 5) return {result: alone, text};
    const whole = `${before.replace(/[.!?\s]+$/, "")} ${text}`, both = understand(whole, facts, context);
    return vague.has(both.intent) ? {result: alone, text} : {result: both, text: whole, joined: true};
  }
  function prepareTeam() {
    const plan=preparation(host.facts(),uiLanguage,host.workFindings?.() ?? []), existing=new Set((host.work?.().tasks??[]).map(row=>row.key));
    const selected=new Set(plan.rows.filter(row=>!existing.has(row.key)).map(row=>row.key));
    proposal(plan.title,{kind:"work",lead:"Aufgabenentwurf für das Team",draw(redraw){
      const list=el("div","","pgb-helper-rows");
      for(const row of plan.rows){
        const already=existing.has(row.key), line=el("label"),check=Object.assign(el("input"),{type:"checkbox",checked:selected.has(row.key),disabled:already});
        check.onchange=()=>{if(check.checked)selected.add(row.key);else selected.delete(row.key);redraw();};
        line.append(check,raw("b",row.title),raw("small",row.detail+" · "+row.source));
        list.append(line);
      }
      return {nodes:[list],disabled:!selected.size};
    },apply(){
      host.writeWork(addPrepared(host.work(),plan.rows.filter(row=>selected.has(row.key))));
      return {more:[link("Teamboard öffnen",()=>workBoard.open())]};
    }});
  }
  const answerTo = record => during(async () => {
    const mine = run, before = context.pending;
    context.pending = null;
    try {
      if (!docs.length && !webWish(record.text) && host.work) {
        const question=record.text.trim();
        const focus=readWorkContext();
        if (/^(?:inventarentwurf|inventory draft)(?:\s*[:–-]?\s*(.*))$/i.test(question) && host.openInventoryDraft) {
          const project=host.projectId(), fixture=contextualFixture(focus,host.facts());
          const name=question.replace(/^(?:inventarentwurf|inventory draft)\s*[:–-]?\s*/i,"").trim() || fixture?.name || "";
          const box=reply(localize("Prüfe den Eintrag im Inventarformular. Du speicherst ihn dort selbst."));
          if(name)box.append(raw("b",name));
          box.append(chips([[localize("Inventarentwurf öffnen"),guard(()=>{if(host.projectId()===project)host.openInventoryDraft({name,maker:fixture?.manufacturer,model:fixture?.model});})]]));
          return;
        }
        const knowledge=/^(?:fürs team merken|für das team merken|teamwissen ergänzen|share with team)\s*[:–-]?\s+(.+)/is.exec(question);
        if(knowledge){
          reply(localize("Prüfe den Wissenseintrag vor dem Speichern."),chips([[localize("Teamwissen öffnen"),()=>workBoard.open("notes",{title:knowledge[1].slice(0,120),detail:knowledge[1]})]]));
          scroll();return;
        }
        if (/^(?:teamboard|aufgaben fürs team|teamaufgaben|team tasks|dienstübergabe|handover)\s*[?!.]?$/i.test(question)) {
          const mode=/übergabe|handover/i.test(question)?"handover":"tasks";
          reply(localize("Im Teamboard kannst du Aufgaben und Übergaben weiterbearbeiten."),chips([[localize("Teamboard öffnen"),()=>workBoard.open(mode)]]));
          scroll();return;
        }
        if (/^(?:bereite\b.*(?:sonntag|gottesdienst|veranstaltung)|(?:was|welche).*vor sonntag.*prüf|checkliste (?:für|vor)\b|prepare (?:sunday|the service)|event checklist)/i.test(question)) {prepareTeam();return;}
        if (evidenceCard({host,message:question,context:focus,reply,chips})) {scroll();return;}
      }
      if (!docs.length && !webWish(record.text)) {
        const ids = transitionQuery(record.text, host.facts());
        if (ids) { inspectTransition({host, ids, reply, chips, language:uiLanguage}); scroll(); return; }
      }
      if (!docs.length && !webWish(record.text) && /^(?:vergleich|szenenvergleich|cue-vergleich|compare|scene comparison)/i.test(record.text)) {
        const ids=comparisonQuery(record.text,host.facts());
        if (ids) {compareScenes({host,ids,chips,raw,select,reply,language:uiLanguage});scroll();return;}
      }
      if (!docs.length && !webWish(record.text) && isDiagnosis(record.text)) {
        lightDiagnostic({host,text:record.text,chips,raw,select,reply,fault,language:uiLanguage});
        scroll();
        return;
      }
      if (!docs.length && /^wled(?: steuern| öffnen)?[.!?]?$/i.test(record.text)) {
        reply(uiLanguage==="en" ? "Direct WLED commands are independent. You can link one device to the master and blackout for this session." : "WLED lässt sich direkt steuern. Du kannst ein Gerät für diese Sitzung mit Master und Blackout koppeln.",chips([["WLED",()=>host.openWled()]]));
        return;
      }
      const order=orderDraftText(record.text,docs);
      if (order!==null && host.openOrder) {
        reply(uiLanguage==="en" ? "Review the proposed cue list before creating it. Playback stays off." :
          "Prüfe den Ablauf und die vorgeschlagenen Szenen. Du entscheidest, welche du anlegst. Es wird kein Licht eingeschaltet.",
          chips([["Ablauf einlesen",()=>host.openOrder(order)]]));
        return;
      }
      if (!docs.length && !webWish(record.text) && await space.respond(record.text,job.abort.signal)) return;
      if (mine!==run) return;
      if (docs.length && /^(?:prüfe|prufe|vergleiche|compare|check)\b/i.test(record.text) && /\bpatch\b/i.test(record.text)) {
        compareDocumentPatch(readWorkContext());return;
      }
      if (docs.length) { await askDocument(record.text, record); await until(patience); return; }
      step("Ich lese deine Nachricht.", "type");
      const meant = learning.meaning(record.text), facts = host.facts();
      const fixture=contextualFixture(readWorkContext(),facts);
      const phrased=!meant && fixture ? record.text.replace(/\b(?:diese[snr]? (?:gerät|leuchte|scheinwerfer)|this (?:fixture|light))\b/gi,fixture.name) : record.text;
      const {text: clear, read} = corrected(meant ?? phrased, facts);
      const online = webWish(record.text);
      if (online) { step("Dafür brauche ich das Internet.", "external"); await until(patience); askWeb(online.url ? online : {...online, question: record.text}, record); return; }
      if (meant) reply(`Du meinst damit: „${meant}“`).append(el("small", "Aus deinem Feedback gelernt.", "pgb-helper-ai"));
      for (const [written, word] of read.slice(0, 3)) step(`„${written}“ lese ich als „${word}“.`, "edit");
      const {result, text, joined} = reading(clear, facts, before);
      if (joined) step("Ich nehme deine Nachricht davor dazu.", "history");
      // "Neu generieren" asks the language model, if it is there, instead of giving the same answer again.
      const fresh = record.again && !meant && result.intent !== "undo" && await host.aiReady();
      if (mine !== run) return;
      if (result.intent && !fresh) {
        const icons = {effect:"effect", look:"lamp", paint:"palette", place:"ruler", stage:"stage", undo:"undo",
          fault:"wrench", group:"layers", names:"edit", answer:"book", check:"checklist"};
        step(plans[result.intent] ?? "Ich bereite die Antwort vor.", icons[result.intent]);
        // The same answer a second time helps nobody: ask what is missing instead.
        const print = result.intent === "answer" ? JSON.stringify([result.answer.text, result.answer.rows]) : null, repeated = print && print === context.printed && !record.again;
        context.printed = print;
        if (repeated) { reply(result.answer.design ? result.answer.text : "Das habe ich dir gerade schon gezeigt. Sag mir bitte genauer, was du brauchst."); askBack(result.answer.fixtures?.length ? {about: "fixtures", fixtures: result.answer.fixtures, text} : {about: null, text}); return; }
        await act[result.intent]({text, ...result}, text);
        if (result.intent === "answer") ownCorrections(record);
        return;
      }
      await unknown(text, facts, record);
      await until(patience);
    } catch (error) { if (!error.gone && mine === run) fail(error); }
  });
  /** A passage of the manual: its first paragraphs and the first steps. */
  function manualText([body = "", ...steps]) {
    const words = body.length > 420 ? `${body.slice(0, 420).replace(/\s\S*$/, "")} …` : body;
    return richText([words, steps.slice(0, 8).map((step, index) => `${index + 1}. ${step}`).join("\n")].filter(Boolean).join("\n\n"));
  }

  /* ---------- internet: never without asking ---------- */
  /** Card that asks before anything leaves this computer. wish: {query, question} or {url, question}. */
  function askWeb(wish, record, before = "") {
    if (!host.webAllowed()) { reply("Dafür müsste ich im Internet nachsehen. Das ist unter Einstellungen → KI ausgeschaltet."); return; }
    const card = bubble("is-card is-web"), foot = el("footer"), field = wish.url ? null : Object.assign(document.createElement("input"), {type: "text", value: wish.query, maxLength: 200});
    const allow = button("Erlauben", () => {
      const query = field?.value.trim();
      if (job || field && !query) return;
      card.classList.add("is-done");
      if (field) field.disabled = true;
      foot.replaceChildren(el("span", "Erlaubt, nur für dieses Mal.", "is-ok"));
      void lookUp(wish.url ? wish : {...wish, query}, record);
    }, "lk-primary");
    const refuse = button("Ablehnen", () => { card.classList.add("is-done"); if (field) field.disabled = true; foot.replaceChildren(el("span", "Abgelehnt. Es wurde nichts gesendet.")); });
    foot.append(allow, refuse);
    card.append(...(before ? [said("p", before)] : []), el("h3", wish.url ? "Darf ich diese Webseite öffnen?" : "Darf ich im Internet nachsehen?"));
    if (field) {
      field.setAttribute("aria-label", "Suchtext");
      field.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); allow.click(); } });
      card.append(el("p", "Ich suche bei Wikipedia, DuckDuckGo und in der Open Fixture Library. Gesendet wird nur dieser Text:"), field);
    } else card.append(raw("b", wish.url));
    card.append(el("p", "Aus deinem Projekt wird nichts übertragen.", "pgb-helper-hint"), foot);
    scroll();
    allow.focus({preventScroll: true});
  }
  const sourceList = sources => { const box = el("div", "", "pgb-helper-sources"); box.append(el("b", "Quellen"), ...sources.map((source, index) => { const line = el("p"); line.append(raw("span", `${index + 1}. `), webLink(source.title, source.url), raw("small", ` ${source.site}`)); return line; })); return box; };
  const webLink = (label, url) => { const node = raw("a", label); node.href = url; node.title = url; node.addEventListener("click", event => { event.preventDefault(); host.openUrl(url); }); return node; };
  /** Allowed: looks it up and answers. */
  const lookUp = (wish, record) => during(async () => {
    const mine = run;
    try {
      if (wish.url) {
        const page = await thinkingless(options => host.request("web-read", {url: wish.url}, options), "Ich lese die Webseite …");
        settle(page.pages.length > 1 ? `„${page.title}“ gelesen, ${page.pages.length} Seiten.` : `„${page.title}“ gelesen.`);
        keepDocument({name: page.title, url: page.url, pages: page.pages, cut: false});
        if (wish.question.split(/\s+/).filter(Boolean).length > 1 && isQuestion(wish.question) || /\b(?:sag|zeig|nenn|erklar|fass|wie|was|wo|welche)/.test(plain(wish.question))) await askDocument(wish.question, record);
        await until(patience);
        return;
      }
      const {sources} = await thinkingless(options => host.request("web-search", {query: wish.query, language: uiLanguage}, options), `Ich suche im Internet nach „${wish.query}“ …`);
      settle(sources.length === 1 ? "Eine passende Seite gefunden." : sources.length ? `${sources.length} passende Seiten gefunden.` : "Nichts Passendes gefunden.");
      const more = link("Im Browser weitersuchen", () => host.openUrl(browserSearch(wish.query))), read = sources.filter(({text}) => text);
      if (read.length && await host.aiReady()) {
        const box = await write("web-answer", {question: wish.question || wish.query, sources: read}, record, "Ich lese die Fundstellen und schreibe die Antwort …", {sources: read});
        await until(patience);
        box.append(sourceList(read), chips([more]));
        return;
      }
      await until(patience);
      if (mine !== run) return;
      if (!sources.length) { reply("Dazu finde ich nichts Passendes. Ändere die Suchwörter oder suche im Browser weiter.").append(chips([more])); return; }
      const box = reply("Das habe ich im Internet gefunden:");
      box.append(...sources.slice(0, 4).map(source => { const part = el("div", "", "pgb-helper-manual"), text = source.text.length > 360 ? `${source.text.slice(0, 360).replace(/\s\S*$/, "")} …` : source.text; part.append(webLink(source.title, source.url), ...(text ? [raw("p", text)] : []), raw("small", source.site)); return part; }), chips([more]));
      scroll();
    } catch (error) { if (!error.gone && mine === run) fail(error); }
  });
  /** One request with its step, without the language model: the DMX output may go on meanwhile. */
  async function thinkingless(call, text) {
    const mine = run, own = job;
    step(text, "external");
    try { const value = await call({signal: own.abort.signal}); if (mine !== run) throw gone(); return value; }
    catch (error) { throw mine !== run || own.abort.signal.aborted ? gone() : error; }
  }
  const some = (count, one, many) => localize(count === 1 ? one : `${count} ${many}`);
  /** The rules did not get it: the manual, and the language model if it is there and the output is off. */
  async function unknown(text, facts, record) {
    const mine = run;
    const [manual, ready] = await Promise.all([host.manual(),host.aiReady()]);
    const hits = manualHits(text,manual);
    if (mine !== run) throw gone();
    let trouble = "";
    if (ready) {
      try {
        // A question goes straight to the answer; anything else is first turned into a command, if it is one.
        const asks = isQuestion(text), {kind, sentence} = asks ? {kind: "question"} : await thinking(options => host.request("intent", {text, again: record.again === true, examples: learning.examples(text), fixtures: facts.fixtures.map(({name}) => name), cues: facts.cues.map(({name}) => name), objects: [...new Set(facts.overlays.map(({name}) => name))]}, options), `Ich überlege, was du mit „${text.length > 60 ? `${text.slice(0, 57)}…` : text}“ meinst …`);
        if (!["question", "other"].includes(kind) && sentence) {
          const again = understand(sentence, facts, context);
          if (again.intent && !["answer", "switch", "delete"].includes(again.intent)) {
            settle(`Verstanden als: „${sentence}“`);
            record.meant = sentence;
            await until(patience);
            await act[again.intent](again, sentence);
            return;
          }
        }
        // A short command that nobody understands: ask back instead of guessing.
        if (!asks && (kind !== "question" || /^(?:bitte |please )?(?:mach|stell|setz|bau|änder|gestalt|verbesser|make|change|build|set)/i.test(text)) && text.split(/\s+/).length <= 8) {
          settle("Das ist mir noch nicht klar.");
          step("Mir fehlt noch etwas, ich frage nach.", "info");
          await until(patience);
          askBack({about: null, text});
          return;
        }
        if (!asks) settle("Das ist keine Aufgabe für das Pult, ich beantworte es.");
        step(`Ich sehe in deinem Projekt nach: ${some(facts.fixtures.length, "ein Gerät", "Geräte")}, ${some(facts.cues.length, "ein Cue", "Cues")}, ${some(facts.overlays.length, "ein Objekt", "Objekte")}.`, "projects");
        if (hits.length) step(`Im Handbuch passt das Kapitel „${hits[0].chapterTitle}“.`, "book");
        const box = await write("ask", {text, facts: factsText(text, facts), manual: hits.map(hit => `${hit.title}: ${hit.text}`).join("\n\n")}, record, "Ich schreibe die Antwort …", {mayAsk: true});
        if (box.wanted) { await until(patience); askWeb({query: box.wanted, question: text}, record); return; }
        const further = hits.length ? [link(`${localize("Im Handbuch")}: ${hits[0].chapterTitle}`, () => host.openHelp(hits[0].chapter), true)] : [];
        if (host.webAllowed() && searchWords(text) && /steht nicht in (?:deinem|dem) Projekt|not in (?:your|the) project/i.test(box.textContent)) further.push(["Im Internet nachsehen", () => askWeb({query: searchWords(text), question: text}, record)]);
        if (further.length) box.append(chips(further));
        const evidence = el("details","","pgb-helper-sources");
        evidence.append(el("summary","Grundlage der KI-Antwort"),raw("p",localize("Projekt und Pultstatus zum Zeitpunkt der Frage")));
        for (const hit of hits.slice(0,4)) evidence.append(link(hit.chapterTitle+" · "+hit.title,()=>host.openHelp(hit.chapter),true));
        box.append(evidence);
        return;
      } catch (error) { if (error.gone) throw error; trouble = error.message; }
    }
    step(hits.length ? `Im Handbuch passt das Kapitel „${hits[0].chapterTitle}“.` : "Mir fehlt noch etwas, ich frage nach.", hits.length ? "book" : "info");
    await until(patience);
    if (hits.length && (isQuestion(text) || text.split(/\s+/).length > 2)) {
      const box = reply(trouble || "Das steht dazu im Handbuch:");
      box.append(...hits.slice(0, 2).map(hit => { const part = el("div", "", "pgb-helper-manual"); part.append(raw("b", hit.title), manualText(hit.parts), link("Im Handbuch lesen", () => host.openHelp(hit.chapter))); return part; }));
      if (isQuestion(text) && host.webAllowed()) box.append(chips([["Im Internet nachsehen", () => askWeb({query: searchWords(text), question: text}, record)]]));
    } else if (trouble) reply(trouble);
    else if (isQuestion(text) && host.webAllowed() && searchWords(text)) askWeb({query: searchWords(text), question: text}, record, "Das steht weder in deinem Projekt noch im Handbuch.");
    else askBack({about: null, text});
    if (!ready && !trouble) feed.lastElementChild.append(el("small", "Mit der eingebauten KI verstehe ich mehr. Du kannst sie unter Einstellungen → KI laden.", "pgb-helper-ai"));
    scroll();
  }

  /* ---------- copy, again, feedback ---------- */
  /** Bubbles between a message and the next one. */
  const answersOf = record => { const list = []; for (let node = record.node.nextElementSibling; node && !node.matches(".is-me,.is-file"); node = node.nextElementSibling) if (node.classList.contains("pgb-helper-said")) list.push(node); return list; };
  const wordsIn = node => copies.has(node) ? plainText(copies.get(node)) : [...node.querySelectorAll("h3,p,li,pre,tr,.pgb-helper-look small")].filter(part => !part.closest("footer") && !part.parentElement.closest("li,p,pre")).map(part => part.innerText.trim()).filter(Boolean).join("\n");
  /** The row below an answer moves along when something is added to it. */
  function placeBar(record) {
    const nodes = answersOf(record), end = nodes.at(-1);
    if (!end || !record.node.isConnected) return;
    record.bar ??= barFor(record);
    if (end.nextElementSibling !== record.bar) end.after(record.bar);
    scroll(false);
  }
  function barFor(record) {
    const bar = el("div", "", "pgb-helper-bar"), note = el("small"), tell = text => { note.textContent = text; };
    note.setAttribute("role", "status");
    const copy = button("Kopieren", async () => { try { await navigator.clipboard.writeText(answersOf(record).map(wordsIn).filter(Boolean).join("\n\n")); tell("Kopiert."); } catch { tell("Kopieren ist hier nicht möglich."); } setTimeout(() => { if (/^(?:Kopiert|Copied)/.test(note.textContent)) tell(""); }, 2000); }, "is-icon", "copy");
    const again = button("Neu generieren", () => void resend(record, record.text, {again: true}), "is-icon", "refresh");
    const good = button("Gute Antwort", () => vote("good"), "is-icon", "thumbUp"), bad = button("Schlechte Antwort", () => vote("bad"), "is-icon", "thumbDown");
    const show = () => { good.setAttribute("aria-pressed", String(record.vote === "good")); bad.setAttribute("aria-pressed", String(record.vote === "bad")); };
    function vote(value) {
      if (value === "bad") { record.vote = "bad"; show(); tell(""); feedback(record); return; }
      record.vote = "good";
      show();
      // A sentence only the language model understood is understood at once from now on.
      const kept = record.meant ? learning.add({kind: "meaning", question: record.text, text: record.meant}) : record.ai ? learning.add({kind: "good", question: record.text, text: record.ai, scope: scopeOf(record)}) : null;
      tell(kept ? "Danke, das merke ich mir." : "Danke für dein Feedback.");
    }
    show();
    const remember=button(uiLanguage==="en"?"Remember":"Merken",()=>space.edit({title:record.text.slice(0,90),text:answersOf(record).map(wordsIn).join("\n").slice(0,12000)}));
    const teamNote=button(uiLanguage==="en"?"Save for the team":"Fürs Team merken",()=>{
      const detail=answersOf(record).map(wordsIn).filter(Boolean).join("\n").slice(0,3000);
      if(detail) workBoard.open("notes",{title:record.text.slice(0,120),detail,source:localize("LUMI-Antwort · vor Übernahme prüfen")});
    });
    bar.append(copy, again, good, bad, remember, ...(host.work?[teamNote]:[]), note);
    return bar;
  }
  const scopeOf = record => record.docs.length ? `datei:${record.docs.map(({name}) => name).sort().join("|")}` : `projekt:${host.projectId()}`;
  function feedback(record) {
    feed.querySelector(".pgb-helper-feedback")?.remove();
    const card = el("form", "", "pgb-helper-said is-card pgb-helper-feedback"), choices = [...(record.docs.length ? [] : [["meaning", "Falsch verstanden"]]), ["fact", "Der Inhalt stimmt nicht"], ...(record.ai ? [["short", "Zu lang"], ["long", "Zu kurz"]] : [])], field = Object.assign(document.createElement("textarea"), {rows: 2, maxLength: 500}), label = el("label"), row = el("div", "", "pgb-helper-chips"), foot = el("footer"), note = el("p", "", "pgb-helper-status");
    let kind = choices[0][0];
    const title = el("span"), buttons = choices.map(([id, text]) => { const node = button(text, () => { kind = id; draw(); field.focus(); }); node.dataset.kind = id; return node; });
    function draw() {
      for (const node of buttons) node.setAttribute("aria-pressed", String(node.dataset.kind === kind));
      label.hidden = ["short", "long"].includes(kind);
      title.textContent = kind === "meaning" ? "Was hast du gemeint?" : "Was wäre richtig? (freiwillig)";
      field.placeholder = localize(kind === "meaning" ? "z. B. Mach die Predigt etwas wärmer" : "z. B. Das Gerät hat 8 Kanäle, nicht 6.");
    }
    label.append(title, field);
    row.append(...buttons);
    note.setAttribute("role", "status");
    const cancel = button("Abbrechen", () => { card.remove(); input.focus({preventScroll: true}); }), go = button(learning.on ? "Merken und neu versuchen" : "Neu versuchen", () => {}, "lk-primary");
    go.type = "submit";
    foot.append(go, cancel);
    card.append(el("h3", "Was war nicht gut?"), row, label, note, foot, el("small", learning.on ? host.cloud() ? "Wird in der Cloud eurer Organisation gespeichert und hilft allen im Team. Schreibe nichts Vertrauliches hinein. Unter Einstellungen → KI kannst du es ansehen und löschen." : "Bleibt auf diesem Computer. Unter Einstellungen → KI kannst du es ansehen und löschen." : "Lernen aus Feedback ist unter Einstellungen → KI ausgeschaltet.", "pgb-helper-ai"));
    card.addEventListener("submit", event => {
      event.preventDefault();
      const text = field.value.trim();
      if (kind === "meaning") {
        if (!text) { note.textContent = "Schreib kurz, was du gemeint hast."; field.focus(); return; }
        card.remove();
        // Remembered or, if learning is off, just asked the other way.
        if (learning.add({kind: "meaning", question: record.text, text})) void resend(record, record.text); else void resend(record, text);
        return;
      }
      if (kind === "fact" && text) learning.add({kind: "fact", question: record.text, text, scope: scopeOf(record)});
      if (["short", "long"].includes(kind)) learning.add({kind: "style", question: "", text: kind});
      card.remove();
      void resend(record, record.text, {again: true});
    });
    field.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); card.requestSubmit(); } });
    draw();
    (record.bar ?? record.node).after(card);
    card.scrollIntoView({block: "nearest"});
    field.focus({preventScroll: true});
  }
  // While something is being worked on, only reading is possible.
  feed.addEventListener("click", event => { if (job && event.target.closest("button") && !event.target.closest(".pgb-helper-edit,.is-editing")) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);

  /* ---------- panel ---------- */
  function submit(event) { event?.preventDefault(); const text = input.value; if (!text.trim() || job) return; input.value = ""; void handle(text); }
  form.addEventListener("submit", submit);
  input.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Enter" && !event.shiftKey && !event.isComposing) submit(event); else if (event.key === "Escape") { event.preventDefault(); if (job) stop(); else hide(); } else if (event.key === "ArrowUp" && !input.value && sent.length && !job) { event.preventDefault(); editMessage(sent.at(-1)); } });
  input.addEventListener("paste", event => { const pasted = [...event.clipboardData?.files ?? []]; if (pasted.length) { event.preventDefault(); void addFiles(pasted); } });
  for (const kind of ["dragenter", "dragover"]) panel.addEventListener(kind, event => { if (job || ![...event.dataTransfer?.types ?? []].includes("Files")) return; event.preventDefault(); event.stopPropagation(); panel.classList.add("is-drop"); });
  panel.addEventListener("dragleave", event => { if (!panel.contains(event.relatedTarget)) panel.classList.remove("is-drop"); });
  panel.addEventListener("drop", event => { panel.classList.remove("is-drop"); const dropped = [...event.dataTransfer?.files ?? []]; if (!dropped.length) return; event.preventDefault(); event.stopPropagation(); void addFiles(dropped); });
  panel.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Escape") { event.preventDefault(); if (job) stop(); else hide(); } });
  function photoChoices(images){
    photoActions({images,host,bubble,chips,reply,guard,thinking,during,paint,keepDocument,message,visionName:space.visionName});
  }
  function readChat(){
    return sent.map(record=>{
      if(record.node.isConnected) record.savedAnswer=answersOf(record).map(wordsIn).filter(Boolean).join("\n\n");
      return {question:record.text,answer:record.savedAnswer||"",files:record.docs.map(d=>d.name)};
    });
  }
  function restore(messages){
    reset();
    if(messages.length)feed.replaceChildren();
    for(const entry of messages){
      const record=message(entry.question);
      record.savedAnswer=entry.answer;
      const node=bubble();
      node.append(raw("pre",entry.answer));
      if(entry.files?.length)node.append(raw("small",(uiLanguage==="en"?"Reattach files to ask again · ":"Für neue Fragen erneut anhängen · ")+entry.files.join(", ")));
      placeBar(record);
    }
    scroll();input.focus();
  }
  let focusMode="auto", focusScope="";
  const focusControl=Object.assign(el("select","","lumi-context"),{ariaLabel:localize("Kontext für LUMI")});
  function readWorkContext(){
    if(focusMode==="project") return null;
    if(focusMode==="auto") return host.workContext?.();
    const fixture=host.facts().fixtures.find(row=>row.id===focusMode);
    return fixture ? {kind:"fixture",id:fixture.id,label:fixture.name} : null;
  }
  function refreshContext(){
    const scope=host.projectId();
    if(scope!==focusScope){focusScope=scope;focusMode="auto";focusControl.value="auto";if(workBoard.isOpen())workBoard.close();}
    const context=host.workContext?.(), caption=context?.label ? localize("Kontext")+" · "+context.label : localize("Projektkontext");
    if(focusControl.options[0]?.textContent!==caption) focusControl.options[0].textContent=caption;
  }
  function contextOptions(){
    if(!host.workContext) return;
    refreshContext();
    const fixtures=host.facts().fixtures;
    focusControl.replaceChildren(new Option("", "auto"),new Option(localize("Nur Projekt"), "project"),
      ...fixtures.map(row=>new Option(row.name,row.id)));
    if(!["auto","project"].includes(focusMode) && !fixtures.some(row=>row.id===focusMode)) focusMode="auto";
    focusControl.value=focusMode;
    refreshContext();
  }
  focusControl.append(new Option(localize("Projektkontext"),"auto"),new Option(localize("Nur Projekt"),"project"));
  focusControl.onchange=()=>{focusMode=focusControl.value;};
  const workBoard=mountLumiWork({root,host});
  const team=button("Teamboard",()=>{if(!job)workBoard.open();},"","team");
  const focusBar=el("div","","lumi-toolbar lumi-work-toolbar");
  focusBar.append(focusControl,team);
  const space=mountLumiSpace({panel,root,head,title,host,restore,readChat,reply,chips,busy:()=>Boolean(job),
    detach:id=>{
      docs=docs.filter(d=>d.storedId!==id);
      for(const record of sent) record.docs=record.docs.filter(d=>d.storedId!==id);
      drawFiles();
    },
    attach:doc=>doc?keepDocument(doc):chooser.click()});
  head.after(focusBar);
  setInterval(()=>{if(!panel.hidden)refreshContext();},450);
  function hide() { if(workBoard.isOpen())workBoard.close(); if(space.dialogOpen())space.close(); if (panel.hidden) return; panel.hidden = true; root.dataset.helper = "false"; api.onToggle?.(false); opener?.focus?.({preventScroll: true}); opener = null; }
  const api = {
    stagePhoto() { api.open(); return picture("stage"); },
    open(text = "") { if(space.changed())reset(); void space.model(); contextOptions(); opener ??= document.activeElement; if (!feed.childElementCount) welcome(); else if (panel.hidden && greeted && feed.children.length === 1 && feed.firstElementChild === greeted) { feed.replaceChildren(); welcome(); } panel.hidden = false; root.dataset.helper = "true"; api.onToggle?.(true); if (text) void handle(text); input.focus({preventScroll: true}); scroll(); },
    toggle() { if (panel.hidden) api.open(); else hide(); },
    checkScope(){if(space.changed() && !panel.hidden)reset();},
    close: hide, get shown() { return !panel.hidden; },
    /** Another project was opened: proposals of the one before must not reach it. */
    reset, onToggle: null, ask: handle
  };
  return api;
}
