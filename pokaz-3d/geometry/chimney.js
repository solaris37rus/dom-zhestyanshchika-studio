// Original, approximate visual meshes based on catalog forms. Millimetres, Y up.
const sub=(a,b)=>a.map((v,k)=>v-b[k]);
const add=(a,b)=>a.map((v,k)=>v+b[k]);
const mul=(a,n)=>a.map(v=>v*n);
const mix=(a,b,t)=>add(a,mul(sub(b,a),t));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const Y=[0,1,0];
const edges=n=>Array.from({length:n},(_,i)=>[i,(i+1)%n]);
const rest=(a,y)=>[a[0],y,a[2]];
const shift=(a,y)=>add(a,[0,y,0]);
const rectangle=(w,d,y)=>[[-w/2,y,-d/2],[-w/2,y,d/2],[w/2,y,d/2],[w/2,y,-d/2]];
const rgb={
  3005:"#672c36",5005:"#155591",6005:"#294c3a",7024:"#505860",8007:"#775244",
  8017:"#503832",9003:"#e5e6e2",9005:"#242628",3011:"#833438",7004:"#a1a5a9",
  7035:"#c4c6c3",1014:"#dfca9b",1015:"#e2d4b5",3009:"#74423d",8019:"#493936"
};
function create(color,metal=.65,rough=.37){return {v:[],i:[],color,metal,rough};}
function verts(part,a){const start=part.v.length/3;for(const p of a)part.v.push(...p);return start;}
function cap(part,offset,n,reverse=false){
 for(let k=1;k+1<n;k++)part.i.push(offset,...(reverse?[offset+k+1,offset+k]:[offset+k,offset+k+1]));
}
function quad(part,a,b,c,d){ const i=verts(part,[a,b,c,d]);part.i.push(i,i+1,i+2,i,i+2,i+3); }
function panel(part,face,t=.8){
 let n=norm(cross(sub(face[1],face[0]),sub(face[2],face[0])));
 t=part.sheet??t;
 let f=face.map(a=>sub(a,mul(n,t)));const a=verts(part,face),b=verts(part,f),k=face.length;
 cap(part,a,k);
 if(!part.coatedInside)for(let j=0;j<k-2;j++)(part.reverseFaces??=[]).push(part.i.length+j*3);
 cap(part,b,k,true);
 for(const [i,j] of edges(k))part.i.push(a+j,a+i,b+i,a+j,b+i,b+j);
}
function ring(part,w,d,y,w2,d2,y2,t=.85) {
 const a=rectangle(w,d,y),b=rectangle(w2,d2,y2);
 for(const [i,j] of edges(4))panel(part,[a[i],a[j],b[j],b[i]],t);
}
function bar(part,a,b,w,h,or=Y){
 const dir=norm(sub(b,a)); if(Math.hypot(...sub(b,a))<.0005)return;
 if(Math.abs(dot(dir,or))>.997)or=[1,0,0];
 const u=mul(norm(cross(dir,or)),w/2),v=mul(norm(cross(dir,u)),h/2);
 const pts=[add(u,v),sub(u,v),mul(add(u,v),-1),sub(v,u)];
 const start=verts(part,pts.map(x=>add(x,a))),end=verts(part,pts.map(x=>add(x,b)));
 cap(part,start,4);cap(part,end,4,true);
 for(const [i,j] of edges(4))part.i.push(start+j,start+i,end+i,start+j,end+i,end+j);
}
function wire(part,a,b,r=.9,N=6){
 const delta=sub(b,a),direction=norm(delta); 
 if(Math.hypot(...delta)<.0005)return;
 const u=norm(cross(direction,Math.abs(direction[1])>.98?[1,0,0]:Y)),v=cross(direction,u);
 const offsets=Array.from({length:N},(_,i)=>add(mul(u,r*Math.cos(i*2*Math.PI/N)),mul(v,r*Math.sin(i*2*Math.PI/N))));
 const A=verts(part,offsets.map(x=>add(x,a))),B=verts(part,offsets.map(x=>add(x,b)));
 cap(part,A,N,true);cap(part,B,N);
 for(const [i,j] of edges(N))part.i.push(A+i,A+j,B+j,A+i,B+j,B+i);
}
function fold(part,section,length,t=.9){
 for(let k=0;k<section.length-1;k++){
  const [x,y]=section[k],[u,v]=section[k+1];
  panel(part,[[x,y,-length/2],[x,y,length/2],[u,v,length/2],[u,v,-length/2]],t);
 }
}
function screw(part,a,r=2.2){
 wire(part,a,shift(a,1.3),r,8);
 bar(part,add(a,[-r*.58,1.36,0]),add(a,[r*.58,1.36,0]),.65,.18);
}
function finish(name){
 const s=name.toLowerCase(),ral=(s.match(/\bral\s*(\d{4})/)||[])[1];
 if(ral)return {color:rgb[ral]||"#62727a",metal:.48,rough:.36};
 if(/rr\s*32/.test(s))return {color:"#3d2c28",metal:.48,rough:.36};
 if(/нержав/.test(s))return {color:"#c1cbd2",metal:.88,rough:.25};
 return {color:"#a0a9ae",metal:.87,rough:.45};
}
function clipRoofFace(face,axis,sign,half,keepOpening){
 const clipped=[];
 const distance=p=>(sign*p[axis]-half)*(keepOpening?1:-1);
 for(let i=0;i<face.length;i++){
  const a=face[i],b=face[(i+1)%face.length], an=distance(a),bn=distance(b);
  if(an<0)clipped.push(a);
  if((an<0)!==(bn<0))clipped.push(mix(a,b,an/(an-bn)));
 }
 return clipped;
}
function roofPanels(body,face,opening){
 if(!opening){panel(body,face,1.05);return;}
 let remaining=face;
 for(const [axis,sign] of [[0,1],[0,-1],[2,1],[2,-1]]){
  const exposed=clipRoofFace(remaining,axis,sign,opening[axis],false);
  if(exposed.length>2)panel(body,exposed,1.05);
  remaining=clipRoofFace(remaining,axis,sign,opening[axis],true);
 }
}
function standingFold(part,a,b,height){
 const normal=cross(norm(sub(b,a)),Y);
 const flange=mul(normal,2.5);
 const A=shift(a,height),B=shift(b,height);
 panel(part,[a,b,B,A],.55);
 panel(part,[A,B,add(B,flange),add(A,flange)],.55);
}
function roofRibs(part,faces){
 for(const [a,b,c,d=c] of faces){
  const at=t=>[mix(a,d,t),mix(b,c,t)];
  const [left,right]=at(.28);
  if(Math.hypot(...sub(right,left))<150)continue;
  const start=shift(mix(left,right,.13),.65),end=shift(mix(left,right,.87),.65);
  bar(part,start,end,2.8,1.35);
 }
}

