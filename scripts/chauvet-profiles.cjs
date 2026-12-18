// Channel assignments are transcribed from the cited Chauvet DJ manuals.
const channels = [["Rot","red"],["Grün","green"],["Blau","blue"],["Amber","amber"],["Weiß","white"],["UV","uv"]];
const ch = (name,fn,properties={})=>({name,function:fn,...properties});
const rgb = count=>channels.slice(0,count).map(([name,fn])=>ch(name,fn));
const mode = (name,channels)=>({id:`${channels.length}ch`,name,channels});
const range = (min,max,name,fn,description)=>({min,max,name,function:fn,...(description ? {description} : {})});
const idle = max=>range(0,max,"Keine Funktion","no-function");
const ranged = (name,fn,ranges)=>ch(name,fn,{ranges});
const dimmer = ch("Dimmer","dimmer");
const programDimmer = ch("Helligkeit im Geräteprogramm","program-dimmer");
const strobe = (off,description)=>ranged("Stroboskop","strobe",[
  idle(off), range(off+1,255,"Langsam bis schnell","strobe",description)
]);
const colorMacros = off=>ranged("Farbmakros","color-macro",[idle(off),range(off+1,255,"Farbmakros","color-macro")]);
const programSpeed = ranged("Programmtempo / Musikmodus","effect-speed",[
  range(0,250,"Tempo von langsam bis schnell","effect-speed"),range(251,255,"Musikmodus","mode-switch")
]);
const dimmerCurve = ranged("Dimmergeschwindigkeit","dimmer-curve",[
  range(0,51,"Einstellung aus dem Gerätemenü","dimmer-curve"),range(52,101,"Aus","no-function"),
  range(102,152,"Schnell","dimmer-curve"),range(153,203,"Mittel","dimmer-curve"),range(204,255,"Langsam","dimmer-curve")
]);
dimmerCurve.default=0; // 0 uses the setting on the fixture.
const programs = (off,entries)=>ranged("Geräteprogramme","effect",[idle(off),...entries.map(([a,b,label])=>range(a,b,label,"mode-switch"))]);
const numbered = (count,first,step,final)=>Array.from({length:count},(_,i)=>
  [first+i*step,i===count-1 ? final : first+(i+1)*step-1,`Automatikprogramm ${i+1}`]);
const pixels = count=>Array.from({length:count},(_,i)=>({id:`zone-${i+1}`,name:`Zone ${i+1}`}));
const zones = (count,components)=>pixels(count).flatMap(zone=>rgb(components).map(channel=>
  ({...channel,pixel:zone.id,name:`${zone.name} · ${channel.name}`})));

// These channels have different meanings depending on the selected program.
// The inactive range applies when program selection is set to “Keine Funktion”.
function conditionalStrobe(programChannel,auto,sound) {
  const details = `Bei Programmkanal ${programChannel} = 0–31: Stroboskop. Bei ${auto}: Programmtempo. Bei ${sound}: Mikrofonempfindlichkeit (0–10 aus).`;
  return ranged("Stroboskop / Programmtempo / Mikrofon","strobe",[
    idle(15), range(16,255,"Stroboskop oder Programmtempo / Mikrofon","strobe",details)
  ]);
}
const pulsePrograms = [[32,63,"Puls 0–100 %"],[64,95,"Puls 100–0 %"],[96,127,"Puls 100–0–100 %"]];
const parPrograms = programs(31,[...pulsePrograms,[128,159,"Automatische Überblendung"],[160,191,"Automatischer 4-Farb-Wechsel"],
  [192,223,"Automatischer Mehrfarb-Wechsel"],[224,255,"Musikgesteuerter Mehrfarb-Wechsel"]]);
const rgbParPrograms = programs(5,[[6,55,"Programm 1"],[56,106,"Programm 2"],[107,157,"Programm 3"],[158,208,"Programm 4"],[209,255,"Programm 5"]]);
const washPrograms = programs(5,numbered(16,6,15,255));
const pixPrograms = programs(31,[...pulsePrograms.slice(0,2),[96,114,"Puls 100–0–100 %"],
  ...numbered(23,115,5,229),[230,255,"Musikgesteuertes Programm"]]);
const pix7Programs = programs(31,[...pulsePrograms.slice(0,2),[96,114,"Puls 100–0–100 %"],
  [115,127,"Automatisches Lauflicht"],[128,159,"Automatische Überblendung"],[160,191,"Automatischer 3-Farb-Wechsel"],
  [192,223,"Automatischer 7-Farb-Wechsel"],[224,255,"Musikgesteuertes Programm"]]);

