import {Prisma} from '@prisma/client';
import prisma from './prisma';
import {ReportInputError} from './reporting/periods';
import {validateReviewValues} from './enrollment-review';
export async function createCapturedFarm(input:Prisma.FarmUncheckedCreateInput,actor:string,scoped:boolean){
 if(!input.farmerId&&!input.householdId)throw new ReportInputError('Select an existing farmer or household.');
 const [farmer,household]=await Promise.all([input.farmerId?prisma.farmer.findUnique({where:{id:input.farmerId},select:{agentId:true}}):null,input.householdId?prisma.household.findUnique({where:{id:input.householdId},select:{agentId:true}}):null]);
 if(input.farmerId&&!farmer||input.householdId&&!household)throw new ReportInputError('The selected owner was not found.');
 if(scoped&&[farmer,household].filter(Boolean).some(owner=>owner!.agentId!==actor))throw new ReportInputError('Capture farms only for your assigned farmer or household.');
 if(input.offlineId){const previous=await prisma.farm.findUnique({where:{capturedById_offlineId:{capturedById:actor,offlineId:input.offlineId}}});if(previous){if(previous.farmerId!==(input.farmerId||null)||previous.householdId!==(input.householdId||null))throw new ReportInputError('This offline capture belongs to a different owner.');return previous;}}
 await validateReviewValues('farm',input as unknown as Record<string,unknown>);
 return prisma.$transaction(async db=>{
 if(input.offlineId)await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actor+':'+input.offlineId}))`;
 if(input.offlineId){const previous=await db.farm.findUnique({where:{capturedById_offlineId:{capturedById:actor,offlineId:input.offlineId}}});if(previous)return previous;}
 const farm=await db.farm.create({data:{...input,capturedById:actor}});
 await db.auditLog.create({data:{userId:actor,action:'FARM_CAPTURE',tableName:'farms',recordId:farm.id,newValues:{farmerId:farm.farmerId,householdId:farm.householdId,offlineId:farm.offlineId}}});
 return farm;
 });
}
export async function linkHouseholdFarm(householdId:string,farmId:string,actor:string){
 return prisma.$transaction(async db=>{
 const [household,farm]=await Promise.all([db.household.findUnique({where:{id:householdId}}),db.farm.findUnique({where:{id:farmId}})]);
 if(!household||!farm)throw new ReportInputError('Select an existing household and farm.');
 if(farm.householdId&&farm.householdId!==householdId)throw new ReportInputError('This farm is already linked to another household. Review ownership before changing it.');
 const result=await db.farm.update({where:{id:farmId},data:{householdId}});
 await db.auditLog.create({data:{userId:actor,action:'HOUSEHOLD_FARM_LINK',tableName:'farms',recordId:farmId,oldValues:{householdId:farm.householdId},newValues:{householdId}}});return result;
 });
}
