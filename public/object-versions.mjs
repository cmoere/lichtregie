// Choice between the versions of an object, with a small picture of each: light desk, "Bühne und Kabel" and the website.
import {figureTile} from "./desk-figures.mjs";
import {localize} from "./i18n.mjs";

/** list: [{id, body, name}]; pick(id) is called for another version than the current one. */
export function versionChoice(list, current, pick, {disabled = false} = {}) {
  const wrap = document.createElement("section"), title = document.createElement("h4"), grid = document.createElement("div");
  wrap.className = "pgb-versions";
  grid.setAttribute("role", "group"); grid.setAttribute("aria-label", localize("Version"));
  title.textContent = localize("Version");
  for (const {id, body, name} of list) {
    const node = document.createElement("button"), label = localize(name);
    Object.assign(node, {type: "button", title: label, disabled});
    node.dataset.version = body;
    node.setAttribute("aria-label", label); node.setAttribute("aria-pressed", String(id === current));
    node.append(figureTile(body, 54, 46));
    node.addEventListener("click", () => { if (id !== current) pick(id); });
    grid.append(node);
  }
  wrap.append(title, grid);
  return wrap;
}
