import {ask} from "./ask-dialog.mjs";
import {addPrintStand} from "./print-stand.mjs";
import {localize, uiLocale} from "./i18n.mjs";
import {attachActionIcon} from "./icons.mjs";
import {renderInventoryOperations} from "./inventory-operations.mjs";
import {renderInventoryPlanning} from "./inventory-planning.mjs";
import {planPhotoGallery} from "./protocol-photos.mjs";

const kindNames = {device:"Gerät", cable:"Kabel", location:"Standort", case:"Behälter", consumable:"Verbrauchsmaterial"};
const stateNames = {active:"Aktiv",storage:"Eingelagert",reserve:"Reserve",maintenance:"Wartung",repair:"In Reparatur",defective:"Defekt",loan:"Ausgeliehen",blocked:"Gesperrt",archived:"Archiviert"};
const auditNames = {create:"Angelegt",edit:"Bearbeitet",port:"Anschluss angelegt",connect:"Verbunden",disconnect:"Getrennt",assign:"Gerätezuordnung",category:"Kürzel registriert",plan:"Plan angelegt",
  "protocol-save":"Protokoll gespeichert",
  "inspection-submit":"Prüfprotokoll über Website gespeichert",
  "auth-bootstrap":"Administration eingerichtet","auth-create":"Konto angelegt","auth-update":"Konto bearbeitet","auth-password":"Passwort geändert",
  "plan-set-position":"Grundrissposition gespeichert","plan-remove-position":"Grundrissposition entfernt","plan-save-circuit":"Stromkreis gespeichert","plan-remove-circuit":"Stromkreis entfernt",
  "plan-set-load":"Verbraucher eingetragen","plan-remove-load":"Verbraucher entfernt","plan-save-network":"Netzwerkkonfiguration gespeichert","plan-remove-network":"Netzwerkkonfiguration entfernt",
  "ops-maintenance-record":"Wartung erfasst","ops-maintenance-release":"Gerät freigegeben","ops-loan-create":"Ausleihe angelegt","ops-loan-update":"Ausleihe bearbeitet",
  "ops-procurement-create":"Beschaffung angelegt","ops-procurement-update":"Beschaffung bearbeitet","ops-budget-set":"Budget gespeichert",
  "safety-classify":"Sicherheitsklassifikation erfasst","safety-dependency-save":"Versorgungsabhängigkeit erfasst",
  "safety-dependency-remove":"Versorgungsabhängigkeit entfernt","safety-output-save":"Physischer Ausgabepfad dokumentiert",
  "safety-output-remove":"Physischer Ausgabepfad aus Dokumentation entfernt","safety-document-save":"Sicherheitsanlage dokumentiert",
  "safety-inspection-add":"Prüfprotokoll der Sicherheitsanlage erfasst"};
const roleNames = {admin:"Administration",editor:"Inventarbearbeitung",maintenance:"Wartung",loans:"Ausleihe",
  buyer:"Beschaffung",planner:"Planung",viewer:"Lesen"};
import {addBrand} from "./brand-assets.mjs";
const lightingEquipment = {DPK:"DMX-Dimmerpack", DMR:"DMX-Recorder", DMP:"DMX-Lichtpult", FDW:"Fader-Wing", PGW:"Programmer-Wing", PBW:"Playback-Wing"};
const signals = ["DMX", "Strom", "Netzwerk", "Audio", "Video", "USB", "Sonstiges"];
const count = new Intl.NumberFormat(uiLocale);
const money = new Intl.NumberFormat(uiLocale, {style:"currency",currency:"EUR"});
const timestamp = new Intl.DateTimeFormat(uiLocale, {dateStyle:"short", timeStyle:"short"});
const safetyNames = {independent:"Unabhängige Sicherheitsanlage",supplemental:"Zusätzliche Notfallbeleuchtung",
  show:"Veranstaltungsbeleuchtung",unknown:"Ungeklärt"};
const safetyKinds = {asset:"Inventarobjekt",logical:"Logisches Gerät",port:"Port",circuit:"Stromkreis",switch:"Schaltausgang",supply:"Versorgung"};
const safetyCategories = {NL:"Notleuchte / ältere Notenpultlicht-Kennung",RL:"Rettungszeichenleuchte",SWL:"Sicherheitswegbeleuchtung",
  NBL:"Zusätzliche Notfallbeleuchtung",EVL:"Zusätzliche unterstützende Evakuierungsbeleuchtung",ABL:"Arbeitsbeleuchtung",
  NZ:"Notlichtzentrale",NSA:"Notstromanlage",USV:"Unterbrechungsfreie Stromversorgung",AK:"Akku",NPL:"Notenpultleuchte"};
const documentFields = {category:"Anlagenkategorie",circuit:"Stromkreis",supply:"Versorgungsart",battery:"Akku",
  ratedDuration:"Dokumentierte Nennbetriebsdauer",operation:"Betriebsart",centralUnit:"Zugeordnete Zentrale",
  references:"Technische Unterlagen / Fundstellen",faultReport:"Dokumentierte Störung",responsibleOffice:"Zuständige Stelle"};
const inspectionTypes = {function:"Funktionsprüfung",duration:"Betriebsdauerprüfung",maintenance:"Wartung",other:"Weitere Prüfung"};
const inspectionOutcomes = {passed:"Bestanden",defects:"Mängel festgestellt",failed:"Nicht bestanden",undetermined:"Offenes Ergebnis"};
const safetySubjectKey = (kind, target) => JSON.stringify([kind,target]);

