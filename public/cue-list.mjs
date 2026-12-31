// The order of a cuelist with its groups. `item.cues` stays the plain order the light follows; the groups only divide it
// for the eye: item.groups = [{id, name, closed, cues: [ids], before}]. Pure functions, everything else works with a tree:
// [{cue}] and [{group, cues}] one after the other.
const uid = () => crypto.randomUUID().toUpperCase(), clone = value => structuredClone(value);

/** A page is a list when it was made as one, or when a cuelist is all there is on it (as in imported projects). */
export function isListPage(page) {
  const only = page?.items.length === 1 && page.items[0].kind === "cuelist";
  return page?.kind === "buttons" ? false : Boolean(only);
}
export const listOf = page => page?.items.find(item => item.kind === "cuelist") ?? null;

/** Cues and groups in their order. A group whose cues were torn apart elsewhere keeps the first part. */
export function treeOf(item) {
  const groups = Array.isArray(item.groups) ? item.groups.filter(group => group?.id) : [], owner = new Map(), used = new Set(), tree = [];
  for (const group of groups) for (const id of group.cues ?? []) if (!owner.has(id)) owner.set(id, group);
  let open = null;
  for (const id of item.cues) {
    const group = owner.get(id) ?? null;
    if (group && open?.group === group) { open.cues.push(id); continue; }
    if (group && !used.has(group.id)) { used.add(group.id); open = {group, cues: [id]}; tree.push(open); continue; }
    open = null;
    tree.push({cue: id});
  }
  // Empty groups stand before the cue they were made for, otherwise at the end.
  for (const group of groups) if (!used.has(group.id)) {
    const at = group.before ? tree.findIndex(node => node.cue === group.before || node.cues?.[0] === group.before || node.group?.id === group.before) : -1;
    tree.splice(at < 0 ? tree.length : at, 0, {group, cues: []});
  }
  return tree;
}
export function storeTree(item, tree) {
  item.cues = tree.flatMap(node => node.group ? node.cues : [node.cue]);
  const groups = tree.flatMap((node, index) => {
    if (!node.group) return [];
    const {before: _, ...group} = node.group, next = tree[index + 1];
    return [{...group, cues: [...node.cues], ...(node.cues.length || !next ? {} : {before: next.group?.id ?? next.cue})}];
  });
  if (groups.length) item.groups = groups; else delete item.groups;
  if (item.skip) { item.skip = item.skip.filter(id => item.cues.includes(id)); if (!item.skip.length) delete item.skip; }
}
/** Lines as they are shown: {id, kind, index (of the cue in the plain order), group, closed}. query: only names with this text. */
export function linesOf(item, names = () => "", query = "") {
  const words = query.trim().toLocaleLowerCase(), hit = text => !words || String(text ?? "").toLocaleLowerCase().includes(words), lines = [];
  let index = 0;
  for (const node of treeOf(item)) {
    if (!node.group) { const at = index++; if (hit(names(node.cue))) lines.push({id: node.cue, kind: "cue", index: at, group: null}); continue; }
    const all = hit(node.group.name), inside = node.cues.map(id => ({id, kind: "cue", index: index++, group: node.group.id})).filter(line => all || hit(names(line.id)));
    if (!all && !inside.length) continue;
    const closed = node.group.closed === true && !words;
    lines.push({id: node.group.id, kind: "group", name: node.group.name, count: node.cues.length, closed, first: node.cues.length ? index - node.cues.length : -1});
    if (!closed) lines.push(...inside);
  }
  return lines;
}

