# PGB Light V7 · Remote-Programmierung

## Eine Show vorbereiten

1. Melde dich auf dem Gemeinderechner unter **Verwaltung → Synchronisationszentrum** mit dem vorhandenen Firebase-Konto an. Verwende die Organisations- und Projekt-ID, die beim Konto hinterlegt sind.
2. Erstelle dort eine erste Cloud-Fassung aus der vorhandenen Gemeinde-Show. Eine vorhandene Fassung kannst du bewusst als Offline-Projekt öffnen oder die eingegangene Revision mit den eigenen Änderungen vergleichen. Alternativ überträgst du eine unter **Projekte und Arbeitsplätze** exportierte `.pgblight`-Datei.
3. Öffne zu Hause den Cloud-Entwurf, eine heruntergeladene Freigabe oder die Projektdatei. Dadurch wechselt PGB Light in die Remote-Programmierung. **Projekte und Arbeitsplätze** führt die lokal verfügbaren Projekte und ihre Revisionen. Der Programmer verwendet die echten Patch-Daten und die mitgelieferten Profilversionen.
4. Bearbeite Szenen, Presets, Cue-Listen, Bühnenobjekte, Gerätegruppen, Effektwerte und Szenentasten. Im Programmer kannst du Helligkeit, Farbe und Position auch über die Befehlszeile oder gespeicherte Programmiermakros setzen. Ein Tastenprofil kannst du mit dem Projekt speichern und auf einem anderen Rechner bewusst lokal importieren.
5. Die **Simulation** zeigt die mit den gespeicherten Werten berechnete 2D-Vorschau. Die Wiedergabe verwendet die gespeicherte Cue-Reihenfolge und Überblendzeit. Jeder Cue bleibt nach seiner Überblendung eine Sekunde sichtbar. Anzeige und Geräte-Tooltips beruhen auf berechneten Werten. Als Sondergeräte oder Schutzpfade klassifizierte Geräte werden in der Vorschau einzeln gekennzeichnet.
6. Speichere eine explizite Revision, dupliziere das Projekt oder importiere eine Datei als neue lokale Revision derselben Projekt-ID. Archivierte Projekte bleiben in der Liste. Für den Datenaustausch kannst du jeden gespeicherten Stand exportieren.

## Synchronisieren und freigeben

- **Entwurf synchronisieren** und **Zur Freigabe vorlegen** speichern einen Auftrag dauerhaft in SQLite. Die Statusleiste meldet die Synchronisation erst, wenn Firebase die zugehörige Änderungs-ID mit einem transaktional gespeicherten Empfangsbeleg bestätigt hat. Während laufender DMX-Ausgabe oder Anschlussprüfung werden Übertragung und Abruf von Freigaben verschoben. Nach der Wiederverbindung prüft die App die Warteschlange erneut. Mit **Angemeldet bleiben** speichert PGB Light die Firebase-Sitzung verschlüsselt über den Schlüsselbund des Betriebssystems (macOS-Schlüsselbund, Windows DPAPI) und verbindet sich nach einem Neustart selbst. Ohne verfügbare Verschlüsselung wird die Option ausgeblendet. Nach **Abmelden** oder wenn Firebase die Sitzung widerruft, ist eine neue Anmeldung erforderlich.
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

