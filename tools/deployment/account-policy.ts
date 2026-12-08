import { loadEnvConfig } from '@next/env';
import fs from 'node:fs/promises';
import prisma from '../../lib/prisma';
import { prepareNamedAccess,REPORTING_ACCESS,OPERATIONS_ACCESS } from '../../lib/deployment-access';
loadEnvConfig(process.cwd());
// Exact identities confirmed by the administrator; never fuzzy-match an account.
const reporter={id:'TETCdcAOnIZxNrzrj2sMDD8Zv4f2',email:'rislan@cosmopolitan.edu.ng'},operator={id:'cmn8xlsge0000svtnhielstn8',email:'pm@cosmopolitan.edu.ng'};
async function main(){
 const accounts=await prisma.user.findMany({where:{id:{in:[reporter.id,operator.id]}},select:{id:true,email:true,role:true,isActive:true,password:true}});
 const users=accounts.map(({password,...u})=>({...u,hasWebPassword:!!password}));
 for(const target of [reporter,operator])if(!users.some(u=>u.id===target.id&&u.email.toLowerCase()===target.email&&u.isActive))throw Error('Confirmed account identities/status do not match this database. No changes applied.');
 const independentAdministrators=await prisma.user.count({where:{isActive:true,id:{notIn:[reporter.id,operator.id]},OR:[{role:{in:['admin','super_admin']}},{userRoles:{some:{role:{name:{in:['Admin','Super Admin','Super Administrator']},isActive:true}}}}]}});
 const plan={users,googleSSOConfigured:!!process.env.GOOGLE_CLIENT_ID&&!!process.env.GOOGLE_CLIENT_SECRET,independentAdministrators,reportingPermissions:REPORTING_ACCESS,operationsPermissions:OPERATIONS_ACCESS,exportAllowlist:reporter.id,applied:false};
 if(process.argv.includes('--apply')){
  if(process.env.FIMS_ACCOUNT_POLICY_ACK!=='confirmed-20261208')throw Error('Review the dry-run plan, then set FIMS_ACCOUNT_POLICY_ACK=confirmed-20261208 for the approved rollout.');
  const dir=process.env.FIMS_AUDIT_DIR;if(!dir)throw Error('Set a private FIMS_AUDIT_DIR for the access-policy backup.');
  const before=await prisma.user.findMany({where:{id:{in:users.map(u=>u.id)}},select:{id:true,email:true,role:true,userRoles:true,userPermissions:true}});
  await fs.mkdir(dir,{recursive:true});await fs.writeFile(`${dir}/account-access-before-${Date.now()}.json`,JSON.stringify(before,null,2));
  await prisma.$transaction(tx=>prepareNamedAccess(tx,reporter,operator,null),{timeout:60000});plan.applied=true;
 }
 console.log(JSON.stringify(plan,null,2));
 console.log('Deployment environment: FIMS_BULK_EXPORT_ALLOWLIST='+reporter.id);
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Access policy failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
