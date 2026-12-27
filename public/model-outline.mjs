// Draws a model into an SVG plan: seen from above or from the front, fitted to its size on the plan. One colour, the
// lines around the parts show its shape.
import {outlinePaths} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";

/** add(parent, tag, attributes) makes the nodes. Front: the object stands on y = 0; top: its middle is at 0. */
export function drawOutline(add, parent, key, side, width, height, color = null) {
  const [w, h, d] = modelSizes[key], inner = add(parent, "g", {transform: `scale(${width / w} ${height / (side === "top" ? d : h)})`, class: "model-parts"});
  for (const path of outlinePaths(key, side)) {
    const part = add(inner, "path", {d: path, "vector-effect": "non-scaling-stroke", "paint-order": "stroke"});
    if (color) part.style.setProperty("fill", color);
  }
  return inner;
}
