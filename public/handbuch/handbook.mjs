import german from "./help-content-de.mjs";
import english from "./help-content-en.mjs";
import {bilingual,pictures} from "./help-pictures.mjs";

const imageRoot = new URL("./help-media/",import.meta.url);

const node = (tag,text,className)=>{
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};

function fold(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("ß","ss");
}

export function mountHandbook(host,{language="de",onSelect=()=>{}}={}) {
  const {ui,groups,chapters} = language === "en" ? english : german;
  const byId = new Map(chapters.map(chapter=>[chapter.id,chapter]));
  const indexed = chapters.map(chapter=>[chapter,fold([chapter.title,chapter.summary,chapter.keywords,
    ...chapter.sections.flat()].join(" "))]);
  const search = node("input");
  search.type = "search";
  search.autocomplete = "off";
  search.setAttribute("aria-label",ui.search);
  search.placeholder = ui.search;
  const nav = node("nav",null,"pgb-handbook-nav");
  nav.setAttribute("aria-label",ui.chapters);
  const sidebar = node("aside",null,"pgb-handbook-sidebar");
  sidebar.append(search,nav);
  const article = node("article",null,"pgb-handbook-article");
  article.tabIndex = -1;
  const navButtons = new Map();
  let selected = chapters[0];

  host.classList.add("pgb-handbook");
  // The text is explicitly authored in both languages and keeps device names and paths intact.
  host.dataset.localized = "manual";
  host.replaceChildren(sidebar,article);

  function chapterButton(chapter,label=chapter.title) {
    const button = node("button",label,"pgb-handbook-chapter");
    button.type = "button";
    button.addEventListener("click",()=>{
      open(chapter.id,{scroll:true});
      onSelect(chapter.id);
    });
    return button;
  }

  for (const [id,label] of Object.entries(groups)) {
    const details = node("details");
    const list = node("ul");
    for (const chapter of chapters.filter(item=>item.group===id)) {
      const row = node("li");
      const button = chapterButton(chapter);
      navButtons.set(chapter.id,button);
      row.append(button);
      list.append(row);
    }
    details.append(node("summary",label),list);
    nav.append(details);
  }

  const translated = file=>language === "en" ? file+"-en" : file;
  function picture([file,description],size="wide") {
    const figure = node("figure",null,"is-"+size);
    const image = node("img");
    const enlarge = node("button",null,"pgb-handbook-enlarge");
    const address = new URL(file+".webp",imageRoot).href;
    image.src = address;
    image.alt = description;
    image.loading = "lazy";
    enlarge.type = "button";
    enlarge.setAttribute("aria-label",ui.enlarge+" · "+description);
    enlarge.addEventListener("click",()=>{
      const dialog = node("dialog",null,"pgb-handbook-image-dialog");
      dialog.setAttribute("aria-label",description);
      const close = node("button",ui.close);
      close.type = "button";
      close.addEventListener("click",()=>dialog.close());
      dialog.addEventListener("close",()=>{ dialog.remove(); enlarge.focus(); },{once:true});
      const full = image.cloneNode();
      full.loading = "eager";
      dialog.append(close,full);
      host.append(dialog);
      dialog.showModal();
    });
    enlarge.append(image);
    figure.append(enlarge,node("figcaption",description));
    return figure;
  }

  function showChapter(scroll) {
    nav.hidden = false;
    nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const active = navButtons.get(selected.id);
    active.setAttribute("aria-current","page");
    active.closest("details").open = true;

    const contents = node("button",ui.contents,"pgb-handbook-back");
    contents.type = "button";
    contents.addEventListener("click",()=>{
      search.focus({preventScroll:true});
      search.scrollIntoView({block:"center"});
    });
    const output = [contents,node("h3",selected.title),node("p",selected.summary,"pgb-handbook-summary")];
    selected.sections.forEach(([heading,body,...steps],index)=>{
      output.push(node("h4",heading));
      const between = (pictures[selected.id]?.[index] ?? []).map(([file,size,de,en])=>[size,picture([translated(file),language === "en" ? en : de],size)]);
      // Small ones stand beside the text, wide ones follow it.
      output.push(...between.filter(([size])=>size === "small").map(([,figure])=>figure));
      for (const paragraph of body.split("\n\n")) output.push(node("p",paragraph));
      if (steps.length) {
        const list = node("ol");
        list.append(...steps.map(step=>node("li",step)));
        output.push(list);
      }
      output.push(...between.filter(([size])=>size === "wide").map(([,figure])=>figure));
      if (index === 0 && selected.picture) output.push(picture([bilingual.has(selected.picture[0]) ? translated(selected.picture[0]) : selected.picture[0],selected.picture[1]]));
    });
    const pagination = node("div",null,"pgb-handbook-pagination");
    const index = chapters.indexOf(selected);
    const previous = chapters[index-1], next = chapters[index+1];
    if (previous) pagination.append(chapterButton(previous,ui.previous+" · "+previous.title));
    if (next) pagination.append(chapterButton(next,ui.next+" · "+next.title));
    article.replaceChildren(...output,pagination);
    if (scroll) {
      article.focus({preventScroll:true});
      article.scrollIntoView({block:"start"});
    }
  }

  function open(id,{scroll=false}={}) {
    selected = byId.get(id) ?? chapters[0];
    search.value = "";
    showChapter(scroll);
  }

  search.addEventListener("input",()=>{
    const terms = fold(search.value.trim()).split(/\s+/u).filter(Boolean);
    if (!terms.length) return showChapter(false);
    nav.hidden = true;
    const matches = indexed.filter(([,text])=>terms.every(term=>text.includes(term)));
    const message = node("p",matches.length ? ui.results.replace("{count}",String(matches.length)) : ui.empty);
    message.setAttribute("role","status");
    const list = node("ul",null,"pgb-handbook-results");
    for (const [chapter] of matches) {
      const item = node("li");
      item.append(chapterButton(chapter),node("p",chapter.summary));
      list.append(item);
    }
    article.replaceChildren(node("h3",ui.search),message,list);
  });
  open(chapters[0].id);
  return {open,current:()=>selected.id,has:id=>byId.has(id)};
}
