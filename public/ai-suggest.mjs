// What the AI helper offers at the beginning: sentences with names of the open project, others every time. Each of them
// is understood without the language model, or the manual has a section for it.
const any = (list, random) => list[Math.floor(random() * list.length)];

/** All sentences that fit the project: [{kind, text}]. */
export function suggestionPool(facts, language = "de", random = Math.random) {
  const en = language === "en", say = (de, english) => en ? english : de, q = name => say(`„${name}“`, `“${name}”`);
  const lamps = facts.fixtures.filter(({lamp}) => lamp), heads = lamps.filter(({type}) => /^moving-head|^scanner/.test(type)), pars = lamps.filter(({type}) => type === "led-par"), colored = lamps.filter(({type}) => /par|wash|bar|rgb/.test(type));
  // A name that is a normal word in between ("Predigt", "Lied 1 – Refrain"), not "15 %" and nothing endless.
  const dims = cue => cue.parts.some(part => part.presets.some(preset => Object.values(preset.fixtures ?? {}).some(entry => (entry.features ?? []).includes("Intensity"))));
  const cues = facts.cues.filter(({name}) => /\p{L}{4}/u.test(name) && name.length <= 26 && !/["„“”]/.test(name)), lamp = () => any(lamps, random).name, cue = () => q(any(cues, random).name);
  const universe = () => any(facts.universes.filter(({id}) => lamps.some(fixture => fixture.universe === id)), random)?.id ?? 1, trusses = facts.overlays.filter(({kind}) => kind === "truss" || kind === "pipe");
  const pool = [], add = (kind, ...pairs) => { for (const [de, english] of pairs) pool.push({kind, text: say(de, english)}); };
  if (lamps.length) {
    const id = universe(), shown = lamp(), asked = lamp();
    add("question", [`Welche Geräte hängen an Universum ${id}?`, `Which fixtures are in universe ${id}?`], [`Wo ist ${shown}?`, `Where is ${shown}?`], [`Welche Adresse hat ${asked}?`, `Which address has ${asked}?`],
      ["Wo ist noch Platz für 8 Kanäle?", "Where is there room for 8 channels?"], ["Welche Geräte haben noch keine Adresse?", "Which fixtures have no address?"], ["Was ist gerade an?", "What is on right now?"],
      ["Welche Kabel brauche ich?", "Which cables do I need?"], ["Was ist alles im Projekt?", "What does the project have?"], ["Welche Gruppen gibt es?", "Which groups are there?"]);
    if (pars.length > 1) add("question", ["Wie viele PARs habe ich?", "How many PARs do I have?"]);
    if (heads.length > 1) add("question", ["Wie viele Moving Heads habe ich?", "How many moving heads do I have?"]);
    const [dark, flicker, wrong, stays] = [lamp(), lamp(), colored.length ? any(colored, random).name : null, lamp()];
    add("fault", [`${dark} leuchtet nicht`, `${dark} does not light up`], [`${flicker} flackert`, `${flicker} flickers`], [`${stays} geht nicht aus`, `${stays} does not go off`]);
    if (wrong) add("fault", [`${wrong} hat die falsche Farbe`, `${wrong} has the wrong colour`]);
    if (heads.length) { const head = any(heads, random).name; add("fault", [`${head} bewegt sich nicht`, `${head} does not move`]); }
    add("names", ["Namen aufräumen", "Tidy up names"], ["Projekt prüfen", "Check my project"]);
  }
  if (cues.length) {
    const where = cue(), light = cues.filter(dims), lit = () => q(any(light.length ? light : cues, random).name), [warm, dark, blue, slow] = [lit(), lit(), lit(), lit()];
    add("look", [`Mach ${warm} etwas wärmer`, `Make ${warm} a little warmer`], [`Mach ${dark} dunkler`, `Make ${dark} darker`], [`Mach ${blue} blauer`, `Make ${blue} bluer`], [`Setz ${slow} auf 50 %`, `Set ${slow} to 50 %`]);
    add("question", [`Wo ist ${where}?`, `Where is ${where}?`], ["Welche Cues gibt es?", "Which cues are there?"]);
  }
  if (pars.length > 1) add("group", ["Alle PARs in die Gruppe Farbe", "All PARs into the group Colour"]);
  if (heads.length > 1) add("group", ["Alle Moving Heads in die Gruppe Bewegung", "All moving heads into the group Movement"]);
  if (pars.length > 1 && trusses.length) { const count = Math.min(6, pars.length); add("place", [`Stell ${count} PARs auf die Fronttraverse`, `Put ${count} PARs on the front truss`], [`Verteile ${count} PARs auf der hinteren Traverse`, `Spread ${count} PARs on the rear truss`]); }
  add("stage", ["Band links, Kanzel rechts, 40 Stühle", "Band on the left, pulpit on the right, 40 chairs"], ["Klavier hinten links und zwei Notenständer vorne", "Piano at the back left and two music stands at the front"], ["Schlagzeug hinten in der Mitte, drei Sänger vorne", "Drums at the back in the middle, three singers at the front"],
    ["Altar in der Mitte, zwei Pflanzen rechts", "Altar in the middle, two plants on the right"], ["Rednerpult vorne links und eine Leinwand hinten", "Lectern at the front left and a screen at the back"], ["60 Stühle im Saal", "60 chairs in the hall"]);
  if (colored.length > 1) add("effect", ["Langsame blaue Welle von links nach rechts", "Slow blue wave from left to right"], ["Schnelles Lauflicht in Rot und Grün", "Fast chase in red and green"], ["Langsamer Regenbogen", "Slow rainbow"], ["Flackern wie Feuer", "Flicker like fire"], ["Sanftes Atmen in Lila", "Gentle breathing in purple"]);
  if (heads.length > 1) add("effect", ["Alle Moving Heads kreisen langsam", "All moving heads circle slowly"]);
  add("manual", ["Wie sperre ich PGB Light?", "How do I lock PGB Light?"], ["Wie drucke ich den Kabelplan?", "How do I print the cable plan?"], ["Wie richte ich das Stream Deck ein?", "How do I set up the Stream Deck?"], ["Wie lege ich eine Live-Seite an?", "How do I create a Live page?"], ["Wie nehme ich mit dem Handy ein Foto auf?", "How do I take a photo with the phone?"]);
  return pool;
}

/** count sentences of different kinds, none that was offered the last times (seen: Set, is kept up to date). */
export function suggestions(facts, {language = "de", count = 6, seen = new Set(), random = Math.random} = {}) {
  const pool = suggestionPool(facts, language, random), mixed = list => list.map(item => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  const kinds = mixed([...new Set(pool.map(({kind}) => kind))]), chosen = [];
  // The names in a sentence change; what it asks for decides whether it is new.
  const pattern = ({text}) => facts.fixtures.reduce((words, {name}) => words.replaceAll(name, "#"), text).replace(/[„“][^“”]*[“”]/g, "#");
  for (let round = 0; chosen.length < count && round < 6; round++) for (const kind of kinds) {
    if (chosen.length >= count) break;
    const left = mixed(pool.filter(item => item.kind === kind && !chosen.includes(item))), next = left.find(item => !seen.has(pattern(item))) ?? (round > 1 ? left[0] : null);
    if (next) chosen.push(next);
  }
  for (const item of chosen) { seen.delete(pattern(item)); seen.add(pattern(item)); }
  for (const old of [...seen].slice(0, Math.max(0, seen.size - 18))) seen.delete(old);
  return mixed(chosen).map(({text}) => text);
}
