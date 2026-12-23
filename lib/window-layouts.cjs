"use strict";

const {readFileSync, writeFileSync, renameSync} = require("node:fs");
const {join} = require("node:path");
const kinds = ["main", "monitor", "stage"];

function geometry(value) {
  if (!value || ![value.x, value.y, value.width, value.height].every(Number.isInteger) ||
      value.width < 1 || value.height < 1 || value.width > 32768 || value.height > 32768) return null;
  return {x:value.x,y:value.y,width:value.width,height:value.height,maximized:value.maximized===true};
}

function layout(value) {
  return Object.fromEntries(kinds.flatMap(kind => {
    const bounds = geometry(value?.[kind]);
    return bounds ? [[kind,bounds]] : [];
  }));
}

function read(path, fallback) {
  try { return JSON.parse(readFileSync(path,"utf8")) ?? fallback; }
  catch { return fallback; }
}

function createWindowLayouts(directory) {
  const file = join(directory,"pgb-light-window-layouts.json");
  const saved = read(file,{});
  const named = new Map(Object.entries(saved.named ?? {}).slice(0,40).map(([name,value])=>[name,layout(value)]));
  const previousMonitor = geometry(read(join(directory,"pgb-light-monitor.json"),null));
  let last = layout(saved.last);
  let active = named.has(saved.active) ? saved.active : null;
  let timer;

  function flush() {
    clearTimeout(timer);
    timer = null;
    const pending = file + ".new";
    writeFileSync(pending,JSON.stringify({last,active,named:Object.fromEntries(named)}),{mode:0o600});
    renameSync(pending,file);
  }

  return {
    get last() { return last; },
    previousMonitor,
    status() { return {active,names:[...named.keys()].sort((a,b)=>a.localeCompare(b))}; },
    remember(windows) {
      last = layout(windows);
      clearTimeout(timer);
      timer = setTimeout(()=>{try {flush();} catch (error) {console.error(error.message);}},220);
    },
    save(name, value) {
      if (typeof name !== "string" || !name.trim() || name.trim().length > 60) throw Error("Gib einen Namen mit höchstens 60 Zeichen ein.");
      name = name.trim();
      if (!named.has(name) && named.size >= 40) throw Error("Es können höchstens 40 Fensteranordnungen gespeichert werden.");
      named.set(name,layout(value));
      last = layout(value);
      active = name;
      flush();
    },
    select(name) {
      if (!named.has(name)) throw Error("Diese Fensteranordnung ist nicht mehr vorhanden.");
      active = name;
      last = layout(named.get(name));
      flush();
      return last;
    },
    remove(name) {
      named.delete(name);
      if (active === name) active = null;
      flush();
    },
    flush
  };
}

function visibleBounds(saved, defaults, workAreas) {
  const bounds = geometry(saved);
  if (!bounds) return {width:defaults.width,height:defaults.height};
  const visible = workAreas.find(area => bounds.x < area.x + area.width - 80 &&
    bounds.x + bounds.width > area.x + 80 && bounds.y >= area.y - 20 && bounds.y < area.y + area.height - 40);
  if (!visible) return {width:defaults.width,height:defaults.height};
  const width = Math.min(visible.width,Math.max(defaults.minWidth,bounds.width));
  const height = Math.min(visible.height,Math.max(defaults.minHeight,bounds.height));
  return {width,height,x:Math.min(Math.max(visible.x,bounds.x),visible.x+visible.width-width),
    y:Math.min(Math.max(visible.y,bounds.y),visible.y+visible.height-height)};
}

module.exports={createWindowLayouts,visibleBounds};
