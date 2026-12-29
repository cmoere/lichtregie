// Pictures between the sections of the manual: {chapter: {section: [[file, size, German caption, English caption]]}}.
// Pictures stand below their text: "small" ones narrow, "wide" ones over the whole width. Each picture exists in German and, with "-en", in English.
export const pictures = {
  start: {
    0: [["start-projekte", "wide", "Beim Öffnen wählst du ein Projekt. Die acht Demo-Projekte reichen vom Andachtsraum bis zur Festival-Arena.", "When it opens, you choose a project. The eight demo projects range from a prayer room to a festival arena."]],
    1: [["start-palette", "small", "Die Presets stehen rechts und sind schon in Gruppen geordnet.", "The presets are on the right, already arranged in groups."]],
    2: [["start-hilfe", "small", "Im Menü „Hilfe“ findest du KI-Helfer, Handbuch und Updates.", "The Help menu holds the AI helper, the manual and updates."]]
  },
  arbeitsplatz: {
    0: [["arbeit-menue", "wide", "Alle Bereiche und Ansichten stehen in der Menüleiste, rechts daneben die Tastenkürzel.", "All areas and views are in the menu bar, with their shortcuts on the right."]],
    1: [["arbeit-farben", "small", "Hell, dunkel und Akzentfarbe unter Einstellungen → Darstellung.", "Light, dark and accent colour under Settings → Appearance."]]
  },
  projekte: {1: [["projekte-neu", "small", "Neues Projekt anlegen oder eine Datei öffnen.", "Create a new project or open a file."]]},
  patch: {0: [["patch-neu", "wide", "Profil aus der Liste ins Raster ziehen, Modus und Anzahl wählen. Gestrichelt: die neuen Geräte.", "Drag a profile from the list into the grid, choose mode and number. Dashed: the new fixtures."]]},
  programmer: {
    1: [["programmer-design", "wide", "Vier Moving Heads sind ausgewählt. Darunter stehen Dimmer, Farbe, Position und Funktionen.", "Four moving heads are selected. Dimmer, colour, position and functions are below."], ["programmer-position", "small", "Position: Die Richtung ist Pan, der Abstand zur Mitte ist Tilt. Kleine Punkte zeigen die anderen ausgewählten Geräte.", "Position: the direction is pan, the distance from the centre is tilt. Small dots show the other selected fixtures."]],
    7: [["programmer-effekt", "wide", "Der Effekt-Editor zeigt jeden Effekt als Kurve oder Farbverlauf.", "The effect editor shows every effect as a curve or colour gradient."]],
    11: [["sperre", "small", "Mit einem Passwort bleibt nur die Live-Bedienung frei.", "With a password only live operation stays available."]],
    13: [["beamer", "wide", "Die Folie vom anderen Computer steht auf der LED-Wand der Bühne. Rechts siehst du das Bild und seine Farben.", "The slide of the other computer appears on the LED wall of the stage. On the right you see the picture and its colours."]]
  },
  szenen: {
    2: [["szenen-ablauf", "small", "Ein Ablauf mit GO. Der Regler unten blendet von Hand.", "A running order with GO. The slider below crossfades by hand."]],
    3: [["szenen-liste", "wide", "Die Ablauf-Seite: Cues in Gruppen, mit Inhalt, Haltezeit und Überblendung.", "The running order page: cues in groups with content, hold time and crossfade."]]
  },
  lightkey: {
    0: [["lightkey-3d", "wide", "Dieselbe Bühne in 3D.", "The same stage in 3D."]],
    1: [["lightkey-objekte", "small", "Objekte suchen und auf die Bühne ziehen.", "Search for objects and drag them onto the stage."]]
  },
  live: {3: [["live-bearbeiten", "wide", "Im Bearbeiten-Modus ziehst du Tasten und stellst sie rechts ein.", "In edit mode you drag buttons and adjust them on the right."]]},
  assistent: {
    0: [["ki-start", "small", "Der KI-Helfer begrüßt dich und schlägt jedes Mal etwas anderes vor.", "The AI helper greets you and suggests something different every time."], ["ki-vorschlag", "small", "Jede Änderung siehst du vorher. Erst „Übernehmen“ ändert das Projekt.", "You see every change first. Only “Apply” changes the project."], ["ki-rueckfrage", "small", "Fehlt etwas, fragt der KI-Helfer nach.", "If something is missing, the AI helper asks back."]],
    1: [["ki-datei", "small", "Eine Anleitung ist gelesen, die passenden Fragen stehen darunter.", "A manual has been read, with matching questions below."]],
    2: [["ki-internet", "small", "Vor jeder Suche fragt der KI-Helfer. Den Suchtext kannst du ändern.", "The AI helper asks before every search. You can change the search text."]],
    4: [["ki-fehler", "small", "Die Fehlerhilfe prüft erst das Projekt und fragt dann nach.", "The fault helper checks the project first and then asks."]],
    5: [["ki-buehne", "small", "Aus einem Satz wird ein Bühnenplan.", "One sentence becomes a stage plan."]],
    6: [["ki-effekt", "small", "Den Effekt siehst du laufen, bevor du ihn übernimmst.", "You see the effect running before you apply it."]],
    3: [["ki-einstellungen", "wide", "Einstellungen → KI: Modelle laden, Gelerntes ansehen und löschen.", "Settings → AI: download models, view and delete what was learned."]],
    12: [["ki-handy", "small", "Den Code mit der Handy-Kamera scannen, das Foto erscheint am PC.", "Scan the code with the phone camera; the photo appears on the computer."]]
  },
  cloud: {0: [["cloud", "wide", "Anmeldung im Synchronisationszentrum.", "Signing in at the sync centre."]]},
  tastatur: {0: [["tastatur", "wide", "Jeder Befehl kann zwei Tastenkürzel haben.", "Every command can have two shortcuts."]]},
  verlauf: {0: [["verlauf", "wide", "Die Änderungshistorie mit Zeitpunkt, Person und Bereich.", "The change history with time, person and area."]]}
};
/** Pictures at the beginning of a chapter that also exist in English. */
export const bilingual = new Set(["desktop", "lightkey", "live", "patch", "profile", "raum", "ausgabe"]);
