import {z} from 'zod';

export const clusterTextFields=['title','description','clusterLeadFirstName','clusterLeadLastName','clusterLeadEmail','clusterLeadPhone','clusterLeadNIN','clusterLeadState','clusterLeadLGA','clusterLeadWard','clusterLeadPollingUnit','clusterLeadPosition','clusterLeadAddress','clusterLeadDateOfBirth','clusterLeadGender','clusterLeadMaritalStatus','clusterLeadEmploymentStatus','clusterLeadBVN','clusterLeadBankName','clusterLeadAccountNumber','clusterLeadAccountName','clusterLeadAlternativePhone','clusterLeadWhatsAppNumber'] as const;
export type ClusterForm=Record<typeof clusterTextFields[number],string>&{isActive:boolean;parentClusterId:string;state:string;lga:string;ward:string;pollingUnit:string;locationDescription:string};
export function clusterFormValues(record:Record<string,unknown>={},placement:Record<string,unknown>={}):ClusterForm{
 const values=Object.fromEntries(clusterTextFields.map(key=>[key,record[key]==null?'':key==='clusterLeadDateOfBirth'?String(record[key]).slice(0,10):String(record[key])]));
 return {...values,isActive:record.isActive!==false,parentClusterId:String(placement.parentClusterId||''),state:String(placement.state||''),lga:String(placement.lga||''),ward:String(placement.ward||''),pollingUnit:String(placement.pollingUnit||''),locationDescription:String(placement.locationDescription??record.description??'')} as ClusterForm;
}
export const clusterProfileSchema=z.object({
 title:z.string().trim().min(1,'Enter the cluster name.').max(200),description:z.string().max(5000).nullable().optional(),
 clusterLeadFirstName:z.string().trim().min(1,'Enter the lead first name.').max(100),clusterLeadLastName:z.string().trim().min(1,'Enter the lead last name.').max(100),
 clusterLeadEmail:z.string().trim().email('Enter a valid lead email.'),clusterLeadPhone:z.string().min(1,'Enter the lead phone number.'),
 ...Object.fromEntries(clusterTextFields.filter(k=>!['title','description','clusterLeadFirstName','clusterLeadLastName','clusterLeadEmail','clusterLeadPhone'].includes(k)).map(k=>[k,z.string().max(2000).nullable().optional()])),
 isActive:z.boolean().optional()
});
