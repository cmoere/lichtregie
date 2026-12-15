import {practicalSafety,safetyChapter as chapter} from "./safety-procedures.mjs";
import {attachIcon} from "./icons.mjs";
import {localize} from "./i18n.mjs";

const generalSafety=[
  chapter("planning","Verantwortung und Freigabe","Responsibility and authorisation",[
    "Vor Aufbau und Betrieb die Gefährdungsbeurteilung für den konkreten Veranstaltungsort aktualisieren. Zuständigkeiten für Aufsicht, Elektrik, Rigging, Brandschutz und Erste Hilfe eindeutig festlegen.",
    "Herstelleranleitungen, Sicherheitsdatenblätter, Prüfunterlagen und Auflagen des Veranstaltungsorts für alle verwendeten Geräte bereithalten. Prüffristen und Freigabegrenzen gelten für das jeweilige Gerät und den konkreten Einsatz.",
    "Vor Einlass einen beaufsichtigten Test durchführen. Funk- und Netzwerksignalausfall, Stromausfall, Wiederanlauf, ungültige Audiosignale, Übergabe an Handsteuerung und den örtlichen Notfallablauf einbeziehen.",
    "Bei beschädigten Geräten, unbekannten Kanalbelegungen, unklarer Elektroversorgung oder fehlender Freigabe den betroffenen Aufbau außer Betrieb halten."
  ],[
    "Update the risk assessment for the actual venue before installation and operation. Assign responsibility for supervision, electrical work, rigging, fire safety and first aid.",
    "Keep the manufacturer’s instructions, safety data sheets, inspection records and venue requirements available for every device. Inspection intervals and approved operating limits depend on the device and its use.",
    "Run a supervised test before admitting the audience. Cover wireless or network loss, power loss, restart, invalid audio signals, manual takeover and the venue’s emergency procedure.",
    "Keep the affected equipment out of service if it is damaged or its channel mapping, electrical supply or authorisation is uncertain."
  ]),
  chapter("light","Scheinwerfer, LED und Entladungslampen","Luminaires, LEDs and discharge lamps",[
    "Optische Gefährdung und Sichtlinien bewerten. Herstellerangaben zu photobiologischer Sicherheit, Mindestabständen und Einbaulage befolgen. Lichtaustritt und fokussierte Strahlen während Einrichtung und Proben aus dem Augenbereich halten.",
    "Gehäuse, Linsen, Filter, Halter und Lüfter vor dem Einsatz prüfen. Geräte mit fehlenden Abdeckungen, Rissen oder beschädigter Isolierung kennzeichnen und außer Betrieb nehmen.",
    "Lüftungsöffnungen freihalten. Die freigegebenen Abstände zu Vorhängen, Dekoration und brennbaren Flächen einhalten. Heiße Gehäuse abschirmen oder unzugänglich montieren und vor Lampen- oder Filterwechsel abkühlen lassen.",
    "Entladungs- und Halogenlampen nur nach Herstelleranleitung und durch geeignete Personen wechseln. Beim Öffnen des Geräts Energieversorgung trennen und die vorgesehenen Abkühl- und Entladezeiten abwarten."
  ],[
    "Assess optical hazards and sightlines. Follow the manufacturer’s photobiological safety, minimum distance and mounting instructions. Keep light apertures and focused beams away from eye level during setup and rehearsal.",
    "Inspect housings, lenses, filters, brackets and fans before use. Tag and withdraw units with missing covers, cracks or damaged insulation.",
    "Keep ventilation openings clear. Maintain approved clearances from drapes, decorations and combustible surfaces. Shield hot housings or mount them out of reach, and allow cooling before replacing lamps or filters.",
    "Only suitable personnel should replace discharge or halogen lamps in accordance with the manufacturer’s instructions. Isolate the supply before opening a unit and allow the specified cool-down and discharge periods."
  ]),
  chapter("rigging","Aufhängung und Arbeiten in der Höhe","Suspension and work at height",[
    "Abhängungen, Traversen, Befestigungspunkte und Stative für die tatsächlichen statischen und dynamischen Lasten prüfen und durch qualifiziertes Personal freigeben lassen.",
    "Nur geeignete tragende Verbindungsmittel und die erforderliche unabhängige Sekundärsicherung an den dafür vorgesehenen Punkten einsetzen. Montage und Prüfung nach der Herstellervorgabe und dem örtlichen Regelwerk dokumentieren.",
    "Arbeitsbereiche unter Aufbau und Demontage absperren. Geeignete Zugänge, Absturzschutz, Werkzeug- und Materialschutz festlegen. Geräte, Gewichte und Leitungsschlaufen gegen Umfallen oder Hängenbleiben sichern.",
    "Bei Wind, Niederschlag und Außenaufbauten die genehmigten Betriebsgrenzen des konkreten Aufbaus überwachen und eine Räumungs- beziehungsweise Stoppentscheidung vorbereiten."
  ],[
    "Have qualified personnel verify and approve suspension systems, trusses, attachment points and stands for the actual static and dynamic loads.",
    "Use suitable load-bearing fittings and the required independent secondary retention at designated points. Document installation and inspection under the manufacturer’s instructions and local rules.",
    "Exclude people from areas below assembly and dismantling. Provide suitable access, fall protection and arrangements for securing tools and materials. Secure equipment, ballast and cable loops against tipping or snagging.",
    "For outdoor work, monitor the approved operating limits for wind and precipitation, and plan when to stop or evacuate."
  ]),
  chapter("movement","Moving Heads, Scanner und mechanische Effekte","Moving heads, scanners and mechanical effects",[
    "Bewegungsraum, Quetsch- und Scherstellen, Bodenfreiheit und Zugänglichkeit prüfen. Den vollen Bewegungsbereich beim Referenzlauf, Reset und Wiederanlauf berücksichtigen.",
    "Leitungen mit Zugentlastung und ausreichender Bewegungsreserve führen. Gegenüber Personen, Bühnenbildern und baulichen Hindernissen den fachlich freigegebenen Bereich einhalten.",
    "DMX-Modus, Kalibrierung, mechanische Grenzen und Abschaltzustand vor der Nutzung abgleichen. Positionen und Automatik zunächst ohne Publikum testen.",
    "Verfahrwege von Motoren, Spiegelkugeln, Dekoration und anderen bewegten Lasten separat beurteilen. Für sicherheitsrelevante Maschinen nur die dafür vorgesehene Steuerung und Abschaltung einsetzen."
  ],[
    "Check the travel envelope, pinch and shear points, ground clearance and access. Include the full range of motion during homing, reset and restart.",
    "Provide cable strain relief and enough slack for movement. Respect the approved clearance from people, scenery and structural obstacles.",
    "Check the DMX mode, calibration, physical limits and shutdown state before use. Test positions and automatic movement before admitting the audience.",
    "Assess travel paths of motors, mirror balls, decorations and other moving loads separately. Use the specified control and shutdown systems for safety-related machinery."
  ]),
  chapter("electric","Elektrik, Verteilung und Außenbetrieb","Electrical supply, distribution and outdoor use",[
    "Verteilung, Leitungsschutz, Fehlerstromschutz, Erdung und Lastverteilung durch qualifiziertes Personal prüfen lassen. Anschlusswerte, Einschaltstrom, Durchschleifgrenzen und geeignete Leitungstypen berücksichtigen.",
    "Dimmerausgänge und Relais nur für dafür freigegebene Lasten verwenden. LED-Netzteile, USB-DMX-Adapter, Steuergeräte und Nebelmaschinen nur über passende, fachlich geprüfte Stromkreise versorgen.",
    "Leitungen vor mechanischer Beschädigung, Nässe und Stolperstellen schützen. Für Außenbereiche geeignete Geräte und Steckverbindungen einsetzen. Wasser und Kondensation auch am Aufstellort berücksichtigen.",
    "Beschädigte, überhitzte oder feuchte Elektrik spannungsfrei schalten und durch Fachpersonal prüfen lassen. Schutzorgane, Sicherung und Schutzleiter nicht umgehen."
  ],[
    "Have qualified personnel check distribution, overcurrent protection, residual-current protection, earthing and load distribution. Consider ratings, inrush current, daisy-chain limits and suitable cable types.",
    "Use dimmer outputs and relays only for approved loads. Supply LED power units, USB-DMX adapters, controllers and fog machines from suitable circuits inspected by qualified personnel.",
    "Protect cables from mechanical damage, moisture and trip hazards. Use equipment and connectors rated for outdoor locations, including moisture and condensation at the installation point.",
    "Isolate damaged, overheated or wet electrical equipment and have it checked by qualified personnel. Keep protective devices, fuses and protective earth in circuit."
  ]),
  chapter("fog","Nebel, Haze, Fazer und Bodennebel","Fog, haze, fazers and low-lying effects",[
    "Ausschließlich zur Maschine freigegebene Fluide verwenden. Sicherheitsdatenblatt, Betriebsanleitung und örtliche Anforderungen prüfen. Keine eigenen Mischungen verwenden und unverträgliche Fluide getrennt halten.",
    "Vor Einsatz Emission, Lüftung, Aufenthaltsdauer und besonders betroffene Personen beurteilen. Auftretende und Beschäftigte einbeziehen. Publikum über erwarteten Nebel informieren. Bei Reizung oder Atemproblemen den Effekt stoppen und den örtlichen Hilfeablauf anwenden.",
    "Sicht auf Ausgänge, Kennzeichnungen, Verkehrswege und Treppen sicherstellen. Nebeleinsatz mit Brandschutz, Objektverantwortlichen und Veranstaltungsleitung abstimmen. Brandmeldeanlagen nur nach den geltenden Abläufen durch autorisierte Verantwortliche behandeln.",
    "Heißen Austritt, Heizelemente und austretendes Fluid sichern. Für standsichere Positionierung, ausreichende Abstände, Lüftung und geeignete Auffangmaßnahmen sorgen. Rückstände auf Bühnen und Böden entfernen, bevor sie Rutschgefahr verursachen.",
    "Bei CO₂, Trockeneis oder inerten Gasen gilt eine separate fachliche Freigabe wegen möglicher Sauerstoffverdrängung, insbesondere in Gruben, Senken und engen Räumen. Austritt, Lagerung und Lüftung sind eigene Gefährdungen."
  ],[
    "Use only fluids approved for the machine. Check the safety data sheet, operating manual and local requirements. Avoid homemade mixtures and keep incompatible fluids separate.",
    "Assess emissions, ventilation, exposure time and vulnerable people before use. Consult performers and crew and inform the audience about planned fog. Stop the effect and follow the venue’s first-aid procedure if irritation or breathing difficulties occur.",
    "Keep exits, signs, circulation routes and stairs visible. Coordinate effects with fire safety, venue management and production management. Only authorised personnel may handle fire detection systems under the applicable procedures.",
    "Guard hot outlets, heating elements and leaking fluid. Provide stable positioning, clearances, ventilation and suitable containment. Clean residues from stages and floors before they become slip hazards.",
    "CO₂, dry ice and inert gases require separate specialist approval because they can displace oxygen, particularly in pits, low areas and confined spaces. Release, storage and ventilation present distinct hazards."
  ]),
  chapter("flash","Stroboskope und intensive Lichtwechsel","Strobes and intense light changes",[
    "Photosensibilität, Blendung, Orientierung und Fluchtwege bei der Gefährdungsbeurteilung berücksichtigen. Publikum rechtzeitig informieren und einen stroboskopfreien Ablauf bereithalten.",
    "Stroboskope, Blinder und intensive Effekte nur separat freigeben. Direkte Augenexposition und unkontrollierte Kombinationen mehrerer Geräte vermeiden. Bei einer Beschwerde oder einem Vorfall Effekt stoppen und den betrieblichen Notfallablauf anwenden."
  ],[
    "Include photosensitivity, glare, orientation and escape routes in the risk assessment. Inform the audience in advance and have a strobe-free running order available.",
    "Authorise strobes, blinders and intense effects separately. Avoid direct eye exposure and uncontrolled combinations of multiple units. Stop the effect and follow the venue’s emergency procedure after a complaint or incident."
  ]),
  chapter("special","Laser, Pyrotechnik, Schnee und Seifenblasen","Lasers, pyrotechnics, snow and bubbles",[
    "Laser und Pyrotechnik ausschließlich mit der erforderlichen fachlichen Qualifikation, Freigabe und geeigneten, unabhängigen Schutzmaßnahmen einsetzen. Gerätespezifische Auflagen, Anzeige- oder Genehmigungspflichten, Sicherheitsbereiche und Abschaltmöglichkeiten vorab klären.",
    "Schnee-, Schaum-, Konfetti- und Seifenblaseneffekte auf Rutschgefahr, Einatmung, Sichtbeeinträchtigung, Brandlast, elektrische Geräte und Reinigungsaufwand prüfen. Stoffe und Rückstände von Fluchtwegen, elektrischer Ausrüstung und heißen Leuchten fernhalten.",
    "Für mechanische, druckbeaufschlagte und heiße Spezialeffekte sind separate Arbeitsanweisungen sowie geeignete Schutz- und Abschaltmaßnahmen erforderlich. Sie gehören nicht in die automatische Musiksteuerung."
  ],[
    "Use lasers and pyrotechnics only with the required qualifications, authorisation and suitable independent safeguards. Establish device-specific requirements, filing or permit obligations, exclusion zones and shutdown methods beforehand.",
    "Assess snow, foam, confetti and bubble effects for slip risk, inhalation, reduced visibility, fire load, interaction with electrical equipment and cleanup. Keep material and residue away from escape routes, electrical gear and hot luminaires.",
    "Mechanical, pressurised and hot special effects require dedicated instructions, safeguards and shutdown arrangements. Keep them outside automatic music control."
  ]),
  chapter("control","DMX, Netzwerke, Timecode und AutoShow","DMX, networks, timecode and AutoShow",[
    "Je Gerät den tatsächlichen DMX-Modus, Startadresse und das richtige Universum prüfen. Auf DMX-Abschluss, geeignete Leitungen, Schirmung sowie die Regeln für getrennte Strom- und Datenwege achten.",
    "Pro DMX-Ziel eine eindeutige Signalquelle festlegen. Mischt ein Node Daten mehrerer Pulte, das konkrete Prioritäts- und Fallback-Verhalten vor Ort prüfen. Unerwartete Übernahme, Mehrfachsteuerung und Wiederanlauf gezielt testen.",
    "Vor AutoShow oder Zeitachse die freigegebenen Gruppen, Helligkeitsgrenzen und Bewegungsbereiche kontrollieren. Timecode-Bildrate, Drop-frame-Zählung, Startversatz und Verhalten bei Signalausfall und Sprüngen prüfen.",
    "Für LTC einen separaten Line-Eingang verwenden. LTC-Signale nicht auf die Publikumsbeschallung routen. Eine Aufsicht muss die Show jederzeit stoppen oder auf Handsteuerung übernehmen können."
  ],[
    "Verify the actual DMX mode, start address and universe for each fixture. Check termination, suitable cables, shielding and the applicable rules for separating power and data.",
    "Assign an unambiguous signal source to each DMX target. If a node merges multiple consoles, verify its actual priorities and fallback behaviour at the venue. Test unexpected takeover, multiple sources and restart.",
    "Before AutoShow or timeline operation, verify approved groups, intensity limits and movement bounds. Check timecode frame rate, drop-frame counting, start offset and behaviour on signal loss or jumps.",
    "Use a separate line input for LTC and keep LTC out of the audience PA. A supervisor must always be able to stop the show or take manual control."
  ]),
  chapter("emergency","Störung, Notfall und Sicherheitsbeleuchtung","Faults, emergencies and safety lighting",[
    "Not- und Sicherheitsbeleuchtung, Rettungszeichen, Brandmeldung sowie die vorgeschriebenen Abschalt- und Evakuierungssysteme müssen unabhängig von der Showsteuerung wirksam bleiben.",
    "Blackout der Show und der zusätzliche PGB-Notfallmodus ersetzen weder eine elektrische Abschaltung noch die vorgeschriebenen Sicherheitsfunktionen des Veranstaltungsorts.",
    "Bei einer akuten Gefahr den betroffenen Effekt stoppen, den Bereich sichern und den vorgesehenen Notfallablauf auslösen. Niemanden zur Suche nach einem Softwarefehler in einen gefährdeten Bereich schicken.",
    "Nach einer Störung nur nach Ursachenklärung, Sicht- und Funktionsprüfung sowie verantwortlicher Freigabe wieder starten. Fehler, Maßnahmen und verantwortliche Personen im Betrieb dokumentieren."
  ],[
    "Emergency lighting, exit signs, fire detection and required shutdown and evacuation systems must remain effective independently of show control.",
    "Show blackout and PGB Light’s local emergency mode do not replace electrical isolation or required venue safety systems.",
    "If there is immediate danger, stop the affected effect, secure the area and start the designated emergency procedure. Do not send anyone into a hazardous area to investigate a software problem.",
    "After a fault, restart only after finding the cause, carrying out visual and functional checks and obtaining authorisation. Document faults, actions and responsibilities."
  ])
];

