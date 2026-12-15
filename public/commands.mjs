const global = [];
const editing = ["setup","patch"];
const live = ["live"];
const music = ["music"];
const primary = key => `Primary+${key}`;

export const musicCommands={
  start:"Musikshow starten",stop:"Musikshow stoppen",next:"Nächster Musikeffekt",previous:"Voriger Musikeffekt",
  palette:"Farbpalette wechseln",motion:"Musikbewegung halten",pause:"Musikshow pausieren",freeze:"Musikeffekte einfrieren",
  tap:"Tap Tempo", "energy-up":"Effektintensität erhöhen","energy-down":"Effektintensität reduzieren",
  "speed-up":"Musikeffekte schneller","speed-down":"Musikeffekte langsamer",
  groups:"Musik-Gerätegruppen auswählen",profile:"Veranstaltungsprofil wechseln",manual:"Manuelle Lichtsteuerung übernehmen"
};

const definitions = [
  ["project.save","Projekt speichern","Speichert die lokale Projektfassung.",global,primary("S")],
  ["project.copy","Projektkopie speichern","Exportiert eine Projektdatei.",global,primary("Shift+S")],
  ["search.area","Im Bereich suchen","Durchsucht den geöffneten Arbeitsbereich.",global,primary("F")],
  ["search.global","Befehlssuche öffnen","Durchsucht Befehle, Bereiche und Projektdaten.",global,primary("K")],
  ["print.preview","Druckvorschau öffnen","Öffnet das Druckzentrum für den Arbeitsbereich.",global,primary("P")],
  ["print.keyboard","Tastaturbelegung drucken","Erzeugt einen Bericht aus dem aktiven Tastaturprofil.",global],
  ["edit.new","Neues Objekt","Legt im Programmer eine Szene an oder öffnet den Gerätemodus.",global,primary("N")],
  ["edit.undo","Bearbeitung rückgängig","Stellt die vorherige Patch-Fassung wieder her.",editing,primary("Z")],
  ["edit.redo","Bearbeitung wiederherstellen","Stellt die nächste Patch-Fassung wieder her.",editing,primary("Shift+Z")],
  ["edit.duplicate","Geräte duplizieren","Dupliziert ausgewählte Geräte im Programmer.",["setup"],primary("D")],
  ["edit.select-all","Alle Geräte auswählen","Wählt alle Geräte im Programmer.",["setup"],primary("A")],
  ["workspace.live","Live-Steuerung öffnen","Wechselt zur Live-Arbeitsfläche.",global,primary("Digit1")],
  ["workspace.setup","Programmer öffnen","Wechselt zur Programmierung.",global,primary("Digit2")],
  ["workspace.patch","DMX-Patch öffnen","Wechselt zur Patch-Ansicht.",global,primary("Digit3")],
  ["workspace.outputs","DMX-Ausgabe öffnen","Zeigt Interfaces und zugeordnete Universen.",global,primary("Digit4")],
  ["workspace.music","Musikshow öffnen","Wechselt zur lokalen Musik-Lichtsteuerung.",global],
  ["workspace.keyboard","Tastaturprofile öffnen","Zeigt die lokalen Tastaturbelegungen.",global],
  ["app.lock","PGB Light sperren","Sperrt PGB Light; Entsperren nur mit dem Passwort der Sperre.",global],
  ["programmer.prompt","Befehlszeile öffnen","Fokussiert die Eingabe für Auswahl und Entwürfe.",["setup"],primary("Shift+K")],
  ["live.go","GO · Nächste Szene","Startet die nächste Szene in der aktiven lokalen Ausgabe.",live],
  ["live.back","BACK · Vorige Szene","Startet die vorherige Szene in der aktiven lokalen Ausgabe.",live],
  ["live.pause","Überblendung pausieren oder fortsetzen","Hält die aktuelle Überblendung oder setzt sie fort.",live],
  ["live.stop","Überblendung stoppen","Stoppt die Überblendung am aktuellen Stand.",live],
  ...Object.entries(musicCommands).map(([id,label])=>[`music.${id}`,label,label+".",music]),
  ...Array.from({length:9},(_,i)=>[
    `live.scene.${i+1}`, `Szenentaste ${i+1}`, `Ruft die Szenentaste mit der Zuweisung ${i+1} auf.`,live,`Alt+Shift+Digit${i+1}`
  ])
];

export const commandDefinitions = Object.freeze(definitions.map(([id,label,description,contexts,binding])=>Object.freeze({
  id,label,description,contexts:Object.freeze([...contexts]),binding,
  category:id.startsWith("live.") ? "Live-Steuerung" : contexts.length ? "Bearbeitung" : "Arbeitsfläche",
  risk:id.startsWith("live.") ? "live" : "local",
  permission:id.startsWith("live.") ? "local-operator" : "workspace",
  inputs:Object.freeze(id.startsWith("live.scene.") ? ["keyboard"] : id.startsWith("live.") ? ["toolbar","keyboard","streamdeck"] : ["toolbar","keyboard","menu","palette"])
})));
const byId = new Map(commandDefinitions.map(command=>[command.id,command]));
const modifierOrder = ["Primary","Ctrl","Meta","Alt","Shift"];
const supportedKey = /^(?:[A-Z]|Digit[0-9]|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter)|F(?:[1-9]|1[0-2])|Space|Arrow(?:Up|Down|Left|Right))$/;
const profileId = /^[a-z0-9-]{1,60}$/;
const browserReserved = new Set(["Primary+Q","Primary+W","Primary+R","Primary+L","Primary+T","Alt+F4","F11","F12"]);

