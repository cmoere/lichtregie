# Sicherheitsbeleuchtung dokumentieren

Im Inventar führt der Bereich **Sicherheitsbeleuchtung** die unabhängigen Notleuchten, Rettungszeichen und Notstromversorgung in einer eigenen Anlagenübersicht. Die Daten liegen in der lokalen SQLite-Inventardatenbank. Sie sind offline verfügbar und in deren Sicherungen enthalten.

1. Erfasse das physische Objekt im Bestand mit Hersteller, Modell, Seriennummer und Standort. Die interne ID und die Inventarnummer erscheinen in der Anlagenübersicht. Nutze das zur Anlage passende Kürzel. Vorhandene NL-Etiketten für Notenpultlicht behalten ihre Zuordnung. Für neue Notenpultleuchten steht NPL zur Verfügung.
2. Melde dich mit einem persönlichen Administrationskonto an. Wähle **Objekt klassifizieren** und erfasse die Sicherheitsklasse, die verantwortliche Fachperson und den Nachweis der Beurteilung. Die Kennung dient der Identifikation. Die Freigabe erfordert einen eigenen dokumentierten Vorgang.
3. Kennzeichne unabhängige Sicherheitsanlagen mit **Unabhängige Sicherheitsanlage**. Ergänze Stromkreis, Versorgungsart, Akku, dokumentierte Nennbetriebsdauer, Betriebsart, zugeordnete Zentrale, technische Unterlagen, Störungen und zuständige Stelle in den Anlagendaten.
4. Persönliche Administrations- und Wartungskonten können bereits durchgeführte Prüfungen dokumentieren. Erfasse die tatsächlichen Messwerte, das Ergebnis, Mängel und Maßnahmen sowie die qualifizierte prüfende Person und einen fachlich festgelegten Folgetermin. Bei einer Störung gelten die Anweisungen der zuständigen Stelle und die betrieblichen Notfallmaßnahmen.

Die Anlagenübersicht übernimmt derzeit keine Betriebsdaten aus Sicherheitszentralen. Deshalb bleibt der Betriebszustand unbekannt. Die örtlich zuständigen Personen legen Prüfverfahren und Fristen fest und dokumentieren die Ergebnisse. Die Anwendung dient als Veranstaltungslichtsteuerung und lokale Dokumentation.

## Übergang bestehender Installationen und Freigabe von Showpfaden

Vorhandene Inventarnummern, Etiketten, historische Aliase und aktive Zuordnungen bleiben bei der Datenbankmigration erhalten. Für alte Zuordnungen ohne Sicherheitsbewertung führt das Inventar eine offene Freigabe. Kläre sie offline vor dem nächsten Start der physischen Ausgabe.

Neue aktive Inventarzuordnungen benötigen eine dokumentierte Freigabe für das logische Gerät, das physische Gerät und alle zugeordneten relevanten Pfade. Erfasste Ports und Kabel der aktiven Installation, aktive Stromkreislasten und dokumentierte Abhängigkeiten geben Schutzmerkmale weiter. Eine unklare oder unabhängige Verbindung sperrt den betroffenen Pfad. Der Anlagenplan und die Kabelübersicht kennzeichnen dokumentierte unabhängige Verbindungen.

Erfasse unter **Abhängigkeit erfassen** den schaltenden oder versorgenden Teil und das abhängige Objekt. Für einen Ausgabepfad mit möglichem Einfluss auf eine unabhängige Anlage erfasst **Ausgabepfad dokumentieren** das physische Ziel und gegebenenfalls das zugehörige logische Universum. Das Ziel dient der Sperrprüfung. Eine Schutzverbindung zu einem aktiven logischen Gerät ohne zugeordnetes physisches Ziel erfordert Klärung vor dem Start der Ausgabe.

Vorgeschriebene Sicherheitsbeleuchtung und zugehörige Versorgungen müssen räumlich und elektrisch unter Verantwortung der fachlich zuständigen Stellen von der Veranstaltungsanlage getrennt betrieben werden. Die lokale Sperrprüfung arbeitet mit den dokumentierten Pfaden. Die Verantwortlichen beurteilen die reale Verdrahtung sowie den Einfluss fremder Sender, Merger und eigenständiger Geräteprogramme vor Ort. Eine physische Inbetriebnahme und eine Prüfung der örtlichen Schutzmaßnahmen sind für diese Softwareänderung nicht erfolgt.
