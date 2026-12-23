import * as T from 'three';
import {OrbitControls} from './vendor/OrbitControls.js?v=studio-white-v7';
import {sectionBounds} from './workbench-mesh.mjs?v=studio-request-v25';

const views = {front:[1.55,1.13,1.87],low:[1.85,.30,1.12],elevation:[0,.04,1],top:[0,1,.00001],bottom:[0,-1,.00001],side:[1,0,.00001]};
function reflections(renderer) {
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const ctx=canvas.getContext('2d');
  const fill=ctx.createLinearGradient(0,0,0,256);
  fill.addColorStop(0,'#e9edf3');fill.addColorStop(.44,'#949a9e');fill.addColorStop(.61,'#4a5156');fill.addColorStop(1,'#666966');
  ctx.fillStyle=fill;ctx.fillRect(0,0,512,256);
  ctx.fillStyle='#fffbec';ctx.fillRect(42,31,103,35);ctx.fillStyle='#eef5ff';ctx.fillRect(330,57,93,29);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.mapping=T.EquirectangularReflectionMapping;
  const generator=new T.PMREMGenerator(renderer);
  const target=generator.fromEquirectangular(texture);
  generator.dispose(); texture.dispose();
  return target.texture;
}

function noiseTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#809f9b';ctx.fillRect(0,0,512,256);
  const colors=['#ddc477','#acc7bd','#96aaa9','#bfc9a0'];
  ctx.font='bold 23px Segoe UI, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<4;i++){
    const x=(i%2)*256,y=Math.floor(i/2)*128;
    ctx.fillStyle=colors[i];ctx.fillRect(x+2,y+2,252,124);
    ctx.fillStyle='#243a35';ctx.fillText('Дом Жестянщика',x+128,y+64);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

export function createViewer(host, buttons, note, badge) {
  let markTexture, inspectionCamera;
  const inspect=document.getElementById("roof-inspect");
  const silverBack=true;
  let renderer, scene, camera, controls, object, contextLost=false, selected, magnification=1, referenceSpan=0;
  const fallback=document.createElement('img');
  fallback.className='fallback-image'; fallback.alt='Иллюстрация формы';
  fallback.hidden=true;host.append(fallback);
  try {
    renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.22;
    renderer.setClearColor(0,0);
    renderer.domElement.setAttribute('aria-label','Вращаемая объёмная модель изделия');
    host.append(renderer.domElement);
    scene=new T.Scene();
    scene.environment=reflections(renderer);
    scene.add(new T.HemisphereLight(0xf6f6ff,0x85857a,2.1));
    const key=new T.DirectionalLight(0xffefda,2.28);key.position.set(3,6,5);scene.add(key);
    const rim=new T.DirectionalLight(0xd9e9ff,1.05);rim.position.set(-5,3,-4);scene.add(rim);
    if(silverBack){
      const underside=new T.DirectionalLight(0xeaf2f7,1.38);
      underside.position.set(1.5,-4,2.3);scene.add(underside);
    }
    camera=new T.OrthographicCamera(-1,1,1,-1,.01,30);
    camera.position.set(...views.front);
    controls=new OrbitControls(camera,renderer.domElement);
    controls.enablePan=false; controls.minZoom=.55; controls.maxZoom=3.5;
    controls.addEventListener('change',()=>{
      magnification=camera.zoom;
      render();
    });
    renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;showFallback();});
    renderer.domElement.addEventListener('webglcontextrestored',()=>{
      contextLost=false;
      scene.environment.dispose();
      scene.environment=reflections(renderer);
      if(selected)show(...selected);
    });
  } catch {
    renderer?.domElement.remove();
    renderer?.dispose();
    renderer=null;
  }
  function render() {
    if(renderer&&!contextLost&&object)renderer.render(scene,camera);
  }
  function resize() {
    if(!renderer)return;
    const width=host.clientWidth,height=host.clientHeight;
    if(!width||!height)return;
    const ratio=width/height;
    camera.left=-Math.max(1,ratio)*.59; camera.right=-camera.left;
    camera.top=Math.max(1,1/ratio)*.59;camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
    render();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(host);

  function showFallback() {
    const [,p,ownerPhoto]=selected??[];
    const src=ownerPhoto||(p?.illustration? p.illustration+new URL(import.meta.url).search : '');
    fallback.hidden=!src;
    if(src)fallback.src=src;
    else fallback.removeAttribute('src');
    if(renderer)renderer.domElement.hidden=true;
    note.textContent=(!renderer||contextLost)?'WebGL недоступен. '+(src?(ownerPhoto?'Фото оригинала.':'Ориентировочная иллюстрация.'):'Иллюстрация отсутствует.'):'Для этой позиции объёмная форма отсутствует.';
    note.hidden=false;
    badge.textContent=ownerPhoto?'Фото изделия':'Статичный вид';
    buttons.forEach(button=>{button.disabled=true;});
    host.dataset.renderer='fallback';
  }

  function show(mesh,p,ownerPhoto) {
    const sameProduct=selected?.[1]===p;
    selected=[mesh,p,ownerPhoto];
    if(mesh) {
      if(silverBack)host.dataset.silverReverse=String(mesh.parts.some(part=>part.reverseFaces?.length));
      const measured=sectionBounds(mesh.parts);
      host.dataset.extents=JSON.stringify(measured.span);
      if(mesh.datum)host.dataset.datum=JSON.stringify(mesh.datum);
      else delete host.dataset.datum;
    } else {
      delete host.dataset.extents;
      delete host.dataset.datum;
    }
    if(!renderer||contextLost||!mesh){inspect.hidden=true;showFallback();return;}
    fallback.hidden=true;note.hidden=true;renderer.domElement.hidden=false;
    badge.textContent='Ориентировочная форма';
    host.dataset.renderer='webgl';
    host.dataset.family=mesh.family;
    host.dataset.parts=JSON.stringify(mesh.parts.map(part=>part.role).filter(Boolean));
    if(object){
      scene.remove(object);
      object.traverse(child=>{
        if(!child.isMesh)return;
        child.geometry.dispose();
        for(const material of [child.material].flat())material.dispose();
      });
    }
    object=new T.Group();
    const {min,max,span}=sectionBounds(mesh.parts);
    const diagonal=Math.hypot(...span);
    if(!sameProduct||!referenceSpan)referenceSpan=diagonal;
    const longGrille=mesh.family==="chimney-cap-grille"&&Math.max(span[0],span[2])>=1000;
    const scale=1/Math.max(longGrille?1850:referenceSpan*.86,diagonal*.73);
    host.dataset.modelScale=String(scale);
    object.scale.setScalar(scale);
    object.position.set(...min.map((n,i)=>-(n+max[i])*scale/2));
    for(const part of mesh.parts){
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(part.v,3));
      if(part.role==='noiseLining'){
        markTexture??=noiseTexture();
        geom.setAttribute('uv',new T.Float32BufferAttribute(part.uv,2));
        geom.setIndex(part.i);
        const foil=new T.Mesh(geom,new T.MeshBasicMaterial({map:markTexture,side:T.FrontSide,toneMapped:false}));
        foil.userData.role=part.role;object.add(foil);continue;
      }
      const coat=new T.MeshStandardMaterial({color:part.color,metalness:part.metal??.44,roughness:part.rough??.4,side:T.DoubleSide});
      if(part.color==='#fbfdff'){
        coat.metalness=.34;
        coat.emissive.set('#c9d6e5');
        coat.emissiveIntensity=.14;
      }
      if(silverBack&&part.reverseFaces?.length){
        const starts=new Set(part.reverseFaces), back=[], front=[];
        for(let i=0;i<part.i.length;i+=3){
          const target=starts.has(i)?back:front;
          target.push(part.i[i],part.i[i+1],part.i[i+2]);
        }
        geom.setIndex(front.concat(back));
        geom.addGroup(0,front.length,0);geom.addGroup(front.length,back.length,1);
        const silver=new T.MeshStandardMaterial({color:'#b5bfc3',metalness:.49,roughness:.46,side:T.DoubleSide});
        geom.computeVertexNormals();
        object.add(new T.Mesh(geom,[coat,silver]));object.children.at(-1).userData.role=part.role;
      }else{
        geom.setIndex(part.i);geom.computeVertexNormals();
        object.add(new T.Mesh(geom,coat));object.children.at(-1).userData.role=part.role;
      }
    }
    const foil=mesh.parts.some(part=>part.role==='noiseLining');
    host.dataset.marks=JSON.stringify(foil?['Дом Жестянщика']:[]);
    if(!foil||!sameProduct)closeInspection();
    inspect.hidden=!foil;
    applyInspection();
    scene.add(object);

    camera.zoom=magnification;
    camera.updateProjectionMatrix();
    buttons.forEach(button=>{button.disabled=false;});
    resize();
  }
  if(renderer)buttons.forEach(button=>button.addEventListener('click',()=>{
    const view=button.dataset.view;
    if(views[view]){
      camera.position.set(...views[view]);
      host.dataset.cameraView=view;
      controls.target.set(0,0,0);
      controls.update();
    } else {
      magnification=T.MathUtils.clamp(magnification*(view==='in'?1.2:1/1.2),.55,3.5);
      camera.zoom=magnification;
      camera.updateProjectionMatrix();
    }
    render();
  }));
