# PGB Light v5 – Inbetriebnahme und Prüfstand

## Ausgangslage und Reihenfolge

PGB Light besteht aus einer Electron-Oberfläche, einem lokalen Node-Ausgabedienst, einer SQLite-Inventardatenbank und lokal gespeicherten Show- und Bibliotheksdaten. Bestehende IDs, DB-Reservierungen, Etiketten, Szenen und Profildateien bleiben nutzbar. Neue logische Geräte erhalten lesbare 16-stellige IDs mit Buchstaben und Ziffern. Ihre Reservierung gilt im lokalen Anwendungsprofil.

Die Erweiterung beginnt mit der Inventarklassifikation und der Prüfung der dokumentierten Ausgabepfade. Darauf bauen ein versionierter lokaler Notfallplan und dessen Wiederanlauf auf. Die lokale Profilanalyse und das Lernen aus freigegebenen Korrekturen haben einen eigenen Datenpfad. Die Firebase-Anbindung synchronisiert revisionierte Projektentwürfe. Der Laufzeitpfad führt Showdaten, Freigaben und Gerätewerte weiterhin lokal.

## Sicherheitsbeleuchtung und Notfallplan

1. Sichere das Projekt und die SQLite-Inventardatenbank. Gleiche die tatsächlich installierten Geräte, Versorgungswege, Controller und alternativen DMX-Pfade mit der Dokumentation ab.
2. Erfasse in **Sicherheit → Sicherheitsbeleuchtung** die Schutzklasse und die bewerteten physischen Pfade. Bestehende gekoppelte Pfade mit ungeklärter Freigabe können den Ausgabestart sperren. Der Schutz greift vor dem Öffnen des physischen Ziels sowie bei laufenden und abschließenden Frames. Ein physisch gemeinsames DMX-Ziel wird komplett gesperrt.
3. Lege für einen zusätzlichen Notfallplan die vor Ort geprüften Werte der ausdrücklich freigegebenen Veranstaltungsgeräte ab. Die App liest die Datei neben der Inventardatenbank oder aus `PGB_INCIDENT_PLAN`. Die Aktivierung benötigt ein persönliches Administrations- oder Inventarbearbeitungskonto. Die neutrale Übergangsszene erfordert ein persönliches Administrationskonto. Normalbetrieb wird anschließend bewusst freigegeben.
4. Bewahre die Planfassung zusammen mit der SQLite-Sicherung sowie den Dateien `.incident-state.json` und `.incident-events.jsonl` auf. Ein gespeicherter Notfallzustand kann nur mit der identischen Planfassung und passendem Patch wieder anlaufen.

Die generelle Positivfreigabe für beliebige neue gewöhnliche DMX-Ziele ist noch offen. Die vorhandene Schutzprüfung greift an den tatsächlich dokumentierten Pfaden und an ungeklärten verknüpften Geräten. Die elektrische Trennung und die Wirkung bei Ausfall oder Wiederanlauf gehören zur beaufsichtigten Inbetriebnahme. [Sicherheitsinventar](sicherheitsbeleuchtung.md) · [Aufbau des Notfallplans](ausgabeschutz.md)

## Kostenlose lokale KI

Starte Ollama lokal und wähle in der App ein tatsächlich installiertes Modell aus. Bildanalyse erfordert ein lokales Vision-Modell. Für textbasierte PDFs wird `pdftotext` benötigt. Die Profilanalyse kann gescannte Seiten mit `pdftoppm` und Tesseract verarbeiten, wenn beide Werkzeuge zur Verfügung stehen. Bei fehlenden Werkzeugen bleiben Text, Profilimport und manuelle Eingabe verfügbar.

Das Projekt enthält keine integrierte kostenpflichtige KI-API. Herstellerlinks und Dokumente sind manuell auswählbare Quellen. Technische Profilwerte werden unabhängig vom Modell geprüft. Freigegebenes Profilwissen verknüpft Hersteller, exaktes Modell, Firmware und Modus mit einer Profilrevision, Originalquelle, prüfender Person und Begründung. **KI-Wissen & Lernhistorie** zeigt die Versionen und erlaubt die Rücknahme. Eine Abfrage erhält nur freigegebene Einträge mit passenden Versions- und Modusangaben.

Die lokale Wissensdatei trägt standardmäßig das Suffix `.knowledge.json` am Inventarpfad. `LICHTREGIE_KNOWLEDGE_FILE` kann einen eigenen Pfad setzen. Sichere die Datei separat oder verwende den Export der Lernhistorie. Die Suche verwendet exakte Merkmale, Volltext und Synonyme.

