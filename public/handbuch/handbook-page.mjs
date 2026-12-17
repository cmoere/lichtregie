import {mountHandbook} from "./handbook.mjs";

const preference = new URLSearchParams(location.search).get("lang");
let stored;
try { stored = localStorage.getItem("pgb-light-language"); } catch { /* The query still selects a language. */ }
const language = (preference ?? stored) === "en" ? "en" : "de";
document.documentElement.lang = language;
const title = language === "en" ? "Handbook" : "Handbuch";
document.title = "PGB Light · "+title;
document.querySelector("#handbook-title").textContent = title;
const alternative = document.querySelector("#handbook-language");
alternative.lang = language === "en" ? "de" : "en";
alternative.textContent = language === "en" ? "Deutsch" : "English";
alternative.addEventListener("click",()=>{
  try { localStorage.setItem("pgb-light-language",alternative.lang); } catch { /* The link still carries the selected language. */ }
});

function setLanguageLink(topic) {
  alternative.href = `?lang=${alternative.lang}#${topic}`;
}

const handbook = mountHandbook(document.querySelector("#handbook"),{
  language, onSelect:topic=>{ location.hash = topic; }
});
function readChapter() {
  const topic = location.hash.slice(1);
  handbook.open(topic,{scroll:Boolean(topic) && matchMedia("(max-width:730px)").matches});
  setLanguageLink(handbook.current());
}
window.addEventListener("hashchange",readChapter);
readChapter();
