export default {
  ui:{manual:"Handbuch",search:"Im Handbuch suchen",chapters:"Kapitel",contents:"Inhalt und Suche",enlarge:"Abbildung vergrößern",close:"Schließen",previous:"Zurück",
    next:"Weiter",results:"{count} passende Kapitel",empty:"Keine Kapitel gefunden. Versuche es mit einem kürzeren Begriff."},
  groups:{basis:"Einstieg und Arbeitsplatz",dmx:"Geräte und Lichtsteuerung",musik:"Musik und Timecode",
    betrieb:"Inventar und Betrieb",werkzeuge:"Werkzeuge und Zusammenarbeit",sicherheit:"Sicherheit und Fehlersuche"},
  chapters:[
    {id:"start",group:"basis",title:"Erste Schritte",keywords:"Installation Einrichten Update Windows Mac Schnellstart",
      summary:"Installiere PGB Light, lerne die Arbeitsbereiche kennen und bereite deine erste Szene vor.",
      sections:[
        ["Installieren und Projekt öffnen", "Wähle unter GitHub Releases den Installer für Windows x64, Mac mit Apple-Chip oder Mac mit Intel-Prozessor. Führe die EXE aus oder kopiere die App aus dem DMG in Programme. PGB Light öffnet im Vollbild und zeigt deine Projekte. Öffne eines mit einem Doppelklick, lege mit Neues Projekt ein eigenes an oder beginne mit einem der acht Demo-Projekte."],
        ["Die erste Szene vorbereiten", "Zum Ausprobieren kannst du im Vorbereitungsmodus arbeiten. Die Ausgabe aktivierst du erst am Veranstaltungsort.", "Öffne Mehr → Gerät hinzufügen. Ziehe links ein Profil auf eine freie Adresse und wähle den Modus.", "Kontrolliere im Patch das Universum, die Startadresse und den tatsächlichen Modus am Gerät.", "Öffne Design. Wähle Geräte in der Vorschau, stelle Licht ein und speichere es als Preset. Unter Live machst du daraus eine Cue-Taste.", "Verbinde unter Mehr → DMX-Anschluss den vorgesehenen Ausgang. Prüfe ihn vor der Veranstaltung."],
        ["Hilfe und Updates", "Öffne Mehr → Hilfe. F1 öffnet die Hilfe zum aktuellen Arbeitsbereich, sofern das Tastaturprofil diese Taste frei lässt. Die Anwendung kann in den Einstellungen nach Updates suchen. Die Update-Historie zeigt, welche Funktionen sich geändert haben."]
      ]},
    {id:"arbeitsplatz",group:"basis",title:"Arbeitsfläche, Suche und Monitore",keywords:"Menüleiste Inspector Fokus Zoom Vergrößern Lieblingsbereiche Übersicht",
      summary:"Finde Werkzeuge, Geräte und Befehle und trenne Lichtsteuerung von Anzeige.",
      sections:[
        ["Einfaches Menü und Profi-Ansicht", "Die Menüleiste oben enthält Projekte, Live, Design und Patch. Unter Mehr findest du Bühne und Kabel, den DMX-Anschluss, Hilfe, Notfall und Einstellungen. Live und Design öffnen dasselbe Lichtpult, für jedes Projekt. Aktiviere Einstellungen → Allgemein → Profi-Ansicht für weitere Arbeitsbereiche."],
        ["Auswahl, Suche und Darstellung", "Die Lupe findet Befehle, Geräte und Bereiche. Im Patch zeigt rechts der Bereich Eigenschaften die Angaben zum gewählten Gerät. Ziehe seine Trennlinie, um ihn zu verbreitern. Die Einstellungen öffnen sich als Fenster mit Bereichen links. Unter Allgemein wählst du die Sprache, unter Darstellung Farbschema und Akzentfarbe, in der installierten App auch die Größe von Schrift und Knöpfen."],
        ["Fenster anordnen", "Öffne Bühne und Ausgabemonitor unter Einstellungen → Start und Fenster. Verschiebe und vergrößere die Fenster auf deinen Bildschirmen. Speichere die Anordnung unter einem Namen, um sie später wieder aufzurufen."]
      ]},
    {id:"desktop",group:"basis",title:"Desktop-Betrieb und Einstellungen",keywords:"PC Login Autostart Bildschirmschoner Wachhaltemodus Ruhezustand Sprache Updates",
      summary:"Stelle Darstellung, Sprache, Bildschirm-Ruhezustand und den Start bei der Anmeldung ein.",
      picture:["desktop","Einstellungen mit Desktop-Betrieb, Wachhaltemodus und Start bei Anmeldung."],
      sections:[
        ["Bildschirm wach halten","Aktiviere unter Einstellungen → Start und Fenster den Wachhaltemodus. Er gilt bei laufender App auch mit minimiertem Fenster. Die Auswahl wird gespeichert. Erzwungene Sperren und separat eingerichtete Bildschirmschoner können je nach Systemeinstellung Vorrang haben."],
        ["Autostart","PGB Light bei Anmeldung starten gilt für dein Benutzerkonto. Auf macOS kann eine Freigabe in den Systemeinstellungen nötig sein. In Windows findest du den Eintrag auch unter Einstellungen → Apps → Autostart. Nach der Anmeldung öffnet sich die App. Die Lichtausgabe startet erst per Bedienaktion."],
        ["Aktualisieren und prüfen","Suche unter Einstellungen → Updates und Version nach Updates. Wenn du Anschlüsse kontrollieren möchtest, öffne unter Hardware und Lichttest die DMX-Interface-Übersicht. Das Kalibrieretikett ist für einen Testausdruck mit passender Skalierung vorgesehen."]
      ]},
    {id:"projekte",group:"basis",title:"Projekte, Offline-Kopien und Sicherungen",keywords:"pgblight JSON Backup Wiederherstellen Duplizieren Verlauf Daten Arbeitsplatz",
      summary:"Speichere Patch, Bühne, Szenen und Projektstände und bereite eine Kopie für den Veranstaltungsort vor.",
      sections:[
        ["Lokales Projekt sichern","Nutze Einstellungen → Projekt und Online-Plan → Projekt sichern und speichere die Datei an einem zweiten Ort. Sicherung öffnen liest sie wieder ein. Ob die Letzte automatische Sicherung angeboten wird, hängt davon ab, ob ein früherer Projektstand vorhanden ist. Eigene Profilbibliothek und Inventardaten haben eigene Sicherungsfunktionen."],
        ["Projekte öffnen, anlegen und schließen","PGB Light zeigt bei jedem Öffnen zuerst die Projekte: oben die zuletzt verwendeten, darunter nebeneinander alle acht Demo-Projekte von klein bis ganz groß, jeweils mit einem Bild der Bühne. Passen nicht alle in die Breite, blätterst du mit den Pfeilen. Demo-Projekte sind Vorlagen: Du kannst alles ausprobieren, aber nichts verändern. „Kopie bearbeiten“ legt ein eigenes Projekt daraus an. Öffne eines mit Doppelklick oder Eingabetaste. Neues Projekt fragt zuerst nach dem Namen. Projekt öffnen nimmt eine gesicherte Projektdatei oder eine .lightkeyproj-Datei; du kannst sie auch in das Fenster ziehen. Unter jedem Projekt steht, wer es erstellt hat: der Name aus den Einstellungen. Bei älteren Projekten trägst du ihn mit Rechtsklick → Ersteller eintragen nach. Mit Rechtsklick kannst du ein Projekt umbenennen, kopieren, als Datei sichern oder löschen. Projekt schließen schaltet das Licht aus und führt zurück zu den Projekten. Unter Einstellungen → Start und Fenster legst du fest, ob PGB Light im Vollbild öffnet."],
        ["Offline-Projekte und Revisionen","Unter Projekte und Arbeitsplätze kannst du eine Show als Offline-Projekt öffnen, Revisionen ansehen, einen Bearbeitungsstand duplizieren oder ein Projekt archivieren. Eine .pgblight-Datei kann als neues Projekt oder als neue Revision desselben Projekts importiert werden. Geräte-IDs und mitgeführte Profilrevisionen machen die Datei am anderen Arbeitsplatz nachvollziehbar."],
        ["Vor Ort übernehmen","Öffne eine gelieferte Datei zuerst als Offline-Projekt. Vergleiche Patch, Profile und Szenen. Übernimm sie am registrierten Veranstaltungsarbeitsplatz bewusst und prüfe vor dem Start der DMX-Ausgabe die tatsächlich angeschlossene Technik."]
      ]},
    {id:"profile",group:"dmx",title:"Gerätebibliothek und Profilbearbeitung",keywords:"Fixtures Import Export GDTF QLC+ OFL Hersteller Version Pixel Kanalwerte",
      summary:"Wähle das passende Geräteprofil, importiere Definitionen, pflege eigene Modi und prüfe Kanalangaben.",
      picture:["profile","Gerätebibliothek mit Profilfiltern, manueller Erstellung und Import."],
      sections:[
        ["Gerät auswählen","Öffne die Gerätebibliothek und suche nach Hersteller, Modell oder Typ. Öffne die Quelldokumente und vergleiche Gerätevariante, Firmware, DMX-Modus und Kanalanzahl. Favoriten und die zuletzt verwendeten Profile helfen bei wiederkehrenden Aufbauten."],
        ["Profile importieren","Je nach Inhalt stehen Lichtregie-JSON, Open Fixture Library, QLC+ QXF und GDTF zur Verfügung. Lass die Datei prüfen. Ein Format kann Merkmale enthalten, die beim Import manuell abgeglichen werden müssen. Prüfe danach Kanalwerte, Fein-Kanäle und Pixelzuordnung anhand der Anleitung."],
        ["Eigenes Profil und Revision","Gib Hersteller, Modell, Typ und je Modus die vollständige Kanalbelegung an. Erfasse Wertebereiche, Standard- und Blackout-Werte und bei Bedarf 16-Bit-Verknüpfungen. Beim Speichern entsteht eine Profilrevision. Vorhandene Geräte behalten den zugeordneten Stand, bis du bewusst wechselst. Der KI-Assistent kann aus Herstellerunterlagen einen prüfbaren Entwurf erzeugen."]
      ]},
    {id:"patch",group:"dmx",title:"Geräte patchen und Universen verwalten",keywords:"Startadresse 512 Kanal Modus Mehrfachauswahl Adresskonflikt Patch CSV",
      summary:"Ordne Geräten eindeutige Startadressen zu und kontrolliere Reichweiten und Konflikte im DMX-Raster.",
      picture:["patch","DMX-Patch mit Universum, Adressraster und Geräteübersicht."],
      sections:[
        ["Profilwechsel prüfen","Beim Wechsel von Modus oder Version zeigt PGB Light vorab neue, verschobene und fehlende Kanäle sowie die Zahl der betroffenen gespeicherten Werte. Prüfe danach deine Presets und Szenen auch am Gerät."],
        ["Gerät hinzufügen und Adresse wählen","Jedes Universum umfasst bis zu 512 Kanäle. Die Startadresse plus Kanalzahl ergibt die belegte Strecke. Gleiche die Adresse und den Modus am Gerät ab, solange die Ausgabe sicher ausgeschaltet ist.",
          "Links im Patch stehen Hersteller und Geräteprofile. Suche nach Namen oder Art. Der Stern zeigt nur Favoriten, der Pfeil daneben filtert, „…“ legt neue Profile an.",
          "Ziehe ein Profil auf eine Adresse im Raster. Ein Doppelklick nimmt den ersten freien Platz.",
          "Im Fenster wählst du unter Gerät den Modus und die Anzahl, unter Patch Universum, Startadresse, Kurzname und Gruppen, unter Notizen den Standort. Die gestrichelten Felder zeigen vorher, wo die Geräte landen.",
          "Ein Klick auf eine andere freie Adresse verschiebt die Vorschau dorthin. Patchen übernimmt die Geräte.",
          "Steht dein Gerät nicht in der Liste, öffnet „Mein Gerät ist nicht dabei“ die anderen Wege: mit KI aus der Anleitung, von Hand oder aus einer Datei.",
          "Kontrolliere die belegten Kanäle in Raster und Tabelle. Bearbeite oder verschiebe Geräte bei Bedarf, solange die Ausgabe gestoppt ist."],
        ["Konflikte und gemeinsame Adressen","Adresskonflikte werden hervorgehoben. Behebe ungewollte Überschneidungen, bevor du testest. Bewusst gemeinsam adressierte Geräte müssen einen vollständig identischen Adressbereich haben und entsprechend gekennzeichnet sein. Bei verschiedenen Werten für denselben Kanal entscheidet die Reihenfolge im Projekt."],
        ["Gerätewechsel und Export","Die Geräte-ID bleibt beim Verschieben erhalten, damit Szenen und Presets weiter passen. Prüfe beim Wechsel des Modus oder der Profilrevision, welche Kanäle weiterhin zugeordnet werden. Exportiere den Patch als CSV, JSON oder über das Druckzentrum als PDF."]
      ]},
    {id:"ausgabe",group:"dmx",title:"DMX-Ausgabe und EUROLITE MK2",keywords:"USB FTDI seriell Interface Port Art-Net sACN Gerätetreiber Leitung Verbindung 250000 OLA",
      summary:"Wähle eine passende Schnittstelle und kontrolliere den Signalweg vom Rechner bis zum Scheinwerfer.",
      picture:["ausgabe","DMX-Ausgabeseite mit Methodenwahl, Universum und Anschlussprüfung."],
      sections:[
        ["sACN-Multicast","Aktiviere Multicast nur für ein Universum, das du vollständig steuern willst. Die Gruppenadresse folgt der Universumsnummer. Verwende für denselben sACN-Empfänger nur eine Ausgabe."],
        ["WLED direkt steuern","Öffne unter DMX-Ausgabe die WLED-Steuerung. Gib die private IPv4-Adresse, das Segment, die Farbe und die Helligkeit ein. Erst die Bestätigung sendet den Befehl. Helligkeit und Ausschalten gelten für das ganze Gerät. Master und Blackout wirken auf diesen direkten Befehl nicht."],
        ["USB-Interface zuordnen","Öffne Mehr → DMX-Anschluss. Für das EUROLITE USB-DMX512 PRO Interface MK2 (Art.-Nr. 51860121) wählst du EUROLITE PRO. Das Interface hat einen 3-poligen DMX-Ausgang für ein Universum mit bis zu 512 Kanälen. Auf macOS stehen je nach Gerät direkter USB-Zugriff über die Seriennummer oder der serielle FTDI-Port zur Verfügung. Windows verwendet den FTDI-VCP-Treiber.",
          "Der Signalweg der Philippus Gemeinde ist unter EUROLITE PRO abgebildet. Der Mac erreicht das MK2 über eine USB-Verlängerung mit Sender, CAT-Kabel und Empfänger. Die Anschlusssuche meldet separat, welche FTDI-Anschlüsse der Rechner erkennt. Unter „Fehlersuche am Mac“ findest du die Prüfung der USB-Strecke.",
          "Schließe bei belegtem Port andere Lichtprogramme und suche Anschlüsse neu.",
          "Wähle das Patch-Universum und öffne Ausgabe bearbeiten. Gib Anschluss und Protokoll an und speichere.",
          "Mit Interface prüfen öffnet und initialisiert PGB Light den Anschluss. Für den eigentlichen Lichttest starte danach die DMX-Ausgabe und kontrolliere an der Anlage."],
        ["Art-Net und sACN","Ordne pro Universum einen Ausgang zu. Verwende die IPv4-Adresse des Nodes und die zugehörige Art-Net-Port-Adresse oder sACN-Universumsnummer. PGB Light sendet IPv4-Unicast. Der Versandstatus bestätigt die Übergabe an den Rechner oder das Interface. Den Empfang kontrollierst du am Node und am Gerät."],
        ["Ausgabe und Monitor","Die Ausgabe startet von selbst, sobald ein passendes DMX-Interface angeschlossen ist. Der Zustand steht unten links, im Lichtpult unter dem Projektnamen. Gibt es genau ein freies Interface und ein Universum ohne Ausgang, ordnet PGB Light beides zu. Bei mehreren wählst du selbst unter Ausgabe bearbeiten. Ziehst du das Kabel ab, läuft das Licht nach dem Anstecken weiter. Unter DMX-Anschluss schaltest du mit DMX automatisch ausgeben die Ausgabe auf diesem Computer ganz ab. Im DMX-Monitor wählst du das Universum und siehst die zuletzt bestätigten Kanalwerte. Sind die Werte korrekt und der Scheinwerfer bleibt dunkel, prüfe Modus, Adressierung, Shutter und die physische Verbindung vor Ort."]
      ]},
    {"id":"lager","group":"dmx","title":"Geräte aus dem Lager zurückholen","summary":"Geräte im Lager bleiben dunkel. Ihre Adressen, Presets und Cues bleiben erhalten.","keywords":"Lager storage Bühne stage","sections":[["Lager öffnen","Öffne im Lichtpult oben das Gerätesymbol und wähle „Lager öffnen“. Direkt nach dem Einlagern kannst du dafür auch 60 Sekunden lang den Hinweis unten nutzen. Das × schließt nur den Hinweis."],["Zurück auf die Bühne","Prüfe laufende Cues und die DMX-Ausgabe. Wähle neben dem Gerät „Zurück auf die Bühne“ oder für alle Geräte „Alle zurück“. Aktive Cues können sofort wieder wirken."]]},
    {id:"programmer",group:"dmx",title:"Lichtpult: Geräte einstellen und Presets",keywords:"Beamer Videowall Leinwand HDMI NDI Proclaim Design Vorschau Position Pan Tilt Shutter Farbe Dimmer Gobo Geräte auswählen Effekt Preset Palette Auffächern Test",
      summary:"Wähle Geräte in der Vorschau aus, stelle Licht ein und speichere es als Preset.",
      picture:["lightkey","Lichtpult mit Vorschau, Design und Presets in einem Fenster."],
      sections:[
        ["Das Lichtpult im Überblick","Das Lichtpult ist ein Fenster: oben die Vorschau deiner Bühne mit echten Lichtstrahlen, darunter Design oder Live, rechts die Preset-Palette und die Tasten, die gerade gelten. Das Fenster und ein wenig auch die Live-Seite nehmen die Farbe des Lichts an; unter Ansicht und Optionen → Fenster in der Farbe des Lichts schaltest du das aus. Beim Abspielen nutzt jede Live-Seite die ganze Breite, beim Bearbeiten siehst du ihre echten Maße. Die Menüleiste mit den anderen Bereichen öffnest du links oben mit ☰. Unter dem Projektnamen steht, ob ein DMX-Interface verbunden ist. Rechts oben unter Ansicht und Optionen blendest du Palette und Tasten ein oder aus. Den Steg unter der Vorschau ziehst du, um die Höhe zu ändern. Alle Geräte aus dem Patch stehen von selbst im Pult."],
        ["Geräte einstellen","Klicke in der Vorschau auf ein Gerät, ziehe einen Rahmen um mehrere oder tippe den Kurznamen, zum Beispiel P12. Mit der Umschalttaste ergänzt du die Auswahl. Unter Design erscheint für jede Eigenschaft eine Spalte: Dimmer, Farbring, Position, Zoom, Shutter und die übrigen Funktionen aus dem Geräteprofil. Ein farbiger Punkt zeigt, was du von Hand eingestellt hast; ein Klick auf den Punkt nimmt den Wert zurück. Mit D, C, P, Z und S springst du zu einer Eigenschaft, Pfeiltasten und Zahlen ändern sie. Der Kreis unter Position zeigt den Moving Head von oben: Die Richtung ist Pan, der Abstand zur Mitte ist Tilt, der Bogen am Rand zeigt, wie weit er sich gedreht hat. Halte einen Moving Head in der Vorschau gedrückt, dann ziehst du seine Position direkt auf der Bühne. Alt und Mausrad vergrößern die Vorschau. Bereiche, die einen Reset oder Blitze auslösen können, werden unter Funktionen nicht angeboten. Auffächern verteilt Werte über die gewählten Geräte."],
        ["Spalten in Design anpassen","Ein Klick auf den Namen einer Spalte öffnet ihr Menü: Absolut oder Relativ, Effekt hinzufügen, Wert zurücknehmen, nach links oder rechts schieben, ausblenden. Das Spaltensymbol rechts oben zeigt alle Spalten und holt ausgeblendete zurück. Buchstaben springen zur Spalte, zum Beispiel G zu den Gobos, F zum Fokus und I zur Iris, wenn das Gerät sie hat. Welche gerade gelten, steht rechts unten."],
        ["Bühne in der Vorschau aufbauen","Wähle Bühne bearbeiten. Rechts stehen Formen, Traversen, Personen, Instrumente, Technik und Raum: Ein Klick setzt ein Objekt in die Mitte, oder du ziehst es an seinen Platz. Das Bildsymbol fügt ein eigenes Bild ein. Blaue Griffe ändern die Größe, der weiße Griff dreht, gelbe Punkte verformen Linien und Traversen, grüne den Bogen. Ziehst du eine Traverse an eine andere, verbinden sie sich von selbst, an den Enden oder mitten auf der Länge; ein Eckstück zeigt die Verbindung. Mit gedrückter Strg- oder Cmd-Taste bleibt sie frei. Den Kurznamen eines Geräts ziehst du rund um das Gerät an eine andere Stelle; Rechtsklick → Kurznamen von selbst anordnen stellt ihn zurück. Rechtsklick → Verbundene Traversen auswählen nimmt das ganze Gestell, zum Beispiel zum Verschieben. Darunter stellst du Farbe, Deckkraft, Text und Reihenfolge ein und richtest mehrere Elemente aneinander aus. Strg oder Cmd mit C, V und D kopiert, fügt ein und dupliziert, Entf löscht."],
        ["Geräte in der Vorschau anpassen","Klicke beim Bearbeiten auf ein Gerät. Du wählst sein Symbol, zum Beispiel Moving Head, LED-Bar, Matrix, Ring, LED-Schlauch, Lichterkette oder Nebelgerät, dazu Größe, Drehung und Abstrahlwinkel. Der gelbe Pfeil stellt die Richtung des Lichts ein. Das alles gilt nur für die Vorschau. Nur die Geräteoptionen darunter ändern das echte Licht: kleinster und größter Dimmerwert, Pan- und Tilt-Versatz und ob der Master wirkt."],
        ["Einstellungen übertragen","Mit Strg+C oder Cmd+C kopierst du die Einstellungen der gewählten Geräte, mit V fügst du sie bei anderen ein. Jedes Gerät übernimmt, was es kann, auch wenn es ein anderes Modell ist."],
        ["Presets und Effekte","Als Preset speichern legt die Einstellungen in die Palette. Ein Klick auf ein Preset zeigt nur dieses. Mit Strg oder Cmd schaltest du mehrere zusammen, mit der Umschalttaste einen ganzen Bereich. Ein Doppelklick öffnet ein Preset zum Bearbeiten, Preset aktualisieren speichert es. Der Zauberstab oben zeigt alle Effekte mit laufender Vorschau; was die gewählten Geräte nicht können, ist ausgegraut. Dauer, Größe, Versatz und Reihenfolge änderst du danach. Preset vom Bühnenbild unter + speichert, was gerade leuchtet. Prüfe Bewegungen zuerst in der Vorschau und bei der Probe."],
        ["Der Effekt-Editor","Ein geöffneter Effekt füllt den ganzen Bereich unter der Vorschau. Links steht die Zeit: feste Dauer in Sekunden oder im Takt, darunter Optionen wie relativ, gespiegelt oder pixelweise. In der Mitte zeichnest du Kurve, Farben oder Bahn; die orange Linie zeigt, wo der Effekt gerade ist. Rechts wählst du die Vorlage und stellst Größe, Versatz und weitere Werte ein. Reihenfolge sortiert die Geräte zum Beispiel von links nach rechts, aus der Mitte oder zufällig."],
        ["Kurven, Farben und Bahnen zeichnen","Bei eigenen Kurven und Bewegungsbahnen ziehst du die Punkte mit der Maus. Ein Doppelklick auf freie Fläche setzt einen Punkt, Entf löscht ihn, Pfeiltasten schieben ihn fein. Ein Doppelklick auf einen Punkt der Kurve macht den Abschnitt danach gerade oder gebogen. Bei der Farbfolge fügst du Farben hinzu und ziehst sie in die richtige Reihenfolge. Fertige Formen stehen unter Vorlage. Effekte aus einem Lightkey-Projekt übernimmt PGB Light mit Farben, Zeiten, Kurven und Bahnen; vergleiche sie einmal mit Lightkey, bevor du sie einsetzt."],
        ["Geräte ins Lager legen","Geräte, die du gerade nicht brauchst, legst du über das Gerätesymbol oben mit Ins Lager legen weg. Sie verschwinden aus der Vorschau und bleiben dunkel, auch wenn ein Cue sie verwendet. Werte und Adressen bleiben erhalten. Lager öffnen holt sie zurück."],
        ["Presets ordnen und weitergeben","F2 benennt einen Eintrag direkt in der Liste um. Der kleine Pfeil vor einer Sequenz klappt ihre Schritte auf, der laufende Schritt ist markiert. Ziehe Presets in der Palette an einen anderen Platz oder in eine Gruppe. Ein Rechtsklick zeigt alle Befehle, zum Beispiel Duplizieren, Löschen und Exportieren. Im Menü ⋯ der Palette findest du Presets importieren und Nicht verwendete zeigen. Importierte Presets gelten nur für Geräte, die es im Projekt gibt."],
        ["Blind, Freeze und Sperren","Die Symbole stehen oben neben dem Feld mit deinen Einstellungen. Das Auge schaltet Blind ein: Du bereitest etwas vor, ohne dass sich die Bühne ändert. Ein orangefarbener Balken und Rahmen zeigen das an; dort übernimmst oder verwirfst du die Änderungen. Die Hand hält die Ausgabe an, dann sind Balken und Rahmen blau. Der Besen löscht alle Einstellungen von Hand. Das Schloss schützt Seiten, Presets und Cues vor versehentlichen Änderungen; Cues lassen sich dann weiter auslösen. Bist du in der Cloud oder im Inventar angemeldet, lässt sich das Pult nur mit dem Passwort dieses Kontos wieder entsperren, nach der ersten Eingabe auch ohne Internet."],
        ["Einzelnes Gerät testen","Öffne im Patch „Gerät testen“, wähle das Gerät und starte bei laufender Ausgabe den Test. Dort sendest du einzelne DMX-Werte. Stelle vor jeder Bewegung sicher, dass der Bereich frei ist. Bei geschützten Funktionen fragt PGB Light nach. Test beenden und Escape verlassen den Test."],
        ["Beamer oder Videowall im Lichtpult zeigen","Das Bildschirm-Symbol rechts oben in der Vorschau öffnet das Fenster „Beamer oder Videowall“. Wähle den Videoeingang und klicke auf Bild zeigen. Das Bild erscheint auf allen Leinwänden, LED-Wänden und Bildschirmen deiner Bühne, in 2D und 3D. Läuft die Präsentation auf einem anderen Computer, gibt es zwei Wege. Mit Kabel: Ein HDMI-Verteiler am anderen Computer schickt das Bild zum Beamer und in einen HDMI-USB-Adapter an diesem Computer. Über das Netzwerk: Proclaim sendet das Bild als NDI, und das Programm NDI Tools macht daraus auf diesem Computer eine Webcam. Unter Farben im Bild stehen die wichtigsten Farben der Folie. Ein Klick gibt sie den ausgewählten Lampen. Das Bild bleibt auf diesem Computer, wird nicht gespeichert und schaltet nie von selbst Licht. Bleibt es schwarz, prüfe Kabel und Computer; geschützte Filme sind über einen Adapter oft nicht zu sehen."]
      ]},
    {
      "id": "raum",
      "group": "dmx",
      "title": "Bühne und Kabel in 2D und 3D",
      "keywords": "Raumeditor Grundriss 2D 3D Kamera Export Maße Vorlage Gebäude Kirche Objekt",
      "summary": "Richte den Raum in Metern ein und ergänze den Plan mit Grundriss, Objekten und Beschriftungen.",
      "picture": [
        "raum",
        "2D-Raumansicht und Werkzeuge zum Einrichten der Bühne."
      ],
      "sections": [
        [
          "Raum einrichten",
          "Öffne Mehr → Bühne und Kabel. Wähle Raum einrichten und eine Vorlage wie Kirche, Saal mit Bühne oder Leerer Raum. Gib Breite, Länge und Höhe in Metern an. Beim Ändern der Raumgröße bleiben bestehende Positionen in Metern erhalten."
        ],
        [
          "Grundriss und Raumobjekte",
          "Lade bei Bedarf PNG oder JPEG als Grundriss. Wähle Raumgröße und Seitenverhältnis so, dass der Plan zum Aufbau passt. Schalte auf 2D oder 3D und suche unter „Objekte suchen“ etwa nach Kabelbrücken, Traversen oder Lautsprechern. Wähle das passende Objekt unter „Hinzufügen“, ziehe es an seinen Platz und stelle rechts Größe, Höhe und Drehung ein. Gibt es mehrere Versionen, wählst du sie rechts unter „Version“ mit einem Bild. LED-Bars und Verfolger aus der Objektauswahl dienen der Planung. Patchbare Scheinwerfer legst du über „Gerät hinzufügen“ an."
        ],
        [
          "Plan bearbeiten",
          "Der Plan ist zunächst nur zum Ansehen. Mit „Bearbeiten“ schaltest du Werkzeuge und Eigenschaften ein. Wähle ein Raster von 25 cm, 50 cm, 1 m oder 2 m. Objekte rasten dort ein und zeigen Hilfslinien zu anderen Objekten, mit gedrückter Alt-Taste verschiebst du frei. Traversen verbinden sich, wenn du sie aneinander ziehst. Shift+Klick, Shift+Ziehen oder „Rahmen ziehen“ wählt mehrere Elemente. Sie lassen sich gemeinsam verschieben, ausrichten und gleichmäßig verteilen. Unter „Ebenen“ blendest du Bereiche aus oder sperrst sie. Diese Ansicht gilt nur für diesen Computer. Cues und DMX-Werte ändern sich dadurch nicht."
        ],
        [
          "Moving Heads und Zielpunkte",
          "Wähle im Bearbeitungsmodus in 2D oder Vorne einen Moving Head und stelle rechts Montageart, Montagehöhe und Grundausrichtung ein. Fehlt der Pan- oder Tilt-Bereich im Geräteprofil, trage ihn aus der Anleitung ein. Lege mit „Zielpunkt hinzufügen“ zum Beispiel ein Rednerpult an. PGB Light zeigt je Gerät die berechneten Werte oder den Grund, warum der Punkt nicht erreichbar ist. „Als Positionspreset speichern“ legt die Werte als Preset im Lichtpult ab, ohne DMX zu senden. Prüfe die Richtung einmal an der Anlage und kehre Pan oder Tilt bei Bedarf um."
        ],
        [
          "Mehrere Moving Heads gemeinsam ausrichten",
          "Wähle im Bearbeitungsmodus mindestens zwei Moving Heads aus. Rechts stellst du ein, ob alle auf denselben Zielpunkt leuchten, ob eine Seite die andere spiegelt oder ob die Strahlen einen Fächer bilden. Beim Fächer bestimmst du die Breite und ob sich die Strahlen kreuzen. Der Plan zeigt die berechneten Linien und Lichtflächen. „Als Positionspreset speichern …“ legt nur Pan und Tilt als Preset im Lichtpult ab. Nicht erreichbare Geräte werden genannt und nicht gespeichert. An die Scheinwerfer wird dabei nichts gesendet."
        ],
        [
          "LED-Bars, PARs und Profilscheinwerfer",
          "Leisten erscheinen in ihrer Länge, mit einem Feld für jedes Segment, das der eingestellte DMX-Modus einzeln steuert. PARs, Stufenlinsen- und Profilscheinwerfer zeigen ihre Lichtrichtung. Wählst du ein Gerät aus, siehst du seine berechnete Ausleuchtungsfläche in 2D, Vorne und 3D. Abstrahlwinkel und Länge kommen aus dem Geräteprofil. Steht dort „angenommen“, trage die Werte aus der Anleitung ein."
        ],
        [
          "Kabel ziehen: was steht wo, welches Kabel läuft wohin",
          "Alles liegt auf einer Seite: Öffne „Bühne und Kabel“ und drücke „Bearbeiten“. Unter „Hinzufügen“ stehen zuerst Steckdosen, Verteiler, DMX-Interface, Splitter und Kabelwege, danach alle anderen Objekte. Wähle dann eine Kabelart und klicke nacheinander auf zwei Geräte. Klicks auf den Boden dazwischen setzen Knicke, die du später ziehen kannst. „Auswählen“ beendet das Kabelziehen. Klickst du ein Kabel an, stehen rechts Länge, Stecker und Verlegung."
        ],
        [
          "Kabelwege: Kabelkanal, Decke, Traverse und Boden",
          "Stelle Kabelkanal, Bodenkanal, Kabelrinne, Kabelbrücke, Durchbruch oder Traverse in den Plan und gib Länge, Drehung und Höhe über Boden an. Ziehst du einen Knick darauf, rastet das Kabel ein und läuft darin entlang. „Über Kabelwege führen“ sucht den Weg selbst, „Alle Kabel über Kabelwege führen“ macht das für den ganzen Plan. Wände werden nur an einer Tür oder einem Durchbruch gequert. Unter „Verlegung“ wählst du für das ganze Kabel oder für jeden Abschnitt einzeln: auf dem Boden, im Kabelkanal, an der Wand, an der Decke, an der Traverse, unter der Bühne oder frei gehängt. Im Plan hat jede Art ihre eigene Linie, und die Höhen zählen bei der Länge mit. Klickst du einen Kabelkanal oder eine Traverse an, siehst du alle Kabel darin."
        ],
        [
          "Stecker und feste Gerätekabel",
          "Bei jedem Kabel wählst du für beide Enden den Stecker aus Bildern, zum Beispiel XLR, Schuko, powerCON, CEE oder RJ45. „Für alle Kabel dieser Art übernehmen“ setzt ihn überall. Hat ein Gerät ein fest angeschlossenes Kabel, klicke das Gerät an und wähle „+ Festes Kabel am Gerät …“. Trage Länge und Stecker ein, bei zwei Kabeln auch Eingang und Ausgang. Für gleiche Geräte übernimmst du das mit einem Klick. Das feste Kabel erscheint im Plan und wird von der nötigen Länge abgezogen. Reicht es allein, steht kein Zusatzkabel auf der Packliste."
        ],
        [
          "Stecker aus den Gerätedaten",
          "Steht im Geräteprofil oder im Datenblatt, welche Stecker ein Gerät hat, trägt PGB Light sie im Kabelplan selbst ein. Diese Felder haben ein Schloss und lassen sich dort nicht ändern. Hat ein Gerät 3- und 5-polige XLR-Buchsen, wählst du zwischen den beiden. Was nicht belegt ist, bleibt frei wählbar. Ist dein Gerät anders ausgestattet, drücke „Gerät duplizieren und Stecker ändern …“. Es entsteht eine eigene Kopie in der Gerätebibliothek, auf Wunsch gleich für alle gleichen Geräte. DMX-Adresse, Szenen und Effekte bleiben gleich. In der Gerätebibliothek findest du die Stecker eigener Geräte unter „Technik und Pixel“."
        ],
        [
          "Kabellänge und Inventar",
          "Die Länge wählst du mit − und + in üblichen Schritten oder über „Andere Länge …“. Unter „Kabel aus dem Inventar“ ordnest du dem Plan ein echtes Kabel zu. Die Liste zeigt zuerst, was in Art, Länge und Stecker passt, und sagt bei den anderen, warum nicht. Ohne Auswahl steht rechts unter „Inventar“, wie viele Kabel schon da sind und was noch fehlt. „Passende Kabel zuordnen“ verteilt den Bestand auf einmal. „Diese Kabel im Inventar anlegen …“ legt fehlende Kabel mit Kennung, Länge und Steckern an."
        ],
        [
          "Kabeletiketten",
          "„Kabeletiketten …“ öffnet den Etiketteneditor mit allen zugeordneten Kabeln und der Vorlage „Kabel im Plan (Start und Ziel)“. Auf dem Etikett stehen die Kennung aus dem Inventar, der Name im Plan, die Länge, Start, Ziel und der QR-Code. Voreingestellt sind zwei Etiketten je Kabel, eins für jedes Ende. Größe und Aufbau änderst du wie bei jedem anderen Etikett. Nach dem Scannen zeigt das Inventar auch, wo das Kabel im Plan liegt."
        ],
        [
          "Kabelplan: Hinweise, Packliste und Druck",
          "Bei einer Steckdose trägst du Stromkreis und Absicherung ein, bei einem Gerät die Leistung. Ohne Auswahl zeigt die rechte Seite, was fehlt oder nicht passt: Geräte ohne Strom oder DMX, zu kurze Kabel, zu viele Geräte an einer DMX-Linie, überlastete Stromkreise. „DMX-Verkabelung vorschlagen“ zieht die DMX-Kabel vom Interface aus auf kurzem Weg. „Kabelplan drucken …“ gibt Plan, Kabelliste und Packliste aus. Der Kabelplan ist nur Planung und ändert nichts an der DMX-Ausgabe. Die elektrische Anlage prüft eine Elektrofachkraft."
        ],
        [
          "Online-Plan: Bühne und Kabel im Web",
          "„Online-Plan …“ lädt den Plan auf die Webseite „Bühne und Kabel“ deiner Organisation. Dafür meldest du dich einmal im Synchronisationszentrum an. Wer bearbeiten darf, kann dort Geräte verschieben, Objekte und Steckdosen hinzufügen oder löschen und Kabel ziehen. Konten mit Leserecht sehen den Plan. Mit „Änderungen holen“ siehst du in der App eine Liste und übernimmst sie oder lässt es. Ändern zwei Personen gleichzeitig, bleiben beide Änderungen erhalten; bei demselben Gerät gilt, wer zuerst gespeichert hat."
        ],
        [
          "Plan im Browser bearbeiten",
          "„Im Browser bearbeiten …“ zeigt einen QR-Code für Tablet, Handy oder einen anderen PC. Dort verschiebst du Geräte, Objekte und Zielpunkte, änderst Höhe, Montageart und Ausrichtung und sendest den Plan zurück. Am PC siehst du eine Liste der Änderungen und übernimmst oder verwirfst sie. Was du inzwischen am PC geändert hast, bleibt stehen. Neue Geräte, Cues und DMX-Werte lassen sich im Browser nicht bearbeiten. Ein Finger verschiebt die Ansicht, zwei Finger vergrößern sie. Im selben WLAN geht das ohne Internet und ohne Anmeldung. Beim ersten Mal warnt der Browser, weil die Seite direkt von diesem PC kommt. Der Link gilt 90 Minuten und für eine Übertragung. Außerhalb des WLANs wählst du „Über das Internet“; dafür ist am PC eine Anmeldung im Synchronisationszentrum als Administrator oder Bearbeitung nötig."
        ],
        [
          "Pan und Tilt an der Anlage prüfen",
          "Zielen Moving Heads an der Anlage in eine andere Richtung als im Plan, wähle das Gerät unter „Bearbeiten“ aus und öffne „Pan und Tilt an der Anlage prüfen …“. Nach deiner Bestätigung leuchtet nur dieser Scheinwerfer und fährt nacheinander zwei Stellungen an. Du gibst jeweils an, wohin der Strahl zeigt. PGB Light berechnet daraus Drehung und Laufrichtung und trägt sie nach deiner Zustimmung ein. Gespeicherte Presets und Cues bleiben unverändert. Dafür muss die DMX-Ausgabe laufen und der Bereich unter dem Gerät frei sein."
        ],
        [
          "Ansicht und Druck",
          "Zoom und Verschieben erleichtern das Arbeiten. In 3D kannst du feste Kameraperspektiven wählen. Speichere die Ansicht als Bild oder drucke den Bühnenplan mit Maßstabsbalken. Über den QR-Code des Bühnenplans kannst du eine freigegebene Ansicht am Handy öffnen."
        ]
      ]
    },
    {id:"szenen",group:"dmx",title:"Cues, Abläufe und Live-Seiten",keywords:"Szene Cue GO Fade Fader Cuelist Szenentaste Startszene Endszene Reihenfolge Ablauf Seite Taste frühere Szenen",
      summary:"Mache aus Presets Cue-Tasten, ordne sie auf Seiten und spiele einen Ablauf mit GO.",
      sections:[
        ["Cue anlegen","Öffne Live und wähle Bearbeiten. Ziehe ein Preset aus der Palette auf die Seite oder wähle Cue aus aktiven Presets. Ein Klick auf die Taste öffnet ihre Einstellungen: Name, Farbe, Ein- und Ausblendzeit, Tastaturtaste und ob der Cue beim Start oder beim Beenden eingeschaltet wird."],
        ["Tasten ordnen","Im Bearbeiten-Modus ziehst du Tasten an ihren Platz und änderst an der Ecke ihre Größe. Tasten, die sich berühren, schalten sich gegenseitig aus. Mit „Ersetzt andere Szenen“ löst ein Cue alle anderen Cues mit dieser Einstellung ab, egal auf welcher Seite sie liegen."],
        ["Ablauf mit GO","Eine Cueliste auf der Seite startet mit GO den nächsten Cue und geht mit Zurück einen Schritt zurück. Cues ohne Haken überspringt GO. Ein Klick auf die Zeit eines Cues ändert Einblend- und Haltezeit, und mit dem Regler unten blendest du von Hand zum nächsten Cue. „Ablauf einlesen …“ unter Ansicht und Optionen legt aus einem Text, einem PDF oder einem Foto eine Seite mit Tasten und Ablauf an."],
        ["Tasten-Seite und Ablauf-Seite","Es gibt zwei Arten von Live-Seiten. Auf einer Tasten-Seite ordnest du Tasten, Fader und Rahmen frei an und löst sie spontan aus. Eine Ablauf-Seite zeigt eine Cueliste über das ganze Fenster: Die Cues stehen in fester Reihenfolge, GO oder die Leertaste startet den nächsten. Im Menü Live legst du beide an. In jeder Zeile stehen Name, Inhalt, Haltezeit und Überblendzeit; mit Haltezeit geht es von selbst weiter. Ziehe Zeilen in eine andere Reihenfolge, ziehe Presets auf einen Cue oder zwischen zwei Cues, fasse Cues zu Gruppen zusammen und starte einen Cue mit Doppelklick. Aus Tasten wird über das Menü Live ein Ablauf und umgekehrt."],
        ["Szenen aus älteren Projekten","Öffnest du ein Projekt mit Szenen, Cue-Listen oder Presets aus einer früheren Version, stehen sie von selbst im Pult: je Cue-Liste eine Live-Seite mit Tasten und Ablauf, die Presets in der Palette. Helligkeit, Farbe, Position und die übrigen Werte bleiben gleich. Frühere Bewegungs- und Farbeffekte werden durch ähnliche Effekte des Pults ersetzt, prüfe sie bei der Probe. Die bisherigen Szenen bleiben zusätzlich unverändert im Projekt gespeichert."]
      ]},
    {id:"lightkey",group:"dmx",title:"Lightkey-Projekt übernehmen",keywords:"lightkeyproj Import Importbericht Montage Position Pixels Vorlage Gottesdienst",
      summary:"Übernimm ein Lightkey-Projekt und prüfe Geräte, Presets und Live-Seiten vor dem Einsatz.",
      sections:[
        ["2D und 3D in der Vorschau","Oben rechts in der Vorschau wechselst du zwischen 2D und 3D, auch mit Strg oder Cmd + Umschalt + V. In 3D dreht Ziehen die Bühne, das Mausrad zoomt, Umschalt und Ziehen verschiebt. Ein Klick wählt ein Gerät, ein Doppelklick auf freie Fläche setzt die Ansicht zurück. Das Kamera-Symbol zeigt feste Blickwinkel, Namen, Rückwand, Nebel und Raumlicht. Die Tiefe rechnet PGB Light aus der Zeichnung; unter Bühne bearbeiten trägst du sie bei „Tiefe in 3D“ selbst ein, zum Beispiel 5 m für die vordere Traverse."],
        ["Objekte auf der Bühne","Unter Bühne bearbeiten stehen rechts über 630 Objekte: Personen, Instrumente, Technik, Bühnenbau, Kirche, Möbel, Pflanzen, Dekoration und Kulissen. Wähle oben eine Art oder suche nach einem Wort wie Weihnachten oder Ostern. Ein Klick stellt das Objekt in echter Größe auf den Bühnenboden, beim Ziehen liegt es dort, wo du loslässt. Alle Objekte haben in 3D einen echten Körper, den die Lichtstrahlen beleuchten. Jedes Objekt ist einfarbig grau; unter Farbe gibst du ihm als Ganzes eine andere Farbe. In 3D drehen dreht sie um die senkrechte Achse, Über dem Boden stellt sie zum Beispiel auf ein Podest. Dieselben Objekte gibt es unter Bühne und Kabel."],
        ["Versionen eines Objekts","Die blaue Zahl auf einem Objekt sagt, wie viele Versionen es davon gibt, zum Beispiel Stuhl, Holzstuhl, Klappstuhl und Bürostuhl. Ein Klick auf die Zahl klappt sie auf. Steht das Objekt schon auf der Bühne, wählst du rechts unter Version ein anderes Bild. Ort, Drehung, Farbe und deine eigene Größe bleiben. Die Suche findet auch die Namen der Versionen."],
        ["Menüleiste und Live-Fenster","Alle Befehle stehen in den Menüs Datei, Bearbeiten, Layout, Steuerung, Ansicht, Fenster und Hilfe: am Mac oben am Bildschirm, unter Windows und im Browser oben im Fenster. Neben den Einträgen steht das Tastenkürzel. Fenster › Neues Live-Fenster zeigt eine Live-Seite in einem eigenen Fenster, zum Beispiel auf einem zweiten Bildschirm. Ansicht blendet Vorschau, Palette, Tasten und Master ein oder aus."],
        ["Geräte gruppieren und Bühne genauer aufbauen","Layout › Geräte gruppieren fasst gewählte Geräte zusammen: Ein Klick wählt alle, ein Doppelklick eines. Strahlrichtung und Strahlfarbe gelten nur für die Vorschau, die Farbe für Scheinwerfer ohne eigene Farbmischung. Beim Bearbeiten der Bühne kopiert Alt und Ziehen ein Objekt, Alt und Zeigen misst den Abstand zur Auswahl, und Namen lassen sich an eine andere Seite des Geräts ziehen."],
        ["Raster und Moving Heads im Lichtpult","Beim Bearbeiten der Bühne und der Live-Seiten rasten Geräte, Objekte und Tasten an den sichtbaren Rasterpunkten oder an Nachbarn ein. Das Raster-Symbol wählt Fein, Mittel oder Grob; Strg oder Cmd beim Ziehen bewegt frei. Im Positions-Kreis ist die Richtung Pan und der Abstand zur Mitte Tilt. Umschalt ändert nur Pan, Alt nur Tilt, Strg schaltet das Rasten ab. Die Skalen darunter, Pfeiltasten, Nummernblock und Mausrad stellen genau ein. Ein Rechtsklick wechselt das Vorzeichen bei gleicher Richtung. Bei mehreren Köpfen legt das Zielsymbol fest, wie sie gemeinsam ausgerichtet werden."],
        ["Lightkey-Projekt importieren","Wähle unter Projekte Projekt öffnen für eine eigene .lightkeyproj-Datei oder importiere im Lichtpult rechts oben über Ansicht und Optionen → Lightkey-Projekt importieren eine .lightkeyproj-Datei. Vorhandene Cues und Seiten bleiben erhalten. Übernommen werden auch das Bühnenbild mit Traversen, Figuren und den Richtungen der Lichtstrahlen. Für ein älteres Projekt holst du es mit Nur das Bühnenbild aus einem Lightkey-Projekt nach."],
        ["Importbericht und Patch prüfen","Öffne Ansicht und Optionen → Importbericht. Prüfe besonders überschneidende Adressen, Pixelreihenfolge und die Montage von Moving Heads. Importierte Spezialeffekte oder Segmente können eine Anpassung benötigen. Steht der Raumplan auf der Seite Bühne nach einem älteren Import auf dem Kopf, drehst du ihn mit Raumplan auf den Kopf stellen um. Virtuelle Universen erlauben die Vorbereitung vor der Zuordnung zur Anlage."]
      ]},
    {id:"live",group:"dmx",title:"Live-Betrieb, Gruppen und Blackout",keywords:"Master Tasten GO Freeze Übergang Flash Freigabe Raumlicht iPad Lichtsteuerung",
      summary:"Bediene die Bühne während der Veranstaltung und behalte Ausgabe, aktiven und nächsten Cue im Blick.",
      picture:["live","Live mit Vorschau, Tasten und Master."],
      sections:[
        ["Regler und Verläufe","Im Bearbeitungsmodus kannst du je Taste, Rahmen oder Cue-Liste die Regler und ihre Grenzen einstellen. 1 entspricht bei Dimmer, Tempo und Fade dem vollen Wert oder dem Faktor eins. Für Fader gibt es ein Maximum in Prozent. Wähle Fade-Kurven je Eigenschaft für abweichende Verläufe."],
        ["Schritte und Blickwinkel","Öffne beim Bearbeiten einer Sequenz Übergang und Takt für einzelne Schritte. Über Kamera und Raum speicherst du in 3D bis zu drei Blickwinkel. Der Sparmodus reduziert die Renderauflösung."],
        ["MIDI-Rückmeldung","Verbinde MIDI und wähle bei MIDI-Rückmeldung den Ausgang deines Controllers. Die Rückmeldung verwendet die gelernten Noten und CC-Nummern. Motorfader können sich bewegen. Nach dem Trennen musst du den Ausgang erneut wählen."],
        ["Vor dem Einlass","Prüfe den Patch, den Ausgang und die wichtigsten Cues. Stell sicher, dass du weißt, wie du die Intensität reduzierst oder zum vorgesehenen Grundlicht zurückkehrst."],
        ["Cues abspielen","Das Licht folgt dem Pult, sobald ein DMX-Interface angeschlossen ist. Beim ersten Mal fragt PGB Light, ob dieser Computer echtes Licht steuern darf. Fehlt bei einem Scheinwerfer der Wert für ruhiges Licht und ist er für dieses Modell dokumentiert, bietet PGB Light ihn mit Quelle zum Übernehmen an. Öffne Live und klicke auf eine Cue-Taste. Ein weiterer Klick auf Live zeigt alle Live-Seiten, die Tasten 1 bis 9 öffnen sie direkt. Tasten, die aneinander liegen, schließen sich gegenseitig aus. Die Leertaste oder GO startet den nächsten Cue im Ablauf. Links steht der Master für die gesamte Helligkeit. Striche zeigen jede 10, die bei 20, 40, 50, 60 und 80 sind kräftiger. Zieh am Regler, mit Umschalt feiner, oder klicke ihn an und tippe eine Zahl, zum Beispiel 20; das geht auch bei allen Fadern und in Design. Darunter klopfst du das Tempo. Solange in der Vorschau „Vorschau“ steht, geht kein Licht an die Anlage. Alle Cues aus schaltet alles aus, was im Pult läuft."],
        ["Regler und eigene Kurven je Taste","Strg oder Cmd und ein Klick auf eine Taste öffnen ihre Einstellungen. Unter Regler auf der Taste wählst du zum Beispiel Tempo, Fade oder Dimmer; das Symbol erscheint auf der Taste und wirkt nur auf diesen Cue. Bei Kurve beim Einblenden und Kurve beim Ausblenden wählst du Eigene Kurve und zeichnest den Verlauf. Eine neue Taste übernimmt, was gerade an ist: aktive Presets und Werte von Hand."],
        ["Live-Seiten bauen","Wähle in Live Bearbeiten. Mit den Symbolen daneben oder einem Rechtsklick legst du Cue-Tasten, Fader, Cuelisten, Rahmen und Texte an, weitere Seiten über Live. Du kannst auch ein Preset aus der Palette auf die Seite oder auf eine Taste ziehen. Ein Klick auf ein Element öffnet rechts seine Einstellungen. Mit der Umschalttaste oder einem aufgezogenen Rahmen wählst du mehrere. Ein Rahmen fasst Tasten zusammen; seine Symbole für Tempo, Fade und Dimmer ziehst du nach oben oder unten, ein Doppelklick setzt sie zurück. Beim Abspielen blendet das Pult große leere Flächen aus, damit die Tasten größer sind; das schaltest du unter Ansicht und Optionen ab. Dort zeigst du auch bis zu drei Seiten nebeneinander."],
        ["Rückgängig","Mit den Pfeilen oben links oder mit Strg+Z oder Cmd+Z nimmst du Änderungen an Seiten, Presets und Cues zurück. Mit der Umschalttaste dazu stellst du sie wieder her. Was gerade auf der Bühne läuft, ist davon nicht betroffen, solange du keinen laufenden Cue änderst."],
        ["Gruppen, Raumlicht und Blackout","Unter Gruppen und iPad findest du Gruppenmaster für Frontlicht, Hintergrund oder Saal, die Raumlicht-Stufen und die iPad-Steuerung. Der Grand Master beeinflusst dokumentierte Intensitäten. Licht aus dunkelt die Showkanäle ab; Moving Heads bleiben dabei in ihrer Position. Sicherheits- und Rettungsbeleuchtung hat ihre eigene unabhängige Anlage. Der lokale Notfallmodus ist ein eigener, vorher eingerichteter Ablauf."],
        ["Tastatur im Live-Betrieb","Schalte Live-Tasten unter Gruppen und iPad erst bewusst am Bedienplatz frei. Kontrolliere das aktive Tastaturprofil vor der Veranstaltung. Zum Bearbeiten oder zur Dienstübergabe schaltest du die Live-Tasten wieder ab."]
      ]},
    {id:"musik",group:"musik",title:"Musikshow, Audio und AutoShow",keywords:"Spotify Systemaudio Audio Mixer Pegel BPM Tap Tempo Party Musikdatei Mikrofon lokale Analyse",
      summary:"Wähle eine Audioquelle, richte Beat-Erkennung ein und bereite eine stroboskopfreie Musikshow vor.",
      picture:["musik","Musikshow mit Audio-Eingang, Tempo, Effektprofilen und Zeitachse."],
      sections:[
        ["OS2L über TCP","Wähle OSC / OS2L als Tempoquelle und öffne den OS2L-Eingang. Gib in der DJ-Software auf demselben Rechner 127.0.0.1 und den angezeigten Port ein. Der Eingang liest Tempo und Beats. Automatische Erkennung und Fernbefehle sind nicht aktiv."],
        ["Musik vom selben Rechner analysieren","Starte deinen Player und öffne die Musikshow. Wähle Systemaudio, wenn dein System es unterstützt. Windows und macOS ab 14.2 können dafür eine Freigabe anzeigen. Alternativ kannst du ein Audiointerface, einen Loopback-Eingang oder eine lokale Musikdatei verwenden.",
          "Starte die Audioquelle und prüfe am Pegel, ob ein Signal ankommt.",
          "Wähle ein Veranstaltungsprofil, passende Geräte und eine Farbpalette.",
          "Kontrolliere Tempo, Helligkeitsgrenzen und Bewegungsbereiche in der Vorschau. Die physische Ausgabe wird separat gestartet."],
        ["AutoShow und Bedienung","Nutze Beat-Sync, Tap Tempo oder eine unterstützte externe Tempoquelle. Passe Geschwindigkeit und Intensität im Musikbereich an. Mit Pause oder Freeze kannst du die Effekte anhalten. Freigaben und sichere Grundzustände bleiben wirksam. Sensible Spezialeffekte müssen bewusst lokal bedient werden."],
        ["Wellenform und Musik-Zeitachse","Lade eine zulässige lokale Datei und berechne bei Bedarf die Wellenform. Platziere Cues, Presets oder Effektmarken auf der Zeitachse. Cues mit eigenen Effekten stehen dort nicht zur Wahl. Teste den Ablauf in der Vorschau. Projektzeitmarken werden gespeichert, während Audiodateien lokal bleiben."]
      ]},
    {
      "id": "ambient",
      "group": "musik",
      "title": "Folienfarben aus GottesdienstRegie",
      "keywords": "regie.local Ambiente Lichtoperator jetzt als nächstes Sofort-Farbe zwei Farben Pipette Zertifikat HTTPS",
      "summary": "Übernimm die Farben der aktuellen Präsentation für ausgewählte Ambiente-Scheinwerfer.",
      "picture": [
        "ambient",
        "Folienfarben mit Verbindung, aktuellen Einstellungen und Auswahl der Scheinwerfer."
      ],
      "sections": [
        [
          "Die Rechner verbinden",
          "PGB Light und GottesdienstRegie müssen im selben lokalen Netzwerk sein.",
          "Öffne am Windows-Rechner in GottesdienstRegie Einstellungen → Anzeige & Web-Steuerung und aktiviere Lichtoperator.",
          "Öffne in PGB Light Folienfarben. Verwende regie.local oder die in GottesdienstRegie angezeigte Adresse und wähle Verbinden.",
          "Erlaube auf dem Mac gegebenenfalls den Zugriff auf das lokale Netzwerk. Gleiche den angezeigten Zertifikats-Fingerabdruck mit GottesdienstRegie ab, bevor du das Ambiente während einer Veranstaltung einsetzt."
        ],
        [
          "Scheinwerfer und Farbverlauf auswählen",
          "Öffne die Einstellungen auf der Folienfarben-Seite, wähle die vorgesehenen Ambiente-Scheinwerfer und aktiviere Ambiente folgt den Folien. Stelle die höchste Helligkeit und Überblendzeit ein. Prüfe vor Publikum zuerst die Zuordnung und den Grundzustand."
        ],
        [
          "Jetzt, Als Nächstes und eigene Farben",
          "Unter der Farbe steht ihre Quelle. Bei einer weiter entfernten Vorschau kann die Seite die zuletzt bekannte Farbe des Elements zeigen. Mit Farbe anpassen speicherst du einen eigenen Farbwert oder wählst Kein Ambiente. Zwei Farben werden gemischt oder abwechselnd auf die ausgewählten Scheinwerfer verteilt."
        ],
        [
          "Einmalige Farbe und Störung",
          "Sofort-Farbe gilt bis Zurück zu den Folien. Du kannst festlegen, was bei einer neutralen Folie und im Vor- oder Nachprogramm passiert. Prüfe bei einem Verbindungsabbruch Netzwerkfreigabe, Lichtoperator und die Adresse. Vergleiche nach einem Zertifikatswechsel den neuen Fingerabdruck am Regie-Rechner."
        ]
      ]
    },
    {id:"timecode",group:"musik",title:"Timecode und DJ-Synchronisation",keywords:"MIDI MTC LTC SMPTE OSC Link OS2L Offset Framerate Bridge 25 29.97 DF",
      summary:"Synchronisiere Zeitmarken oder Tempo mit einer lokalen Audio- oder Controller-Quelle.",
      sections:[
        ["LTC und MIDI Timecode","Öffne in der Musik-Zeitachse die Timecode-Einstellungen. Wähle MIDI Timecode oder eine zulässige LTC-Audioquelle und stelle die passende Bildrate ein. Die Anzeige zeigt, wenn ein Signal erkannt wird. Prüfe Startversatz und Zeitsprünge zuerst anhand der Vorschau.",
          "Vergleiche Bildrate und Startzeit mit dem Zuspieler.",
          "Lasse die Quelle anlaufen und beobachte den Empfang in PGB Light.",
          "Teste mindestens einen Sprung zu einer späteren Marke und den Wiederanlauf nach einem Signalverlust."],
        ["Tempo und externe Controller","Tap Tempo und unterstützte MIDI- oder OSC-Steuerung sind unabhängig von der absoluten Zeitposition. Für Ableton Link und OS2L gibt es eine optionale lokale Bridge. Prüfe die Dokumentation zu deiner DJ-Software und verwende ausschließlich unterstützte Schnittstellen."],
        ["Widersprüchliche Ausgabe vermeiden","Falls eine weitere Lichtsteuerung läuft, weise Geräte und Netzwerkausgänge so zu, dass sie nicht gleichzeitig von zwei Quellen gesteuert werden. Kontrolliere einen Wechsel zuerst ohne Publikum."]
      ]},
    {id:"inventar",group:"betrieb",title:"Inventar, QR-Codes und Zuordnungen",keywords:"Bestand Gerät Kabel Label Objekt Seriennummer Lager Standort Historie Foto",
      summary:"Erfasse physische Geräte und Kabel und verknüpfe sie mit einer Showinstallation.",
      picture:["inventar","Inventar und Infrastruktur mit Bestand, Zuordnung und Betriebsansichten."],
      sections:[
        ["Objekte erfassen","Öffne Inventar und lege Geräte, Kabel oder Lagerorte an. Nutze stabile Kennungen, Inventarnummern und bei Bedarf die Seriennummer. Bewahre historische Einträge für Organisation und Wartung auf. Über einen Objektnamen oder die Kennung kannst du den Eintrag später wieder finden."],
        ["Gerät zuordnen oder austauschen","Patch-Zuordnung verbindet ein physisches Gerät mit einer Geräteposition im Projekt. Gleiche vorher Profil und realen Modus ab. Beim Austausch dokumentierst du, welches Objekt übernommen wurde. Prüfe anschließend das Gerät und seinen zugeordneten Patch."],
        ["Etikett scannen","Öffne in der Software QR-Code scannen und wähle Kamera oder Bilddatei. Du kannst einen aufgedruckten Code auch eingeben. Ein dauerhaftes Inventaretikett führt zur Geräteinformation in der App. Für eine Handyprüfung erzeugst du separat einen befristeten Prüf-Link."]
      ]},
    {id:"infrastruktur",group:"betrieb",title:"Kabelbestand und Anlagenplan im Inventar",keywords:"Kabel Stromkreis Schaltplan Stromversorgung Netzwerk IP VLAN Position Traverse",
      summary:"Dokumentiere Kabelverbindungen, Positionen, Stromkreise und Netzwerkteilnehmer im Plan.",
      sections:[
        ["Verbindungen dokumentieren","Kabel planst du unter „Bühne und Kabel“. Das Inventar hält fest, welche Kabel und Geräte du wirklich besitzt. Öffne dort „Verkabelung“ oder „Anlagenplan“. Erfasse Geräteanschlüsse und Kabelenden im Inventar. Ordne Signalart und Verbindung zu. Kontrolliere die beiden Endpunkte und beschrifte das Kabel passend zum Plan."],
        ["Anlagenplan","Platziere Objekte in der Planansicht und vergleiche Lage, Traversen und Kabelwege mit dem Aufbau. Nutze getrennte Planstände für Vorschläge und aktive Installation. Der Plan ist eine Dokumentation. Lasten und Aufbau müssen fachlich vor Ort geprüft werden."],
        ["Strom und Lichttechnik-Netzwerk","Erfasse Stromkreise, zugeordnete Verbraucher und technische Angaben. Nutze die Stromübersicht für die Plausibilitätskontrolle. In der Netzwerkansicht dokumentierst du unter anderem IP-Zuordnungen und bei Bedarf VLANs. Prüfe bei Netzwerkausfall auch die tatsächliche Konfiguration am Switch und Node."]
      ]},
    {id:"wartung",group:"betrieb",title:"Wartung, Ausleihe, Beschaffung und Rollen",keywords:"Frist Wartungsdatum Prüftermin Rückgabe Ausleihe Budget Einkauf Inventar Anmeldung Zugriff SQLite",
      summary:"Verfolge Geräteverfügbarkeit, Prüfungen, Ausleihen und Beschaffung mit den passenden Inventarrechten.",
      sections:[
        ["Wartung und Prüfungen","Unter Wartung und Prüfungen erfasst du Art, Befund, Person, Datum und nächsten Termin. Dokumentiere Mängel und den Zustand des Objekts. Gezielte Gerätesperren oder Freigaben werden mit den dafür vorgesehenen Aktionen und Rollen verwaltet."],
        ["Ausleihe und Rückgabe","Vormerken, Ausgabe und Rückgabe sind getrennte Schritte. Wähle das Material und kontrolliere den Bestand bei der Ausgabe. Dokumentiere bei der Rückgabe Zustand und fehlende Teile, damit sie im Bestand auffallen."],
        ["Beschaffung","Lege einen Bedarf an. Je nach Berechtigung erfasst du Kosten, Bestellung, Lieferung und Inventarisierung. Vergleiche geplante und tatsächliche Angaben."],
        ["Konten und Sicherung","Unter Benutzer und Rechte verwaltest du persönliche Inventarkonten und Rollen. Lesezugriff erlaubt das Nachschlagen und Drucken. Bearbeitung, Wartung, Ausleihe und Beschaffung setzen die passenden Rollen voraus. In der Änderungshistorie siehst du die zuletzt protokollierten Vorgänge. Sichere die lokale SQLite-Inventardatenbank über die dafür vorgesehene Funktion."]
      ]},
    {id:"veranstaltungen",group:"betrieb",title:"Veranstaltung, Lichttechnik-Check und Dienstübergabe",keywords:"Einsatz Organisation Übergabe Ablauf Check Störungsbericht Mannschaft Ereignis",
      summary:"Organisiere Veranstaltungen, halte die Prüfung vor dem Einlass fest und übergib den Betrieb nachvollziehbar.",
      sections:[
        ["Veranstaltung anlegen","Erfasse Veranstaltung, Datum, Ort und Zuständigkeit. Markiere bei Bedarf den aktuellen Termin. Nutze die Ansichten für Lichttechnik-Check, Dienstübergabe und Störungen, um Einträge für die gewählte Veranstaltung zu finden."],
        ["Check vor Publikum","Prüfe nacheinander Pult und Projekt, Interfaces, Universen, die erste und letzte Szene und den vereinbarten Grundzustand. Dokumentiere Auffälligkeiten mit Befund, Zuständigkeit und Folgemaßnahme."],
        ["Dienstübergabe und Nachbereitung","Übergebe aktuelle Szene und Ausgabezustand, offene Aufgaben und die nächste Aktion. Halte Störungen mit Zeitpunkt und beobachtetem Verhalten fest. Detaillierte Einzelbefunde und Fotos erfasst du unter Protokolle."]
      ]},
    {id:"protokolle",group:"betrieb",title:"Prüfprotokolle, Befunde und Fotos",keywords:"Geräteprüfung Ergebnis Mangel Folgemaßnahme Bericht Bild Anhänge Wartung",
      summary:"Lege allgemeine oder gerätebezogene Protokolle an und speichere sie mit nachvollziehbaren Befunden.",
      picture:["protokolle","Protokollablage mit Gerätefilter, QR-Funktion und Druckausgabe."],
      sections:[
        ["Protokoll erstellen","Öffne Inventar und Betrieb → Protokolle, wähle ein Gerät oder allgemeinen Bezug und starte ein neues Protokoll. Wähle Geräteprüfung, Wartung, Veranstaltung, Übergabe, Störung oder Allgemein. Ein Gerät kannst du auch über seine Geräteakte im Inspector oder Inventar öffnen.",
          "Trage Datum, Titel, Person und bei Bedarf Ort und Veranstaltung ein.",
          "Wähle je Prüfpunkt das Ergebnis. Halte bei einem Mangel fest, was beobachtet oder gemessen wurde und welche Folgemaßnahme vereinbart wurde.",
          "Füge bis zu drei Fotos hinzu. Beschrifte Bilder mit Stelle und Blickrichtung. Speichere den Entwurf oder setze den Status auf Dokumentiert."],
        ["Ergebnis richtig verwenden","Offen hält einen noch ausstehenden Punkt fest. Nicht geprüft kennzeichnet eine bewusst ausgelassene Prüfung. Nicht zutreffend gehört zu einem Punkt ohne Bezug zum Objekt. Dokumentiert bestätigt die Ablage des Eintrags. Eine Gerätesperre oder Freigabe erfolgt separat."],
        ["Wiederfinden und drucken","Filtere nach Protokollart oder Objekt. Öffne einen Eintrag über den Titel. Die Druckvorschau enthält Befunde, Folgemaßnahmen, Fotos und ein Unterschriftsfeld. Wähle Drucken oder Als PDF speichern. Bei parallelen Änderungen kannst du die gespeicherte Revision neu öffnen oder deine Fassung als Kopie sichern."]
      ]},
    {id:"pruefportal",group:"betrieb",title:"Prüfportal am Handy und Prüf-Links",keywords:"Website Smartphone Kamera WLAN QR-Link Foto Hochladen Link abgelaufen Port 4398 HTTPS",
      summary:"Erfasse Prüfungen am Handy und übertrage das Protokoll in die Geräteakte.",
      picture:["pruefportal","Mobiles Formular mit Gerätebezug, Pflichtangaben und einem ausgefüllten Beispielbefund."],
      sections:[
        ["Prüf-Link und QR-Code erstellen", "Für das standardmäßige HTTPS-Prüfportal melde dich im Synchronisationszentrum mit Bearbeitungsrechten an. Aktiviere bei Bedarf unter Einstellungen die Profi-Ansicht, damit Protokolle und Synchronisationszentrum in der Navigation erscheinen.", "Öffne Protokolle, wähle das Gerät oder Allgemeine Protokolle und öffne Prüf-Link und QR-Code.", "Wähle die Protokollart. Scanne den erzeugten QR-Code mit der Smartphone-Kamera oder kopiere den Link.", "Der Link gilt zwei Stunden und ist für eine Einreichung vorgesehen. Für die Eingabe am Handy wird kein Inventarkonto benötigt."],
        ["Formular ausfüllen und Fotos hinzufügen", "Kontrolliere den Gerätebezug oben auf der Seite. Fülle Name, Datum, Ergebnis und Befunde aus. Nutze Foto aufnehmen oder Fotodateien hinzufügen für bis zu drei Bilder. Eine Beschriftung mit Bauteil und Blickrichtung erleichtert die Zuordnung."],
        ["Speichern, ID und PDF", "Wähle Protokoll speichern und warte auf die Protokoll-ID. Nach der Einreichung steht die Druckansicht am Handy zur Verfügung. Am Rechner findest du den Eintrag unter Protokolle. Dort kannst du ihn aus der Geräteakte öffnen oder als PDF speichern."],
        ["Wenn das Portal hakt", "Ein ungültiger, abgelaufener oder widerrufener Link muss neu erstellt werden. Prüfe bei Verbindungsfehlern die Internetverbindung am Handy sowie die Anmeldung am PGB-Light-Rechner. Bleibe bei einer unterbrochenen Übertragung im geöffneten Tab. Bei einem eigenen HTTPS-Portal gelten dessen Netzwerkzugang und Adresse."]
      ]},
    {id:"drucken",group:"werkzeuge",title:"Druckzentrum, PDF und Etiketten",keywords:"Etiketteneditor Druckauftrag Vorschaubild DIN A4 Kalibrierung QR Code128",
      summary:"Wähle Inhalt, Seitenformat und Vorlage aus und kontrolliere den Ausdruck vor der Ausgabe.",
      picture:["druck","Druckzentrum mit DMX-Patch-Vorschau, Ausgabeumfang und PDF-Schaltfläche."],
      sections:[
        ["Bericht vorbereiten","Öffne das Druckzentrum oder die Druckvorschau direkt in Patch, Inventar oder Protokoll. Wähle die Berichtsdaten, Spalten und Auswahl. Stelle Papierformat, Ausrichtung, Ränder und Dokumentkopf ein. Blättere durch die Seitenvorschau und prüfe, ob Inhalte vollständig sichtbar sind."],
        ["Drucken und PDF","Wähle alle Seiten, die aktuelle Seite oder einen Seitenbereich. In der Desktop-App speichert Als PDF speichern eine eigene Datei. Im Browser nutzt du die Druckfunktion des Systems. Bei Protokollen kannst du Fotos bei Bedarf im Druckzentrum abwählen."],
        ["Etikett entwerfen und kalibrieren","Öffne den Etiketteneditor aus dem Inventar. Ziehe Kennungen, QR-Code, Barcode oder Text auf das gewählte Format. Teste zuerst den maßhaltigen Ausdruck. Miss die Referenzlinie des Kalibrieretiketts und scanne den gedruckten Code. Bei abweichenden Maßen kontrolliere die Skalierung und das im Drucker gewählte Medium."]
      ]},
    {id:"assistent",group:"werkzeuge",title:"LUMI, Fotos und Profilanalyse",keywords:"LUMI KI-Helfer AI helper Assistent Frage Fehler Befehl Effekt Bühne Namen aufräumen Bild-KI Ollama KI PDF OCR Tesseract Modell Handbuch Quellen Profil Entwurf Handy Foto Kamera QR Typenschild Display Ablauf Grundriss Szene beschreiben Projekt prüfen",
      summary:"Frag LUMI nach deinem Projekt, lass dir bei Fehlern helfen und bereite Bühne, Licht und Effekte mit Worten vor.",
      sections:[
        ["Lichtdiagnose","Frag „Warum leuchtet Front 1 nicht?“ oder wähle Lichtdiagnose. LUMI zeigt die Zuordnung, aktive Cues, Presets, manuelle Werte und bei laufender Ausgabe den letzten DMX-Frame. Ändere einen Wert im Pult und wähle Erneut vergleichen. Stromversorgung und das Licht vor Ort musst du selbst prüfen."],
        ["Szenenvergleich","Schreibe „Vergleiche Predigt mit Einzug“ oder wähle zwei Cues unter Szenenvergleich. Wähle einen Zeitpunkt, um Effekte und Sequenzen zu vergleichen. Beide Cues werden getrennt mit sofortigem Start in der Vorschau berechnet. Das Live-Licht bleibt unverändert."],
        ["LUMI: fragen und Befehle geben", "Öffne LUMI mit dem Roboter-Symbol oben rechts, im Menü „Hilfe“ oder mit Strg/Cmd+Umschalt+K. Schreib einfach, was du wissen willst oder brauchst.", "Fragen: „Welche Geräte hängen an Universum 1?“ oder „Wo ist die Szene Predigt?“. Die Antwort stammt aus deinem Projekt. Ein Klick auf eine Zeile öffnet die Stelle.", "Licht ändern: „Mach die Predigt etwas wärmer“. Du siehst Vorher und Nachher.", "Geräte direkt einfärben: „PAR 1 bis PAR 4 blau“ oder „LED-Bars auf 50 %“ ergibt eine neue Taste auf der Seite „Entwürfe“.", "Effekte: „Lauflicht mit Blitz in Rot und Dunkelblau“. Art, Geräte, Farben und Tempo änderst du in der Vorschau.", "Geräte platzieren: „Stell 6 PARs auf die Fronttraverse“. Du siehst die neuen Plätze im Plan.", "Weitere Befehle: Geräte umbenennen, in eine Gruppe nehmen oder gleiche Geräte hinzufügen.", "Jeder Vorschlag gilt erst nach „Übernehmen“. „Rückgängig“ nimmt ihn zurück. LUMI kann selbst kein Licht live steuern und löscht nichts.", "Tippfehler liest er mit und sagt dir, was er verstanden hat. Fehlt ihm etwas, fragt er nach und bietet Antworten zum Anklicken an; du kannst auch einfach weiterschreiben. Für jede Antwort nimmt er sich mindestens fünf Sekunden.", "Eine eigene Nachricht änderst du mit dem Stift daneben oder mit der Pfeiltaste nach oben. Danach geht das Gespräch ab dieser Stelle neu weiter. Bereits übernommene Änderungen bleiben und lassen sich weiter zurücknehmen."],
        ["Bedienungsanleitung und andere Dateien auswerten", "Füge Dateien mit der Büroklammer hinzu, ziehe sie in LUMI oder füge sie mit Strg/Cmd+V ein. Möglich sind PDF, Bilder und Textdateien bis 25 MB.", "PGB Light zeigt die gefundenen DMX-Modi und die passenden Geräte deines Projekts. Danach gehen deine Fragen an die Datei, zum Beispiel „Wie stelle ich die Adresse ein?“. Das klappt auch bei englischen Anleitungen.", "Unter jeder Antwort kannst du die Stellen in der Datei mit Seitenzahl aufklappen. Vergleiche wichtige Werte damit. Ohne geladene KI zeigt PGB Light nur diese Stellen.", "„Geräteprofil erstellen …“ übernimmt die Datei in die Profilanalyse. Das Kreuz an der Datei beendet die Fragen dazu. Dateien verlassen den Computer nicht und werden nicht im Projekt gespeichert. Während der DMX-Ausgabe werden keine Dateien gelesen."],
        ["Im Internet nachsehen", "Weiß LUMI etwas nicht oder schreibst du „Such im Internet nach …“, fragt er zuerst um Erlaubnis. Er fragt jedes Mal neu.", "Die Karte zeigt genau den Text, der gesendet wird. Du kannst ihn vorher ändern. Aus deinem Projekt wird nichts übertragen.", "„Erlauben“ sucht bei Wikipedia, DuckDuckGo und in der Open Fixture Library. „Ablehnen“ sendet nichts.", "Die Antwort nennt ihre Quellen. Ein Klick auf eine Nummer oder einen Link öffnet die Seite im Browser.", "Schreibst du einen Link in deine Nachricht, liest er nach deiner Erlaubnis diese Webseite oder PDF und beantwortet Fragen dazu.", "Unter Einstellungen → KI schaltest du „Im Internet nachsehen“ ganz aus."],
        [
          "Antworten bewerten: LUMI lernt",
          "Beim Öffnen begrüßt dich LUMI und schlägt jedes Mal andere Fragen und Befehle vor, passend zu deinem Projekt. Knöpfe mit einem Pfeil nach rechts oben führen aus dem Gespräch heraus, zum Beispiel ins Handbuch oder zu einem Gerät.",
          "Solange er arbeitet, zeigt er jeden Schritt. Der Knopf neben dem Textfeld beendet die Antwort.",
          "Unter jeder Antwort kannst du sie kopieren, neu generieren oder mit Daumen hoch und runter bewerten. Bei einer schlechten Antwort sagst du, was gemeint oder richtig war.",
          "Korrekturen und gute Antworten nutzt PGB Light bei ähnlichen Fragen. Das Sprachmodell selbst wird nicht verändert.",
          "Bist du im Synchronisationszentrum angemeldet, speichert PGB Light das Gelernte in der Cloud eurer Organisation und alle im Team profitieren davon. Schreibe deshalb nichts Vertrauliches in eine Korrektur. Ob du kurze oder lange Antworten magst, bleibt auf deinem Computer.",
          "Unter Einstellungen → KI siehst du alles Gelernte, löschst es und schaltest das Lernen oder die Cloud ab."
        ],
        ["Fehlerhilfe: ein Gerät leuchtet nicht", "Schreib zum Beispiel „PAR 5 leuchtet nicht“ oder „MH 1 flackert“. PGB Light prüft zuerst selbst, was im Projekt steht: Ausgabe, Master, Wert vom Pult, doppelte Adressen, Kabel und Stromkreis aus dem Kabelplan. Danach fragt es dich Schritt für Schritt nach dem, was nur du am Gerät siehst. Zieh vor Arbeiten am Gerät den Netzstecker und öffne es nicht selbst."],
        ["Bühne beschreiben, auch mit Foto", "Aus „Band links, Kanzel rechts, 40 Stühle“ wird ein Bühnenplan mit Objekten. Im Vorschlag wählst du ab, was nicht passt, und änderst die Anzahl. Mit dem Kamera-Knopf und „Bühnenaufbau“ liest die Bild-KI die Objekte aus einem Foto. Fotografiere die Bühne gerade von vorne. Die Plätze sind geschätzt, prüfe sie im Plan."],
        ["Effekt beschreiben", "Aus „langsame blaue Welle von links nach rechts“ wird ein Effekt. Im Vorschlag läuft er als Vorschau. Du änderst dort Geräte, Art, Tempo, Farbe und Richtung. Nach „Übernehmen“ liegt der Cue auf der Live-Seite „Entwürfe“ und ist noch aus. „In Design anpassen“ öffnet alle Regler."],
        ["Namen aufräumen", "Schreib „Namen aufräumen“ und wähle Geräte, Cues oder Gruppen. Für Geräte wählst du ein Muster, zum Beispiel „PAR 1“ oder „Front PAR 1“. Jede Zeile lässt sich ändern oder abwählen. Doppelte Namen sind markiert."],
        ["Bild-KI für Fotos laden", "Die Bild-KI erkennt Geräte und den Bühnenaufbau auf Fotos. Sie ist freiwillig und lädt nur, wenn du unter Einstellungen → KI auf „Bild-KI herunterladen“ klickst (etwa 3 GB). Empfohlen sind 16 GB Arbeitsspeicher. Ein Foto kann ein paar Minuten dauern. Für Macs mit Intel-Prozessor gibt es sie nicht. Fotos verlassen den Computer dafür nicht."],
        ["Eingebaute KI vorbereiten", "Beim ersten Öffnen erklärt PGB Light die KI und fragt, ob du sie verwenden möchtest. Bei „KI verwenden“ lädt das Sprachmodell im Hintergrund (etwa 2,5 GB). Unter Einstellungen → KI prüft PGB Light RAM, logische Prozessoren und freien Speicher. LUMI Basic (4B) ist voreingestellt. Standard (8B) wird ab etwa 16 GiB RAM und sechs logischen Prozessoren empfohlen, Pro (14B) ab etwa 24 GiB und acht. Wähle eine Stufe und lade das Modell bei Bedarf separat herunter. Vorhandene Modelle bleiben erhalten. LUMI arbeitet auch ohne den Download, versteht dann aber weniger. Unter Einstellungen → KI siehst du den Fortschritt und kannst den Download steuern. Nach dem Download verarbeitet die eingebaute KI Anfragen lokal. Ollama kann optional ebenfalls genutzt werden."],
        ["Geräteprofil aus Herstellerunterlagen", "Öffne Gerätebibliothek → Mit KI erstellen. Füge die PDF-Datei, ein Foto oder einen Screenshot der DMX-Tabelle hinzu. Kontrolliere erkannte DMX-Modi, Kanalnummern, Wertebereiche und Belege. Korrigiere Mängel anhand der Anleitung, bevor du ein Profil an der Anlage einsetzt."],
        ["Eigene Dokumente und Korrekturen", "Unter „LUMI für Dokumente“ kannst du mit passenden Dokumenten und Bildern Fragen stellen. PDF-Text und Texterkennung sind eingebaut. Bestätigte Korrekturen lassen sich im lokalen Wissen wiederverwenden. Während der DMX-Ausgabe pausiert die aufwendige Profilanalyse."],
        ["Foto mit dem Handy aufnehmen", "Neben jedem Bildfeld steht „Mit Handy aufnehmen“. Scanne den QR-Code mit der Handy-Kamera, nimm das Foto auf und sende es. Es erscheint direkt im Bildfeld am PC. Der Code gilt zehn Minuten, nur für dieses Feld und nur einmal. Das Handy verkleinert das Foto und entfernt Standortdaten. Im selben WLAN geht es direkt an den PC, ohne Internet und ohne Anmeldung. Beim ersten Mal warnt der Browser, weil die Seite direkt von diesem PC kommt: auf dem iPhone „Details anzeigen“ und „diese Website besuchen“, auf Android „Erweitert“ und „Weiter“. Öffnet sich die Seite nicht, prüfe, ob das Handy im selben WLAN und nicht im Gastnetz ist. Sonst wähle „Über das Internet“. Dafür ist am PC eine Anmeldung im Synchronisationszentrum als Administrator oder Bearbeitung nötig; das Foto wird verschlüsselt übertragen und nach der Übernahme online gelöscht."],
        ["Gerät per Foto prüfen", "Im Patch liest „Gerät per Foto prüfen …“ das Typenschild oder die DMX-Anzeige. Du siehst passende Geräteprofile und den Vergleich von Adresse und Kanalzahl mit dem Patch. Vergleiche die Zahl kurz mit dem Foto und korrigiere sie bei Bedarf im Feld. Am Patch ändert sich nichts von allein."],
        ["Projekt prüfen", "Im Patch sucht „Projekt prüfen“ nach fehlenden Adressen, doppelt belegten Kanälen, fehlenden Ausgängen, gesperrten Profilen und fehlenden Montageangaben. „Öffnen“ führt zur passenden Stelle. Die Prüfung arbeitet mit festen Regeln. Mit geladener KI lässt sich das Ergebnis zusätzlich erklären."],
        ["Szene beschreiben und Ablauf einlesen", "„Szene beschreiben …“ macht aus Worten wie „warm und ruhig für die Predigt“ einen Vorschlag für Helligkeit und Farbe je Gruppe. „Ablauf einlesen …“ macht aus Text, PDF oder Foto eine Seite mit Ablauf und schlägt vorhandene Cues mit passendem Namen vor. Ohne geladene KI arbeiten beide mit Stichwörtern. Ändere die Werte im Fenster und übernimm sie dann. Position, Effekte, Strobe und Nebel bleiben unverändert, und nichts wird dadurch eingeschaltet. Es entstehen Cues auf einer eigenen Live-Seite; vorhandene Cues bleiben, wie sie sind."],
        ["Grundriss aus Foto", "Unter Bühne und Kabel findest du unter „Bearbeiten“ im Menü „Mehr“ den Knopf „Grundriss aus Foto …“. Fotografiere eine Zeichnung, zum Beispiel den Fluchtplan, ziehe die vier Punkte auf die Raumecken und trage Breite und Länge ein. PGB Light entzerrt den Plan und schlägt Wände und beschriftete Bereiche vor. Du wählst aus, was übernommen wird. „Rückgängig“ nimmt alles zurück. Ein Foto vom Saal selbst lässt sich nicht auswerten."],
        ["Leuchtziffern lesen", "Bei „Gerät per Foto prüfen …“ werden Leuchtziffern und LCD-Ziffern Strich für Strich gelesen. Im Foto siehst du den gefundenen Bereich. Ist die Lesung unsicher, nennt PGB Light die Zahl nur als Vermutung und trägt keine Adresse ein. Ziehe dann im Foto einen Rahmen um die Ziffern oder gib die Adresse selbst ein. Am besten klappt es, wenn du nah und gerade vor der Anzeige stehst und sich nichts darin spiegelt. Während der DMX-Ausgabe werden keine Bilder ausgewertet."]
      ]},
    {id:"cloud",group:"werkzeuge",title:"Remote-Programmierung, Freigaben und Sync",keywords:"Firebase Firestore Konflikt Synchronisation Draft Offline Anmeldung Freigabe Simulation",
      summary:"Bearbeite die Show von zu Hause und übernimm geprüfte Versionen kontrolliert am Veranstaltungsort.",
      sections:[
        ["Remote-Arbeitsplatz","Melde dich im Synchronisationszentrum mit einem berechtigten Konto an. Organisation und Projekt sind schon ausgefüllt; ändern kannst du sie unter „Organisation und Projekt ändern“. Alternativ importierst du eine .pgblight-Datei als Offline-Projekt. Am Remote-Arbeitsplatz bereitest du Cues und Effekte im Lichtpult vor und siehst sie in der Vorschau."],
        ["Versionen und Konflikte","Synchronisiere den Entwurf bewusst oder lege ihn zur Freigabe vor. Die App bestätigt den Stand nach der Übertragung. Bei zeitgleichen Änderungen vergleiche die Revisionen und wähle bei Konflikten die gewünschten Fassungen. Offline gespeicherte Änderungen können nach Wiederverbindung nachgesendet werden."],
        ["Übernahme am Veranstaltungsort","Ein berechtigtes Konto prüft und veröffentlicht eine Revision. Lade sie vor Ort herunter, vergleiche Geräte und Profilversionen und übernimm die Fassung am freigegebenen Arbeitsplatz. Starte die reale Ausgabe erst nach dem Check vor Ort."],
        ["Gemeinsamer Szenenplan","Unter Einstellungen → Projekt und Online-Plan lädt „Szenen online speichern“ die Cues deines Pults mit Raum, Gruppen und Geräteprofilen hoch. Im Browser siehst du jede Szene als Vorschau in 2D, von vorne oder in 3D. Helligkeit, Farbe und Weiß stellst du für eine Gruppe, mehrere angetippte oder einzelne Geräte ein. „Rückgängig“ nimmt Schritte zurück. Hat jemand den Plan inzwischen geändert, siehst du beim Speichern die Unterschiede und wählst je Szene die Fassung. Zurück in PGB Light holt „Online-Plan übernehmen“ die Änderungen ins Pult; neue Szenen kommen auf die Seite „Online“, gelöscht wird nichts. Pan/Tilt, Effekte und Gobos bearbeitest du in PGB Light. Cues mit Effekten oder Sequenzen sind im Online-Szenenplan nicht enthalten. Es passen höchstens 32 Szenen hinein."],
        ["Mit Benutzername anmelden","Neben der E-Mail-Adresse gibt es einen Benutzernamen. Melde dich im Synchronisationszentrum an und trage unter „Dein Konto“ deinen Benutzernamen ein. Danach reichen Benutzername und Passwort, in der App und auf den Webseiten. Die Administration kann in der Mitgliederliste Benutzernamen für andere festlegen, auch für Konten mit Leserecht. Groß- und Kleinschreibung ist egal. Wer die Organisations-ID und den Benutzernamen kennt, kann die zugehörige E-Mail-Adresse abfragen, aber nicht das Passwort."],
        ["Auf Webseiten anmelden","Auf den Webseiten „Szenenplan“ und „Bühne und Kabel“ drückst du „Mit PGB Light Software anmelden“. PGB Light öffnet sich und fragt nach. Bestätigst du, öffnet sich die Seite angemeldet in deinem Standardbrowser, ohne Passwort. Die Übergabe ist verschlüsselt, gilt drei Minuten und nur einmal. Bestätige nur, wenn du selbst auf den Knopf gedrückt hast. Für das Handy zeigt „Online-Plan …“ einen QR-Code. Konten mit Leserecht melden sich mit Benutzername oder E-Mail und Passwort an. „Abmelden“ auf der Webseite beendet die Anmeldung im Browser."]
      ]},
    {id:"tastatur",group:"werkzeuge",title:"Tastaturprofile und Live-Tasten",keywords:"F1 Hotkey Shortcut Controller MIDI Key Szenentaste Tasten und MIDI OSC DMX-Eingang Lichtpult Joystick Gamepad",
      summary:"Richte Tastaturbefehle ein und verbinde MIDI-Controller mit dem Lichtpult.",
      sections:[
        ["Tastaturprofil einrichten","Öffne Einstellungen → Tastaturprofile. Wähle oder erstelle ein Profil und prüfe Zuordnungen, bevor du sie live aktivierst. Die Befehlsübersicht lässt sich über das Druckzentrum ausgeben. Öffne mit F1 das Handbuch des aktuellen Arbeitsbereichs."],
        ["Szenentasten 1 bis 9","In den Einstellungen einer Cue-Taste wählst du unter Tastaturtaste eine Szenentaste. Sie wirkt erst, wenn die Live-Tasten freigegeben sind und die DMX-Ausgabe läuft."],
        ["Tasten, MIDI, DMX und Joystick im Pult","Öffne rechts oben Ansicht und Optionen → Tasten, MIDI, DMX und Joystick. Dort ordnest du Cues, Fadern und Presets Tasten, MIDI-Regler, Joystick-Tasten oder Kanäle eines Lichtpults zu: Aktion wählen, auf Lernen klicken, Taste drücken oder Regler ganz hochschieben. Diese Zuordnungen gehören zum Projekt."],
        ["Lichtpult über DMX","Ein Pult im selben Netzwerk sendet Art-Net oder sACN. Starte den DMX-Eingang und prüfe, ob das Universum erscheint. Ab etwa der Hälfte schaltet ein Kanal seinen Cue ein; als Helligkeit (Fader) folgt er dem Regler. Die eigene Ausgabe ignoriert PGB Light. USB-Interfaces als Eingang werden nicht unterstützt."],
        ["Joystick für Moving Heads","Stecke einen USB-Joystick oder ein Gamepad ein und drücke eine Taste daran. In Design dreht der Stick die gewählten Moving Heads; das Tempo stellst du an derselben Stelle ein."]
      ]},
    {
      "id": "streamdeck",
      "group": "werkzeuge",
      "title": "Stream Deck und externe Tasten",
      "keywords": "Elgato HID USB GO Master Sperre zwei Sekunden Tastenbelegung Seite",
      "summary": "Verbinde das Elgato Stream Deck, belege Tasten und prüfe die Rückmeldungen vor dem Einsatz.",
      "picture": ["streamdeck", "Stream-Deck-Arbeitsbereich mit Verbindung, Tastenbelegung und Gerätevorschau."],
      "sections": [
        [
          "Verbinden",
          "Beende die Elgato-Software und schließe das Stream Deck per USB an. Öffne in der Profi-Ansicht Werkzeuge → Stream Deck. In der App führt die geführte Anleitung Stream Deck verbinden mit Statusanzeigen durch die Einrichtung."
        ],
        [
          "Belegen und testen",
          "Lade einen Vorschlag oder wähle für jede Taste Aktion, Ziel, Beschriftung und Farbe. Die Belegung gehört zum Projekt. Gib die Bedienung vor Ort bewusst frei und teste Rückmeldungen für den aktiven und den nächsten Cue."
        ],
        [
          "Bei Fehlern",
          "Stecke das Gerät nach Beenden anderer Programme neu an. Prüfe USB, die Freigabe und den aktuellen DMX-Status. Cue-Tasten wirken auch ohne DMX-Ausgabe, dann aber nur in der Vorschau."
        ]
      ]
    },
    {id:"sicherheit",group:"sicherheit",title:"Sicherheitsleitfaden und lokaler Notfallmodus",keywords:"Notbeleuchtung Sperre Schutz Elektrik Hitze Nebel Stroboskop Fluchtweg Blackout Gefährdung",
      summary:"Trenne Showsteuerung und unabhängige Sicherheitsanlage und dokumentiere die Verantwortlichkeiten.",
      sections:[
        ["Sicherheitsleitfaden in der App","Unter Sicherheit → Sicherheitsleitfaden findest du Hinweise zu Vorbereitung, Elektrik, Montage, Scheinwerfern, Bewegung, Nebel, intensiven Lichtwechseln und Betriebsstörungen. Kläre vor der Veranstaltung Rollen, Fluchtwege und den Umgang mit einem Ausfall. Herstelleranleitungen und örtliche Vorgaben gehören zur Prüfung."],
        ["Unabhängige Sicherheitsbeleuchtung","Dokumentiere sie im eigenen Inventarbereich. Trenne Strom-, DMX- und Steuerpfade zuverlässig. Schütze die entsprechenden physischen Anschlüsse in der Konfiguration. Ein gewöhnlicher Show-Blackout betrifft die unabhängige Sicherheitsbeleuchtung nicht."],
        ["Lokaler Zusatz-Notfallmodus","Richte den zusätzlichen Notfallplan nur vor Ort mit den vorgesehenen und fachlich freigegebenen Showgeräten ein. Prüfe den vereinbarten Zustand und die bewusste Rückkehr vor der Veranstaltung. Bei einer Störung gelten der örtliche Notfallplan und die Zuständigkeiten."]
      ]},
    {id:"stoerungen",group:"sicherheit",title:"Fehlersuche und technische Abnahme",keywords:"keine Ausgabe schwarzes Licht kein Ton USB Port Profil Fehler Backup Wiederanlauf",
      summary:"Gehe bei einer Störung schrittweise vor und prüfe zuerst, an welcher Stelle der Ablauf unterbrochen ist.",
      sections:[
        ["Gerät bleibt dunkel", "Prüfe DMX-Status, Blackout, Grand Master, Gruppenwerte und Shutter. Vergleiche Universum und Adresse im DMX-Monitor mit dem Gerät. Wenn passende Werte gesendet werden, kontrolliere Node oder Interface, Kabel, Abschluss und realen Gerätemodus."],
        ["Interface fehlt oder ist belegt", "Suche unter DMX-Anschluss nach Geräten. Prüfe Treiber, USB-Port und gegebenenfalls den FTDI-Port. Beende andere Anwendungen, die den Anschluss verwenden. Starte die Ausgabe nach einem Ausfall erst nach Kontrolle der Anlage."],
        ["Kein Ton oder kein Timecode", "Kontrolliere Audioquelle, Berechtigung und Pegel. Prüfe bei Timecode die Quelle, Bildrate und den Offset. Nutze eine Vorschau mit bekanntem Eingang."],
        ["Prüf-Link, Bild oder PDF schlägt fehl", "Beim öffentlichen Prüfportal prüfst du die Internetverbindung am Handy und die Anmeldung am Lichtrechner. Bei Bildproblemen versuche eine JPEG- oder PNG-Datei. Kontrolliere im Druckzentrum Seitenformat und Skalierung. Unter Verlauf und Meldungen findest du Vorgänge mit Zeitpunkt und Bereich."],
        ["Abnahme vor der Veranstaltung", "Teste das echte Interface, die Ausgangsgeräte, eine kurze Cue-Folge und einen kontrollierten Stopp. Halte Ergebnis und offene Arbeiten in einem Prüfprotokoll fest."]
      ]},
    {
      "id": "verlauf",
      "group": "sicherheit",
      "title": "Änderungshistorie, frühere Stände und Benutzername",
      "keywords": "Historie 180 Tage Änderung vorher nachher Stand wiederherstellen Kopie CSV drucken Ereignis Verlauf Zeitpunkt Zeitbereich Meldung Person Filter gedruckt von",
      "summary": "Sieh 180 Tage lang nach, wer was geändert hat, und öffne frühere Stände deiner Projekte.",
      "sections": [
        [
          "Änderungshistorie öffnen",
          "Wähle Mehr → Änderungshistorie, in der Profi-Ansicht Inventar und Betrieb → Änderungshistorie. Dort steht 180 Tage lang jede Änderung an Projekten, Geräten, Lichtpult, Bühne, Kabeln, Gerätebibliothek und Einstellungen: Zeitpunkt, Person, Bereich, alter und neuer Wert. Suche nach einem Namen oder filtere nach Bereich, Person und Datum. Mit „Alles“ siehst du auch Meldungen, Fehler und Ausdrucke. Was älter als 180 Tage ist, wird automatisch entfernt."
        ],
        [
          "Früheren Stand zurückholen",
          "Klappe „Frühere Stände der Projekte“ auf und drücke „Als Kopie öffnen“. Der alte Stand wird ein neues Projekt, dein jetziges bleibt unverändert. Aus der letzten Woche gibt es einen Stand alle paar Minuten, danach einen je Stunde und nach einem Monat einen je Tag. Auch gelöschte Projekte findest du hier."
        ],
        [
          "Inventar und Web",
          "Das Inventar hat unter Inventar → Historie eine eigene Liste mit allen Vorgängen und altem und neuem Wert. Im Web steht unter „Bühne und Kabel“ und im Online-Szenenplan die „Änderungshistorie (180 Tage)“ des Online-Plans. PGB Light übernimmt sie beim Öffnen des Online-Plans in die eigene Historie."
        ],
        [
          "Tabelle und Druck",
          "Exportiere die Liste als CSV oder nutze das Druckzentrum. Unter Einstellungen lässt sich der Name für Einträge und die Angabe Gedruckt von hinterlegen."
        ],
        [
          "Übergabe vorbereiten",
          "Ergänze bei einer Störung den beobachteten Zustand, die letzte erfolgreiche Aktion und die vereinbarte Folgeaufgabe. Nutze für einen detaillierten Befund mit Foto ein Protokoll."
        ]
      ]
    }
  ]
};
