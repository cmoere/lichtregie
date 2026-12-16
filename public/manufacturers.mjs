// Additional lighting manufacturers for suggestions (not included in the Open Fixture Library catalogue).
export const extraManufacturers = Object.freeze([
  "Acme", "Altman Lighting", "Anolis", "Antari", "Ape Labs", "Apollo Design", "Avolites", "Botex", "Cirro Lite", "City Theatrical",
  "Color Kinetics", "Doctor MX", "DMXking", "Elumen8", "Enttec", "Expolite", "Fieryzeal", "Fine Art", "Godox",
  "High End Systems", "Highlite", "Involight", "Jands", "JEM", "Kvant", "LaserAnimation Sollinger", "Le Maitre",
  "Lightronics", "Litepanels", "LSC Lighting", "LumenRadio", "MA Lighting", "Mac Mah", "Nanlite", "Obsidian Control Systems",
  "Pathway Connectivity", "Proel", "Pulsar", "Rosco", "Sagitter", "Selecon", "Sparkular", "Spotlight", "Steinigke",
  "Strand Lighting", "Swefog", "Swisson", "Teclumen", "Traxon", "Vari-Lite", "Wybron", "Zero 88"
]);

export function ensureManufacturerList(names) {
  let list = document.getElementById("pgb-manufacturers");
  if (!list) {
    list = document.createElement("datalist");
    list.id = "pgb-manufacturers";
    document.body.append(list);
  }
  const collator = new Intl.Collator("de", {sensitivity: "base"});
  const all = [...new Set([...names, ...extraManufacturers].filter(Boolean).map(name => name.trim()))].sort(collator.compare);
  list.replaceChildren(...all.map(name => new Option(name)));
  return list.id;
}
