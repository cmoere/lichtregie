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

## Dunkelfahrt über Szenentasten

1. Speichere für **Lobpreis** und **Predigt** feste Positionen für den Moving Head. Öffne die Einstellungen der Zieltaste **Predigt** und wähle **Dunkelfahrt je Moving Head**.
2. Wähle den Moving Head und aktiviere **Bei Aktivierung im Dunkeln fahren**. Stelle ein, wie lange der Kopf vor Fahrtbeginn dunkel bleibt, wie lange er bis zur Zielposition braucht und wie schnell er anschließend einblendet. Trage die am Gerät gemessene Fahrzeit plus Reserve ein.
3. Klicke im Betrieb auf **Predigt**. Der ausgewählte Kopf wird an seiner bisherigen Position dunkel, erhält dann die neue Position und blendet erst nach der Wartezeit wieder ein. Die Funktion arbeitet mit verbundenen sowie mit getrennten Szenentasten. Andere aktive Cues behalten ihre Werte auf den übrigen Geräten. Für den Rückweg aktiviere die Dunkelfahrt auch für **Lobpreis**. Der Klick ruft diese Position auch dann ab, wenn die ungruppierte Lobpreis-Taste noch aktiv ist.
4. Öffne **Übergang prüfen …** direkt an der Zieltaste oder frag LUMI „Prüfe den Übergang Lobpreis → Predigt“. Die Vorschau berechnet die Sollpositionen und Pegel ohne DMX. Teste Shutter, Mindestdimmer und die Fahrzeit vor dem Einsatz vor Ort.

Ein Abbruch oder eine blockierte Zielposition kann den betroffenen Kopf dunkel halten. Starte aus dieser Situation eine neue konfigurierte Dunkelfahrt mit einer festen Zielposition. Manuelle Überblendungen zu einem Cue mit Dunkelfahrt sind gesperrt. Starte solche Cues über die Taste oder die normale Weiterschaltung der Cueliste.

## Kontext, Teamboard und Übergaben in LUMI

- Bei genau einem ausgewählten Gerät in Patch oder Raumplan zeigt LUMI den aktuellen Bezug im Chat. Wähle im Kontextfeld ein Gerät direkt oder verwende **Nur Projekt**. „Passt die Adresse so?“ prüft den Patch des Geräts. „Zeige den letzten DMX-Frame“ zeigt die zuletzt gesendeten Kanalwerte für dieses Gerät, falls die Ausgabe läuft. Hänge das passende Herstellerhandbuch an und frage „Vergleiche den Patch mit dem Handbuch“, um erkannte Kanalzahlen mit ihren Fundstellen zu sehen.
- Frage „Was muss ich vor Sonntag prüfen?“ oder schreibe „Bereite den Sonntagsgottesdienst vor“. Prüfe die vorgeschlagenen Schritte und übernimm die gewünschten Aufgaben. Im **Teamboard** kannst du sie zuweisen, terminieren, verbinden und abhaken. Bei Änderungsvorschlägen bleiben die ursprünglichen Werte sichtbar. **Rückgängig** ist verfügbar, solange der betroffene Bereich seit der Übernahme unverändert ist.
- **Teamwissen** gehört zur Projektdatei und wird bei Projektfreigaben mitgegeben. Das persönliche Gedächtnis bleibt separat. Ein Wissenseintrag für den Veranstaltungsort gilt lokal für die ausgewählte Installation. Mit **Heute bestätigen** kennzeichnest du geprüftes Teamwissen.
- **Übergabe** im Teamboard bündelt Aufgaben und Teamwissen zum Herunterladen oder als Entwurf für einen Protokolleintrag. Offene Aufgaben kannst du auch als Technikcheck öffnen. Mit „Inventarentwurf“ kannst du ein Inventarformular aus dem gewählten Gerätekontext vorfüllen. LUMI legt dadurch noch keinen Inventar- oder Protokolleintrag an.

## Strom und Kabel im Browser

Öffne im **Online-Szenenplan** den Bereich **Strom und Kabel**. Dort kannst du Geräte, Stromanschlüsse, Kabelwege und Raumobjekte über die Liste oder im Plan auswählen. Bei der Rolle **Bearbeitung** kannst du Stromkreis, Absicherung, Steckplätze, Leistungen und Kabeldaten dokumentieren. Zum Anlegen eines Kabels wählst du Kabelart, Anfang und Ende. Die Planänderungen lassen sich im Browser speichern und in PGB Light über **Online-Plan …** prüfen und übernehmen.

Mit **Gerät hinzufügen** legst du ein Gerät mit Name und Grundprofil an und platzierst es im Plan. DMX-Adresse und genaues Profil kannst du nach der Übernahme im Desktop-Patch einrichten. Geräte, Kabel und Raumobjekte können jeweils bis zu 15 Fotos mit Bildbeschreibung enthalten. Wähle im Web oder in PGB Light den Eintrag und öffne **Fotos zum Eintrag**. Im Desktop-Inventar findest du die Galerie in der Bearbeitung des Inventareintrags. Fotos im Bühnenplan werden mit dem angemeldeten Online-Plan übertragen.

Für die Raumplanung vor Ort öffnest du am Rechner **Bühne und Kabel → Online-Plan …** und lädst den Bühnenplan hoch. Über **Auf dem Handy öffnen** bekommst du einen QR-Code für Safari auf dem iPad. Im Plan kannst du Steckdosen, Kabelwege und Raumobjekte hinzufügen und verschieben. Wähle in der 2D-Ansicht eine Kabelart, tippe auf den Startpunkt, dann bei Bedarf auf den Boden für Knicke und zuletzt auf den Zielpunkt. Nach dem Speichern holst du die Änderungen am Rechner über **Online-Plan … → Änderungen holen**. Im DMX-Patch bringt dich **Fertig** zurück zu **Live**.

**Angemeldet bleiben** speichert die Anmeldung im Browser. Ohne Auswahl endet sie mit der Sitzung des Tabs. Ein mehrdeutiger Fehler vom Anmeldedienst erscheint als Hinweis, beide Anmeldedaten zu prüfen.
