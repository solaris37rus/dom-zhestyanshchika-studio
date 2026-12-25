// Original visual meshes. Nominal geometrical constants are not manufacturing specs.
const TAU=Math.PI*2;
const colours = {"7024":"#3f4249","8017":"#49382e","8019":"#393431","9005":"#1c1c1e","6005":"#244435","3005":"#5f2d36","9003":"#e6e8e4"};
function paint(p,defaultColor="#49382e"){
 if(p.color)return p.color;
 const r=((p.name||"")+" "+(p.url||"")).match(/ral[\s_-]*(\d{4})/i);
 return r?colours[r[1]]||defaultColor:defaultColor;
}
function darken(hex,f){
 const n=parseInt(hex.slice(1),16);
 return "#"+[n>>16,(n>>8)&255,n&255].map(x=>Math.max(0,Math.min(255,Math.round(x*f))).toString(16).padStart(2,"0")).join("");
}
function partsCenter(parts){
 const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
 for(const p of parts)for(let i=0;i<p.v.length;i++) {const k=i%3;lo[k]=Math.min(lo[k],p.v[i]);hi[k]=Math.max(hi[k],p.v[i]);}
 const mid=lo.map((x,k)=>(x+hi[k])/2);
 for(const p of parts)for(let i=0;i<p.v.length;i++)p.v[i]-=mid[i%3];
 return parts;
}
function shell(rows,sides,point,options){
 const {closed=false,reverse=false,color,metal=.38,rough=.37,keep}=options;
 const v=[],i=[],reverseFaces=[],n=(rows+1)*sides;
 for(let face=0;face<2;face++)for(let row=0;row<=rows;row++)for(let j=0;j<sides;j++)v.push(...point(row,j,face));
 const quad=(a,b,c,d,flip=false)=>{
   if(flip!==reverse)i.push(a,c,b,a,d,c);else i.push(a,b,c,a,c,d);
 };
 const last=closed?sides:sides-1;
 for(let row=0;row<rows;row++)for(let j=0;j<last;j++){
   if(keep&&!keep(row,j))continue;
   const k=(j+1)%sides,a=row*sides+j,b=row*sides+k,c=b+sides,d=a+sides;
   quad(a,b,c,d);
   reverseFaces.push(i.length,i.length+3);
   quad(a+n,b+n,c+n,d+n,true);
 }
 for(let j=0;j<last;j++){
   const k=(j+1)%sides,l=rows*sides;
   quad(j,k,k+n,j+n,true);quad(l+j,l+k,l+k+n,l+j+n);
 }
 if(!closed)for(let row=0;row<rows;row++){
   const a=row*sides,b=a+last;
   quad(a,a+sides,a+sides+n,a+n);quad(b,b+sides,b+sides+n,b+n,true);
 }
 return {v,i,reverseFaces,color,metal,rough};
}
function extrudedProfile(profile,length,color,rough=.39){
 const sides=profile.length;
 return shell(1,sides,(row,j,face)=>[length*(row-.5),...profile[j][face]],{color,rough});
}
function gutterChannel(p,color){
 const n=((p.name||"")+" "+(p.url||"")).match(/(\d+(?:[.,]\d+)?)\s*(?:м(?!м)|m)(?:\b|[^\w.]|$)/giu);
 const meters=n?.map(x=>parseFloat(x.replace(",","."))).find(x=>x>=1&&x<=9) || 3;
 const diameter=p.params?.diameter??(+(p.name||"").match(/(\d+)\s*мм/i)?.[1]||value(p,"diameter",125));
 const r=diameter*.5, depth=r*1.25,L=value(p,"length",meters*1000),T=p.thickness??.65;
 // Broad open arc with thickness, two separate folds/rolls around the free edges.
 const angles=Array.from({length:97},(_,j)=>Math.PI*j/96);
 const profile=angles.map(a=>{
   const y=-depth*Math.sin(a),z=r*Math.cos(a);
   const ny=-Math.sin(a)/depth,nz=Math.cos(a)/r,k=T/Math.hypot(ny,nz);
   return [[y,z],[y-ny*k,z-nz*k]];
 });
 const steel={color,metal:.40,rough:.36};
 const body=extrudedProfile(profile,L,color);
 const rolls=[-1,1].map(side=>shell(1,28,(row,j,face)=>{
   const a=TAU*j/28,rr=3.35-(face?.72:0);
   return [L*(row-.5),(side<0?5.7:1.6)+rr*Math.sin(a),side*(r-1.6)+rr*Math.cos(a)];
 },{closed:true,...steel}));
 // Rear roll starts from an upturned return leg which is visible from both ends.
 const returnLeg=extrudedProfile([[[0,-r],[0,-r+.68]],[[5.1,-r],[5.1,-r+.68]],[[7.5,-r+1.8],[7,-r+2.35]]],L,color);
 return [body,...rolls,returnLeg];
}
function rectangularHole(cx,cy,z,dx,dy,rad,color,T=1.6){
 const S=32;
 return shell(1,S,(row,j,face)=>{
  const t=TAU*j/S+Math.PI/4,C=Math.cos(t),Sn=Math.sin(t);
  const R=face?rad:1/Math.max(Math.abs(C)/dx,Math.abs(Sn)/dy);
  return [cx+R*C,cy+R*Sn,z+T*(row-.5)];
 },{closed:true,color,rough:.42});
}
function shortHook(p,color){
 const diameter=p.params?.diameter??(+(p.name||"").match(/(\d+)\s*мм/i)?.[1]||value(p,"diameter",125));
 const r=diameter*.53,depth=r*1.02,C=value(p,"depth",diameter*.35),sheet=p.thickness;
 const path=[
  [41,-r+2,.16,.987],[36,-r+.6,.12,.993],[28,-r,.02,1],[19,-r,0,1],[8,-r,0,1]
 ];
 for(let k=0;k<=40;k++){
  const a=Math.PI*k/40;
  const normalLength=Math.hypot(r*Math.sin(a),depth*Math.cos(a));
  path.push([-depth*Math.sin(a),-r*Math.cos(a),r*Math.sin(a)/normalLength,depth*Math.cos(a)/normalLength]);
 }
 path.push([4,r-.5,-.12,-.993],[9,r-1.4,-.1,-.995],[12,r-1.5,0,-1]);
 for(let k=1;k<=15;k++){
   const a=Math.PI*k/15;
   path.push([12+6.6*Math.sin(a),r+5.1-6.6*Math.cos(a),Math.sin(a),-Math.cos(a)]);
 }
 path.push([12,r+16.7,1,0],[10.4,r+18.1,.66,.75]);
 const strap=shell(14,path.length,(row,j,f)=>{
   const x=(row/14-.5)*C,q=path[j];
   const edge=Math.abs(x)/(C/2);
   const stamp=(edge>.6?(edge-.6)*2.1:0)*((j>4&&j<45)?1:0);
   const d=(f?(sheet??2.45):0)+stamp;
   return [x,q[0]+q[2]*d,q[1]+q[3]*d];
 },{reverse:true,color,rough:.39});
 // Through holes in the two mounting ears, not paint/texture dots.
 const holes=[];
 for(const a of [-1,1])for(const y of [15.1,31.3]){
   holes.push(rectangularHole(a*(C/2+4.4),y,-r+(y>22?.2:0),4.55,8.15,2.4,color,sheet));
 }
 return [strap,...holes];
}
function elbow(p,color,drain=false){
 const text=(p.name||"")+" "+(p.url||"");
 const d=p.params?.diameter??(+(p.name||"").match(/(\d+)\s*мм/i)?.[1]||value(p,"diameter",90));
 const angle=(p.params?.angle??(+text.match(/(\d+)[\s-]*(?:градус|gradus)/i)?.[1]||value(p,"angle",60)))*Math.PI/180;
 const radius=d*.5,B=radius*2.15, lead=radius*1.43,tail=drain?value(p,"depth",130):radius*1.30,T=p.thickness??.68,N=96;
 // Tangent transition from each straight socket into the smooth centerline.
 const section=[[-lead,0,0,radius-.6],[-lead+1.35,0,0,radius],[-lead+4.8,0,0,radius],[0,0,0,radius]];
 for(let k=1;k<=42;k++){
  const a=k*angle/42;
  section.push([B*Math.sin(a),B*(1-Math.cos(a)),a,radius]);
 }
 const end=section[section.length-1];
 for(const s of [tail-9,tail-3.1,tail-1.8,tail]){
  section.push([end[0]+s*Math.cos(angle),end[1]+s*Math.sin(angle),angle,radius-(s>=tail-1.8?.64:0)]);
 }
 const ring=(j,d)=>TAU*j/d;
 const point=(k,a,radiusOffset)=>{
   const c=section[k],rr=c[3]+radiusOffset,dx=-Math.sin(c[2])*rr*Math.cos(a),dy=Math.cos(c[2])*rr*Math.cos(a);
   return [c[0]+dx,c[1]+dy,rr*Math.sin(a)];
 };
 const base=shell(section.length-1,N,(row,j,f)=>point(row,ring(j,N),f?-T:0),{closed:true,color,rough:.35});
 const seam=shell(section.length-1,5,(row,j,f)=>point(row,Math.PI*.79+(j-2)*.018,f?.06:.52),
  {color:darken(color,.87),rough:.43});
 return [base,seam];
}
function value(p,key,fallback){
 if(Number.isFinite(p.params?.[key]))return p.params[key];
 const a=p.spec?.fields?.find(x=>x.key===key||x.id===key)||p.spec?.dims?.find(x=>x.key===key||x.id===key);
 const n=Number(a?.value);
 return Number.isFinite(n)&&n>0?n:fallback;
}
function block(x,y,z,w,h,d,color,metal=.38){
 const X=w/2,Y=h/2,Z=d/2;
 const v=[-X,-Y,-Z, X,-Y,-Z, X,Y,-Z, -X,Y,-Z, -X,-Y,Z, X,-Y,Z, X,Y,Z,-X,Y,Z];
 for(let i=0;i<24;i+=3){v[i]+=x;v[i+1]+=y;v[i+2]+=z;}
 return {v,i:[0,2,1,0,3,2,4,5,6,4,6,7,0,4,7,0,7,3,1,2,6,1,6,5,0,1,5,0,5,4,3,7,6,3,6,2],color,metal,rough:.4};
}
function ringY(rows,color,rough=.37){
 const S=96;
 return shell(rows.length-1,S,(i,j,f)=>{
  const [y,rx,rz,k=0]=rows[i],a=TAU*(j+.5)/S,c=Math.cos(a),s=Math.sin(a);
  const K=1+(1/Math.max(Math.abs(c),Math.abs(s))-1)*k;
  return [(rx-(f?.78:0))*K*c,y,(rz-(f?.78:0))*K*s];
 },{closed:true,reverse:true,color,rough});
}
function cappedDisk(profile,length,color){
 const n=profile.length,v=[],i=[],reverseFaces=[];
 for(const x of [-length*.5,length*.5])for(const [y,z] of profile)v.push(x,y,z);
 v.push(-length*.5,-12,0,length*.5,-12,0);
 for(let j=0;j<n;j++){
  const k=(j+1)%n;
  reverseFaces.push(i.length+3);
  i.push(2*n,k,j,2*n+1,j+n,k+n,j,k+n,j+n,j,k,k+n);
 }
 return {v,i,reverseFaces,color,metal:.38,rough:.48};
}
function connector(p,color,plug){
 const r=value(p,"diameter",125)*.52,H=r*1.25,L=plug?17:value(p,"depth",75),T=.86;
 const lead=plug?L*-.47:0;
 const channel=(len,offset,thick,c,at=0)=>shell(1,63,(row,j,f)=>{
  const a=Math.PI*j/62,ds=offset-(f?thick:0);
  return [at+lead+(row-.5)*len,-(H+ds)*Math.sin(a),(r+ds)*Math.cos(a)];
 },{color:c,rough:.43});
 if(plug){
  const profile=Array.from({length:64},(_,i)=>[-H*Math.sin(Math.PI*i/63),r*Math.cos(Math.PI*i/63)]);
  return [block(0,0,0,4,5,2*r+20,color),cappedDisk(profile,1.5,color),channel(L,1.0,T,color),channel(2.4,.15,1.1,darken(color,.65))];
 }
 const rail=darken(color,.70);
 const band=Math.min(42,L*.84);
 const gasket=channel(band,-.45,2.4,rail); gasket.metal=.1;gasket.rough=.72;
 return [channel(L,1.1,T,color),gasket,channel(5,1.8,1.2,color),
  ...[-2,-1,0,1,2].map(j=>channel(Math.min(2,band*.09),-2.8,1,rail,j*band*.18)),
  block(0,2,-r,Math.min(L,32),5,7,color),
  block(0,4,r+1.5,26,10,3,color),block(0,9,r-1,24,3,12,color)];
}
function straight(p,color){
 const r=value(p,"diameter",90)*.5,L=value(p,"length",3000);
 const parts=[ringY([[-L*.5,r-.6,r-.6],[-L*.5+3,r,r],[L*.5-40,r,r],[L*.5-32,r+1.4,r+1.4],[L*.5,r+1.4,r+1.4]],color)];
 const patch=(y1,y2,rr)=>{
  const a=Math.PI*.64;
  return shell(1,5,(i,j,f)=>[(rr-(f?.22:0))*Math.cos(a+.009*j),(i?y2:y1),(rr-(f?.22:0))*Math.sin(a+.009*j)],{color:darken(color,.92),reverse:true});
 };
 const hem=ringY([[L*.5-3,r+1.4,r+1.4],[L*.5-1.6,r+2.1,r+2.1],[L*.5,r+1.8,r+1.8]],color);
 const cuff=shell(1,160,(row,j,f)=>{
  const angle=j/160*TAU;
  const crimp=Math.max(0,Math.cos(20*angle))*(row?1.05:.22);
  const width=r+1.4+crimp-(f?.6:0);
  return [Math.cos(angle)*width,L*.5-(row?3.2:29),Math.sin(angle)*width];
 },{color,closed:true});
 return [...parts,patch(-L*.5+4,L*.5-41,r+.4),patch(L*.5-32,L*.5-.6,r+1.8),hem,cuff];
}
function clamp(p,color){
 const r=value(p,"diameter",90)*.5+2, W=value(p,"depth",25),T=1.5;
 const collar=shell(1,64,(u,j,f)=>{
  const a=.115+(TAU-.23)*j/63,R=r-(f?T:0);
  return [Math.sin(a)*R,(u-.5)*W,Math.cos(a)*R];
 },{reverse:false,color});
 // Locate the two pierced ears at the actual ends of the collar.
 const x=Math.sin(.115)*r, z=Math.cos(.115)*r;
 const ears=[-x,x].map(at=>{
  const ear=rectangularHole(0,0,0,9,W/2,Math.min(3,W*.31),color,T);
  for(let i=0;i<ear.v.length;i+=3){
   const u=ear.v[i];
   ear.v[i]=at+ear.v[i+2];ear.v[i+2]=z+8.5-u;
  }
  return ear;
 });
 return [collar,...ears,block(0,0,-r-9,24,17,18,color),block(0,0,-r-20,34,32,4,color)];
}
function hopper(p,color,saddle){
 const R=value(p,"diameter",saddle?125:90)*.5;
 const r=saddle?value(p,"outlet",90)*.5:R;
 if(saddle){
  // Open gutter saddle along Z. Proportions estimated from type-outlet--front.
  const L=R*1.05, neck=-R*1.86-r*.48, t=Math.min(.75,R*.025,r*.025);
  const N=32, parts=[];
  // Both faces carry the same coating on this fitting.
  function sheet(rows,sides,point,reverse=false,closed=false){
   const part=shell(rows,sides,point,{color,reverse,closed,metal:.31,rough:.42});
   part.reverseFaces=[];
   parts.push(part);
  }
  sheet(5,N*4,(row,j,f)=>{
   const a=TAU*(j/N-.5)/4,side=Math.floor(j/N),u=j%N/N;
   const radius=r-f*t, x=radius*Math.cos(a),z=radius*Math.sin(a);
   if(row<2)return [x,neck-(row?0:r*1.18),z];
   const sign=side<2?1:-1, angle=Math.PI*u;
   const X=sign*(R-f*t)*(side%2?Math.cos(angle):1);
   const Z=sign*(L-f*t)*(side%2?1:2*u-1);
   const Y=side%2?-1.17*R*Math.sin(angle):0;
   // Round the shoulder where the tapered walls meet the straight pipe.
   const k=[0,0,.035,.092,.82,1][row], blend=k*(row===2?.52:1);
   return [x+(X-x)*blend,neck+(Y-neck)*k,z+(Z-z)*blend];
  },true,true);
  // Expose the cut sheet edge only along the two U-shaped ends.
  const body=parts[0], rimStart=body.i.length-4*N*12;
  for(const start of [N,3*N])for(let j=start;j<start+N;j++){
   const edge=rimStart+12*j+6;
   body.reverseFaces.push(edge,edge+3);
  }
  // Four retaining tabs with narrowed slots and rounded top corners.
  for(let n=0;n<4;n++){
   const mid=L*(n-1.5)/2;
   sheet(6,2,(row,j,f)=>{
    const h=[0,.17,.205,.23,.69,.736,.75][row];
    const half=[.25,.25,.239,.226,.199,.18,.153][row];
    return [-R+f*t,h*R,mid+(2*j-1)*L*half];
   });
  }
  // Folded front lip.
  sheet(3,2,(row,j,f)=>[
   R+[0,.048,.061,.16][row]*R-f*t*(row===3?0:1),
   [0,.16,.17,.185][row]*R+f*t*(row===3?1:0),(2*j-1)*L
  ],true);
  return parts;
 }
 const W=value(p,"width",250)/2,D=value(p,"depth",210)/2,H=value(p,"height",180);
 const level=-H*.41, transition=-H+Math.min(50,H*.22), lip=Math.min(1,H/90);
 const rows=[[-H-50,r,r],[-H-13,r,r],[-H,r+3,r+3],[transition,r+13,r+13],
  [level,W,D],[level+3*lip,W+3,D+3],[level+8*lip,W+3,D+3],[level+12*lip,W,D],
  [-H*.22-3*lip,W,D],[-H*.22,W+2,D+2],[-H*.22+3*lip,W,D],
  [-10*lip,W,D],[-7*lip,W+4,D+4],[-lip,W+4,D+4],[2,W+2,D+2],[2,W,D]];
 const parts=[ringY(rows,color)];
 for(const y of [-H-22,-H-6])parts.push(ringY([[y,r+.5,r+.5],[y+3,r+1.15,r+1.15]],color));
 return parts;
}
function angleChannel(p,color){
 const R=value(p,"diameter",125)*.5,D=R*1.24,T=.7;
 const A=Math.min(155,value(p,"angle",90))*Math.PI/180;
 // Both straight runs terminate on the same bisector, including the rolled edges.
 const m=Math.tan(A/2), L=R*1.4+(R+3)*m;
 const coord=(i,y,z)=>i===0?[-L,y,z]:i===1?[-z*m,y,z]:
  [L*Math.cos(A)-z*Math.sin(A),y,L*Math.sin(A)+z*Math.cos(A)];
 const body=shell(2,62,(i,j,f)=>{
 const a=Math.PI*j/61; return coord(i,-(D-(f?T:0))*Math.sin(a),(R-(f?T:0))*Math.cos(a));
 },{color});
 const edges=[-1,1].map(s=>shell(2,20,(i,j,f)=>{
 const a=TAU*j/20,r=3-(f?.72:0);
 return coord(i,1+r*Math.sin(a),s*(R-1)+r*Math.cos(a));
 },{color,closed:true}));
 return [body,...edges];
}
function tee(p,color){
 const diameter=value(p,"diameter",90),r=diameter*.5,H=Math.max(2.7*r,value(p,"depth",285)),A=(90-Math.min(90,value(p,"angle",60)))*Math.PI/180,T=.78;
 const N=100,M=94;
 // Cut the receiver wall where the angled branch crosses it. Both sleeves stay open.
 const c=Math.cos(A),s=Math.sin(A),Y=H*.02,RB=r*.98;
 const main=shell(M,N,(row,j,f)=>{
 const y=H*(row/M-.5),a=TAU*j/N,rr=r-(f?T:0)+(row>=M-5?1.2:0);
 return [Math.cos(a)*rr,y,Math.sin(a)*rr];
 },{closed:true,reverse:true,color,keep:(row,j)=>{
 const y=H*((row+.5)/M-.5)-Y,a=TAU*(j+.5)/N,x=Math.cos(a)*r,z=Math.sin(a)*r;
 return x<0 || (y*c-x*s)**2+z*z>=Math.pow(RB+.5,2);
 }});
 const branch=shell(3,N,(k,j,f)=>{
 const a=TAU*j/N,rr=RB-(f?T:0)+(k===0?1.7:0)-(k===3?.5:0),z=Math.sin(a)*rr,off=Math.cos(a)*rr;
 const rim=(Math.sqrt(Math.max(0,r*r-z*z))+off*s)/c;
 const len=[rim-.85,rim+3,r*2.08,r*2.33][k];
 return [len*c-off*s,Y+len*s+off*c,z];
 },{closed:true,color});
 const beads=[-1,1].map(sign=>{
  const y=sign*H*.34;
  return ringY([[y-2,r,r],[y,r+1.6,r+1.6],[y+2,r,r]],color);
 });
 return [main,branch,...beads];
}
const virtual={
 gutter:["Полукруглый водосточный желоб",gutterChannel],outlet:["Выпускная воронка",(p,c)=>hopper(p,c,true)],
 collector:["Прямоугольная водосборная воронка",(p,c)=>hopper(p,c,false)],
 splice:["Соединитель желоба с прокладкой",(p,c)=>connector(p,c,false)],
 gutterPlug:["Заглушка желоба",(p,c)=>connector(p,c,true)],
 bracket:["Короткий крюк желоба",shortHook],gutterAngle:["Поворот желоба",angleChannel],
 pipe:["Прямая водосточная труба",straight],pipeClamp:["Хомут водосточной трубы",clamp],
 elbow:["Колено водосточной трубы",elbow],tee:["Тройник водосточной трубы",tee],
 drainEnd:["Сливной отвод",(p,c)=>elbow(p,c,true)]
};

export function gutter(p){
 const spec=Object.hasOwn(virtual,p.model)?virtual[p.model]:null;
 if(spec){ return {parts:partsCenter(spec[1](p,paint(p,"#858a8d"))),family:spec[0]}; }
 const key=[p.categoryId,p.category,p.parent,p.name,p.url,p.model].filter(Boolean).join(" ").toLowerCase();
 if(!/водост|vodost|gutter|downspout/.test(key))return null;
 const color=paint(p); let parts,family;
 if(/колено|koleno|elbow/.test(key)){parts=elbow(p,color);family="Колено водосточной трубы";}
 else if(/крюк|kryuk|kronshtejn|hook/.test(key)){parts=shortHook(p,color);family="Короткий крюк желоба";}
 else if(/желоб|жёлоб|zhelob|gutter/.test(key)){parts=gutterChannel(p,color);family="Полукруглый водосточный желоб";}
 else return null;
 return {parts:partsCenter(parts),family};
}