export const safetyGroups=[
  {id:"planning",de:"Verantwortung und Vorbereitung",en:"Responsibility and preparation",topics:["planning","survey","receive","commissioning"]},
  {id:"equipment",de:"Scheinwerfer und Effekte",en:"Fixtures and effects",
    topics:["light","optics","heat","movement","flash","fog","fog-controls","fog-care","gas","laser","special"]},
  {id:"site",de:"Versorgung, Aufbau und Fluchtwege",en:"Supply, installation and escape routes",
    topics:["electric","rigging","stands","weather","fire","crowd"]},
  {id:"running",de:"Steuerung, Störung und Abbau",en:"Control, faults and dismantling",
    topics:["control","power-failure","handover","emergency","shutdown"]}
];

/** Symbol and matching app functions (navigation ids) for every chapter. */
export const safetyTopicMeta={
  immediate:{icon:"siren",links:["incident","fault","safety"]},
  planning:{icon:"clipboard",links:["events","accounts","checks"]},
  survey:{icon:"scan",links:["planning","checks","safety"]},
  receive:{icon:"eye",links:["inventory","maintenance","fault"]},
  commissioning:{icon:"listChecks",links:["checks","dmx-monitor","stage"]},
  light:{icon:"bulb",links:["library","maintenance"]},
  optics:{icon:"sun",links:["library","effects"]},
  heat:{icon:"thermometer",links:["planning","maintenance"]},
  movement:{icon:"move",links:["stage","patch","maintenance"]},
  flash:{icon:"flash",links:["effects","music","lightkey"]},
  fog:{icon:"fog",links:["inventory","maintenance"]},
  "fog-controls":{icon:"gauge",links:["effects","lightkey","checks"]},
  "fog-care":{icon:"flask",links:["maintenance","inventory"]},
  gas:{icon:"haze",links:["planning","inventory"]},
  laser:{icon:"laser",links:["library","accounts"]},
  special:{icon:"spark",links:["inventory","events"]},
  electric:{icon:"plugZap",links:["power","cables"]},
  rigging:{icon:"truss",links:["planning","maintenance"]},
  stands:{icon:"hardHat",links:["planning","stage"]},
  weather:{icon:"weather",links:["events","power"]},
  fire:{icon:"flame",links:["safety","planning"]},
  crowd:{icon:"users",links:["events","effects"]},
  control:{icon:"node",links:["interfaces","dmx-monitor","network"]},
  "power-failure":{icon:"powerOff",links:["power","incident","interfaces"]},
  handover:{icon:"handshake",links:["handover","protocols"]},
  emergency:{icon:"lifebuoy",links:["incident","safety","fault"]},
  shutdown:{icon:"checklist",links:["protocols","handover"]}
};
export const safetyGroupIcons={planning:"clipboard",equipment:"bulb",site:"plugZap",running:"activity"};
/** Functions offered above the chapters for quick access. */
export const safetyQuickLinks=["incident","fault","safety","checks","maintenance"];

