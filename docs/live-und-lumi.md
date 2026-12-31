# Einen Gottesdienst mit PGB Light vorbereiten

## Am Lichtrechner

1. Öffne dein Projekt und wähle **Live → Cues prüfen …**. Vergleiche leere Cues, Geräte im Lager und fehlende Dimmerwerte mit dem Original. Ein leerer Cue kann beabsichtigt sein.
2. Falls **Separaten Dimmer anlegen …** angeboten wird, prüfe die Geräteliste. Erst nach Bestätigung entsteht ein ausgeschalteter Fader auf einer eigenen Seite. Das Original bleibt erhalten. Bei null gibt der neue Fader die Geräte an andere Cues zurück.
3. Wähle die gewünschte Liste und öffne **Live → Virtuelle Generalprobe …**. Die Probe läuft separat und sendet selbst kein DMX. Bereits aktive Ausgaben laufen weiter. Bei manuellem GO simuliert PGB Light mindestens eine Sekunde. Die fünf Stichproben je Cue können kurze Einbrüche übersehen.
4. Prüfe gemeldete Dunkelphasen, Pegelsprünge und Bewegungen im Ablauf. Ein absichtlicher Blackout kann ebenfalls eine Meldung auslösen. In der 3D-Ansicht kannst du von vorne, hinten und beiden Seiten schauen. Gobo, Iris, Fokus und Frost sind angenähert.
5. Mit **Pause** hältst du die automatische Weiterschaltung der Liste an. **Fortsetzen** zählt die verbleibende Zeit weiter. Effekte und laufende Überblendungen können weiterlaufen.
6. Im Cue-Inspektor kannst du unter **Fade-Zeiten je Eigenschaft und Gerät** Wartezeit und Dauer für Ein- und Ausblenden getrennt einstellen. Ein leeres Feld erbt die Einstellung der Eigenschaft oder des Cues. Eine eingetragene Null ist ein Sofortwert. Die automatische Weiterschaltung zählt die längste Einblendung zur Haltezeit hinzu.

## Auf dem iPad

- Am Lichtrechner kannst du beim QR-Code zwischen **Nur Ansicht** und **Szenen und Fader steuern** wechseln. Beide Links enden gemeinsam mit der Freigabe.
- Unter **Favoriten wählen** markieren Sie häufig gebrauchte Szenen. Sie erscheinen oben auf diesem Gerät. Mit **Große Szenentasten** vergrößern Sie die Tasten für Ihr Gerät. Beide Einstellungen wirken lokal.
- Oben sehen Sie aktive freigegebene Szenen und Fader über null. Im **Technikcheck** sehen Sie, welche Hinweise Sie bestätigt haben. Prüfen Sie beim Ambientelicht die Steckdosen links und rechts und bei der Bühne STAGE 1 und STAGE 2 im Technikbereich. Das iPad misst die Stromversorgung nicht.
- Pro Hinweis wird **Okay** nach sechs sichtbaren Sekunden freigegeben. Bei Verbindungsverlust verschwindet die bisherige Statusanzeige. Warten Sie auf die automatische Wiederverbindung und prüfen Sie den aktuellen Stand. Bei einer Aufforderung zum Koppeln scannen Sie den aktuellen QR-Code am Lichtrechner.

## LUMI und Projektwissen

- Hänge einen Ablauf als DOCX im Chat an und schreibe „Erstelle einen Ablauf aus dem Dokument“. Wähle **Ablauf einlesen** und prüfe den Vorschlag. Das Einlesen startet keine Wiedergabe. Bei DOCX wird der Haupttext ausgelesen. Feste Seitenzahlen sind dabei nicht verfügbar.
- Frage bei einem Problem beispielsweise „Warum ist die Bühne dunkel?“ und prüfe die angezeigten Werte. Nur das Pult kennt den berechneten Zustand. Kontrolliere das tatsächliche Licht vor Ort.
- Speichere eine bewährte Lösung mit **Als Lösung merken**. Prüfe veraltete Projekteinträge, bevor du sie wieder verwendest. Du kannst dein Gedächtnis als JSON exportieren und Einträge wieder einlesen. Behandle die Datei wie deine Projektunterlagen.
- Der Schalter **LUMI aktivieren** in den KI-Einstellungen blendet Chat und KI-Werkzeuge ein oder aus. Modelle, Gespräche und Download-Einstellungen bleiben erhalten.
- In WebScan kannst du eine Messung mit **Als Vergleich merken** festhalten. Vergleiche danach die zweite Messung. Bei mehr als 5 cm und zugleich mehr als 2 % Abweichung solltest du nachmessen. Auch zwei übereinstimmende Scans können denselben Messfehler enthalten.
- Mit **Als Vorlage verwenden** kannst du eine Veranstaltung erneut planen. Für datierte Veranstaltungen erhältst du über **Kalenderdatei (.ics)** einen ganztägigen Termin.

