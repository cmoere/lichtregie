# Lichtregie

Lichtregie ist ein Desktop-Lichtpult für macOS und Windows. Die deutschsprachige Oberfläche verbindet Gerätebibliothek, DMX-Patch, Geräteplan, Programmer und Szenentasten. Sie unterstützt helle und dunkle Darstellung.

Die Installer für Windows und macOS stehen unter [GitHub Releases](https://github.com/cmoere/lichtregie/releases/latest).

## Lokal starten

Voraussetzung ist [Node.js LTS](https://nodejs.org/de/download) ab Version 22.16. Starte die App im Projektordner.

| Umgebung | Befehle |
| --- | --- |
| macOS | `npm install` und `npm run desktop` |
| Windows PowerShell | `npm.cmd install` und `npm.cmd run desktop` |

Für die lokale Browser-Oberfläche starte `npm start` und öffne <http://127.0.0.1:4397>. Projekt und Bibliothek liegen im jeweiligen Desktop- oder Browserprofil. Die vorhandenen Releases und Plattform-Installer stehen [auf GitHub](https://github.com/cmoere/lichtregie/releases/latest).

## Gerätebibliothek und Patch

- **Gerätebibliothek** durchsucht Hersteller, Modell und Gerätetyp. Du kannst Favoriten markieren, zuletzt verwendete Profile aufrufen und eigene Profile erstellen. Mitgeliefert werden allgemeine DMX-Bausteine und vier Herstellerdefinitionen aus der Open Fixture Library. Die Herstellerdefinitionen enthalten Quellen sowie Handbuch- und Produktlinks, soweit in der Quelle vorhanden.
- **Patch → Gerät hinzufügen** öffnet die Auswahl für Bibliothek, KI, manuellen Editor und Dateiimport. Wähle Modus, Universum und Stückzahl. Die App ermittelt zusammenhängende freie Adressen und kann Gerätenummern und Namen fortlaufend vergeben. Beim Hinzufügen mehrerer Geräte lassen sich die vorgeschlagenen Namen und Adressen einzeln vorgeben.
- **DMX-Patch** zeigt pro Universum alle 512 Adressen mit Belegung, Geräten, Konflikten und Auslastung. Die Listen lassen sich durchsuchen und nach Gruppen filtern. Verschiebe und dupliziere einzelne Geräte oder eine Auswahl. Vollständig identische Adressbereiche können mehrere Geräte teilen, wenn du das für jedes dieser Geräte bewusst festlegst. Bei verschiedenen Werten auf einem gemeinsam adressierten Kanal bestimmt das zuletzt in der Projektliste stehende Gerät den gesendeten Wert.
- **Bearbeiten** setzt Name, Kurzname, Nummer, Installationsposition, Bemerkungen, Drehung und Gruppen. Ein Gerät kann mehreren Gruppen angehören. Du kannst einen anderen DMX-Modus oder eine neuere Profilrevision bewusst zuweisen. Beim Moduswechsel übernimmt die App eindeutig zuordenbare Werte und skaliert 8-Bit- und 16-Bit-Werte passend.
- Geräte haben dauerhafte IDs. Das Verschieben einer Adresse oder eines Universums verändert die Szenen- oder Preset-Werte des Geräts nicht. Gepatchte Geräte behalten ihre archivierte Profilrevision. Profiländerungen erzeugen eine neue Revision in der Bibliothek.
- Im Patch stehen **Rückgängig**, **Wiederholen** und Export als CSV oder JSON zur Verfügung. Beim Drucken exportiert die Desktop-App auf Wunsch direkt als PDF. Im Browser steht die PDF-Funktion des Druckdialogs bereit. Mehrfachauswahl, Kontextmenü, Tastaturbedienung und Ziehen funktionieren im Raster. Patch-Änderungen sind bei laufender Ausgabe gesperrt.

### Profilformate

| Format | Unterstützung |
| --- | --- |
| Lichtregie JSON | Einzel- und Mehrfachimport, Einzelprofilexport und Sicherung der Bibliothek mit Revisionen |
| Open Fixture Library | JSON mit Modi, Wertebereichen, 8/16-Bit-Verknüpfungen und unterstützten Pixelmatrizen. Dynamisch umgeschaltete Kanäle brauchen eine manuelle Prüfung. |
| QLC+ | QXF mit üblichen Modi, Kanälen, Funktionsbereichen, Pixelzuordnungen und physischen Angaben |
| GDTF | Import von `description.xml` im GDTF-Archiv für unterstützte 8- und 16-Bit-Modi. Geometrie-Referenzen mit Adressversatz, mehrere DMX-Breaks, bedingte Kanäle und Feinbyte-Grenzen in Funktionsbereichen erfordern ein anderes Profilformat oder einen manuellen Abgleich. |

Der native Editor erfasst zusätzlich Firmware, Geräteversion, Pixelpositionen, physische Einheiten, Invertierung, Start-, Home- und Blackout-Werte sowie Quellen und Wertebereiche je Modus. Technische Validierung prüft unter anderem die vollständige Kanalnummerierung, Doppelnennungen, Wertebereichsüberschneidungen, Feinkanalbezüge und Pixelreferenzen. Die Prüfung kontrolliert die Konsistenz des Profils. Prüfe die Angaben zur realen Hardware anhand des Gerätehandbuchs.

## Physische DMX-Ausgabe

Ein Projekt umfasst bis zu 64 Universen mit je 512 Kanälen und bis zu 256 gepatchte Geräte. Die Zuordnung zu einem USB-Ausgang, Art-Net-Node oder sACN-Node erfolgt unter **Patch → Ausgabe bearbeiten**. Mehrere USB-Interfaces und Netzwerkausgänge können gleichzeitig betrieben werden. Ein Universum ohne physischen Ausgang dient zum Vorbereiten des Patches.

| Ausgabe | Einstellungen |
| --- | --- |
| EUROLITE USB-DMX512 PRO MK2 | FTDI-VCP-Port mit 250.000 Baud. Unter Windows erscheint der Port etwa als `COM3`, auf dem Mac meist als `/dev/cu.usbserial-…`. [FTDI-VCP-Treiber](https://ftdichip.com/drivers/vcp-drivers/) |
| Enttec USB-DMX Pro oder kompatibel | Serieller Port mit Pro-Geräteabfrage. |
| Art-Net | IPv4-Unicast an Port 6454, Art-Net-Port-Adresse 0 bis 32767. |
| sACN / E1.31 | IPv4-Unicast an Port 5568, sACN-Universum 1 bis 63999. |

Für den ersten USB-Ausgang bleiben **Interface prüfen** und die Portwahl unter **USB-Ausgang und manuelle Kanalzuordnung** verfügbar. Beim MK2 öffnet der Prüfvorgang den passenden FTDI-Port ohne DMX-Frames. Ein separates Universum kann einen eigenen USB-Port verwenden. Schließe andere Lichtsoftware, wenn sie das gleiche Interface belegt.

Starte die Ausgabe mit **DMX starten**. Die App beginnt im Blackout und schaltet die Szenentasten nach dem ersten erfolgreich gesendeten Frame frei. **Licht einschalten** gibt die Intensität frei. Im Patch siehst du die zuletzt geschriebenen Bytes je physisch zugeordnetem Universum. Netzwerkstatus bestätigt die Übergabe an den lokalen UDP-Stack. Für Empfang und DMX-Signal am Node prüfe dessen Status oder die angeschlossenen Scheinwerfer.

## Programmer, Bühne und Test

- Der Programmer erzeugt Regler und Auswahlen aus dem DMX-Modus. Er unterstützt 16-Bit-Achsen, RGB und zusätzliche Lichtfarben, dokumentierte Bereiche, Geräte übergreifende gemeinsame Funktionen, Pixel und Segmente. Nutze Namen und markierte Bereiche beim Unterscheiden etwa von Shutter, Strobe und Gobo.
- Der Geräteplan enthält deine Geräte, Gruppen, Beschriftungen, frei positionierbare Traversen, Wände und Flächen. Ausgabefarbe und Status werden aus gesendeten DMX-Werten gelesen. Der Programmer speichert Entwürfe offline. Mit **Entwurf live ausgeben** übernimmst du einen Entwurf bewusst in die laufende Ausgabe.
- **Presets** speichern die Werte der gewählten Geräte für Intensität, Farbe, Position oder alle Eigenschaften. Szenen können Pulsieren, Farbwechsel, Kreisbewegung und Pixel-Lauflicht über dokumentierte Dimmer- oder Farbkanäle verwenden. Pixelgruppen können einzeln, gemeinsam oder mit einem Farbverlauf eingestellt werden.
- **Gerät testen** ist für ein ausgewähltes Profilgerät mit laufender physischer Ausgabe verfügbar. Achte bei Moving Heads auf einen freien Bewegungsbereich. Der Test kann einen dokumentierten Rohwert, Feinkanal oder Standardwert senden. Geschützte Befehle brauchen eine Bestätigung und werden kurzzeitig ausgegeben. Durch **Test beenden**, Escape, Wechsel der Auswahl oder Blackout kehrt die App zur normalen Ausgabe zurück.
- **Grand Master** und **Blackout** wirken abhängig von der Kanalrolle und den dokumentierten Werten. Positions-, Relais- und Gerätebefehle werden dabei getrennt behandelt. Halte Not- und Rettungswegbeleuchtung in ihrer eigenen Sicherheitsanlage.

## KI-Assistent

Der KI-Assistent ist optional. Der lokale Backend-Prozess verwendet den Schlüssel des ausgewählten Anbieters aus seiner Umgebung. Übergib Zugangsdaten über die Umgebungs- oder Geheimnisverwaltung des Betriebssystems. Soll die Desktop-App die Variablen übernehmen, starte sie aus derselben Umgebung.

| Anbieter | API-Schlüssel | Optionale Modellvariablen |
| --- | --- | --- |
| OpenAI | `OPENAI_API_KEY` | `LICHTREGIE_OPENAI_MODEL`, `LICHTREGIE_OPENAI_SEARCH_MODEL` |
| Google Gemini | `GEMINI_API_KEY` | `LICHTREGIE_GEMINI_MODEL`, `LICHTREGIE_GEMINI_SEARCH_MODEL` |

Der Assistent akzeptiert Hersteller und Modell, Firmware-Hinweise, Hersteller- und Handbuchlinks, DMX-Tabellen als Text sowie bis zu vier PDF-, Bild- oder Textdateien mit insgesamt 8 MB. Er verwendet die Websuche des gewählten Anbieters und dessen PDF-/Bildverarbeitung für Text, gescannte Dokumente und Tabellen. Die Anbietermodelle extrahieren strukturierte Daten anhand des Profilschemas. Die Spalten- und Seitenerkennung hängt von der Qualität der Quelle und vom Modell ab.

Die ausgewählten Unterlagen werden zur Analyse an den gewählten Anbieter übertragen. Lichtregie zeigt reale Arbeitsphasen, Quellenangaben, Widersprüche, offene Werte und vom Anbieter gemeldeten Tokenverbrauch. Eine Auswertung lässt sich abbrechen oder wiederholen. Erfolgreiche Entwürfe werden für 20 Minuten im Arbeitsspeicher wiederverwendet. Korrigiere im Editor die offenen Angaben und bestätige anschließend Modellversion, DMX-Modi und Quellen. Die KI-Endpunkte sind vom physischen Ausgabepfad getrennt.

Die Anbieter-Integration kann um weitere Adapter ergänzt werden. Anthropic und lokale Modelle sind in diesem Stand noch nicht angebunden. Ein vollständiger Abruf aktueller Anbieterantworten benötigt einen API-Schlüssel mit Modellzugriff.

## Inventar und Kabel

Unter **Inventar** verwaltest du Geräte, Kabel, Standorte und Behälter. Gerätezuordnung, Planungsverbindungen, QR-Etiketten, Speicherort und Wiederherstellung sind in der [Inventar-Dokumentation](docs/inventar.md) beschrieben.

## Speichern und Kompatibilität

Vorhandene Szenen und manuelle DMX-Zuordnungen werden beim Laden übernommen. **Einstellungen → Projekt sichern** exportiert Bühnenplan, Patch, angeheftete Profilrevisionen und Szenen. Die Bibliothek sichert ihre Revisionen separat. Bei Änderungen darf die App jeweils den vorigen Stand lokal als automatische Sicherung ablegen. Das Einlesen einer Bibliothekssicherung führt bestehende und gesicherte Revisionen zusammen.

Der bestehende Online-Szenenplan bleibt für ältere Geräteprofile verfügbar. Projekte mit der neuen Profilbibliothek werden über die lokale Projektsicherung übertragen. Die neue Profilstruktur ist noch nicht auf dem bestehenden Online-Editor bereitgestellt.

RDM erfordert einen bidirektionalen Treiber und ein kompatibles Interface. Für die vorhandenen USB-Ausgabepfade einschließlich EUROLITE MK2 steht keine verifizierte RDM-Implementierung zur Verfügung. Art-Net- und sACN-Discovery sowie Multicast fehlen in diesem Stand. Die Inbetriebnahme an einem realen EUROLITE-Interface oder einem Netzwerk-Node steht aus.

## Entwicklung und Prüfen

`npm test` startet die Parser-, Patch-, Protokoll- und Ausgabetests. Mit `npm run desktop -- --smoke-test` lässt sich ein temporäres Desktop-Profil prüfen. Die erweiterte Programmierkette wurde lokal mit zwei tatsächlichen sACN-Streams über UDP-Loopback überprüft. Die Inventaretiketten verwenden die NPM-Abhängigkeit `qrcode`.

| Datei | Aufgabe |
| --- | --- |
| `public/profile-model.mjs`, `public/fixture-catalogue.mjs`, `public/gdtf-import.mjs` | Validierung, Gerätebibliothek, Formatimporte und mitgelieferte Herstellerdaten |
| `public/fixture-library.mjs`, `public/fixture-library.css` | Bibliothek, Profilrevisionen, manueller Editor und Geräte hinzufügen |
| `public/patch-model.mjs`, `public/patch-grid.mjs`, `public/patch-grid.css` | Mehrere Universen, Patch-Operationen, Raster, Adresskonflikte und Export |
| `public/universe-output.mjs`, `lib/multi-output.cjs` | Berechnete Gerätewerte, physische Ausgänge und Zeitüberwachung |
| `public/profile-controls.mjs`, `public/profile-controls.css` | Automatische Bedienelemente, gemeinsame Kanäle und Pixel |
| `lib/profile-ai.cjs`, `public/profile-ai.mjs`, `public/profile-ai.css` | KI-Anbieter und Analyseoberfläche |
| `public/app.js`, `public/show-model.mjs`, `public/index.html`, `public/styles.css` | Integration in Projekt, Programmer, Bühne, Szenen und Speicherung |
| `server.cjs`, `desktop.cjs`, `preload.cjs` | Lokale Routen, Desktopstart, Quellenlinks sowie PDF und Druck |
| `test/fixture-modes.test.mjs`, `test/multi-output.test.cjs`, `test/profile-ai.test.cjs` | Regressionstests für Profile, Patch, Ausgabe und Anbieteranbindung |

### Referenzen

- Bedienung und Geräteorganisation. [Lightkey Gerätebibliothek](https://lightkeyapp.com/de/fixtures) · [Lightkey Hilfe](https://lightkeyapp.com/de/help) · [Technische Daten](https://lightkeyapp.com/de/specs)
- Geräteformate und Herstellerdefinitionen. [Open Fixture Library](https://open-fixture-library.org/) · [OFL Quellcode](https://github.com/OpenLightingProject/open-fixture-library) · [GDTF-Spezifikation](https://gdtf.eu/gdtf/file-spec/) · [QLC+](https://www.qlcplus.org/)
- Physische Protokolle. [Art-Net 4](https://art-net.org.uk/downloads/art-net.pdf) · [ETC sACN](https://github.com/ETCLabs/sACN) · [OLA EUROLITE-Treiber](https://github.com/OpenLightingProject/ola/blob/master/plugins/usbdmx/EurolitePro.cpp)
- Dokumentenverarbeitung und Recherche. [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses) · [Gemini API](https://ai.google.dev/api/generate-content)
