/* Language switch (Deutsch / English, with flags) for all public pages. The choice is stored
   in the browser and shared with the phone inspection form; the page reloads in the new language. */
import {saveLanguage, startLocalization, uiLanguage} from "../../public/i18n.mjs";
import {createLanguageSwitch} from "../../public/language-flags.mjs";

if (!document.documentElement.dataset.languageReady) {
  document.documentElement.dataset.languageReady = "1";
  startLocalization(document);
}

function mount() {
  if (document.querySelector(".pgb-language-switch")) return;
  const host = document.querySelector(".topnav, header.brand, main > header");
  if (!host) return;
  host.append(createLanguageSwitch({current: uiLanguage, onSelect: language => {
    saveLanguage(language);
    location.reload();
  }}));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
else mount();
