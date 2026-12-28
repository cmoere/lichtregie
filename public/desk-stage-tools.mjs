import {button, el, field, iconButton, named, read, uid} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {bodyNames, drawBody, isLong, isWide} from "./desk-bodies.mjs";
import {figureTile, figures, truss} from "./desk-figures.mjs";
import {versionChoice} from "./object-versions.mjs";
import {unitsPerMetre} from "./desk-space.mjs";
import {models, plainColor, shapesOf} from "./desk-models.mjs";
import {paramBar} from "./desk-effect-editor.mjs";
import {alignObjects, arcPoints, createObject, flipObject, moveObject, orderObjects, shapeLibrary, turnObject} from "./desk-objects.mjs";

/* Right column while the stage is edited: the things to put on the stage, below them the settings of what is chosen.
   Everything here only changes the drawing of the preview. The options of a fixture say so where they reach the light. */

export const objectGroups = [["people", "Personen"], ["music", "Instrumente"], ["gear", "Technik"], ["build", "Bühnenbau"], ["church", "Kirche"], ["furniture", "Möbel und Raum"], ["nature", "Pflanzen und Natur"], ["deco", "Fest und Dekoration"], ["scenery", "Kulissen"]];
/** Height on the stage for the first figures; all others get their real size (a person is about 34 units tall). */
const heights = {keys: 34, choir: 33, micstand: 24, notes: 20, amp: 13, subwoofer: 14, monitor: 8, speaker: 26, linearray: 34, topstand: 34, screen: 38, camera: 26, desk: 19, cross: 40, altar: 20, table: 14, chairs: 15, plant: 16, tree: 38, curtain: 60, piano: 22, kit: 23, drums: 30};

function sheet(width, height, draw) {
  const canvas = document.createElement("canvas"), dpr = 2, context = canvas.getContext("2d");
  canvas.width = width * dpr; canvas.height = height * dpr;
  Object.assign(canvas.style, {width: `${width}px`, height: `${height}px`});
  context.scale(dpr, dpr); context.translate(width / 2, height / 2);
  context.strokeStyle = context.fillStyle = "#fff"; context.lineCap = context.lineJoin = "round";
  draw(context);
  return canvas;
}
/** Small picture of a shape for its tile. */
function shapePicture(item) {
  return sheet(52, 36, context => {
    const scale = Math.min(44 / Math.max(1, item.width), 28 / Math.max(1, item.height), item.kind === "truss" ? .62 : 1), w = item.width * scale, h = item.height * scale;
    if (item.kind === "text") { context.font = "600 24px Georgia,serif"; context.textAlign = "center"; context.textBaseline = "middle"; context.fillText("T", 0, 1); return; }
    if (item.kind === "truss" || item.kind === "line") { const points = (item.arc ? arcPoints(item) : item.points).map(([x, y]) => [x * scale, y * scale + (item.arc && item.arc[0] === -180 && item.arc[1] === 0 ? h / 4 : 0)]); if (item.kind === "truss") truss(context, points, 6); else { context.lineWidth = 2; context.beginPath(); points.forEach((point, index) => context[index ? "lineTo" : "moveTo"](...point)); context.stroke(); } return; }
    context.lineWidth = 1.6; context.beginPath();
    if (item.round) context.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); else if (item.triangle) { context.moveTo(0, -h / 2); context.lineTo(w / 2, h / 2); context.lineTo(-w / 2, h / 2); context.closePath(); } else context.roundRect(-w / 2, -h / 2, w, h, item.corner ? 8 : 2);
    if (item.floor) { const shade = context.createLinearGradient(0, -h / 2, 0, h / 2); shade.addColorStop(0, "#ffffffb0"); shade.addColorStop(1, "#fff0"); context.fillStyle = shade; context.fill(); return; }
    context.globalAlpha = .16; context.fill(); context.globalAlpha = 1; context.stroke();
  });
}
const figurePicture = key => figureTile(key, 66, 46);
/** Properties of a new object from its key in the list. */
export function objectFrom(key) {
  const shape = shapeLibrary.find(([name]) => name === key);
  if (shape) return structuredClone(shape[2]);
  const entry = figures[key];
  if (!entry) return null;
  const real = entry.tall * unitsPerMetre, height = heights[key] ?? Math.round(real * Math.max(1, 9 / Math.max(real, real * entry.ratio)) * 10) / 10;
  return {kind: "figure", figure: key, width: Math.round(height * entry.ratio * 10) / 10, height};
}

