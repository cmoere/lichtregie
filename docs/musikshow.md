# Musikshow in PGB Light

## Show vorbereiten und starten

1. Öffne **Lichtsteuerung → Musikshow** und wähle eines der 32 Veranstaltungsprofile. Die Profilnamen sind Vorlagen, die du selbst auswählst. Paletten, Höchsthelligkeit, Grundlicht, Geschwindigkeit, Bewegung, Taktlänge, Gewichtung und Generatoren lassen sich pro Projekt anpassen. Über **Profil als Kopie speichern** legst du eine eigene Variante an.
2. Wähle die Gruppen oder Geräte unter **Gerätefreigabe für diese Show**. Ohne Auswahl übernimmt die Musikshow keine Geräte. Die Oberfläche zeigt übergangene Geräte und den jeweiligen Grund an.
3. Wähle die Betriebsart. **Festes BPM**, **Tap Tempo** und **Effektfolgen** funktionieren ohne Musikquelle. **AutoShow**, **Halbautomatisch**, **Sound to Light** und **Beat Sync** verwenden die lokale Audioanalyse. Im halbautomatischen Betrieb bedienst du die Palette, Gruppen und Effektwechsel. **MIDI Clock** und **OSC-Tempo** übernehmen das externe Tempo. **Musik-Zeitachse** folgt der lokalen Audiospur oder dem eingestellten externen Timecode.
4. Öffne die **Virtuelle Vorschau**. Dort verwendet PGB Light den Projektpatch, die Bühnenpositionen und den dokumentierten Aufbau der Pixel. Für positionierbare Geräte ohne örtliche Bewegungskalibrierung zeigt die Vorschau einen virtuellen Bewegungsbereich. Live bleibt die vorhandene Position dieser Geräte erhalten.
5. Starte vor Ort auf dem registrierten Veranstaltungsarbeitsplatz die bestehende DMX-Ausgabe. Gib die Helligkeit frei, prüfe die angeschlossenen Geräte und löse **AutoShow vor Ort starten** bewusst aus. Bestätige die Rückfrage mit **Starten**. Die DMX-Ausgabe läuft währenddessen weiter. **Stoppen · manuell übernehmen**, normale Cues, der Programmer, Blackout, Gerätetest und der zusätzliche Notfallmodus beenden die Musiksteuerung. Der Notfallmodus behält seinen bisherigen Vorrang.

## Audio und Zeitachse

