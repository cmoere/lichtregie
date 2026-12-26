// Draws a model into an SVG plan: seen from above or from the front, fitted to its size on the plan.
import {outlinePaths, tones} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";

const grey = hex => { const [red, green, blue] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)); return red * .3 + green * .59 + blue * .11; };
/** add(parent, tag, attributes) makes the nodes. Front: the object stands on y = 0; top: its middle is at 0. */
export function drawOutline(add, parent, key, side, width, height, color = null) {
  const [w, h, d] = modelSizes[key], inner = add(parent, "g", {transform: `scale(${width / w} ${height / (side === "top" ? d : h)})`, class: "model-parts"});
  for (const {tone, d: path} of outlinePaths(key, side)) {
    const light = Math.round(74 + grey(tones[tone] ?? "#888888") * .5), part = add(inner, "path", {d: path, "vector-effect": "non-scaling-stroke", "paint-order": "stroke", fill: `rgb(${light - 6},${light},${light + 8})`, stroke: "#20242a", "stroke-width": 1.4});
    if (color) part.style.setProperty("fill", color);
  }
  return inner;
}
