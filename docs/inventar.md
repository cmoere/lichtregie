# PGB-Inventar und Infrastruktur

## Ausgangslage und Reihenfolge

Lichtregie ist eine Electron-Anwendung mit lokalem Node-Backend und einer HTML-/JavaScript-Oberfläche. Patch, Szenen, Presets und Geräteprofile sind im vorhandenen Anwendungsprofil gespeichert. Die USB- und Netzwerkausgabe hat eigene Sitzungen und einen Watchdog. Der bereits vorhandene Online-Szenenplan ist ein getrenntes System.

Der Inventarbereich verbindet physische Objekte, unveränderliche IDs und stabile Kabelenden mit dem vorhandenen Patch, Anlagenplänen, Betriebsprotokollen und QR-Etiketten. Datenbankzugriffe, Sicherungen und QR-Erzeugung laufen in einem separaten Worker. Die DMX-Ausgabe läuft in eigenen Sitzungen.

## Bestand erfassen

Öffne **Inventar → Neues Objekt**. Wähle Objekttyp und Kürzel. Für Geräte, Kabel, Standorte, Behälter und Verbrauchsmaterial stehen die relevanten Kategorien bereit. Eigene Kürzel registrierst du im jeweiligen Typ-Namensraum. Die App startet mit leerem Bestand. Erfasse tatsächliche Angaben zu Hersteller, Modell, Seriennummer, Zustand, Länge, Kosten und Standort, soweit sie bekannt sind. Bei gleichartigen Objekten kannst du mehrere Stück in einem Vorgang anlegen.

- Physische Objekte erhalten zufällige 16-stellige IDs aus leicht lesbaren Großbuchstaben und Ziffern. Die Datenbank prüft die Eindeutigkeit und der Worker zieht bei einer Kollision erneut.
- Geräte erhalten eine fortlaufende sichtbare Kennung und eine dauerhafte Inventarnummer mit sechs Ziffern. Kabel erhalten eine getrennte Kennung mit vier Ziffern. Die Vergabe erfolgt in einer Transaktion. Bei einer Umbenennung bleiben vorherige Kennungen reserviert.
- Die Archivierung behält IDs, Inventarnummern und Historie. Aktive Zuordnungen müssen vor der Archivierung getrennt werden.
- Unter **Details** kannst du bestätigte Geräteanschlüsse oder Kabelenden anlegen. Standorte und Behälter können andere Bestandsobjekte enthalten.
- **Inventar als CSV** liefert eine tabellarische Liste, **Inventar als JSON** einen lesbaren Datenexport mit Objekten, Anschlüssen und Zuordnungen. Eine vollständige Sicherung der Reservierungen, Einstellungen und Historie enthält die SQLite-Sicherung.

## Verbindung dokumentieren

Erfasse unter **Details** beide tatsächlichen Kabelenden sowie die Anschlüsse der beteiligten Geräte. Wähle in **Verkabelung → Kabel verbinden** das Inventarkabel, seine beiden Enden und die konkreten Geräteanschlüsse. Die Datenbank prüft Steckerform, Geschlecht, Signalart, Richtung und die Portbelegung in der ausgewählten Installation. Ein Eintrag dokumentiert die Verkabelung. Signalqualität, elektrische Sicherheit und tatsächliche Erreichbarkeit sind gesondert fachlich zu prüfen.

Über **Neue Planungsinstallation** legst du einen getrennten Verkabelungsentwurf an. Der Wechsel zwischen aktivem Bestand und Entwurf verändert die Echtzeitausgabe nicht. Physische Objekte sind gemeinsam referenziert. Jede Installation hat eigene Verbindungen.

## Kabel im Kabelplan verwenden

Unter **Bühne und Kabel** lässt sich jedem Kabel im Plan ein Kabel aus dem Inventar zuordnen. Der Plan merkt sich ID und Kennung, das Inventarobjekt bleibt unverändert. Vorgeschlagen werden nur einsatzbereite Kabel (Lager, im Einsatz, Reserve), deren Art, Länge und Stecker passen. Ein Kabel kann im Plan nur einmal vorkommen. Fehlende Kabel legt **Diese Kabel im Inventar anlegen …** mit den vorhandenen Kürzeln (z. B. DMX3, IEC, PC, PCT, SCH, CEE, CAT), Länge und beiden Kabelenden an.

