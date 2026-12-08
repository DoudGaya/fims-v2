import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest,NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { getUserPermissions } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissionConstants';
import { placementSchema,requireHierarchy,writePlacement } from '@/lib/cluster-hierarchy';
import { ReportInputError } from '@/lib/reporting/periods';
async function PUTHandler(request:NextRequest,{params}:{params:Promise<{id:string}>}){try{const session=await getServerSession(authOptions);if(!session?.user)return NextResponse.json({error:'Sign in to update clusters.'},{status:401});const actor=(session.user as {id:string}).id,permissions=await getUserPermissions(actor);if(!permissions.includes(PERMISSIONS.CLUSTERS_UPDATE))return NextResponse.json({error:'Cluster update access is required.'},{status:403});const parsed=placementSchema.safeParse(await request.json());if(!parsed.success)throw new ReportInputError('Use valid cluster and location fields.');await requireHierarchy();const {id}=await params;const placement=await prisma.$transaction(db=>writePlacement(db,id,parsed.data,actor));return NextResponse.json(placement);}catch(error){if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});return NextResponse.json({error:'Could not update this cluster location.'},{status:503});}}

export const PUT=withMutationAudit(PUTHandler,'/api/clusters/[id]/placement');
