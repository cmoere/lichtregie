const aliases = {WAHL:"SELECT",AUSWAHL:"SELECT",GRUPPE:"GROUP",BIS:"THRU",HELLIGKEIT:"AT",FARBE:"COLOR",
  LEEREN:"CLEAR",LÖSEN:"RELEASE",SPEICHERN:"STORE",SZENE:"SCENE",VORSCHAU:"PREVIEW"};
const keyword = word => aliases[word?.toUpperCase()] || word?.toUpperCase();
const folded = word => String(word ?? "").trim().toLocaleUpperCase("de");
const identifier = /^[a-z\d][a-z\d_-]{0,79}$/i;
const tokenizer = /\s+|"[^"\r\n]*"|[+/]|[^\s"+/]+/y;

function bad(token, message, length = 0) {
  throw Error(`${message} (Zeichen ${(token?.index ?? length)+1})`);
}

function split(input) {
  const tokens=[];
  for (let index=0; index<input.length;) {
    tokenizer.lastIndex=index;
    const match=tokenizer.exec(input);
    if (!match) bad({index},"Unvollständiges Anführungszeichen");
    const text=match[0];
    if (!/^\s+$/.test(text)) tokens.push({text,index});
    index+=text.length;
  }
  return tokens;
}

export const programmerExamples = Object.freeze([
  "SELECT M01 + M02","SELECT L01 THRU L06","SELECT GROUP \"Frontlicht\"","AT 50","COLOR #3366FF",
  "PAN 40 / TILT 60","CLEAR","RELEASE","STORE SCENE \"Predigt\"","PREVIEW CUE 3"
]);

export function parseProgrammerCommand(input) {
  if (typeof input !== "string" || input.length>300 || /[\0\r\n]/.test(input)) throw Error("Ein Befehl muss aus höchstens 300 Zeichen in einer Zeile bestehen.");
  const tokens=split(input);
  let index=0;
  const pop=()=>tokens[index++];
  const peek=()=>tokens[index];
  const expect=(value)=>{
    const token=pop();
    if (keyword(token?.text)!==value) bad(token,`Erwartet: ${value}`,input.length);
  };
  const name=()=>{
    const token=pop();
    if (!/^"[^"\r\n]+"$/.test(token?.text) || !token.text.slice(1,-1).trim()) bad(token,"Erwartet: Name in Anführungszeichen",input.length);
    return token.text.slice(1,-1).trim();
  };
  const id=()=>{
    const token=pop();
    if (!identifier.test(token?.text ?? "")) bad(token,"Erwartet: Gerätekennung, Gerätenummer oder interne ID",input.length);
    return token.text;
  };
  const percent=()=>{
    const token=pop();
    if (!/^(?:0|[1-9]\d?)(?:[.,]\d{1,2})?$|^100(?:[.,]0{1,2})?$/.test(token?.text)) bad(token,"Erwartet: Prozentwert von 0 bis 100",input.length);
    return Number(token.text.replace(",","."));
  };
  const first=pop();
  let result;
  switch (keyword(first?.text)) {
    case "SELECT": {
      const terms=[];
      let subtract=false;
      while (true) {
        const token=peek();
        if (keyword(token?.text)==="GROUP") {
          pop();
          terms.push({kind:"group",name:name(),subtract,index:token.index});
        } else {
          const from=id();
          if (keyword(peek()?.text)==="THRU") {
            pop();
            terms.push({kind:"range",from,to:id(),subtract,index:token.index});
          } else terms.push({kind:"device",id:from,subtract,index:token.index});
        }
        if (!peek()) break;
        const operator=pop();
        if (!["+","-"].includes(operator.text)) bad(operator,"Erwartet: + oder - zwischen Auswahlen");
        subtract=operator.text==="-";
      }
      result={kind:"select",terms};
      break;
    }
    case "AT": result={kind:"values",patch:{level:percent()}}; break;
    case "COLOR": {
      const value=pop();
      if (!/^#[a-f\d]{6}$/i.test(value?.text)) bad(value,"Erwartet: HEX-Farbwert wie #3366FF",input.length);
      result={kind:"values",patch:{color:value.text.toLowerCase()}};
      break;
    }
    case "PAN": case "TILT": {
      const axis=first.text.toLowerCase();
      const patch={[axis]:percent()};
      if (peek()?.text==="/") {
        pop();
        const other=axis==="pan"?"tilt":"pan";
        expect(other.toUpperCase());
        patch[other]=percent();
      }
      result={kind:"values",patch};
      break;
    }
    case "CLEAR": result={kind:"clear"}; break;
    case "RELEASE": result={kind:"release"}; break;
    case "STORE": expect("SCENE"); result={kind:"store",name:name()}; break;
    case "PREVIEW": {
      expect("CUE");
      const token=pop();
      if (!/^[1-9]\d{0,2}$/.test(token?.text)) bad(token,"Erwartet: Szenennummer",input.length);
      result={kind:"preview",number:Number(token.text)};
      break;
    }
    case "GO": bad(first,"GO gehört zur freigegebenen Live-Steuerung"); break;
    default: bad(first,"Unbekannter Befehl. Beginne mit SELECT, AT, COLOR, PAN, TILT, CLEAR, RELEASE, STORE oder PREVIEW",input.length);
  }
  if (peek()) bad(peek(),"Unerwarteter Zusatz");
  return result;
}

function rangeTerms(term) {
  const first=/^([a-z]*)(\d{1,5})$/i.exec(term.from);
  const last=/^([a-z]*)(\d{1,5})$/i.exec(term.to);
  if (!first || !last || folded(first[1])!==folded(last[1]) || Number(last[2])<Number(first[2]) || Number(last[2])-Number(first[2])>255) {
    bad(term,"Ungültiger THRU-Bereich: gleiche Kennungsfamilie und höchstens 256 aufsteigende Nummern verwenden");
  }
  const width=Math.max(first[2].length,last[2].length);
  return Array.from({length:Number(last[2])-Number(first[2])+1},(_,i)=>first[1]+String(Number(first[2])+i).padStart(width,"0"));
}

export function resolveProgrammerSelection(terms,devices) {
  const mapping = new Map();
  devices.forEach((device,index)=>{
    for (const id of new Set([device.id,device.shortName,device.number,...(device.inventoryIds ?? [])].map(folded).filter(Boolean))) {
      const list=mapping.get(id) || [];
      list.push(index);mapping.set(id,list);
    }
  });
  function get(id,term) {
    const exact=folded(id);
    const list=[...new Set([...(mapping.get(exact) || []),...(/^\d+$/.test(exact)?mapping.get(String(Number(exact))) || []:[])])];
    if (!list.length) bad(term,`Gerät „${id}“ fehlt`);
    if (list.length>1) bad(term,`Kennung „${id}“ ist mehrdeutig`);
    return list[0];
  }
  const picked=new Set();
  for (const term of terms) {
    let matches;
    if (term.kind==="group") {
      const group=folded(term.name);
      matches=devices.flatMap((device,index)=>group==="ALLE GERÄTE" || device.groups?.some(name=>folded(name)===group) ? [index]:[]);
      if (!matches.length) bad(term,`Gruppe „${term.name}“ fehlt oder ist leer`);
    } else matches=(term.kind==="range"?rangeTerms(term):[term.id]).map(id=>get(id,term));
    for (const item of matches) {
      if (term.subtract) picked.delete(item);
      else picked.add(item);
    }
  }
  return [...picked];
}
