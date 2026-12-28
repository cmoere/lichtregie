// Fault finding step by step. What the project already answers is checked here; for the rest the person looks at the
// device and answers with a button. Fixed rules in a fixed order: the AI only finds out which fixture is meant.
import {channelLimit, occupied} from "./patch-model.mjs";
import {circuits, dmxDevices} from "./cable-plan.mjs";
import {plain} from "./ai-words.mjs";
import {addressText} from "./ai-project.mjs";

const symptoms = [
  ["move", /(?:beweg\w*|dreh\w*|schwenk\w*) (?:sich )?(?:nicht|falsch)|schwenkt nicht|fahrt nicht|falsche? richtung|(?:does ?n.?t|not|won.?t) (?:move|turn)(?! (?:on|off))|wrong direction/],
  ["flicker", /flacker\w*|zuckt?|blinkt|zittert|flimmert|setzt aus|aussetzer|flicker\w*|blink\w*/],
  ["always", /(?:geht|schaltet) (?:sich )?nicht (?:mehr )?aus|leuchtet (?:immer|dauernd|standig|trotzdem)|bleibt an|(?:won.?t|not|does ?n.?t) (?:turn|go) off|always on|stays on/],
  ["color", /falsche?n? farben?|farbe (?:stimmt|passt|ist) (?:nicht|falsch)|leuchtet (?:falsch|in der falschen)|wrong colou?r/],
  ["wrong", /reagiert (?:falsch|auf|mit)|macht (?:etwas anderes|was anderes|was es will|quatsch|komische)|spinnt|verruckt|geht mit an|wrong (?:reaction|fixture)|reacts? wrong\w*|goes? crazy/],
  ["dark", /leuchte\w* nicht|(?:nix|nichts) (?:leuchtet|geht|an)|(?:leuchtet|geht) (?:nix|nichts)|alles dunkel|nothing (?:lights|works)|kein licht|bleib\w* (?:dunkel|aus)|ist (?:dunkel|aus|tot|kaputt|defekt)|sind (?:dunkel|aus|tot|kaputt|defekt)|geht nicht|gehen nicht|reagier\w* nicht|funktionier\w* nicht|ohne licht|kaputt|defekt|ausgefallen|(?:is|are) (?:[a-z0-9 ]+ )?dark(?![a-z])|(?:warum|wieso) .*(?:dunkel|aus)$|(?:no|without) light|stays? dark|not (?:work\w*|light(?:ing)? up|turn on)|does ?n.?t (?:work|light|turn on)|dead|broken/]
];
/** What is wrong according to the sentence: id of the symptom, or null. */
export const symptomIn = sentence => /(?:flacker|blink|flicker)\w* (?:wie|like) /.test(plain(sentence)) ? null : symptoms.find(([, words]) => words.test(plain(sentence).replace(/[?!. ]+$/, "")))?.[0] ?? null;
export const symptomNames = Object.freeze({dark: "Leuchtet nicht", color: "Falsche Farbe", flicker: "Flackert", move: "Bewegt sich nicht richtig", wrong: "Reagiert falsch", always: "Geht nicht aus"});
export const symptomIds = Object.keys(symptomNames);

const orders = {
  dark: ["many", "output", "master", "value", "power", "own", "address", "mode", "cable", "lamp", "test"],
  color: ["mode", "address", "clash", "value", "own", "test"],
  flicker: ["clash", "cable", "line", "end", "power", "strobe", "test"],
  move: ["mode", "address", "lock", "value", "cable", "test"],
  wrong: ["address", "clash", "mode", "own", "cable", "test"],
  always: ["own", "value", "address", "clash", "test"]
};
const fine = (id, title, text, open) => ({id, title, state: "ok", text, ...(open ? {open} : {})});
const bad = (id, title, text, open) => ({id, title, state: "bad", text, ...(open ? {open} : {})});
const look = (id, title, question, advice, open, yes = "Ja", no = "Nein") => ({id, title, state: "ask", question, advice, yes, no, ...(open ? {open} : {})});

