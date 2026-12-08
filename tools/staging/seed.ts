import fs from 'node:fs';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import prisma from '../../lib/prisma';
import { PERMISSIONS } from '../../lib/permissionConstants';

async function main(){
 const settings=JSON.parse(fs.readFileSync(process.env.FIMS_STAGE_SETTINGS!,'utf8'));
 const target=new URL(process.env.DATABASE_URL!);
 assert.equal(target.hostname,'127.0.0.1');assert.equal(target.port,'55432');assert.equal(target.pathname,'/fims_stage');
 const password=await bcrypt.hash(settings.adminPassword,10);
 for(const [id,role] of [['stage-admin','super_admin'],['stage-reader','staging_reader'],['stage-agent','household_agent'],['stage-zero','household_agent']] as const){
  const email=id==='stage-agent'?'testagent@example.com':`${id}@example.invalid`;
  await prisma.user.upsert({where:{id},create:{id,email,role,password,firstName:'Fictional',lastName:id,displayName:`Fictional ${id}`,phoneNumber:id==='stage-agent'?'08012345678':null,firebaseUid:id==='stage-agent'?'test-uid-123':null},update:{password}});
 }
 for(const name of [PERMISSIONS.AGENTS_READ,PERMISSIONS.HOUSEHOLDS_READ,PERMISSIONS.CLUSTERS_READ,PERMISSIONS.FARMERS_READ,PERMISSIONS.FARMS_READ,PERMISSIONS.ANALYTICS_READ,PERMISSIONS.DASHBOARD_ACCESS]){
  const p=await prisma.permission.upsert({where:{name},create:{name},update:{}});
  await prisma.userPermission.upsert({where:{userId_permissionId:{userId:'stage-reader',permissionId:p.id}},create:{userId:'stage-reader',permissionId:p.id},update:{}});
 }
 await prisma.agent.upsert({where:{userId:'stage-agent'},create:{userId:'stage-agent',nin:'00000000001',firstName:'Fictional',lastName:'Enumerator',phone:'08012345678',email:'testagent@example.com',assignedState:'Jigawa',assignedLGA:'Jahun',assignedWards:['Gunka'],ward:'Gunka',pollingUnit:'Darai',status:'Enrolled'},update:{}});
 await prisma.cluster.upsert({where:{id:'stage-legacy-cluster'},create:{id:'stage-legacy-cluster',title:'Fictional legacy cluster',description:'Migration preservation fixture',clusterLeadFirstName:'Fictional',clusterLeadLastName:'Coordinator',clusterLeadEmail:'coordinator@example.invalid',clusterLeadPhone:'08012345670',clusterLeadState:'Contact state',clusterLeadLGA:'Contact LGA'},update:{}});
 await prisma.farmer.upsert({where:{id:'stage-legacy-farmer'},create:{id:'stage-legacy-farmer',nin:'00000000002',firstName:'Fictional',lastName:'Farmer',phone:'08012345679',state:'Jigawa',lga:'Jahun',clusterId:'stage-legacy-cluster',agentId:'stage-agent'},update:{}});
 await prisma.farm.upsert({where:{id:'stage-legacy-farm'},create:{id:'stage-legacy-farm',farmerId:'stage-legacy-farmer',primaryCrop:'Millet',farmSize:2.5,secondaryCrop:[]},update:{}});
 await prisma.household.upsert({where:{id:'stage-legacy-household'},create:{id:'stage-legacy-household',houseNumber:'STAGE-LEGACY-H1',state:'Jigawa',lga:'Jahun',ward:'Gunka',pollingUnit:'Darai',headFirstName:'Fictional',headLastName:'Household',headPhone:'08012345671',headGender:'MALE',wivesCount:1,childrenCount:2,totalHouseholdMembers:4,agentId:'stage-agent',telcoProviders:['MTN'],createdAt:new Date('2026-11-06T12:00:00Z')},update:{}});
 console.log('Fictional staging users, legacy cluster, farmer, farm and household seeded. No production connections.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Seed failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