Unter dem Spark-Tarif richtet Google für eine Firestore-Datenbank je Projekt ein Freikontingent ein. Dazu gehören 1 GiB Speicher, 50.000 Dokument-Lesevorgänge und 20.000 Dokument-Schreibvorgänge pro Tag sowie 10 GiB ausgehender Datentransfer pro Monat. Die App überträgt Projektstände bei angeforderten Änderungen und Freigaben. Entwürfe und Freigaben werden gzip-komprimiert übertragen. Die komprimierte Fassung darf 960 KiB groß sein, das entpackte Projekt bis 32 MiB. Ältere Fassungen ohne Kompression lassen sich weiterhin öffnen. Bei erschöpftem Firebase-Kontingent bleiben Offline-Projekte und die Übertragungswarteschlange verfügbar. [Firestore-Kontingente](https://firebase.google.com/docs/firestore/quotas#free-quota)

V7 bezieht keine Projektrollen aus der Realtime Database. Lokal vorgemerkte Entwürfe der bisherigen Anbindung können beim ersten Firestore-Login als neue Entwürfe erscheinen. Bereits heruntergeladene alte Fassungen bleiben als Projektdatei verfügbar. Eine Firestore-Freigabe entsteht durch die neue Freigabeprüfung.

### Stand der produktiven Datenbank

Prüfung am 23.12.2026 ohne Anmeldung und nur lesend: Die Standarddatenbank ist eingerichtet, die Regeln ab 0.18.0 sind aktiv, und die Anmeldung mit E-Mail ist freigeschaltet. Projektdaten, Mitglieder und Szenenplan sind ohne Anmeldung gesperrt. Ein unbekannter Prüf-Link wird abgewiesen.

Die Prüfung mit einem Mitgliedskonto steht noch aus: Anmeldung, Synchronisation, Freigabe, Inventar-Upload und Prüf-Link.

PGB Light verwendet die Realtime Database nicht mehr. Ist sie im Projekt angelegt, sperre sie unter **Realtime Database → Regeln** vollständig:

```json
{"rules": {".read": false, ".write": false}}
```

## Mitglieder in der App verwalten

- Wer sich mit einem Firebase-Konto ohne Mitgliedschaft anmeldet, sieht **Zugang beantragen**. Die Anfrage enthält E-Mail, Name und eine kurze Nachricht.
- Organisations-Administratoren sehen im Synchronisationszentrum unter **Mitglieder** offene Anfragen und alle Konten. Sie vergeben Organisationsrolle (`admin`, `editor`, `viewer`) und Projektrolle (`lead`, `programmer`, `editor`, `operator`, `viewer`) oder lehnen Anfragen ab. Die Lichttechnikleitung (`lead`) kann Projektrollen vergeben.
- Das eigene Konto kann seine Administratorrolle nicht entziehen. So bleibt immer ein Zugang zur Verwaltung erhalten.

## Inventar und Protokolle in der Cloud

- Unter **Inventar in der Cloud** lädt ein Konto mit Organisationsrolle `admin` oder `editor`, das zugleich im lokalen Inventar Administrator ist, die lokale Inventardatenbank mit Geräten, Prüfungen, Protokollen und Fotos hoch. Offene Prüf-Sitzungen und Prüflinks bleiben lokal.
- Die Datenbank wird komprimiert, in Teile zu 900 KiB zerlegt und mit SHA-256-Prüfsumme gespeichert. Erst wenn alle Teile vorhanden sind, zeigt der Kopfeintrag auf die neue Revision. Die vorherige Revision bleibt als Rückfall erhalten. Gesamtgrenze: 150 MiB.
- **Cloud-Stand übernehmen** prüft Teile, Prüfsumme und Datenbankstruktur, sichert die lokale Datenbank und ersetzt sie dann. Während laufender DMX-Ausgabe ist die Übernahme gesperrt.
- Lesen dürfen alle Mitglieder der Organisation, schreiben `admin` und `editor`.

## Firestore-Regeln ab 0.15.0

Mitgliederverwaltung, Zugangsanfragen, Inventar-Cloud und komprimierte Projekte benötigen die Regeln aus `firebase/firestore.rules` ab Version 0.15.0. Online-Szenenplan (`pgbLightV7/{org}/scenePlan/current`) und Prüf-Links über HTTPS (`pgbLightRelay`) benötigen die Regeln ab Version 0.18.0. Ein Firebase-Administrator spielt sie einmal mit dem Befehl aus Abschnitt „Firestore im Spark-Tarif aktivieren“ ein. Bis dahin funktionieren Anmeldung und Abgleich kleiner Projekte wie bisher, die neuen Funktionen melden fehlende Berechtigung.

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
- Geteilte Anhänge und Dokumentdateien, 3D-Vorschau, freie Cue-Zeitsteuerung und organisationsweite Arbeitsplatzverwaltung sind noch offen. Das Speichern und Abrufen der Freigaben ist im Emulator geprüft. Die Prüfung der produktiven Firebase-Datenbank mit einem Mitgliedskonto und die Hardwareabnahme am EUROLITE MK2 in der Gemeinde stehen aus.
