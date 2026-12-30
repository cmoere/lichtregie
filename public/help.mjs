import {localize,uiLanguage} from "./i18n.mjs";
import {attachIcon} from "./icons.mjs";
import {mountHandbook} from "./handbuch/handbook.mjs";

/* Help in PGB Light: step-by-step guides. Steps can carry a live check (done / not yet) and
   buttons that lead straight to the right place in the app. */

export const helpTopics = [
  {
    id: "streamdeck-connect",
    icon: "streamdeck",
    title: "Stream Deck verbinden",
    intro: "So schließt du ein Elgato Stream Deck an PGB Light an. PGB Light steuert das Gerät direkt über USB – die Elgato-Software wird dafür nicht gebraucht und muss beendet sein. Dauer: etwa 5 Minuten.",
    steps: [
      {title: "Elgato-Software beenden", icon: "close",
        text: "Die Elgato-Software belegt das Stream Deck. Solange sie läuft, kann PGB Light das Gerät nicht öffnen.",
        details: [
          "Windows: Unten rechts in der Taskleiste auf den kleinen Pfeil ^ klicken. Mit der rechten Maustaste auf das Stream-Deck-Symbol klicken und „Beenden“ wählen.",
          "Mac: Oben rechts in der Menüleiste auf das Stream-Deck-Symbol klicken und „Beenden“ wählen.",
          "Damit sie nicht beim nächsten Rechnerstart wieder läuft: in den Einstellungen der Elgato-Software den automatischen Start ausschalten."
        ]},
      {title: "Stream Deck einstecken", icon: "plug",
        text: "Das Stream Deck mit dem mitgelieferten Kabel anschließen – am besten direkt am Rechner, nicht über einen USB-Hub ohne eigenes Netzteil.",
        details: ["War das Gerät schon eingesteckt, kurz ausstecken und wieder einstecken, nachdem die Elgato-Software beendet ist."]},
      {title: "Stream-Deck-Seite öffnen", icon: "streamdeck", check: "connected",
        text: "In der oberen Menüleiste der Profi-Ansicht unter „Werkzeuge“ auf „Stream Deck“ klicken. PGB Light verbindet sich von selbst. Oben erscheinen Modellname und Verbindungsstatus.",
        details: ["Steht dort „Kein Stream Deck verbunden“, auf „Stream Deck verbinden“ klicken."],
        actions: [["Stream-Deck-Seite öffnen", "streamdeck", "streamdeck"]]},
      {title: "Tasten belegen", icon: "spark", check: "assigned",
        text: "Auf „Vorschlag laden“ klicken. PGB Light belegt das Deck passend zum Modell: GO, Zurück, Licht aus, Master − und +, deine Cues und unten rechts die Notfalltaste. Weitere Cues liegen auf den nächsten Seiten.",
        details: ["Eine einzelne Taste änderst du, indem du sie in der Vorschau anklickst und rechts eine Aktion, ein Ziel und auf Wunsch Beschriftung und Farbe wählst.", "Die Belegung wird im Projekt gespeichert."],
        actions: [["Stream-Deck-Seite öffnen", "streamdeck", "streamdeck"]]},
      {title: "Bedienung freigeben", icon: "check", check: "armed",
        text: "Oben auf der Stream-Deck-Seite den Haken „Bedienung am Stream Deck freigeben“ setzen. Erst danach reagieren Cues, GO, Master und Licht aus auf das Gerät.",
        details: ["Die Freigabe gilt nur für diesen Rechner und bleibt nach einem Neustart erhalten.", "Die Notfalltaste funktioniert auch ohne Freigabe."],
        actions: [["Stream-Deck-Seite öffnen", "streamdeck", "streamdeck"]]},
      {title: "DMX-Ausgabe läuft von selbst", icon: "play", check: "output",
        text: "Interface anstecken. Das Licht folgt danach dem Pult. Unten links steht, ob DMX läuft.",
        actions: [["DMX-Ausgabe einrichten", "interfaces", "plug"]]},
      {title: "Ausprobieren", icon: "bulb",
        text: "Eine Cue-Taste drücken: Sie leuchtet in ihrer Farbe, solange der Cue aktiv ist. GO zeigt den Namen des nächsten Cues. Die Notfalltaste muss 2 Sekunden gehalten werden – ein Ring zeigt den Fortschritt.",
        details: ["Den Notfallmodus beendest du nur in PGB Light unter „Sicherheit → Notfallmodus“, mit Bestätigung."]}
    ],
    problems: [
      ["„Kein Stream Deck gefunden“ oder „konnte nicht geöffnet werden“",
        "Meist läuft die Elgato-Software noch im Hintergrund. Windows: Task-Manager öffnen (Strg + Umschalt + Esc) und „Stream Deck“ beenden. Mac: Aktivitätsanzeige öffnen und „Stream Deck“ beenden. Danach das Gerät aus- und wieder einstecken."],
      ["Auf den Tasten ist ein Schloss",
        "Die Bedienung ist nicht freigegeben, die DMX-Ausgabe läuft nicht, der Notfallmodus ist aktiv oder das Lichtpult ist gesperrt. Eine Meldung am unteren Rand nennt den Grund, sobald du eine Taste drückst."],
      ["Die Verbindung bricht ab",
        "Anderes Kabel oder anderen USB-Anschluss probieren, möglichst direkt am Rechner. Nach dem Wiedereinstecken verbindet sich PGB Light von selbst."],
      ["Cues reagieren, aber die Bühne nicht",
        "Prüfe unten links, ob ein DMX-Interface erkannt wird. Ohne Interface laufen Cues nur in der Vorschau. Steht dort „DMX ausgeschaltet“, klicke darauf und schalte die Ausgabe wieder ein."],
      ["Ich möchte das Stream Deck wieder mit der Elgato-Software nutzen",
        "Auf der Stream-Deck-Seite „Trennen“ klicken oder PGB Light schließen und dann die Elgato-Software starten."]
    ],
    related: [["Stream-Deck-Seite öffnen", "streamdeck", "streamdeck"], ["Sicherheitsleitfaden", "safety-guide", "shield"]]
  },
  {
    id: "streamdeck-keys",
    icon: "palette",
    title: "Stream-Deck-Tasten belegen",
    intro: "Jede Taste lässt sich frei belegen. Die Vorschau auf der Stream-Deck-Seite zeigt die Tasten genau so, wie sie am Gerät aussehen.",
    steps: [
      {title: "Taste auswählen", icon: "streamdeck", text: "Auf der Stream-Deck-Seite eine Taste in der Vorschau anklicken. Rechts erscheint „Taste 1“, „Taste 2“ usw."},
      {title: "Aktion wählen", icon: "list", text: "Unter „Aktion“ festlegen, was die Taste tut: Cue, Preset, Live-Seite, GO, Zurück, Licht aus, Master, DMX, Tap, Notfall oder Seitenwechsel."},
      {title: "Ziel wählen", icon: "play", text: "Bei Cues, Presets und Live-Seiten unter „Ziel“ den Eintrag auswählen."},
      {title: "Beschriftung und Farbe", icon: "edit", text: "Optional. Ohne eigene Angabe übernimmt die Taste Namen und Farbe des Cues."},
      {title: "Weitere Seiten", icon: "plus", text: "„Seite hinzufügen“ legt eine neue Seite an. Belege zwei Tasten mit „Stream-Deck-Seite weiter“ und „zurück“, um am Gerät zu blättern."}
    ],
    problems: [["Die Taste bleibt leer", "Gibt es das Ziel noch? Wurde ein Cue gelöscht, zeigt die Taste „fehlt“. Neues Ziel auswählen."]],
    related: [["Stream-Deck-Seite öffnen", "streamdeck", "streamdeck"]]
  },
  {
    id: "builtin-ai",
    icon: "bot",
    title: "Eingebaute KI einrichten",
    intro: "PGB Light bringt eine eigene KI mit. Sie läuft auf diesem Computer – kostenlos, ohne Konto, ohne Internet und ohne zusätzliche Installation. Nur das Sprachmodell wird einmalig geladen.",
    steps: [
      {title: "LUMI-Leistungsstufen", icon: "download", text: "Unter Einstellungen → KI prüft PGB Light RAM, logische Prozessoren und freien Speicher. LUMI Basic (4B) ist voreingestellt. Standard (8B) wird ab etwa 16 GiB RAM und sechs logischen Prozessoren empfohlen, Pro (14B) ab etwa 24 GiB und acht. Wähle eine Stufe und lade das Modell bei Bedarf separat herunter. Vorhandene Modelle bleiben erhalten.",
        actions: [["Einstellungen öffnen", "settings", "settings"]]},
      {title: "Geräteprofil aus Handbuch", icon: "file", text: "Gerätebibliothek → „Mit KI erstellen“: Handbuch-PDF, Foto oder Screenshot der DMX-Tabelle hinzufügen und „Mit KI auswerten“ klicken. Jeder Wert braucht einen Beleg im Dokument; den Entwurf trotzdem mit dem Handbuch vergleichen."},
      {title: "Fragen stellen", icon: "bot", text: "LUMI (Roboter-Symbol oben rechts) beantwortet Fragen zum Projekt, hilft bei Fehlern und bereitet Änderungen vor. Mit der Büroklammer fügst du Anleitungen, Bilder und Textdateien hinzu. Solange er arbeitet, beendest du ihn mit dem Knopf neben dem Textfeld."},
      {title: "Aus Feedback lernen", icon: "thumbUp", text: "Unter jeder Antwort kannst du sie kopieren, neu generieren oder mit Daumen hoch und runter bewerten. Korrekturen und gute Antworten helfen bei ähnlichen Fragen, nach der Anmeldung im ganzen Team. Ansehen, löschen und abschalten: Einstellungen → KI."}
    ],
    problems: [
      ["Der Download bricht ab", "Internetverbindung prüfen. PGB Light versucht es nach einigen Minuten selbst erneut und setzt den Download fort; der Haken „Automatisch herunterladen“ muss gesetzt sein."],
      ["Die KI ist sehr langsam", "Die KI braucht viel Rechenleistung. Auf älteren PCs dauert eine Profilanalyse einige Minuten. Andere Programme schließen; bei laufender DMX-Ausgabe pausiert die Analyse."],
      ["Gescanntes PDF ohne Text", "Die betreffende Seite als Foto oder Screenshot hinzufügen – PGB Light erkennt den Text darin."]
    ],
    related: [["Einstellungen öffnen", "settings", "settings"]]
  },
  {
    id: "app-lock",
    icon: "lock",
    title: "PGB Light sperren",
    intro: "Wie bei Lightkey lässt sich PGB Light mit einem eigenen Passwort sperren – zum Beispiel, damit im Gottesdienst niemand versehentlich den Patch ändert.",
    steps: [
      {title: "Passwort festlegen", icon: "settings", check: "lockConfigured",
        text: "In den Einstellungen unter „Sperre mit Passwort“ ein Passwort mit mindestens 4 Zeichen eingeben und wiederholen.",
        details: ["Das Passwort wird nur als Hash auf diesem Rechner gespeichert."], actions: [["Einstellungen öffnen", "settings", "settings"]]},
      {title: "Art der Sperre wählen", icon: "lock",
        text: "„Nur Live-Bedienung erlauben“ lässt Live, Notfallmodus, Hilfe und das Stream Deck bedienbar. „Alles sperren“ zeigt einen Sperrbildschirm.",
        details: ["„Beim Start gesperrt öffnen“ sperrt PGB Light bei jedem Start."]},
      {title: "Sperren", icon: "lock", text: "Auf das Schloss oben rechts klicken oder in der Befehlssuche „PGB Light sperren“ wählen."},
      {title: "Entsperren", icon: "unlock", text: "Im Sperrbildschirm oder über „Entsperren“ in der Leiste oben das Passwort eingeben. Nach drei Fehlversuchen wird die Eingabe zunehmend verzögert."}
    ],
    problems: [
      ["Passwort vergessen", "Auf „Passwort vergessen?“ klicken und mit dem Konto eines Inventar-Administrators anmelden. Die Sperre wird aufgehoben; danach ein neues Passwort festlegen."],
      ["Notfall während der Sperre", "„Notfall: DMX-Signal halten“ auf dem Sperrbildschirm und die Notfalltaste am Stream Deck funktionieren immer."]
    ],
    related: [["Einstellungen öffnen", "settings", "settings"]]
  },
  {
    id: "web-addresses",
    icon: "cloud",
    title: "Webseiten und Adressen",
    intro: "Alle Webseiten von PGB Light laufen über HTTPS unter einer festen Adresse – ohne IP-Adressen und ohne fremde Anbieter.",
    steps: [
      {title: "Startseite", icon: "dashboard", text: "https://cmoere.github.io/lichtregie/ – Übersicht mit allen Links."},
      {title: "Online-Szenenplan", icon: "list", text: "https://cmoere.github.io/lichtregie/szenenplan/ – mit dem Konto aus dem Synchronisationszentrum anmelden. In PGB Light holt „Online-Plan übernehmen“ (Einstellungen) die Szenen ab.",
        actions: [["Synchronisationszentrum", "cloud", "cloud"]]},
      {title: "Prüfprotokoll am Handy", icon: "clipboard", check: "cloud",
        text: "https://cmoere.github.io/lichtregie/pruefung/ – öffnet sich über den Prüf-Link oder QR-Code aus PGB Light. Das Protokoll läuft über die Cloud der Gemeinde zum Lichtregie-Rechner; dafür muss PGB Light im Synchronisationszentrum angemeldet sein.",
        actions: [["Protokolle", "protocols", "file"]]},
      {title: "Download und Updates", icon: "download", text: "https://cmoere.github.io/lichtregie/download/ – Installationsdateien für Windows und macOS mit Installationshilfe. PGB Light sucht außerdem selbst nach Updates."},
      {title: "Anleitungen", icon: "book", text: "https://cmoere.github.io/lichtregie/anleitungen/ – alle Anleitungen zum Lesen und als PDF zum Herunterladen."}
    ],
    problems: [["Die Prüfseite meldet „Keine Verbindung“", "Das Handy braucht Internet. Prüfe WLAN oder mobile Daten und lade die Seite neu."],
      ["„Der Prüf-Link ist ungültig“", "Der Link ist abgelaufen (nach 2 Stunden), wurde widerrufen oder PGB Light war beim Erstellen nicht im Synchronisationszentrum angemeldet. Neuen Link erstellen."]],
    related: [["Synchronisationszentrum", "cloud", "cloud"]]
  },
  {
    id: "lightkey-import",
    icon: "bulb",
    title: "Lightkey-Projekt übernehmen",
    intro: "PGB Light liest Projekte aus Lightkey (.lightkeyproj) und übernimmt Geräte, Presets, Sequenzen, Cues und Live-Seiten.",
    steps: [
      {title: "Lichtpult öffnen", icon: "play", text: "In der oberen Menüleiste auf „Live“ klicken.", actions: [["Lichtpult öffnen", "live", "play"]]},
      {title: "Projekt importieren", icon: "upload", text: "Oben rechts „Ansicht und Optionen → Lightkey-Projekt importieren“ wählen und die .lightkeyproj-Datei auswählen. Die Abfrage mit der Zahl der Geräte, Presets und Cues bestätigen."},
      {title: "Importbericht lesen", icon: "file", text: "Der Bericht zeigt, was übernommen, angenähert oder nur gespeichert wurde. Du findest ihn später unter „Ansicht und Optionen → Importbericht“."},
      {title: "Ausrichtung prüfen", icon: "move", text: "Moving Heads in der Design-Ansicht unter „Position → Montage“ auf stehend oder hängend stellen und an der Anlage prüfen."},
      {title: "Auf die Anlage geben", icon: "plug", text: "DMX-Interface anstecken. Die Ausgabe startet von selbst."}
    ],
    problems: [["Adressen überschneiden sich", "PGB Light legt neue Geräte dann auf Wunsch in freie virtuelle Universen. Prüfe danach den Patch."]],
    related: [["Lichtpult öffnen", "live", "play"], ["Patch", "patch", "patch"]]
  },
  {
    id: "room-control",
    icon: "manage",
    title: "Room Control: Licht mit dem iPad",
    intro: "So schaltet ein fest montiertes iPad das Saallicht, ohne dass dieser Computer läuft. Ein kleiner Server (Raspberry Pi oder Mini-PC) sendet dafür selbst DMX an das Gateway. Einmal einrichten dauert etwa eine Stunde.",
    steps: [
      {title: "Server installieren", icon: "download",
        text: "Der Server ist ein eigenes Programm für Raspberry Pi oder Linux. Die Anleitung mit allen Befehlen steht auf der Webseite unter „Anleitungen → Room Control“.",
        details: ["Am Ende zeigt die Installation die Adresse der Verwaltung und einen Einrichtungscode."]},
      {title: "Verwaltung einrichten", icon: "settings",
        text: "Öffne https://licht.local/admin, lege den ersten Administrator an und trage unter „Räume und Geräte → DMX-Universen“ die IP-Adresse des DMX-Gateways ein.",
        details: ["Protokoll, IP-Adresse und Universum müssen genauso sein wie hier unter „DMX-Ausgabe“. Nur dann kann die Steuerung sauber übergeben werden."]},
      {title: "PGB Light verbinden", icon: "plug",
        text: "Öffne hier „Room Control“, wähle den gefundenen Server und gib den Code aus der Verwaltung ein (iPads → PGB Light verbinden). Danach kannst du Szenen und Geräte übertragen.",
        actions: [["Room Control öffnen", "room-control", "manage"]]},
      {title: "iPad verbinden", icon: "qr",
        text: "Lege das iPad in der Verwaltung an und scanne mit seiner Kamera den QR-Code. Die Seite erklärt das Zertifikat Schritt für Schritt. Danach öffnest du pgbielefeld.neocities.org/licht?setup=1 und gibst den Code ein."},
      {title: "Bei einer Veranstaltung übernehmen", icon: "faders",
        text: "Klicke auf „Steuerung übernehmen“. Das Licht bleibt, wie es ist, bis du am Pult etwas einschaltest. Am Ende klickst du auf „Steuerung zurückgeben“ oder beendest PGB Light.",
        details: ["Fällt dieser Computer aus, hält der Raumserver nach wenigen Sekunden das letzte Bild. Was dann passiert, stellst du in der Verwaltung ein."],
        actions: [["Room Control öffnen", "room-control", "manage"]]}
    ],
    problems: [
      ["Der Server wird nicht gefunden",
        "Gib die Adresse von Hand ein (licht.local oder die IP-Adresse). Auf dem Mac muss PGB Light unter „Systemeinstellungen → Datenschutz und Sicherheit → Lokales Netzwerk“ erlaubt sein."],
      ["„Keiner deiner DMX-Ausgänge gehört zur Raumsteuerung“",
        "Das Projekt sendet an ein anderes Universum, eine andere IP-Adresse oder mit einem anderen Protokoll als der Raumserver. Gleiche beide unter „DMX-Ausgabe“ und in der Verwaltung an."],
      ["Das Licht flackert",
        "Dann senden zwei Geräte gleichzeitig. Beende andere Lichtprogramme oder übergib in der Verwaltung von Hand."]
    ],
    related: [["Room Control öffnen", "room-control", "manage"], ["DMX-Ausgabe einrichten", "interfaces", "plug"]]
  }
];

