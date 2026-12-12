# PGB-Inventar und Infrastruktur

## Ausgangslage und Reihenfolge

Lichtregie ist eine Electron-Anwendung mit lokalem Node-Backend und einer HTML-/JavaScript-Oberfläche. Patch, Szenen, Presets und Geräteprofile sind im vorhandenen Anwendungsprofil gespeichert. Die USB- und Netzwerkausgabe hat eigene Sitzungen und einen Watchdog. Der bereits vorhandene Online-Szenenplan ist ein getrenntes System.

Der neue Inventarbereich arbeitet zuerst mit physischen Objekten, unveränderlichen IDs und stabilen Kabelenden. Darauf bauen Zuordnungen zum vorhandenen Patch, Planungsverbindungen, QR-Etiketten und Datensicherung auf. Datenbankzugriffe, Sicherungen und QR-Erzeugung laufen in einem separaten Worker. Ein Inventareintrag oder ein Plan löst keine DMX-Übertragung aus.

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

## Physisches Gerät zuordnen oder austauschen

Stelle im Inventar beim physischen Gerät die tatsächlich geprüfte Profilrevision und den Modus ein. Wähle **Patch-Zuordnung** und verknüpfe den Eintrag mit einem logischen Gerät. Für einen Austausch wählst du ein kompatibles Inventargerät und gibst den Grund an. Die Verknüpfung ändert ausschließlich den Bezug zum physischen Inventar. Die bestehende logische Geräte-ID, DMX-Adresse, Gruppen und die Szenendaten bleiben bestehen. Die Historie zeigt den Austausch. Bereits vorhandene manuelle Patches bleiben nutzbar. Für den geprüften Austausch im Inventar brauchen sie eine konkrete Profilrevision.

## Etikett und Objektsuche

Öffne **Details → QR-Etikett**. Das Etikett enthält Inventarnummer oder Objektkennung, Modell oder Bezeichnung und einen QR-Code im Format `PGB:Objekttyp:ID`. Ein Scan enthält ausschließlich die Objektklasse und die dauerhafte ID. Über **Inventarcode öffnen** kann der Scanwert eingefügt oder mit einem als Tastatur arbeitenden Scanner eingegeben werden. Ein Zugriffsschlüssel bleibt bei geschützter Konfiguration erforderlich.

Die Druckvorlage verwendet 50 × 30 mm. Wähle im Druckdialog die passende Etikettengröße und tatsächliche Größe. Druckränder und Skalierung sind abhängig vom Druckertreiber. Ein Bildschirmtest hat den erzeugten QR-Code mit einem unabhängigen Decoder gelesen und das zugehörige Objekt geöffnet. Die PDF-Druckseite wurde mit ungefähr 50 × 30 mm gerendert. Ein physischer Etikettendrucker war für den Test nicht angeschlossen.

## Konfiguration und Sicherung

- Die Desktop-App legt `inventory.sqlite` im Electron-Anwendungsprofil an. Der lokale Browser-Server verwendet standardmäßig `~/.lichtregie/inventory.sqlite`. Mit `LICHTREGIE_INVENTORY_DB` lässt sich ein eigener Dateipfad einstellen.
- Standard ist der lokale Zugriff des Betriebssystem-Benutzers. Sobald mindestens ein Inventarschlüssel gesetzt ist, verlangt die Inventarroute einen der konfigurierten Schlüssel. Verwende `LICHTREGIE_INVENTORY_EDITOR_TOKEN` für Änderungen und `LICHTREGIE_INVENTORY_READER_TOKEN` für lesenden Zugriff. Schlüssel werden im Prozess konfiguriert und im aktuellen Inventarfenster eingegeben. Die Sitzung hält den eingegebenen Schlüssel im Arbeitsspeicher. In der Historie steht die Zugangsrolle, kein persönlicher Benutzername.
- **SQLite-Sicherung anlegen** erstellt eine konsistente Kopie. Bei Änderungen versucht der Worker höchstens alle 30 Minuten, eine automatische Kopie zu erstellen. Im Datenbankordner bleiben die letzten acht SQLite-Sicherungen im Ordner `inventory.sqlite-backups`.
- Für die Wiederherstellung schließe die Anwendung und weise `LICHTREGIE_INVENTORY_DB` einer Kopie der geprüften Sicherung zu. Die vorherige Datenbank bleibt verfügbar. Die Inventar-Sicherung und der Export des Lichtprojekts sind getrennte Dateien.
- Die Schema-Migration legt die getrennte Inventardatenbank erstmals mit Schema-Version 1 an. Patch-, Bibliotheks- und Szenendaten brauchen keine Datenmigration. Für ein Zurückgehen zum früheren Stand verwende den bisherigen Programmstand und bewahre die Inventardatenbank separat auf.

## Geänderte Komponenten

| Datei | Aufgabe |
| --- | --- |
| `lib/inventory-store.cjs` | SQLite-Schema, Transaktionen, Reservierungen, Versionsprüfung, Objektstatus, Anschlüsse, Verbindungen und Zuordnungen |
| `lib/inventory-api.cjs` | Inventar-Worker, Rolle, Lese- und Schreibzugriff, Sicherung und QR-Erzeugung |
| `public/inventory.mjs`, `public/inventory.css` | Bestandsübersicht, Eingabe, Verkabelung, Historie, Codes und Druck |
| `public/app.js`, `public/index.html`, `server.cjs`, `desktop.cjs` | Inventar-Navigation und lokale Integration |
| `test/inventory.test.cjs` | Dauerhafte IDs, Reservierungen, Konflikte, Tausch, Plantrennung, konkurrierende Datenbankzugriffe, Zugriff und Wiederherstellung |
| `package.json` | `qrcode` 1.5.4 für die Erzeugung der Etiketten |

Für das Inventar wird die eingebaute SQLite-Schnittstelle einer aktuellen Node-22-LTS-Version oder neuer verwendet.

## Umfang und ausstehende Arbeiten

Der Stand deckt das Datenfundament und einen ersten bedienbaren Inventar- und Verkabelungsablauf in einer lokalen Installation ab. Die bisherigen logischen Patch-IDs werden erhalten und getrennt referenziert. Ausstehend sind ein organisationsweiter projektübergreifender Patch-Kennungsraum, Benutzerkonten mit persönlichen Rollen und Rechten, grafische Anlagen- und Signalwege, Stromlast- und Netzwerkplanung, mobile Kamera-Inventur, Variantenübernahme, Dokumentenverwaltung, Wartungs- und Prüfnachweise, Technikchecks, Ausleihe und Beschaffung. Praxistests mit einem angeschlossenen EUROLITE MK2, RDM-fähiger Hardware und einem Etikettendrucker sowie eine KI-Analyse mit echtem Anbieterzugang stehen ebenfalls aus.
