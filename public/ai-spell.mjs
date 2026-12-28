// Typing mistakes in a request: "lauflitz" → "Lauflicht", "dunkel blau" → "dunkelblau", "gruen" → "grün". Only words the
// desk knows are put right, never a name of the project and never an ordinary word. The helper says what it read.
import {plain} from "./ai-words.mjs";

const vocabulary = `Lauflicht Lauflichter Blitz Blitze Blitzen Blitzlicht Stroboskop Strobo Regenbogen Funkeln Glitzern Kreisen Schwenken Nicken Atmen Pulsieren Welle Wellen Feuer Lagerfeuer Flackern Meteor Sternschnuppe Gewitter
 Farbwechsel Farbverlauf Effekt Effekte rot blau grün gelb lila violett orange türkis magenta bernstein dunkelblau hellblau dunkelrot hellgrün warmweiß kaltweiß weiß
 heller dunkler wärmer kälter kräftiger blasser langsam langsamer schnell schneller überblenden Helligkeit links rechts Mitte vorne hinten Traverse Fronttraverse
 verschiebe platziere Scheinwerfer Moving Head Kanzel Schlagzeug Klavier Stühle Rednerpult Leinwand Universum Adresse Geräte Gruppe Szene Lichtstimmung Namen aufräumen
 Keyboard Mikrofon Lautsprecher Monitor Notenständer Gitarre abwechselnd
 rainbow strobe flash sparkle brighter darker colder purple yellow slower faster chase breathing wave`.split(/\s+/).filter(Boolean);
const known = new Map(vocabulary.map(word => [plain(word), word]));
/** Two words that belong together. */
const joined = new Map(["Lauflicht", "Regenbogen", "Dunkelblau", "Hellblau", "Dunkelrot", "Hellgrün", "Warmweiß", "Kaltweiß", "Farbwechsel", "Farbverlauf", "Sternschnuppe", "Blitzlicht", "Fronttraverse"].map(word => [plain(word), word]));
/** Ordinary words that only look like a mistake. */
const ordinary = new Set("ware gerade wollen besser recht geld keinen daruber grund kleinen hinter name weise meter verschiedene kreis rechte wollten gruppen rechten fenster linke gesamte mittel weisst welchen schweizer starke passieren schwester grune weissen link langst liga weisse mitten schweden schlagen kriegen armen schwere willen gerat namens mittels schweren weist besitzen nahmen bitten krise wolle krafte schwerer blieben platze schnee vorn dunkel fuer schnelle schweigen weile geraten flasche schneider gewinner feier miete aufnahmen lisa flachen mitteln szenen blaue dunkle schneiden turkische dunklen stuhl langem warme nahen schenken blatter hielten schwestern kalten magen held aufbauen kraftig helfer schnellen gelbe weisser blicken schmecken reiches kanzler verschoben briten reichte kalte kreise klarer schwein wille blasen dunkelheit flach athen sparkasse hintern kreises university welten effektiv flecken verschieben blase fester geister rechter hemd platzen schrecken verschieden bluten schienen schweine warmen hinteren gewisser helle kater case dunkeln kraften nacken weis schiller weisses feder turkisch kanzlei streben adressen besitze herd klager schneidet hellen schlage verschickt well platziert schnelles schwerin stehlen schnellste gelitten krisen kraftigen schlager kraftwerk schweres universal nackten gitter blauer fachern hindern schnellsten vorname wage basler effektive mobbing schwingen abreise grippe schinken verschrieben blosse langste bautzen belassen langsten platzierung warmes krauter scholl platzieren verschicken weissem geraden kraftige verschwiegen aufrufen blossen effektiver schwelle verschiebung amen anreise blass forster gran dunner blinden falter hintere rechtes schneide sparte denker kaliber hinterm platzes schweben schwersten nickel verschiebt kreuzen welpen matte nasen schranken stromen willens fasten lina universums kaltes spargel schweiger strophe weils langsame schlagzeile schnecken shell langsamen kneipen schwede spare wells breaking dunkles schwedens aufwarmen gepragte hirten krassen orangen schenke schnellere effect morning schwanken feuern foster gebaute knaller heiligkeit lola nischen schall schwerter warner wurmer feuers helfern helles kreide stuhlen linkes schwerem dunger hingen lily schlanken gell effekten effektiven geritten klammer magnet schenkel schnecke uberbieten wade schlagzeuger lines schwefel spirale blitzer flacher wiss gittern kreieren flanken lima linus heat scene schneit schweinen feuert kleiden nomen wale ankamen kaltem finster schwanzen effects schnelleren fasser rechtens kastner schwerte gliedern krediten schminken flandern magna pausieren platzierte dunkelbraun gebraten kreisel schneid blassen faser grub mittler schnallen schweigend wake aufzuraumen blinken kunftiger auflaufen lili schneefall universell verschreiben polieren kalber regenten strobl strome adressaten funden gerste universe adressiert dunklem gerader lala flattern kreischen rechtsweg schwebte flicken platzierten reichts schmelzer schweissen schwellen schwinden violet ausrauben fausten hellem scheel schweifen welpe aufatmen darknet lira motte schelm schengen blas hinters kaviar keimen kraftiges schnellem schwebe taverne weisste uberbringen blaser strebte violette vornehm wormser warter beau bright gerates hear schweinchen schwelgen warmem ausraumen hinken mitt schenker spatzle weller nichten verschwinde brighton feuerte gerats gewettet heard platzte schaller hellbraun names schelle schmelz violetten strebe tragers uberblicken geratenen gesagte kreisky kristen modling orang schweigens schwertern blah collier fever flocken gewagte langsames schenkten schiele schwereren streber aufbauten blossem schell stahlen stehle bordstein geratene schill schweige blazer named address greater purpose heads chose breath shower violent beating waves fewer turkish stroke addressed fastest blessed generate flesh reaches addresses heal travels cease spark travelled traders adverse showers farther travelers flush sparks strokes violate chased slowed bathing turks bladder violently breathtaking grin heap darkest brightness flashes glitter sparkling brightest mocking sparked waved weave oranges helper universes universen flicker flickers flacker flackert flackernd keyboarder gitarrist traversen monitore monitors monitorbox scheinwerfern lautsprechern strobos strobes chaser verschieb verschiebst platzier montier breathe kreist kreisend nickend schwenk schwenkt schwenkend atmet atmend pulsier dunkelt langs feiern feierlich festlich blume blatt blech leise regel regeln liste leisten stille still laute lauter leuchten leuchtet lauf laufen band chor lied lieder reihe reihen kerze kerzen".split(" "));

