# PGB Light Room Control: Raumlicht mit Raspberry Pi und iPad

Der Raspberry Pi steuert das Saallicht selbst. Der Mac am FOH darf ausgeschaltet sein. Bei Veranstaltungen übernimmt PGB Light die Beleuchtung und gibt sie danach zurück.

## Alle Adressen

| Was | Adresse |
| --- | --- |
| iPad-Seite (Gemeinde-Webseite) | `https://pgbielefeld.neocities.org/licht` |
| iPad einrichten | `https://pgbielefeld.neocities.org/licht?setup=1` |
| Dieselbe iPad-Seite vom Raspberry Pi, auch ohne Internet | `https://licht.local/licht` |
| Admin-Seite (Gemeinde-Webseite) | `https://pgbielefeld.neocities.org/admin-licht` |
| Verwaltung auf dem Raspberry Pi: Scheinwerfer, DMX, Benutzer, Zeitpläne | `https://licht.local/admin` |
| Zertifikat für iPad und Computer | `http://licht.local/` |
| API-Beschreibung (Swagger) | `https://licht.local/api/docs` |
| API | `https://licht.local/api/v1` |

Alle Adressen mit `licht.local` funktionieren nur im Netzwerk der Gemeinde. Findet ein Gerät den Namen nicht, geht auch die IP-Adresse des Raspberry Pi.

## Aufbau

```
iPad ────────┐
Admin ───────┤ HTTPS/API
             ├──────────── Raspberry Pi ── sACN/Art-Net ──┐
PGB Light ───┘                                            ├── ENTTEC DIN Ethergate ── DMX ── Saal und Bühne
(FOH-Mac) ─────────────── sACN/Art-Net nach Übernahme ────┘
```

Gebraucht werden: Raspberry Pi 5 (4 und 3 gehen auch) mit Netzteil und SD-Karte oder SSD, ein Netzwerkkabel zum Switch, der ENTTEC DIN Ethergate im selben Netz und ein iPad mit iPadOS 16.4 oder neuer.

## 1. Raspberry Pi vorbereiten

1. Mit dem Raspberry Pi Imager „Raspberry Pi OS Lite (64-bit)“ auf die Karte schreiben. Im Imager einen Benutzer mit eigenem Passwort anlegen und SSH einschalten.
2. Den Raspberry Pi mit dem Netzwerkkabel anschließen und einschalten.
3. Im Router dem Raspberry Pi und dem Ethergate feste Adressen geben (DHCP-Reservierung).
4. Keine Portfreigabe im Router einrichten. Der Server lehnt Anfragen von außerhalb des eigenen Netzes ab.

## 2. Installieren

Auf dem Raspberry Pi (Terminal oder SSH):

```
curl -fsSL https://github.com/cmoere/lichtregie/releases/latest/download/room-control-install.sh | sudo bash
```

Am Ende stehen die Adressen und der Einrichtungscode. Der Dienst startet nach jedem Einschalten von selbst und wird nach einem Fehler automatisch neu gestartet.

Ohne Internet: `pgb-room-control-VERSION.tar.gz` von der Download-Seite auf einen USB-Stick laden, entpacken und `sudo ./install/install.sh --node /pfad/zu/node` starten (Node 22.16 oder neuer).

Update: denselben Befehl noch einmal ausführen. Vorher wird gesichert. Startet die neue Version nicht, läuft die alte weiter.

## 3. Einrichten

1. Am Computer `http://licht.local/` öffnen, das Zertifikat laden und ihm vertrauen.
2. `https://licht.local/admin` öffnen, den Einrichtungscode eingeben und einen eigenen Benutzer mit eigenem Passwort anlegen. Es gibt kein vorgegebenes Passwort. Code vergessen: `sudo pgb-room-control setup-code`.
3. Unter „Räume und Geräte“ das Universum anlegen: sACN, Adresse des Ethergate, Universum wie im Ethergate, Priorität 100.
4. Scheinwerfer und Szenen aus PGB Light übernehmen: PGB Light → „Room Control“ → Server suchen → mit dem Code verbinden → „Szenen übertragen“. Oder alles in der Verwaltung von Hand anlegen.
5. Lichtbereiche anlegen, zum Beispiel „Saal“, „Bühne“, „Ambiente“, und jede Szene einmal ausprobieren.

