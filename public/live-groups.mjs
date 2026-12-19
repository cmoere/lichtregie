import {attachIcon} from "./icons.mjs";

export function mountGroupMixer(section, canMix) {
  const panel = section.querySelector("[data-group-faders]");
  const mix = {levels:new Map(),flash:new Set(),solo:new Set()};
  const controls = new Map();
  function clearFlash() {
    mix.flash.clear();
    for (const button of panel.querySelectorAll("[data-flash]")) button.setAttribute("aria-pressed","false");
  }
  window.addEventListener("blur",clearFlash);

  function render(groups) {
    section.hidden = !groups.length;
    for (const key of mix.levels.keys()) if (!groups.includes(key)) mix.levels.delete(key);
    for (const key of mix.solo) if (!groups.includes(key)) mix.solo.delete(key);
    clearFlash();
    controls.clear();
    panel.replaceChildren(...groups.map(group=>{
      const row = document.createElement("section");
      row.className = "pgb-group-control";
      const label = document.createElement("label");
      label.textContent = group;
      const range = document.createElement("input");
      const number = document.createElement("input");
      for (const [input,type,name] of [[range,"range","Gruppenmaster"],[number,"number","Prozent"]]) {
        Object.assign(input,{type,min:"0",max:"100",value:String(mix.levels.get(group) ?? 100)});
        input.setAttribute("aria-label",group+" "+name);
      }
      label.append(range);
      const unit = document.createElement("span");
      unit.textContent = "%";
      function set(value) {
        if (!canMix() || !Number.isFinite(value)) return;
        const next = Math.min(100,Math.max(0,Math.round(value)));
        mix.levels.set(group,next);
        range.value = number.value = String(next);
      }
      controls.set(group,set);
      range.addEventListener("input",()=>set(range.valueAsNumber));
      number.addEventListener("change",()=>set(number.valueAsNumber));
      const flash = document.createElement("button");
      flash.type = "button";
      flash.textContent = "Flash";
      flash.dataset.flash = "";
      flash.title = "Gruppenmaster halten und vorübergehend auf 100 % setzen";
      function hold(active) {
        if (active && !canMix()) return;
        if (active) mix.flash.add(group);
        else mix.flash.delete(group);
        flash.setAttribute("aria-pressed",String(active));
      }
      hold(false);
      flash.addEventListener("pointerdown",event=>{
        if (event.button !== 0) return;
        flash.setPointerCapture(event.pointerId);
        hold(true);
      });
      for (const event of ["pointerup","lostpointercapture","pointercancel","blur"]) flash.addEventListener(event,()=>hold(false));
      for (const [event,active] of [["keydown",true],["keyup",false]]) flash.addEventListener(event,key=>{
        if (![" ","Enter"].includes(key.key)) return;
        key.preventDefault();
        hold(active);
      });
      const solo = document.createElement("button");
      solo.type = "button";
      solo.textContent = "Solo";
      solo.title = "Helligkeit außerhalb der gewählten Gruppen absenken";
      attachIcon(solo,"faders");
      solo.setAttribute("aria-pressed",String(mix.solo.has(group)));
      solo.addEventListener("click",()=>{
        if (!canMix()) return;
        if (mix.solo.has(group)) mix.solo.delete(group);
        else mix.solo.add(group);
        solo.setAttribute("aria-pressed",String(mix.solo.has(group)));
      });
      row.append(label,number,unit,flash,solo);
      return row;
    }));
    setEnabled(canMix());
  }
  function setEnabled(enabled) {
    for (const node of panel.querySelectorAll("input,button")) node.disabled = !enabled;
    if (!enabled) clearFlash();
  }
  function reset() {
    mix.solo.clear();
    mix.levels.clear();
    clearFlash();
    render([...panel.querySelectorAll("label")].map(label=>label.textContent));
  }
  return {render,setEnabled,mix,reset,setLevel:(group,value)=>controls.get(group)?.(value)};
}
