/* Controls shared by the online stage plan (buehnenplan) and the browser editor (planen). */
import {planLayers} from "../../public/room-layout.mjs";

export const el = (tag, text = "", className = "") => Object.assign(document.createElement(tag), {textContent: text, ...(className ? {className} : {})});
export const button = (label, run, className = "") => {
  const node = el("button", label, className);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
};
const modes = [["2d", "2D"], ["front", "Vorne"], ["3d", "3D"]];

/** View switch, zoom, addresses and layers. onChange() redraws; editing adds the lock switches. */
export function planTools(host, {view, onChange, editing = false}) {
  const settings = {addresses: false, layers: {}};
  let current = "2d";
  const switches = modes.map(([id, label]) => { const node = button(label, () => select(id)); node.dataset.mode = id; return node; });
  async function select(id) {
    current = id;
    for (const node of switches) node.setAttribute("aria-pressed", String(node.dataset.mode === id));
    await view.setMode(id);
    onChange();
  }
  const group = (label, ...nodes) => { const node = el("div", "", "plan-group"); node.setAttribute("role", "group"); node.setAttribute("aria-label", label); node.append(...nodes); return node; };
  const zoom = [["out", "−", "Verkleinern"], ["in", "+", "Vergrößern"], ["fit", "Ganzer Raum", ""]].map(([action, text, label]) => { const node = button(text, () => view.view(action)); if (label) node.setAttribute("aria-label", label); return node; });
  const check = (label, checked, change) => { const wrap = el("label", "", "plan-check"); const box = Object.assign(document.createElement("input"), {type: "checkbox", checked}); box.addEventListener("change", () => change(box.checked)); wrap.append(box, el("span", label)); return wrap; };
  const layers = el("details", "", "plan-layers");
  layers.append(el("summary", "Ebenen"), ...planLayers.map(({id, label}) => {
    const row = el("div", "", "plan-layer");
    const set = (key, on) => { settings.layers = {...settings.layers, [id]: {...settings.layers[id], [key]: on}}; onChange(); };
    row.append(el("strong", label), check("Sichtbar", true, on => set("hidden", !on)), ...(editing && id !== "cables" ? [check("Gesperrt", false, on => set("locked", on))] : []));
    return row;
  }));
  host.append(group("Ansicht", ...switches), group("Zoom", ...zoom), check("DMX-Adressen", false, on => { settings.addresses = on; onChange(); }), layers);
  return {settings, select, mode: () => current};
}
