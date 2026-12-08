import { normalizePhoneFields } from '@/lib/phone-input';
import { withMutationAudit } from '@/lib/request-audit';
import { operationalAgentWhere } from '@/lib/operational-registry';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
export const dynamic = "force-dynamic";
import prisma from '@/lib/prisma';
import { PERMISSIONS } from '@/lib/permissions';
import { agentRegistryOrder, registryPage, MOBILE_AGENT_ROLES, AGENT_TYPES as AGENT_TYPE_ROLE_MAP } from '@/lib/registry-query';
import { auth as firebaseAuth } from '@/lib/firebase-admin';
import ProductionLogger from '@/lib/productionLogger';
import bcrypt from 'bcryptjs';
import { invalidateByPrefix } from '@/lib/cache';
import { getAgentPerformance } from '@/lib/reporting/agent-performance';
import { ReportInputError } from '@/lib/reporting/periods';

// Helper to check permissions
const checkPermission = (permissions: string[] | undefined, permission: string) => {
  return permissions?.includes(permission) || false;
};

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userPermissions = (session.user as any).permissions as string[];
    const userRole = (session.user as any).role?.toLowerCase();
    const isPrivileged = ['admin', 'super_admin', 'manager', 'project_manager'].includes(userRole);

    if (!isPrivileged && !checkPermission(userPermissions, PERMISSIONS.AGENTS_READ)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const searchParams = req.nextUrl.searchParams;
    const generatedAt=new Date();
    const {page, limit, skip} = registryPage(searchParams, 50);
    const where = await operationalAgentWhere(searchParams);
    where.createdAt={lt:generatedAt};
    const result = await (async () => {
    const [agents, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: agentRegistryOrder(searchParams.get('sort')),
        select: {
          id: true,
          email: true,
          displayName: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
          role: true,   // enrollment role type returned here
          isActive: true,
          lastLogin: true,
          createdAt: true,
          agent: {
            select: {
              state: true,
              localGovernment: true,
              assignedState: true,
              assignedLGA: true,
              status: true,
              nin: true,
              gender: true,
              employmentStatus: true,
              totalFarmersRegistered: true,  // correction agents track corrections here
              performanceRating: true,
            }
          }
        }
      }),
      prisma.user.count({ where })
    ]);

      const performance = await getAgentPerformance(agents, searchParams,generatedAt);
      const agentsWithPerf = agents.map(agent => {
        const metrics = performance.get(agent.id)!;
        return { ...agent, ...metrics, _count: { farmers: metrics.farmerCount, capturedHouseholds: metrics.householdCount } };
      });

      return {
        generatedAt:generatedAt.toISOString(),
        agents: agentsWithPerf,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      };
    })();

    return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});

  } catch (error) {
    if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});
    console.error('Error fetching agents:', error);
    if (error instanceof Error) {
        console.error('Error stack:', error.stack);
    }
    return NextResponse.json({ error: 'Internal server error', details: String(error) }, { status: 500 });
  }
}