const byId=new Map([...generalSafety,...practicalSafety].map(item=>[item.id,item]));
export const safetyGuide=["immediate",...safetyGroups.flatMap(group=>group.topics)].map(id=>byId.get(id));

export const safetySources=[
  ["DGUV · Veranstaltungs- und Produktionsstätten","https://www.dguv.de/"],
  ["BAuA · Technische Regeln zur Arbeitsschutzverordnung zu künstlicher optischer Strahlung","https://www.baua.de/DE/Angebote/Regelwerk/TROS/TROS.html"],
  ["OstrV · Arbeitsschutzverordnung zu künstlicher optischer Strahlung","https://www.gesetze-im-internet.de/ostrv/"],
  ["HSE · Event safety","https://www.hse.gov.uk/event-safety/"],
  ["HSE · Film, theatre and broadcasting","https://www.hse.gov.uk/entertainment/theatre-tv/index.htm"],
  ["HSE · Temporary demountable structures","https://www.hse.gov.uk/event-safety/temporary-demountable-structures.htm"],
  ["HSE · Electrical safety","https://www.hse.gov.uk/electricity/faq.htm"],
  ["Epilepsy Foundation · Photosensitivity","https://www.epilepsy.com/what-is-epilepsy/seizure-triggers/photosensitivity"]
];

