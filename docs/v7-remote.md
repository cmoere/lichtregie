# PGB Light V7 · Remote-Programmierung

## Eine Show vorbereiten

1. Melde dich auf dem Gemeinderechner unter **Verwaltung → Synchronisationszentrum** mit dem vorhandenen Firebase-Konto an. Verwende die Organisations- und Projekt-ID, die beim Konto hinterlegt sind.
2. Erstelle dort eine erste Cloud-Fassung aus der vorhandenen Gemeinde-Show. Eine vorhandene Fassung kannst du bewusst als Offline-Projekt öffnen oder die eingegangene Revision mit den eigenen Änderungen vergleichen. Alternativ überträgst du eine unter **Projekte und Arbeitsplätze** exportierte `.pgblight`-Datei.
3. Öffne zu Hause den Cloud-Entwurf, eine heruntergeladene Freigabe oder die Projektdatei. Dadurch wechselt PGB Light in die Remote-Programmierung. **Projekte und Arbeitsplätze** führt die lokal verfügbaren Projekte und ihre Revisionen. Der Programmer verwendet die echten Patch-Daten und die mitgelieferten Profilversionen.
4. Bearbeite Szenen, Presets, Cue-Listen, Bühnenobjekte, Gerätegruppen, Effektwerte und Szenentasten. Im Programmer kannst du Helligkeit, Farbe und Position auch über die Befehlszeile oder gespeicherte Programmiermakros setzen. Ein Tastenprofil kannst du mit dem Projekt speichern und auf einem anderen Rechner bewusst lokal importieren.
5. Die **Simulation** zeigt die mit den gespeicherten Werten berechnete 2D-Vorschau. Die Wiedergabe verwendet die gespeicherte Cue-Reihenfolge und Überblendzeit. Jeder Cue bleibt nach seiner Überblendung eine Sekunde sichtbar. Anzeige und Geräte-Tooltips beruhen auf berechneten Werten. Als Sondergeräte oder Schutzpfade klassifizierte Geräte werden in der Vorschau einzeln gekennzeichnet.
6. Speichere eine explizite Revision, dupliziere das Projekt oder importiere eine Datei als neue lokale Revision derselben Projekt-ID. Archivierte Projekte bleiben in der Liste. Für den Datenaustausch kannst du jeden gespeicherten Stand exportieren.

## Synchronisieren und freigeben

- **Entwurf synchronisieren** und **Zur Freigabe vorlegen** speichern einen Auftrag dauerhaft in SQLite. Die Statusleiste meldet die Synchronisation erst, wenn Firebase die zugehörige Änderungs-ID mit einem transaktional gespeicherten Empfangsbeleg bestätigt hat. Während laufender DMX-Ausgabe oder Anschlussprüfung werden Übertragung und Abruf von Freigaben verschoben. Nach der Wiederverbindung prüft die App die Warteschlange erneut. Nach einem Neustart oder Ablauf der Firebase-Sitzung ist zur Übertragung eine erneute Firebase-Anmeldung erforderlich.
- Beim Öffnen eines Cloud-Entwurfs speichert PGB Light seine Revision als Ausgangsstand. Gleichzeitig eingegangene Änderungen vergleicht der Konflikteditor mit diesem Stand. Eindeutig unabhängige Änderungen können zusammengeführt werden. Bei konkurrierenden Angaben bleiben Cloud- und lokaler Entwurf gespeichert, bis für jeden Konflikt eine Fassung gewählt wurde. Ohne gemeinsamen Ausgangsstand muss eine Fassung als Ganzes ausgewählt werden.
- Ein berechtigtes Konto prüft die vorgelegte Cloud-Fassung und gibt deren exakte Revision frei. Die Firestore-Regeln lassen nur die unveränderten Daten der aktuellen vorgelegten Revision zu. Die Freigabe ist danach im Projekt unter derselben Revision unveränderlich.
- Der Gemeinderechner lädt nach Anmeldung neue Freigaben im Hintergrund herunter. Unter **Projekte und Arbeitsplätze** bleiben die heruntergeladenen Freigaben auch offline lesbar. Die Übernahme ist eine eigene Aktion am registrierten Veranstaltungsarbeitsplatz. Sie prüft Geräte-IDs, technische Profilversionen, Modi, Funktionen und vorhandene physische Inventarzuordnungen. Abweichende Positionen und Gruppen werden angezeigt. Szenen und sämtliche Cue-Listen werden anhand der Geräte-IDs den vor Ort verwendeten DMX-Adressen und Universen zugeordnet. Die bisherige Show wird vor der Übernahme gesichert. Nach der Übernahme lässt sich die Ausgabe separat starten.

