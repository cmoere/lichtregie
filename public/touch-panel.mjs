import {attachIcon} from "./icons.mjs";
import {localize} from "./i18n.mjs";

export function mountTouchPanel(trigger, host, {request, snapshot, apply, onError}) {
  let running;
  let interval;
  let pending = false;
  const ask = (action,body) => request("/touch-control",{action,body});
  const element = (tag,text) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const button = (text,action,icon) => {
    const node = element("button",text);
    node.type = "button";
    node.addEventListener("click",action);
    return attachIcon(node,icon);
  };

  async function stop() {
    clearInterval(interval);
    running = null;
    try { await ask("stop"); }
    catch (error) { onError(error.message); }
    if (!host.hidden) void render();
  }

  async function poll() {
    if (!running || pending) return;
    const current = running;
    const live = snapshot();
    if (current.session !== live.session) { void stop(); return; }
    const cueIds = live.cues.filter(cue=>current.cues.get(cue.id) === cue.revision).map(cue=>cue.id);
    const faders = live.faders.filter(fader=>current.faders.has(fader.id));
    pending = true;
    try {
      const {running:active,commands} = await ask("poll",{ready:live.ready,cues:cueIds,faders,active:live.active});
      if (running !== current) return;
      if (!active) { void stop(); return; }
      const after = snapshot();
      if (!after.ready || after.session !== current.session) return;
      for (const command of commands) {
        if (command.kind === "cue" && !after.cues.some(cue=>cue.id===command.id && current.cues.get(cue.id)===cue.revision)) continue;
        if (command.kind === "fader" && (!current.faders.has(command.id) || !after.faders.some(fader=>fader.id===command.id))) continue;
        apply(command);
      }
    } catch (error) {
      if (running === current) {
        onError(error.message);
        void stop();
      }
    } finally { pending = false; }
  }

  function showConnection(connection) {
    const title = element("h3","iPad-Steuerung freigegeben");
    const explanation = element("p","Scannen Sie den QR-Code mit dem iPad im selben WLAN. Vergleichen Sie bei der Zertifikatsprüfung den Fingerabdruck des Lichtrechners.");
    const image = Object.assign(element("img"),{width:180,height:180});
    const link = Object.assign(element("input"),{readOnly:true});
    link.setAttribute("aria-label",localize("Persönlicher Freigabelink"));
    link.addEventListener("focus",()=>link.select());
    const fingerprint = element("code",connection.fingerprint);
    const choose = element("label","Berechtigung für diesen QR-Code");
    const role = element("select");
    role.append(new Option(localize("Nur Ansicht"),"view"),new Option(localize("Szenen und Fader steuern"),"control"));
    choose.append(role);
    const update = () => {
      const viewer = role.value==="view";
      image.src = viewer ? connection.viewerQr : connection.qr;
      image.alt = localize(viewer ? "Nur Ansicht" : "Szenen und Fader steuern");
      link.value = viewer ? connection.viewerUrl : connection.url;
    };
    role.addEventListener("change",update);
    update();
    const hint = element("p","Beide Links gelten bis zum Ende der Freigabe. Die Auswahl ändert nur den angezeigten Code.");
    host.replaceChildren(title,explanation,choose,image,link,hint,fingerprint,button("Freigabe beenden",()=>void stop(),"stop"));
  }

  async function render() {
    if (running || host.hidden) return;
    const live = snapshot();
    const title = element("h3","iPad-Steuerung");
    if (!live.ready) {
      host.replaceChildren(title,element("p","Starte vor Ort die DMX-Ausgabe und gib das Licht frei, um eine iPad-Seite einzurichten."),
        button("Neu laden",()=>void render(),"refresh"));
      return;
    }

    host.replaceChildren(title,element("p","Netzwerkanschlüsse werden gesucht …"));
    try {
      const {addresses} = await ask("status");
      if (host.hidden) return;
      if (!addresses.length) {
        host.replaceChildren(title,element("p","Es ist keine private IPv4-Netzwerkadresse für die iPad-Steuerung vorhanden."),
          button("Neu laden",()=>void render(),"refresh"));
        return;
      }
      const form = element("form");
      const addressLabel = element("label","Netzwerkadresse des Lichtrechners");
      const select = element("select");
      select.replaceChildren(...addresses.map(address=>new Option(address,address)));
      addressLabel.append(select);
      form.append(addressLabel);
      const checked = {cues:new Map(),faders:new Map()};
      for (const [key,label] of [["cues","Szenen freigeben"],["faders","Fader freigeben"]]) {
        const group = element("fieldset");
        group.append(element("legend",label));
        if (!live[key].length) group.append(element("p","Keine Bedienelemente verfügbar."));
        for (const item of live[key]) {
          const option = element("label",item.name);
          const control = Object.assign(element("input"),{type:"checkbox"});
          option.prepend(control);
          group.append(option);
          checked[key].set(item,control);
        }
        form.append(group);
      }
      const note = element("p");
      note.setAttribute("role","status");
      const start = element("button","Freigabelink erstellen");
      attachIcon(start,"qr");
      let saved;
      try {saved=JSON.parse(localStorage.getItem("pgbTouchNotices")||"null")} catch {}
      const editor=PgbNotices.editor(saved,[...live.cues,...live.faders].map(item=>item.name));
      form.append(editor,start,note);
      form.addEventListener("submit",async event=>{
        event.preventDefault();
        if (start.disabled) return;
        start.disabled = true;
        const selected = key => [...checked[key]].filter(([,control])=>control.checked).map(([item])=>item);
        const cues = selected("cues");
        const faders = selected("faders");
        try {
          const notices=editor.readNotices();
          const connection = await ask("start",{address:select.value,notices,
            cues:cues.map(({id,name})=>({id,name})),faders:faders.map(({id,name})=>({id,name}))});
          try { localStorage.setItem("pgbTouchNotices",JSON.stringify(notices)) } catch {}
          running = {session:live.session,cues:new Map(cues.map(cue=>[cue.id,cue.revision])),faders:new Set(faders.map(fader=>fader.id))};
          showConnection(connection);
          interval = setInterval(poll,300);
          void poll();
        } catch (error) {
          note.textContent = error.message;
          start.disabled = false;
        }
      });
      host.replaceChildren(title,element("p","Wählen Sie die Szenentasten und Fader aus, die auf dem iPad sichtbar sein sollen."),form);
    } catch (error) {
      host.replaceChildren(title,element("p",error.message),button("Neu laden",()=>void render(),"refresh"));
    }
  }

  trigger.setAttribute("aria-expanded","false");
  trigger.addEventListener("click",()=>{
    host.hidden = !host.hidden;
    trigger.setAttribute("aria-expanded",String(!host.hidden));
    if (!host.hidden) void render();
  });
  attachIcon(trigger,"monitor");
}
