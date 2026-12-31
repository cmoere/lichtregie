import {decimal, button, el, field, iconButton, named, read, slider} from "./lightkey-ui.mjs";
import {curveEditor} from "./desk-curves.mjs";
import {darkMoveFields, darkMoveReason, darkMoveTarget, darkMoveTiming} from "./dark-move.mjs";
import {copyCurve, fadeTemplates} from "./effect-curves.mjs";
import {localize} from "./i18n.mjs";
import {shortcutText} from "./menu-keys.mjs";
import {curveNames} from "./lightkey-effects.mjs";

/* Settings of the elements on a live page while the page is edited, and the menu that opens with a
   right click. Every change applies at once, there is nothing to confirm. */

/** Live controls a frame can show for the cues inside it: [key, label, min, max, step, neutral]. */
import {frameControls,controlRange} from "./lightkey-engine.mjs";
export {frameControls};
export const frameShows = item => Array.isArray(item.controls) ? item.controls : ["speed", "fadeTime", "intensity"];
export const elementNames = {button: "Cue-Taste", fader: "Fader", cuelist: "Cueliste", frame: "Rahmen", text: "Text"};

let openedMenu = null;
const isMac = /Mac|iP(hone|ad|od)/.test(globalThis.navigator?.userAgent ?? "");
/** Closes the open menu, if there is one. */
export const closeContextMenu = () => openedMenu?.();
/**
 * Menu at the pointer. entries: [label, run, options] or null for a line. options: icon, danger, disabled, own (text of
 * the user), gap (room for an icon), key (text at the right), combo (shortcut such as "Primary+Shift+D"), checked,
 * sub (entries of a menu that opens at the side, or a function that returns them).
 */
