# PGB Light v6 · Umsetzung und Tastaturbedienung

## Projektstand und Abhängigkeiten

| Bereich | Aktueller Stand | Nächste Abhängigkeit |
| --- | --- | --- |
| Desktop | Electron, native Menüs, anpassbare Seitenleisten, kompaktes Live-Pult, Design-Tokens und Darstellungsmodi | Native Abnahme der neuen Mac-Titelleiste und Bedienung am Gemeinderechner |
| Eingabe | Befehlsregister, anwendungsinterne Kürzel, lokale Profile, Programmer-Befehle und Tastaturbericht | Makroausführung und Controller-Zuordnungen benötigen eigene, getestete Eingabeadapter sowie Freigaben |
| Lokale DMX-Ausgabe | Getrennter Ausgabedienst mit USB, Art-Net und sACN. Ausgabeschutz und separater zusätzlicher Notfallmodus | Physisches MK2, gesicherte Strompfade und bestätigte Ausgabekonfiguration vor Ort prüfen |
| Bibliothek, KI und Betrieb | Versionierte Profile, lokaler Ollama-Assistent, Wissenshistorie, Inventar und Anlagenplanung | Reale Profilunterlagen und Modelltests, weitere Import- und Betriebsabläufe |
| Druck und Etiketten | Lokale Vorschau, PDF-Ausgabe, QR-/Code-128-Etiketten und Kalibrierung | Druckermaße und Scan am physischen Etikett prüfen |
| Firebase | Auth und revisionierte Projektentwürfe mit lokaler Übernahme | Produktionsregeln durch einen Firebase-Administrator prüfen und veröffentlichen. Vollständige Inventarsynchronisation bleibt offen |

Die Eingabe verwendet die vorhandenen Szenen- und Programmer-Operationen. Nach dem Befehlsregister können externe Adapter auf dieselben stabilen Befehls-IDs und Kontexte abgebildet werden. Deren Eingangsüberwachung, Autorisierung, Halteaktionen und Wiederanlauf benötigen eine eigene Abnahme. Für das aktuelle Paket kamen keine Abhängigkeiten, kein SQLite-Schema und keine Firebase-Konfiguration hinzu.

## Tastatur einrichten

Unter **Einstellungen → Tastatur & Controller** lassen sich Profile auswählen, duplizieren, umbenennen, zurücksetzen, löschen und als versionierte JSON-Dateien importieren oder exportieren. Eine zweite Belegung pro Befehl ist möglich. Der Erfassungsdialog prüft Konflikte vor dem Speichern. Die Tastenübersicht bietet QWERTZ und QWERTY sowie Ziffernblock und Funktionstasten. Die Druckvorschau verwendet das aktive Profil.

- **⌘/Strg+F** sucht im Arbeitsbereich. **⌘/Strg+K** öffnet die globale Befehlssuche samt Navigations- und Projektergebnissen.
- **⌘/Strg+1–4** wechselt zwischen Live, Programmer, Patch und DMX-Ausgabe. **⌘/Strg+Umschalt+K** fokussiert im Programmer die Befehlszeile.
- In der Szenentasten-Anordnung wird einer Szene einer von neun Profilplätzen zugeordnet. Das Profil **Standard** enthält die bisherigen Ziffernkombinationen. **Live** ergänzt Leertaste für GO, Umschalt+Leertaste für BACK und F1–F8 als zweite Belegungen.
- **Live-Tasten freigeben** setzt eine aktive lokale Desktop-Ausgabe voraus. Beim Verlassen von Live, Fokusverlust, Profilwechsel oder Unterbrechung der Ausgabe erlischt die Freigabe. Die Befehls- und Projektsuche enthält ausschließlich Verwaltungs- und Bearbeitungsaktionen. Blackout, Reset und zusätzlicher Notfallmodus werden über die vorgesehenen Bedienelemente angesprochen.

Profile liegen lokal pro Arbeitsplatz und lokalem Benutzerkonto unter `pgb-light-keyboard-v1:<Konto>`. Vorhandene Szenen und Profilplatz-Zuweisungen bleiben nutzbar. Ein vorheriger Programmstand ignoriert die neuen lokalen Belegungen und das optionale Projektfeld `movementLimits`. Zur Sicherung der Belegung dient der JSON-Export aus der Einstellungsseite.

## Programmer-Befehle

Öffne **Programmer → Befehlszeile**. Verwende eine gespeicherte Kurzkennung, eine Gerätenummer, eine interne ID oder die eindeutige Kennung eines verknüpften Inventargeräts. Die Historie mit Alt+Pfeil dient der bewussten Eingabe zuvor ausgeführter Befehle.

| Befehl | Wirkung |
| --- | --- |
| `SELECT M01 + M02`, `SELECT L01 THRU L06 - L03` | Wählt vorhandene Geräte in Eingabereihenfolge. Fehlende und mehrdeutige Kennungen lassen die Auswahl bestehen. |
| `SELECT GROUP "Frontlicht"` | Wählt Mitglieder einer vorhandenen Gruppe. `AUSWAHL GRUPPE` ist ebenfalls möglich. |
| `AT 50`, `COLOR #3366FF` | Ändert bestätigte kontinuierliche Kanäle im Entwurf. |
| `PAN 40 / TILT 60` | Schreibt Positionswerte in den Entwurf innerhalb der am ausgewählten Gerät ausdrücklich bestätigten Prozentgrenzen. Die Grenzen werden in den Geräteeigenschaften erfasst. |
| `RELEASE`, `CLEAR` | Setzt ausgewählte Entwurfswerte oder den gesamten Programmer zurück. |
| `STORE SCENE "Predigt"` | Speichert die Entwurfswerte der gewählten Geräte. Bei einer vorhandenen Szene bleiben die Werte anderer Geräte erhalten. Überschreiben erfordert Bestätigung. |
| `PREVIEW CUE 3` | Zeigt gespeicherte Werte und die Fade-Dauer im Programmer. |

Die Befehlszeile schreibt Entwurfswerte oder Projektszenen. Die reale Ausgabe verwendet die dafür vorgesehene Live-Steuerung und die vorhandenen Schutzprüfungen. `GO` verweist aus der Programmer-Befehlszeile auf den freigegebenen Live-Kontext. Berechnete Szenenvorschauen sind Lesedaten aus dem Projekt. Bestätigte Bewegungsgrenzen werden beim Duplizieren und beim Übernehmen eines Cloud-Entwurfs erneut eingerichtet.

## Abnahme dieser Erweiterung

Die automatisierten Prüfungen decken Plattformmodifikator, QWERTZ-Zeichenerkennung, Nummernblock, IME, Autorepeat, Konflikte, beschädigte Profile, Befehlsauflösung, Grenzen, Druckquelle und Live-Sperren ab. Der Electron-Starttest prüft auch den lokalen Programmer-Entwurf und die Szenenvorschau bei ausgeschalteter Ausgabe. Die Messung unter physischer Last, die Eingabe über externe Controller und Etikettentests vor Ort stehen noch aus.
