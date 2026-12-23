import {workshopPalette} from './palette.mjs?v=studio-request-v16';

export const sheetOptions=[.45,.50,.55];
export const finishNames={zinc:'Цинк','7024':'RAL 7024','8017':'RAL 8017','9003':'RAL 9003',
  '3005':'RAL 3005','6005':'RAL 6005','5005':'RAL 5005','8007':'RAL 8007','9005':'RAL 9005','7016':'RAL 7016',
  rr32:'RR32',stainless:'Нержавеющая сталь',brownPhoto:'Коричневый по образцу',greenPhoto:'Зелёный по образцу',
  graphitePhoto:'Графит по образцу',winePhoto:'Красный по образцу',darkPhoto:'Тёмный по образцу',metalPhoto:'Серебристый по образцу'};
export const deliveryNames={pickup:'Самовывоз',delivery:'Доставка'};
export const paymentNames={invoice:'Оплата по счёту для юрлица',cash:'Наличными'};
finishNames['8019']='RAL 8019';
finishNames.rr32='RR 32';
export const finishLocked=product=>product.kind==='sku'||Boolean(product.spec?.supply);
export function finishDetails(finish){
  const standard=workshopPalette[finish];
  if(standard)return {code:standard[0],name:standard[1]};
  const name=finishNames[finish];
  return {code:/^RAL /.test(name??'')?name:null,name:name??null};
}
export function finishText(finish){
  const {code,name}=finishDetails(finish);
  return [code,name!==code&&name].filter(Boolean).join(' · ')||'Цвет ориентировочный';
}
export const maxRows=80;
const chimneyModels=new Set(['smoke','smokeMesh','smokeGrille','smokeTrim']);
export const hasChimneyOptions=product=>chimneyModels.has(product?.model);
export const hasNoiseOption=product=>hasChimneyOptions(product)||['sill','baseDrip'].includes(product?.model);
export function chimneyOptions(product,options={}){
  const outlet=options.outlet===true;
  return {mesh:product.model==='smokeMesh'||options.mesh===true,screen:options.screen===true,outlet,
    ...(outlet?{outletLength:options.outletLength??options.outletSize??null,outletWidth:options.outletWidth??options.outletSize??null,pipe:options.pipe===true}:{})};
}
export function outletFits(values,options){
  if(!options.outlet)return true;
  const {outletLength:length,outletWidth:width}=options;
  if((length==null)!==(width==null))return false;
  const fits=(value,span)=>Number.isInteger(value)&&value>0&&value<span;
  return fits(length??125,values.depth)&&fits(width??125,values.width);
}
export function chimneyOptionsList(product,options){
  if(!hasChimneyOptions(product))return [];
  const {mesh,screen,outlet,outletLength,outletWidth,pipe}=chimneyOptions(product,options);
  let dimensions='Размер не указан';
  if(outletLength!=null||outletWidth!=null){
    dimensions=[outletLength,outletWidth].every(value=>Number.isInteger(value)&&value>0)
      ?outletLength+' × '+outletWidth+' мм':'Проверьте размеры';
  }
  return [mesh&&'Сетка',(screen||outlet)&&'Экран',outlet&&('Выпуск для дыма · '+dimensions),pipe&&'Примыкание основной трубы'].filter(Boolean);
}
export function hasChimneyExtras(product,options){
  const {mesh,screen,outlet}=chimneyOptions(product,options);
  return (mesh&&product.model!=='smokeMesh')||screen||outlet;
}
export const noiseLabel='Шумоизоляция';
export const priceOf=p=>p?.kind==='sku'&&/^\d[\d\s]*(?:[.,]\d{1,2})?\s*₽$/.test(p.price??'')?Number(p.price.replace(/[\s₽]/g,'').replace(',','.')):0;
export const fixedConfiguration=(p,values,finish)=>
  p.kind==='sku'&&p.finish===finish&&p.fields.every(field=>values[field.key]===field.value);
export const needsSheet=(p,values,finish)=>Boolean(p.activeThickness&&!fixedConfiguration(p,values,finish));
// Display clearance for the folded edges and sheet thickness, not a workshop limit.
export const trimCapacity=height=>Math.floor((height-9)/(8*.55));
export const trimDefault=overhang=>Math.min(24,overhang-2);
const validDim=(field,value)=>Number.isFinite(value)&&value>=field.min&&value<=field.max&&
  (!field.options||field.options.includes(value))&&Math.abs((value-field.min)/field.step-Math.round((value-field.min)/field.step))<1e-6;