/** Steps from one word to the other; two letters in the wrong order count as one. */
export function mistakes(a, b, most = 3) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  const rows = [Array.from({length: b.length + 1}, (_, index) => index)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i][j - 1] + 1, rows[i - 1][j] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
    if (Math.min(...rows[i]) > most) return most + 1;
  }
  return rows[a.length][b.length];
}
const shared = (a, b) => { let count = 0; while (count < a.length && a[count] === b[count]) count++; return count; };

/** The word of the desk that was meant, or null. */
export function meantWord(word) {
  const text = plain(word);
  if (text.length < 4 || known.has(text) || ordinary.has(text) || /[^a-z]/.test(text)) return null;
  const umlauts = text.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
  if (umlauts !== text && known.has(umlauts)) return known.get(umlauts);
  let best = null, tie = false;
  for (const [key, shown] of known) {
    if (key[0] !== text[0] && !(key[0] === text[1] && key[1] === text[0])) continue;
    const longer = Math.max(key.length, text.length), most = Math.min(key.length, text.length) < 4 ? 0 : longer <= 6 ? 1 : longer <= 8 ? 2 : shared(key, text) >= 5 ? 3 : 2, wrong = mistakes(text, key, most);
    if (wrong > most || !wrong) continue;
    if (!best || wrong < best.wrong || wrong === best.wrong && shared(key, text) > best.shared) { best = {wrong, shown, shared: shared(key, text)}; tie = false; }
    else if (wrong === best.wrong && shared(key, text) === best.shared && plain(shown).slice(0, 5) !== plain(best.shown).slice(0, 5)) tie = true;
  }
  return best && !tie ? best.shown : null;
}

/** {text, read: [[written, meant]]}; names: words of the project that stay as they are. */
export function readWords(sentence, names = []) {
  const own = new Set(names.flatMap(name => plain(name).split(/[^a-z0-9]+/)).filter(Boolean)), read = [];
  // What stands in quotation marks is a name.
  const text = String(sentence).split(/([„“"][^„“”"]*[“”"])/).map((part, index) => index % 2 ? part : part
    .replace(/(\p{L}{3,})[\s-]+(?=(\p{L}{3,}))/gu, (whole, first, second) => joined.has(plain(first + second)) && !own.has(plain(first)) ? first : whole)
    .replace(/\p{L}+/gu, word => {
      const text = plain(word), whole = joined.get(text);
      if (own.has(text)) return word;
      if (whole && !known.has(text)) return whole;
      const meant = meantWord(word);
      if (!meant) return word;
      if (plain(meant) !== text.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u")) read.push([word, meant]);
      return meant;
    })).join("");
  return {text, read};
}