/**
 * Steps for one fixture. runtime: {output, interface, master, blackout, active}; now: {level 0–1, color, live} of the fixture, or null.
 * others: further fixtures with the same trouble. State "ask" waits for an answer: "no" shows the advice.
 */
export function faultSteps(fixture, facts, symptom = "dark", {now = null, others = []} = {}) {
  const {runtime, universes, plan, ends, fixtures} = facts, universe = universes.find(item => item.id === fixture.universe), ref = `f:${fixture.id}`;
  const cables = plan?.cables ?? [], name = id => ends?.get(id)?.name ?? "?", patch = {kind: "fixture", id: fixture.id}, stage = {kind: "view", id: "stage"};
  const dmx = cables.filter(cable => cable.type === "dmx" && (cable.from === ref || cable.to === ref)), feed = dmx.find(cable => cable.to === ref) ?? dmx[0], next = dmx.find(cable => cable !== feed);
  const make = {
    many() {
      if (!others.length) return null;
      const all = [fixture, ...others], sameUniverse = all.every(item => item.universe === fixture.universe);
      const {owner} = ends && plan ? circuits(plan, ends) : {owner: new Map()}, rows = all.map(item => owner.get(`f:${item.id}`)), sameCircuit = rows[0] && rows.every(row => row === rows[0]);
      if (sameCircuit) return look("many", "Gemeinsamer Stromkreis", `Alle ${all.length} Geräte hängen am Stromkreis „${rows[0].name}“. Ist seine Sicherung eingeschaltet?`, `Schalte die Sicherung von „${rows[0].name}“ einmal wieder ein. Löst sie erneut aus, lass sie aus und hole eine Elektrofachkraft.`, stage);
      return fine("many", "Mehrere Geräte", sameUniverse ? `Alle ${all.length} Geräte liegen auf Universum ${fixture.universe}. Dann liegt es meist am DMX-Kabel vor dem ersten dunklen Gerät oder am Ausgang.` : `Die ${all.length} Geräte liegen auf verschiedenen Universen. Prüfe sie einzeln.`);
    },
    output() {
      const open = {kind: "view", id: "outputs"};
      if (!universe) return bad("output", "DMX-Ausgabe", `Universum ${fixture.universe ?? "?"} gibt es im Projekt nicht. Lege es an oder ändere das Universum des Geräts.`, open);
      if (universe.kind === "virtual") return bad("output", "DMX-Ausgabe", `Universum ${universe.id} hat keinen DMX-Ausgang. Wähle unter „DMX-Ausgabe“ dein Interface aus.`, open);
      if (!runtime.output) return bad("output", "DMX-Ausgabe", runtime.interface ? "Die DMX-Ausgabe ist ausgeschaltet. Schalte sie unten links wieder ein." : "Es wird kein DMX-Interface erkannt. Stecke es an einen anderen USB-Anschluss und prüfe das Kabel.", open);
      return fine("output", "DMX-Ausgabe", `Die Ausgabe läuft, Universum ${universe.id} hat einen Ausgang.`, open);
    },
    master() {
      if (runtime.blackout) return bad("master", "Master und Licht aus", "„Licht aus“ ist aktiv. Klicke unten rechts noch einmal darauf, dann kommt das Licht zurück.");
      if (runtime.master < 5) return bad("master", "Master und Licht aus", `Der Grand Master steht auf ${Math.round(runtime.master)} %. Ziehe ihn hoch.`);
      return fine("master", "Master und Licht aus", `Der Grand Master steht auf ${Math.round(runtime.master)} %, „Licht aus“ ist nicht aktiv.`);
    },
    value() {
      const level = now ? Math.round(now.level * 100) : null, on = facts.cues.filter(cue => cue.active && cue.fixtures.includes(fixture.id)).map(cue => `„${cue.name}“`);
      if (symptom === "always") return level ? bad("value", "Wert vom Pult", `Das Pult gibt ${fixture.name} gerade ${level} %${on.length ? ` durch ${on.join(", ")}` : ""}. Schalte den Cue aus.`, {kind: "view", id: "live"}) : fine("value", "Wert vom Pult", `Das Pult gibt ${fixture.name} gerade 0 %.`);
      if (level === null) return null;
      if (symptom === "color") return look("value", "Farbe am Pult", `Das Pult zeigt ${fixture.name} gerade mit ${level} % und der Farbe ${now.color ?? "#ffffff"}. Ist das die Farbe, die du willst?`, "Dann liegt es am Preset. Ändere die Farbe unter „Design“.", {kind: "design", id: fixture.id});
      if (level < 3) return bad("value", "Wert vom Pult", `Das Pult gibt ${fixture.name} gerade kein Licht${on.length ? `, obwohl ${on.join(", ")} an ist` : ". Es ist kein Cue mit diesem Gerät an"}. Schalte einen Cue mit diesem Gerät ein.`, {kind: "design", id: fixture.id});
      return fine("value", "Wert vom Pult", `Das Pult gibt ${fixture.name} gerade ${level} %.`);
    },
    power() {
      const row = ends && plan ? circuits(plan, ends).owner.get(ref) : null, cable = cables.find(item => item.type === "power" && item.to === ref) ?? cables.find(item => item.type === "power" && item.from === ref);
      if (row?.limit && row.watts > row.limit) return bad("power", "Strom", `Der Stromkreis „${row.name}“ ist im Plan überlastet: ${row.watts} W bei höchstens ${row.limit} W. Verteile die Geräte auf mehrere Stromkreise.`, stage);
      const where = cable ? ` Laut Plan kommt der Strom über Kabel ${cable.name} von „${name(cable.from === ref ? cable.to : cable.from)}“${row ? `, Stromkreis „${row.name}“` : ""}.` : "";
      return look("power", "Strom", `Leuchtet am Gerät die Anzeige oder eine Lampe?${where}`, "Ziehe zuerst den Netzstecker. Prüfe Schalter, Stecker und Sicherung und probiere eine andere Steckdose. Öffne das Gerät nicht selbst.", cable ? {kind: "cable", id: cable.id} : null);
    },
    own() { return look("own", "Eigenes Programm", "Steht das Gerät auf DMX, also nicht auf „Auto“, „Sound“, „Slave“ oder einer festen Farbe?", "Stelle am Gerät im Menü auf DMX um. Meist steht dann „d001“ oder „Addr“ in der Anzeige."); },
    address() {
      if (fixture.start === null) return bad("address", "DMX-Adresse", `${fixture.name} hat im Patch noch keine DMX-Adresse. Trage dieselbe Adresse ein wie am Gerät.`, patch);
      if (fixture.end > channelLimit) return bad("address", "DMX-Adresse", `${fixture.name} reicht über Kanal 512 hinaus. Wähle eine kleinere Adresse.`, patch);
      return look("address", "DMX-Adresse", `Zeigt das Gerät die Adresse ${String(fixture.start).padStart(3, "0")}? Im Patch steht: ${addressText(fixture)}.`, `Stelle am Gerät ${String(fixture.start).padStart(3, "0")} ein oder trage im Patch die Adresse ein, die das Gerät zeigt.`, patch);
    },
    clash() {
      const own = new Set(occupied(fixture.raw)), hit = fixtures.filter(item => item.id !== fixture.id && item.universe === fixture.universe && !(item.shared && fixture.shared) && occupied(item.raw).some(address => own.has(address)));
      return hit.length ? bad("clash", "Doppelte Adresse", `${fixture.name} teilt sich Adressen mit ${hit.map(item => item.name).join(", ")}. Gib einem der Geräte eine andere Adresse.`, patch) : fine("clash", "Doppelte Adresse", "Im Patch liegt kein anderes Gerät auf diesen Adressen.");
    },
    mode() {
      if (!fixture.mode && fixture.raw.profileRef) return bad("mode", "DMX-Modus", "Das Geräteprofil oder der DMX-Modus fehlt. Wähle im Patch das richtige Profil.", patch);
      return look("mode", "DMX-Modus", fixture.mode ? `Steht das Gerät im Modus „${fixture.mode}“ mit ${fixture.channels} ${fixture.channels === 1 ? "Kanal" : "Kanälen"}?` : `Arbeitet das Gerät mit ${fixture.channels} ${fixture.channels === 1 ? "Kanal" : "Kanälen"}?`, "Stelle am Gerät denselben Modus ein wie im Patch, oder ändere den Modus im Patch. Passen die Kanäle nicht zusammen, reagiert das Gerät falsch oder gar nicht.", patch);
    },
    cable() {
      if (!feed) return look("cable", "DMX-Kabel", "Ist das Kabel vom Gerät davor fest in „DMX IN“ gesteckt?", "Stecke es fest ein und tausche es zum Testen gegen ein Kabel, das sicher funktioniert.", cables.length ? stage : null);
      const from = feed.to === ref ? feed.from : feed.to, source = ends?.get(from), lamp = source?.fixture;
      return look("cable", "DMX-Kabel", lamp ? `Laut Plan kommt DMX über Kabel ${feed.name} von ${name(from)}. Funktioniert ${name(from)} richtig?` : `Laut Plan kommt DMX über Kabel ${feed.name} von „${name(from)}“. Steckt es an beiden Enden fest?`,
        lamp ? `Dann liegt der Fehler schon davor. Prüfe zuerst ${name(from)}.` : `Stecke Kabel ${feed.name} fest ein und tausche es zum Testen aus.`, {kind: "cable", id: feed.id});
    },
    line() {
      const list = fixtures.filter(item => item.universe === fixture.universe && item.start !== null), split = [...(ends?.values() ?? [])].some(end => end.kind === "dmxSplitter");
      return list.length > dmxDevices && !split ? bad("line", "Geräte an der Linie", `An Universum ${fixture.universe} hängen ${list.length} Geräte. Eine DMX-Linie trägt höchstens 32, danach brauchst du einen DMX-Splitter.`, stage) : fine("line", "Geräte an der Linie", `An Universum ${fixture.universe} hängen ${list.length} Geräte, das ist in Ordnung.`);
    },
    end() { return look("end", "Abschlussstecker", `Steckt im letzten Gerät der Linie ein DMX-Abschlussstecker (120 Ω)?${next || !feed ? "" : ` Laut Plan ist ${fixture.name} das letzte Gerät.`}`, "Stecke einen Abschlussstecker in „DMX OUT“ des letzten Geräts. Ohne ihn flackern Geräte oft. Nimm echte DMX-Kabel, keine Mikrofonkabel."); },
    strobe() { return look("strobe", "Strobe", "Ist in den laufenden Cues Strobe oder ein Effekt für dieses Gerät ausgeschaltet?", "Schalte den Cue mit Strobe oder Effekt aus und sieh nach, ob es ruhig bleibt.", {kind: "design", id: fixture.id}); },
    lock() { return look("lock", "Transportsicherung", "Sind die Sperren für Pan und Tilt am Moving Head gelöst?", "Schalte das Gerät stromlos, löse die Sperren an Fuß und Arm und schalte es wieder ein."); },
    lamp() { return look("lamp", "Lampe", "Leuchtet das Gerät, wenn du am Gerät selbst „Auto“ oder den Testmodus wählst?", "Dann ist wahrscheinlich die Lampe, die LED-Platine oder das Netzteil defekt. Gib das Gerät in die Werkstatt und melde es unter „Störungen“.", {kind: "view", id: "fault"}); },
    test() { return {id: "test", title: "Gerätetest", state: "end", text: `Bis hierhin war nichts zu finden. Prüfe ${fixture.name} jetzt mit dem Gerätetest im Patch: Du schaltest dort jeden Kanal einzeln. Tausche danach zum Vergleich das Gerät oder das Kabel.`, open: {kind: "test", id: fixture.id}}; }
  };
  return (orders[symptom] ?? orders.dark).map(id => make[id]()).filter(Boolean);
}
