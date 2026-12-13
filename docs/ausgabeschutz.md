# Ausgabeschutz und zusätzlicher Notfallmodus

## Physische Trennung und Sperren

Vorgeschriebene Sicherheits- und Rettungszeichenbeleuchtung benötigt eine eigenständige Versorgung und Steuerung. Qualifizierte Verantwortliche beurteilen die physische Trennung einschließlich Schaltpfaden, Dimmerpacks, Netzwerk-Gateways und zusätzlicher Sender. In Lichtregie sind unabhängige Anlagen Inventar- und Dokumentationsobjekte.

USB-DMX, Art-Net und sACN übertragen jeweils alle 512 Kanäle eines Universums. Eine dokumentierte Schutzsperre betrifft deshalb das ganze physische Ziel und gegebenenfalls das zugeordnete logische Universum. Der Server prüft Anfangsframes, laufende Frames und Abschlussframes einschließlich der sACN-Streamfreigabe. Ein ungeklärter dokumentierter Steuerungspfad blockiert den Start. Für die Abbildung der Schutzsperren müssen alle tatsächlichen Ausgabepfade einschließlich alternativer Protokolle und Ziele erfasst werden.

Übertragung und Empfang sind getrennte Beobachtungen. Die Netzwerkprotokolle bestätigen lokal die Übergabe an das Betriebssystem. Der Hardwarezustand, die Lichtwirkung am Gerät und das Verhalten bei Strom- oder Signalverlust bleiben ohne geeignete Rückmeldung unbekannt. Externe Sender, Merger und eigenständige Geräteprogramme erfordern eine Prüfung vor Ort.

## Lokalen Notfallplan einrichten

Die Anwendung liest den freigegebenen JSON-Plan aus `PGB_INCIDENT_PLAN`. Ohne gesetzte Variable verwendet sie die lokale Inventardatei mit dem zusätzlichen Suffix `.incident-plan.json`. Die Konfiguration wird lokal gepflegt und versioniert.

| Feld | Inhalt |
| --- | --- |
| `version` | Positive Ganzzahl für den dokumentierten Revisionsstand |
| `approvedBy` | Zuständige Person für die Freigabe |
| `approvedAt` | Freigabezeitpunkt als ISO-Zeitstempel |
| `outputs` | Vollständige Liste der physischen Ziele mit `universe` und `kind`. USB benötigt `path` und das Interfaceprofil in `profile`. Art-Net und sACN benötigen `host` und `address`. |
| `fixtures` | Vollständige Liste der Geräte an diesen Ausgängen. Jeder Eintrag enthält `id`, `universe`, `start`, das Geräteprofil als JSON-Objekt in `profile` und die Moduskennung `modeId`. |
| `fixtures[].incident` | Bestätigte, gerätespezifische DMX-Werte nach Kanal-ID für den zusätzlichen Notfallmodus |
| `fixtures[].neutral` | Separat bestätigte, gerätespezifische DMX-Werte nach Kanal-ID für die neutrale Übergangsszene |

Ein Grobkanal mit Feinkanal erhält einen gemeinsamen 16-Bit-Wert unter der ID des Grobkanals. Im Inventar werden die verifizierten Bytes für den Notfallzustand nach der relativen Kanalnummer ab 1 gespeichert. Das logische Gerät benötigt eine wirksame Freigabe als zusätzliche Veranstaltungsbeleuchtung mit passender Inventarzuordnung, Universum, Startadresse, Profilrevision und Modus. Der Plan muss mit dem vollständigen aktiven Patch und den physischen Zielen übereinstimmen.

Bei bewusster lokaler Aktivierung gelten die geprüften Planwerte vor normalen Cues, Tests, Blackout und Grand Master. Nach der gesonderten Freigabe bleibt die neutrale Übergangsszene aktiv, bis die Show bewusst wieder freigegeben wird. Nach einem Neustart wird der hinterlegte Zustand mit exakt derselben Planfassung wiederhergestellt, sobald die passende Ausgabe gestartet wird. Die lokalen Dateien `.incident-state.json` und `.incident-events.jsonl` ergänzen den Pfad der Inventardatei.

Die Planprüfung und die Priorität der Ausgabe werden mit simulierten USB- und Netzwerktransporten getestet. Die praktische Freigabe umfasst eine beaufsichtigte Prüfung mit bestätigten Veranstaltungsgeräten, dokumentierter Versorgungskette und Prüfung von Signalausfall und Wiederanlauf. Bei einem realen Vorfall gelten die betrieblichen Notfallmaßnahmen.
