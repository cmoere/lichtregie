// Language switch with small country flags (German / English). Used in the app window bar
// and on the public web pages. Flags are drawn as SVG so they look the same on every system
// (Windows shows no emoji flags).
const flags = {
  de: `<svg viewBox="0 0 5 3" aria-hidden="true"><rect width="5" height="1" y="0" fill="#000"/><rect width="5" height="1" y="1" fill="#DD0000"/><rect width="5" height="1" y="2" fill="#FFCE00"/></svg>`,
  en: `<svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="pgb-flag-uk-s"><path d="M0,0 v30 h60 v-30 z"/></clipPath><clipPath id="pgb-flag-uk-t"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath><g clip-path="url(#pgb-flag-uk-s)"><path d="M0,0 v30 h60 v-30 z" fill="#012169"/><path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#pgb-flag-uk-t)" stroke="#C8102E" stroke-width="4"/><path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/><path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/></g></svg>`
};
const labels = {de: ["Deutsch", "DE"], en: ["English", "EN"]};

export function flagSvg(language) {
  return flags[language] ?? "";
}

/** Two buttons (DE / EN) with flags. onSelect(language) is called for the language not active yet. */
export function createLanguageSwitch({current, onSelect, className = "pgb-language-switch", compact = false}) {
  const group = document.createElement("div");
  group.className = className;
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", current === "en" ? "Language" : "Sprache");
  group.dataset.localized = "native";
  for (const language of ["de", "en"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.lang = language;
    button.className = "pgb-language-option";
    button.setAttribute("aria-pressed", String(language === current));
    button.title = labels[language][0];
    button.setAttribute("aria-label", labels[language][0]);
    button.innerHTML = `<span class="pgb-flag">${flags[language]}</span>${compact ? "" : `<span class="pgb-language-code">${labels[language][1]}</span>`}`;
    button.addEventListener("click", () => { if (language !== current) onSelect(language); });
    group.append(button);
  }
  return group;
}
