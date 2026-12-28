// Questions and notices inside the page. A native confirm() or alert() freezes the page, and with it the DMX frames
// it sends every 40 ms: the output watchdog then ends the session. Use these wherever the output may be running.
import {attachIcon} from "./icons.mjs";

let closeCurrent=null;

function open(text,{yes,cancel,secret=null}) {
  closeCurrent?.();
  return new Promise(resolve=>{
    const dialog=document.createElement("dialog"),form=document.createElement("form"),actions=document.createElement("div");
    dialog.className="lp-local-dialog";
    const [question,...details]=text.split("\n").filter(Boolean);
    const heading=document.createElement("h2");
    heading.textContent=question;
    dialog.setAttribute("aria-label",question);
    form.append(heading,...details.map(line=>{
      const paragraph=document.createElement("p");
      paragraph.textContent=line;
      return paragraph;
    }));
    let settled=false;
    const finish=answer=>{
      if (settled) return;
      settled=true;
      closeCurrent=null;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(answer);
    };
    closeCurrent=()=>finish(false);
    let field=null,problem=null;
    if (secret) {
      const row=document.createElement("label");
      field=Object.assign(document.createElement("input"),{type:"password",autocomplete:"current-password",required:true,maxLength:256});
      problem=document.createElement("p");
      problem.className="lp-dialog-problem";
      problem.setAttribute("role","alert");
      row.append(document.createTextNode(secret.label),field);
      form.append(row,problem);
    }
    actions.className="lp-dialog-actions";
    if (cancel) {
      const back=document.createElement("button");
      back.type="button";
      back.textContent="Abbrechen";
      attachIcon(back,"close");
      back.addEventListener("click",()=>finish(false));
      actions.append(back);
    }
    const confirm=document.createElement("button");
    confirm.textContent=yes;
    confirm.className="lk-primary";
    actions.append(confirm);
    form.append(actions);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      if (!secret) return finish(true);
      const value=field.value;
      confirm.disabled=field.disabled=true;
      problem.textContent="Passwort wird geprüft …";
      try {await secret.check(value);finish(true);}
      catch (error) {if (settled) return;confirm.disabled=field.disabled=false;field.value="";problem.textContent=error.message;field.focus();}
    });
    // A key still held from opening the question must not answer it.
    dialog.addEventListener("keydown",event=>{if (event.repeat) event.preventDefault();});
    dialog.addEventListener("close",()=>finish(false));
    dialog.append(form);
    (document.getElementById("lps") || document.body).append(dialog);
    dialog.showModal();
    (field ?? confirm).focus();
  });
}

/**
 * Asks for a password. check(password) throws an error with the reason when it is wrong; the question then stays open.
 * Resolves to true when it was right, to false when the person gave up.
 */
export function askSecret(text,{yes="OK",label="Passwort",check}) {
  const answer=open(text,{yes,cancel:true,secret:{label,check}});
  return answer;
}
/** Resolves to true only after an explicit confirmation. The state may have changed meanwhile: check it again. */
export const ask=(text,yes="OK")=>open(text,{yes,cancel:true});
export const tell=text=>open(text,{yes:"OK",cancel:false});
