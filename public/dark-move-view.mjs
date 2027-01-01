import {rehearseTransition} from "./project-check.mjs";
import {darkMoveReason} from "./dark-move.mjs";
import {decimal, el, field, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";

const phaseNames = {close: "Abdunkeln", travel: "Dunkel fahren", fade: "Am Ziel einblenden",
  normal: "Cue", ready: "Am Ziel", waiting: "Zielposition blockiert", cancelled: "Abgebrochen"};
const phaseIcons = {close: "lampOff", travel: "moving", fade: "lamp", normal: "play", ready: "check", waiting: "alert", cancelled: "stop"};

export function darkMoveView({getProgram, from, to, destination, buttons, valid = () => true}) {
  const section = el("section", "", "lk-transition-preview");
  const program = getProgram();
  const options = Object.entries(program.cues ?? {}).map(([id, cue]) => {
    const page = program.pages?.find(page => page.items.some(item => item.cue === id || item.cues?.includes(id)));
    return [id, [page?.name, cue.name || id].filter(Boolean).join(" · ")];
  });
  const a = field("Ausgangscue", "select", from ?? "", {choices: [["", "Auswählen …"], ...options]});
  const b = field("Zielcue", "select", to ?? "", {choices: [["", "Auswählen …"], ...options]});
  // Cue names belong to the project and should remain as authored.
  for (const select of [a.input, b.input]) options.forEach(([id, name], i) => {
    select.options[i + 1].textContent = name;
    select.options[i + 1].dataset.localized = "";
  });
  const result = el("div", "", "lk-transition-result");
  const firstButton = field("Ausgangstaste", "select", "");
  const nextButton = field("Zieltaste", "select", "");
  let animation = 0;
  function matchingButtons(cue) {
    const current = getProgram();
    return current.pages?.flatMap(page => page.items
      .filter(item => item.kind === "button" && item.cue === cue)
      .map(item => ({id:item.id, name:[page.name, item.label || item.name || current.cues[cue]?.name].filter(Boolean).join(" · ")}))) ?? [];
  }
  function chooseButton(field, cue, preferred) {
    const matches = matchingButtons(cue);
    field.input.replaceChildren(...matches.map(item => {
      const option = new Option(item.name, item.id);
      option.dataset.localized = "";
      return option;
    }));
    field.input.value = matches.some(item => item.id === preferred) ? preferred : matches[0]?.id ?? "";
    field.wrap.hidden = matches.length <= 1;
  }
  function changeCues() {
    chooseButton(firstButton, a.input.value, firstButton.input.value);
    chooseButton(nextButton, b.input.value, b.input.value === to ? destination : nextButton.input.value);
    render();
  }
  section.append(el("p", "Simulation ohne DMX. Die Vorschau zeigt Sollpositionen und Wartezeiten. Prüfe Dunkelheit und Fahrzeit am Gerät.", "lk-hint"),
    a.wrap, b.wrap, firstButton.wrap, nextButton.wrap, result);

  function render() {
    cancelAnimationFrame(animation);
    animation = 0;
    result.replaceChildren();
    if (!valid()) return result.append(el("p", "Projekt gewechselt. Starte die Prüfung neu."));
    const first = a.input.value, next = b.input.value;
    if (!first || !next || first === next) return result.append(el("p", "Wähle zwei verschiedene Cues."));
    const report = rehearseTransition(getProgram(), first, next, {source: firstButton.input.value || undefined, destination: nextButton.input.value || undefined});
    if (!report) return result.append(el("p", "Cue fehlt"));
    if (report.failure) {
      const fixture = getProgram().fixtures?.[report.failure.id];
      result.append(attachIcon(named("p", [fixture?.name, localize(darkMoveReason(report.failure.reason))].filter(Boolean).join(" · "), "lk-hint"), "alert"));
      return;
    }
    if (!report.started) return result.append(el("p", "Die Zieltaste konnte in der Vorschau nicht gestartet werden."));
    if (!report.rows.length) return result.append(el("p", "Keine Positionsänderung bei Moving Heads gefunden."));
    const slider = Object.assign(el("input"), {type: "range", min: 0, max: report.ends, step: .05, value: "0"});
    slider.setAttribute("aria-label", localize("Zeitpunkt im Übergang"));
    const time = el("output");
    const samples = [];
    const controls = el("div", "", "lk-transition-controls");
    const play = Object.assign(el("button"), {type:"button"});
    const replay = Object.assign(el("button", "Zum Anfang"), {type:"button"});
    const playLabel = () => {
      play.textContent = localize(animation ? "Vorschau pausieren" : "Vorschau abspielen");
      attachIcon(play, animation ? "pause" : "play");
    };
    const stop = () => { cancelAnimationFrame(animation); animation = 0; playLabel(); };
    replay.onclick = () => { stop(); slider.value = "0"; scrub(); };
    play.onclick = () => {
      if (animation) return stop();
      if (!valid()) return render();
      if (slider.valueAsNumber >= report.ends) slider.value = "0";
      const started = performance.now() - slider.valueAsNumber * 1000;
      function frame(at) {
        if (!section.isConnected || !section.getClientRects().length || !valid()) return stop();
        slider.valueAsNumber = Math.min(report.ends, (at - started) / 1000);
        scrub();
        if (slider.valueAsNumber >= report.ends) return stop();
        animation = requestAnimationFrame(frame);
      }
      animation = requestAnimationFrame(frame);
      playLabel();
    };
    playLabel();
    controls.append(play, attachIcon(replay, "history"), time);
    result.append(controls, slider);
    for (const row of report.rows) {
      const card = el("article", "", "lk-transition-fixture");
      card.append(attachIcon(named("h4", row.name), "moving"));
      const summary = row.phases.filter((item,index) => item.phase !== "normal" || index > 0);
      const phases = summary.map(({at,phase}, index) => {
        const key = phase === "normal" && summary[index - 1]?.phase !== "cancelled" ? "ready" : phase;
        const button = Object.assign(named("button", decimal(at) + " s · " + localize(phaseNames[key])), {type:"button"});
        button.onclick = () => { stop(); slider.valueAsNumber = at; scrub(); };
        return {at, key, button:attachIcon(button,phaseIcons[key])};
      });
      if (phases.length) {
        const line = el("div", "", "lk-transition-phases");
        line.append(...phases.map(item => item.button));
        card.append(line);
      }
      else card.append(el("p", row.configured ? "Dunkelfahrt ist eingestellt. In diesem Wechsel ist keine Fahrt nötig." : "Für diesen Wechsel ist keine Dunkelfahrt eingestellt."));
      if (row.litMove) {
        card.append(attachIcon(el("strong", "Bewegung bei eingeschaltetem Licht"), "alert"));
        if (!row.configured) card.append(el("p", "Aktiviere für diesen Moving Head die Dunkelfahrt im Zielcue und prüfe den Wechsel erneut.", "lk-hint"));
      }
      if (summary.at(-1)?.phase === "waiting") card.append(el("strong", darkMoveReason("conflict")));
      if (row.shutterOnly && phases.length) card.append(el("p", "Dieses Gerät öffnet am Ziel den Shutter. Stufenloses Einblenden benötigt einen Dimmer.", "lk-hint"));
      const values = named("p", "");
      card.append(values);
      samples.push({row, values, phases});
      result.append(card);
    }
    function scrub() {
      const seconds = slider.valueAsNumber;
      time.textContent = decimal(seconds) + " s";
      for (const {row, values, phases} of samples) {
        const sample = row.samples.findLast(sample => sample.at <= seconds) ?? row.samples[0];
        const angles = ["pan", "tilt"].map(k => Number.isFinite(sample[k]) ? k + " " + decimal(sample[k] * 180 / Math.PI) + "°" : "").filter(Boolean);
        const current = phases.findLast(item => item.at <= seconds);
        for (const item of phases) item.button.setAttribute("aria-current", item === current ? "step" : "false");
        const key = current?.key ?? sample.phase;
        values.textContent = [localize(phaseNames[key]), Math.round(sample.level * 100) + " %", ...angles].join(" · ");
        attachIcon(values, phaseIcons[key]);
      }
    }
    slider.addEventListener("input", () => { stop(); scrub(); });
    scrub();
    if (buttons) result.append(buttons(first, next));
  }
  a.input.addEventListener("change", changeCues);
  b.input.addEventListener("change", changeCues);
  firstButton.input.addEventListener("change", render);
  nextButton.input.addEventListener("change", render);
  changeCues();
  return section;
}