## Arbeitsplatz und Firebase-Berechtigungen

Die lokale Registrierung erfolgt im nativen Desktop-Dialog. Sie gilt für die SQLite-Ablage dieses Arbeitsplatzes und ist unter **Projekte und Arbeitsplätze** widerrufbar. Die Befehlszeilenoption `--remote` oder die Umgebungsvariable `PGB_LIGHT_REMOTE_ONLY=1` sperrt die physische Ausgabe für den gesamten Anwendungsprozess. Der lokale Dienst prüft die Sperre vor DMX-Ausgabestart, bei Frames, beim Anschlussprüfen und bei einer Aktivierung des zusätzlichen Notfallmodus. Die bestehende geschützte Ausgabe bleibt lokal und offline nutzbar.

Die Synchronisation verwendet Firebase Authentication und Cloud Firestore im vorhandenen Projekt `pgb-light`. Die App beobachtet den aktuellen Entwurf und die neueste Freigabe. Bereits heruntergeladene Revisionen bleiben in SQLite, sodass die App nur neuere Freigaben abruft.

| Aufgabe | Projektrolle | Voraussetzung |
| --- | --- | --- |
| Lichttechnik lesen | `viewer` | Mitgliedschaft in beiden Bereichen |
| Freigaben vor Ort abrufen | `operator` | Mitgliedschaft in beiden Bereichen und unabhängige lokale Arbeitsplatzregistrierung für die Ausgabe |
| Remote-Programmierung | `programmer` oder vorhandenes `editor` | Organisationsrolle `editor` oder `admin` für Schreibzugriff |
| Lichttechnikleitung | `lead` | Organisationsrolle `editor` oder `admin` |
| Projekt administrieren und freigeben | schreibfähige Projektrolle | Organisationsrolle `admin` |

## Firestore im Spark-Tarif aktivieren

1. Öffne im Projekt `pgb-light` **Firestore Database**. Wähle für eine neue kostenlose Standarddatenbank die Standard-Edition mit Datenbank-ID `(default)` und Produktionsmodus. Verwende eine vorhandene Standarddatenbank, wenn das Projekt bereits eine hat. Prüfe, dass das Projekt den Spark-Tarif nutzt, bevor du den Cloud-Abgleich freigibst.
2. Gleiche die vorbereiteten Regeln mit den vorhandenen Firestore-Regeln ab, falls dieselbe Datenbank bereits von weiteren Anwendungen genutzt wird. Für eine neue Standarddatenbank kann ein berechtigtes Firebase-Konto den folgenden Befehl aus dem Repository ausführen.

   ```sh
   firebase deploy --project pgb-light --config firebase.firestore.json --only firestore
   ```

   Diese Konfiguration adressiert Firestore-Regeln und die Index-Ausnahmen für große Projektfelder. Die App verwendet keine Cloud Functions, kostenpflichtige Speicherung oder serverseitige Administrationsschlüssel.

3. Lege in Firestore das Dokument `pgbLightV7/philippus/projects/gottesdienst` an, beispielsweise mit dem Feld `name` als String. Verwende diese beiden IDs bei der Anmeldung in PGB Light. Vergib je Firebase-UID zwei Dokumente mit dem String-Feld `role`. Für das erste Konto mit Projektverantwortung kann die Organisationsrolle `admin` und die Projektrolle `lead` sein.

   | Pfad | Beispielwert für `role` |
   | --- | --- |
   | `pgbLightV7/philippus/members/{uid}` | `admin` |
   | `pgbLightV7/philippus/projects/gottesdienst/members/{uid}` | `lead` |

   Die UID steht unter **Authentication → Nutzer**. Die E-Mail-Anmeldung und das Konto werden durch Firebase Authentication verwaltet. Mitgliedschaften sind Firestore-Dokumente, die ein berechtigtes Konto im Firebase-Projekt pflegt.

