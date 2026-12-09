import {hasNoiseOption,hasChimneyOptions,chimneyOptions,finishDetails} from './validation.mjs?v=studio-director-v5';

export function machineData(ref,order,products){
  const {fulfillment,payment,installation}=order.conditions;
  return {format:'domz.order.v2',ref,fulfillment,payment,installation,lines:order.lines.map((line,index)=>{
    const product=products.get(line.productKey),v=line.values;
    const {code:finishCode,name:finishName}=finishDetails(line.finish);
    const result={id:String(index+1),productKey:line.productKey,title:product.name,quantity:line.qty,
      thicknessMm:line.thickness,ral:line.finish==='rr32'?'RR32':finishCode??finishName,finishCode,finishName,modelValues:v};
    if(line.texture)result.coatingTexture=line.texture;
    if(line.maker)result.metalManufacturer=line.maker;
    if(hasNoiseOption(product))result.noiseReduction=line.noiseReduction===true;
    if(hasChimneyOptions(product)){
      const options=chimneyOptions(product,line.chimneyOptions);
      result.chimneyOptions={...options,screen:options.screen||options.outlet};
      Object.assign(result,{widthMm:v.width,lengthMm:v.depth,heightMm:v.height,riseMm:v.rise,overhangMm:v.overhang});
    }else if(['sill','baseDrip'].includes(product.model)){
      Object.assign(result,{lengthMm:v.length,depthMm:v.width});
    }
    return result;
  })};
}
