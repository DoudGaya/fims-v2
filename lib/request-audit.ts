import { getToken } from 'next-auth/jwt';
import type { NextRequest } from 'next/server';
import { recordAudit } from './audit';
import { requestAuditContext } from './request-audit-context';
/** Audit HTTP mutation outcomes without collecting bodies, credentials or tokens.
 * Domain-specific transactional audit events remain the source for field changes.
 * Audit availability must never turn an already saved offline capture into a retry.
 */
export function withMutationAudit<A extends unknown[]>(handler:(...args:A)=>Promise<Response|undefined>,route:string){
 return async(...args:A):Promise<Response>=>{
   const request=args[0] as NextRequest;
   let userId:string|null=null;
   try{const token=await getToken({req:request,secret:process.env.NEXTAUTH_SECRET});if(typeof token?.id==='string')userId=token.id;}catch{/* Bearer auth is resolved by the existing mobile/API-key helpers. */}
   return requestAuditContext.run({userId},async()=>{
     let status=500;
     const context=args[1] as {params?:Promise<{id?:unknown}>}|undefined;
     let recordId:string|undefined;
     try{const id=(await context?.params)?.id;if(typeof id==='string'&&id.length<=200)recordId=id;}catch{/* Route handler retains its own parameter validation. */}
     try{const result=await handler(...args);if(!result)throw Error('API handler returned no response');status=result.status;return result;}
     finally{try{await recordAudit(requestAuditContext.getStore()?.userId||null,'API_MUTATION','api_actions',{route,method:request.method,status,outcome:status<400?'completed':'rejected'},recordId);}catch{console.error('Mutation audit unavailable',{route,status});}}
   });
 };
}
