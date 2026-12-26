/* Own drawings for the preview: people, instruments and stage equipment as smooth silhouettes. Everything fits
   into a box from -.5 to .5; the caller scales it to the size on the stage. `ratio` is width : height. */

import {glowing, models, outlines, tones} from "./desk-models.mjs";
import {modelSizes} from "./desk-model-sizes.mjs";

const turn = Math.PI * 2;
/** Limb with changing thickness: a chain of [x, y, radius]. */
function limb(context, ...chain) {
  for (let index = 0; index < chain.length; index++) {
    const [ax, ay, ar] = chain[index], next = chain[index + 1];
    context.beginPath(); context.arc(ax, ay, ar, 0, turn); context.fill();
    if (!next) continue;
    const [bx, by, br] = next, way = Math.atan2(by - ay, bx - ax), far = Math.hypot(bx - ax, by - ay), open = far > Math.abs(ar - br) ? Math.acos((ar - br) / far) : 0;
    if (!open) continue;
    context.beginPath();
    context.moveTo(ax + Math.cos(way + open) * ar, ay + Math.sin(way + open) * ar);
    context.lineTo(bx + Math.cos(way + open) * br, by + Math.sin(way + open) * br);
    context.lineTo(bx + Math.cos(way - open) * br, by + Math.sin(way - open) * br);
    context.lineTo(ax + Math.cos(way - open) * ar, ay + Math.sin(way - open) * ar);
    context.closePath(); context.fill();
  }
}
const dot = (context, x, y, rx, ry = rx, tilt = 0) => { context.beginPath(); context.ellipse(x, y, rx, ry, tilt, 0, turn); context.fill(); };
const box = (context, x, y, w, h, r = 0) => { context.beginPath(); context.roundRect(x, y, w, h, r); context.fill(); };
const wire = (context, width, ...points) => { context.beginPath(); context.moveTo(points[0], points[1]); for (let index = 2; index < points.length; index += 2) context.lineTo(points[index], points[index + 1]); context.lineWidth = width; context.stroke(); };
const shape = (context, path) => { context.beginPath(); path(context); context.closePath(); context.fill(); };
/** Cuts a shape out of what is drawn already. */
const cut = (context, run) => { context.globalCompositeOperation = "destination-out"; run(); context.globalCompositeOperation = "source-over"; };

/** Draws something in front of the rest: a thin gap around it keeps both readable. */
function above(context, run, gap = .011) {
  context.globalCompositeOperation = "destination-out";
  for (let step = 0; step < 12; step++) { context.save(); context.translate(Math.cos(step * turn / 12) * gap, Math.sin(step * turn / 12) * gap); run(); context.restore(); }
  context.globalCompositeOperation = "source-over";
  run();
}

/** Upper body from the shoulders to the hips; lean moves the shoulders to the side. */
function torso(context, {x = 0, top = -.335, hip = .02, lean = 0, shoulder = .098, waist = .062, hips = .073} = {}) {
  const s = x + lean, middle = (top + hip) / 2 + .03, m = x + lean * .4;
  shape(context, c => {
    c.moveTo(s - .03, top - .012);
    c.bezierCurveTo(s - .07, top - .002, s - shoulder, top + .004, s - shoulder - .006, top + .05);
    c.bezierCurveTo(s - shoulder + .004, top + .12, m - waist, middle - .03, m - waist, middle);
    c.bezierCurveTo(m - waist, middle + .05, x - hips, hip - .05, x - hips, hip + .02);
    c.quadraticCurveTo(x, hip + .06, x + hips, hip + .02);
    c.bezierCurveTo(x + hips, hip - .05, m + waist, middle + .05, m + waist, middle);
    c.bezierCurveTo(m + waist, middle - .03, s + shoulder - .004, top + .12, s + shoulder + .006, top + .05);
    c.bezierCurveTo(s + shoulder, top + .004, s + .07, top - .002, s + .03, top - .012);
  });
}
/** Head with neck; tilt in radians. */
function head(context, x, y, tilt = 0, {hair = ""} = {}) {
  limb(context, [x - Math.sin(tilt) * .03, y + .03, .024], [x - Math.sin(tilt) * .09, y + .1, .034]);
  context.save(); context.translate(x, y); context.rotate(tilt);
  shape(context, c => { c.moveTo(0, -.066); c.bezierCurveTo(.036, -.066, .05, -.04, .049, -.008); c.bezierCurveTo(.047, .028, .024, .06, 0, .061); c.bezierCurveTo(-.024, .06, -.047, .028, -.049, -.008); c.bezierCurveTo(-.05, -.04, -.036, -.066, 0, -.066); });
  if (hair === "long") shape(context, c => { c.moveTo(-.006, -.079); c.bezierCurveTo(.05, -.082, .066, -.04, .06, .01); c.bezierCurveTo(.057, .05, .078, .09, .06, .13); c.bezierCurveTo(.03, .15, .03, .08, 0, .08); c.bezierCurveTo(-.03, .08, -.034, .15, -.064, .128); c.bezierCurveTo(-.08, .09, -.056, .05, -.06, .01); c.bezierCurveTo(-.066, -.04, -.052, -.078, -.006, -.079); });
  if (hair === "short") shape(context, c => { c.moveTo(-.052, .002); c.bezierCurveTo(-.066, -.06, -.03, -.086, .006, -.082); c.bezierCurveTo(.05, -.082, .062, -.045, .052, .002); c.lineTo(.03, -.04); c.lineTo(-.036, -.038); });
  if (hair === "tail") { dot(context, .012, -.072, .03, .024); limb(context, [.045, -.045, .018], [.078, .005, .016], [.074, .06, .008]); }
  context.restore();
}
const leg = (context, hx, hy, kx, ky, fx, fy, way = 1) => { limb(context, [hx, hy, .047], [kx, ky, .033], [fx, fy - .03, .02]); limb(context, [fx, fy - .018, .018], [fx + way * .045, fy - .011, .011]); };
const arm = (context, sx, sy, ex, ey, hx, hy) => limb(context, [sx, sy, .031], [ex, ey, .023], [hx, hy, .018]);