function hip(body,seams,w,d,y,h,opening=0,style="standard"){
 const base=rectangle(w,d,y),s=Math.abs(w-d)/2;
 const ridged=s>2;
 let A=w>=d?[-s,y+h,0]:[0,y+h,-s],B=w>=d?[s,y+h,0]:[0,y+h,s];
 if(!ridged){A=[0,y+h,0];B=A;}
 const roofs= !ridged?edges(4).map(([i,j])=>[base[i],base[j],A]):w>=d?[
  [base[0],base[1],A],[base[1],base[2],B,A],[base[2],base[3],B],[base[3],base[0],A,B]
 ]:[
  [base[0],base[1],B,A],[base[1],base[2],B],[base[2],base[3],A,B],[base[3],base[0],A]
 ];
 for(const face of roofs)roofPanels(body,face,opening);
 ring(body,w,d,y-15,w,d,y,1);
 ring(body,w-5,d-5,y-17,w,d,y-15,.85);
 for(const [i,j] of edges(4)){
  bar(seams,shift(base[i],-13.8),shift(base[j],-13.8),2.7,2.1);
  let p=ridged?(w>=d?(i<2?A:B):(i===0||i===3?A:B)):A;
  const a=shift(mix(base[i],p,.022),1.25);
  if(opening&&Math.abs(p[0])<opening[0]&&Math.abs(p[2])<opening[2]){
   const end=Math.max(...[0,2].map(axis=>(Math.abs(base[i][axis])-opening[axis])/(Math.abs(base[i][axis])-Math.abs(p[axis]))));
   p=mix(base[i],p,end);
  }
  const b=shift(p,1.25);
  if(style==="raised")standingFold(seams,a,b,8);
  else if(style==="grille"){if(i===2)bar(seams,a,b,1.3,.65);}
  else if(style!=="flush"){bar(seams,a,b,4,.9);bar(seams,shift(a,1),shift(b,1),1.1,2.5);}
 }
 const ridge=(a,b)=>{bar(seams,shift(a,1.45),shift(b,1.45),5,1.4);bar(seams,shift(a,2.9),shift(b,2.9),1.3,1.8);};
 if(ridged&&!opening&&style==="raised")standingFold(seams,A,B,8);
 else if(ridged&&!opening&&style!=="flush"&&style!=="grille")ridge(A,B);
 if(style==="raised"&&Math.min(w,d)>240)roofRibs(seams,roofs);
 const cut=opening&&opening[w>=d?0:2];
 if(ridged&&cut&&cut<s){
  ridge(A,mix(A,B,(s-cut)/(2*s)));
  ridge(mix(A,B,(s+cut)/(2*s)),B);
 }
}
function intermediatePosts(span){
 if(span<1200)return [];
 const bays=Math.ceil(span/600);
 return Array.from({length:bays-1},(_,index)=>span*(index+1)/bays);
}
function foldedSupports(part,fast,w,d,y0,y1,reach,width,attach){
 const corners=rectangle(w-10,d-10,y0);
 for(const [a,b] of edges(4)){
  const p=corners[a], tangent=norm(sub(corners[b],p)), out=cross(tangent,Y);
  const lower=add(p,mul(tangent,5));
  const upper=add(rest(lower,y1),mul(out,reach));
  const lip=mul(tangent,width), flange=mul(out,-10);
  panel(part,[lower,add(lower,lip),add(upper,lip),upper],1.05);
  panel(part,[lower,upper,add(upper,flange),add(lower,flange)],1.05);
  panel(part,[lower,add(lower,flange),add(add(lower,lip),flange),add(lower,lip)],1.05);
  screw(fast,add(add(lower,mul(lip,.5)),flange),2.1);
  attach?.(add(upper,mul(lip,.5)));
 }
}
function visibleFasteners(part,w,d,y,number=2){
 const outline=rectangle(w,d,y);
 for(const [i,j] of edges(4)){
  const a=outline[i],b=outline[j],out=cross(norm(sub(b,a)),Y);
  for(let n=1;n<=number;n++){
   const center=add(mix(a,b,n/(number+1)),mul(out,.14));
   wire(part,center,add(center,mul(out,1.5)),2.2,10);
  }
 }
}
function archedSupport(part,fast,anchor,out,y0,y1,reach,widthScale=1){
 const side=cross(Y,out),thickness=part.sheet??1.05;
 const section=[[-28,-5],[-28,0],[-21,1],[-16,3.6],[16,3.6],[21,1],[28,0],[28,-5]];
 const at=t=>add(rest(anchor,y0+(y1-y0)*t),mul(out,reach*(.18*t+.82*t*t)));
 const place=(center,x,z)=>add(add(center,mul(side,x*widthScale)),mul(out,z));
 const steps=26;
 for(let row=0;row<steps;row++){
  const a=at(row/steps),b=at((row+1)/steps);
  for(let k=1;k<section.length;k++){
   const [x,z]=section[k-1],[u,v]=section[k];
   panel(part,[place(a,x,z),place(a,u,v),place(b,u,v),place(b,x,z)],thickness);
  }
 }
 for(const [t,x] of [[.055,-14],[.055,14],[.947,-14],[.947,14]]){
  const base=place(at(t),x,3.6);
  wire(fast,base,add(base,mul(out,1.4)),2.25,10);
 }
}
function tieredCap(part,details,inner,fast,w,d,count){
 const bottom=6,first=44,step=34,outer=100;
 ring(part,w+22,d+22,0,w,d,bottom,1);
 ring(part,w,d,bottom,w,d,first-10,1.1);
 ring(inner,w-8,d-8,bottom,w-8,d-8,first+count*step+12,.9);
 const sections=[];
 for(let i=0;i<count;i++){
  const y=first+i*step,band=create(part.color,part.metal,part.rough);
  band.sheet=part.sheet;
  band.role="tier";
  ring(band,w+outer-7,d+outer-7,y-2,w+outer,d+outer,y,.85);
  ring(band,w+outer,d+outer,y,w+outer,d+outer,y+16,1.05);
  ring(band,w+outer,d+outer,y+16,w-9,d-9,y+20,1.05);
  visibleFasteners(fast,w+outer,d+outer,y+9);
  sections.push(band);
 }
 const capY=first+(count-1)*step+48;
 ring(part,w+30,d+30,capY-28,w+30,d+30,capY,1.1);
 ring(part,w+30,d+30,capY,w+25,d+25,capY+2);
 panel(part,rectangle(w+25,d+25,capY+2));
 visibleFasteners(fast,w+30,d+30,capY-14);
 return {family:"fence-tiered-cap",parts:centered([part,...sections,details,inner,fast]),datum:rectangle(w,d,bottom)};
}
function crossGrille(frames,blades,w,d,y0,y1){
 const corners=rectangle(w,d,y0), band=17, aperture=y1-y0-20;
 for(const [a,b] of edges(4)){
  const p=corners[a], q=corners[b], span=Math.hypot(...sub(q,p));
  const tangent=norm(sub(q,p)), out=cross(tangent,Y);
  const at=(x,y,z=0)=>add(add(rest(p,y),mul(tangent,x)),mul(out,z));
  for(const y of [y0+6,y1-6])bar(frames,at(0,y),at(span,y),8,12);
  for(const x of [8,span-8])bar(frames,at(x,y0),at(x,y1),16,8,out);
  const pitch=85, limit=span-16, run=aperture*.58;
  for(const direction of [-1,1]) for(let x=-run;x<limit+run;x+=pitch){
   const from=Math.max(0,direction===1?-x:x-limit);
   const to=Math.min(run,direction===1?limit-x:x);
   if(to-from<10)continue;
   const lower=at(8+x+direction*from,y0+10+aperture*from/run,direction*1.2);
   const upper=at(8+x+direction*to,y0+10+aperture*to/run,direction*1.2);
   bar(blades,lower,upper,blades.sheet??.8,band);
  }
 }
}
function collarCorners(w,d){return [Math.atan2(d,w),Math.atan2(d,-w),Math.atan2(-d,-w),Math.atan2(-d,w)];}
const TWO_PI=Math.PI*2;
function collarAngles(w,d){
 const angles=Array.from({length:48},(_,i)=>i*TWO_PI/48);
 return [...new Set([...angles,...collarCorners(w,d).map(a=>(a+TWO_PI)%TWO_PI)].map(a=>Math.round(a*1e6)/1e6))].sort((a,b)=>a-b);
}
function circularPoint(radius,y,angle){return [radius*Math.cos(angle),y,radius*Math.sin(angle)];}
function collarSurface(part,w,d,y,r){
 const angles=collarAngles(w,d);
 const outer=a=>circularPoint(1/Math.max(Math.abs(Math.cos(a))/(w/2),Math.abs(Math.sin(a))/(d/2)),y,a);
 for(const [i,j] of edges(angles.length)){
  const a=angles[i],b=angles[j];
  panel(part,[outer(b),outer(a),circularPoint(r,y,a),circularPoint(r,y,b)]);
 }
}
function capBands(part,w,d,y0,y1){
 const bandWidth=28, bands=4, interval=(y1-y0)/bands;
 const stack=[];
 for(let index=0;index<bands;index++){
  const level=y0+index*interval, shape=create(part.color,part.metal,part.rough);
  shape.sheet=part.sheet;shape.role="trimBand";
  const hem=Math.min(14,interval*.48);
  ring(shape,w+bandWidth-4,d+bandWidth-4,level,w+bandWidth,d+bandWidth,level+2);
  ring(shape,w+bandWidth,d+bandWidth,level+2,w+bandWidth,d+bandWidth,level+hem);
  ring(shape,w+bandWidth,d+bandWidth,level+hem,w-8,d-8,level+hem+2);
  stack.push(shape);
 }
 return stack;
}
function centered(parts,marks=[]){
 const nonempty=parts.filter(p=>p.i.length);
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const p of nonempty)for(let k=0;k<p.v.length;k++){const a=k%3;lo[a]=Math.min(lo[a],p.v[k]);hi[a]=Math.max(hi[a],p.v[k]);}
 const c=lo.map((x,i)=>(x+hi[i])/2);
 for(const p of nonempty)for(let k=0;k<p.v.length;k++)p.v[k]-=c[k%3];
 for(const mark of marks)mark.position=sub(mark.position,c);
 return nonempty;
}
function internalDuct(part,half,base,level){
 const duct=create('#aeb8bb',.7,.4);
 duct.role='internalDuct';duct.sheet=part.sheet;
 ring(duct,half[0]*2,half[2]*2,base,half[0]*2,half[2]*2,level);
 return duct;
}
// Catalog trim cap only. Aligned sill profiles; hidden folds are illustrative.
function trimAssembly(body,posts,rivets,w,d,base,top,count,outer,inset,ceiling){
 const sheet=body.sheet;
 const pitch=(top-base-9)/count;
 const lip=Math.min(19,pitch*.50),fall=Math.min(10,pitch*.28);
 const back=Math.min(7,pitch*.16);
 const used=lip+fall+back;
 const levels=Array.from({length:count},(_,i)=>base+9+pitch*i+(pitch-used)/2);
 // Recessed shelves receive less light under the next lip (viewer has no cast shadows).
 const shaded=body.color.replace(/[a-f0-9]{2}/gi,c=>Math.round(parseInt(c,16)*.42).toString(16).padStart(2,'0'));
 const shelves=create(shaded,body.metal,body.rough);
 shelves.sheet=sheet;shelves.role='trimShelves';
 const bands=levels.map(y=>{
  const band=create(body.color,body.metal,body.rough);
  band.sheet=sheet;band.role='trimBand';
  const shoulder=y+lip+fall;
  const profile=[[outer-4,y+Math.min(1,lip/2)],[outer,y],[outer,y+lip],
   [-inset+sheet,shoulder],[-inset+sheet,shoulder+back]];
  for(let i=1;i<profile.length;i++){
   const [r,a]=profile[i-1],[s,b]=profile[i];
   ring(i>=3?shelves:band,w+2*r,d+2*r,a,w+2*s,d+2*s,b);
  }
  // Trim the back of the folded hem flush with the specified outer face.
  for(let i=0;i<band.v.length;i+=3){
   for(const axis of [0,2]){
    const limit=(axis===0?w:d)/2+outer;
    band.v[i+axis]=Math.max(-limit,Math.min(limit,band.v[i+axis]));
   }
  }
  return band;
 });
 // One continuous L section at each inner corner. The two wings meet on a miter.
 const corners=rectangle(w,d,base);
 for(const [a,b] of edges(4)){
  const edge=sub(corners[b],corners[a]),axis=norm(edge),out=cross(axis,Y);
  const span=Math.hypot(...edge);
  const corner=add(add(corners[a],mul(axis,inset)),mul(out,-inset));
  const point=(u,v)=>add(add(corner,mul(axis,u)),mul(out,-v));
  const end=20;
  const outline=[[0,0],[end,0],[end,sheet],[sheet,sheet],[sheet,end],[0,end]];
  const angle=create(body.color,body.metal,body.rough);
  angle.role='trimCorner';angle.sheet=sheet;
  // Shared vertices along the bend. The roof hip crosses the section along 0–3.
  const foot=outline.map(([u,v])=>point(u,v));
  const head=foot.map(p=>rest(p,ceiling(p[0],p[2])));
  verts(angle,foot);verts(angle,head);
  for(const [i,j] of edges(6))angle.i.push(i,j,j+6,i,j+6,i+6);
  for(const [i,j,k] of [[0,1,2],[0,2,3],[0,3,4],[0,4,5]]){
   angle.i.push(i,k,j,i+6,j+6,k+6);
  }
  bands.push(angle);
  for(const x of [inset+end/2,...intermediatePosts(span),span-inset-end/2]){
   const center=add(add(corners[a],mul(axis,x)),mul(out,-inset));
   const point=(u,r)=>add(add(center,mul(axis,u)),mul(out,r));
   if(x>inset+end && x<span-inset-end)upperRail(posts,[point(-10,0),point(10,0),point(10,-sheet),point(-10,-sheet)],ceiling,base);
   for(const y of levels){
    const fix=rest(center,y+lip+fall+back/2);
    wire(rivets,fix,add(fix,mul(out,sheet+1)),Math.min(2,back*.4),10);
   }
  }
 }
 return [...bands,shelves];
}