let byKeyboard = false;
if (globalThis.document) { document.addEventListener("keydown", () => { byKeyboard = true; }, true); document.addEventListener("pointerdown", () => { byKeyboard = false; }, true); }
export function openContextMenu(host, event, entries, {onClose = null, onSide = null} = {}) {
  event.preventDefault();
  event.stopPropagation();
  openedMenu?.();
  const back = document.activeElement, menus = [], area = document.documentElement;
  const outside = other => { if (!menus.some(menu => menu.contains(other.target)) && !other.target.closest?.("[data-menu-title]")) close(); };
  function close() { for (const menu of menus.splice(0)) menu.remove(); document.removeEventListener("pointerdown", outside, true); removeEventListener("blur", close); if (openedMenu === close) openedMenu = null; onClose?.(); }
  const closeFrom = level => { for (const menu of menus.splice(level)) menu.remove(); for (const node of menus.at(-1)?.querySelectorAll("[aria-expanded=true]") ?? []) node.setAttribute("aria-expanded", "false"); };
  // Never below the pointer: a menu without room below or at the right opens above or to the left of it.
  const fit = (at, size, room, other = at) => Math.max(4, at + size + 8 <= room ? at : other - size >= 4 ? other - size : room - size - 8);
  function build(list, level) {
    const menu = el("div", "", "lk-menu lk-context");
    menu.setAttribute("role", "menu");
    menu.tabIndex = -1;
    // One entry is marked, never two: the pointer takes the mark along, and outside the menu there is none.
    menu.addEventListener("pointermove", move => { if (move.pointerType === "touch") return; const node = move.target.closest("button:not(:disabled)"); if (node ? node !== document.activeElement : menu.contains(document.activeElement)) (node ?? menu).focus({preventScroll: true}); });
    menu.addEventListener("pointerleave", () => { if (menus.at(-1) === menu && menu.contains(document.activeElement)) menu.focus({preventScroll: true}); });
    const usable = list.filter(entry => entry !== false && entry !== undefined);
    for (const entry of usable) {
      if (!entry) { if (menu.lastChild && menu.lastChild.tagName !== "HR") menu.append(document.createElement("hr")); continue; }
      const [label, run, {icon = null, danger = false, disabled = false, own = false, key = "", combo = "", checked = false, current = false, sub = null} = {}] = entry;
      const openSub = focus => {
        closeFrom(level + 1);
        node.setAttribute("aria-expanded", "true");
        const side = build(typeof sub === "function" ? sub() : sub, level + 1), box = node.getBoundingClientRect(), size = side.getBoundingClientRect();
        side.style.left = `${fit(box.right + 2, size.width, area.clientWidth, box.left - 2)}px`;
        side.style.top = `${Math.max(4, Math.min(box.top - 5, area.clientHeight - size.height - 8))}px`;
        if (focus) side.querySelector("button:not(:disabled)")?.focus({preventScroll: true});
      };
      const node = button(own ? "" : label, () => { if (sub) return openSub(true); close(); run(); }, danger ? "lk-danger" : "", checked ? "check" : icon);
      if (own) node.append(named("span", label));
      node.setAttribute("role", "menuitem");
      node.disabled = disabled;
      if (checked) node.setAttribute("aria-checked", "true");
      if (current) node.dataset.current = "true";
      if (!icon && !checked) node.classList.add("lk-gap");
      const keys = key || (combo ? shortcutText(combo, isMac) : "");
      if (keys) node.append(el("kbd", keys));
      if (sub) { node.classList.add("lk-more"); node.setAttribute("aria-haspopup", "menu"); node.setAttribute("aria-expanded", "false"); node.openSub = openSub; }
      node.addEventListener("pointerenter", other => { if (other.pointerType === "touch") return; if (sub && !disabled) { if (node.getAttribute("aria-expanded") !== "true") openSub(false); } else closeFrom(level + 1); });
      menu.append(node);
    }
    if (menu.lastChild?.tagName === "HR") menu.lastChild.remove();
    menu.addEventListener("keydown", press => {
      const items = [...menu.querySelectorAll("button:not(:disabled)")], at = items.indexOf(document.activeElement);
      if (press.key === "Escape") { if (level) { closeFrom(level); menus.at(-1)?.querySelector("[aria-haspopup]:focus, button:not(:disabled)")?.focus(); } else { close(); back?.focus?.(); } }
      else if (press.key === "ArrowDown") items[(at + 1) % items.length]?.focus();
      else if (press.key === "ArrowUp") items[(at - 1 + items.length) % items.length]?.focus();
      else if (press.key === "Home") items[0]?.focus();
      else if (press.key === "End") items.at(-1)?.focus();
      else if (press.key === "ArrowRight" && items[at]?.openSub) items[at].openSub(true);
      else if (press.key === "ArrowLeft" && level) { const from = menus[level - 1].querySelector("[aria-expanded=true]"); closeFrom(level); from?.focus(); }
      else if (["ArrowLeft", "ArrowRight"].includes(press.key) && onSide) onSide(press.key === "ArrowLeft" ? -1 : 1);
      else if (press.key.length === 1 && !press.ctrlKey && !press.metaKey && !press.altKey) {
        // Typing a letter goes to the next entry that starts with it.
        const next = [...items.slice(at + 1), ...items.slice(0, at + 1)].find(item => item.textContent.trim().toLocaleLowerCase().startsWith(press.key.toLocaleLowerCase()));
        if (press.key === " ") return;
        next?.focus();
      } else return;
      press.preventDefault();
      press.stopPropagation();
    });
    menus.push(menu);
    host.append(menu);
    return menu;
  }
  const first = build(entries, 0), {width, height} = first.getBoundingClientRect();
  first.style.left = `${fit(event.clientX + 1, width, area.clientWidth)}px`;
  first.style.top = `${fit(event.clientY + 1, height, area.clientHeight)}px`;
  openedMenu = close;
  document.addEventListener("pointerdown", outside, true);
  addEventListener("blur", close);
  // Opened with the keyboard: the first entry is ready. With the mouse nothing is marked yet.
  (byKeyboard ? first.querySelector("button:not(:disabled)") ?? first : first).focus({preventScroll: true});
  return close;
}

