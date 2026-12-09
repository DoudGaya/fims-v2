import {enrollmentReviewHints} from './enrollment-review-hints';
import {NextRequest,NextResponse} from 'next/server';
import {getServerSession} from 'next-auth';
import {authOptions} from './authOptions';
import {getMobileUser} from './mobileAuth';
import {getUserPermissions} from './permissions';
import {PERMISSIONS as P} from './permissionConstants';
import prisma from './prisma';
import {captureOwner,enrollmentRecord,reviewAction,reviewEntity,reviewReady,REVIEW_FIELDS,reviewSelectableFields} from './enrollment-review';
import {isReviewPhoto,suggestReviewFields,FARM_CAPTURE_TASK} from './enrollment-review-fields';
import {ReportInputError} from './reporting/periods';
import {Prisma} from '@prisma/client';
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
 const source=record as unknown as Record<string,unknown>,ownerId=captureOwner(record);
 const farmCount=type==='farmer'?await prisma.farm.count({where:{farmerId:recordId}}):null;
 const suggestions=suggestReviewFields(type,source,REVIEW_FIELDS[type],farmCount??0);
 const media=Object.fromEntries((REVIEW_FIELDS[type] as readonly string[]).filter(isReviewPhoto).map(key=>[key,{present:typeof source[key]==='string'&&!!String(source[key]).trim(),preview:typeof source[key]==='string'&&(String(source[key]).startsWith('https://')||String(source[key]).length<300000)?source[key]:null}]));
 const values=Object.fromEntries((REVIEW_FIELDS[type] as readonly string[]).map(k=>[k,isReviewPhoto(k)?media[k].preview:source[k]??null]));
 const agentSelect={id:true,displayName:true,firstName:true,lastName:true,email:true,isActive:true};
 const [ownerAgent,assignedAgent]=await Promise.all([ownerId?prisma.user.findUnique({where:{id:ownerId},select:agentSelect}):null,review?.assignedToId?prisma.user.findUnique({where:{id:review.assignedToId},select:agentSelect}):null]);
 const fields=reviewSelectableFields(type).filter(key=>key!==FARM_CAPTURE_TASK||farmCount===0||review&&review.status!=='APPROVED'&&review.rejectedFields.includes(FARM_CAPTURE_TASK));
 const recordLabel=type==='farmer'?[source.firstName,source.lastName].filter(Boolean).join(' '):type==='household'?String(source.houseNumber):String(source.primaryCrop||'Farm');
 return NextResponse.json({ready:true,warnings:await enrollmentReviewHints(type,record),suggestions,media:Object.fromEntries(Object.entries(media).map(([key,value])=>[key,{present:value.present}])),farmCount,recordLabel,farmer:type==='farmer'?{id:recordId,firstName:source.firstName,lastName:source.lastName,state:source.state,lga:source.lga,ward:source.ward,pollingUnit:source.pollingUnit}:null,review,values,fields,manager:user.manager,ownerId,ownerAgent,assignedAgent,assigned:user.id===review?.assignedToId},{headers:{'Cache-Control':'private, no-store'}});
 }
 const status=req.nextUrl.searchParams.get('status'),types=(['farmer','farm','household'] as const).filter(t=>!user.manager||user.permissions.includes(P[t==='farm'?'FARMS_READ':t==='farmer'?'FARMERS_READ':'HOUSEHOLDS_READ']));
 const page=Math.max(1,Math.min(10000,Number(req.nextUrl.searchParams.get('page'))||1));
 const where={entityType:{in:entity?[reviewEntity(entity)].filter(t=>types.includes(t)):types},...(!user.manager?{assignedToId:user.id}:{}),...(status&&['NEEDS_CORRECTION','RESUBMITTED','APPROVED'].includes(status)?{status}:{})};
 const scope={entityType:where.entityType,...(!user.manager?{assignedToId:user.id}:{})},summary=req.nextUrl.searchParams.get('summary')==='1';
 const [items,total,counts]=await Promise.all([prisma.enrollmentReview.findMany({where,select:{id:true,entityType:true,recordId:true,status:true,reason:true,rejectedFields:true,assignedToId:true,requestedById:true,reviewedById:true,reviewedAt:true,revision:true,updatedAt:true},orderBy:{updatedAt:'desc'},take:summary?3:50,skip:summary?0:(page-1)*50}),prisma.enrollmentReview.count({where}),prisma.enrollmentReview.groupBy({by:['status'],where:scope,_count:{_all:true}})]);
 const ids=(type:string)=>items.filter(item=>item.entityType===type).map(item=>item.recordId);
 const [farmers,households,farms]=await Promise.all([prisma.farmer.findMany({where:{id:{in:ids('farmer')}},select:{id:true,firstName:true,lastName:true}}),prisma.household.findMany({where:{id:{in:ids('household')}},select:{id:true,houseNumber:true,headFirstName:true,headLastName:true}}),prisma.farm.findMany({where:{id:{in:ids('farm')}},select:{id:true,primaryCrop:true}})]);
 const names=new Map([...farmers.map(r=>['farmer:'+r.id,[r.firstName,r.lastName].join(' ')] as const),...households.map(r=>['household:'+r.id,`${r.houseNumber} · ${r.headFirstName} ${r.headLastName}`] as const),...farms.map(r=>['farm:'+r.id,`${r.primaryCrop||'Farm'} · ${r.id.slice(-8)}`] as const)]);
 const people=await prisma.user.findMany({where:{id:{in:[...new Set(items.flatMap(i=>[i.assignedToId,i.requestedById,i.reviewedById].filter((id):id is string=>!!id)))]}},select:{id:true,displayName:true,firstName:true,lastName:true,email:true}});
 const personNames=new Map(people.map(p=>[p.id,p.displayName||[p.firstName,p.lastName].filter(Boolean).join(' ')||p.email]));
 const responses=items.length?await prisma.$queryRaw<{id:string;explanation:string|null}[]>(Prisma.sql`SELECT id, proposal->>'explanation' AS explanation FROM enrollment_reviews WHERE id IN (${Prisma.join(items.map(i=>i.id))})`):[];
 const explanations=new Map(responses.map(r=>[r.id,r.explanation]));
 return NextResponse.json({ready:true,items:items.map(item=>({...item,recordLabel:names.get(item.entityType+':'+item.recordId)||item.recordId,assignedAgentName:personNames.get(item.assignedToId||'')||null,reviewerName:personNames.get(item.reviewedById||'')||null,explanation:explanations.get(item.id)||null})),total,page,statusCounts:Object.fromEntries(counts.map(c=>[c.status,c._count._all])),generatedAt:new Date().toISOString(),manager:user.manager},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not load corrections.'},{status:e instanceof ReportInputError?400:503});}}
export async function reviewPOST(req:NextRequest){try{
 const user=await identity(req);if(user instanceof NextResponse)return user;const body=await req.json(),entity=reviewEntity(body.entity),recordId=String(body.recordId||'');
 if(user.manager&&!user.permissions.includes(P[entity==='farm'?'FARMS_UPDATE':entity==='farmer'?'FARMERS_UPDATE':'HOUSEHOLDS_UPDATE']))return NextResponse.json({error:'Record update access is required.'},{status:403});
 return NextResponse.json(await reviewAction(entity,recordId,user.id,user.manager,body));
 }catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Could not update the review. Check the field values and retry.'},{status:e instanceof ReportInputError?400:503});}}