/** Takes lines out of the tree; a chosen group brings its cues along. */
function take(tree, ids) {
  const taken = [], rest = [];
  for (const node of tree) {
    if (ids.has(node.group?.id ?? node.cue)) { taken.push(node); continue; }
    if (!node.group) { rest.push(node); continue; }
    taken.push(...node.cues.filter(id => ids.has(id)).map(cue => ({cue})));
    rest.push({group: node.group, cues: node.cues.filter(id => !ids.has(id))});
  }
  return [taken, rest];
}
/** Puts nodes next to a line. place: {near: id or null, side: "before" | "after" | "inside"}; without a line at the end. */
function put(tree, nodes, {near = null, side = "after"} = {}) {
  const next = [...tree], top = next.findIndex(node => (node.group?.id ?? node.cue) === near);
  if (top >= 0) {
    if (side === "inside" && next[top].group && nodes.every(node => !node.group)) next[top] = {...next[top], cues: [...nodes.map(node => node.cue), ...next[top].cues]};
    else next.splice(top + (side === "before" ? 0 : 1), 0, ...nodes);
    return next;
  }
  const holder = next.findIndex(node => node.group && node.cues.includes(near));
  if (holder < 0) return [...next, ...nodes];
  // A group cannot lie in a group: it goes behind it.
  if (nodes.some(node => node.group)) { next.splice(holder + 1, 0, ...nodes); return next; }
  const cues = [...next[holder].cues];
  cues.splice(cues.indexOf(near) + (side === "before" ? 0 : 1), 0, ...nodes.map(node => node.cue));
  next[holder] = {...next[holder], cues};
  return next;
}

export function moveLines(item, ids, place) {
  const wanted = new Set(ids);
  if (wanted.has(place?.near)) return false;
  const [taken, rest] = take(treeOf(item), wanted);
  if (!taken.length) return false;
  storeTree(item, put(rest, taken, place));
  return true;
}
export function insertCues(item, cues, place) { storeTree(item, put(treeOf(item), cues.map(cue => ({cue})), place)); }
/** New group: around the chosen cues, or empty next to a line. Returns its ID. */
export function groupLines(item, name, ids = [], place = null) {
  const group = {id: uid(), name}, wanted = new Set(ids), tree = treeOf(item);
  const inside = tree.flatMap(node => node.group ? wanted.has(node.group.id) ? node.cues : node.cues.filter(id => wanted.has(id)) : wanted.has(node.cue) ? [node.cue] : []);
  if (!inside.length) { storeTree(item, put(tree, [{group, cues: []}], place ?? {})); return group.id; }
  // The group takes the place of the first chosen line.
  const at = tree.findIndex(node => node.group ? wanted.has(node.group.id) || node.cues.some(id => wanted.has(id)) : wanted.has(node.cue)), marker = {marker: true};
  const holder = tree[at], early = holder.group && !wanted.has(holder.group.id) && holder.cues.indexOf(inside[0]) > 0;
  const marked = [...tree.slice(0, at + (early ? 1 : 0)), marker, ...tree.slice(at + (early ? 1 : 0))], gone = new Set(inside);
  storeTree(item, marked.flatMap(node => node.marker ? [{group, cues: inside}] : node.group ? wanted.has(node.group.id) ? [] : [{group: node.group, cues: node.cues.filter(id => !gone.has(id))}] : gone.has(node.cue) ? [] : [node]));
  return group.id;
}
export function ungroupLines(item, ids) { const wanted = new Set(ids); storeTree(item, treeOf(item).flatMap(node => node.group && wanted.has(node.group.id) ? node.cues.map(cue => ({cue})) : [node])); }
export function changeGroup(item, id, values) { const tree = treeOf(item), node = tree.find(entry => entry.group?.id === id); if (!node) return false; node.group = {...node.group, ...values}; if (node.group.closed === false) delete node.group.closed; storeTree(item, tree); return true; }

