import {trimCapacity,trimDefault,needsSheet,fixedConfiguration,sheetOptions,hasNoiseOption,noiseLabel,hasChimneyOptions,hasChimneyExtras,chimneyOptions,chimneyOptionsList,finishLocked,finishText,outletFits} from './validation.mjs?v=studio-request-v23';
import {workshopOrder} from './palette.mjs?v=studio-request-v16';
import {initRequests} from './requests.mjs?v=studio-request-v23';
import {paints, meshFor, defaultValues} from './workbench-mesh.mjs?v=studio-catalog-v28';
import {createViewer} from './viewer.mjs?v=studio-catalog-v28';

const $ = id => document.getElementById(id);
const $$ = query => [...document.querySelectorAll(query)];
const mode = document.body.dataset.edition;
const build=document.querySelector('meta[name=build]').content;
const studio=mode==='wizard', project=mode==='batch', drawing=mode==='drawing';
const query=new URLSearchParams(location.search);
const fromCatalog=location.pathname.endsWith('/catalog.html');
const cartKey='dom-zhestyanshchika-cart-v1', projectKey='dom-zhestyanshchika-project-v2';
const money = new Intl.NumberFormat('ru',{style:'currency',currency:'RUB',minimumFractionDigits:0,maximumFractionDigits:2});
const fmt = new Intl.NumberFormat('ru',{maximumFractionDigits:2});
const modelStep=['Модель',['selection'],'К размерам'];
const sizeStep=['Размеры',['dimension-block'],'К покрытию'];
const finishStep=['Покрытие',['finish-block'],'К сводке'];
const reviewStep=['Сводка',['review-block']];
const flows={
  fast:[['Модель',['selection'],'К параметрам'],['Размеры и покрытие',['dimension-block','finish-block'],'Проверить заказ'],['Заказ',['review-block']]],
  wizard:[modelStep,['Размеры',['dimension-block'],'Подтвердить'],['Покрытие и допы',['finish-block']]],
  batch:[modelStep,sizeStep,['Покрытие',['finish-block'],'Проверить позицию'],['В ведомость',['review-block']]],
  drawing:[modelStep,sizeStep,['Покрытие',['finish-block'],'К эскизу'],['Эскиз',['attachments'],'К черновику'],['Черновик',['review-block']]],
};
const flow=flows[mode], lastStep=flow.length-1;
const stepPanels=[...new Set(flow.flatMap(([,panels])=>panels))];
const previewButtons=$$('[data-view]');
let inventory, structure, edition, photos, viewer, products, state, attachment, attachmentURL, renderFrame;
let requests;
let step=0, furthestStep=0, compareZinc=false, showAll=fromCatalog||query.has('q')||query.has('section'), limit=24, editing=null;
let rows=[], basket=new Map(), draft='', lastMeshKey='';
const priceOf=p=>{
  const raw=String(p?.price??'');
  return p?.kind==='sku'&&/^\d[\d\s]*(?:[.,]\d{1,2})?\s*₽$/.test(raw)?Number(raw.replace(/[\s₽]/g,'').replace(',','.')):0;
};
const element=(tag,text,cls)=>{
  const result=document.createElement(tag);
  if(text)result.textContent=text;
  if(cls)result.className=cls;
  return result;
};
function button(text,action,cls) {
  const b=element('button',text,cls);
  b.type='button';
  b.addEventListener('click',action);
  return b;
}
function link(text,href) {
  const a=element('a',text);
  a.href=href;return a;
}
function storage(key,value) {
  try{
    if(value===undefined)return JSON.parse(localStorage.getItem(key)??'null');
    localStorage.setItem(key,JSON.stringify(value));
  }catch{return null;}
}
const fold=text=>String(text??'').toLowerCase().replace(/ё/g,'е').replace(/(\d)\s*[×xх]\s*(\d)/g,'$1 $2').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const balance=fields=>fields.every(f=>fits(f,state.values[f.key]));
const amount=s=>!s.texture&&!s.maker&&!s.noiseReduction&&!hasChimneyExtras(s.p,s.chimneyOptions)&&priceOf(s.p)&&s.finish===s.p.finish&&(s.thickness===null||s.thickness===s.p.sheet)&&s.p.fields.every(f=>s.values[f.key]===f.value)?priceOf(s.p)*s.qty:0;
function photosFor(product) {
  const result=(photos[product.productKey]??[]).map(photo=>({...photo,src:'photos/'+photo.file+'?v='+build}));
  if(result.length||product.kind!=='sku'||document.body.dataset.pilot==='showcase')return result;
  return (photos['type-'+product.model]??[]).filter(photo=>photo.catalogTitle).map(photo=>
    ({...photo,example:true,src:'photos/'+photo.file+'?v='+build}));
}
function initPhotoFilters() {
  const ns='http://www.w3.org/2000/svg';
  const node=(tag,attrs)=>{
    const item=document.createElementNS(ns,tag);
    for(const [name,value] of Object.entries(attrs))item.setAttribute(name,value);
    return item;
  };
  const negative=(raw,level,i)=>{
    if(i===0||i===8)return level;
    const strength=[0,.34,.62,.84,1,.95,.72,.34,0][i];
    return Math.max(0,Math.min(1,level+(raw-.5)*strength*.76));
  };
  const grayValues=[0,.085,.21,.32,.47,.61,.76,.90,1];
  for(const [finish,[,color]] of Object.entries(paints)){
    if(finish.endsWith('Photo'))continue;
    const filter=node('filter',{id:'photo-finish-'+finish,'color-interpolation-filters':'sRGB'});
    filter.append(node('feColorMatrix',{type:'saturate',values:0}));
    const transfer=node('feComponentTransfer',{});
    for(const [i,channel] of ['R','G','B'].entries()){
      const raw=parseInt(color.slice(1+i*2,3+i*2),16)/255;
      const table=grayValues.map((level,index)=>negative(raw,level,index).toFixed(3));
      transfer.append(node('feFunc'+channel,{type:'table',tableValues:table.join(' ')}));
    }
    filter.append(transfer);
    $('photo-filters').append(filter);
  }
}
function photoFinish(frame, finish) {
  const known=paints[finish]&&!finish.endsWith('Photo');
  frame.dataset.photoFinish=known?finish:'';
  frame.style.setProperty('--photo-filter',known?'url(#photo-finish-'+finish+')':'none');
}
function photoFrame(entry, name, finish='') {
  const frame=element('span','','catalog-photo');
  frame.dataset.photoStyle=entry.style??'original';
  const picture=element('img');
  picture.src=entry.src;picture.alt=(entry.catalogTitle?'Пример исполнения · ':'Фото · ')+name;picture.loading='lazy';
  frame.append(picture);
  photoFinish(frame,finish);
  return frame;
}
const notation=(value,unit)=>fmt.format(value)+(unit==='°'?'°':' '+unit);
const line=s=>s.p.fields.filter(f=>Number.isFinite(s.values[f.key])).map(f=>notation(s.values[f.key],f.unit)).slice(0,3).join(' · ');
const breakdown=s=>[
  s.p.name, 'Позиция '+s.p.productKey,
  ...(s.p.material?['Материал по карточке — '+s.p.material]:[]),
  ...s.p.fields.filter(f=>Number.isFinite(s.values[f.key])).map(f=>f.label+' — '+notation(s.values[f.key],f.unit)),
  ...(!s.p.spec?.supply?['Покрытие — '+(paints[s.finish]?.[0]??s.finish)]:[]),
  ...((s.p.activeThickness||s.p.sheet)?['Толщина — '+(s.thickness||s.p.sheet?notation(s.thickness||s.p.sheet,'мм'):'по спецификации')]:[]),
  'Количество — '+s.qty+' шт.',
  amount(s)?'Сумма по каталогу — '+money.format(amount(s)):'Стоимость — по запросу'
];
function download(text,name,mime='text/plain;charset=utf-8') {
  const url=URL.createObjectURL(new Blob([text],{type:mime}));
  const a=link('',url);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function newState(p) {return {p,values:defaultValues(p),finish:finishLocked(p)?p.finish:null,texture:"",maker:"",thickness:p.kind==="sku"?p.sheet:p.activeThickness ? .45 : null,qty:1,noiseReduction:false,chimneyOptions:chimneyOptions(p)};}
function cleanState(row) {
  const p=products.get(row?.productKey);
  if(!p)return null;
  const s=newState(p);
  for(const f of p.fields){
    const n=row.values?.[f.key];
    if(fits(f,n))s.values[f.key]=n;
  }
  if(p.model==='smokeTrim'){
    if(row.values?.trimCount===undefined)s.values.trimCount=4;
    if(row.values?.trimProjection===undefined)s.values.trimProjection=trimDefault(s.values.overhang);
  }
  if(!finishLocked(p)&&Object.hasOwn(paints,row.finish))s.finish=row.finish;
  s.texture=typeof row.texture==='string'?row.texture:'';
  s.maker=typeof row.maker==='string'?row.maker:'';
  if(p.activeThickness&&[.45,.5,.55].includes(row.thickness))s.thickness=row.thickness;
  s.noiseReduction=hasNoiseOption(p)&&row.noiseReduction===true;
  s.chimneyOptions=chimneyOptions(p,row.chimneyOptions);
  if(Number.isInteger(row.qty)&&row.qty>0&&row.qty<=99)s.qty=row.qty;
  return s;
}
function record(s) {
  return {productKey:s.p.productKey,values:{...s.values},finish:s.finish,thickness:s.thickness,qty:s.qty,texture:s.texture,maker:s.maker,noiseReduction:s.noiseReduction===true,...(hasChimneyOptions(s.p)?{chimneyOptions:{...s.chimneyOptions}}:{})};
}
function fits(f,value) {
  return Number.isFinite(value)&&value>=f.min&&value<=f.max&&(!f.options||f.options.includes(value))&&
    (f.step===1?Number.isInteger(value):Math.abs((value-f.min)/f.step-Math.round((value-f.min)/f.step))<1e-6);
}
function clearInvalid() {
  $$('.fields [aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
  $('validation').hidden=true;
}
function validForAction() {return balance(state.p.fields)&&$('settings').querySelector('[aria-invalid="true"]')===null&&(step<2||outletFits(state.values,state.chimneyOptions))&&(step<2||!needsSheet(state.p,state.values,state.finish)||sheetOptions.includes(state.thickness));}
function refresh() {
  paintRecap();
  scheduleMesh();
}
function select(p,next=null,restored=null) {
  if(!p)return;
  editing=next;
  compareZinc=false;
  state=restored??(next!==null&&rows[next]?.productKey===p.productKey?cleanState(rows[next]):newState(p));
  if(!state)return;
  clearInvalid();
  paintInputs();paintTiles();paintRecap();
  scheduleMesh();
  if(project)return;
  const url=new URL(location.href);
  for(const key of ['product','model','id'])url.searchParams.delete(key);
  url.searchParams.set('product',p.productKey);
  history.replaceState(null,'',url);
}
function readInitial() {
  const key=query.get('product')??query.get('model');
  const idx=query.has('id')?Number(query.get('id')):-1;
  return products.get(key)||products.get('type-'+key)||inventory.find(p=>fold(p.name)===fold(key)&&key)||inventory[idx]||products.get(edition.priorities[0]);
}
function makeTile(p) {
  const card=element('article','','product');
  card.dataset.key=p.productKey;
  card.dataset.active=String(p===state.p);
  const b=button('',()=>{
    if(p===state.p)return;
    requests?.cancelEdit();
    furthestStep=0;
    select(p,project?editing:null);
    setStep(0);
    $('models').querySelector('[data-select="'+p.productKey+'"]')?.focus({preventScroll:true});
  },'tile');
  b.setAttribute('aria-pressed',String(p===state.p));b.dataset.select=p.productKey;
  const owner=photosFor(p)[0];
  if(owner){
    b.append(photoFrame(owner,owner.catalogTitle??p.name,owner.example?p.finish:''));
  }else if(p.illustration){
    const image=element('img');
    image.alt='Иллюстрация формы';
    image.src=p.model==='smokeGrille'&&p.kind==='sku'
      ? 'configurator/products/grille/'+p.productKey+'.webp'
      : p.illustration+'?v='+build;
    image.loading='lazy';
    b.append(image);
  }
  const title=element('strong',fromCatalog&&p.kind==='family'&&owner?.catalogTitle?owner.catalogTitle:p.name);
  b.append(title);
  if(showAll)b.append(element('small',priceOf(p)?money.format(priceOf(p)):p.kind==='sku'?'Цена по запросу':'Изготовление'));
  card.append(b);
  if(priceOf(p)){
    const n=basket.get(p.url)||0;
    const add=button(n?'В корзине · '+n:'В корзину',()=>addToCart(p,1),'quick-add');
    add.dataset.cartKey=p.productKey;
    card.append(add);
  }
  return card;
}
function configureGroups() {
  const cat=$('category').value;
  const groups=structure.groups.filter(g=>g.section&&(!cat||g.section===cat)&&g.path.split('/').filter(Boolean).length>2);
  $('group').replaceChildren(new Option('Все подразделы',''),...groups.map(g=>new Option(g.name,g.path)));
  if(query.has('group')&&groups.some(g=>g.path===query.get('group')))$('group').value=query.get('group');
}
function paintTiles() {
  const filter=$('search').value;
  const terms=fold(filter).split(' ').filter(Boolean);
  const cat=$('category').value, group=$('group').value;
  const all=inventory.filter(p=>(!cat||p.categoryId===cat)&&(!group||p.parent.startsWith(group))&&terms.every(t=>fold([p.name,p.productKey,p.category,p.group].join(' ')).includes(t)));
  const quick=edition.priorities.map(key=>products.get(key)).filter(Boolean);
  if(state&&!quick.includes(state.p))quick.push(state.p);
  // Show photographed forms before exact SKU variants, including in a filtered catalog.
  if(fromCatalog){
    const rank=p=>p.productKey==='type-smoke'?3:p.productKey==='type-smokeMesh'?2:Number(p.kind==='family'&&photos[p.productKey]?.length>0);
    all.sort((a,b)=>rank(b)-rank(a));
  }
  const list=showAll?all.slice(0,limit):quick;
  $('filters').hidden=!showAll;$('result-count').hidden=!showAll;
  $('result-count').textContent=all.length?'Показано '+list.length+' из '+all.length:'Изделия по этим условиям не найдены.';
  $('workbench').dataset.filtered=showAll;
  $('all-models').textContent=showAll?'Быстрый выбор':'Все изделия';
  $('models').replaceChildren(...list.map(makeTile));
  $('more').hidden=!showAll||all.length<=limit;
}
function markPresets() {
  for(const b of $('presets').querySelectorAll('button')){
    const key=state.values.depth+'x'+state.values.width;
    const active=b.dataset.dim==='custom'?
      ![...$('presets').querySelectorAll('button')].some(control=>control.dataset.dim===key):b.dataset.dim===key;
    b.setAttribute('aria-pressed',String(active));
  }
}
function paintChimneyOptions(){
  const {p,chimneyOptions:options}=state;
  $("chimney-options").hidden=!hasChimneyOptions(p);
  $("pilot-addon-mesh").checked=options.mesh;
  $("pilot-addon-mesh").disabled=p.model==="smokeMesh";
  $("pilot-addon-screen").checked=options.screen||options.outlet;
  $("pilot-addon-screen").disabled=options.outlet;
  $("pilot-addon-outlet").checked=options.outlet;
  $("pilot-outlet-fields").hidden=!options.outlet;
  $('pilot-outlet-length').value=options.outletLength??'';
  $('pilot-outlet-width').value=options.outletWidth??'';
  $("pilot-addon-pipe").checked=options.pipe===true;
}
function trimHints(){
  const {height,trimCount,trimProjection,overhang}=state.values;
  const delta=trimProjection-overhang;
  $('range-trimProjection').textContent='От основания. '+(delta===0?'Вровень с крышей':delta>0?'За край крыши на '+delta+' мм':'До края крыши '+(-delta)+' мм');
  const limit=trimCapacity(height);
  $('param-trimCount').max=limit;
  $('trim-minus').disabled=trimCount<=1;
  $('trim-plus').disabled=trimCount>=limit;
  $('range-trimCount').textContent='На каждой из четырёх сторон';
}
function paintInputs() {
  const p=state.p;
  const hasSeat=p.fields.some(f=>f.key==='width')&&p.fields.some(f=>f.key==='depth')&&/^smoke|^post/.test(p.model);
  $('dimension-tip').textContent=p.model==='postTrim'?'На фото три нащельника. Вариант с пятью требует согласования.':hasSeat?'Измерьте посадочное место под изделием. Свес крыши задаётся отдельно.':'Укажите размеры, подписанные у каждого поля.';
  $('dimensions').replaceChildren(...p.fields.map(f=>{
    const input=element(f.options?'select':'input');
    input.id='param-'+f.key; input.required=true;
    if(f.options){
      input.append(...f.options.map(value=>new Option(value===5?'5 · на согласование':String(value),value)));
    }else{
      input.type='number';input.min=f.min;input.max=f.max;input.step=f.step;
      input.inputMode=f.step===1?'numeric':'decimal';
    }
    input.value=state.values[f.key];
    let label=element('label');
    const range=element('small',f.options?'Количество, шт.':fmt.format(f.min)+'–'+notation(f.max,f.unit));
    range.id='range-'+f.key;
    input.setAttribute('aria-describedby',range.id);
    label.append(element('span',['overhang','trimProjection'].includes(f.key)?f.label+', мм':f.label),input,range);
    if(f.key==='trimCount'){
      const spin=element('div','','trim-stepper');
      for(const delta of [-1,1]){
        const b=button(delta<0?'−':'+',()=>{
          input.value=state.values.trimCount+delta;
          input.dispatchEvent(new Event('input',{bubbles:true}));
        });
        b.id=delta<0?'trim-minus':'trim-plus';
        b.setAttribute('aria-label',(delta<0?'Уменьшить':'Увеличить')+' количество нащельников');
        spin.append(b);
      }
      spin.firstChild.after(input);
      label=element('div','','trim-field');
      const title=element('label',f.label);title.htmlFor=input.id;
      label.append(title,spin,range);
    }
    input.addEventListener('input',()=>{
      const value=f.options?Number(input.value):input.valueAsNumber;
      if(!fits(f,value)){invalid(input,'Проверьте поле «'+f.label+'» и допустимый диапазон.');return;}
      input.removeAttribute('aria-invalid');
      state.values[f.key]=value;
      if(p.model==='smokeTrim'){
        trimHints();
        if(state.values.trimCount>trimCapacity(state.values.height)){
          invalid($('param-trimCount'),'Для такого количества нащельников увеличьте просвет или уменьшите количество.');
          return;
        }
        const count=$('param-trimCount');
        if(count.valueAsNumber===state.values.trimCount)count.removeAttribute('aria-invalid');
      }
      if(!$('settings').querySelector('[aria-invalid="true"]'))$('validation').hidden=true;
      markPresets();refresh();
    });
    return label;
  }));
  if(p.model==='smokeTrim')trimHints();
  $('presets').replaceChildren(...(hasSeat?[[390,390],[520,390],[520,520],[650,390],[650,520]]:[]).map(([a,b])=>{
    const control=button(a+' × '+b,()=>{
      for(const [key,value] of [['depth',a],['width',b]]){
        state.values[key]=value;
        $('param-'+key).value=value;
        $('param-'+key).removeAttribute('aria-invalid');
      }
      if(!$('settings').querySelector('[aria-invalid="true"]'))$('validation').hidden=true;
      markPresets();refresh();
    });
    control.dataset.dim=a+'x'+b;
    return control;
  }));
  if(hasSeat){
    const custom=button('Другой размер',()=>{
      const length=$('param-depth');
      length.focus();length.select();
    });
    custom.dataset.dim='custom';
    $('presets').append(custom);
  }
  markPresets();
  const locked=finishLocked(p);
  const colors=locked?[p.finish]:[...workshopOrder,'zinc','stainless'];
  if(!locked&&state.finish&&!colors.includes(state.finish))colors.push(state.finish);
  $('finishes').replaceChildren(...colors.map(id=>{
    const [title,color]=paints[id]??[id,'#a9aca8'];
    const b=button('',()=>{state.finish=id;compareZinc=false;paintColor();refresh();});
    b.disabled=locked;
    b.title=title;b.setAttribute('aria-label',title);b.dataset.finish=id;b.style.setProperty('--swatch',color);
    return b;
  }));
  $('thickness-field').hidden=!p.activeThickness||p.kind==='sku';
  $('thickness').value=state.thickness??'';
  $('coating-texture-field').hidden=$('metal-maker-field').hidden=Boolean(p.spec?.supply);
  $('coating-texture').value=state.texture??'';
  $('metal-maker').value=state.maker??'';
  $('qty').value=state.qty;
  $('noise-option').hidden=!hasNoiseOption(p);
  $('noise-reduction').checked=state.noiseReduction===true;
  paintChimneyOptions();
  paintColor();
}
function paintColor() {
  for(const b of $('finishes').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.finish===state.finish));
  if(studio){
    $('compare-zinc').hidden=!state.finish||state.finish==='zinc'||finishLocked(state.p);
    $('compare-zinc').textContent=compareZinc?'Вернуть выбранное покрытие':'Сравнить с оцинковкой';
    $('compare-zinc').setAttribute('aria-pressed',String(compareZinc));
    $('compare-label').hidden=!compareZinc;
  }
  $('finish-name').textContent=state.p.spec?.supply?'Исполнение по спецификации':finishText(state.finish);
}
function invalid(input,message) {
  input.setAttribute('aria-invalid','true');
  $('validation').textContent=message;
  $('validation').hidden=false;
  paintRecap();
}
function syncSheet() {
  const {p,values,finish}=state;
  const custom=needsSheet(p,values,finish);
  if(fixedConfiguration(p,values,finish))state.thickness=p.sheet;
  else if(!custom||!sheetOptions.includes(state.thickness))state.thickness=null;
  $('thickness-field').hidden=!custom;
  $('thickness').value=state.thickness??"";
}
function paintRecap() {
  syncSheet();
  const outletValid=outletFits(state.values,state.chimneyOptions);
  $('pilot-outlet-error').hidden=outletValid;
  $('pilot-outlet-error').textContent=outletValid?'':'Введите обе стороны целыми числами меньше соответствующих размеров основания или оставьте оба поля пустыми для эскиза 125 × 125 мм.';
  const s=state,p=s.p;
  $('preview').dataset.productKey=p.productKey;
  $('product-name').textContent=p.name;
  $('product-detail').textContent=p.model==='smokeTrim'?'Нащельников на сторону — '+s.values.trimCount+' · закрытая юбка у основания':p.detail??'';
  $('product-detail').hidden=!p.detail;
  $('product-meta').textContent=p.category+' · '+(p.kind==='sku'?p.productKey+(p.makerArticle?' · арт. '+p.makerArticle:''):'Форма на заказ');
  const props=p.fields.map(f=>[f.label,notation(s.values[f.key],f.unit)]);
  if(p.material)props.push(['Материал по карточке',p.material]);
  if(!p.spec?.supply)props.push(['Покрытие',finishText(s.finish)]);
  if(s.texture)props.push(['Структура покрытия металла',s.texture]);
  if(s.maker)props.push(['Производитель металла',s.maker]);
  if(p.activeThickness||p.sheet)props.push(['Толщина',s.thickness||p.sheet?notation(s.thickness||p.sheet,'мм'):(needsSheet(p,s.values,s.finish)?'Выберите толщину листа':'По спецификации')]);
  const extras=chimneyOptionsList(p,s.chimneyOptions);
  if(extras.length)props.push(['Опции дымника',extras.join(' · ')]);
  if(hasNoiseOption(p))props.push([noiseLabel,s.noiseReduction?'Да · на согласование':'Нет']);
  props.push(['Количество',s.qty+' шт.']);
  $('summary').replaceChildren(...props.flatMap(([l,v])=>[element('dt',l),element('dd',v)]));
  const available=photosFor(p);
  if($('photos').dataset.for!==p.productKey){
    $('photos').dataset.for=p.productKey;
    $('photos').replaceChildren(...available.map(entry=>{
      const a=link('',entry.src);
      a.target='_blank';a.rel='noopener';
      a.title='Открыть исходное фото формы';
      a.append(photoFrame(entry,entry.catalogTitle??p.name));
      a.append(element('small',entry.label,'photo-caption'));
      return a;
    }));
    $('photos').hidden=!available.length;
    const ref=[];
    if(p.sourceLink)ref.push(link(p.kind==='sku'?'Оригинальная карточка':'Раздел оригинального каталога',p.sourceLink));
    if(p.refs?.[0])ref.push(link(['product-photo','photo-of-family','unverified-photo'].includes(p.imageMatch)?'Референс формы':p.referenceClass||'Референс формы',p.refs[0]));
    $('source-links').replaceChildren(...ref);
  }
  const repaint=p.kind==='sku'||s.finish!==p.finish;
  for(const [i,a] of [...$('photos').children].entries()){
    const entry=available[i];
    const finish=entry.catalogTitle&&repaint?s.finish:'';
    photoFinish(a.firstElementChild,finish);
    a.lastElementChild.textContent=paints[finish]&&!finish.endsWith('Photo')
      ?'Визуализация покрытия · '+paints[finish][0]:entry.label;
  }
  const valid=validForAction();
  const total=valid?amount(s):0;
  $('price-info').textContent=!valid?'Проверьте введённые значения':total?'По каталогу · '+money.format(total):p.model==='smokeGrille'?'':'Стоимость по запросу';
  const request=$('request');
  request.textContent=total?'В корзину':'Подтвердить';
  request.hidden=step!==lastStep&&!(step===0&&fromCatalog&&total);
  request.disabled=!valid;
  const actions=$(step===0&&fromCatalog&&total?'recap-actions':'step-actions');
  if(request.parentElement!==actions)actions.append(request);
  if(project){
    $('add-position').hidden=step!==lastStep;
    $('add-position').disabled=!valid;
    $('add-position').textContent=editing===null?'Добавить в ведомость':'Сохранить изменения';
    $('editor-cancel').hidden=editing===null;
  }
  $('next').disabled=!valid;
  if(drawing)paintDrawingStatus();
}
function scheduleMesh() {
  cancelAnimationFrame(renderFrame);
  renderFrame=requestAnimationFrame(()=>{
    const s=state;
    if(s.p.model==='smokeTrim'&&s.values.trimCount>trimCapacity(s.values.height))return;
    const finish=compareZinc?'zinc':s.finish??(s.p.model==='outlet'?s.p.finish:'zinc');
    const options=hasChimneyOptions(s.p)?{...s.chimneyOptions,noiseReduction:s.noiseReduction}:undefined;
    if(options&&!outletFits(s.values,options)){options.outlet=false;options.screen=true;}
    const signature=JSON.stringify([s.p.productKey,s.values,finish,s.thickness,options]);
    if(signature===lastMeshKey)return;
    lastMeshKey=signature;
    viewer.show(meshFor(s.p,s.values,finish,s.thickness??s.p.sheet,options),s.p);
    $('stage').dataset.meshKey=s.p.productKey;
    $('stage').dataset.finish=finish;
    const color=paints[finish]?.[1]??'#000000';
    const [red,green,blue]=color.slice(1).match(/../g).map(pair=>parseInt(pair,16));
    $('stage').classList.toggle('light-metal',.2126*red+.7152*green+.0722*blue>180);
  });
}
function setStep(value,focus=false) {
  step=value;
  furthestStep=Math.max(furthestStep,step);
  const [label,panels,next]=flow[step];
  $('workbench').dataset.step=step;
  $('flow-progress').textContent='Шаг '+(step+1)+' из '+flow.length+' · '+label;
  for(const id of stepPanels)$(id).hidden=!panels.includes(id);
  $('back').hidden=step===0;
  $('model-actions').hidden=step!==0;
  $('next').hidden=step===0||step===lastStep;
  $('step-actions').hidden=step===0;
  $('next').textContent=next??'';
  for(const [i,b] of [...$('steps').children].entries()){
    if(i===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
    b.disabled=i>step;
  }
  if(compareZinc&&!panels.includes('finish-block')){
    compareZinc=false;paintColor();scheduleMesh();
  }
  if(state)paintRecap();
  if(focus)$('flow-progress').focus();
}
function paintProject() {
  if(!project)return;
  const current=rows.map(cleanState);
  const total=current.reduce((sum,s)=>sum+amount(s),0);
  const quotes=current.filter(s=>!amount(s)).length;
  $('export-project').disabled=!rows.length;
  $('project-summary').textContent=rows.length?rows.length+' поз. · по каталогу '+money.format(total)+(quotes?' · на расчёт '+quotes+' поз.':''):'0 позиций';
  $('ledger-empty').hidden=rows.length!==0;
  $('project-rows').replaceChildren(...current.map((s,i)=>{
    const row=element('tr','','line');
    const actions=element('td','','ledger-row-actions');
    actions.append(button('Изменить',()=>openProject(s.p,i)),button('Удалить',()=>{
      rows.splice(i,1);storage(projectKey,rows);paintProject();
      if(editing===i)openProject(state.p);else if(editing!==null&&editing>i){
        editing--;
        $('editor-title').textContent='Редактирование позиции '+(editing+1);
      }
    }));
    row.append(element('td',s.p.name),element('td',line(s)),element('td',String(s.qty)),
      element('td',amount(s)?money.format(amount(s)):'По запросу'),actions);
    return row;
  }));
}
function openProject(product,index=null,focus=true){
  $('editor-title').textContent=index===null?'Новая позиция':'Редактирование позиции '+(index+1);
  furthestStep=0;
  select(product,index);
  setStep(0,focus);
}
function paintDrawingStatus(){
  const note=$('task-note').value.trim();
  const status=$('drawing-ready');
  status.textContent=[attachment?'Файл: '+attachment.name:'',note?'Добавлено описание.':''].filter(Boolean).join(' · ')||
    'В черновик войдёт комплектация выбранной модели.';
}
function addToCart(p,count) {
  if(!priceOf(p))return;
  basket.set(p.url,Math.min(99,(basket.get(p.url)||0)+count));
  storage(cartKey,[...basket]);
  paintCart();
}
function paintCart() {
  let units=0,total=0;
  const list=[];
  for(const [url,n] of basket){
    const p=inventory.find(product=>product.url===url);
    if(!priceOf(p))continue;
    units+=n;total+=n*priceOf(p);
    const row=element('div','','line');
    row.append(element('strong',p.name),element('span',money.format(n*priceOf(p))),element('span',n+' шт.'),button('+',()=>addToCart(p,1)),button('Убрать',()=>{
      basket.delete(url);storage(cartKey,[...basket]);paintCart();
    }));
    list.push(row);
  }
  $('cart-count').textContent=units;
  $('cart-total').textContent=units?'Итого по каталогу · '+money.format(total):'Корзина пока пуста';
  $('cart-rows').replaceChildren(...list);
  $('export-cart').disabled=!units;
  $$('[data-cart-key]').forEach(b=>{
    const q=basket.get(products.get(b.dataset.cartKey).url);
    b.textContent=q?'В корзине · '+q:'В корзину';
  });
}
function selectFile(file) {
  if(file&&(!/\.(?:webp|jpe?g|png|pdf|dxf|dwg|svg)$/i.test(file.name)||file.size>25*1024*1024)){
    $('file-info').textContent='Этот файл не подходит. Выберите изображение, PDF, DXF, DWG или SVG до 25 МБ.';
    return;
  }
  if(attachmentURL)URL.revokeObjectURL(attachmentURL);
  attachment=file;
  attachmentURL=file?URL.createObjectURL(file):null;
  $('attachment-preview').hidden=!file||!/^image\/(?:jpeg|png|webp)$/.test(file.type);
  if(!$('attachment-preview').hidden)$('attachment-preview').src=attachmentURL;
  else $('attachment-preview').removeAttribute('src');
  $('remove-file').hidden=!file;
  $('file-info').textContent=file?file.name+' · файл выбран на этом устройстве':'JPG, PNG, WEBP, PDF, DXF, DWG или SVG · до 25 МБ';
  paintDrawingStatus();
}
function initPageScroll(){
  const track=$('page-scroll'),thumb=$('page-scroll-thumb'),page=document.scrollingElement;
  let drag=null;
  function metrics(){
    const rect=track.getBoundingClientRect();
    const maximum=page.scrollHeight-page.clientHeight;
    const size=Math.min(rect.height,Math.max(28,rect.height*page.clientHeight/page.scrollHeight));
    return {rect,maximum,size,travel:rect.height-size};
  }
  function update(){
    track.hidden=page.scrollHeight-page.clientHeight<=1;
    if(track.hidden)return;
    const {size,travel,maximum}=metrics();
    const ratio=Math.max(0,Math.min(1,page.scrollTop/maximum));
    thumb.style.height=size+'px';
    thumb.style.transform='translateY('+ratio*travel+'px)';
    thumb.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
  }
  function scrollTo(top){
    window.scrollTo({top,behavior:'instant'});
    update();
  }
  thumb.addEventListener('pointerdown',event=>{
    if(drag||!event.isPrimary||event.button!==0)return;
    const rect=thumb.getBoundingClientRect();
    drag={id:event.pointerId,offset:(event.clientY-rect.top)/rect.height};
    thumb.setPointerCapture(event.pointerId);
    thumb.dataset.dragging='true';
    thumb.focus({preventScroll:true});
    event.preventDefault();
  });
  thumb.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    const {rect,maximum,size,travel}=metrics();
    if(travel<=0)return;
    const ratio=(event.clientY-rect.top-size*drag.offset)/travel;
    scrollTo(Math.max(0,Math.min(1,ratio))*maximum);
  });
  thumb.addEventListener('lostpointercapture',event=>{
    if(drag?.id!==event.pointerId)return;
    drag=null;
    delete thumb.dataset.dragging;
  });
  thumb.addEventListener('keydown',event=>{
    const jump={ArrowDown:40,ArrowRight:40,ArrowUp:-40,ArrowLeft:-40,
      PageDown:page.clientHeight*.9,PageUp:-page.clientHeight*.9};
    const top=event.key==='Home'?0:event.key==='End'?page.scrollHeight:
      Object.hasOwn(jump,event.key)?page.scrollTop+jump[event.key]:null;
    if(top===null)return;
    event.preventDefault();
    scrollTo(top);
  });
  window.addEventListener('scroll',update,{passive:true});
  window.addEventListener('resize',update);
  window.visualViewport?.addEventListener('resize',update);
  new ResizeObserver(update).observe(document.body);
  update();
}

