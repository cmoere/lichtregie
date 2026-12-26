import {button, el, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";

/* Live pages in windows of their own, for a second screen. The windows belong to the desk: same data, same cues, only
   another place. They close with PGB Light and open again at the next start of the desktop app. */

/** pages(): all pages; draw(page): node with the page; key(page): changes when it has to be drawn again; tick(node): lights it up. */
export function createLiveWindows({root, pages, draw, key, tick, allOff, blocked, notice, remember = () => {}}) {
  const windows = new Map();
  const list = () => [...windows.values()].map(({view, page}) => ({page, x: view.screenX, y: view.screenY, width: view.outerWidth, height: view.outerHeight}));
  const keep = () => remember(list());

  function open(pageId = pages()[0]?.id, place = null) {
    if (!pages().length) return notice("Lege zuerst eine Live-Seite an.");
    const id = `pgb-live-${crypto.randomUUID()}`, size = place ? `width=${place.width},height=${place.height},left=${place.x},top=${place.y}` : "width=960,height=640";
    const view = window.open("", id, `popup,${size}`);
    if (!view) return notice("Der Browser hat das Fenster blockiert. Erlaube Pop-ups für diese Seite und versuche es noch einmal.");
    const page = view.document;
    page.documentElement.lang = document.documentElement.lang;
    page.head.replaceChildren(...[...document.querySelectorAll('link[rel="stylesheet"]')].map(link => { const copy = page.createElement("link"); copy.rel = "stylesheet"; copy.href = link.href; return copy; }));
    const frame = el("div", "", "dk-live-window"), head = el("header"), stage = el("div", "", "lk-body"), entry = {view, page: pageId, key: "", stage, frame};
    frame.id = "lps";
    head.setAttribute("role", "tablist");
    frame.append(head, stage);
    entry.head = head;
    page.body.replaceChildren(frame);
    windows.set(id, entry);
    view.addEventListener("resize", () => { stage.firstElementChild?.resize?.(); keep(); });
    view.addEventListener("pagehide", () => { if (windows.delete(id)) keep(); });
    // The keys of the desk work here too.
    page.addEventListener("keydown", event => {
      if (event.target.closest?.("input,textarea,select") || ["Enter", " "].includes(event.key) && event.target.closest?.("button,[role=button]")) return;
      const digit = /^[1-9]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey ? pages()[Number(event.key) - 1] : null;
      if (digit) { event.preventDefault(); entry.page = digit.id; refresh(); return keep(); }
      const {key: name, code, ctrlKey, metaKey, altKey, shiftKey} = event;
      if (!document.dispatchEvent(new KeyboardEvent("keydown", {key: name, code, ctrlKey, metaKey, altKey, shiftKey, bubbles: true, cancelable: true}))) event.preventDefault();
    });
    page.addEventListener("contextmenu", event => event.preventDefault());
    const beat = () => { if (view.closed || !windows.has(id)) return; view.requestAnimationFrame(beat); tick(stage); };
    view.requestAnimationFrame(beat);
    // Styles arrive a moment later, then the page fits its window.
    for (const link of page.querySelectorAll("link")) link.addEventListener("load", () => stage.firstElementChild?.resize?.());
    refresh();
    keep();
  }
  /** Something in the project changed: only pages that look different are drawn again. */
  function refresh() {
    for (const [id, entry] of windows) {
      const {view, head, stage, frame} = entry;
      if (view.closed) { windows.delete(id); continue; }
      const page = pages().find(item => item.id === entry.page) ?? pages()[0], off = blocked();
      Object.assign(view.document.documentElement.dataset, {appearance: document.documentElement.dataset.appearance ?? "system"});
      for (const [name, value] of Object.entries(root.dataset)) if (!["page", "menus", "projectClosed"].includes(name)) frame.dataset[name] = value;
      frame.dataset.page = "live";
      frame.style.setProperty("--dk-light", root.style.getPropertyValue("--dk-light"));
      view.document.title = `${page?.name ?? localize("Live")} · PGB Light`;
      const next = JSON.stringify([page?.id, off, pages().map(item => item.name), page ? key(page) : 0]);
      if (next === entry.key) continue;
      entry.key = next;
      const space = el("span", "", "lk-spacer"), dark = button("Alle Cues aus", () => allOff(), "dk-tool dk-text");
      dark.disabled = off;
      head.replaceChildren(...pages().map(item => { const node = named("button", item.name, "dk-tool dk-text"); node.type = "button"; node.setAttribute("role", "tab"); node.setAttribute("aria-selected", String(item === page)); node.addEventListener("click", () => { entry.page = item.id; refresh(); keep(); }); return node; }), space, dark);
      stage.replaceChildren(page ? draw(page) : el("p", "Diese Seite gibt es nicht mehr.", "dk-page-empty"));
      stage.firstElementChild.resize?.();
    }
  }
  /** Closes them without forgetting where they were. */
  const closeAll = () => { const all = [...windows.values()]; windows.clear(); for (const {view} of all) view.close(); };
  addEventListener("pagehide", closeAll);
  return {open, refresh, closeAll, get count() { return windows.size; }, restore(places) { for (const place of places) if (pages().some(page => page.id === place.page)) open(place.page, place); }};
}