function chimneyFrame(body,rivets,width,depth,base,roof,over,ceiling){
 const posts=create(body.color,body.metal,body.rough);
 posts.role='foldedSupports';
 posts.sheet=body.sheet;
 const lowerHalfWidth=4,lowerHeight=11,upperOutside=2;
 const bottom=base+7,top=roof-18;
 const flare=over-upperOutside-body.sheet-Math.min(11,(over-5)*.275);
 const foot=rectangle(width,depth,bottom),head=rectangle(width+flare*2,depth+flare*2,top);
 const lowerFace=lowerHalfWidth+body.sheet,upperFace=flare+upperOutside+body.sheet;
 const lowerBend=bottom+lowerHeight/2,upperBend=top-12;
 // Approximate corner cheeks: 40 at the foot, 62.5 with the standard 45 mm overhang.
 // The grille opening takes only a small share of the extra roof projection.
 const footWidth=40, spread=upperFace-lowerFace;
 const reveal=Math.min(8,spread*(1-22.5/29.55));
 const headWidth=footWidth+spread-reveal;
 const faceAt=y=>{
  const t=Math.max(0,Math.min(1,(y-lowerBend)/(upperBend-lowerBend)));
  return lowerFace+(upperFace-lowerFace)*t;
 };
 for(const [a,b] of edges(4)){
  const axis=norm(sub(foot[b],foot[a])),out=cross(axis,Y),len=a%2?width:depth;
  // Wrap the outside of both rails. Adjacent faces share the same corner line.
  const post=(start,end,corner=0)=>{
   const profile=(distance,topDistance)=>{
    const sidePoint=add(foot[a],mul(axis,distance));
    const offsetPoint=offset=>add(add(sidePoint,mul(out,offset)),mul(axis,corner*offset));
    const lower=offsetPoint(lowerFace);
    const upper=add(offsetPoint(upperFace),mul(axis,topDistance-distance));
    return [rest(lower,base),rest(lower,lowerBend),
     rest(upper,upperBend),rest(upper,ceiling(upper[0],upper[2]))];
   };
   const widening=headWidth-footWidth;
   const left=profile(start,corner===1?start-widening:start);
   const right=profile(end,corner===-1?end+widening:end);
   for(let i=0;i<left.length-1;i++)panel(posts,[left[i],right[i],right[i+1],left[i+1]]);
   const fix=shift(mix(left[2],right[2],.5),6);
   wire(rivets,fix,add(fix,mul(out,2.2)),2.35,12);
  };
  post(0,footWidth,-1);
  post(len-footWidth,len,1);
  for(const position of intermediatePosts(len)){
   post(position-12,position+12);
  }
 }
 return {posts,foot,head,footWidth,headWidth,bottom,top,faceAt,lowerHalfWidth,lowerHeight,upperOutside,upperBend};
}

