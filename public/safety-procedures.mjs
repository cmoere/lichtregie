export const safetyChapter=(id,de,en,checks,english)=>({id,de,en,checks,english});

export const practicalSafety=[
  safetyChapter("immediate","Bei akuter Gefahr","If there is immediate danger",[
    "Betroffenen Effekt unverzüglich stoppen. Personen aus dem Gefahrenbereich führen, den Bereich sichern und die zuständige Veranstaltungsleitung oder Einsatzleitung informieren. Bei medizinischem Notfall oder Brand die örtliche Notrufnummer wählen, in Deutschland 112.",
    "Bei beschädigter Elektrik, auffälligem Geruch, Rauch, herabfallenden Teilen oder unkontrollierter Bewegung aus sicherer Position handeln. Geräte oder Leitungen im Gefahrenbereich nicht berühren. Fachpersonal die Anlage über die vorgesehene Trenn- oder Abschalteinrichtung sichern lassen.",
    "Bei Atemnot, Bewusstseinsstörungen oder vermutetem Sauerstoffmangel in Senken, Gruben oder geschlossenen Bereichen niemanden zur ungesicherten Rettung hineinschicken. Einsatzkräften sagen, welcher Effekt und welches Gas im Einsatz waren.",
    "Blackout und DMX-Stopp betreffen die Showsteuerung. Sicherheitsbeleuchtung, Rettungszeichen und die für den Ort vorgesehenen Not-Halt-, Alarm- und Evakuierungssysteme müssen verfügbar bleiben.",
    "Den betroffenen Stromkreis, die Aufhängung oder den Effekt bis zur Freigabe gesperrt halten. Bei einem Vorfall Anlass, Uhrzeit, Gegebenheiten, Zuständigkeiten und Maßnahmen nachvollziehbar dokumentieren."
  ],[
    "Stop the affected effect immediately. Move people away, secure the area and inform venue management or incident command. For a medical emergency or fire, call the local emergency number, 112 in Germany.",
    "Act from a safe position if there is damaged wiring, an unusual smell, smoke, falling objects or uncontrolled movement. Keep clear of the equipment and cables in the danger area. Have qualified personnel secure the installation using its designated isolation or shutdown controls.",
    "If there is breathing difficulty, loss of consciousness or suspected oxygen depletion in pits, low areas or confined spaces, keep unprotected rescuers out. Tell emergency responders which effect and gas were in use.",
    "Blackout and DMX stop are show-control functions. Emergency lighting, exit signs and the venue’s designated emergency stops, alarms and evacuation systems must remain available.",
    "Keep the affected circuit, suspension or effect out of service until authorised. Record the time, circumstances, responsibilities and actions after an incident."
  ]),
  safetyChapter("survey","Begehung und Vorbereitung","Site inspection and preparation",[
    "Vor Planung die realen Lichtpositionen, zugelassene Hängepunkte, Deckenhöhen, Netzanschlüsse, Zugang für Aufbau und Rettung sowie Flächen mit Publikumsverkehr aufnehmen. Änderungen des Bühnenplans mit den betroffenen Gewerken abgleichen.",
    "Die Zuständigkeiten für Freigabe und Stopp im Team namentlich klären. Aufsicht, Ersatzperson, Funkkanal oder Rückmeldeweg und Treffpunkt für den Notfall festlegen. Eingewiesene Personen müssen wissen, welche Einrichtung welchen Effekt tatsächlich stoppt.",
    "Herstellerunterlagen, gerätespezifische Prüfprotokolle, Angaben zur Stromverteilung und den Plan zu Fluchtwegen zusammenführen. Auch geliehenes oder spontan hinzugekommenes Material erfassen.",
    "Den praktischen Gefahrenbereich für Einrichtung und Probe getrennt vom späteren Publikumsbetrieb definieren. Für Arbeiten über Personen, Änderungen bei geöffnetem Saal und Tests von Sonderfunktionen einen eigenen Ablauf festlegen."
  ],[
    "Survey the actual fixture positions, approved suspension points, ceiling heights, power connections, working and rescue access, and pedestrian routes. Coordinate changes to the stage plan with everyone affected.",
    "Name the people authorised to approve and stop the show. Define supervision, backup personnel, the radio channel or reporting route, and the emergency assembly point. Brief operators on which device actually stops each effect.",
    "Bring together manufacturer instructions, device-specific inspection records, power distribution information and the escape route plan. Include hired equipment and last-minute additions.",
    "Define the working danger area for setup and rehearsal separately from the audience area during the show. Set procedures for overhead work, changes after doors open and tests of special functions."
  ]),
  safetyChapter("receive","Sichtprüfung und Umgang mit Mängeln","Inspection and handling defects",[
    "Bei der Übernahme jedes Gerät eindeutig identifizieren. Typenschild, Gehäuse, Stecker, Kabel, Befestigungspunkte, Sicherheitsbauteile, Lüftung und Vollständigkeit des Zubehörs überprüfen. Prüfnachweis und Umbauten abgleichen.",
    "Knicke, freiliegende Adern, Risse, gelöste Befestigungen, Korrosion, Feuchtigkeit, unerwartete Geräusche oder ein auffälliger Geruch sind Anlass zur genaueren Prüfung. Betroffene Geräte kennzeichnen, getrennt lagern und vor versehentlicher Benutzung schützen.",
    "Eine Inventarnotiz ist keine technische Freigabe. Prüfergebnis, Abweichung, zuständige Person und gegebenenfalls Nachprüfung dokumentieren. Freigabe nach Reparatur oder sicherheitsrelevanten Änderungen durch die zuständige Fachkraft einholen.",
    "Grenzen der Sichtprüfung beachten. Sicherungen, Schutzleiter und elektrische Prüfungen nicht durch eine bloße Funktionsprobe ersetzen. Ein Gerät kann Licht erzeugen und trotzdem gefährlich sein."
  ],[
    "Identify each unit on receipt. Check its rating plate, housing, plug, cable, attachment points, safety components, ventilation and accessories. Verify inspection records and modifications.",
    "Kinks, exposed conductors, cracks, loose fittings, corrosion, moisture, unexpected noises or unusual smells warrant further inspection. Tag and segregate affected equipment to prevent accidental use.",
    "An inventory note does not constitute a technical release. Record the result, finding, responsible person and any required reinspection. Obtain approval from the responsible specialist after repair or safety-related changes.",
    "A visual inspection has limits. A function test does not replace checking protective devices, protective earth or electrical safety. Equipment can produce light and still be unsafe."
  ]),
  safetyChapter("optics","Beams, Profiler, UV und optische Strahlung","Beams, profiles, UV and optical radiation",[
    "Lichtwege aus Sicht von Publikum, Personen auf der Bühne, Kamera und Bedienpult prüfen. Dabei Sitz- und Stehhöhen, Treppen, Podeste, reflektierende Flächen, Spiegelkugeln und spätere Positionsänderungen der Geräte berücksichtigen.",
    "Eng gebündelte, leistungsstarke Strahlen sowie UV- oder IR-fähige Quellen gesondert beurteilen. Herstellerangaben zu photobiologischer Risikogruppe, Warnkennzeichnung, geeigneten Filtern und Schutzabständen verbindlich für den konkreten Betrieb klären.",
    "Während Fokus, Zoom oder Ausrichtung mit freiem Arbeitsbereich und geeigneter reduzierter Helligkeit arbeiten. Probelauf bei voller freigegebener Leistung erst nach Kontrolle der betroffenen Bereiche durchführen.",
    "Scheinwerferöffnungen und Schutzgläser funktionsfähig halten. Beschädigte Linsen oder Filter sowie Veränderungen der Optik können den Strahl und seine Gefährdung verändern. Bei Unsicherheit die betroffene Leuchte außer Betrieb nehmen."
  ],[
    "Check beam paths from audience, stage, camera and console positions. Include seated and standing heights, stairs, risers, reflective surfaces, mirror balls and later changes in fixture position.",
    "Assess tightly focused high-output beams and UV or IR sources separately. Establish the manufacturer’s photobiological risk group, warnings, suitable filters and operating clearances for the specific use.",
    "Keep the work area clear and use suitably reduced intensity when focusing, zooming or aiming. Test at full approved output only after checking the affected areas.",
    "Keep apertures and protective glass in good order. Damaged lenses or filters and altered optics can change both the beam and its hazards. Remove any doubtful unit from service."
  ]),
  safetyChapter("heat","Wärme, Brandlast und Dekoration","Heat, fire load and decoration",[
    "Heiße Gehäuse, Netzteile, Entladungs- und Halogenlampen, Dimmer und Heizelemente gemeinsam mit den angrenzenden Materialien beurteilen. Herstellerangaben für Abstände zur beleuchteten Fläche und zu brennbaren Materialien beachten.",
    "Bei späteren Kulissen-, Vorhang- und Dekorationsänderungen Abstände und freie Belüftung erneut prüfen. Netzteile und Dimmer nicht in Behältern oder Hinterbauten betreiben, die den vorgesehenen Luftstrom verhindern.",
    "Lüfterausfall, Übertemperatur, Verformung oder Brandgeruch als Störung behandeln. Einen Wärme- oder Überlastschutz nicht überbrücken. Den Bereich sichern und die Anlage aus sicherer Position fachgerecht abschalten lassen.",
    "Vor Reinigung, Filterwechsel, Abbau oder Verpacken vollständig nach Herstellervorgabe abkühlen lassen. Heiße Geräte nicht neben Fluiden, Papier, Textilien oder in geschlossenen Transportkoffern abstellen."
  ],[
    "Assess hot housings, power supplies, discharge or halogen lamps, dimmers and heaters together with nearby materials. Follow manufacturer clearances to lit surfaces and combustible materials.",
    "Recheck clearances and ventilation after changes to scenery, curtains or decoration. Avoid enclosures that obstruct the intended airflow of power supplies and dimmers.",
    "Treat fan failure, overheating, distortion or a burning smell as a fault. Keep thermal and overload protection in service. Secure the area and have the installation safely shut down.",
    "Allow the manufacturer’s full cool-down before cleaning, changing filters, dismantling or packing. Keep hot units away from fluids, paper, fabrics and closed transport cases."
  ]),
  safetyChapter("stands","Stative, Bodenaufbau und Publikumsverkehr","Stands, floor-level equipment and pedestrian routes",[
    "Stative, Träger und Bodenleuchten auf tragfähigem, ebenem Untergrund und mit der vorgesehenen Sicherung aufstellen. Belastbarkeit, Ausleger, eventuelle Ballastierung und maximale Aufbauhöhe nach Herstellerangabe prüfen.",
    "Vor Umstoßen, Klettern, Anstoßen und unbeabsichtigter Bedienung schützen. Geräte und Bedienelemente in Bereichen mit Kindern, dichtem Publikumsverkehr oder leicht erreichbaren Bühnenkanten besonders berücksichtigen.",
    "Kabelwege so planen, dass Stative nicht durch Zug an Strom- oder Datenleitungen bewegt werden können. Leitungen an Treppen, Türen, Rollstuhlwegen und Fluchtwegen mit geeigneter Führung absichern.",
    "Prüfen, ob ein im Probenbetrieb freier Bereich während Einlass oder Show anders genutzt wird. Servicewege für Personal, Zugänglichkeit von Feuerlöschern und Durchgänge für Rettungskräfte freihalten."
  ],[
    "Place stands, supports and floor fixtures on firm, level ground and use the specified restraints. Check load rating, outriggers, any required ballast and maximum setup height against manufacturer instructions.",
    "Protect against tipping, climbing, contact and unauthorised operation. Pay particular attention to areas with children, dense pedestrian traffic and accessible stage edges.",
    "Route cables so that a pull on a power or data lead cannot move a stand. Protect cables at stairs, doors, accessible routes and escape routes using suitable routing.",
    "Check whether an area clear at rehearsal is used differently once doors open. Keep staff access, firefighting equipment and emergency access available."
  ]),
  safetyChapter("weather","Außenbetrieb, Wetter und Feuchtigkeit","Outdoor work, weather and moisture",[
    "Für den tatsächlichen Standort ausreichend geeignete Geräte, Anschlüsse und Leitungsführungen auswählen. Die Schutzart eines Geräts gilt nur unter den angegebenen Montage- und Betriebsbedingungen, einschließlich korrekter Einbaulage und geschlossener Abdeckungen.",
    "Wetterprognose, Regen, Wind, Gewitter, Temperaturwechsel und mögliche Kondensation einplanen. Vor Aufbau Grenzwerte und Stoppkriterien des freigegebenen Systems sowie die zuständige Entscheidungsperson klären.",
    "Lüftung und Kühlung auch unter wetterfesten Abdeckungen sicherstellen. Netzteile und Steckverbindungen so platzieren, dass keine Wasseransammlungen oder unkontrolliert ablaufende Feuchtigkeit einwirken.",
    "Nach Nässe, Kondensation oder einem Wetterabbruch die betroffenen Anlagen fachlich prüfen und freigeben lassen. Das Wiedereinschalten allein ist kein Nachweis ihrer Sicherheit."
  ],[
    "Select equipment, connections and cable routing suited to the actual site. An enclosure rating applies only under its specified installation and operating conditions, including orientation and closed covers.",
    "Plan for rain, wind, lightning, temperature changes and condensation. Establish the approved system’s limits, stop criteria and decision-maker before assembly.",
    "Maintain ventilation and cooling beneath weather covers. Position supplies and connectors away from standing water and uncontrolled runoff.",
    "After exposure to moisture, condensation or a weather shutdown, have the affected installation examined and approved. Switching it on again is not proof of safety."
  ]),
  safetyChapter("power-failure","Signalausfall, Stromausfall und Wiederanlauf","Signal loss, power loss and restart",[
    "Einen dokumentierten sicheren Zustand je Gerät und Effekt festlegen. In Bedienungsanleitungen und am realen Gerät prüfen, ob bei fehlendem DMX der letzte Wert gehalten, abgeschaltet oder ein internes Programm gestartet wird. Speziell Nebelausstoß, Bewegung, Motoren und Stroboskope beobachten.",
    "Den Verlust einer Datenleitung, eines Netzwerkknotens, eines USB-Interfaces, der Bedienoberfläche und der Stromversorgung getrennt erproben. Auch nur teilweise ausgefallene Systeme können weiterhin an einzelnen Geräten Werte ausgeben.",
    "Prüfen, was beim Wiederanschließen, Booten und Laden einer Show geschieht. Bewegte Geräte können beim Referenzlauf selbstständig fahren. Vor Wiederanlauf Wirkbereiche räumen und Freigabe sowie Bedienaufsicht wiederherstellen.",
    "Bei nicht eindeutig sicherem Verhalten die betroffenen Geräte separat über die vorgesehene Einrichtung abschalten, Änderungen dokumentieren und den Test nach Behebung wiederholen."
  ],[
    "Define a documented safe state for each device and effect. Check the manual and the actual device to establish whether loss of DMX holds its last value, switches it off or starts an internal programme. Pay particular attention to smoke output, movement, motors and strobes.",
    "Test loss of a data cable, network node, USB interface, control surface and the power supply separately. A partially failed system may continue sending values to some fixtures.",
    "Check what happens on reconnection, boot and show loading. Moving units may move as part of homing. Clear their working areas and restore authorisation and operator supervision before restart.",
    "If behaviour is uncertain, isolate the affected devices using their designated controls, document changes and repeat the test after rectification."
  ]),
  safetyChapter("fog-controls","Nebel planen, dosieren und überwachen","Planning, controlling and supervising fog",[
    "Einsatzort, Fluid, Gerät, geplante Einsätze, vorgesehene Lüftung und Aufsicht vorab dokumentieren. Die Arbeits- oder Probenbedingungen einschließen, wenn Techniker und Auftretende länger oder dichter am Effekt stehen als das Publikum.",
    "Im freigegebenen Raum ohne Publikum mit der vorgesehenen Installation testen. Strömung durch Lüftung und geöffneten Türen, Nebelansammlung hinter Kulissen sowie die Sicht von bodennahen Positionen, Treppen und Fluchtwegen prüfen.",
    "Für den vorgesehenen Effekt die geringste geeignete Menge verwenden. Wirkung beobachten, Pausen und Lüftung einplanen. Bei schlechter Sicht, Reizung, Beschwerden, Ausfall der Lüftung oder unerwartet anhaltendem Nebel Einsatz unterbrechen und erst nach Klärung fortfahren.",
    "Die Steuerung als mögliche Fehlerquelle einbeziehen. Stand-alone-, Funk-, Timer- und DMX-Betrieb sowie Verhalten bei Signalverlust, Reset und Wiederanlauf prüfen. Ein Fachverantwortlicher muss den Ausstoß auch bei einem Steuerungsproblem aus sicherer Position beenden können.",
    "Ausstoß nicht auf Personen, Stufen, Verkehrswege, elektrische Verteiler, heiße Oberflächen oder schmale Bühnenränder richten. Verteilten Nebel in Nachbarräumen und über Lüftungsanlagen in die Gefährdungsbeurteilung aufnehmen."
  ],[
    "Record the location, fluid, machine, intended cues, ventilation and supervisor in advance. Include rehearsals and working conditions where technicians and performers may spend longer or stand closer to the effect than the audience.",
    "Test the intended setup in the approved area before admitting the audience. Check air movement from ventilation and open doors, accumulation behind scenery, and visibility close to the floor, on stairs and along escape routes.",
    "Use the smallest amount appropriate to the approved effect. Monitor its behaviour, allow breaks and plan ventilation. Interrupt use if visibility deteriorates, people experience irritation, ventilation fails or fog persists unexpectedly. Resume only after the issue is resolved.",
    "Include control faults in the assessment. Test standalone, wireless, timer and DMX modes and behaviour on signal loss, reset and restart. A responsible specialist must be able to stop output from a safe position during a control problem.",
    "Keep discharge away from people, steps, circulation routes, electrical distribution, hot surfaces and narrow stage edges. Include spread into nearby rooms and ventilation systems in the assessment."
  ]),
  safetyChapter("fog-care","Nebelfluid, Reinigung und heiße Geräte","Fog fluid, cleaning and hot equipment",[
    "Originalgebinde mit lesbarer Kennzeichnung und Sicherheitsdatenblatt aufbewahren. Umgefüllte Stoffe eindeutig kennzeichnen und nach betrieblicher Vorgabe lagern. Fluidreste und Reinigungsmittel getrennt behandeln und sachgerecht entsorgen.",
    "Vor Nachfüllen oder Reinigen Gerät gemäß Anleitung stillsetzen. Heißen Auslass und Heizelemente abkühlen lassen. Verschüttetes Fluid an Boden und Kabelwegen beseitigen; betroffene Elektrik vor Freigabe prüfen lassen.",
    "Die vom Hersteller vorgesehenen Reinigungs- und Wartungsintervalle, Tank- und Leitungszustand sowie ordnungsgemäße Positionierung des Ansaugsystems prüfen. Bei Leckage, unerwartetem Ausstoß oder fehlerhafter Heizung Maschine aus dem Betrieb nehmen.",
    "Spezialeffekte mit Schnee, Schaum, Seifenblasen oder Duftstoffen getrennt beurteilen. Beschriftung, Zusammensetzung, Allergierisiken, Rückstände, geeignete Böden und anschließende Reinigung berücksichtigen."
  ],[
    "Keep original containers legibly labelled and retain the safety data sheet. Clearly label decanted substances and store them under site procedures. Handle waste fluid and cleaning chemicals separately and dispose of them appropriately.",
    "Stop the machine as instructed before refilling or cleaning. Allow the hot outlet and heater to cool. Remove spillages from floors and cable routes and have affected electrical equipment checked before returning it to use.",
    "Check the manufacturer’s cleaning and service intervals, tank and line condition and correct suction system placement. Withdraw the machine if it leaks, emits unexpectedly or has a heater fault.",
    "Assess snow, foam, bubbles and fragrances separately. Consider labelling, ingredients, allergy risks, residue, floor suitability and cleanup."
  ]),
  safetyChapter("fire", "Brandschutz, Meldeanlagen und Fluchtwege","Fire safety, detectors and escape routes",[
    "Flucht- und Rettungswege, Rettungszeichen, Brandabschnitte, Türen sowie Zugänge zur Brandmeldetechnik und zu Löschmitteln bei Aufbau, Einlass und Show freihalten. Änderungen von Bestuhlung und Kabelwegen gemeinsam kontrollieren.",
    "Nebel, Haze und andere Aerosole können je nach Meldertyp Alarme auslösen. Geplanten Effekt, Testzeit und Zuständigkeit vorab mit den Objektverantwortlichen, der zuständigen Stelle für die Brandmeldeanlage und der Veranstaltungsleitung abstimmen.",
    "Nur dafür befugte Verantwortliche dürfen nach den örtlichen Auflagen Änderungen an der Meldeanlage veranlassen. Keine Melder abdecken, abschalten oder verstellen, um einen Effekt eigenmächtig durchzuführen. Eine unverzichtbare Brandüberwachung hat Vorrang.",
    "Bei Rauch oder Alarm den vorgesehenen Ablauf befolgen. Alarm niemals aufgrund eines laufenden Showeffekts als Fehlalarm behandeln. Vorgeschriebene Sicherheitsbeleuchtung, Alarmierung und bauliche Einrichtungsfunktionen unabhängig halten."
  ],[
    "Keep escape routes, exit signs, fire compartments, doors and access to detection and firefighting equipment clear during installation, admission and the show. Review seating and cable-route changes together.",
    "Fog, haze and other aerosols may trigger detectors. Agree the intended effect, test time and responsibilities with venue management, the person responsible for fire detection and production management.",
    "Only authorised personnel may arrange changes to the detection system under the venue’s requirements. Keep detectors uncovered, active and in position unless the authorised procedure provides otherwise. Essential fire monitoring takes priority.",
    "Follow the prescribed procedure on smoke or alarm. Never assume an alarm is false because a show effect is running. Keep required emergency lighting, alarms and building safety systems independent."
  ]),
  safetyChapter("gas","Bodennebel aus Trockeneis oder CO₂","Low-lying effects using dry ice or CO₂",[
    "Bodennebel mit CO₂ oder Trockeneis von wasserbasiertem Nebelfluid unterscheiden. CO₂ ist geruchlos und kann sich insbesondere in Senken, Bühnengräben, Bühnenunterbauten oder geschlossenen Räumen ansammeln. Sichtbarer Nebel oder fehlender Geruch zeigt keine sichere Luftqualität an.",
    "Lagerung, Transport, Betrieb, Lüftung und ggf. geeignete Überwachung durch qualifiziertes Personal vorab für die örtlichen Bedingungen beurteilen. Flaschen und Gebinde fachgerecht gegen Umfallen oder Beschädigung sichern; Hersteller- und Lieferantenanweisungen befolgen.",
    "Kälteverbrennungen, Druckaufbau, ungewollte Freisetzung und Exposition von Personen in niedrig gelegenen Bereichen berücksichtigen. Keine improvisierten Behälter, Leitungen, Druckteile oder Aufstellungen verwenden.",
    "Bei vermutetem Gasaustritt, Benommenheit oder Atembeschwerden Bereich räumen, den Einsatz stoppen und den örtlichen Notfallablauf befolgen. Eine Rettung in möglicherweise sauerstoffarmer Atmosphäre ist Aufgabe entsprechend ausgerüsteter Kräfte."
  ],[
    "Distinguish low-lying effects using CO₂ or dry ice from effects using water-based fog fluid. CO₂ is odourless and can accumulate in depressions, orchestra pits, under-stage areas or enclosed rooms. Visible fog and absence of smell do not establish safe air quality.",
    "Have qualified personnel assess storage, transport, use, ventilation and any suitable monitoring for the venue. Secure cylinders and containers against falling or damage and follow manufacturer and supplier instructions.",
    "Consider cold burns, pressure build-up, accidental release and exposure in low areas. Use only suitable containers, hoses, pressure components and installations.",
    "If a release is suspected or anyone is dizzy or short of breath, evacuate the area, stop the effect and use the site’s emergency procedure. Rescue in a potentially oxygen-deficient atmosphere requires appropriately equipped responders."
  ]),
  safetyChapter("crowd","Publikum, Blendung und barrierearme Durchführung","Audience, glare and accessible operation",[
    "Intensive, blinkende oder schnell wechselnde Effekte schon in der Programmplanung kennzeichnen. Programm, Saalbeleuchtung und angekündigte Effekte mit der Veranstaltungsleitung abstimmen und eine geeignete Variante mit reduzierten Reizen vorsehen.",
    "Wege, Stufen, Bühnenkanten und Publikumsbereiche während Dunkelphasen beurteilen. Blendende Blinder, enge Beams und Reflexionen dürfen Orientierung, erhöhte Sichtanforderungen oder Rettungswege nicht beeinträchtigen.",
    "Bei Bedarf Hinweise vor dem Einlass und vor betreffenden Programmteilen geben. Publikum und Personal müssen wissen, wie sie sich zurückziehen oder Hilfe anfordern können. Die Betreuung und Zuständigkeiten vorher besprechen.",
    "Bei Beschwerden oder Anzeichen eines medizinischen Vorfalls den betreffenden Effekt beenden, den vorgesehenen Hilfeablauf auslösen und auf eine freigegebene ruhige Lichtstimmung umstellen, sofern das sicher möglich ist."
  ],[
    "Flag intense, flashing or fast-changing effects during programming. Agree the running order, house lighting and planned notices with venue management, and provide a suitable lower-stimulation version.",
    "Assess routes, steps, stage edges and audience areas during dark scenes. Blinders, narrow beams and reflections must not interfere with orientation, areas needing extra visibility or escape routes.",
    "Provide notice before admission and before the relevant parts of the programme as appropriate. Audience members and staff should know how to leave the affected area or ask for help. Discuss support and responsibility beforehand.",
    "After a complaint or suspected medical incident, stop the effect, follow the venue’s first-aid procedure and move to an approved steady lighting state if it is safe to do so."
  ]),
  safetyChapter("laser","Laser, UV-Spezialquellen und Hochenergieeffekte","Lasers, specialist UV sources and high-energy effects",[
    "Vor dem Einsatz fachkundig klären, welche Vorschriften, Auflagen, Genehmigungen und Verantwortlichkeiten für Quelle und Veranstaltungsort gelten. Herstellerkennzeichnungen und Betriebsdokumentation bereithalten.",
    "Strahlbereich, mögliche Reflexionen, unbeabsichtigte Richtungsänderungen und Personen im Raum getrennt bewerten. Zulässige Schutzmaßnahmen und unabhängige Abschaltung durch die zuständige Fachperson festlegen und prüfen lassen.",
    "Lasersicherheit, pyrotechnische Sicherheit und vergleichbare Hochrisikofunktionen nicht von AutoShow, Streaming-Audio, Timecode, generischen DMX-Profilen oder Funkverbindungen abhängig machen.",
    "Bei ungeklärter Freigabe, fehlender Aufsicht, beschädigter Schutzfunktion oder abweichendem Bühnenbild den Effekt außer Betrieb halten. Sicherheits- und Sperrzonen einhalten."
  ],[
    "Have a competent specialist establish the regulations, restrictions, authorisations and responsibilities that apply to the source and venue. Keep manufacturer markings and operating documentation available.",
    "Assess beam areas, reflections, unintended changes of direction and occupancy separately. Have the responsible specialist specify and verify authorised safeguards and independent shutdown.",
    "Keep laser and pyrotechnic safety and comparable high-risk functions independent of AutoShow, streamed audio, timecode, generic DMX profiles and wireless links.",
    "Keep the effect out of service if authorisation is uncertain, supervision is unavailable, a safeguard is damaged or the stage layout has changed. Respect exclusion and safety zones."
  ]),
  safetyChapter("commissioning","Technische Probe vor dem Einlass","Technical rehearsal before admission",[
    "Vor Stromaufnahme Überblick über den Aufbau, Gerätepositionen, Stromkreise, Aufhängung, Schutzbereiche und Fluchtwege herstellen. Rückmeldungen der zuständigen Personen einholen und Abweichungen vor der Probe klären.",
    "Die Programmierung ohne Publikum in der realen Anlage prüfen. Adresse, Betriebsmodus, Ausrichtung, Bewegungsgrenzen, Leistung, heiße Austrittsbereiche, Nebeldosierung, Zeitcode und die tatsächliche Wirkung kritischer Szenen testen.",
    "Sichere Grundstimmung, Blackout, Handübernahme, Stopp der AutoShow und Verhalten bei Signalverlust demonstrieren. Den separaten Schutzpfad für Sicherheitsbeleuchtung und Rettungszeichen mit den zuständigen Personen kontrollieren.",
    "Bei nicht vorhergesehenen Änderungen, nicht freigegebenen Geräten oder Prüffehlern nur freigegebene Funktionen nutzen. Abschließende Prüfung, Beteiligte und noch offene Einschränkungen dokumentieren."
  ],[
    "Before energising equipment, review the installation, fixture positions, circuits, suspension, safety zones and escape routes. Obtain feedback from responsible personnel and resolve discrepancies before rehearsal.",
    "Test the programme on the real installation before admitting the audience. Check addresses, modes, aiming, movement limits, output, hot outlets, fog quantity, timecode and the actual effect of critical cues.",
    "Demonstrate the safe fallback look, blackout, manual takeover, stopping AutoShow and behaviour on signal loss. Verify the separate arrangements for emergency lighting and exit signs with the responsible people.",
    "Keep to approved functions if anything changes unexpectedly, equipment is unapproved or a test fails. Record the final inspection, participants and outstanding restrictions."
  ]),
  safetyChapter("handover","Übergabe, Showbetrieb und Änderungen","Handover, show operation and changes",[
    "Der übernehmenden Aufsicht den aktuellen Plan, die freigegebenen Effektgruppen, Gerätefehler, Besonderheiten des Orts und verfügbare Abschaltmöglichkeiten persönlich übergeben.",
    "Beim Betrieb der Automatik ansprechbar bleiben. Publikumsreaktion, Bewegungsbereiche, Sicht, Wärmeentwicklung und Fehlermeldungen beobachten. Streaming-Pausen, Benachrichtigungen oder ein gestoppter Timecode dürfen keine überraschenden Lichtwechsel auslösen.",
    "Spontane Umadressierung, Umbauten, Gerätewechsel oder neue Spezialeffekte nur nach erneuter fachlicher Prüfung und Probe zulassen. Auch ein importiertes Projekt kann zu einer anderen realen Installation gehören.",
    "Während des Publikumsbetriebs Zugänge zur Anlage kontrollieren und Verantwortlichkeiten bei Unterbrechung, Evakuierung und Wiederaufnahme der Veranstaltung klar halten."
  ],[
    "Hand over the current plan, approved effect groups, equipment faults, site-specific requirements and shutdown controls to the incoming supervisor in person.",
    "Remain available while automation is running. Monitor the audience, movement areas, visibility, heat and faults. Streaming pauses, alerts and stopped timecode must not produce surprising lighting changes.",
    "Allow last-minute addressing changes, alterations, fixture swaps or new special effects only after competent review and rehearsal. An imported project may describe a different physical installation.",
    "Control access to the installation during audience operation. Keep responsibility for interruptions, evacuation and restarting clear."
  ]),
  safetyChapter("shutdown","Abschalten, Abbau und Nachbereitung","Shutdown, dismantling and follow-up",[
    "Sonderfunktionen beenden und den freigegebenen Grundzustand herstellen, bevor Personal die Bühne oder Bewegungsbereiche betritt. Beabsichtigtes Abschalten der Showtechnik vom Weiterbetrieb der vorgeschriebenen Sicherheitssysteme unterscheiden.",
    "Anlage nach Geräte- und Standortvorgabe abschalten, isolieren und abkühlen lassen. Befestigungs- und Sicherungsmittel erst lösen, wenn die Last sicher übernommen wurde und der Bereich darunter gesperrt ist.",
    "Rückstände von Fluid, Schaum, Schnee und Konfetti beseitigen. Leitungen, Stecker, Aufhängung und Gehäuse auf Schäden beim Betrieb und Abbau prüfen; erkannte Mängel kennzeichnen.",
    "Betriebsbuch und Mängelliste ergänzen. Nach Vorfällen Wirksamkeit von Aufsicht, Zugang, Abschaltung und Ablauf überprüfen. Änderungen zur nächsten Veranstaltung mit den zuständigen Personen abstimmen."
  ],[
    "End special effects and establish the approved fallback state before crew enter the stage or moving equipment areas. Distinguish planned shutdown of show equipment from continued operation of required safety systems.",
    "Shut down, isolate and cool the installation according to device and venue instructions. Release fittings and safety attachments only once the load is safely supported and the area below is excluded.",
    "Remove fluid, foam, snow and confetti residues. Inspect cables, connectors, suspension and housings for damage during operation or dismantling, and tag defects.",
    "Update the event log and defect list. After incidents, review supervision, access control, shutdown and procedures. Agree improvements with responsible personnel before the next event."
  ])
];
