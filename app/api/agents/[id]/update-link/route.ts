import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { signAgentUpdateToken } from '@/lib/agent-update-link';
import prisma from '@/lib/prisma';
async function POSTHandler(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});
 if(!(await getUserPermissions((session.user as {id:string}).id)).includes(PERMISSIONS.AGENTS_UPDATE))return NextResponse.json({error:'Agent update permission required.'},{status:403});
 const {id}=await params,agent=await prisma.agent.findFirst({where:{OR:[{userId:id},{id}]},select:{id:true}});if(!agent)return NextResponse.json({error:'Agent not found.'},{status:404});
 const secret=process.env.NEXTAUTH_SECRET;if(!secret)return NextResponse.json({error:'Secure link configuration unavailable.'},{status:503});
 const url=new URL(`/update/agent/${id}`,process.env.NEXTAUTH_URL||request.url);url.searchParams.set('token',signAgentUpdateToken(id,secret));
 return NextResponse.json({url:url.href,expiresInDays:7},{headers:{'Cache-Control':'private, no-store'}});
}
export const POST=withMutationAudit(POSTHandler,'/api/agents/[id]/update-link');
