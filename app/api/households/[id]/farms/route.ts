import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/authOptions';
import {hasPermission} from '@/lib/permissions';
import {PERMISSIONS as P} from '@/lib/permissionConstants';
import {linkHouseholdFarm} from '@/lib/farm-capture';
import {ReportInputError} from '@/lib/reporting/periods';
import {withMutationAudit} from '@/lib/request-audit';
async function handler(req:NextRequest,{params}:{params:Promise<{id:string}>}){try{
 const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in required.'},{status:401});
 if(!await hasPermission(session.user.id,P.FARMS_UPDATE)||!await hasPermission(session.user.id,P.HOUSEHOLDS_UPDATE))return NextResponse.json({error:'Farm and household update access are required.'},{status:403});
 const {id}=await params,body=await req.json();if(typeof body.farmId!=='string'||!body.farmId.trim())throw new ReportInputError('Enter an existing farm ID.');
 return NextResponse.json(await linkHouseholdFarm(id,body.farmId,session.user.id));
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not link this farm.'},{status:e instanceof ReportInputError?400:503});}}
export const POST=withMutationAudit(handler,'/api/households/[id]/farms');
