import {provisionSuperAdmin} from '../../lib/super-admin-provisioning';
import {loadEnvConfig} from '@next/env';
import fs from 'node:fs/promises';
import prisma from '../../lib/prisma';
import {PERMISSIONS} from '../../lib/permissionConstants';
loadEnvConfig(process.cwd());
const email='abdulrahman.dauda@cosmopolitan.edu.ng';
async function main(){
 const existing=await prisma.user.findFirst({where:{email:{equals:email,mode:'insensitive'}},select:{id:true,email:true,role:true,isActive:true,password:true,userRoles:true,userPermissions:true}});
 const plan={email,existingId:existing?.id||null,existingRole:existing?.role||null,hasPassword:!!existing?.password,willPreserveCredentials:true,role:'super_admin',permissions:Object.values(PERMISSIONS),activation:'Use institutional Google sign-in; no password is generated or sent.',applied:false,exportAllowlistAddition:existing?.id||'Use the ID printed after applying.'};
 if(process.argv.includes('--apply')){
 if(process.env.FIMS_CTO_ACCESS_ACK!=='confirmed-20261208')throw Error('Review the dry run and set FIMS_CTO_ACCESS_ACK=confirmed-20261208 to apply the explicitly requested CTO account.');
 const dir=process.env.FIMS_AUDIT_DIR;if(!dir)throw Error('Set a private FIMS_AUDIT_DIR for the access backup.');
 if(!process.env.GOOGLE_CLIENT_ID||!process.env.GOOGLE_CLIENT_SECRET)throw Error('Configure institutional Google SSO before enabling a new passwordless administrator.');
 await fs.mkdir(dir,{recursive:true});const {password,...backup}=existing||{};await fs.writeFile(`${dir}/cto-access-before-${Date.now()}.json`,JSON.stringify(backup,null,2));
 const result=await prisma.$transaction(tx=>provisionSuperAdmin(tx,email));plan.applied=true;plan.exportAllowlistAddition=result;
 }
 console.log(JSON.stringify(plan,null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>prisma.$disconnect());