function referenceGrille(body,frame,ceiling,withMesh){
 const rail=create(body.color,body.metal,body.rough);
 const grille=create(body.color,body.metal,.46),mesh=create('#c6d1d6',.95,.23);
 rail.role='grilleFrame';grille.role='crossGrille';mesh.role='mesh';
 rail.sheet=grille.sheet=body.sheet;
 const {foot,head,footWidth,headWidth,bottom,top,lowerHalfWidth,lowerHeight,upperOutside}=frame;
 for(const [a,b] of edges(4)){
  const axis=norm(sub(foot[b],foot[a])),out=cross(axis,Y),len=Math.hypot(...sub(foot[b],foot[a]));
  const at=(u,t,offset=0)=>add(mix(mix(foot[a],foot[b],u),mix(head[a],head[b],u),t),mul(out,offset));
  const capPoint=(u,offset)=>{
   const p=at(u,1,offset);
   return rest(p,ceiling(p[0],p[2]));
  };
  upperRail(rail,[capPoint(0,-4),capPoint(1,-4),capPoint(1,upperOutside),capPoint(0,upperOutside)],ceiling,top-12);
  for(const [ya,yb,offset] of [[-8,-2,-2],[-2,2,1],[2,5,-2]]){
   panel(rail,[shift(at(0,1,offset),ya),shift(at(1,1,offset),ya),shift(at(1,1,offset),yb),shift(at(0,1,offset),yb)]);
  }
  bar(rail,at(0,0),at(1,0),2*lowerHalfWidth,lowerHeight);
  const edgeMargin=Math.min(15,len*.08)/len;
  const clippedU=u=>edgeMargin+u*(1-2*edgeMargin);
  const panelPoint=(u,t,inset)=>{
   const lower=rest(at(u,0,lowerHalfWidth),bottom+lowerHeight/2);
   const upper=rest(at(u,1,upperOutside),top-12);
   return add(mix(lower,upper,t),mul(out,inset));
  };
  function lattice(pitch,run,inset,draw){
   for(const direction of [-1,1])for(let x=-run;x<len+run;x+=pitch){
    const from=Math.max(0,direction>0?-x:x-len),to=Math.min(run,direction>0?len-x:x);
    if(to-from>2){
     const A=panelPoint(clippedU((x+direction*from)/len),from/run,inset+direction*.9);
     const B=panelPoint(clippedU((x+direction*to)/len),to/run,inset+direction*.9);
     draw(A,B);
    }
   }
  }
  const normal=norm(cross(axis,sub(panelPoint(.5,1,0),panelPoint(.5,0,0))));
  // Lay out a single row between the inner edges of the corner cheeks.
  // Slight overlap hides cut ends under the supports. Height never adds crosses.
  const lowerMargin=(footWidth-lowerHalfWidth-body.sheet-8)/len;
  const upperMargin=(headWidth-upperOutside-body.sheet-8)/Math.hypot(...sub(head[b],head[a]));
  const bays=Math.max(1,Math.round(len*(1-2*lowerMargin)/110));
  const station=(i,margin)=>margin+(1-2*margin)*i/bays;
  for(let bay=0;bay<bays;bay++){
   for(const direction of [-1,1]){
    const inset=-2+direction*.9;
    const lower=panelPoint(station(direction>0?bay:bay+1,lowerMargin),0,inset);
    const upper=panelPoint(station(direction>0?bay+1:bay,upperMargin),1,inset);
    // Horizontal cuts at the rails, 25 mm measured perpendicular to the blade.
    const transverse=norm(cross(sub(upper,lower),normal));
    const half=mul(axis,12.5/Math.abs(dot(transverse,axis)));
    panel(grille,[sub(lower,half),add(lower,half),add(upper,half),sub(upper,half)]);
   }
  }
  if(withMesh)lattice(12,top-bottom,-6,(a,b)=>wire(mesh,a,b,.67,5));
 }
 return [rail,grille,mesh];
}
function grilleApron(body,skirt,w,d,base){
 ring(skirt,w+12,d+12,0,w+12,d+12,base);
 for(const [a,b] of [[[body.sheet,36],[2,33]],[[2,33],[6,26]],[[6,26],[6,23]],[[6,23],[6,8]],[[6,8],[base,8]],[[base,8],[base,0]],[[base,0],[base+5,0]],[[base+5,0],[base+5,-6]]]){
  ring(body,w+a[1],d+a[1],a[0],w+b[1],d+b[1],b[0]);
 }
 const bottom=rectangle(w+33,d+33,2),upper=rectangle(w+8,d+8,base);
 for(const [i,p] of bottom.entries())bar(body,p,upper[i],1.3,.5);
}

