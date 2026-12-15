import {localize,uiLanguage,uiLocale} from "./i18n.mjs";
import {protocolTypes,protocolTargetName} from "./protocol-model.mjs";
import {mountQrScanner} from "./scan-qr.mjs";

const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text ?? ""});
function button(title,action) {
  const node = el("button",title);
  node.type = "button";
  node.addEventListener("click",action);
  return node;
}
function group(tag,className,...children) {
  const node = el(tag);
  node.className = className;
  node.append(...children);
  return node;
}
const codeUrl = /^[A-Za-z0-9_-]{43}$/;
const time = new Intl.DateTimeFormat(uiLocale,{timeZone:"Europe/Berlin",hour:"2-digit",minute:"2-digit"});

export function mountInspectionControls({inventory,portal,openExternal,selectAsset}) {
  const dialog = el("dialog");
  dialog.className = "pgb-protocol-editor pgb-inspection-dialog";
  const heading = el("h3");
  heading.id = "pgb-inspection-heading";
  dialog.setAttribute("aria-labelledby",heading.id);
  const close = button("Schließen",()=>dialog.close());
  const status = el("p");
  status.className = "pgb-protocol-status";
  status.setAttribute("role","status");
  const content = el("div");
  content.className = "pgb-inspection-content";
  dialog.append(heading,status,content,close);
  let generation = 0;
  let scanner;
  function show(title) {
    ++generation;
    scanner?.stop();
    scanner = null;
    heading.textContent = title;
    content.replaceChildren();
    notice("");
    if (!dialog.open) dialog.showModal();
    return generation;
  }
  function notice(message,error=false) {
    status.dataset.error = String(error);
    status.textContent = message;
  }
  dialog.addEventListener("close",()=>{
    if (dialog.open) return;
    generation++;
    scanner?.stop();
    scanner = null;
  });

  function externalLink(value) {
    const link = el("a","Prüfseite öffnen");
    link.href = value;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    if (openExternal) link.addEventListener("click",event=>{event.preventDefault();openExternal(value);});
    return link;
  }

  async function share({target,project,type,event}) {
    const current = show("Prüf-Link und QR-Code");
    const reference = el("strong",protocolTargetName(target));
    if (target) reference.dataset.localized = "";
    const targetType = el("select");
    const allowed = Object.entries(protocolTypes).filter(([id])=>target || !["inspection","maintenance"].includes(id));
    for (const [id,{title}] of allowed) targetType.add(Object.assign(el("option",title),{value:id}));
    targetType.value = allowed.some(([id])=>id===type) ? type : target ? "inspection" : "general";
    const address = el("select");
    const addressField = group("label","pgb-protocol-field",el("span","Webadresse"),address);
    const result = el("div");
    result.className = "pgb-inspection-content";
    const network = button("Prüf-Links freigeben",()=>toggle());
    const generate = button("Prüf-Link erstellen",()=>issue());
    const warning = el("p","Wer diesen Link hat, kann über eine sichere HTTPS-Seite ein Protokoll einreichen – mit jedem Handy mit Internet, ohne Konto und ohne IP-Adresse. Ein Link gilt zwei Stunden und ist einmal verwendbar. Dafür muss PGB Light im Synchronisationszentrum angemeldet sein.");
    const controls = group("div","pgb-protocol-actions",network,generate);
    content.append(reference,warning,group("label","pgb-protocol-field",el("span","Protokollart"),targetType),addressField,controls,result);
    let state;
    let pending = true;
    let active;
    const valid = ()=>generation === current && dialog.open;
    function render() {
      network.textContent = localize(state?.running ? "Prüf-Links sperren" : "Prüf-Links freigeben");
      network.disabled = pending;
      const selected = address.value;
      address.replaceChildren(...(state?.urls ?? []).map(url=>Object.assign(el("option",url),{value:url})));
      if (state?.urls.includes(selected)) address.value = selected;
      addressField.hidden = !state?.running;
      generate.disabled = pending || !address.value;
    }

    async function toggle() {
      if (pending) return;
      pending = true;
      render();
      notice("");
      try {
        state = await portal(state?.running ? "stop" : "start");
        if (valid() && !state.running) {
          result.replaceChildren();
          active = undefined;
          notice("Prüf-Links gesperrt. Neue Links lassen sich erst nach erneuter Freigabe erstellen.");
        }
      } catch (error) {if (valid()) notice(error.message,true);}
      finally {if (valid()) {pending=false;render();}}
    }

    async function issue() {
      if (pending || !address.value) return;
      const link = new URL(address.value);
      const selectedType = targetType.value;
      pending = true;
      render();
      notice("Prüf-Link wird erstellt …");
      try {
        if (active) await inventory("inspection-revoke",{token:active.token}).catch(error=>{if(error.status!==404) throw error;});
        const invitation = await inventory("inspection-issue",{target,project,type:selectedType,event});
        if (!valid()) return;
        active = invitation;
        link.searchParams.set("lang",uiLanguage);
        link.hash = invitation.token;
        const {image} = await portal("qr",{url:link.href,expires:new Date(invitation.expires).getTime()});
        if (!valid()) return;
        const code = Object.assign(el("img"),{src:image,alt:"QR-Code zur Prüfseite"});
        const url = Object.assign(el("input"),{value:link.href,readOnly:true});
        const copy = button("Prüf-Link kopieren",async ()=>{
          try {
            await navigator.clipboard.writeText(url.value);
            notice("Prüf-Link kopiert.");
          } catch {
            url.focus();
            url.select();
            notice("Der Link ist markiert und kann kopiert werden.");
          }
        });
        const revoke = button("Prüf-Link widerrufen",async ()=>{
          if (!active || active.token !== invitation.token) return;
          revoke.disabled = true;
          try {
            await inventory("inspection-revoke",{token:invitation.token});
            if (valid()) {
              result.replaceChildren();
              active = undefined;
              notice("Prüf-Link widerrufen.");
            }
          } catch (error) {if (valid()) {notice(error.message,true);revoke.disabled=false;}}
        });
        const expiry = el("p","Gültig bis");
        expiry.append(" ",el("time",time.format(invitation.expires)));
        result.replaceChildren(code,group("label","pgb-protocol-field",el("span","Prüf-Link"),url),expiry,
          group("div","pgb-protocol-actions",copy,externalLink(link.href),revoke));
        notice("");
      } catch (error) {if (valid()) notice(error.message,true);}
      finally {if (valid()) {pending=false;render();}}
    }

    render();
    try {state = await portal("status");}
    catch (error) {if (valid()) notice(error.message,true);}
    finally {if (valid()) {pending=false;render();}}
  }

  function scan(targets) {
    const current = show("QR-Code scannen");
    const matches = el("div");
    matches.className = "pgb-inspection-content";
    scanner = mountQrScanner({async onCode(value) {
      matches.replaceChildren();
      if (/^https?:\/\//i.test(value)) {
        const link = new URL(value);
        if (link.protocol !== "https:" || !/\/pruefung\/?$/.test(link.pathname) || !codeUrl.test(link.hash.slice(1)) || link.username || link.password) {
          throw Error("Der QR-Code enthält keinen PGB-Light-Prüf-Link.");
        }
        const address = el("code",link.host);
        address.dataset.localized = "";
        matches.append(address,externalLink(link.href));
        return;
      }
      const {ids} = await inventory("lookup",{value});
      if (current !== generation || !dialog.open) return;
      if (!ids.length) throw Error("Zu diesem Code wurde kein Inventarobjekt gefunden.");
      const choose = id=>{
        dialog.close();
        void selectAsset({kind:"asset",id});
      };
      if (ids.length === 1) choose(ids[0]);
      else matches.append(...ids.map(id=>{
        const target = targets.get("asset:"+id);
        const item = button(target ? protocolTargetName(target) : id,()=>choose(id));
        item.dataset.localized = "";
        return item;
      }));
    }});
    content.append(scanner.host,matches);
  }
  return {dialog,share,scan};
}
