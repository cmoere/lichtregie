# PGB Light

## Handbuch und Hilfe

Unter **Hilfe → Handbuch** findest du die durchsuchbare Anleitung zu den Arbeitsbereichen. Sie ist in der App offline verfügbar und folgt der gewählten Sprache Deutsch oder Englisch. **F1** springt zum passenden Kapitel, wenn die Taste im Tastaturprofil frei ist. Bildschirmfotos lassen sich anklicken und vergrößern. Unter **Geführte Anleitungen** gibt es Aufgaben mit direkten Sprüngen und Statusprüfungen, etwa zum Verbinden eines Stream Decks.

Das [bebilderte Handbuch auf der Website](https://cmoere.github.io/lichtregie/handbuch/) ist ohne Anmeldung verfügbar. Das mobile Prüfportal verlinkt auf das Kapitel zum Erfassen von Prüfprotokollen und Fotos.

## Projekte

Beim Öffnen zeigt PGB Light immer zuerst die **Projekte**: links **Neues Projekt …** und **Projekt öffnen …**, rechts die zuletzt verwendeten Projekte mit einem kleinen Bild der Bühne und darunter die Demo-Projekte. Ein Projekt enthält Geräte, Patch, Presets, Cues, Live-Seiten und Musikshow. Das zuletzt verwendete Projekt ist schon ausgewählt, die Eingabetaste öffnet es. Eine mit Passwort gesperrte App bleibt in ihrem Projekt.

- **Öffnen:** Doppelklick, Eingabetaste oder **Öffnen**. Die Pfeiltasten wechseln zwischen den Projekten. Das bisherige Projekt wird vorher automatisch gespeichert.
- **Neues Projekt …** fragt zuerst nach dem Namen. Danach führen drei Schritte zu Geräten, Looks und einer Live-Seite.
- **Projekt öffnen …** nimmt eine gesicherte Projektdatei (`.json`) oder ein Lightkey-Projekt (`.lightkeyproj`) von der Festplatte. Du kannst die Datei auch in das Fenster ziehen. Sie wird ein eigenes Projekt; das geöffnete bleibt, wie es ist.
- **Rechtsklick oder •••:** umbenennen (**F2**), Kopie anlegen, als Datei sichern, löschen. Das geöffnete Projekt schließt du vor dem Löschen.
- **Pfeil neben „Zuletzt verwendet“:** wie viele Projekte gezeigt werden.
- **Projekt schließen** (**☰ → Mehr**, im Programm auch **Cmd/Strg + W**) schaltet das Licht aus und führt zurück zu den Projekten. Ist Licht an, fragt PGB Light vorher. Cues mit **Beim Beenden aktivieren** laufen noch; Cues mit **Beim Start aktivieren** kommen beim nächsten Öffnen. Solange kein Projekt geöffnet ist, lösen auch MIDI, OSC und Stream Deck nichts aus.
- **Demo-Projekte:** acht Stück von klein bis ganz groß – Andachtsraum (12 Geräte), Kleinkunst und Lesung (19), Demo-Projekt (29), Theater und Musical (43), Gottesdienst (54), Konzertbühne (86), Open-Air-Bühne (144) und Festival-Arena (241). Alle nutzen echte Geräteprofile und haben Bühne, Presets, Effekte und Live-Seiten. Sie stehen immer nebeneinander unter **Demo-Projekte** (mit Pfeilen, wenn der Platz nicht reicht), auch wenn sie unter **Zuletzt verwendet** auftauchen. Demo-Projekte sind Vorlagen: Ausprobieren geht mit allem, ändern lassen sie sich nicht. **Kopie bearbeiten** legt daraus ein eigenes Projekt an. Eine früher veränderte Demo bleibt als eigenes Projekt erhalten.
- **Ersteller:** Unter jedem Projekt steht **Erstellt von** mit dem Namen aus **Einstellungen → Allgemein**. Kopien gehören dem, der sie anlegt; eine Projektdatei bringt ihren Ersteller mit. Bei älteren Projekten steht **Ersteller nicht bekannt**, bis du ihn per Rechtsklick einträgst.
- **Gottesdienst (Lightkey):** Das schreibgeschützte Projekt früherer Versionen gibt es seit 0.40 nicht mehr; PGB Light nimmt es beim ersten Start aus der Liste und legt es 180 Tage in den Verlauf. Eigene Kopien davon und der Import von `.lightkeyproj`-Dateien bleiben.

**Begrüßung und Jahreszeit:** Über den Projekten begrüßt dich PGB Light mit deinem Vornamen aus **Einstellungen → Allgemein → Dein Name**. Im Hintergrund läuft eine ruhige Animation: Schnee im Winter mit Lichterkette bis Dreikönig, Feuerwerk an Silvester und Neujahr, Blüten im Frühling, Glühwürmchen im Sommer, Laub im Herbst. Die Animation richtet sich immer nach dem Datum und lässt sich nicht einstellen. Ist im Betriebssystem **Bewegung reduzieren** an, bleibt sie aus.

**Beim Öffnen** zeigt PGB Light ein Ladebild mit bewegten Lichtstrahlen, bis Programm und Projektliste bereit sind.

**Einstellungen** öffnen sich als Fenster über der aktuellen Seite: links die Bereiche mit Suche, rechts die Einträge. Alles gilt sofort. Schließen: Esc, das Kreuz oder ein Klick daneben. Schnell öffnen mit Strg/Cmd und Komma.

**Vollbild:** Das Programm öffnet im Vollbild. **Ansicht → Vollbild** oder das Symbol rechts oben wechselt zum Fenster. Unter **Einstellungen → Start und Fenster → Im Vollbild öffnen** schaltest du es dauerhaft ab.

## Übersichtlicher arbeiten

- **Einfaches Menü.** Die Menüleiste oben öffnet **Projekte** und **Live** direkt.
  - **Licht** enthält **Licht programmieren** sowie **Bühne und Kabel**.
  - **Geräte** enthält **Meine Geräte**, **Gerät hinzufügen** und **DMX-Anschluss**.
  - Im **Patch** steht links die Geräteauswahl (Suche, Favoriten, Filter, Hersteller, Profile). Ein Profil ziehst du ins Kanalraster; das Fenster fragt nach Modus, Anzahl, Adresse, Kurzname und Notizen, während das Raster die neuen Plätze gestrichelt zeigt.
  - **Hilfe und mehr** enthält **Hilfe**, **Notfall** und **Einstellungen**.

  **Live** und **Design** öffnen dasselbe **Lichtpult**, für jedes Projekt: Vorschau oben, darunter Design oder Live, rechts die Preset-Palette und die passenden Tasten. Tasten, MIDI, DMX und Joystick sowie Gruppen und iPad stehen rechts oben unter **Ansicht und Optionen**. Im Lichtpult öffnet **☰** die Menüleiste mit den anderen Bereichen.
- **Profi-Ansicht:** Unter **Einstellungen → Allgemein → Profi-Ansicht** einschalten. Dann erscheinen zusätzlich Inventar, Protokolle, Veranstaltungen, Cloud und Arbeitsplätze.
- **DMX läuft von selbst:** Sobald ein passendes Interface angeschlossen ist, folgt das Licht dem Pult. Patch und Projekt lassen sich dabei ändern; die Ausgänge werden neu geöffnet und halten so lange das letzte Bild. Unter **DMX-Anschluss → DMX automatisch ausgeben** schaltest du die Ausgabe auf diesem Computer ab. Beim allerersten Start fragt der Computer einmal, ob er das echte Licht steuern darf.
- **Vorbereitungsmodus:** Zum Vorbereiten zu Hause, ohne dass Licht angesteuert wird. Ein Hinweis oben zeigt, wenn er aktiv ist; **„Zurück zum normalen Betrieb“** beendet ihn.
- **DMX-Interface-Status:** Unten links steht immer, ob ein DMX-Interface erkannt ist. Grün: „Interface bereit“ bzw. „DMX läuft“. Gelb: Interface erkannt, aber noch keinem Universum zugeordnet. Rot: kein Interface angeschlossen – USB-Kabel prüfen. PGB Light sucht alle 10 Sekunden neu; ein Klick öffnet die Einrichtung unter **DMX-Ausgabe**.

## Geräteplan: Plan, 2D und 3D

In der **Bühnenansicht** gibt es oben drei Ansichten:

- **Plan:** die bearbeitbare Fläche zum Anordnen der Geräte (wie bisher).
- **2D:** Draufsicht auf die Bühne mit Gerätesymbolen und farbigen Lichtkegeln auf dem Boden.
- **3D:** räumliche Ansicht mit Lichtstrahlen, Traversen, Wänden und Podesten. Ziehen dreht die Ansicht, Mausrad zoomt, Doppelklick setzt sie zurück.

Bei laufender DMX-Ausgabe berechnen 2D und 3D die Darstellung aus den ausgegebenen Werten. Ohne DMX-Ausgabe zeigen sie die Vorschau des Lichtpults. Hängende Geräte werden standardmäßig auf etwa 4,5 m Höhe gezeichnet, Uplights und Nebelgeräte auf dem Boden. Moving Heads folgen den Pan- und Tilt-Werten.

## Raum und Gebäude nachbilden (2D/3D bearbeiten)

In der 2D- und 3D-Ansicht der Bühnenansicht lässt sich der ganze Raum maßstäblich in Metern aufbauen.

1. **Raum einrichten …** öffnen und eine **Vorlage** wählen: *Kirche* (Altarraum vorne erhöht, Stufen, Altar, Kanzel, Lesepult, Bankreihen mit Mittelgang, auf Wunsch Empore und Säulen), *Saal mit Bühne*, *Bühne / Altarraum allein* oder *Leerer Raum*. Breite, Länge (vom Altar bzw. der Bühne bis zum Eingang) und Raumhöhe eintragen – fertig ist der Grundaufbau, ohne alles einzeln zu zeichnen.
2. Optional ein **Grundriss-Bild** (Foto, Scan, PNG/JPEG) hinzufügen. Es wird auf die Raumgröße gelegt und erscheint in 2D unter dem Raum und in 3D auf dem Boden. Breite und Länge so wählen, dass das Seitenverhältnis passt; danach Objekte nur noch passend schieben.
3. Objekte anklicken und **ziehen** (Raster 10 cm, mit Alt ohne Raster). In 2D ändert die blaue Ecke die Größe. Rechts stehen alle Werte in Metern: Mitte von links/hinten, Breite, Tiefe, Höhe über Boden, eigene Höhe, Drehung.
4. Über **Hinzufügen** kommen weitere Objekte dazu: Podest, Stufen, Traverse, Wand, Säule, Empore, Bankreihen, Altar, Kanzel/Pult, Tisch, Leinwand, Tür, Fenster und freie Objekte. **Entf** löscht, **Strg/Cmd+D** dupliziert, Pfeiltasten verschieben um 10 cm (mit Umschalt 1 m).
5. Scheinwerfer genauso ziehen. Für jeden Scheinwerfer lassen sich **Montagehöhe**, **Ausrichtung** und **Neigung** einstellen. Ohne eigene Höhe hängt ein Scheinwerfer automatisch an der Traverse über ihm (sonst auf 4,5 m); Uplights und Nebelgeräte stehen auf dem Boden bzw. auf dem Podest darunter.

6. **Über 700 Objekte** in Gruppen, viele in mehreren **Versionen** (rechts unter **Version** mit Bild wählbar). Suche in **Objekte suchen** etwa nach „Traverse“, „Kabelschutz“, „Beamer“ oder „Mikrofon“. Ergänze dafür beispielsweise einen Traversenbogen, eine Kabelbrücke, einen DMX-Netzwerkknoten, ein 19-Zoll-Rack oder einen Abendmahlstisch. LED-Bar und Verfolger aus dieser Auswahl sind Planungsobjekte. Scheinwerfer mit DMX-Kanälen fügst du weiterhin über **Gerät hinzufügen** hinzu.
7. **Texte** und **Maßlinien**: Text eintragen und Schriftgröße in Metern wählen; die Maßlinie zeigt ihre Länge automatisch an (optional mit Beschriftung).
8. Jedes Objekt ist einfarbig. **Farbe** frei wählen (auch mit der Pipette vom Bildschirm), Objekte **sperren** (nicht mehr verschiebbar), **in 3D ausblenden**, **ausrichten** (mittig, an eine Wand) und **nach vorne/hinten** legen.
9. In 2D dreht der **Kreis über dem Objekt** (15°-Schritte, mit Alt frei). **Mausrad** zoomt, **leere Fläche ziehen** verschiebt die Ansicht, **0** zeigt wieder den ganzen Raum. In 3D gibt es feste **Kameraansichten** (Übersicht, Vorne, Seite, Oben, Bühne).
10. **Rückgängig/Wiederholen** (Strg/Cmd+Z, Strg/Cmd+Umschalt+Z) für alle Raumänderungen; **Ansicht als Bild speichern** (Kamera-Symbol) legt 2D als SVG, 3D als PNG ab.

Ändert man später die Raumgröße, bleiben alle Positionen in Metern erhalten. In 3D werden Wände zur Kamera hin durchsichtig, damit man in den Raum sieht. Der gedruckte Bühnenplan ist jetzt maßstäblich mit Meterraster und Maßstabsbalken.

## Start- und Endszene, Priorität

- **Cues:** In den Einstellungen einer Cue-Taste gibt es neben **Priorität** und **Beim Start aktivieren** jetzt **Beim Beenden aktivieren**. Beim Schließen von PGB Light werden diese Cues eingeschaltet und ihre Einblendzeit (höchstens 1,5 s) noch ausgegeben – z. B. ein ruhiges Arbeitslicht statt Dunkelheit.
- Start- und Endszenen aus älteren Projekten bleiben erhalten: Ihre Cues sind im Pult entsprechend markiert. Eine übernommene Startszene kommt wie bisher beim Start der DMX-Ausgabe sofort ans Licht.
- Höhere Cue-, Tasten- und Seitenpriorität gewinnt. Cues mit **Ersetzt andere Szenen** lösen sich gegenseitig ab, so wie früher die Szenen.

## Ausdrucke: Stand und QR-Code

- Jede gedruckte Seite trägt unten links **„Stand: TT.MM.JJJJ HH:MM · Gedruckt von …“** (Zeitpunkt des Ausdrucks und wer gedruckt hat). Den Namen unter **Einstellungen → Allgemein → Dein Name** eintragen; am Computer wird anfangs der Name des Benutzerkontos vorgeschlagen. Das gilt für das Druckzentrum, Tabellen, Prüfprotokolle und Inventaretiketten; die Anleitungen zeigen den Stand ihrer letzten Änderung.
- **Bühnenplan mit QR-Code:** Im Druckzentrum beim Dokument „Bühnenplan“ unter **Optionen** „QR-Code zum Online-Ansehen“ anhaken. Der QR-Code öffnet den Plan auf https://cmoere.github.io/lichtregie/buehnenplan/ – mit 2D- und 3D-Ansicht und Geräteliste. Der Plan steckt vollständig im QR-Code; er wird nicht hochgeladen und nirgends gespeichert.

## Arbeitsfläche

PGB Light verwendet den vorhandenen Electron-Desktop, den lokalen DMX-Dienst und die bestehende Inventardatenbank. Projekt, Bibliothek und Inventar können lokal verwendet werden. Fenstersteuerungen, Druckdialog und Dateiauswahl kommen vom Betriebssystem. Die bestehenden Projektformate und Aufrufbefehle gelten weiter.

- In der oberen Menüleiste kannst du Gruppen öffnen und mit Escape schließen. Die Profi-Ansicht zeigt zusätzlich Favoriten und die zuletzt geöffneten Bereiche. Die Breite des Inspectors und die Sichtbarkeit von Menüleiste und Inspector bleiben im jeweiligen Rechnerprofil gespeichert. Persönliche Inventarkonten erhalten beim Anmelden ihren eigenen Satz an Einstellungen.
- Im Patch zeigt der Bereich Eigenschaften die Angaben zum gewählten Gerät. Gemeinsam bearbeitbare Felder lassen sich auf mehrere Geräte anwenden. Hersteller, Modus, Kanalfunktionen, Inventarbezug, Kabel und Wartungsdaten werden aus dem gespeicherten Projekt oder der berechtigten Inventaransicht gelesen.
- **Cmd/Strg+F** öffnet die Suche. Pfeiltasten und Enter öffnen das gewählte Ergebnis. Bei Cues öffnet die Suche die passende Live-Seite. **Cmd/Strg+P** öffnet das Druckzentrum. Patch-Rückgängig und Wiederherstellen sind im Patch verfügbar.
- Unter **Einstellungen → Darstellung** stehen System, Hell, Dunkel, hoher Kontrast und Nacht sowie fünf Akzentfarben zur Verfügung; Standard ist Petrol. In der installierten App stellst du dort auch die **Größe** von Schrift und Knöpfen ein (80 bis 150 %). Unter **Einstellungen → Start und Fenster** öffnest du die Bühne und den Ausgabemonitor als eigene Fenster. Ordne sie an und speichere die Positionen unter einem Namen. Der Ausgabemonitor zeigt die vom lokalen Dienst bestätigten Werte.
- **Herstellerlogos verwalten** akzeptiert PNG, SVG und WebP. Es speichert eine lokale PNG-Fassung je Variante sowie Herstellerquelle, Nutzungsfreigabe und Datum. Bei fehlenden Bildern zeigt die Bibliothek Herstellerkürzel. Gerätemerkmale und offizielle Logos werden ausschließlich aus vorhandenen Informationen angezeigt.

## Live und Betrieb

Der tägliche Lichttest beginnt beim Öffnen mit einer Vorschau. Auf der Anlage startest du ihn unter **Einstellungen → Hardware und Lichttest**; er übernimmt das Licht für 60 Sekunden, danach läuft das Pult weiter. Eine konfigurierte Startszene hat Vorrang. Bewegungen bleiben innerhalb der geprüften Grenzen im Patch. Mit **Test abbrechen** beendest du den Lauf. Unter **Einstellungen → Hardware und Lichttest** lässt sich der automatische Start ausschalten.

Unter **Live → Bearbeiten → Neu** legst du Cue-Tasten, Fader, Cuelisten, Rahmen, Texte und Seiten an. **Strg/Cmd+Z** nimmt Änderungen an Seiten, Presets und Cues zurück, ein Rechtsklick zeigt alle Befehle. Fehlt bei einem importierten Scheinwerfer der Shutter-Wert für ruhiges Licht, bietet PGB Light den dokumentierten Wert mit Quelle an; ohne Quelle bleibt nur dieses Gerät dunkel.

Im Lichtpult unter **Live → Bearbeiten** ziehst du Cue-Tasten an ihren Platz und änderst Größe, Farbe und Einstellungen. Unter **Tastaturtaste** weist du einem Cue eine der neun Szenentasten im aktiven Tastaturprofil zu. Freigegeben werden sie in der lokalen Live-Sitzung unter **Gruppen und iPad → Live-Tasten freigeben**.

- **iPad-Steuerung**. Starte die Showausgabe vor Ort und gib das Licht frei. Öffne im Lichtpult **Gruppen und iPad → iPad-Steuerung**, wähle die IP-Adresse für das gemeinsame WLAN und markiere die Cues und Fader. Scanne den Freigabe-QR-Code auf dem iPad. Der Lichtrechner erzeugt dafür einen lokalen HTTPS-Endpunkt mit eigenem Zertifikat und zeigt dessen Fingerabdruck. Safari muss dieses Zertifikat für die Verbindung akzeptieren. **Freigabe beenden** widerruft den Link. Die Freigabe läuft auch mit Ende der Ausgabesitzung oder nach zwei Stunden ab.
- **Heller Raum und Dunkler Raum**. Über **Tageslicht einstellen** legst du je Gerätegruppe zwei Werte fest, etwa 35 Prozent für Uplights bei Tageslicht und 65 Prozent für einen dunklen Saal. Die beiden Raumlicht-Szenen multiplizieren die Helligkeit der normalen Szenen über die gewählten Gruppen. **Normal** stellt den Faktor 100 Prozent wieder her.
- **Lichtimpuls**. Wähle im Patch bei freigegebener Showausgabe einen Scheinwerfer mit eindeutigem Dimmerkanal und klicke auf **Lichtimpuls**. Die Helligkeit überblendet kurz zu einem Wert bis 20 Prozent und kehrt in die laufende Show zurück. Belegte gemeinsame Adressen sowie Stroboskop- und Spezialeffektgeräte sind für den Impuls ausgeschlossen.
- **EUROLITE-Signalweg**. Über **Im Bühnenplan einzeichnen** in der DMX-Anschlussansicht oder **EUROLITE-Signalweg einzeichnen** in der 2D-/3D-Ansicht werden Geräte und Kabel als bearbeitbare Planobjekte eingefügt. Die Startpositionen sind schematisch gesetzt und lassen sich an die tatsächliche Installation anpassen.

Der zusätzliche Notfallmodus kann einen lokal freigegebenen Plan für Veranstaltungsleuchten ausgeben. Die neutrale Übergangsszene und der Wiederanlauf verwenden die geprüfte Fassung. Daneben bleibt das manuelle Halten des zuletzt bestätigten Show-Signals verfügbar. Gekennzeichnete Sicherheitsbeleuchtungsprofile sind von der Showausgabe ausgeschlossen. [Ausgabeschutz und Notfallplan](ausgabeschutz.md)

Für die Bühne stehen Zoom, verschiebbare Geräte, Fangraster, Rahmenauswahl, Ausrichtung, Verteilung und Drehung zur Verfügung. Die Farbanzeige leitet sich aus den gesendeten Werten ab. **Veranstaltungen** verwaltet Termine und aktive Veranstaltungen zusammen mit tatsächlich erfassten Technikchecks, Störungen und Dienstübergaben. Diese Protokolle werden in der Projektsicherung gespeichert und können im Druckzentrum ausgegeben werden.

## Druckzentrum und Etiketten

Aus der Symbolleiste oder über **Cmd/Strg+P** öffnet sich die Druckvorschau. Je nach Arbeitsbereich stehen Patch, Kanallisten, Profile und Profilrevisionen, Hersteller, Universen, Bühne, Anlagenplan, Bestands-, Strom-, Kabel- und Netzwerkauswertungen sowie Wartung, Ausleihe, Beschaffung und Veranstaltungsprotokolle bereit. Berichte verwenden die aktuelle Installation und die Daten, auf die der angemeldete Benutzer Zugriff hat.

Die Vorschau vermisst die endgültigen Seiten, zeigt Miniaturen und unterstützt Einzel- und fortlaufende Ansicht, Zoom und Seitenbereiche. Tabellenköpfe werden wiederholt. Tabellen lassen Datensatz- und Spaltenauswahl zu. Im Desktop exportiert **Als PDF speichern** dieselben Seiten als durchsuchbares PDF. DIN A0–A6, Letter und eigene Formate werden in Millimetern berechnet. Papierfach, Duplex, Druckerwahl und Kopien hängen vom nativen Druckdialog und Treiber ab. Papierformate und Druckvorlagen sind lokal speicherbar und als JSON übertragbar.

Der **Etiketteneditor** arbeitet mit Echtmaßen und bietet Vorlagen für Etiketten und Beschriftungsband. Geräte- und Kabeldaten, Text, Rahmen, Linien, Logo, QR und Code 128 lassen sich positionieren, skalieren und ausrichten. Etiketten können als PDF, SVG und PNG ausgegeben werden. Die lokale Stapelverarbeitung unterstützt bis zu 100 Etiketten je Auftrag. Etikettendrucker werden über den Betriebssystemtreiber bedient. Das Kalibrieretikett unter **Einstellungen → Hardware und Lichttest** nutzt eine 30-mm-Referenzlinie. Die Wahl der tatsächlichen Größe im Druckertreiber ist für die Kalibrierung erforderlich.

## Folienfarben aus GottesdienstRegie

Das Ambiente-Licht (z. B. Wandfluter) übernimmt die Hintergrundfarben der Folien, die GottesdienstRegie auf dem Windows-Rechner zeigt.

Die Statusleiste und die Folienfarben-Ansicht zeigen den Vergleich von geplantem und tatsächlichem Start, sofern GottesdienstRegie diese Zeiten im Lichtoperator bereitstellt. Bis zu 60 Sekunden Abweichung gelten wie in GottesdienstRegie als pünktlich.

**Einrichten (einmalig)**
1. Mac (PGB Light) und Windows-Rechner (GottesdienstRegie) sind im selben Netzwerk.
2. In GottesdienstRegie: **Einstellungen → Anzeige & Web-Steuerung → „+ Lichtoperator“**.
3. In PGB Light: **Folienfarben → Verbinden** (Adresse `regie.local`, wird automatisch gefunden). Beim ersten Mal fragt der Mac, ob PGB Light auf das lokale Netzwerk zugreifen darf – mit „Erlauben“ bestätigen.
4. Unter **Einstellungen** die Scheinwerfer für das Ambiente ankreuzen und **„Ambiente folgt den Folien“** einschalten.

Die Verbindung läuft über HTTPS. PGB Light merkt sich beim ersten Verbinden den Zertifikats-Fingerabdruck von GottesdienstRegie (unten auf der Seite; er muss mit dem in GottesdienstRegie übereinstimmen) und spricht danach nur noch mit genau diesem Rechner. PGB Light liest nur – es steuert GottesdienstRegie nicht.

**Jetzt und als Nächstes**
- **Jetzt:** aktuelles Element (z. B. Lied) mit seiner Farbe.
- **Als Nächstes:** das nächste Element mit der Farbe, die dann kommt – aus der Folienvorschau oder, wenn es noch weiter entfernt ist, die Farbe vom letzten Mal (Lieder kommen wieder).
- Woher die Farbe kommt, steht darunter: aus der Folie, eigene Farbe, vom letzten Mal.

**Selbst anpassen**
- **Farbe anpassen** an einem Element: automatisch aus der Folie, **eigene Farbe** oder **kein Ambiente**. Eigene Farben gelten für dieses Element auch in späteren Gottesdiensten.
- **Zwei Farben:** zweite Farbe dazunehmen und wählen: **Mischen** (alle Scheinwerfer zeigen die Mischfarbe) oder **Abwechselnd verteilen** (Farbe 1, 2, 1, 2 …). Hat eine Folie selbst zwei Hauptfarben, gilt dieselbe Wahl.
- **Sofort-Farbe:** setzt sofort eine oder zwei Farben, bis „Zurück zu den Folien“ gedrückt wird.
- Einstellungen: Überblendzeit, höchste Helligkeit, Weiß als warmes Weiß, blasse Farben kräftiger, Verhalten bei Folien ohne Farbe und im Vor-/Nachprogramm.

Die Einstellungen und eigenen Farben gelten auf diesem Computer für alle Projekte. Alle Änderungen stehen im Verlauf.

## Verlauf

Unter **Mehr → Änderungshistorie** steht 180 Tage lang jede Änderung: Projekte, Geräte, Lichtpult, Bühne und Kabel, Gerätebibliothek, Einstellungen, Inventar und Cloud, jeweils mit Zeitpunkt, Person, Bereich, altem und neuem Wert. Mit **Alles** erscheinen auch Meldungen, Fehler und Ausdrucke. Die Liste lässt sich durchsuchen, filtern, als Tabelle (CSV) speichern und drucken. Sie liegt in einer eigenen Datenbank neben dem Inventar (`*.changes.sqlite`), ältere Einträge werden automatisch entfernt.

**Frühere Stände der Projekte** öffnet einen alten Stand als neues Projekt. Gespeichert wird höchstens alle fünf Minuten ein Stand, nach einer Woche bleibt einer je Stunde und nach einem Monat einer je Tag. Vor dem Löschen eines Projekts wird sein letzter Stand gesichert.

Das Inventar führt seine eigene Historie ohne Ablauf (**Inventar → Historie**). Der Online-Plan trägt seine Änderungen der letzten 180 Tage selbst mit; sie stehen auf den Webseiten unter dem Plan.

## Farben vom Bildschirm

Neben jedem Farbfeld und über dem Farbring im Lichtpult sitzt ein **Pipetten-Symbol**. Ein Klick darauf, dann irgendwo auf dem Bildschirm klicken – die Farbe wird übernommen (Esc bricht ab).

## Sprache

Die Sprache (Deutsch/English) wird nur noch unter **Einstellungen → Allgemein → Sprache** gewechselt. PGB Light speichert das Projekt und startet danach neu.

## Eingebaute KI

PGB Light bringt eine eigene KI mit. Sie läuft auf diesem Computer: **kostenlos, ohne Konto und ohne zusätzliche Installation**. Nur das Sprachmodell wird einmalig geladen. Ins Internet geht der KI-Helfer nur, wenn du es bei der jeweiligen Frage erlaubst.

1. Beim ersten Öffnen erklärt ein Hinweis, was die KI macht. Mit **KI verwenden** lädt PGB Light das Sprachmodell **im Hintergrund**, mit **Ohne KI starten** lädt nichts. Den Fortschritt zeigt **Einstellungen → KI** (auch unter **KI für Dokumente** und unter **Gerätebibliothek → Mit KI erstellen**).
2. Das Modell *Qwen3 4B Instruct* (Qwen/Alibaba Cloud, Apache-2.0-Lizenz, etwa 2,5 GB) wird von Hugging Face geladen und per Prüfsumme kontrolliert. Ein unterbrochener Download wird beim nächsten Start automatisch fortgesetzt. Fehlt Speicherplatz (etwa 3,5 GB frei), wartet PGB Light, bis genug frei ist.
3. Danach ist die KI sofort einsatzbereit – auch offline.

Wer den automatischen Download nicht möchte (z. B. bei mobilem Internet), stoppt ihn dort mit **Download stoppen** oder entfernt den Haken **Automatisch herunterladen**.

Was die KI kann:

- **KI-Helfer** (Roboter-Symbol oben rechts, Strg/Cmd+Umschalt+K): beantwortet Fragen zum Projekt, hilft bei Fehlern Schritt für Schritt, ändert Lichtstimmungen, platziert Geräte, baut Bühne und Effekte aus einer Beschreibung und räumt Namen auf. Jeder Vorschlag hat eine Vorschau und gilt erst nach **Übernehmen**; **Rückgängig** nimmt ihn zurück. Eigene Nachrichten lassen sich nachträglich bearbeiten. Mit der Büroklammer fügst du Bedienungsanleitungen, Bilder und Textdateien hinzu und stellst Fragen dazu; jede Antwort nennt die Stellen mit Seitenzahl. Er kann selbst kein Licht live steuern. Die Befehle arbeiten mit festen Regeln und deshalb auch ohne das Sprachmodell und während der DMX-Ausgabe; das Modell versteht zusätzlich freiere Sätze.
  - **Beim Arbeiten** zeigt er Schritt für Schritt, was er gerade tut, zum Beispiel welche Datei er liest und auf welchen Seiten er etwas gefunden hat. Die Antwort erscheint, während sie geschrieben wird. Solange er arbeitet, steht statt **Senden** der Knopf **Antwort beenden** (oder Escape); was schon geschrieben ist, bleibt stehen.
  - **Tippfehler und Rückfragen:** „lauflitz“ liest er als „Lauflicht“ und schreibt es dazu; Namen aus dem Projekt ändert er nie. Fehlt eine Angabe oder ist ein Satz unklar, fragt er nach und bietet Antworten zum Anklicken an. Was du danach schreibst, gilt als Antwort auf die Frage. Würde sich an einem Cue nichts ändern, sagt er das und fragt, was stattdessen gewünscht ist.
  - **Geräte ohne Cue:** „PAR 1 bis PAR 4 blau“ oder „LED-Bars auf 50 %“ baut eine neue Taste auf der Seite **Entwürfe**. **Blitz** blinkt höchstens dreimal in der Sekunde.
  - **Internet:** Fehlt ihm Wissen oder bittest du darum, fragt er vor jeder Suche: „Darf ich im Internet nachsehen?“ Die Karte zeigt den Suchtext, den du noch ändern kannst; nur dieser Text wird gesendet. Er sucht bei Wikipedia, DuckDuckGo und in der Open Fixture Library und nennt seine Quellen. Einen Link aus deiner Nachricht (Webseite oder PDF, nur öffentliche https-Adressen) liest er ebenfalls erst nach **Erlauben**. Ausschalten: **Einstellungen → KI → Im Internet nachsehen**.
  - **Antworten** haben Absätze, Fettschrift, nummerierte und einfache Listen, Tabellen und Links in die App, ins Handbuch und zu den Quellen. Eine Webadresse, die nur das Sprachmodell nennt, ist nicht anklickbar.
  - **Zeit:** Jede Antwort dauert mindestens fünf Sekunden; so lange zeigt er seine Schritte. **Antwort beenden** geht jederzeit.
  - **Unter jeder Antwort** stehen **Kopieren**, **Neu generieren**, **Gute Antwort** und **Schlechte Antwort**. Bei einer schlechten Antwort sagst du, was gemeint oder richtig war, oder ob sie zu lang oder zu kurz war.
  - **Lernen:** Korrekturen und gute Antworten nutzt PGB Light bei gleichen und ähnlichen Fragen, erklärte Sätze auch als Beispiele für neue Befehle. Nach der Anmeldung im Synchronisationszentrum liegt das Gelernte in der Cloud der Organisation (im Dokument des Online-Plans, nur für Mitglieder lesbar) und hilft dem ganzen Team; ohne Anmeldung bleibt es auf dem Computer. Inhaltliche Korrekturen gelten nur für das Projekt oder die Datei, zu der sie gehören. Der Wunsch nach kurzen oder langen Antworten bleibt persönlich. Das Sprachmodell selbst wird nicht verändert. Unter **Einstellungen → KI → Aus Feedback lernen** siehst du alles Gelernte, löschst es und schaltest Lernen oder Cloud ab.
  - **Vorschläge und Links:** Der KI-Helfer begrüßt dich mit Namen und schlägt jedes Mal andere Fragen und Befehle vor. Ein Pfeil nach rechts oben zeigt, dass ein Knopf ins Handbuch oder an eine andere Stelle der App führt.
- **Bild-KI** (freiwillig, etwa 3 GB, **Einstellungen → KI**): erkennt Geräte und den Bühnenaufbau auf Fotos. Modell *Qwen3-VL 4B Instruct* (Apache-2.0), ausgeführt vom Programm `llama-server` aus [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT). Es ist nur auf diesem Computer erreichbar, startet bei einer Frage und endet nach einigen Minuten ohne Frage. Empfohlen sind 16 GB Arbeitsspeicher. Für Macs mit Intel-Prozessor gibt es keine Version.
- **Geräteprofil aus einem Handbuch erstellen:** PDF, Foto oder Screenshot einer DMX-Tabelle oder eingefügten Text auswerten. Jeder übernommene Wert muss im Dokument wörtlich belegt sein; Angaben ohne Beleg werden verworfen. Den Entwurf vor der Verwendung mit dem Handbuch vergleichen.
- **KI für Dokumente:** Fragen zur Lichttechnik beantworten, auch mit eigenen Quellen (PDF, Textdateien) und Bildern – der Text im Bild wird automatisch erkannt.

PDF-Text und Texterkennung in Bildern laufen in PGB Light selbst; Zusatzprogramme wie `pdftotext` oder Tesseract sind nicht mehr nötig. Gescannte PDF-Seiten ohne Text am besten als Foto oder Screenshot hinzufügen.

**Eingabe unter „KI für Dokumente“:** **Enter** sendet, **Umschalt+Enter** macht eine neue Zeile, **↑/↓** holen frühere Fragen zurück, **Esc** bricht eine laufende Antwort ab. Bilder (z. B. Screenshots aus Handbüchern) können mit Strg/Cmd+V eingefügt oder hineingezogen werden. Unter jeder Antwort gibt es **Kopieren**.

**Stabilität:** Startet die KI mit der Grafikkarte nicht, versucht PGB Light es automatisch nur mit dem Prozessor und kleinerem Speicher. Zu lange Texte und Verläufe werden gekürzt statt abzubrechen; nach einem Fehler startet die KI beim nächsten Mal frisch. Der Download versucht es bei Verbindungsabbrüchen selbst erneut und setzt fort; hängende Verbindungen werden nach 60 Sekunden neu aufgebaut.

Hinweise: Empfohlen sind 8 GB Arbeitsspeicher. Auf Mac mit Apple-Chip ist die KI am schnellsten; auf älteren Windows-PCs kann eine Profilanalyse einige Minuten dauern. Während die DMX-Ausgabe läuft, pausiert die Profilanalyse, damit das Licht Vorrang hat. Das Modell lässt sich unter **Einstellungen → KI** wieder entfernen.

Optional kann weiterhin ein eigenes [Ollama](https://docs.ollama.com/) mit beliebigen Modellen verwendet werden; es erscheint dann zusätzlich in der Modellauswahl.

## Gerätebibliothek und Gerätetypen

Die Bibliothek enthält neben eigenen Profilen den kompletten Gerätekatalog der [Open Fixture Library](https://open-fixture-library.org/) (MIT-Lizenz) und die Gerätedefinitionen von [QLC+](https://github.com/mcallegari/qlcplus) (Apache-2.0): zusammen rund 2.270 Geräte von etwa 220 Herstellern, dazu über 30 **allgemeine Vorlagen** für typische günstige Geräte (z. B. LED-PAR mit 6, 7, 8 oder 10 Kanälen, RGBWA+UV, Tunable White, Moving Head Wash/Spot/Beam, Scanner, Laser, Nebel und Hazer), darunter Robe, Martin, Chauvet, ADJ, Cameo, Eurolite, Stairville, Showtec, Briteq, Clay Paky, GLP, Ayrton, Elation, ETC und ARRI. Die Werte stammen aus der Community-Datenbank und müssen vor dem Einsatz mit dem Handbuch geprüft werden.

**Ape Labs** (LightCan, ApeStick4, ApeLight mini/maxi, MobiLight4, ApeLight ART) ist mit den DMX-Modi aus den Herstelleranleitungen enthalten (4C RGBW, 8C RGBW 16 Bit, 3C Dimmer/Farbe/Tempo). Die Akku-Leuchten werden kabellos über einen W-APE-Transceiver per DMX angesteuert; Gruppe, Adresse und Modus stellt man am Transceiver ein. Von **Botex** gibt es den LED X-Dimmer 3 Pro sowie Dimmerpacks und Stroboskop aus der QLC+-Bibliothek.

Für **ApeCoin, Flood 15, Neon Tube, Neon Tube PIX, Stripe, Stripe PIX, Marvel und Vegas** gibt es eigene Profile mit Links zu den jeweiligen Herstellerhandbüchern. PIX, Marvel und Vegas enthalten auch die dokumentierten Pixelmodi. Vegas enthält zusätzlich den Symbolmodus. Wähle den Modus passend zur Geräteeinstellung.

Neu dazu kommen **Maxi, Mini, LightCan 2 Plus und TableLight 2 Plus** mit 4, 7 und 8 Kanälen nach den aktuellen Herstellerseiten.

Von **Algam Lighting** sind 21 Geräte nach den Herstelleranleitungen enthalten: PAR 410 QUAD, SLIMPAR 510/710/1210 QUAD und HEX, PARWASH 730 QUAD, IP PAR 725 QUAD, IP PAR 1212 HEX, EVENTPAR, EVENTPAR 44 QUAD IP, PARCOB 450 CW-WW, BARWASH 36 und 36-UV, STAGEBAR-II, MW19x15Z, MW19x15ZX, MINIWASH 710, MB200 und MS100. Von **Light4Me** gibt es 12: ACCU PAR 6x10W, P4 WW, BLACK PAR 7x10W RGBWA, DECO BAR 24 RGBW V2, AURA PIXEL BAR 24x3W, COMPACT PMH 7x8W, SPIDER HEAD 6x10, FOCUS 100 BEAM, 100 SPOT RING, RED LINE SPOT 120W, MINI SPOT 60 RING und LED PAR 18x3W UV. Wo eine Anleitung sich widerspricht (Reset beim MS100, Prismen beim MB200), steht das beim Kanal.

Die Herstellerprofile von **Chauvet DJ** umfassen SlimPAR 64 RGBA ILS, SlimPAR Q6 ILS, SlimPAR T6BT ILS, COLORband PiX ILS, COLORband Q4 IP, Wash FX Hex, Intimidator Spot 160 ILS, Shocker Panel 480 und Hurricane Haze 4D. Die COLORband-Profile enthalten die dokumentierten Farbzonen. Beim Intimidator sind die 16-Bit-Bewegung und die Gobo-Bereiche enthalten. Stroboskop-, Reset- und Bewegungsmakro-Bereiche bleiben im vorhandenen Schutzpfad.

Weitere Herstellerprofile enthalten **Cameo** Q-SPOT 40 TW, ROOT PAR TW, F1 T, INSTANT HAZE 1400 G2 und INSTANT FOG 1700 T PRO, **ADJ** Element H IP und H2O DMX IR, **Elation** KL Fresnel 4 CW und 6 CW sowie **Eurolite** LED KLS-60 WW und AKKU KLS-180. Bei den KLS-Lichtsets lassen sich die vier Spots in den passenden Modi einzeln steuern. Die Profilansicht verlinkt das Herstellerdokument und nennt die Fundstelle der DMX-Tabelle. Das EUROLITE USB-DMX512 PRO Interface MK2 mit der Art.-Nr. 51860121 wird unter **Geräte → DMX-Anschluss** zugeordnet. [Anschluss und Hardwareprüfung](inventar.md)

**LED-Streifen:** Vorlagen für einfarbige, Tunable-White-, RGB-, RGBW- und RGB+CCT-Streifen hinter einem DMX-Decoder (mit und ohne Master-Dimmer) sowie Pixel-Streifen mit 10, 30, 60 und 170 RGB-Pixeln.

Beim Erstellen oder Bearbeiten eines Profils wird der **Gerätetyp** über eine Auswahl mit Symbolen gewählt (bewegte Scheinwerfer, LED und Farbe, Theater und Halogen, Effekte und Atmosphäre, Steuerung und Strom, Sicherheit) – mit Suche, z. B. „Nebel“ oder „PAR“. Das Herstellerfeld schlägt bekannte Hersteller vor.

## Entwicklungsstand und Prüfung

Die Arbeitsfläche, Druckvorschau und Etikettenfunktionen sind im vorhandenen Quellprojekt integriert. Die Änderungen verwenden die bestehenden Abhängigkeiten. Die wichtigsten Komponenten sind `public/workspace.mjs`, `public/workspace.css`, `public/print-center.mjs`, `public/print-document.mjs`, `public/print-sources.mjs`, `public/label-editor.mjs`, `public/event-log.mjs` und `lib/document-output.cjs`.

Für die Abnahme wurden automatisierte Modell- und Protokolltests, Chromium-Interaktionen, lokale sACN-Frames, der native Electron-PDF-Pfad und ein zweites Monitorfenster geprüft. QR und Code 128 wurden digital aus exportierten Etiketten gelesen. Physische Drucker, das EUROLITE MK2 und Installationen auf macOS und Windows benötigen weiterhin Vor-Ort-Tests. Der lokale KI-Ablauf wurde über die Ollama-Schnittstelle mit einem Test-Ersatz verifiziert.

Offen bleiben unter anderem Firebase-Inventarsynchronisation, mobile Fernsteuerung, MIDI, Timecode, weitere Bühnenansichten und automatische Herstellerrecherche. Der v5-Stand ergänzt eine getrennte Sicherheitsdokumentation und Firebase-Projektentwürfe. [Inbetriebnahme und Grenzen](v5-inbetriebnahme.md) Druckvorschau und PDF enthalten derzeit keine vollständigen Bildkataloge mit Herstellerlogos. Der zusätzliche Monitor ist ein lesender Arbeitsbereich.

## Remote-Programmierung

Offline-Projekte, 2D-Vorschau, Freigaben und `.pgblight`-Projektpakete sind im V7-Handbuch beschrieben. [V7 · Remote-Programmierung](v7-remote.md)

## Geräte- und Betriebsprotokolle

Unter **Betrieb → Protokolle** lassen sich Geräteprüfungen, Wartungen, Veranstaltungen, Übergaben, Störungen und allgemeine Vorgänge erfassen. **Protokolle zum Gerät** im Inspector und **Protokolle zum Objekt** im Inventar öffnen die passende Historie. Ist ein gepatchtes Gerät mit einem Inventarobjekt verknüpft, wird dessen Geräteakte geöffnet. Für ein nicht verknüpftes Gerät wird der Protokollbezug über die Projekt-ID und die interne Geräte-ID gespeichert.

Jedes Protokoll enthält ein Datum, die Zuständigkeit, eine bearbeitbare Prüfliste mit Befunden und Platz für Folgemaßnahmen. Prüfpunkte können ergänzt oder entfernt werden. Gespeicherte Einträge lassen sich nach Objekt, Protokollart und Suchbegriffen filtern. Die Zuordnung und Geräteangaben eines gespeicherten Protokolls bleiben als historischer Stand erhalten. Der Status **Dokumentiert** bestätigt die Erfassung des Protokolls. Gerätesperren, Sicherheitsfreigaben und DMX-Ausgaben werden separat verwaltet.

**Druckvorschau / PDF** öffnet das gespeicherte Einzelprotokoll mit Unterschriftsbereich im Druckzentrum. Von dort aus lässt sich das Dokument drucken oder mit **PDF speichern** als Datei ablegen. Die Listenfunktion druckt die aktuell angezeigte Seite der gefilterten Protokollübersicht.

Die Protokolle liegen in der lokalen SQLite-Inventardatenbank und sind in deren Sicherungen enthalten. Bestehende Geräte- und Betriebsfunktionen teilen sich den Inventarzugang. Konten mit Lesezugriff können Protokolle öffnen und drucken. Administration, Inventarbearbeitung und Wartung können Protokolle speichern. Gleichzeitige Bearbeitungen werden vor dem Speichern anhand der Revision erkannt. Bei Konflikten kann die eigene Fassung als separates Protokoll gespeichert werden.

### Prüfungen am Handy erfassen

1. Öffne in der App **Betrieb → Protokolle**. Wähle das Gerät, das Inventarobjekt oder **Allgemeine Protokolle**. Bei einem physischen Inventarobjekt kannst du auch sein Etikett über **QR-Code scannen** einlesen. Die Desktop-App unterstützt Kamera, Bild und Code-Eingabe.
2. Öffne **Prüf-Link und QR-Code**, wähle **Prüf-Links freigeben** und die Protokollart. Am Handy öffnest du den QR-Code mit der Kamera oder den kopierten Link im Browser. Der Link beginnt immer mit `https://cmoere.github.io/lichtregie/pruefung/`.
3. Erfasse Befunde und Folgemaßnahmen. Füge bei Bedarf bis zu drei Fotos mit Beschriftung hinzu. Der Browser verkleinert die Bilder und erzeugt neue JPEG-Dateien. Die Fotos werden mit dem Protokoll in der lokalen SQLite-Inventardatenbank samt Sicherungen gespeichert.
4. Übermittle das Protokoll. Die Seite zeigt die Protokoll-ID und eine Druckansicht mit Fotos. In der App öffnest du den Eintrag in der Geräteakte oder unter **Betrieb → Protokolle**. Mit **Neu laden** holst du gerade eingegangene Einträge ab. Der Desktop-PDF-Export enthält die Fotos und ihre Beschriftungen.

So funktioniert die Übertragung: Die Prüfseite liegt auf GitHub Pages und läuft über HTTPS. Das Handy legt das Protokoll verschlüsselt im Firebase-Projekt der Gemeinde ab. Der Lichtregie-Rechner holt es dort alle paar Sekunden ab, speichert es im lokalen Inventar und meldet dem Handy die Protokoll-ID. Der Rechner öffnet dafür keinen Netzwerk-Port und ist im WLAN nicht erreichbar. Es gibt keine IP-Adressen mehr.

Voraussetzungen: PGB Light läuft und ist im **Synchronisationszentrum** mit der Rolle Administrator oder Bearbeitung angemeldet; das Handy hat Internet. Ein Prüf-Link gilt zwei Stunden, ist widerrufbar und erlaubt genau eine Einreichung. Die Person am Handy braucht kein Konto. Ist der Rechner gerade offline, übernimmt er das Protokoll, sobald er wieder verbunden ist (innerhalb der Gültigkeit des Links).

Alternativ lässt sich ein eigener HTTPS-Reverse-Proxy mit eigener Domain nutzen: `PGB_INSPECTION_PUBLIC_URL` vor dem App-Start auf dessen HTTPS-Ursprung setzen, etwa `https://pruefung.example.org`. Das Prüfportal bindet dann nur an `127.0.0.1:4398`.

## Webseiten und Adressen

Alle Webseiten laufen über HTTPS und ohne IP-Adressen. Das Menü oben bleibt beim Scrollen sichtbar und führt von jeder Seite zu den anderen; am Handy öffnet es sich über „Menü“:

| Seite | Adresse |
| --- | --- |
| Startseite | https://cmoere.github.io/lichtregie/ |
| Online-Szenenplan | https://cmoere.github.io/lichtregie/szenenplan/ |
| Bühne und Kabel online | https://cmoere.github.io/lichtregie/kabelplan/ |
| Prüfprotokoll am Handy | https://cmoere.github.io/lichtregie/pruefung/ (öffnet sich über den Prüf-Link) |
| Download (Windows und macOS) | https://cmoere.github.io/lichtregie/download/ |
| Anleitungen (lesen und als PDF) | https://cmoere.github.io/lichtregie/anleitungen/ |

Der **Online-Szenenplan** nutzt dieselben Konten wie das Synchronisationszentrum. Administratoren und Bearbeitung ändern Szenen (Name, Überblendzeit, Reihenfolge, Helligkeit, Farbe und Weiß je Gruppe oder Gerät) mit Vorschau im Bühnenplan, Leser sehen den Plan. Bei gleichzeitigen Änderungen zeigt die Seite die Unterschiede und führt beide Fassungen zusammen. Cues aus Lightkey sind nicht enthalten. In PGB Light holen **Online-Plan übernehmen** und **Lokale Szenen online speichern** unter Einstellungen den Plan ab bzw. laden ihn hoch.

**Bühne und Kabel online** zeigt Bühne, Geräte, Steckdosen und Kabel der Organisation. PGB Light lädt ihn unter **Bühne und Kabel → Online-Plan …** hoch und holt dort auch die Änderungen aus dem Web. Übernommen wird erst nach deiner Bestätigung.

**Mit PGB Light Software anmelden:** Der Knopf auf beiden Seiten öffnet PGB Light (`pgb-light://`). Die App fragt nach und öffnet die Seite danach selbst im Standardbrowser, angemeldet mit dem Konto dieses Computers. Die Anmeldung wird dafür mit einem neuen Einmalschlüssel verschlüsselt, liegt höchstens drei Minuten im Relay der Gemeinde und wird nach dem Öffnen gelöscht. Der Schlüssel steht nur in der Adresse hinter `#` und geht an keinen Server. Ist PGB Light gesperrt, wartet die Frage bis zum Entsperren. Nötig ist die Rolle Administrator oder Bearbeitung; Konten mit Leserecht melden sich mit Benutzername oder E-Mail und Passwort an.

**Angemeldet bleiben:** Mit dem Haken bei der Anmeldung meldet dich PGB Light nach jedem Start von selbst wieder an, im Synchronisationszentrum und im Inventar. Ohne Internet versucht es das weiter, bis die Verbindung da ist. Die Anmeldung liegt verschlüsselt mit dem Schlüsselspeicher des Betriebssystems auf diesem Computer; im Inventar gilt sie 30 Tage ab dem letzten Start. **Abmelden** löscht sie.

**Benutzername:** Unter **Synchronisationszentrum → Dein Konto** legst du einen Benutzernamen fest, die Administration auch für andere Mitglieder. Er gilt in der App und auf den Webseiten statt der E-Mail-Adresse. PGB Light speichert dafür zwei kleine Einträge in der Sammlung `pgbLightRelay`; sie lassen sich nicht auflisten, sondern nur mit Organisations-ID und Benutzername finden. Neue Firestore-Regeln sind nicht nötig.

Die Seiten veröffentlicht der Workflow `.github/workflows/pages.yml` bei jeder Änderung auf `main`. Falls GitHub Pages noch nicht eingeschaltet ist: im Repository **Settings → Pages → Source: GitHub Actions** wählen. Die neuen Firestore-Regeln spielt ein Firebase-Administrator ein (`firebase deploy --project pgb-light --config firebase.firestore.json --only firestore`).

Die Oberfläche von PGB Light selbst ist ein interner Dienst auf diesem Rechner. Er ist von außen nicht erreichbar und wird nicht als Webseite aufgerufen.

## Sperre mit Passwort

Wie bei Lightkey lässt sich PGB Light mit einem eigenen Passwort sperren.

1. **Einstellungen → Sperre mit Passwort:** Passwort festlegen (mindestens 4 Zeichen) und wählen, was beim Sperren gilt:
   - **Nur Live-Bedienung erlauben:** Live (ohne Bearbeiten), Notfallmodus, Sicherheitsleitfaden, Hilfe und das Stream Deck bleiben bedienbar. Patch, Design, Inventar, Einstellungen und alle Bearbeitungen sind gesperrt.
   - **Alles sperren:** Ein Sperrbildschirm verdeckt PGB Light. Nur **Notfall: DMX-Signal halten** und die Notfalltaste am Stream Deck funktionieren.
2. Auf Wunsch **Beim Start gesperrt öffnen**.
3. Sperren über das **Schloss oben rechts** oder die Befehlssuche („PGB Light sperren“). Entsperren nur mit dem Passwort.

Das Passwort wird nur als Hash auf diesem Rechner gespeichert. Nach drei Fehlversuchen wird die Eingabe zunehmend verzögert. Die Sperre bleibt auch nach einem Neustart bestehen. **Passwort vergessen?** Ein Inventar-Administrator kann die Sperre mit seinem Konto aufheben. Danach ist ein neues Passwort festzulegen.

## Desktop-Betrieb

Unter **Einstellungen → Start und Fenster** lässt sich **Bildschirm wach halten** aktivieren. PGB Light hält den Bildschirm auch bei minimiertem Fenster über die Energiesparfunktion des Betriebssystems wach. Beim Beenden gibt die App den Bildschirm frei. Die Auswahl wird für den nächsten Start gespeichert. Manuelle Sperren und erzwungene Systemrichtlinien gelten weiterhin. Ob ein separat eingerichteter Bildschirmschoner oder eine automatische Sperre greift, hängt von den Systemeinstellungen ab.

**PGB Light bei Anmeldung starten** verwaltet den Autostart für das eigene Benutzerkonto auf macOS und Windows. Auf macOS erscheint bei Bedarf ein Hinweis zur Freigabe in den Systemeinstellungen. Unter Windows lässt sich der Eintrag auch unter **Einstellungen → Apps → Autostart** verwalten. Die App startet bei Anmeldung. Die DMX-Ausgabe startet erst nach einer bewussten Aktion in PGB Light.

## Updates

Updates funktionieren wie in GottesdienstRegie. Zwei Sekunden nach dem Start sucht PGB Light auf GitHub Releases nach einer neuen Version, sofern **Automatisch nach Updates suchen** aktiv ist. Für jede neue Version fragt die App einmal nach: **Jetzt installieren**, **Später**, **Beim Beenden installieren**, **In Einstellungen anzeigen** oder **Abbrechen**. Bei **Später** lädt die App das Update im Hintergrund, wenn **Updates automatisch herunterladen** aktiv ist.

Unter **Einstellungen → Updates und Version** stehen die installierte Version, Versionsdetails, der Fortschritt mit Restzeit und die Online-Versionshinweise. Ein laufender Download lässt sich abbrechen und neu starten. Jeder Installer wird vor der Installation mit der SHA-256-Prüfsumme von GitHub verglichen. **Installieren und neu starten** beendet PGB Light, installiert das Update und öffnet die App wieder. Läuft gerade die DMX-Ausgabe, fragt die App vorher nach. Mit **Heruntergeladene Updates beim Beenden installieren** wird ein fertig geladenes Update beim nächsten Beenden installiert.

Unter Windows läuft der Installer still in den vorhandenen Installationsordner. Unter macOS ersetzt PGB Light das Programm im bisherigen Ordner, zum Beispiel unter `Programme`. Fehlen dafür die Schreibrechte, öffnet sich stattdessen das Disk-Image. **Beta-Updates erhalten** bezieht zusätzlich Vorabversionen, die auf GitHub als Pre-release markiert sind.

## Elgato Stream Deck

PGB Light steuert ein Stream Deck direkt über USB, ohne Elgato-Software: Szenen, GO, Master, Licht aus, DMX, Lightkey-Cues und eine Notfalltaste, mit Rückmeldung auf den Tasten. [Anleitung](stream-deck.md)

## Lightkey

Der Bereich **Lightkey** arbeitet wie Lightkey auf dem Mac. **Lightkey-Projekt importieren** liest eine `.lightkeyproj`-Datei. PGB Light übernimmt daraus:

- **Geräteprofile:** Jede Lightkey-Persönlichkeit wird ein DMX-Modus.
- **Geräte:** mit Universum, Adresse und Bühnenposition. LED-Bars und andere Geräte mit mehreren Segmenten bekommen je Segment einen Pixel.
- **Programmierung:** Presets, Preset-Gruppen (auch „nur eines aktiv“), Sequenzen, Cues mit Ein- und Ausblendzeit, Haltezeit, Priorität und Intensität.
- **Live-Seiten:** Cue-Tasten, Fader, Frames mit Modifiern und Pfeilen, Textfelder und Cuelisten.
- **Zuordnungen:** MIDI- und Tastaturzuordnungen.
- **Bühnenzeichnung:** Texte, Linien, Bögen, Rechtecke und Bilder (z. B. Lautsprecher, Schlagzeug, Musiker) der Lightkey-Bühne werden zu Raumobjekten in 2D/3D und im gedruckten Bühnenplan. Die Geräte werden mit der Zeichnung zusammen über den Plan verteilt.
- **Standardwerte und Lieblingsfarben:** Das Lightkey-Preset „Defaults“ gilt als unterste Ebene (was ein Gerät zeigt, wenn nichts anderes aktiv ist); die Lieblingsfarben erscheinen im Farbrad.

Überschneiden sich die Lightkey-Adressen mit vorhandenen Geräten, legt PGB Light die neuen Geräte auf Wunsch in freie virtuelle Universen. Was PGB Light nicht vollständig nachbildet, steht im **Importbericht**.

Die Wiedergabe folgt der Lightkey-Logik:

- **Vorrang:** Einstellungen der Design-Ansicht haben Vorrang vor aktiven Presets, aktive Presets vor Cues.
- **Mehrere Cues:** Unter Cues entscheidet die Priorität von Live-Seite und Cue bzw. Frame. Bei gleicher Priorität gewinnt die zuletzt aktivierte Eigenschaft.
- **Tasten:** Aneinanderliegende Tasten schließen sich gegenseitig aus. Frames schalten mit den Pfeilen durch ihre Tasten.
- **Modifier:** Die Frame-Modifier Tempo, Fade und Dimmer wirken wie ein Submaster.

Weitere Funktionen:

- **Preset-Palette:** Ein Klick zeigt nur dieses Preset, mit Strg/Cmd schaltest du mehrere zusammen, mit der Umschalttaste einen Bereich. Sequenzen haben eine Wiedergabetaste. Über den Stift neben einem Eintrag oder den Rechtsklick lassen sich Presets, Sequenzen und Gruppen umbenennen, verschieben, sortieren, duplizieren und löschen. Ein Doppelklick lädt ein Preset in die Design-Ansicht; **Preset aktualisieren** speichert die Änderung. Der Sequenz-Editor verwaltet Schritte mit eigener Dauer, Haltezeit, Überblendzeit und -kurve, Tempo, Beat-Steuerung, Rückwärts, Hin und zurück, Zufall, Wiederholungen und Stehenbleiben am Ende.
- **Farbrad, Gobos und Prisma:** Jeder Bereich aus dem Geräteprofil ist eine Taste mit Bild. Das Bild zeigt nur, was der Name im Profil sagt; sonst steht dort die Nummer.
- **Vermischte Projekte:** Hat eine ältere Version Live-Seiten zweier Projekte vermischt, entfernst du die fremden unter **Ansicht und Optionen → Seiten aus einem anderen Projekt entfernen**. Strg+Z holt sie zurück.
- **Geräte-Lager:** Über das Gerätesymbol legst du Geräte weg, die du gerade nicht brauchst. Sie bleiben dunkel und behalten Werte und Adressen.
- **DMX-Eingang:** Ein Lichtpult im Netzwerk (Art-Net, sACN) löst Cues aus oder regelt ihre Helligkeit. Der Eingang ist aus, bis du ihn startest, und liest nur mit.
- **Joystick:** Ein USB-Joystick oder Gamepad dreht die gewählten Moving Heads; seine Tasten lassen sich für Cues lernen.
- **Effekte:** Der Zauberstab oben im Lichtpult öffnet eine Auswahl mit laufender Vorschau. Ein Klick darauf oder **⋯ → Neuer Effekt** in der Preset-Palette legt ein Preset mit einem Effekt an. Nutze unter anderem Sanftes Atmen, Doppelwelle, Pendellauflicht, Weichen Farblauf, Dreifarbverlauf, Ellipse oder Diagonalpendel. Wähle beim Dreifarbverlauf drei Farben und beim Pendellauflicht die Lichtbreite. Einstellbar sind außerdem Tempo, Größe, Auffächern, Blöcke, Richtung und Grundhelligkeit. Die Reihenfolge der Geräte oder Pixel bestimmt den Verlauf. Kurven und Bewegungsbahnen zeichnest du mit der Maus (Punkte ziehen, Doppelklick setzt neue) oder wählst eine Vorlage wie Bogenpendel oder Abgerundetes Rechteck. Die Bewegung läuft relativ zur aktuellen Position.
- **Effekt-Editor:** Zeit links (Sekunden oder Takt), Kurve, Farben oder Bahn in der Mitte, Vorlage und Regler rechts, Reihenfolge der Geräte im Kopf. Ein Effekt beginnt mit seinem Cue von vorn; im Takt laufende Effekte folgen dem Beat. Tempo 0 hält ihn an.
- **Regler auf Tasten:** Tempo, Fade, Dimmer, Farbton und weitere Regler lassen sich je Taste einblenden. Strg/⌘ + Klick auf eine Taste öffnet ihre Einstellungen.
- **Cueliste:** Haken weg heißt überspringen, ein Klick auf die Zeit ändert sie, der Regler unten blendet von Hand zum nächsten Cue.
- **Zwei Arten von Live-Seiten:** Eine **Tasten-Seite** hat frei angeordnete Tasten, Fader und Rahmen. Eine **Ablauf-Seite** zeigt eine Cueliste im ganzen Fenster: feste Reihenfolge, weiter mit GO oder der Leertaste, mit Gruppen, Haltezeit, Überblendzeit, Suche und Überspringen. Beides legst du im Menü **Live** an; dort wandelst du sie auch ineinander um. Seiten verwalten: Strg/⌘ + Umschalt + Alt + L, vorige/nächste Seite: Strg/⌘ + ↑/↓.
- **Einstellungen übertragen:** Strg/⌘ + C und V kopieren die Einstellungen gewählter Geräte auf andere, auch auf andere Modelle.
- **Aussehen:** Das Fenster und leicht auch die Live-Seite nehmen die Farbe des Lichts an (abschaltbar unter **Ansicht und Optionen → Fenster in der Farbe des Lichts**), in heller und dunkler Darstellung.
- **Volle Breite:** Beim Abspielen füllt jede Live-Seite die ganze Breite und freie Höhe, auch in eigenen Live-Fenstern und in der geteilten Ansicht. Gespeicherte Maße ändern sich dadurch nicht; beim Bearbeiten siehst du sie unverändert.
- **Vorschau:** zeigt jedes Gerät mit Lichtstrahl in Richtung, Farbe, Helligkeit und Abstrahlwinkel, dazu Traversen, Flächen und Figuren. Übernommene Lightkey-Projekte stehen wie dort gezeichnet; andere Projekte folgen dem Raumplan. **Bühne bearbeiten** öffnet den Bühnenbau: Geräte verschieben, Symbol und Größe wählen, Kurznamen rund um ihr Gerät ziehen, Traversen, Formen, Personen, Instrumente, eigene Bilder und Texte platzieren, drehen, verformen und ausrichten. Das gilt nur für die Vorschau. Die **Geräteoptionen** (Dimmerbereich, Pan-/Tilt-Versatz, Master ignorieren) ändern dagegen die DMX-Werte. Klick, Rahmen, Pfeiltasten oder der getippte Kurzname wählen Geräte. Ein gedrückt gehaltener Moving Head öffnet das Positionsrad auf der Bühne. Alt+Mausrad vergrößert, Umschalt+Mausrad (Mac: Cmd) ändert den Dimmer. Schnelles Blitzen zeigt die Vorschau absichtlich langsam.
- **2D und 3D:** Oben rechts in der Vorschau wechselst du die Ansicht. In 3D: Ziehen dreht, Mausrad zoomt, Umschalt + Ziehen verschiebt, Klick wählt ein Gerät. Das Kamera-Symbol zeigt feste Blickwinkel, Namen, Rückwand, Nebel und Raumlicht. Die Tiefe eines Geräts oder Objekts trägst du unter **Bühne bearbeiten → Tiefe in 3D (m)** ein, sonst rechnet PGB Light sie aus der Zeichnung.
- **Beamer oder Videowall:** Das Bildschirm-Symbol in der Vorschau zeigt das Bild eines Videoeingangs auf allen Leinwänden, LED-Wänden und Bildschirmen der Bühne, in 2D und 3D. Läuft die Präsentation auf einem anderen Computer, kommt das Bild über HDMI-Verteiler und HDMI-USB-Adapter oder über das Netzwerk (Proclaim als NDI, NDI Tools als Webcam auf diesem Computer). „Farben im Bild“ gibt die Farben der Folie per Klick den ausgewählten Lampen. Das Bild bleibt auf dem Computer, wird nicht gespeichert (auch nicht im kleinen Projektbild) und schaltet nie von selbst Licht.
- **Objekte:** Über 630 Objekte in echter Größe (davon 257 Versionen anderer Objekte, die blaue Zahl klappt sie auf). Jedes Objekt ist einfarbig, **Farbe** färbt es als Ganzes. Alle mit 3D-Körper: Personen, Instrumente, Technik, Bühnenbau, Kirche, Möbel, Pflanzen, Dekoration und Kulissen. **In 3D drehen °** und **Über dem Boden (m)** gelten nur für die 3D-Ansicht. Dieselben Objekte stehen unter **Bühne und Kabel** zum Hinzufügen bereit.
- **Menüleiste:** Datei, Bearbeiten, Layout, Live, Steuerung, Ansicht, Fenster und Hilfe enthalten alle Befehle mit ihren Tastenkürzeln. Am Mac steht sie oben am Bildschirm, unter Windows und im Browser im Fenster (abschaltbar unter **Ansicht → Menüleiste zeigen**).
- **Live-Fenster:** **Fenster → Neues Live-Fenster** zeigt eine Live-Seite in einem eigenen Fenster, zum Beispiel auf einem zweiten Bildschirm. Die Desktop-App öffnet sie beim nächsten Start wieder.
- **Gruppen und Strahl:** **Layout → Geräte gruppieren** lässt einen Klick alle Geräte der Gruppe wählen, ein Doppelklick wählt eines. **Strahlrichtung** und **Strahlfarbe** (für Scheinwerfer ohne Farbmischung) ändern nur die Vorschau.
- **Bühne genauer aufbauen:** Alt + Ziehen kopiert ein Objekt, Alt + Zeigen misst den Abstand zur Auswahl, Namen lassen sich an eine andere Seite des Geräts ziehen.
- **Design-Ansicht:** eine Spalte je Eigenschaft: Dimmer, Farbring mit Sättigung und Helligkeit, Weißanteil und Farbtemperatur, bis zu 25 Lieblingsfarben (+ speichert, Rechtsklick entfernt), Position mit Pan, Tilt, Montage und Pan-Umkehr, Zoom, Shutter und die übrigen Gerätefunktionen, bei Pixel-Geräten auch je Pixel. Ein blauer Punkt zeigt eingestellte Werte; ein Klick darauf oder Entf nimmt sie zurück. **Relativ** behält Unterschiede zwischen den Geräten. **Auffächern** verteilt Dimmer, Farbverlauf, Pan oder Tilt über die Auswahl oder über die einzelnen Pixel, von Rand zu Rand oder von der Mitte aus. Alle im Patch eingetragenen Geräte stehen automatisch im Pult.
- **Beat:** Tempo links in der Live-Ansicht: im Takt klicken, Mausrad oder Rechtsklick für BPM, halbes und doppeltes Tempo.
- **Blind und Freeze:** **Blind** zeigt Änderungen nur in der Vorschau, ein orangefarbener Balken bietet **Auf die Bühne übernehmen** und **Verwerfen**. **Freeze** hält die Ausgabe an, Balken und Rahmen sind dann blau.
- **Regler:** Striche in Zehnerschritten; Regler anklicken und eine Zahl tippen, Doppelklick öffnet ein Eingabefeld, Umschalt zieht feiner.
- **Sperren:** Das Schloss schützt vor Änderungen. Ist jemand in der Cloud oder im Inventar angemeldet, öffnet nur das Passwort dieses Kontos. Gespeichert wird nur ein gesalzener Prüfwert (scrypt), nie das Passwort.
- **Traversen:** verbinden sich beim Ziehen an den Enden oder auf der Länge.
- **Master:** links in der Live-Ansicht, gleichbedeutend mit dem Grand Master der übrigen Bereiche. Ein zweiter schmaler Balken erscheint nur, wenn der Cue-Master vom Stream Deck aus verändert wurde.
- **Geteilte Ansicht:** zeigt zwei oder drei Live-Seiten nebeneinander. Die zuletzt angeklickte Seite ist für Tastenkürzel und neue Cues aktiv.
- **Seiteneinstellungen:** Im Bearbeiten-Modus öffnet das Zahnrad neben den Seiten Name, Standard-Überblendzeit, Seitenpriorität, Reihenfolge und Löschen.
- **Überblendkurven:** Cues und Sequenzen blenden linear, mit S-Kurve, schnell oder langsam startend über. Cues können eine eigene, gezeichnete Kurve haben, getrennt für Ein- und Ausblenden.
- **Sperren:** schützt den Bereich gegen Bearbeiten. Cues mit **Nur entsperrt auslösbar** reagieren dann nicht. In den Einstellungen lassen sich beim Sperren auch Cues, Fader und externe Steuerung sperren. Die Sperre bleibt nach einem Neustart bestehen.
- **Letzter Zustand:** Beim Start stellt PGB Light aktive Cues, Presets, Sequenzen, Fader, Frame-Modifier, Master, Tempo und die geöffneten Seiten wieder her. Ohne gespeicherten Zustand starten die Cues mit **Beim Start aktivieren**. Abschalten lässt sich das unter **Ansicht und Optionen → Einstellungen**. Auf die Anlage geht davon erst etwas mit **Auf DMX ausgeben**.
- **Tastenkürzel:** Rechts unten stehen immer die Tasten, die gerade gelten; **?** zeigt alle. Leertaste oder Enter startet GO der ersten Cueliste, Umschalt + Enter geht zurück, 1 bis 9 öffnen die Seiten, Strg/⌘ + D und L wechseln zu Design und Live, Strg/⌘ + B Blind, Strg/⌘ + Punkt Freeze, Umschalt + B Tap, G geteilte Ansicht, E Seite bearbeiten, Strg/⌘ + J Bühne bearbeiten, Umschalt + Rücktaste alle Cues aus, Strg/⌘ + Alt + L Sperren, Strg/⌘ + Umschalt + V 2D oder 3D, Strg/⌘ + Umschalt + L neues Live-Fenster, Strg/⌘ + Umschalt + R Vorschau, Strg/⌘ + Umschalt + P Palette, Strg + Tab nächstes Gerät nach Namen. In Design springen D, C, P, Z und S zu Dimmer, Farbe, Position, Zoom und Shutter, G, M, F, I und R zu Gobo, Prisma, Fokus, Iris und Frost, O zu den übrigen Funktionen. Zuordnungen aus dem Projekt und Tasten des aktiven PGB-Light-Tastaturprofils haben Vorrang.

**Externe Steuerung:**

- **MIDI und Tasten:** führt importierte MIDI- und Tastaturzuordnungen aus. Neue Zuordnungen lernt PGB Light per Tastendruck oder MIDI-Taste.
- **OSC:** Der Empfang nutzt Lightkeys Adressschema, zum Beispiel `/live/Seite/cue/Name/toggle`, `/live/nextCue`, `/palette/Gruppe/Preset/activate`, `/output/master 0.5` und `/beat/tap`. Er hört standardmäßig nur auf diesem Rechner und nimmt Nachrichten aus dem Netzwerk nur nach Freigabe an.

Die Lightkey-Cues gehen erst mit **Auf DMX ausgeben** an die Anlage. Sie laufen durch dieselbe abgesicherte Ausgabe wie alle Szenen. Stroboskop-, Makro- und Gerätebefehlskanäle bleiben gesperrt, und gesperrte Geräte aus Inventar und Prüfungen erhalten keine Werte.

Grenzen:

- **Effekte aus Lightkey:** PGB Light liest Farben, Zeiten, Versatz, Kurven und Bewegungsbahnen der Effekte aus dem Projekt und spielt sie damit ab, auch in schon importierten Projekten. Die Originaldaten bleiben erhalten. Ohne eigene Reihenfolge laufen die Geräte von links nach rechts. Muster, die PGB Light noch nicht kennt, meldet der Importbericht; sie laufen als einfache Grundform.
- **Segmente:** Lightkey nummeriert die Segmente von Mehrfachgeräten nicht dokumentiert. PGB Light teilt wiederholte Dimmer- und Farbkanäle der Reihe nach auf. Prüfe die Pixel-Reihenfolge einmal an der Anlage.
- **Pan und Tilt:** PGB Light rechnet die Werte aus den Lightkey-Winkeln um. Die Ausrichtung prüfst du einmal an der Anlage und stellst sie in der Design-Ansicht unter **Montage** ein.
- **Cuelisten:** Ihr Dateiformat ist nicht dokumentiert. Prüfe Reihenfolge und Zeiten nach dem Import.

Grundlage des Imports ist die inoffizielle Formatbeschreibung [Lightkey-Skill](https://github.com/jimhoggey/Lightkey-Skill) (MIT-Lizenz).

## Raster und Moving Heads im Lichtpult

**Raster:** Beim Bearbeiten der Bühne und der Live-Seiten zeigt das Raster-Symbol Punkte, an denen beim Ziehen alles einrastet: Geräte, Objekte, Ecken und Größen. Liegt eine Kante oder Mitte eines Nachbarn ganz nah, rastet es dort ein. Im Menü wählst du **Fein**, **Mittel** oder **Grob**, schaltest das Einrasten ab oder setzt die Auswahl aufs Raster. **Strg/Cmd** beim Ziehen bewegt frei, **Umschalt** auf der Bühne nur gerade. Unter **Bühne und Kabel** gilt das Raster auch beim Ändern der Größe und in 3D; dort bewegt **Alt** frei.

**Position (Pan und Tilt):** Im Kreis ist die Richtung Pan und der Abstand zur Mitte Tilt. Der weiße Strich zeigt die Grundstellung, der Bogen am Rand, wie weit sich der Kopf gedreht hat. Rot steht für negatives, Grün für positives Pan, hell für negatives Tilt.

- Ziehen richtet aus und rastet alle 45° ein. **Umschalt:** nur Pan. **Alt/Cmd:** nur Tilt, auch über die Mitte hinweg. **Strg:** ohne Rasten.
- Die Skalen darunter ändern nur Pan oder nur Tilt; Doppelklick setzt auf 0°.
- **Pfeiltasten** 1°, mit **Umschalt** 10°, mit **Alt** 0,1°. **Nummernblock:** Richtung wie die Lage der Taste. **Mausrad:** Pan, mit **Strg/Cmd** Tilt.
- **Rechtsklick:** Vorzeichen von Pan oder Tilt wechseln (gleiche Richtung, andere Drehung), kippen, Grundstellung.
- Bei mehreren Köpfen wählt das Zielsymbol, ob alle dieselben Winkel bekommen, in dieselbe Richtung zeigen oder ihre Unterschiede behalten.
- Ausgewählte Köpfe zeigen in der Vorschau mit gestrichelten Linien, wohin sie zeigen, auch wenn ihr Licht aus ist.
