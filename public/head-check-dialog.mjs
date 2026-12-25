// Guided check of one moving head: three positions, two questions, then a test on an aiming point.
import {localize} from "./i18n.mjs";
import {headCheckLight, headings, solveHead} from "./head-check.mjs";

const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});
const button = (label, run, className = "") => { const node = el("button", label, className); node.type = "button"; node.addEventListener("click", run); return node; };

/**
 * show(light) sends one position through the device test and returns false when the test has ended.
 * getFixture() returns the current fixture, targets its aiming points, aim(target) the computed
 * result, apply(values) stores orientation and pan direction, stop() ends the test.
 */
export function openHeadCheck({getFixture, targets, show, aim, apply, stop}) {
  const dialog = el("dialog", "", "pgb-phone-dialog");
  const heading = el("h2", "Pan und Tilt prüfen");
  heading.id = "pgb-head-check-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  const name = el("p", getFixture().name);
  name.dataset.localized = "";
  const text = el("p");
  text.setAttribute("role", "status");
  const body = el("div", "", "pgb-ai-results");
  const actions = el("div", "", "lp-dialog-actions");
  dialog.append(heading, name, text, body, actions);
  let closed = false;
  const close = () => { if (closed) return; closed = true; dialog.close(); dialog.remove(); stop(); };
  dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
  (document.querySelector("#lps") ?? document.body).append(dialog);
  dialog.showModal();

  const step = (message, nodes = [], buttons = []) => { text.textContent = message; body.replaceChildren(...nodes); actions.replaceChildren(button("Beenden", close), ...buttons); };
  const send = light => {
    if (show(light)) return true;
    step("Der Gerätetest wurde beendet. Starte die Prüfung neu.");
    return false;
  };
  function compass(next) {
    // Arranged like the plan: the altar is at the top, the audience at the bottom.
    const grid = el("div", "", "pgb-compass");
    const cells = [225, 180, 135, 270, null, 90, 315, 0, 45];
    grid.append(...cells.map(angle => angle === null ? el("span", "Gerät") : button(headings.find(item => item[0] === angle)[1], () => next(angle))));
    return grid;
  }

  function centre() {
    if (!send(headCheckLight(getFixture(), "centre"))) return;
    const upright = ["floor", "stand"].includes(getFixture().mount?.type);
    step(upright ? "Schritt 1 von 4: Leuchtet der Kopf jetzt senkrecht nach oben?" : "Schritt 1 von 4: Leuchtet der Kopf jetzt senkrecht nach unten?", [],
      [button("Nein", () => step("Die Tilt-Mitte dieses Geräts liegt anders, oder Montageart, Adresse oder DMX-Modus stimmen nicht. Prüfe diese Angaben. Bleibt es dabei, sind die berechneten Zielwerte für dieses Gerät nicht verlässlich.", [], [button("Noch einmal", centre)])),
        button("Ja", lean, "lk-primary")]);
  }
  function lean() {
    if (!send(headCheckLight(getFixture(), "lean"))) return;
    step("Schritt 2 von 4: Wohin leuchtet der Kopf jetzt? Denke dir den Plan von oben.", [compass(turn)], [button("Zurück", centre)]);
  }
  function turn(first) {
    if (!send(headCheckLight(getFixture(), "turn"))) return;
    step("Schritt 3 von 4: Der Kopf hat sich gedreht. Wohin leuchtet er jetzt?", [compass(second => result(first, second))], [button("Zurück", lean)]);
  }
  function result(first, second) {
    const found = solveHead(getFixture(), first, second);
    if (!found.ok) return step(found.message, [], [button("Noch einmal", lean)]);
    apply({rotation: found.rotation, mount: {invertPan: found.invertPan, invertTilt: false}});
    const list = targets();
    const done = "Grundausrichtung und Pan-Richtung sind eingetragen.";
    if (!list.length) return step(`${localize(done)} ${localize("Lege einen Zielpunkt an, dann kannst du ihn hier zur Probe anleuchten.")}`);
    const choices = el("div", "", "pgb-ai-toolbar");
    const info = el("p");
    for (const target of list) {
      const pick = button(target.name, () => {
        const aimed = aim(target);
        if (!aimed.ok) { info.textContent = aimed.message; return; }
        if (send(headCheckLight(getFixture(), aimed.shares))) info.textContent = "Trifft das Licht den Punkt? Kleine Abweichungen gleichst du mit Grundausrichtung, Montagehöhe und Lage im Plan aus.";
      });
      pick.dataset.localized = "";
      choices.append(pick);
    }
    step(`${localize(done)} ${localize("Schritt 4 von 4: Leuchte zur Probe einen Zielpunkt an.")}`, [choices, info], [button("Noch einmal", centre)]);
  }
  centre();
  return {close};
}