// Preserve the upper hood proportions and its seating collar.
function upperOutlet(part,hardware,seat,peak,half,roofSurface){
 const passage=create(part.color,part.metal,part.rough);
 passage.sheet=part.sheet;passage.role="outlet";passage.coatedInside=true;
 const rx=half[0]*.89,rz=half[2]*.89,r=Math.min(rx,rz),upper=peak+r*.71;
 ring(passage,rx*2,rz*2,seat,rx*2,rz*2,upper);
 const lip=rectangle(rx*2,rz*2,peak+1);
 const outer=rectangle(half[0]*2+4,half[2]*2+4,0).map(([x,,z])=>[x,roofSurface(x,z)+.4,z]);
 for(const [i,j] of edges(4))panel(passage,[outer[j],outer[i],lip[i],lip[j]]);
 const cap=create(part.color,part.metal,part.rough);
 cap.sheet=part.sheet;cap.role="outletCap";
 const capBase=upper+r*.60+15;
 for(const p of rectangle(rx*1.45,rz*1.45,upper-3))bar(passage,p,rest(p,capBase-2),5,5);
 hip(cap,hardware,rx*2.55,rz*2.55,capBase,r*.36);
 return [passage,cap];
}
function noiseLining(roof,level){
 const foil=create('#bfc9a0',.26,.66);
 foil.role='noiseLining';foil.uv=[];
 for(const start of roof.reverseFaces??[]){
  const points=roof.i.slice(start,start+3).map(i=>roof.v.slice(i*3,i*3+3));
  if(points.some(p=>p[1]<level-roof.sheet-.01))continue;
  const normal=norm(cross(sub(points[1],points[0]),sub(points[2],points[0])));
  if(normal[1]>-.03)continue;
  const offset=verts(foil,points.map(p=>shift(p,-.24)));
  foil.i.push(offset,offset+1,offset+2);
  for(const [x,,z] of points)foil.uv.push(x/260,z/150);
 }
 return foil;
}

function roofLining(part,width,depth,level,opening){
 const liner=create(part.color,part.metal,part.rough);
 liner.sheet=part.sheet;liner.coatedInside=true;liner.role="screen";
 ring(liner,width,depth,level,width,depth,level+15);
 if(opening)ring(liner,width,depth,level,opening[0]*2,opening[2]*2,level);
 else panel(liner,rectangle(width,depth,level));
 return liner;
}

function hippedUnderside(width,depth,level,rise,sheet){
 const halves=[width/2,depth/2];
 const run=Math.abs(width-depth)>4?[Math.min(...halves),Math.min(...halves)]:halves;
 const planes=[0,1].flatMap(axis=>[-1,1].map(sign=>{
  const slope=rise/run[axis];
  return p=>level+(halves[axis]-p[axis*2]*sign)*slope-sheet*Math.hypot(1,slope);
 }));
 const ceiling=(x,z)=>Math.min(...planes.map(plane=>plane([x,0,z])));
 ceiling.planes=planes;
 return ceiling;
}

function clipRail(polygon,delta){
 const clipped=[];
 for(const [a,b] of edges(polygon.length)){
  const start=polygon[a],end=polygon[b],x=delta(start),y=delta(end);
  if(x<=0)clipped.push(start);
  if((x<0&&y>0)||(x>0&&y<0))clipped.push(mix(start,end,x/(x-y)));
 }
 return clipped;
}

function upperRail(frame,outline,ceiling,baseY){
 const planes=ceiling.planes??[p=>ceiling(p[0],p[2])];
 for(const plane of planes){
  let area=outline;
  for(const other of planes)if(plane!==other)area=clipRail(area,p=>plane(p)-other(p));
  if(area.length<3)continue;
  const top=area.map(p=>rest(p,plane(p))),bottom=top.map(p=>rest(p,baseY));
  cap(frame,verts(frame,top),top.length);
  cap(frame,verts(frame,bottom),bottom.length,true);
  for(const [a,b] of edges(area.length)){
   const onBoundary=edges(outline.length).some(([s,t])=>{
    const segment=sub(outline[t],outline[s]);
    const inline=p=>Math.abs(cross(segment,sub(p,outline[s]))[1])<1e-6;
    return inline(area[a])&&inline(area[b]);
   });
   if(onBoundary)quad(frame,top[a],top[b],bottom[b],bottom[a]);
  }
 }
}

// Use the same height profile for the legs and the infill behind them.
function supportProfile(base,bend,over,curved){
 return y=>{
  const t=Math.max(0,Math.min(1,(y-base)/(bend-base)));
  const fraction=curved?.18*t+.82*t*t:t;
  return 4+(over-1.6-4)*fraction;
 };
}

