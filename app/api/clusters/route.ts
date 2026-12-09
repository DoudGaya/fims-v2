import { normalizePhoneFields } from '@/lib/phone-input';
import { withMutationAudit } from '@/lib/request-audit';
import { clusterNodes } from '@/lib/cluster-hierarchy';
import { clusterDescendants } from '@/lib/cluster-tree';
import { householdClusterWhere } from '@/lib/household-program';
import { getUserPermissions,PERMISSIONS } from '@/lib/permissions';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { z } from 'zod';
import { getMobileUser } from '@/lib/mobileAuth';
import { registryPage, clusterRegistryWhere, clusterRegistryOrder } from '@/lib/registry-query';

export const dynamic = 'force-dynamic';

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

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    let actorId=(session?.user as {id:string}|undefined)?.id;
    if (!session) {

      const nextReq = new NextRequest(request.url, { headers: request.headers });
      const authResult = await getMobileUser(nextReq);
      if ('error' in authResult) {
        console.warn('Clusters API mobile authentication rejected');
        return authResult.error;
      }
      actorId=authResult.user.id;
    }

    const { searchParams } = new URL(request.url);
    const {page, limit, skip} = registryPage(searchParams, 50);
    const whereClause = clusterRegistryWhere(searchParams);

    const [clusters, total, activeClusters, totalFarmers, totalFarms, topClusters, totalClusters] = await Promise.all([
      prisma.cluster.findMany({
        where: whereClause,
        include: {
          _count: {
            select: { farmers: true }
          }
        },
        orderBy: clusterRegistryOrder(searchParams.get('sort')),
        skip,
        take: limit,
      }),
      prisma.cluster.count({ where: whereClause }),
      prisma.cluster.count({ where: { isActive: true } }),
      prisma.farmer.count({ where: { clusterId: { not: null } } }),
      prisma.farm.count({ where: { farmer: { clusterId: { not: null } } } }), // Farms belonging to farmers in clusters
      prisma.cluster.findMany({
        take: 5,
        orderBy: {
          farmers: {
            _count: 'desc'
          }
        },
        select: {
          title: true,
          _count: {
            select: { farmers: true }
          }
        }
      }),
      prisma.cluster.count()
    ]);

    const permissions=actorId?await getUserPermissions(actorId):[];
    const {nodes,ready}=await clusterNodes();
    const withHouseholds=[];
    for(const cluster of clusters){const ids=clusterDescendants(nodes,cluster.id);const households=permissions.includes(PERMISSIONS.HOUSEHOLDS_READ)?await prisma.household.count({where:await householdClusterWhere(ids,ready)}):null;withHouseholds.push({...cluster,_count:{...cluster._count,households}});}
    const linkedFarmCount=await prisma.farm.count({where:{OR:[{farmer:{clusterId:{not:null}}},{household:await householdClusterWhere(nodes.map(n=>n.id),ready)}]}});
    const totalHouseholds=permissions.includes(PERMISSIONS.HOUSEHOLDS_READ)?await prisma.household.count():null;
    return NextResponse.json({
      clusters:withHouseholds,
      totalCount: total,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      stats: {
        totalClusters,
        activeClusters,
        totalFarmers,
        totalFarms:linkedFarmCount,totalHouseholds
      },
      topClusters: topClusters.map(c => ({ name: c.title, value: c._count.farmers }))
    });
  } catch (error) {
    console.error('Error fetching clusters:', error);
    return NextResponse.json(
      { error: 'Failed to fetch clusters' },
      { status: 500 }
    );
  }
}

async function POSTHandler(request: Request) {
  try {
    let session = await getServerSession(authOptions);
    if (!session) {
      const nextReq = new NextRequest(request.url, { headers: request.headers });
      const authResult = await getMobileUser(nextReq);
      if ('error' in authResult) {
        return authResult.error;
      }
    }

    const body = await request.json();
    const phoneError=normalizePhoneFields(body,['clusterLeadPhone','clusterLeadAlternativePhone','clusterLeadWhatsAppNumber'],{},['clusterLeadPhone']);
    if(phoneError)return NextResponse.json({error:phoneError},{status:400});
    const validation = clusterSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.format() },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check if cluster with same title already exists
    const existingCluster = await prisma.cluster.findFirst({
      where: { title: { equals: data.title, mode: 'insensitive' } }
    });

    if (existingCluster) {
      return NextResponse.json(
        { error: 'Cluster with this title already exists' },
        { status: 409 }
      );
    }

    const cluster = await prisma.cluster.create({
      data: {
        ...data,
      },
      include: {
        _count: {
          select: { farmers: true }
        }
      }
    });

    return NextResponse.json(cluster, { status: 201 });
  } catch (error) {
    console.error('Error creating cluster:', error);
    return NextResponse.json(
      { error: 'Failed to create cluster' },
      { status: 500 }
    );
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/clusters');
