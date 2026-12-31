// Components use fractions of the object's width, height and depth. x and z are
// measured from its centre, y from the floor of the object.
const box = (w, h, d, x, y, z, tone = "body") => ({type:"box", w, h, d, x, y, z, tone});
const cylinder = (w, h, d, x, y, z, tone = "body") => ({...box(w, h, d, x, y, z, tone), type:"cylinder"});
const sphere = (w, h, d, x, y, z, tone = "body") => ({...box(w, h, d, x, y, z, tone), type:"sphere"});

const legs = (y, offset = 0.39) => [-offset, offset].flatMap(x => [-offset, offset].map(z => box(.07, y * 2, .07, x, y, z, "frame")));
const feet = () => [-.37,.37].map(x => box(.1, .06, 1, x, .03, 0, "frame"));
const sockets = count => Array.from({length:count}, (_, index) =>
  cylinder(.54 / count, .11, .26, -.35 + .7 * index / (count - 1), .92, 0, "dark"));
const enclosure = (count, tone = "frame") => [
  box(1,.82,1,0,.43,0,tone), box(.94,.1,.76,0,.89,0), ...sockets(count),
  box(.16,.12,.17,-.37,.87,-.36,"accent")
];
const tallStand = top => [
  cylinder(.78,.05,.79,0,.025,0,"frame"), cylinder(.06,.85,.065,0,.445,0,"frame"), ...top
];
const desk = surface => [...legs(.43), ...surface];
const beam = (from, to, y, tone = "frame") => ({type:"beam",from,to,h:.14,y,tone});
function trussCurve(quarter = false) {
  const count = quarter ? 9 : 16;
  const point = (index, radius) => {
    const angle = index * (quarter ? Math.PI / 2 : 2 * Math.PI) / count;
    return [Math.cos(angle),Math.sin(angle)].map(axis=>radius*axis-(quarter ? .23 : 0));
  };
  const outer = quarter ? .71 : .48;
  const inner = quarter ? .61 : .39;
  return Array.from({length:count},(_,index)=>{
    const outside = point(index,outer);
    const inside = point(index,inner);
    return [
      ...[.19,.81].flatMap(y=>[
        beam(outside,point(index+1,outer),y),
        beam(inside,point(index+1,inner),y)
      ]),
      beam(outside,inside,.81),
      box(.012,.65,.012,outside[0],.5,outside[1],"frame")
    ];
  }).flat();
}
const lamp = [
  box(.86,.12,.8,0,.06,0,"frame"), box(.68,.75,.66,0,.53,0,"dark"),
  box(.57,.48,.06,0,.61,-.36,"face"), cylinder(.45,.06,.47,0,.93,0,"accent")
];
const stageDeck = [
  ...legs(.41), box(1,.18,1,0,.91,0), box(.94,.055,.94,0,.97,0,"dark")
];
const prop = (label, group, w, d, z, h, material, parts, keywords = "") =>
  ({label, group, w, d, z, h, shape:"prop", material, parts, keywords});

