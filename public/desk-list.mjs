import {button, decimal, el, iconButton, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {applyCurve} from "./lightkey-effects.mjs";
import {changeGroup, groupLines, linesOf, listOf, moveLines} from "./cue-list.mjs";

/* The second kind of Live page: one cuelist over the whole page. Every line is a cue with its content and its times, groups
   divide the evening. A click chooses, a double click or the number starts a cue, GO and the space bar go on. */

const seconds = value => value >= 60 ? `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}` : `${decimal(Math.round(value * 10) / 10)} s`;
/** Small picture of a fade curve. */
function curvePicture(curve) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const at = share => applyCurve(curve, share);
  svg.setAttribute("viewBox", "0 0 18 12"); svg.setAttribute("aria-hidden", "true"); svg.classList.add("dk-list-curve");
  path.setAttribute("d", Array.from({length: 13}, (_, index) => `${index ? "L" : "M"}${(1 + index / 12 * 16).toFixed(1)} ${(11 - Math.min(1, Math.max(0, at(index / 12))) * 10).toFixed(1)}`).join(""));
  svg.append(path);
  return svg;
}

/**
 * chosen(page): Set of chosen lines, kept by the desk; choose(page, ids) changes it. saved(item, running): the project
 * changed, running is the cue that was on. content(cue) → [names]. menu(event, page, ids). newCue(page, place), drop(page, entry, place).
 */