/** Electric guitar or bass lying across the body, neck to the right. */
function instrument(context, x, y, angle, {bass = false, acoustic = false} = {}) {
  context.save(); context.translate(x, y); context.rotate(angle);
  const long = bass ? .42 : .34;
  if (acoustic) shape(context, c => { c.moveTo(-.12, -.062); c.bezierCurveTo(-.19, -.06, -.19, .06, -.12, .062); c.bezierCurveTo(-.08, .063, -.06, .042, -.035, .044); c.bezierCurveTo(-.01, .054, .04, .046, .045, 0); c.bezierCurveTo(.04, -.046, -.01, -.054, -.035, -.044); c.bezierCurveTo(-.06, -.042, -.08, -.063, -.12, -.062); });
  else shape(context, c => { c.moveTo(-.13, -.05); c.bezierCurveTo(-.17, -.02, -.165, .05, -.115, .062); c.bezierCurveTo(-.07, .066, -.05, .034, -.02, .046); c.bezierCurveTo(.02, .066, .048, .05, .03, .014); c.lineTo(.03, -.014); c.bezierCurveTo(.066, -.062, .024, -.074, -.012, -.05); c.bezierCurveTo(-.05, -.03, -.08, -.07, -.13, -.05); });
  box(context, 0, -.011, long - .04, .022, .005);
  shape(context, c => { c.moveTo(long - .05, -.013); c.lineTo(long + .02, -.028); c.lineTo(long + .035, -.006); c.lineTo(long + .01, .014); c.lineTo(long - .05, .013); });
  context.restore();
}
const microphone = (context, x, y, angle) => { context.save(); context.translate(x, y); context.rotate(angle); dot(context, 0, -.022, .017, .019); limb(context, [0, -.01, .011], [0, .05, .007]); context.restore(); };
const stand = (context, x, top, foot, width = .012) => { wire(context, width, x, top, x, foot); shape(context, c => { c.moveTo(x - .075, foot + .012); c.quadraticCurveTo(x, foot - .02, x + .075, foot + .012); }); };
const drum = (context, x, y, w, h, tilt = 0) => { context.save(); context.translate(x, y); context.rotate(tilt); shape(context, c => { c.moveTo(-w / 2, -h / 2); c.quadraticCurveTo(0, -h / 2 - h * .16, w / 2, -h / 2); c.lineTo(w / 2, h / 2); c.quadraticCurveTo(0, h / 2 + h * .2, -w / 2, h / 2); }); cut(context, () => { context.lineWidth = .008; context.beginPath(); context.moveTo(-w / 2, -h / 2 + h * .16); context.quadraticCurveTo(0, -h / 2 + h * .3, w / 2, -h / 2 + h * .16); context.stroke(); }); context.restore(); };
const cymbal = (context, x, y, r, tilt, foot) => { wire(context, .009, x, y, x + (foot > 0 ? .012 : -.012), .47); shape(context, c => { c.ellipse(x, y, r, r * .11, tilt, 0, turn); }); dot(context, x, y - .012, .018, .012, tilt); };
function kit(context) {
  cymbal(context, -.37, -.2, .13, -.16, -1); cymbal(context, .37, -.23, .14, .15, 1); cymbal(context, -.43, -.02, .085, 0, -1);
  dot(context, 0, .25, .2, .235);
  cut(context, () => { context.lineWidth = .012; context.beginPath(); context.ellipse(0, .25, .17, .2, 0, 0, turn); context.stroke(); });
  dot(context, 0, .25, .045, .05);
  drum(context, -.115, -.015, .19, .13, .1); drum(context, .115, -.015, .19, .13, -.1); drum(context, -.29, .12, .2, .09, 0); drum(context, .325, .235, .2, .25, 0);
  for (const x of [.24, .41]) wire(context, .01, x, .35, x, .48);
  wire(context, .01, -.29, .16, -.36, .48); wire(context, .01, -.29, .16, -.22, .48); wire(context, .014, -.17, .4, -.2, .49); wire(context, .014, .17, .4, .2, .49);
}
function speaker(context, cones) {
  context.beginPath(); context.roundRect(-.44, -.49, .88, .98, .05); context.fill();
  cut(context, () => { for (const [y, r] of cones) { context.beginPath(); context.ellipse(0, y, r, r * context.flat, 0, 0, turn); context.fill(); } });
  for (const [y, r] of cones) { dot(context, 0, y, r * .86, r * .86 * context.flat); cut(context, () => { context.lineWidth = .02; context.beginPath(); context.ellipse(0, y, r * .55, r * .55 * context.flat, 0, 0, turn); context.stroke(); }); }
}