export function createInspector({getProgram, commit, palette, activeItems, openDesign, actions, persist = commit, showTransition = null}) {
  /** Field that stores its value as soon as it changes. */
  function control(form, key, label, kind, value, options, store) {
    const entry = field(label, kind, value, options);
    entry.input.dataset.key = key;
    entry.input.addEventListener("change", () => {
      const next = read(entry.input);
      if (kind === "number" && !Number.isFinite(next) && !options?.empty) { entry.input.value = value; return; }
      store(next);
      commit();
    });
    form.append(entry.wrap);
    return entry;
  }
  const nameOf = item => (item.kind === "sequence" ? getProgram().sequences : getProgram().presets)[item.id]?.name;

  /** Ordered list with buttons to move and remove entries. */
  function orderedList(list, label, {edit, missing, sourceList}) {
    const ol = el("ol", "", "lk-content");
    list.forEach((entry, index) => {
      const li = el("li"), text = label(entry);
      if (sourceList && text) {
        li.draggable=true;
        li.addEventListener("dragstart",event=>{
          event.dataTransfer.setData("application/x-pgb-lines",JSON.stringify({list:sourceList,ids:[entry]}));
          event.dataTransfer.effectAllowed="copy";
        });
      }
      const move = to => () => { if (to < 0 || to >= list.length) return; [list[index], list[to]] = [list[to], list[index]]; commit(); };
      li.append(text ? named("span", text) : el("span", missing));
      if (edit?.(entry)) li.append(iconButton("Werte in Design bearbeiten", "edit", edit(entry)));
      li.append(iconButton("Nach oben", "up", move(index - 1)), iconButton("Nach unten", "down", move(index + 1)), iconButton("Entfernen", "close", () => { list.splice(index, 1); commit(); }));
      ol.append(li);
    });
    return ol;
  }
  function chooser(label, choices, add) {
    const row = el("div", "", "lk-inline"), entry = field(label, "select", "", {choices: []});
    entry.input.dataset.key = "add";
    entry.input.add(new Option(localize("Auswählen …"), ""));
    for (const [key, text] of choices) { const option = new Option(text, key); option.dataset.localized = ""; entry.input.add(option); }
    entry.input.addEventListener("change", () => { if (entry.input.value) { add(entry.input.value); commit(); } });
    row.append(entry.wrap);
    return row;
  }

  const fadeFeatures = [["Intensity", "Dimmer"], ["Color", "Farbe"], ["PanTilt", "Position"], ["Zoom", "Zoom"], ["Shutter", "Shutter"]];
  const timingFields = [
    ["delayIn", "Wartezeit vor Einblenden (s)"],
    ["fadeIn", "Einblendzeit (s)"],
    ["delayOut", "Wartezeit vor Ausblenden (s)"],
    ["fadeOut", "Ausblendzeit (s)"]
  ];

  function transitionTiming(form, cues) {
    const section = el("details", "", "lk-transition-timing");
    const devices = [["", "Alle Geräte"], ...Object.entries(getProgram().fixtures ?? {}).map(([id, fixture]) => [id, fixture.name || id])];
    const scope = field("Geltungsbereich", "select", "", {choices: devices.slice(0, 1)});
    for (const [id, name] of devices.slice(1)) scope.input.add(new Option(name, id));
    const property = field("Eigenschaft", "select", "Intensity", {choices: fadeFeatures});
    const numbers = el("div", "", "lk-form dk-two");
    function refresh() {
      const fixture = scope.input.value;
      const feature = property.input.value;
      numbers.replaceChildren();
      for (const [key, label] of timingFields) {
        const getRules = cue => fixture ? cue.fixtureTiming?.[fixture]?.[feature] : cue.propertyTiming?.[feature];
        const values = cues.map(cue => getRules(cue)?.[key]);
        const mixed = new Set(values).size > 1;
        const entry = field(label, "number", mixed ? "" : values[0], {
          min: 0, max: 600, step: .01, placeholder: localize(mixed ? "Verschieden" : fixture ? "Wie Eigenschaft" : "Standard")
        });
        entry.input.addEventListener("change", () => {
          if (!entry.input.validity.valid) {
            entry.input.reportValidity();
            return;
          }
          const value = read(entry.input);
          for (const cue of cues) {
            const rules = {...getRules(cue)};
            if (Number.isFinite(value)) rules[key] = value;
            else delete rules[key];
            if (fixture) {
              const overrides = {...(Object.hasOwn(cue.fixtureTiming ?? {}, fixture) ? cue.fixtureTiming[fixture] : undefined)};
              if (Object.keys(rules).length) overrides[feature] = rules;
              else delete overrides[feature];
              const devices = {...cue.fixtureTiming};
              if (Object.keys(overrides).length) Object.defineProperty(devices, fixture, {value: overrides, enumerable: true, configurable: true, writable: true});
              else delete devices[fixture];
              if (Object.keys(devices).length) cue.fixtureTiming = devices;
              else delete cue.fixtureTiming;
            } else {
              const properties = {...cue.propertyTiming};
              if (Object.keys(rules).length) properties[feature] = rules;
              else delete properties[feature];
              if (Object.keys(properties).length) cue.propertyTiming = properties;
              else delete cue.propertyTiming;
            }
          }
          entry.input.placeholder = localize(fixture ? "Wie Eigenschaft" : "Standard");
          persist();
        });
        numbers.append(entry.wrap);
      }
    }
    scope.input.addEventListener("change", refresh);
    property.input.addEventListener("change", refresh);
    refresh();
    section.append(el("summary", "Fade-Zeiten je Eigenschaft und Gerät"),
      el("p", "Leere Felder erben den allgemeinen Wert. 0 bedeutet sofort. Änderungen gelten beim nächsten Übergang.", "lk-hint"),
      scope.wrap, property.wrap, numbers);
    form.append(section);
  }

  function darkMoveSettings(form, cue, item) {
    const program = getProgram();
    const section = el("details", "", "lk-transition-timing lk-dark-move-settings");
    const devices = Object.entries(program.fixtures ?? {}).filter(([id, fixture]) =>
      fixture.map?.pan || fixture.map?.tilt || Object.hasOwn(cue.darkMove ?? {}, id));
    section.append(el("summary", "Dunkelfahrt je Moving Head"));
    section.append(el("p", "Ein Klick auf diese Zieltaste startet die Dunkelfahrt. Speichere eine feste Zielposition und trage die gemessene Fahrzeit mit Reserve ein.", "lk-hint"));
    if (!devices.length) section.append(el("p", "Im Projekt ist kein Moving Head mit Pan oder Tilt zugeordnet."));
    else {
      const fixture = field("Moving Head", "select", "", {choices: [["", "Gerät auswählen …"]]});
      for (const [id, info] of devices) {
        const option = new Option((Object.hasOwn(cue.darkMove ?? {}, id) ? "● " : "") + (info.name || id), id);
        option.dataset.localized = "";
        fixture.input.add(option);
      }
      const fields = el("div", "", "lk-form dk-two");
      function refresh() {
        fields.replaceChildren();
        const id = fixture.input.value;
        if (!id) return;
        const enabled = Object.hasOwn(cue.darkMove ?? {}, id);
        const {problem} = darkMoveTarget(program, cue, id);
        const toggle = field("Bei Aktivierung im Dunkeln fahren", "checkbox", enabled);
        toggle.input.disabled = Boolean(problem) && !enabled;
        toggle.input.addEventListener("change", () => {
          if (toggle.input.checked) {
            cue.darkMove = {...cue.darkMove, [id]: darkMoveTiming()};
          } else {
            delete cue.darkMove[id];
            if (!Object.keys(cue.darkMove).length) delete cue.darkMove;
          }
          const info = program.fixtures[id];
          fixture.input.selectedOptions[0].textContent = (toggle.input.checked ? "● " : "") + (info?.name || id);
          persist();
          refresh();
        });
        fields.append(toggle.wrap);
        if (problem) fields.append(el("p", darkMoveReason(problem), "lk-hint"));
        if (!enabled) return;
        const timing = darkMoveTiming(cue.darkMove[id]);
        for (const [key, label, , min, max] of darkMoveFields) {
          const fieldEntry = field(label, "number", timing[key], {min, max, step: .01, required: true});
          fieldEntry.input.addEventListener("change", () => {
            if (!fieldEntry.input.validity.valid) {
              fieldEntry.input.reportValidity();
              fieldEntry.input.value = cue.darkMove[id][key];
              return;
            }
            cue.darkMove[id][key] = read(fieldEntry.input);
            persist();
          });
          fields.append(fieldEntry.wrap);
        }
      }
      fixture.input.addEventListener("change", refresh);
      section.append(fixture.wrap, fields);
    }
    if (showTransition) section.append(button("Übergang prüfen …", () => showTransition(item)));
    form.append(section);
  }

  /** Fade curve of cues: a ready-made one, or an own one that is drawn below the form. */
  function propertyCurves(form,cues) {
    const section=el("details");
    section.append(el("summary","Fade-Kurven je Eigenschaft"));
    for (const [feature,label] of fadeFeatures) {
      const current=cues[0].propertyCurves?.[feature] ?? "default";
      const mixed=cues.some(cue=>(cue.propertyCurves?.[feature] ?? "default")!==current);
      control(section,"fade-"+feature,label,"select",mixed ? "" : current,
        {choices:[...(mixed ? [["","Verschieden"]] : []),["default","Wie Cue"],...curveNames]},value=>{
          if (!value) return;
          for (const cue of cues) {
            cue.propertyCurves ??= {};
            if (value==="default") delete cue.propertyCurves[feature];
            else cue.propertyCurves[feature]=value;
          }
        });
    }
    const choose=el("select"), fields=el("div");
    choose.add(new Option(localize("Gerät auswählen …"),""));
    for (const [id,fixture] of Object.entries(getProgram().fixtures ?? {})) {
      const active=cues.some(c=>Object.keys(c.fixtureCurves?.[id] ?? {}).length);
      choose.add(new Option((active ? "● " : "")+(fixture.name || id),id));
    }
    choose.setAttribute("aria-label",localize("Gerät"));
    choose.addEventListener("change",()=>{
      const id=choose.value;
      fields.replaceChildren();
      if (!id) return;
      for (const [key,label] of fadeFeatures) {
        const values=cues.map(c=>c.fixtureCurves?.[id]?.[key] ?? "default");
        const mixed=new Set(values).size>1;
        control(fields,"fixture-"+key,label,"select",mixed ? "" : values[0],
          {choices:[...(mixed ? [["","Verschieden"]] : []),["default","Wie Eigenschaft"],...curveNames]},value=>{
            if (!value) return;
            for (const c of cues) {
              c.fixtureCurves ??= {};
              if (!Object.hasOwn(c.fixtureCurves,id)) Object.defineProperty(c.fixtureCurves,id,{value:{},configurable:true,enumerable:true,writable:true});
              if (value==="default") delete c.fixtureCurves[id][key];
              else c.fixtureCurves[id][key]=value;
              if (!Object.keys(c.fixtureCurves[id]).length) delete c.fixtureCurves[id];
              if (!Object.keys(c.fixtureCurves).length) delete c.fixtureCurves;
            }
          });
      }
    });
    section.append(el("h4","Ausnahmen je Gerät"),choose,fields);
    form.append(section);
  }
  function fadeCurve(form, key, label, cues, usual) {
    const words = cues.map(cue => typeof cue[key] === "object" && cue[key] ? "own" : cue[key] ?? usual), value = words.every(word => word === words[0]) ? words[0] : "";
    control(form, key, label, "select", value, {choices: [...(value ? [] : [["", "Verschieden"]]), ...(usual === "same" ? [["same", "Wie beim Einblenden"]] : []), ...curveNames, ["own", "Eigene Kurve"]]}, next => {
      if (next !== "") for (const cue of cues) { if (next === "same") delete cue[key]; else cue[key] = next === "own" ? copyCurve(fadeTemplates.soft) : next; }
    });
    return value === "own" && cues.length === 1 ? curveEditor(label, cues[0][key], store => { if (store) persist(); }, {ends: [0, 1], templates: fadeTemplates, scale: ["0 %", "50 %", "100 %"],
      seconds: () => key === "curve" ? cues[0].fadeIn : cues[0].fadeOut, unit: value => `${decimal(value)} s`}).node : null;
  }
  function cueContent(panel, cue) {
    const box = el("section", "", "lk-content-box");
    box.append(el("h4", "Inhalt"));
    if (cue.items.length) box.append(orderedList(cue.items, nameOf, {missing: "Preset fehlt", edit: item => item.kind === "preset" && getProgram().presets[item.id] ? () => openDesign(item.id) : null}));
    else box.append(el("p", "Dieser Cue ist noch leer. Füge Presets oder Sequenzen hinzu, auch durch Ziehen aus der Palette.", "lk-hint"));
    const row = chooser("Preset oder Sequenz hinzufügen", palette().map(node => [`${node.kind}:${node.id}`, nameOf(node) ?? ""]), value => {
      const [kind, id] = value.split(":");
      if (!cue.items.some(item => item.id === id)) cue.items.push({kind, id});
    });
    const active = activeItems();
    const take = button("Aktive Presets übernehmen", () => { cue.items = activeItems(); commit(); }, "", "check");
    take.disabled = !active.length;
    row.append(take);
    box.append(row);
    panel.append(box);
  }

  function cueSettings(panel, page, item) {
    const program = getProgram(), cue = program.cues[item.cue];
    if (!cue) return;
    const form = el("div", "", "lk-form"), drawn = [];
    const number = (key, label, value, options, store) => control(form, key, label, "number", value, options, store);
    control(form, "name", "Name", "text", cue.name, {maxLength: 60}, value => { cue.name = value.trim().slice(0, 60) || cue.name; });
    if (item.kind === "button" || item.kind === "line") {
      number("fadeIn", "Einblendzeit (s)", cue.fadeIn, {min: 0, step: .1}, value => { cue.fadeIn = Math.max(0, value); });
      number("fadeOut", "Ausblendzeit (s)", cue.fadeOut, {min: 0, step: .1}, value => { cue.fadeOut = Math.max(0, value); });
      propertyCurves(form,[cue]);
      transitionTiming(form,[cue]);
      darkMoveSettings(form, cue, item);
      drawn.push(fadeCurve(form, "curve", "Kurve beim Einblenden", [cue], "linear"), fadeCurve(form, "curveOut", "Kurve beim Ausblenden", [cue], "same"));
      number("hold", "Haltezeit (s, leer = bis zum Ausschalten)", cue.hold > 0 ? cue.hold : "", {min: 0, step: .1, empty: true}, value => { cue.hold = value > 0 ? value : -1; });
      if (item.kind === "button") control(form, "behavior", "Verhalten", "select", item.behavior ?? "toggle", {choices: [["toggle", "Umschalten"], ["flash", "Flash (solange gedrückt)"]]}, value => { item.behavior = value; });
    } else control(form, "vertical", "Ausrichtung", "select", item.vertical ? "1" : "0", {choices: [["1", "Senkrecht"], ["0", "Waagerecht"]]}, value => {
      const upright = value === "1";
      if (upright !== (item.vertical === true)) Object.assign(item.rect, {width: item.rect.height, height: item.rect.width});
      item.vertical = upright;
    });
    if (item.kind==="fader") number("faderMax","Fader-Maximum (%)",Math.round((item.faderMax ?? 1)*100),{min:1,max:100,step:1},value=>{
      item.faderMax=Math.max(1,Math.min(100,Math.round(value)))/100;
    });
    number("priority", "Priorität", cue.priority, {step: 1}, value => { cue.priority = Math.trunc(value); });
    number("intensity", "Intensität (%)", Math.round(cue.intensity * 100), {min: 0, max: 100, step: 1}, value => { cue.intensity = Math.min(1, Math.max(0, value / 100)); });
    if (item.kind === "line") { control(form, "note", "Notiz", "text", cue.note ?? "", {maxLength: 200}, value => { if (value.trim()) cue.note = value.trim().slice(0, 200); else delete cue.note; }); control(form, "protected", "Nur entsperrt auslösbar", "checkbox", cue.requiresUnlock === true, {}, value => { cue.requiresUnlock = value; }); }
    if (item.kind === "button") {
      control(form, "color", "Farbe", "color", item.color ?? "#5a6670", {}, value => { item.color = value; });
      control(form, "auto", "Farbe aus dem Inhalt", "checkbox", !item.color, {}, value => { item.color = value ? null : "#5a6670"; });
      const keys = [["", "Keine"], ...Array.from({length: 9}, (_, index) => [String(index + 1), `Szenentaste ${index + 1}`])];
      control(form, "shortcut", "Tastaturtaste", "select", cue.shortcut ?? "", {choices: keys}, value => {
        if (value) for (const other of Object.values(program.cues)) if (other.shortcut === value) delete other.shortcut;
        if (value) cue.shortcut = value; else delete cue.shortcut;
      });
      control(form, "whole", "Ersetzt andere Szenen", "checkbox", cue.whole === true, {}, value => { if (value) cue.whole = true; else delete cue.whole; });
      control(form, "startup", "Beim Start aktivieren", "checkbox", cue.startup === true, {}, value => { cue.startup = value; });
      control(form, "shutdown", "Beim Beenden aktivieren", "checkbox", cue.shutdown === true, {}, value => { cue.shutdown = value; });
      control(form, "protected", "Nur entsperrt auslösbar", "checkbox", cue.requiresUnlock === true, {}, value => { cue.requiresUnlock = value; });
    }
    cueContent(panel, cue);
    panel.append(form, ...drawn.filter(Boolean));
    if (item.kind === "button") panel.append(liveControls([item]));
  }
  /** Which live controls the chosen buttons show. */
  function bounds(form,item,shown) {
    for (const entry of frameControls) {
      const [key,label,min,max,step]=entry;
      if (!shown.includes(key)) continue;
      const [lo,hi]=controlRange(item,entry);
      for (const [side,title] of ["Minimum","Maximum"].entries()) {
        control(form,key+"-"+side,label+" · "+title,"number",side ? hi : lo,
          {min:side ? +(lo+step).toFixed(3) : min,max:side ? max : +(hi-step).toFixed(3),step},value=>{
            if (value<min || value>max || (side ? value<=lo : value>=hi)) return;
            item.controlBounds ??= {};
            item.controlBounds[key]=side ? [lo,value] : [value,hi];
          });
      }
    }
  }
  function liveControls(items) {
    const box = el("section", "", "lk-content-box"), form = el("div", "", "lk-form");
    for (const [key, label] of frameControls) {
      const count = items.filter(item => item.controls?.includes(key)).length;
      control(form, `show-${key}`, label, "checkbox", count === items.length, {}, value => { for (const item of items) { const next = frameControls.map(([name]) => name).filter(name => name === key ? value : item.controls?.includes(name)); if (next.length) item.controls = next; else delete item.controls; if (!value && item.controlBounds) delete item.controlBounds[key]; } }).input.indeterminate = count > 0 && count < items.length;
    }
    if (items.length===1) bounds(form,items[0],items[0].controls ?? []);
    box.append(el("h4", items[0].kind==="cuelist" ? "Regler der Cue-Liste" : "Regler auf der Taste"), form);
    return box;
  }

  /** Settings several buttons and faders have in common. A field stays empty while the values differ; only what is changed is stored. */
  function commonSettings(panel, items) {
    const program = getProgram(), cues = [...new Set(items.map(item => program.cues[item.cue]).filter(Boolean))], buttons = items.filter(item => item.kind === "button");
    if (!cues.length) return;
    const form = el("div", "", "lk-form"), same = (list, get) => { const [first, ...rest] = list.map(get); return rest.every(value => value === first) ? first : undefined; };
    const number = (key, label, get, options, store) => {
      const value = same(cues, get), entry = control(form, key, label, "number", value ?? "", {...options, empty: true, ...(value === undefined ? {placeholder: localize("Verschieden")} : {})}, next => { if (Number.isFinite(next)) for (const cue of cues) store(cue, next); });
      return entry;
    };
    const choice = (key, label, list, get, choices, store) => {
      const value = same(list, get);
      control(form, key, label, "select", value ?? "", {choices: value === undefined ? [["", "Verschieden"], ...choices] : choices}, next => { if (next !== "") for (const item of list) store(item, next); });
    };
    const check = (key, label, get, store) => {
      const value = same(cues, cue => get(cue) === true), entry = control(form, key, label, "checkbox", value === true, {}, next => { for (const cue of cues) store(cue, next); });
      entry.input.indeterminate = value === undefined;
    };
    number("fadeIn", "Einblendzeit (s)", cue => cue.fadeIn, {min: 0, step: .1}, (cue, value) => { cue.fadeIn = Math.max(0, value); });
    number("fadeOut", "Ausblendzeit (s)", cue => cue.fadeOut, {min: 0, step: .1}, (cue, value) => { cue.fadeOut = Math.max(0, value); });
    if (items.every(item => item.kind === "line")) number("hold", "Haltezeit (s, 0 = bis GO)", cue => cue.hold > 0 ? cue.hold : 0, {min: 0, step: .1}, (cue, value) => { cue.hold = value > 0 ? value : -1; });
    propertyCurves(form,cues);
    transitionTiming(form,cues);
    fadeCurve(form, "curve", "Kurve beim Einblenden", cues, "linear");
    fadeCurve(form, "curveOut", "Kurve beim Ausblenden", cues, "same");
    number("priority", "Priorität", cue => cue.priority, {step: 1}, (cue, value) => { cue.priority = Math.trunc(value); });
    number("intensity", "Intensität (%)", cue => Math.round(cue.intensity * 100), {min: 0, max: 100, step: 1}, (cue, value) => { cue.intensity = Math.min(1, Math.max(0, value / 100)); });
    if (buttons.length) {
      choice("behavior", "Verhalten", buttons, item => item.behavior ?? "toggle", [["toggle", "Umschalten"], ["flash", "Flash (solange gedrückt)"]], (item, value) => { item.behavior = value; });
      const colored = same(buttons, item => item.color ?? "");
      control(form, "color", "Farbe", "color", colored || "#5a6670", {}, value => { for (const item of buttons) item.color = value; });
      control(form, "auto", "Farbe aus dem Inhalt", "checkbox", colored === "", {}, value => { for (const item of buttons) item.color = value ? null : item.color ?? "#5a6670"; }).input.indeterminate = colored === undefined;
      check("whole", "Ersetzt andere Szenen", cue => cue.whole, (cue, value) => { if (value) cue.whole = true; else delete cue.whole; });
      check("protected", "Nur entsperrt auslösbar", cue => cue.requiresUnlock, (cue, value) => { cue.requiresUnlock = value; });
    }
    panel.append(el("p", items[0].kind === "line" ? "Eine Änderung gilt für alle gewählten Cues." : "Eine Änderung gilt für alle gewählten Tasten.", "lk-hint"), form);
    if (buttons.length) panel.append(liveControls(buttons));
  }

  function listSettings(panel, page, item) {
    const program = getProgram();
    const form = el("div", "", "lk-form");
    control(form, "name", "Name", "text", item.name, {maxLength: 60}, value => { item.name = value.trim().slice(0, 60); });
    control(form, "loops", "Nach dem letzten Cue von vorn beginnen", "checkbox", item.loops === true, {}, value => { item.loops = value; });
    const box = el("section", "", "lk-content-box");
    box.append(el("h4", "Reihenfolge"), item.cues.length ? orderedList(item.cues, id => program.cues[id]?.name, {missing: "Cue fehlt",sourceList:item.id}) : el("p", "Noch keine Cues. GO spielt sie später in dieser Reihenfolge.", "lk-hint"));
    const seen = new Set(), choices = [];
    for (const other of [page, ...program.pages.filter(entry => entry !== page)]) for (const entry of other.items) {
      if (entry.kind !== "button" || seen.has(entry.cue) || !program.cues[entry.cue]) continue;
      seen.add(entry.cue);
      choices.push([entry.cue, other === page ? program.cues[entry.cue].name : `${program.cues[entry.cue].name} (${other.name})`]);
    }
    const row = chooser("Cue hinzufügen", choices, id => item.cues.push(id));
    row.append(button("Alle Cues dieser Seite", () => {
      const buttons = page.items.filter(entry => entry.kind === "button" && program.cues[entry.cue]).sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
      item.cues = [...new Set(buttons.map(entry => entry.cue))];
      commit();
    }, "", "list"));
    box.append(row);
    panel.append(box, form,liveControls([item]));
  }

  function frameSettings(panel, item) {
    const form = el("div", "", "lk-form"), shown = frameShows(item);
    control(form, "name", "Name", "text", item.name ?? "", {maxLength: 60}, value => { item.name = value.trim().slice(0, 60); });
    control(form, "priority", "Priorität", "number", item.priority ?? 0, {step: 1}, value => { item.priority = Math.trunc(value); });
    control(form, "steps", "Tasten zum Weiterschalten", "checkbox", item.back === true || item.forward === true, {}, value => { item.back = item.forward = value; });
    for (const [key, label] of frameControls) control(form, `show-${key}`, label, "checkbox", shown.includes(key), {}, value => {
      item.controls = frameControls.map(([name]) => name).filter(name => name === key ? value : frameShows(item).includes(name));
    });
    bounds(form,item,shown);
    panel.append(el("p", "Die Regler wirken live auf alle Cues im Rahmen. Tasten gehören zum Rahmen, sobald du sie hineinziehst.", "lk-hint"), form);
  }

  return function inspector(page, items) {
    const panel = el("aside", "", "lk-inspector");
    // Cues of a list page: {kind: "line", cue}; the list itself with what its page shows.
    if (items[0].kind === "line") {
      panel.append(el("h3", items.length > 1 ? `${items.length} Cues ausgewählt` : "Cue"));
      if (items.length > 1) commonSettings(panel, items); else cueSettings(panel, page, items[0]);
      return panel;
    }
    if (items[0].list) {
      const {list} = items[0], form = el("div", "", "lk-form");
      panel.append(el("h3", "Cueliste"));
      control(form, "name", "Name", "text", list.name, {maxLength: 60}, value => { list.name = value.trim().slice(0, 60); });
      control(form, "size", "Schrift", "select", list.size === "large" ? "large" : "normal", {choices: [["normal", "Normal"], ["large", "Groß"]]}, value => { if (value === "large") list.size = value; else delete list.size; });
      control(form, "priority", "Seitenpriorität (höher gewinnt)", "number", page.priority ?? 0, {step: 1}, value => { page.priority = Math.trunc(Math.min(100, Math.max(-100, value))); });
      control(form, "loops", "Nach dem letzten Cue von vorn beginnen", "checkbox", list.loops === true, {}, value => { list.loops = value; });
      control(form, "tools", "Plus und Minus in den Zeilen", "checkbox", list.tools !== false, {}, value => { if (value) delete list.tools; else list.tools = false; });
      control(form, "xfade", "Regler zum Überblenden von Hand", "checkbox", list.xfade !== false, {}, value => { if (value) delete list.xfade; else list.xfade = false; });
      panel.append(form,liveControls([list]));
      return panel;
    }
    const head = el("div", "", "lk-inspector-head");
    const [item] = items;
    head.append(el("h3", items.length > 1 ? `${items.length} Elemente ausgewählt` : elementNames[item.kind] ?? "Element"));
    const bar = el("div", "", "lk-actions");
    for (const [label, run, {icon, danger} = {}] of actions(page, items)) bar.append(button(label, run, danger ? "lk-danger" : "", icon));
    head.append(bar);
    panel.append(head);
    if (items.length > 1) {
      commonSettings(panel, items);
      const others = getProgram().pages.filter(entry => entry !== page);
      if (others.length) panel.append(chooser("Auf eine andere Seite verschieben", others.map(entry => [entry.id, entry.name]), id => actions.move(page, items, id)));
      return panel;
    }
    if (item.kind === "button" || item.kind === "fader") cueSettings(panel, page, item);
    else if (item.kind === "cuelist") listSettings(panel, page, item);
    else if (item.kind === "frame") frameSettings(panel, item);
    else if (item.kind === "text") {
      const form = el("div", "", "lk-form");
      control(form, "text", "Text", "text", item.text ?? "", {maxLength: 120}, value => { item.text = value; });
      control(form, "align", "Ausrichtung", "select", item.align ?? "center", {choices: [["left", "Links"], ["center", "Mitte"], ["right", "Rechts"]]}, value => { if (value === "center") delete item.align; else item.align = value; });
      panel.append(form);
    }
    return panel;
  };
}
