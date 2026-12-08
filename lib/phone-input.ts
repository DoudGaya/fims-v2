import { capturePhone } from './phoneValidation';
/** Validate changed phone fields. Preserve untouched legacy values for field review. */
export function normalizePhoneFields(body:Record<string,unknown>,fields:string[],previous:Record<string,unknown>={},required:string[]=[]):string|null{
 for(const field of fields){
  const value=body[field];if(value===undefined||value===previous[field])continue;
  if((value===''||value===null)&&!required.includes(field))continue;
  const normalized=typeof value==='string'?capturePhone(value):null;
  if(!normalized)return `${field}: enter a complete 11-digit Nigerian mobile number or +234 equivalent.`;
  body[field]=normalized;
 }
 return null;
}
export function phonePatch(body:unknown,previous:Record<string,unknown>){
 if(!body||typeof body!=='object'||Array.isArray(body))return body;
 const result={...body} as Record<string,unknown>;
 for(const key of ['phone','whatsAppNumber'])if(result[key]===previous[key])delete result[key];
 return result;
}
