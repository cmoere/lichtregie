# Lichtregie

Desktop-Lichtpult für macOS und Windows mit Geräte-Patch, Szenentasten, Überblendungen und USB-DMX-Ausgabe.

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
4. Stelle **Helligkeit** auf 0 % und klicke **DMX starten**. Sobald der erste DMX-Frame an den seriellen Port geschrieben wurde, meldet die App **DMX-Ausgabe aktiv**. Wähle eine Szene, klicke **Licht einschalten** und ziehe die Helligkeit hoch. **DMX stoppen** beendet die Ausgabe.

Ein Universum mit 512 Kanälen unterstützt bis zu 32 Geräte. Für Dimmer und RGB-Geräte stehen allgemeine Kanalprofile bereit. Beim Moving-Head-Profil ordnest du die Kanäle anhand des Gerätehandbuchs zu. Für Pan, Tilt und Zoom werden 8-Bit-Kanäle verwendet. Gobo und Shutter verwenden den eingestellten DMX-Wert. Unbelegte Kanäle bleiben auf null. Der Praxistest am EUROLITE MK2 steht noch aus.

## Lichtshow programmieren und bedienen

- **Patch** enthält die Geräteliste, USB-Auswahl und Kanalzuordnung. Unter **Gesendete DMX-Werte** stehen die 512 zuletzt erfolgreich an den USB-Port geschriebenen Werte. Beim Update werden vorhandene DMX-Adressen und Szenen übernommen. Eine Neuinstallation beginnt mit einem leeren Projekt.
- **Programmer** bearbeitet Szenen auch ohne angeschlossenes Interface. Auf dem Geräteplan kannst du die Positionen mit der Maus oder den Pfeiltasten anordnen. Bei einer Mehrfachauswahl stehen die gemeinsamen Geräteeigenschaften zur Verfügung. **Entwurf live ausgeben** überträgt den Entwurf bei laufender USB-DMX-Ausgabe.
- **Live** zeigt die Szenentasten und den Ausgabestatus. Die Tasten sind bei laufender Ausgabe verfügbar. **GO** ruft die nächste Szene mit ihrer gespeicherten Überblendzeit auf.
- **Licht aus** setzt die Helligkeit auf null und erhält die Position von Moving Heads. **Licht einschalten** gibt die Helligkeit wieder frei. Nach jedem Start der USB-DMX-Ausgabe ist der Blackout zunächst aktiv.

## Einstellungen und Online-Szenenplan

- **Darstellung** wechselt zwischen Hell, Dunkel und der Systemeinstellung.
- **Nach Updates suchen** prüft GitHub Releases. Nach Bestätigung lädt die Desktop-App den passenden Installer und prüft seine SHA-256-Prüfsumme, bevor sie ihn öffnet.
- Unter **Einstellungen** führt **Online-Szenenplan öffnen** zur privaten Anmeldung und zum gemeinsamen Editor. Jede eingeladene Person verwendet ihr eigenes ChatGPT-Konto.
- **Lokale Szenen online speichern** überträgt den Szenenplan mit den Gerätenamen und ihren verfügbaren Eigenschaften. Die DMX-Kanalzuordnung bleibt lokal. Nach der Bearbeitung im Online-Editor lädt **Online-Plan übernehmen** die gespeicherten Szenen. Neu hinzugekommene Geräte lassen sich danach am Gemeinderechner patchen.

## Änderungen prüfen

Nutze `npm test` auf dem Mac oder `npm.cmd test` in Windows PowerShell. GitHub Actions führt die Tests auf beiden Betriebssystemen aus und erzeugt nach erfolgreichen Checks ein ZIP mit dem Quellcode.
