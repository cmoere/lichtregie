const object = value => Boolean(value && typeof value==="object" && !Array.isArray(value));
function equal(left,right) {
  if (Object.is(left,right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) return left.length===right.length && left.every((item,index)=>equal(item,right[index]));
  if (!object(left) || !object(right)) return false;
  const keys=Object.keys(left);
  return keys.length===Object.keys(right).length && keys.every(key=>Object.hasOwn(right,key) && equal(left[key],right[key]));
}
const safeKey = key => !["__proto__","constructor","prototype"].includes(key);
const ids = items => items.map(item=>item.id);

export function mergeShows(base,local,remote,choices={}) {
  if (!base || !local || !remote) throw Error("Für die Zusammenführung fehlt die gemeinsame Ausgangsfassung.");
  const conflicts=[];
  function conflict(path,before,mine,theirs) {
    const key=JSON.stringify(path);
    if (choices[key]==="local") return mine;
    if (choices[key]==="remote") return theirs;
    conflicts.push({key,path,before,local:mine,remote:theirs});
    return mine;
  }
  const fixtureOrder=ids(base.fixtures);
  if (!local.showId || local.showId!==remote.showId || base.showId!==local.showId ||
      ![local,remote].every(value=>equal(ids(value.fixtures),fixtureOrder) && value.cueListId===base.cueListId)) {
    return {project:conflict(["Projekt und Gerätezuordnung"],base,local,remote),conflicts};
  }
  function merge(before,mine,theirs,path) {
    if (equal(mine,theirs) || equal(before,theirs)) return mine;
    if (equal(before,mine)) return theirs;
    if (object(before) && object(mine) && object(theirs)) {
      const keys=new Set([...Object.keys(before),...Object.keys(mine),...Object.keys(theirs)]);
      return Object.fromEntries([...keys].filter(safeKey).flatMap(key=>{
        const result=merge(before[key],mine[key],theirs[key],[...path,key]);
        return result===undefined ? []:[[key,result]];
      }));
    }
    if ([before,mine,theirs].every(Array.isArray) && ["cues","presets","cueLists","fixtures","macros","layers","markers","aimTargets","cables"].includes(path.at(-1)) &&
        [before,mine,theirs].every(items=>items.every(item=>object(item) && typeof item.id==="string"))) {
      const baseOrder=ids(before),mineOrder=ids(mine),theirOrder=ids(theirs);
      const order=merge(baseOrder,mineOrder,theirOrder,[...path,"Reihenfolge"]);
      const map=items=>new Map(items.map(item=>[item.id,item]));
      const [old,localItems,remoteItems]=[before,mine,theirs].map(map);
      return [...new Set([...order,...mineOrder,...theirOrder])].flatMap(id=>{
        const result=merge(old.get(id),localItems.get(id),remoteItems.get(id),[...path,id]);
        return result===undefined ? []:[result];
      });
    }
    if ([before,mine,theirs].every(Array.isArray) && path.at(-1)==="lights" && before.length===mine.length && mine.length===theirs.length) {
      return before.map((value,index)=>merge(value,mine[index],theirs[index],[...path,fixtureOrder[index] ?? index]));
    }
    if (["revision","cueListRevision"].includes(path.at(-1)) && [before,mine,theirs].every(Number.isSafeInteger)) return Math.max(mine,theirs)+1;
    return conflict(path,before,mine,theirs);
  }
  return {project:merge(base,local,remote,[]),conflicts};
}
