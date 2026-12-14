# Timecode und DJ-Synchronisation

## SMPTE-Zeitachse

Öffne **Musikshow → Musik-Zeitachse**. Stelle eine Zeitquelle ein, setze die Markierungen relativ zum Showbeginn und wähle für den Ablauf die Betriebsart **Musik-Zeitachse**.

| Zeitquelle | Signal und Bedienung |
| --- | --- |
| Lokale Musikdatei | Die Zeitachse folgt der Wiedergabeposition des integrierten Players. |
| MIDI Timecode | Viertelbildnachrichten in Vorwärtsrichtung. Unterstützte Raten sind 24, 25, 29,97 Drop-frame und 30 fps. Wähle den MIDI-Eingang unter **MIDI Clock und Controller**. |
| SMPTE LTC über Audio | Verbinde einen separaten Line-Eingang unter **Lokales Audio**. Wähle Bildrate und Eingangskanal unter **Musik-Zeitachse** und klicke **LTC-Empfang starten**. Unterstützt sind 23,976, 24, 25, 29,97, 29,97 Drop-frame und 30 fps in Vorwärtsrichtung. |
| OSC-Zeitposition | Ein lokaler Sender überträgt `/pgblight/time` mit der Position in Sekunden. |

Bei MTC und LTC entspricht **Show-Start im Timecode** der absoluten Position, an der die Show bei Sekunde null beginnen soll. Für eine Zuspielspur mit Start bei einer Stunde trägst du beispielsweise `01:00:00:00` ein, bei Drop-frame `01:00:00;00`. Die Anzeige zeigt den eingehenden Timecode. **Aktuelle Position übernehmen** kopiert die relative Position in das Zeitmarkenfeld.

LTC verarbeitet das Signal lokal mit einem AudioWorklet. Es rastet nach aufeinanderfolgenden gültigen Frames ein. Bildrate, Drop-frame-Kennzeichnung und Signalqualität müssen mit dem Zuspieler übereinstimmen. Bei Signalverlust geht die Musikshow auf ihre Grundstimmung zurück. Die Tonspur mit LTC gehört auf einen separaten Line-Eingang und darf nicht in die Publikumsbeschallung gelangen. Prüfe Startversatz, Signalverlust, Sprünge sowie die Übernahme am Pult vor Einlass. MIDI Full Frame, rückwärts laufendes LTC und höhere LTC-Bildraten sind derzeit offen. [MIDI Time Code](https://midi.org/midi-time-code) · [libltc](https://x42.github.io/libltc/)

## Ableton Link und OS2L

Die DJ-Bridge ist ein separates Hilfsprogramm. Die Desktop-App erhält ausschließlich Tempo und Beat über ihren vorhandenen lokalen OSC-Eingang. Die ausgelieferte App enthält das Skript unter `resources/helpers/pgb-dj-bridge.py`, unter macOS innerhalb des App-Pakets in `Contents/Resources/helpers`. Im Repository steht es unter `helpers/pgb-dj-bridge.py`. Für die Bridge sind Python und je nach Quelle eine freie Bibliothek erforderlich. Die normale Musikshow benötigt diese Bibliotheken nicht.

1. Öffne in PGB Light **Musikshow → OSC-Zeitsynchronisation**, aktiviere den lokalen UDP-Port `49170` und wähle **OSC-Tempo**.
2. Installiere für die gewünschte Quelle die passende Bibliothek in einer eigenen Python-Umgebung und starte die Bridge.

   ```sh
   # Ableton Link
   python -m pip install aalink==0.2.3
   python helpers/pgb-dj-bridge.py link

   # OS2L standardmäßig auf demselben Computer mit DNS-SD
   python -m pip install zeroconf==0.150.0
   python helpers/pgb-dj-bridge.py os2l
   ```

3. Aktiviere Link oder OS2L im jeweiligen DJ-Programm. Ableton Link liefert Tempo erst bei einem weiteren Teilnehmer im Link-Netz. OS2L veröffentlicht den Dienst `_os2l._tcp` für automatische Erkennung und akzeptiert standardmäßig ausschließlich den lokalen Rechner. Wenn Audio- und Lichtsoftware auf zwei Rechnern laufen, kann OS2L mit `--address <private IPv4>` und `--peer <private IPv4 des DJ-Rechners>` auf genau diese Verbindung beschränkt werden. TCP-Port `49171` ist der Standard der Bridge. `--direct` deaktiviert DNS-SD bei einem Client mit manueller Verbindungsadresse. Bei abweichendem OSC-Port steht `--osc-port` vor `link` oder `os2l`.

Keine Nachricht der Bridge startet die Musikshow. OS2L-Befehle für Buttons, Szenen und Beleuchtung werden ignoriert. In PGB Light bleibt die bewusste Freigabe am registrierten Pult erforderlich.

Getestet sind OS2L-TCP-Nachrichten und lokale DNS-SD-Erkennung, der Austausch zwischen zwei Ableton-Link-Teilnehmern sowie die Umsetzung auf OSC. Ein aktiver Tempo-Sender behält die Eingabe bis zum Ablauf seines Signals. Einen Einsatz mit VirtualDJ, einer konkreten Link-Veranstaltung, Wolfmix und dem EUROLITE MK2 vor Ort muss die Hardwareabnahme separat bestätigen. [Ableton Link](https://www.ableton.com/en/link/) · [aalink](https://pypi.org/project/aalink/) · [OS2L](https://os2l.org/)


## Automatisch vorgeschlagene Musikabschnitte

Das separat installierbare, lokal ausführbare All-In-One-Modell kann beispielsweise mit `allin1 "Lied.wav"` eine Analyse unter `struct` erzeugen. Falls für deine Plattform besondere Systemvoraussetzungen gelten, verwende die Installationsanleitung des Projekts. Importiere die JSON-Datei unter **Musik-Zeitachse → Lokale Musikanalyse importieren**. PGB Light übernimmt unterstützte Abschnittsvorschläge, Beats und Taktanfänge. Dateipfade und Audiodaten gehören nicht zum importierten Projektinhalt. Das JSON-Format liefert für die einzelnen Abschnitte keinen Konfidenzwert. Prüfe deshalb Vorschläge und bestätige die Markierungen nach Gehör. Die manuell und automatisch eingetragenen Abschnitte können in der Zeitachse weiterbearbeitet werden. [All-In-One Music Structure Analyzer](https://github.com/mir-aidj/all-in-one)
