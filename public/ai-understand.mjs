// Finds out what a sentence wants: a question about the project, help with a fault, or one of the commands. Rules first;
// only what they do not know goes to the built-in AI, and even then it just returns a simpler sentence for these rules.
import {answerQuestion, chooseCue, chooseFixtures, isQuestion} from "./ai-project.mjs";
import {symptomIn} from "./ai-faults.mjs";
import {changeIn} from "./ai-look.mjs";
import {planPlace, trussIn} from "./ai-place.mjs";
import {readEffect} from "./ai-effect.mjs";
import {readStage} from "./ai-stage.mjs";
import {findNamed, hasWord, lampWords, plain, typesIn, withDigits} from "./ai-words.mjs";

const verbs = "stell\\w*|setz\\w*|hang\\w*|hang|verschieb\\w*|platzier\\w*|pack\\w*|leg\\w*|bring\\w*|verteil\\w*|ordne\\w*|montier\\w*|beweg\\w*|ruck\\w*|put|place|move|hang|mount|arrange|set|spread";
const switching = /(?<![a-z])(?:schalt\w*|mach\w*|knips\w*|turn|switch|start\w*|spiel\w*|fahr\w*)(?![a-z]).*(?<![a-z])(?:an|ein|aus|ab|on|off|los)[.! ]*$|^(?:blackout|licht (?:an|aus)|alles aus|go)[.! ]*$/;

const common = new Set("links rechts mitte vorne hinten oben unten innen aussen left right center front back rot blau grun gelb lila violett pink magenta cyan turkis orange amber warmweiss kaltweiss weiss red blue green yellow purple white langsam schnell slow fast welle wave effekt effect".split(" "));

const effectNames = new Set("atmen kreisen schwenken nicken regenbogen funkeln lauflicht blinken meteor feuer lagerfeuer ozean kreis rainbow breathe breathing circle sparkle chase fire".split(" "));

/** Words of a sentence that only goes on ("und noch etwas dunkler"); any other word names something else. */
const follow = /^(?:\d+|%|s|prozent|percent|und|and|noch|jetzt|now|dann|then|aber|but|doch|bitte|please|mach\w*|make|setz\w*|set|es|it|sie|das|die|den|der|the|this|that|alles|licht|light|cue|szene|scene|etwas|ein|bisschen|wenig|little|bit|slightly|a|viel|much|deutlich|starker|mehr|more|weniger|less|zu|too|auf|to|in|um|by|nicht|not|so|ganz|wieder|again|hell\w*|bright\w*|dunkl\w*|dark\w*|dimm\w*|warm\w*|kalt\w*|kuhl\w*|cool\w*|cold\w*|kraftig\w*|stark\w*|strong\w*|satt\w*|blass\w*|pale\w*|rot\w*|red\w*|blau\w*|blue\w*|grun\w*|green\w*|gelb\w*|yellow\w*|orange\w*|lila|violett\w*|purple|pink\w*|rosa|magenta|cyan\w*|turkis\w*|weiss\w*|white\w*|bernstein|amber|gold\w*|langsam\w*|slow\w*|schnell\w*|fast\w*|weich\w*|soft\w*|hart\w*|\w*blend\w*|fad\w*|farb\w*|colou?r\w*|helligkeit|brightness)$/;

