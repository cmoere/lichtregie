# PGB Light

**Download:** https://cmoere.github.io/lichtregie/download/ · **Anleitungen:** https://cmoere.github.io/lichtregie/anleitungen/

PGB Light ist ein Desktop-Lichtpult für macOS und Windows. Die deutsche und englische Oberfläche verbindet Gerätebibliothek, DMX-Patch, Lichtpult mit Vorschau, Presets, Cues und Live-Seiten, Bühnenplan in 2D und 3D, Inventar und Druckzentrum. Bedienung und technische Grenzen beschreibt die [Dokumentation zur Arbeitsfläche und zum Drucksystem](docs/pgb-light.md).

Die Installer für Windows und macOS stehen unter [GitHub Releases](https://github.com/cmoere/lichtregie/releases/latest).

## Lokal starten

Voraussetzung ist [Node.js LTS](https://nodejs.org/de/download) ab Version 22.16. Starte die App im Projektordner.

| Umgebung | Befehle |
| --- | --- |
| macOS | `npm install` und `npm run desktop` |
| Windows PowerShell | `npm.cmd install` und `npm.cmd run desktop` |

Für die lokale Browser-Oberfläche starte `npm start` und öffne <http://127.0.0.1:4397>. Projekt und Bibliothek liegen im jeweiligen Desktop- oder Browserprofil. Die vorhandenen Releases und Plattform-Installer stehen [auf GitHub](https://github.com/cmoere/lichtregie/releases/latest).

## Gerätebibliothek und Patch

- **Gerätebibliothek** durchsucht Hersteller, Modell und Gerätetyp. Du kannst Favoriten markieren, zuletzt verwendete Profile aufrufen und eigene Profile erstellen. Mitgeliefert werden allgemeine DMX-Bausteine, der komplette Katalog der Open Fixture Library (MIT-Lizenz) und die Gerätedefinitionen von QLC+ (Apache-2.0) – zusammen rund 2.270 Geräte von etwa 220 Herstellern. Die Herstellerdefinitionen enthalten Quellen sowie Handbuch- und Produktlinks, soweit in der Quelle vorhanden.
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
| EUROLITE USB-DMX512 PRO MK2 | Auf macOS direkter USB-Zugriff über die USB-Seriennummer oder FTDI-VCP. Unter Windows FTDI-VCP mit 250.000 Baud. [FTDI-VCP-Treiber](https://ftdichip.com/drivers/vcp-drivers/) |
| Enttec USB-DMX Pro oder kompatibel | Serieller Port mit Pro-Geräteabfrage. |
| Art-Net | IPv4-Unicast an Port 6454, Art-Net-Port-Adresse 0 bis 32767. |
| sACN / E1.31 | IPv4-Unicast an Port 5568, sACN-Universum 1 bis 63999. |

Neue Universen starten ohne physischen Ausgang. Öffne **Geräte und DMX → DMX-Ausgabe → EUROLITE PRO**, wähle ein Universum und öffne **Ausgabe bearbeiten**. Wähle den Anschluss und das Protokoll und speichere die Zuordnung. **Interface prüfen** öffnet und initialisiert den Anschluss ohne DMX-Frames. Bei belegtem USB-Anschluss beende Lightkey und andere Lichtprogramme. Wenn der Mac direkten USB-Zugriff verweigert und einen seriellen FTDI-Port anzeigt, kannst du das MK2-Protokoll über VCP prüfen. Starte die Ausgabe anschließend über **DMX starten**. Die Ansicht zeigt die letzte lokal bestätigte Übertragung. Die Reaktion der Scheinwerfer lässt sich an der Anlage prüfen.

Die Ausgabe startet von selbst, sobald das zugeordnete Interface angeschlossen ist. **Licht aus** schaltet den Blackout. Im Patch siehst du die zuletzt geschriebenen Bytes je physisch zugeordnetem Universum. Netzwerkstatus bestätigt die Übergabe an den lokalen UDP-Stack. Für Empfang und DMX-Signal am Node prüfe dessen Status oder die angeschlossenen Scheinwerfer.

## Lichtpult, Bühne und Test

- Live und Design gehören zu einem Lichtpult, für jedes Projekt. Alle Geräte aus dem Patch stehen von selbst im Pult. Design bietet Dimmer, Farbe, Position und die dokumentierten Funktionen des DMX-Modus. Bereiche, die einen Reset oder Blitze auslösen können, werden nicht angeboten.
- **Bühne und Kabel** zeigt Geräte, Traversen, Wände und Flächen in 2D, von vorne und in 3D. Ohne DMX-Ausgabe kommt die Darstellung aus der Vorschau des Lichtpults, mit Ausgabe aus den gesendeten DMX-Werten.
- Szenen, Cue-Listen und Presets aus Projekten vor 0.30 stehen beim Öffnen als Live-Seiten, Cues und Presets im Pult. Die ursprünglichen Szenen bleiben unverändert in der Projektdatei (`public/desk-convert.mjs`).
- **Presets** speichern die Werte der gewählten Geräte für Intensität, Farbe, Position oder alle Eigenschaften. Szenen können Pulsieren, Farbwechsel, Kreisbewegung und Pixel-Lauflicht über dokumentierte Dimmer- oder Farbkanäle verwenden. Pixelgruppen können einzeln, gemeinsam oder mit einem Farbverlauf eingestellt werden.
- **Gerät testen** ist für ein ausgewähltes Profilgerät mit laufender physischer Ausgabe verfügbar. Achte bei Moving Heads auf einen freien Bewegungsbereich. Der Test kann einen dokumentierten Rohwert, Feinkanal oder Standardwert senden. Geschützte Befehle brauchen eine Bestätigung und werden kurzzeitig ausgegeben. Durch **Test beenden**, Escape, Wechsel der Auswahl oder Blackout kehrt die App zur normalen Ausgabe zurück.
- **Grand Master** und **Blackout** wirken abhängig von der Kanalrolle und den dokumentierten Werten. Positions-, Relais- und Gerätebefehle werden dabei getrennt behandelt. Halte Not- und Rettungswegbeleuchtung in ihrer eigenen Sicherheitsanlage.

## Eingebaute KI und Profilanalyse

Der **KI-Helfer** (`public/ai-helper.mjs`, Regeln in `public/ai-*.mjs`) beantwortet Fragen zum Projekt und bereitet Änderungen als Vorschlag mit Vorschau vor; er schaltet nie Licht. **KI für Dokumente**, **Gerätebibliothek → Mit KI erstellen** und freie Sätze im KI-Helfer nutzen die eingebaute KI: llama.cpp (über `node-llama-cpp`, im App-Paket enthalten) mit dem Modell Qwen3 4B Instruct (Apache 2.0), das einmalig in der App heruntergeladen und per SHA-256 geprüft wird. PDF-Text liest `pdfjs-dist`, Texterkennung in Bildern `tesseract.js` – ohne zusätzliche Programme. Ein lokales Ollama ist optional weiterhin nutzbar. Der Workflow `ai-model.yml` prüft Download, Profilanalyse und Assistent mit dem echten Modell.

Die freiwillige **Bild-KI** (`lib/vision-ai.cjs`) führt Qwen3-VL 4B Instruct mit dem Programm `llama-server` aus llama.cpp aus. Modell und Programm werden erst auf Wunsch geladen und per SHA-256 geprüft.

Die Profilanalyse erstellt einen Entwurf mit Quellenbezug. Unsichere Fundstellen und unvollständige Kanalbereiche müssen vor der Profilfreigabe geprüft und korrigiert werden. **KI-Wissen & Lernhistorie** führt bestätigte Fassungen, widersprüchliche Einträge und zurückgezogene Freigaben. Der Lichtbetrieb hat Vorrang vor rechenintensiven Analysen. [Offizielle Ollama-Dokumentation](https://docs.ollama.com/)

## Musikshow

PGB Light bietet lokale Audioanalyse für Dateien, Eingänge und geeignete Systemaudioquellen, eine stroboskopfreie AutoShow, MIDI- und OSC-Synchronisation und eine programmierbare Musik-Zeitachse. Veranstaltungsprofile und Zeitmarkierungen sind Teil des Lichtprojekts. [Bedienung, Schnittstellen und Abnahme](docs/musikshow.md)

## Sprache, Sicherheit und Timecode

Die Oberflächensprache wird unter **Einstellungen → Sprache** gewählt. Die Musik-Zeitachse unterstützt MIDI Timecode und SMPTE LTC mit einstellbarem Startversatz. Für Ableton Link und OS2L gibt es eine optionale lokale Tempo-Bridge. [Timecode und DJ-Synchronisation](docs/timecode-und-dj.md) · [Sicherheitsleitfaden](docs/sicherheitsleitfaden.md) · [Safety guide in English](docs/safety-guide.en.md)

## Firebase und Ausgabeschutz

**Synchronisationszentrum** synchronisiert Lichtprojekte und freigegebene Revisionen über Firestore mit berechtigten Firebase-Konten. Die Cloud-Funktionen sind für den Spark-Tarif ausgelegt. **Projekte und Arbeitsplätze** speichert Offline-Projekte und lädt geprüfte Fassungen zur bewussten Übernahme vor Ort. Remote-Arbeitsplätze können Shows mit dem gespeicherten Rig programmieren und als 2D-Simulation abspielen. [Bedienung und Inbetriebnahme](docs/v7-remote.md)

**Room Control** schaltet das Saallicht mit einem fest montierten iPad, auch wenn der Computer am FOH aus ist. Ein eigener Server für Raspberry Pi und Linux sendet dafür Art-Net und sACN, übergibt die Steuerung an PGB Light und bietet eine dokumentierte REST-API. [Einrichtung, Adressen und Betrieb](docs/room-control.md)

**Sicherheit → Sicherheitsbeleuchtung** führt die unabhängige Anlage in einer eigenen Dokumentationsansicht. Die lokale Ausgabesperre berücksichtigt dokumentierte physische Pfade. Das Verfahren für einen zusätzlichen Notfallplan für freigegebene Veranstaltungsleuchten ist separat beschrieben. [Sicherheitsbeleuchtung](docs/sicherheitsbeleuchtung.md) · [Ausgabeschutz und Notfallplan](docs/ausgabeschutz.md)

## Inventar und Kabel

Unter **Inventar** verwaltest du Geräte, Kabel, Standorte und Behälter. Dort findest du Anlagenpläne mit Strom- und Netzwerkplanung, Wartung, Ausleihe, Beschaffung und persönliche Inventarrollen. Die Bedienung, Sicherung und Hardware-Prüfung beschreibt die [Inventar-Dokumentation](docs/inventar.md).

## Speichern und Kompatibilität

Vorhandene Szenen und manuelle DMX-Zuordnungen werden beim Laden übernommen. **Einstellungen → Projekt sichern** exportiert Bühnenplan, Patch, angeheftete Profilrevisionen und Szenen. Die Bibliothek sichert ihre Revisionen separat. Bei Änderungen darf die App jeweils den vorigen Stand lokal als automatische Sicherung ablegen. Das Einlesen einer Bibliothekssicherung führt bestehende und gesicherte Revisionen zusammen.

Der bestehende Online-Szenenplan bleibt für ältere Geräteprofile verfügbar. Projekte mit der neuen Profilbibliothek werden über die lokale Projektsicherung übertragen. Die neue Profilstruktur ist noch nicht auf dem bestehenden Online-Editor bereitgestellt.

RDM erfordert einen bidirektionalen Treiber und ein kompatibles Interface. Für die vorhandenen USB-Ausgabepfade einschließlich EUROLITE MK2 steht keine verifizierte RDM-Implementierung zur Verfügung. Art-Net- und sACN-Discovery sowie Multicast fehlen in diesem Stand. Die Inbetriebnahme an einem realen EUROLITE-Interface oder einem Netzwerk-Node steht aus.

## Entwicklung und Prüfen

`npm test` startet die Parser-, Patch-, Protokoll- und Ausgabetests. Mit `npm run desktop -- --smoke-test` lässt sich ein temporäres Desktop-Profil prüfen. Die erweiterte Programmierkette wurde lokal mit zwei tatsächlichen sACN-Streams über UDP-Loopback überprüft. Die Inventaretiketten verwenden die NPM-Abhängigkeit `qrcode`.

### Versionshinweise

Pflege jede neue Version in `public/releases.json` auf Deutsch und Englisch. Beschreibe die konkrete Änderung, den Ablauf für die Anwender und relevante Voraussetzungen oder Grenzen. Trage unter `practice` ein, was sich am Lichtpult oder in der Vorbereitung praktisch ändert. Nenne in Sicherheitshinweisen, welche Ausgaben gesperrt bleiben, wenn eine Funktion dies betrifft. Gib nur Prüfungen als bestanden an, die stattgefunden haben.

`npm run release:notes` erzeugt die ausführlichen Markdown-Hinweise für die aktuelle Paketversion, die der Installer-Workflow für GitHub nutzt. Die App und die Downloadseite lesen dieselben Versionsdaten. Für die gesamte Historie ist `npm run release:notes -- --all` verfügbar.

| Datei | Aufgabe |
| --- | --- |
| `public/profile-model.mjs`, `public/fixture-catalogue.mjs`, `public/gdtf-import.mjs` | Validierung, Gerätebibliothek, Formatimporte und mitgelieferte Herstellerdaten |
| `public/fixture-library.mjs`, `public/fixture-library.css` | Bibliothek, Profilrevisionen, manueller Editor und Geräte hinzufügen |
| `public/patch-model.mjs`, `public/patch-grid.mjs`, `public/patch-grid.css` | Mehrere Universen, Patch-Operationen, Raster, Adresskonflikte und Export |
| `public/universe-output.mjs`, `lib/multi-output.cjs` | Berechnete Gerätewerte, physische Ausgänge und Zeitüberwachung |
| `public/profile-controls.mjs`, `public/profile-controls.css` | Automatische Bedienelemente, gemeinsame Kanäle und Pixel |
| `lib/profile-ai.cjs`, `public/profile-ai.mjs`, `public/profile-ai.css` | KI-Profilanalyse und Freigabeoberfläche |
| `lib/builtin-ai.cjs`, `lib/document-reader.cjs`, `public/builtin-ai.mjs` | Eingebaute KI (llama.cpp), PDF-Text und Texterkennung |
| `scripts/build-fixture-catalogue.cjs`, `public/fixture-catalogue-data.json` | Gerätekatalog aus der Open Fixture Library |
| `scripts/build-qlc-catalogue.cjs`, `public/fixture-catalogue-qlc.json.gz` | Zusätzliche Geräte aus der QLC+-Bibliothek (Lizenzen in `licenses/`) |
| `public/app.js`, `public/show-model.mjs`, `public/index.html`, `public/styles.css` | Integration in Projekt, Lichtpult, Bühne und Speicherung |
| `server.cjs`, `desktop.cjs`, `preload.cjs` | Lokale Routen, Desktopstart, Quellenlinks sowie PDF und Druck |
| `test/fixture-modes.test.mjs`, `test/multi-output.test.cjs`, `test/profile-ai.test.cjs` | Regressionstests für Profile, Patch, DMX-Ausgabe und lokale Profilanalyse |

### Referenzen

- Bedienung und Geräteorganisation. [Lightkey Gerätebibliothek](https://lightkeyapp.com/de/fixtures) · [Lightkey Hilfe](https://lightkeyapp.com/de/help) · [Technische Daten](https://lightkeyapp.com/de/specs)
- Geräteformate und Herstellerdefinitionen. [Open Fixture Library](https://open-fixture-library.org/) · [OFL Quellcode](https://github.com/OpenLightingProject/open-fixture-library) · [GDTF-Spezifikation](https://gdtf.eu/gdtf/file-spec/) · [QLC+](https://www.qlcplus.org/)
- Physische Protokolle. [Art-Net 4](https://art-net.org.uk/downloads/art-net.pdf) · [ETC sACN](https://github.com/ETCLabs/sACN) · [OLA EUROLITE-Treiber](https://github.com/OpenLightingProject/ola/blob/master/plugins/usbdmx/EurolitePro.cpp)
- Lokale Analyse und Cloud-Verwaltung. [Ollama](https://docs.ollama.com/) · [Cloud Firestore](https://firebase.google.com/docs/firestore) · [Firebase Local Emulator Suite](https://firebase.google.com/docs/emulator-suite)
