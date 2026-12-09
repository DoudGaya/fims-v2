import type {Prisma} from '@prisma/client';
import {PERMISSIONS} from './permissionConstants';
export async function provisionSuperAdmin(tx:Prisma.TransactionClient,email:string){
 const matches=await tx.user.findMany({where:{email:{equals:email,mode:'insensitive'}},select:{id:true,role:true,isActive:true}});
 if(matches.length>1)throw Error('Multiple case variants of this account exist. Reconcile the identity before granting access.');
 const existing=matches[0];
 const account=existing?await tx.user.update({where:{id:existing.id},data:{role:'super_admin',isActive:true,isSSOEnabled:true}}):await tx.user.create({data:{email,firstName:'Abdulrahman',lastName:'Dauda Gaya',displayName:'Abdulrahman Dauda Gaya',role:'super_admin',isActive:true,isSSOEnabled:true}});
 const role=await tx.roles.upsert({where:{name:'FIMS Super Administrator'},create:{name:'FIMS Super Administrator',permissions:Object.values(PERMISSIONS),isActive:true,isSystem:true},update:{permissions:Object.values(PERMISSIONS),isActive:true}});
 await tx.user_roles.upsert({where:{userId_roleId:{userId:account.id,roleId:role.id}},create:{userId:account.id,roleId:role.id},update:{}});
 await tx.auditLog.create({data:{action:'CONFIRMED_CTO_SUPER_ADMIN',tableName:'users',recordId:account.id,oldValues:existing?{role:existing.role,isActive:existing.isActive}:{},newValues:{role:'super_admin',email,credentialsPreserved:true}}});
 return account.id;
}
