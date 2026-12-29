// Small window in the preview for the picture of the projector or video wall: choose the input, see it, take a colour from it.
import {button, el, field, hex, iconButton} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";

/** signal: createSignal(); hasScreens(): a screen stands on the stage; addScreen(figure); pickColor(color). */
export function createSignalPanel({signal, hasScreens, addScreen, pickColor, onShown = () => {}}) {
  const node = el("section", "", "dk-signal"), body = el("div", "", "dk-signal-body");
  node.setAttribute("aria-label", localize("Beamer oder Videowall"));
  node.hidden = true;
  const head = el("header"), monitor = Object.assign(document.createElement("video"), {muted: true, playsInline: true, autoplay: true});
  monitor.setAttribute("aria-label", localize("Bild vom Videoeingang"));
  head.append(el("strong", "Beamer oder Videowall"), iconButton("Schließen", "close", () => api.close(), "dk-tool"));
  node.append(head, body);
  // The panel lies on the stage: its clicks and keys are not meant for the lamps below it.
  for (const type of ["pointerdown", "click", "dblclick", "contextmenu", "wheel"]) node.addEventListener(type, event => event.stopPropagation());
  node.addEventListener("keydown", event => { event.stopPropagation(); if (event.key === "Escape") { event.preventDefault(); api.close(); } });

  let list = [], shown = "", helpOpen = false;
  const name = (item, index) => item.label ? item.label.replace(/\s*\([\da-f]{4}:[\da-f]{4}\)$/i, "") : `${localize("Videoeingang")} ${index + 1}`;
  async function search() { list = await signal.inputs().catch(() => []); shown = ""; render(); }
  function help() {
    const box = el("details", "", "dk-signal-help"), steps = el("div");
    box.append(el("summary", "So schließt du es an"), steps);
    box.open = helpOpen;
    box.addEventListener("toggle", () => { helpOpen = box.open; });
    steps.append(el("b", "Mit Kabel"), el("p", "Stecke am anderen Computer einen HDMI-Verteiler (Splitter) in das Kabel zum Beamer oder zur Videowall. Das zweite Kabel geht in einen HDMI-USB-Adapter, der an diesem Computer steckt."),
      el("b", "Über das Netzwerk"), el("p", "Proclaim kann sein Bild als NDI senden: Settings › Display › Add custom output › NDI. Auf diesem Computer macht das Programm NDI Tools daraus eine Webcam (Windows: Webcam Input, Mac: Virtual Input). Sie steht dann hier in der Liste."),
      el("p", "Das Bild bleibt auf diesem Computer. Es wird nicht gespeichert und nicht verschickt, und es schaltet nie von selbst Licht."));
    return box;
  }
  function chooser() {
    const known = signal.choice, at = list.find(item => item.id && item.id === known.id) ?? list.find(item => item.label && item.label === known.label) ?? list.find(item => item.adapter);
    const names = list.map(name), choices = [...(at ? [] : [["", "Bitte wählen …"]]), ...list.map((item, index) => [String(index), names[index]])];
    const select = field("Videoeingang", "select", at ? String(list.indexOf(at)) : "", {choices});
    for (const option of select.input.options) if (option.value !== "") option.dataset.localized = "";
    const start = button("Bild zeigen", () => { const item = list[Number(select.input.value)]; if (select.input.value !== "" && item) void signal.open(item.id).then(() => search()); }, "dk-signal-start");
    start.disabled = signal.state === "opening" || !at;
    select.input.addEventListener("change", () => { start.disabled = select.input.value === ""; });
    const row = el("div", "", "dk-signal-row");
    row.append(start, button("Neu suchen", () => void search()));
    return list.length ? [select.wrap, row] : [el("p", "Es wurde kein Videoeingang gefunden. Stecke den HDMI-Adapter an und suche erneut."), row];
  }
  function render() {
    if (node.hidden) return;
    const {state} = signal, screens = hasScreens(), key = JSON.stringify([state, signal.message, signal.dark, signal.choice, screens, list]);
    if (key === shown) return;
    shown = key;
    const nodes = [];
    if (state === "on") {
      if (monitor.srcObject !== signal.stream) { monitor.srcObject = signal.stream; void monitor.play().catch(() => {}); }
      const status = el("p", signal.dark ? "Das Bild ist schwarz. Ist der andere Computer an und das Kabel fest? Geschützte Filme bleiben über einen HDMI-Adapter oft schwarz." : "", "dk-signal-note");
      status.setAttribute("role", "status");
      status.hidden = !signal.dark;
      const fill = field("Bild füllt die ganze Fläche", "checkbox", signal.choice.fill);
      fill.input.addEventListener("change", () => signal.setFill(fill.input.checked));
      const row = el("div", "", "dk-signal-row");
      row.append(button("Ausschalten", () => { signal.stop(); void search(); }));
      const source = el("small", "", "dk-signal-source"); source.textContent = name(signal.choice, 0); source.dataset.localized = "";
      nodes.push(monitor, source, status, colorRow(), fill.wrap, row);
    } else {
      monitor.srcObject = null;
      if (signal.message) { const status = el("p", signal.message, "dk-signal-note"); status.setAttribute("role", "status"); nodes.push(status); }
      if (state === "opening") nodes.push(el("p", "Videoeingang wird geöffnet …"));
      nodes.push(...chooser());
    }
    if (!screens) {
      const row = el("div", "", "dk-signal-row");
      row.append(button("Leinwand hinzufügen", () => addScreen("screen")), button("LED-Wand hinzufügen", () => addScreen("ledwall")));
      nodes.push(el("p", "Auf der Bühne steht noch keine Leinwand, keine LED-Wand und kein Bildschirm. Dort erscheint das Bild."), row);
    }
    nodes.push(help());
    body.replaceChildren(...nodes);
    paintColors();
  }
  const swatches = el("div", "", "dk-signal-colors");
  let colorKey = "";
  function colorRow() { const box = el("div", "", "dk-signal-row"); box.append(el("span", "Farben im Bild"), swatches); colorKey = "-"; return box; }
  /** The colours of the picture right now; a click gives one to the chosen lamps. */
  function paintColors() {
    if (node.hidden || signal.state !== "on") return;
    const key = signal.colors.map(hex).join();
    if (key === colorKey || swatches.matches(":hover,:focus-within") && colorKey !== "-") return;
    colorKey = key;
    swatches.replaceChildren(...signal.colors.map(color => {
      const swatch = button("", () => pickColor(color));
      swatch.style.background = hex(color);
      swatch.setAttribute("aria-label", `${localize("Farbe den ausgewählten Lampen geben")}: ${hex(color)}`);
      swatch.title = localize("Farbe den ausgewählten Lampen geben");
      return swatch;
    }));
    if (!signal.colors.length) swatches.append(el("small", "keine"));
  }
  const forget = signal.onChange(render), timer = setInterval(paintColors, 700);
  const api = {
    node, render,
    get shown() { return !node.hidden; },
    open() { node.hidden = false; shown = ""; render(); void search(); onShown(true); node.querySelector("button, select")?.focus({preventScroll: true}); },
    close() { node.hidden = true; monitor.srcObject = null; onShown(false); },
    destroy() { forget(); clearInterval(timer); monitor.srcObject = null; node.remove(); }
  };
  return api;
}
