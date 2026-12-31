import {rehearseTransition} from "./project-check.mjs";
import {darkMoveReason} from "./dark-move.mjs";
import {decimal, el, field, named} from "./lightkey-ui.mjs";
import {localize} from "./i18n.mjs";

const phaseNames = {close: "Abdunkeln", travel: "Dunkel fahren", fade: "Am Ziel einblenden",
  normal: "Cue", waiting: "Zielposition blockiert", cancelled: "Abgebrochen"};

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
  section.append(el("p", "Simulation ohne DMX. Die Vorschau zeigt Sollpositionen und Wartezeiten. Prüfe Dunkelheit und Fahrzeit am Gerät.", "lk-hint"),
    a.wrap, b.wrap, result);

  function render() {
    result.replaceChildren();
    if (!valid()) return result.append(el("p", "Projekt gewechselt. Starte die Prüfung neu."));
    const first = a.input.value, next = b.input.value;
    if (!first || !next || first === next) return result.append(el("p", "Wähle zwei verschiedene Cues."));
    const report = rehearseTransition(getProgram(), first, next, {destination: next === to ? destination : undefined});
    if (!report) return result.append(el("p", "Cue fehlt"));
    if (report.failure) {
      const fixture = getProgram().fixtures?.[report.failure.id];
      result.append(named("p", [fixture?.name, localize(darkMoveReason(report.failure.reason))].filter(Boolean).join(" · "), "lk-hint"));
      return;
    }
    if (!report.rows.length) return result.append(el("p", "Keine Positionsänderung bei Moving Heads gefunden."));
    const slider = Object.assign(el("input"), {type: "range", min: 0, max: report.ends, step: .05, value: "0"});
    slider.setAttribute("aria-label", localize("Zeitpunkt im Übergang"));
    const time = el("output");
    const samples = [];
    result.append(slider, time);
    for (const row of report.rows) {
      const card = el("article", "", "lk-transition-fixture");
      card.append(named("h4", row.name));
      const summary = row.phases.filter(item => item.phase !== "normal");
      if (summary.length) card.append(named("p", summary.map(item => decimal(item.at) + " s " + localize(phaseNames[item.phase])).join(" → ")));
      else card.append(el("p", row.configured ? "Dunkelfahrt ist eingestellt. In diesem Wechsel ist keine Fahrt nötig." : "Für diesen Wechsel ist keine Dunkelfahrt eingestellt."));
      if (row.litMove) card.append(el("strong", "Bewegung bei eingeschaltetem Licht"));
      if (summary.at(-1)?.phase === "waiting") card.append(el("strong", darkMoveReason("conflict")));
      const values = named("p", "");
      card.append(values);
      samples.push({row, values});
      result.append(card);
    }
    function scrub() {
      const seconds = slider.valueAsNumber;
      time.textContent = decimal(seconds) + " s";
      for (const {row, values} of samples) {
        const sample = row.samples.findLast(sample => sample.at <= seconds) ?? row.samples[0];
        const angles = ["pan", "tilt"].map(k => Number.isFinite(sample[k]) ? k + " " + decimal(sample[k] * 180 / Math.PI) + "°" : "").filter(Boolean);
        values.textContent = [localize(phaseNames[sample.phase]), Math.round(sample.level * 100) + " %", ...angles].join(" · ");
      }
    }
    slider.addEventListener("input", scrub);
    scrub();
    if (buttons) result.append(buttons(first, next));
  }
  a.input.addEventListener("change", render);
  b.input.addEventListener("change", render);
  render();
  return section;
}
