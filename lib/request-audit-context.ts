import { AsyncLocalStorage } from 'node:async_hooks';
export const requestAuditContext=new AsyncLocalStorage<{userId:string|null}>();
export function setAuditActor(userId:string){const context=requestAuditContext.getStore();if(context)context.userId=userId;}