/** name → {name, group, ratio, draw}. The keys are stored in projects. */
const drawings = {
  singer: {name: "Sängerin", group: "people", ratio: .5, draw(c) {
    leg(c, -.035, .03, -.055, .24, -.075, .48, -1); leg(c, .04, .03, .075, .24, .09, .48, 1);
    torso(c, {waist: .052, hips: .076, shoulder: .088}); head(c, .012, -.43, .06, {hair: "long"});
    arm(c, -.085, -.29, -.17, -.17, -.105, -.045); above(c, () => { arm(c, .088, -.285, .18, -.2, .105, -.33); microphone(c, .082, -.362, -.9); });
  }},
  vocalist: {name: "Sänger mit Stativ", group: "people", ratio: .52, draw(c) {
    leg(c, -.045, .03, -.075, .24, -.1, .48, -1); leg(c, .045, .03, .06, .25, .065, .48, 1);
    torso(c); head(c, .015, -.43, .05, {hair: "short"});
    above(c, () => arm(c, -.1, -.29, -.16, -.15, .06, -.215)); arm(c, .1, -.29, .215, -.2, .145, -.29);
    above(c, () => { wire(c, .012, .145, -.3, .145, .47); shape(c, p => { p.moveTo(.06, .49); p.quadraticCurveTo(.145, .455, .23, .49); }); microphone(c, .108, -.365, -.75); wire(c, .01, .145, -.3, .115, -.34); });
  }},
  guitar: {name: "Gitarrist", group: "people", ratio: .82, draw(c) {
    leg(c, -.05, .03, -.1, .24, -.15, .48, -1); leg(c, .045, .03, .1, .24, .14, .48, 1);
    torso(c, {lean: -.015}); head(c, -.025, -.43, -.12, {hair: "short"});
    above(c, () => instrument(c, 0, -.06, -.3)); above(c, () => arm(c, -.112, -.29, -.2, -.15, -.06, -.05)); arm(c, .085, -.29, .165, -.17, .235, -.15);
  }},
  acoustic: {name: "Akustikgitarre", group: "people", ratio: .72, draw(c) {
    // Sits on a stool.
    limb(c, [-.035, .08, .05], [.09, .13, .04], [.1, .42, .022]); limb(c, [.03, .08, .05], [-.09, .15, .04], [-.06, .42, .022]); limb(c, [.1, .47, .018], [.15, .48, .011]); limb(c, [-.06, .47, .018], [-.11, .48, .011]);
    torso(c, {top: -.27, hip: .08}); head(c, .015, -.37, .12, {hair: "short"});
    above(c, () => instrument(c, .02, 0, -.24, {acoustic: true})); above(c, () => arm(c, -.1, -.225, -.19, -.08, -.06, 0)); arm(c, .1, -.225, .185, -.12, .23, -.055);
    box(c, -.1, .13, .2, .035, .015); wire(c, .014, -.08, .16, -.12, .49); wire(c, .014, .08, .16, .12, .49);
  }},
  bass: {name: "Bassist", group: "people", ratio: .9, draw(c) {
    leg(c, -.045, .03, -.065, .25, -.07, .48, -1); leg(c, .045, .03, .085, .24, .125, .48, 1);
    torso(c); head(c, .02, -.43, .1);
    above(c, () => instrument(c, -.02, -.03, -.42, {bass: true})); above(c, () => arm(c, -.1, -.29, -.19, -.14, -.065, -.02)); arm(c, .1, -.29, .2, -.2, .235, -.14);
  }},
  drums: {name: "Schlagzeug mit Person", group: "people", ratio: 1.12, draw(c) {
    c.save(); c.scale(.8, 1); torso(c, {top: -.3, hip: .05, shoulder: .12}); head(c, 0, -.4, 0, {hair: "short"}); arm(c, -.12, -.255, -.27, -.17, -.27, -.05); arm(c, .12, -.255, .28, -.2, .33, -.33); c.restore();
    wire(c, .011, -.216, -.05, -.32, .065); wire(c, .011, .264, -.33, .34, -.44);
    kit(c);
  }},
  keys: {name: "Keyboard mit Person", group: "people", ratio: .95, draw(c) {
    leg(c, -.05, .03, -.07, .25, -.08, .48, -1); leg(c, .05, .03, .07, .25, .08, .48, 1);
    torso(c); head(c, 0, -.425, 0, {hair: "tail"}); arm(c, -.1, -.29, -.2, -.14, -.16, -.005); arm(c, .1, -.29, .2, -.14, .16, -.005);
    cut(c, () => box(c, -.47, -.005, .94, .125, .02)); box(c, -.45, .01, .9, .095, .015);
    cut(c, () => { for (let key = 0; key < 17; key++) { c.beginPath(); c.rect(-.41 + key * .05, .012, .006, .045); c.fill(); } });
    wire(c, .018, -.3, .1, .27, .485); wire(c, .018, .3, .1, -.27, .485);
  }},
  person: {name: "Person", group: "people", ratio: .42, draw(c) {
    leg(c, -.042, .03, -.05, .25, -.055, .48, -1); leg(c, .042, .03, .05, .25, .055, .48, 1);
    torso(c); head(c, 0, -.43, 0, {hair: "short"}); arm(c, -.1, -.29, -.135, -.14, -.12, .02); arm(c, .1, -.29, .135, -.14, .12, .02);
  }},
  speech: {name: "Redner am Pult", group: "people", ratio: .62, draw(c) {
    torso(c, {hip: .1}); head(c, 0, -.43, 0, {hair: "short"}); arm(c, -.1, -.29, -.19, -.16, -.13, -.055); arm(c, .1, -.29, .2, -.2, .25, -.33);
    cut(c, () => box(c, -.24, -.065, .48, .6)); shape(c, p => { p.moveTo(-.22, -.05); p.lineTo(.22, -.05); p.lineTo(.2, .015); p.lineTo(-.2, .015); }); shape(c, p => { p.moveTo(-.16, .035); p.lineTo(.16, .035); p.lineTo(.135, .44); p.lineTo(-.135, .44); }); box(c, -.19, .445, .38, .045, .01);
    cut(c, () => { c.beginPath(); c.rect(-.012, .12, .024, .17); c.rect(-.055, .165, .11, .024); c.fill(); });
  }},
  dancer: {name: "Tänzerin", group: "people", ratio: .8, draw(c) {
    leg(c, -.03, .03, -.02, .25, -.03, .48, -1); limb(c, [.035, .03, .047], [.15, .15, .033], [.27, .24, .02], [.33, .235, .011]);
    torso(c, {lean: -.03, waist: .05, shoulder: .082}); head(c, -.045, -.43, -.15, {hair: "tail"}); arm(c, -.105, -.29, -.22, -.35, -.29, -.46); arm(c, .05, -.29, .17, -.33, .3, -.4);
  }},
  choir: {name: "Chor", group: "people", ratio: 1.35, draw(c) {
    for (const [x, y, s, hair] of [[-.36, .03, .92, "long"], [.36, .03, .92, "short"], [-.125, 0, 1, "short"], [.125, 0, 1, "long"]]) {
      c.save(); c.translate(x, y); c.scale(s / 1.35 * 1.05, s * .97); cut(c, () => { c.lineWidth = .03; c.lineJoin = "round"; }); 
      shape(c, p => { p.moveTo(-.03, -.35); p.bezierCurveTo(-.12, -.34, -.14, -.28, -.145, -.1); p.lineTo(-.165, .47); p.quadraticCurveTo(0, .5, .165, .47); p.lineTo(.145, -.1); p.bezierCurveTo(.14, -.28, .12, -.34, .03, -.35); });
      cut(c, () => { wire(c, .012, -.085, -.12, 0, -.09); wire(c, .012, .085, -.12, 0, -.09); shape(c, p => { p.moveTo(-.08, -.17); p.lineTo(0, -.15); p.lineTo(.08, -.17); p.lineTo(.08, -.1); p.lineTo(0, -.08); p.lineTo(-.08, -.1); }); });
      shape(c, p => { p.moveTo(-.07, -.158); p.lineTo(0, -.138); p.lineTo(.07, -.158); p.lineTo(.07, -.108); p.lineTo(0, -.09); p.lineTo(-.07, -.108); });
      head(c, 0, -.43, 0, {hair}); c.restore();
    }
  }},
  violin: {name: "Geigerin", group: "people", ratio: .6, draw(c) {
    leg(c, -.035, .03, -.045, .25, -.055, .48, -1); leg(c, .04, .03, .055, .25, .06, .48, 1); shape(c, p => { p.moveTo(-.06, -.06); p.lineTo(-.12, .27); p.quadraticCurveTo(0, .3, .12, .27); p.lineTo(.06, -.06); });
    torso(c, {waist: .05, shoulder: .085}); head(c, .005, -.425, .22, {hair: "tail"});
    above(c, () => { c.save(); c.translate(.1, -.33); c.rotate(-.12); shape(c, p => { p.moveTo(-.07, -.022); p.bezierCurveTo(-.09, 0, -.09, .012, -.07, .03); p.bezierCurveTo(-.04, .034, -.03, .018, -.01, .024); p.bezierCurveTo(.02, .034, .032, .012, .03, .004); p.bezierCurveTo(.032, -.006, .02, -.026, -.01, -.016); p.bezierCurveTo(-.03, -.01, -.04, -.026, -.07, -.022); }); box(c, .02, -.003, .14, .013, .004); c.restore(); });
    arm(c, .088, -.29, .175, -.21, .235, -.335); arm(c, -.088, -.29, -.2, -.23, -.14, -.345); above(c, () => wire(c, .009, -.2, -.285, .18, -.4), .006);
  }},
  dj: {name: "DJ", group: "people", ratio: 1.1, draw(c) {
    torso(c, {hip: .1}); head(c, .01, -.42, .1, {hair: "short"}); arm(c, -.1, -.29, -.2, -.13, -.17, .01); above(c, () => { arm(c, .1, -.29, .21, -.27, .085, -.4); limb(c, [.062, -.435, .02], [.062, -.395, .02]); });
    cut(c, () => box(c, -.48, -.01, .96, .55)); box(c, -.46, .005, .92, .05, .015); for (const x of [-.27, .27]) shape(c, p => p.ellipse(x, -.005, .11, .022, 0, 0, turn)); box(c, -.42, .075, .84, .405, .015);
    cut(c, () => { c.lineWidth = .012; c.beginPath(); c.moveTo(-.36, .28); for (let step = 0; step <= 24; step++) c.lineTo(-.36 + step * .03, .28 + Math.sin(step * 1.3) * .07 * Math.sin(step / 24 * Math.PI)); c.stroke(); });
  }},
  kit: {name: "Schlagzeug", group: "music", ratio: 1.12, draw: kit},
  piano: {name: "Flügel", group: "music", ratio: 1.4, draw(c) {
    shape(c, p => { p.moveTo(-.46, .02); p.lineTo(-.45, -.02); p.bezierCurveTo(-.2, -.06, .05, -.1, .16, -.46); p.lineTo(.2, -.47); p.bezierCurveTo(.3, -.2, .42, -.12, .46, .02); });
    cut(c, () => shape(c, p => { p.moveTo(-.36, -.012); p.bezierCurveTo(-.1, -.045, .1, -.12, .18, -.36); p.bezierCurveTo(.26, -.14, .36, -.09, .41, -.012); }));
    wire(c, .014, .1, 0, .2, -.42); box(c, -.47, 0, .94, .12, .02); box(c, -.49, .1, .14, .045, .01);
    for (const x of [-.4, .02, .38]) { shape(c, p => { p.moveTo(x - .03, .12); p.lineTo(x + .03, .12); p.lineTo(x + .014, .44); p.lineTo(x - .014, .44); }); dot(c, x, .465, .018, .025); }
    wire(c, .014, -.2, .12, -.2, .42); wire(c, .012, -.26, .43, -.14, .43);
  }},
  keyboard: {name: "Keyboard", group: "music", ratio: 1.5, draw(c) {
    box(c, -.48, -.42, .96, .2, .03); cut(c, () => { for (let key = 0; key < 22; key++) { c.beginPath(); c.rect(-.44 + key * .04, -.35, .006, .11); c.fill(); } c.beginPath(); c.rect(-.44, -.4, .3, .02); c.fill(); });
    wire(c, .03, -.33, -.22, .28, .46); wire(c, .03, .33, -.22, -.28, .46); wire(c, .03, -.36, .46, -.2, .46); wire(c, .03, .2, .46, .36, .46);
  }},
  micstand: {name: "Mikrofonstativ", group: "music", ratio: .4, draw(c) { wire(c, .02, 0, -.28, 0, .44); wire(c, .016, -.02, -.26, .13, -.42); microphone(c, .15, -.43, -2.25); wire(c, .016, 0, .4, -.16, .48); wire(c, .016, 0, .4, .16, .48); wire(c, .016, 0, .4, 0, .48); dot(c, 0, -.27, .022); }},
  amp: {name: "Verstärker", group: "music", ratio: 1.1, draw(c) { box(c, -.46, -.44, .92, .9, .05); cut(c, () => { box(c, -.4, -.24, .8, .62, .03); for (let knob = 0; knob < 6; knob++) dot(c, -.33 + knob * .13, -.34, .026, .028); }); c.globalAlpha = .55; box(c, -.4, -.24, .8, .62, .03); c.globalAlpha = 1; dot(c, 0, .07, .23, .25); cut(c, () => { c.lineWidth = .014; c.beginPath(); c.ellipse(0, .07, .15, .165, 0, 0, turn); c.stroke(); }); }},
  notes: {name: "Notenpult", group: "music", ratio: .6, draw(c) { c.save(); c.transform(1, 0, -.18, 1, -.05, 0); box(c, -.27, -.46, .54, .3, .015); cut(c, () => { for (let line = 0; line < 5; line++) { c.beginPath(); c.rect(-.2, -.41 + line * .045, .4, .008); c.fill(); } }); c.restore(); wire(c, .022, .0, -.17, .0, .42); wire(c, .018, 0, .36, -.19, .48); wire(c, .018, 0, .36, .19, .48); }},
  speaker: {name: "Lautsprecher", group: "gear", ratio: .62, draw(c) { speaker(c, [[-.28, .17], [.16, .34]]); }},
  subwoofer: {name: "Subwoofer", group: "gear", ratio: 1, draw(c) { speaker(c, [[0, .36]]); }},
  linearray: {name: "Line-Array", group: "gear", ratio: .75, draw(c) {
    c.save(); wire(c, .02, -.2, -.49, .2, -.49);
    for (let part = 0; part < 6; part++) { const y = -.45 + part * .152, slope = part * part * .004 - .05, w = .42 - part * .006; shape(c, p => { p.moveTo(-w + slope, y); p.lineTo(w + slope, y); p.lineTo(w - .03 + slope * 1.3, y + .135); p.lineTo(-w + .03 + slope * 1.3, y + .135); }); cut(c, () => { c.beginPath(); c.rect(-.09 + slope, y + .03, .18, .07); c.fill(); }); for (let line = 0; line < 4; line++) box(c, -.07 + slope + line * .04, y + .035, .012, .06); }
    c.restore();
  }},
  topstand: {name: "Lautsprecher auf Stativ", group: "gear", ratio: .42, draw(c) { box(c, -.32, -.49, .64, .5, .04); cut(c, () => { c.beginPath(); c.ellipse(0, -.15, .23, .23 * c.flat, 0, 0, turn); c.rect(-.14, -.43, .28, .08); c.fill(); }); dot(c, 0, -.15, .19, .19 * c.flat); wire(c, .035, 0, .01, 0, .36); wire(c, .025, 0, .25, -.34, .48); wire(c, .025, 0, .25, .34, .48); }},
  monitor: {name: "Monitorbox", group: "gear", ratio: 1.7, draw(c) { shape(c, p => { p.moveTo(-.46, .42); p.lineTo(-.37, -.4); p.lineTo(.37, -.4); p.lineTo(.46, .42); }); cut(c, () => { c.beginPath(); c.ellipse(-.1, .02, .17, .17 * c.flat, 0, 0, turn); c.rect(.13, -.16, .17, .34); c.fill(); }); dot(c, -.1, .02, .14, .14 * c.flat); }},
  screen: {name: "Leinwand", group: "gear", ratio: 1.6, draw(c) { c.globalAlpha = .28; box(c, -.47, -.45, .94, .74, .01); c.globalAlpha = 1; c.lineWidth = .02; c.beginPath(); c.roundRect(-.47, -.45, .94, .74, .01); c.stroke(); wire(c, .02, -.33, .29, -.33, .46); wire(c, .02, .33, .29, .33, .46); wire(c, .02, -.42, .47, -.24, .47); wire(c, .02, .24, .47, .42, .47); }},
  camera: {name: "Kamera", group: "gear", ratio: .7, draw(c) { box(c, -.2, -.45, .36, .2, .03); shape(c, p => { p.moveTo(.15, -.4); p.lineTo(.32, -.46); p.lineTo(.32, -.24); p.lineTo(.15, -.3); }); box(c, -.12, -.5, .16, .06, .02); box(c, -.09, -.26, .14, .06, .01); wire(c, .03, -.02, -.2, -.02, .2); wire(c, .026, -.02, -.1, -.27, .48); wire(c, .026, -.02, -.1, .23, .48); wire(c, .02, -.02, -.2, -.02, .48); }},
  desk: {name: "Rednerpult", group: "gear", ratio: .7, draw(c) { shape(c, p => { p.moveTo(-.42, -.36); p.lineTo(.42, -.36); p.lineTo(.37, -.24); p.lineTo(-.37, -.24); }); shape(c, p => { p.moveTo(-.3, -.21); p.lineTo(.3, -.21); p.lineTo(.25, .4); p.lineTo(-.25, .4); }); box(c, -.36, .4, .72, .07, .01); wire(c, .014, -.12, -.36, -.06, -.47); dot(c, -.05, -.475, .024, .02); cut(c, () => { c.beginPath(); c.rect(-.022, -.1, .044, .3); c.rect(-.1, -.02, .2, .04); c.fill(); }); }},
  cross: {name: "Kreuz", group: "room", ratio: .62, draw(c) { box(c, -.09, -.49, .18, .98, .01); box(c, -.46, -.22, .92, .115, .01); }},
  altar: {name: "Altar", group: "room", ratio: 1.6, draw(c) { box(c, -.47, -.18, .94, .09, .01); box(c, -.38, -.09, .76, .54, .01); shape(c, p => { p.moveTo(-.16, -.09); p.lineTo(.16, -.09); p.lineTo(.16, .2); p.lineTo(0, .28); p.lineTo(-.16, .2); }); cut(c, () => { c.lineWidth = .012; c.beginPath(); c.moveTo(-.17, -.08); c.lineTo(-.17, .2); c.lineTo(0, .29); c.lineTo(.17, .2); c.lineTo(.17, -.08); c.stroke(); c.beginPath(); c.rect(-.012, -.02, .024, .2); c.rect(-.045, .03, .09, .035); c.fill(); }); for (const x of [-.34, .34]) { box(c, x - .02, -.36, .04, .18, .008); shape(c, p => { p.moveTo(x, -.47); p.quadraticCurveTo(x + .03, -.39, x, -.37); p.quadraticCurveTo(x - .03, -.39, x, -.47); }); } }},
  table: {name: "Tisch", group: "room", ratio: 1.8, draw(c) { box(c, -.48, -.36, .96, .12, .02); for (const x of [-.4, .4]) shape(c, p => { p.moveTo(x - .035, -.24); p.lineTo(x + .035, -.24); p.lineTo(x + .02, .46); p.lineTo(x - .02, .46); }); }},
  chairs: {name: "Stuhlreihe", group: "room", ratio: 2.4, draw(c) { for (let seat = 0; seat < 5; seat++) { const x = -.4 + seat * .2; box(c, x - .075, -.44, .15, .42, .02); box(c, x - .085, .03, .17, .12, .015); wire(c, .012, x - .07, .15, x - .075, .47); wire(c, .012, x + .07, .15, x + .075, .47); } }},
  plant: {name: "Pflanze", group: "room", ratio: .75, draw(c) { for (const [angle, long] of [[-1.15, .38], [-.7, .5], [-.3, .58], [.1, .62], [.45, .56], [.85, .48], [1.2, .36]]) { c.save(); c.translate(0, .16); c.rotate(angle); shape(c, p => { p.moveTo(0, 0); p.bezierCurveTo(-.09, -long * .4, -.06, -long * .8, 0, -long); p.bezierCurveTo(.06, -long * .8, .09, -long * .4, 0, 0); }); c.restore(); } shape(c, p => { p.moveTo(-.19, .15); p.lineTo(.19, .15); p.lineTo(.14, .48); p.lineTo(-.14, .48); }); }},
  tree: {name: "Weihnachtsbaum", group: "room", ratio: .7, draw(c) {
    box(c, -.05, .36, .1, .12, .01); for (const [top, bottom, w] of [[-.4, -.08, .22], [-.24, .15, .32], [-.05, .38, .44]]) shape(c, p => { p.moveTo(0, top); p.quadraticCurveTo(w * .35, (top + bottom) / 2 + .03, w, bottom); p.quadraticCurveTo(w * .5, bottom + .035, 0, bottom); p.quadraticCurveTo(-w * .5, bottom + .035, -w, bottom); p.quadraticCurveTo(-w * .35, (top + bottom) / 2 + .03, 0, top); });
    c.save(); c.translate(0, -.42); shape(c, p => { for (let tip = 0; tip < 10; tip++) { const r = tip % 2 ? .028 : .07, a = tip * Math.PI / 5 - Math.PI / 2; p[tip ? "lineTo" : "moveTo"](Math.cos(a) * r * 1.2, Math.sin(a) * r); } }); c.restore();
    cut(c, () => { for (const [x, y] of [[-.08, -.13], [.09, -.03], [-.14, .07], [.03, .12], [.2, .2], [-.24, .27], [-.04, .27], [.14, .32]]) dot(c, x, y, .024, .017); });
  }},
  // Seen from the front these would only be a line.
  carpet: {ratio: 6, draw(c) { const lay = (w, h, lift) => shape(c, p => { p.moveTo(-.4 * w, -.5 * h + lift); p.lineTo(.4 * w, -.5 * h + lift); p.lineTo(.5 * w, .5 * h + lift); p.lineTo(-.5 * w, .5 * h + lift); }); c.globalAlpha = .6; lay(1, .98, 0); cut(c, () => { c.globalAlpha = 1; lay(.92, .76, 0); }); c.globalAlpha = .85; lay(.9, .68, 0); c.globalAlpha = 1; }},
  cable: {ratio: 6, draw(c) { shape(c, p => { p.moveTo(-.46, -.42); p.lineTo(.46, -.42); p.lineTo(.5, .48); p.lineTo(-.5, .48); }); cut(c, () => { for (let at = -6; at <= 6; at++) box(c, at * .072 - .012, -.14, .024, .34); }); }},
  curtain: {name: "Vorhang", group: "room", ratio: 1.3, draw(c) { box(c, -.49, -.49, .98, .06, .01); for (const side of [-1, 1]) for (let fold = 0; fold < 5; fold++) { const x = side * (.46 - fold * .07); c.globalAlpha = fold % 2 ? .6 : .9; shape(c, p => { p.moveTo(x - .035, -.43); p.lineTo(x + .035, -.43); p.bezierCurveTo(x + .035 + side * .02 * fold, 0, x + .035 + side * .03 * fold, .2, x + .035 + side * .012 * fold, .48); p.lineTo(x - .035 + side * .012 * fold, .48); p.bezierCurveTo(x - .035 + side * .03 * fold, .2, x - .035 + side * .02 * fold, 0, x - .035, -.43); }); } c.globalAlpha = 1; }}
};
/** Everything that can stand on the stage. The first ones have a drawing of their own, the others are drawn from their body. */
export const figures = Object.freeze(Object.fromEntries(Object.entries(models).map(([key, {name, group, words}]) => {
  const own = drawings[key], [w, h] = modelSizes[key];
  return [key, Object.freeze({name, group, words, ratio: own?.ratio ?? w / h, tall: own && !own.name ? w / own.ratio : h, lying: Boolean(own && !own.name), ...(own ? {draw: own.draw} : {})})];
})));
const light = hex => { const [red, green, blue] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255); return red * .3 + green * .59 + blue * .11; };
let sheet = null;
/** Front view of a body: bright parts strong, dark ones weaker, with a thin gap between them. One unit is one pixel. */
function drawModel(context, key, w, h) {
  const [wide, high] = modelSizes[key], sx = w / wide, sy = h / high, gap = Math.max(.7, Math.min(w, h) * .012), {width, height} = context.canvas;
  sheet ??= document.createElement("canvas");
  // Every part is drawn in full on a sheet of its own first, so that its pieces leave no seams.
  for (const {tone, polygons} of outlines(key)) {
    sheet.width = width; sheet.height = height;
    const part = sheet.getContext("2d"), stamp = (mode, alpha) => { context.save(); context.setTransform(1, 0, 0, 1, 0, 0); context.globalCompositeOperation = mode; context.globalAlpha = alpha; context.drawImage(sheet, 0, 0); context.restore(); };
    part.translate(width / 2, height / 2); part.fillStyle = part.strokeStyle = "#fff"; part.lineJoin = "round";
    const paint = line => { part.lineWidth = line; for (const polygon of polygons) { part.beginPath(); polygon.forEach(([x, y], index) => part[index ? "lineTo" : "moveTo"](x * sx, h / 2 - y * sy)); part.closePath(); part.fill(); part.stroke(); } };
    // Faces get no line around them.
    const bare = models[key].group === "people" && ["skin", "hair", "blond", "silver"].includes(tone);
    paint(bare ? .6 : gap * 2 + .6); stamp("destination-out", 1);
    part.save(); part.setTransform(1, 0, 0, 1, 0, 0); part.clearRect(0, 0, width, height); part.restore();
    paint(.6); stamp("source-over", glowing.has(tone) ? 1 : .55 + .45 * light(tones[tone] ?? "#888888") ** .7);
  }
}
const people = new Set(Object.keys(figures).filter(key => figures[key].group === "people"));