const colors160 = ranged("Farbrad","color-wheel",[
  ...["Kaltweiß","Rot","Orange","Gelb","Grün","Blau","CTO","Cyan","Magenta","Limettengrün"].map((name,i)=>
    range(i*7,i===9?64:i*7+6,name,"color-wheel")),
  range(65,189,"Farbposition fein einstellen","color-wheel"),
  range(190,221,"Farbrad vorwärts","color-wheel-rotation"),range(222,223,"Stopp","no-function"),
  range(224,255,"Farbrad rückwärts","color-wheel-rotation")
]);
colors160.default=0; // Cool white.
const gobos160 = ranged("Goborad","gobo",[
  range(0,6,"Offen","gobo"),...Array.from({length:9},(_,i)=>range(i===0?7:6*i+6,i===8?63:6*i+11,`Gobo ${i+1}`,"gobo")),
  ...Array.from({length:9},(_,i)=>range(64+i*6,69+i*6,`Gobo ${9-i} Shake`,"gobo-shake")),
  range(118,127,"Offen","gobo"),range(128,189,"Goborad vorwärts","gobo-rotation"),
  range(190,193,"Stopp","no-function"),range(194,255,"Goborad rückwärts","gobo-rotation")
]);
gobos160.default=0; // Open gobo.
const shutter160 = ranged("Shutter","shutter",[
  range(0,3,"Geschlossen","shutter-closed"),range(4,7,"Offen","shutter-open"),range(8,76,"Stroboskop","strobe"),
  range(77,145,"Puls-Stroboskop","strobe"),range(146,215,"Zufalls-Stroboskop","strobe"),range(216,255,"Offen","shutter-open")
]);
shutter160.blackout=0;
const control160 = ranged("Gerätesteuerung","control",[
  idle(7),
  ...["Pan und Tilt","Farbrad","Goborad","Pan und Tilt / Farbrad","Pan und Tilt / Goborad","Pan und Tilt / Farbrad / Goborad"].map((name,i)=>
    range(8+i*8,15+i*8,`Blackout während Bewegung: ${name}`,"control")),
  range(56,95,"Keine Funktion","no-function"),
  ...["Pan","Tilt","Farbrad","Goborad"].map((name,i)=>range(96+i*8,103+i*8,`Reset: ${name}`,"reset")),
  range(128,151,"Keine Funktion","no-function"),range(152,159,"Alles zurücksetzen","reset"),range(160,255,"Keine Funktion","no-function")
]);
const motion160 = ranged("Bewegungsmakros","automatic-motion",[
  idle(7),...Array.from({length:16},(_,i)=>range(8+i*16,i===15?255:23+i*16,
    i<8 ? `Bewegungsmakro ${i+1}` : `Musikgesteuertes Bewegungsmakro ${i-7}`,"automatic-motion"))
]);
const pan = ch("Pan","pan",{physicalMin:0,physicalMax:540,unit:"°"});
const tilt = ch("Tilt","tilt",{physicalMin:0,physicalMax:229,unit:"°"});

function profile(slug,model,type,file,page,modes,count=0,description="") {
  const manualUrl=`https://www.chauvetdj.com/wp-content/uploads/${file}`;
  return {id:`extra-chauvet-dj-${slug}`,manufacturer:"Chauvet DJ",model,type,description,manualUrl,
    websiteUrl:`https://www.chauvetdj.com/products/${slug}/`,
    sources:[{id:"chauvet",title:`Chauvet DJ ${model} · DMX-Tabelle`,url:manualUrl,page,status:"manual"}],
    ...(count ? {pixels:pixels(count)} : {}),modes};
}