function element(tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function button(label, click) {
  const node = element("button", label);
  node.type = "button";
  node.addEventListener("click", click);
  return attachActionIcon(node, label);
}

function select(options, selected) {
  const node = element("select");
  for (const [value, label] of options) node.add(new Option(label, value));
  if (selected !== undefined) node.value = selected;
  return node;
}

function input(type, value = "") {
  const node = element("input");
  node.type = type;
  node.value = value ?? "";
  return node;
}

function group(className, ...children) {
  const node = element("div");
  node.className = className;
  node.append(...children);
  return node;
}

function field(title, control) {
  const label = element("label", title);
  control.setAttribute("aria-label", title);
  label.append(control);
  return label;
}

function table(columns, rows) {
  const frame = group("iv-table");
  const body = element("tbody");
  for (const row of rows) {
    const tr = element("tr");
    for (const value of row) {
      const td = element("td");
      td.append(value ?? "");
      tr.append(td);
    }
    body.append(tr);
  }
  const header = element("tr");
  for (const label of columns) {
    const cell = element("th", label);
    cell.scope = "col";
    header.append(cell);
  }
  const head = element("thead");
  head.append(header);
  const grid = element("table");
  grid.append(head,body);
  frame.append(grid);
  return frame;
}

function download(filename, body, type) {
  const link = element("a");
  link.download = filename;
  const url = URL.createObjectURL(new Blob([body], {type}));
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csv = value => {
  const text = String(value ?? "");
  return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"','""') + '"';
};

export function mountInventory(container, {request, getFixtures, onContext, onPrint, openLabelEditor, openProtocols, getPlanUse}) {
  const dialog = element("dialog");
  dialog.className = "iv-dialog";
  dialog.setAttribute("aria-label","Inventar und Infrastruktur");
  const tabs = group("iv-tabs");
  const screen = element("section");
  const alert = element("p");
  alert.setAttribute("role","status");
  const caption = element("h2","Inventar und Infrastruktur");
  const identity = group("iv-actions");
  const formArea = element("section");
  const close = button("Schließen", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (!access?.account) token = "";
    snapshot = null;
    formArea.replaceChildren();
  });
  dialog.append(group("iv-title",caption,close), identity, tabs, alert, screen, formArea);
  container.append(dialog);
  let snapshot = null;
  let token = "", canRemember = false;
  let access;
  let page = "assets";
  let installation = "active";
  let pending = false;
  let previousRequest;
  let query = "";
  let groupFilter = "";
  let statusFilter = "";
  let openAsset, openAssetDraft;
  let openSubview;

  const views = {assets:["Bestand",renderAssets], patch:["Patch-Zuordnung",renderPatch], cables:["Verkabelung",renderCables],
    planning:["Anlagenplan",renderPlanning], safety:["Sicherheitsbeleuchtung",renderSafety], operations:["Betrieb",renderOperations],
    audit:["Historie",renderAudit], accounts:["Konten",renderAccounts]};
  const send = (action,body) => request("/inventory",{action,body,token});
  const can = (action, body) => {
    if (["assign","connect","disconnect"].includes(action) && body?.installation && body.installation !== "active") {
      return access?.role === "admin" || access?.role === "planner" || access?.role === "editor" && !access.account;
    }
    if (access?.role === "planner") {
      if (action.startsWith("plan-") && body && (!body.installation || body.installation === "active")) return false;
    }
    return access?.capabilities?.some(rule=>rule.endsWith("*") ? action.startsWith(rule.slice(0,-1)) : action===rule) === true;
  };
  const showAccounts = () => Boolean(access?.canBootstrap || access?.account || can("auth-users"));

  // Signed in before the last restart: the token comes back from the encrypted store of this computer.
  const remembered = (async () => {
    try {
      const kept = await request("/inventory",{action:"auth-remembered"});
      canRemember = kept.available === true;
      if (!kept.token || token) return;
      token = kept.token;
      access = await send("auth-status");
    } catch { /* In the browser version there is no remembered sign-in. */ }
  })();

  async function load() {
    await remembered;
    try {
      access = await send("auth-status");
      if (!dialog.open) return false;
      if (!access.role) {
        snapshot = null;
        onContext?.({access,installation});
        renderAccess();
        return false;
      }
      snapshot = await send("snapshot");
      if (dialog.open) {
        alert.textContent = "";
        render();
        if (openAsset) {
          const item = stored(openAsset);
          openAsset = null;
          if (item) objectDetail(item);
        }
        if (openAssetDraft && can("create")) {
          const draft = openAssetDraft;
          openAssetDraft = null;
          editObject(null, draft);
        }
      }
      return true;
    } catch (error) {
      alert.textContent = error.message;
      if (!snapshot) renderAccess();
      return false;
    }
  }

  async function write(action, body, after) {
    if (pending) return;
    if (!can(action, body)) {
      alert.textContent = "Für diese Aktion fehlt die Inventarberechtigung.";
      return;
    }
    pending = true;
    formArea.setAttribute("aria-busy","true");
    const key = JSON.stringify([action,body]);
    if (previousRequest?.key !== key) previousRequest = {key, id:crypto.randomUUID()};
    try {
      const answer = await send(action,{...body,request:previousRequest.id});
      previousRequest = undefined;
      formArea.replaceChildren();
      if (await load()) {
        alert.textContent = "Gespeichert.";
        after?.(answer);
      }
    } catch (error) {
      alert.textContent = error.message;
    } finally {
      pending = false;
      formArea.removeAttribute("aria-busy");
    }
  }

  function renderAccess() {
    screen.replaceChildren();
    identity.replaceChildren();
    tabs.replaceChildren();
    if (access?.hasAccounts) {
      const username = input("text");
      username.autocomplete = "username";
      const password = input("password");
      password.autocomplete = "current-password";
      const stay = input("checkbox");
      stay.checked = true;
      form("Persönlicher Inventarzugang", [["username","Benutzername",username],["password","Passwort",password],...(canRemember ? [["remember","Angemeldet bleiben",stay]] : [])],
        values => accountRequest("auth-login",values,async result=>{token=result.token; await load();}), "Anmelden");
      screen.append(button("Zugriffsschlüssel verwenden",showKeyEntry));
      return;
    }
    showKeyEntry();
  }

  function showKeyEntry() {
    screen.replaceChildren();
    if (access?.hasAccounts) screen.append(button("Persönlich anmelden",renderAccess));
    const secret = input("password");
    secret.autocomplete = "off";
    form("Inventarzugang", [["token","Zugriffsschlüssel",secret]], async values => {
      token = values.token;
      secret.value = "";
      if (!await load() && !access?.role) alert.textContent = "Der Zugriffsschlüssel wurde nicht akzeptiert.";
    }, "Öffnen");
  }

  function render() {
    const who = access.account ? access.account.username : access.canBootstrap ? "Lokaler Zugriff" : "Zugriffsschlüssel";
    identity.replaceChildren(element("span", who + " · " + roleNames[access.role]));
    if (token) identity.append(button("Abmelden", signOut));
    if (page === "accounts" && !showAccounts()) page = "assets";
    tabs.replaceChildren(...Object.entries(views).filter(([id])=>id !== "accounts" || showAccounts()).map(([id,[label]]) => {
      const tab = button(label, () => { page = id; formArea.replaceChildren(); render(); });
      tab.setAttribute("aria-pressed", String(id === page));
      return tab;
    }));
    screen.replaceChildren();
    views[page][1]();
    openSubview = null;
    onContext?.({snapshot,access,installation});
  }

  function form(title, fields, submit, verb = "Speichern", photoDraft = null) {
    const editor = element("form");
    const save = element("button",verb);
    save.type = "submit";
    attachActionIcon(save, verb);
    let preparingPhotos = false;
    const gallery = photoDraft ? planPhotoGallery({photos: photoDraft.photos, editable: true, save: photos => { photoDraft.photos = photos; },
      onBusy: busy => { preparingPhotos = busy; save.disabled = busy; }}) : null;
    editor.append(element("h3",title), group("iv-fields", ...fields.map(([,label,node])=>field(label,node))), ...(gallery ? [gallery] : []),
      group("iv-actions",save,button("Abbrechen", () => formArea.replaceChildren())));
    editor.addEventListener("submit", event => {
      event.preventDefault();
      if (preparingPhotos) return;
      const values = Object.fromEntries(fields.map(([key,,node]) => [key, node.type === "number" ? (node.value === "" ? null : node.valueAsNumber)
        : node.type === "checkbox" ? node.checked : node.value]));
      for (const [,,node] of fields) if (node.type === "password") node.value = "";
      if (photoDraft?.photos !== undefined) values.photos = photoDraft.photos;
      submit(values);
    });
    formArea.replaceChildren(editor);
    editor.querySelector("input,select")?.focus();
  }

  const stored = id => snapshot.assets.find(row => row.id === id);
  const assetName = item => item ? item.label + " · " + item.data.name : "—";
  const assetList = predicate => snapshot.assets.filter(predicate).map(item=>[item.id,assetName(item)]);
  const placeOptions = id => [["","Ohne Zuordnung"],...assetList(item => item.id !== id && ["location","case"].includes(item.kind) && item.status !== "archived")];
  const portName = item => item ? (stored(item.asset)?.label || "") + "." + item.name : "—";

  function renderAssets() {
    const criterion = input("search",query);
    const kind = select([["","Alle Typen"],...Object.entries(kindNames)],groupFilter);
    const state = select([["","Alle Zustände"],...Object.entries(stateNames)],statusFilter);
    const items = element("section");
    const summary = element("p");
    let rows = [];
    screen.append(group("iv-actions",
      ...(can("create")?[button("Neues Objekt",()=>editObject())]:[]),
      ...(can("category")?[button("Kürzel hinzufügen",newCategory)]:[]),
      button("Inventarcode öffnen",()=>form("Code scannen oder eingeben",[["value","QR-Code, ID oder Kennung",input("text")]],
        ({value}) => scan(value), "Suchen")),
      button("Inventar als CSV", exportCsv),
      button("Inventar als JSON",()=>download("lichtregie-inventar.json",JSON.stringify(snapshot,null,2),"application/json")),
      ...(onPrint?[button("Druckvorschau",()=>onPrint({report:"inventory",
        selection:query || groupFilter || statusFilter ? rows.map(item=>item.id) : undefined}))]:[]),
      ...(can("backup")?[button("SQLite-Sicherung anlegen",()=>write("backup",{},result=>{alert.textContent="Sicherung gespeichert · " + result.file;}))]:[])),
      group("iv-fields",field("Bestand suchen",criterion),field("Objekttyp filtern",kind),field("Status filtern",state)),summary,items);
    const update = () => {
      query = criterion.value;
      groupFilter = kind.value;
      statusFilter = state.value;
      rows = snapshot.assets.filter(item => (!groupFilter || groupFilter===item.kind) && (!statusFilter || statusFilter===item.status)
        && [item.label,item.inventory,item.data.name,item.data.maker,item.data.model,item.data.serial,item.data.department,item.id]
          .join(" ").toLocaleLowerCase("de").includes(query.trim().toLocaleLowerCase("de")));
      const cables = rows.filter(item=>item.kind==="cable");
      const meters = cables.map(item=>item.data.meters).filter(Number.isFinite);
      const prices = rows.map(item=>item.data.price).filter(Number.isFinite);
      summary.textContent = count.format(rows.length) + " Objekte · " + cables.length + " Kabel · " + count.format(meters.reduce((a,b)=>a+b,0))
        + " m erfasst · " + (prices.length ? money.format(prices.reduce((a,b)=>a+b,0)) : "kein Inventarwert erfasst");
      items.replaceChildren(rows.length ? table(["Kennung","Name","Standort","Status",""],rows.map(item =>
        [item.label + (item.inventory ? " · " + item.inventory : ""),addBrand(element("span",item.data.name),item.data.maker),assetName(stored(item.place)),stateNames[item.status],
          button("Details",()=>objectDetail(item))])) : element("p","Für diese Auswahl sind keine Bestandsdaten erfasst."));
    };
    criterion.addEventListener("input", update);
    kind.addEventListener("change", update);
    state.addEventListener("change", update);
    update();
  }

  function newCategory() {
    form("Kürzel registrieren", [
      ["kind","Objekttyp",select(Object.entries(kindNames))],["code","Kürzel",input("text")],["name","Bedeutung",input("text")]
    ],body=>write("category",body));
  }

  function editObject(item, draft = null) {
    const kind = select(Object.entries(kindNames),item?.kind ?? (draft ? "device" : undefined));
    const prefix = select([]);
    const currentData = item?.data || draft || {};
    const amount = input("number",1);
    amount.min = "1";
    amount.max = "100";
    const meters = input("number",currentData.meters);
    meters.step = "any";
    const price = input("number",currentData.price);
    price.step = ".01";
    const refreshPrefixes = () => {
      const custom = snapshot.customCategories.filter(entry=>entry.kind===kind.value);
      const keys = snapshot.categories[kind.value].filter(key=>!custom.some(entry=>entry.code===key)).map(key=>[key,
        kind.value === "device" && (lightingEquipment[key] || safetyCategories[key]) ? key + " · " + (lightingEquipment[key] || safetyCategories[key]) : key]);
      const own = custom.map(entry=>[entry.code,entry.code+" · "+entry.name]);
      prefix.replaceChildren(...[...keys,...own].map(([key,title])=>new Option(title,key)));
      if (item) prefix.value = item.code;
    };
    refreshPrefixes();
    if (item) {
      kind.disabled = true;
      prefix.disabled = true;
    }
    kind.addEventListener("change",refreshPrefixes);
    const fields = [
      ["kind","Objekttyp",kind],["code","Kürzel",prefix],["name","Bezeichnung",input("text",currentData.name)],
      ["maker","Hersteller",input("text",currentData.maker)],["model","Modell",input("text",currentData.model)],
      ["serial","Seriennummer",input("text",currentData.serial)],["department","Fachbereich",input("text",currentData.department)],
      ["place","Standort oder Behälter",select(placeOptions(item?.id),item?.place||"")],
      ["status","Inventarstatus",select(Object.entries(stateNames),item?.status||"storage")],
      ["condition","Physischer Zustand",input("text",currentData.condition)],
      ["signal","Signalart",select([["","Unbekannt"],...signals.map(s=>[s,s])],currentData.signal||"")],
      ["meters","Länge (m)",meters],["price","Anschaffungspreis (€)",price],
      ["quantity","Menge", input("number",currentData.quantity)],["minimum","Mindestmenge",input("number",currentData.minimum)],
      ["unit","Mengeneinheit",input("text",currentData.unit)],
      ["notes","Bemerkungen",input("text",currentData.notes)]
    ];
    if (item) fields.push(["label","Sichtbare Kennung",input("text",item.label)],["reason","Grund einer Freigabe",input("text")]);
    else fields.push(["count","Anzahl identischer Objekte",amount]);
    if (!item) {
      const template = select([["","Ohne Vorlage"],["botex","Botex MPX-405"],...Object.entries(lightingEquipment)]);
      template.addEventListener("change", () => {
        if (!template.value) return;
        const botex = template.value === "botex", code = botex ? "DPK" : template.value;
        kind.value = "device";
        refreshPrefixes();
        prefix.value = code;
        for (const [key,value] of Object.entries({name:lightingEquipment[code],maker:botex?"Botex":"",model:botex?"MPX-405":"",signal:["DPK","DMR","DMP"].includes(code)?"DMX":""})) {
          fields.find(([id])=>id===key)[2].value = value;
        }
      });
      fields.unshift(["equipment","Lichttechnik-Vorlage",template]);
    }
    const rigs = getFixtures();
    const references = [...new Set(rigs.filter(item=>item.profile).map(item=>JSON.stringify([item.profile,item.mode])))].map(item=>JSON.parse(item));
    const preset = select([["","Ohne bestätigtes Profil"],...references.map(parts=>[JSON.stringify(parts),parts.join(" · ")])],
      currentData.profile ? JSON.stringify([currentData.profile,currentData.mode]) : "");
    fields.push(["confirmed","Am Gerät geprüftes Profil und Modus", preset]);
    form(item ? "Objekt bearbeiten" : "Bestand erfassen", fields, values => {
      const {confirmed,equipment,...details} = values;
      const [profile,mode] = confirmed ? JSON.parse(confirmed) : ["",""];
      write(item ? "edit" : "create",{...details,id:item?.id,version:item?.version,profile,mode});
    }, "Speichern", {photos: currentData.photos});
  }

  function objectDetail(item) {
    const section = element("section");
    const heading = addBrand(element("h3",assetName(item)),item.data.maker);
    const note = element("p",[
      item.inventory, "ID " + item.id, item.data.maker, item.data.model, item.data.serial,
      item.data.historicCategory ? "Historisches Kürzel · " + item.data.historicCategory : "",
      item.kind==="cable" && item.data.meters != null ? count.format(item.data.meters)+" m" : "",
      item.data.quantity != null ? "Bestand " + item.data.quantity + " " + (item.data.unit || "") : "",
      item.data.quantity != null && item.data.minimum != null && item.data.quantity < item.data.minimum ? "Mindestbestand unterschritten" : ""
    ].filter(Boolean).join(" · "));
    const contents = snapshot.assets.filter(asset=>asset.place===item.id);
    section.append(heading,note,element("p",item.data.notes||""),group("iv-actions",
      ...(can("edit")?[button("Bearbeiten",()=>editObject(item))]:[]),
      button("QR-Etikett",()=>labelPreview(item)),
      ...(openProtocols?[button("Protokolle zum Objekt",()=>{
        dialog.close();
        openProtocols(item.id);
      })]:[]),
      ...(openLabelEditor?[button("Etikett gestalten",()=>openLabelEditor(item.id))]:[])));
    const planned = item.kind === "cable" ? getPlanUse?.(item.id) : null;
    if (planned) section.append(element("p",`Im Kabelplan: ${planned.planCable} · ${planned.start} → ${planned.target}`));
    if (item.data.photos?.length) section.append(planPhotoGallery({photos: item.data.photos, editable: false}));
    if (item.safety?.classification === "independent") {
      section.append(element("p","Unabhängige Anlage oder geschützter Versorgungsweg · Durch Showsteuerung nicht steuerbar"));
    }
    if (["device","cable"].includes(item.kind)) {
      if (can("port")) section.append(button(item.kind==="cable" ? "Kabelende erfassen" : "Anschluss erfassen",()=>addPort(item)));
      const ports = snapshot.ports.filter(port=>port.asset===item.id);
      if (ports.length) section.append(table(["Kennung","Signal","Steckertyp","Richtung"],ports.map(port=>
        [portName(port),port.signal,port.connector,({in:"Eingang",out:"Ausgang",both:"Bidirektional"})[port.direction]])));
    }
    if (contents.length) section.append(element("h4","Enthaltene Objekte"), table(["Bestand","Status"],contents.map(child=>[assetName(child),stateNames[child.status]])));
    formArea.replaceChildren(section);
    section.scrollIntoView({block:"nearest"});
  }

  async function scan(value) {
    let matches;
    try {
      const {ids} = await request("/inventory",{action:"lookup",body:{value},token});
      matches = ids.map(stored).filter(Boolean);
    } catch (error) {
      alert.textContent = error.message;
      return;
    }
    if (!matches.length) {
      alert.textContent = "Zu diesem Code wurde kein Inventarobjekt gefunden.";
    } else if (matches.length > 1) {
      formArea.append(table(["Kennung","Objekttyp",""],matches.map(item=>[
        assetName(item),kindNames[item.kind],button("Öffnen",()=>objectDetail(item))
      ])));
    } else objectDetail(matches[0]);
  }

  async function labelPreview(item) {
    try {
      const {value,image} = await request("/inventory",{action:"label",body:{id:item.id},token});
      if (!dialog.open) return;
      const qr = element("img");
      qr.src = image;
      qr.alt = "QR-Code für " + value;
      const title = element("strong",item.inventory || item.label);
      const description = element("span",[item.data.maker,item.data.model].filter(Boolean).join(" ")||item.data.name);
      const label = group("iv-label",qr,group("iv-label-text",title,description));
      formArea.replaceChildren(element("h3","Inventaretikett · 50 × 30 mm"), label, element("p",value),
        button("Etikett drucken", async () => {
          if (openLabelEditor) return openLabelEditor(item.id);
          const sheet = label.cloneNode(true);
          sheet.classList.add("iv-print-label");
          addPrintStand(document,sheet);
          document.body.append(sheet);
          try { await sheet.querySelector("img").decode(); }
          catch { sheet.remove(); alert.textContent="Der QR-Code konnte nicht dargestellt werden."; return; }
          document.body.classList.add("iv-printing");
          window.addEventListener("afterprint",()=>{
            document.body.classList.remove("iv-printing");
            sheet.remove();
          },{once:true});
          window.print();
        }));
    } catch (error) {
      alert.textContent = error.message;
    }
  }

  function addPort(item) {
    form(item.kind==="cable"?"Kabelende erfassen":"Anschluss erfassen", [
      ["name","Anschlusskennung",input("text")],["signal","Signal",select(signals.map(signal=>[signal,signal]))],
      ["connector","Dokumentierter Steckertyp",input("text")],
      ["gender","Steckergeschlecht",select([["none","Ohne Zuordnung"],["male","Männlich"],["female","Weiblich"]])],
      ["direction","Signalrichtung",select([["both","Bidirektional"],["in","Eingang"],["out","Ausgang"]])]
    ],values=>write("port",{...values,asset:item.id}));
  }

  function renderPatch() {
    const fixtures = getFixtures();
    screen.append(element("p","Die Zuordnung verbindet den Patch mit dem physischen Inventar. Für einen Tausch müssen bestätigte Profilrevision und DMX-Modus übereinstimmen."));
    const rows = fixtures.map(fixture => {
      const link = snapshot.links.find(link=>link.installation==="active" && link.logical===fixture.id);
      const compatible = assetList(item=>item.kind==="device" && !item.safety?.blocked &&
        item.data.profile===fixture.profile && item.data.mode===fixture.mode && ["storage","active","reserve"].includes(item.status));
      const change = button("Zuordnen",()=>form("Physisches Gerät – " + fixture.name,[
        ["asset","Kompatibles Inventargerät",select([["","Zuordnung lösen"],...compatible],link?.asset)],
        ["reason","Grund bei Wechsel oder Lösen",input("text")]
      ],values=>write("assign",{...values,logical:fixture.id,profile:fixture.profile,mode:fixture.mode})));
      const assigned = assetName(stored(link?.asset)) + (link?.safety?.blocked ? " · Sicherheitsfreigabe offen" : "");
      return [fixture.name,fixture.address,fixture.profile ? fixture.profile + " · " + fixture.mode : "Manueller Patch",assigned,
        fixture.profile ? (can("assign")?change:"") : "Profilrevision erforderlich"];
    });
    if (rows.length) screen.append(table(["Logisches Gerät","Patch","Profil","Inventar",""],rows));
    else screen.append(element("p","Im aktuellen Patch sind keine Geräte erfasst."));
    const orphans = snapshot.links.filter(link=>link.installation==="active" && !fixtures.some(fixture=>fixture.id===link.logical));
    if (orphans.length) screen.append(element("h3","Zuordnungen zu früheren Patch-Geräten"),table(["Interne ID","Inventar",""],orphans.map(link=>[
      link.logical,assetName(stored(link.asset)),can("assign") ? button("Lösen",()=>form("Alte Zuordnung lösen",[["reason","Grund",input("text")]],
        values=>write("assign",{...values,logical:link.logical,asset:""}))) : ""
    ])));
  }

  function renderCables() {
    const selector = select(snapshot.installations.map(item=>[item.key,item.title]),installation);
    selector.addEventListener("change",()=>{installation=selector.value;render();});
    screen.append(group("iv-actions",field("Installation",selector),
      ...(can("plan")?[button("Neue Planungsinstallation",()=>form("Planungsinstallation anlegen",
        [["title","Name",input("text")]],values=>write("plan",values,result=>{installation=result.key;render();})))]:[]),
      ...(can("connect",{installation})?[button("Kabel verbinden",newConnection)]:[]),
      ...(onPrint?[button("Druckvorschau",()=>onPrint({report:"cables",installation}))]:[])));
    const connections = snapshot.connections.filter(row=>row.installation===installation);
    const meters = connections.map(row=>stored(row.cable)?.data.meters).filter(Number.isFinite);
    screen.append(element("p",connections.length + " Verbindungen · " + count.format(meters.reduce((a,b)=>a+b,0)) + " m dokumentiert"));
    const ports = new Map(snapshot.ports.map(port=>[port.id,port]));
    if (connections.length) screen.append(table(["Kabel","Ende A → Anschluss","Ende B → Anschluss","Dokumentationsstatus",""],
      connections.map(row=>[assetName(stored(row.cable)),portName(ports.get(row.cable_a))+" → "+portName(ports.get(row.end_a)),
        portName(ports.get(row.cable_b))+" → "+portName(ports.get(row.end_b)),row.safetyIndependent ? "Durch Showsteuerung nicht steuerbar" :
          row.status==="planned" ? "Geplant" : "Manuell eingetragen",
        can("disconnect",{installation}) ? button("Trennen",async()=>{if (await ask("Diese dokumentierte Verbindung entfernen?")) write("disconnect",{installation,cable:row.cable});}) : ""])));
    else screen.append(element("p","Für diese Installation sind keine Kabelverbindungen dokumentiert."));
  }

  function newConnection() {
    const cable = select([["","Kabel wählen"],...assetList(item=>item.kind==="cable" && item.status!=="archived")]);
    const first = select([]);
    const last = select([]);
    const refresh = () => {
      const ends = snapshot.ports.filter(port=>port.asset===cable.value);
      first.replaceChildren(...ends.map(port=>new Option(portName(port),port.id)));
      last.replaceChildren(...ends.map(port=>new Option(portName(port),port.id)));
      if (ends.length>1) last.selectedIndex = 1;
    };
    cable.addEventListener("change",refresh);
    const ports = snapshot.ports.filter(port=>stored(port.asset)?.kind==="device").map(port=>[port.id,portName(port)]);
    form("Dokumentierte Verbindung",[
      ["cable","Kabel",cable],["cableA","Kabelende A",first],["endA","Geräteanschluss A",select(ports)],
      ["cableB","Kabelende B",last],["endB","Geräteanschluss B",select(ports)]
    ],values=>write("connect",{...values,installation}),"Verbinden");
  }

  function renderPlanning() {
    renderInventoryPlanning(screen,{snapshot,write,installation,can,
      view:openSubview,
      onPrint:report=>onPrint?.({report,installation}),
      onInstallation: key=>{installation=key; render();}});
  }

  function safetySubjects() {
    const kinds = new Map([
      ["asset", snapshot.assets.filter(item=>["device","cable"].includes(item.kind)).map(item=>[item.id,assetName(item)])],
      ["logical", getFixtures().map(item=>[item.id,item.name])],
      ["port", snapshot.ports.map(item=>[item.id,portName(item)])],
      ["circuit", snapshot.planning.circuits.map(item=>[item.id,item.name])],
      ["switch", []],["supply", []]
    ]);
    const options = new Map();
    for (const [kind, items] of kinds) {
      for (const [id,label] of items) options.set(safetySubjectKey(kind,id),safetyKinds[kind] + " · " + label);
    }
    for (const row of snapshot.safety.records) {
      const key = safetySubjectKey(row.kind,row.target);
      if (!options.has(key)) options.set(key,safetyKinds[row.kind] + " · " + (row.name || row.target));
    }
    return options;
  }

  function namedSafetySubject(kind,target) {
    form(kind === "switch" ? "Schaltausgang dokumentieren" : "Versorgungsweg dokumentieren",
      [["target","Eindeutige interne Kennung",input("text",target)]], values => editSafetyClass(kind,values.target.trim()),
      "Klassifizieren");
  }

  function chooseSafetySubject() {
    form("Sicherheitsklassifikation erfassen", [["subject","Objekt",select([...safetySubjects()])]], values => {
      if (values.subject) editSafetyClass(...JSON.parse(values.subject));
    }, "Weiter");
  }

  function editSafetyClass(kind,target) {
    const row = snapshot.safety.records.find(item=>item.kind===kind && item.target===target);
    const classes = Object.entries(safetyNames).filter(([id])=>row?.classification!=="independent" || id==="independent");
    const blackMaster = input("checkbox");
    blackMaster.checked = row?.blackMaster === true;
    const fields = [
      ["name","Bezeichnung im Anlagenplan",input("text",row?.name)],
      ["classification","Sicherheitsklasse",select(classes,row?.classification ?? "unknown")],
      ["approval","Freigabestand",select([["pending","Offen"],["approved","Fachlich dokumentiert"]],row?.approval)],
      ["source","Nachweis und Quelle",input("text",row?.source)],["responsible","Verantwortliche Fachperson",input("text",row?.responsible)],
      ["powerSupply","Dokumentierte Stromversorgung",input("text",row?.powerSupply)],
      ["independentSupply","Unabhängige Notstromversorgung",input("text",row?.independentSupply)],
      ["blackMaster","Blackout und Grand Master explizit freigegeben",blackMaster],
      ["emergencyAssignment","Zuordnung zur geprüften Notfallkonfiguration",input("text",row?.emergencyAssignment)]
    ];
    if (kind === "logical") {
      const fixture = getFixtures().find(item=>item.id===target);
      const address = /^U(\d+):(\d+)$/.exec(fixture?.address ?? "");
      fields.push(
        ["universe","Geprüftes Universum",input("number",row?.patch?.universe ?? address?.[1])],
        ["start","Geprüfte Startadresse",input("number",row?.patch?.start ?? address?.[2])],
        ["footprint","Geprüfte Kanalanzahl",input("number",row?.patch?.footprint)],
        ["profile","Geprüfte Profilrevision",input("text",row?.patch?.profile ?? fixture?.profile)],
        ["mode","Geprüfter DMX-Modus",input("text",row?.patch?.mode ?? fixture?.mode)],
        ["values","Geprüfte relative Kanalwerte als JSON",input("text",row && Object.keys(row.verifiedValues).length ? JSON.stringify(row.verifiedValues) : "")]
      );
    }
    form("Sicherheitsklasse · " + (safetySubjects().get(safetySubjectKey(kind,target)) ?? target), fields, values => {
      const {universe,start,footprint,profile,mode,values:encoded,...details} = values;
      let verifiedValues;
      try {
        verifiedValues = encoded ? JSON.parse(encoded) : undefined;
      } catch {
        alert.textContent = "Gib geprüfte Kanalwerte als JSON-Objekt mit relativen Kanalnummern ein.";
        return;
      }
      const patch = footprint == null ? undefined : {universe,start,footprint,profile,mode};
      write("safety-classify",{...details,kind,target,version:row?.version ?? 0,patch,verifiedValues});
    });
  }

  function editSafetyDocument(item, existing) {
    form("Anlagendokumentation · " + item.label,
      Object.entries(documentFields).map(([field,label])=>[field,label,input("text",existing?.[field] ?? (
        field === "category" && item.code !== "NPL" ? safetyCategories[item.code]?.split(" / ")[0] : ""))]),
      values=>write("safety-document-save",{...values,asset:item.id,version:existing?.version ?? 0}));
  }

  function addSafetyInspection(item) {
    form("Durchgeführte Prüfung erfassen · " + item.label, [
      ["performedOn","Prüfdatum",input("date")],["type","Prüfart",select(Object.entries(inspectionTypes))],
      ["outcome","Tatsächliches Ergebnis",select(Object.entries(inspectionOutcomes),"undetermined")],
      ["examiner","Qualifizierte prüfende Person",input("text")],["measured","Dokumentierte Messwerte",input("text")],
      ["defects","Festgestellte Mängel",input("text")],["measures","Maßnahmen",input("text")],
      ["nextOn","Fachlich festgelegte nächste Prüfung",input("date")],["reference","Protokollverweis",input("text")]
    ], values=>write("safety-inspection-add",{...values,asset:item.id}));
  }

  function documentSafetyOutput(options) {
    form("Physischen Ausgabepfad dokumentieren", [
      ["subject","Objekt oder Pfad",select([...options])],
      ["universe","Logisches Universum, falls zugeordnet",input("number")],
      ["transport","Art des Ausgangs",select([["usb","USB"],["artnet","Art-Net"],["sacn","sACN"]])],
      ["path","Serieller Port bei USB",input("text")],["host","IPv4-Adresse bei Art-Net / sACN",input("text")],
      ["address","Art-Net-Portadresse / sACN-Universum",input("number")],
      ["source","Quelle der vor Ort geprüften Verbindung",input("text")]
    ], ({subject,universe,transport,path,host,address,source}) => {
      if (!subject) return;
      const [kind,target] = JSON.parse(subject);
      write("safety-output-save",{kind,target,universe,source,destination:{kind:transport,path,host,address}});
    });
  }

  function documentSafetyDependency(options) {
    form("Versorgungs- oder Schaltabhängigkeit dokumentieren", [
      ["from","Versorgender oder schaltender Teil",select([...options])],
      ["to","Abhängiges Objekt",select([...options])],
      ["source","Quelle und Nachweis",input("text")]
    ], ({from,to,source}) => {
      if (!from || !to) return;
      const [fromKind,fromId] = JSON.parse(from);
      const [toKind,toId] = JSON.parse(to);
      const existing = snapshot.safety.dependencies.find(row=>row.from_kind===fromKind && row.from_target===fromId &&
        row.to_kind===toKind && row.to_target===toId);
      write("safety-dependency-save",{fromKind,from:fromId,toKind,to:toId,source,version:existing?.version ?? 0});
    });
  }

  function renderSafety() {
    const safety = snapshot.safety;
    const options = safetySubjects();
    const title = (kind,id) => options.get(safetySubjectKey(kind,id)) ?? id;
    const documents = new Map(safety.documents.map(row=>[row.asset,row]));
    const independent = safety.records.filter(row=>row.kind==="asset" && row.classification==="independent");
    screen.append(element("h3","Unabhängige Sicherheitsanlagen"),
      element("p","Anlagenübersicht und Prüfprotokolle · Betriebszustand nicht überwachbar"),
      element("p","Bei Störungen gelten die betrieblichen Notfallmaßnahmen und die Hinweise der zuständigen Stelle."));
    if (can("safety-classify")) screen.append(group("iv-actions",
      button("Objekt klassifizieren",chooseSafetySubject),
      button("Schaltausgang klassifizieren",()=>namedSafetySubject("switch")),
      button("Versorgung klassifizieren",()=>namedSafetySubject("supply"))));
    if (!independent.length) screen.append(element("p","Es sind noch keine unabhängigen Anlagen klassifiziert."));
    for (const record of independent) {
      const item = stored(record.target);
      if (!item) continue;
      const details = documents.get(item.id);
      const card = element("details");
      card.append(element("summary", [details?.category,assetName(item),item.inventory].filter(Boolean).join(" · ")),
        element("p",[item.data.maker,item.data.model,item.data.serial,assetName(stored(item.place))].filter(Boolean).join(" · ")),
        element("p","Durch Showsteuerung nicht steuerbar · Betriebszustand unbekannt"));
      if (details) card.append(table(["Anlagendokumentation","Eintrag"],
        Object.entries(documentFields).map(([field,label])=>[label,details[field] || "Offen"])));
      const inspections = safety.inspections.filter(row=>row.asset===item.id);
      if (inspections.length) card.append(table(["Prüfdatum","Prüfart und Ergebnis","Prüfende Person","Messwerte","Mängel und Maßnahmen","Nächster Termin","Nachweis"],
        inspections.map(row=>[row.performed_on,inspectionTypes[row.type] + " · " + inspectionOutcomes[row.outcome],row.examiner,
          row.measured,[row.defects,row.measures].filter(Boolean).join(" · "),row.nextOn || "Offen",row.reference])));
      card.append(group("iv-actions",
        ...(can("safety-document-save") ? [button("Anlagendaten bearbeiten",()=>editSafetyDocument(item,details))] : []),
        ...(can("safety-inspection-add") ? [button("Durchgeführte Prüfung erfassen",()=>addSafetyInspection(item))] : [])));
      screen.append(card);
    }
    screen.append(element("h3","Klassifikationen und Schutzpfade"));
    if (safety.records.length) screen.append(table(["Objekt","Sicherheitsklasse","Freigabestand","Showpfad","Verantwortung","Quelle","Geändert",""],
      safety.records.map(row=>[title(row.kind,row.target),safetyNames[row.classification],row.approval==="approved" ? "Dokumentiert" : "Offen",
        row.effective.classification==="independent" ? "Gesperrt · Unabhängige Anlage" : row.effective.blocked ? "Freigabe offen" : "Freigegeben",
        row.responsible,row.source,timestamp.format(new Date(row.changed_at)),
        can("safety-classify") ? button("Klassifikation bearbeiten",()=>editSafetyClass(row.kind,row.target)) : ""])));
    screen.append(group("iv-actions",
      ...(can("safety-dependency-save") ? [button("Abhängigkeit erfassen",()=>documentSafetyDependency(options))] : []),
      ...(can("safety-output-save") ? [button("Ausgabepfad dokumentieren",()=>documentSafetyOutput(options))] : [])));
    const remove = (action, record) => can(action) ? button("Entfernen",()=>form("Dokumentation korrigieren",
      [["source","Nachweis zur Entfernung",input("text")]], values=>write(action,{...values,id:record.id,version:record.version}))) : "";
    if (safety.dependencies.length) screen.append(table(["Versorgender oder schaltender Teil","Abhängiges Objekt","Nachweis",""],
      safety.dependencies.map(row=>[title(row.from_kind,row.from_target),title(row.to_kind,row.to_target),row.source,
        remove("safety-dependency-remove",row)])));
    if (safety.outputs.length) screen.append(table(["Objekt","Universum","Physischer Ausgang","Quelle",""],safety.outputs.map(row=>[
      title(row.kind,row.target),row.universe ?? "Offen",row.destination.path ??
        [row.destination.kind,row.destination.host,row.destination.address].join(" · "),row.source,remove("safety-output-remove",row)
    ])));
  }

  function renderOperations() {
    renderInventoryOperations(screen,{snapshot,write,can,view:openSubview,onPrint});
  }

  async function accountRequest(action, body, after) {
    if (pending) return;
    pending = true;
    formArea.setAttribute("aria-busy","true");
    try {
      const result = await send(action,body);
      formArea.replaceChildren();
      await after?.(result);
    } catch (error) {
      alert.textContent = error.message;
    } finally {
      pending = false;
      formArea.removeAttribute("aria-busy");
    }
  }

  async function signOut() {
    const previous = token;
    token = "";
    snapshot = null;
    page = "assets";
    formArea.replaceChildren();
    if (previous && access?.account) {
      try { await request("/inventory",{action:"auth-logout",token:previous}); }
      catch (error) {
        await load();
        alert.textContent = "Die lokale Ansicht wurde abgemeldet. " + error.message;
        return;
      }
    }
    await load();
  }

  function passwordField(label = "Passwort", autocomplete = "new-password") {
    const node = input("password");
    node.autocomplete = autocomplete;
    return [label,node];
  }

  function renderAccounts() {
    const actions = group("iv-actions");
    if (access.canBootstrap) {
      actions.append(button("Administrationskonto einrichten",()=>form("Erstes Administrationskonto",[
        ["username","Benutzername",input("text")],["password",...passwordField()]
      ],values=>accountRequest("auth-bootstrap",values,async ()=>{
        token = "";
        snapshot = null;
        await load();
        if (!access?.role) alert.textContent = "Administrationskonto erstellt. Melde dich mit deinem persönlichen Zugang an.";
      }))));
    }
    if (access.account) {
      actions.append(button("Passwort ändern",()=>form("Eigenes Passwort ändern",[
        ["currentPassword",...passwordField("Aktuelles Passwort","current-password")],["password",...passwordField("Neues Passwort")]
      ],values=>accountRequest("auth-password",values,async ()=>{
        token = "";
        snapshot = null;
        await load();
        alert.textContent = "Passwort gespeichert. Melde dich erneut an.";
      }))));
    }
    if (can("auth-create")) {
      actions.append(button("Neues Konto",()=>form("Inventarkonto anlegen",[
        ["username","Benutzername",input("text")],["password",...passwordField()],["role","Rolle",select(Object.entries(roleNames),"viewer")]
      ],values=>accountRequest("auth-create",values,load))));
    }
    screen.append(actions);
    if (!can("auth-users")) return;
    const listing = element("div");
    screen.append(listing);
    send("auth-users").then(users=>{
      if (!listing.isConnected) return;
      listing.replaceChildren(table(["Name","Rolle","Zugang",""], users.map(user=>[
        user.username,roleNames[user.role],user.enabled?"Aktiv":"Gesperrt",button("Bearbeiten",()=>editAccount(user))
      ])));
    }).catch(error=>{if (listing.isConnected) alert.textContent = error.message;});
  }

  function editAccount(user) {
    const enabled = input("checkbox");
    enabled.checked = user.enabled;
    form("Inventarkonto · " + user.username,[
      ["role","Rolle",select(Object.entries(roleNames),user.role)],["enabled","Konto aktiv",enabled],
      ["password",...passwordField("Neues Passwort (optional)")]
    ],({role,enabled,password})=>accountRequest("auth-update",{id:user.id,role,enabled,...(password?{password}:{})},load));
  }

  function renderAudit() {
    // Kept for good, so always more than the 180 days of the general change history.
    const search = input("search"), list = element("section"), count = element("p");
    search.placeholder = "Historie durchsuchen …";
    search.setAttribute("aria-label","Historie durchsuchen");
    screen.append(element("p","Alle dokumentierten Vorgänge im Inventar, mindestens 180 Tage zurück. Bei Bearbeitungen steht der alte und der neue Wert dabei."),search,count,list);
    const fieldNames = {label:"Kennung",status:"Inventarstatus",place:"Standort oder Behälter",name:"Bezeichnung",maker:"Hersteller",model:"Modell",serial:"Seriennummer",department:"Fachbereich",condition:"Physischer Zustand",
      signal:"Signalart",meters:"Länge (m)",price:"Anschaffungspreis (€)",quantity:"Menge",minimum:"Mindestmenge",unit:"Mengeneinheit",notes:"Bemerkungen",profile:"Profilrevision",mode:"DMX-Modus"};
    const value = (field,entry) => entry==="" ? "–" : field==="status" ? localize(stateNames[entry] ?? entry) : String(entry);
    let rows = [], turn = 0;
    const load = async before => {
      const mine = ++turn;
      try {
        const answer = await send("history",{query:search.value,limit:200,...(before ? {before} : {})});
        if (mine!==turn || !list.isConnected) return;
        rows = before ? [...rows,...answer.rows] : answer.rows;
        count.textContent = `${rows.length} Vorgänge angezeigt`;
        list.replaceChildren(table(["Zeitpunkt","Zugang","Aktion","Bezug","Vorher und nachher","Grund"],rows.map(row=>[timestamp.format(new Date(row.at)),row.actor,auditNames[row.action]||row.action,
          row.subject,row.changes.map(({field,from,to})=>`${localize(fieldNames[field] ?? field)}: ${value(field,from)} → ${value(field,to)}`).join(" · "),row.reason])),
          ...(answer.more ? [button("Ältere anzeigen",()=>void load(rows.at(-1).seq))] : []));
      } catch (error) { if (list.isConnected) count.textContent = error.message; }
    };
    let typing = 0;
    search.addEventListener("input",()=>{ clearTimeout(typing); typing = setTimeout(()=>void load(),250); });
    void load();
  }

  function exportCsv() {
    const rows = snapshot.assets.map(item=>[item.id,kindNames[item.kind],item.label,item.inventory,item.data.name,item.data.maker,item.data.model,
      item.data.serial,item.data.department,stored(item.place)?.label,stateNames[item.status],item.data.meters,item.data.price]);
    const head = ["ID","Typ","Kennung","Inventarnummer","Bezeichnung","Hersteller","Modell","Seriennummer","Fachbereich","Ort","Status","Meter","Preis"];
    download("lichtregie-inventar.csv","\ufeff"+[head,...rows].map(row=>row.map(csv).join(";")).join("\r\n"),"text/csv;charset=utf-8");
  }

  return {
    open(options = {}) {
      if (options.page && Object.hasOwn(views,options.page)) page = options.page;
      openSubview = options.view;
      openAsset = options.assetId;
      openAssetDraft = options.assetDraft;
      if (!dialog.open) dialog.showModal();
      formArea.replaceChildren();
      alert.textContent = "Inventar wird geladen …";
      load();
    },
    getToken: () => access?.account ? token : "",
    userName: () => token && access?.account ? access.account.username : "",
    protocolRequest: (action,body) => send(action,body),
    inspectionPortalRequest: (action,body) => request("/inspection-portal",{action,body,token}),
    getSnapshot: () => send("snapshot"),
    getLabel: id => send("label",{id})
  };
}
