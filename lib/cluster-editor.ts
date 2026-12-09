import type {Prisma} from '@prisma/client';
import {clusterProfileSchema,clusterTextFields} from './cluster-form';
import {normalizePhoneFields} from './phone-input';
import {ReportInputError} from './reporting/periods';

export function clusterProfileData(input:Record<string,unknown>,previous:Record<string,unknown>={}){
 const body={...input};
 const phoneError=normalizePhoneFields(body,['clusterLeadPhone','clusterLeadAlternativePhone','clusterLeadWhatsAppNumber'],previous,['clusterLeadPhone']);
 if(phoneError)throw new ReportInputError(phoneError);
 const parsed=clusterProfileSchema.safeParse(body);if(!parsed.success)throw new ReportInputError(parsed.error.issues[0]?.message||'Check the cluster fields.');
 const data=Object.fromEntries(clusterTextFields.filter(k=>body[k]!==undefined).map(k=>[k,(parsed.data as Record<string,unknown>)[k]])) as Record<string,unknown>;
 for(const [field,length] of [['clusterLeadNIN',11],['clusterLeadBVN',11],['clusterLeadAccountNumber',10]] as const){const value=data[field];if(value&&value!==previous[field]&&!new RegExp(`^\\d{${length}}$`).test(String(value)))throw new ReportInputError(`${field}: use ${length} digits.`);}
 if(data.clusterLeadDateOfBirth!==undefined){const value=data.clusterLeadDateOfBirth;if(!value)data.clusterLeadDateOfBirth=null;else{const date=new Date(String(value));if(!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(String(value))||!Number.isFinite(date.getTime())||date>new Date()||date.toISOString().slice(0,10)!==String(value).slice(0,10))throw new ReportInputError('Enter a valid date of birth in the past.');data.clusterLeadDateOfBirth=date;}}
 if(body.isActive!==undefined)data.isActive=parsed.data.isActive;
 return data as Prisma.ClusterUncheckedCreateInput;
}