export const roomProps = Object.freeze({
  adventWreath: prop("Adventskranz","church",1,1,0,.4,"wood",[
    ...Array.from({length:16},(_,i)=>sphere(.22,.31,.22,.38*Math.cos(i*Math.PI/8),.16,.38*Math.sin(i*Math.PI/8),"dark")),
    ...[[-.38,0],[.38,0],[0,.38],[0,-.38]].map(([x,z])=>cylinder(.13,.74,.13,x,.62,z,"accent"))
  ],"Advent Weihnachten Kranz"),
  offeringBox: prop("Opferstock","church",.42,.39,0,.95,"wood",[
    box(1,.08,1,0,.04,0),box(.62,.67,.62,0,.41,0),box(.95,.26,.95,0,.87,0),box(.55,.01,.09,0,.995,0,"dark")
  ],"Spenden Kollekte"),
  baptismCandle: prop("Taufkerze","church",.28,.28,0,1.3,"metal",[
    cylinder(1,.04,1,0,.02,0,"frame"),cylinder(.14,.57,.14,0,.32,0,"frame"),
    cylinder(.71,.03,.71,0,.61,0,"accent"),cylinder(.36,.37,.36,0,.81,0,"face")
  ],"Osterkerze Taufe"),
  playbackWing: prop("Playback-Wing","power",.42,.35,.82,.08,"desk",[
    box(1,.65,1,0,.325,0,"frame"),...Array.from({length:8},(_,i)=>{
      const x=(i-3.5)*.117;
      return [box(.018,.04,.58,x,.67,0,"dark"),box(.086,.26,.11,x,.82,.22*(i%3-1),"face"),box(.077,.16,.09,x,.73,-.39,"accent")];
    }).flat()
  ],"Bühnenflügel Fader Programmer DMX Lichtpult USB"),
  cameraTripod: prop("Kamera auf Stativ", "stage", .78,.78,0,1.65,"metal",tallStand([
    box(.42,.14,.42,0,.91,0,"dark"),box(.26,.1,.18,0,.91,.29,"face")]),"Livestream Video Kamera Stream"),
  confidenceMonitor: prop("Vorschaumonitor", "stage", .84,.36,0,.54,"screen",[
    box(1,.9,.22,0,.55,0,"frame"),box(.94,.8,.06,0,.55,.13,"dark"),box(.6,.1,1,0,.05,0,"frame")],"Bühnenmonitor Text Lied Proclaim"),
  subwooferBox: prop("Subwoofer", "audio", .68,.72,0,.76,"desk",[
    box(1,1,.95,0,.5,0),box(.93,.92,.05,0,.5,.47,"dark")],"Bass Lautsprecher PA"),
  monitorWedge: prop("Bodenmonitor", "audio", .54,.44,0,.32,"desk",[
    box(1,.62,1,0,.31,0),box(1,.38,.55,0,.81,-.22,"dark")],"Wedge Bühnenmonitor PA"),
  baptismFont: prop("Taufbecken", "church", .86,.86,0,1.05,"metal",[
    cylinder(.74,.12,.74,0,.06,0),cylinder(.34,.62,.34,0,.42,0),cylinder(1,.26,1,0,.86,0),cylinder(.83,.02,.83,0,.99,0,"dark")],"Taufe Kirche Taufstein"),
  offeringTable: prop("Beistelltisch", "furniture", .85,.52,0,.78,"wood",desk([box(1,.14,1,0,.93,0)]),"Ablage Tisch"),
  receptionCounter: prop("Empfangstheke", "event", 1.65,.7,0,1.1,"wood",[
    box(.94,.9,.91,0,.45,0),box(1,.1,1,0,.95,0,"frame")],"Foyer Anmeldung Info Garderobe"),
  acousticPanel: prop("Akustikpaneel", "building",1.2,.09,.65,1.8,"curtain",[
    box(1,1,1,0,.5,0),...[-.36,-.12,.12,.36].map(x=>box(.17,.95,.1,x,.5,.49,"dark"))],"Schallschutz Absorber Wand"),
  doubleDoor: prop("Doppeltür", "building", 2, .24, 0, 2.2, "door", [
    box(1,1,.6,0,.5,0), ...[-.47,0,.47].map(x => box(.05,1,1,x,.5,0,"frame"))
  ], "Eingang"),
  radiator: prop("Heizkörper", "building", 1.2, .18, .2, .6, "screen", [
    box(1,.84,.64,0,.5,0), ...[-.4,-.2,0,.2,.4].map(x=>box(.045,.65,.25,x,.5,-.36,"frame"))
  ]),
  partition: prop("Mobile Trennwand", "building", 2, .55, 0, 2.1, "wall", [
    ...feet(), box(.96,.92,.16,0,.54,0), box(.98,.04,.2,0,.98,0,"frame")
  ], "Stellwand"),
  stageDeck: prop("Bühnenpodest 2 × 1 m", "stage", 2, 1, 0, .6, "stage", stageDeck, "Bühnenelement"),
  stageSkirt: prop("Bühnenverkleidung", "stage", 3, .15, 0, .6, "curtain", [
    box(1,.96,.46,0,.51,0), ...[-.4,-.2,0,.2,.4].map(x=>box(.065,.95,.45,x,.48,-.22,"dark"))
  ], "Bühnenschürze"),
  projector: prop("Projektor / Beamer", "stage", .44, .36, 2.8, .16, "screen", [
    box(1,.8,.86,0,.44,.07), box(.28,.44,.15,-.23,.42,-.42,"dark"),
    box(.26,.12,.32,-.23,.85,-.16,"face")
  ]),
  lecternLight: prop("Notenpult mit Leuchte", "stage", .55, .4, 0, 1.45, "metal", tallStand([
    box(.96,.085,.63,0,.84,-.13), box(.54,.075,.08,0,.96,-.43,"face")
  ]), "Notenständer Pultlicht"),
  ledBarProp: prop("LED-Bar (Planungsobjekt)", "stage", 1, .16, .15, .12, "metal", [
    box(1,.82,1,0,.41,0), ...sockets(8).map(part => ({...part, tone:"face", h:.18, y:.89}))
  ], "Scheinwerfer Lichtleiste"),
  followspotProp: prop("Verfolgerscheinwerfer (Planungsobjekt)", "stage", .78, 1.15, 0, 1.7, "metal", tallStand([
    box(.6,.21,.94,0,.87,0), box(.38,.16,.06,0,.87,-.46,"face"), box(.45,.08,.28,0,.96,.19,"dark")
  ]), "Spot Scheinwerfer Followspot"),
  trussBase: prop("Traversen-Bodenplatte", "rigging", .8, .8, 0, .08, "metal", [
    box(1,.65,1,0,.325,0), box(.37,.35,.37,0,.825,0,"face"),
    ...[-.4,.4].flatMap(x=>[-.4,.4].map(z=>cylinder(.075,.12,.075,x,.71,z,"dark")))
  ], "Grundplatte Baseplate"),
  trussCorner: prop("Traversenecke 90°", "rigging", 1, 1, 4.5, .3, "metal", [
    box(1,.84,.28,0,.42,-.36), box(.28,.84,.72,-.36,.42,.14),
    box(.98,.14,.12,0,.91,-.36,"face"), box(.12,.14,.7,-.36,.91,.14,"face")
  ]),
  trussRing: prop("Traversenkreis", "rigging", 4, 4, 4.5, .3, "metal", trussCurve(), "Ringtraverse"),
  trussArch: prop("Traversenbogen (Viertelkreis)", "rigging", 3, 3, 4.5, .3, "metal", trussCurve(true), "Kurventraverse"),
  floorStand: prop("Scheinwerfer-Bodenstativ", "rigging", .48, .42, 0, .24, "metal", [
    box(1,.15,.22,0,.08,0,"frame"), box(.22,.15,1,0,.08,0,"frame"), box(.22,.85,.2,0,.575,0)
  ]),
  powerDistro: prop("Mobiler Stromverteiler", "rigging", .48, .4, 0, .6, "desk", enclosure(4), "CEE Strom"),
  dmxSplitter: prop("DMX-Splitter", "rigging", .32, .22, .04, .065, "metal", enclosure(6), "Verteiler Signal"),
  dmxNode: prop("DMX-Netzwerkknoten", "rigging", .23, .16, .04, .06, "desk", enclosure(3), "Node Art-Net sACN"),
  lightComputer: prop("Lichtrechner", "rigging", .45, .38, .75, .32, "desk", [
    box(1,.07,.62,0,.035,.17,"frame"), box(.86,.02,.36,0,.08,.12,"dark"), box(1,.9,.07,0,.52,-.18,"dark"),
    box(.9,.78,.02,0,.53,-.14,"face"), box(.24,.02,.14,0,.08,.4,"accent")
  ], "Computer Mac PC Laptop Steuerung"),
  usbExtenderSender: prop("USB-Extender (Sender)", "rigging", .14, .1, .04, .04, "metal", [
    box(1,1,1,0,.5,0), box(.24,.6,.12,-.3,.5,.46,"face"), box(.3,.6,.12,.25,.5,-.46,"accent"), box(.1,.06,.3,0,1,0,"dark")
  ], "USB CAT Verlängerung Transmitter TX"),
  usbExtenderReceiver: prop("USB-Extender (Empfänger)", "rigging", .14, .1, .04, .04, "metal", [
    box(1,1,1,0,.5,0), box(.3,.6,.12,-.25,.5,-.46,"accent"), box(.16,.6,.12,.12,.5,.46,"face"), box(.16,.6,.12,.36,.5,.46,"face")
  ], "USB CAT Verlängerung Receiver RX"),
  usbDmxInterface: prop("USB-DMX-Interface", "rigging", .16, .11, .04, .045, "desk", [
    box(1,1,1,0,.5,0), box(.2,.6,.12,-.32,.5,.46,"face"), cylinder(.32,.12,.42,.2,1,-.05,"dark"), box(.08,.06,.1,-.3,1,-.2,"accent")
  ], "EUROLITE DMX512 Interface Adapter"),
  cableBridge: prop("Kabelbrücke", "ways", 1, .55, 0, .065, "socket", [
    box(1,.4,1,0,.2,0,"dark"), box(.97,.6,.54,0,.7,0),
    box(.98,.1,.11,0,.44,-.38,"frame"), box(.98,.1,.11,0,.44,.38,"frame")
  ], "Kabelschutz"),
  roadCase: prop("Transportcase", "rigging", .8, .6, 0, .64, "desk", [
    box(.98,.77,.98,0,.47,0), box(1,.15,1,0,.91,0,"frame"), box(.78,.035,.76,0,.98,0,"dark"),
    ...[-.33,.33].flatMap(x=>[-.32,.32].map(z=>cylinder(.15,.16,.14,x,.08,z,"dark")))
  ], "Flightcase Rollcase"),
  equipmentRack: prop("19-Zoll-Technikrack", "rigging", .6, .75, 0, 1.2, "desk", [
    box(1,1,1,0,.5,0,"frame"), box(.84,.9,.025,0,.5,-.5,"dark"),
    ...[.16,.33,.5,.67,.84].map(y=>box(.78,.09,.04,0,y,-.48,"body"))
  ], "Server Rack"),
  microphone: prop("Mikrofonständer mit Galgen", "audio", .72, .62, 0, 1.65, "metal", tallStand([
    box(.84,.035,.085,-.04,.94,-.05,"frame"), sphere(.18,.08,.15,-.42,.96,-.05,"dark")
  ]), "Mikro Mic"),
  mixingConsole: prop("Mischpult", "audio", .78, .55, .82, .15, "desk", [
    box(1,.82,1,0,.43,0),
    ...[-.38,-.24,-.1,.04,.18,.32].map((x,i)=>box(.075,.18,.075,x,.91,.07-i*.055,"face")),
    box(.5,.12,.19,.16,.91,-.32,"dark")
  ], "Tonpult FOH Audio"),
  keyboard: prop("Keyboard auf Stativ", "audio", 1.35, .43, 0, 1, "desk", desk([
    box(1,.13,1,0,.93,0), box(.92,.03,.43,0,.985,.25,"face"),
    ...[-.3,-.17,-.04,.09,.22,.35].map(x=>box(.04,.035,.25,x,.99,.14,"dark"))
  ])),
  drumKit: prop("Schlagzeug", "audio", 2, 1.8, 0, 1.6, "wood", [
    cylinder(.42,.42,.43,0,.22,.23), cylinder(.23,.18,.27,-.23,.46,-.08,"face"),
    cylinder(.23,.2,.27,.12,.52,-.13,"face"), cylinder(.28,.28,.31,.34,.3,.22),
    ...[-.32,.32].flatMap(x=>[cylinder(.035,.88,.04,x,.44,-.25,"frame"), cylinder(.33,.035,.36,x,.9,-.25,"accent")])
  ], "Drums Drumset"),
  djBooth: prop("DJ-Pult", "event", 1.65, .74, 0, 1.1, "desk", [
    box(1,.07,1,0,.95,0), box(.94,.9,.11,0,.45,.44,"dark"), ...legs(.45),
    ...[-.28,.28].map(x=>cylinder(.29,.06,.65,x,.97,0,"frame")), box(.18,.06,.65,0,.97,0,"face")
  ], "DJ Tisch"),
  crowdBarrier: prop("Absperrgitter", "event", 2.1, .55, 0, 1.1, "metal", [
    ...feet(), box(1,.045,.12,0,.97,0,"frame"), box(1,.045,.12,0,.22,0,"frame"),
    ...[-.46,-.31,-.15,0,.15,.31,.46].map(x=>box(.02,.74,.1,x,.59,0))
  ], "Absperrung Gitter"),
  rollup: prop("Roll-up / Aufsteller", "event", .85, .45, 0, 2, "screen", [
    ...feet(), box(1,.08,.48,0,.04,0,"frame"), box(.98,.9,.05,0,.51,0)
  ], "Banner Hinweisschild"),
  standingTable: prop("Stehtisch", "event", .8, .8, 0, 1.1, "wood", tallStand([
    cylinder(1,.09,1,0,.955,0)
  ]), "Bistrotisch"),
  sofa: prop("Sofa", "furniture", 2.1, .9, 0, .9, "chair", [
    box(1,.44,.9,0,.25,.02), box(1,.58,.22,0,.69,-.38),
    ...[-.44,.44].map(x=>box(.12,.3,.83,x,.59,.025,"frame"))
  ]),
  // Sockets stand with their back to the wall behind them; turn them for the other walls.
  powerSocket: prop("Steckdose", "power", .16, .06, .3, .09, "screen", [
    box(1,1,.6,0,.5,-.2), ...[-.25,.25].flatMap(x=>[box(.4,.72,.1,x,.5,.14,"face"), box(.2,.36,.12,x,.5,.17,"dark")])
  ], "Strom Schuko Wandsteckdose 230 V"),
  floorSocket: prop("Bodentank", "power", .3, .3, 0, .05, "metal", [
    box(1,.6,1,0,.3,0,"frame"), box(.84,.3,.84,0,.75,0), ...[-.22,.22].map(x=>cylinder(.28,.12,.28,x,.95,-.15,"dark")), box(.5,.1,.2,0,.95,.24,"accent")
  ], "Bodensteckdose Bodendose Strom Netzwerk"),
  ceeSocket: prop("CEE-Steckdose", "power", .14, .14, .9, .2, "socket", [
    box(1,1,.5,0,.5,-.25,"frame"), cylinder(.8,.5,.8,0,.5,.1,"accent"), cylinder(.55,.3,.55,0,.75,.15,"dark")
  ], "Starkstrom Drehstrom 16 A 32 A 63 A Kraftstrom rot"),
  fuseBox: prop("Sicherungskasten", "power", .55, .15, 1.2, .8, "screen", [
    box(1,1,.9,0,.5,0), box(.84,.8,.12,0,.5,.45,"face"), ...[.35,.5,.65].map(y=>box(.7,.07,.14,0,y,.48,"dark"))
  ], "Unterverteilung Verteilerkasten Automaten LS FI Strom"),
  multiSocket: prop("Mehrfachsteckdose", "power", .42, .07, 0, .06, "desk", [
    box(1,.8,1,0,.4,0), ...[-.36,-.18,0,.18,.36].map(x=>cylinder(.12,.2,.62,x,.85,0,"dark")), box(.05,.25,.4,.47,.85,0,"accent")
  ], "Steckdosenleiste Verteilerdose Strom"),
  dmxRecorder: prop("DMX-Recorder", "power", .24, .16, .82, .05, "metal", enclosure(3), "Aufzeichnung Wiedergabe DMX"),
  dmxDesk: prop("DMX-Lichtpult", "power", .82, .48, .82, .13, "desk", enclosure(12), "DMX Konsole Steuerung FOH"),
  faderWing: prop("Fader-Wing", "power", .34, .35, .82, .08, "desk", enclosure(10), "Lichtpult DMX USB"),
  programmerWing: prop("Programmer-Wing", "power", .38, .35, .82, .08, "desk", enclosure(4), "Lichtpult DMX USB"),
  dimmerPack: prop("Dimmerpack", "power", .48, .3, 0, .13, "metal", enclosure(4), "Dimmer Switchpack Strom DMX"),
  dmxWall: prop("DMX-Wanddose", "power", .09, .05, .3, .09, "metal", [
    box(1,1,.6,0,.5,-.2), cylinder(.6,.1,.5,0,.5,.2,"dark")
  ], "DMX Anschluss Wand XLR"),
  wirelessDmx: prop("Funk-DMX-Sender", "power", .18, .12, .8, .05, "desk", [
    box(1,1,1,0,.5,0), ...[-.38,.38].map(x=>cylinder(.06,3.4,.09,x,2.2,-.4,"dark")), box(.1,.12,.1,0,1,.3,"accent")
  ], "W-DMX kabellos Transceiver Antenne"),
  networkSocket: prop("Netzwerkdose", "power", .09, .05, .3, .09, "screen", [
    box(1,1,.6,0,.5,-.2), ...[-.22,.22].map(x=>box(.26,.26,.12,x,.45,.16,"dark"))
  ], "LAN RJ45 CAT Ethernet"),
  networkSwitch: prop("Netzwerk-Switch", "power", .28, .16, .04, .045, "metal", [
    box(1,1,1,0,.5,0), ...[-.38,-.23,-.08,.07,.22].map(x=>box(.11,.5,.08,x,.45,.48,"dark")), box(.1,.3,.08,.4,.5,.48,"accent")
  ], "LAN Ethernet Hub"),
  router: prop("Router / WLAN-Zugangspunkt", "power", .24, .16, 1, .04, "screen", [
    box(1,1,1,0,.5,0), ...[-.4,.4].map(x=>cylinder(.05,4,.07,x,2.4,-.42,"dark")), box(.5,.1,.08,0,1,.3,"accent")
  ], "WLAN Access Point Fritzbox Netzwerk"),
  // Cable ways: their length is the width of the object.
  cableDuct: prop("Kabelkanal", "ways", 3, .06, .1, .06, "screen", [box(1,1,1,0,.5,0,"face"), box(1,.12,.12,0,.94,.3,"dark")], "Kabel Wandkanal Leitungskanal Brüstungskanal"),
  cableTray: prop("Kabelrinne / Kabelpritsche", "ways", 4, .2, 3.8, .06, "metal", [
    box(1,.12,1,0,.06,0), ...[-.47,.47].map(z=>box(1,1,.06,0,.5,z,"frame")), ...Array.from({length:12},(_,index)=>box(.02,.16,.94,-.46+index*.084,.1,0,"dark"))
  ], "Kabel Kabeltrasse Kabelbahn Gitterrinne Decke"),
  floorDuct: prop("Bodenkanal", "ways", 3, .15, 0, .012, "metal", [box(1,1,1,0,.5,0), box(1,.3,.1,0,1,0,"dark")], "Kabel Unterflurkanal Estrichkanal"),
  cablePass: prop("Durchbruch (Wand oder Decke)", "ways", .12, .3, 2.4, .12, "desk", [cylinder(1,1,1,0,.5,0,"frame"), cylinder(.7,1.04,.7,0,.5,0,"dark")], "Kabel Wanddurchbruch Deckendurchbruch Durchführung Loch Kernbohrung"),
  communionTable: prop("Abendmahlstisch", "church", 1.65, .72, 0, .76, "wood", desk([
    box(1,.13,1,0,.935,0), box(.33,.03,.99,0,.985,0,"face")
  ]), "Altartisch")
});