### ENTTEC DIN Ethergate

In der Weboberfläche des Ethergate: Betriebsart „DMX-Ausgabe“, Protokoll sACN, dasselbe Universum wie im Raspberry Pi. Zusammenführen (Merge) möglichst ausschalten oder auf LTP stellen. Mit sACN entscheidet die Priorität: Raum 100, FOH 110. Art-Net kennt keine Priorität; dort verhindert allein die Übergabe, dass zwei Geräte senden.

## 4. iPad

1. In Safari `http://licht.local/` öffnen, „Profil laden“, dann Einstellungen → „Profil geladen“ → Installieren.
2. Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen → „PGB Light“ einschalten.
3. Auf der Admin-Seite unter „iPad-Verwaltung“ ein iPad anlegen und „Verbinden“ wählen. Es erscheint ein Code mit 8 Ziffern (10 Minuten gültig).
4. Am iPad `https://pgbielefeld.neocities.org/licht?setup=1` öffnen und den Code eintragen.
5. Teilen → „Zum Home-Bildschirm“. Beim ersten Öffnen vom Home-Bildschirm „Einrichten“ antippen und einen neuen Code eingeben, weil iPadOS Safari und Home-Bildschirm getrennt speichert.
6. Geführter Zugriff: Einstellungen → Bedienungshilfen → Geführter Zugriff einschalten, die Lichtseite öffnen, dreimal die obere Taste drücken. Automatische Sperre auf „Nie“ stellen und das iPad am Strom lassen.
7. Bewegungserkennung (freiwillig): unter `?setup=1` einschalten und in Einstellungen → Apps → Safari → Kamera „Erlauben“ wählen. Bilder werden nicht gespeichert oder übertragen.

Empfehlung für das Wand-iPad: `https://licht.local/licht` verwenden. Das ist dieselbe Seite, sie öffnet sich aber auch, wenn das Internet ausgefallen ist.

## 5. Admin-Seite

`https://pgbielefeld.neocities.org/admin-licht` → „API-Verbindung“ → Adresse `https://licht.local`, Benutzername und Passwort aus Schritt 3. Das Gerät muss im Netzwerk der Gemeinde sein und dem Zertifikat vertrauen. Chrome und Edge fragen beim ersten Mal, ob die Seite auf das lokale Netzwerk zugreifen darf: erlauben.

## 6. Übergabe an PGB Light

- PGB Light → „Room Control“ → „Steuerung übernehmen“. Das iPad ist sofort gesperrt. Das Licht blendet in 3 Sekunden vom Raumlicht zum Pult über.
- „Steuerung zurückgeben“: Das letzte Bild bleibt stehen, bis jemand am iPad eine Szene wählt.
- Fällt der Mac aus, bemerkt der Raspberry Pi das nach 4 Sekunden und hält das letzte Bild. Andere Reaktionen (vorherige Szene, feste Szene) sind einstellbar.
- Es sendet immer nur ein Gerät. Ist der Server nicht erreichbar, startet PGB Light die Ausgabe erst nach einer Rückfrage.

## 7. Sicherheits- und Notbeleuchtung

Sie darf nicht an diesem DMX-Netz hängen. Sie braucht eine eigene, unabhängige Anlage. Zusätzlich lassen sich in der Verwaltung Universen sperren, die der Server dann nie beschreibt. Siehe `sicherheitsbeleuchtung.md`.

## 8. Sichern und Wiederherstellen

- Jede Nacht legt der Server selbst eine Sicherung an (14 Stück).
- Herunterladen: Admin-Seite → Systemeinstellungen → „Sicherung herunterladen“, mit eigenem Passwort. Oder `sudo pgb-room-control backup /pfad/datei.json`.
- Einspielen: „Sicherung einspielen“ oder `sudo pgb-room-control restore datei.json PASSWORT`.

## 9. Befehle auf dem Raspberry Pi

