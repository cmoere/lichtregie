"use strict";
globalThis.PgbNotices = (() => {
  const defaults = [
    {match:"ambient",icon:"🔌",title:"Ambientelicht",subtitle:"Steckdosen links und rechts",
      description:"Bitte schalten Sie auf der linken und rechten Seite die Steckdosen für das Ambientelicht ein.",
      titleEn:"Ambient lighting",subtitleEn:"Power sockets on both sides",
      descriptionEn:"Please switch on the ambient lighting sockets on both the left and right sides of the room."},
    {match:"stage, Bühne, Buehne",icon:"💡",title:"Bühnenlicht",subtitle:"STAGE 1 und STAGE 2",
      description:"Bitte schalten Sie STAGE 1 und STAGE 2 ein. Beide Schalter befinden sich ausschließlich im Technikbereich.",
      titleEn:"Stage lighting",subtitleEn:"STAGE 1 and STAGE 2",
      descriptionEn:"Please switch on both STAGE 1 and STAGE 2. You can only do this in the technical area."}
  ];
  function matching(list, items) {
    const names = items.flatMap(item=>typeof item==="string"?[item]:[item?.name,item?.nameEn,item?.id]).filter(Boolean).map(s=>String(s).toLowerCase());
    return (list ?? defaults).filter(note=>note.match.toLowerCase().split(",").some(part=>{
      const key=part.trim();
      return key && names.some(name=>name.includes(key));
    }));
  }
  const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
  function editor(list,targets) {
    const box=node("details"), rows=node("div"), add=node("button","Hinweis hinzufügen");
    box.className="field full power-editor";
    add.type="button";add.className="btn";
    box.append(node("summary","Hinweise vor dem Einschalten"),node("p","Pro Hinweis gilt eine Mindestanzeige von sechs Sekunden. Geben Sie Namen oder Teile davon durch Kommas getrennt ein. Ohne englische Übersetzung erscheint der deutsche Text."),rows,add);
    function append(note) {
      const row=node("fieldset"), remove=node("button","Hinweis entfernen");
      row.append(node("legend",note.title||"Neuer Hinweis"));
      const select=node("select");
      select.append(new Option("Auslöser hinzufügen …",""));
      for(const name of new Set(targets.filter(Boolean)))select.append(new Option(name,name));
      const fields=[["match","Auslöser",240],["icon","Symbol (Emoji)",16],["title","Überschrift",80],["subtitle","Unterüberschrift",120],["description","Beschreibung",600],
        ["titleEn","Heading (EN)",80],["subtitleEn","Subheading (EN)",120],["descriptionEn","Description (EN)",600]];
      const inputs={};
      for(const [key,label,max] of fields){
        const wrap=node("label"), input=node(key.startsWith("description")?"textarea":"input");
        wrap.className="field";inputs[key]=input;
        input.value=note[key]||"";input.maxLength=max;input.dataset.noticeKey=key;
        input.required=["match","title","description"].includes(key);
        input.oninput=()=>input.setCustomValidity(input.required && !(key==="match"?input.value.replaceAll(",",""):input.value).trim()?"Bitte füllen Sie dieses Feld aus.":"");
        wrap.append(node("span",label),input);row.append(wrap);
        if(key==="match")row.append(select);
      }
      select.onchange=()=>{
        if(select.value)inputs.match.value=[inputs.match.value,select.value].filter(Boolean).join(", ");
        inputs.match.oninput();select.value="";
      };
      remove.type="button";remove.className="btn ghost";remove.onclick=()=>{row.remove();add.disabled=false};
      row.append(remove);rows.append(row);add.disabled=rows.children.length>=20;
    }
    for(const note of list??defaults)append(note);
    add.onclick=()=>append({icon:"ℹ️"});
    box.readNotices=()=>Array.from(rows.children,row=>Object.fromEntries(Array.from(row.querySelectorAll("[data-notice-key]"),el=>[el.dataset.noticeKey,el.value.trim()])));
    return box;
  }
  let pending=null;
  function show(notes,en,done){
    if(!notes.length){done();return}
    if(pending)return;
    const dialog=node("dialog"), body=node("div"), actions=node("div"), cancel=node("button",en?"Cancel":"Abbrechen"),ok=node("button");
    dialog.className="power-popup";dialog.lang=en?"en":"de";
    dialog.setAttribute("aria-labelledby","power-heading");
    actions.className="power-actions";cancel.className="btn";ok.className="btn primary";
    actions.append(cancel,ok);dialog.append(body,actions);document.body.append(dialog);
    let index=0,remaining=6000,last=performance.now(),timer;
    function finish(){
      clearInterval(timer);document.removeEventListener("visibilitychange",visibility);
      dialog.close();dialog.remove();pending=null;
    }
    function tick(){
      const now=performance.now();
      if(!document.hidden)remaining=Math.max(0,remaining-Math.min(250,now-last));
      last=now;ok.disabled=remaining>0;
      const label=remaining?"Okay ("+Math.ceil(remaining/1000)+" s)":"Okay";
      if(ok.textContent!==label)ok.textContent=label;
    }
    function visibility(){last=performance.now()}
    function display(){
      const note=notes[index],text=k=>en&&note[k+"En"]||note[k];
      const title=node("h2",text("title"));title.id="power-heading";
      const icon=node("div",note.icon);icon.className="power-symbol";icon.setAttribute("aria-hidden","true");
      body.replaceChildren(icon,title,node("strong",text("subtitle")),node("p",text("description")));
      if(notes.length>1)body.append(node("small",(index+1)+" / "+notes.length));
      remaining=6000;last=performance.now();tick();dialog.scrollTop=0;
    }
    pending=finish;cancel.onclick=finish;dialog.oncancel=e=>{e.preventDefault();finish()};
    ok.onclick=()=>{if(remaining>0||document.hidden)return;if(++index<notes.length)display();else{finish();done()}};
    display();dialog.showModal();document.addEventListener("visibilitychange",visibility);timer=setInterval(tick,100);
  }
  return {defaults,matching,editor,show,cancel:()=>pending?.(),get open(){return !!pending}};
})();