// Convert a component's footprint into metres for WebGL or pixels for SVG.
export function propFootprintPart(part,width,depth) {
  if (part.type !== "beam") return {x:part.x*width,z:part.z*depth,w:part.w*width,d:part.d*depth,angle:0};
  const [ax,az] = part.from;
  const [bx,bz] = part.to;
  const dx = (bx-ax)*width;
  const dz = (bz-az)*depth;
  return {x:(ax+bx)*width/2,z:(az+bz)*depth/2,w:Math.hypot(dx,dz),d:Math.min(width,depth)*.014,angle:Math.atan2(dz,dx)};
}

// Draw a projection of the same components in the editor and on paper.
export function propFootprint(parts, width, depth) {
  return [...parts].sort((a,b) => a.y + a.h / 2 - b.y - b.h / 2).map(part => {
    const {x,z,w,d,angle} = propFootprintPart(part,width,depth);
    return part.type === "cylinder" || part.type === "sphere"
      ? {tag:"ellipse", attrs:{cx:x,cy:z,rx:w/2,ry:d/2}, tone:part.tone}
      : {tag:"rect", attrs:{x:x-w/2,y:z-d/2,width:w,height:d,
        ...(angle ? {transform:`rotate(${angle*180/Math.PI} ${x} ${z})`} : {})}, tone:part.tone};
  });
}