export function mountHelp(host, {navigate, checks = () => ({})}) {
  let current = helpTopics[0].id;
  const el = (tag, text = "", className = "") => {
    const node = document.createElement(tag);
    if (text) node.textContent = localize(text);
    if (className) node.className = className;
    return node;
  };
  const jump = ([label, target, icon]) => {
    const node = el("button", label, "help-jump");
    node.type = "button";
    node.addEventListener("click", () => navigate(target));
    return attachIcon(node, icon);
  };
  const tabs = el("div", "", "help-navigation");
  tabs.setAttribute("role","group");
  tabs.setAttribute("aria-label",localize("Hilfe"));
  const overviewButton = el("button","Handbuch");
  const guidesButton = el("button","Geführte Anleitungen");
  overviewButton.type = guidesButton.type = "button";
  tabs.append(overviewButton,guidesButton);
  const bookHost = el("div");
  const guideHost = el("div");
  host.replaceChildren(tabs,bookHost,guideHost);
  const handbook = mountHandbook(bookHost,{language:uiLanguage});

  function showGuides(show) {
    bookHost.hidden = show;
    guideHost.hidden = !show;
    overviewButton.setAttribute("aria-pressed",String(!show));
    guidesButton.setAttribute("aria-pressed",String(show));
    if (show) render();
  }
  overviewButton.addEventListener("click",()=>showGuides(false));
  guidesButton.addEventListener("click",()=>showGuides(true));

  function render() {
    const topic = helpTopics.find(item => item.id === current) ?? helpTopics[0];
    const state = checks();
    const layout = el("div", "", "help-layout");
    const list = el("nav", "", "help-topics");
    list.setAttribute("aria-label", localize("Anleitungen"));
    for (const item of helpTopics) {
      const node = el("button", item.title);
      node.type = "button";
      node.setAttribute("aria-current", String(item.id === topic.id));
      attachIcon(node, item.icon);
      node.addEventListener("click", () => { current = item.id; render(); host.scrollIntoView?.({block: "start"}); });
      list.append(node);
    }
    const article = el("article", "", "help-article");
    const head = el("header");
    const symbol = el("span", "", "help-symbol");
    attachIcon(symbol, topic.icon);
    head.append(symbol, el("h3", topic.title));
    article.append(head, el("p", topic.intro, "help-intro"));
    const steps = el("ol", "", "help-steps");
    topic.steps.forEach((step, index) => {
      const li = el("li", "", "help-step");
      if (step.check) li.dataset.check = step.check;
      const number = el("span", String(index + 1), "help-number");
      const body = el("div", "", "help-step-body");
      const title = el("h4", step.title);
      if (step.check) title.append(el("small", "", "help-state"));
      body.append(title, el("p", step.text));
      if (step.details?.length) {
        const details = el("ul", "", "help-details");
        for (const line of step.details) details.append(el("li", line));
        body.append(details);
      }
      if (step.actions?.length) {
        const actions = el("div", "", "help-actions");
        actions.append(...step.actions.map(jump));
        body.append(actions);
      }
      li.append(number, body);
      steps.append(li);
    });
    article.append(el("h4", "Schritt für Schritt", "help-heading"), steps);
    if (topic.problems?.length) {
      article.append(el("h4", "Wenn es nicht klappt", "help-heading"));
      for (const [question, answer] of topic.problems) {
        const item = el("details", "", "help-problem");
        item.append(el("summary", question), el("p", answer));
        article.append(item);
      }
    }
    if (topic.related?.length) {
      const related = el("div", "", "help-actions help-related");
      related.append(el("span", "Weiter zu:"), ...topic.related.map(jump));
      article.append(related);
    }
    layout.append(list, article);
    guideHost.replaceChildren(layout);
    updateChecks(state);
  }

  /** Updates the done/open marks without redrawing (open problem answers stay open). */
  function updateChecks(state = checks()) {
    for (const li of guideHost.querySelectorAll(".help-step[data-check]")) {
      const done = state[li.dataset.check] === true;
      if (li.dataset.done === String(done)) continue;
      li.dataset.done = String(done);
      const badge = li.querySelector(".help-state");
      badge.textContent = localize(done ? "Erledigt" : "Noch offen");
      badge.classList.toggle("help-done", done);
      const number = li.querySelector(".help-number");
      number.replaceChildren(document.createTextNode(String([...li.parentElement.children].indexOf(li) + 1)));
      if (done) { number.textContent = ""; attachIcon(number, "check"); }
    }
  }

  showGuides(false);
  return {
    refresh: () => {if (!guideHost.hidden) render();},
    updateChecks: () => updateChecks(),
    open(id) {
      if (helpTopics.some(item=>item.id===id)) {
        current = id;
        showGuides(true);
      } else {
        showGuides(false);
        if (handbook.has(id)) handbook.open(id);
      }
    }
  };
}