// Dedicated mesh cap: vertical frame inside the curved legs, independent of roof projection.
function uprightMeshFrame(frame,mesh,rivets,joint,width,depth,bottom,fixedCeiling,ceiling){
 const corners=rectangle(width,depth,bottom);
 for(const [a,b] of edges(4)){
  const start=corners[a],end=corners[b];
  const tang=norm(sub(end,start)),outside=cross(tang,Y),len=Math.hypot(...sub(end,start));
  const point=(u,y,v=0)=>add(rest(mix(start,end,u),y),mul(outside,v));
  const top=(u,offset)=>{
   const p=point(u,0,offset);
   p[1]=fixedCeiling(p[0],p[2]);
   return p;
  };
  const a0=top(0,-3.5),b0=top(1,-3.5),a1=top(0,3.5),b1=top(1,3.5);
  const railFoot=Math.min(a0[1],b0[1],a1[1],b1[1])-15;
  upperRail(joint,[a0,b0,b1,a1],ceiling,railFoot);
  bar(frame,point(0,bottom),point(1,bottom),7,15);
  for(const u of [0,1])bar(frame,point(u,bottom),point(u,railFoot+1),16,7,outside);

  const low=bottom+5;
  const high=Math.min(a0[1],b0[1],a1[1],b1[1])-7;
  const height=high-low;
  for(const direction of [-1,1])for(let x=-height+2;x<len+height-2;x+=12){
   const from=Math.max(0,direction>0?-x:x-len);
   const to=Math.min(height,direction>0?len-x:x);
   if(to-from>2){
    wire(mesh,point((x+direction*from)/len,low+from,direction*.60),
     point((x+direction*to)/len,low+to,direction*.60),.385,6);
   }
  }
  for(const u of [.09,.5,.91]){
   for(const at of [point(u,bottom,3.5),shift(top(u,3.5),-8)]){
    wire(rivets,at,add(at,mul(outside,1.3)),1.9,10);
   }
  }
 }
}

function fittedMeshFrame(frame,mesh,rivets,joint,width,depth,bottom,faceAt,bend,ceiling,curved){
 const inset=12;
 const corners=rectangle(width-2*inset,depth-2*inset,bottom);
 for(const [a,b] of edges(4)){
  const start=corners[a],end=corners[b];
  const tang=norm(sub(end,start)),outside=cross(tang,Y),len=Math.hypot(...sub(end,start));
  const point=(u,y,v=0)=>{
   const offset=faceAt(y);
   const along=add(rest(mix(start,end,u),y),mul(tang,(2*u-1)*offset));
   return add(along,mul(outside,offset+v));
  };
  const railFoot=bend+10;
  const outline=[point(0,railFoot,-3.5),point(1,railFoot,-3.5),point(1,railFoot,3.5),point(0,railFoot,3.5)];
  upperRail(joint,outline,ceiling,railFoot);
  bar(frame,point(0,bottom),point(1,bottom),7,15);
  const low=bottom+5,high=railFoot+4,height=high-low;
  const segments=curved?12:2;
  for(let index=0;index<segments;index++){
   const from=bottom+(high-bottom)*index/segments;
   const to=bottom+(high-bottom)*(index+1)/segments;
   for(const u of [0,1])bar(frame,point(u,from),point(u,to),16,7,outside);
  }
  for(const direction of [-1,1])for(let x=-height+2;x<len+height-2;x+=12){
   const from=Math.max(0,direction>0?-x:x-len);
   const to=Math.min(height,direction>0?len-x:x);
   if(to-from<=2)continue;
   const vertex=t=>point((x+direction*t)/len,low+t,direction*.60);
   let previous=vertex(from);
   const steps=curved?Math.max(1,Math.ceil((to-from)/height*8)):1;
   for(let index=1;index<=steps;index++){
    const next=vertex(from+(to-from)*index/steps);
    wire(mesh,previous,next,.77,5);
    previous=next;
   }
  }
  for(const u of [.09,.5,.91]){
   for(const at of [point(u,bottom,3.5),point(u,railFoot+6,3.5)]){
    wire(rivets,at,add(at,mul(outside,1.3)),1.9,10);
   }
  }
 }
}

function chimneyApron(body,skirt,w,d,base){
 const wall=8,shelf=Math.min(30,w*.36,d*.36),lower=base-20;
 ring(body,w+wall,d+wall,lower+20,w+wall,d+wall,base);
 ring(skirt,w+wall,d+wall,lower,w+wall,d+wall,lower+20);
 ring(body,w+wall,d+wall,base,w+wall-2*shelf,d+wall-2*shelf,base);
 ring(body,w+wall-2*shelf,d+wall-2*shelf,base,w+wall-2*shelf,d+wall-2*shelf,base+15);
 // The sketch shows a flared lower edge; its angle and developed width are unspecified.
 ring(body,w+wall+24,d+wall+24,lower+body.sheet,w+wall,d+wall,lower+5);
}

function fittedLeg(part,fast,foot,along,out,legWidth,reach,ceiling,curved,faceAt){
 const sheet=part.sheet, half=legWidth/2;
 const point=(x,radial,y=0)=>add(add(rest(foot,y),mul(along,x)),mul(out,radial));
 const onRoof=x=>{
  const p=point(x,reach);
  return rest(p,ceiling(p[0],p[2]));
 };
 const upper=[onRoof(-half),onRoof(half)];
 const bend=upper.map(p=>shift(p,-25));
 const bottom=foot[1];
 const at=(x,top,t)=>{
  const y=bottom+(top[1]-bottom)*t;
  return point(x,faceAt(y)-4,y);
 };
 const rows=curved?18:1;
 for(let i=0;i<rows;i++){
  const a=i/rows,b=(i+1)/rows;
  const surface=[at(-half,bend[0],a),at(half,bend[1],a),at(half,bend[1],b),at(-half,bend[0],b)];
  panel(part,surface,sheet);
  for(const [j,k] of [[0,3],[2,1]]){
   panel(part,[surface[j],surface[k],sub(surface[k],mul(out,3.5)),sub(surface[j],mul(out,3.5))],sheet);
  }
 }
 const lap=Math.min(12,legWidth*.38);
 panel(part,[point(-half,0,bottom),point(half,0,bottom),point(half,-lap,bottom),point(-half,-lap,bottom)],sheet);
 for(const i of [0,1]){
  const a=bend[i],b=upper[i];
  panel(part,[a,b,sub(b,mul(out,3.5)),sub(a,mul(out,3.5))],sheet);
 }
 panel(part,[bend[0],bend[1],upper[1],upper[0]],sheet);
 const lowerFix=point(0,-lap*.55,bottom+.3);
 wire(fast,lowerFix,shift(lowerFix,1.4),2.1,10);
 const topFix=shift(onRoof(0),-12.5);
 wire(fast,topFix,add(topFix,mul(out,1.4)),2.1,10);
}

function fittedChimneySupports(part,fast,w,d,base,over,ceiling,curved,faceAt,trim){
 const inset=-4,outline=rectangle(w-2*inset,d-2*inset,base);
 for(const [a,b] of edges(4)){
  const start=outline[a],edge=sub(outline[b],start),along=norm(edge);
  const out=cross(along,Y),span=Math.hypot(...edge)+2*inset;
  const offset=Math.min(60,span/3),legWidth=Math.min(trim?20:curved?56:52,span*.3);
  const positions=[offset,...intermediatePosts(span),span-offset];
  for(const center of positions){
   const foot=add(start,mul(along,center-inset));
   fittedLeg(part,fast,foot,along,out,legWidth,over+inset-1.6,ceiling,curved,faceAt);
  }
 }
}