async function POSTHandler(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userPermissions = (session.user as any).permissions as string[];

    if (!checkPermission(userPermissions, PERMISSIONS.AGENTS_CREATE)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const body = await req.json();

    const phoneError=normalizePhoneFields(body,['phone','whatsAppNumber','alternativePhone'],{},['phone']);
    if(phoneError)return NextResponse.json({error:phoneError},{status:400});
    // Basic validation
    if (!body.email || !body.password || !body.firstName || !body.lastName || !body.phone) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Check if user exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: body.email },
          { phoneNumber: body.phone }
        ]
      }
    });

    if (existingUser) {
      return NextResponse.json({ error: 'User with this email or phone already exists' }, { status: 409 });
    }

    // Create Firebase user first
    let firebaseUser;
    try {
      // Check if user exists in Firebase
      try {
        firebaseUser = await firebaseAuth.getUserByEmail(body.email);
        if (firebaseUser) {
          return NextResponse.json({ error: 'User with this email already exists in Firebase' }, { status: 409 });
        }
      } catch (error: any) {
        if (error.code !== 'auth/user-not-found') {
          throw error;
        }
      }

      // Create new Firebase user
      firebaseUser = await firebaseAuth.createUser({
        email: body.email,
        password: body.password,
        displayName: `${body.firstName} ${body.lastName}`,
        phoneNumber: body.phone ? '+234'+body.phone.slice(1) : undefined,
        emailVerified: true,
        disabled: false
      });

      ProductionLogger.info('Firebase user created successfully:', { uid: firebaseUser.uid, email: firebaseUser.email });
    } catch (firebaseError: any) {
      ProductionLogger.error('Error creating Firebase user:', firebaseError);
      return NextResponse.json({
        error: 'Failed to create Firebase user',
        details: firebaseError.message
      }, { status: 500 });
    }

    // Hash password (using bcryptjs as per package.json)
    const hashedPassword = await bcrypt.hash(body.password, 10);

    // Create User and Agent profile transactionally
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create User
      const user = await tx.user.create({
        data: {
          id: firebaseUser.uid, // Use Firebase UID as database ID
          email: body.email,
          password: hashedPassword,
          firstName: body.firstName,
          lastName: body.lastName,
          displayName: `${body.firstName} ${body.lastName}`,
          phoneNumber: body.phone,
          role: AGENT_TYPE_ROLE_MAP[body.agentType ?? 'enrollment'] ?? 'agent',
          isActive: true,
          isVerified: true,
        }
      });

      // 2. Create Agent Profile
      const agent = await tx.agent.create({
        data: {
          userId: user.id,
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email,
          phone: body.phone,
          nin: body.nin || `NIN-${Date.now()}`, // Temporary NIN if not provided
          state: body.state,
          localGovernment: body.lga,
          assignedState: body.assignedState || body.state,
          assignedLGA: body.assignedLGA || body.lga,
          status: 'active',
          createdByUserId: (session.user as any).id
        }
      });

      // 3. Sync household permissions if Household Agent
      if (body.agentType === 'household' || user.role === 'household_agent') {
        const householdPermNames = [
          'households.create',
          'households.read',
          'households.update'
        ];
        for (const permName of householdPermNames) {
          const perm = await tx.permission.upsert({
            where: { name: permName },
            update: {},
            create: {
              name: permName,
              category: 'households',
              action: permName.split('.')[1] || 'manage',
              description: `Permission to ${permName.split('.')[1]} households`
            }
          });
          await tx.userPermission.create({
            data: {
              userId: user.id,
              permissionId: perm.id
            }
          });
        }
      }

      return { user, agent };
    });

    await invalidateByPrefix('fims:v1:agents');

    return NextResponse.json(result, { status: 201 });

  } catch (error) {
    console.error('Error creating agent:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// ─── PATCH /api/agents — batch activate / deactivate / delete ────────────────
async function PATCHHandler(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const userPermissions = (session.user as any).permissions as string[];

    const body = await req.json() as { ids?: string[]; action?: string };
    const { ids, action } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: 'ids array is required' }, { status: 400 });
    }

    if (!['activate', 'deactivate', 'delete'].includes(action ?? '')) {
      return NextResponse.json({ error: 'action must be activate, deactivate, or delete' }, { status: 400 });
    }

    if (action === 'delete') {
      if (!checkPermission(userPermissions, PERMISSIONS.AGENTS_DELETE)) {
        return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
      }
      await prisma.user.deleteMany({ where: { id: { in: ids }, role: { in: [...MOBILE_AGENT_ROLES] } } });
      await invalidateByPrefix('fims:v1:agents');
      return NextResponse.json({ success: true, affected: ids.length });
    }

    if (!checkPermission(userPermissions, PERMISSIONS.AGENTS_UPDATE)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const isActive = action === 'activate';
    const agentStatus = isActive ? 'active' : 'inactive';

    await prisma.$transaction([
      prisma.user.updateMany({ where: { id: { in: ids }, role: { in: [...MOBILE_AGENT_ROLES] } }, data: { isActive } }),
      prisma.agent.updateMany({ where: { userId: { in: ids } }, data: { status: agentStatus } }),
    ]);

    await invalidateByPrefix('fims:v1:agents');
    return NextResponse.json({ success: true, affected: ids.length });

  } catch (error) {
    console.error('Error in batch agent action:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/agents');

export const PATCH=withMutationAudit(PATCHHandler,'/api/agents');
