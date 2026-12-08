export const ASSET_UNITS={cattleCount:'Cattle · per head',horsesCount:'Horses · per head',sheepCount:'Sheep · per head',goatsCount:'Goats · per head',poultryCount:'Birds · per head',donkeysCount:'Donkeys · per head',otherAnimalsCount:'Other animals · per head',landHa:'Land · per hectare'} as const;
export type AssetUnit=keyof typeof ASSET_UNITS;
export type Prices=Partial<Record<AssetUnit,number|null>>;
export function valueAssets(quantities:Partial<Record<AssetUnit,number|null>>,prices:Prices|null){
  let kobo=0,missing=0,invalid=0,units=0,priced=0;
  for(const [key,raw] of Object.entries(quantities)){
    if(raw===null||raw===undefined||!Number.isFinite(raw)||raw<0){invalid++;continue;}
    if(raw===0)continue;
    units+=raw;
    const rate=prices?.[key as AssetUnit];
    if(rate===null||rate===undefined){missing++;continue;}
    const amount=Math.round(raw*rate*100);
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(kobo+amount)){invalid++;continue;}
    kobo+=amount;
    priced++;
  }
  return {estimatedValue:missing||invalid?null:kobo/100,pricedSubtotal:!priced&&(missing||invalid)?null:kobo/100,missingPriceCategories:missing,invalidQuantities:invalid,units,status:invalid?'Review quantities':missing?'Unpriced':units===0?'No recorded assets':'Priced'};
}
export function activePrices(profile:{approved:boolean;effectiveFrom:Date;effectiveUntil:Date|null;prices:unknown}|null,cutoff:Date):Prices|null{
  return profile?.approved&&profile.effectiveFrom<=cutoff&&(!profile.effectiveUntil||profile.effectiveUntil>cutoff)?profile.prices as Prices:null;
}