export function canonicalShortcut(input) {
  if (typeof input !== "string") return null;
  const parts = input.split("+");
  const key = parts.pop();
  if (!supportedKey.test(key) || parts.some(part=>!modifierOrder.includes(part)) || new Set(parts).size !== parts.length ||
      (parts.includes("Primary") && (parts.includes("Ctrl") || parts.includes("Meta")))) return null;
  return [...modifierOrder.filter(modifier=>parts.includes(modifier)),key].join("+");
}

export function keyboardShortcut(event, mac = false) {
  if (event.repeat || event.isComposing || event.keyCode === 229 || event.getModifierState?.("AltGraph")) return null;
  const key = event.code?.startsWith("Numpad") ? event.code : /^[a-z]$/i.test(event.key) ? event.key.toUpperCase()
    : event.key === " " ? "Space" : /^\d$/.test(event.key) ? "Digit"+event.key
    : event.altKey && event.shiftKey && /^Digit[1-9]$/.test(event.code) ? event.code : event.key;
  return canonicalShortcut([mac ? event.metaKey && "Primary" : event.ctrlKey && "Primary",
    mac && event.ctrlKey && "Ctrl", !mac && event.metaKey && "Meta", event.altKey && "Alt",event.shiftKey && "Shift",key].filter(Boolean).join("+"));
}

export function shortcutLabel(key, mac = false) {
  return key ? key.split("+").map(part=>({Primary:mac?"⌘":"Strg",Ctrl:"Ctrl",Meta:"Meta",Shift:"Umschalt",Space:"Leertaste"})[part] ??
    part.replace(/^Digit/,"").replace(/^Numpad/,"Num ")).join(" + ") : "–";
}

export function defaultKeyboardProfile({liveKeys = false, id = "standard", name = "Standard"} = {}) {
  const bindings = Object.fromEntries(commandDefinitions.map(command=>[command.id,command.binding ? [command.binding] : []]));
  if (liveKeys) {
    bindings["live.go"] = ["Space"];
    bindings["live.back"] = ["Shift+Space"];
    for (let i=1;i<=8;i++) bindings[`live.scene.${i}`].push(`F${i}`);
  }
  return {version:1,id,name,layout:"qwertz",updatedAt:null,bindings};
}

export function keyboardProfile(input) {
  if (input?.version !== 1 || typeof input.id !== "string" || !profileId.test(input.id) ||
      typeof input.name !== "string" || !input.name.trim() || input.name.length > 60 ||
      !input.bindings || typeof input.bindings !== "object" || Array.isArray(input.bindings)) throw Error("Ungültiges Tastaturprofil.");
  const bindings = Object.fromEntries(commandDefinitions.map(command=>[command.id,[]]));
  const used = new Map();
  for (const [id, keys] of Object.entries(input.bindings)) {
    const command = byId.get(id);
    if (!command || !Array.isArray(keys) || keys.length > 2) throw Error(`Unbekannter Befehl oder ungültige Belegung für „${id}“.`);
    for (const input of keys) {
      const key = canonicalShortcut(input);
      const unmodified = !key?.includes("+");
      if (!key || browserReserved.has(key) || (command.risk !== "live" && unmodified && /^(?:Space|[A-Z]|Digit\d|Numpad\w+|Arrow\w+)$/.test(key))) {
        throw Error(`Die Tastenkombination für „${command.label}“ ist ungültig oder reserviert.`);
      }
      if (used.has(key)) throw Error(`„${shortcutLabel(key)}“ ist bereits „${used.get(key)}“ zugeordnet.`);
      used.set(key,command.label);
      bindings[id].push(key);
    }
  }
  return {version:1,id:input.id,name:input.name.trim(),layout:input.layout === "qwerty" ? "qwerty" : "qwertz",
    updatedAt:typeof input.updatedAt === "string" && Number.isFinite(Date.parse(input.updatedAt)) ?
    new Date(input.updatedAt).toISOString() : null,bindings};
}

export function commandCanRun(command, source, state) {
  // The Stream Deck is a dedicated controller: it works from every view and has its own release switch.
  if (!command?.inputs.includes(source) || state.modal || (source !== "streamdeck" && command.contexts.length && !command.contexts.includes(state.view))) return false;
  if (source === "keyboard" && (state.learning || (state.editing && !["search.area","search.global"].includes(command.id)))) return false;
  if (command.permission === "local-operator") {
    return state.outputReady && !state.arranging && !state.incident && !state.testing &&
      (source !== "keyboard" || (state.armed && state.localWindow && state.focused && !state.interactive));
  }
  return true;
}

export function createCommands({handlers, state}) {
  function run(id, source) {
    const handler = handlers[id];
    if (!Object.hasOwn(handlers,id) || !commandCanRun(byId.get(id),source,state())) return false;
    return handler() !== false;
  }
  return {run, available:id=>Object.hasOwn(handlers,id) && commandCanRun(byId.get(id),"palette",{...state(),modal:false})};
}
