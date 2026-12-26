// Greeting and a quiet animation for the start page, by the calendar: snow at Christmas, fireworks at New Year,
// blossoms in spring, fireflies in summer and leaves in autumn. Only decoration: it stops as soon as the page is left.

const key = "pgb-light-start-season";
export const seasonNames = Object.freeze({auto: "Passend zur Jahreszeit", snow: "Schnee", blossoms: "Blüten", fireflies: "Sommerabend", leaves: "Herbstlaub", fireworks: "Feuerwerk", off: "Aus"});
export function seasonMode() {
  try { const stored = localStorage.getItem(key); return Object.hasOwn(seasonNames, stored ?? "") ? stored : "auto"; } catch { return "auto"; }
}
export function setSeasonMode(value) { try { localStorage.setItem(key, value); } catch { /* Only for this window. */ } }

/** Easter Sunday of a year [month, day] (Gregorian calendar). */
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return [Math.floor(n / 31), n % 31 + 1];
}
/** Days since Easter Sunday of the same year. */
function fromEaster(date) {
  const [month, day] = easter(date.getFullYear());
  return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), month - 1, day)) / 864e5);
}

/** Animation for a day. */
export function seasonOf(date) {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  if (day === 1231 || day === 101) return "fireworks";
  if (day >= 1201 || day <= 228 || day === 229) return "snow";
  if (day <= 531) return "blossoms";
  if (day <= 831) return "fireflies";
  return "leaves";
}
/** Lights along the window from the beginning of December to Epiphany. */
export const isChristmas = date => { const day = (date.getMonth() + 1) * 100 + date.getDate(); return day >= 1201 || day <= 106; };

/** First name for the greeting; "" when only an e-mail address or a broken name is known. */
export function firstName(name) {
  const [first = ""] = String(name ?? "").trim().split(/\s+/);
  return /[@\d\ufffd_]/.test(first) || first.length < 2 ? "" : first;
}
/** [greeting, first name]: by the time of day, on some days by the calendar. */
export function greeting(date, name) {
  const day = (date.getMonth() + 1) * 100 + date.getDate(), hour = date.getHours(), since = fromEaster(date);
  const text = day >= 1224 && day <= 1226 ? "Frohe Weihnachten" : day === 1231 ? "Guten Rutsch" : day === 101 ? "Frohes neues Jahr" : since === 0 || since === 1 ? "Frohe Ostern" : since === 49 || since === 50 ? "Frohe Pfingsten"
    : hour < 5 ? "Gute Nacht" : hour < 11 ? "Guten Morgen" : hour < 18 ? "Hallo" : "Guten Abend";
  return [text, firstName(name)];
}

const between = (low, high) => low + Math.random() * (high - low);
const pick = list => list[Math.floor(Math.random() * list.length)];

