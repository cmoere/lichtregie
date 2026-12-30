export default {
  ui:{manual:"Handbook",search:"Search the handbook",chapters:"Chapters",contents:"Contents and search",enlarge:"Enlarge image",close:"Close",previous:"Previous",
    next:"Next",results:"{count} matching chapters",empty:"No chapters found. Try a shorter search term."},
  groups:{basis:"Getting started and workspace",dmx:"Fixtures and lighting control",musik:"Music and timecode",
    betrieb:"Inventory and operations",werkzeuge:"Tools and collaboration",sicherheit:"Safety and troubleshooting"},
  chapters:[
    {id:"start",group:"basis",title:"Getting started",keywords:"install setup update Windows Mac quickstart first scene",
      summary:"Install PGB Light, find your way around the workspace and prepare your first scene.",
      sections:[
        ["Install and open a project", "Choose the installer for Windows x64, an Apple silicon Mac or an Intel Mac in GitHub Releases. Run the EXE or copy the DMG app to Applications. PGB Light opens in full screen and shows your projects. Double-click one to open it, create your own with New project or start with one of the eight demo projects."],
        ["Prepare your first scene", "Use preparation mode to learn the controls before connecting real lighting.", "Open More → Add fixture. Drag a profile on the left to a free address and choose the mode configured on the fixture.", "Check the universe, address and occupied channels in the patch.", "Open Design. Select fixtures in the preview, set the light and save it as a preset. Under Live you turn it into a cue button.", "Configure the physical output under More → DMX connection. Rehearse on the actual equipment before the event."],
        ["Help and updates", "Open More → Help. F1 opens context-sensitive help when the keyboard profile leaves it available. Use Settings for update checks. The update history lists what changed."]
      ]},
    {id:"arbeitsplatz",group:"basis",title:"Workspace, search and monitors",keywords:"menu bar inspector zoom selection overview favourites",
      summary:"Find tools, devices and commands and keep the output display on a separate screen.",
      sections:[
        ["Simple navigation and Pro view", "The top menu bar provides Projects, Live, Design and Patch. Under More you find Stage and cables, the DMX connection, help, emergency and settings. Live and Design open the same lighting desk for every project. Enable Settings → General → Pro view to show the other workspaces."],
        ["Search, selection and appearance", "Use the magnifying glass to look up devices, commands or workspaces. In the patch, the Properties pane on the right describes the selected fixture. Drag its divider to make it wider. The settings open as a window with areas on the left. Choose the language under General, colour scheme and accent under Appearance, and in the installed app also the size of text and buttons."],
        ["Arrange windows", "Open the stage window and output monitor from Settings → Startup and windows. Move and resize the windows across your displays. Save the layout with a name so you can recall it later."]
      ]},
    {id:"desktop",group:"basis",title:"Desktop operation and settings",keywords:"login startup screen saver PC always awake sleep updates",
      summary:"Choose the appearance, keep the display awake and open PGB Light when you sign in.",
      picture:["desktop","Settings showing the desktop options in the German interface."],
      sections:[
        ["Keep screen awake","Enable the switch under Settings → Startup and windows. The request remains active while the app runs, including with the window minimised. PGB Light remembers the choice. A managed lock or a separately configured screen saver may still take precedence."],
        ["Start at sign-in","This setting applies to your macOS or Windows account. On a Mac you may need to approve the app in System Settings. On Windows it also appears under Settings → Apps → Startup. Opening the app at login leaves DMX output under manual control."],
        ["Updates and hardware checks","Check for updates in Settings → Updates and version. The DMX interface overview is available under Hardware and light test. Use the calibration label for a test print at the intended scale."]
      ]},
    {id:"projekte",group:"basis",title:"Projects, offline copies and backups",keywords:"pgblight JSON restore backup snapshot duplicate revision",
      summary:"Back up your show and prepare an offline copy for the venue or a second workstation.",
      sections:[
        ["Back up the active project","Open Settings → Project and online plan → Back up project and keep the exported file in a second location. Use Open backup to restore a file. The last automatic backup is only available after a previous project state has been saved. The profile library and inventory have their own backup tools."],
        ["Open, create and close projects","PGB Light shows the projects first every time it opens: the last used ones at the top and below it all eight demo projects side by side, from small to very large, each with a picture of the stage. If they do not all fit, use the arrows. Demo projects are templates: you can try everything but change nothing. “Edit a copy” makes your own project from it. Open one with a double-click or Enter. New project asks for the name first. Open project takes a saved project file or a .lightkeyproj file; you can also drag it into the window. Below each project you see who created it: the name from the settings. For older projects, enter it with right-click → Enter creator. Right-click a project to rename, copy, save as a file or delete it. Close project switches the lights off and goes back to the projects. Settings → Startup and windows decides whether PGB Light opens in full screen."],
        ["Offline projects and revisions","Open Projects and workstations to view existing revisions, duplicate a working copy or archive a project. Import a .pgblight file as another project or as a revision of the same project. Device IDs and attached profile revisions travel with the project."],
        ["Take a copy to the venue","Open the delivered file offline first. Review the patch, profiles and cues, then explicitly load it on the registered venue workstation. Verify the real setup before starting output."]
      ]},
    {id:"profile",group:"dmx",title:"Fixture library and profile editing",keywords:"fixtures GDTF QLC+ OFL import export mode pixels manufacturer ranges home values",
      summary:"Choose the right profile, import definitions and verify each DMX mode against a reference.",
      picture:["profile","Fixture library with manual creation, import and profile filters in the German interface."],
      sections:[
        ["Find a fixture","Search the library by manufacturer, model or type. Compare the device variant, firmware, DMX mode and channel count with the manufacturer documentation. Favourites and recent profiles help with repeat setups."],
        ["Import a definition","Supported formats include Lichtregie JSON, Open Fixture Library, QLC+ QXF and selected GDTF profiles. Review the import findings and check the resulting ranges, fine channels and pixel assignments. Some format features require manual review."],
        ["Create or revise a profile","Enter the manufacturer, model, fixture type and full channel assignment for each mode. Fill in value ranges, default and blackout values and coarse/fine mappings where relevant. Saving creates a revision. Existing fixtures keep their original revision until you choose to switch. The local assistant can prepare a draft from reference documents."]
      ]},
    {id:"patch",group:"dmx",title:"Patching fixtures and universes",keywords:"DMX address start 512 range conflict drag table CSV reservations",
      summary:"Allocate channels, check collisions and keep track of the addresses used by your equipment.",
      picture:["patch","DMX grid, selected universe and fixture overview in the German interface."],
      sections:[
        ["Review a profile change","Before changing mode or version, review new, moved and missing channels and the number of affected stored values. Afterwards verify presets and scenes on the fixture."],
        ["Select an address","Each universe has up to 512 channels. A fixture occupies a continuous range determined by its start address and mode.",
          "Manufacturers and fixture profiles are on the left of the patch. Search by name or kind. The star shows only favourites, the arrow next to it filters, “…” creates new profiles.",
          "Drag a profile to an address in the grid. A double-click takes the first free place.",
          "In the window you choose mode and number under Fixture, universe, start address, short name and groups under Patch, and the location under Notes. The dashed fields show beforehand where the fixtures go.",
          "A click on another free address moves the preview there. Patch adds the fixtures.",
          "If your fixture is not in the list, “My fixture is not in the list” opens the other ways: with AI from the manual, by hand or from a file.",
          "Compare the grid and fixture table with the actual address and mode on the fixture."],
        ["Collisions and shared addresses","The grid highlights address conflicts. Correct accidental overlaps before testing. Deliberately shared addresses require an identical range and must be marked for each device. If a pair shares an address and requests conflicting values, the last fixture in project order supplies the value."],
        ["Change and export","Stop output before editing the patch. Moving a fixture preserves its ID, so scenes and presets continue referring to it. When switching DMX modes or profile revisions, review which functions were carried over. Export the patch as CSV, JSON or PDF."]
      ]},
    {id:"ausgabe",group:"dmx",title:"DMX output and EUROLITE MK2",keywords:"USB FTDI serial interface port Art-Net sACN 250000 driver OLA node",
      summary:"Select the correct interface and verify the signal from the computer through to the fixture.",
      picture:["ausgabe","DMX output methods and interface controls in the German interface."],
      sections:[
        ["sACN multicast","Enable multicast only for an entire universe you intend to control. The group address follows its universe number. Use only one output for the same sACN receiver."],
        ["Direct WLED control","Under DMX output select Control WLED. Enter the private IPv4 address, segment, colour and brightness. Confirm to send. Brightness and power off affect the entire device. The master and blackout do not affect direct WLED commands."],
        ["Set up USB output","Open More → DMX connection. Select EUROLITE PRO for the EUROLITE USB-DMX512 PRO Interface MK2 (item no. 51860121). The interface has one 3-pin DMX output for a universe of up to 512 channels. macOS can use direct USB by serial number or an FTDI virtual serial port where available. On Windows use the FTDI VCP driver.",
          "EUROLITE PRO shows the signal path at Philippus Church. The Mac reaches the MK2 through a USB extender with a transmitter, CAT cable and receiver. The port scan lists the FTDI ports detected by the computer. Open “Troubleshoot on Mac” for steps to check the USB connection.",
          "Make sure the port is free. Close any other lighting apps that are using the interface.",
          "Select the intended universe, open its output settings, choose the port and protocol, then save.",
          "Run the interface check. The check opens the port. The output then starts by itself when the interface is assigned."],
        ["Art-Net and sACN","Enter the IPv4 address of the node and the matching Art-Net port address or sACN universe number. PGB Light sends IPv4 unicast. A confirmed transmission reports the handoff to the local interface or network stack. Check reception on the node or light."],
        ["Monitor and troubleshoot","The output starts by itself as soon as a matching DMX interface is connected. The state is shown at the bottom left, in the lighting desk below the project name. If there is exactly one free interface and one universe without an output, PGB Light connects the two. With several you choose under Edit output. After you unplug the cable, the light continues when you plug it in again. Under DMX connection the switch Output DMX automatically turns the output off on this computer. Use the DMX monitor to select a universe and inspect the last confirmed channel values. If the values look right but the light stays dark, check the device mode, address, shutter and physical cabling."]
      ]},
    {"id":"lager","group":"dmx","title":"Restore fixtures from storage","summary":"Stored fixtures stay dark and keep their addresses, presets and cues.","keywords":"Lager storage Bühne stage","sections":[["Open storage","On the lighting desk, click the fixture icon at the top and choose Open storage. You can also use the notice at the bottom for 60 seconds after storing fixtures. The × only dismisses the notice."],["Return to stage","Check active cues and DMX output first. Choose Return to stage next to one fixture or Return all. Active cues may take effect immediately."]]},
    {id:"programmer",group:"dmx",title:"Lighting desk: set fixtures and presets",keywords:"projector video wall screen HDMI NDI Proclaim design preview position pan tilt shutter colour dimmer gobo select fixtures effect preset palette fan test",
      summary:"Select fixtures in the preview, set the light and save it as a preset.",
      picture:["lightkey","Lighting desk with preview, Design and presets in one window, in the German interface."],
      sections:[
        ["The lighting desk at a glance","The lighting desk is one window: at the top the preview of your stage with real light beams, below it Design or Live, on the right the preset palette and the keys that work right now. The window and, slightly, the Live page take on the colour of the light; switch this off under View and options → Window in the colour of the light. While playing, every Live page uses the full width; while editing you see its real measures. Open the menu bar with the other areas with ☰ at the top left. Below the project name you see whether a DMX interface is connected. Under View and options at the top right you show or hide palette and keys. Drag the bar below the preview to change its height. All fixtures of the patch are in the desk automatically."],
        ["Adjust fixtures","Click a fixture in the preview, drag a frame around several or type the short name, for example P12. Hold Shift to add to the selection. Design shows one column for each property: dimmer, colour ring, position, zoom, shutter and the other functions of the fixture profile. A coloured dot marks what you have set by hand; click the dot to take the value back. D, C, P, Z and S jump to a property, arrow keys and digits change it. The circle under Position shows the moving head from above: the direction is pan, the distance from the centre is tilt, and the arc on the rim shows how far it has turned. Press and hold a moving head in the preview to drag its position right on the stage. Alt and the mouse wheel enlarge the preview. Ranges that can trigger a reset or flashes are not offered under Functions. Fan spreads values over the selected fixtures."],
        ["Adapt the columns in Design","A click on the name of a column opens its menu: absolute or relative, add effect, take the value back, move left or right, hide. The column symbol at the top right shows all columns and brings hidden ones back. Letters jump to a column, for example G to the gobos, F to focus and I to the iris, if the fixture has them. The keys that work right now are at the bottom right."],
        ["Build the stage in the preview","Choose Edit stage. Shapes, trusses, people, instruments, equipment and room objects are on the right: a click puts an object in the middle, or you drag it to its place. The picture symbol inserts your own picture. Blue handles change the size, the white handle rotates, yellow points bend lines and trusses, green ones the arc. Drag a truss to another one and they connect by themselves, at the ends or anywhere along the length; a corner block shows the connection. Hold Ctrl or Cmd to keep it free. Drag the short name of a fixture around the fixture to another place; right-click → Place short names automatically puts it back. Right-click → Select connected trusses takes the whole frame, for example to move it. Below you set colour, opacity, text and order and align several elements. Ctrl or Cmd with C, V and D copies, pastes and duplicates, Delete removes."],
        ["Adapt fixtures in the preview","Click a fixture while editing. You choose its symbol, for example moving head, LED bar, matrix, ring, LED rope light, string lights or hazer, as well as size, rotation and beam angle. The yellow arrow sets the direction of the light. All of this only applies to the preview. Only the fixture options below change the real light: lowest and highest dimmer value, pan and tilt offset and whether the master works."],
        ["Transfer settings","Ctrl+C or Cmd+C copies the settings of the selected fixtures, V pastes them to others. Every fixture takes what it can do, even if it is a different model."],
        ["Presets and effects","Save as preset puts the settings into the palette. A click on a preset shows only this one. Hold Ctrl or Cmd to switch several together, Shift for a whole range. A double-click opens a preset for editing, Update preset saves it. The magic wand at the top shows all effects with a running preview; effects the selected fixtures cannot do are greyed out. You change duration, size, offset and order afterwards. Preset from the stage under + saves what is lit right now. Check movement in the preview and during rehearsal first."],
        ["The effect editor","An open effect fills the whole area below the preview. Time is on the left: a fixed duration in seconds or in time with the beat, below it options such as relative, mirrored or per pixel. In the middle you draw the curve, colours or path; the orange line shows where the effect is right now. On the right you choose the template and set size, offset and further values. Order sorts the fixtures, for example from left to right, from the centre or at random."],
        ["Draw curves, colours and paths","Drag the points of your own curves and movement paths with the mouse. Double-click free space to add a point, press Delete to remove it, use the arrow keys for small steps. Double-clicking a point of the curve makes the section behind it straight or curved. In a colour sequence you add colours and drag them into order. Ready-made shapes are under Template. PGB Light takes over effects of a Lightkey project with colours, times, curves and paths; compare them with Lightkey once before you use them."],
        ["Put fixtures into storage","Fixtures you do not need right now go away with Put into storage under the fixture symbol at the top. They leave the preview and stay dark, even when a cue uses them. Values and addresses are kept. Open storage brings them back."],
        ["Sort and share presets","F2 renames an entry right in the list. The small arrow in front of a sequence shows its steps, the running step is marked. Drag presets in the palette to another place or into a group. A right-click shows all commands, for example Duplicate, Delete and Export. The ⋯ menu of the palette contains Import presets and Show unused. Imported presets apply only to fixtures that exist in the project."],
        ["Blind, Freeze and lock","The symbols are at the top next to the field with your settings. The eye switches on blind mode: you prepare something without changing the stage. An orange bar and frame show it; there you apply or discard the changes. The hand holds the output, then bar and frame are blue. The broom clears all manual settings. The lock protects pages, presets and cues from accidental changes; cues can still be triggered. If you are signed in to the cloud or the inventory, only the password of this account unlocks the desk again, after the first time also without the internet."],
        ["Test a single fixture","Open “Test fixture” in the patch, choose the fixture and start the test while the output is running. There you send individual DMX values. Check that the area is clear before any movement. PGB Light asks before protected functions. End test and Escape leave the test."],
        ["Show the projector or video wall on the desk","The screen symbol at the top right of the preview opens the window “Projector or video wall”. Choose the video input and click Show picture. The picture appears on all projection screens, LED walls and displays of your stage, in 2D and 3D. If the presentation runs on another computer, there are two ways. With a cable: an HDMI splitter on the other computer sends the picture to the projector and into an HDMI-to-USB adapter on this computer. Over the network: Proclaim sends its picture as NDI, and the program NDI Tools turns it into a webcam on this computer. Colours in the picture lists the main colours of the slide. A click gives one to the selected lights. The picture stays on this computer, is not stored and never switches light by itself. If it stays black, check the cable and the computer; protected films often cannot be seen through an adapter."]
      ]},
    {
      "id": "raum",
      "group": "dmx",
      "title": "Stage and cables in 2D and 3D",
      "keywords": "room editor stage plan 2d 3d template church floor plan pan zoom dimensions",
      "summary": "Build a room to scale and annotate the floor plan with objects and measurements.",
      "picture": [
        "raum",
        "2D room view and layout tools in the German interface."
      ],
      "sections": [
        [
          "Set up the room",
          "Open More → Stage and cables, choose a room template, and set width, length and height in metres. Existing positions remain in metres when you change the room dimensions."
        ],
        [
          "Floor plan and objects",
          "Use a PNG or JPEG as the floor plan and match its aspect ratio to the measured room. Switch to 2D or 3D and search for props such as cable ramps, trusses or speakers. Choose an object under Add, drag it into position and set its size, height and rotation in the inspector. If there are several versions, choose one by its picture under Version. LED bars and followspots from the object list are planning aids. Use Add fixture for patchable fixtures."
        ],
        [
          "Edit the plan",
          "The plan opens for viewing only. “Edit” shows the tools and properties. Choose a grid of 25 cm, 50 cm, 1 m or 2 m. Objects snap to it and show guides to other objects. Hold Alt to move freely. Trusses connect when you drag them together. Shift+click, Shift+drag or Draw selection frame selects several items, which you can move, align and distribute together. Use Layers to hide or lock parts of the plan. These view settings apply to this computer only. Scenes and DMX values do not change."
        ],
        [
          "Moving heads and aiming points",
          "In editing mode, select a moving head in 2D or Front and set mounting type, mounting height and basic orientation in the inspector. If the device profile has no pan or tilt range, enter it from the manual. Use Add aiming point for a lectern, for example. PGB Light shows the calculated values for each device or the reason why the point is out of reach. Save as position preset stores the values as a preset in the lighting desk without sending DMX. Check the direction once on site and reverse pan or tilt if needed."
        ],
        [
          "Aim several moving heads together",
          "In edit mode, select at least two moving heads. On the right, choose whether all of them aim at the same point, one side mirrors the other, or the beams form a fan. For the fan you set the width and whether the beams cross. The plan shows the computed lines and lit areas. “Save as position preset …” stores only pan and tilt as a preset in the lighting desk. Fixtures that cannot reach the point are named and not saved. Nothing is sent to the fixtures."
        ],
        [
          "LED bars, PARs and profile spots",
          "Bars are drawn at their length, with one field for every segment the selected DMX mode controls individually. PARs, Fresnels and profile spots show their light direction. Select a fixture to see its computed lit area in 2D, Front and 3D. Beam angle and length come from the fixture profile. If they are marked as assumed, enter the values from the manual."
        ],
        [
          "Drawing cables: what stands where, which cable goes where",
          "Everything is on one page: open “Stage and cables” and press “Edit”. “Add” lists sockets, distributors, DMX interface, splitters and cable routes first, then all other objects. Then choose a cable type and click two devices one after the other. Clicks on the floor in between set bends, which you can drag later. “Select” ends drawing. Click a cable to see its length, connectors and laying on the right."
        ],
        [
          "Cable routes: duct, ceiling, truss and floor",
          "Place a cable duct, floor duct, cable tray, cable ramp, opening or truss in the plan and set length, rotation and height above the floor. Drag a bend onto it and the cable snaps in and runs along it. “Lead along cable routes” finds the way by itself, “Lead all cables along cable routes” does so for the whole plan. Walls are only crossed at a door or an opening. Under “Laying” you choose for the whole cable or for each stretch: on the floor, in the cable duct, on the wall, on the ceiling, on the truss, under the stage or hung freely. Each kind has its own line in the plan, and heights count towards the length. Click a duct or a truss to see all cables on it."
        ],
        [
          "Connectors and fixed device cables",
          "For both ends of each cable you choose the connector from pictures, for example XLR, Schuko, powerCON, CEE or RJ45. “Use for all cables of this type” sets it everywhere. If a device has a permanently attached cable, click the device and choose “+ Fixed cable on the device …”. Enter length and connector, and for two cables input and output. One click applies this to identical devices. The fixed cable appears in the plan and is deducted from the length needed. If it is long enough by itself, no extra cable is on the packing list."
        ],
        [
          "Connectors from the device data",
          "If the fixture profile or data sheet says which connectors a device has, PGB Light enters them in the cable plan by itself. These fields show a lock and cannot be changed there. If a device has 3-pin and 5-pin XLR sockets, you choose between the two. Whatever is not documented can still be chosen freely. If your device is built differently, press “Duplicate device and change connectors …”. This creates your own copy in the fixture library, if you like for all identical devices at once. DMX address, scenes and effects stay the same. In the fixture library, the connectors of your own devices are under “Technology and pixels”."
        ],
        [
          "Cable length and inventory",
          "Choose the length with − and + in usual steps, or with “Other length …”. Under “Cable from the inventory” you assign a real cable to the plan. The list first shows what fits in kind, length and connectors, and says why the others do not. With nothing selected, the right side shows under “Inventory” how many cables you already have and what is still missing. “Assign matching cables” distributes the stock in one go. “Add these cables to the inventory …” adds missing cables with ID, length and connectors."
        ],
        [
          "Cable labels",
          "“Cable labels …” opens the label editor with all assigned cables and the template “Cable in the plan (start and destination)”. The label shows the inventory ID, the name in the plan, the length, start, destination and the QR code. Two labels per cable are preset, one for each end. Change size and layout as with any other label. After scanning, the inventory also shows where the cable is in the plan."
        ],
        [
          "Cable plan: hints, packing list and printing",
          "For a socket you enter circuit and fuse, for a fixture its power. With nothing selected, the right side shows what is missing or does not fit: devices without power or DMX, cables that are too short, too many devices on one DMX line, overloaded circuits. “Suggest DMX wiring” draws the DMX cables from the interface along a short route. “Print cable plan …” produces the plan, the cable list and the packing list. The cable plan is planning only and does not change the DMX output. The electrical installation is checked by a qualified electrician."
        ],
        [
          "Online plan: stage and cables on the web",
          "“Online plan …” uploads the plan to the web page “Stage and cables” of your organisation. For this you sign in once at the sync centre. Anyone with edit rights can move fixtures there, add or delete objects and sockets, and draw cables. Read-only accounts can view the plan. “Fetch changes” shows a list in the app, which you apply or leave. If two people change the plan at the same time, both changes are kept; for the same device, whoever saved first counts."
        ],
        [
          "Edit the plan in the browser",
          "“Edit in browser …” shows a QR code for a tablet, phone or another computer. There you move fixtures, objects and aiming points, change height, mounting type and orientation, and send the plan back. The computer shows a list of the changes, which you apply or discard. Anything you changed on the computer in the meantime stays as it is. New fixtures, scenes and DMX values cannot be edited in the browser. One finger moves the view, two fingers zoom it. In the same Wi-Fi network this works without internet and without signing in. The first time, the browser shows a warning because the page comes directly from this computer. The link is valid for 90 minutes and one transfer. Outside the Wi-Fi network, choose “Over the internet”; this requires a sign-in to the Sync centre as administrator or editor on the computer."
        ],
        [
          "Check pan and tilt at the rig",
          "If moving heads point in a different direction at the rig than in the plan, select the fixture under “Edit” and open “Check pan and tilt at the rig …”. After you confirm, only this fixture lights up and moves to two positions one after the other. Each time you state where the beam points. PGB Light works out rotation and direction of travel from this and enters them once you agree. Saved scenes stay unchanged. DMX output must be running and the area below the fixture must be clear."
        ],
        [
          "View and print",
          "Pan and zoom to review the plan. Choose a preset camera view in 3D. Save an image or print the stage plan with its scale. The stage plan QR code opens a shared view on a phone."
        ]
      ]
    },
    {id:"szenen",group:"dmx",title:"Cues, running order and live pages",keywords:"scene cue GO fade fader cue list scene key startup shutdown order page button former scenes",
      summary:"Turn presets into cue buttons, arrange them on pages and play a running order with GO.",
      sections:[
        ["Create a cue","Open Live and choose Edit. Drag a preset from the palette onto the page or choose Cue from active presets. A click on the button opens its settings: name, colour, fade times, keyboard key and whether the cue switches on at startup or on exit."],
        ["Arrange buttons","In edit mode you drag buttons to their place and resize them at the corner. Buttons that touch switch each other off. With “Replaces other scenes” a cue takes over from all other cues with this setting, no matter which page they are on."],
        ["Running order with GO","A cue list on the page starts the next cue with GO and steps back with Back. GO skips cues without a check mark. A click on the time of a cue changes its fade-in and hold time, and the slider at the bottom fades to the next cue by hand. “Read order of service …” under View and options creates a page with buttons and a running order from a text, a PDF or a photo."],
        ["Button page and cuelist page","There are two kinds of Live pages. On a button page you arrange buttons, faders and frames freely and trigger them at any time. A cuelist page shows one cuelist across the whole window: the cues stand in a fixed order, GO or the space bar starts the next one. You create both in the Live menu. Every row shows name, content, hold time and crossfade time; with a hold time it continues by itself. Drag rows into another order, drag presets onto a cue or between two cues, combine cues into groups and start a cue with a double-click. The Live menu turns buttons into a cuelist and the other way round."],
        ["Scenes from older projects","When you open a project with scenes, cue lists or presets from an earlier version, they are in the desk automatically: one live page with buttons and running order per cue list, and the presets in the palette. Intensity, colour, position and the other values stay the same. Former movement and colour effects are replaced by similar effects of the desk, so check them during rehearsal. The former scenes also stay in the project unchanged."]
      ]},
    {id:"lightkey",group:"dmx",title:"Bring in a Lightkey project",keywords:"lightkeyproj import report mount position pixels template service",
      summary:"Import a Lightkey project and review fixtures, presets and live pages before running it.",
      sections:[
        ["2D and 3D in the preview","At the upper right of the preview you switch between 2D and 3D, also with Ctrl or Cmd + Shift + V. In 3D, dragging turns the stage, the wheel zooms, Shift and dragging moves it. A click chooses a fixture, a double-click on an empty area resets the view. The camera symbol offers fixed views, names, back wall, haze and room light. PGB Light works out the depth from the drawing; under Edit stage you can enter it yourself at Depth in 3D, for example 5 m for the front truss."],
        ["Objects on the stage","Under Edit stage there are more than 630 objects on the right: people, instruments, equipment, stage building, church, furniture, plants, decoration and scenery. Choose a kind at the top or search for a word such as Christmas or Easter. A click puts the object on the stage floor in its real size; when you drag it, it stays where you drop it. In 3D every object has a real body that is lit by the beams. Every object is plain grey; under Colour you give the whole object another colour. Turn in 3D turns it around its vertical axis, Above the floor puts it on a riser, for example. The same objects are available under Stage and cables."],
        ["Versions of an object","The blue number on an object tells how many versions there are, for example chair, wooden chair, folding chair and office chair. Click the number to unfold them. If the object is already on the stage, choose another picture under Version on the right. Its place, rotation, colour and your own size stay. The search finds the names of the versions, too."],
        ["Menu bar and Live windows","All commands are in the menus File, Edit, Layout, Control, View, Window and Help: at the top of the screen on a Mac, at the top of the window on Windows and in the browser. The shortcut stands next to each entry. Window › New Live window shows a Live page in a window of its own, for example on a second screen. View shows or hides the preview, palette, keys and master."],
        ["Group fixtures and build the stage precisely","Layout › Group fixtures combines the chosen fixtures: a click chooses all of them, a double-click a single one. Beam direction and beam colour only change the preview, the colour for lights that cannot mix colours. While you edit the stage, Alt and dragging copies an object, Alt and pointing measures the distance to the selection, and names can be dragged to another side of the fixture."],
        ["Grid and moving heads in the lighting desk","While you edit the stage or Live pages, fixtures, objects and buttons snap to the visible grid dots or to neighbours. The grid symbol offers fine, medium and coarse; Ctrl or Cmd while dragging moves freely. In the position circle the direction is pan and the distance from the centre is tilt. Shift changes only pan, Alt only tilt, Ctrl turns snapping off. The scales below, arrow keys, number pad and mouse wheel set exact values. A right-click flips the sign while keeping the direction. With several heads the target symbol decides how they are aimed together."],
        ["Import a Lightkey project","Under Projects choose Open project for your own .lightkeyproj file or use View and options → Import Lightkey project at the top right of the lighting desk. Existing cues and pages are kept. The stage with trusses, figures and the directions of the light beams is imported, too. For an older project add it with Only the stage from a Lightkey project."],
        ["Review the import","Open the import report under View and options. Check address overlaps, pixel ordering and mounting orientation on moving fixtures. Imported specialist effects and segments can require adjustment. If the room plan on the Stage page is upside down after an older import, turn it over with Turn the room plan upside down. Use virtual universes for preparation."]
      ]},
    {id:"live",group:"dmx",title:"Live operation, groups and blackout",keywords:"live cues grand master groups GO freeze flash room light iPad playback armed",
      summary:"Operate a show with a clear view of output, the active cue and the next cue.",
      picture:["live","Live with preview, buttons and master, in the German interface."],
      sections:[
        ["Controls and curves","In edit mode set the controls and limits for each button, frame or cue list. For dimmer, speed and fade a value of 1 represents full level or normal speed and time. Set the fader maximum as a percentage. Use property fade curves for independent transitions."],
        ["Steps and camera views","Open Transition and beat on a sequence step to customise it. Save up to three camera views from the 3D camera menu. Low power mode reduces render resolution."],
        ["MIDI feedback","Connect MIDI and choose your controller output under MIDI feedback. Feedback uses the learned notes and CC numbers. Motor faders may move. Select the output again after disconnecting."],
        ["Before admission","Check the patch, output and the most important cues. Make sure operators know how to reduce the lighting level or restore the agreed basic lighting."],
        ["Play cues","The light follows the desk as soon as a DMX interface is connected. The first time PGB Light asks whether this computer may control real light. If the value for steady light is missing for a fixture and is documented for that model, PGB Light offers it together with its source. Open Live and click a cue button. Another click on Live lists all Live pages, the keys 1 to 9 open them directly. Buttons that touch each other are mutually exclusive. Space or GO starts the next cue of the running order. The master for the overall brightness is on the left. Lines show every 10, those at 20, 40, 50, 60 and 80 are stronger. Drag the control, with Shift more finely, or click it and type a number, for example 20; this also works with all faders and in Design. Below it you tap the tempo. While the preview says “Preview”, no light goes to the rig. All cues off switches off everything that runs in the desk."],
        ["Controls and own curves per button","Ctrl or Cmd and a click on a button open its settings. Under Controls on the button you choose for example tempo, fade or dimmer; the symbol appears on the button and only acts on this cue. Under Fade-in curve and Fade-out curve choose Own curve and draw the course. A new button takes over what is on right now: active presets and values set by hand."],
        ["Build Live pages","Choose Edit in Live. The symbols next to it or a right-click create cue buttons, faders, cue lists, frames and texts, and Live offers more pages. You can also drag a preset from the palette onto the page or onto a button. A click on an element opens its settings on the right. Hold Shift or draw a frame to select several. A frame groups buttons; drag its symbols for tempo, fade and dimmer up or down, a double-click resets them. While playing, the desk hides large empty areas so the buttons are larger; you switch this off under View and options. There you also show up to three pages side by side."],
        ["Undo","Use the arrows at the top left, or Ctrl+Z or Cmd+Z, to take back changes to pages, presets and cues. Add Shift to restore them. The light on stage is not affected unless you change a running cue."],
        ["Groups, room light and blackout","Under Groups and iPad you find group masters for front light, background or house light, the room light levels and the iPad control. Grand Master acts on documented intensity functions. Lights off dims the show channels; moving heads keep their position. Safety and escape lighting have their own independent controls. An additional emergency mode uses its own locally prepared action."],
        ["Enable live keys deliberately","Arm live keys under Groups and iPad at the operator's desk after checking the active keyboard profile. Disarm them when editing or handing over."]
      ]},
    {id:"musik",group:"musik",title:"Music shows, audio and AutoShow",keywords:"Spotify system audio sound BPM beat tempo auto show microphone file loopback",
      summary:"Select an audio source, check its signal and prepare a music-driven light show.",
      picture:["musik","Music show with tempo and effect controls in the German interface."],
      sections:[
        ["OS2L over TCP","Select OSC / OS2L as your tempo source and open the OS2L input. Enter 127.0.0.1 and the displayed port in DJ software running on the same computer. The input reads tempo and beats. Discovery and remote commands are disabled."],
        ["Use music from the same computer","Start the media player and open Music show. On Windows or macOS 14.2 and newer you can request system audio. An audio interface, loopback input or a local audio file is another option.",
          "Check the input meter before selecting the effects.",
          "Choose an event profile, permitted fixture groups and a colour palette.",
          "Rehearse tempo, intensity limits and movement bounds before enabling physical output."],
        ["Tempo and live effects","Use beat sync, tap tempo or a supported external source. Adjust speed and intensity in the music workspace. Pause or Freeze lets you hold an effect. Use locally authorised controls for specialist effects and keep suitable fallbacks for signal loss."],
        ["Waveform and timeline","Load a permitted local track and calculate its waveform if needed. Add scenes, presets or effect markers on the timeline and play a preview. The project saves programming markers. Audio files stay local."]
      ]},
    {
      "id": "ambient",
      "group": "musik",
      "title": "Slide colours from GottesdienstRegie",
      "keywords": "regie.local ambient light operator next current quick colour eyedropper fingerprint certificate slide two colors",
      "summary": "Follow the presentation colours with selected ambient fixtures.",
      "picture": [
        "ambient",
        "Slide colours and the local connection setup in the German interface."
      ],
      "sections": [
        [
          "Connect the computers",
          "Run PGB Light and GottesdienstRegie on the same local network.",
          "On the Windows computer, open Display and web control in GottesdienstRegie and enable the light operator connection.",
          "In PGB Light, open Slide colours. Connect using regie.local or the address shown in GottesdienstRegie.",
          "If macOS asks for local network permission, allow it. Compare the displayed certificate fingerprint with the one shown in GottesdienstRegie before using the connection at the venue."
        ],
        [
          "Choose fixtures and fade limits",
          "In the slide colour settings, select the intended ambient fixtures and enable following the slides. Set the maximum brightness and fade duration. Rehearse the assignment and default lighting state before the audience arrives."
        ],
        [
          "Current and next colours",
          "The source appears below the colour. If a slide preview is still several items away, the display may show the last known colour for that item. Use Adjust colour for a saved custom colour or to disable ambient light for one item. Two colours can blend or alternate across the selected fixtures."
        ],
        [
          "Quick colour and connection faults",
          "Quick colour stays active until you return to the slides. You can define behaviour for neutral slides and before or after the presentation. If the connection drops, check the address, light operator setting and network permission. After a certificate change, compare the new fingerprint with the presenter computer."
        ]
      ]
    },
    {id:"timecode",group:"musik",title:"Timecode and DJ synchronisation",keywords:"MIDI MTC LTC SMPTE OSC Ableton Link OS2L offset frame rate bridge",
      summary:"Synchronise show markers or tempo with a supported local source.",
      sections:[
        ["LTC and MIDI Timecode","In the music timeline choose MIDI Timecode or a permitted LTC audio input. Set the frame rate and start offset to match the source. When the signal is present, check the receiving display.",
          "Run the source at the expected start time.",
          "Check a cue marker and a jump later in the timeline in preview.",
          "Verify recovery after stopping and restarting the signal."],
        ["Tempo and external controllers","Tap Tempo and supported MIDI or OSC controls are independent of absolute time. Ableton Link and OS2L use an optional local bridge. Follow the documentation for your DJ setup and choose an interface it supports."],
        ["Avoid overlapping outputs","If another lighting desk is connected, coordinate the device and network assignments so there is a single intended controller for each output. Rehearse handover before the event."]
      ]},
    {id:"inventar",group:"betrieb",title:"Inventory, QR codes and fixture assignments",keywords:"asset physical equipment cable serial number history label scan",
      summary:"Record real fixtures and cables and associate them with positions in a show.",
      picture:["inventar","Inventory and infrastructure workspace in the German interface."],
      sections:[
        ["Add equipment","Open Inventory and create fixture, cable or location entries. Enter stable labels, asset numbers and serial numbers where relevant. Keep records for future maintenance and use a name or label to find them again."],
        ["Link or replace a fixture","Patch assignment connects a physical asset to a position in the project. Verify the profile and mode on the real device. When swapping equipment, record the replacement and confirm the patch before bringing the position back into use."],
        ["Read inventory labels","Open Scan QR code in the app and use a camera or a saved image. You can also enter the printed identifier. A permanent inventory label identifies the asset. A separate time-limited link lets someone submit an inspection from a phone."]
      ]},
    {id:"infrastruktur",group:"betrieb",title:"Cable stock and site plan in the inventory",keywords:"power circuit patch network IP VLAN truss connections cable plan",
      summary:"Document cable paths, physical positions, power circuits and network endpoints.",
      sections:[
        ["Record connections","You plan cables under “Stage and cables”. The inventory records which cables and devices you really own. Open “Cabling” or “Site plan” there. Create device ports and cable ends in the inventory. Attach the correct signal type and verify both endpoints. Label the cable to match its recorded route."],
        ["Site plan","Place objects in the plan and compare their positions, trusses and cable runs with the site. Keep planned changes separate from the active installation. Have a qualified person check the actual installation and loads."],
        ["Power and network","Record circuits and their loads, then review the power overview. The network view holds IP assignments and VLAN information as relevant. For a network fault also check the actual switch and node settings."]
      ]},
    {id:"wartung",group:"betrieb",title:"Maintenance, loans, procurement and access",keywords:"deadline service checkout return inventory user roles purchase approval backup",
      summary:"Manage availability, checks and stock transactions using the appropriate inventory roles.",
      sections:[
        ["Checks and maintenance","In Maintenance and inspections record the kind of check, result, person and next due date. Document the asset's condition and any faults. Use the dedicated authorised action to block or release an asset where appropriate."],
        ["Loans and returns","Plan, check out and return equipment as separate steps. Check the actual contents at issue. On return, record missing items and the condition of the equipment."],
        ["Purchasing","Record a requirement. Depending on your role, add estimated costs, orders, deliveries and the resulting inventory entries. Compare estimates with actual figures."],
        ["Accounts and backups","Use Users and permissions for personal inventory accounts. Read access allows viewing and printing. Editing, maintenance, loans and purchasing require the appropriate roles. Use Change history to review recent operations and back up the local SQLite inventory database through its backup command."]
      ]},
    {id:"veranstaltungen",group:"betrieb",title:"Events, lighting checks and handover",keywords:"event duty checks operations fault event history crew",
      summary:"Prepare the event, record the pre-show checks and pass useful information to the next operator.",
      sections:[
        ["Set up the event","Record its name, date, place and responsible person. Mark the current event when appropriate. The event, check, handover and fault views help find records for that date."],
        ["Pre-show checks","Check the project, interfaces, universes, first and last cues and the agreed basic lighting. Record findings with the person responsible and the next action."],
        ["Handover and follow-up","Record the current scene and output state, open tasks and next action. Log faults with a time and what was observed. Use Records for detailed fixture checks and attachments."]
      ]},
    {id:"protokolle",group:"betrieb",title:"Inspection records, findings and photos",keywords:"report inspection maintenance fault record photo attachment follow-up date signature",
      summary:"Record detailed checks and findings for an asset or the installation as a whole.",
      picture:["protokolle","Records list with asset filter, QR functions and printing in the German interface."],
      sections:[
        ["Create a record","Open Inventory and operations → Records, choose an asset or general records, then start a new record. Select fixture inspection, maintenance, event, handover, fault or general. You can also open a device's records from the Inspector or inventory.",
          "Enter the date, record title and name, plus the location or event if useful.",
          "For each check, record the result and describe an observed or measured issue and the planned follow-up.",
          "Attach up to three captioned photos and save a draft or mark the record as documented."],
        ["Understand the result","An open check still needs attention. Not checked records a skipped check. Not applicable is for items unrelated to the equipment. Documented confirms that the record exists. Clearances and blocks are managed separately."],
        ["Search, reopen and print","Filter by asset or record type and open the title. Print preview includes findings, actions, photos and a signature field. Print or save a PDF. If another person saved a revision first, reopen their revision or save your work as a separate copy."]
      ]},
    {id:"pruefportal",group:"betrieb",title:"Phone inspections and the inspection portal",keywords:"website QR scan smartphone mobile camera link expire photos wifi 4398 HTTPS",
      summary:"Check equipment from a phone and send the completed record to the inventory.",
      picture:["pruefportal","Mobile inspection form with a named fixture and an example finding in the German interface."],
      sections:[
        ["Create an inspection link", "For the standard HTTPS portal, sign in to the Sync centre with editing rights. Use Settings → General → Pro view if Records and the Sync centre are hidden.", "Open Records, select the device or general records, then open Inspection link and QR code.", "Choose a report type. Scan the displayed QR code with the phone's camera or copy its link.", "The link allows one submission and is valid for two hours. The person filling in the phone form can open it without an inventory account."],
        ["Fill in the form and add pictures", "Check the device name first. Add your name, check results, findings and any follow-up. Take photos on supported phones or choose images from the gallery. Add captions that identify the exact part or position. The form accepts up to three photos."],
        ["Save, find and print", "Tap Save record and wait for the record ID. The phone offers a print view after saving. On the computer, open the record from Records or its device page. Use the print centre to save a PDF."],
        ["Troubleshoot the portal", "Request a fresh link if the old one has expired, been used or been revoked. Check the phone's internet access and the sign-in on the PGB Light computer. Leave a partially completed form open while restoring a lost connection. A separately configured private HTTPS portal uses its own network access and address."]
      ]},
    {id:"drucken",group:"werkzeuge",title:"Print centre, PDFs and labels",keywords:"print layout preview paper A4 scale label QR barcode calibration",
      summary:"Select report content, set the format and review the preview before printing or exporting.",
      picture:["druck","Print centre with preview, page scope and PDF controls in the German interface."],
      sections:[
        ["Prepare your report","Open the print centre or the Print preview action in a patch, record or inventory view. Choose the selection, columns, page size, orientation and margins. Review each page and make sure long findings and IDs are readable."],
        ["Print or save a file","Choose all pages, the current page or a range. Use Save as PDF in the desktop app. Browsers rely on the system print dialog. For records you can choose whether to include the attached photos."],
        ["Design and calibrate labels","Open the label editor from inventory, choose a size and add text, QR code, barcode or an asset field. Print the calibration label first. Measure its reference and scan the result. If the measurements differ, adjust the printer media setting or scaling."]
      ]},
    {id:"assistent",group:"werkzeuge",title:"LUMI, photos and profile analysis",keywords:"LUMI KI-Helfer AI helper assistant question fault command effect stage tidy names picture AI Ollama OCR PDF model manual sources draft Tesseract phone photo camera QR name plate display order of service floor plan describe scene check project",
      summary:"Ask LUMI about your project, get help with faults, and prepare stage, light and effects in words.",
      sections:[
        ["Light check","Ask “Why is Front 1 dark?” or choose Light check. LUMI shows the patch, active cues, presets, manual adjustments and the last DMX frame during output. Change a value on the desk and select Compare again. Check physical power and light in person."],
        ["Scene comparison","Ask “Compare Sermon and Entrance” or pick two cues in Scene comparison. Select a time to compare effects and sequences. Each cue starts immediately in a separate preview. Live output is unchanged."],
        ["LUMI: ask and give commands", "Open LUMI with the robot symbol at the top right, in the “Help” menu or with Ctrl/Cmd+Shift+K. Just write what you want to know or need.", "Questions: “Which fixtures are in universe 1?” or “Where is the scene Sermon?”. The answer comes from your project. A click on a line opens the place.", "Change light: “Make the sermon a little warmer”. You see before and after.", "Colour fixtures directly: “PAR 1 to PAR 4 blue” or “LED bars to 50 %” makes a new button on the page “Drafts”.", "Effects: “Chase with strobe in red and dark blue”. You change kind, fixtures, colours and speed in the preview.", "Place fixtures: “Put 6 PARs on the front truss”. You see the new places in the plan.", "More commands: rename fixtures, put them into a group or add more of the same.", "Every suggestion only counts after “Apply”. “Undo” takes it back. LUMI cannot control light live by itself and deletes nothing.", "It reads typing mistakes and tells you what it understood. If something is missing, it asks back and offers answers to click; you can also simply keep writing. It takes at least five seconds for every answer.", "Change a message of your own with the pencil next to it or with the up arrow key. The conversation then goes on from there. Changes you have already applied stay and can still be undone."],
        ["Analyse a manual and other files", "Add files with the paper clip, drag them into LUMI or paste them with Ctrl/Cmd+V. PDF, pictures and text files up to 25 MB are possible.", "PGB Light shows the DMX modes it found and the matching fixtures of your project. After that your questions go to the file, for example “How do I set the address?”. It also works when question and manual are in different languages.", "Below every answer you can unfold the passages in the file with their page number. Compare important values with them. Without the downloaded AI, PGB Light only shows these passages.", "“Create fixture profile …” takes the file into the profile analysis. The cross on the file ends the questions about it. Files do not leave the computer and are not saved in the project. No files are read while the DMX output is running."],
        ["Look something up on the internet", "If LUMI does not know something, or if you write “Search the web for …”, it asks for permission first. It asks again every time.", "The card shows exactly the text that will be sent. You can change it before. Nothing from your project is transferred.", "“Allow” searches Wikipedia, DuckDuckGo and the Open Fixture Library. “Reject” sends nothing.", "The answer names its sources. A click on a number or a link opens the page in the browser.", "If you write a link in your message, it reads this website or PDF after your permission and answers questions about it.", "Under Settings → AI you can switch “Look it up on the internet” off completely."],
        [
          "Rate answers: LUMI learns",
          "When it opens, LUMI greets you and suggests different questions and commands every time, matching your project. Buttons with an arrow to the top right lead out of the conversation, for example to the manual or to a fixture.",
          "While it is working it shows every step. The button next to the text field stops the answer.",
          "Below each answer you can copy it, regenerate it or rate it with thumbs up and down. For a bad answer you say what was meant or what is right.",
          "PGB Light uses corrections and good answers for similar questions. The language model itself is not changed.",
          "If you are signed in at the sync centre, PGB Light stores what was learned in the cloud of your organisation and everyone in the team benefits. So do not write anything confidential in a correction. Whether you prefer short or long answers stays on your computer.",
          "Under Settings → AI you see everything that was learned, delete it and switch off learning or the cloud."
        ],
        ["Help with faults: a fixture does not light up", "Write for example “PAR 5 does not light up” or “MH 1 flickers”. PGB Light first checks what the project says: output, master, value from the desk, duplicate addresses, cable and circuit from the cable plan. Then it asks you step by step for what only you can see at the fixture. Unplug the mains before working on a fixture and do not open it yourself."],
        ["Describe the stage, also with a photo", "“Band on the left, pulpit on the right, 40 chairs” becomes a stage plan with objects. In the suggestion you deselect what does not fit and change the number. With the camera button and “Stage setup” the picture AI reads the objects from a photo. Photograph the stage straight from the front. The places are estimated, check them in the plan."],
        ["Describe an effect", "“Slow blue wave from left to right” becomes an effect. It runs as a preview in the suggestion. There you change fixtures, type, tempo, colour and direction. After “Apply” the cue is on the live page “Drafts” and still off. “Adjust in Design” opens all controls."],
        ["Tidy up names", "Write “tidy up names” and choose fixtures, cues or groups. For fixtures you choose a pattern, for example “PAR 1” or “Front PAR 1”. Every line can be changed or deselected. Duplicate names are marked."],
        ["Download the picture AI for photos", "The picture AI recognises fixtures and the stage setup in photos. It is optional and only downloads when you click “Download picture AI” under Settings → AI (about 3 GB). 16 GB of memory is recommended. One photo may take a few minutes. It is not available for Macs with an Intel processor. Photos do not leave the computer for this."],
        ["Prepare the built-in model", "When it is opened for the first time, PGB Light explains the AI and asks whether you want to use it. With “Use AI” the language model downloads in the background (about 2.5 GB). Go to Settings → AI to see the recommendation based on RAM, logical processors and free disk space. Basic (4B) is the default. Standard (8B) is recommended from about 16 GiB and six logical processors, Pro (14B) from about 24 GiB and eight. Select a tier and download its model separately if needed. Other installed models are kept. LUMI also works without the download, but understands less. Check progress or control the download in Settings → AI. Requests can run locally after the download. Ollama is an optional additional provider."],
        ["Analyse a fixture manual", "Open Fixture Library → Create with AI. Add the PDF, image or screenshot of the DMX table. Check mode names, channel numbers, ranges and evidence from the original manual. Correct uncertain entries before using the profile on a real fixture."],
        ["Your own documents and verified corrections", "“LUMI for documents” accepts questions with suitable files and images. PDF text reading and OCR are built in. Confirmed corrections can be reused by the local knowledge feature. Profile analysis pauses during active DMX output."],
        ["Take a photo with the phone", "Every image field has a “Take with phone” button. Scan the QR code with the phone camera, take the photo and send it. It appears directly in the image field on the computer. The code is valid for ten minutes, for this field only and only once. The phone reduces the photo and removes location data. In the same Wi-Fi network it goes directly to the computer, without internet and without signing in. The first time, the browser shows a warning because the page comes directly from this computer: on iPhone choose “Show Details” and “visit this website”, on Android “Advanced” and “Proceed”. If the page does not open, check that the phone is in the same Wi-Fi network and not in the guest network. Otherwise choose “Over the internet”. This requires a sign-in to the Sync centre as administrator or editor on the computer; the photo is transferred encrypted and deleted online after it has been collected."],
        ["Check a fixture by photo", "In the patch, “Check fixture by photo …” reads the name plate or the DMX display. You see matching fixture profiles and a comparison of address and channel count with the patch. Briefly compare the number with the photo and correct it in the field if needed. The patch never changes by itself."],
        ["Check the project", "In the patch, “Check project” looks for missing addresses, channels used twice, missing outputs, blocked profiles and missing mounting details. “Open” takes you to the right place. The check uses fixed rules. If the AI has been downloaded, it can also explain the result."],
        ["Describe a scene and read an order of service", "“Describe a scene …” turns words such as “warm and calm for the sermon” into a suggestion for brightness and colour per group. “Read order of service …” turns text, a PDF or a photo into a page with a running order and suggests existing cues with a matching name. Without the AI, both work with keywords. Change the values in the window and then apply them. Position, effects, strobe and fog stay unchanged, and nothing is switched on. The cues are created on a separate live page; existing cues stay as they are."],
        ["Floor plan from a photo", "Under Stage and cables, “Edit” shows the “Floor plan from photo …” button. Photograph a drawing, for example the escape plan, drag the four points onto the corners of the room and enter width and length. PGB Light straightens the plan and suggests walls and labelled areas. You choose what is applied. “Undo” takes everything back. A photo of the hall itself cannot be evaluated."],
        ["Read segment digits", "“Check fixture by photo …” reads LED and LCD digits segment by segment. The photo shows the area that was found. If the reading is uncertain, PGB Light only shows the number as a guess and does not enter an address. In that case, drag a frame around the digits in the photo or enter the address yourself. It works best when you stand close to and straight in front of the display and nothing is reflected in it. Images are not evaluated while DMX output is running."]
      ]},
    {id:"cloud",group:"werkzeuge",title:"Remote programming, approvals and sync",keywords:"Firebase Firestore draft conflict release cloud online offline remote login workspace",
      summary:"Prepare a show away from the venue and apply a reviewed version at the right moment.",
      sections:[
        ["Remote setup","Sign in to the Sync centre with a permitted account. Organisation and project are already filled in; you can change them under “Change organisation and project”. As an alternative, import a .pgblight file as an offline project. Prepare cues and effects in the lighting desk and check them in its preview."],
        ["Sync and resolve edits","Sync a draft explicitly or submit it for approval. PGB Light reports synchronisation after receiving confirmation. Compare revised versions and choose the intended edits if both sides changed the same data. The local queue can retry when a connection returns."],
        ["Load a reviewed version at the venue","An authorised reviewer approves a specific revision. Download it on the venue workstation, compare fixture identities and profiles, then accept the project intentionally. Check the site before starting output."],
        ["Shared scene planner","Under Settings → Project and online plan, “Save scenes online” uploads the cues of your desk with the room, groups and fixture profiles. In the browser every scene has a preview in 2D, from the front or in 3D. You set intensity, colour and white for a group, for several tapped fixtures or for a single one. “Undo” takes steps back. If someone has changed the plan in the meantime, saving shows the differences and you choose the version for each scene. Back in PGB Light, “Apply online plan” brings the changes into the desk; new scenes go to the page “Online” and nothing is deleted. Edit pan/tilt, effects and gobos in PGB Light. Cues with effects or sequences are not part of the online scene plan. It holds at most 32 scenes."],
        ["Sign in with a user name","Besides the e-mail address there is a user name. Sign in at the sync centre and enter your user name under “Your account”. After that, user name and password are enough, in the app and on the web pages. The administration can set user names for others in the member list, including read-only accounts. Upper and lower case do not matter. Anyone who knows the organisation ID and the user name can look up the e-mail address behind it, but not the password."],
        ["Sign in on web pages","On the web pages “Scene plan” and “Stage and cables” press “Sign in with the PGB Light software”. PGB Light opens and asks you. If you confirm, the page opens signed in in your default browser, without a password. The hand-over is encrypted, valid for three minutes and only once. Only confirm if you pressed the button yourself. For the phone, “Online plan …” shows a QR code. Read-only accounts sign in with user name or e-mail and password. “Sign out” on the web page ends the sign-in in the browser."]
      ]},
    {id:"tastatur",group:"werkzeuge",title:"Keyboard profiles and live keys",keywords:"F1 shortcut controller MIDI key scene key OSC profile DMX input console joystick gamepad",
      summary:"Set up shortcuts and connect MIDI controllers with the lighting desk.",
      sections:[
        ["Set up shortcuts","Open Settings → Keyboard profiles and choose or build a profile. Check assignments before using a profile live. The print centre can output a shortcut reference. F1 opens context-sensitive help when the keyboard profile leaves it available."],
        ["Scene keys 1 to 9","In the settings of a cue button, choose a scene key under Keyboard key. It works once the live keys are armed and DMX output is running."],
        ["Keys, MIDI, DMX and joystick in the desk","At the top right open View and options → Keys, MIDI, DMX and joystick. There you assign keys, MIDI controls, joystick buttons or channels of a lighting console to cues, faders and presets: choose the action, click Learn and press the key or push the fader all the way up. These assignments belong to the project."],
        ["Lighting console over DMX","A console in the same network sends Art-Net or sACN. Start DMX input and check that the universe shows up. From about half way up a channel switches its cue on; as Brightness (fader) it follows the fader. PGB Light ignores its own output. USB interfaces as an input are not supported."],
        ["Joystick for moving heads","Plug in a USB joystick or gamepad and press one of its buttons. In Design the stick turns the selected moving heads; you set the speed in the same place."]
      ]},
    {
      "id": "streamdeck",
      "group": "werkzeuge",
      "title": "Stream Deck and external buttons",
      "keywords": "USB Elgato HID GO master buttons pages transport assignment armed",
      "summary": "Connect an Elgato Stream Deck and rehearse the assigned actions and feedback.",
      "picture": ["streamdeck", "Stream Deck workspace with connection settings, key assignments and device preview."],
      "sections": [
        [
          "Connect over USB",
          "Close the Elgato application and connect the Stream Deck. Open Tools → Stream Deck in Pro view. The guided connection instructions in PGB Light show the relevant status indicators."
        ],
        [
          "Configure and rehearse",
          "Load suggested assignments or set each button's action, target, label and colour. The layout belongs to the project. Enable operation deliberately at the venue and check active and next cue feedback."
        ],
        [
          "Recover a connection",
          "Unplug and replug the deck after closing competing software. Check USB, arming and the current DMX state. Cue keys also work without DMX output, but then only in the preview."
        ]
      ]
    },
    {id:"sicherheit",group:"sicherheit",title:"Safety guide and local emergency mode",keywords:"emergency lighting blackout safety rigging power fire fog heat strobes risk exits",
      summary:"Keep show control separate from the independent safety installation and agree how to handle incidents.",
      sections:[
        ["Find the safety guide","Open Safety → Safety guide for preparation, electricity, rigging, lights, movement, fog, intense light changes and fault response. Confirm responsibilities, escape routes and the site response plan before an event. Consult manufacturer instructions and local rules."],
        ["Independent safety lighting","Use the separate inventory area to document safety and escape-route lighting. Maintain independent power, DMX and control paths and protect the relevant physical destinations in the configuration. Ordinary show blackout acts on show fixtures."],
        ["Additional local emergency mode","Set up the additional local plan in advance with qualified authorisation for the intended show fixtures. Rehearse entering and leaving the agreed state at the site. Follow the venue emergency plan and the responsible personnel during an incident."]
      ]},
    {id:"stoerungen",group:"sicherheit",title:"Troubleshooting and pre-show checks",keywords:"no output no light black no audio USB not connected hardware fault error restore",
      summary:"Trace a fault to the point at which the signal or workflow stops.",
      sections:[
        ["A fixture stays dark", "Check output, blackout, the Grand Master, group levels and shutter. Look up the universe and address in the DMX monitor. If values look right, check the interface or node, cabling, termination and fixture mode."],
        ["Interface missing or busy", "Rescan devices in DMX connection and confirm the driver and USB or FTDI port. Close other software using the interface. Check the installation before restarting output after a disconnect."],
        ["No sound or timecode", "Review the source, permissions and input meter. For timecode, also check frame rate and offset. Rehearse with a known-good signal before changing live assignments."],
        ["Link, photo or PDF failed", "For the public inspection portal, check internet access on the phone and sign-in on the lighting computer. For a failed image, try a JPEG or PNG from the gallery. Review paper size and scale in print preview. Check History and notices for the time and area of the last recorded operation."],
        ["Rehearse before the event", "Test the actual interface, fixtures, a short cue sequence and a controlled stop. Document equipment, findings and follow-up actions in a record."]
      ]},
    {
      "id": "verlauf",
      "group": "sicherheit",
      "title": "Change history, earlier versions and operator name",
      "keywords": "history 180 days change before after version restore copy notices CSV print printed by user person filter timestamp log",
      "summary": "See for 180 days who changed what, and open earlier versions of your projects.",
      "sections": [
        [
          "Open the change history",
          "Choose More → Change history, or Inventory and operations → Change history in Pro view. For 180 days it lists every change to projects, fixtures, lighting desk, stage, cables, fixture library and settings: time, person, area, old and new value. Search for a name or filter by area, person and date. “Everything” also shows messages, errors and printouts. Entries older than 180 days are removed automatically."
        ],
        [
          "Bring back an earlier version",
          "Unfold “Earlier versions of the projects” and press “Open as copy”. The old version becomes a new project, your current one stays unchanged. The last week has a version every few minutes, after that one per hour and after a month one per day. Deleted projects are listed here as well."
        ],
        [
          "Inventory and web",
          "The inventory has its own list of all actions with old and new values under Inventory → History. On the web, “Change history (180 days)” of the online plan is under “Stage and cables” and in the online scene plan. PGB Light adds it to its own history when you open the online plan."
        ],
        [
          "Export and print",
          "Export a table as CSV or use the print centre. Set your name in Settings for history entries and the printed-by field."
        ],
        [
          "Record a useful handover",
          "Write down what you observed, the last successful action and any agreed follow-up. Use a record with attachments when a finding needs a photo."
        ]
      ]
    }
  ]
};