export function createListPage({engine, listControls = () => [], getProgram, color, content, isBlocked, isLocked, chosen, choose, saved, menu, newCue, copyCue, removeCues, drop, settings, status}) {
  const queries = new Map(); // page → search text
  let naming = null;

  function page(data, {plain = false, onMenu = () => {}} = {}) {
    const node = el("section", "", "dk-list"), program = getProgram(), item = listOf(data), blocked = isBlocked(), open = !plain && !isLocked();
    const names = id => program.cues[id]?.name, picked = () => plain ? new Set() : chosen(data);
    node.dataset.size = item.size === "large" ? "large" : "normal";
    node.dataset.list = item.id;
    node.tabIndex = -1;
    /** Runs a change of the order and keeps the running cue the running one. */
    const edit = run => { const running = item.cues[engine.cuelistState(item.id).index] ?? null, result = run(); saved(item, running); return result; };

    /* ---------- transport ---------- */
    const head = el("header"), go = button("GO", () => engine.cuelistGo(item.id), "lk-go"), back = iconButton("Voriger Cue", "arrowLeft", () => engine.cuelistBack(item.id), "dk-tool"), stop = iconButton("Stopp", "stop", () => engine.cuelistStop(item.id), "dk-tool");
    go.title = localize("Nächster Cue (Leertaste)");
    const now = el("div", "", "dk-list-now"), nowName = el("b"), nowRest = el("time"), nextName = el("small");
    now.append(nowName, nowRest, nextName);
    const search = Object.assign(document.createElement("input"), {type: "search", placeholder: localize("Cue suchen …"), value: queries.get(data.id) ?? ""});
    search.setAttribute("aria-label", localize("Cue suchen …"));
    search.addEventListener("input", () => { queries.set(data.id, search.value); lines(); });
    search.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Escape") { search.value = ""; queries.delete(data.id); lines(); node.focus({preventScroll: true}); } });
    const loop = iconButton("Nach dem letzten Cue von vorn beginnen", "repeat", () => { edit(() => { item.loops = !item.loops; }); }, "dk-tool");
    loop.setAttribute("aria-pressed", String(item.loops === true));
    for (const control of [go, back, stop]) control.disabled = blocked;
    const pause=button("Pause",()=>engine.cuelistPause(item.id,!engine.cuelistState(item.id).paused),"dk-tool dk-text");
    head.append(back, go, pause, stop, now, ...listControls(item,blocked), search);
    if (open) {
      const add = button("Cue", () => newCue(data, placeAfterChoice()), "dk-tool dk-text", "plus"), group = iconButton("Neue Gruppe", "group", () => newGroup(), "dk-tool");
      add.title = localize("Neuer Cue aus aktiven Presets und Einstellungen von Hand");
      head.append(add, group, loop, iconButton("Cueliste einstellen", "settings", () => settings(data), "dk-tool"));
    }
    const placeAfterChoice = () => { const last = linesOf(item).filter(line => picked().has(line.id)).at(-1); return last ? {near: last.id, side: last.kind === "group" ? "inside" : "after"} : {}; };
    function newGroup() {
      const ids = [...picked()], cues = ids.filter(id => item.cues.includes(id));
      const id = edit(() => groupLines(item, localize("Neue Gruppe"), cues, cues.length ? null : placeAfterChoice()));
      naming = id;
      choose(data, [id]);
    }

    /* ---------- lines ---------- */
    const table = el("div", "", "dk-list-table"), titles = el("div", "", "dk-list-titles"), rows = el("div", "", "dk-list-rows");
    titles.append(el("span"), el("span", "Nr."), el("span", "Name"), el("span", "Inhalt"), el("span", "Haltezeit"), el("span", "Überblenden"), el("span"));
    rows.setAttribute("role", "listbox");
    rows.setAttribute("aria-multiselectable", "true");
    rows.setAttribute("aria-label", item.name || localize("Cueliste"));
    table.append(titles, rows);
    let shown = [], byId = new Map(), at = null, next = null, painted = "";
    /** Lines are marked without drawing the page again, so that a double click still finds them. */
    function paintChoice() {
      const now = picked(), words = [...now].join();
      if (words === painted) return;
      painted = words;
      for (const [id, row] of byId) row.setAttribute("aria-selected", String(now.has(id)));
    }
    const select = ids => { choose(data, ids); paintChoice(); };

    /** Field in place of a text; done(value or null). */
    function typeIn(box, value, options, done) {
      const input = Object.assign(document.createElement("input"), {type: "text", value, maxLength: 60, ...options}), before = [...box.childNodes];
      let over = false;
      const finish = (keep, follow = 0) => { if (over) return; over = true; const text = input.value; box.replaceChildren(...before); done(keep ? text : null, follow); };
      input.addEventListener("keydown", event => {
        event.stopPropagation();
        const by = {ArrowUp: 1, ArrowDown: -1}[event.key];
        if (by && options?.time) { event.preventDefault(); const old = Number(input.value.replace(",", ".")) || 0; input.value = decimal(Math.max(0, Math.round((old + by * (event.altKey ? .1 : event.shiftKey ? 10 : 1)) * 10) / 10)); }
        else if (event.key === "Enter") { event.preventDefault(); finish(true); } else if (event.key === "Escape") { event.preventDefault(); finish(false); }
        else if (event.key === "Tab") { event.preventDefault(); finish(true, event.shiftKey ? -1 : 1); }
      });
      for (const type of ["click", "dblclick", "pointerdown"]) input.addEventListener(type, event => event.stopPropagation());
      input.addEventListener("blur", () => finish(true));
      box.replaceChildren(input);
      input.focus({preventScroll: true});
      // A number in front of a name stays, typing replaces what comes after it.
      const number = options?.time ? null : /^\d+[\s.:)–-]+/.exec(value);
      if (number && number[0].length < value.length) input.setSelectionRange(number[0].length, value.length); else input.select();
    }
    function rename(id) {
      const row = byId.get(id), line = shown.find(entry => entry.id === id);
      if (!row || !open) return false;
      const box = row.querySelector(".dk-list-name");
      box.setAttribute("aria-label", localize("Name"));
      typeIn(box, line.kind === "group" ? line.name : names(id) ?? "", {}, text => {
        const value = text?.trim().slice(0, 60);
        if (value && value !== (line.kind === "group" ? line.name : names(id))) edit(() => { if (line.kind === "group") changeGroup(item, id, {name: value}); else program.cues[id].name = value; });
        node.focus({preventScroll: true});
      });
      return true;
    }
    /** Hold or fade time: a chosen cue takes all chosen cues along. */
    function typeTime(id, key) {
      const row = byId.get(id), cue = program.cues[id];
      if (!row || !cue) return;
      const box = row.querySelector(`[data-time=${key}]`), old = key === "hold" ? cue.hold > 0 ? decimal(cue.hold) : "" : decimal(cue.fadeIn);
      typeIn(box, old, {time: true, inputMode: "decimal", placeholder: "–"}, (text, follow) => {
        if (text !== null && text !== old) {
          const value = Number(text.replace(",", ".")), cues = picked().has(id) ? [...picked()].map(entry => program.cues[entry]).filter(Boolean) : [cue];
          if (text.trim() === "" ? key === "hold" : Number.isFinite(value) && value >= 0) edit(() => { for (const entry of cues) if (key === "hold") entry.hold = value > 0 && text.trim() ? Math.min(86400, value) : -1; else entry.fadeIn = Math.min(3600, value); });
        }
        if (!follow) return;
        // Tab goes through the times line by line; the page may have been drawn again meanwhile.
        const cues = shown.filter(line => line.kind === "cue").map(line => line.id), order = cues.flatMap(entry => [[entry, "hold"], [entry, "fade"]]), to = order[order.findIndex(([entry, what]) => entry === id && what === key) + follow];
        if (to) requestAnimationFrame(() => document.querySelector(`#lps .dk-list[data-list="${CSS.escape(item.id)}"] [data-line="${CSS.escape(to[0])}"] [data-time=${to[1]}]`)?.click());
      });
    }

    function pick(id, event) {
      const now = picked();
      if (event.shiftKey && now.size) {
        const order = shown.map(line => line.id), from = order.indexOf([...now].at(-1)), to = order.indexOf(id);
        select([...new Set([...now, ...order.slice(Math.min(from, to), Math.max(from, to) + 1)])].filter(entry => entry !== id).concat(id));
      } else if (event.ctrlKey || event.metaKey) select(now.has(id) ? [...now].filter(entry => entry !== id) : [...now, id]);
      else select([id]);
    }
    const start = line => { if (!isBlocked() && line.index >= 0) engine.cuelistTo(item.id, line.index); };

    function cueRow(line) {
      const cue = program.cues[line.id], row = el("div", "", "dk-list-row"), skipped = item.skip?.includes(line.id) === true, first = el("span"), words = cue ? content(cue) : [];
      const use = Object.assign(document.createElement("input"), {type: "checkbox", checked: !skipped, disabled: !open});
      use.title = localize("Ohne Haken überspringt GO diesen Cue");
      use.setAttribute("aria-label", `${cue?.name ?? ""}: ${localize("Ohne Haken überspringt GO diesen Cue")}`);
      for (const type of ["click", "dblclick", "pointerdown", "keydown"]) use.addEventListener(type, event => event.stopPropagation());
      use.addEventListener("change", () => edit(() => { const ids = picked().has(line.id) ? [...picked()].filter(id => item.cues.includes(id)) : [line.id], left = new Set(item.skip ?? []); for (const id of ids) if (use.checked) left.delete(id); else left.add(id); if (left.size) item.skip = [...left]; else delete item.skip; }));
      first.append(use);
      const number = button(String(line.index + 1), () => start(line), "dk-list-number");
      number.disabled = blocked || !cue;
      number.title = localize("Diesen Cue jetzt starten");
      number.setAttribute("aria-label", `${localize("Diesen Cue jetzt starten")}: ${cue?.name ?? ""}`);
      number.addEventListener("dblclick", event => event.stopPropagation());
      const name = cue ? named("span", cue.name, "dk-list-name") : el("span", "Cue fehlt", "dk-list-name"), dot = el("i", "", "dk-list-dot"), title = el("span", "", "dk-list-title"), tint = color(line.id);
      if (tint) dot.style.background = tint; else dot.dataset.plain = "true";
      title.append(dot, name);
      const what = named("span", words.join(" · "), "dk-list-content");
      if (cue && !words.length) { what.textContent = localize("Noch leer: Presets hierher ziehen"); what.dataset.empty = "true"; }
      const hold = el("time", cue?.hold > 0 ? seconds(cue.hold) : "–"), fade = el("time", cue ? seconds(cue.fadeIn) : "");
      hold.dataset.time = "hold"; fade.dataset.time = "fade";
      if (cue) fade.prepend(curvePicture(cue.curve));
      if (open && cue) for (const [box, key, words] of [[hold, "hold", "Haltezeit in Sekunden, danach folgt der nächste Cue von selbst. Leer: bis GO"], [fade, "fade", "Überblendzeit in Sekunden"]]) {
        box.title = localize(words);
        box.addEventListener("click", event => { event.stopPropagation(); if (!picked().has(line.id)) select([line.id]); typeTime(line.id, key); });
        box.addEventListener("dblclick", event => event.stopPropagation());
      }
      const tools = el("span", "", "dk-list-tools");
      if (open && item.tools !== false) tools.append(iconButton("Cue darunter einfügen (Umschalt: darüber, Alt: Kopie)", "plus", event => event.altKey ? copyCue(data, [line.id]) : newCue(data, {near: line.id, side: event.shiftKey ? "before" : "after"}), "dk-mod"), iconButton("Cue entfernen", "minus", () => removeCues(data, picked().has(line.id) ? [...picked()] : [line.id]), "dk-mod"));
      for (const type of ["click", "dblclick"]) tools.addEventListener(type, event => event.stopPropagation());
      row.append(first, number, title, what, hold, fade, tools, el("i", "", "dk-list-bar"));
      row.dataset.skip = String(skipped);
      if (line.group) row.dataset.inside = "true";
      row.addEventListener("dblclick", () => start(line));
      return row;
    }
    function groupRow(line) {
      const row = el("div", "", "dk-list-row dk-list-group"), fold = iconButton(line.closed ? "Gruppe aufklappen" : "Gruppe zuklappen", "chevron", () => toggle(line), "dk-mod"), count = el("small", line.count === 1 ? "1 Cue" : `${line.count} Cues`);
      const title = el("span", "", "dk-list-title");
      title.append(fold, named("b", line.name, "dk-list-name"), count);
      row.dataset.closed = String(line.closed);
      row.append(title);
      if (open && item.tools !== false) { const tools = el("span", "", "dk-list-tools"); tools.append(iconButton("Cue in diese Gruppe einfügen", "plus", () => newCue(data, {near: line.id, side: "inside"}), "dk-mod")); for (const type of ["click", "dblclick"]) tools.addEventListener(type, event => event.stopPropagation()); row.append(tools); }
      fold.addEventListener("click", event => event.stopPropagation());
      row.addEventListener("dblclick", () => { if (open) rename(line.id); });
      return row;
    }
    // Folding is only a view: it is kept with the project, but it is no step to undo.
    const toggle = line => { changeGroup(item, line.id, {closed: !line.closed}); saved(item, item.cues[engine.cuelistState(item.id).index] ?? null, true); };

    function lines() {
      const query = search.value, scroll = rows.scrollTop;
      shown = linesOf(item, names, query);
      byId = new Map();
      rows.replaceChildren(...shown.map(line => {
        const row = line.kind === "group" ? groupRow(line) : cueRow(line), on = picked().has(line.id);
        row.dataset.line = line.id;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(on));
        if (!plain) {
          row.addEventListener("click", event => pick(line.id, event));
          row.addEventListener("contextmenu", event => { if (!picked().has(line.id)) select([line.id]); menu(event, data, line); });
        }
        if (open) {
          row.draggable = true;
          row.addEventListener("dragstart", event => {
            if (event.target !== row) return;
            const ids = picked().has(line.id) ? shown.map(entry => entry.id).filter(id => picked().has(id)) : [line.id];
            event.dataTransfer.setData("application/x-pgb-lines", JSON.stringify({list: item.id, ids}));
            event.dataTransfer.effectAllowed = "copyMove";
            row.dataset.dragged = "true";
          });
          row.addEventListener("dragend", () => { delete row.dataset.dragged; mark(null); });
        }
        byId.set(line.id, row);
        return row;
      }));
      if (!item.cues.length && !shown.length) rows.append(el("p", open ? "Noch leer: „+ Cue“ nimmt auf, was gerade leuchtet. Du kannst auch Presets aus der Palette hierher ziehen." : "Dieser Ablauf ist noch leer.", "dk-page-empty"));
      else if (!shown.length) rows.append(el("p", "Kein Cue mit diesem Namen.", "dk-page-empty"));
      rows.scrollTop = scroll;
      at = next = null; painted = "";
      show();
      if (naming && byId.has(naming)) { const id = naming; naming = null; requestAnimationFrame(() => rename(id)); }
    }

    /* ---------- dragging: lines to another place, presets from the palette ---------- */
    const marker = el("i", "", "dk-list-marker");
    let target = null;
    function mark(place) {
      target = place;
      marker.remove();
      for (const row of byId.values()) delete row.dataset.over;
      if (!place?.near) return;
      const row = byId.get(place.near);
      if (place.side === "on" || place.side === "inside") row.dataset.over = "true"; else row[place.side === "before" ? "before" : "after"](marker);
    }
    const kindOf = event => event.dataTransfer.types.includes("application/x-pgb-lines") ? "lines" : event.dataTransfer.types.includes("application/x-pgb-preset") ? "preset" : null;
    if (open) {
      rows.addEventListener("dragover", event => {
        const kind = kindOf(event);
        if (!kind) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = kind === "preset" || event.altKey ? "copy" : "move";
        const row = event.target.closest(".dk-list-row"), id = row?.dataset.line;
        if (!row) { if (!event.target.closest(".dk-list-marker")) mark(shown.length ? {near: shown.at(-1).id, side: "after", end: true} : {}); return; }
        const box = row.getBoundingClientRect(), share = (event.clientY - box.top) / box.height, group = row.classList.contains("dk-list-group");
        // In the middle of a cue a preset joins it; at its edges a new line comes in.
        mark({near: id, side: group ? share < .3 ? "before" : "inside" : kind === "preset" && share > .25 && share < .75 ? "on" : share < .5 ? "before" : "after"});
      });
      rows.addEventListener("dragleave", event => { if (!rows.contains(event.relatedTarget)) mark(null); });
      rows.addEventListener("drop", event => {
        const kind = kindOf(event), place = target?.end ? {} : target ?? {};
        mark(null);
        if (!kind) return;
        event.preventDefault();
        event.stopPropagation();
        let entry; try { entry = JSON.parse(event.dataTransfer.getData(kind === "lines" ? "application/x-pgb-lines" : "application/x-pgb-preset")); } catch { return; }
        if (kind === "preset") return drop(data, entry, place);
        if (!Array.isArray(entry?.ids)) return;
        if (entry.list !== item.id || event.dataTransfer.effectAllowed==="copy") return drop(data,{...entry,kind:"lines"},place);
        if (event.altKey) copyCue(data, entry.ids, place); else edit(() => moveLines(item, entry.ids, place));
      });
      rows.addEventListener("click", event => { if (event.target === rows && picked().size) select([]); });
    }
    if (!plain) rows.addEventListener("contextmenu", event => { if (event.target.closest(".dk-list-row")) return; menu(event, data, null); });
    else node.addEventListener("contextmenu", onMenu);

    /* ---------- crossfade by hand ---------- */
    const foot = el("label", "", "dk-xfade"), slide = Object.assign(document.createElement("input"), {type: "range", min: 0, max: 100, step: 1, value: 0, disabled: blocked});
    let over = false;
    slide.setAttribute("aria-label", localize("Von Hand zum nächsten Cue überblenden"));
    slide.addEventListener("input", () => { if (isBlocked()) return void (slide.value = "0"); if (over) return void (slide.value = "100"); over = engine.cuelistFade(item.id, slide.valueAsNumber / 100); });
    slide.addEventListener("change", () => { if (over) { over = false; slide.value = "0"; } });
    slide.addEventListener("keydown", event => event.stopPropagation());
    foot.append(el("small", "Überblenden"), slide);

    /* ---------- keys ---------- */
    function key(event, primary) {
      const now = picked(), order = shown.map(line => line.id), last = [...now].at(-1), place = order.indexOf(last);
      if (["ArrowDown", "ArrowUp"].includes(event.key) && !primary && !event.altKey && order.length) {
        const to = order[place < 0 ? event.key === "ArrowDown" ? 0 : order.length - 1 : Math.min(order.length - 1, Math.max(0, place + (event.key === "ArrowDown" ? 1 : -1)))];
        select(event.shiftKey ? [...[...now].filter(id => id !== to), to] : [to]);
        document.querySelector(`#lps .dk-list[data-list="${CSS.escape(item.id)}"] [data-line="${CSS.escape(to)}"]`)?.scrollIntoView({block: "nearest"});
        return true;
      }
      const line = shown[place];
      if (!line) return false;
      if (["ArrowLeft", "ArrowRight"].includes(event.key) && line.kind === "group" && !primary) { if (line.closed === (event.key === "ArrowRight")) toggle(line); return true; }
      if (event.key === "Enter" && primary) { start(line); return true; }
      if ((event.key === "Enter" || event.key === "F2") && open && !event.shiftKey && !event.altKey) return rename(line.id);
      if ((event.key === "Delete" || event.key === "Backspace") && open && !event.shiftKey && !primary) { removeCues(data, [...now]); return true; }
      if (event.key === "Escape" && now.size) { select([]); return true; }
      return false;
    }

    /** Called for every picture: where the list is and how far. */
    function show() {
      paintChoice();
      const playback=engine.cuelistState(item.id);
      pause.disabled=blocked || !playback.running;
      const caption=localize(playback.paused ? "Fortsetzen" : "Pause");
      if (pause.textContent!==caption) pause.textContent=caption;
      const time = engine.cuelistTiming(item.id), coming = engine.cuelistUpcoming(item.id), current = item.cues[time.index] ?? null, after = item.cues[coming] ?? null;
      if (current !== at || after !== next) {
        at = current; next = after;
        for (const [id, row] of byId) { const line = shown.find(entry => entry.id === id), group = line.kind === "group" ? line.closed && line.first >= 0 && time.index >= line.first && time.index < line.first + line.count : id === current; if (group) row.dataset.current = "true"; else delete row.dataset.current; row.dataset.next = String(id === after); }
        const row = byId.get(current);
        if (row && rows.clientHeight && (row.offsetTop < rows.scrollTop + 24 || row.offsetTop + row.offsetHeight > rows.scrollTop + rows.clientHeight - 24)) rows.scrollTo({top: Math.max(0, row.offsetTop - rows.clientHeight / 3), behavior: "smooth"});
        nowName.textContent = current ? names(current) ?? "" : localize("Bereit");
        nextName.textContent = after ? `${localize("Danach")}: ${names(after) ?? ""}` : current ? localize("Letzter Cue") : "";
      }
      const row = byId.get(current), fading = time.elapsed < time.fade, holding = !fading && time.hold > 0 && time.elapsed < time.fade + time.hold;
      const share = fading ? time.elapsed / time.fade : holding ? 1 - (time.elapsed - time.fade) / time.hold : 0, rest = fading ? localize("blendet über") : holding ? `${localize("noch")} ${seconds(Math.ceil(time.fade + time.hold - time.elapsed))}` : "";
      if (row) { row.style.setProperty("--share", share.toFixed(3)); row.dataset.time = fading ? "fade" : holding ? "hold" : ""; }
      if (nowRest.textContent !== rest) nowRest.textContent = rest;
    }

    node.append(head, table);
    if (item.xfade !== false && !blocked) node.append(foot);
    Object.assign(node, {show, resize() {}, key, rename});
    lines();
    return node;
  }
  return {page, nameNext(id) { naming = id; }, focusSearch(root) { const input = root.querySelector(".dk-list input[type=search]"); input?.focus(); input?.select(); return Boolean(input); }};
}