const cache = new Map();
/** Silhouette as a picture (white), made once per size. */
export function figure(name, width, height) {
  const w = Math.max(8, Math.round(width)), h = Math.max(8, Math.round(height)), key = `${name}|${w}|${h}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d"), entry = figures[name] ?? figures.person;
  canvas.width = w; canvas.height = h;
  context.translate(w / 2, h / 2);
  // People keep their shape: the smaller side decides. Their drawings use the height as unit in both directions.
  if (!entry.draw) {
    const real = people.has(name) ? Math.min(w / entry.ratio, h) : 0;
    context.fillStyle = context.strokeStyle = "#fff"; context.lineJoin = "round";
    drawModel(context, name, (real ? real * entry.ratio : w) * .985, (real || h) * .985);
    if (cache.size > 400) cache.clear();
    cache.set(key, canvas);
    return canvas;
  }
  if (people.has(name) || !figures[name]) { const side = Math.min(w / entry.ratio, h) * .965; context.translate(0, h * .017); context.scale(["drums", "choir", "dj", "keys"].includes(name) ? side * entry.ratio : side, side); } else context.scale(w, h);
  // Circles stay round in boxes that are not square.
  context.flat = w / h;
  context.fillStyle = context.strokeStyle = "#fff";
  context.lineCap = context.lineJoin = "round";
  entry.draw(context);
  if (cache.size > 400) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

/** Truss between two points: two tubes with the zigzag between them and a plate at both ends. */
export function truss(context, points, thick) {
  const half = thick / 2;
  context.lineCap = "round";
  const line = [];
  for (let index = 1; index < points.length; index++) {
    const [ax, ay] = points[index - 1], [bx, by] = points[index], long = Math.hypot(bx - ax, by - ay);
    if (long < .01) continue;
    const nx = -(by - ay) / long, ny = (bx - ax) / long;
    if (!line.length) line.push([ax, ay, nx, ny]);
    line.push([bx, by, nx, ny]);
  }
  if (line.length < 2) return;
  // Corners share the direction of both parts, so the tubes meet.
  for (let index = 1; index < line.length - 1; index++) { const [, , nx, ny] = line[index], next = line[index + 1], x = nx + next[2], y = ny + next[3], long = Math.hypot(x, y) || 1; line[index] = [line[index][0], line[index][1], x / long, y / long]; }
  // A soft field between the tubes gives the truss a body.
  const alpha = context.globalAlpha;
  context.globalAlpha = alpha * .16;
  context.beginPath();
  line.forEach(([x, y, nx, ny], index) => context[index ? "lineTo" : "moveTo"](x + nx * half, y + ny * half));
  [...line].reverse().forEach(([x, y, nx, ny]) => context.lineTo(x - nx * half, y - ny * half));
  context.fillStyle = context.strokeStyle; context.fill();
  context.globalAlpha = alpha;
  // Zigzag: evenly spread over the whole length, no matter how many parts the line has.
  const lengths = [0];
  for (let index = 1; index < line.length; index++) lengths.push(lengths[index - 1] + Math.hypot(line[index][0] - line[index - 1][0], line[index][1] - line[index - 1][1]));
  const total = lengths.at(-1), count = Math.max(2, Math.round(total / thick / 2) * 2);
  context.lineWidth = Math.max(.7, thick * .1);
  context.beginPath();
  for (let step = 0, part = 1; step <= count; step++) {
    const at = total * step / count;
    while (part < line.length - 1 && lengths[part] < at) part++;
    const share = (at - lengths[part - 1]) / Math.max(.001, lengths[part] - lengths[part - 1]), [ax, ay, anx, any] = line[part - 1], [bx, by, bnx, bny] = line[part], side = step % 2 ? 1 : -1;
    context[step ? "lineTo" : "moveTo"](ax + (bx - ax) * share + (anx + (bnx - anx) * share) * half * side, ay + (by - ay) * share + (any + (bny - any) * share) * half * side);
  }
  context.stroke();
  context.lineWidth = Math.max(1, thick * .17);
  for (const side of [-1, 1]) { context.beginPath(); line.forEach(([x, y, nx, ny], index) => context[index ? "lineTo" : "moveTo"](x + nx * half * side, y + ny * half * side)); context.stroke(); }
  for (const [x, y, nx, ny] of [line[0], line.at(-1)]) { context.beginPath(); context.moveTo(x + nx * half, y + ny * half); context.lineTo(x - nx * half, y - ny * half); context.stroke(); }
}
