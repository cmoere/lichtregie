# Elgato Stream Deck

PGB Light steuert ein Elgato Stream Deck direkt über USB. Die Elgato-Software wird dafür nicht gebraucht und darf nicht gleichzeitig laufen, weil sie das Gerät sonst belegt.

Unterstützt werden die Modelle mit Tasten-Displays: Stream Deck (Original, MK.2), Mini, XL, Neo und Stream Deck + mit seinen vier Drehreglern und dem Display darüber.

## Einrichten

Dieselbe Anleitung steht in PGB Light unter **Werkzeuge → Hilfe → Stream Deck verbinden**, mit Haken für erledigte Schritte und Knöpfen zur richtigen Stelle.

1. Elgato-Software beenden (auch im Infobereich bzw. in der Menüleiste).
2. Stream Deck einstecken und in PGB Light **Werkzeuge → Stream Deck** öffnen. Das Gerät verbindet sich selbst; sonst **Stream Deck verbinden** wählen.
3. **Vorschlag laden** belegt die Tasten passend zum Modell: GO, Zurück, Licht aus, Master − und + sowie die Szenen. Eine zweite Seite enthält die Lightkey-Cues. Unten rechts liegt auf jeder Seite die Notfalltaste.
4. **Bedienung am Stream Deck freigeben** einschalten. Die Freigabe gilt nur für diesen Rechner und bleibt nach einem Neustart erhalten.

Die Belegung wird im Projekt gespeichert. Helligkeit und Freigabe gehören zum Rechner.

## Tasten belegen

Eine Taste in der Vorschau anklicken und rechts die Aktion wählen. Beschriftung und Farbe sind optional; ohne Angabe übernimmt die Taste Namen und Farbe der Szene oder des Cues.

| Aktion | Rückmeldung auf der Taste |
| --- | --- |
| Szene auslösen | leuchtet, solange die Szene aktiv ist |
| GO · nächste Szene, Zurück · vorige Szene | zeigt den Namen der nächsten bzw. vorigen Szene |
| Licht aus / ein | leuchtet bei Blackout |
| Grand Master +10 % / −10 % | zeigt den aktuellen Wert |
| DMX starten / stoppen | leuchtet bei laufender Ausgabe |
| Lightkey-Cue, Lightkey-Preset | Füllstand während der Überblendung, leuchtet wenn aktiv |
| Lightkey-Seite zeigen, Tap Tempo, alle Cues aus | Tap blinkt im Takt |
| Notfallmodus (2 s halten) | Fortschrittsring beim Halten, rot wenn aktiv |
| Stream-Deck-Seite weiter / zurück | wechselt die Seiten auf dem Gerät |

Gesperrte Tasten zeigen ein Schloss: vor der Freigabe, ohne laufende DMX-Ausgabe, im Notfallmodus oder wenn der Lightkey-Bereich gesperrt ist.

## Drehregler (Stream Deck +)

Jeder der vier Regler lässt sich mit Grand Master, Lightkey-Master oder Lightkey-Tempo belegen. Das Display darüber zeigt Name und Wert. Drücken auf den Tempo-Regler tippt den Beat.

## Sicherheit

- Szenen, GO, Master, Licht aus und Lightkey reagieren nur nach der Freigabe und nur bei laufender DMX-Ausgabe – mit denselben Prüfungen wie die Tasten in PGB Light.
- Die Notfalltaste funktioniert immer, muss aber 2 Sekunden gehalten werden. Sie hält das zuletzt gesendete DMX-Signal und sperrt die Live-Bedienung. Ist ein geprüfter Notfallplan hinterlegt und ein Inventar-Konto angemeldet, aktiviert sie diesen. Beenden lässt sich der Notfallmodus nur in PGB Light mit Bestätigung.
- Der Notfallmodus ersetzt keine Sicherheitsbeleuchtung und keine elektrische Abschaltung.

Technik: PGB Light nutzt WebHID und den Treiber [@elgato-stream-deck/webhid](https://github.com/Julusian/node-elgato-stream-deck) (MIT). Der Zugriff ist auf Elgato-Geräte (Hersteller-ID 0x0FD9) und das Hauptfenster begrenzt.
