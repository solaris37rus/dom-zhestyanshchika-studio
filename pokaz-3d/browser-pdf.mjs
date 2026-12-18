import {deliveryNames,paymentNames,finishText,hasNoiseOption,chimneyOptionsList} from './validation.mjs?v=studio-request-v16';
import {machineData} from './spec-pdf-values.mjs?v=studio-request-v16';

function loadScript(path){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=new URL(path,import.meta.url);
    script.onload=resolve;
    script.onerror=()=>{script.remove();reject(Error('Не удалось загрузить модуль PDF. Попробуйте ещё раз.'));};
    document.head.append(script);
  });
}
let library;
function pdfLibrary(){
  if(!library){
    library=loadScript('./vendor/pdfmake.min.js?v=studio-white-v7').then(()=>loadScript('./vendor/vfs_fonts.js?v=studio-white-v7'))
      .catch(error=>{library=null;throw error;});
  }
  return library;
}
const fmt=new Intl.NumberFormat('ru',{maximumFractionDigits:2});
function definition(spec,products){
  const {fulfillment,payment,installation,phone,email}=spec.conditions;
  const contacts=[phone&&'Телефон: '+phone,email&&'E-mail: '+email].filter(Boolean);
  const rows=spec.lines.map((line,index)=>{
    const product=products.get(line.productKey);
    const sizes=product.fields.map(f=>f.label+' '+fmt.format(line.values[f.key])+' '+f.unit);
    const seat=/^smoke/.test(product.model)?[fmt.format(line.values.depth)+' × '+fmt.format(line.values.width)+' мм']:[];
    const finish=[finishText(line.finish)];
    if(line.texture)finish.push('Структура: '+line.texture);
    if(line.maker)finish.push('Производитель металла: '+line.maker);
    if(line.thickness!==null)finish.push(fmt.format(line.thickness)+' мм');
    finish.push(...chimneyOptionsList(product,line.chimneyOptions));
    if(hasNoiseOption(product))finish.push('Шумоизоляция: '+(line.noiseReduction?'да':'нет'));
    return [String(index+1),{stack:[{text:product.name,bold:true},{text:product.productKey,color:'#446162',fontSize:8}]},
      [...seat,...sizes].join('\n'),finish.join('\n'),String(line.qty)+' шт.'];
  });
  return {
    info:{title:'Спецификация запроса',author:'Дом жестянщика'},
    pageSize:'A4',pageMargins:[32,36,32,34],defaultStyle:{font:'Roboto',fontSize:9,color:'#172f32'},
    content:[
      {text:'ДОМ ЖЕСТЯНЩИКА',bold:true,color:'#245b59',characterSpacing:1,margin:[0,0,0,5]},
      {text:'Спецификация запроса',bold:true,fontSize:23,margin:[0,0,0,8]},
      {text:[deliveryNames[fulfillment],paymentNames[payment],installation?'Монтаж нужен':'Без монтажа'].join(' · '),margin:[0,0,0,12]},
      ...contacts.map(text=>({text,margin:[0,0,0,6]})),
      {table:{headerRows:1,dontBreakRows:true,widths:[16,115,'*',111,33],
        body:[['№','Изделие','Параметры','Покрытие и опции','Кол-во'].map(text=>({text,bold:true,fillColor:'#e6efeb'})),...rows]},
        layout:'lightHorizontalLines'},
      {text:'Спецификация подготовлена в демоверсии. Стоимость и комплектацию уточняют при расчёте.',margin:[0,12,0,0],color:'#446162'}
    ],
    footer:(page,total)=>({text:page+' / '+total,alignment:'right',margin:[0,8,32,0],fontSize:8,color:'#446162'})
  };
}
function encodedPayload(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value));
  let text='';
  for(const byte of bytes)text+=String.fromCharCode(byte);
  return btoa(text).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export async function makeDownload(spec,products){
  await pdfLibrary();
  const pdf=await new Promise((resolve,reject)=>{
    try{window.pdfMake.createPdf(definition(spec,products)).getBuffer(resolve);}catch(error){reject(error);}
  });
  const eof=new TextDecoder('latin1').decode(pdf).lastIndexOf('%%EOF');
  if(eof<0)throw Error('Не удалось сформировать PDF.');
  const ref='ДЕМО-'+crypto.randomUUID().slice(0,8).toUpperCase();
  const marker='%DOMZ-ORDER-V2 '+encodedPayload(machineData(ref,spec,products))+'\n%%EOF\n';
  return {pdf:URL.createObjectURL(new Blob([pdf.subarray(0,eof),marker],{type:'application/pdf'})),fileName:'Спецификация — Дом жестянщика.pdf'};
}
