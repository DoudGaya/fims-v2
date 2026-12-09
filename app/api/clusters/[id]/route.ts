import { householdClusterWhere } from '@/lib/household-program';
import { normalizePhoneFields } from '@/lib/phone-input';
import { withMutationAudit } from '@/lib/request-audit';
import { clusterScope,hierarchyReady } from '@/lib/cluster-hierarchy';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { registryPage } from '@/lib/registry-query';
import { ReportInputError } from '@/lib/reporting/periods';
import {clusterProfileData} from '@/lib/cluster-editor';
import {placementSchema,requireHierarchy,writePlacement} from '@/lib/cluster-hierarchy';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { getMobileUser } from '@/lib/mobileAuth';
import prisma from '@/lib/prisma';
import { z } from 'zod';

const clusterSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  clusterLeadFirstName: z.string().min(1, "First Name is required"),
  clusterLeadLastName: z.string().min(1, "Last Name is required"),
  clusterLeadEmail: z.string().email("Invalid email address"),
  clusterLeadPhone: z.string().min(1, "Phone number is required"),
  clusterLeadNIN: z.string().optional(),
  clusterLeadState: z.string().optional(),
  clusterLeadLGA: z.string().optional(),
  clusterLeadWard: z.string().optional(),
  clusterLeadPollingUnit: z.string().optional(),
  clusterLeadPosition: z.string().optional(),
  clusterLeadAddress: z.string().optional(),
  clusterLeadDateOfBirth: z.string().optional().nullable().transform((val) => val ? new Date(val) : null),
  clusterLeadGender: z.string().optional(),
  clusterLeadMaritalStatus: z.string().optional(),
  clusterLeadEmploymentStatus: z.string().optional(),
  clusterLeadBVN: z.string().optional(),
  clusterLeadBankName: z.string().optional(),
  clusterLeadAccountNumber: z.string().optional(),
  clusterLeadAccountName: z.string().optional(),
  clusterLeadAlternativePhone: z.string().optional(),
  clusterLeadWhatsAppNumber: z.string().optional(),
  isActive: z.boolean().optional().default(true),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    let actorId = (session?.user as { id: string } | undefined)?.id;
    let isMobileCaller = false;
    if (!session) {
      const nextReq = new NextRequest(request.url, { headers: request.headers });
      const authResult = await getMobileUser(nextReq);
      if ('error' in authResult) {
        return authResult.error;
      }
      actorId = authResult.user.id;
      isMobileCaller = true;
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const readPermissions = actorId ? await getUserPermissions(actorId) : [];
    if (!isMobileCaller && !readPermissions.includes(PERMISSIONS.CLUSTERS_READ)) {
      return NextResponse.json({ error: 'Cluster read access required.' }, { status: 403 });
    }
    if(searchParams.get('view')==='edit'){
      const ready=await hierarchyReady();
      const cluster=await prisma.cluster.findUnique({where:{id},include:ready?{placement:true}:undefined});
      if(!cluster)return NextResponse.json({error:'Cluster not found'},{status:404});
      return NextResponse.json({cluster,ready},{headers:{'Cache-Control':'private, no-store'}});
    }
    const {page,limit}=registryPage(searchParams,10);
    const {ids,ready}=await clusterScope(id);
    const clusterIds=searchParams.get('includeSubclusters')==='false'?[id]:ids;
    const search = searchParams.get('search') || '';
    const statusFilter = searchParams.get('status') || 'all';

    // Calculate skip
    const skip = (page - 1) * limit;

    // Build filter
    const where: any = { clusterId: {in:clusterIds} };

    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
        { nin: { contains: search } },
      ];
    }

    if (statusFilter !== 'all') {
      where.status = { equals: statusFilter, mode: 'insensitive' };
    }

    // Parallel Data Fetching
    const [cluster, farmers, totalFarmers, statusStats, genderStats, locationStats, growthStats] = await Promise.all([
      // 1. Cluster Metadata (without farmers)
      prisma.cluster.findUnique({
        where: { id },
        include: {
          _count: { select: { farmers: true } }
        }
      }),

      // 2. Paginated Farmers
      prisma.farmer.findMany({
        where,
        take: limit,
        skip,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          nin: true,
          phone: true,
          email: true,
          state: true,
          lga: true,
          status: true,
          createdAt: true,
          gender: true,
        }
      }),

      // 3. Total Count for Pagination
      prisma.farmer.count({ where }),

      // 4. Status Stats (for entire cluster, ignoring search/page)
      prisma.farmer.groupBy({
        by: ['status'],
        where: { clusterId: {in:clusterIds} },
        _count: { status: true }
      }),

      // 5. Gender Stats
      prisma.farmer.groupBy({
        by: ['gender'],
        where: { clusterId: {in:clusterIds} },
        _count: { gender: true }
      }),

      // 6. Location Stats (Top LGAs)
      prisma.farmer.groupBy({
        by: ['lga'],
        where: { clusterId: {in:clusterIds} },
        _count: { lga: true },
        orderBy: {
          _count: { lga: 'desc' }
        },
        take: 5
      }),

      // 7. Growth Stats (Last 6 months)
      prisma.farmer.groupBy({
        by: ['createdAt'],
        where: { clusterId: {in:clusterIds} },
        _count: { createdAt: true }
        // Note: Prisma groupBy on date is granular. We process this usually better on client or raw query.
        // Falling back to a raw query for date truncation or a simplified fetch for growth.
        // For simplicity/reliability in this env, we'll fetch just dates of all farmers (lightweight) if count < 2000, 
        // or just use the basic count. Let's stick to fetching id+createdAt for all to accurate grouping if dataset isn't huge.
        // OR better: Just return the raw counts by status/etc and let client handle limited logical complexity.
      })
    ]);

    if (!cluster) {
      return NextResponse.json({ error: 'Cluster not found' }, { status: 404 });
    }

    // Helper to process growth data reliably without massive fetch
    // We will just fetch the createdAt of ALL farmers in this cluster for the growth chart. 
    // This is generally safe for < 10k records.
    const allFarmerDates = await prisma.farmer.findMany({
      where: { clusterId: {in:clusterIds} },
      select: { createdAt: true }
    });


    const households=readPermissions.includes(PERMISSIONS.HOUSEHOLDS_READ)?await prisma.household.count({where:await householdClusterWhere(clusterIds,ready)}):null;
    return NextResponse.json({
      cluster:{...cluster,_count:{...cluster._count,farmers:allFarmerDates.length,households}},
      farmers,
      pagination: {
        total: totalFarmers,
        pages: Math.ceil(totalFarmers / limit),
        current: page,
        limit
      },
      analytics: {
        status: statusStats,
        gender: genderStats,
        location: locationStats,
        growth: allFarmerDates
      }
    });

  } catch (error) {
    if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});
    console.error('Error fetching cluster:', error);
    return NextResponse.json(
      { error: 'Failed to fetch cluster' },
      { status: 500 }
    );
  }
}

