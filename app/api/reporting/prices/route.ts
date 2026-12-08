import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import prisma from '@/lib/prisma';
import { priceProfiles } from '@/lib/reporting/asset-service';
import { ASSET_UNITS } from '@/lib/reporting/asset-values';
import { z } from 'zod';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
async function actor(){const session=await getServerSession(authOptions);if(!session?.user)return null;const user=session.user as {id:string};return {...user,permissions:await getUserPermissions(user.id)};}
export async function GET(){try{const user=await actor();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});if(![PERMISSIONS.HOUSEHOLDS_READ,PERMISSIONS.FARMS_READ].some(p=>user.permissions.includes(p)))return NextResponse.json({error:'Record read permission required.'},{status:403,headers});return NextResponse.json({...await priceProfiles(),canConfigure:user.permissions.includes(PERMISSIONS.SETTINGS_UPDATE)},{headers});}catch{return NextResponse.json({error:'Price configuration unavailable.'},{status:503,headers});}}
async function POSTHandler(request:NextRequest){try{
 const user=await actor();if(!user)return NextResponse.json({error:'Sign in required.'},{status:401,headers});if(!user.permissions.includes(PERMISSIONS.SETTINGS_UPDATE))return NextResponse.json({error:'Settings update permission required.'},{status:403,headers});
 const schema=z.object({name:z.string().trim().min(3).max(120),source:z.string().trim().min(12).max(1000),effectiveFrom:z.iso.date(),effectiveUntil:z.iso.date().nullable().optional(),approved:z.boolean(),prices:z.object(Object.fromEntries(Object.keys(ASSET_UNITS).map(k=>[k,z.number().finite().min(0).max(1e9).multipleOf(.01).nullable()]))).strict()});
 const input=schema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:'Enter a name, approval source, valid dates, and nonnegative NGN prices with at most two decimal places. Leave unknown prices blank.'},{status:400,headers});
 const d=input.data,from=new Date(`${d.effectiveFrom}T00:00:00+01:00`),until=d.effectiveUntil?new Date(`${d.effectiveUntil}T00:00:00+01:00`):null;
 if(until&&until<=from||d.approved&&!Object.values(d.prices).some(v=>v!==null))return NextResponse.json({error:'Approval requires at least one price. The end date must follow the start date.'},{status:400,headers});
 if(!(await priceProfiles()).ready)return NextResponse.json({error:'Apply the asset-price database update before saving profiles.'},{status:503,headers});
 const profile=await prisma.$transaction(async tx=>{const p=await tx.assetPriceProfile.create({data:{name:d.name,source:d.source,prices:d.prices,approved:d.approved,effectiveFrom:from,effectiveUntil:until,updatedById:user.id}});await tx.auditLog.create({data:{userId:user.id,action:'ASSET_PRICE_PROFILE_CREATED',tableName:'asset_price_profiles',recordId:p.id,newValues:{name:p.name,approved:p.approved,source:p.source,prices:d.prices}}});return p;});
 return NextResponse.json(profile,{status:201,headers});
 }catch{return NextResponse.json({error:'Could not save the price profile.'},{status:503,headers});}}

export const POST=withMutationAudit(POSTHandler,'/api/reporting/prices');
