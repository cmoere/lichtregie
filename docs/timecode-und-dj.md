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

## DJ-Anbindung am Pult

Öffne **Musikshow → DJ-Anbindung**. Wähle **DJ-Synchronisation** als Tempoquelle und starte die Musikshow über die gewohnte Bedienung am Pult. Bei aktiver Verbindung zeigt PGB Light Tempo und, sofern verfügbar, die Beat-Position. Bei Signalausfall blendet die Musikshow auf ihre Grundstimmung zurück.

### VirtualDJ / OS2L

- **Gleicher Rechner**. Wähle **Auf diesem Rechner** und öffne den Eingang. Trage in VirtualDJ bei `os2lDirectIp` beispielsweise `127.0.0.1:49171` ein.
- **Zwei Rechner**. Wähle die IP-Adresse des Lichtrechners, trage die private IPv4-Adresse des DJ-Rechners ein und öffne den Eingang. Mit **OS2L im Netzwerk ankündigen** kann VirtualDJ das Pult im lokalen Netz finden. Falls die Erkennung nicht verfügbar ist, trage die Adresse des Lichtrechners und den Port bei `os2lDirectIp` ein. Die TCP-Verbindung akzeptiert ausschließlich die eingetragene Absender-IP.
- Aktiviere OS2L bei Bedarf in den Optionen von VirtualDJ. PGB Light verarbeitet Beat und Tempo. Pad-, Szenen- und Transportbefehle starten keine Aktionen am Pult. [VirtualDJ-Optionen](https://virtualdj.com/manuals/virtualdj/appendix/optionslist.html) · [OS2L-Spezifikation](https://os2l.org/)

### Ableton Link

Installiere einmalig `aalink` für deinen Python-3-Interpreter. In einer eigenen Python-Umgebung funktioniert das mit `python -m pip install aalink==0.2.3`. Falls PGB Light einen anderen Interpreter findet, kannst du vor dem App-Start die Umgebungsvariable `PGB_LIGHT_PYTHON` auf den vollständigen Interpreterpfad setzen.

Wähle **Ableton Link → DJ-Eingang öffnen**. Aktiviere **Link** auch in Ableton Live oder deiner Link-fähigen App. Sobald ein weiterer Teilnehmer verbunden ist, übernimmt PGB Light Takt und Tempo. **Eingang schließen** beendet den lokalen Helfer. [Ableton-Handbuch](https://www.ableton.com/en/manual/synchronizing-with-link-tempo-follower-and-midi/) · [aalink](https://pypi.org/project/aalink/)

### OSC und bisherige Bridge

**OSC** öffnet weiterhin einen UDP-Eingang auf `127.0.0.1`, standardmäßig auf Port `49170`. Der bestehende Kommandozeilen-Helfer `helpers/pgb-dj-bridge.py` funktioniert weiterhin. In der installierten App liegt er unter `resources/helpers` beziehungsweise `Contents/Resources/helpers` auf dem Mac.

`python helpers/pgb-dj-bridge.py link` sendet über OSC. Für `python helpers/pgb-dj-bridge.py os2l` mit eigener Netzwerkerkennung brauchst du zusätzlich `zeroconf`. Mit `--address` und `--peer` setzt du eigene private Adressen. `--direct` nutzt TCP ohne Ankündigung. Ein abweichender OSC-Port wird mit `--osc-port` vor `link` oder `os2l` angegeben.

## Automatisch vorgeschlagene Musikabschnitte

Das separat installierbare, lokal ausführbare All-In-One-Modell kann beispielsweise mit `allin1 "Lied.wav"` eine Analyse unter `struct` erzeugen. Falls für deine Plattform besondere Systemvoraussetzungen gelten, verwende die Installationsanleitung des Projekts. Importiere die JSON-Datei unter **Musik-Zeitachse → Lokale Musikanalyse importieren**. PGB Light übernimmt unterstützte Abschnittsvorschläge, Beats und Taktanfänge. Dateipfade und Audiodaten gehören nicht zum importierten Projektinhalt. Das JSON-Format liefert für die einzelnen Abschnitte keinen Konfidenzwert. Prüfe deshalb Vorschläge und bestätige die Markierungen nach Gehör. Die manuell und automatisch eingetragenen Abschnitte können in der Zeitachse weiterbearbeitet werden. [All-In-One Music Structure Analyzer](https://github.com/mir-aidj/all-in-one)
