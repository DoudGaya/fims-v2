import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '@/lib/permissions';
import { ROLE_PERMISSIONS } from '@/lib/rolePermissions';
import { getCached, cacheKey, invalidateByPrefix } from '@/lib/cache';

// All scalar columns except the heavy base64 photo fields
const HOUSEHOLD_LIST_SELECT = Object.fromEntries(
  Object.keys(Prisma.HouseholdScalarFieldEnum)
    .filter((k) => k !== 'houseFrontPhotoUrl' && k !== 'headPhotoUrl')
    .map((k) => [k, true])
) as Prisma.HouseholdSelect;

function checkHouseholdPermission(session: any, permission = PERMISSIONS.HOUSEHOLDS_READ): boolean {
  if (!session?.user) return false;
  const user = session.user as any;
  const role = (user.role || '').toLowerCase();

  // Privileged administrative roles always have access
  if (['admin', 'super_admin', 'manager'].includes(role)) return true;

  // Check userRoles array if attached to session
  const userRoles = Array.isArray(user.roles) ? user.roles : [];
  if (userRoles.some((r: any) => {
    const name = (typeof r === 'string' ? r : r?.name || '').toLowerCase();
    return ['admin', 'super_admin', 'manager'].includes(name);
  })) {
    return true;
  }

  // Check session permissions array
  const permissions: string[] = Array.isArray(user.permissions) ? user.permissions : [];
  if (permissions.includes(permission)) return true;

  // Check role default permissions
  const roleDefaults = ROLE_PERMISSIONS[role] || [];
  if (roleDefaults.includes(permission)) return true;

  // Backwards compatibility for existing active sessions
  if (
    permission === PERMISSIONS.HOUSEHOLDS_READ &&
    (permissions.includes(PERMISSIONS.FARMERS_READ) || permissions.includes(PERMISSIONS.DASHBOARD_ACCESS))
  ) {
    return true;
  }

  return false;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!checkHouseholdPermission(session, PERMISSIONS.HOUSEHOLDS_READ)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const sp = req.nextUrl.searchParams;
    const isExport = sp.get('export') === 'csv';
    const page = Math.max(1, parseInt(sp.get('page') || '1'));
    const limit = isExport ? 10000 : Math.min(100, Math.max(1, parseInt(sp.get('limit') || '25')));
    const skip = (page - 1) * limit;

    const search = sp.get('search') || sp.get('query') || '';
    const state = sp.get('state') || '';
    const lga = sp.get('lga') || '';
    const ward = sp.get('ward') || '';
    const telco = sp.get('telco') || '';
    const network = sp.get('network') || '';
    const hasPue = sp.get('hasPue');
    const pueType = sp.get('pueType') || '';
    const status = sp.get('status') || '';

    const where: Prisma.HouseholdWhereInput = {};

    if (search) {
      where.OR = [
        { houseNumber: { contains: search, mode: 'insensitive' } },
        { headFirstName: { contains: search, mode: 'insensitive' } },
        { headLastName: { contains: search, mode: 'insensitive' } },
        { headPhone: { contains: search, mode: 'insensitive' } },
        { headNin: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (state && state !== 'all') where.state = { equals: state, mode: 'insensitive' };
    if (lga && lga !== 'all') where.lga = { equals: lga, mode: 'insensitive' };
    if (ward && ward !== 'all') where.ward = { equals: ward, mode: 'insensitive' };
    if (status && status !== 'all') where.interventionStatus = status;
    if (network && network !== 'all') where.networkType = network;
    if (pueType && pueType !== 'all') where.pueType = pueType;
    if (hasPue === 'true') where.hasPUE = true;
    if (hasPue === 'false') where.hasPUE = false;
    if (telco && telco !== 'all') {
      where.telcoProviders = { has: telco.toUpperCase() };
    }
    const agentId = sp.get('agentId') || sp.get('agent');
    if (agentId && agentId !== 'all') {
      where.agentId = agentId;
    }

    // Export to CSV if requested (streaming + excluding heavy base64 photo columns)
    if (isExport) {
      const csvCell = (v: unknown): string => {
        if (v === null || v === undefined) return '""';
        const s = String(v).replace(/\r?\n/g, ' ').replace(/"/g, '""');
        return `"${s}"`;
      };

      const headers = [
        'House Number',
        'House Type',
        'State',
        'LGA',
        'Ward',
        'Polling Unit',
        'Street / Landmark',
        'GPS Address',
        'Latitude',
        'Longitude',
        'GPS Accuracy (m)',
        'Head First Name',
        'Head Middle Name',
        'Head Last Name',
        'Head Phone',
        'Phone Verified',
        'Head NIN',
        'NIN Verified',
        'Gender',
        'Date of Birth',
        'Marital Status',
        'Employment Status',
        'Major Occupation',
        'Education Level',
        'Email',
        'State of Origin',
        'LGA of Origin',
        'NIN Residence Address',
        'Wives Count',
        'Children Count',
        'Other Dependents',
        'Total Household Members',
        'Dependents Notes',
        'Has Livestock',
        'Cattle',
        'Horses',
        'Sheep',
        'Goats',
        'Poultry',
        'Donkeys',
        'Other Animals',
        'Total Animals',
        'Livestock Notes',
        'Telco Providers',
        'Network Type',
        'Commercial Customers',
        'PUE Enabled',
        'PUE Type',
        'PUE Equipment',
        'PUE Daily Hours',
        'Primary Energy Source',
        'Water Source',
        'Intervention Status',
        'Intervention Type',
        'Intervention Notes',
        'Agent Name',
        'Agent Email',
        'Agent Phone',
        'Captured Date',
        'Synced Date',
      ];

      const encoder = new TextEncoder();
      const BATCH_SIZE = 1000;

      const stream = new ReadableStream({
        async start(controller) {
          try {
            // UTF-8 BOM for clean Excel import + header row
            controller.enqueue(encoder.encode('\uFEFF' + headers.map(csvCell).join(',') + '\n'));

            let cursorId: string | undefined;
            while (true) {
              const records = await prisma.household.findMany({
                where,
                take: BATCH_SIZE,
                ...(cursorId ? { skip: 1, cursor: { id: cursorId } } : {}),
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                select: {
                  ...HOUSEHOLD_LIST_SELECT,
                  agent: {
                    select: { firstName: true, lastName: true, email: true, phoneNumber: true },
                  },
                },
              });

              if (records.length === 0) break;

              const lines: string[] = [];
              for (const r of records) {
                const agentName = r.agent
                  ? [r.agent.firstName, r.agent.lastName].filter(Boolean).join(' ')
                  : '';
                const row = [
                  csvCell(r.houseNumber),
                  csvCell(r.houseType),
                  csvCell(r.state),
                  csvCell(r.lga),
                  csvCell(r.ward),
                  csvCell(r.pollingUnit),
                  csvCell(r.address),
                  csvCell(r.gpsAddress),
                  r.latitude ?? '',
                  r.longitude ?? '',
                  r.accuracy ?? '',
                  csvCell(r.headFirstName),
                  csvCell(r.headMiddleName),
                  csvCell(r.headLastName),
                  csvCell(r.headPhone),
                  r.headPhoneVerified ? 'Yes' : 'No',
                  csvCell(r.headNin),
                  r.headNinVerified ? 'Yes' : 'No',
                  csvCell(r.headGender),
                  r.headDateOfBirth ? new Date(r.headDateOfBirth).toISOString().slice(0, 10) : '',
                  csvCell(r.headMaritalStatus),
                  csvCell(r.headEmploymentStatus),
                  csvCell(r.headOccupation),
                  csvCell(r.headEducationLevel),
                  csvCell(r.headEmail),
                  csvCell(r.headStateOfOrigin),
                  csvCell(r.headLgaOfOrigin),
                  csvCell(r.headResidenceAddress),
                  r.wivesCount,
                  r.childrenCount,
                  r.otherDependentsCount,
                  r.totalHouseholdMembers,
                  csvCell(r.dependentsNotes),
                  r.hasLivestock ? 'Yes' : 'No',
                  r.cattleCount,
                  r.horsesCount,
                  r.sheepCount,
                  r.goatsCount,
                  r.poultryCount,
                  r.donkeysCount,
                  r.otherAnimalsCount,
                  r.totalAnimalsCount,
                  csvCell(r.livestockNotes),
                  csvCell((r.telcoProviders || []).join(', ')),
                  csvCell(r.networkType),
                  r.commercialCustomersCount,
                  r.hasPUE ? 'Yes' : 'No',
                  csvCell(r.pueType),
                  csvCell((r.pueEquipment || []).join(', ')),
                  r.pueDailyHours ?? '',
                  csvCell(r.primaryEnergySource),
                  csvCell(r.waterSource),
                  csvCell(r.interventionStatus),
                  csvCell(r.interventionType),
                  csvCell(r.interventionNotes),
                  csvCell(agentName),
                  csvCell(r.agent?.email),
                  csvCell(r.agent?.phoneNumber),
                  r.createdAt ? new Date(r.createdAt).toISOString() : '',
                  r.syncedAt ? new Date(r.syncedAt).toISOString() : '',
                ];
                lines.push(row.join(','));
              }

              controller.enqueue(encoder.encode(lines.join('\n') + '\n'));

              if (records.length < BATCH_SIZE) break;
              cursorId = records[records.length - 1].id;
            }

            controller.close();
          } catch (streamErr) {
            console.error('Error streaming household CSV:', streamErr);
            controller.error(streamErr);
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="households_comprehensive_report_${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    // High-performance cached KPI aggregate stats (5-minute TTL)
    const globalStats = await getCached('fims:v1:households:global_stats', 300, async () => {
      const [allStats, pueCount] = await Promise.all([
        prisma.household.aggregate({
          _sum: {
            totalHouseholdMembers: true,
            childrenCount: true,
            commercialCustomersCount: true,
          },
          _count: {
            id: true,
          },
        }),
        prisma.household.count({ where: { hasPUE: true } }),
      ]);

      return {
        totalHouseholds: allStats._count.id || 0,
        totalMembers: allStats._sum.totalHouseholdMembers || 0,
        totalChildren: allStats._sum.childrenCount || 0,
        totalCommercialCustomers: allStats._sum.commercialCustomersCount || 0,
        pueAdopters: pueCount,
      };
    });

    // High-performance cached paginated list (60-second TTL)
    const listKey = cacheKey('households:list', {
      page,
      limit,
      search,
      state,
      lga,
      ward,
      telco,
      network,
      hasPue,
      pueType,
      status,
      agentId,
    });

    const listResult = await getCached(listKey, 60, async () => {
      const [households, total] = await Promise.all([
        prisma.household.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          // Never ship base64 photos in list payloads (loaded on the detail page only)
          select: {
            ...HOUSEHOLD_LIST_SELECT,
            agent: {
              select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true },
            },
          },
        }),
        prisma.household.count({ where }),
      ]);

      return { households, total };
    });

    return NextResponse.json({
      households: listResult.households,
      pagination: {
        page,
        limit,
        total: listResult.total,
        pages: Math.ceil(listResult.total / limit),
      },
      stats: globalStats,
    });
  } catch (error: any) {
    console.error('Error fetching admin households:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
