# PGB Light v6 · Umsetzung und Tastaturbedienung

## Projektstand und Abhängigkeiten

| Bereich | Aktueller Stand | Nächste Abhängigkeit |
| --- | --- | --- |
| Desktop | Electron, native Menüs, anpassbare Seitenleisten, kompaktes Live-Pult, Design-Tokens und Darstellungsmodi | Native Abnahme der neuen Mac-Titelleiste und Bedienung am Gemeinderechner |
| Eingabe | Befehlsregister, anwendungsinterne Kürzel, lokale Profile und Tastaturbericht | Makroausführung und Controller-Zuordnungen benötigen eigene, getestete Eingabeadapter sowie Freigaben |
| Lokale DMX-Ausgabe | Getrennter Ausgabedienst mit USB, Art-Net und sACN. Ausgabeschutz und separater zusätzlicher Notfallmodus | Physisches MK2, gesicherte Strompfade und bestätigte Ausgabekonfiguration vor Ort prüfen |
| Bibliothek, KI und Betrieb | Versionierte Profile, lokaler Ollama-Assistent, Wissenshistorie, Inventar und Anlagenplanung | Reale Profilunterlagen und Modelltests, weitere Import- und Betriebsabläufe |
| Druck und Etiketten | Lokale Vorschau, PDF-Ausgabe, QR-/Code-128-Etiketten und Kalibrierung | Druckermaße und Scan am physischen Etikett prüfen |
| Firebase | Auth und revisionierte Projektentwürfe mit lokaler Übernahme | Produktionsregeln durch einen Firebase-Administrator prüfen und veröffentlichen. Vollständige Inventarsynchronisation bleibt offen |

Die Eingabe löst Cues im Lichtpult aus. Nach dem Befehlsregister können externe Adapter auf dieselben stabilen Befehls-IDs und Kontexte abgebildet werden. Deren Eingangsüberwachung, Autorisierung, Halteaktionen und Wiederanlauf benötigen eine eigene Abnahme. Für das aktuelle Paket kamen keine Abhängigkeiten, kein SQLite-Schema und keine Firebase-Konfiguration hinzu.

## Tastatur einrichten

Unter **Einstellungen → Tastatur & Controller** lassen sich Profile auswählen, duplizieren, umbenennen, zurücksetzen, löschen und als versionierte JSON-Dateien importieren oder exportieren. Eine zweite Belegung pro Befehl ist möglich. Der Erfassungsdialog prüft Konflikte vor dem Speichern. Die Tastenübersicht bietet QWERTZ und QWERTY sowie Ziffernblock und Funktionstasten. Die Druckvorschau verwendet das aktive Profil.

- **⌘/Strg+F** sucht im Arbeitsbereich. **⌘/Strg+K** öffnet die globale Befehlssuche samt Navigations- und Projektergebnissen.
- **⌘/Strg+1–4** wechselt zwischen Live, Design, Patch und DMX-Ausgabe.
- In der Szenentasten-Anordnung wird einer Szene einer von neun Profilplätzen zugeordnet. Das Profil **Standard** enthält die bisherigen Ziffernkombinationen. **Live** ergänzt Leertaste für GO, Umschalt+Leertaste für BACK und F1–F8 als zweite Belegungen.
- **Live-Tasten freigeben** setzt eine aktive lokale Desktop-Ausgabe voraus. Beim Verlassen von Live, Fokusverlust, Profilwechsel oder Unterbrechung der Ausgabe erlischt die Freigabe. Die Befehls- und Projektsuche enthält ausschließlich Verwaltungs- und Bearbeitungsaktionen. Blackout, Reset und zusätzlicher Notfallmodus werden über die vorgesehenen Bedienelemente angesprochen.

Profile liegen lokal pro Arbeitsplatz und lokalem Benutzerkonto unter `pgb-light-keyboard-v1:<Konto>`. Vorhandene Szenen und Profilplatz-Zuweisungen bleiben nutzbar. Ein vorheriger Programmstand ignoriert die neuen lokalen Belegungen und das optionale Projektfeld `movementLimits`. Zur Sicherung der Belegung dient der JSON-Export aus der Einstellungsseite.

## Frühere Programmer-Befehle

Befehlszeile und Programmiermakros gehörten zum früheren Programmer und sind mit 0.30 entfallen. Gespeicherte Makros bleiben in der Projektdatei erhalten. Geräte wählst und stellst du im Lichtpult unter **Design** ein.

## Abnahme dieser Erweiterung

Die automatisierten Prüfungen decken Plattformmodifikator, QWERTZ-Zeichenerkennung, Nummernblock, IME, Autorepeat, Konflikte, beschädigte Profile, Druckquelle und Live-Sperren ab. Der Electron-Starttest prüft auch das Lichtpult und seine Vorschau bei ausgeschalteter Ausgabe. Die Messung unter physischer Last, die Eingabe über externe Controller und Etikettentests vor Ort stehen noch aus.