/** {intent, …}; intent null: not understood. context: {cue, fixtures, answer, intent} of the sentences before. */
export function understand(sentence, facts, context = {}) {
  const text = withDigits(plain(sentence));
  if (!text) return {intent: null};
  if (/^(?:hallo|hi|hey|guten (?:tag|morgen|abend)|servus|moin|hello)[!. ]*$/.test(text)) return {intent: "hello"};
  if (/^(?:danke\w*|vielen dank|super|top|ok(?:ay)?|passt|thanks?|thank you)[!. ]*$/.test(text)) return {intent: "thanks"};
  if (/^(?:hilfe|was kannst du(?: alles)?|help|what can you do)[?!. ]*$/.test(text)) return {intent: "examples"};
  if (/^(?:ruckgangig|mach (?:das|es) ruckgangig|undo(?: that)?)[!. ]*$/.test(text)) return {intent: "undo"};

  // "How do I print …": that is for the manual, not for the data of the project.
  if (/^(?:wie|womit)\s+[a-z]+(?:\s+(?:ich|man|wir))(?![a-z])|^how\s+(?:do|can|to)(?![a-z])|^wo\s+(?:kann|finde|stelle|andere)\s+(?:ich|man)(?![a-z])|^where (?:can|do) i(?![a-z])/.test(text) && !symptomIn(sentence)) return {intent: null, manual: true};

  // One fixture or cue gets a new name.
  const rename = /(?:nenne?|benenne?|umbenennen|rename|call)\s+(.+?)\s+(?:um\s+)?(?:in|zu|auf|to|as)\s+(.+?)(?:\s+um)?[.! ]*$/i.exec(sentence.trim());
  if (rename) {
    const chosen = chooseFixtures(rename[1], facts, {places: false}), cue = chooseCue(rename[1], facts), name = rename[2].replace(/^[„“"']|[„“"'.]+$/g, "").trim().slice(0, 40);
    if (chosen.by === "name" && chosen.list.length && name) return {intent: "rename", fixtures: chosen.list, name};
    if (cue?.sure && name) return {intent: "rename", cue: cue.cue, name};
  }
  if (hasWord(text, "namen? (?:auf|auszu)?raum\\w*|aufraumen|namen? vereinheitlich\\w*|einheitliche? namen?|namen? ordnen|umbenennen|tidy (?:up )?(?:the )?names?|clean up (?:the )?names?|bessere namen")) return {intent: "names"};

  // „Wo ist „Auszug“?“, „Mach „Lauflicht“ dunkler“: a cue in quotation marks is a name and says nothing about faults or effects.
  const quoted = /[„“"]([^„“”"]{2,})[“”"]/.exec(sentence), named = quoted ? chooseCue(quoted[0], facts) : null, bare = named?.sure && plain(named.cue.name) === plain(quoted[1]) ? sentence.replace(quoted[0], " ") : sentence, isNamed = bare !== sentence;
  const symptom = symptomIn(bare);
  if (symptom && (symptom === "move" || !hasWord(text, verbs))) { const chosen = chooseFixtures(sentence, facts); return {intent: "fault", symptom, fixtures: chosen.list, by: chosen.by}; }
  if (hasWord(text, "fehlerhilfe|fehler suchen|fehlersuche|storung|troubleshoot\\w*|problem mit|problem with")) return {intent: "fault", symptom: null, fixtures: chooseFixtures(sentence, facts).list, by: "name"};
  if (hasWord(text, "projekt prufen|pruf\\w* (?:das |mein )?projekt|check (?:the |my )?project")) return {intent: "check"};

  // Fixtures into a group.
  const group = /(?:in|zu|zur|into|to)\s+(?:die\s+|der\s+|eine\s+|the\s+)?(?:neue\s+|new\s+)?(?:gruppe|group)\s+(.+?)[.! ]*$/i.exec(sentence.trim());
  if (group && !isQuestion(sentence)) { const chosen = chooseFixtures(sentence.slice(0, group.index), facts, {places: true}); if (chosen.list.length) return {intent: "group", fixtures: chosen.list, name: group[1].replace(/^[„“"']|[„“"'.]+$/g, "").trim().slice(0, 40)}; }

  const asks = isQuestion(sentence);
  if (!asks) {
    const wish = readEffect(bare), change = changeIn(bare), found = isNamed ? named : chooseCue(sentence, facts);
    // A cue called "Rechts" or "Blau" is not meant when the words describe an effect.
    const only = found && !isNamed ? plain(found.cue.name).split(/[^a-z0-9]+/).filter(Boolean) : [];
    const cue = wish && only.length && !hasWord(text, "cue|szene|taste|scene|button") && (only.every(word => common.has(word)) || only.every(word => common.has(word) || effectNames.has(word)) && !hasWord(text, "mach\\w*|make|setz\\w*|set|blend\\w*|dimm\\w*")) ? null : found, moving = hasWord(text, verbs);
    const scene = hasWord(text, "neue\\w* (?:szene|cue|stimmung|lichtstimmung)|szene (?:fur|zum|zur)|(?:lichtstimmung|stimmung) (?:fur|zum|zur)|new (?:scene|cue|look)|scene for|look for");
    if (scene) return {intent: "scene", text: sentence.trim()};
    if (moving && !(change && cue?.sure) && (!wish || trussIn(sentence, facts))) { const plan = planPlace(sentence, facts); if (plan) return {intent: "place", plan}; }
    if (change && cue && (cue.sure || !wish) && !hasWord(text, "effekte?|effects?")) { const only = chooseFixtures(sentence.replace(new RegExp(cue.cue.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " "), facts, {places: true}); return {intent: "look", change, cue: cue.cue, only: only.list.length ? only : null, others: cue.others}; }
    if (wish) return {intent: "effect", wish, fixtures: chooseFixtures(sentence, facts), text: sentence.trim()};
    // "And a little darker": the cue of the sentence before.
    if (change && context.cue && text.replace(/[^a-z0-9% ]+/g, " ").trim().split(/\s+/).every(word => follow.test(word))) { const last = facts.cues.find(item => item.id === context.cue); if (last) { const only = chooseFixtures(sentence, facts); return {intent: "look", change, cue: last, only: only.list.length ? only : null, others: []}; } }
    if (change && !moving && facts.cues.some(item => item.active)) { const on = facts.cues.filter(item => item.active); if (on.length === 1) return {intent: "look", change, cue: on[0], only: null, others: []}; }
    if (switching.test(text)) return {intent: "switch", cue: cue?.cue ?? null};
    if (hasWord(text, "losch\\w*|entfern\\w*|delete|remove")) return {intent: "delete", fixtures: chooseFixtures(sentence, facts).list, cue: cue?.sure ? cue.cue : null};
    if (typesIn(sentence) && hasWord(text, "fug\\w*|hinzufug\\w*|erganz\\w*|leg\\w* .*an|add|neue?\\w*|new")) return {intent: "add-fixture"};
    const stage = readStage(sentence);
    if (moving && (stage.lamps || typesIn(sentence)) && trussIn(sentence, facts)) return {intent: "place-who"};
    if (stage.entries.length && (moving || stage.entries.length > 1 || stage.entries[0].place.side || stage.entries[0].count > 1 || hasWord(text, "fug\\w*|baue?\\w*|brauch\\w*|mocht\\w*|buhne|plan|add|build|need|want|stage"))) return {intent: "stage", stage, text: sentence.trim()};
    const {color: _color, ...rest} = change ?? {};
    if (change && !moving && (Object.keys(rest).length || change.color?.share < 1 || lampWords.test(text) || typesIn(sentence) || hasWord(text, "licht|szene|cue|light|scene"))) { const only = chooseFixtures(sentence, facts); return {intent: "which-cue", change, only: only.list.length ? only : null}; }
  }
  const answer = answerQuestion(sentence, facts, context.answer ?? null);
  if (answer) return {intent: "answer", answer};
  if (!asks) {
    const cue = chooseCue(sentence, facts), named = findNamed(sentence, facts.fixtures, fixture => fixture.names).filter(({score}) => score >= 100);
    if (cue?.sure || named.length) { const found = answerQuestion(`Wo ist ${sentence}?`, facts); if (found) return {intent: "answer", answer: found}; }
  }
  return {intent: null};
}

/** Kinds of sentences the AI may return, with a pattern each; what comes back runs through understand() again. */
export const examples = Object.freeze([["question", "Welche Geräte hängen an Universum 1?"], ["fault", "PAR 5 leuchtet nicht"], ["look", "Mach die Predigt etwas wärmer"], ["place", "Stell 6 PARs auf die Fronttraverse"], ["stage", "Band links, Kanzel rechts, 40 Stühle"], ["effect", "Langsame blaue Welle von links nach rechts"], ["group", "Alle PARs in die Gruppe Front"], ["names", "Namen aufräumen"]]);
