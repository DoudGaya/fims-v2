import type { Prisma } from '@prisma/client';
import { PERMISSIONS as P } from './permissionConstants';
import { REPORT_DATASETS } from './reporting/catalog';
export const REPORTING_ACCESS=[...new Set([P.REPORTS_ACCESS,P.REPORTS_EXPORT,P.DASHBOARD_ACCESS,P.ANALYTICS_READ,P.GIS_VIEW,...REPORT_DATASETS.map(d=>d.permission)])];
export const OPERATIONS_ACCESS=[P.DASHBOARD_ACCESS,P.ANALYTICS_READ,P.GIS_VIEW,P.AGENTS_READ,P.AGENTS_CREATE,P.AGENTS_UPDATE,P.FARMERS_READ,P.FARMERS_CREATE,P.FARMERS_UPDATE,P.FARMS_READ,P.FARMS_CREATE,P.FARMS_UPDATE,P.HOUSEHOLDS_READ,P.HOUSEHOLDS_CREATE,P.HOUSEHOLDS_UPDATE,P.CLUSTERS_READ,P.CLUSTERS_CREATE,P.CLUSTERS_UPDATE,P.CERTIFICATES_READ,P.SURVEYS_READ,P.SURVEYS_RESPONSES_READ,P.CORRECTIONS_READ,P.COMMUNICATIONS_READ,P.COMMUNICATIONS_SEND,P.REQUESTS_READ,P.AGRIBUSINESS_READ,P.AGRIBUSINESS_CREATE,P.AGRIBUSINESS_UPDATE];
export type AccessTarget={id:string;email:string};
export async function prepareNamedAccess(tx:Prisma.TransactionClient,reporter:AccessTarget,operator:AccessTarget,actor:string|null){
 const otherAdministrators=await tx.user.count({where:{isActive:true,id:{notIn:[reporter.id,operator.id]},OR:[{role:{in:['admin','super_admin']}},{userRoles:{some:{role:{name:{in:['Admin','Super Admin','Super Administrator']},isActive:true}}}}]}});
 if(!otherAdministrators)throw Error('No independent active administrator remains. Preserve a verified administrator before changing these accounts.');
 const targets=await tx.user.findMany({where:{id:{in:[reporter.id,operator.id]}},select:{id:true,email:true,role:true,isActive:true,userRoles:{select:{role:{select:{name:true}}}},userPermissions:{select:{permission:{select:{name:true}}}}}});
 for(const target of [reporter,operator])if(!targets.some(u=>u.id===target.id&&u.email.toLowerCase()===target.email.toLowerCase()&&u.isActive))throw Error('Account identity/status changed. Reconcile the exact target before applying access.');
 for(const spec of [{target:reporter,name:'FIMS Reporting Analyst',permissions:REPORTING_ACCESS},{target:operator,name:'FIMS Operations Reviewer',permissions:OPERATIONS_ACCESS}]){
  const role=await tx.roles.upsert({where:{name:spec.name},create:{name:spec.name,permissions:spec.permissions,isActive:true,isSystem:false},update:{permissions:spec.permissions,isActive:true}});
  if(spec.target.id===operator.id){await tx.user_roles.deleteMany({where:{userId:operator.id}});await tx.userPermission.deleteMany({where:{userId:operator.id}});await tx.user.update({where:{id:operator.id},data:{role:'operations_reviewer'}});}
  await tx.user_roles.upsert({where:{userId_roleId:{userId:spec.target.id,roleId:role.id}},create:{userId:spec.target.id,roleId:role.id,assignedBy:actor},update:{}});
  const previous=targets.find(u=>u.id===spec.target.id)!;
  await tx.auditLog.create({data:{userId:actor,action:'CONFIRMED_ACCESS_POLICY',tableName:'users',recordId:spec.target.id,oldValues:{role:previous.role,roles:previous.userRoles.map(r=>r.role.name),directPermissions:previous.userPermissions.map(p=>p.permission.name)},newValues:{role:spec.target.id===operator.id?'operations_reviewer':previous.role,accessRole:spec.name,permissions:spec.permissions,mobileRolePreserved:spec.target.id===reporter.id}}});
 }
 return {reporterId:reporter.id,operatorId:operator.id,exportAllowlist:reporter.id,operatorAdministrativeAccess:false,reporterMobileRolePreserved:true};
}
