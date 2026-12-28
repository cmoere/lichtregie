// Colours of the demo projects.
const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
export const palette = [["Warmweiß", "#ffc88c"], ["Kaltweiß", "#dfeaff"], ["Gelb", "#ffd400"], ["Bernstein", "#ff8a1c"], ["Koralle", "#ff5a3c"], ["Rot", "#ff1414"], ["Rosa", "#ff7ac0"], ["Magenta", "#ff1cb4"],
  ["Lavendel", "#b89aff"], ["Lila", "#8a28ff"], ["Blau", "#1432ff"], ["Hellblau", "#4aa0ff"], ["Cyan", "#14d2ff"], ["Türkis", "#0cd0a0"], ["Grün", "#1ee650"], ["Limette", "#a6ff28"]];
/** Colours of a single area. */
export const areaColors = palette.filter(([name]) => ["Warmweiß", "Bernstein", "Rot", "Magenta", "Lila", "Blau", "Cyan", "Grün"].includes(name));
export const pairs = [["Blau und Magenta", "#1432ff", "#ff1cb4"], ["Cyan und Lila", "#14d2ff", "#8a28ff"], ["Rot und Bernstein", "#ff1414", "#ff8a1c"], ["Grün und Gelb", "#1ee650", "#ffd400"], ["Blau und Weiß", "#1432ff", "#dfeaff"], ["Rosa und Türkis", "#ff7ac0", "#0cd0a0"], ["Lila und Limette", "#8a28ff", "#a6ff28"], ["Rot und Blau", "#ff1414", "#1432ff"]];
/** From the left to the right over the whole stage. */
export const fades = [["Verlauf Sonne", ["#ff3a1c", "#ff8a1c", "#ffd400"]], ["Verlauf Meer", ["#1432ff", "#14d2ff"]], ["Verlauf Wiese", ["#a6ff28", "#0cd0a0"]], ["Verlauf Beere", ["#ff1414", "#8a28ff"]], ["Verlauf Polarlicht", ["#1ee650", "#14d2ff", "#8a28ff"]], ["Verlauf Regenbogen", ["#ff1414", "#ffd400", "#1ee650", "#14d2ff", "#1432ff", "#ff1cb4"]]];
export const between = (list, share) => { const at = Math.min(.9999, Math.max(0, share)) * (list.length - 1), first = Math.floor(at), [a, b] = [rgb(list[first]), rgb(list[first + 1])]; return a.map((value, axis) => value + (b[axis] - value) * (at - first)); };