function pilotChimneyCap(p,width,depth,field,finishSpec){
 const type=({smoke:"open",smokeMesh:"mesh",smokeGrille:"grille",smokeTrim:"trim"})[p.model];
 if(!type)return null;
 const {color,metal,rough}=finishSpec;
 const body=create(color,metal,rough),details=create(color,metal,Math.min(.6,rough+.07));
 const skirt=create(color,metal,rough),lining=create("#b5bfc3",.54,.46);
 const rivets=create(color,metal,rough),roofRivets=create(color,metal,rough);
 const sheet=p.thickness??.9;
 for(const part of [body,details,skirt,lining])part.sheet=sheet;
 lining.coatedInside=true;lining.role="interiorLip";
 skirt.role="skirt";rivets.role="rivets";roofRivets.role="roofRivets";
 body.role="apron";details.role="roofEdges";
 const base=20,height=field("height",125),over=field("overhang",54),rise=field("rise",110);
 const roof=base+height+17,roofWidth=width+over*2,roofDepth=depth+over*2;
 const skirtOffset=4,outer=58;
 if(type==='grille')grilleApron(body,skirt,width,depth,base);
 else if(type==='mesh'||type==='open')chimneyApron(body,skirt,width,depth,base);
 else {
 ring(skirt,width+skirtOffset,depth+skirtOffset,0,width+skirtOffset,depth+skirtOffset,base);
 ring(body,width+outer,depth+outer,1,width+skirtOffset,depth+skirtOffset,6);
 ring(body,width+outer-7,depth+outer-7,sheet,width+outer,depth+outer,1);
 ring(body,width+skirtOffset,depth+skirtOffset,base,width,depth,base);
 }
 const inset=Math.min(34,width*.19,depth*.19);
 const lipLevel=type==='mesh'||type==='open'?base-sheet:base;
 ring(lining,width,depth,lipLevel,width-2*inset,depth-2*inset,lipLevel);
 const datum=rectangle(width,depth,base);

 const options=p.addons;
 const outlet=options?.outlet?[(options.outletWidth??options.outletSize??125)/2,0,(options.outletLength??options.outletSize??125)/2]:null;
 const supportPositions=[0,...intermediatePosts(depth),depth];
 const screened=Boolean(p.addons?.screen||outlet);
 const cover=create(color,metal,rough);
 cover.sheet=sheet;cover.role="roof";
 const style=type==="grille"?"grille":type==="open"||type==="trim"?"raised":"standard";
 hip(cover,details,roofWidth,roofDepth,roof,rise,outlet,style);
 const liningLevel=roof-17;
 const parts=[body,details,skirt,lining,cover,rivets,roofRivets];
 if(screened)parts.push(roofLining(body,roofWidth-sheet*4,roofDepth-sheet*4,liningLevel,outlet));
 if(outlet)parts.push(...upperOutlet(body,details,liningLevel,roof+rise,outlet,hippedUnderside(roofWidth,roofDepth,roof,rise,0)));
 if(p.addons?.noiseReduction)parts.push(noiseLining(cover,roof));
 if(outlet&&p.addons.pipe)parts.push(internalDuct(body,outlet,base,liningLevel-sheet));
 const roofUnderside=hippedUnderside(roofWidth,roofDepth,roof,rise,sheet);
 if(type==='grille'){
  const frame=chimneyFrame(body,rivets,width,depth,base,roof,over,roofUnderside);
  parts.push(frame.posts,...referenceGrille(body,frame,roofUnderside,p.addons?.mesh));
 }else{
  const edgeHeight=roofUnderside(roofWidth/2-1.6,roofDepth/2-1.6);
  const trimInset=Math.min(16,width*.11,depth*.11);
  const faceAt=type==='trim'?()=>-trimInset-5:supportProfile(base,edgeHeight-25,over,type==='mesh');
  if(p.addons?.mesh??(type==="mesh")){
   const rails=create(color,metal,rough),mesh=create("#c6d1d6",.95,.23);
   rails.role="meshRails";mesh.role="mesh";
   const joint=create(color,metal,rough);
   joint.role="roofFrameJoint";
   if(type==='mesh'||type==='open'){
    const minimumOverhang=p.fields?.find(param=>param.key==="overhang")?.min??5;
    const fixed=hippedUnderside(width+2*minimumOverhang,depth+2*minimumOverhang,roof,rise,sheet);
    const ceiling=screened?()=>liningLevel-sheet:roofUnderside;
    const limit=screened?()=>liningLevel-sheet:fixed;
    uprightMeshFrame(rails,mesh,rivets,joint,width-24,depth-24,base+8,limit,ceiling);
   }else{
    const ceiling=type==="trim"&&screened?()=>liningLevel-sheet:roofUnderside;
    fittedMeshFrame(rails,mesh,rivets,joint,width,depth,base+8,faceAt,type==="trim"?liningLevel-15:edgeHeight-25,ceiling,false);
   }
   parts.push(rails,mesh,joint);
  }
  const supports=create(color,metal,rough);
  supports.sheet=sheet;
  supports.role=type==='mesh'?'curvedSupports':'foldedSupports';
  if(type==='mesh')visibleFasteners(roofRivets,roofWidth,roofDepth,roof-8,3);
  if(type==='trim'){
   const flashing=create(color,metal,rough);
   flashing.sheet=sheet;flashing.role="flashing";
   ring(flashing,width+58,depth+58,base-3,width+58,depth+58,base+2);
   ring(flashing,width+58,depth+58,base+2,width-8,depth-8,base+9);
   const ceiling=screened?()=>liningLevel-sheet:roofUnderside;
   const count=p.params?.trimCount??field('trimCount',5);
   const projection=p.params?.trimProjection??Math.min(24,over-2);
   parts.push(flashing,...trimAssembly(body,supports,rivets,width,depth,base,liningLevel,count,projection,trimInset,ceiling));
  }else{
   fittedChimneySupports(supports,rivets,width,depth,base,over,roofUnderside,type==='mesh',faceAt,false);
  }
  parts.push(supports);
 }
 return {family:"chimney-cap-"+type,parts:parts.filter(part=>part.i.length),datum,supportPositions};
}

