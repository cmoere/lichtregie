# LUMI WebScan

Öffne **Bühne und Kabel → Bearbeiten → Orte & Fotos → LUMI WebScan** oder frage LUMI „Wie kann ich den Raum vermessen?“.

## Mit Handy oder Tablet messen

1. Lade den A4-Messmarker herunter. Drucke ihn in Originalgröße bei 100 % ohne Seitenanpassung. Die Kontrolllinie muss 100 mm und die schwarze Außenkante 180 mm lang sein. Bei gleichmäßiger Druckskalierung kannst du die gemessene Kantenlänge in Millimetern am Mobilgerät anpassen.
2. Verbinde beide Geräte mit demselben lokalen Netzwerk. Scanne den QR-Code mit der Kamera. Der Link funktioniert einmal für 30 Minuten. Lass das Fenster am Computer geöffnet.
3. Lege den Marker flach auf dieselbe Ebene wie die Strecke. Für Breite und Länge ist das der Boden. Für die Höhe befestigst du ihn flach an der Wand. Markiere für die Höhe den Übergang von Boden und Wand sowie den Übergang von Wand und Decke.
4. Nimm ein Foto oder kurzes Video auf. Halte den Marker vollständig im Bild, möglichst gerade und groß. Bei einem Video wählt WebScan aus sechs Einzelbildern eines mit möglichst großem erkanntem Rahmen. Wenn dein Browser das Video nicht lesen kann, verwende ein Foto.
5. Prüfe die vier Eckpunkte. Ziehe sie bei Bedarf an die schwarzen Außenecken oder markiere alle vier im Uhrzeigersinn neu. Tippe danach auf Anfang und Ende der Strecke. Kontrolliere den Wert in Metern und korrigiere ihn bei Bedarf.
6. Bei langen Strecken markiere zuerst Abschnitte auf einer Geraden. Verwende das Ende jedes Abschnitts als Anfang des nächsten. Öffne „Lange Strecke in Abschnitten messen“ und füge jede Messung einmal hinzu. Kontrolliere die Summe.
7. Sende die drei Maße an PGB Light. Fotos und Videos bleiben auf dem Mobilgerät. Prüfe die Vorschau und wähle, ob du vier rechteckige Außenwände ergänzen möchtest. Erst „Entwurf übernehmen“ ändert den Raum. Mit „Rückgängig“ kannst du die Änderung zurücknehmen.

Bei kleinen oder schräg aufgenommenen Markern können schon wenige Pixel Abweichung große Messfehler verursachen. Prüfe mit einem Maßband oder Laser. Verwende die Schätzungen nur zur Planung. Für Bühnenobjekte kannst du anschließend „Bühnenfoto mit LUMI“ nutzen.

## Externer LiDAR-Scan

Wähle „LiDAR-Datei öffnen“. Die Verarbeitung läuft lokal am Computer. Exportiere bei Bedarf aus der Scan-App in eines der folgenden Formate.

- **RoomPlan-JSON** bis 8 MB mit Wänden, optional Türen und Fenstern. Erwartet werden Maße in Metern und 4×4-Transformationsmatrizen in Spaltenreihenfolge. Mehrere Räume müssen ein gemeinsames Koordinatensystem haben. Die längste Wand bestimmt die Ausrichtung. Kurven werden als gerade Abschnitte dargestellt. Maximal 300 Bauteile einschließlich bestehender Objekte.
- **OBJ oder PLY** bis 64 MB und vier Millionen Punkte. Prüfe Hochachse, Einheit und Drehung. Die Ausdehnung aller Punkte bestimmt die Raummaße. Entferne Ausreißer vor dem Export. Die Draufsicht mit bis zu 5.000 Punkten kann als Grundrissbild gespeichert werden. Diese Option ersetzt das vorhandene Grundrissbild. Das 3D-Netz und Texturen werden nicht übernommen.

Akzeptiert werden Breite und Länge von 2 bis 200 m sowie Höhen von 2 bis 60 m. Beim Verkleinern eines bestehenden Raums können Geräte an den Rand verschoben und Objekte abgeschnitten werden. Prüfe anschließend die Platzierung.
