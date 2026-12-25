import {localize, uiLocale} from "./i18n.mjs";
import {attachIcon, attachFixtureIcon} from "./icons.mjs";

const storagePrefix = "pgb-light-workspace-v1:";
const normalize = value => String(value ?? "").toLocaleLowerCase("de").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim();
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const shortTime = new Intl.DateTimeFormat(uiLocale,{timeStyle:"short"});

function element(tag,text = "",className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

const groupIcons = {"Lichtsteuerung":"bulb","Geräte und DMX":"patch","Infrastruktur":"cable","Inventar und Betrieb":"box",
  "Sicherheit":"shield","Werkzeuge":"wrench","Verwaltung":"settings"};
const groupHints = {
  "Lichtsteuerung":"Szenen abrufen, programmieren, Musikshow und Lightkey-Pult.",
  "Geräte und DMX":"Geräte patchen, Profile verwalten, DMX-Ausgabe einrichten und prüfen.",
  "Infrastruktur":"Kabel, Anlagenplan, Strom und Netzwerk der Lichttechnik.",
  "Inventar und Betrieb":"Bestand, Prüfungen, Ausleihe, Veranstaltungen und Störungen.",
  "Sicherheit":"Leitfaden, Notfallmodus und Sicherheitsbeleuchtung.",
  "Werkzeuge":"Hilfe, Assistent, Etiketten, Druckzentrum und Stream Deck.",
  "Verwaltung":"Projekte, Synchronisation, Benutzer und Einstellungen."
};

function control(text, callback, icon) {
  const node = element("button",text);
  node.type = "button";
  node.addEventListener("click",callback);
  return attachIcon(node,icon);
}

function sectionRows(host, title, rows, expanded) {
  if (!rows.length) return;
  const section = element("details");
  section.open = expanded;
  const list = element("dl");
  for (const [label,value,technical] of rows) {
    const row = element("div");
    const detail = element("dd",value instanceof Node ? "" : value || "Offen",technical?"pgb-mono":"");
    if (value instanceof Node) detail.append(value);
    row.append(element("dt",label),detail);
    list.append(row);
  }
  section.append(element("summary",title),list);
  host.append(section);
}

export function mountWorkspace(root, {navigation: allNavigation, simpleNavigation = null, simpleShortcuts = [], actions, find, getCommands, inspect, overview, allow = () => true}) {
  const field = name => root.querySelector("[data-" + name + "]");
  const workspace = root.querySelector(".pgb-workspace");
  const nav = field("workspace-nav");
  const inspector = field("inspector-content");
  let navigation = allNavigation;
  let simple = false;
  const navItems = new Map([...allNavigation, ...(simpleNavigation ?? [])].flatMap(([,items])=>items).map(item=>[item.id,item]));
  const dialogs = [];
  let active = "live";
  let visiblePage = active;
  let account = "lokal";
  let settings = readSettings(account);
  let searchGeneration = 0;
  const narrow = matchMedia("(max-width:1020px)");

  function readSettings(id) {
    try {
      const stored = JSON.parse(localStorage.getItem(storagePrefix + id)) || {};
      return {right:Number.isFinite(stored.right) ? clamp(stored.right,185,420) : null,
        navigationHidden:stored.navigationHidden===true,
        inspector:typeof stored.inspector === "boolean" ? stored.inspector : null,
        favorites:Array.isArray(stored.favorites)?stored.favorites:[],
        recent:Array.isArray(stored.recent)?stored.recent:[]};
    } catch { return {right:null,navigationHidden:false,inspector:null,favorites:[],recent:[]}; }
  }
  function save() {
    try { localStorage.setItem(storagePrefix + account,JSON.stringify(settings)); }
    catch { /* The active workspace remains available. */ }
  }
  function applyPanes() {
    const inspectorClosed = visiblePage!=="patch" || (settings.inspector ?? (simple || narrow.matches));
    nav.hidden = settings.navigationHidden;
    workspace.dataset.inspectorClosed = String(inspectorClosed);
    field("navigation-toggle").setAttribute("aria-expanded",String(!nav.hidden));
    field("inspector-toggle").hidden = visiblePage!=="patch";
    field("inspector-toggle").setAttribute("aria-expanded",String(!inspectorClosed));
    if (settings.right === null) workspace.style.removeProperty("--right-pane");
    else workspace.style.setProperty("--right-pane",`min(${settings.right}px, 53vw)`);
  }
  function setPane(key, hide) {
    settings[key] = hide;
    applyPanes();
    save();
  }
  function setupInspectorDivider(node) {
    const min = 185;
    const max = 420;
    node.setAttribute("aria-valuemin",String(min));
    node.setAttribute("aria-valuemax",String(max));
    function startWidth() {
      return node.nextElementSibling.clientWidth;
    }
    function update(value) {
      settings.right = clamp(value,min,max);
      node.setAttribute("aria-valuenow",String(settings.right));
      applyPanes();
    }
    let drag;
    node.addEventListener("pointerdown",event=>{
      if (event.button !== 0) return;
      drag={x:event.clientX,width:startWidth(),id:event.pointerId};
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener("pointermove",event=>{if (drag?.id === event.pointerId) update(drag.width-(event.clientX-drag.x));});
    node.addEventListener("lostpointercapture",()=>{drag=undefined; save();});
    node.addEventListener("focus",()=>node.setAttribute("aria-valuenow",String(settings.right ?? startWidth())));
    node.addEventListener("keydown",event=>{
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      update(event.key === "Home" ? min : event.key === "End" ? max : startWidth() - direction * 12);
      save();
    });
  }

  function navigate(id) {
    const item = navigation.flatMap(([,items])=>items).find(entry=>entry.id===id) ?? navItems.get(id);
    if (!item || !allow(id)) return;
    if (settings.recent[0] !== id) {
      settings.recent = [id,...settings.recent.filter(entry=>entry !== id)].slice(0,6);
      save();
    }
    const fromMenu = nav.contains(document.activeElement);
    closeMenus();
    if (item.modal) {
      dialogs.splice(0,dialogs.length,id);
    } else {
      active = id;
      dialogs.length = 0;
    }
    item.open();
    renderNav();
    if (fromMenu && !item.modal && !item.field && !root.querySelector("dialog[open]")) root.querySelector(".pgb-workspace > main").focus({preventScroll:true});
  }
  function row(item, secondary = false, shortcut = false) {
    const node = element("div","","pgb-nav-row");
    const button = control("",()=>navigate(item.id),item.icon);
    button.append(element("span",item.label));
    button.dataset.route = item.id;
    button.title = item.label;
    if (secondary) button.setAttribute("aria-label",item.label+" · "+secondary);
    if (!secondary && item.field) button.setAttribute("data-"+item.field,"");
    if (!secondary && item.control) {
      button.setAttribute("aria-controls",item.control);
      button.setAttribute("aria-pressed",String((item.view || item.id) === (navItems.get(active)?.view || active)));
    }
    if (!allow(item.id)) button.disabled = true;
    if ((dialogs.at(-1) || active) === item.id) button.setAttribute("aria-current","page");
    node.append(button);
    if (secondary || shortcut) return node;
    const favorite = settings.favorites.includes(item.id);
    const star = control("",()=>{
      settings.favorites = favorite ? settings.favorites.filter(id=>id!==item.id) : [...settings.favorites,item.id];
      save();
      renderNav();
      (nav.querySelector(`[data-favorite="${item.id}"]`) || nav.querySelector(`[data-route="${item.id}"]`))?.focus();
    },"star");
    star.classList.add("pgb-icon-button","pgb-favorite");
    star.dataset.favorite = item.id;
    star.setAttribute("aria-pressed",String(favorite));
    star.title = localize(favorite?"Aus Favoriten entfernen:":"Zu Favoriten hinzufügen:")+" "+localize(item.label);
    star.setAttribute("aria-label",star.title);
    node.append(star);
    return node;
  }
  function closeMenus() {
    for (const group of nav.querySelectorAll("details[open]")) group.open = false;
  }
  function fitPopup(group) {
    const popup = group.querySelector(".pgb-nav-popup");
    popup.style.removeProperty("--menu-offset");
    const overflow = popup.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    if (overflow > 0) popup.style.setProperty("--menu-offset",`-${overflow}px`);
  }
  function renderNav() {
    const focusRoute = nav.contains(document.activeElement) ? document.activeElement?.dataset.route : null;
    const openTitle = nav.querySelector("details[open]")?.dataset.group;
    const shortcuts = simple ? simpleShortcuts.filter(id=>navItems.has(id)) : [];
    const groups = simple ? navigation : [
      ["Favoriten",settings.favorites.map(id=>navItems.get(id)).filter(Boolean),true],
      ...navigation,["Zuletzt verwendet",settings.recent.map(id=>navItems.get(id)).filter(Boolean),true]
    ];
    const direct = shortcuts.map(id=>row(navItems.get(id),false,true));
    const menus = groups.map(([title,items,secondary])=>{
      const entries = items.filter(item=>!shortcuts.includes(item.id));
      if (!entries.length) return null;
      const group = element("details","","pgb-nav-group");
      group.dataset.group = title;
      group.open = title === openTitle;
      const summary = element("summary",title);
      if (!secondary && entries.some(item=>item.id===(dialogs.at(-1) || active))) summary.dataset.current="true";
      const popup = element("div","","pgb-nav-popup");
      popup.append(...entries.map(item=>row(item,secondary?title:false)));
      group.append(summary,popup);
      group.addEventListener("toggle",()=>{
        if (!group.open || !group.isConnected) return;
        for (const other of nav.querySelectorAll("details[open]")) if (other!==group) other.open=false;
        fitPopup(group);
      });
      return group;
    }).filter(Boolean);
    nav.replaceChildren(...direct,...menus);
    if (focusRoute) nav.querySelector(`[data-route="${focusRoute}"]`)?.focus({preventScroll:true});
  }
  document.addEventListener("pointerdown",event=>{if (!nav.contains(event.target)) closeMenus();});
  nav.addEventListener("keydown",event=>{
    const open = nav.querySelector("details[open]");
    if (event.key!=="Escape" || !open) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenus();
    open.querySelector("summary").focus();
  });
  window.addEventListener("resize",()=>{
    const open = nav.querySelector("details[open]");
    if (open) fitPopup(open);
  });

  function updateInspector() {
    const data = inspect();
    const previous = Object.fromEntries([...inspector.querySelectorAll("details")].map(node=>[node.firstElementChild.textContent,node.open]));
    inspector.replaceChildren();
    if (!data) {
      inspector.append(element("p","Wähle im Patch ein Gerät aus.","lp-caption"));
      return;
    }
    const heading = element("div","","pgb-inspect-head");
    const symbol = element("span","","pgb-device-icon");
    if (data.image) {
      const image = element("img");
      image.src = data.image;
      image.alt = "";
      image.addEventListener("error",()=>{symbol.replaceChildren();attachFixtureIcon(symbol,data.type);},{once:true});
      symbol.append(image);
    } else attachFixtureIcon(symbol,data.type);
    heading.append(symbol,element("h3",data.title));
    inspector.append(heading);
    for (const [title,rows,open] of data.sections) sectionRows(inspector,title,rows,previous[title] ?? open);
    if (data.safetyTopics?.length && actions.safety) {
      inspector.append(control("Gerätebezogene Sicherheitshinweise öffnen",()=>actions.safety(data.safetyTopics),"alert"));
    }
    if (data.deviceId && actions.protocols) inspector.append(control("Protokolle zum Gerät",()=>actions.protocols(data.deviceId),"history"));
    if (data.edit) inspector.append(control("Eigenschaften bearbeiten",data.edit,"edit"));
  }

  function updateOverview() {
    const host = field("overview-data");
    const data = overview();
    const counters = element("dl","","pgb-metrics");
    for (const [label,value] of data.metrics) {
      const card = element("div");
      const count = element("dd");
      count.append(element("strong",String(value)));
      card.append(element("dt",label),count);
      counters.append(card);
    }
    const quick = element("div","","pgb-overview-actions");
    for (const key of ["live","patch","add-fixture","print","diagnostics"]) {
      const item = navItems.get(key);
      quick.append(control(item.label,()=>navigate(key),item.icon));
    }
    host.replaceChildren(counters,quick);
    // Every area of the app at a glance, grouped like the top menu.
    const areas = element("div","","pgb-overview-areas");
    for (const [title,items] of navigation) {
      const card = element("section","","pgb-area-card");
      const head = element("h3",title);
      attachIcon(head,groupIcons[title] ?? items[0]?.icon);
      card.append(head);
      if (groupHints[title]) card.append(element("p",groupHints[title],"pgb-area-hint"));
      const links = element("div","","pgb-area-links");
      for (const item of items) if (item.id !== "overview") links.append(control(item.label,()=>navigate(item.id),item.icon));
      card.append(links);
      areas.append(card);
    }
    host.append(element("h3","Alle Bereiche","pgb-overview-heading"),areas);
    for (const [title,entries] of data.lists) {
      if (!entries.length) continue;
      const list = element("ul","","pgb-overview-list");
      for (const entry of entries) {
        const row = element("li");
        if (entry.open) row.append(control(entry.label,entry.open,entry.icon));
        else row.textContent = entry.label;
        list.append(row);
      }
      host.append(element("h3",title),list);
    }
  }

  const search = element("dialog","","pgb-search");
  search.setAttribute("aria-label","PGB Light durchsuchen");
  const searchInput = element("input");
  searchInput.type = "search";
  searchInput.placeholder = "Geräte, DMX-Adressen, Szenen und mehr";
  searchInput.setAttribute("aria-label","Suchbegriff");
  const results = element("ul");
  const searchHeader = element("header");
  const searchState = element("p","","lp-caption");
  searchState.setAttribute("role","status");
  searchHeader.append(searchInput,control("Schließen",()=>search.close(),"close"));
  search.append(searchHeader,searchState,results);
  field("search-host").append(search);
  let resultButtons = [];
  let cursor = 0;
  let searchTimer;
  let searchScope = "global";

  function choose(index) {
    cursor = resultButtons.length ? (index+resultButtons.length)%resultButtons.length : 0;
    resultButtons.forEach((result,slot)=>{result.dataset.selected=String(slot===cursor);});
    resultButtons[cursor]?.scrollIntoView({block:"nearest"});
  }
  async function searchItems() {
    const generation = ++searchGeneration;
    const query = normalize(searchInput.value);
    const terms = query.split(/\s+/).filter(Boolean);
    const match = item=>terms.every(term=>normalize([item.label,item.detail,item.search].join(" ")).includes(term));
    const sections = searchScope === "global" ? [["Befehle",getCommands()],
      ["Bereiche",[...navItems.values()].map(item=>({...item,open:()=>navigate(item.id)}))]]
      : visiblePage === "settings" ? [["Befehle",getCommands()]] : [];
    let other = [];
    if (query || searchScope !== "global") {
      try { other = await find(query,searchScope === "global" ? "" : visiblePage); }
      catch { /* Project navigation remains searchable while a data source is unavailable. */ }
    }
    if (!search.open || generation !== searchGeneration) return;
    results.replaceChildren();
    resultButtons = [];
    for (const [category,items] of [...sections,...other]) {
      const matches = items.filter(match).slice(0,12);
      if (!matches.length) continue;
      const heading = element("li");
      heading.append(element("h3",category));
      results.append(heading);
      for (const item of matches) {
        const row = element("li");
        const button = control(item.label,()=>{ search.close(); item.open(); },item.icon);
        if (item.detail) button.append(element("small",item.detail));
        row.append(button);
        results.append(row);
        resultButtons.push(button);
      }
    }
    searchState.textContent = resultButtons.length ? `${resultButtons.length} Ergebnisse` : "Keine Treffer.";
    choose(0);
  }
  function openSearch(scope="global") {
    searchScope=scope;
    searchInput.placeholder=scope==="global" ? "Befehle, Geräte, Szenen und mehr" : "Im Arbeitsbereich suchen";
    if (!search.open) search.showModal();
    searchInput.focus();
    searchInput.select();
    searchItems();
  }
  searchInput.addEventListener("input",()=>{
    searchGeneration += 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(searchItems,140);
  });
  search.addEventListener("close",()=>{searchGeneration += 1; clearTimeout(searchTimer);});
  searchInput.addEventListener("keydown",event=>{
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      choose(cursor+(event.key==="ArrowDown"?1:-1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      resultButtons[cursor]?.click();
    }
  });

  for (const [name,icon,callback] of [
    ["navigation-toggle","menu",()=>{
      closeMenus();
      // The desk uses the whole window: there the areas only come in when asked for.
      if (root.dataset.page==="live") { const open=root.toggleAttribute("data-desk-nav"); field("navigation-toggle").setAttribute("aria-expanded",String(open)); if (open && nav.hidden) setPane("navigationHidden",false); }
      else setPane("navigationHidden",!nav.hidden);
    }],
    ["inspector-toggle","inspector",()=>setPane("inspector",workspace.dataset.inspectorClosed!=="true")],
    ["inspector-close","close",()=>{setPane("inspector",true);field("inspector-toggle").focus();}],
    ["workspace-search","find",actions.search],["workspace-add","plus",actions.add],
    ["workspace-undo","undo",actions.undo],["workspace-redo","redo",actions.redo],
    ["workspace-print","print",actions.print],["fullscreen","expand",actions.fullscreen],
    ["project-identity","edit",actions.rename]
  ]) {
    const node = attachIcon(field(name),icon);
    node.addEventListener("click",callback);
  }
  setupInspectorDivider(field("inspector-divider"));
  narrow.addEventListener("change",applyPanes);
  root.addEventListener("close",event=>{
    if (event.target === search || !dialogs.length) return;
    dialogs.length = 0;
    renderNav();
  },true);
  renderNav();
  applyPanes();
  return {navigate, openSearch, updateInspector, updateOverview,
    /** Simple (few, task-based entries) or full navigation ("Profi-Ansicht"). */
    setSimple(on) {
      simple = Boolean(on && simpleNavigation);
      navigation = simple ? simpleNavigation : allNavigation;
      applyPanes();
      renderNav();
    },
    selectPage(id, route) {
      if (visiblePage !== id) {
        visiblePage = id;
        applyPanes();
      }
      if (route && active!==route) {
        active = route;
        dialogs.length = 0;
        renderNav();
        return;
      }
      if (route) return;
      if (navItems.get(active)?.view === id || active === id) return;
      active = navItems.has(id) ? id : [...navItems.values()].find(item => item.view === id)?.id ?? id;
      renderNav();
    },
    refreshNavigation:renderNav,
    setAccount(id) {
      const next = id || "lokal";
      if (account === next) return;
      account = next;
      settings = readSettings(account);
      applyPanes();
      renderNav();
    },
    patchButtons(undo,redo) {
      field("workspace-undo").disabled = !undo;
      field("workspace-redo").disabled = !redo;
    }
  };
}
