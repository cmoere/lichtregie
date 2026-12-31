// Dialogs for drafts from photos and descriptions. They only prepare suggestions; the callbacks
// apply them after the user confirms, and none of them reaches the DMX output.
import {localize, uiLanguage, uiLocale} from "./i18n.mjs";
import {attachPhonePhoto} from "./phone-photo.mjs";
import {compareDisplay, matchProfiles, readDisplay} from "./photo-match.mjs";
import {readSegments} from "./segment-digits.mjs";
import {describeRig, draftChanges, keywordDraft, normalizeDraft} from "./scene-draft.mjs";
import {cleanItems, orderKindNames, parseOrder, planScenes} from "./service-order.mjs";
import {boxAround, findLabels, findWalls, straighten} from "./floor-plan.mjs";
import {objectKinds} from "./room-model.mjs";

const el = (tag, text = "", className = "") => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (label, run, className = "") => {
  const node = el("button", label, className);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
};
const named = (tag, text) => { const node = el(tag, text); node.dataset.localized = ""; return node; };
const input = (type, value, attributes = {}) => Object.assign(document.createElement("input"), {type, value: value ?? "", ...attributes});
const labelled = (text, control) => { const node = el("label"); node.append(el("span", text), control); return node; };
const select = (options, value) => { const node = document.createElement("select"); node.append(...options.map(([id, text, raw]) => { const option = new Option(raw ? text : localize(text), id, false, id === value); return option; })); return node; };
export const fileData = file => readBase64(file);
const readBase64 = async file => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(text);
};

function dialogShell(title) {
  const dialog = el("dialog", "", "pgb-ai-dialog");
  const heading = el("h2", title);
  heading.id = `pgb-ai-${crypto.randomUUID().slice(0, 8)}`;
  dialog.setAttribute("aria-labelledby", heading.id);
  const body = el("div", "", "pgb-ai-body");
  const status = el("p", "", "pgb-ai-status");
  status.setAttribute("role", "status");
  const actions = el("div", "", "lp-dialog-actions");
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.append(heading, body, status, actions);
  dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
  (document.querySelector("#lps") ?? document.body).append(dialog);
  dialog.showModal();
  return {dialog, body, status, actions, close};
}
/** Runs a step with disabled buttons and a readable error. */
async function working(shell, text, run) {
  const controls = [...shell.dialog.querySelectorAll("button")].filter(node => !node.disabled);
  shell.status.textContent = text;
  for (const node of controls) node.disabled = true;
  try { const result = await run(); shell.status.textContent = ""; return result; }
  catch (error) { shell.status.textContent = error.message; return null; }
  finally { for (const node of controls) node.disabled = false; }
}
/** Picture as JPEG that is small enough for text recognition. */
export async function pictureOf(file, side = 2400) {
  let bitmap;
  try { bitmap = await createImageBitmap(file, {imageOrientation: "from-image"}); }
  catch { throw Error("Das Bild konnte nicht geöffnet werden. Wähle eine JPEG-, PNG- oder WebP-Datei."); }
  try {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(bitmap.width * scale));
    canvas.height = Math.max(1,Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d", {willReadFrequently:true});
    if (!ctx) throw Error("Das Bild konnte nicht verarbeitet werden.");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { bitmap.close(); }
}
const jpegOf = canvas => new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("Das Bild konnte nicht verarbeitet werden.")), "image/jpeg", 0.92));

// Only retry an empty read. Preserve coordinates for word boxes and keep the original for colour and segment recognition.
export async function readPhotoText(canvas, read, assertIdle) {
  assertIdle();
  const first = await read(canvas);
  if (first.text?.trim() || first.words?.length) return first;
  assertIdle();
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext("2d");
  if (!ctx) return first;
  ctx.filter = "grayscale(100%) contrast(180%)";
  ctx.drawImage(canvas,0,0);
  return read(copy);
}
export const jpegData = async canvas => readBase64(await jpegOf(canvas));
export function imagePicker(kind, onFile, accept = "image/png,image/jpeg,image/webp") {
  const wrap = el("div", "", "pgb-ai-pick");
  const file = input("file", "", {accept});
  file.addEventListener("change", () => { const chosen = file.files?.[0]; file.value = ""; if (chosen) onFile(chosen); });
  const label = labelled(accept.includes("pdf") ? "Datei auswählen" : "Bild auswählen", file);
  wrap.append(label);
  attachPhonePhoto(file, {kind, after: label});
  return wrap;
}