async function init() {
  initPageScroll();
  [inventory, structure, edition, photos]=await Promise.all(['inventory','sections','edition','photo-manifest'].map(async key=>{
    const response=await fetch(key+'.json?v='+build);
    if(!response.ok)throw Error(key);
    return response.json();
  }));
  for(const product of inventory){
    if(product.model==='smokeTrim'){
      const overhang=product.fields.find(f=>f.key==='overhang').value;
      product.fields.push(
        {key:'trimCount',label:'Количество нащельников на сторону',value:5,min:1,max:Number.MAX_SAFE_INTEGER,unit:'шт.',step:1},
        {key:'trimProjection',label:'Длина выпуска нащельника',value:trimDefault(overhang),min:0,max:Number.MAX_SAFE_INTEGER,unit:'мм',step:1}
      );
    }
    const length=product.fields.find(field=>field.key==='depth'&&field.label.startsWith('Длина'));
    const width=product.fields.find(field=>field.key==='width'&&field.label.startsWith('Ширина'));
    if(!length||!width)continue;
    length.label='Длина (A)';
    width.label='Ширина (B)';
    product.fields=[length,width,...product.fields.filter(field=>field!==length&&field!==width)];
    // Catalog seat sizes were stored width first. Keep customer-entered values on their original axes.
    if(product.kind==='sku'&&/^(smoke|post)/.test(product.model)){
      [length.value,width.value]=[width.value,length.value];
    }
  }
  products=new Map(inventory.map(p=>[p.productKey,p]));
  const priced=new Set(inventory.filter(priceOf).map(p=>p.url));
  const stored=storage(cartKey);
  basket=new Map((Array.isArray(stored)?stored:[]).filter(row=>Array.isArray(row)&&priced.has(row[0])&&Number.isInteger(row[1])&&row[1]>0&&row[1]<=99));
  const saved=storage(projectKey);
  rows=(Array.isArray(saved)?saved:[]).map(cleanState).filter(Boolean).map(record);
  for(const [key,label] of Object.entries(structure.categories))$('category').add(new Option(label,key));
  $('category').value=Object.hasOwn(structure.categories,query.get('section'))?query.get('section'):'';
  $('search').value=(query.get('q')??'').slice(0,150);
  configureGroups();
  if(fromCatalog){
    document.body.dataset.catalog='true';
    document.querySelector('h1').textContent='Каталог изделий';
    $('intro-copy').textContent='Найдите готовую позицию или выберите форму и задайте размер.';
  }
  $('workbench').hidden=false;
  $('app-status').hidden=true;
  initPhotoFilters();
  viewer=createViewer($('stage'),previewButtons,$('stage-note'),$('renderer-label'));
  requests=initRequests(products,record,row=>{
    const product=products.get(row.productKey);
    furthestStep=lastStep;
    select(product,null,{p:product,values:{...row.values},finish:row.finish,thickness:row.thickness,qty:row.qty,texture:row.texture,maker:row.maker,noiseReduction:row.noiseReduction===true,chimneyOptions:chimneyOptions(product,row.chimneyOptions)});
    setStep(1,true);
    $('flow-progress').scrollIntoView({block:'start',behavior:'instant'});
  },()=>{
    furthestStep=0;
    select(state.p);
    setStep(0,true);
    $('flow-progress').scrollIntoView({block:'start',behavior:'instant'});
  });
  const initialProduct=readInitial();
  if(project)openProject(initialProduct,null,false);else select(initialProduct);
  paintProject();
  paintCart();

  $('all-models').addEventListener('click',()=>{showAll=!showAll;limit=24;paintTiles();if(showAll)$('search').focus();});
  $('search').addEventListener('input',()=>{limit=24;paintTiles();});
  $('category').addEventListener('change',()=>{limit=24;configureGroups();paintTiles();});
  $('group').addEventListener('change',()=>{limit=24;paintTiles();});
  $('more').addEventListener('click',()=>{limit+=24;paintTiles();});
  $('thickness').addEventListener('change',()=>{state.thickness=+$('thickness').value||null;refresh();});
  for(const [id,key] of [['coating-texture','texture'],['metal-maker','maker']])$(id).addEventListener('input',event=>{
    state[key]=event.target.value.trim();paintRecap();
  });
  $('noise-reduction').addEventListener('change',()=>{state.noiseReduction=$('noise-reduction').checked;refresh();});
  for(const name of ['mesh','screen','outlet','pipe'])$('pilot-addon-'+name).addEventListener('change',event=>{
    state.chimneyOptions[name]=event.target.checked;paintChimneyOptions();refresh();
  });
  for(const [axis,key] of [['length','outletLength'],['width','outletWidth']]){
    $('pilot-outlet-'+axis).addEventListener('input',event=>{
      const input=event.target;
      state.chimneyOptions[key]=input.validity.badInput?NaN:input.value===''?null:input.valueAsNumber;
      refresh();
    });
  }
  $('qty').addEventListener('input',()=>{
    const n=$('qty').valueAsNumber;
    if(!Number.isInteger(n)||n<1||n>99){invalid($('qty'),'Укажите от 1 до 99 изделий.');return;}
    $('qty').removeAttribute('aria-invalid');
    if(!$('settings').querySelector('[aria-invalid="true"]'))$('validation').hidden=true;
    state.qty=n;refresh();
  });
  $('cart-open').addEventListener('click',()=>$('cart').showModal());
  $('request').addEventListener('click',()=>{
    if(!validForAction())return;
    if(amount(state)){requests.cancelEdit();addToCart(state.p,state.qty);$('cart').showModal();return;}
    if(step!==lastStep)return;
    if(requests.save(state))paintRecap();
  });
  $('export-cart').addEventListener('click',()=>{
    const text=[...basket].map(([url,qty])=>breakdown({...newState(inventory.find(p=>p.url===url)),qty}).join('\n')).join('\n\n');
    download('Дом жестянщика · Черновик корзины\n\n'+text+'\n\n'+$('cart-total').textContent,'Корзина.txt');
  });
  $('project-new')?.addEventListener('click',()=>openProject(initialProduct));
  $('editor-cancel')?.addEventListener('click',()=>openProject(initialProduct));
  $('add-position')?.addEventListener('click',()=>{
    if(!validForAction()||step!==lastStep)return;
    if(editing===null)rows.push(record(state));else rows[editing]=record(state);
    storage(projectKey,rows);paintProject();
    openProject(initialProduct);
  });
  $('export-project')?.addEventListener('click',()=>{
    const q=value=>'"'+String(value).replace(/"/g,'""')+'"';
    const matrix=[['Ключ','Изделие','Параметры','Покрытие','Толщина листа, мм','Количество, шт.','Стоимость по каталогу']];
    for(const row of rows){
      const s=cleanState(row);
      matrix.push([s.p.productKey,s.p.name,s.p.fields.map(f=>f.label+' '+notation(s.values[f.key],f.unit)).join(' / '),paints[s.finish]?.[0]??s.finish,s.thickness??'',s.qty,amount(s)||'По запросу']);
    }
    download('\uFEFF'+matrix.map(row=>row.map(q).join(';')).join('\r\n'),'Ведомость.csv','text/csv;charset=utf-8');
  });
  if(drawing){
    const upload=$('upload'),drop=$('drop-area');
    upload.addEventListener('change',()=>selectFile(upload.files[0]));
    $('remove-file').addEventListener('click',()=>{upload.value='';selectFile(null);});
    $('task-note').addEventListener('input',paintDrawingStatus);
    drop.addEventListener('dragover',event=>{event.preventDefault();drop.dataset.drag='true';});
    drop.addEventListener('dragleave',()=>{delete drop.dataset.drag;});
    drop.addEventListener('drop',event=>{
      event.preventDefault();delete drop.dataset.drag;
      const file=event.dataTransfer.files[0];
      if(file){upload.value='';selectFile(file);}
    });
  }
  if(studio)$('compare-zinc').addEventListener('click',()=>{
    compareZinc=!compareZinc;
    paintColor();scheduleMesh();
  });
  $('steps').hidden=false;$('step-actions').hidden=false;
  $('steps').append(...flow.map(([name],i)=>button((i+1)+'. '+name,()=>{
    if(i<step||validForAction())setStep(i,true);
  })));
  $('confirm-model').addEventListener('click',()=>{if(step===0&&state)setStep(1,true);});
  $('back').addEventListener('click',()=>setStep(step-1,true));
  $('next').addEventListener('click',()=>{if(step<lastStep&&validForAction())setStep(step+1,true);});
  setStep(0);
}
init().catch(error=>{
  console.error(error);
  $('app-status').hidden=false;
  $('app-status').textContent='Каталог не загрузился. Обновите страницу.';
});