function applyInspection(){
    for(const child of object?.children??[])child.visible=!inspectionCamera||['roof','noiseLining'].includes(child.userData.role);
    inspect.setAttribute('aria-pressed',String(Boolean(inspectionCamera)));
    inspect.textContent=inspectionCamera?'Вернуться к изделию':'Осмотреть покрытие крыши';
  }
  function closeInspection(){
    if(!inspectionCamera)return;
    const previous=inspectionCamera;
    inspectionCamera=null;
    camera.position.copy(previous.position);
    controls.update();
  }
  inspect.addEventListener('click',()=>{
    if(inspectionCamera)closeInspection();
    else {
      inspectionCamera={position:camera.position.clone()};
      camera.position.set(...views.bottom);
      controls.update();
    }
    applyInspection();render();
  });

  const expand=document.getElementById('fullscreen-toggle');
  if(expand)enableFullscreen(host.closest(".preview"),expand);
  return {show, camera:()=>camera?{position:camera.position.toArray(),zoom:camera.zoom}:null};
}

function enableFullscreen(panel,button){
  const dialog=document.getElementById('preview-expanded');
  const container=panel.parentElement;
  const update=()=>{
    const expanded=document.fullscreenElement===panel||dialog.open;
    button.textContent=expanded?'Свернуть':'На весь экран';
    button.setAttribute('aria-pressed',String(expanded));
  };
  document.addEventListener('fullscreenchange',update);
  dialog.addEventListener('close',()=>{
    container.prepend(panel);
    update();button.focus({preventScroll:true});
  });
  button.addEventListener('click',async()=>{
    if(dialog.open){dialog.close();return;}
    if(document.fullscreenElement===panel){await document.exitFullscreen();return;}
    if(document.fullscreenEnabled&&panel.requestFullscreen){
      try{await panel.requestFullscreen();return;}catch{/* Use the dialog when the embed denies fullscreen. */}
    }
    dialog.append(panel);dialog.showModal();
    update();button.focus({preventScroll:true});
  });
}