/** Things that fall or float: how many, a new one, and how one is drawn. Sizes in points of the page. */
const kinds = {
  snow: {share: 5200, most: 300,
    make: (w, h, first) => { const depth = Math.random(); return {x: between(-20, w), y: first ? between(0, h) : -10, size: 1 + depth * 3.2, fall: 14 + depth * 34, sway: between(6, 22), turn: between(.2, .7), at: between(0, 9), alpha: .35 + depth * .6}; },
    move(item, dt, time, w, h) { item.y += item.fall * dt; item.x += Math.sin(time * item.turn + item.at) * item.sway * dt + 5 * dt; return item.y < h + 10; },
    draw(c, item) { c.globalAlpha = item.alpha; c.fillStyle = "#fff"; c.beginPath(); c.arc(item.x, item.y, item.size, 0, 7); c.fill(); }},
  blossoms: {share: 17000, most: 90, colors: ["#ffc4d6", "#ffd9e4", "#ff9fbe", "#fff0f4"],
    make: (w, h, first) => ({x: between(-40, w), y: first ? between(0, h) : -12, size: between(4, 8), fall: between(16, 34), sway: between(14, 34), turn: between(.4, .9), at: between(0, 9), spin: between(-1, 1), alpha: between(.55, .95), color: pick(kinds.blossoms.colors)}),
    move(item, dt, time, w, h) { item.y += item.fall * dt; item.x += Math.sin(time * item.turn + item.at) * item.sway * dt + 12 * dt; return item.y < h + 12; },
    draw(c, item, time) { c.globalAlpha = item.alpha; c.fillStyle = item.color; c.save(); c.translate(item.x, item.y); c.rotate(item.at + time * item.spin); c.scale(1, .45 + .4 * Math.abs(Math.sin(time * item.turn + item.at))); c.beginPath(); c.moveTo(0, -item.size); c.bezierCurveTo(item.size, -item.size * .6, item.size * .8, item.size * .8, 0, item.size); c.bezierCurveTo(-item.size * .8, item.size * .8, -item.size, -item.size * .6, 0, -item.size); c.fill(); c.restore(); }},
  leaves: {share: 21000, most: 75, colors: ["#d9772b", "#c4501f", "#e2a73a", "#a8431f", "#b98a2e"],
    make: (w, h, first) => ({x: between(-60, w), y: first ? between(0, h) : -16, size: between(6, 12), fall: between(22, 46), sway: between(26, 60), turn: between(.5, 1.1), at: between(0, 9), spin: between(-1.4, 1.4), alpha: between(.6, .95), color: pick(kinds.leaves.colors)}),
    move(item, dt, time, w, h) { item.y += item.fall * dt; item.x += Math.sin(time * item.turn + item.at) * item.sway * dt + 14 * dt; return item.y < h + 16; },
    draw(c, item, time) { const s = item.size; c.globalAlpha = item.alpha; c.fillStyle = item.color; c.strokeStyle = "#0003"; c.lineWidth = .8; c.save(); c.translate(item.x, item.y); c.rotate(item.at + Math.sin(time * item.turn) * item.spin); c.scale(1, .5 + .45 * Math.abs(Math.cos(time * item.turn + item.at))); c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * .9, -s * .2, 0, s); c.quadraticCurveTo(-s * .9, -s * .2, 0, -s); c.fill(); c.beginPath(); c.moveTo(0, -s * .8); c.lineTo(0, s * 1.35); c.stroke(); c.restore(); }},
  fireflies: {share: 24000, most: 64,
    make: (w, h) => ({x: between(0, w), y: between(h * .2, h), size: between(1.4, 2.8), way: between(0, 6.28), turn: between(.15, .5), at: between(0, 9), speed: between(8, 20), alpha: 1}),
    move(item, dt, time, w, h) { item.way += Math.sin(time * item.turn + item.at) * dt; item.x += Math.cos(item.way) * item.speed * dt; item.y += Math.sin(item.way) * item.speed * dt; if (item.x < -20) item.x = w + 20; if (item.x > w + 20) item.x = -20; if (item.y < h * .1) item.way = 1.57; if (item.y > h + 20) item.way = -1.57; return true; },
    draw(c, item, time) { const glow = Math.max(0, Math.sin(time * (item.turn + .5) + item.at)) ** 2; if (glow < .02) return; const shade = c.createRadialGradient(item.x, item.y, 0, item.x, item.y, item.size * 6); shade.addColorStop(0, "#fff3a8"); shade.addColorStop(.18, "#ffe25ab0"); shade.addColorStop(1, "#ffd84000"); c.globalAlpha = glow; c.fillStyle = shade; c.beginPath(); c.arc(item.x, item.y, item.size * 6, 0, 7); c.fill(); }},
  fireworks: {share: Infinity, most: 0}
};

