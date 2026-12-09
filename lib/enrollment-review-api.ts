import {enrollmentReviewHints} from './enrollment-review-hints';
import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from './authOptions';
import {getMobileUser} from './mobileAuth';
import {getUserPermissions} from './permissions';
import {PERMISSIONS as P} from './permissionConstants';
import prisma from './prisma';
import {captureOwner,enrollmentRecord,reviewAction,reviewEntity,reviewReady,REVIEW_FIELDS} from './enrollment-review';
import {ReportInputError} from './reporting/periods';
async function identity(req:NextRequest){
 if(req.headers.has('authorization')){const auth=await getMobileUser(req);if('error'in auth)return auth.error;return {id:auth.user.id,manager:false,permissions:[] as string[]};}
 const session=await getServerSession(authOptions);if(!session?.user?.id)return NextResponse.json({error:'Sign in to view corrections.'},{status:401});
 const permissions=await getUserPermissions(session.user.id);
 return {id:session.user.id,manager:permissions.includes(P.CORRECTIONS_READ),permissions};
}
export async function reviewGET(req:NextRequest){try{
 const user=await identity(req);if(user instanceof NextResponse)return user;
 if(user.manager&&req.nextUrl.searchParams.has('assignable')){if(!user.permissions.includes(P.AGENTS_READ))return NextResponse.json({error:'Agent read access is required.'},{status:403});const search=req.nextUrl.searchParams.get('assignable')?.slice(0,100)||'';return NextResponse.json({agents:await prisma.user.findMany({where:{isActive:true,role:{in:['agent','field_agent','household_agent','data_correction_agent']},...(search?{OR:[{displayName:{contains:search,mode:'insensitive'}},{email:{contains:search,mode:'insensitive'}},{firstName:{contains:search,mode:'insensitive'}},{lastName:{contains:search,mode:'insensitive'}}]}:{})},select:{id:true,displayName:true,firstName:true,lastName:true,email:true},orderBy:{displayName:'asc'},take:50})});}
 if(!await reviewReady())return NextResponse.json({ready:false,items:[]});
 const entity=req.nextUrl.searchParams.get('entity'),recordId=req.nextUrl.searchParams.get('recordId');
 if(entity&&recordId){const type=reviewEntity(entity);const record=await prisma.$transaction(db=>enrollmentRecord(db,type,recordId));const review=await prisma.enrollmentReview.findUnique({where:{entityType_recordId:{entityType:type,recordId}}});
 if(!user.manager&&captureOwner(record)!==user.id&&review?.assignedToId!==user.id)return NextResponse.json({error:'This record is not assigned to you.'},{status:403});
 if(user.manager&&!user.permissions.includes(P[type==='farm'?'FARMS_READ':type==='farmer'?'FARMERS_READ':'HOUSEHOLDS_READ']))return NextResponse.json({error:'Record read access is required.'},{status:403});
 const values=Object.fromEntries((REVIEW_FIELDS[type] as readonly string[]).map(k=>[k,(record as unknown as Record<string,unknown>)[k]??null]));
 return NextResponse.json({ready:true,warnings:await enrollmentReviewHints(type,record),review,values,fields:REVIEW_FIELDS[type],manager:user.manager,ownerId:captureOwner(record),assigned:user.id===review?.assignedToId},{headers:{'Cache-Control':'private, no-store'}});
 }
 const status=req.nextUrl.searchParams.get('status'),types=(['farmer','farm','household'] as const).filter(t=>!user.manager||user.permissions.includes(P[t==='farm'?'FARMS_READ':t==='farmer'?'FARMERS_READ':'HOUSEHOLDS_READ']));
 const page=Math.max(1,Math.min(10000,Number(req.nextUrl.searchParams.get('page'))||1));
 const where={entityType:{in:entity?[reviewEntity(entity)].filter(t=>types.includes(t)):types},...(!user.manager?{assignedToId:user.id}:{}),...(status&&['NEEDS_CORRECTION','RESUBMITTED','APPROVED'].includes(status)?{status}:{})};
 const [items,total]=await Promise.all([prisma.enrollmentReview.findMany({where,orderBy:{updatedAt:'desc'},take:50,skip:(page-1)*50}),prisma.enrollmentReview.count({where})]);
 return NextResponse.json({ready:true,items,total,page,manager:user.manager},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not load corrections.'},{status:e instanceof ReportInputError?400:503});}}
export async function reviewPOST(req:NextRequest){try{
 const user=await identity(req);if(user instanceof NextResponse)return user;const body=await req.json(),entity=reviewEntity(body.entity),recordId=String(body.recordId||'');
 if(user.manager&&!user.permissions.includes(P[entity==='farm'?'FARMS_UPDATE':entity==='farmer'?'FARMERS_UPDATE':'HOUSEHOLDS_UPDATE']))return NextResponse.json({error:'Record update access is required.'},{status:403});
 return NextResponse.json(await reviewAction(entity,recordId,user.id,user.manager,body));
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not update the review. Check the field values and retry.'},{status:e instanceof ReportInputError?400:503});}}