/** Copies lines with cues of their own right behind them (or at a place). Returns the IDs of the new lines. */
export function copyLines(program, item, ids, place = null) {
  const clip = clipLines(program, item, ids);
  if (!clip) return [];
  const last = linesOf(item).filter(line => ids.includes(line.id)).at(-1);
  return pasteLines(program, item, clip, place ?? {near: last?.id ?? null, side: "after"});
}
export function clipLines(program, item, ids) {
  const [taken] = take(treeOf(item), new Set(ids)), cues = {};
  for (const node of taken) for (const id of node.group ? node.cues : [node.cue]) if (program.cues[id]) cues[id] = clone(program.cues[id]);
  return Object.keys(cues).length || taken.length ? {nodes: clone(taken), cues} : null;
}
export function pasteLines(program, item, clip, place) {
  const fresh = id => {
    const next = uid(), copy = clone(clip.cues[id]);
    delete copy.shortcut; delete copy.scene;
    program.cues[next] = copy;
    return next;
  };
  const nodes = clip.nodes.flatMap(node => node.group ? [{group: {...node.group, id: uid()}, cues: node.cues.filter(id => clip.cues[id]).map(fresh)}] : clip.cues[node.cue] ? [{cue: fresh(node.cue)}] : []);
  storeTree(item, put(treeOf(item), nodes, place));
  numberAfter(program, item, nodes.flatMap(node => node.group ? node.cues : [node.cue]));
  return nodes.map(node => node.group?.id ?? node.cue);
}
/** Removes lines; a group goes with its cues. Returns the cue IDs that left the list. */
export function removeLines(item, ids) {
  const [taken, rest] = take(treeOf(item), new Set(ids));
  storeTree(item, rest);
  return taken.flatMap(node => node.group ? node.cues : [node.cue]);
}

/* ---------- numbers in front of the names: "010 Lied" ---------- */
const numbered = /^(\d+)([\s.:)–-]+)(.*)$/;
const write = (number, long, between, rest) => `${String(number).padStart(long, "0")}${between}${rest}`.slice(0, 60);
/** Counts up from the number of the first chosen cue. */
export function renumber(program, item, ids) {
  const wanted = new Set(ids), list = item.cues.filter(id => wanted.has(id) && program.cues[id]), first = numbered.exec(program.cues[list[0]]?.name ?? "");
  const start = first ? Number(first[1]) : 1, long = first ? first[1].length : 3, between = first?.[2] ?? " ";
  list.forEach((id, index) => { const cue = program.cues[id]; cue.name = write(start + index, long, between, numbered.exec(cue.name)?.[3] ?? cue.name); });
}
export function stripNumbers(program, item, ids) { for (const id of item.cues) if (ids.includes(id) && program.cues[id]) { const rest = numbered.exec(program.cues[id].name)?.[3]; if (rest) program.cues[id].name = rest; } }
/** New cues behind a numbered one get the next numbers. */
export function numberAfter(program, item, ids) {
  for (const id of ids) {
    const before = item.cues[item.cues.indexOf(id) - 1], last = numbered.exec(program.cues[before]?.name ?? ""), cue = program.cues[id];
    if (last && cue) cue.name = write(Number(last[1]) + 1, last[1].length, last[2], numbered.exec(cue.name)?.[3] ?? cue.name);
  }
}

// Resolve IDs against this project. Drag data never supplies executable cue content.
export function draggedLines(program,entry) {
  if (!Array.isArray(entry?.ids) || typeof entry.list!=="string") return null;
  const list=program.pages.flatMap(page=>page.items).find(item=>item.kind==="cuelist" && item.id===entry.list);
  return list ? clipLines(program,list,entry.ids) : null;
}

export function dropCueButtons(program,page,entry,x,y) {
  const clip=draggedLines(program,entry);
  if (!clip || !Number.isFinite(x) || !Number.isFinite(y)) return [];
  const added=[];
  for(const node of clip.nodes) for (const id of node.group ? node.cues : [node.cue]) {
    const copy=clip.cues[id];
    if (!copy) continue;
    const cue=uid(), itemId=uid(), index=added.length;
    delete copy.shortcut;
    delete copy.scene;
    program.cues[cue]=copy;
    const rect={x:Math.max(0,x-60)+130*(index%5),y:Math.max(0,y-20)+50*Math.floor(index/5),width:120,height:40};
    while(page.items.some(item=>item.rect && item.kind!=="frame" && rect.x<item.rect.x+item.rect.width &&
      rect.x+rect.width>item.rect.x && rect.y<item.rect.y+item.rect.height && rect.y+rect.height>item.rect.y)) rect.y+=50;
    page.items.push({id:itemId,kind:"button",cue,behavior:"toggle",rect,color:null});
    added.push(itemId);
  }
  return added;
}

export function copyModifiers(source,target={}) {
  for (const key of ["controls","controlBounds","modifiers"]) {
    if (source[key]===undefined) delete target[key];
    else target[key]=clone(source[key]);
  }
  return target;
}