const fail=message=>{throw new Error(message);};
const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
export function checkedLine(row,products){
  const product=products.get(row?.productKey);
  if(!product)fail('В спецификации неизвестное изделие.');
  if(!/^[a-f0-9-]{36}$/.test(row.id??''))fail('Некорректный идентификатор позиции.');
  if(!Number.isInteger(row.qty)||row.qty<1||row.qty>99)fail('Количество в позиции должно быть от 1 до 99.');
  const finish=row.finish??null;
  if((finish!==null&&!own(finishNames,finish))||(finishLocked(product)&&finish!==product.finish))fail('Проверьте цвет по каталогу.');
  const texture=field({...row,texture:row.texture??''},'texture',80,false);
  const maker=field({...row,maker:row.maker??''},'maker',80,false);
  if(product.spec?.supply&&(texture||maker))fail('Для этой позиции данные металла указаны в каталоге.');
  const values=Object.fromEntries(product.fields.map(field=>{
    // Saved rows from before the controls used four levels and a roof-dependent edge.
    let value=row.values?.[field.key];
    if(product.model==='smokeTrim' && value===undefined){
      if(field.key==='trimCount')value=4;
      if(field.key==='trimProjection')value=trimDefault(row.values?.overhang);
    }
    if(!validDim(field,value))fail(product.name+' — проверьте поле «'+field.label+'».');
    return [field.key,value];
  }));
  if(product.model==='smokeTrim'&&values.trimCount>trimCapacity(values.height))fail('Для этого количества нащельников увеличьте просвет.');
  const fixed=fixedConfiguration(product,values,finish);
  if(row.noiseReduction!==undefined&&typeof row.noiseReduction!=='boolean')fail('Некорректное значение шумоподавления.');
  if(row.noiseReduction&&!hasNoiseOption(product))fail('Для этого изделия шумоподавление недоступно.');
  const noise=hasNoiseOption(product)?{noiseReduction:row.noiseReduction===true}:{};
  const rawOptions=row.chimneyOptions;
  if(rawOptions!==undefined&&(!hasChimneyOptions(product)||!rawOptions||Array.isArray(rawOptions)||
    typeof rawOptions!=='object'||Object.keys(rawOptions).some(key=>['outletSize','outletLength','outletWidth'].includes(key)?rawOptions[key]!==null&&!Number.isInteger(rawOptions[key]):!['mesh','screen','outlet','pipe'].includes(key)||typeof rawOptions[key]!=='boolean'))){
    fail('Некорректные опции дымника.');
  }
  const options=hasChimneyOptions(product)?{chimneyOptions:chimneyOptions(product,rawOptions)}:{};
  if(options.chimneyOptions&&!outletFits(values,options.chimneyOptions))fail('Проверьте длину и ширину выпуска.');
  if(fixed&&priceOf(product)&&row.thickness===product.sheet&&!texture&&!maker&&!noise.noiseReduction&&!hasChimneyExtras(product,rawOptions))fail('Позиция с фиксированной ценой оформляется через корзину.');
  if(needsSheet(product,values,finish)&&!sheetOptions.includes(row.thickness))fail('Выберите толщину листа 0,45, 0,50 или 0,55 мм.');
  if(fixed&&row.thickness!==product.sheet)fail('Толщина готового изделия должна совпадать с каталогом.');
  if(!fixed&&!product.activeThickness&&row.thickness!==null)fail('Для этой модели толщина листа не задаётся.');
  return {id:row.id,productKey:product.productKey,values,finish,texture,maker,thickness:row.thickness,qty:row.qty,...noise,...options};
}
function field(fields,key,cap,required){
  if(typeof fields[key]!=='string'||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(fields[key]))fail('Заполните контакты и условия запроса.');
  const value=fields[key].trim();
  if(value.length>cap||(required&&!value))fail('Заполните поле «'+({name:'Имя или организация',phone:'Телефон',address:'Адрес',invoice:'Данные для счёта',comment:'Комментарий',texture:'Структура покрытия металла',maker:'Производитель металла'}[key])+'».');
  return value;
}
export function checkedRequest(raw,products,{demo=false}={}){
  if(!Array.isArray(raw?.lines)||!raw.lines.length||raw.lines.length>maxRows)fail('Нужна спецификация от 1 до '+maxRows+' позиций.');
  const lines=raw.lines.map(row=>checkedLine(row,products));
  if(new Set(lines.map(row=>row.id)).size!==lines.length)fail('В спецификации повторяется идентификатор позиции.');
  const conditions=raw.conditions??{};
  if(!own(deliveryNames,conditions.fulfillment)||!own(paymentNames,conditions.payment)||typeof conditions.installation!=='boolean')fail('Укажите получение, оплату и монтаж.');
  const {fulfillment,payment,installation}=conditions;
  if(demo){
    const phone=typeof conditions.phone==='string'?conditions.phone.trim():'';
    const email=typeof conditions.email==='string'?conditions.email.trim():'';
    if(phone&&(phone.length>30||!/^\+?[\d ()-]+$/.test(phone)||!/^\d{7,15}$/.test(phone.replace(/\D/g,''))))fail('Укажите корректный телефон.');
    if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+$/.test(email)))fail('Укажите корректный e-mail.');
    return {lines,conditions:{fulfillment,payment,installation,phone,email}};
  }
  const name=field(conditions,'name',100,true),phone=field(conditions,'phone',30,true);
  if(!/^\+?[\d ()-]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15)fail('Укажите корректный телефон.');
  const address=fulfillment==='delivery'||installation?field(conditions,'address',240,true):'';
  const invoice=payment==='invoice'?field(conditions,'invoice',500,true):'';
  const comment=field(conditions,'comment',500,false);
  return {lines,conditions:{name,phone,fulfillment,payment,installation,address,invoice,comment}};
}
