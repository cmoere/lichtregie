/* Own silhouettes for the preview: people and instruments drawn from simple limbs. Everything fits into
   a box from -.5 to .5; the caller scales it to the size on the stage. */

const limb = (context, width, ...points) => {
  context.beginPath();
  context.moveTo(points[0], points[1]);
  if (points.length === 6) context.quadraticCurveTo(points[2], points[3], points[4], points[5]);
  else for (let index = 2; index < points.length; index += 2) context.lineTo(points[index], points[index + 1]);
  context.lineWidth = width;
  context.stroke();
};
const dot = (context, x, y, r, ry = r, turn = 0) => { context.beginPath(); context.ellipse(x, y, r, ry, turn, 0, Math.PI * 2); context.fill(); };
const box = (context, x, y, w, h, r = 0) => { context.beginPath(); context.roundRect(x, y, w, h, r); context.fill(); };
const torso = context => { context.beginPath(); context.moveTo(-.1, -.27); context.quadraticCurveTo(0, -.31, .1, -.27); context.lineTo(.075, .06); context.lineTo(-.075, .06); context.closePath(); context.fill(); };

const drawings = {
  singer(context) {
    dot(context, .01, -.4, .062, .075);
    torso(context);
    limb(context, .085, -.035, .04, -.06, .24, -.09, .46); limb(context, .085, .04, .04, .09, .24, .11, .46);
    limb(context, .055, -.09, -.23, -.2, -.1, -.14, .05); limb(context, .055, .09, -.24, .24, -.2, .1, -.33);
    limb(context, .035, .1, -.35, .065, -.385);
    limb(context, .045, -.09, .47, -.14, .48); limb(context, .045, .11, .47, .16, .48);
  },
  guitar(context) {
    dot(context, -.02, -.4, .062, .075);
    torso(context);
    limb(context, .085, -.04, .04, -.1, .24, -.15, .46); limb(context, .085, .04, .04, .1, .24, .13, .46);
    // Body and neck of the instrument, the hands on it.
    dot(context, -.07, -.04, .105, .085, -.4); dot(context, .035, -.085, .075, .065, -.4);
    limb(context, .032, .05, -.09, .36, -.25); limb(context, .055, .35, -.245, .4, -.27);
    limb(context, .055, -.1, -.24, -.24, -.12, -.09, -.05); limb(context, .055, .09, -.25, .2, -.1, .25, -.19);
    limb(context, .045, -.15, .47, -.2, .48); limb(context, .045, .13, .47, .18, .48);
  },
  drums(context) {
    dot(context, 0, -.33, .055, .07); limb(context, .15, 0, -.2, 0, 0);
    limb(context, .045, -.07, -.2, -.2, -.13, -.13, -.05); limb(context, .045, .07, -.2, .2, -.13, .13, -.05);
    dot(context, 0, .24, .2, .22);
    box(context, -.24, -.04, .19, .13, .03); box(context, .05, -.04, .19, .13, .03);
    box(context, -.46, .12, .2, .2, .03); box(context, .27, .1, .2, .24, .03);
    dot(context, -.36, -.17, .13, .02, -.12); dot(context, .36, -.2, .13, .02, .12);
    limb(context, .016, -.36, -.17, -.38, .44); limb(context, .016, .36, -.2, .39, .44);
  },
  keys(context) {
    dot(context, 0, -.4, .06, .072); torso(context);
    box(context, -.46, .03, .92, .1, .02);
    limb(context, .05, -.09, -.23, -.2, -.08, -.2, .03); limb(context, .05, .09, -.23, .2, -.08, .2, .03);
    limb(context, .03, -.3, .12, .3, .47); limb(context, .03, .3, .12, -.3, .47);
  },
  desk(context) { box(context, -.42, -.28, .84, .1, .03); box(context, -.3, -.2, .6, .68, .03); },
  speaker(context) {
    context.beginPath(); context.roundRect(-.44, -.5, .88, 1, .07); context.fill();
    context.globalCompositeOperation = "destination-out";
    for (const [y, r] of [[-.29, .13], [.13, .3]]) { context.beginPath(); context.ellipse(0, y, r, r * .62, 0, 0, Math.PI * 2); context.fill(); }
    context.globalCompositeOperation = "source-over";
    dot(context, 0, -.29, .07, .045); dot(context, 0, .13, .19, .12);
  }
};

const cache = new Map();
/** Silhouette as a picture (white), made once per size. */
export function figure(name, width, height) {
  const w = Math.max(8, Math.round(width)), h = Math.max(8, Math.round(height)), key = `${name}|${w}|${h}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  canvas.width = w; canvas.height = h;
  context.translate(w / 2, h / 2);
  // People keep their shape: the smaller side decides.
  if (name === "singer" || name === "guitar") { const side = Math.min(w / .82, h); context.scale(side, side); } else context.scale(w, h);
  context.fillStyle = context.strokeStyle = "#fff";
  context.lineCap = context.lineJoin = "round";
  (drawings[name] ?? drawings.singer)(context);
  if (cache.size > 60) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

/** Truss between two points: two tubes with the zigzag between them. */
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
  context.lineWidth = Math.max(1, thick * .2);
  for (const side of [-1, 1]) { context.beginPath(); line.forEach(([x, y, nx, ny], index) => context[index ? "lineTo" : "moveTo"](x + nx * half * side, y + ny * half * side)); context.stroke(); }
  context.lineWidth = Math.max(.7, thick * .11);
  context.beginPath();
  let side = 1, first = true;
  for (let index = 1; index < line.length; index++) {
    const [ax, ay, anx, any] = line[index - 1], [bx, by, bnx, bny] = line[index], long = Math.hypot(bx - ax, by - ay), parts = Math.max(1, Math.round(long / (thick * .95)));
    for (let part = index === 1 ? 0 : 1; part <= parts; part++) {
      const share = part / parts, x = ax + (bx - ax) * share, y = ay + (by - ay) * share, nx = anx + (bnx - anx) * share, ny = any + (bny - any) * share;
      context[first ? "moveTo" : "lineTo"](x + nx * half * side, y + ny * half * side);
      first = false; side = -side;
    }
  }
  context.stroke();
}
