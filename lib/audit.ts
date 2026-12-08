import prisma from './prisma';
import type { Prisma } from '@prisma/client';
export async function recordAudit(userId:string|null,action:string,tableName:string,details:Prisma.InputJsonObject={},recordId?:string){
  await prisma.auditLog.create({data:{userId,action,tableName,recordId,newValues:details}});
}
