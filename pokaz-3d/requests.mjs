import {checkedLine,checkedRequest,finishText,finishDetails,maxRows,hasNoiseOption,noiseLabel,chimneyOptionsList} from './validation.mjs?v=studio-request-v23';
const demo=document.body.dataset.pilot==='showcase';
const key=demo?'domz-studio-showcase-spec-v1':'domz-director-pilot-specification-v1';
const $=id=>document.getElementById(id);
function load(){
  try{return JSON.parse(localStorage.getItem(key))??{};}catch{return {};}
}
function put(value){
  try{localStorage.setItem(key,JSON.stringify(value));}catch{/* The current page still holds the specification. */}
}
const ui=(tag,text,className)=>{
  const node=document.createElement(tag);node.textContent=text;
  if(className)node.className=className;
  return node;
};
const button=(text,handler)=>{
  const b=ui('button',text);b.type='button';b.addEventListener('click',handler);return b;
};
const fmt=new Intl.NumberFormat('ru',{maximumFractionDigits:2});
export function initRequests(products,record,edit,add){
  const saved=load();
  const lines=(Array.isArray(saved.lines)?saved.lines:[]).slice(0,maxRows).flatMap(row=>{
    try{return [checkedLine(row,products)];}catch{return [];}
  });
  const form=$('request-form'), controls=form.elements, submit=$('send-request');
  let editing=null,sending=false,pending=saved.pending??null;
  const saveDraft=()=>put({lines,pending});
  const result=(text,state='')=>{
    const out=$('request-result');out.textContent=text;out.dataset.state=state;
    if(state)out.focus({preventScroll:true});
  };
  function resetResult(){
    result('');
    const pdf=$('request-pdf');
    if(demo&&pdf.href.startsWith('blob:'))URL.revokeObjectURL(pdf.href);
    pdf.hidden=true;pdf.removeAttribute('href');
  }
  function change(){
    pending=null;saveDraft();resetResult();paint();
  }
  const viewport=$('requests-specification');
  const body=$('requests-lines');
  function fitRows(){
    const rows=body.rows;
    if(rows.length<=5){
      viewport.dataset.firstRow='0';
      viewport.style.maxHeight='';
      return;
    }
    const header=body.parentElement.tHead.offsetHeight;
    const first=Math.min(Number(viewport.dataset.firstRow)||0,rows.length-5);
    const height=rows[first+4].getBoundingClientRect().bottom-rows[first].getBoundingClientRect().top;
    viewport.style.maxHeight=Math.ceil(header+height+2)+'px';
  }
  const observer=new ResizeObserver(fitRows);
  observer.observe(body.parentElement);
  function paint(){
    $('requests-count').textContent=lines.length;
    $('requests-empty').hidden=lines.length>0;
    submit.disabled=sending||lines.length===0;
    $('requests-lines').replaceChildren(...lines.map((row,index)=>{
      const p=products.get(row.productKey);
      const entry=ui('tr','','request-row');entry.dataset.requestRow=row.productKey;entry.dataset.rowId=row.id;entry.tabIndex=-1;
      const detail=ui('td','');
      const list=p.fields.map(field=>field.label+' '+fmt.format(row.values[field.key])+' '+field.unit);
      list.push(finishText(row.finish));
      if(row.texture)list.push('Структура покрытия: '+row.texture);
      if(row.maker)list.push('Производитель металла: '+row.maker);
      if(row.thickness!==null)list.push('лист '+fmt.format(row.thickness)+' мм');
      list.push(...chimneyOptionsList(p,row.chimneyOptions));
      if(hasNoiseOption(p))list.push(noiseLabel+' — '+(row.noiseReduction?'да':'нет'));
      const important=p.fields.filter(field=>['width','depth','length','diameter'].includes(field.key)).slice(0,2);
      const short=[important.map(field=>fmt.format(row.values[field.key])).join(' × ')+(important.length?' мм':''),finishDetails(row.finish).code??finishText(row.finish)].filter(Boolean);
      const more=ui('details','');more.append(ui('summary','Параметры'),ui('p',list.join(' · ')));
      detail.append(ui('strong',p.name),ui('p',short.join(' · ')),more);
      const qtyCell=ui('td','','request-qty');
      const qty=ui('input','');qty.type='number';qty.min='1';qty.max='99';qty.step='1';qty.value=row.qty;qty.inputMode='numeric';
      qty.setAttribute('aria-label','Количество, шт. — '+p.name);
      qty.addEventListener('change',()=>{
        if(sending||!qty.checkValidity()||!Number.isInteger(qty.valueAsNumber)){qty.value=row.qty;return;}
        row.qty=qty.valueAsNumber;pending=null;saveDraft();resetResult();
      });
      qtyCell.append(qty);
      const tools=ui('div','','request-row-actions');
      tools.append(button('Изменить',()=>{
        if(sending)return;
        editing=row.id;edit(row);
      }),button('Удалить',()=>{
        if(sending)return;
        if(editing===row.id)editing=null;
        lines.splice(index,1);change();
      }));
      const cell=ui('td','');cell.append(tools);entry.append(detail,qtyCell,cell);return entry;
    }));
    fitRows();
  }
  function conditional(){
    if(demo)return;
    const needAddress=controls.fulfillment.value==='delivery'||controls.installation.value==='true';
    const needInvoice=controls.payment.value==='invoice';
    for(const [field,needed] of [['address',needAddress],['invoice',needInvoice]]){
      $('request-'+field).hidden=!needed;
      controls[field].required=needed;controls[field].disabled=!needed;
    }
  }
  function capture(){
    const data=Object.fromEntries(new FormData(form));
    return {...data,installation:data.installation==='true'};
  }
  function reveal(node,block){
    node.focus({preventScroll:true});
    node.scrollIntoView({block,behavior:'instant'});
  }
  function revealRow(id){
    requestAnimationFrame(()=>{
      if(demo){
        const row=Array.from(body.rows).find(entry=>entry.dataset.rowId===id);
        if(row){
          const first=Math.max(0,row.sectionRowIndex-4);
          viewport.dataset.firstRow=String(first);
          fitRows();
          viewport.scrollTop=body.rows[first].getBoundingClientRect().top-body.getBoundingClientRect().top;
        }
        $('requests-title').focus({preventScroll:true});
        $('requests').scrollIntoView({block:'start',behavior:'instant'});
        return;
      }
      const row=$('requests-lines').querySelector('[data-row-id="'+id+'"]');
      if(row)reveal(row,'center');
    });
  }
  $('requests-open').addEventListener('click',()=>reveal($('requests-title'),'start'));
  $('requests-add').addEventListener('click',()=>{
    if(sending)return;
    editing=null;add();
  });
  form.addEventListener('change',()=>{
    conditional();
    if(!sending)resetResult();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    let payload;
    try{payload=checkedRequest({lines,conditions:capture()},products,{demo});}catch(error){result(error.message,'error');return;}
    sending=true;
    submit.disabled=true;
    result(demo?'Формируем PDF…':'Формируем PDF и передаём тестовое письмо…');
    try{
      if(demo){
        resetResult();
        const {makeDownload}=await import('./browser-pdf.mjs?v=studio-request-v16');
        const output=await makeDownload(payload,products);
        const pdf=$('request-pdf');
        pdf.href=output.pdf;pdf.download=output.fileName;pdf.hidden=false;
        result('Демо-запрос подготовлен. Скачайте PDF.','ok');return;
      }
    }catch(error){result(error.message||(demo?'Повторите подготовку PDF.':'Запрос не принят. Повторите отправку.'),'error');}
    finally{sending=false;submit.disabled=lines.length===0;}
  });
  conditional();paint();
  return {
    get editing(){return editing;},
    cancelEdit(){editing=null;},
    save(state){
      try{
        if(sending)throw Error('Дождитесь окончания отправки.');
        if(!editing&&lines.length>=maxRows)throw Error('В одной спецификации максимум '+maxRows+' позиций.');
        const line=checkedLine({...record(state),id:editing??crypto.randomUUID()},products);
        const index=lines.findIndex(old=>old.id===editing);
        if(index<0)lines.push(line);else lines[index]=line;
        editing=null;change();
        revealRow(line.id);
        return true;
      }catch(error){
        result(error.message,'error');
        $('request-result').scrollIntoView({block:'center',behavior:'instant'});
        return false;
      }
    }
  };
}
