# Lichtregie

Lokales Lichtpult für macOS und Windows mit virtueller Bühne, Cue-Liste, Überblendungen und USB-DMX-Ausgabe. Die App läuft im Browser und verbindet sich über einen lokalen Node.js-Prozess mit dem Interface.

## Installieren

Lade die passende Datei aus den [GitHub Releases](https://github.com/cmoere/lichtregie/releases/latest).

- **Mac mit Apple-Chip:** Öffne die `mac-arm64.dmg` und ziehe Lichtregie in den Programme-Ordner.
- **Mac mit Intel-Chip:** Verwende die `mac-x64.dmg`.
- **Windows 64 Bit:** Starte die `windows-x64.exe` und folge dem Installationsassistenten.

Die Installer enthalten die Laufzeit. Lichtregie startet als Desktop-App. Der macOS-Build ist ad hoc signiert und ohne Apple-Notarisierung. Der Windows-Installer ist unsigniert.

## Aus dem Quellcode starten

Installiere [Node.js LTS](https://nodejs.org/de/download) ab Version 22. Öffne ein Terminal im Projektordner.

### macOS

```sh
npm install
npm start
```

### Windows PowerShell

```powershell
npm.cmd install
npm.cmd start
```

Öffne anschließend <http://127.0.0.1:4397>. Wenn du aus dem Projektordner das Desktop-Fenster starten willst, nutze `npm run desktop` oder unter Windows `npm.cmd run desktop`. Cue-Liste und Patch werden im Profil der Desktop-App oder bei Browser-Nutzung im jeweiligen Browser-Profil gespeichert.

## EUROLITE USB-DMX512 PRO Interface MK2

1. Stecke das Interface per USB an. Wähle im Pult den seriellen Port. Unter Windows erscheint ein erkanntes Interface als COM-Port, zum Beispiel `COM3`. Die Nummer steht im Geräte-Manager unter **Anschlüsse (COM & LPT)**. Auf dem Mac beginnen die Ports mit `/dev/cu.`.
2. Klicke **Interface prüfen**. Der Test fragt Geräteparameter über das USB-DMX-Pro-Protokoll ab und sendet keine DMX-Frames.
3. Trage die absoluten DMX-Kanäle für Dimmer und gegebenenfalls RGB ein. Bei Startadresse 17 und Dimmer auf Gerätekanal 1 trägst du `17` ein.
4. Beginne mit einem Scheinwerfer und Master auf 0 %. Klicke **DMX starten** und ziehe den Master langsam hoch. Beende die Ausgabe über **DMX stoppen**.

Ein Universum mit 512 Kanälen unterstützt bis zu 32 Geräte. Für Dimmer und RGB-Geräte stehen allgemeine Kanalprofile bereit. Beim Moving-Head-Profil ordnest du die Kanäle anhand des Gerätehandbuchs zu. Für Pan, Tilt und Zoom werden 8-Bit-Kanäle verwendet. Gobo und Shutter verwenden den eingestellten DMX-Wert. Unbelegte Kanäle bleiben auf null. Der Praxistest am EUROLITE MK2 steht noch aus.

## Lichtshow programmieren und bedienen

- **Patch** enthält die Geräteliste, USB-Auswahl, die Kanalzuordnung, Bühnenpositionen und einen Monitor für die 512 Ausgangswerte. Beim Update werden vorhandene DMX-Adressen und Szenen übernommen.
- **Programmer** zeigt die Bühne mit einem unabhängigen Entwurf. Über **Bühne anordnen** kannst du Geräte mit der Maus oder den Pfeiltasten auf der Vorschau verschieben. Bei einer Mehrfachauswahl stehen die gemeinsamen Geräteeigenschaften zur Verfügung. Kreisbewegung erscheint bei Geräten mit Pan und Tilt. Für Intensität und RGB gibt es Pulsieren und Farbwechsel. **Entwurf live ausgeben** überträgt den Entwurf auf die laufende Ausgabe.
- **Live** zeigt die Ausgabevorschau und die Szenentasten. **GO** ruft die nächste Szene in der gespeicherten Reihenfolge auf.

- Tippe in **Live** auf eine Szene. Lichtregie markiert die Auswahl und ruft sie mit ihrer gespeicherten Überblendzeit auf.
- Neue Profile beginnen mit Einlass, Lobpreis, Predigt, Gebet, Abendmahl und Ausklang. In einem bestehenden Profil kannst du sie im **Programmer** über **Gemeinde-Szenen hinzufügen** ergänzen.
- **Helligkeit** regelt alle Geräte. **Licht aus** setzt die Ausgabe auf null. Mit **Licht einschalten** kehrst du zur zuletzt gewählten Szene zurück.

## Einstellungen und Online-Szenenplan

- **Darstellung** wechselt zwischen Hell, Dunkel und der Systemeinstellung.
- **Nach Updates suchen** prüft GitHub Releases. Nach Bestätigung lädt die Desktop-App den passenden Installer und prüft seine SHA-256-Prüfsumme, bevor sie ihn öffnet.
- Unter **Einstellungen** führt **Online-Szenenplan öffnen** zur privaten Anmeldung und zum gemeinsamen Editor. Jede eingeladene Person verwendet ihr eigenes ChatGPT-Konto.
- **Lokale Szenen online speichern** überträgt den Szenenplan mit den Gerätenamen und ihren verfügbaren Eigenschaften. Die DMX-Kanalzuordnung bleibt lokal. Nach der Bearbeitung im Online-Editor lädt **Online-Plan übernehmen** die gespeicherten Szenen. Neu hinzugekommene Geräte lassen sich danach am Gemeinderechner patchen.

## Änderungen prüfen

Nutze `npm test` auf dem Mac oder `npm.cmd test` in Windows PowerShell. GitHub Actions führt die Tests auf beiden Betriebssystemen aus und erzeugt nach erfolgreichen Checks ein ZIP mit dem Quellcode.