export function chimney(p){
 if(!p)return null;
 const n=String(p.name||""), s=[n,p.group,p.model,p.url].join(" ").toLowerCase();
 const by=(path,ru)=>p.categoryId===path||p.spec?.category===(path.endsWith("zaborov")?"fence":"chimney")||s.includes("/"+path+"/")||String(p.category||"").toLowerCase().includes(ru);
 const isChimney=by("elementyi-dyimoxodov","дымоход"),isFence=by("elementyi-zaborov","забор");
 if(!isChimney&&!isFence)return null;
 const spec=p.spec||{}, field=(key,fallback)=>{const a=spec.fields?.find?.(f=>f.key===key)?.value;return Number.isFinite(a)&&a>0?a:fallback};
 const A=p.params?.width,B=p.params?.depth;
 const a=n.match(/(\d{2,4})\s*[x×х]\s*(\d{2,4})/i),w=A??(a?+a[1]:field("width",390)),d=B??(a?+a[2]:field("depth",390)),finishSpec=p.color?{...finish(s),color:p.color,metal:p.finish==="zinc"?.83:.52}:finish(s);
 const {color,metal,rough}=finishSpec,part=create(color,metal,rough),details=create(color,metal,Math.min(.6,rough+.07));
 const inner=create("#4e585c",.83,.45), hardware=create("#9aa4a9",.81,.36),wireMat=create("#55616a",.8,.43);
 part.sheet=p.thickness;details.sheet=p.thickness;
 let family, datum;
 if(isFence&&/парапет|parapet/.test(s)){
  const width=p.params?.width??Number((n.match(/(\d{2,4})\s*мм/i)||[])[1]||125);
  const lengthMatch=n.match(/(\d+[.,]\d+|\d+)\s*м(?!м)/iu);
  const length=p.params?.length??(lengthMatch?Number(lengthMatch[1].replace(",","."))*1000:1250);
  const half=width/2;
  const peak=/fencehip|двухскат/.test(s)?width*.20:/fencehouse|домиком/.test(s)?width*.31:0;
  fold(part,[[-half-15,-43],[-half-6,-37],[-half,-31],[-half,0],...(peak?[[0,peak]]:[]),[half,0],[half,-31],[half+6,-37],[half+15,-43]],length,1.05);
  if(peak)bar(details,[0,peak+1,-length/2],[0,peak+1,length/2],3,1.8);
  fold(details,[[-half-13,-42],[-half-11,-38]],length,.9);fold(details,[[half+11,-38],[half+13,-42]],length,.9);
  family=peak?"pitched-parapet":"flat-parapet";
 }else if(isFence&&/колпак|kolpak/.test(s)){
  if(/posttrim|нащельн/.test(s)){
   return tieredCap(part,details,inner,hardware,w,d,field("tiers",3));
  }else if(/postlight|подсвет/.test(s)){
   ring(part,w,d,0,w,d,48,1);
   const lights=create("#f9d793",.08,.22);
   ring(lights,w-12,d-12,47,w-12,d-12,63,2.1);
   ring(details,w-17,d-17,48,w-17,d-17,63,.75);
   const over=2*field("overhang",35);
   hip(part,details,w+over,d+over,78,field("rise",105));
   return {family:"fence-lit-cap",parts:centered([part,details,lights]),datum:rectangle(w,d,0)};
  }else{
   ring(part,w,d,0,w,d,49,1.08);ring(details,w+1,d+1,0,w+9,d+9,3,1);
  const over=2*field("overhang",35);
  ring(part,w,d,49,w+over-2,d+over-2,62,.9);
  hip(part,details,w+over,d+over,68,field("rise",142));
  ring(inner,w-20,d-20,49,w-28,d-28,53,1.15);
  for(const a of rectangle(w-8,d-8,48))screw(hardware,a,2);
   datum=rectangle(w,d,0);
   family="fence-post-cap";
  }
 }else if(isChimney&&/дымник|dyimnik|smoke/.test(s)){
  return pilotChimneyCap(p,w,d,field,finishSpec);
 }else if(isChimney&&/кожух|kozhux/.test(s)){
  const H=field("height",380), ornament=/deco|фигур/.test(s), standing=/seam|фальц/.test(s);
  ring(part,w,d,0,w,d,H-15);
  ring(details,w+28,d+28,0,w,d,9);
  ring(part,w,d,H-15,w+17,d+17,H-6);
  ring(part,w+17,d+17,H-6,w-15,d-15,H);
  if(ornament||standing){
   for(const sign of [-1,1]){
    for(const x of [-w*.28,0,w*.28])bar(details,[x,9,sign*d/2],[x,H-19,sign*d/2],3,5);
    for(const z of [-d*.28,0,d*.28])bar(details,[sign*w/2,9,z],[sign*w/2,H-19,z],3,5);
   }
  }
  const clearance=ornament?95:72;
  foldedSupports(details,hardware,w-18,d-18,H-2,H+clearance-5,standing?0:6,standing?13:21);
  if(ornament){
   for(const band of capBands(part,w,d,H+5,H+clearance-9)) {
    const offset=part.v.length/3;
    for(const position of band.v)part.v.push(position);
    for(const start of band.reverseFaces??[])(part.reverseFaces??=[]).push(part.i.length+start);
    for(const index of band.i)part.i.push(offset+index);
   }
  }
  hip(part,details,w+58,d+58,H+clearance,ornament?19:27);
  datum=rectangle(w,d,0);
  family="chimney-casing";
 }else if(isChimney&&/фартук|fartuk/.test(s)){
  const H=field("height",98), round=/round|кругл/.test(s), standing=/seam|фальц/.test(s);
  if(round){
   const radius=field("diameter",160)/2, count=40;
   const circle=(r,y)=>Array.from({length:count},(_,i)=>{const b=i/count*Math.PI*2;return [Math.cos(b)*r,y,Math.sin(b)*r]});
   const flareRadius=radius+Math.min(H*.52,84,Math.max(.1,Math.min(w,d)*.5-radius-12));
   const circ=circle(flareRadius,4), rim=circle(radius,H), flare=circle(flareRadius+4,1);
   const outer=circle(flareRadius,0).map(([x,y,z])=>{const f=1/Math.max(Math.abs(x)/(w/2),Math.abs(z)/(d/2));return [x*f,y,z*f]});
   for(const [a,b] of edges(count)){
    panel(part,[outer[b],outer[a],flare[a],flare[b]],.95);
    panel(part,[flare[b],flare[a],circ[a],circ[b]],.85);
    panel(part,[circ[b],circ[a],rim[a],rim[b]],.95);
    wire(details,rim[a],rim[b],1.2,5);
   }
  }else{
   ring(part,w+125,d+125,0,w,d,2,.85);ring(details,w+125,d+125,0,w+115,d+115,-4,1.1);ring(part,w,d,2,w,d,H,.95);
   ring(details,w,d,H,w-7,d-7,H-3);
   datum=rectangle(w,d,2);
   if(standing)for(const x of [-w/2-45,w/2+45]){
    const end=d/2+57;
    panel(details,[[x,1,-end],[x,1,end],[x,17,end],[x,17,-end]]);
    panel(details,[[x,17,-end],[x,17,end],[x+Math.sign(x)*6,17,end],[x+Math.sign(x)*6,17,-end]]);
   }
  }
  family="chimney-flashing";
 }else if(isFence&&/picket|штакет/.test(s)){
  fold(part,[[-65,-3],[-59,1],[-56,9],[-49,16],[-16,16],[-12,12],[12,12],[16,16],[49,16],[56,9],[59,1],[65,-3]],spec.length||1500,.85);
  family="picket";
 }else return null;
 return {family,parts:centered([part,details,inner,hardware,wireMat]),datum};
}
