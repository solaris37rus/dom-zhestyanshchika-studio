import {hasNoiseOption,hasChimneyOptions,chimneyOptions} from './validation.mjs';

export function machineData(ref,order,products,finishNames){
  const {fulfillment,payment,installation}=order.conditions;
  return {format:'domz.order.v2',ref,fulfillment,payment,installation,lines:order.lines.map((line,index)=>{
    const product=products.get(line.productKey),v=line.values;
    const result={id:String(index+1),productKey:line.productKey,title:product.name,quantity:line.qty,
      thicknessMm:line.thickness,ral:finishNames[line.finish],modelValues:v};
    if(hasNoiseOption(product))result.noiseReduction=line.noiseReduction===true;
    if(hasChimneyOptions(product)){
      const {mesh,screen,outlet}=chimneyOptions(product,line.chimneyOptions);
      result.chimneyOptions={mesh,screen:screen||outlet,outlet};
      Object.assign(result,{widthMm:v.width,lengthMm:v.depth,heightMm:v.height,riseMm:v.rise,overhangMm:v.overhang});
    }else if(['sill','baseDrip'].includes(product.model)){
      Object.assign(result,{lengthMm:v.length,depthMm:v.width});
    }
    return result;
  })};
}
