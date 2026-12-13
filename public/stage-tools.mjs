export function mountStageTools(root,{isArranging,fixtures,selection,onSelect,onPositions}) {
  const field = name=>root.querySelector("[data-"+name+"]");
  const surface = field("stage-hits");
  const edit = change=>{
    const current = fixtures();
    const selected = selection();
    change(selected.map(index=>current[index]));
    onPositions(selected);
  };
  const corners = (a,b)=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
  const clamp = value=>Math.min(100,Math.max(0,value));
  let marquee;

  function point(event) {
    const bounds = surface.getBoundingClientRect();
    return [clamp(100*(event.clientX-bounds.left)/bounds.width),clamp(100*(event.clientY-bounds.top)/bounds.height)];
  }
  surface.addEventListener("pointerdown",event=>{
    if (!isArranging() || event.button!==0 || event.target.closest("button")) return;
    const box = document.createElement("span");
    box.className = "pgb-stage-box";
    marquee = {box,start:point(event),id:event.pointerId};
    surface.append(box);
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener("pointermove",event=>{
    if (marquee?.id!==event.pointerId) return;
    const [x,y,right,bottom] = corners(marquee.start,point(event));
    Object.assign(marquee.box.style,{left:x+"%",top:y+"%",width:(right-x)+"%",height:(bottom-y)+"%"});
  });
  surface.addEventListener("pointerup",event=>{
    if (marquee?.id!==event.pointerId) return;
    const [x,y,right,bottom] = corners(marquee.start,point(event));
    if (right-x<1 && bottom-y<1) return;
    const next = new Set(event.shiftKey || event.ctrlKey || event.metaKey ? selection() : []);
    fixtures().forEach((item,index)=>{if (item.x>=x && item.x<=right && item.y>=y && item.y<=bottom) next.add(index);});
    onSelect(next);
  });
  surface.addEventListener("lostpointercapture",event=>{
    if (marquee?.id!==event.pointerId) return;
    marquee.box.remove();
    marquee = null;
  });
  for (const [suffix,axis] of [["align-x","x"],["align-y","y"]]) field("stage-"+suffix).addEventListener("click",()=>edit(items=>{
    const target = Math.round(items.reduce((sum,item)=>sum+item[axis],0)/items.length);
    for (const item of items) item[axis] = target;
  }));
  field("stage-spread").addEventListener("click",()=>edit(items=>{
    const ordered = [...items].sort((a,b)=>a.x-b.x);
    const first = ordered[0].x;
    const step = (ordered.at(-1).x-first)/(ordered.length-1);
    ordered.forEach((item,index)=>item.x=Math.round(first+step*index));
  }));
  field("stage-rotate").addEventListener("click",()=>edit(items=>{
    for (const item of items) item.rotation = ((item.rotation || 0)+15)%360;
  }));

  return {
    selection(size) {
      for (const [name,min] of [["stage-align-x",2],["stage-align-y",2],["stage-spread",3],["stage-rotate",1]]) field(name).disabled = size<min;
    }
  };
}
