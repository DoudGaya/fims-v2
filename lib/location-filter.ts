/** Exact location matches with explicit legacy separators; never substring-match neighbouring polling units. */
export function locationVariants(value:string){
 const original=value.trim(),base=original.replace(/\s+state$/i,'').trim(),words=base.replace(/[^a-z0-9]+/gi,' ').trim().split(/\s+/);
 const values=[original,base,base.replace(/[\s_]+/g,'-'),base.replace(/[\s-]+/g,'_'),words.join(' '),words.join('-'),words.join('_')];
 if(/^(fct|abuja|fct abuja|federal capital territory)$/i.test(words.join(' ')))values.push('FCT','FCT - Abuja','Abuja','Federal Capital Territory');
 if(/state$/i.test(original)||words.length===1)values.push(base+' State');
 return [...new Set(values)];
}
export const locationFilter=(value:string)=>({in:locationVariants(value),mode:'insensitive' as const});