Unter dem Spark-Tarif richtet Google für eine Firestore-Datenbank je Projekt ein Freikontingent ein. Dazu gehören 1 GiB Speicher, 50.000 Dokument-Lesevorgänge und 20.000 Dokument-Schreibvorgänge pro Tag sowie 10 GiB ausgehender Datentransfer pro Monat. Die App überträgt Projektstände bei angeforderten Änderungen und Freigaben. Die Grenze pro synchronisierbarem Show-Entwurf liegt bei 960 KiB. Bei erschöpftem Firebase-Kontingent bleiben Offline-Projekte und die Übertragungswarteschlange verfügbar. [Firestore-Kontingente](https://firebase.google.com/docs/firestore/quotas#free-quota)

V7 bezieht keine Projektrollen aus der Realtime Database. Lokal vorgemerkte Entwürfe der bisherigen Anbindung können beim ersten Firestore-Login als neue Entwürfe erscheinen. Bereits heruntergeladene alte Fassungen bleiben als Projektdatei verfügbar. Eine Firestore-Freigabe entsteht durch die neue Freigabeprüfung.

## Daten, Sicherung und Prüfstand

- `inventory.sqlite.shows.sqlite` enthält auf dem Desktop die Arbeitsplatzeinstellung, die Offline-Projekte, deren Vorgängerversionen, ungesendete Aufträge, Konfliktfassungen und bestätigte Freigaben. Sichere die Datei bei geschlossener Anwendung. Die normale Vor-Ort-Show verwendet weiterhin ihren bestehenden lokalen Projektstand. Die Vor-Ort-JSON-Sicherung enthält auch die örtliche Ausgabekonfiguration.
- `.pgblight` ist ein JSON-Projektpaket mit Formatkennung `pgb-light-project` und Schemaversion 1. Es überträgt das logische Rig und Geräteprofilversionen, Szenen, Cue-Listen, Presets, Gruppen, Bühnenobjekte, Effekte, Makros und optional ein Tastenprofil. Die Feldauswahl entfernt physische Ausgabeziele, Bewegungskalibrierung, Live-Zustand, Veranstaltungsprotokolle und URL-Zugangsdaten. Zugangsdaten gehören auch in Freitextfeldern nicht in ein Projektpaket.
- Firebase synchronisiert Projektrevisionen und Freigaben. Revisionen enthalten Ausgangsrevision, Änderungszeit, Ersteller, Bearbeiter, Arbeitsplatz-ID und Änderungsbeschreibung. Freigaben enthalten den von Firebase bestätigten Freigabezeitpunkt und das freigebende Konto. Im Projekt enthaltene Geräte und technische Funktionen verwenden ihre gespeicherten IDs.
- Das Format verwendet die bereits vorhandenen Abhängigkeiten Electron, Node SQLite und Firebase SDK. Neue Module sind `lib/show-workspace.cjs` für die lokale Ablage, `public/show-project.mjs` und `public/show-merge.mjs` für Pakete, Prüfung und Konfliktauflösung sowie `public/remote-workspace.mjs` für den Arbeitsplatz. Das Synchronisationszentrum baut auf `public/firebase-workspace.mjs` und `lib/firebase-workspace.cjs` auf.
- Die Prüfungen umfassen SQLite-Neustart, Sicherungen und Versionsgrenzen, Paketprüfung, Neuzuordnung der DMX-Adressen, Konflikte, Firebase-Rollen, unveränderliche Freigaben und den Electron-Ablauf mit gesperrter DMX-Ausgabe. Der Firebase-Test startet ausschließlich die lokalen Auth- und Firestore-Emulatoren.

  ```sh
  firebase --config firebase.firestore.json emulators:exec --project pgb-light --only auth,firestore \
    'PGB_FIREBASE_EMULATOR=1 node --test test/firebase-workspace-emulator.test.cjs'
  ```

  Der Emulatorbetrieb der Desktop-App verwendet eine getrennte Datei `inventory.sqlite.shows-emulator.sqlite` und sperrt die physische DMX-Ausgabe.
- Geteilte Anhänge und Dokumentdateien, 3D-Vorschau, freie Cue-Zeitsteuerung und organisationsweite Arbeitsplatzverwaltung sind noch offen. Das Speichern und Abrufen der Freigaben ist im Emulator geprüft. Die produktive Firebase-Inbetriebnahme und die Hardwareabnahme am EUROLITE MK2 in der Gemeinde stehen aus.