/** Animation behind the project browser. Runs only while the page is visible, never against "Bewegung reduzieren". */
export function createSeason({page, panel}) {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion:reduce)");
  canvas.className = "pgb-season";
  canvas.setAttribute("aria-hidden", "true");
  page.prepend(canvas);
  let shown = false, kind = "off", items = [], sparks = [], frame = 0, last = 0, next = 0, width = 0, height = 0, cap = null;

  const lights = ["#ff5a4a", "#ffc23a", "#4ad86a", "#4aa8ff", "#ff7ad0"];
  function measure() {
    const box = page.getBoundingClientRect();
    width = Math.round(box.width); height = Math.round(box.height);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const edge = panel.getBoundingClientRect();
    cap = {x: edge.left - box.left, y: edge.top - box.top, w: edge.width};
  }
  function burst() {
    // Beside the window, where they can be seen.
    const side = cap && cap.x > 90 ? cap.x : width * .2, x = Math.random() < .5 ? between(side * .1, side * 1.02) : between(width - side * 1.02, width - side * .1), y = between(height * .1, height * .6), hue = Math.random() * 360, count = 64;
    for (let index = 0; index < count; index++) { const way = index / count * Math.PI * 2, speed = between(60, 210); sparks.push({x, y, vx: Math.cos(way) * speed, vy: Math.sin(way) * speed, life: between(1.1, 1.9), age: 0, hue: hue + between(-18, 18)}); }
  }
  /** Snow that has settled on the window, and a string of lights below it at Christmas. */
  function settle(time) {
    if (!cap || kind !== "snow" || cap.w < 300) return;
    context.globalAlpha = .92; context.fillStyle = "#fff";
    context.beginPath(); context.moveTo(cap.x + 6, cap.y + 2);
    for (let at = 0; at <= 1.0001; at += 1 / 48) { const lift = 4 + 2.6 * Math.sin(at * 17) + 1.8 * Math.sin(at * 41 + 1); context.lineTo(cap.x + 6 + (cap.w - 12) * at, cap.y - Math.max(1.5, lift * Math.min(1, at * 14, (1 - at) * 14))); }
    context.lineTo(cap.x + cap.w - 6, cap.y + 2); context.fill();
  }
  function string(time) {
    const count = Math.max(8, Math.round(width / 74)), y = 6;
    context.globalAlpha = .55; context.strokeStyle = "#1d3a26"; context.lineWidth = 1.5; context.beginPath(); context.moveTo(0, y);
    for (let index = 0; index < count; index++) { const from = index * width / count, to = (index + 1) * width / count; context.quadraticCurveTo((from + to) / 2, y + 26, to, y); }
    context.stroke();
    for (let index = 0; index < count * 2; index++) {
      const share = (index + .5) / (count * 2) * count % 1, x = (index + .5) * width / (count * 2), hang = y + 26 * 2 * share * (1 - share) + 4, color = lights[index % lights.length], glow = .55 + .45 * Math.sin(time * 1.4 + index * 1.9);
      const shade = context.createRadialGradient(x, hang, 0, x, hang, 15); shade.addColorStop(0, color); shade.addColorStop(1, color + "00");
      context.globalAlpha = glow * .6; context.fillStyle = shade; context.beginPath(); context.arc(x, hang, 15, 0, 7); context.fill();
      context.globalAlpha = .45 + glow * .55; context.fillStyle = color; context.beginPath(); context.ellipse(x, hang + 1, 2.7, 4, 0, 0, 7); context.fill();
    }
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    // 30 pictures a second are enough and leave the time to the light.
    if (now - last < 30) return;
    const dt = Math.min(.1, (now - last) / 1000), time = now / 1000, set = kinds[kind];
    last = now;
    context.globalAlpha = 1; context.clearRect(0, 0, width, height);
    items = items.filter(item => set.move(item, dt, time, width, height));
    const wanted = Math.min(set.most, Math.round(width * height / set.share));
    while (items.length < wanted) items.push(set.make(width, height, false));
    for (const item of items) set.draw(context, item, time);
    if (kind === "fireworks") {
      if (now > next) { burst(); next = now + between(280, 1000); }
      sparks = sparks.filter(item => (item.age += dt) < item.life);
      for (const item of sparks) { item.vy += 46 * dt; item.vx *= 1 - .9 * dt; item.vy *= 1 - .5 * dt; item.x += item.vx * dt; item.y += item.vy * dt; context.globalAlpha = (1 - item.age / item.life) ** 1.4; context.fillStyle = `hsl(${item.hue} 95% 66%)`; context.beginPath(); context.arc(item.x, item.y, 2.1, 0, 7); context.fill(); }
    }
    settle(time);
    if (kind === "snow" && isChristmas(new Date())) string(time);
    context.globalAlpha = 1;
  }
  function refresh() {
    const mode = seasonMode(), wanted = mode === "auto" ? seasonOf(new Date()) : mode;
    cancelAnimationFrame(frame); frame = 0;
    page.dataset.time = wanted;
    if (wanted !== kind) { kind = wanted; items = []; sparks = []; }
    canvas.hidden = wanted === "off" || calm.matches;
    if (!shown || canvas.hidden || document.hidden) return;
    measure();
    if (!items.length) items = Array.from({length: Math.min(kinds[kind].most, Math.round(width * height / kinds[kind].share))}, () => kinds[kind].make(width, height, true));
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => { if (shown) measure(); }).observe(page);
  document.addEventListener("visibilitychange", refresh);
  calm.addEventListener("change", refresh);
  return {refresh, show(on) { if (on === shown) return; shown = on; refresh(); }, get kind() { return kind; }, get running() { return frame !== 0; }};
}