| Befehl | Wirkung |
| --- | --- |
| `pgb-room-control status` | Läuft der Dienst? |
| `pgb-room-control logs` | Letzte Meldungen |
| `sudo pgb-room-control restart` | Neu starten |
| `sudo pgb-room-control setup-code` | Einrichtungscode anzeigen |
| `sudo pgb-room-control reset-admin` | Neuer Code, wenn das Admin-Passwort vergessen wurde |
| `sudo pgb-room-control backup DATEI` | Sicherung schreiben |

Programm: `/opt/pgb-room-control`, Daten: `/var/lib/pgb-room-control`, Einstellungen: `/etc/pgb-room-control/config.json`. Entfernen: `sudo /opt/pgb-room-control/current/install/uninstall.sh`.

## 10. Firebase

- **Gemeindekalender (`philippusgemeindebie`)**: wird nur gelesen (`/rooms`, `/veranstaltungen`). Er steuert allein, wie hell das iPad anzeigt, nie das Raumlicht.
- **PGB Light (`pgb-light`)**: freiwillig. Die Einstellungen je iPad liegen auf dem Raspberry Pi. Wer sich auf der Admin-Seite bei Firebase anmeldet, speichert sie zusätzlich unter `roomControl/v1/displayProfiles/{iPad-ID}`. Dafür müssen die Regeln aus `firebase/database.rules.json` veröffentlicht sein. In der Firebase-Konsole unter `roomControl/v1/access/{Benutzer-UID}` steht dann `admin` für Verwalter oder die iPad-ID für ein Lesekonto des iPads.

## 11. API

REST mit JSON unter `/api/v1`, Echtzeit über WebSocket `/api/v1/events`. Die vollständige Beschreibung mit Beispielen, Rechten und Fehlern erzeugt der Server selbst: `/api/docs` und `/api/v1/openapi.json`. Anmeldung mit `Authorization: Bearer TOKEN`.

| Zugang | Wofür | Rechte |
| --- | --- | --- |
| Gerätetoken (iPad) | vom Code beim Verbinden | nur freigegebene Szenen und Bereiche |
| Benutzer | Admin-Seiten, 12 Stunden | nach Rolle: Administrator, Technik, Bedienung, Ansehen |
| API-Schlüssel | Wandtaster und andere Systeme | einzeln wählbar: `read`, `control`, `config`, `foh`, `admin` |
| Pult | PGB Light | Übernahme und Übertragung |

Fehler haben immer die Form `{"error": {"code": "locked", "message": "…"}}`. Beispiel für einen Wandtaster: `examples/wandtaster.sh`.

## 12. Warum so gebaut

- **Eigener Dienst statt Mac:** Das Raumlicht darf nicht von einem Rechner abhängen, der ausgeschaltet wird.
- **Eine Stelle entscheidet:** Der Server vergibt die Steuerung. Wer sie nicht hat, sendet nicht. So gibt es keine zwei Quellen, auch nicht mit Art-Net.
- **Gemeinsamer Lichtkern:** Geräteprofile, Farbmischung und DMX-Pakete sind dieselben Dateien wie in PGB Light.
- **SQLite auf dem Gerät, keine Cloud nötig:** Nach einem Stromausfall steht das letzte Bild wieder da.
- **Eigenes Zertifikat:** iPads verlangen HTTPS. Das Zertifikat gilt nur für `.local` und private Adressen, der Schlüssel verlässt den Raspberry Pi nicht.
- **Eine iPad-Seite, zwei Orte:** Die Gemeinde-Webseite und der Raspberry Pi liefern dieselbe Datei.

## 13. Bekannte Grenzen

- Die Gemeinde-Webseite öffnet sich nur mit Internet. Eine schon geöffnete Seite steuert auch ohne Internet weiter.
- Das Abdunkeln betrifft die Seite, nicht die Hintergrundbeleuchtung des iPads.
- Manche WLANs sperren `.local`-Namen oder trennen Gäste voneinander. Das iPad gehört ins interne Netz.
- USB-DMX-Interfaces unterstützt der Raspberry Pi nicht, nur sACN und Art-Net.