**Kabeletiketten …** öffnet den Etiketteneditor mit der Vorlage **Kabel im Plan (Start und Ziel)**. Der QR-Code ist derselbe wie auf allen Inventaretiketten.

## Anlagenplan

- **Inventar → Anlagenplan → Grafik** zeigt die dokumentierten Geräte, Ports und Kabel der gewählten Installation. Schalte Signalebenen wie DMX, Strom und Netzwerk einzeln ein. Platziere Geräte, Standorte oder Behälter aus dem Inventar. Positionen lassen sich ziehen oder über X und Y bearbeiten. Die Grafik übernimmt vorhandene Verbindungen automatisch.
- **Strom** erfasst Stromkreise mit Phasen, Spannung und Nennstrom sowie zugeordnete Geräte und deren dokumentierte Leistungsaufnahme. Die App zeigt bekannte Lasten, offene Leistungsangaben und die rechnerische Reserve. Für den geschätzten einphasigen Strom gilt ein Leistungsfaktor von 1. Bei fehlenden Lastangaben bleibt die Gesamtschätzung offen. Die Eingaben und Berechnungen dienen der Planung. Eine elektrische Prüfung erfolgt an der Installation.
- **Netzwerk** dokumentiert pro Gerät den vorhandenen Netzwerkport, die IPv4-Adresse mit Präfix, VLAN, Hostname und Notizen. Die App prüft die Adressformate und erkennt doppelte Einträge bei der jeweiligen Installation. Adressierung und Erreichbarkeit an Switches und Nodes werden vor Ort geprüft.

## Wartung, Ausleihe und Beschaffung

- **Inventar → Betrieb → Wartung** erfasst Prüfungen, Reinigung, Reparatur und Wartung mit Ergebnis, Personen, Mängeln, Messwerten, Protokollverweis und festgelegtem Folgetermin. Die Liste zeigt fällige und überfällige Termine. Eine dokumentierte Sperre verhindert neue Zuordnungen und Ausgaben für das betroffene Objekt. Eine Freigabe erfordert einen passenden bestandenen Prüfnachweis und eine Begründung.
- **Ausleihe** erfasst Vormerkungen, Übergaben und Rückgaben für einzelne Objekte, mehrere Gegenstände oder komplette Behälter mit Inhalt. Die Software prüft Verfügbarkeit, vorhandene Ausleihen und aktive Installationszuordnungen. Ausgabe und Rückgabe protokollieren den Zustand pro Objekt und aktualisieren gemeinsam den Inventarstatus.
- **Beschaffung** führt Vorschläge über Prüfung und Freigabe bis zur Bestellung, Lieferung, Inventarisierung und Installation. Abgelehnte Vorschläge bleiben dokumentiert. Preisquellen, Angebote, Kosten, Liefer- und Rechnungsdaten sowie tatsächlich angelegte Inventargegenstände werden miteinander verknüpft. Budgets und Kosten werden nach Jahr und Währung ausgewertet.

Fotos, Rechnungen und Prüfprotokolle sind in diesem Stand als Verweise erfassbar. Die Inventarstatusverwaltung wirkt auf neue Zuordnungen und Ausgaben. Bereits angeschlossene Geräte bleiben unter Kontrolle des Lichtpults.

## Physisches Gerät zuordnen oder austauschen

Stelle im Inventar beim physischen Gerät die tatsächlich geprüfte Profilrevision und den Modus ein. Dokumentiere vor einer aktiven Zuordnung die Freigabe für beide Geräte und die betroffenen Pfade unter **Inventar → Sicherheitsbeleuchtung**. Wähle **Patch-Zuordnung** und verknüpfe den Eintrag mit dem logischen Gerät. Für einen Austausch wählst du ein kompatibles Inventargerät und gibst den Grund an. Die Verknüpfung ändert den Bezug zum physischen Inventar. Die Historie zeigt den Austausch. [Sicherheitsbeleuchtung dokumentieren](sicherheitsbeleuchtung.md)

