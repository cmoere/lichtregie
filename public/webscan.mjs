// The four printed corners define a projective coordinate system on one plane.
const distance = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function measure(points, side=.18) {
  if(points.length!==6 || !points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)) || !Number.isFinite(side) || side<=0) return null;
  const [a,b,c,d,p,q]=points;
  const turns=[a,b,c,d].map((v,i,arr)=>{
    const u=arr[(i+1)%4], w=arr[(i+2)%4];
    return (u.x-v.x)*(w.y-u.y)-(u.y-v.y)*(w.x-u.x);
  });
  if(!turns.every(t=>t>64) && !turns.every(t=>t< -64)) return null;
  // Solve the eight coefficients for image -> unit square with pivoting.
  const rows=[a,b,c,d].flatMap(({x,y},i)=>{
    const u=Number(i===1||i===2),v=Number(i>=2);
    return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]];
  });
  for(let i=0;i<8;i++){
    let k=i;
    for(let j=i+1;j<8;j++) if(Math.abs(rows[j][i])>Math.abs(rows[k][i])) k=j;
    [rows[i],rows[k]]=[rows[k],rows[i]];
    const div=rows[i][i];
    if(Math.abs(div)<1e-10) return null;
    rows[i]=rows[i].map(v=>v/div);
    for(let j=0;j<8;j++) if(j!==i) {
      const factor=rows[j][i];
      rows[j]=rows[j].map((v,n)=>v-factor*rows[i][n]);
    }
  }
  const h=rows.map(r=>r[8]);
  const project=({x,y})=>{
    const z=h[6]*x+h[7]*y+1;
    return {x:(h[0]*x+h[1]*y+h[2])/z,y:(h[3]*x+h[4]*y+h[5])/z,z};
  };
  const u=project(p),v=project(q),z=project(a).z;
  if(u.z*z<=0||v.z*z<=0) return null;
  const meters=distance(u,v)*side;
  if(!Number.isFinite(meters)||meters<.01||meters>200) return null;
  return {meters:Math.round(meters*100)/100, caution:Math.min(...turns.map(Math.abs))<3600 || Math.max(distance(u,{x:.5,y:.5}),distance(v,{x:.5,y:.5}))>10};
}

// Find dark connected frames with a white aperture and a dark centre. Candidates always need review.
export function findMarker({width:w,height:h,data}) {
  const size=w*h,mask=new Uint8Array(size),todo=new Int32Array(size);
  let total=0;
  for(let i=0;i<size;i++) total+=data[i*4]+data[i*4+1]*2+data[i*4+2];
  const cut=Math.min(560,total/size*.63);
  for(let i=0;i<size;i++) mask[i]=Number(data[i*4]+data[i*4+1]*2+data[i*4+2]<cut);
  let best=null,area=0;
  for(let i=0;i<size;i++){
    if(mask[i]!==1) continue;
    let n=1,left=w,right=0,top=h,bottom=0;
    todo[0]=i;mask[i]=2;
    const ex=[Infinity,Infinity,Infinity,Infinity],pts=[];
    for(let j=0;j<n;j++){
      const index=todo[j],x=index%w,y=Math.floor(index/w);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      const scores=[x+y,y-x,-x-y,x-y];
      for(let k=0;k<4;k++) if(scores[k]<ex[k]){ex[k]=scores[k];pts[k]={x,y};}
      for(const next of [x?index-1:-1,x<w-1?index+1:-1,index-w,index+w]){
        if(mask[next]===1){todo[n++]=next;mask[next]=2;}
      }
    }
    const dx=right-left,dy=bottom-top;
    if(dx<22||dy<22||dx>2*dy||dy>2*dx||n<dx*dy*.14||n>dx*dy*.75||n<=area) continue;
    const dark=(u,v)=>mask[Math.round(top+v*dy)*w+Math.round(left+u*dx)]>0;
    if(!dark(.5,.5)||dark(.27,.5)||dark(.73,.5)||dark(.5,.27)||dark(.5,.73)) continue;
    if(measure([...pts,pts[0],pts[1]])){best=pts;area=n;}
  }
  return best;
}

export function markerPDF(){
  // PDF coordinates in points, A4. Outer side 180 mm, control line 100 mm.
  const content="q 2.83464567 0 0 2.83464567 0 0 cm 0 g 15 75 180 180 re f 1 g 35 95 140 140 re f 0 g 90 150 30 30 re f 55 42 100 0.6 re f 55 40 0.3 5 re f 154.7 40 0.3 5 re f Q\n"+
    "BT /F1 21 Tf 43 774 Td (LUMI WebScan    /    180 x 180 mm) Tj 12 TL /F1 11 Tf 0 -604 Td (A4   -   100%   -   Originalgroesse / Actual size) Tj 0 -17 Td (Schwarze Aussenecken markieren / Mark the outer black corners) Tj 144 -63 Td (100 mm) Tj ET\n";
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count 1 /Kids [3 0 R] >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","<< /Length "+content.length+" >>\nstream\n"+content+"endstream"];
  let pdf="%PDF-1.4\n",xref="xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((value,i)=>{xref+=String(pdf.length).padStart(10,"0")+" 00000 n \n";pdf+=(i+1)+" 0 obj\n"+value+"\nendobj\n";});
  return pdf+xref+"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+pdf.length+"\n%%EOF\n";
}

export function scanDimensions(raw){
  const room={};
  for(const key of ["width","depth","height"]){
    const value=raw?.[key];
    if(!Number.isFinite(value)||value<2||value>(key==="height"?60:200)) throw Error("Maße außerhalb des Planbereichs.");
    room[key]=Math.round(value*100)/100;
  }
  return room;
}

// Compare measurements, not sensor accuracy. Small rounding differences are expected.
export function compareScans(reference,current){
  const a=scanDimensions(reference), b=scanDimensions(current);
  const delta={}, issues=[];
  const close=(x,y)=>Math.abs(x-y)<=Math.max(.05,x*.02)+1e-8;
  for(const key of ["width","depth","height"]){
    delta[key]=Math.round(100*(b[key]-a[key]));
    if(!close(a[key],b[key]))issues.push(key);
  }
  return {delta,issues,swapped:issues.includes("width") && issues.includes("depth") && close(a.width,b.depth) && close(a.depth,b.width)};
}