## Für die Technik

**OSC** verwendet im folgenden Beispiel die Seite „Sonntag“ und die Liste „Zugabe“. Ersetze Leerzeichen durch Unterstriche. Wähle eindeutige Namen. Bei mehreren gleichnamigen Listen auf der Seite kannst du die Listen-ID verwenden.

| OSC-Adresse | Wirkung |
| --- | --- |
| `/live/Sonntag/cuelist/Zugabe/pause` | Automatische Weiterschaltung anhalten |
| `/live/Sonntag/cuelist/Zugabe/resume` | Fortsetzen |
| `/live/Sonntag/cuelist/Zugabe/togglePaused` | Zwischen Pause und Fortsetzen wechseln |
| `/live/Sonntag/cuelist/Zugabe/modifier/intensity` | Zahlenwert von 0 bis 1 auf den eingestellten Regelbereich abbilden |

**MIDI** merkt sich beim Anlernen den Eingangsnamen. Prüfe bei gleichnamigen Controllern die Zuordnung im Monitor. Wähle die Auflösung und den passenden Modus des Drehgebers sowie die gewünschten Ausgänge für die LED-Rückmeldung.

**Art-Net** sucht erst auf deinen Klick auf **Art-Net-Nodes suchen** im ausgewählten lokalen Netz. Stoppe vor der Suche DMX-Ein- und -Ausgabe. Prüfe nach **Übernehmen** die Zieladresse und das Universum vor dem Speichern. Die Suche verwendet [ArtPoll und ArtPollReply aus der Art-Net-Spezifikation](https://art-net.org.uk/downloads/art-net.pdf#page=29).

**WLED** lässt sich direkt oder auf Wunsch für eine DMX-Sitzung mit Master und Blackout steuern. Die Kopplung gilt für ein Gerät. Die Farbe betrifft ein Segment, Master und Blackout betreffen das ganze Gerät. Nach dem Aufheben des Blackouts kann das Gerät wieder leuchten. Bei Verbindungsabbruch oder Sitzungsende kann der letzte Zustand bestehen bleiben. Prüfe ihn vor Ort.

## Philips Hue

1. Öffne **DMX-Ausgabe → Philips Hue** am entsperrten lokalen Lichtpult. Gib die private IPv4-Adresse ein, die in deiner Hue-App angezeigt wird.
2. Prüfe die Bridge und bestätige den angezeigten Fingerabdruck. Drücke die Taste an deiner Bridge und schließe die Kopplung ab. Der Fingerabdruck wird bei jeder Verbindung geprüft. Wenn das System einen sicheren Schlüsselspeicher bereitstellt, wird der Hue-Schlüssel dort verschlüsselt gespeichert. Sonst gilt die Verbindung für diese Sitzung.
3. Öffne **Philips Hue** erneut und wähle eine einzelne Leuchte, einen Raum, eine Zone oder eine gespeicherte Hue-Szene. Beim Einschalten kannst du die Helligkeit und bei farbfähigen Zielen die Farbe setzen. Ein leeres Helligkeitsfeld behält den bisherigen Wert.
4. **Bridge trennen** entfernt die lokal gespeicherte Verbindung. Falls sich das Bridge-Zertifikat geändert hat, prüfe die Bridge und kopple sie erneut.

Hue verwendet einzelne HTTPS-Befehle über CLIP v2. Master und Blackout am DMX-Pult greifen dafür nicht. Laufende DMX-Effekte gehören in die dafür vorgesehene Ausgabe. [Philips Hue API](https://developers.meethue.com/new-hue-api/) · [OpenHue API](https://www.openhue.io/api/openhue-api/light)