## Etikett und Objektsuche

Öffne **Details → QR-Etikett**. Das Etikett enthält Inventarnummer oder Objektkennung, Modell oder Bezeichnung und einen QR-Code im Format `PGB:Objekttyp:ID`. Ein Scan enthält ausschließlich die Objektklasse und die dauerhafte ID. Über **Inventarcode öffnen** kann der Scanwert eingefügt oder mit einem als Tastatur arbeitenden Scanner eingegeben werden. Ein Zugriffsschlüssel bleibt bei geschützter Konfiguration erforderlich.

Die Druckvorlage verwendet 50 × 30 mm. Wähle im Druckdialog die passende Etikettengröße und tatsächliche Größe. Druckränder und Skalierung sind abhängig vom Druckertreiber.

## Hardware-Prüfung vor Ort

1. **USB-DMX**. Verbinde das EUROLITE USB-DMX512 PRO Interface MK2 (Art.-Nr. 51860121) mit dem Lichtrechner und öffne **Geräte → DMX-Anschluss → EUROLITE PRO**. Aktualisiere die Liste und wähle den tatsächlich angeschlossenen USB- oder FTDI-Port. Unter Windows erscheint der Anschluss mit dem FTDI-VCP-Treiber als COM-Port. Ordne dem Interface ein Universum zu. Es stellt bis zu 512 Kanäle über eine 3-polige XLR-Buchse bereit. **Interface prüfen** öffnet den gewählten Anschluss. Den tatsächlichen DMX-Empfang prüfst du am angeschlossenen Scheinwerfer. [Herstellerdatenblatt](https://www.steinigke.de/data/mpn51860121-eurolite-usb-dmx512-pro-interface-mk2.pdf)
2. Schließe für die Funktionsprüfung einen Scheinwerfer an, stelle seine dokumentierte DMX-Adresse und Betriebsart ein und richte den USB-Ausgang im Patch ein. Starte die Ausgabe und ändere im Gerätetest einen dokumentierten Dimmerwert. Prüfe die Reaktion des Scheinwerfers, beende den Test und kontrolliere die Rückkehr zur vorherigen Ausgabe. Prüfe das Stoppen der DMX-Ausgabe ebenfalls am Scheinwerfer.
3. **Etiketten**. Wähle **Einstellungen → Hardware prüfen → Kalibrieretikett drucken**. Stelle deinen Etikettendrucker auf 50 × 30 mm und tatsächliche Größe. Die Referenzlinie soll auf Papier 30 mm messen. Drucke anschließend über **Inventar → Details → QR-Etikett** ein tatsächliches Inventaretikett, scanne den Code und öffne das zugehörige Inventarobjekt.

Der Druckdialog und die PDF-Ausgabe lassen sich auf dem Entwicklungsrechner prüfen. Für ein Praxisprotokoll gehören Interface, Betriebssystem, Druckermodell, beobachtete Lichtausgabe und Ergebnis der QR-Prüfung zum Versuchsaufbau.

## Konfiguration und Sicherung

- Die Desktop-App legt `inventory.sqlite` im Electron-Anwendungsprofil an. Der lokale Browser-Server verwendet standardmäßig `~/.lichtregie/inventory.sqlite`. Mit `LICHTREGIE_INVENTORY_DB` lässt sich ein eigener Dateipfad einstellen.
- Richte unter **Inventar → Konten** das erste Administrationskonto ein. Danach ist ein persönliches Konto oder ein eingerichteter Zugriffsschlüssel erforderlich. Administration, Inventarbearbeitung, Wartung, Ausleihe, Beschaffung, Planung und Lesen sind getrennte Rollen. Die Planung darf Entwürfe bearbeiten und den aktiven Bestand lesen. Konten können gesperrt oder mit einer anderen Rolle versehen werden. Änderungen an Rolle, Passwort oder Kontostatus beenden bestehende Sitzungen des betroffenen Kontos. Persönliche Änderungen werden mit dem Benutzernamen protokolliert.
- `LICHTREGIE_INVENTORY_EDITOR_TOKEN` und `LICHTREGIE_INVENTORY_READER_TOKEN` unterstützen bestehende gemeinsame Zugänge. `LICHTREGIE_INVENTORY_ADMIN_TOKEN` ist ein optionaler administrativer Wiederherstellungszugang. Persönliche Sitzungen laufen nach acht Stunden ab. Passwörter werden mit scrypt und individuellem Salt gespeichert. Die benannten Rollen gelten für das lokale Inventar samt Planung und Betrieb. Live-Steuerung und Online-Szenenplan haben eigene Zugriffswege.
- **SQLite-Sicherung anlegen** erstellt eine konsistente Kopie. Bei Änderungen versucht der Worker höchstens alle 30 Minuten, eine automatische Kopie zu erstellen. Im Datenbankordner bleiben die letzten acht SQLite-Sicherungen im Ordner `inventory.sqlite-backups`.
- Für die Wiederherstellung schließe die Anwendung und weise `LICHTREGIE_INVENTORY_DB` einer Kopie der geprüften Sicherung zu. Die vorherige Datenbank bleibt verfügbar. Die Inventar-Sicherung und der Export des Lichtprojekts sind getrennte Dateien.
- Die Inventardatenbank wird auf Schema-Version 2 erweitert. Bestehende Inventar-IDs und Zuordnungen bleiben erhalten. Patch-, Bibliotheks- und Szenendaten brauchen keine Datenmigration. Für ein Zurückgehen zu einer älteren Inventarversion verwende eine Kopie der vorherigen Sicherung.

## Geänderte Komponenten

| Datei | Aufgabe |
| --- | --- |
| `lib/inventory-store.cjs` | SQLite-Schema, Transaktionen, Reservierungen, Versionsprüfung, Objektstatus, Anschlüsse, Verbindungen und Zuordnungen |
| `lib/inventory-api.cjs` | Inventar-Worker, Rolle, Lese- und Schreibzugriff, Sicherung und QR-Erzeugung |
| `lib/inventory-auth.cjs` | Konten, Sitzungstoken und serverseitige Rollenprüfung |
| `lib/inventory-planning.cjs`, `public/inventory-planning.mjs`, `public/inventory-planning.css` | Anlagenplan, Stromkreise und Netzwerkeinträge |
| `lib/inventory-operations.cjs`, `public/inventory-operations.mjs`, `public/inventory-operations.css` | Wartung, Ausleihe, Beschaffung und Budget |
| `public/icons.mjs` | Gemeinsame Bedienelement-Icons |
| `public/inventory.mjs`, `public/inventory.css` | Bestandsübersicht, Eingabe, Verkabelung, Historie, Codes und Druck |
| `public/app.js`, `public/index.html`, `server.cjs`, `desktop.cjs` | Inventar-Navigation und lokale Integration |
| `test/inventory.test.cjs` | Dauerhafte IDs, Reservierungen, Konflikte, Tausch, Plantrennung, konkurrierende Datenbankzugriffe, Zugriff und Wiederherstellung |
| `test/inventory-auth.test.cjs`, `test/inventory-operations.test.cjs`, `test/inventory-planning.test.mjs` | Rollen und Sitzungsentzug, Workflow-Übergänge sowie AC-Last- und Netzwerkplanung |
| `package.json` | `qrcode` 1.5.4 für die Erzeugung der Etiketten |

Für das Inventar wird die eingebaute SQLite-Schnittstelle einer aktuellen Node-22-LTS-Version oder neuer verwendet.

## Umfang und ausstehende Arbeiten

Ausstehend sind unter anderem ein organisationsweiter Patch-Kennungsraum, mobile Kamera-Inventur, Variantenübernahme, eine Dokumentenbibliothek und der Abgleich von Ausleihen mit einem Veranstaltungskalender. Praxistests mit einem angeschlossenen EUROLITE MK2, RDM-fähiger Hardware und einem Etikettendrucker sowie eine KI-Analyse mit echtem Anbieterzugang stehen aus.