async function PUTHandler(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if(!(await getUserPermissions((session.user as {id:string}).id)).includes(PERMISSIONS.CLUSTERS_UPDATE))return NextResponse.json({error:'Cluster permission required.'},{status:403});
    const { id } = await params;
    const body = await request.json();
    const previousPhones=await prisma.cluster.findUnique({where:{id}});
    const data = clusterProfileData(body,previousPhones||{});
    const placement=body.placement===undefined?null:placementSchema.safeParse(body.placement);
    if(placement&&!placement.success)throw new ReportInputError('Check the operational location fields.');
    if(placement)await requireHierarchy();

    // Check if cluster exists
    const existingCluster = await prisma.cluster.findUnique({
      where: { id }
    });

    if (!existingCluster) {
      return NextResponse.json({ error: 'Cluster not found' }, { status: 404 });
    }

    // Check if title is being changed and if new title already exists
    if (data.title !== existingCluster.title) {
      const duplicateCluster = await prisma.cluster.findFirst({
        where: {
          title: { equals: data.title, mode: 'insensitive' },
          id: { not: id }
        }
      });

      if (duplicateCluster) {
        return NextResponse.json(
          { error: 'Cluster with this title already exists' },
          { status: 409 }
        );
      }
    }

    const cluster = await prisma.$transaction(async db=>{await db.$executeRaw`SELECT pg_advisory_xact_lock(62260501)`;const latest=await db.cluster.findUnique({where:{id}});if(body.expectedUpdatedAt&&latest?.updatedAt.toISOString()!==body.expectedUpdatedAt)throw new ReportInputError('This cluster changed since you opened it. Reload saved details before saving.');const saved=await db.cluster.update({
      where: { id },
      data: {
        ...data,
      },
      include: {
        _count: {
          select: { farmers: true }
        }
      }
    });if(placement?.success)await writePlacement(db,id,placement.data,(session.user as {id:string}).id);return saved;},{timeout:30000});

    return NextResponse.json(cluster);
  } catch (error) {
    if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});
    console.error('Error updating cluster:', error);
    return NextResponse.json(
      { error: 'Failed to update cluster' },
      { status: 500 }
    );
  }
}

async function DELETEHandler(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if(!(await getUserPermissions((session.user as {id:string}).id)).includes(PERMISSIONS.CLUSTERS_DELETE))return NextResponse.json({error:'Cluster permission required.'},{status:403});
    const { id } = await params;

    // Check if cluster exists
    const cluster = await prisma.cluster.findUnique({
      where: { id },
      include: {
        _count: {
          select: { farmers: true }
        }
      }
    });

    if (!cluster) {
      return NextResponse.json({ error: 'Cluster not found' }, { status: 404 });
    }

    // Check if cluster has farmers
    if (cluster._count.farmers > 0) {
      return NextResponse.json(
        { error: `Cannot delete cluster with assigned farmers. Please reassign ${cluster._count.farmers} farmers first.` },
        { status: 400 }
      );
    }

    if(await hierarchyReady()){
      const dependencies=await Promise.all([prisma.clusterPlacement.count({where:{parentClusterId:id}}),prisma.agentClusterAssignment.count({where:{clusterId:id}}),prisma.householdClusterAttribution.count({where:{clusterId:id}})]);
      if(dependencies.some(Boolean))return NextResponse.json({error:'Reassign child clusters, agent postings and household links before deleting this cluster.'},{status:409});
    }
    await prisma.cluster.delete({
      where: { id }
    });

    return NextResponse.json({
      success: true,
      message: 'Cluster deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting cluster:', error);
    return NextResponse.json(
      { error: 'Failed to delete cluster' },
      { status: 500 }
    );
  }
}

export const PUT=withMutationAudit(PUTHandler,'/api/clusters/[id]');

export const DELETE=withMutationAudit(DELETEHandler,'/api/clusters/[id]');
