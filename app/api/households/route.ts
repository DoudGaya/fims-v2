import { providerVariants } from '@/lib/telco';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { PERMISSIONS,getUserPermissions } from '@/lib/permissions';
import { householdOperationalFilters,householdOrder } from '@/lib/operational-registry';
import { registryPage,MOBILE_AGENT_ROLES } from '@/lib/registry-query';
import { mayExportRecords } from '@/lib/reporting/export-access';
import { recordAudit } from '@/lib/audit';
import { csvCell } from '@/lib/reporting/catalog';
import { ReportInputError } from '@/lib/reporting/periods';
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
    const {page,limit,skip}=registryPage(sp,25);
    const user=session.user as {id:string;email?:string;role?:string};
    const permissions=await getUserPermissions(user.id);
    if(isExport&&!mayExportRecords(user,permissions,'households'))return NextResponse.json({error:'Household export permission is required.'},{status:403});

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
      where.telcoProviders = { hasSome: providerVariants(telco) };
    }
    const agentId = sp.get('agentId') || sp.get('agent');
    if (agentId && agentId !== 'all') {
      where.agentId = agentId;
    }

    if(MOBILE_AGENT_ROLES.includes((user.role||'').toLowerCase()))where.agentId=user.id;
    await householdOperationalFilters(sp,where);
    const orderBy=householdOrder(sp.get('sort'));

    // Export to CSV if requested (streaming + excluding heavy base64 photo columns)
    if (isExport) {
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

      const exportRows=await prisma.$transaction(async db=>db.household.findMany({where,take:100001,orderBy,select:{...HOUSEHOLD_LIST_SELECT,agent:{select:{firstName:true,lastName:true,email:true,phoneNumber:true}}}}),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:60000});
      if(exportRows.length>100000)throw new ReportInputError('More than 100,000 households match. Narrow the filters; no partial export was produced.');
      await recordAudit(user.id,'EXPORT','households',{format:'csv',filters:Object.fromEntries(sp),rows:exportRows.length});
      const encoder = new TextEncoder();
      const BATCH_SIZE = 1000;

      const stream = new ReadableStream({
        async start(controller) {
          try {
            // UTF-8 BOM for clean Excel import + header row
            controller.enqueue(encoder.encode('\uFEFF' + headers.map(csvCell).join(',') + '\n'));

            for(let offset=0;offset<exportRows.length;offset+=BATCH_SIZE){
              const records=exportRows.slice(offset,offset+BATCH_SIZE);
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

    // Statistics use exactly the same population as the table and export.
    const globalStats=await getCached(cacheKey('households:scope-stats',{where}),60,async()=>{
      const [all,pue]=await Promise.all([prisma.household.aggregate({where,_count:{id:true},_sum:{totalHouseholdMembers:true,wivesCount:true,childrenCount:true,cattleCount:true,sheepCount:true,goatsCount:true,horsesCount:true,donkeysCount:true,poultryCount:true,otherAnimalsCount:true,totalAnimalsCount:true}}),prisma.household.count({where:{AND:[where,{hasPUE:true}]}})]);
      const n=(value:number|null)=>value||0;
      return {totalHouseholds:all._count.id,totalMembers:n(all._sum.totalHouseholdMembers),totalChildren:n(all._sum.childrenCount),totalWives:n(all._sum.wivesCount),smallRuminants:n(all._sum.sheepCount)+n(all._sum.goatsCount),largeRuminants:n(all._sum.cattleCount),equines:n(all._sum.horsesCount)+n(all._sum.donkeysCount),birds:n(all._sum.poultryCount),totalAnimals:n(all._sum.totalAnimalsCount),pueAdopters:pue};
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
      agentId,where,orderBy,
    });

    const listResult = await getCached(listKey, 60, async () => {
      const [households, total] = await Promise.all([
        prisma.household.findMany({
          where,
          skip,
          take: limit,
          orderBy,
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
    if(error instanceof ReportInputError)return NextResponse.json({error:error.message},{status:400});
    console.error('Error fetching admin households:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
