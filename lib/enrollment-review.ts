import {readGeometry} from './gis/geometry';
import {canonicalProviders} from './telco';
import {Prisma} from '@prisma/client';
import prisma from './prisma';
import {validateCaptureLocation} from './location-hierarchy';
import {capturePhone} from './phoneValidation';
import {ReportInputError} from './reporting/periods';
import {FARM_CAPTURE_TASK,isReviewPhoto,reviewFieldLabel} from './enrollment-review-fields';
import {validateReviewPhoto} from './review-photo';
export const REVIEW_FIELDS={
 farmer:['firstName','middleName','lastName','dateOfBirth','whatsAppNumber','bankName','accountName','accountNumber','bvn','phone','email','nin','state','lga','ward','pollingUnit','address','latitude','longitude','gender','maritalStatus','employmentStatus','photoUrl'],
 farm:['primaryCrop','secondaryCrop','produceCategory','farmOwnership','farmCity','farmState','farmLocalGovernment','farmWard','farmPollingUnit','farmSize','farmArea','farmLatitude','farmLongitude','farmPolygon','soilType','soilPH','soilFertility','farmingSeason','farmingExperience','cropVariety','landforms','year','yieldSeason','crop','quantity','farmElevation'],
 household:['headFirstName','headMiddleName','headLastName','headDateOfBirth','headMaritalStatus','headEmploymentStatus','headOccupation','headEducationLevel','dependentsNotes','livestockNotes','pueEquipment','pueDailyHours','headPhone','headGender','headNin','headEmail','state','lga','ward','pollingUnit','address','latitude','longitude','wivesCount','childrenCount','otherDependentsCount','cattleCount','horsesCount','sheepCount','goatsCount','poultryCount','donkeysCount','otherAnimalsCount','telcoProviders','networkType','hasPUE','pueType','waterSource','primaryEnergySource','houseFrontPhotoUrl','headPhotoUrl']
} as const;
export type ReviewEntity=keyof typeof REVIEW_FIELDS;
export const reviewSelectableFields=(entity:ReviewEntity):readonly string[]=>[...REVIEW_FIELDS[entity],...(entity==='farmer'?[FARM_CAPTURE_TASK]:[])];
export async function correctionFarmAccess(db:Prisma.TransactionClient,farmerId:string,actor:string){
 if(!await reviewReady())return false;
 const review=await db.enrollmentReview.findUnique({where:{entityType_recordId:{entityType:'farmer',recordId:farmerId}},select:{status:true,assignedToId:true,rejectedFields:true}});
 return !!review&&review.status==='NEEDS_CORRECTION'&&review.assignedToId===actor&&review.rejectedFields.includes(FARM_CAPTURE_TASK);
}
async function requiredFarmCapture(db:Prisma.TransactionClient,entity:ReviewEntity,recordId:string,requested:readonly string[],ids?:string[]){
 if(entity!=='farmer'||!requested.includes(FARM_CAPTURE_TASK))return [];
 const farm=await db.farm.findFirst({where:{farmerId:recordId,...(ids?{id:{in:ids}}:{})},orderBy:{createdAt:'desc'}});
 if(!farm)throw new ReportInputError('Capture and sync a farm for this farmer before submitting or approving the correction.');
 await validateReviewValues('farm',farm as unknown as Record<string,unknown>);
 return [farm.id];
}
export function reviewEntity(value:string):ReviewEntity{if(!Object.hasOwn(REVIEW_FIELDS,value))throw new ReportInputError('Choose farmer, farm or household.');return value as ReviewEntity;}
export async function reviewReady(){const [r]=await prisma.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('public.enrollment_reviews') IS NOT NULL AS ready`;return r.ready;}
export async function enrollmentReviewLocked(entity:ReviewEntity,id:string){if(!await reviewReady())return false;const review=await prisma.enrollmentReview.findUnique({where:{entityType_recordId:{entityType:entity,recordId:id}},select:{status:true}});return !!review&&review.status!=='APPROVED';}
export async function enrollmentRecord(db:Prisma.TransactionClient,entity:ReviewEntity,id:string){
 const record=entity==='farmer'?await db.farmer.findUnique({where:{id}}):entity==='household'?await db.household.findUnique({where:{id}}):await db.farm.findUnique({where:{id},include:{farmer:{select:{agentId:true}},household:{select:{agentId:true}}}});
 if(!record)throw new ReportInputError('Record no longer exists.');
 return record;
}
export function captureOwner(record:Awaited<ReturnType<typeof enrollmentRecord>>){const r=record as unknown as {agentId?:string;capturedById?:string;farmer?:{agentId?:string};household?:{agentId?:string}};return r.capturedById||r.agentId||r.household?.agentId||r.farmer?.agentId||null;}
export async function validateReviewValues(entity:ReviewEntity,values:Record<string,unknown>){
 const farm=entity==='farm',location={state:String(values[farm?'farmState':'state']||''),lga:String(values[farm?'farmLocalGovernment':'lga']||''),ward:String(values[farm?'farmWard':'ward']||''),pollingUnit:String(values[farm?'farmPollingUnit':'pollingUnit']||'')};
 await validateCaptureLocation(location);
 for(const key of farm?['primaryCrop','farmOwnership','farmingSeason']:entity==='farmer'?['firstName','lastName','nin']:['headFirstName','headLastName','headGender'])if(typeof values[key]!=='string'||!String(values[key]).trim())throw new ReportInputError(`${key} is required.`);
 if(!farm){const key=entity==='farmer'?'phone':'headPhone',phone=capturePhone(String(values[key]||''));if(!phone)throw new ReportInputError('Enter a complete, valid Nigerian phone number.');values[key]=phone;}
 const nin=values[entity==='household'?'headNin':'nin'];if(!farm&&nin&&!/^\d{11}$/.test(String(nin)))throw new ReportInputError('NIN must contain exactly 11 digits.');
 for(const key of entity==='household'?['headEmail']:entity==='farmer'?['email']:[])if(values[key]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values[key])))throw new ReportInputError('Enter a valid email address or leave it empty.');
 if(farm&&values.soilPH!=null&&(typeof values.soilPH!=='number'||values.soilPH<0||values.soilPH>14))throw new ReportInputError('Soil pH must be between 0 and 14.');
 if(farm&&values.farmPolygon!=null){const polygon=readGeometry(values.farmPolygon);if(!polygon||polygon.type==='Point')throw new ReportInputError('A farm boundary needs at least three valid GPS points.');}
 if(entity==='household'){
  if(!Array.isArray(values.telcoProviders)||values.telcoProviders.some(v=>typeof v!=='string'||!['MTN','AIRTEL','GLO','9MOBILE'].includes(v.toUpperCase())))throw new ReportInputError('Choose known telco providers or leave coverage unknown.');values.telcoProviders=canonicalProviders(values.telcoProviders);
  if(values.networkType!=null&&!['2G','3G','4G','5G'].includes(String(values.networkType)))throw new ReportInputError('Choose a valid network generation or leave it unknown.');
 }

 for(const key of REVIEW_FIELDS[entity]){const value=values[key];if(!isReviewPhoto(key)&&typeof value==='string'&&value.length>10000)throw new ReportInputError(`${key} is too long.`);if(typeof value==='number'&&!Number.isFinite(value))throw new ReportInputError(`${key} must be a finite number.`);}
 if(!farm&&!['male','female'].includes(String(values[entity==='household'?'headGender':'gender']||'').toLowerCase()))throw new ReportInputError('Choose a valid gender.');
 for(const key of ['dateOfBirth','headDateOfBirth'])if(values[key]!=null){const date=new Date(values[key] as string);if(!Number.isFinite(date.getTime())||date>new Date())throw new ReportInputError('Enter a valid date of birth in the past.');}
 if(values.whatsAppNumber){const phone=capturePhone(String(values.whatsAppNumber));if(!phone)throw new ReportInputError('Enter a complete WhatsApp phone number.');values.whatsAppNumber=phone;}
 for(const [key,length] of [['accountNumber',10],['bvn',11]] as const)if(values[key]&&!new RegExp(`^\\d{${length}}$`).test(String(values[key])))throw new ReportInputError(`${key} must contain ${length} digits.`);
 const lat=values[farm?'farmLatitude':'latitude'],lng=values[farm?'farmLongitude':'longitude'];
 if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||lat< -90||lat>90||lng< -180||lng>180||(lat===0&&lng===0))throw new ReportInputError('Capture valid GPS coordinates for this record.');
 for(const [key,value] of Object.entries(values))if(/Count$/.test(key)&&(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>2147483647))throw new ReportInputError(`${key} must be a nonnegative whole number.`);
 if(farm&&(typeof values.farmSize!=='number'||!Number.isFinite(values.farmSize)||values.farmSize<=0))throw new ReportInputError('Record a positive farm area in hectares.');
 if(entity==='household'){
 values.totalHouseholdMembers=1+Number(values.wivesCount||0)+Number(values.childrenCount||0)+Number(values.otherDependentsCount||0);
 values.totalAnimalsCount=['cattleCount','horsesCount','sheepCount','goatsCount','poultryCount','donkeysCount','otherAnimalsCount'].reduce((n,k)=>n+Number(values[k]||0),0);values.hasLivestock=Number(values.totalAnimalsCount)>0;
 }
 return values;
}
export async function reviewAction(entity:ReviewEntity,recordId:string,actor:string,manager:boolean,body:Record<string,unknown>){
 if(!await reviewReady())throw new ReportInputError('The review database upgrade must be deployed first.');
 return prisma.$transaction(async db=>{
 await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${entity+':'+recordId}))`;
 const record=await enrollmentRecord(db,entity,recordId),current=await db.enrollmentReview.findUnique({where:{entityType_recordId:{entityType:entity,recordId}}});
 const revision=Number(body.revision||0);if(revision!==(current?.revision||0))throw new ReportInputError('This review changed. Refresh before continuing.');
 const action=body.action;
 let result;
 if(action==='reject'){
 if(!manager)throw new ReportInputError('Management review access is required.');
 const reason=String(body.reason||'').trim(),fields=Array.isArray(body.fields)?body.fields:[];
 if(reason.length<5||reason.length>2000||!fields.length||fields.some(k=>!reviewSelectableFields(entity).includes(k as string)))throw new ReportInputError('Provide a clear reason and select the fields that need correction.');
 if(entity==='farmer'&&fields.includes(FARM_CAPTURE_TASK)&&!(current&&current.status!=='APPROVED'&&current.rejectedFields.includes(FARM_CAPTURE_TASK))&&await db.farm.count({where:{farmerId:recordId}}))throw new ReportInputError('This farmer already has a farm. Open that farm to request corrections to its capture.');
 const assignedToId=typeof body.assignedToId==='string'?body.assignedToId:captureOwner(record);
 if(!assignedToId||!await db.user.findFirst({where:{id:assignedToId,isActive:true},select:{id:true}}))throw new ReportInputError('Assign an active agent to correct this record.');
 const data={status:'NEEDS_CORRECTION',reason,rejectedFields:fields as string[],assignedToId,requestedById:actor,proposal:Prisma.DbNull,baseUpdatedAt:record.updatedAt,reviewedById:null,reviewedAt:null};
 result=await db.enrollmentReview.upsert({where:{entityType_recordId:{entityType:entity,recordId}},create:{entityType:entity,recordId,...data},update:{...data,revision:{increment:1}}});
 }else if(action==='resubmit'){
 if(!current||current.status!=='NEEDS_CORRECTION'||current.assignedToId!==actor)throw new ReportInputError('Only the assigned agent can resubmit a returned record.');
 const patch=body.changes as Record<string,unknown>;
 if(!patch||Array.isArray(patch)||typeof patch!=='object'||Object.keys(patch).some(k=>!(REVIEW_FIELDS[entity] as readonly string[]).includes(k)))throw new ReportInputError('Submit only editable capture fields.');
 for(const key of Object.keys(patch).filter(isReviewPhoto))validateReviewPhoto(patch[key]);
 if(JSON.stringify(Object.fromEntries(Object.entries(patch).filter(([key])=>isReviewPhoto(key)))).length>3*1024*1024)throw new ReportInputError('The photos are too large. Retake or upload smaller images.');
 for(const key of current.rejectedFields.filter(isReviewPhoto))if(!patch[key]||patch[key]===(record as unknown as Record<string,unknown>)[key])throw new ReportInputError(`Capture a new ${reviewFieldLabel(key).toLowerCase()} for this correction.`);
 if(record.updatedAt.getTime()!==current.baseUpdatedAt.getTime())throw new ReportInputError('The record was edited after rejection. Management must refresh the review before changes can be submitted.');
 const merged=await validateReviewValues(entity,{...record,...patch});
 const capturedFarmIds=await requiredFarmCapture(db,entity,recordId,current.rejectedFields);
 const changes=Object.fromEntries([...Object.keys(patch),...(entity==='household'?['totalHouseholdMembers','totalAnimalsCount','hasLivestock']:[])].map(k=>[k,merged[k]]));
 const explanation=String(body.explanation||'').trim();if(explanation.length<5||explanation.length>2000)throw new ReportInputError('Explain what was corrected or verified.');
 result=await db.enrollmentReview.update({where:{id:current.id},data:{status:'RESUBMITTED',proposal:{changes:changes as Prisma.InputJsonObject,explanation,capturedFarmIds},revision:{increment:1}}});
 }else if(action==='approve'){
 if(!manager||!current||current.status!=='RESUBMITTED'||!current.proposal)throw new ReportInputError('Only management can approve resubmitted corrections.');
 if(record.updatedAt.getTime()!==current.baseUpdatedAt.getTime())throw new ReportInputError('The source record changed. Return it for correction and review the latest values.');
 const changes={...(current.proposal as {changes:Prisma.InputJsonObject}).changes};
 for(const key of Object.keys(changes).filter(isReviewPhoto))validateReviewPhoto(changes[key]);
 const capturedFarmIds=await requiredFarmCapture(db,entity,recordId,current.rejectedFields,(current.proposal as {capturedFarmIds?:string[]}).capturedFarmIds||[]);
 if(entity==='household'){const source=record as unknown as {headPhone:string;headNin:string|null};if(changes.headPhone!==undefined&&changes.headPhone!==source.headPhone)changes.headPhoneVerified=false;if(changes.headNin!==undefined&&changes.headNin!==source.headNin)changes.headNinVerified=false;}
 await validateReviewValues(entity,{...record,...changes});
 if(entity==='farmer'){if(changes.nin!==undefined&&changes.nin!==(record as unknown as {nin:string}).nin){changes.status='Pending';await db.certificate.updateMany({where:{farmerId:recordId,status:'active'},data:{status:'revoked'}});}if(Object.keys(changes).length)await db.farmer.update({where:{id:recordId},data:changes});}
 else if(entity==='farm')await db.farm.update({where:{id:recordId},data:changes});
 else await db.household.update({where:{id:recordId},data:changes});
 await db.auditLog.create({data:{userId:actor,action:'ENROLLMENT_CORRECTION_APPLIED',tableName:entity==='household'?'households':entity==='farm'?'farms':'farmers',recordId,oldValues:JSON.parse(JSON.stringify(Object.fromEntries(Object.keys(changes).map(key=>[key,(record as unknown as Record<string,unknown>)[key]??null])))),newValues:changes}});
 if(capturedFarmIds.length)await db.auditLog.create({data:{userId:actor,action:'ENROLLMENT_FARM_CAPTURE_VERIFIED',tableName:'farmers',recordId,newValues:{farmIds:capturedFarmIds}}});
 result=await db.enrollmentReview.update({where:{id:current.id},data:{status:'APPROVED',reviewedById:actor,reviewedAt:new Date(),revision:{increment:1}}});
 }else throw new ReportInputError('Choose reject, resubmit or approve.');
 await db.auditLog.create({data:{userId:actor,action:'ENROLLMENT_'+String(action).toUpperCase(),tableName:'enrollment_reviews',recordId:result.id,oldValues:current?JSON.parse(JSON.stringify(current)):Prisma.JsonNull,newValues:JSON.parse(JSON.stringify(result))}});
 return result;
 },{timeout:30000});
}
