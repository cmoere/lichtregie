import test from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";

class Element extends EventTarget {
  constructor(tag) {super();Object.assign(this,{tag,children:[],dataset:{},open:false,textContent:""});}
  get ownerDocument() {return document;}
  append(...nodes) {this.children.push(...nodes);}
  prepend(...nodes) {this.children.unshift(...nodes);}
  setAttribute() {} focus() {}
  classList={add() {}};
  showModal() {this.open=true;}
  close() {this.open=false;this.dispatchEvent(new Event("close"));}
  remove() {page.children=page.children.filter(node=>node!==this);}
}
const page=new Element("div");
globalThis.document={createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),getElementById:()=>page,body:page};
const {ask,tell}=await import("../public/ask-dialog.mjs");
const shown=()=>page.children.at(-1);
const form=()=>shown().children[0];
const buttons=()=>form().children.at(-1).children.filter(node=>node.tag==="button");
const submit=()=>form().dispatchEvent(new Event("submit",{cancelable:true}));

test("Eine Rückfrage gilt nur nach ausdrücklicher Bestätigung als bejaht",async()=>{
  let answer=ask("Signal halten?\nLive-Befehle werden gesperrt.");
  assert.equal(form().children[0].textContent,"Signal halten?");
  assert.equal(form().children[1].textContent,"Live-Befehle werden gesperrt.");
  submit();
  assert.equal(await answer,true);
  assert.equal(page.children.length,0);

  answer=ask("Signal halten?");
  buttons()[0].dispatchEvent(new Event("click"));
  assert.equal(await answer,false);

  answer=ask("Signal halten?");
  shown().close();
  assert.equal(await answer,false);
});

test("Eine neue Rückfrage verwirft die offene, und eine gehaltene Taste bestätigt nichts",async()=>{
  const first=ask("Erste?"),second=ask("Zweite?");
  assert.equal(await first,false);
  assert.equal(page.children.length,1);
  const held=Object.assign(new Event("keydown",{cancelable:true}),{repeat:true});
  shown().dispatchEvent(held);
  assert.equal(held.defaultPrevented,true);
  submit();
  assert.equal(await second,true);
  const notice=tell("Hinweis");
  assert.equal(buttons().length,1);
  submit();
  await notice;
});

test("Blockierende Browserfenster bleiben auf Abläufe bei ausgeschalteter DMX-Ausgabe beschränkt",()=>{
  // Native dialogs freeze the page and end a running DMX output. Everything listed here checks first that the output is off.
  const allowed={"app.js":9,"lightkey-workspace.mjs":1,"project-library.mjs":2};
  const found={};
  for (const name of readdirSync(new URL("../public/",import.meta.url)).filter(name=>/\.m?js$/.test(name))) {
    const code=readFileSync(new URL("../public/"+name,import.meta.url),"utf8").replace(/^\s*\/\/.*$/gm,"");
    const count=[...code.matchAll(/(?:window\.|(?<![\w.]))(?:confirm|alert)\((?=\S)/g)].length;
    if (count) found[name]=count;
  }
  assert.deepEqual(found,allowed);
});