## Firebase-Projektentwürfe

Die Anwendung verwendet die vorgegebene Konfiguration für `pgb-light` in `lib/firebase-config.cjs`. Der modulare Firebase-SDK-Client läuft im lokalen Node-Dienst. Er verwendet Auth und die Realtime Database. App-Sitzungen sind im Dienst voneinander getrennt. Weder DMX-Frames noch Steueraktionen, physische Ausgabeziele, Notfallfreigaben oder lokale KI-Dateien werden synchronisiert.

- Der Vorschlag für die RTDB-Regeln liegt in `firebase/database.rules.json`. Er verwendet den neuen Namensraum `pgbLightV5/{organization}`. Der vorhandene Datenbestand und die Produktionsregeln müssen vor dem Zusammenführen geprüft werden.
- Ein berechtigter Administrator hinterlegt Mitgliedschaften in `members/{uid}` auf Organisations- und Projektebene. Auf Organisationsebene gelten `admin`, `editor` und `viewer`, auf Projektebene `editor` und `viewer`. Die Anmeldung setzt ein vorhandenes Firebase-Konto und die freigegebene E-Mail-Anmeldemethode voraus. Selbstzuweisung und öffentliches Lesen sind in den vorgeschlagenen Regeln gesperrt.
- Unter **Firebase-Projektentwürfe** wird eine lokale Fassung zunächst vorgemerkt. Die Übertragung prüft die erwartete Cloud-Revision. Konflikte bleiben sichtbar und überschreiben keine fremde Fassung.
- Ein Cloud-Entwurf wird erst nach Vorschau und Bestätigung in das lokale Projekt übernommen. Das vorherige Projekt wird gesichert. Nur unveränderte Patches behalten ihre bisherigen lokalen Ausgabeziele. Abweichende Universen werden ohne physische Ausgabe übernommen.
- Cloud Storage hat in diesem Stand keine freigeschalteten Pfade. Organisationsweiter Inventarabgleich und geschützte Dokumentablage bleiben offen. Auth, RTDB, Hosting und Storage können abhängig vom bestehenden Tarif und Verbrauch Kosten verursachen.

### Lokale Tests

Installiere Firebase CLI und Java entsprechend der aktuellen Emulator-Anforderungen. Starte die Auth-, Datenbank- und Storage-Emulatoren. Starte den Testprozess mit `PGB_FIREBASE_EMULATOR=1` und führe `node --test test/firebase-workspace-emulator.test.cjs` im Projektordner aus. Der Emulator verwendet nur lokale Adressen. Wenn der verwendete Node-SDK-WebSocket Loopback über einen Unternehmensproxy leitet, starte den Emulator-Testprozess ohne diese Proxy-Variablen.

Der Emulator prüft Anmeldung, den lesenden Zugriff, fehlende Projektmitgliedschaft, unzulässige Rollenvergabe, Schutz vor Löschung und konkurrierende Revisionsschreibvorgänge. Testdaten und -konten gehören ausschließlich zum Emulator. Die Produktionsdatenbank und ihre aktuellen Regeln wurden bei diesen Prüfungen nicht verändert. Eine Freigabe für die Produktionsregeln ist nach Prüfung und Sicherung erforderlich. [Offizielle Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite)

## Abnahmegrenzen

Lokal wurden die Projektmigration, Sicherheitsklassifikationen, Inventarberechtigungen, strukturierte Profilanalyse, Wissensversionierung, Ausgabeprioritäten und bestehende Desktop-Abläufe getestet. Der lokale Ausgabedienst blockierte einen als geschützt dokumentierten sACN-Empfänger vor dem ersten Paket. Auf einem zweiten Loopback-Empfänger wurden die freigegebenen Testwerte und die neutrale Übergangsszene empfangen. Reale Ollama-Inferenz, macOS-/Windows-Inbetriebnahme, das EUROLITE MK2, ein physischer Etikettendrucker und die Notfallkonfiguration am Veranstaltungsort stehen noch aus. Der lokale Test von OCR und PDF-Verarbeitung umfasst die verfügbaren Werkzeuge und Testunterlagen. Automatische Quellenrecherche im Netz, geräteübergreifende atomare Kennungsreservierungen und die volle Firebase-Inventarsynchronisation sind spätere Schritte.