module.exports = [
  profile("slimpar-64-rgba-ils","SlimPAR 64 RGBA ILS","led-par","2023/12/SlimPAR_64_RGBA_ILS_UM_Rev1.pdf",8,[
    mode("4 Kanäle · RGBA",rgb(4)),
    mode("8 Kanäle · RGBA und Geräteprogramme",[...rgb(4),colorMacros(15),conditionalStrobe(7,"32–223","224–255"),parPrograms,dimmer])
  ],0,"Die Zeile zur Mikrofonempfindlichkeit und die Programmtabelle nennen unterschiedliche Startwerte für den Musikmodus. Das Profil verwendet die Programmtabelle mit 224–255. Der Mehrzweckkanal ist im gewöhnlichen Betrieb geschützt."),
  profile("slimpar-q6-ils","SlimPAR Q6 ILS","led-par","2022/10/SlimPAR_Q6_ILS_QRG_Rev2_ML6.pdf",4,[
    mode("4 Kanäle · RGBA",rgb(4)),
    mode("9 Kanäle · RGBA und Geräteprogramme",[...rgb(4),colorMacros(15),conditionalStrobe(7,"32–223","224–255"),parPrograms,dimmer,dimmerCurve])
  ]),
  profile("slimpar-t6bt-ils","SlimPAR T6BT ILS","led-par","2025/02/SlimPAR-T6BT-ILS_UM_Rev1.pdf",9,[
    mode("3 Kanäle · RGB",rgb(3)),
    mode("7 Kanäle · RGB und Geräteprogramme",[...rgb(3),strobe(0,"Bis 10 Hz."),rgbParPrograms,programSpeed,dimmer])
  ]),
  profile("colorband-pix-ils","COLORband PiX ILS","pixel-bar","2022/10/COLORband_PiX_ILS_UM_Rev2.pdf","11–14",[
    mode("3 Kanäle · RGB",rgb(3)),mode("4 Kanäle · RGB und Dimmer",[...rgb(3),dimmer]),
    ...[2,3,4,6,12].map(count=>mode(`${count*3} Kanäle · ${count} RGB-Zonen`,zones(count,3))),
    mode("7 Kanäle · RGB und Geräteprogramme",[...rgb(3),colorMacros(14),conditionalStrobe(6,"32–223","224–255"),pix7Programs,dimmer]),
    mode("8 Kanäle · RGB, Programme und Dimmerkurve",[...rgb(3),colorMacros(14),conditionalStrobe(6,"32–229","230–255"),pixPrograms,dimmer,dimmerCurve]),
    mode("41 Kanäle · 12 RGB-Zonen und Geräteprogramme",[...zones(12,3),colorMacros(14),conditionalStrobe(39,"32–229","230–255"),pixPrograms,dimmer,dimmerCurve])
  ],12),
  profile("colorband-q4-ip","COLORband Q4 IP","pixel-bar","2022/05/COLORband_Q4-IP_UM_Rev6.pdf",7,[
    mode("4 Kanäle · RGBA",rgb(4)),
    mode("7 Kanäle · RGBA, Dimmer und Stroboskop",[dimmer,...rgb(4),strobe(15),dimmerCurve]),
    mode("10 Kanäle · RGBA und Geräteprogramme",[dimmer,...rgb(4),colorMacros(10),strobe(15),programs(5,numbered(11,6,23,255)),ch("Programmtempo","effect-speed"),dimmerCurve]),
    mode("16 Kanäle · 4 RGBA-Zonen",zones(4,4)),
    mode("22 Kanäle · 4 RGBA-Zonen und Geräteprogramme",[dimmer,...zones(4,4),colorMacros(10),strobe(15),programs(5,numbered(11,6,23,255)),ch("Programmtempo","effect-speed"),dimmerCurve])
  ],4),
  profile("wash-fx-hex","Wash FX Hex","wash","2020/10/Wash_FX_Hex_UM_Rev2.pdf","9–11",[
    mode("6 Kanäle · RGBAW und UV",rgb(6)),
    mode("11 Kanäle · RGBAW, UV und Geräteprogramme",[...rgb(6),strobe(0,"Bis 20 Hz."),washPrograms,
      ranged("Zonenmakro","effect",[idle(5),range(6,255,"Zonenmakro","mode-switch")]),programSpeed,programDimmer]),
    mode("40 Kanäle · 6 Farbzonen und Geräteprogramme",[washPrograms,programSpeed,programDimmer,strobe(0,"Bis 20 Hz."),...zones(6,6)]),
    mode("3 Kanäle · Geräteprogramme",[washPrograms,programSpeed,programDimmer])
  ],6,"Der Programmdimmer in 3-, 11- und 40-Kanal-Modi wirkt laut Handbuch nur bei Geräteprogrammen und im Musikmodus."),
  profile("intimidator-spot-160-ils","Intimidator Spot 160 ILS","moving-head-spot","2022/05/Intimidator_Spot_160_ILS_UM_Rev3.pdf","9–10",[
    mode("5 Kanäle · Kompakt",[pan,tilt,colors160,gobos160,shutter160]),
    mode("11 Kanäle · 16-Bit-Bewegung und Dimmer",[{...pan,fine:2},ch("Pan fein","fine"),{...tilt,fine:4},ch("Tilt fein","fine"),
      ch("Pan/Tilt-Tempo","pan-tilt-speed",{invert:true}),colors160,gobos160,dimmer,shutter160,control160,motion160])
  ]),
  profile("shocker-panel-480","Shocker Panel 480","strobe","2022/03/Shocker_Panel_480_UM_Rev1.pdf",7,[
    mode("4 Kanäle · Stroboskop",[dimmer,strobe(5),
      ranged("Blitzdauer","strobe-duration",[idle(15),range(16,255,"Kurz bis lang","strobe-duration","Wirksam mit Kanal 2 zwischen 6 und 255.")]),
      ranged("Stroboskopeffekte","strobe",[idle(5),...[[6,42,"0–100 %"],[43,85,"100–0 %"],[86,128,"100–0–100 %"],
        [129,171,"Zufall"],[172,214,"Gewitter"],[215,255,"Spitzen"]].map(([a,b,name])=>range(a,b,name,"strobe","Wirksam mit Kanal 2 zwischen 6 und 255."))])])
  ]),
  profile("hurricane-haze-4d","Hurricane Haze 4D","hazer","2016/07/Hurricane_Haze_4D_QRG_Rev3_WO.pdf",4,[
    mode("2 Kanäle · Lüfter und Haze",[ch("Lüftergeschwindigkeit","fan"),ch("Haze-Menge","haze")])
  ])
];