const fixtureRules=[
  [/\b(spot|par|wash|beam|fresnel|profile|strip|led|dimmer|panel|scanner|moving|tungsten|halogen|rgb\w*)\b/i,["light","optics","heat"]],
  [/\b(moving|scanner|scan|pan|tilt|mirrorball|mechanical|motor)\b/i,["movement","rigging","power-failure"]],
  [/\b(fog|haze|hazer|fazer|smoke|nebel|nebelmaschine)\b/i,["fog","fog-controls","fog-care","fire"]],
  [/\b(co2|dry ice|trockeneis|low fog|bodennebel)\b/i,["fog","fog-controls","gas","fire"]],
  [/\b(strobe|blinder|flash)\b/i,["flash","crowd"]],
  [/\b(laser|uv|pyro)\b/i,["special","laser","optics"]],
  [/\b(confetti|bubble|foam|snow|schnee|seifenblasen)\b/i,["special","fog-care","fire"]],
  [/\b(dimmer|relay|switch|interface|distribution|power|strom)\b/i,["electric","power-failure"]],
  [/\b(emergency|exit|safety|notlicht|rettungszeichen)\b/i,["emergency","fire"]]
];

const fold=value=>String(value??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replaceAll("ß","ss");
export function deviceSafetyTopicIds(fixture) {
  const functions=fixture.definition?.modes?.flatMap(mode=>mode.channels?.flatMap(channel=>
    [channel.function,...(channel.ranges || []).map(range=>range.function)]) || []) || [];
  const text=fold([fixture.profile,fixture.definition?.type,...functions].filter(Boolean).join(" ").replaceAll(/[-_]/g," "));
  const matches=new Set(fixtureRules.filter(([pattern])=>pattern.test(text)).flatMap(([,topics])=>topics));
  if (!matches.size) {matches.add("light");matches.add("electric");}
  return safetyGuide.filter(item=>matches.has(item.id)).map(item=>item.id);
}

export function deviceSafetyTopics(fixture,language="de") {
  return deviceSafetyTopicIds(fixture).map(id=>language==="en"?byId.get(id).en:byId.get(id).de);
}

export function findSafetyTopics(query="",{language="de",group="all",topics=[]}={}) {
  const words=fold(query).trim().split(/\s+/).filter(Boolean);
  const allowed=safetyGroups.find(item=>item.id===group)?.topics;
  return safetyGuide.filter(item=>{
    if ((allowed && !allowed.includes(item.id)) || (topics.length && !topics.includes(item.id))) return false;
    const text=fold(language==="en"?[item.en,...item.english].join(" "):[item.de,...item.checks].join(" "));
    return words.every(word=>text.includes(word));
  });
}

export function mountSafetyGuide(host,{language="de",openLink,navigate,describe=()=>null}={}) {
  const english=language==="en";
  const set=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
  const word=text=>english?localize(text,"en"):text;
  /** Button that opens a function of the app, with its navigation symbol. */
  function jump(id,className="") {
    const item=describe(id);
    if (!item || !navigate) return null;
    const node=set("button",word(item.label));
    node.type="button";
    if (className) node.className=className;
    node.addEventListener("click",()=>navigate(id));
    return attachIcon(node,item.icon);
  }
  host.dataset.localized="native";
  const intro=set("p",english?
    "Use this guide alongside the venue’s risk assessment, the manufacturer’s instructions and local regulations. Arrange qualified review for the actual installation.":
    "Diesen Leitfaden zusammen mit der Gefährdungsbeurteilung des Veranstaltungsorts, den Herstellerunterlagen und den örtlichen Vorschriften verwenden. Den konkreten Einsatz fachkundig prüfen lassen.");
  let opened=new Set(["immediate"]);
  let topics=[];
  const tools=set("div","");
  tools.className="pgb-safety-filters";
  const search=set("input","");
  search.type="search";
  search.placeholder=english?"Search chapters and checks":"Kapitel und Prüfpunkte durchsuchen";
  search.setAttribute("aria-label",search.placeholder);
  const group=set("select","");
  group.setAttribute("aria-label",english?"Safety area":"Sicherheitsbereich");
  group.add(new Option(english?"All safety areas":"Alle Sicherheitsbereiche","all"));
  for (const item of safetyGroups) group.add(new Option(english?item.en:item.de,item.id));
  const showAll=set("button",english?"Show all chapters":"Alle Kapitel anzeigen");
  showAll.type="button";
  const status=set("p","");
  status.className="lp-caption";
  status.setAttribute("role","status");
  const list=set("div","");
  tools.append(search,group,showAll);
  const quick=set("nav","");
  quick.className="pgb-safety-quick";
  quick.setAttribute("aria-label",english?"Safety functions":"Sicherheitsfunktionen");
  for (const id of safetyQuickLinks) {
    const node=jump(id,id==="incident"?"pgb-safety-danger":"");
    if (node) quick.append(node);
  }
  host.append(intro);
  if (quick.childElementCount) host.append(quick);
  host.append(tools,status,list);
  function detail(item) {
    const section=set("details","");
    section.dataset.safetyTopic=item.id;
    section.open=opened.has(item.id) || Boolean(search.value.trim());
    if (item.id==="immediate") section.className="pgb-safety-urgent";
    const checks=set("ul","");
    for (const point of english?item.english:item.checks) checks.append(set("li",point));
    const summary=set("summary","");
    const title=set("span",english?item.en:item.de);
    summary.append(attachIcon(set("span",""),safetyTopicMeta[item.id]?.icon) ,title);
    summary.firstChild.className="pgb-safety-icon";
    summary.append(set("small",english?`${checks.childElementCount} points`:`${checks.childElementCount} Punkte`));
    section.append(summary,checks);
    const related=(safetyTopicMeta[item.id]?.links ?? []).map(id=>jump(id)).filter(Boolean);
    if (related.length) {
      const box=set("div","");
      box.className="pgb-safety-links";
      box.append(set("span",english?"In PGB Light:":"In PGB Light:"),...related);
      section.append(box);
    }
    section.addEventListener("toggle",()=>{
      if (!section.isConnected || search.value.trim()) return;
      if (section.open) opened.add(item.id);
      else opened.delete(item.id);
    });
    return section;
  }
  function render() {
    const found=findSafetyTopics(search.value,{language,group:group.value,topics});
    list.replaceChildren();
    const urgent=found.find(item=>item.id==="immediate");
    if (urgent) list.append(detail(urgent));
    for (const area of safetyGroups) {
      const items=found.filter(item=>area.topics.includes(item.id));
      if (!items.length) continue;
      const section=set("section","");
      section.className="pgb-safety-group";
      const heading=set("h3","");
      heading.append(attachIcon(set("span",""),safetyGroupIcons[area.id]),set("span",english?area.en:area.de),set("small",String(items.length)));
      heading.firstChild.className="pgb-safety-icon";
      section.append(heading,...items.map(detail));
      list.append(section);
    }
    showAll.hidden=!topics.length && !search.value && group.value==="all";
    if (topics.length) status.textContent=english?`Fixture-related chapters: ${found.length}`:`Gerätebezogene Kapitel: ${found.length}`;
    else status.textContent=english?`Chapters shown: ${found.length}`:`Angezeigte Kapitel: ${found.length}`;
    if (!found.length) list.append(set("p",english?"No matching safety chapters.":"Keine passenden Sicherheitskapitel gefunden."));
  }
  function showTopics(ids=[]) {
    topics=ids.filter(id=>byId.has(id));
    search.value="";
    group.value="all";
    opened=new Set(topics.length?topics:["immediate"]);
    render();
  }
  search.addEventListener("input",render);
  group.addEventListener("change",()=>{topics=[];render();});
  showAll.addEventListener("click",()=>showTopics());
  render();
  const refs=set("ul","");
  for (const [name,url] of safetySources) {
    const link=set("a",name);link.href=url;link.target="_blank";link.rel="noopener noreferrer";
    attachIcon(link,"external");
    if (openLink) link.addEventListener("click",event=>{event.preventDefault();openLink(url);});
    const item=set("li","");item.append(link);refs.append(item);
  }
  host.append(set("h3",english?"Further guidance":"Weiterführende Quellen"),refs);
  return {showTopics};
}