- **Lokale Musikdatei** spielt eine im Betriebssystem unterstützte Datei über den integrierten Player ab. Die Tonspur wird im selben Programm analysiert. Wellenformberechnung ist für abspielbare Dateien bis 32 MiB und 60 Minuten verfügbar. Das Beat-Raster orientiert sich am eingestellten BPM-Wert.
- **Mikrofon, Line-in oder Loopback-Gerät** verwendet den gewählten lokalen Audioeingang. Damit lässt sich Musik von einem Mixer oder über ein vorhandenes virtuelles Audiogerät auf demselben Rechner analysieren. PGB Light leitet den Mikrofoneingang nicht an die Lautsprecher weiter.
- **Ton vom selben Rechner (Systemaudio)** ist in der Desktop-App für Windows und ab macOS 14.2 vorgesehen. PGB Light verwendet unter Windows Electron Loopback und unter macOS die Systemaudioaufnahme über Core Audio Tap. Für die verpackte macOS-App enthält die Anwendung die erforderliche Datenschutzhinweis-Angabe. Beim Start direkt aus Terminal oder IDE kann macOS die Freigabe dieser Umgebung zuordnen. [Electron-Dokumentation zur Audioaufnahme](https://www.electronjs.org/docs/latest/api/desktop-capturer#macos-versions-142-or-higher)
- **Audio aus einem Browser-Tab** ist beim Aufruf von PGB Light in einem Browser mit entsprechender Freigabe verfügbar. Wähle dort den Tab, in dem die Musik läuft, und teile dessen Audio. Die Möglichkeiten hängen von Browser und Betriebssystem ab. [Anforderungen an die Browser-Freigabe](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)
- Setze Markierungen für Szenen, Presets, Cue-Listen, Paletten und Effektgeneratoren. Die Marker verwenden stabile Projektkennungen. Überblendzeiten werden pro Marker gespeichert. Cues aus einer markierten Liste laufen mit ihren gespeicherten Fade-Zeiten und je zwei Sekunden Haltezeit weiter, bis die nächste Markierung übernimmt. Ein Generator-Marker schaltet den angegebenen Generator zusätzlich zum Profil ein. Eine spätere Generator-Markierung ersetzt diese zusätzliche Auswahl.
- Als Zeitquellen stehen Audiodatei, MIDI Timecode, SMPTE LTC und die OSC-Zeitposition zur Verfügung. Beim Dateiaustausch wird in der anderen Installation dieselbe lizenzierte Tondatei separat ausgewählt. Firestore und `.pgblight` speichern Profile, Paletten, Freigabeauswahl und Markierungen. Die Audiodatei, Aufnahme, Controller-Port-ID und persönlichen Bewertungen verbleiben lokal.

Die Beat-Erkennung wertet Pegel, Bassanstieg und zeitlich konsistente Impulse aus. Die Oberfläche kennzeichnet Tempoangaben mit der beobachteten Beat-Sicherheit. Musikalische Dynamik, Musikpause und heuristische Build-up-, Drop- und Tempowechsel-Kandidaten werden anhand lokaler Signalmerkmale angezeigt. Strophen, Refrains, Bridge sowie Intro und Outro können per Abschnittsmarke in der Zeitachse beschriftet werden. Die App kennzeichnet diese Zuordnung als manuell.

### Spotify oder einen anderen Player auf demselben Rechner verwenden

1. Starte die Musik im Player und wähle in **Musikshow → Lokales Audio** die Quelle **Ton vom selben Rechner (Systemaudio)**. Öffnest du PGB Light in einem geeigneten Browser, kannst du stattdessen den Tab mit dem Webplayer und dessen Audio teilen.
2. Klicke **Audioquelle verbinden**. Bestätige die Freigabe des Betriebssystems oder Browsers. macOS kann unter **Datenschutz & Sicherheit → Bildschirm- und Systemaudioaufnahme** eine Freigabe für PGB Light verlangen.
3. Prüfe, ob der Pegel in PGB Light ausschlägt. Nutze anschließend **Sound to Light**, **Beat Sync** oder **AutoShow**. Die Wiedergabe bleibt im Player. PGB Light analysiert die freigegebene Audiospur lokal für das Licht und legt keine Aufnahme an.
4. Falls Systemton auf dem Arbeitsplatz nicht verfügbar ist, wähle unter **Mikrofon, Line-in oder Loopback-Gerät** ein bereits eingerichtetes virtuelles Audioeingabegerät. Auf älteren macOS-Versionen ist das der vorgesehene Weg. Konfiguriere die Wiedergabe so, dass der Musikton weiterhin an deinen Lautsprechern oder Kopfhörern ausgegeben wird.
5. Mit **Audioanalyse trennen** beendest du die Freigabe in PGB Light. Wird die Freigabe vom Betriebssystem beendet, fällt eine laufende Musikshow wie bei einem Audioausfall auf den konfigurierten Grundzustand zurück.

Bei der Systemfreigabe kann auch Ton anderer laufender Programme erfasst werden. Die Aufnahmefreigabe der Plattform kann technisch einen Bildschirmtrack benötigen. PGB Light deaktiviert diesen Track im laufenden Stream und reicht ausschließlich den Audiotrack an den Analysator weiter. Den laufenden Systemton verwendet es weder als Audiodatei noch als Signal für die Lautsprecher. Spotify-Anmeldung und Abspielen bleiben beim jeweiligen Player. Spotify weist darauf hin, dass sein Standarddienst für private, nicht kommerzielle Nutzung vorgesehen ist. Für Veranstaltungen kommen dafür lizenzierte Musikquellen infrage. [Spotify-Hinweise zur öffentlichen Nutzung](https://support.spotify.com/us/article/spotify-public-commercial-use/)

## Effekte und Schutz

Color, Move, Beam, Dimmer, Pixel, Chase, Beat, Ambient, weiche Lichtakzente und AutoShow lassen sich parallel aktivieren. Generatoren mit höherer Priorität überschreiben kompatible Farb-, Bewegungs- oder Beam-Parameter im selben Bereich. Helligkeitseffekte werden multipliziert und durch die Profilgrenze sowie den vorhandenen Master und Gruppenmaster begrenzt. Die automatische Auswahl verwendet Mindest- und Höchstdauer, Beat- oder Taktanzahl, Gewichtung, Wechselwahrscheinlichkeit und Wiederholungssperre.

Automatische Bewegung bleibt innerhalb der am Arbeitsplatz kalibrierten Grenzen. Unkalibrierte Achsen und gemeinsam adressierte Geräte werden für diese Funktionen ausgespart. Pixel-Farbwellen und Lauflichter verwenden die Segment-IDs des Geräteprofils. Beam-Effekte nutzen kontinuierliche Zoomkanäle und dokumentierte Gobo-Bereiche.

Wähle für den Pixel-Generator **Pendellauflicht** oder **Von innen nach außen**. Für Move FX stehen **Ellipse** und **Diagonalpendel** zur Verfügung. Ergänzte Farbpaletten sind **Polarlicht**, **Kupfer und Bernstein**, **Lavendel und Perlmutt** sowie **Petrol und Koralle**.

Die Musikshow verwendet ausschließlich weiche Lichtakzente. Ausgeschlossene Sondergeräte, Schutzanlagen und Rettungszeichen bleiben im vorhandenen Inventar- und Schutzpfad. Bei Signal- oder Tempoausfall blendet die Musikshow in die konfigurierte Grundhelligkeit und Startfarbe, hält Bewegung und Beam und übernimmt bei Rückkehr des Signals wieder die zuletzt gewählte Betriebsart. Ein Ausfall des DMX-Dienstes wird zusätzlich durch dessen bestehendes Abschaltverhalten abgefangen.

Verwende für die automatisch gesteuerten Empfänger eine eindeutige Signalquelle. PGB Light nutzt seine vorhandene USB-, Art-Net- oder sACN-Sitzung und öffnet für AutoShow keinen weiteren DMX-Sender. Ob ein externer Controller unicast an denselben Node sendet, lässt sich vom PGB-Rechner aus nicht zuverlässig erkennen. Der gemeinsame Aufbau mit Wolfmix oder einem zweiten Pult muss deshalb am konkreten Node einschließlich Quellenwahl und Prioritäten geprüft werden.

## Controller und Schnittstellen

| Weg | Funktionsumfang in PGB Light |
| --- | --- |
| MIDI Clock | 24 Ticks pro Viertelnote am ausgewählten Eingang, Status und Ausfallerkennung |
| MIDI Timecode | Vorwärts gesendete Quarter-Frame-Nachrichten mit 24, 25, 29,97 DF und 30 Bildern pro Sekunde |
| MIDI CC | Lokal zuweisbare Fader oder Drehregler für Energie, Helligkeit und Geschwindigkeit |
| Tastatur, Nummernblock und Stream Deck | Musikshow-Befehle über das bestehende Tastaturprofil. Ein Stream Deck kann dieselben Tastenkombinationen senden |
| OSC | Lokaler UDP-Eingang für Tempo, Beat und Zeitposition. Ein OSC-fähiger Client auf demselben Rechner kann ihn bedienen |
| DMX, Art-Net und sACN | Ausgabe über die bereits konfigurierte Route des lokalen DMX-Dienstes |

Der OSC-Eingang ist nach dem Öffnen auf `127.0.0.1:49170` oder dem gewählten Port erreichbar. Unterstützt werden einzelne OSC-Nachrichten. `/pgblight/tempo` akzeptiert eine Ganz- oder Gleitkommazahl in BPM, `/pgblight/beat` kommt ohne Argument, `/pgblight/time` akzeptiert eine Position in Sekunden. Diese Nachrichten können eine Musikshow weder starten noch Live-Schaltbefehle auslösen. [MIDI Time Code](https://midi.org/midi-time-code) · [OSC-Spezifikation](https://opensoundcontrol.stanford.edu/spec-1_0.html)

Ableton Live oder andere DAWs lassen sich verwenden, wenn sie über den ausgewählten MIDI-Eingang Clock oder Timecode ausgeben. VirtualDJs OS2L ist ein eigener TCP-Dienst mit DNS-SD-Erkennung. Eine optionale DJ-Bridge leitet Timing aus Ableton Link und OS2L an den lokalen OSC-Eingang weiter. [Einrichtung der DJ-Bridge](timecode-und-dj.md) Für Rekordbox, Serato, Traktor, Engine DJ, SoundSwitch, Wolfmix, Lightkey, Daslight, MagicQ, QLC+, grandMA und Companion sind derzeit die beschriebenen Standardwege über passende Audio-, MIDI-, Tastatur- oder OSC-Ausgaben relevant. Es liegen keine individuellen Hardware-Kompatibilitätstests oder proprietären Fernsteuerungsintegrationen vor. [Ableton Link](https://www.ableton.com/en/link/) · [OS2L](https://os2l.org/) · [Bitfocus Companion](https://bitfocus.io/companion)

## Lokale Vorlieben und Abnahme

Mit **Gefällt mir**, **Gefällt mir nicht** und **Einstellung als Korrektur bestätigen** speichert PGB Light persönliche Vorlieben am Rechner. Der zustimmungsbasierte Vorschlag verwendet lokal bestätigte Einstellungen für das gewählte Veranstaltungsprofil. Ein installiertes Ollama-Modell kann optional eine neue Lichtstimmung aus diesen Angaben entwerfen. Erst **Vorschlag als Profilentwurf speichern** legt einen neuen Projektentwurf an. Die AutoShow-Engine selbst benötigt weder Ollama noch einen Internetdienst.

Die automatisierten Prüfungen decken Beat- und Tempoerkennung, MIDI Clock, MIDI Timecode, OSC-Eingang und Portkonflikte, begrenzte Helligkeit und Bewegung, das Grundlicht bei Ausfall, Pixel- und Gobo-Zuordnung, die Übernahme der Zeitachse und unveränderte Schutzkanäle ab. Der Electron-Test prüft die Musikvorschau sowie die sperrende physische Ausgabe im Remote-Modus. Der Firestore-Emulator prüft die Übertragung und Freigabe der Lichtprogrammierung ohne Audiodatei. Hardwaretests am EUROLITE MK2, der Systemtonaufnahme mit Spotify unter Windows und macOS, an echten MIDI-Geräten und am Aufbau mit Wolfmix stehen aus.

Ausführliche Hinweise zu Scheinwerfern, Aufhängung, Elektrik, Nebel, Spezialeffekten, Timecode und Notfällen stehen im [Sicherheitsleitfaden](sicherheitsleitfaden.md).