/** options: request(path, body), aiReady() → Promise<boolean>, assertIdle() throws while DMX is running (image analysis would delay the frames). */
export function createAiDialogs({request, aiReady, assertIdle = () => {}}) {
  const recognise = async (canvas, words = false) => readPhotoText(canvas, async image => request("ocr", {data:await jpegData(image), words}), assertIdle);

  /* ---------- Name plate and device display ---------- */
  function openDevicePhoto({fixtures, selected = null, profiles, openProfile}) {
    const shell = dialogShell("Gerät per Foto prüfen");
    const {body, actions, close} = shell;
    body.append(el("p", "Fotografiere das Typenschild oder die DMX-Anzeige gerade und ohne Spiegelung. Die Schrift wird auf diesem Computer gelesen."));
    const results = el("div", "", "pgb-ai-results");
    body.append(imagePicker("nameplate", async file => {
      const answer = await working(shell, "Schrift wird gelesen …", async () => {
        assertIdle();
        const canvas = await pictureOf(file);
        const {text} = await recognise(canvas, true);
        return {text, canvas, digits: segmentsIn(canvas)};
      });
      if (answer) show(answer);
    }), results);
    /** Glowing digits in a part of the picture (shares 0 … 1), read at a size that keeps thin segments. */
    function segmentsIn(canvas, {x, y, w, h} = {x: 0, y: 0, w: 1, h: 1}) {
      const [width, height] = [w * canvas.width, h * canvas.height];
      const scale = Math.min(3, 900 / Math.max(width, height));
      const part = document.createElement("canvas");
      part.width = Math.max(1, Math.round(width * scale));
      part.height = Math.max(1, Math.round(height * scale));
      const context = part.getContext("2d", {willReadFrequently: true});
      context.imageSmoothingQuality = "high";
      context.drawImage(canvas, x * canvas.width, y * canvas.height, width, height, 0, 0, part.width, part.height);
      const found = readSegments(context.getImageData(0, 0, part.width, part.height));
      return found && {...found, box: {x: x + found.box.x / part.width * w, y: y + found.box.y / part.height * h, w: found.box.w / part.width * w, h: found.box.h / part.height * h}};
    }
    actions.append(button("Schließen", close));

    const device = select(fixtures.map(fixture => [fixture.id, fixture.name, true]), selected ?? fixtures[0]?.id);
    device.dataset.localized = "";
    const address = input("number", "", {min: 1, max: 512, step: 1, placeholder: "–"});
    const channels = input("number", "", {min: 1, max: 512, step: 1, placeholder: "–"});
    const comparison = el("ul", "", "pgb-ai-findings");
    const compare = () => {
      const fixture = fixtures.find(item => item.id === device.value);
      const list = fixture ? compareDisplay({address: address.valueAsNumber, channels: channels.valueAsNumber}, fixture, fixtures) : [];
      comparison.replaceChildren(...list.map(item => el("li", item.message, item.ok ? "is-ok" : "is-error")));
      if (!list.length) comparison.append(el("li", "Trage die Adresse ein, die am Gerät angezeigt wird."));
    };
    for (const control of [device, address, channels]) control.addEventListener("input", compare);

    /** The photo with the found digits; a frame drawn with the pointer limits the search to the display. */
    function displayPicture(canvas, digits, onDigits) {
      const holder = el("div", "", "pgb-ai-plan is-display");
      const picture = Object.assign(new Image(), {src: canvas.toDataURL("image/jpeg", 0.8), alt: localize("Foto der Anzeige"), draggable: false});
      const mark = el("i");
      const place = box => { mark.hidden = !box; if (box) Object.assign(mark.style, {left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`}); };
      place(digits?.box);
      let start = null;
      const at = event => { const area = picture.getBoundingClientRect(); return [Math.min(1, Math.max(0, (event.clientX - area.left) / area.width)), Math.min(1, Math.max(0, (event.clientY - area.top) / area.height))]; };
      const frame = event => { const [x, y] = at(event); return {x: Math.min(x, start[0]), y: Math.min(y, start[1]), w: Math.abs(x - start[0]), h: Math.abs(y - start[1])}; };
      holder.addEventListener("pointerdown", event => { start = at(event); holder.setPointerCapture(event.pointerId); event.preventDefault(); });
      holder.addEventListener("pointermove", event => { if (start) place(frame(event)); });
      holder.addEventListener("pointercancel", () => { start = null; place(digits?.box); });
      holder.addEventListener("pointerup", event => {
        if (!start) return;
        const area = frame(event);
        start = null;
        if (area.w < 0.02 || area.h < 0.02) return place(digits?.box);
        try { assertIdle(); } catch (error) { shell.status.textContent = error.message; return; }
        const found = segmentsIn(canvas, area);
        shell.status.textContent = found ? "" : "In diesem Rahmen wurden keine Leuchtziffern erkannt. Trage die Adresse von Hand ein.";
        if (found) { digits = found; place(found.box); onDigits(found); }
      });
      holder.append(picture, mark);
      return holder;
    }

    function show({text, canvas, digits}) {
      const reading = readDisplay(text);
      // Printed labels are read as text, glowing digits segment by segment.
      if (digits?.address && digits.sure) reading.address = digits.address;
      const read = el("p", "", "lp-caption");
      const tell = found => { read.textContent = found?.address ? found.sure ? `Leuchtziffern erkannt: ${found.text}` : `Vielleicht ${found.text}, aber nicht sicher lesbar. Vergleiche mit dem Foto und trage die Adresse ein.` : "Ziehe einen Rahmen um die Ziffern, wenn die Adresse fehlt oder falsch ist."; };
      tell(digits);
      address.value = reading.address ?? "";
      channels.value = reading.channels ?? "";
      const matches = matchProfiles(text, profiles());
      const plate = el("section");
      plate.append(el("h3", "Passende Geräteprofile"));
      if (matches.length) {
        const list = el("ul", "", "pgb-ai-findings");
        list.append(...matches.map(({profile, score}) => {
          const item = el("li");
          item.append(named("strong", `${profile.manufacturer} ${profile.model}`), el("small", `Übereinstimmung ${Math.round(score * 100)} %`),
            button("Gerät anlegen …", () => { close(); openProfile(profile); }));
          return item;
        }));
        plate.append(list, el("p", "Vergleiche Hersteller und genaue Bezeichnung, bevor du das Profil verwendest.", "lp-caption"));
      } else plate.append(el("p", "In der Bibliothek passt kein Profil zum erkannten Text."));
      const display = el("section");
      display.append(el("h3", "Anzeige mit dem Patch vergleichen"));
      if (fixtures.length) {
        const row = el("div", "", "pgb-ai-row");
        row.append(labelled("Gerät", device), labelled("Adresse am Gerät", address), labelled("Kanäle (falls angezeigt)", channels));
        display.append(displayPicture(canvas, digits, found => { tell(found); if (found.address && found.sure) { address.value = found.address; compare(); } }), read, row, comparison, el("p", "Vergleiche die Zahl kurz mit dem Foto und korrigiere sie bei Bedarf.", "lp-caption"));
        compare();
      } else display.append(el("p", "Im Projekt ist noch kein Gerät gepatcht."));
      const raw = el("details");
      raw.append(el("summary", "Erkannter Text"), named("pre", text || "–"));
      results.replaceChildren(plate, display, raw);
    }
  }

  /* ---------- Scene from a description ---------- */
  function draftEditor(draft, rig, onChange = () => {}) {
    const table = el("div", "", "pgb-ai-draft");
    for (const group of rig) {
      const entry = draft.groups.find(item => item.id === group.id);
      const use = input("checkbox", "", {checked: Boolean(entry)});
      const level = input("number", entry?.level ?? 0, {min: 0, max: 100, step: 5, disabled: !entry});
      const color = input("color", entry?.color ?? "#ffb87a", {disabled: !entry});
      const update = () => {
        level.disabled = color.disabled = !use.checked;
        draft.groups = draft.groups.filter(item => item.id !== group.id);
        if (use.checked) draft.groups.push({id: group.id, level: Math.min(100, Math.max(0, level.valueAsNumber || 0)), ...(group.color ? {color: color.value} : {})});
        onChange();
      };
      for (const control of [use, level, color]) control.addEventListener("change", update);
      use.setAttribute("aria-label", `${localize("Gruppe verwenden")}: ${group.name}`);
      level.setAttribute("aria-label", `${localize("Helligkeit")}: ${group.name}`);
      color.setAttribute("aria-label", `${localize("Farbe")}: ${group.name}`);
      const row = el("div", "", "pgb-ai-draft-row");
      const title = named("strong", group.name);
      // The eyedropper button is added next to the colour field, so both share one cell.
      const tone = el("span", "", "pgb-ai-tone");
      if (group.color) tone.append(color);
      row.append(use, title, el("small", group.count === 1 ? "1 Gerät" : `${group.count} Geräte dieser Gruppe`), level, el("span", "%"), tone);
      table.append(row);
    }
    return table;
  }

  async function openScene({fixtures, target, onApply, description = ""}) {
    const rig = describeRig(fixtures);
    const shell = dialogShell("Szene beschreiben");
    const {body, status, actions, close} = shell;
    actions.append(button("Schließen", close));
    if (!rig.length) { body.append(el("p", "Im Projekt gibt es noch keine Scheinwerfer, deren Helligkeit sich steuern lässt.")); return; }
    const text = Object.assign(document.createElement("textarea"), {rows: 3, maxLength: 1000, placeholder: localize("z. B. Warm und ruhig für die Predigt, Bühne in Dunkelblau"), value: description});
    const ai = input("checkbox", "", {checked: false, disabled: true});
    const aiLabel = labelled("Eingebaute KI verwenden", ai);
    aiLabel.className = "pgb-room-check";
    const result = el("div");
    body.append(labelled("Beschreibung", text), aiLabel, result);
    let draft = null;
    const name = input("text", "", {maxLength: 32});
    const create = button("Vorschlag erstellen", async () => {
      const words = text.value.trim();
      if (!words) { status.textContent = "Beschreibe zuerst, wie das Licht sein soll."; return; }
      let note = "";
      draft = await working(shell, ai.checked ? "Die KI erstellt einen Vorschlag …" : "Vorschlag wird erstellt …", async () => {
        if (ai.checked) {
          const answer = normalizeDraft(await request("scene", {text: words, groups: rig.map(({id, name, count, color}) => ({id, name, count, color}))}), rig, words);
          if (answer.groups.length) return answer;
          note = "Die KI hat keinen brauchbaren Vorschlag geliefert. Dieser Vorschlag beruht auf den Stichwörtern.";
        }
        return keywordDraft(words, rig);
      });
      if (!draft) return;
      name.value = draft.name;
      result.replaceChildren(el("h3", "Vorschlag"), labelled("Name", name), draftEditor(draft, rig),
        el("p", "Position, Effekte, Strobe und Nebel bleiben unverändert.", "lp-caption"));
      status.textContent = note;
      apply.disabled = false;
    });
    const apply = button(target, () => {
      try {
        draft.name = name.value.trim().slice(0, 32) || localize("Neue Szene");
        onApply({name: draft.name, fade: draft.fade, changes: draftChanges(draft, rig)});
        close();
      } catch (error) { status.textContent = error.message; }
    }, "lk-primary");
    apply.disabled = true;
    actions.append(create, apply);
    text.focus();
    const ready = await aiReady();
    ai.disabled = !ready;
    ai.checked = ready;
    if (!ready) aiLabel.append(el("small", "Noch nicht geladen. Der Vorschlag entsteht aus Stichwörtern."));
  }

  /* ---------- Order of service ---------- */
  async function openOrder({fixtures, cues, limit, onApply, initial=""}) {
    const rig = describeRig(fixtures);
    const shell = dialogShell("Ablauf einlesen");
    const {body, status, actions, close} = shell;
    const text = Object.assign(document.createElement("textarea"), {rows: 7, maxLength: 20000, placeholder: localize("Ablauf hier einfügen oder als PDF, DOCX, Textdatei oder Foto laden.")});
    const ai = input("checkbox", "", {disabled: true});
    const aiLabel = labelled("Eingebaute KI verwenden (für freie Texte)", ai);
    aiLabel.className = "pgb-room-check";
    const result = el("div");
    body.append(imagePicker("order", async file => {
      const answer = await working(shell, "Datei wird gelesen …", async () => {
        if (file.type.startsWith("image/")) return recognise(await pictureOf(file));
        return request("document", {name: file.name, data: await readBase64(file)});
      });
      if (answer) { text.value = answer.text.slice(0, 20000); evaluate(); }
    }, "image/png,image/jpeg,image/webp,.pdf,.docx,.txt,.md,.csv"), labelled("Ablauf", text), aiLabel, result);
    let rows = [];
    const title = input("text", `${localize("Gottesdienst")} ${new Date().toLocaleDateString(uiLocale)}`, {maxLength: 60});
    async function evaluate() {
      if (!text.value.trim()) { status.textContent = "Füge zuerst einen Ablauf ein."; return; }
      const items = await working(shell, ai.checked ? "Die KI liest den Ablauf …" : "Ablauf wird ausgewertet …", async () => {
        const found = ai.checked ? cleanItems((await request("order", {text: text.value})).items) : [];
        return found.length ? found : parseOrder(text.value);
      });
      if (!items) return;
      if (!items.length) { result.replaceChildren(); apply.disabled = true; status.textContent = "Es wurden keine Programmpunkte erkannt. Schreibe je Zeile einen Punkt, zum Beispiel „10:15 Predigt“."; return; }
      rows = planScenes(items, cues, rig).slice(0, limit).map(item => ({...item, use: true}));
      const table = el("div", "", "pgb-ai-order");
      table.append(...rows.map(row => {
        const line = el("div", "", "pgb-ai-order-row");
        const use = input("checkbox", "", {checked: true});
        const name = input("text", row.title, {maxLength: 32});
        const kind = select(Object.entries(orderKindNames(uiLanguage)).map(([id, name]) => [id, name, true]), row.kind);
        const source = select([["", "Neuer Entwurf"], ...cues.map((cue, index) => [String(index), cue.name, true])], row.cue === null ? "" : String(row.cue));
        use.setAttribute("aria-label", localize("Übernehmen"));
        name.setAttribute("aria-label", localize("Name"));
        kind.setAttribute("aria-label", localize("Art"));
        // Scene names of the project must not be translated either.
        kind.dataset.localized = source.dataset.localized = "";
        source.setAttribute("aria-label", localize("Licht"));
        use.addEventListener("change", () => { row.use = use.checked; });
        name.addEventListener("change", () => { row.title = name.value.trim().slice(0, 32) || row.title; });
        kind.addEventListener("change", () => { row.kind = kind.value; row.draft = keywordDraft(row.title, rig, {name: row.title, kind: row.kind}); });
        source.addEventListener("change", () => { row.cue = source.value === "" ? null : Number(source.value); });
        line.append(use, name, kind, source);
        return line;
      }));
      result.replaceChildren(el("h3", "Vorgeschlagene Szenen"), labelled("Name der Liste", title), table,
        el("p", "„Neuer Entwurf“ erzeugt eine einfache Lichtstimmung passend zur Art. Vorhandene Szenen werden nicht verändert.", "lp-caption"));
      apply.disabled = false;
    }
    const apply = button("Liste anlegen", () => {
      const chosen = rows.filter(row => row.use);
      if (!chosen.length) { status.textContent = "Wähle mindestens einen Punkt aus."; return; }
      try {
        onApply({name: title.value.trim().slice(0, 60) || localize("Gottesdienst"), scenes: chosen.map(row => ({name: row.title, cue: row.cue, fade: row.draft.fade, changes: draftChanges(row.draft, rig)}))});
        close();
      } catch (error) { status.textContent = error.message; }
    }, "lk-primary");
    apply.disabled = true;
    actions.append(button("Schließen", close), button("Auswerten", evaluate), apply);
    text.addEventListener("input",()=>{apply.disabled=true;result.replaceChildren();});
    if (initial) {
      text.value=initial.slice(0,20000);
      await evaluate();
      if (initial.length>20000) status.textContent=localize("Nur die ersten 20.000 Zeichen wurden ausgewertet.");
    }
    const ready = await aiReady();
    ai.disabled = !ready;
  }

  /* ---------- Project check ---------- */
  async function openCheck({findings, open}) {
    const shell = dialogShell("Projekt prüfen");
    const {body, status, actions, close} = shell;
    const names = {error: "Fehler", warning: "Warnung", hint: "Hinweis"};
    if (findings.length) {
      const list = el("ul", "", "pgb-ai-findings");
      list.append(...findings.map(item => {
        const row = el("li", "", `is-${item.level}`);
        row.append(el("strong", names[item.level]), el("span", item.text), button("Öffnen", () => { close(); open(item.action); }));
        return row;
      }));
      body.append(list);
    } else body.append(el("p", "Keine Lücken gefunden."));
    body.append(el("p", "Geprüft werden Patch, Ausgänge, Profile, Montageangaben, Gruppen und Szenen. Verkabelung und reale Geräte prüfst du an der Anlage.", "lp-caption"));
    const answer = el("div");
    body.append(answer);
    actions.append(button("Schließen", close));
    if (findings.length && await aiReady()) {
      actions.append(button("Mit KI erklären", async () => {
        const result = await working(shell, "Die KI formuliert eine Erklärung …", () => request("explain", {findings: findings.map(item => `${names[item.level]}: ${item.text}`)}));
        if (result) { answer.replaceChildren(el("h3", "Erklärung der KI"), named("p", result.text)); status.textContent = "Von der KI formuliert. Maßgeblich sind die Ergebnisse in der Liste."; }
      }));
    }
  }

  /* ---------- Floor plan from a photo ---------- */
  function openFloorPlan({room, hasWalls, onApply}) {
    const shell = dialogShell("Grundriss aus Foto");
    const {body, status, actions, close} = shell;
    body.append(el("p", "Fotografiere eine Zeichnung des Raums, zum Beispiel den Fluchtplan. Ein Foto vom Saal selbst lässt sich nicht auswerten."));
    const stage = el("div");
    body.append(imagePicker("plan", async file => {
      const canvas = await working(shell, "Bild wird geladen …", () => pictureOf(file, 1800));
      if (canvas) corners(canvas);
    }), stage);
    actions.append(button("Schließen", close));
    const width = input("number", room.width, {min: 2, max: 200, step: 0.1});
    const depth = input("number", room.depth, {min: 2, max: 200, step: 0.1});

    function corners(canvas) {
      const holder = el("div", "", "pgb-ai-plan");
      const picture = Object.assign(new Image(), {src: canvas.toDataURL("image/jpeg", 0.8), alt: localize("Foto des Grundrisses"), draggable: false});
      const points = [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]];
      const outline = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      outline.setAttribute("viewBox", "0 0 100 100");
      outline.setAttribute("preserveAspectRatio", "none");
      const shape = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
      outline.append(shape);
      const names = ["Ecke hinten links", "Ecke hinten rechts", "Ecke vorne rechts", "Ecke vorne links"];
      const handles = points.map((point, index) => {
        const handle = button("", () => {}, "pgb-ai-corner");
        handle.setAttribute("aria-label", localize(names[index]));
        const move = (x, y) => { point[0] = Math.min(1, Math.max(0, x)); point[1] = Math.min(1, Math.max(0, y)); draw(); };
        handle.addEventListener("pointerdown", event => { handle.setPointerCapture(event.pointerId); event.preventDefault(); handle.focus(); });
        handle.addEventListener("pointermove", event => {
          if (!handle.hasPointerCapture(event.pointerId)) return;
          const box = picture.getBoundingClientRect();
          move((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
        });
        handle.addEventListener("keydown", event => {
          const step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
          if (step) { event.preventDefault(); move(point[0] + step[0] * 0.005, point[1] + step[1] * 0.005); }
        });
        return handle;
      });
      function draw() {
        shape.setAttribute("points", points.map(([x, y]) => `${x * 100},${y * 100}`).join(" "));
        handles.forEach((handle, index) => { handle.style.left = `${points[index][0] * 100}%`; handle.style.top = `${points[index][1] * 100}%`; });
      }
      holder.append(picture, outline, ...handles);
      draw();
      const row = el("div", "", "pgb-ai-row");
      row.append(labelled("Breite des Raums (m)", width), labelled("Länge, Altar bis Eingang (m)", depth));
      stage.replaceChildren(el("p", "Ziehe die vier Punkte auf die Raumecken. Oben ist die Seite mit Altar oder Bühne. Trage dann die echten Maße ein."), holder, row,
        button("Auswerten", async () => {
          const size = {width: width.valueAsNumber, depth: depth.valueAsNumber};
          if (!(size.width >= 2 && size.width <= 200 && size.depth >= 2 && size.depth <= 200)) { status.textContent = "Gib Breite und Länge zwischen 2 und 200 Metern ein."; return; }
          const found = await working(shell, "Wände und Beschriftungen werden gesucht …", () => analyse(canvas, points, size));
          if (found) proposals(found, size);
        }, "lk-primary"));
    }

    async function analyse(canvas, points, size) {
      assertIdle();
      await new Promise(resolve => setTimeout(resolve, 30));
      const long = 1100;
      const outWidth = Math.round(size.width >= size.depth ? long : long * size.width / size.depth);
      const outHeight = Math.round(size.width >= size.depth ? long * size.depth / size.width : long);
      const flat = straighten(canvas.getContext("2d", {willReadFrequently: true}).getImageData(0, 0, canvas.width, canvas.height),
        points.map(([x, y]) => [x * canvas.width, y * canvas.height]), Math.max(200, outWidth), Math.max(200, outHeight));
      const target = document.createElement("canvas");
      target.width = flat.width;
      target.height = flat.height;
      target.getContext("2d").putImageData(new ImageData(flat.data, flat.width, flat.height), 0, 0);
      const walls = findWalls(flat);
      // Lines around a word disturb its recognition, so the found walls are painted over first.
      const text = document.createElement("canvas");
      text.width = flat.width;
      text.height = flat.height;
      const brush = text.getContext("2d");
      brush.drawImage(target, 0, 0);
      brush.fillStyle = "#fff";
      for (const wall of walls) brush.fillRect(wall.x * flat.width - 5, wall.y * flat.height - 5, wall.w * flat.width + 10, wall.h * flat.height + 10);
      // Text recognition may be unavailable; the walls are still useful.
      const labels = await recognise(text, true).then(answer => findLabels(answer.words, flat.width, flat.height), () => []);
      return {background: target.toDataURL("image/jpeg", 0.75), walls, labels};
    }

    function proposals({background, walls, labels}, size) {
      const inner = walls.filter(wall => { const [cx, cy] = [wall.x + wall.w / 2, wall.y + wall.h / 2]; return cx > 0.03 && cx < 0.97 && cy > 0.03 && cy < 0.97; });
      const frames = [];
      const objects = labels.map(label => {
          const info = objectKinds[label.kind];
          const box = label.kind === "stage" ? boxAround(walls, label.x, label.y) : null;
          const framed = box && box.w > 0.08 && box.h > 0.04 && box.w * box.h < 0.7;
          if (framed) frames.push(box);
          return {kind: label.kind, name: label.name, cx: (framed ? box.x + box.w / 2 : label.x) * size.width, cy: (framed ? box.y + box.h / 2 : label.y) * size.depth,
            w: framed ? box.w * size.width : Math.min(info.w, size.width), d: framed ? box.h * size.depth : Math.min(info.d, size.depth)};
      });
      // The outline of a recognised stage belongs to the stage and is not a wall.
      const edge = wall => frames.some(box => {
        const [cx, cy] = [wall.x + wall.w / 2, wall.y + wall.h / 2];
        const inX = cx > box.x - 0.03 && cx < box.x + box.w + 0.03, inY = cy > box.y - 0.03 && cy < box.y + box.h + 0.03;
        return inX && inY && wall.w < box.w + 0.08 && wall.h < box.h + 0.08;
      });
      const items = [
        ...inner.filter(wall => !edge(wall)).map((wall, index) => ({kind: "wall", name: `${localize("Wand")} ${index + 1}`, cx: (wall.x + wall.w / 2) * size.width, cy: (wall.y + wall.h / 2) * size.depth,
          w: Math.max(0.1, wall.w * size.width), d: Math.max(0.1, wall.h * size.depth)})),
        ...objects
      ].map(item => ({...item, use: true}));
      const outer = input("checkbox", "", {checked: !hasWalls});
      const outerLabel = labelled("Außenwände anlegen", outer);
      outerLabel.className = "pgb-room-check";
      const preview = el("div", "", "pgb-ai-plan is-preview");
      const picture = Object.assign(new Image(), {src: background, alt: localize("Entzerrter Grundriss")});
      preview.append(picture);
      const list = el("ul", "", "pgb-ai-findings");
      for (const item of items) {
        const mark = el("i");
        Object.assign(mark.style, {left: `${(item.cx - item.w / 2) / size.width * 100}%`, top: `${(item.cy - item.d / 2) / size.depth * 100}%`,
          width: `${item.w / size.width * 100}%`, height: `${item.d / size.depth * 100}%`});
        mark.dataset.kind = item.kind;
        preview.append(mark);
        const use = input("checkbox", "", {checked: true});
        use.addEventListener("change", () => { item.use = use.checked; mark.hidden = !use.checked; });
        const row = el("li");
        const label = el("label", "", "pgb-room-check");
        label.append(use, named("strong", item.name), el("small", `${localize(objectKinds[item.kind].label)} · ${item.w.toLocaleString(uiLocale, {maximumFractionDigits: 1})} × ${item.d.toLocaleString(uiLocale, {maximumFractionDigits: 1})} m`));
        row.append(label);
        list.append(row);
      }
      stage.replaceChildren(el("p", items.length ? "Entferne die Häkchen bei falschen Treffern. Der entzerrte Plan liegt zusätzlich als Hintergrund unter dem Raum." :
        "Es wurden keine Wände oder Beschriftungen erkannt. Der entzerrte Plan lässt sich trotzdem als Hintergrund verwenden."), preview, outerLabel, list,
        button("In den Raumplan übernehmen", () => {
          try { onApply({size, background, outerWalls: outer.checked, objects: items.filter(item => item.use).map(({use, ...item}) => item)}); close(); }
          catch (error) { status.textContent = error.message; }
        }, "lk-primary"));
    }
  }

  return {openDevicePhoto, openScene, openOrder, openCheck, openFloorPlan};
}