/** The same object as another figure: place, colour, turn and own scale stay; what stands keeps its foot, what hangs its top. */
export function otherFigure(item, key) {
  const before = objectFrom(item.figure), after = objectFrom(key), round = value => Math.round(value * 10) / 10;
  if (!before || !after) return item;
  const width = round(after.width * item.width / before.width), height = round(after.height * item.height / before.height);
  return {...item, figure: key, width, height, y: round(item.y + (item.height - height) / 2 * (models[key].hang ? -1 : 1))};
}

/** Picture file → small data address. Large photos are reduced, so the project stays small. */
export async function readPicture(file, most = 900) {
  const image = await createImageBitmap(file), scale = Math.min(1, most / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [.85, .7, .5]) { const src = canvas.toDataURL("image/webp", quality); if (src.length < 420000) return {src, ratio: canvas.width / canvas.height}; }
  return most > 300 ? readPicture(file, Math.round(most * .6)) : null;
}

/**
 * stage: the preview; store({objects, items}) keeps changes; options(uuids) → settings that reach the light:
 * {get(key), set(key, value)}; pickFile() opens the file window.
 */
export function createStageTools({stage, store, status, selection, fixtureName, options, setLook, look, pickFile}) {
  let library = null, clipboard = [], pasted = 0;
  const picked = () => stage.objects.filter(item => stage.chosenObjects.has(item.id));
  const fixtures = () => stage.items.filter(item => selection().has(item.uuid));
  const write = (objects, chosen) => { store({objects, items: []}); if (chosen) stage.chooseObjects(chosen); };
  const change = run => write(stage.objects.map(item => stage.chosenObjects.has(item.id) ? run(item) : item));

  function add(key, at = null, extra = {}) {
    const properties = {...objectFrom(key), ...extra};
    if (!properties.kind) return;
    const place = at ?? stage.centre(), floor = stage.objects.find(item => item.floor);
    // A click puts what stands onto the floor of the stage; dragging puts it where it is dropped.
    if (!at && floor && properties.kind === "figure" && !models[properties.figure]?.hang) place.y = floor.y - floor.height / 2 - properties.height / 2;
    const item = createObject(properties, place, uid());
    // The floor lies below everything.
    write(properties.floor ? [item, ...stage.objects] : [...stage.objects, item], [item.id]);
  }
  async function addPicture(file, at = null) {
    try {
      const picture = await readPicture(file);
      if (!picture) return status("Das Bild ist zu groß. Nimm ein kleineres.", "warning");
      const width = Math.min(120, 80 * picture.ratio), item = createObject({kind: "image", src: picture.src, width, height: Math.round(width / picture.ratio * 10) / 10}, at ?? stage.centre(), uid());
      write([...stage.objects, item], [item.id]);
    } catch { status("Dieses Bild lässt sich nicht öffnen. PNG, JPG und WebP funktionieren.", "warning"); }
  }
  const remove = () => { const gone = new Set(stage.chosenObjects); if (!gone.size) return false; write(stage.objects.filter(item => !gone.has(item.id)), []); return true; };
  function insert(list, dx, dy) { const added = list.map(item => moveObject({...structuredClone(item), id: uid()}, dx, dy)); write([...stage.objects, ...added], added.map(item => item.id)); }
  const copy = () => { const list = picked(); if (!list.length) return false; clipboard = structuredClone(list); pasted = 0; return true; };
  const paste = () => { if (!clipboard.length) return false; pasted++; insert(clipboard, pasted * 6, pasted * 6); return true; };
  const duplicate = () => { const list = picked(); if (!list.length) return false; insert(list, 6, 6); return true; };
  const order = place => write(orderObjects(stage.objects, stage.chosenObjects, place));
  function align(how) {
    const things = [...picked(), ...fixtures().map(item => ({id: item.uuid, x: item.x, y: item.y, width: item.width, height: item.height, item}))];
    if (things.length < 2) return;
    const places = alignObjects(things, how), objects = stage.objects.map(item => { const at = places.get(item.id); return at ? moveObject(item, at[0] - item.x, at[1] - item.y) : item; });
    store({objects: stage.chosenObjects.size ? objects : null, items: fixtures().map(item => { const at = places.get(item.uuid); return Object.assign(item, {x: at[0], y: at[1]}); })});
  }

  /* ---------- things to put on the stage ---------- */
  function shelf() {
    if (library) return library;
    library = el("section", "", "dk-shelf");
    const head = el("header"), search = Object.assign(document.createElement("input"), {type: "search", placeholder: localize("Objekt suchen …")}), list = el("div", "", "dk-shelf-list");
    search.setAttribute("aria-label", localize("Objekt suchen …"));
    const kinds = document.createElement("select");
    kinds.append(...["Alle Objekte", "Formen und Traversen", ...objectGroups.map(([, title]) => title)].map((title, index) => new Option(localize(title), index ? title : "")));
    kinds.setAttribute("aria-label", localize("Art der Objekte"));
    head.append(search, iconButton("Bild vom Computer einfügen", "picture", () => pickFile(), "dk-tool"), kinds);
    const tile = (key, name, picture) => {
      const node = button("", () => add(key), "dk-shelf-tile");
      node.append(picture, el("span", name));
      node.title = localize("Klicken: in die Mitte setzen · Ziehen: auf die Bühne legen");
      node.draggable = true;
      node.addEventListener("dragstart", event => { event.dataTransfer.setData("application/x-pgb-object", key); event.dataTransfer.effectAllowed = "copy"; });
      return node;
    };
    const section = (title, nodes) => { const box = el("div", "", "dk-shelf-group"); box.dataset.kind = title; const grid = el("div", "", "dk-shelf-grid"); grid.append(...nodes); box.append(el("h4", title), grid); list.append(box); };
    section("Formen und Traversen", shapeLibrary.map(([key, name, item]) => tile(key, name, shapePicture(item))));
    // The pictures are drawn when their tile comes into view, so the long list opens at once.
    const watch = new IntersectionObserver(entries => { for (const {isIntersecting, target} of entries) if (isIntersecting) { watch.unobserve(target); target.querySelector(".dk-shelf-wait")?.replaceWith(figurePicture(target.dataset.figure)); } }, {root: list, rootMargin: "300px"});
    // One tile per object; its other versions unfold behind it.
    const figureNode = (key, base = null) => {
      const {name, words, of} = figures[key], title = objectGroups.find(([group]) => group === figures[key].group)[1], node = tile(key, name, el("span", "", "dk-shelf-wait")), all = [words, base ? figures[base].name : "", title].join(" ");
      node.dataset.figure = key; node.dataset.words = `${all} ${[...words.split(" ").filter(Boolean), base ? figures[base].name : "", title].map(word => localize(word)).join(" ")}`;
      if (of) node.classList.add("is-version");
      watch.observe(node);
      return node;
    };
    const unfold = (box, on) => { box.classList.toggle("is-open", on); const more = box.querySelector(".dk-shelf-more"); more.setAttribute("aria-expanded", String(on)); };
    const figureTiles = key => {
      const shapes = shapesOf(key), first = figureNode(key);
      if (shapes.length === 1) return [first];
      const box = el("div", "", "dk-shelf-set"), more = button("", () => unfold(box, !box.classList.contains("is-open")), "dk-shelf-more");
      more.textContent = `${shapes.length}`; more.title = localize("Weitere Versionen zeigen"); more.setAttribute("aria-label", `${localize("Weitere Versionen zeigen")}: ${localize(figures[key].name)}`); more.setAttribute("aria-expanded", "false");
      box.append(first, more, ...shapes.slice(1).map(shape => figureNode(shape, key)));
      return [box];
    };
    for (const [group, title] of objectGroups) section(title, Object.entries(figures).filter(([, entry]) => entry.group === group && !entry.of).flatMap(([key]) => figureTiles(key)));
    const sift = () => {
      const words = search.value.trim().toLocaleLowerCase();
      list.classList.toggle("is-searching", words !== "");
      for (const box of list.children) { let any = false; for (const node of box.querySelectorAll(".dk-shelf-tile")) { node.hidden = words !== "" && !`${node.textContent} ${node.dataset.words ?? ""}`.toLocaleLowerCase().includes(words); any ||= !node.hidden; } box.hidden = !any || kinds.value !== "" && box.dataset.kind !== kinds.value; }
    };
    search.addEventListener("input", sift);
    kinds.addEventListener("change", () => { sift(); list.scrollTop = 0; });
    search.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Escape") { search.value = ""; search.dispatchEvent(new Event("input")); stage.node.focus({preventScroll: true}); } });
    library.append(head, list);
    return library;
  }

  /* ---------- settings of what is chosen ---------- */
  const number = (label, value, set, rest = {}) => { const item = field(label, "number", Math.round(value * 10) / 10, {step: 1, ...rest}); item.input.addEventListener("change", () => { const next = read(item.input); if (Number.isFinite(next)) set(next); else if (rest.empty) set(null); }); return item.wrap; };
  /** Distance to the audience in metres, only for the 3D view; empty: worked out from the drawing. */
  const deep = (value, set) => { const wrap = number("Tiefe in 3D (m)", Number.isFinite(value) ? value : NaN, next => set(next === null ? null : Math.min(20, Math.max(-1, next))), {min: -1, max: 20, step: .5, empty: true, placeholder: localize("Automatisch")}); wrap.title = localize("Abstand von der hinteren Traverse nach vorn zum Publikum, nur für die 3D-Ansicht"); return wrap; };
  function arrange(many) {
    const box = el("section", "", "lk-content-box"), row = el("div", "", "dk-arrange");
    box.append(el("h4", "Ausrichten und ordnen"), row);
    if (many) row.append(...[["Links ausrichten", "alignLeft", "left"], ["Waagerecht mittig", "alignCenter", "center"], ["Rechts ausrichten", "alignRight", "right"], ["Oben ausrichten", "alignTop", "top"], ["Senkrecht mittig", "alignMiddle", "middle"], ["Unten ausrichten", "alignBottom", "bottom"], ["Waagerecht gleichmäßig verteilen", "spreadX", "spreadX"], ["Senkrecht gleichmäßig verteilen", "spreadY", "spreadY"]].map(([label, icon, how]) => iconButton(label, icon, () => align(how), "dk-tool")));
    if (stage.chosenObjects.size) row.append(iconButton("Waagerecht spiegeln", "flipX", () => change(item => flipObject(item, "x")), "dk-tool"), iconButton("Senkrecht spiegeln", "flipY", () => change(item => flipObject(item, "y")), "dk-tool"), iconButton("Um 90° drehen", "rotate", () => change(item => turnObject(item, 90)), "dk-tool"),
      iconButton("Nach vorn", "toFront", () => order("front"), "dk-tool"), iconButton("Nach hinten", "toBack", () => order("back"), "dk-tool"), iconButton("Duplizieren", "copy", duplicate, "dk-tool"), iconButton("Löschen", "trash", remove, "dk-tool lk-danger"));
    return row.children.length ? box : null;
  }
  const kindName = item => item.kind === "figure" ? figures[item.figure]?.name ?? "Figur" : item.kind === "image" ? "Bild" : item.kind === "text" ? "Text" : item.kind === "truss" ? "Traverse" : item.kind === "line" ? "Linie" : item.floor ? "Bühnenboden" : "Fläche";
  function objectPanel(list) {
    const panel = el("aside", "", "lk-inspector"), [item] = list, form = el("div", "", "lk-form dk-two");
    panel.append(el("h3", list.length > 1 ? `${list.length} Objekte ausgewählt` : kindName(item)));
    const row = arrange(list.length > 1);
    if (row) panel.append(row);
    if (list.length === 1) {
      if (item.kind === "text") { const text = field("Text", "text", item.text, {maxLength: 200}); text.input.dataset.stageText = "true"; text.input.addEventListener("change", () => change(entry => ({...entry, text: text.input.value || "Text"}))); panel.append(text.wrap); }
      if (item.kind === "figure") {
        const shapes = figures[item.figure] ? shapesOf(item.figure) : ["person"], choice = field("Figur", "select", shapes[0], {choices: Object.entries(figures).filter(([, entry]) => entry.group === figures[shapes[0]].group && !entry.of).map(([key, entry]) => [key, entry.name])});
        choice.input.addEventListener("change", () => change(entry => otherFigure(entry, choice.input.value)));
        panel.append(choice.wrap);
        if (shapes.length > 1) panel.append(versionChoice(shapes.map(key => ({id: key, body: key, name: figures[key].name})), item.figure, key => change(entry => otherFigure(entry, key))));
      }
      form.append(number("X", item.x, value => change(entry => moveObject(entry, value - entry.x, 0))), number("Y", item.y, value => change(entry => moveObject(entry, 0, value - entry.y))));
      if (!item.points) form.append(number(item.kind === "text" ? "Textbreite" : "Breite", item.width, value => change(entry => ({...entry, width: Math.max(1, value)})), {min: 1}), number(item.kind === "text" ? "Schriftgröße" : "Höhe", item.height, value => change(entry => ({...entry, height: Math.max(1, value)})), {min: 1}), number("Drehung °", item.rotation ?? 0, value => change(entry => turnObject(entry, value - (entry.rotation ?? 0)))));
      if (!item.floor) form.append(deep(item.depth, value => change(entry => { const next = {...entry}; if (value === null) delete next.depth; else next.depth = value; return next; })));
      if (item.kind === "figure") { const round = number("In 3D drehen °", item.turn ?? 0, value => change(entry => { const next = {...entry, turn: Math.round(((value + 180) % 360 + 360) % 360 - 180)}; if (!next.turn) delete next.turn; return next; }), {step: 15}); round.title = localize("Dreht das Objekt um seine senkrechte Achse, nur für die 3D-Ansicht"); form.append(round);
        if (!models[item.figure]?.hang) { const above = number("Über dem Boden (m)", item.lift ?? 0, value => change(entry => { const next = {...entry, lift: Math.min(8, Math.max(0, value))}; if (!next.lift) delete next.lift; return next; }), {step: .1, min: 0, max: 8}); above.title = localize("Zum Beispiel für ein Schlagzeug auf einem Podest, nur für die 3D-Ansicht"); form.append(above); } }
      if (item.arc) form.append(number("Bogen von °", item.arc[0], value => change(entry => ({...entry, arc: [Math.min(value, entry.arc[1] - 5), entry.arc[1]]}))), number("Bogen bis °", item.arc[1], value => change(entry => ({...entry, arc: [entry.arc[0], Math.max(value, entry.arc[0] + 5)]}))));
      if (item.kind === "truss" || item.kind === "line") form.append(number(item.kind === "truss" ? "Dicke" : "Linienstärke", item.thick ?? 1, value => change(entry => ({...entry, thick: Math.min(40, Math.max(.2, value))})), {min: .2, step: .5}));
      panel.append(form);
    }
    const style = el("section", "", "lk-content-box");
    style.append(el("h4", "Aussehen"));
    if (item.kind !== "image") { const color = field("Farbe", "color", item.color?.slice(0, 7) ?? (item.kind === "figure" ? plainColor : "#ffffff")); color.input.addEventListener("change", () => change(entry => { const next = {...entry, color: color.input.value}; if (next.color === (entry.kind === "figure" ? plainColor : "#ffffff")) delete next.color; return next; })); style.append(color.wrap); }
    const usual = item.kind === "image" ? 1 : item.kind === "text" ? .7 : item.kind === "figure" ? 1 : item.kind === "area" ? item.floor ? .5 : item.filled ? .16 : .34 : .55;
    let alpha = item.alpha ?? usual;
    style.append(paramBar({label: "Deckkraft", value: alpha, usual, onInput: value => { alpha = value; }, onChange: () => change(entry => ({...entry, alpha}))}));
    const check = (label, on, set) => { const box = field(label, "checkbox", on); box.input.addEventListener("change", () => change(entry => set({...entry}, box.input.checked))); style.append(box.wrap); };
    if (item.kind === "area" && !item.floor) { check("Gefüllt", item.filled === true, (entry, on) => { entry.filled = on; delete entry.soft; return entry; }); if (!item.round && !item.triangle) { let corner = item.corner ?? 0; style.append(paramBar({label: "Runde Ecken", value: corner, max: .5, onInput: value => { corner = value; }, onChange: () => change(entry => ({...entry, corner}))})); } }
    if (item.kind === "line") check("Gestrichelt", item.dashed === true, (entry, on) => { if (on) entry.dashed = true; else delete entry.dashed; return entry; });
    if (item.kind !== "figure") check("Vor dem Licht zeichnen", item.front === true, (entry, on) => { if (on) entry.front = true; else delete entry.front; return entry; });
    panel.append(style);
    if (item.points && list.length === 1) panel.append(el("p", "Ziehe die gelben Punkte. Aus den kleinen weißen Punkten dazwischen entstehen neue.", "lk-hint"));
    return panel;
  }

  const bodyPicture = kind => sheet(44, 32, context => { const wide = isWide(kind), long = isLong(kind); drawBody(context, {kind, w: long ? 38 : wide ? 30 : 23, h: long ? 9 : kind === "matrix" ? 24 : wide ? 18 : 23, angle: ["head", "wash"].includes(kind) ? Math.PI / 2 : null, cells: [{paint: "#ffb02e", level: .8}]}); });
  function fixturePanel(list) {
    const panel = el("aside", "", "lk-inspector"), [item] = list, all = list.map(entry => entry.uuid), same = get => { const first = get(list[0]); return list.every(entry => get(entry) === first) ? first : null; };
    panel.append(list.length > 1 ? el("h3", `${list.length} Geräte`) : named("h3", fixtureName(item.uuid)));
    const row = arrange(list.length > 1);
    if (row) panel.append(row);
    const shapes = el("section", "", "lk-content-box"), grid = el("div", "", "dk-body-grid"), chosen = same(entry => look(entry.uuid).shape ?? "auto");
    const pick = (key, name, picture) => { const node = button("", () => setLook(all, {shape: key === "auto" ? null : key, sized: null, width: null, height: null}), "dk-body-tile"); node.append(picture); node.title = localize(name); node.setAttribute("aria-label", localize(name)); node.setAttribute("aria-pressed", String(chosen === key)); grid.append(node); };
    pick("auto", "Automatisch nach Gerätetyp", el("span", "Auto"));
    for (const [key, name] of Object.entries(bodyNames)) pick(key, name, bodyPicture(key));
    shapes.append(el("h4", "Symbol"), grid);
    panel.append(shapes);
    const form = el("div", "", "lk-form dk-two");
    if (list.length === 1) form.append(number("X", item.x, value => store({objects: null, items: [Object.assign(item, {x: value})]})), number("Y", item.y, value => store({objects: null, items: [Object.assign(item, {y: value})]})));
    const size = (key, value) => { for (const entry of list) Object.assign(entry, isWide(entry.kind) ? {[key]: Math.max(2, value)} : {width: Math.max(4, value), height: Math.max(4, value)}, {sized: true}); store({objects: null, items: list}); };
    form.append(number(isWide(item.kind) ? "Länge" : "Größe", item.width, value => size("width", value), {min: 2}));
    if (list.every(entry => isWide(entry.kind))) form.append(number("Höhe", item.height, value => size("height", value), {min: 2}), number("Drehung °", item.rotation, value => { for (const entry of list) Object.assign(entry, {rotation: (value % 360 + 360) % 360, sized: entry.sized}); store({objects: null, items: list}); }));
    form.append(number("Abstrahlwinkel °", same(entry => look(entry.uuid).spread ?? 0) || NaN, value => setLook(all, {spread: value === null ? null : Math.min(160, Math.max(1, value))}), {min: 1, max: 160, empty: true, placeholder: localize("Automatisch")}));
    form.append(deep(same(entry => look(entry.uuid).depth ?? null) ?? NaN, value => setLook(all, {depth: value})));
    panel.append(form);
    const hide = field("Lichtstrahl ausblenden", "checkbox", list.every(entry => entry.hidden)); hide.input.addEventListener("change", () => setLook(all, {hidden: hide.input.checked || null})); panel.append(hide.wrap);
    // Options that reach the light
    const real = options(all), box = el("section", "", "lk-content-box dk-real"), limits = el("div", "", "lk-form dk-two");
    box.append(el("h4", "Geräteoptionen"), el("p", "Diese Werte ändern das echte Licht.", "lk-hint"));
    const share = (key, label, usual) => limits.append(number(label, real.get(key) * 100, value => real.set(key, value === null ? usual : Math.min(1, Math.max(0, value / 100))), {min: 0, max: 100}));
    share("minDimmer", "Dimmer aus = %", 0); share("maxDimmer", "Dimmer voll = %", 1);
    if (list.every(entry => entry.moving)) limits.append(number("Pan-Versatz °", real.get("panOffset"), value => real.set("panOffset", value ?? 0), {min: -180, max: 180}), number("Tilt-Versatz °", real.get("tiltOffset"), value => real.set("tiltOffset", value ?? 0), {min: -90, max: 90}));
    const master = field("Master wirkt nicht auf diese Geräte", "checkbox", real.get("ignoresMaster") === true); master.input.addEventListener("change", () => real.set("ignoresMaster", master.input.checked));
    box.append(limits, master.wrap);
    panel.append(box);
    return panel;
  }
  function inspector() {
    const objects = picked(), list = fixtures();
    if (objects.length && list.length) { const panel = el("aside", "", "lk-inspector"); panel.append(el("h3", `${objects.length + list.length} Elemente ausgewählt`), arrange(true)); return panel; }
    if (objects.length) return objectPanel(objects);
    if (list.length) return fixturePanel(list);
    return null;
  }
  /** Keys while the stage is edited; true when the key was used. */
  function key(event, primary) {
    const letter = event.key.toLowerCase();
    if (primary && !event.altKey) return event.shiftKey && letter !== "d" ? false : letter === "c" ? copy() : letter === "x" ? copy() && remove() : letter === "v" ? paste() : letter === "d" && stage.chosenObjects.size ? duplicate() : false;
    if (!primary && !event.altKey && (event.key === "Delete" || event.key === "Backspace" && !event.shiftKey)) return remove();
    if (event.key === "Enter" && picked().length === 1 && picked()[0].kind === "text") { focusText(); return true; }
    return false;
  }
  const focusText = () => { const input = document.querySelector("#lps [data-stage-text]"); input?.focus(); input?.select(); };
  const menu = () => [["Kopieren", copy, {icon: "copy"}], ["Duplizieren", duplicate, {icon: "copy"}], ["Einfügen", paste, {disabled: !clipboard.length, gap: true}], null, ["Nach vorn", () => order("front"), {icon: "toFront"}], ["Nach hinten", () => order("back"), {icon: "toBack"}], ["Waagerecht spiegeln", () => change(item => flipObject(item, "x")), {icon: "flipX"}], ["Um 90° drehen", () => change(item => turnObject(item, 90)), {icon: "rotate"}], ...(picked().some(item => item.kind === "truss") ? [["Verbundene Traversen auswählen", () => stage.chooseConnected()]] : []), null, ["Löschen", remove, {icon: "trash", danger: true}]];
  return {shelf, inspector, add, addPicture, key, menu, focusText, remove, copy, duplicate, order, align, cut: () => copy() && remove(), flip: axis => change(item => flipObject(item, axis)), turn: by => change(item => turnObject(item, by)), get canPaste() { return clipboard.length > 0; }, paste};
}

