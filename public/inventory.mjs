const kindNames = {device:"Gerät", cable:"Kabel", location:"Standort", case:"Behälter", consumable:"Verbrauchsmaterial"};
const stateNames = {active:"Aktiv",storage:"Eingelagert",reserve:"Reserve",maintenance:"Wartung",repair:"In Reparatur",defective:"Defekt",loan:"Ausgeliehen",blocked:"Gesperrt",archived:"Archiviert"};
const auditNames = {create:"Angelegt",edit:"Bearbeitet",port:"Anschluss angelegt",connect:"Verbunden",disconnect:"Getrennt",assign:"Gerätezuordnung",category:"Kürzel registriert",plan:"Plan angelegt"};
const signals = ["DMX", "Strom", "Netzwerk", "Audio", "Video", "USB", "Sonstiges"];
const count = new Intl.NumberFormat("de-DE");
const money = new Intl.NumberFormat("de-DE", {style:"currency",currency:"EUR"});
const timestamp = new Intl.DateTimeFormat("de-DE", {dateStyle:"short", timeStyle:"short"});

function element(tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function button(label, click) {
  const node = element("button", label);
  node.type = "button";
  node.addEventListener("click", click);
  return node;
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

export function mountInventory(container, {request, getFixtures}) {
  const dialog = element("dialog");
  dialog.className = "iv-dialog";
  dialog.setAttribute("aria-label","Inventar und Infrastruktur");
  const tabs = group("iv-tabs");
  const screen = element("section");
  const alert = element("p");
  alert.setAttribute("role","status");
  const caption = element("h2","Inventar und Infrastruktur");
  const formArea = element("section");
  const close = button("Schließen", () => { token = ""; dialog.close(); });
  dialog.addEventListener("close", () => { token = ""; snapshot = null; formArea.replaceChildren(); });
  dialog.append(group("iv-title",caption,close), tabs, alert, screen, formArea);
  container.append(dialog);
  let snapshot = null;
  let token = "";
  let page = "assets";
  let installation = "active";
  let pending = false;
  let previousRequest;
  let query = "";
  let groupFilter = "";
  let statusFilter = "";

  const views = {assets:["Bestand",renderAssets], patch:["Patch-Zuordnung",renderPatch], cables:["Verkabelung",renderCables], audit:["Historie",renderAudit]};

  async function load() {
    try {
      snapshot = await request("/inventory",{action:"snapshot",token});
      if (dialog.open) {
        alert.textContent = "";
        render();
      }
    } catch (error) {
      alert.textContent = error.message;
      if (!snapshot) renderAccess();
    }
  }

  async function write(action, body, after) {
    if (pending) return;
    if (snapshot?.readOnly) {
      alert.textContent = "Dieser Inventarzugang ist auf Lesen beschränkt.";
      return;
    }
    pending = true;
    formArea.setAttribute("aria-busy","true");
    const key = JSON.stringify([action,body]);
    if (previousRequest?.key !== key) previousRequest = {key, id:crypto.randomUUID()};
    try {
      const answer = await request("/inventory",{action,body:{...body,request:previousRequest.id},token});
      previousRequest = undefined;
      formArea.replaceChildren();
      await load();
      alert.textContent = "Gespeichert.";
      after?.(answer);
    } catch (error) {
      alert.textContent = error.message;
    } finally {
      pending = false;
      formArea.removeAttribute("aria-busy");
    }
  }

  function renderAccess() {
    screen.replaceChildren();
    tabs.replaceChildren();
    const secret = input("password");
    secret.autocomplete = "off";
    form("Inventarzugang", [["token","Zugriffsschlüssel",secret]], async values => {
      token = values.token;
      secret.value = "";
      await load();
    }, "Öffnen");
  }

  function render() {
    tabs.replaceChildren(...Object.entries(views).map(([id,[label]]) => {
      const tab = button(label, () => { page = id; formArea.replaceChildren(); render(); });
      tab.setAttribute("aria-pressed", String(id === page));
      return tab;
    }));
    screen.replaceChildren();
    views[page][1]();
  }

  function form(title, fields, submit, verb = "Speichern") {
    const editor = element("form");
    const save = element("button",verb);
    save.type = "submit";
    editor.append(element("h3",title), group("iv-fields", ...fields.map(([,label,node])=>field(label,node))),
      group("iv-actions",save,button("Abbrechen", () => formArea.replaceChildren())));
    editor.addEventListener("submit", event => {
      event.preventDefault();
      submit(Object.fromEntries(fields.map(([key,,node]) => [key, node.type === "number" ? (node.value === "" ? null : node.valueAsNumber) : node.value])));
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
    screen.append(group("iv-actions",button("Neues Objekt",()=>editObject()),button("Kürzel hinzufügen",()=>newCategory()),
      button("Inventarcode öffnen",()=>form("Code scannen oder eingeben",[["value","QR-Code, ID oder Kennung",input("text")]],
        ({value}) => scan(value), "Suchen")),
      button("Inventar als CSV", exportCsv),
      button("Inventar als JSON",()=>download("lichtregie-inventar.json",JSON.stringify(snapshot,null,2),"application/json")),
      button("SQLite-Sicherung anlegen",()=>write("backup",{},result=>{alert.textContent="Sicherung gespeichert · " + result.file;}))),
      group("iv-fields",field("Bestand suchen",criterion),field("Objekttyp filtern",kind),field("Status filtern",state)),summary,items);
    const update = () => {
      query = criterion.value;
      groupFilter = kind.value;
      statusFilter = state.value;
      const rows = snapshot.assets.filter(item => (!groupFilter || groupFilter===item.kind) && (!statusFilter || statusFilter===item.status)
        && [item.label,item.inventory,item.data.name,item.data.maker,item.data.model,item.data.serial,item.data.department,item.id]
          .join(" ").toLocaleLowerCase("de").includes(query.trim().toLocaleLowerCase("de")));
      const cables = rows.filter(item=>item.kind==="cable");
      const meters = cables.map(item=>item.data.meters).filter(Number.isFinite);
      const prices = rows.map(item=>item.data.price).filter(Number.isFinite);
      summary.textContent = count.format(rows.length) + " Objekte · " + cables.length + " Kabel · " + count.format(meters.reduce((a,b)=>a+b,0))
        + " m erfasst · " + (prices.length ? money.format(prices.reduce((a,b)=>a+b,0)) : "kein Inventarwert erfasst");
      items.replaceChildren(rows.length ? table(["Kennung","Name","Standort","Status",""],rows.map(item =>
        [item.label + (item.inventory ? " · " + item.inventory : ""),item.data.name,assetName(stored(item.place)),stateNames[item.status],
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

  function editObject(item) {
    const kind = select(Object.entries(kindNames),item?.kind);
    const prefix = select([]);
    const currentData = item?.data || {};
    const amount = input("number",1);
    amount.min = "1";
    amount.max = "100";
    const meters = input("number",currentData.meters);
    meters.step = "any";
    const price = input("number",currentData.price);
    price.step = ".01";
    const refreshPrefixes = () => {
      const keys = snapshot.categories[kind.value].map(key=>[key,key]);
      const own = snapshot.customCategories.filter(entry=>entry.kind===kind.value).map(entry=>[entry.code,entry.code+" · "+entry.name]);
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
    const rigs = getFixtures();
    const references = [...new Set(rigs.filter(item=>item.profile).map(item=>JSON.stringify([item.profile,item.mode])))].map(item=>JSON.parse(item));
    const preset = select([["","Ohne bestätigtes Profil"],...references.map(parts=>[JSON.stringify(parts),parts.join(" · ")])],
      currentData.profile ? JSON.stringify([currentData.profile,currentData.mode]) : "");
    fields.push(["confirmed","Am Gerät geprüftes Profil und Modus", preset]);
    form(item ? "Objekt bearbeiten" : "Bestand erfassen", fields, values => {
      const {confirmed,...details} = values;
      const [profile,mode] = confirmed ? JSON.parse(confirmed) : ["",""];
      write(item ? "edit" : "create",{...details,id:item?.id,version:item?.version,profile,mode});
    });
  }

  function objectDetail(item) {
    const section = element("section");
    const heading = element("h3",assetName(item));
    const note = element("p",[
      item.inventory, "ID " + item.id, item.data.maker, item.data.model, item.data.serial,
      item.kind==="cable" && item.data.meters != null ? count.format(item.data.meters)+" m" : "",
      item.data.quantity != null ? "Bestand " + item.data.quantity + " " + (item.data.unit || "") : "",
      item.data.quantity != null && item.data.minimum != null && item.data.quantity < item.data.minimum ? "Mindestbestand unterschritten" : ""
    ].filter(Boolean).join(" · "));
    const contents = snapshot.assets.filter(asset=>asset.place===item.id);
    section.append(heading,note,element("p",item.data.notes||""),group("iv-actions",button("Bearbeiten",()=>editObject(item)),
      button("QR-Etikett",()=>labelPreview(item))));
    if (["device","cable"].includes(item.kind)) {
      section.append(button(item.kind==="cable" ? "Kabelende erfassen" : "Anschluss erfassen",()=>addPort(item)));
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
          const sheet = label.cloneNode(true);
          sheet.classList.add("iv-print-label");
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
      const compatible = assetList(item=>item.kind==="device" && item.data.profile===fixture.profile && item.data.mode===fixture.mode && ["storage","active","reserve"].includes(item.status));
      const change = button("Zuordnen",()=>form("Physisches Gerät – " + fixture.name,[
        ["asset","Kompatibles Inventargerät",select([["","Zuordnung lösen"],...compatible],link?.asset)],
        ["reason","Grund bei Wechsel oder Lösen",input("text")]
      ],values=>write("assign",{...values,logical:fixture.id,profile:fixture.profile,mode:fixture.mode})));
      return [fixture.name,fixture.address,fixture.profile ? fixture.profile + " · " + fixture.mode : "Manueller Patch",assetName(stored(link?.asset)),
        fixture.profile ? change : "Profilrevision erforderlich"];
    });
    if (rows.length) screen.append(table(["Logisches Gerät","Patch","Profil","Inventar",""],rows));
    else screen.append(element("p","Im aktuellen Patch sind keine Geräte erfasst."));
    const orphans = snapshot.links.filter(link=>link.installation==="active" && !fixtures.some(fixture=>fixture.id===link.logical));
    if (orphans.length) screen.append(element("h3","Zuordnungen zu früheren Patch-Geräten"),table(["Interne ID","Inventar",""],orphans.map(link=>[
      link.logical,assetName(stored(link.asset)),button("Lösen",()=>form("Alte Zuordnung lösen",[["reason","Grund",input("text")]],
        values=>write("assign",{...values,logical:link.logical,asset:""})))
    ])));
  }

  function renderCables() {
    const selector = select(snapshot.installations.map(item=>[item.key,item.title]),installation);
    selector.addEventListener("change",()=>{installation=selector.value;render();});
    screen.append(group("iv-actions",field("Installation",selector),button("Neue Planungsinstallation",()=>form("Planungsinstallation anlegen",
      [["title","Name",input("text")]],values=>write("plan",values,result=>{installation=result.key;render();}))),button("Kabel verbinden",newConnection)));
    const connections = snapshot.connections.filter(row=>row.installation===installation);
    const meters = connections.map(row=>stored(row.cable)?.data.meters).filter(Number.isFinite);
    screen.append(element("p",connections.length + " Verbindungen · " + count.format(meters.reduce((a,b)=>a+b,0)) + " m dokumentiert"));
    const ports = new Map(snapshot.ports.map(port=>[port.id,port]));
    if (connections.length) screen.append(table(["Kabel","Ende A → Anschluss","Ende B → Anschluss","Dokumentationsstatus",""],
      connections.map(row=>[assetName(stored(row.cable)),portName(ports.get(row.cable_a))+" → "+portName(ports.get(row.end_a)),
        portName(ports.get(row.cable_b))+" → "+portName(ports.get(row.end_b)),row.status==="planned"?"Geplant":"Manuell eingetragen",
        button("Trennen",()=>{if (window.confirm("Diese dokumentierte Verbindung entfernen?")) write("disconnect",{installation,cable:row.cable});})])));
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

  function renderAudit() {
    screen.append(element("p","Die letzten 100 dokumentierten Vorgänge."));
    screen.append(table(["Zeitpunkt","Zugang","Aktion","Bezug","Grund"],
      snapshot.audit.map(row=>[timestamp.format(new Date(row.at)),row.actor,auditNames[row.action]||row.action,
        row.body.result?.id||row.body.result?.logical||row.body.details?.name||"",row.body.details?.reason||""])));
  }

  function exportCsv() {
    const rows = snapshot.assets.map(item=>[item.id,kindNames[item.kind],item.label,item.inventory,item.data.name,item.data.maker,item.data.model,
      item.data.serial,item.data.department,stored(item.place)?.label,stateNames[item.status],item.data.meters,item.data.price]);
    const head = ["ID","Typ","Kennung","Inventarnummer","Bezeichnung","Hersteller","Modell","Seriennummer","Fachbereich","Ort","Status","Meter","Preis"];
    download("lichtregie-inventar.csv","\ufeff"+[head,...rows].map(row=>row.map(csv).join(";")).join("\r\n"),"text/csv;charset=utf-8");
  }

  return {open() {
    if (!dialog.open) dialog.showModal();
    formArea.replaceChildren();
    alert.textContent = "Inventar wird geladen …";
    load();
  }};
}
